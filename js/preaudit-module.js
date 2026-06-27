/**
 * OpenCPAi 预审模块
 * preaudit-module.js
 * ================================
 * 职责：
 *   1. startFlow() — 预审入口（检查文件 → 弹确认卡 / 提示上传）
 *   2. execute() — 调用后端 /api/quick-preaudit → 轮询进度
 * 
 * 依赖：
 *   - window.ChatInput.showChatMode()
 *   - window.ChatInput._buildClassifiedFiles()
 *   - window.ChatMessages.addMessage()
 *   - window.ChatPipeline.pollTaskStatus()
 *   - window.utils.fetchWithAuth()
 *   - window.membership (配额检查)
 * ================================
 */

const PreauditModule = {

    /**
     * 预审入口：检查文件状态 → 弹确认卡或提示上传
     */
    startFlow() {
        console.log('[PreauditModule] startFlow');
        const state = window.ChatPage?.state || {};

        window.ChatInput?.showChatMode?.();

        if (window.ChatMessages?.addMessage) {
            window.ChatMessages.addMessage('📝 生成检查报告', 'user');
        }

        if (!state.uploadedFiles || state.uploadedFiles.length === 0) {
            if (window.ChatMessages?.addMessage) {
                window.ChatMessages.addMessage(
                    '📤 **请先上传文件**\n\n生成检查报告需要以下文件（至少上传科目余额表）：\n\n' +
                    '• 📊 科目余额表（必填）\n' +
                    '• 📋 序时账（可选）\n' +
                    '• 📑 财务报表（可选）\n' +
                    '• 📄 上年审计报告PDF（可选）\n\n' +
                    '点击左下角📎按钮上传文件。',
                    'assistant'
                );
            }

            if (state) {
                state.pendingPipelineType = 'preaudit';
            }

            setTimeout(() => {
                window.ChatInput?.$fileInput?.click();
            }, 500);
            return;
        }

        const classifiedFiles = window.ChatInput?._buildClassifiedFiles?.(state.uploadedFiles)
            || window.FileStaging?.buildClassifiedFiles?.(state.uploadedFiles) || {};
        const showFn = window.ChatResult?.showFileCardsUI?.bind?.(window.ChatResult)
            || window.ChatPage?.showFileCardsUI?.bind?.(window.ChatPage);
        if (showFn) {
            showFn(classifiedFiles, { pipelineType: 'preaudit' });
            console.log('[PreauditModule] → showFileCardsUI(preaudit)');
        }
    },

    /**
     * 执行预审：调用后端API → 轮询进度
     */
    async execute() {
        console.log('[PreauditModule] execute');
        const state = window.ChatPage?.state || {};
        const taskId = state.taskId;

        if (!taskId) {
            window.ChatMessages?.addMessage?.('❌ 错误：未找到任务ID，请重新上传文件', 'assistant');
            return;
        }

        // 配额检查
        const isLoggedIn = window.ChatAuth?.isLoggedIn ?? false;
        if (isLoggedIn && window.membership?.checkQuotaV2) {
            try {
                const quotaResult = await window.membership.checkQuotaV2(
                    window.membership.QuotaActions.PREAUDIT_CHECK
                );
                if (!quotaResult.allowed) {
                    if (window.membership?.showQuotaExhaustedModal) {
                        window.membership.showQuotaExhaustedModal('preaudit_check', quotaResult.message);
                    } else {
                        window.ChatMessages?.addMessage?.(
                            `⚠️ ${quotaResult.message || '预审检查配额不足'}`, 'assistant'
                        );
                    }
                    return;
                }
            } catch (error) {
                console.warn('[PreauditModule] 配额检查失败，继续执行:', error);
            }
        }

        document.querySelector('.task-confirm-card')?.remove();
        window.ChatMessages?.addMessage?.('🚀 启动预审检查流水线...', 'assistant');

        const backendUrl = window.CONFIG?.backendUrl || '';
        try {
            const response = await window.utils.fetchWithAuth(`${backendUrl}/api/quick-preaudit`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ task_id: taskId, mode: 'pro' })
            });

            if (response.status === 429) {
                const error = await response.json().catch(() => ({}));
                if (window.membership?.showQuotaExhaustedModal) {
                    window.membership.showQuotaExhaustedModal('preaudit_check', error.message);
                }
                return;
            }

            if (!response.ok) throw new Error(window.utils.friendlyHttpError(response.status));

            const data = await response.json();
            console.log('[PreauditModule] Response:', data);

            if (data.success) {
                window.ChatPipeline?.pollTaskStatus?.(taskId, 'quick_preaudit');
            } else {
                throw new Error(data.message || '启动失败');
            }
        } catch (error) {
            console.error('[PreauditModule] Error:', error);
            window.ChatMessages?.addMessage?.(`❌ 启动失败: ${error.message}`, 'assistant');
        }
    },
};

window.PreauditModule = PreauditModule;
