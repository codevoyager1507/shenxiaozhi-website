/**
 * feedback-drawer.js — 意见反馈右侧抽屉面板
 *
 * 功能:
 *   - 提交新反馈（类型 + 内容）
 *   - 展示最近反馈历史 + 管理员回复
 *   - 奖励规则说明
 *   - 数据衔接 /api/feedback + /api/feedback/my
 */
(function () {
    'use strict';

    let _loaded = false;

    const CAT_LABELS = {
        bug: '🐞 Bug 报告',
        feature: '💡 功能建议',
        question: '❓ 使用问题',
        other: '📝 其他',
        optimization_request: '⚙️ 优化建议',
        rating: '⭐ 评分',
    };

    const STATUS_LABELS = {
        pending: { text: '待处理', cls: 'bg-yellow-500/15 text-yellow-400' },
        processing: { text: '处理中', cls: 'bg-blue-500/15 text-blue-400' },
        resolved: { text: '已解决', cls: 'bg-green-500/15 text-green-400' },
        closed: { text: '已关闭', cls: 'bg-gray-500/15 text-gray-400' },
    };

    // ── 加载反馈历史 ──
    async function loadHistory() {
        const container = document.getElementById('fd-history-list');
        if (!container) return;
        container.innerHTML = '<p class="text-gray-500 text-center py-4 text-sm">加载中...</p>';

        try {
            const data = await window.utils.apiRequest('/feedback/my?page=1&page_size=5');
            _renderHistory(data.feedbacks || [], data.total || 0);
            _loaded = true;
        } catch (e) {
            console.error('[FeedbackDrawer] 加载失败:', e);
            container.innerHTML = '<p class="text-red-400 text-center py-4 text-sm">加载失败，请关闭后重试</p>';
        }
    }

    function _esc(s) {
        const d = document.createElement('div');
        d.textContent = s || '';
        return d.innerHTML;
    }

    function _renderHistory(feedbacks, total) {
        const container = document.getElementById('fd-history-list');
        if (!container) return;

        if (!feedbacks.length) {
            container.innerHTML = '<p class="text-gray-500 text-center py-4 text-sm">暂无反馈记录</p>';
            return;
        }

        container.innerHTML = feedbacks.map(f => {
            const cat = CAT_LABELS[f.category] || f.category;
            const st = STATUS_LABELS[f.status] || STATUS_LABELS.pending;
            const time = f.created_at ? new Date(f.created_at).toLocaleDateString('zh-CN') : '';
            const rewardTag = f.reward_granted
                ? `<span class="text-[10px] px-1.5 py-0.5 rounded bg-yellow-500/15 text-yellow-400">🎁 +${f.reward_days}天</span>`
                : '';

            let replyHtml = '';
            if (f.reply) {
                const replyTime = f.replied_at ? new Date(f.replied_at).toLocaleDateString('zh-CN') : '';
                replyHtml = `
                    <div class="mt-2 pl-3 border-l-2 border-blue-500/30">
                        <div class="text-[10px] text-blue-400 mb-0.5">管理员回复 ${_esc(replyTime)}</div>
                        <div class="text-xs text-gray-300">${_esc(f.reply)}</div>
                    </div>`;
            }

            return `
                <div class="rounded-lg bg-white/5 p-3 space-y-1.5">
                    <div class="flex items-center justify-between gap-2">
                        <span class="text-xs text-gray-400">${_esc(cat)}</span>
                        <div class="flex items-center gap-1.5">
                            ${rewardTag}
                            <span class="text-[10px] px-1.5 py-0.5 rounded ${st.cls}">${st.text}</span>
                        </div>
                    </div>
                    <div class="text-sm text-white truncate" title="${_esc(f.title)}">${_esc(f.title)}</div>
                    <div class="text-xs text-gray-500">${_esc(time)}</div>
                    ${replyHtml}
                </div>`;
        }).join('');

        if (total > 5) {
            container.innerHTML += `<a href="/settings/main.html#myfeedback" class="block text-center text-xs text-blue-400 hover:text-blue-300 py-2">查看全部 ${total} 条 →</a>`;
        }
    }

    // ── 提交反馈 ──
    async function submit() {
        const typeEl = document.getElementById('fd-type');
        const contentEl = document.getElementById('fd-content');
        const btn = document.getElementById('fd-submit-btn');
        if (!typeEl || !contentEl || !btn) return;

        const category = typeEl.value;
        const content = contentEl.value.trim();

        if (!category || !content) {
            window.utils?.showToast?.(content ? '请选择反馈类型' : '请填写反馈描述', 'warning');
            return;
        }

        btn.disabled = true;
        btn.textContent = '提交中...';

        const catLabels = { bug: 'Bug报告', feature: '功能建议', question: '使用问题', other: '其他' };
        try {
            await window.utils.apiRequest('/feedback', {
                method: 'POST',
                body: JSON.stringify({
                    category: category,
                    title: `[${catLabels[category] || category}] ${content.length > 60 ? content.substring(0, 60) + '…' : content}`,
                    content: content,
                    page_url: window.location.href,
                }),
            });

            btn.textContent = '✓ 提交成功';
            btn.classList.remove('from-blue-500', 'to-purple-500');
            btn.classList.add('bg-green-600');
            window.utils?.showToast?.('反馈已提交，感谢您的宝贵意见！', 'success');

            typeEl.value = '';
            contentEl.value = '';

            // 刷新历史
            _loaded = false;
            loadHistory();

            setTimeout(() => {
                btn.disabled = false;
                btn.textContent = '提交反馈';
                btn.classList.add('from-blue-500', 'to-purple-500');
                btn.classList.remove('bg-green-600');
            }, 2500);
        } catch (err) {
            window.utils?.showToast?.('提交失败: ' + (err.message || '网络错误'), 'error');
            btn.disabled = false;
            btn.textContent = '提交反馈';
        }
    }

    // ── 加载（首次打开时） ──
    function load() {
        if (_loaded) return;
        loadHistory();
    }

    function reload() {
        _loaded = false;
        loadHistory();
    }

    window.FeedbackDrawer = { load, reload, submit };
})();
