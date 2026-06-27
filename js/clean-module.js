/**
 * OpenCPAi 清洗模块
 * clean-module.js
 * ================================
 * 职责：
 *   1. startFlow() — 清洗入口（检查文件 → 弹确认卡 / 提示上传）
 *   2. showConfirmCard() — 渲染清洗确认卡片
 *   3. execute() — 调用后端 /api/clean-document → 轮询进度
 * 
 * 依赖：
 *   - window.ChatInput (showChatMode, getFileIcon, $fileInput)
 *   - window.ChatMessages
 *   - window.ChatPipeline.pollTaskStatus()
 *   - window.utils.fetchWithAuth()
 * ================================
 */

const CleanModule = {

    /**
     * 清洗入口：检查文件状态 → 弹确认卡或提示上传
     */
    startFlow() {
        console.log('[CleanModule] startFlow');
        const state = window.ChatPage?.state || {};

        window.ChatInput?.showChatMode?.();

        if (window.ChatMessages?.addMessage) {
            window.ChatMessages.addMessage('🧹 清洗财务账套', 'user');
        }

        if (!state.uploadedFiles || state.uploadedFiles.length === 0) {
            if (window.ChatMessages?.addMessage) {
                window.ChatMessages.addMessage(
                    '📤 **请先上传需要清洗的文件**\n\n支持清洗以下类型：\n\n' +
                    '• 📊 科目余额表 → 标准8列格式\n' +
                    '• 📋 序时账 → 标准7列格式\n' +
                    '• 📑 财务报表 → 结构化数据\n\n' +
                    '点击左下角📎按钮上传文件。',
                    'assistant'
                );
            }
            setTimeout(() => {
                window.ChatInput?.$fileInput?.click();
            }, 500);
            return;
        }

        this.showConfirmCard(state);
    },

    /**
     * 渲染清洗确认卡片
     * @param {object} state - ChatPage state
     */
    showConfirmCard(state) {
        console.log('[CleanModule] showConfirmCard');
        const getIcon = window.ChatInput?.getFileIcon?.bind(window.ChatInput)
            || ((cat) => '📁');

        const fileList = (state.uploadedFiles || []).map(f =>
            `• ${getIcon(f.category)} ${f.name} (${f.category_cn || f.category})`
        ).join('\n');

        const cardHtml = `
<div class="task-confirm-card bg-gradient-to-br from-green-900/30 to-teal-900/30 border border-green-500/30 rounded-2xl p-5 my-4">
    <div class="flex items-center gap-3 mb-4">
        <div class="w-10 h-10 rounded-xl bg-green-500/20 flex items-center justify-center text-xl">🧹</div>
        <div>
            <h3 class="font-semibold text-white">清洗财务账套</h3>
            <p class="text-sm text-gray-400">自动识别文件类型并清洗为标准格式</p>
        </div>
    </div>
    
    <div class="mb-4 p-3 bg-black/20 rounded-xl">
        <p class="text-sm text-gray-300 mb-2">📁 待清洗文件：</p>
        <pre class="text-xs text-gray-400 whitespace-pre-wrap">${fileList}</pre>
    </div>
    
    <div class="flex gap-3">
        <button onclick="CleanModule.execute()" 
                class="flex-1 px-4 py-2.5 bg-gradient-to-r from-green-500 to-teal-500 hover:from-green-600 hover:to-teal-600 rounded-xl text-sm font-medium transition-all">
            🚀 开始清洗
        </button>
        <button onclick="this.closest('.task-confirm-card').remove()" 
                class="px-4 py-2.5 bg-white/10 hover:bg-white/20 rounded-xl text-sm transition-all">
            取消
        </button>
    </div>
</div>`;

        window.ChatMessages?.addMessageHTML?.(cardHtml, 'assistant');
    },

    /**
     * 执行清洗：调用后端API → 轮询进度
     */
    async execute() {
        console.log('[CleanModule] execute');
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
                    window.membership.QuotaActions.CLEAN_BALANCE
                );
                if (!quotaResult.allowed) {
                    if (window.membership?.showQuotaExhaustedModal) {
                        window.membership.showQuotaExhaustedModal('clean', quotaResult.message);
                    } else {
                        window.ChatMessages?.addMessage?.(
                            `⚠️ ${quotaResult.message || '今日文档清洗配额已用完'}`, 'assistant'
                        );
                    }
                    return;
                }
            } catch (error) {
                console.warn('[CleanModule] 配额检查失败，继续执行:', error);
            }
        }

        document.querySelector('.task-confirm-card')?.remove();
        window.ChatMessages?.addMessage?.('🧹 开始清洗文件...', 'assistant');

        const backendUrl = window.CONFIG?.backendUrl || '';
        try {
            const response = await window.utils.fetchWithAuth(`${backendUrl}/api/clean-document`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ task_id: taskId })
            });

            if (response.status === 429) {
                const error = await response.json().catch(() => ({}));
                if (window.membership?.showQuotaExhaustedModal) {
                    window.membership.showQuotaExhaustedModal('clean', error.message);
                }
                return;
            }

            if (!response.ok) throw new Error(window.utils.friendlyHttpError(response.status));

            const data = await response.json();
            console.log('[CleanModule] Response:', data);

            if (data.success) {
                window.ChatPipeline?.pollTaskStatus?.(taskId, 'clean_document');
            } else {
                throw new Error(data.message || '启动失败');
            }
        } catch (error) {
            console.error('[CleanModule] Error:', error);
            window.ChatMessages?.addMessage?.(`❌ 清洗失败: ${error.message}`, 'assistant');
        }
    },
};

window.CleanModule = CleanModule;
