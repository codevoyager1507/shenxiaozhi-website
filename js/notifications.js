/**
 * NotificationCenter - 通知中心前端模块
 * 
 * API: GET /api/v1/notifications, PUT /api/v1/notifications/{id}/read,
 *      PUT /api/v1/notifications/read-all, GET /api/v1/notifications/unread-count
 */
const NotificationCenter = {
    _polling: null,
    _open: false,

    init() {
        this.pollUnreadCount();
        this._polling = setInterval(() => this.pollUnreadCount(), 60000);
        document.addEventListener('click', (e) => {
            const wrapper = document.getElementById('notification-wrapper');
            if (wrapper && !wrapper.contains(e.target)) this.close();
        });
    },

    async pollUnreadCount() {
        try {
            const data = await window.utils.apiRequest('/v1/notifications/unread-count');
            const badge = document.getElementById('notification-badge');
            if (!badge) return;
            const count = data?.unread_count || 0;
            if (count > 0) {
                badge.textContent = count > 99 ? '99+' : count;
                badge.classList.remove('hidden');
                badge.classList.add('flex');
            } else {
                badge.classList.add('hidden');
                badge.classList.remove('flex');
            }
        } catch (_) { /* 未登录或网络错误 */ }
    },

    toggle() { this._open ? this.close() : this.open(); },

    async open() {
        const panel = document.getElementById('notification-panel');
        if (!panel) return;
        panel.classList.remove('hidden');
        this._open = true;
        await this.loadNotifications();
    },

    close() {
        const panel = document.getElementById('notification-panel');
        if (panel) panel.classList.add('hidden');
        this._open = false;
    },

    async loadNotifications() {
        try {
            const data = await window.utils.apiRequest('/v1/notifications?page=1&page_size=20');
            const list = document.getElementById('notification-list');
            if (!list) return;
            const items = data?.notifications || data?.items || [];
            if (items.length === 0) {
                list.innerHTML = '<div class="p-6 text-center text-gray-500 text-sm">🔔 暂无通知</div>';
                return;
            }
            list.innerHTML = items.map(n => this._renderItem(n)).join('');
        } catch (e) { console.warn('加载通知失败:', e); }
    },

    _renderItem(n) {
        const icons = {
            payment_success: '💰', payment_failed: '❌',
            subscription_expiring: '⏰', subscription_expired: '⚠️',
            quota_low: '📊', quota_exhausted: '🚫',
            refund_completed: '💸', system_announcement: '📢',
            feedback_replied: '💬', invite_success: '🎉',
            welcome: '✉️'
        };
        const icon = icons[n.event_type] || '🔔';
        const cls = n.is_read ? 'opacity-60' : '';
        const dot = n.is_read ? '' : '<span class="w-2 h-2 bg-accent-blue rounded-full flex-shrink-0"></span>';
        const time = this._relTime(n.created_at);
        return `<div class="p-3 hover:bg-white/5 cursor-pointer flex items-start gap-3 ${cls}" data-event="${n.event_type || ''}" data-payload='${JSON.stringify(n.data || {})}' onclick="NotificationCenter.markRead('${n.id}',this)">
            <span class="text-lg flex-shrink-0">${icon}</span>
            <div class="flex-1 min-w-0">
                <p class="text-sm font-medium truncate">${this._esc(n.title)}</p>
                <p class="text-xs text-gray-400 mt-0.5 line-clamp-2">${this._esc(n.content)}</p>
                <p class="text-xs text-gray-500 mt-1">${time}</p>
            </div>${dot}
        </div>`;
    },

    _esc(s) { const d = document.createElement('div'); d.textContent = s || ''; return d.innerHTML; },

    _relTime(iso) {
        if (!iso) return '';
        const d = (Date.now() - new Date(iso).getTime()) / 1000;
        if (d < 60) return '刚刚';
        if (d < 3600) return Math.floor(d / 60) + '分钟前';
        if (d < 86400) return Math.floor(d / 3600) + '小时前';
        if (d < 604800) return Math.floor(d / 86400) + '天前';
        return new Date(iso).toLocaleDateString('zh-CN');
    },

    async markRead(id, el) {
        try {
            await window.utils.apiRequest(`/v1/notifications/${id}/read`, { method: 'PUT' });
            if (el) { el.classList.add('opacity-60'); el.querySelector('.bg-accent-blue')?.remove(); }
            await this.pollUnreadCount();
            // 欢迎通知 → 弹出欢迎信
            if (el?.dataset?.event === 'welcome') {
                this.close();
                let _wNum = 0;
                try { _wNum = JSON.parse(el.dataset.payload || '{}').user_number || 0; } catch(e) {}
                if (window.WelcomeLetter) window.WelcomeLetter.show(_wNum);
            }
            // 反馈回复通知 → 跳转到"我的反馈"页面
            if (el?.dataset?.event === 'feedback_replied') {
                this.close();
                window.location.href = '/settings/main.html#my-feedback';
            }
        } catch (e) { console.warn('标记已读失败:', e); }
    },

    async markAllRead() {
        try {
            await window.utils.apiRequest('/v1/notifications/read-all', { method: 'PUT' });
            await this.loadNotifications();
            await this.pollUnreadCount();
            window.utils?.showToast?.('已全部标记为已读', 'success');
        } catch (e) {
            console.error('全部已读失败:', e);
            window.utils?.showToast?.('操作失败，请稍后重试', 'error');
        }
    }
};

window.NotificationCenter = NotificationCenter;
document.addEventListener('DOMContentLoaded', () => {
    setTimeout(() => { if (window.utils?.apiRequest) NotificationCenter.init(); }, 2000);
});
