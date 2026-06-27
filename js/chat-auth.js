/**
 * OpenCPAi Chat 页面认证模块
 * chat-auth.js
 * ================================
 * 处理 Chat 页面的登录、注册、登出等认证功能
 * ================================
 */

// Canvas roundRect polyfill（兼容旧版 Safari / WebView）
if (!CanvasRenderingContext2D.prototype.roundRect) {
    CanvasRenderingContext2D.prototype.roundRect = function (x, y, w, h, r) {
        r = Math.min(r, w / 2, h / 2);
        this.moveTo(x + r, y);
        this.lineTo(x + w - r, y); this.arcTo(x + w, y, x + w, y + r, r);
        this.lineTo(x + w, y + h - r); this.arcTo(x + w, y + h, x + w - r, y + h, r);
        this.lineTo(x + r, y + h); this.arcTo(x, y + h, x, y + h - r, r);
        this.lineTo(x, y + r); this.arcTo(x, y, x + r, y, r);
        this.closePath();
        return this;
    };
}

// ========== 套餐名称统一映射（V8 — 唯一定义点） ==========
const PLAN_DISPLAY_MAP = {
    FREE: '免费版', BASIC: '普通版', BASIC_MONTHLY: '普通版', BASIC_YEARLY: '普通版',
    PRO: '专业版', PRO_MONTHLY: '专业版', PRO_YEARLY: '专业版',
    PREMIUM: '尊享版', PREMIUM_MONTHLY: '尊享版', PREMIUM_YEARLY: '尊享版',
    TEAM: '旗舰版', TEAM_MONTHLY: '旗舰版', TEAM_YEARLY: '旗舰版',
    TRIAL: '试用版',
    PENDING: '待激活'
};

/** 获取套餐中文显示名。优先用后端返回的 plan 字段，回退到本地映射 */
function getPlanDisplayName(user) {
    if (!user) return '免费版';
    // 后端 /users/me 已返回 plan 中文名（如 "旗舰版"），直接用
    if (user.plan && user.plan !== 'FREE' && !user.plan.match(/^[A-Z_]+$/)) return user.plan;
    const tier = user.subscription_tier || 'FREE';
    return PLAN_DISPLAY_MAP[tier] || '免费版';
}

const ChatAuth = {
    // ========== 状态 ==========
    isLoggedIn: false,
    user: null,

    // ========== 配置 ==========
    get AUTH_KEY() {
        return window.CONFIG?.AUTH_KEY || 'opencpai_auth';
    },
    get TOKEN_KEY() {
        return window.CONFIG?.TOKEN_KEY || 'access_token';
    },
    get SMS_CODE_KEY() {
        return window.CONFIG?.SMS_CODE_KEY || 'sms_code_id';
    },
    get backendUrl() {
        return window.CONFIG?.backendUrl || '';
    },

    // ========== 初始化 ==========
    init() {
        // ⭐ 小程序 webview 传入 token 参数 → 自动注入 localStorage
        this._injectTokenFromUrl();
        this.checkAuthState();
        this.bindEvents();
        console.log('[ChatAuth] Initialized');
    },

    // ========== 从 URL 注入 token（小程序 web-view 场景）==========
    _injectTokenFromUrl() {
        try {
            const params = new URLSearchParams(window.location.search);
            const urlToken = params.get('token');
            const bindPhone = params.get('bind_phone');
            if (!urlToken) return;

            // 写入 localStorage（与正常登录一致）
            localStorage.setItem(this.TOKEN_KEY, urlToken);

            // 从 JWT payload 恢复基本用户信息
            const payload = JSON.parse(atob(urlToken.split('.')[1]));
            const email = payload.sub || payload.email || '';
            const userInfo = {
                email: email,
                name: email ? email.split('@')[0] : '用户'
            };
            localStorage.setItem(this.AUTH_KEY, JSON.stringify(userInfo));

            // 清除 URL 中的敏感参数（安全：防止泄露到 Referer / 浏览器历史）
            params.delete('token');
            params.delete('bind_phone');
            const cleanUrl = params.toString()
                ? `${window.location.pathname}?${params}`
                : window.location.pathname;
            window.history.replaceState({}, '', cleanUrl);

            console.log('[ChatAuth] 已从URL注入token');

            // 微信登录后立即弹出完成注册弹窗（同步，不等异步检测）
            if (bindPhone === '1') {
                this._pendingReg = true;
                console.log('[ChatAuth] 微信新用户登录，立即显示完成注册弹窗');
                // DOM 已准备好（script 在 modal HTML 之后加载）
                const modal = document.getElementById('complete-reg-modal');
                if (modal) modal.style.display = 'flex';
            }
        } catch (e) {
            console.warn('[ChatAuth] URL token注入失败:', e);
        }
    },

    // ========== 检查登录状态 ==========
    checkAuthState() {
        let auth = localStorage.getItem(this.AUTH_KEY);
        const token = localStorage.getItem(this.TOKEN_KEY);

        // ⭐ JWT Token 过期 → 尝试静默刷新（支持 localStorage 和 Cookie 双来源）
        if (token && window.utils?.isTokenExpired?.(token)) {
            console.log('[ChatAuth] Token已过期，尝试静默刷新...');
            // 异步刷新，刷新成功后重新检查状态
            window.utils.refreshAccessToken().then(refreshed => {
                if (refreshed) {
                    console.log('[ChatAuth] 静默刷新成功');
                    this.checkAuthState();  // 用新token重新走一遍
                    // ⭐ 修复：init时token过期导致isLoggedIn=false，sidebar走了localStorage路径
                    // token刷新成功后重新加载侧边栏历史记录
                    window.ChatSidebar?.loadChatHistory?.();
                } else {
                    console.warn('[ChatAuth] 刷新失败，清除登录态');
                    this._clearAuthState();
                }
            });
            return;  // 等待异步刷新完成
        }

        // ⭐ 有有效token但缺少auth信息时，自动从JWT恢复登录态
        // 场景：从独立注册/登录页跳转过来，只设置了token未设置auth
        if (token && !auth) {
            try {
                const payload = JSON.parse(atob(token.split('.')[1]));
                const email = payload.sub || payload.email || '';
                const userInfo = {
                    email: email,
                    name: email ? email.split('@')[0] : '用户'
                };
                localStorage.setItem(this.AUTH_KEY, JSON.stringify(userInfo));
                auth = localStorage.getItem(this.AUTH_KEY);
                console.log('[ChatAuth] 已从JWT自动恢复登录态:', userInfo.email);

                // 异步获取完整用户信息并更新
                this._fetchAndUpdateUserInfo();
            } catch (e) {
                console.warn('[ChatAuth] JWT解码失败，清除无效token');
                localStorage.removeItem(this.TOKEN_KEY);
            }
        }

        this.isLoggedIn = !!(auth && token);

        if (auth) {
            try {
                this.user = JSON.parse(auth);
            } catch (e) {
                this.user = null;
            }
        }

        this.updateUI();

        // ⭐ 已登录用户也异步刷新数据（确保套餐等级实时准确）
        if (this.isLoggedIn) {
            this._fetchAndUpdateUserInfo();
        }
    },

    // ========== 清除登录态（内部方法） ==========
    _clearAuthState() {
        localStorage.removeItem(this.AUTH_KEY);
        localStorage.removeItem(this.TOKEN_KEY);
        localStorage.removeItem('refresh_token');
        this.isLoggedIn = false;
        this.user = null;
        this.updateUI();
    },

    // ========== 异步获取完整用户信息（直接调 API，绕过缓存） ==========
    async _fetchAndUpdateUserInfo() {
        try {
            const token = localStorage.getItem(this.TOKEN_KEY);
            if (!token) return;
            const response = await fetch(`${this.backendUrl}/api/auth/users/me`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            if (response.ok) {
                const user = await response.json();
                const userInfo = {
                    email: user.email || '',
                    name: user.nickname || user.email?.split('@')[0] || user.phone || '用户',
                    phone: user.phone || '',
                    id: user.id || '',
                    plan: user.plan || '免费版',
                    subscription_tier: user.subscription_tier || 'FREE'
                };
                localStorage.setItem(this.AUTH_KEY, JSON.stringify(userInfo));
                // 清除 auth.js getCurrentUser() 的 1 小时缓存，防止旧套餐数据残留
                localStorage.removeItem('user_info');
                this.user = userInfo;
                this.updateUI();
                console.log('[ChatAuth] 用户信息已更新:', userInfo.name, '套餐:', getPlanDisplayName(userInfo));

                // ⭐ PENDING 用户 → 强制弹出完成注册弹窗
                if (userInfo.subscription_tier === 'PENDING') {
                    console.log('[ChatAuth] 检测到 PENDING 用户，弹出注册完成弹窗');
                    this._pendingReg = true;
                    if (window.CompleteReg) {
                        window.CompleteReg.show();
                    } else {
                        const modal = document.getElementById('complete-reg-modal');
                        if (modal) modal.style.display = 'flex';
                    }
                    return; // 不继续加载邀请等模块
                }

                // PENDING 解除后恢复正常 UI
                if (this._pendingReg) {
                    this._pendingReg = false;
                }

                // ⭐ 登录态确认后检查待处理邀请（兜底：登录页检查可能未触发）
                this._checkPendingInvitations();

                // ⭐ 加载邀请统计（侧边栏邀请按钮徽章）
                this._loadInviteBadge();
            }
        } catch (e) {
            console.warn('[ChatAuth] 获取用户信息失败:', e.message);
        }
    },

    // ========== 处理 401 未授权（全局） ==========
    handle401() {
        console.warn('[ChatAuth] 收到401，跳转登录页');
        this._clearAuthState();
        // 被其他设备踢下线时显示友好提示
        if (window._kickedByNewDevice) {
            window._kickedByNewDevice = false;
            alert('您的账号已在其他设备登录，当前设备已下线。如非本人操作，请立即修改密码。');
        }
        setTimeout(() => this.openModal('login'), 300);
    },

    // ========== 检查待处理团队邀请（聊天页兜底） ==========
    async _checkPendingInvitations() {
        try {
            // 每 5 分钟最多检查一次，避免反复弹窗但也不能永久屏蔽
            const lastCheck = parseInt(sessionStorage.getItem('invitation_checked_at') || '0', 10);
            if (Date.now() - lastCheck < 5 * 60 * 1000) return;
            const result = await window.utils.apiRequest('/org/my-pending-invitations');
            sessionStorage.setItem('invitation_checked_at', String(Date.now()));
            const invitations = result?.invitations || [];
            if (invitations.length === 0) return;

            console.log('[ChatAuth] 发现待处理邀请:', invitations.length, '条');
            const inv = invitations[0];
            // 复用 auth.js 的弹窗（如果可用）或内联创建
            if (window.auth?.showInvitationDialog) {
                await window.auth.showInvitationDialog(inv);
            } else {
                this._showInviteDialog(inv);
            }
        } catch (e) {
            console.warn('[ChatAuth] 检查邀请失败:', e.message);
        }
    },

    _showInviteDialog(inv) {
        if (document.getElementById('invitation_dialog_overlay')) return;
        const esc = (s) => s ? s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;') : '';
        const roleName = { ADMIN: '管理员', MEMBER: '成员', GUEST: '访客' }[inv.role] || inv.role;
        const expDate = inv.expires_at ? new Date(inv.expires_at).toLocaleDateString('zh-CN') : '-';
        const orgName = inv.org_name || '团队';

        const overlay = document.createElement('div');
        overlay.id = 'invitation_dialog_overlay';
        overlay.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.6);display:flex;align-items:center;justify-content:center;z-index:10000;';
        overlay.innerHTML = `
        <div style="background:#1e1e2e;border:1px solid rgba(255,255,255,0.15);border-radius:16px;padding:32px;max-width:400px;width:90%;text-align:center;color:#e0e0e0;">
            <div style="font-size:40px;margin-bottom:12px;">📨</div>
            <h3 style="font-size:18px;font-weight:600;margin-bottom:8px;">团队邀请</h3>
            <p style="color:#a0a0a0;font-size:14px;margin-bottom:16px;">
                <strong style="color:#e0e0e0;">${esc(orgName)}</strong> 邀请你加入团队
            </p>
            <div style="background:rgba(255,255,255,0.05);border-radius:8px;padding:12px;margin-bottom:20px;text-align:left;font-size:13px;color:#a0a0a0;">
                <div>角色: <span style="color:#e0e0e0;">${esc(roleName)}</span></div>
                <div>有效期至: <span style="color:#e0e0e0;">${esc(expDate)}</span></div>
            </div>
            <div style="display:flex;gap:12px;justify-content:center;">
                <button id="inv_decline_btn" style="padding:8px 20px;border-radius:8px;background:rgba(255,255,255,0.1);color:#a0a0a0;border:none;cursor:pointer;font-size:14px;">暂不加入</button>
                <button id="inv_accept_btn" style="padding:8px 20px;border-radius:8px;background:#3b82f6;color:#fff;border:none;cursor:pointer;font-size:14px;">接受邀请</button>
            </div>
        </div>`;
        document.body.appendChild(overlay);

        document.getElementById('inv_decline_btn').onclick = () => overlay.remove();
        document.getElementById('inv_accept_btn').onclick = async () => {
            const btn = document.getElementById('inv_accept_btn');
            btn.textContent = '加入中...';
            btn.disabled = true;
            try {
                const r = await window.utils.apiRequest('/org/invitations/' + inv.invitation_id + '/accept', { method: 'POST' });
                if (r?.success || r?.org_id) {
                    if (r.org_id) window.utils.setOrgId(r.org_id);
                    overlay.innerHTML = `<div style="background:#1e1e2e;border:1px solid rgba(255,255,255,0.15);border-radius:16px;padding:32px;max-width:400px;width:90%;text-align:center;color:#e0e0e0;">
                        <div style="font-size:40px;margin-bottom:12px;">🎉</div>
                        <h3 style="font-size:18px;font-weight:600;margin-bottom:8px;">加入成功!</h3>
                        <p style="color:#a0a0a0;font-size:14px;">你已加入 <strong style="color:#e0e0e0;">${esc(orgName)}</strong></p>
                        <button onclick="this.closest('#invitation_dialog_overlay').remove()" style="margin-top:16px;padding:8px 20px;border-radius:8px;background:#3b82f6;color:#fff;border:none;cursor:pointer;font-size:14px;">好的</button>
                    </div>`;
                }
            } catch (err) {
                window.utils?.showToast?.('接受邀请失败: ' + (err.message || ''), 'error');
                btn.textContent = '接受邀请';
                btn.disabled = false;
            }
        };
    },

    // ========== 显示/隐藏右侧边栏邀请按钮 ==========
    _updateSidebarInvite() {
        const item = document.getElementById('sidebar-invite-item');
        const divider = document.getElementById('sidebar-invite-divider');
        if (this.isLoggedIn) {
            if (item) item.style.display = '';
            if (divider) divider.style.display = '';
        } else {
            if (item) item.style.display = 'none';
            if (divider) divider.style.display = 'none';
        }
    },

    // ========== 加载邀请统计徽章（侧边栏） ==========
    async _loadInviteBadge() {
        try {
            const stats = await window.utils.apiRequest('/invite/stats');
            const badge = document.getElementById('sidebar-invite-badge');
            if (!badge) return;
            const count = stats?.total_invited || 0;
            if (count > 0) {
                badge.textContent = count;
                badge.style.display = '';
            } else {
                badge.style.display = 'none';
            }
        } catch (e) {
            console.warn('[ChatAuth] 加载邀请统计失败:', e.message);
        }
    },

    // ========== 更新 UI 显示 ==========
    updateUI() {
        // 更新 Guest 元素（未登录时显示）
        document.querySelectorAll('[data-auth="guest"]').forEach(el => {
            if (this.isLoggedIn) {
                // 登录后完全隐藏：移除所有flex相关类，添加!hidden强制隐藏
                el.classList.add('!hidden');
                el.classList.remove('flex', 'md:flex', 'md:block');
            } else {
                // 未登录时显示：移除!hidden
                el.classList.remove('!hidden');
                // 根据原始响应式标记恢复，保持移动端隐藏
                const originalFlex = el.dataset.originalFlex;
                const originalDisplay = el.dataset.originalDisplay;
                if (originalDisplay === 'hidden') {
                    // 明确标记为始终隐藏的元素，保持隐藏
                    el.classList.add('hidden');
                } else if (originalFlex === 'md:flex') {
                    // 导航链接：保持 hidden + md:flex（仅桌面端显示）
                    el.classList.add('hidden', 'md:flex');
                } else if (originalDisplay === 'md:block') {
                    // 注册按钮：保持 hidden + md:block（仅桌面端显示）
                    el.classList.add('hidden', 'md:block');
                } else if (originalDisplay === 'block') {
                    // 登录按钮：全端显示
                    el.classList.remove('hidden');
                } else if (el.classList.contains('items-center') || el.tagName === 'DIV') {
                    el.classList.remove('hidden');
                    el.classList.add('flex');
                } else {
                    el.classList.remove('hidden');
                }
            }
        });

        // 更新 User 元素（登录后显示）
        document.querySelectorAll('[data-auth="user"]').forEach(el => {
            if (this.isLoggedIn) {
                // 桌面客户端内隐藏标记为 data-hide-in-desktop 的元素
                if (el.dataset.hideInDesktop === 'true' && window.isDesktopClient?.()) {
                    el.classList.add('hidden');
                    el.classList.remove('flex', 'md:flex', 'md:hidden');
                    return;
                }
                // 移除所有隐藏类（包括响应式 md:hidden），再按需恢复
                el.classList.remove('hidden', 'md:hidden');
                const originalFlex = el.dataset.originalFlex;
                if (originalFlex === 'md:flex') {
                    // 移动端隐藏 + 桌面端 flex 显示
                    el.classList.add('hidden', 'md:flex');
                } else if (el.classList.contains('items-center') || el.id === 'nav-privacy-badge') {
                    el.classList.add('flex');
                }
            } else {
                el.classList.add('hidden');
                el.classList.remove('flex', 'md:flex', 'md:hidden');
            }
        });

        // 更新用户头像和名称
        // 更新右侧边栏邀请按钮显示/隐藏
        this._updateSidebarInvite();

        if (this.isLoggedIn && this.user) {
            // 使用统一的用户显示名称函数
            const nickname = window.utils?.getUserDisplayName?.(this.user) || this.user.nickname || '用户';
            const initial = nickname.charAt(0).toUpperCase();
            const email = this.user.email || '';
            const phone = this.user.phone || '';
            // 菜单邮箱显示：邮箱 > 手机号 > 空
            const menuEmailDisplay = email || (phone ? phone : '');

            // 更新所有头像元素
            document.querySelectorAll('#nav-user-avatar').forEach(el => el.textContent = initial);

            // 更新侧边栏头像和名称
            const sidebarAvatar = document.getElementById('sidebar-user-avatar');
            const sidebarName = document.getElementById('sidebar-user-name');
            const menuAvatar = document.getElementById('menu-user-avatar');
            const menuName = document.getElementById('menu-user-name');
            const menuEmail = document.getElementById('menu-user-email');
            const mobileUserAvatar = document.getElementById('mobile-user-avatar');

            if (sidebarAvatar) sidebarAvatar.textContent = initial;
            if (sidebarName) sidebarName.textContent = nickname;
            if (menuAvatar) menuAvatar.textContent = initial;
            if (menuName) menuName.textContent = nickname;
            if (menuEmail) menuEmail.textContent = menuEmailDisplay;
            if (mobileUserAvatar) mobileUserAvatar.textContent = initial;

            // 更新侧边栏套餐显示（使用统一映射函数）
            const sidebarPlan = document.getElementById('sidebar-user-plan');
            if (sidebarPlan) {
                sidebarPlan.textContent = getPlanDisplayName(this.user);
            }

            // 更新升级按钮可见性：所有用户都显示升级按钮
            const upgradeBtn = document.querySelector('#sidebar-user-loggedin .nav-pricing-link');
            if (upgradeBtn) {
                upgradeBtn.style.display = '';
            }

            // 异步加载完整用户信息（包括头像URL等）
            this.loadFullUserInfo();
        }
    },

    // ========== 加载完整用户信息 ==========
    async loadFullUserInfo() {
        try {
            if (window.auth?.getCurrentUser) {
                const user = await window.auth.getCurrentUser();
                if (user) {
                    // 更新本地用户对象
                    this.user = { ...this.user, ...user };

                    // 使用统一的用户显示名称函数
                    const nickname = window.utils?.getUserDisplayName?.(user) || user.nickname || '用户';
                    const initial = nickname.charAt(0).toUpperCase();

                    // 更新显示
                    const sidebarAvatar = document.getElementById('sidebar-user-avatar');
                    const sidebarName = document.getElementById('sidebar-user-name');
                    const menuAvatar = document.getElementById('menu-user-avatar');
                    const menuName = document.getElementById('menu-user-name');
                    const menuEmail = document.getElementById('menu-user-email');

                    if (sidebarName) sidebarName.textContent = nickname;
                    if (menuName) menuName.textContent = nickname;
                    if (menuEmail) menuEmail.textContent = user.email || '';

                    // 更新侧边栏套餐显示（来自API实时数据，使用统一映射）
                    const sidebarPlan = document.getElementById('sidebar-user-plan');
                    if (sidebarPlan) {
                        sidebarPlan.textContent = getPlanDisplayName(user);
                    }

                    // 更新升级按钮可见性：所有用户都显示
                    const upgradeBtn = document.querySelector('#sidebar-user-loggedin .nav-pricing-link');
                    if (upgradeBtn) {
                        upgradeBtn.style.display = '';
                    }

                    // 同步清除 user_info 缓存
                    localStorage.removeItem('user_info');

                    // 如果有头像URL，使用图片
                    if (user.avatar_url) {
                        const imgHtml = `<img src="${user.avatar_url}" alt="${nickname}" class="w-full h-full rounded-full object-cover">`;
                        if (sidebarAvatar) sidebarAvatar.innerHTML = imgHtml;
                        if (menuAvatar) menuAvatar.innerHTML = imgHtml;
                    } else {
                        if (sidebarAvatar) sidebarAvatar.textContent = initial;
                        if (menuAvatar) menuAvatar.textContent = initial;
                    }
                }
            }
        } catch (error) {
            console.warn('[ChatAuth] 加载用户信息失败:', error);
        }
    },

    // ========== 绑定事件 ==========
    bindEvents() {
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                this.closeNavUserMenu();
            }
        });
    },

    // ========== 登录跳转（统一使用独立登录页，不再维护弹窗） ==========
    openModal(tab = 'login') {
        const target = tab === 'register' ? '/auth/register.html' : '/auth/login.html';
        window.location.href = `${target}?redirect=${encodeURIComponent(window.location.pathname)}`;
    },

    closeModal() {
        // 弹窗已移除，保留空方法兼容旧调用
    },





    // ========== 退出登录 ==========
    logout() {
        this.isLoggedIn = false;
        this.user = null;
        this.closeNavUserMenu();
        // 修复：旧实现未清除 refresh_token 且未调用后端，导致 NotificationCenter 轮询触发自动重新登录
        // 1. 先调后端 API 将 refresh_token 加入黑名单（fire-and-forget，不阻塞本地清理）
        const refreshToken = localStorage.getItem('refresh_token') || '';
        if (refreshToken && window.utils?.API_BASE_URL) {
            fetch(`${window.utils.API_BASE_URL}/v1/auth/logout`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                body: JSON.stringify({ refresh_token: refreshToken }),
            }).catch(() => { /* 忽略网络错误 */ });
        }
        // 2. 立即清除全部本地存储（不等后端响应）
        localStorage.removeItem(this.AUTH_KEY);
        localStorage.removeItem(this.TOKEN_KEY);
        localStorage.removeItem(this.SMS_CODE_KEY);
        localStorage.removeItem('refresh_token');
        localStorage.removeItem('trusted_device_token'); // 主动退出同步吊销可信设备静默重登
        localStorage.removeItem('org_id');
        localStorage.removeItem('user_info');
        localStorage.removeItem('current_org');
        // 3. 刷新当前页面回到访客状态（不跳登录页，避免点×又回来的困惑）
        this.updateUI();
        window.location.reload();
    },

    // ========== Logo 下拉菜单 ==========
    toggleLogoMenu() {
        const menu = document.getElementById('logo-dropdown-menu');
        if (menu) {
            menu.classList.toggle('hidden');
            if (!menu.classList.contains('hidden')) {
                setTimeout(() => {
                    document.addEventListener('click', this._closeLogoMenuOutside);
                }, 10);
            }
        }
    },

    closeLogoMenu() {
        document.getElementById('logo-dropdown-menu')?.classList.add('hidden');
        document.removeEventListener('click', this._closeLogoMenuOutside);
    },

    _closeLogoMenuOutside(e) {
        const menu = document.getElementById('logo-dropdown-menu');
        const btn = document.getElementById('logo-dropdown-btn');
        if (menu && !menu.contains(e.target) && !btn?.contains(e.target)) {
            ChatAuth.closeLogoMenu();
        }
    },

    // ========== Sidebar Logo 下拉菜单 ==========
    toggleSidebarLogoMenu() {
        const menu = document.getElementById('sidebar-logo-menu');
        if (menu) {
            menu.classList.toggle('hidden');
            if (!menu.classList.contains('hidden')) {
                setTimeout(() => {
                    document.addEventListener('click', this._closeSidebarLogoMenuOutside);
                }, 10);
            }
        }
    },

    closeSidebarLogoMenu() {
        document.getElementById('sidebar-logo-menu')?.classList.add('hidden');
        document.removeEventListener('click', this._closeSidebarLogoMenuOutside);
    },

    _closeSidebarLogoMenuOutside(e) {
        const menu = document.getElementById('sidebar-logo-menu');
        const btn = document.getElementById('sidebar-logo-btn');
        if (menu && !menu.contains(e.target) && !btn?.contains(e.target)) {
            ChatAuth.closeSidebarLogoMenu();
        }
    },

    // ========== 顶部导航用户菜单 ==========
    toggleNavUserMenu() {
        const menu = document.getElementById('nav-user-menu');
        if (menu) {
            menu.classList.toggle('hidden');
            if (!menu.classList.contains('hidden')) {
                setTimeout(() => {
                    document.addEventListener('click', this._closeNavUserMenuOutside);
                }, 10);
            }
        }
    },

    closeNavUserMenu() {
        document.getElementById('nav-user-menu')?.classList.add('hidden');
        document.removeEventListener('click', this._closeNavUserMenuOutside);
    },

    _closeNavUserMenuOutside(e) {
        const menu = document.getElementById('nav-user-menu');
        const btn = document.getElementById('nav-user-btn');
        if (menu && !menu.contains(e.target) && !btn?.contains(e.target)) {
            ChatAuth.closeNavUserMenu();
        }
    },

    // ========== 辅助函数 ==========
    showError(message) {
        const errorDiv = document.getElementById('auth-error-message');
        if (errorDiv) {
            errorDiv.textContent = message;
            errorDiv.classList.remove('hidden');
            setTimeout(() => errorDiv.classList.add('hidden'), 5000);
        }
    },

    showToast(message) {
        // 优先使用 UI 模块
        if (window.UI?.showToast) {
            window.UI.showToast(message, 'success');
            return;
        }

        // 回退到简单实现
        const toast = document.createElement('div');
        toast.className = 'fixed top-4 right-4 z-[100] bg-green-600 text-white px-4 py-2 rounded-lg shadow-lg';
        toast.textContent = message;
        document.body.appendChild(toast);
        setTimeout(() => {
            toast.style.opacity = '0';
            toast.style.transition = 'opacity 0.3s';
            setTimeout(() => toast.remove(), 300);
        }, 2000);
    }
};

// ========== 全局函数（向后兼容） ==========
window.openAuthModal = (tab) => ChatAuth.openModal(tab);
window.closeAuthModal = () => ChatAuth.closeModal();
window.handleLogout = () => ChatAuth.logout();
window.toggleLogoMenu = () => ChatAuth.toggleLogoMenu();
window.closeLogoMenu = () => ChatAuth.closeLogoMenu();
window.toggleSidebarLogoMenu = () => ChatAuth.toggleSidebarLogoMenu();
window.closeSidebarLogoMenu = () => ChatAuth.closeSidebarLogoMenu();
window.toggleNavUserMenu = () => ChatAuth.toggleNavUserMenu();
window.closeNavUserMenu = () => ChatAuth.closeNavUserMenu();

// ========== 邀请好友面板（右侧抽屉） ==========
window.openInvitePanel = () => {
    const drawer = document.getElementById('invite-drawer');
    if (drawer) {
        drawer.classList.remove('translate-x-full');
        drawer.classList.add('translate-x-0');
        document.getElementById('invite-drawer-backdrop')?.classList.remove('hidden');
        // 首次打开时加载数据
        window.InviteDrawer?.load?.();
    } else {
        // 降级：跳转到工作台邀请Tab
        window.location.href = '/wallet/#invite';
    }
};
window.closeInvitePanel = () => {
    const drawer = document.getElementById('invite-drawer');
    if (drawer) {
        drawer.classList.remove('translate-x-0');
        drawer.classList.add('translate-x-full');
        document.getElementById('invite-drawer-backdrop')?.classList.add('hidden');
    }
};

// ========== 意见反馈面板（右侧抽屉） ==========
window.openFeedbackPanel = () => {
    const drawer = document.getElementById('feedback-drawer');
    if (drawer) {
        drawer.classList.remove('translate-x-full');
        drawer.classList.add('translate-x-0');
        document.getElementById('feedback-drawer-backdrop')?.classList.remove('hidden');
        window.FeedbackDrawer?.load?.();
    } else {
        window.location.href = '/help/#feedback';
    }
};
window.closeFeedbackPanel = () => {
    const drawer = document.getElementById('feedback-drawer');
    if (drawer) {
        drawer.classList.remove('translate-x-0');
        drawer.classList.add('translate-x-full');
        document.getElementById('feedback-drawer-backdrop')?.classList.add('hidden');
    }
};

// ========== 暴露到全局 ==========
if (typeof window !== 'undefined') {
    window.ChatAuth = ChatAuth;
}
