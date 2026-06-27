/**
 * channel-auth-state.js — 渠道页登录态按钮切换
 * 已登录用户隐藏"登录/免费试用"，显示"进入工作台"。
 */
(function () {
    'use strict';
    try {
        const auth = localStorage.getItem('opencpai_auth');
        const token = localStorage.getItem('access_token');
        if (!auth || !token) return;
        document.getElementById('channel-login-btn')?.classList.add('hidden');
        document.getElementById('channel-try-btn')?.classList.add('hidden');
        document.getElementById('channel-workspace-btn')?.classList.remove('hidden');
    } catch (_e) {
        /* noop */
    }
})();
