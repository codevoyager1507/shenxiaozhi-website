/**
 * 工具函数模块
 * 
 * JWT Token 管理、API 请求封装、路由守卫
 */

// API 基础 URL — 智能判断环境
// 本地/局域网/opencpai.com：统一使用相对路径（前端与后端同源）
// www/chat/app.opencpai.com 均通过 CF Tunnel 直接由 FastAPI 提供，无需跨域
const _isLocalOrLan = (
    window.location.hostname === 'localhost' ||
    window.location.hostname === '127.0.0.1' ||
    /^(192\.168\.|10\.|172\.(1[6-9]|2[0-9]|3[01])\.)/.test(window.location.hostname) ||
    !window.location.hostname.includes('.') ||
    window.location.hostname.endsWith('opencpai.com')
);
const API_BASE_URL = _isLocalOrLan ? '/api' : 'https://api.opencpai.com/api';

let _refreshPromise = null;
let _trustedReloginPromise = null;

// ============ 持久化设备 ID ============
// 用于：同设备多会话去重（避免自己踢自己）+ 可信设备免验证码重登
function getDeviceId() {
    try {
        let id = localStorage.getItem('_oc_device_id');
        if (id && /^[A-Za-z0-9_-]{8,64}$/.test(id)) return id;
        if (window.crypto?.randomUUID) {
            id = crypto.randomUUID().replace(/-/g, '');
        } else if (window.crypto?.getRandomValues) {
            id = Array.from(crypto.getRandomValues(new Uint8Array(16)))
                .map(b => b.toString(16).padStart(2, '0')).join('');
        } else {
            id = 'fb' + Date.now().toString(16) + Math.random().toString(16).slice(2, 10);
        }
        localStorage.setItem('_oc_device_id', id);
        return id;
    } catch (e) {
        return '';
    }
}

// ============ 跨标签页 Token 同步 ============
// 当一个标签页 refresh 成功后，其他标签页通过 storage 事件感知新 token，
// 避免多标签页用旧 refresh_token 发请求触发 Reuse Detection（全部下线）。
window.addEventListener('storage', (e) => {
    if (e.key === 'access_token' && e.newValue) {
        // 其他标签页已刷新成功，当前标签页直接使用新 token
        console.log('[Auth] 跨标签页 token 同步');
    }
    if (e.key === 'access_token' && !e.newValue) {
        // 其他标签页已登出，当前标签页也清理
        localStorage.removeItem('refresh_token');
        localStorage.removeItem('org_id');
        localStorage.removeItem('opencpai_auth');
    }
});

// ============ Token 管理 ============

function getToken() {
    return localStorage.getItem('access_token');
}

function setToken(token) {
    localStorage.setItem('access_token', token);
}

function removeToken() {
    localStorage.removeItem('access_token');
}

function getRefreshToken() {
    return localStorage.getItem('refresh_token');
}

function setRefreshToken(token) {
    if (token) localStorage.setItem('refresh_token', token);
}

function removeRefreshToken() {
    localStorage.removeItem('refresh_token');
}

function isTokenExpired(token) {
    if (!token) return true;

    try {
        const payload = JSON.parse(atob(token.split('.')[1]));
        const exp = payload.exp * 1000; // 转换为毫秒
        return Date.now() >= exp;
    } catch (e) {
        return true;
    }
}

// ============ Org ID 管理 ============

function getOrgId() {
    return localStorage.getItem('org_id');
}

function setOrgId(orgId) {
    localStorage.setItem('org_id', orgId);
}

function removeOrgId() {
    localStorage.removeItem('org_id');
}

// ============ API 请求封装 ============

async function refreshAccessToken() {
    if (_refreshPromise) {
        return _refreshPromise;
    }

    _refreshPromise = (async () => {
        try {
            // ── 跨标签页防并发 ──
            // 检查是否有其他标签页刚刚完成刷新（2秒内）
            const lastRefresh = localStorage.getItem('_token_refresh_at');
            if (lastRefresh && (Date.now() - parseInt(lastRefresh, 10)) < 2000) {
                // 其他标签页刚刷新过，直接使用 localStorage 中的新 token
                const freshToken = getToken();
                if (freshToken && !isTokenExpired(freshToken)) {
                    console.log('[Auth] 使用其他标签页刷新的 token');
                    return true;
                }
            }

            // 优先使用 localStorage 中的 refresh_token，兜底用 Cookie
            const storedRefresh = getRefreshToken() || '';
            if (!storedRefresh) {
                console.warn('[Auth] 无 refresh_token，无法刷新');
                return false;
            }

            const response = await fetch(`${API_BASE_URL}/v1/auth/refresh`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'X-Device-Id': getDeviceId(),
                },
                credentials: 'include',
                body: JSON.stringify({ refresh_token: storedRefresh }),
            });

            if (!response.ok) {
                console.warn('[Auth] Refresh 失败:', response.status);
                // 检查是否被其他设备踢下线
                const kickedReason = response.headers.get('X-Kicked-Reason');
                if (kickedReason === 'new_device_login') {
                    console.warn('[Auth] 账号在其他设备登录，当前设备被踢下线');
                    removeRefreshToken();
                    // 可信设备静默重登（30天内通过过短信验证的设备免验证码）
                    if (await trustedReLogin()) {
                        try {
                            showToast('您的账号在另一台设备登录过，本设备已自动恢复登录', 'info', 5000);
                        } catch (e) { /* 非页面环境忽略 */ }
                        return true;
                    }
                    // 通知用户
                    window._kickedByNewDevice = true;
                    return false;
                }
                // 不立即清除 refresh_token — 可能是其他标签页已 rotate 导致的
                // 等 500ms 再检查：如果 access_token 已被其他标签页更新就算成功
                await new Promise(r => setTimeout(r, 500));
                const retryToken = getToken();
                if (retryToken && !isTokenExpired(retryToken)) {
                    console.log('[Auth] 其他标签页已完成刷新，使用新 token');
                    return true;
                }
                // 最后兑底：可信设备静默重登（覆盖同设备会话被替换等场景）
                if (await trustedReLogin()) {
                    return true;
                }
                removeRefreshToken();
                return false;
            }

            const data = await response.json();
            if (!data?.access_token) {
                return false;
            }

            // 保存新的 access_token + rotated refresh_token
            setToken(data.access_token);
            if (data.refresh_token) {
                setRefreshToken(data.refresh_token);
            }
            // 记录刷新时间戳，让其他标签页知道
            localStorage.setItem('_token_refresh_at', String(Date.now()));
            console.log('[Auth] Token 刷新成功');
            return true;
        } catch (error) {
            console.error('[Auth] Refresh token failed:', error);
            return false;
        } finally {
            _refreshPromise = null;
        }
    })();

    return _refreshPromise;
}

/**
 * 可信设备静默重登
 * 设备在 30 天内通过过短信验证（登录时后端签发 trusted_device_token），
 * 被踢下线/会话失效后可凭该令牌静默换取新 token，免重复输入验证码。
 * @returns {Promise<boolean>} 是否成功恢复登录
 */
async function trustedReLogin() {
    if (_trustedReloginPromise) {
        return _trustedReloginPromise;
    }
    _trustedReloginPromise = (async () => {
        try {
            const trustedToken = localStorage.getItem('trusted_device_token');
            if (!trustedToken) return false;
            const deviceId = getDeviceId();
            if (!deviceId) return false;

            const resp = await fetch(`${API_BASE_URL}/auth/trusted-login`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'X-Device-Id': deviceId,
                },
                credentials: 'include',
                body: JSON.stringify({ trusted_token: trustedToken, device_id: deviceId }),
            });

            if (!resp.ok) {
                if (resp.status === 401 || resp.status === 400) {
                    // 凭证已失效，清除后下次走验证码登录
                    localStorage.removeItem('trusted_device_token');
                }
                console.warn('[Auth] 可信设备重登失败:', resp.status);
                return false;
            }

            const data = await resp.json();
            if (!data?.access_token) return false;

            setToken(data.access_token);
            if (data.refresh_token) {
                setRefreshToken(data.refresh_token);
            }
            localStorage.setItem('_token_refresh_at', String(Date.now()));
            console.log('[Auth] 可信设备静默重登成功');
            return true;
        } catch (error) {
            console.warn('[Auth] 可信设备重登异常:', error);
            return false;
        } finally {
            _trustedReloginPromise = null;
        }
    })();
    return _trustedReloginPromise;
}

async function apiRequest(url, options = {}) {
    const currentToken = getToken();
    const orgId = getOrgId();
    const isRetry = options.__isRetry === true;

    // 检查 Token 是否过期
    if (currentToken && isTokenExpired(currentToken)) {
        const refreshed = await refreshAccessToken();
        if (!refreshed) {
            removeToken();
            removeRefreshToken();
            removeOrgId();
            window.location.href = '/auth/login.html';
            return;
        }
    }

    const token = getToken();

    const headers = {
        ...options.headers
    };

    if (!(options.body instanceof FormData) && !headers['Content-Type']) {
        headers['Content-Type'] = 'application/json';
    }

    if (token) {
        headers['Authorization'] = `Bearer ${token}`;
    }

    if (orgId) {
        headers['X-Org-ID'] = orgId;
    }

    const _deviceId = getDeviceId();
    if (_deviceId && !headers['X-Device-Id']) {
        headers['X-Device-Id'] = _deviceId;
    }

    try {
        const response = await fetch(`${API_BASE_URL}${url}`, {
            ...options,
            headers,
            credentials: 'include',
        });

        // 处理 401 未授权
        if (response.status === 401) {
            if (!isRetry) {
                const refreshed = await refreshAccessToken();
                if (refreshed) {
                    return apiRequest(url, {
                        ...options,
                        __isRetry: true,
                    });
                }
            }

            removeToken();
            removeRefreshToken();
            removeOrgId();
            window.location.href = '/auth/login.html';
            return;
        }

        // 处理其他错误
        if (!response.ok) {
            const error = await response.json().catch(() => ({ detail: '请求失败' }));

            // 处理 403 套餐不足
            if (response.status === 403 && error.detail && error.detail.error === 'plan_required') {
                const requiredPlan = error.detail.required_plan || 'PRO';
                const currentPlan = error.detail.current_plan || 'FREE';
                const msg = `此功能需要 ${requiredPlan} 或更高套餐（当前: ${currentPlan}）。是否前往升级？`;
                if (confirm(msg)) {
                    window.location.href = '/pricing/index.html';
                }
                throw new Error(error.detail.message || msg);
            }

            // FastAPI 返回 detail 字段，或全局错误处理器返回 error 字段
            throw new Error(error.detail || error.error || error.message || window.utils.friendlyHttpError(response.status));
        }

        return await response.json();
    } catch (error) {
        console.error('API Request Error:', error);
        throw error;
    }
}

// ============ 路由守卫 ============

function requireAuth() {
    const token = getToken();
    if (!token) {
        window.location.href = '/auth/login.html?redirect=' + encodeURIComponent(window.location.pathname);
        return false;
    }
    // Token 过期时尝试异步刷新（不阻塞页面加载，API 请求层有自己的刷新重试）
    if (isTokenExpired(token)) {
        refreshAccessToken().then(refreshed => {
            if (!refreshed) {
                removeToken();
                removeRefreshToken();
                removeOrgId();
                window.location.href = '/auth/login.html?redirect=' + encodeURIComponent(window.location.pathname);
            }
        });
        // 先返回 true 让页面继续加载，后续 API 请求会走各自的 401 处理
        return true;
    }
    return true;
}

function requireOrg() {
    const orgId = getOrgId();
    if (!orgId) {
        // 如果没有组织，尝试获取用户的第一个组织
        // 这里可以调用 API 获取用户组织列表
        console.warn('未选择组织');
        return false;
    }
    return true;
}

// ============ Toast 组件 ============

const TOAST_CONFIG = {
    success: { bg: 'bg-green-500', icon: '✓' },
    error: { bg: 'bg-red-500', icon: '✕' },
    warning: { bg: 'bg-yellow-500', icon: '⚠' },
    info: { bg: 'bg-blue-500', icon: 'ℹ' }
};

let toastContainer = null;

function getToastContainer() {
    if (!toastContainer) {
        toastContainer = document.createElement('div');
        toastContainer.id = 'toast-container';
        toastContainer.className = 'fixed top-4 right-4 z-[9999] flex flex-col gap-2';
        document.body.appendChild(toastContainer);
    }
    return toastContainer;
}

function showToast(message, type = 'info', duration = 3000) {
    const config = TOAST_CONFIG[type] || TOAST_CONFIG.info;
    const container = getToastContainer();

    const toast = document.createElement('div');
    toast.className = `${config.bg} text-white px-4 py-3 rounded-lg shadow-lg flex items-center gap-2 min-w-[280px] max-w-[400px] transform translate-x-full transition-transform duration-300 ease-out`;
    toast.innerHTML = `
        <span class="text-lg font-bold">${config.icon}</span>
        <span class="flex-1">${message}</span>
        <button class="text-white/80 hover:text-white text-lg" onclick="this.parentElement.remove()">×</button>
    `;

    container.appendChild(toast);

    // 触发动画
    requestAnimationFrame(() => {
        toast.classList.remove('translate-x-full');
        toast.classList.add('translate-x-0');
    });

    // 自动消失
    setTimeout(() => {
        toast.classList.remove('translate-x-0');
        toast.classList.add('translate-x-full');
        setTimeout(() => toast.remove(), 300);
    }, duration);

    return toast;
}

// ============ 用户显示名称 ============

/**
 * 获取用户的安全显示名称
 * 优先级：nickname > email前缀(如有@) > 手机号后4位 > "用户"
 * 排除：UUID格式、临时邮箱格式
 */
function getUserDisplayName(user) {
    if (!user) return '用户';

    // 1. 优先使用昵称
    if (user.nickname && user.nickname.trim()) {
        return user.nickname.trim();
    }

    // 2. 使用邮箱前缀（如果有@符号）
    if (user.email && user.email.includes('@')) {
        const prefix = user.email.split('@')[0];
        // 排除UUID格式的前缀 (8-4-4-4-12 或纯数字长串)
        if (prefix && !prefix.match(/^[0-9a-f]{8}-?[0-9a-f]{4}/i) && prefix.length < 30) {
            // 排除临时邮箱格式 (如 temp_xxx, user_xxx)
            if (!prefix.match(/^(temp_|user_|tmp_)/i)) {
                return prefix;
            }
        }
    }

    // 3. 使用手机号后4位
    if (user.phone && user.phone.length >= 4) {
        return '用户' + user.phone.slice(-4);
    }

    // 4. 兜底 - CPAier
    return 'CPAier';
}

// ============ 导出 ============

/**
 * 带 Authorization 的 fetch 封装（轻量版）
 * 
 * 与 apiRequest 不同，不拼接 API_BASE_URL，不做 401 刷新重试。
 * 适用于各模块中已有完整 URL 的 fetch 调用，自动注入 Bearer token。
 * 
 * @param {string} url - 完整的请求 URL（如 /api/xxx 或 ${backendUrl}/api/xxx）
 * @param {RequestInit} options - fetch 选项
 * @returns {Promise<Response>}
 */
function fetchWithAuth(url, options = {}) {
    const token = getToken();
    const headers = { ...(options.headers || {}) };

    // ⭐ 发请求前先检查 token 是否过期，过期则尝试刷新
    if (token && isTokenExpired(token)) {
        return refreshAccessToken().then(refreshed => {
            if (!refreshed) {
                // 刷新失败 → 清除凭证并跳转登录
                removeToken();
                removeRefreshToken();
                removeOrgId();
                if (typeof window.openAuthModal === 'function') {
                    window.openAuthModal('login');
                } else {
                    window.location.href = '/auth/login.html?redirect=' + encodeURIComponent(window.location.pathname);
                }
                return new Response(JSON.stringify({ detail: '登录已过期' }), { status: 401 });
            }
            // 刷新成功，用新 token 继续请求
            return fetchWithAuth(url, { ...options, __isRetry: true });
        });
    }

    // 自动注入 token（如果调用方未手动设置）
    const currentToken = getToken();
    if (currentToken && !headers['Authorization']) {
        headers['Authorization'] = `Bearer ${currentToken}`;
    }

    return fetch(url, {
        ...options,
        headers,
        credentials: options.credentials || 'include',
    }).then(async (response) => {
        // 401 时尝试刷新 token，成功则重试一次
        if (response.status === 401 && !options.__isRetry) {
            const refreshed = await refreshAccessToken().catch(() => false);
            if (refreshed) {
                const newToken = getToken();
                const retryHeaders = { ...headers };
                if (newToken) retryHeaders['Authorization'] = `Bearer ${newToken}`;
                return fetch(url, {
                    ...options,
                    headers: retryHeaders,
                    credentials: options.credentials || 'include',
                    __isRetry: true,
                });
            }

            // ⭐ 刷新失败 → 清除凭证并跳转登录页
            removeToken();
            removeRefreshToken();
            removeOrgId();
            if (typeof window.openAuthModal === 'function') {
                window.openAuthModal('login');
            } else {
                window.location.href = '/auth/login.html?redirect=' + encodeURIComponent(window.location.pathname);
            }
        }
        return response;
    });
}

/**
 * 为下载/预览URL追加JWT token query参数
 * 浏览器 <a href> / window.open() 无法携带 Authorization header，
 * 因此下载链接需通过 ?token=xxx 传递认证信息。
 * @param {string} url - 原始URL
 * @returns {string} 带token的URL
 */
function getAuthUrl(url) {
    const token = getToken();
    if (!token) return url;
    const separator = url.includes('?') ? '&' : '?';
    return `${url}${separator}token=${encodeURIComponent(token)}`;
}

/**
 * 设备指纹（轻量级 Browser Fingerprint）
 * 采集多维浏览器信号 → SHA-256 → 32位 hex
 * 结果缓存到 localStorage 24小时，保持稳定 ID
 */
async function getDeviceFingerprint() {
    const CACHE_KEY = '_ocfp';
    const CACHE_TS_KEY = '_ocfp_ts';
    const TTL = 86400000; // 24h
    try {
        const cached = localStorage.getItem(CACHE_KEY);
        const cachedTs = parseInt(localStorage.getItem(CACHE_TS_KEY) || '0');
        if (cached && (Date.now() - cachedTs) < TTL) return cached;

        const signals = [
            navigator.userAgent,
            navigator.language,
            (navigator.languages || []).join(','),
            `${screen.width}x${screen.height}x${screen.colorDepth}`,
            String(navigator.hardwareConcurrency || ''),
            String(navigator.deviceMemory || ''),
            Intl.DateTimeFormat().resolvedOptions().timeZone,
            String(new Date().getTimezoneOffset()),
        ].join('||');

        const buf = new TextEncoder().encode(signals);
        const hash = await crypto.subtle.digest('SHA-256', buf);
        const fp = Array.from(new Uint8Array(hash))
            .map(b => b.toString(16).padStart(2, '0')).join('').slice(0, 32);

        localStorage.setItem(CACHE_KEY, fp);
        localStorage.setItem(CACHE_TS_KEY, String(Date.now()));
        return fp;
    } catch {
        return '';
    }
}

/**
 * 将 HTTP 状态码转换为用户友好的中文提示
 * @param {number} status - HTTP 状态码
 * @param {string} [action] - 操作名称，如 '上传'、'下载'
 * @returns {string}
 */
function friendlyHttpError(status, action) {
    const prefix = action ? `${action}失败：` : '';
    const map = {
        400: '请求参数有误，请检查后重试',
        401: '登录已过期，请重新登录',
        403: '权限不足，请升级套餐后使用',
        404: '请求的资源不存在',
        408: '请求超时，请稍后重试',
        413: '文件太大，请缩小文件后重试',
        422: '提交的数据格式有误，请检查文件内容',
        429: '操作太频繁，请稍后再试',
        500: '服务器内部错误，请稍后重试',
        502: '服务暂时不可用，请稍后重试',
        503: '服务正在维护中，请稍后重试',
        504: '服务响应超时，请稍后重试',
    };
    return `⚠️ ${prefix}${map[status] || '服务异常，请稍后重试'}`;
}

/**
 * 统一处理流水线启动的 HTTP 错误 (403/429)
 * 各流水线在 fetch 后调用：if (await utils.handlePipelineError(response)) return;
 * @param {Response} response - fetch 返回的 Response
 * @returns {Promise<boolean>} true = 已处理（调用方应 return），false = 未处理
 */
async function handlePipelineError(response) {
    if (response.ok) return false;

    const state = window.ChatState?.state || window.ChatPage?.state;
    const body = await response.json().catch(() => ({}));

    // 403 — 套餐等级不足
    if (response.status === 403) {
        const detail = body.detail && typeof body.detail === 'object' ? body.detail : body;
        if (state) state.isProcessing = false;
        if (window.ChatProgress?.hide) window.ChatProgress.hide();
        // 优先使用后端返回的 message（含正确套餐中文名）
        const backendMsg = detail.message || '';
        if (backendMsg) {
            window.ChatMessages?.addMessage?.(
                `${backendMsg}\n\n[👉 前往我的钱包升级](/wallet)`,
                'assistant'
            );
            return true;
        }
        // fallback: 前端拼接
        const planLabel = { FREE: '免费版', BASIC: '普通版', PRO: '专业版', PREMIUM: '尊享版', TEAM: '旗舰版' };
        const currentLabel = planLabel[detail.current_plan] || detail.current_plan || '当前版本';
        const requiredLabel = planLabel[detail.required_plan] || '更高版本';
        window.ChatMessages?.addMessage?.(
            `您当前的套餐为「${currentLabel}」，此功能需要「${requiredLabel}」及以上套餐。\n\n[👉 前往我的钱包升级](/wallet)`,
            'assistant'
        );
        return true;
    }

    // 429 — 额度不足 / 频率限制
    if (response.status === 429) {
        const rawMsg = body.message || body.detail || '';
        const errorCode = body.error || body.detail?.error || '';
        const isRateLimit = rawMsg.includes('频繁');
        if (state) state.isProcessing = false;
        if (window.ChatProgress?.hide) window.ChatProgress.hide();
        if (isRateLimit) {
            window.ChatMessages?.addMessage?.('操作太频繁了，请稍等片刻再试 ⏳', 'assistant');
        } else if (errorCode === 'concurrent_limit') {
            window.ChatMessages?.addMessage?.(rawMsg || '当前已有任务在运行，请等待完成后再提交。', 'assistant');
        } else {
            // 优先显示后端文案（如“本月免费点数已用完(10点/月)，升级套餐后免费功能不限次数”）
            const msg = (typeof rawMsg === 'string' && rawMsg)
                ? rawMsg
                : '本月额度已用完，下月自动恢复。';
            window.ChatMessages?.addMessage?.(
                `${msg}\n\n[👉 前往我的钱包升级](/wallet)`,
                'assistant'
            );
        }
        return true;
    }

    // 402 — 配额不足（quota_exceeded）
    if (response.status === 402) {
        const rawMsg = body.message || body.detail || '';
        if (state) state.isProcessing = false;
        if (window.ChatProgress?.hide) window.ChatProgress.hide();
        window.ChatMessages?.addMessage?.(
            rawMsg || `今日额度已用完，明日自动恢复。\n\n也可以前往钱包购买额度包立即使用 [👉 前往我的钱包](/wallet)`,
            'assistant'
        );
        return true;
    }

    return false;
}

window.utils = {
    getToken,
    setToken,
    removeToken,
    getRefreshToken,
    setRefreshToken,
    removeRefreshToken,
    isTokenExpired,
    getOrgId,
    setOrgId,
    removeOrgId,
    refreshAccessToken,
    apiRequest,
    fetchWithAuth,
    requireAuth,
    requireOrg,
    showToast,
    getUserDisplayName,
    getAuthUrl,
    getDeviceFingerprint,
    getDeviceId,
    trustedReLogin,
    handlePipelineError,
    friendlyHttpError,
    API_BASE_URL,
};
