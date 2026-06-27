/**
 * OpenCPAi Chat 财审流水线模块
 * audit-pipeline.js
 * ================================
 * 职责：财审流水线启动、OCR重启、审计轮询、演示模式
 * 从 chat-pipeline.js 拆分 (P4 模块化)
 * ================================
 */

const AuditPipeline = {
    get backendUrl() {
        return window.ChatPipeline?.backendUrl || window.CONFIG?.backendUrl || '';
    },
    get pollInterval() {
        return window.ChatPipeline?.pollInterval || 2000;
    },

    // ========== 启动审计流水线 ==========
    async start() {
        console.log('[AuditPipeline] start called');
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

        // ⭐ 配额检查（在启动前）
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
            window.ChatProgress.show('audit');
            if (window.ChatProgress?.syncCompanyName) {
                window.ChatProgress.syncCompanyName();
            }
            window.ChatProgress.addLogLine('🚀 启动 OpenCPAi 引擎...', 'info');
        }

        try {
            const response = await window.utils.fetchWithAuth(`${this.backendUrl}/api/run-hybrid-pipeline`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    source: 'upload',
                    task_id: state.taskId,
                    mode: 'pro',
                    service_mode: state.serviceMode || 'audit',
                    company_name: state.companyName || '',
                    audit_end_date: state.auditDate || '2024/12/31',
                    firm_name: state.firmName || '',
                    tax_firm_name: state.taxFirmName || '',
                    report_type: state.reportType || '标准无保留意见',
                }),
            });

            // 统一错误处理 (403套餐不足 / 429额度不足)
            if (await window.utils.handlePipelineError(response)) return;

            if (!response.ok) {
                const error = await response.json().catch(() => ({}));
                throw new Error(error.detail || window.utils.friendlyHttpError(response.status));
            }

            if (window.ChatProgress) {
                window.ChatProgress.startTimer();
                window.ChatProgress.startLogsAnimation();
            }
            this.poll();

        } catch (error) {
            if (window.ChatProgress?.hide) {
                window.ChatProgress.hide();
            }
            if (window.ChatMessages?.addMessage) {
                window.ChatMessages.addMessage(`❌ 启动失败：${error.message}`, 'assistant');
            }
            state.isProcessing = false;

            const btn = document.getElementById('btn-start-engine');
            if (btn) {
                btn.disabled = false;
                btn.style.opacity = '1';
                btn.style.cursor = 'pointer';
                btn.style.background = '';
                btn.className = btn.className.replace('bg-green-800/30', '');
                btn.innerHTML = '<span>🚀</span><span>重新启动引擎</span>';
            }
        }
    },

    // ========== OCR 确认/跳过后重启流水线 ==========
    async restartAfterOcr() {
        console.log('[AuditPipeline] restartAfterOcr called');
        const state = window.ChatState?.state || window.ChatPage?.state;
        if (!state?.taskId) {
            if (window.ChatMessages?.addMessage) {
                window.ChatMessages.addMessage('⚠️ 无法重启：缺少任务 ID', 'assistant');
            }
            return;
        }

        state.isProcessing = true;
        state.startTime = Date.now();
        state.lastStep = '';

        if (window.ChatProgress?.show) {
            window.ChatProgress.show('audit');
            if (window.ChatProgress?.syncCompanyName) {
                window.ChatProgress.syncCompanyName();
            }
            window.ChatProgress.addLogLine('🔄 OCR 确认完成，重新启动引擎...', 'info');
        }

        try {
            const response = await window.utils.fetchWithAuth(`${this.backendUrl}/api/run-hybrid-pipeline`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    source: 'upload',
                    task_id: state.taskId,
                    mode: 'pro',
                    service_mode: state.serviceMode || 'audit',
                    company_name: state.companyName || '',
                    audit_end_date: state.auditDate || '2024/12/31',
                    firm_name: state.firmName || '',
                    tax_firm_name: state.taxFirmName || '',
                    report_type: state.reportType || '标准无保留意见',
                }),
            });

            // 统一错误处理 (403套餐不足 / 429额度不足)
            if (await window.utils.handlePipelineError(response)) return;

            if (!response.ok) {
                const error = await response.json().catch(() => ({}));
                throw new Error(error.detail || window.utils.friendlyHttpError(response.status));
            }

            if (window.ChatProgress) {
                window.ChatProgress.startTimer();
                window.ChatProgress.startLogsAnimation();
            }
            this.poll();
        } catch (error) {
            if (window.ChatProgress?.hide) window.ChatProgress.hide();
            if (window.ChatMessages?.addMessage) {
                window.ChatMessages.addMessage(`❌ 重启失败：${error.message}`, 'assistant');
            }
            state.isProcessing = false;
        }
    },

    // ========== 财审状态轮询 ==========
    async poll() {
        const state = window.ChatState?.state || window.ChatPage?.state;
        if (!state?.taskId) return;

        try {
            const response = await window.utils.fetchWithAuth(`${this.backendUrl}/api/status/${state.taskId}`);

            // 401 → token 过期，尝试刷新后重试
            if (response.status === 401) {
                console.warn('[AuditPipeline.poll] 401 unauthorized，尝试刷新token...');
                const refreshed = await window.utils?.refreshAccessToken?.();
                if (refreshed) {
                    console.info('[AuditPipeline.poll] token刷新成功，继续轮询');
                    return;
                }
                state.isProcessing = false;
                if (window.ChatProgress?.hide) window.ChatProgress.hide();
                if (window.ChatMessages?.addMessage) {
                    window.ChatMessages.addMessage('⚠️ 登录已过期，请刷新页面重新登录后继续。', 'assistant');
                }
                return;
            }

            const data = await response.json();
            const terminalFailedStatuses = new Set(['failed', 'not_found', 'error', 'cancelled', 'timeout', 'unknown']);

            // 动态更新公司名称
            if (data.company_name && data.company_name !== state.companyName) {
                state.companyName = data.company_name;
                const $companySpan = document.getElementById('progress-company');
                if ($companySpan) {
                    $companySpan.textContent = data.company_name;
                }
                if (window.ChatProgress?.addLogLine) {
                    window.ChatProgress.addLogLine(`🏢 公司: ${data.company_name}`, 'success');
                }
            }

            // 显示后端返回的真实步骤
            if (data.current_step && data.current_step !== state.lastStep) {
                state.lastStep = data.current_step;
                if (window.ChatProgress?.addLogLine) {
                    window.ChatProgress.addLogLine(`🔄 ${data.current_step}`, 'info');
                }
            }

            // 更新进度
            if (data.progress) {
                const bar = document.getElementById('progress-bar');
                const percent = document.getElementById('progress-percent');
                if (bar) bar.style.width = `${data.progress}%`;
                if (percent) percent.textContent = `${data.progress}%`;
            }

            if (data.status === 'completed') {
                state.isProcessing = false;
                if (window.ChatProgress) {
                    window.ChatProgress.stopLogsAnimation();
                    window.ChatProgress.addLogLine('✅ 处理完成！', 'success');
                    if (data.output_files && data.output_files.length > 0) {
                        window.ChatProgress.addLogLine(`📁 生成 ${data.output_files.length} 个文件`, 'success');
                    }
                    window.ChatProgress.updateProgress('complete', 100, '✅ 任务完成！');
                    window.ChatProgress.hide();
                }
                if (window.ChatResult?.showCompletedResult) {
                    window.ChatResult.showCompletedResult(data);
                }

                // ⭐ 显示剩余配额提示
                window.ChatPipeline.showRemainingQuotaHint();

                // ⭐ 根据 serviceMode 设置 pipelineType
                state.pipelineType = state.serviceMode || 'audit';

                // ⭐ 保存任务完成结果到消息
                let taskCompletedAdded = false;
                if (window.ChatMessages?.addMessage && data.outputs) {
                    window.ChatMessages.addMessage(
                        '任务完成，文件已生成',
                        'system',
                        {
                            type: 'task_completed',
                            pipeline_type: state.serviceMode || 'audit',
                            taskId: state.taskId,
                            outputs: data.outputs,
                            company_name: data.company_name,
                            audit_date: data.audit_date,
                            audit_year: data.audit_year,
                            elapsed_seconds: data.elapsed_seconds || null,
                        }
                    );
                    taskCompletedAdded = true;
                    console.log('[AuditPipeline] 已添加 task_completed 消息到 state');
                }

                // ⭐ 任务完成后自动保存到历史记录
                if (state.isDemo) {
                    // 演示模式：保存到 localStorage（不走 API，避免 task_history 外键缺失）
                    if (window.ChatSidebar?.saveDemoResult) {
                        window.ChatSidebar.saveDemoResult(data);
                        console.log('[AuditPipeline] 演示任务完成，已保存到演示历史');
                    }
                } else if (taskCompletedAdded && window.ChatSidebar?.saveCurrentSession) {
                    const title = data.company_name || state.companyName || '审计任务';
                    window.ChatSidebar.saveCurrentSession(title);
                    console.log('[AuditPipeline] 任务完成，已保存到历史记录（含 task_completed）');
                }
            } else if (data.status === 'partial') {
                state.isProcessing = false;
                if (window.ChatProgress) {
                    window.ChatProgress.stopLogsAnimation();
                    window.ChatProgress.updateProgress('complete', 100, '⚠️ 部分完成');
                    window.ChatProgress.hide();
                }
                // ⭐ TB解析失败 → 显示独立失败卡片
                if (window.ChatQuality?.isTbParseFailure && window.ChatQuality.isTbParseFailure(data)) {
                    const tbCardHtml = window.ChatQuality.renderTbFailureCard(data);
                    const $container = document.getElementById('messages-container');
                    if ($container) $container.insertAdjacentHTML('beforeend', tbCardHtml);
                } else if (window.ChatResult?.showPartialResult) {
                    window.ChatResult.showPartialResult(data);
                }
            } else if (data.status === 'paused_ocr_review') {
                state.isProcessing = false;
                if (window.ChatProgress) {
                    window.ChatProgress.stopLogsAnimation();
                    window.ChatProgress.hide();
                }
                if (window.ChatMessages?.addMessage) {
                    const warnMsg = data.ocr_warning
                        || `上年审计报告 OCR 质量不足（BS=${data.ocr_quality_bs || 0}项, IS=${data.ocr_quality_is || 0}项）`;
                    window.ChatMessages.addMessage(`⚠️ ${warnMsg}，请在弹出的校正面板中核对并修正数据。`, 'assistant');
                }
                if (window.OcrReviewPanel?.show) {
                    window.OcrReviewPanel.show(state.taskId);
                }
            } else if (terminalFailedStatuses.has(data.status)) {
                state.isProcessing = false;
                if (window.ChatProgress) {
                    window.ChatProgress.stopLogsAnimation();
                    window.ChatProgress.hide();
                }
                if (window.ChatMessages?.addMessage) {
                    const failMsg = data.status === 'not_found'
                        ? '任务状态未找到，可能已失效或服务已重启。'
                        : (data.error || `状态异常：${data.status}`);
                    window.ChatMessages.addMessage(`❌ 任务失败：${failMsg}`, 'assistant');
                }
            } else {
                if (window.ChatProgress?.simulateProgress) {
                    window.ChatProgress.simulateProgress();
                }
                setTimeout(() => this.poll(), this.pollInterval);
            }
        } catch (error) {
            setTimeout(() => this.poll(), this.pollInterval);
        }
    },

    // ========== 演示模式 ==========
    async startDemo() {
        console.log('[AuditPipeline] startDemo called');
        const state = window.ChatState?.state || window.ChatPage?.state;

        if (window.ChatInput?.showChatMode) {
            window.ChatInput.showChatMode();
        }
        if (window.ChatMessages?.addMessage) {
            window.ChatMessages.addMessage('🎯 已进入演示模式，使用示例公司数据，启动 OpenCPAi 引擎...', 'assistant');
        }

        state.companyName = '联信智擎（深圳）科技有限公司';
        state.auditDate = '2025/12/31';
        state.isProcessing = true;
        state.isDemo = true;  // ⭐ 标记演示模式，用于历史记录保存
        state.startTime = Date.now();

        try {
            const response = await window.utils.fetchWithAuth(`${this.backendUrl}/api/run-hybrid-pipeline`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    source: 'demo',
                    mode: 'pro',
                    service_mode: state.serviceMode || 'audit',
                    company_name: state.companyName,
                    audit_end_date: state.auditDate,
                    firm_name: '审小智会计师事务所（普通合伙）',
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
                    task_type: state.serviceMode || 'audit',
                    company_name: state.companyName,
                    audit_year: state.auditDate,
                });
            }

            state.uploadedFiles = [
                { name: '科目余额表', category: 'balance' },
                { name: '序时账', category: 'journal' },
            ];
            if (window.ChatInput?.updateUploadedFilesUI) {
                window.ChatInput.updateUploadedFilesUI();
            }

            if (window.ChatProgress) {
                window.ChatProgress.show('audit');
                window.ChatProgress.addLogLine('🚀 启动 OpenCPAi 引擎...', 'info');
                window.ChatProgress.addLogLine(`📁 识别到 ${data.files?.length || 0} 个文件`, 'info');
                window.ChatProgress.startTimer();
                window.ChatProgress.startLogsAnimation();
            }
            this.poll();

        } catch (error) {
            if (window.ChatMessages?.addMessage) {
                window.ChatMessages.addMessage(`❌ OpenCPAi 引擎启动失败：${error.message}`, 'assistant');
            }
            state.isProcessing = false;
        }
    },
};

window.AuditPipeline = AuditPipeline;
