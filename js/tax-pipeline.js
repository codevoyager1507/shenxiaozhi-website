/**
 * OpenCPAi Chat 税审流水线模块
 * tax-pipeline.js
 * ================================
 * 职责：税审流水线启动、税审结果卡片
 * 从 chat-pipeline.js 拆分 (P4 模块化)
 * ================================
 */

const TaxPipeline = {
    get backendUrl() {
        return window.ChatPipeline?.backendUrl || window.CONFIG?.backendUrl || '';
    },

    // ========== 启动税审流水线 ==========
    async startTaxAudit() {
        console.log('[TaxPipeline] startTaxAudit called');
        const state = window.ChatState?.state || window.ChatPage?.state;
        if (!state?.taskId) {
            if (window.ChatMessages?.addMessage) {
                window.ChatMessages.addMessage('请先上传文件。', 'assistant');
            }
            return;
        }

        // 检查是否有科目余额表（必填）
        const hasBalance = state.uploadedFiles.some(f => f.category === 'balance');
        if (!hasBalance) {
            if (window.ChatMessages?.addMessage) {
                window.ChatMessages.addMessage('⚠️ 请先上传科目余额表（必填）', 'assistant');
            }
            return;
        }

        const taxFirmName = (state.taxFirmName || '').trim();
        if (!taxFirmName) {
            if (window.ChatMessages?.addMessage) {
                window.ChatMessages.addMessage('⚠️ 请先填写税务师事务所名称', 'assistant');
            }
            return;
        }

        // ⭐ 配额检查
        const quotaResult = await window.ChatPipeline.checkQuotaBeforeStart();
        if (!quotaResult.allowed) {
            if (window.membership?.showQuotaExhaustedModal) {
                window.membership.showQuotaExhaustedModal(
                    'generate_workpaper',
                    quotaResult.message || '底稿生成配额已用完'
                );
            } else if (window.ChatMessages?.addMessage) {
                window.ChatMessages.addMessage(
                    `⚠️ ${quotaResult.message || '配额不足，无法生成底稿。请升级套餐或等待配额重置。'}`,
                    'assistant'
                );
            }
            return;
        }

        state.isProcessing = true;
        state.startTime = Date.now();
        state.lastStep = '';

        // 显示进度卡片
        if (window.ChatProgress?.show) {
            window.ChatProgress.show('tax');
            if (window.ChatProgress?.syncCompanyName) {
                window.ChatProgress.syncCompanyName();
            }
            window.ChatProgress.addLogLine('🚀 启用 OpenCPAi 引擎生成税审鉴证底稿...', 'info');
        }

        try {
            const response = await window.utils.fetchWithAuth(`${this.backendUrl}/api/run-tax-audit-pipeline`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    source: 'upload',
                    task_id: state.taskId,
                    company_name: state.companyName || '',
                    tax_firm_name: taxFirmName,
                    firm_name: state.firmName || '',
                    audit_end_date: state.auditDate || '',
                    skip_vba: false,
                }),
            });

            // 统一错误处理 (403套餐不足 / 429额度不足)
            if (await window.utils.handlePipelineError(response)) return;

            if (!response.ok) {
                const error = await response.json().catch(() => ({}));
                throw new Error(error.detail || window.utils.friendlyHttpError(response.status));
            }

            const data = await response.json();
            console.log('[TaxPipeline] 税审流水线启动:', data);

            if (window.ChatProgress) {
                window.ChatProgress.addLogLine('💰 OpenCPAi 税审引擎已启动，生成鉴证底稿中...', 'info');
                window.ChatProgress.startTimer();
                window.ChatProgress.startLogsAnimation?.();
            }

            // 使用通用轮询（task_type = 'tax_audit'）
            window.ChatPipeline.pollTaskStatus(state.taskId, 'tax_audit');

        } catch (error) {
            console.error('[TaxPipeline] 税审流水线启动失败:', error);
            if (window.ChatMessages?.addMessage) {
                window.ChatMessages.addMessage(`❌ 税审流水线启动失败：${error.message}`, 'assistant');
            }
            state.isProcessing = false;
            if (window.ChatProgress?.hide) {
                window.ChatProgress.hide();
            }
        }
    },

    // ========== 显示税审流水线结果 (统一财审卡片风格) ==========
    _showTaxAuditResult(data) {
        console.log('[TaxPipeline] _showTaxAuditResult called');
        const state = window.ChatState?.state || window.ChatPage?.state;
        const outputFiles = data.output_files || [];
        const taskId = data.task_id || state?.taskId || '';
        const backendUrl = this.backendUrl;

        // 计算耗时
        let elapsed = 0;
        if (data.elapsed_seconds && data.elapsed_seconds > 0) {
            elapsed = Math.round(data.elapsed_seconds);
        } else if (data.elapsed_time) {
            elapsed = Math.round(data.elapsed_time);
        } else if (state?.isProcessing && state?.startTime) {
            elapsed = Math.floor((Date.now() - state.startTime) / 1000);
        }
        // 存入 state 供分享海报读取
        if (state && elapsed > 0) state.elapsedSeconds = elapsed;
        const mins = Math.floor(elapsed / 60);
        const secs = (elapsed % 60).toString().padStart(2, '0');
        const timeStr = `${mins.toString().padStart(2, '0')}:${secs}`;

        const companyName = data.company_name || state?.companyName || '未知公司';
        const auditYear = data.audit_year || (new Date().getFullYear() - 1).toString();
        const displayName = `${companyName}(${auditYear})`;

        // 根据 output_files 判断哪些文件实际存在
        const fileTypes = new Set(outputFiles.map(f => f.type));
        const hasPreauditReport = fileTypes.has('preaudit_report');
        const hasWorkpaper = fileTypes.has('tax_workpaper');
        const hasCheckData = fileTypes.has('tax_check_data');

        // 警告信息
        const warnings = data.warnings || [];
        const errors = data.errors || [];
        let warningHtml = '';
        if (warnings.length > 0 || errors.length > 0) {
            const allIssues = [...errors.map(e => `❌ ${e}`), ...warnings.map(w => `⚠️ ${w}`)];
            warningHtml = `
                <div class="mb-4 p-3 bg-yellow-900/20 border border-yellow-500/20 rounded-xl">
                    <p class="text-sm text-yellow-400 mb-1">⚠ 注意事项：</p>
                    <div class="text-xs text-yellow-300/70 space-y-1">
                        ${allIssues.map(i => `<p>${i}</p>`).join('')}
                    </div>
                </div>`;
        }

        const resultHtml = ChatUI.botCard(`
                <!-- 成功图标 -->
                <div class="text-center mb-6">
                    <div class="w-16 h-16 mx-auto bg-green-500 rounded-full flex items-center justify-center mb-4 shadow-lg shadow-green-500/30">
                        <svg class="w-8 h-8 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="3" d="M5 13l4 4L19 7"></path>
                        </svg>
                    </div>
                    <h3 class="text-xl font-bold mb-2">🎉 税审底稿生成完成！</h3>
                    <p class="text-sm text-gray-400 flex items-center justify-center gap-2">
                        <span class="inline-block w-2 h-2 bg-green-500 rounded-full"></span>
                        总耗时: ${timeStr}
                    </p>
                </div>
                
                ${warningHtml}
                
                <!-- 下载卡片 (根据实际输出文件动态渲染) -->
                <div class="flex flex-col gap-3 mb-4">
                    ${hasPreauditReport ? `
                    <div class="group flex items-center gap-4 p-4 bg-zinc-800/80 rounded-xl border border-white/10">
                        <div class="w-12 h-12 flex-shrink-0 bg-teal-500 rounded-xl flex items-center justify-center shadow-lg">
                            <svg class="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"></path>
                            </svg>
                        </div>
                        <div class="flex-1 min-w-0">
                            <p class="font-bold text-sm text-white mb-1">预审检查明细</p>
                            <p class="text-xs text-gray-400 truncate">【预审检查报告】${displayName}.xlsx</p>
                        </div>
                        <div class="flex gap-2">
                            <button onclick="ChatResult.openExcelPreview('${taskId}', 'preaudit_report', '【预审检查报告】${displayName}.xlsx')"
                                    class="flex-shrink-0 w-10 h-10 flex items-center justify-center bg-teal-500/80 hover:bg-teal-500 rounded-lg transition-all" title="预览">
                                <svg class="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"></path>
                                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"></path>
                                </svg>
                            </button>
                            <a href="${getAuthUrl(`${backendUrl}/api/download-pipeline-file/${taskId}/preaudit_report`)}" target="_blank"
                               class="flex-shrink-0 w-10 h-10 flex items-center justify-center bg-teal-500 hover:bg-teal-600 rounded-lg transition-all" title="下载">
                                <svg class="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"></path>
                                </svg>
                            </a>
                        </div>
                    </div>` : ''}

                    ${hasWorkpaper ? `
                    <!-- 税审底稿 xlsm -->
                    <a href="${getAuthUrl(`${backendUrl}/api/download-pipeline-file/${taskId}/tax_workpaper`)}" target="_blank"
                       class="group flex items-center gap-4 p-4 bg-zinc-800/80 hover:bg-zinc-700/80 rounded-xl border border-white/10 transition-all">
                        <div class="w-12 h-12 flex-shrink-0 bg-blue-500 rounded-xl flex items-center justify-center shadow-lg">
                            <svg class="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"></path>
                            </svg>
                        </div>
                        <div class="flex-1 min-w-0">
                            <p class="font-bold text-sm text-white mb-1">税审底稿</p>
                            <p class="text-xs text-gray-400 truncate">【税审底稿】${displayName}.xlsm</p>
                        </div>
                        <div class="flex-shrink-0 w-10 h-10 flex items-center justify-center bg-blue-500 rounded-lg">
                            <svg class="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"></path>
                            </svg>
                        </div>
                    </a>` : ''}
                    
                    ${hasCheckData ? `
                    <!-- 税审检查数据 - 支持预览 -->
                    <div class="group flex items-center gap-4 p-4 bg-zinc-800/80 rounded-xl border border-white/10">
                        <div class="w-12 h-12 flex-shrink-0 bg-purple-500 rounded-xl flex items-center justify-center shadow-lg">
                            <svg class="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 17v-2m3 2v-4m3 4v-6m2 10H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"></path>
                            </svg>
                        </div>
                        <div class="flex-1 min-w-0">
                            <p class="font-bold text-sm text-white mb-1">税审检查数据</p>
                            <p class="text-xs text-gray-400 truncate">【税审检查数据】${displayName}.xlsx</p>
                        </div>
                        <div class="flex gap-2">
                            <button onclick="ChatResult.openExcelPreview('${taskId}', 'tax_check_data', '【税审检查数据】${displayName}.xlsx')"
                                    class="flex-shrink-0 w-10 h-10 flex items-center justify-center bg-purple-500/80 hover:bg-purple-500 rounded-lg transition-all" title="预览">
                                <svg class="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"></path>
                                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"></path>
                                </svg>
                            </button>
                            <a href="${getAuthUrl(`${backendUrl}/api/download-pipeline-file/${taskId}/tax_check_data`)}" target="_blank"
                               class="flex-shrink-0 w-10 h-10 flex items-center justify-center bg-purple-500 hover:bg-purple-600 rounded-lg transition-all" title="下载">
                                <svg class="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"></path>
                                </svg>
                            </a>
                        </div>
                    </div>` : ''}
                    
                    ${!hasPreauditReport && !hasWorkpaper && !hasCheckData ? `
                    <!-- 无文件提示 -->
                    <div class="p-4 bg-red-900/20 border border-red-500/20 rounded-xl text-center">
                        <p class="text-sm text-red-400">未找到输出文件，VBA处理可能失败</p>
                    </div>` : ''}
                </div>
                
                <!-- 底部按钮 -->
                <div class="grid grid-cols-3 gap-3 mt-4 max-w-lg mx-auto">
                    <button onclick="ChatResult.downloadAllFiles('tax')" class="flex items-center justify-center gap-2 px-4 py-3 bg-emerald-600 hover:bg-emerald-500 rounded-xl text-sm font-medium text-white transition-all shadow-lg shadow-emerald-600/20">
                        <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"></path>
                        </svg>
                        📦 下载全部
                    </button>
                    <button onclick="ChatResult.shareResult()" class="flex items-center justify-center gap-2 px-4 py-3 bg-gradient-to-r from-violet-600 to-blue-600 hover:from-violet-500 hover:to-blue-500 rounded-xl text-sm font-bold text-white transition-all shadow-lg shadow-violet-600/20">
                        <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8.684 13.342C8.886 12.938 9 12.482 9 12c0-.482-.114-.938-.316-1.342m0 2.684a3 3 0 110-2.684m0 2.684l6.632 3.316m-6.632-6l6.632-3.316m0 0a3 3 0 105.367-2.684 3 3 0 00-5.367 2.684zm0 9.316a3 3 0 105.368 2.684 3 3 0 00-5.368-2.684z"></path>
                        </svg>
                        分享好友
                    </button>
                    <button onclick="ChatInput.resetChat()" class="flex items-center justify-center px-4 py-3 bg-white/5 hover:bg-white/10 rounded-xl border border-white/10 text-sm text-gray-400 transition-all">
                        + 处理新文件
                    </button>
                </div>
                
                <!-- 下载有效期 -->
                <div class="text-xs text-gray-500 text-center mt-4 flex items-center justify-center gap-1.5">
                    <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" stroke-width="1.5"><path stroke-linecap="round" stroke-linejoin="round" d="M12 6v6h4.5m4.5 0a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                    下载有效期至 ${(() => { const d = new Date(); d.setDate(d.getDate() + 30); return d.toLocaleDateString('zh-CN', { year: 'numeric', month: 'long', day: 'numeric' }); })()}
                </div>
                
                <!-- 免责声明 -->
                <div class="text-xs text-gray-400 text-center mt-6 px-4 leading-relaxed border-t border-white/10 pt-4">
                    <span class="text-yellow-400 font-medium">⚠️ 免责声明：</span>本系统生成的税审鉴证底稿仅供参考，不构成专业意见。AI辅助生成的内容可能存在错误或遗漏，请注册会计师在使用前进行专业复核与判断。最终鉴证结论应由具有执业资格的专业人员负责。
                </div>
        `, { id: 'result-card', innerClass: 'flex-1 max-w-4xl bg-gradient-to-b from-gray-800/50 to-gray-900/50 rounded-2xl rounded-tl-sm p-6 border border-white/10' });

        const $messagesContainer = document.getElementById('messages-container');
        if ($messagesContainer) {
            $messagesContainer.insertAdjacentHTML('beforeend', resultHtml);
        }

        // 多次延迟滚动，确保高结果卡片完全进入视口
        if (window.ChatMessages?.scrollToBottom) {
            window.ChatMessages.scrollToBottom();
            setTimeout(() => window.ChatMessages.scrollToBottom(), 200);
            setTimeout(() => window.ChatMessages.scrollToBottom(), 600);
        }
    },
};

window.TaxPipeline = TaxPipeline;
