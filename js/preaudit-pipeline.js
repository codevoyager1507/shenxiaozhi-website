/**
 * OpenCPAi Chat 预审检查流水线模块
 * preaudit-pipeline.js
 * ================================
 * 职责：预审检查流水线启动、预审结果卡片、文档清洗结果
 * 从 chat-pipeline.js 拆分 (P4 模块化)
 * ================================
 */

const PreauditPipeline = {
    get backendUrl() {
        return window.ChatPipeline?.backendUrl || window.CONFIG?.backendUrl || '';
    },

    // ========== 演示模式（预审） ==========
    async startDemo() {
        console.log('[PreauditPipeline] startDemo called');
        const state = window.ChatState?.state || window.ChatPage?.state;

        if (window.ChatInput?.showChatMode) {
            window.ChatInput.showChatMode();
        }
        if (window.ChatMessages?.addMessage) {
            window.ChatMessages.addMessage('🔍 已进入演示模式，使用示例公司数据，启动预审检查引擎...', 'assistant');
        }

        state.companyName = '联信智擎（深圳）科技有限公司';
        state.auditDate = '2025/12/31';
        state.isProcessing = true;
        state.isDemo = true;
        state.startTime = Date.now();

        try {
            const response = await window.utils.fetchWithAuth(`${this.backendUrl}/api/run-preaudit-pipeline`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    source: 'demo',
                    mode: 'pro',
                    company_name: state.companyName,
                    audit_end_date: state.auditDate,
                }),
            });

            // 统一错误处理 (403套餐不足 / 429额度不足)
            if (await window.utils.handlePipelineError(response)) return;

            if (!response.ok) {
                const error = await response.json().catch(() => ({}));
                throw new Error(error.detail || window.utils.friendlyHttpError(response.status));
            }

            const data = await response.json();
            state.taskId = data.task_id;
            state.lastStep = '';

            // ⭐ 演示模式：立即在侧边栏创建 processing 状态的历史条目
            if (window.ChatSidebar?.createDemoEntry) {
                window.ChatSidebar.createDemoEntry({
                    task_id: data.task_id,
                    task_type: 'preaudit',
                    company_name: state.companyName,
                    audit_year: state.auditDate,
                });
            }

            state.uploadedFiles = [
                { name: '科目余额表', category: 'balance' },
            ];
            if (window.ChatInput?.updateUploadedFilesUI) {
                window.ChatInput.updateUploadedFilesUI();
            }

            if (window.ChatProgress) {
                window.ChatProgress.show('preaudit');
                window.ChatProgress.addLogLine('🔍 启动预审检查引擎...', 'info');
                window.ChatProgress.addLogLine(`📁 识别到 ${data.files?.length || 0} 个文件`, 'info');
                window.ChatProgress.startTimer();
                window.ChatProgress.startLogsAnimation();
            }

            // 使用通用轮询 (taskType = 'quick_preaudit')
            window.ChatPipeline.pollTaskStatus(state.taskId, 'quick_preaudit');

        } catch (error) {
            if (window.ChatMessages?.addMessage) {
                window.ChatMessages.addMessage(`❌ 预审检查引擎启动失败：${error.message}`, 'assistant');
            }
            state.isProcessing = false;
        }
    },

    // ========== 启动预审检查流水线 ==========
    async startPreaudit() {
        console.log('[PreauditPipeline] startPreaudit called');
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

        // ⭐ 配额检查（预审使用独立配额类型）
        const preauditAction = window.membership?.QuotaActions?.PREAUDIT_CHECK || 'preaudit_check';
        const quotaResult = await window.ChatPipeline.checkQuotaBeforeStart(preauditAction);
        if (!quotaResult.allowed) {
            if (window.membership?.showQuotaExhaustedModal) {
                window.membership.showQuotaExhaustedModal(
                    'preaudit_check',
                    quotaResult.message || '预审检查配额已用完'
                );
            } else if (window.ChatMessages?.addMessage) {
                window.ChatMessages.addMessage(
                    `⚠️ ${quotaResult.message || '预审检查配额不足，请升级套餐。'}`,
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
            window.ChatProgress.show('preaudit');
            if (window.ChatProgress?.syncCompanyName) {
                window.ChatProgress.syncCompanyName();
            }
            window.ChatProgress.addLogLine('🔍 启用 OpenCPAi 引擎生成预审检查报告...', 'info');
        }

        try {
            const response = await window.utils.fetchWithAuth(`${this.backendUrl}/api/quick-preaudit`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    task_id: state.taskId,
                    mode: 'pro',
                }),
            });

            // 统一错误处理 (403套餐不足 / 429额度不足)
            if (await window.utils.handlePipelineError(response)) return;

            if (!response.ok) {
                const error = await response.json().catch(() => ({}));
                throw new Error(error.detail || window.utils.friendlyHttpError(response.status));
            }

            console.log('[PreauditPipeline] 预审检查引擎已启动');

            if (window.ChatProgress?.addLogLine) {
                window.ChatProgress.addLogLine('📋 OpenCPAi 预审引擎已启动，生成检查报告中...', 'info');
            }

            // 使用通用轮询 (taskType = 'quick_preaudit')
            window.ChatPipeline.pollTaskStatus(state.taskId, 'quick_preaudit');

        } catch (error) {
            console.error('[PreauditPipeline] 预审检查启动失败:', error);
            if (window.ChatProgress?.hide) {
                window.ChatProgress.hide();
            }
            if (window.ChatMessages?.addMessage) {
                window.ChatMessages.addMessage(`❌ 预审检查启动失败：${error.message}`, 'assistant');
            }
            state.isProcessing = false;

            // 恢复按钮
            const btn = document.getElementById('btn-start-engine');
            if (btn) {
                btn.disabled = false;
                btn.style.opacity = '1';
                btn.style.cursor = 'pointer';
                btn.innerHTML = '<span>🔍</span><span>重新启动预审检查</span>';
            }
        }
    },

    // ========== 显示快速预审结果 (统一财审卡片风格) ==========
    _showQuickPreauditResult(data) {
        console.log('[PreauditPipeline] _showQuickPreauditResult called');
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
        const mins = Math.floor(elapsed / 60);
        const secs = (elapsed % 60).toString().padStart(2, '0');
        const timeStr = `${mins.toString().padStart(2, '0')}:${secs}`;

        const companyName = data.company_name || state?.companyName || '未知公司';
        const auditYear = data.audit_year || (new Date().getFullYear() - 1).toString();
        const displayName = `${companyName}(${auditYear})`;

        // output_files 是对象数组: [{type, name, path}]
        const preauditFile = outputFiles.find(f => f.type === 'preaudit_report')
            || outputFiles.find(f => f.type !== 'preaudit_pdf' && ((f.name || '').includes('预审检查') || (f.name || '').includes('预审复核')));
        const preauditFileName = preauditFile?.name || `【预审检查报告明细】${displayName}.xlsx`;

        // ⭐ PDF 主报告
        const preauditPdfFile = outputFiles.find(f => f.type === 'preaudit_pdf');
        const preauditPdfName = preauditPdfFile?.name || `【预审检查报告】${displayName}.pdf`;
        const hasPdf = !!preauditPdfFile;

        // ⭐ LLM科目推断折叠区块（提前构建，嵌入到结果卡片内）
        const llmSuggestions = (data.hints || {}).llm_km_suggestions || [];
        let llmSectionHtml = '';
        if (llmSuggestions.length > 0) {
            const _bodyId = `llm-km-body-${Date.now()}`;
            const _highCount = llmSuggestions.filter(s => s.confidence === 'high').length;
            const _midCount = llmSuggestions.filter(s => s.confidence === 'medium').length;
            const _rowsHtml = llmSuggestions.map(s => {
                const badge = s.confidence === 'high'
                    ? '<span class="px-1.5 py-0.5 rounded text-xs font-medium bg-green-500/20 text-green-400">高信心</span>'
                    : '<span class="px-1.5 py-0.5 rounded text-xs font-medium bg-yellow-500/20 text-yellow-400">中信心</span>';
                return `<tr class="border-b border-white/5">
                    <td class="py-1.5 pr-3 text-gray-300 text-xs font-mono">${s.code || ''}</td>
                    <td class="py-1.5 pr-3 text-white text-xs">${s.name || ''}</td>
                    <td class="py-1.5 pr-3 text-blue-300 text-xs font-mono">${s.suggested_oc_id || ''}</td>
                    <td class="py-1.5 pr-3 text-gray-300 text-xs">${s.llm_standard_name || ''}</td>
                    <td class="py-1.5">${badge}</td>
                </tr>`;
            }).join('');
            llmSectionHtml = `<div class="mt-3 rounded-xl border border-amber-500/30 bg-amber-950/20 overflow-hidden">
                    <button onclick="document.getElementById('${_bodyId}').classList.toggle('hidden'); this.querySelector('.chevron').classList.toggle('rotate-180')"
                            class="w-full flex items-center gap-2 px-4 py-3 text-left hover:bg-amber-500/10 transition-colors">
                        <span class="text-amber-400 text-base">🤖</span>
                        <div class="flex-1">
                            <span class="text-sm font-medium text-amber-300">AI辅助科目名称推断</span>
                            <span class="ml-2 text-xs text-amber-400/70">共 ${llmSuggestions.length} 条</span>
                            ${_highCount > 0 ? `<span class="ml-1.5 px-1.5 py-0.5 rounded bg-green-500/20 text-green-400 text-xs">${_highCount} 高信心</span>` : ''}
                            ${_midCount > 0 ? `<span class="ml-1 px-1.5 py-0.5 rounded bg-yellow-500/20 text-yellow-400 text-xs">${_midCount} 中信心</span>` : ''}
                        </div>
                        <span class="text-xs text-gray-500 mr-1">点击展开</span>
                        <svg class="chevron w-4 h-4 text-amber-400/60 transition-transform" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7"></path>
                        </svg>
                    </button>
                    <div id="${_bodyId}" class="hidden px-4 pb-4">
                        <p class="text-xs text-amber-300/70 mb-3">以下科目因名称不在OC标准字典中，AI自动推断了对应的标准科目代码。<strong class="text-amber-300">请人工复核后确认。</strong>详情已写入检查意见Sheet。</p>
                        <div class="overflow-x-auto">
                            <table class="w-full text-left">
                                <thead>
                                    <tr class="border-b border-white/10">
                                        <th class="pb-1.5 pr-3 text-xs text-gray-500 font-medium">科目编码</th>
                                        <th class="pb-1.5 pr-3 text-xs text-gray-500 font-medium">科目名称</th>
                                        <th class="pb-1.5 pr-3 text-xs text-gray-500 font-medium">推断OC代码</th>
                                        <th class="pb-1.5 pr-3 text-xs text-gray-500 font-medium">OC标准名称</th>
                                        <th class="pb-1.5 text-xs text-gray-500 font-medium">置信度</th>
                                    </tr>
                                </thead>
                                <tbody>${_rowsHtml}</tbody>
                            </table>
                        </div>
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
                    <h3 class="text-xl font-bold mb-2">🎉 预审检查报告生成完成！</h3>
                    <p class="text-sm text-gray-400 flex items-center justify-center gap-2">
                        <span class="inline-block w-2 h-2 bg-green-500 rounded-full"></span>
                        总耗时: ${timeStr}
                    </p>
                </div>
                
                <!-- 下载卡片 -->
                <div class="flex flex-col gap-3 mb-4">
                    ${hasPdf ? `
                    <!-- 预审检查报告 PDF（主报告）- 支持预览 -->
                    <div class="group flex items-center gap-4 p-4 bg-zinc-800/80 rounded-xl border border-white/10 oc-file-row">
                        <div class="w-12 h-12 flex-shrink-0 rounded-xl flex items-center justify-center shadow-lg" style="background:#ef4444">
                            <svg class="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z"></path>
                            </svg>
                        </div>
                        <div class="flex-1 min-w-0">
                            <p class="font-bold text-sm text-white mb-1">预审检查报告</p>
                            <p class="text-xs text-gray-400 truncate">${preauditPdfName}</p>
                        </div>
                        <div class="flex gap-2">
                            <button onclick="ChatResult.openPdfPreview('${taskId}', 'preaudit_pdf', '${preauditPdfName.replace(/'/g, "\\'")}')"
                                    class="flex-shrink-0 w-10 h-10 flex items-center justify-center rounded-lg transition-all" style="background:rgba(239,68,68,0.8)" title="预览">
                                <svg class="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"></path>
                                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"></path>
                                </svg>
                            </button>
                            <a href="${getAuthUrl(`${backendUrl}/api/download-pipeline-file/${taskId}/preaudit_pdf`)}" target="_blank"
                               class="flex-shrink-0 w-10 h-10 flex items-center justify-center rounded-lg transition-all" style="background:#ef4444" title="下载">
                                <svg class="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"></path>
                                </svg>
                            </a>
                        </div>
                    </div>
                    ` : ''}
                    <!-- 预审检查报告明细 (xlsx) - 支持预览 -->
                    <div class="group flex items-center gap-4 p-4 bg-zinc-800/80 rounded-xl border border-white/10 oc-file-row">
                        <div class="w-12 h-12 flex-shrink-0 bg-purple-500 rounded-xl flex items-center justify-center shadow-lg">
                            <svg class="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01"></path>
                            </svg>
                        </div>
                        <div class="flex-1 min-w-0">
                            <p class="font-bold text-sm text-white mb-1">预审检查明细</p>
                            <p class="text-xs text-gray-400 truncate">${preauditFileName}</p>
                        </div>
                        <div class="flex gap-2">
                            <button onclick="ChatResult.openExcelPreview('${taskId}', 'preaudit_report', '${preauditFileName.replace(/'/g, "\\'")}')"
                                    class="flex-shrink-0 w-10 h-10 flex items-center justify-center bg-purple-500/80 hover:bg-purple-500 rounded-lg transition-all" title="预览">
                                <svg class="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"></path>
                                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"></path>
                                </svg>
                            </button>
                            <a href="${getAuthUrl(`${backendUrl}/api/download-pipeline-file/${taskId}/preaudit_report`)}" target="_blank"
                               class="flex-shrink-0 w-10 h-10 flex items-center justify-center bg-purple-500 hover:bg-purple-600 rounded-lg transition-all" title="下载">
                                <svg class="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"></path>
                                </svg>
                            </a>
                        </div>
                    </div>
                </div>
                
                ${llmSectionHtml}
                
                <!-- 底部按钮 -->
                <div class="grid grid-cols-3 gap-3 mt-4 max-w-lg mx-auto">
                    <a href="${getAuthUrl(`${backendUrl}/api/download-pipeline-zip/${taskId}`)}" target="_blank"
                       class="flex items-center justify-center gap-2 px-4 py-3 bg-emerald-600 hover:bg-emerald-500 rounded-xl text-sm font-medium text-white transition-all shadow-lg shadow-emerald-600/20">
                        <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"></path>
                        </svg>
                        📦 下载全部
                    </a>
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
                    <span class="text-yellow-400 font-medium">⚠️ 免责声明：</span>本系统生成的预审检查报告仅供参考，不构成专业意见。AI辅助生成的内容可能存在错误或遗漏，请注册会计师在使用前进行专业复核与判断。
                </div>
        `, { id: 'result-card', innerClass: 'flex-1 max-w-4xl bg-gradient-to-b from-gray-800/50 to-gray-900/50 rounded-2xl rounded-tl-sm p-6 border border-white/10 oc-result-card' });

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

    // ========== 显示文档清洗结果 ==========
    _showCleanDocumentResult(data) {
        console.log('[PreauditPipeline] _showCleanDocumentResult called');
        const outputFiles = data.output_files || [];
        const taskId = data.task_id || '';

        let fileListHtml = '';
        if (outputFiles.length > 0) {
            fileListHtml = outputFiles.map(f => {
                const fileName = f.name || '未知文件';
                const fileType = f.type || 'balance_cleaned';
                const downloadUrl = `${this.backendUrl}/api/download-pipeline-file/${taskId}/${encodeURIComponent(fileType)}`;
                const authDownloadUrl = getAuthUrl(downloadUrl);
                const icon = (fileName.includes('余额表') || fileType.includes('balance')) ? '📊' :
                    (fileName.includes('序时账') || fileType.includes('journal')) ? '📋' :
                        (fileName.includes('报表') || fileType.includes('statement')) ? '📑' : '📄';
                return `<a href="${authDownloadUrl}" target="_blank" class="block px-3 py-2 bg-white/5 hover:bg-white/10 rounded-lg transition-all mb-1">${icon} ${fileName}</a>`;
            }).join('');
        }

        const cardHtml = `
<div class="result-card bg-gradient-to-br from-teal-900/30 to-cyan-900/30 border border-teal-500/30 rounded-2xl p-5 my-4 oc-result-card">
    <div class="flex items-center gap-3 mb-4">
        <div class="w-10 h-10 rounded-xl bg-teal-500/20 flex items-center justify-center text-2xl">✅</div>
        <div>
            <h3 class="font-semibold text-white">文档清洗完成</h3>
            <p class="text-sm text-gray-400">已转换为标准格式</p>
        </div>
    </div>
    
    <div class="p-3 bg-black/20 rounded-xl">
        <p class="text-sm text-gray-300 mb-2">📁 清洗后文件：</p>
        <div class="space-y-1">
            ${fileListHtml || '<p class="text-gray-500">无输出文件</p>'}
        </div>
    </div>
    
    <button onclick="ChatInput.resetChat()" 
            class="w-full mt-3 px-4 py-2 bg-white/5 hover:bg-white/10 rounded-xl text-sm text-gray-400 transition-all">
        + 处理新文件
    </button>
</div>`;

        if (window.ChatMessages?.addMessageHTML) {
            window.ChatMessages.addMessageHTML(cardHtml, 'assistant');
        }
    },
};

window.PreauditPipeline = PreauditPipeline;
