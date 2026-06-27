/**
 * OpenCPAi 反馈授权弹窗模块
 * feedback-consent-modal.js
 * ================================
 * 职责：
 *   1. 门控失败时：用户主动授权后向开发团队提交诊断数据
 *   2. 结果卡片满意度：一键 👍/👎 评分
 *   3. 复用 material-guide-overlay CSS 的遮罩 + 动画
 *
 * 调用方：
 *   - ChatQuality._renderDiagnosticCard() 的"反馈"按钮
 *   - AuditResult 的满意度图标
 *
 * 后端对接：POST /api/feedback
 * ================================
 */

const FeedbackConsentModal = {

    _overlayId: 'feedback-consent-overlay',

    /**
     * 显示门控反馈授权弹窗
     * @param {string} taskId - 当前任务ID
     * @param {Array} diagnosticActions - diagnostic_actions 数据
     * @param {Array} warnings - quality_warnings 数据
     */
    show(taskId, diagnosticActions, warnings) {
        console.log('[FeedbackConsent] show', { taskId, actions: diagnosticActions?.length, warnings: warnings?.length });

        // 避免重复创建
        if (document.getElementById(this._overlayId)) {
            document.getElementById(this._overlayId).classList.add('active');
            return;
        }

        const sharedItems = [];
        if (diagnosticActions?.length > 0) sharedItems.push('诊断场景与建议操作');
        if (warnings?.length > 0) sharedItems.push('质量警告类型与数量');
        sharedItems.push('任务ID（用于追踪问题）');

        const sharedHtml = sharedItems.map(item =>
            `<li class="flex items-center gap-2 text-sm text-gray-300">
                <span class="text-green-400 text-xs">✓</span>${this._escapeHtml(item)}
            </li>`
        ).join('');

        const html = `
        <div id="${this._overlayId}" class="material-guide-overlay active">
            <div class="material-guide-modal" style="max-width: 480px; padding: 1.5rem;">
                <button onclick="FeedbackConsentModal.hide()" class="absolute top-3 right-3 w-8 h-8 flex items-center justify-center rounded-full hover:bg-white/10 text-gray-400 hover:text-white transition-colors" aria-label="关闭">✕</button>
                <div class="mb-4">
                    <h3 class="text-lg font-bold text-white mb-1">📩 帮助我们优化</h3>
                    <p class="text-sm text-gray-400">提交本次任务的诊断信息，帮助开发团队改进处理逻辑。</p>
                </div>
                <div class="mb-4 p-3 rounded-lg bg-white/5 border border-white/10">
                    <p class="text-xs text-gray-500 mb-2 font-medium">将共享的信息：</p>
                    <ul class="space-y-1.5">${sharedHtml}</ul>
                </div>
                <div class="mb-4">
                    <label class="text-xs text-gray-400 mb-1.5 block font-medium">💬 您的意见（可选）</label>
                    <textarea id="feedback-user-message" rows="3" maxlength="1000" placeholder="遇到了什么问题？希望怎么改进？您的具体描述能帮助我们更快修复…"
                        class="w-full px-3 py-2 bg-white/5 rounded-lg border border-white/10 focus:border-blue-500/50 focus:outline-none text-sm text-gray-200 placeholder-gray-600 resize-none transition-colors"></textarea>
                    <p class="text-xs text-gray-600 mt-1 text-right"><span id="feedback-char-count">0</span>/1000</p>
                </div>
                <div class="mb-5 p-3 rounded-lg bg-emerald-500/5 border border-emerald-500/15">
                    <p class="text-xs text-emerald-300/80">
                        <span class="mr-1">🔒</span>不会共享：具体交易金额、客户名称、财务明细等敏感数据。
                    </p>
                </div>
                <div class="flex gap-3">
                    <button id="feedback-consent-confirm" class="flex-1 px-4 py-2.5 bg-blue-600 hover:bg-blue-500 rounded-xl text-sm font-medium text-white transition-all">
                        确认授权
                    </button>
                    <button onclick="FeedbackConsentModal.hide()" class="flex-1 px-4 py-2.5 bg-white/5 hover:bg-white/10 rounded-xl border border-white/10 text-sm text-gray-400 transition-all">
                        暂不需要
                    </button>
                </div>
            </div>
        </div>`;

        document.body.insertAdjacentHTML('beforeend', html);

        // 绑定字数统计
        document.getElementById('feedback-user-message')?.addEventListener('input', (e) => {
            const count = e.target.value.length;
            const counter = document.getElementById('feedback-char-count');
            if (counter) counter.textContent = count;
        });

        // 绑定确认按钮
        document.getElementById('feedback-consent-confirm')?.addEventListener('click', () => {
            this._submitDiagnosticFeedback(taskId, diagnosticActions, warnings);
        });
    },

    /**
     * 关闭弹窗
     */
    hide() {
        const overlay = document.getElementById(this._overlayId);
        if (overlay) {
            overlay.classList.remove('active');
            setTimeout(() => overlay.remove(), 300);
        }
    },

    /**
     * 提交诊断反馈到后端
     */
    async _submitDiagnosticFeedback(taskId, diagnosticActions, warnings) {
        console.log('[FeedbackConsent] submitting diagnostic feedback');
        const btn = document.getElementById('feedback-consent-confirm');
        if (btn) {
            btn.disabled = true;
            btn.textContent = '提交中...';
        }

        // 构建摘要内容（排除金额等敏感字段）
        const safeActions = (diagnosticActions || []).map(a => ({
            scenario: a.scenario,
            title: a.title,
            description: a.description,
            sheet_ref: a.sheet_ref,
            affected_items: a.impact?.affected_items,
        }));
        const safeWarnings = (warnings || []).map(w => ({
            level: w.level,
            category: w.category,
            title: w.title,
        }));

        const userMessage = document.getElementById('feedback-user-message')?.value?.trim() || '';

        const payload = {
            category: 'optimization_request',
            title: userMessage
                ? (userMessage.length > 80 ? userMessage.substring(0, 80) + '…' : userMessage)
                : `门控反馈: ${safeActions.length}项诊断, ${safeWarnings.length}项警告`,
            content: JSON.stringify({
                user_message: userMessage,
                diagnostic_actions: safeActions,
                quality_warnings: safeWarnings,
            }, null, 2),
            task_id: taskId || '',
        };

        try {
            const backendUrl = window.CONFIG?.backendUrl || '';
            const resp = await fetch(`${backendUrl}/api/feedback`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload),
            });
            if (resp.ok) {
                console.log('[FeedbackConsent] feedback submitted successfully');
                this._showSuccess();
            } else {
                console.error('[FeedbackConsent] submit failed', resp.status);
                this._showError();
            }
        } catch (err) {
            console.error('[FeedbackConsent] submit error', err);
            this._showError();
        }
    },

    /**
     * 提交满意度评分（从结果卡调用）
     * @param {string} taskId
     * @param {number} rating - 1=差 5=好
     */
    async submitRating(taskId, rating) {
        console.log('[FeedbackConsent] submitRating', { taskId, rating });
        const payload = {
            category: 'rating',
            title: `满意度评分: ${rating === 5 ? '👍' : '👎'}`,
            content: `用户对任务 ${taskId || 'unknown'} 评分 ${rating}/5`,
            task_id: taskId || '',
            rating: rating,
        };
        try {
            const backendUrl = window.CONFIG?.backendUrl || '';
            const resp = await fetch(`${backendUrl}/api/feedback`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload),
            });
            return resp.ok;
        } catch (err) {
            console.error('[FeedbackConsent] rating submit error', err);
            return false;
        }
    },

    /**
     * 替换弹窗内容为成功状态
     */
    _showSuccess() {
        const overlay = document.getElementById(this._overlayId);
        if (!overlay) return;
        const modal = overlay.querySelector('.material-guide-modal');
        if (modal) {
            modal.innerHTML = `
                <div class="text-center py-6">
                    <div class="w-14 h-14 mx-auto bg-green-500/20 rounded-full flex items-center justify-center mb-3">
                        <span class="text-2xl">✅</span>
                    </div>
                    <h3 class="text-lg font-bold text-white mb-2">感谢您的反馈！</h3>
                    <p class="text-sm text-gray-400 mb-4">开发团队将分析诊断数据并持续优化。</p>
                    <button onclick="FeedbackConsentModal.hide()" class="px-6 py-2.5 bg-white/10 hover:bg-white/15 rounded-xl text-sm text-gray-300 transition-all">
                        关闭
                    </button>
                </div>`;
        }
    },

    /**
     * 替换弹窗内容为失败状态
     */
    _showError() {
        const btn = document.getElementById('feedback-consent-confirm');
        if (btn) {
            btn.disabled = false;
            btn.textContent = '重试';
            btn.classList.add('bg-red-600', 'hover:bg-red-500');
            btn.classList.remove('bg-blue-600', 'hover:bg-blue-500');
        }
    },

    _escapeHtml(text) {
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    },
};

window.FeedbackConsentModal = FeedbackConsentModal;
