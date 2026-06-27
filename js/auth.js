/**
 * 认证模块
 * 
 * 登录、注册、忘记密码等功能
 */

// 智能检测API基础URL
// 本地/局域网/opencpai.com：API同源，用相对路径
// www/chat/app.opencpai.com 均通过 CF Tunnel 直接由 FastAPI 提供，无需跨域
const _isLocalOrLanAuth = (
    window.location.hostname === 'localhost' ||
    window.location.hostname === '127.0.0.1' ||
    /^(192\.168\.|10\.|172\.(1[6-9]|2[0-9]|3[01])\.)/.test(window.location.hostname) ||
    !window.location.hostname.includes('.') ||
    window.location.hostname.endsWith('opencpai.com')
);
const AUTH_API_BASE = _isLocalOrLanAuth ? '' : 'https://api.opencpai.com';

// V8 套餐名称映射 — 优先使用 BillingV8.getPlanDisplayName()
const AUTH_PLAN_MAP = {
    'FREE': '免费版',
    'BASIC': '普通版',
    'BASIC_MONTHLY': '普通版',
    'BASIC_YEARLY': '普通版',
    'PRO': '专业版',
    'PRO_MONTHLY': '专业版',
    'PRO_YEARLY': '专业版',
    'PREMIUM': '尊享版',
    'PREMIUM_MONTHLY': '尊享版',
    'PREMIUM_YEARLY': '尊享版',
    'TEAM': '旗舰版',
    'TEAM_MONTHLY': '旗舰版',
    'TEAM_YEARLY': '旗舰版',
    'TRIAL': '试用版',
    'CUSTOM': '定制版'
};

// ============ 登录 ============

async function login(email, password, rememberMe = false) {
    try {
        const response = await fetch(`${AUTH_API_BASE}/api/auth/login`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({ email, password }),
        });

        if (!response.ok) {
            const error = await response.json();

            // 处理账户锁定 (429 Too Many Requests)
            if (response.status === 429) {
                throw new Error(error.detail || '账户已锁定，请稍后重试');
            }

            throw new Error(error.detail || '登录失败');
        }

        const data = await response.json();

        // MFA 拦截：需要第二步验证
        if (data.mfa_required) {
            return { mfa_required: true, mfa_token: data.mfa_token };
        }

        window.utils.setToken(data.access_token);
        if (data.refresh_token) {
            window.utils.setRefreshToken(data.refresh_token);
        }

        // 清除旧的用户信息缓存，确保重新获取
        localStorage.removeItem('user_info');

        // 获取用户组织列表，设置默认组织
        await setDefaultOrg();

        return data;
    } catch (error) {
        console.error('Login Error:', error);
        throw error;
    }
}

// ============ MFA 验证 ============

async function verifyMfa(mfaToken, code) {
    try {
        const response = await fetch(`${AUTH_API_BASE}/api/auth/mfa/verify`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ mfa_token: mfaToken, code }),
        });

        if (!response.ok) {
            const error = await response.json();
            throw new Error(error.detail || 'MFA 验证失败');
        }

        const data = await response.json();
        window.utils.setToken(data.access_token);
        if (data.refresh_token) {
            window.utils.setRefreshToken(data.refresh_token);
        }

        localStorage.removeItem('user_info');
        await setDefaultOrg();
        return data;
    } catch (error) {
        console.error('MFA Verify Error:', error);
        throw error;
    }
}

// ============ 注册 ============
// ⚠️ 旧的 register() 已移除：fastapi-users 默认 /auth/register/register 路由
// 不含邀请码门控，已在后端停用（返回 410）。所有注册请走 registerWithPhone()。

// ============ 邮箱验证 ============

async function sendVerificationEmail(email) {
    try {
        const response = await window.utils.apiRequest('/auth/send-verification-email', {
            method: 'POST',
            body: JSON.stringify({ email }),
        });
        return response;
    } catch (error) {
        console.error('Send Verification Email Error:', error);
        throw error;
    }
}

async function verifyEmail(emailOrToken, code = null) {
    try {
        const body = code
            ? { email: emailOrToken, code }
            : { token: emailOrToken };

        const response = await window.utils.apiRequest('/auth/verify-email', {
            method: 'POST',
            body: JSON.stringify(body),
        });

        // 清除待验证邮箱
        localStorage.removeItem('pending_verify_email');

        return response;
    } catch (error) {
        console.error('Verify Email Error:', error);
        throw error;
    }
}

// ============ 短信登录 ============

let smsCodeId = null;
let countdownTimer = null;

async function sendSmsCode(phone, purpose = 'login', captchaId = '', captchaAnswer = '') {
    // 立即启动倒计时，防止重复点击
    startCountdown(60);

    try {
        const finger_id = await (window.utils?.getDeviceFingerprint?.() || Promise.resolve(''));
        const response = await window.utils.apiRequest('/auth/sms/send', {
            method: 'POST',
            body: JSON.stringify({ phone, purpose, captcha_id: captchaId, captcha_answer: captchaAnswer, finger_id }),
        });

        smsCodeId = response.code_id;

        return response;
    } catch (error) {
        console.error('Send SMS Error:', error);
        throw error;
    }
}

async function verifySmsCode(phone, code) {
    if (!smsCodeId) {
        throw new Error('请先发送验证码');
    }

    try {
        const response = await window.utils.apiRequest('/auth/sms/verify', {
            method: 'POST',
            body: JSON.stringify({
                phone,
                code,
                code_id: smsCodeId,
                device_id: window.utils.getDeviceId?.() || '',
            }),
        });

        window.utils.setToken(response.access_token);
        if (response.refresh_token) {
            window.utils.setRefreshToken(response.refresh_token);
        }
        // 保存可信设备令牌：30天内被踢下线可静默重登，免重复输验证码
        if (response.trusted_device_token) {
            localStorage.setItem('trusted_device_token', response.trusted_device_token);
        }
        await setDefaultOrg();

        return response;
    } catch (error) {
        console.error('Verify SMS Error:', error);
        throw error;
    }
}

function startCountdown(seconds) {
    let remaining = seconds;
    const btn = document.getElementById('sms-send-btn');

    if (btn) {
        btn.disabled = true;
    }

    countdownTimer = setInterval(() => {
        remaining--;
        if (btn) {
            btn.textContent = `${remaining}秒后重试`;
        }

        if (remaining <= 0) {
            clearInterval(countdownTimer);
            if (btn) {
                btn.disabled = false;
                btn.textContent = '发送验证码';
            }
        }
    }, 1000);
}

// ============ 微信登录 ============

function wechatLogin() {
    window.location.href = '/api/auth/wechat-open/authorize';
}

// ============ 忘记密码 ============

async function forgotPassword(email) {
    try {
        const response = await window.utils.apiRequest('/auth/forgot-password', {
            method: 'POST',
            body: JSON.stringify({ email }),
        });

        return response;
    } catch (error) {
        console.error('Forgot Password Error:', error);
        throw error;
    }
}

// ============ 短信重置密码 ============

async function sendResetPasswordSms(phone, fingerId) {
    try {
        const response = await window.utils.apiRequest('/auth/reset-password-sms/send', {
            method: 'POST',
            body: JSON.stringify({ phone, finger_id: fingerId || '' }),
        });
        return response;
    } catch (error) {
        console.error('Send Reset Password SMS Error:', error);
        throw error;
    }
}

async function resetPasswordBySms(phone, code, codeId, newPassword) {
    try {
        const response = await window.utils.apiRequest('/auth/reset-password-sms/verify', {
            method: 'POST',
            body: JSON.stringify({ phone, code, code_id: codeId, new_password: newPassword }),
        });
        return response;
    } catch (error) {
        console.error('Reset Password By SMS Error:', error);
        throw error;
    }
}

// ============ 设置默认组织 ============

async function setDefaultOrg() {
    try {
        // 如果已有 org_id 则跳过 org 设置（但仍然检查邀请）
        const existingOrgId = localStorage.getItem('org_id');
        if (existingOrgId) {
            console.log('已有组织ID:', existingOrgId);
            await checkPendingInvitations();
            return;
        }

        // 调用 API 获取用户组织列表
        const result = await window.utils.apiRequest('/org/list');
        let orgs = result.organizations || [];

        // ⭐ 如果用户没有组织，自动创建个人空间
        if (orgs.length === 0) {
            console.warn('用户无组织，自动创建个人空间...');
            try {
                const createResult = await window.utils.apiRequest('/org/create?name=我的个人空间&org_type=PERSONAL', {
                    method: 'POST',
                });
                if (createResult && (createResult.org_id || createResult.id)) {
                    const orgId = createResult.org_id || createResult.id;
                    orgs = [{ id: orgId, name: createResult.name, type: createResult.type || 'PERSONAL' }];
                    console.log('✅ 个人空间已自动创建:', orgId);
                }
            } catch (createErr) {
                console.error('自动创建个人空间失败:', createErr);
            }
        }

        if (orgs.length > 0) {
            // 优先选择团队组织（TEAM > PERSONAL）— 团队成员应默认享受团队套餐
            const teamOrg = orgs.find(o => o.type === 'TEAM');
            const defaultOrg = teamOrg || orgs[0];

            window.utils.setOrgId(defaultOrg.id);
            console.log('设置默认组织:', defaultOrg.name, '(type:', defaultOrg.type, ')');
        }

        // ⭐ 登录后检查是否有待处理的团队邀请
        await checkPendingInvitations();
    } catch (error) {
        console.error('Set Default Org Error:', error);
    }
}

// ============ 检查待处理邀请（登录后自动调用） ============

async function checkPendingInvitations() {
    try {
        // 每 5 分钟最多检查一次，避免反复弹窗但也不能永久屏蔽
        const lastCheck = parseInt(sessionStorage.getItem('invitation_checked_at') || '0', 10);
        if (Date.now() - lastCheck < 5 * 60 * 1000) return;

        const result = await window.utils.apiRequest('/org/my-pending-invitations');
        const invitations = result.invitations || [];

        // ⭐ 标记放在 API 成功之后，失败时允许重试
        sessionStorage.setItem('invitation_checked_at', String(Date.now()));

        if (invitations.length === 0) return;

        console.log('[Auth] 发现待处理邀请:', invitations.length, '条');
        // 显示第一条邀请（通常只有一条）— await 等用户操作完再返回
        const inv = invitations[0];
        await showInvitationDialog(inv);
    } catch (error) {
        // 静默失败，不影响登录流程
        console.warn('[Auth] 检查邀请失败:', error.message);
    }
}

function showInvitationDialog(inv) {
    // 如果已经有弹窗就不重复
    if (document.getElementById('invitation_dialog_overlay')) return Promise.resolve();

    return new Promise((resolve) => {
        const overlay = document.createElement('div');
        overlay.id = 'invitation_dialog_overlay';
        overlay.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.6);display:flex;align-items:center;justify-content:center;z-index:10000;';

        const roleName = { ADMIN: '管理员', MEMBER: '成员', GUEST: '访客' }[inv.role] || inv.role;
        const expDate = new Date(inv.expires_at).toLocaleDateString('zh-CN');
        const orgName = inv.org_name || '团队';
        // Escape to prevent XSS
        const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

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
                <button id="inv_decline_btn" style="padding:8px 20px;border-radius:8px;background:rgba(255,255,255,0.1);color:#a0a0a0;border:none;cursor:pointer;font-size:14px;">
                    暂不加入
                </button>
                <button id="inv_accept_btn" style="padding:8px 20px;border-radius:8px;background:#3b82f6;color:#fff;border:none;cursor:pointer;font-size:14px;">
                    接受邀请
                </button>
            </div>
        </div>
    `;
        document.body.appendChild(overlay);

        document.getElementById('inv_decline_btn').onclick = () => {
            overlay.remove();
            resolve();
        };
        document.getElementById('inv_accept_btn').onclick = async () => {
            const btn = document.getElementById('inv_accept_btn');
            btn.textContent = '加入中...';
            btn.disabled = true;
            try {
                const acceptResult = await window.utils.apiRequest(
                    '/org/invitations/' + inv.invitation_id + '/accept',
                    { method: 'POST' }
                );
                if (acceptResult.success) {
                    // 切换到新团队
                    window.utils.setOrgId(acceptResult.org_id);
                    overlay.innerHTML = `
                    <div style="background:#1e1e2e;border:1px solid rgba(255,255,255,0.15);border-radius:16px;padding:32px;max-width:400px;width:90%;text-align:center;color:#e0e0e0;">
                        <div style="font-size:40px;margin-bottom:12px;">🎉</div>
                        <h3 style="font-size:18px;font-weight:600;margin-bottom:8px;">加入成功!</h3>
                        <p style="color:#a0a0a0;font-size:14px;margin-bottom:16px;">
                            你已加入 <strong style="color:#e0e0e0;">${esc(orgName)}</strong>
                        </p>
                        <button id="inv_ok_btn"
                            style="padding:8px 20px;border-radius:8px;background:#3b82f6;color:#fff;border:none;cursor:pointer;font-size:14px;">
                            好的
                        </button>
                    </div>
                `;
                    document.getElementById('inv_ok_btn').onclick = () => {
                        overlay.remove();
                        resolve();
                    };
                }
            } catch (err) {
                btn.textContent = '接受邀请';
                btn.disabled = false;
                alert('接受邀请失败: ' + (err.message || '未知错误'));
            }
        };
    });
}

// ============ 获取当前用户信息 ============

async function getCurrentUser() {
    try {
        // 先从本地缓存获取
        const cachedUser = localStorage.getItem('user_info');
        if (cachedUser) {
            const user = JSON.parse(cachedUser);
            // 缓存有效期缩短到 5 分钟（确保套餐变更及时反映）
            if (user._cached_at && Date.now() - user._cached_at < 300000) {
                return user;
            }
        }

        // 从 API 获取 (路径: /api/auth/users/me)
        const user = await window.utils.apiRequest('/auth/users/me');

        // 缓存用户信息
        user._cached_at = Date.now();
        localStorage.setItem('user_info', JSON.stringify(user));

        return user;
    } catch (error) {
        console.error('Get Current User Error:', error);
        return null;
    }
}

// ============ 更新页面用户信息显示 ============

function updateUserDisplay(user) {
    if (!user) return;

    // 使用统一的用户显示名称函数
    const nickname = window.utils?.getUserDisplayName?.(user) || user.nickname || '用户';
    const initial = nickname.charAt(0).toUpperCase();
    // 优先使用后端返回的中文名 (user.plan)，回退到本地映射
    const tier = user.subscription_tier || 'FREE';
    const plan = (user.plan && user.plan !== 'FREE' && !user.plan.match(/^[A-Z_]+$/))
        ? user.plan : (AUTH_PLAN_MAP[tier] || '免费版');
    const email = user.email || '';

    // 更新侧边栏用户信息
    const sidebarAvatar = document.getElementById('sidebar-user-avatar');
    const sidebarName = document.getElementById('sidebar-user-name');
    const sidebarPlan = document.getElementById('sidebar-user-plan');
    const menuAvatar = document.getElementById('menu-user-avatar');
    const menuName = document.getElementById('menu-user-name');

    if (sidebarAvatar) sidebarAvatar.textContent = initial;
    if (sidebarName) sidebarName.textContent = nickname;
    if (sidebarPlan) sidebarPlan.textContent = plan;
    if (menuAvatar) menuAvatar.textContent = initial;
    if (menuName) menuName.textContent = nickname;

    // 如果有头像URL，使用图片
    if (user.avatar_url) {
        if (sidebarAvatar) {
            sidebarAvatar.innerHTML = `<img src="${user.avatar_url}" alt="${nickname}" class="w-full h-full rounded-full object-cover">`;
        }
        if (menuAvatar) {
            menuAvatar.innerHTML = `<img src="${user.avatar_url}" alt="${nickname}" class="w-full h-full rounded-full object-cover">`;
        }
    }

    // 管理员入口：仅 superuser 可见
    const adminLink = document.getElementById('admin-menu-link');
    if (adminLink && user.is_superuser) {
        adminLink.classList.remove('hidden');
    }
}

// ============ 退出登录 ============

async function logout() {
    try {
        const refreshToken = window.utils.getRefreshToken() || '';
        await fetch(`${window.utils.API_BASE_URL}/v1/auth/logout`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            credentials: 'include',
            body: JSON.stringify({ refresh_token: refreshToken }),
        });
    } catch (error) {
        console.warn('服务端登出失败，执行本地清理:', error);
    } finally {
        // 清除本地存储的认证信息
        window.utils.removeToken();
        window.utils.removeRefreshToken();
        window.utils.removeOrgId();

        // 主动退出 = 用户明确意图（可能是公用电脑），同步吊销可信设备令牌
        localStorage.removeItem('trusted_device_token');

        // 清除 Chat 页面的登录态缓存（opencpai_auth）
        localStorage.removeItem('opencpai_auth');

        // 清除其他可能的用户数据
        localStorage.removeItem('user_info');
        localStorage.removeItem('current_org');

        // 清除管理后台凭据（防止切换账号后残留admin访问权限）
        localStorage.removeItem('admin_token');
        localStorage.removeItem('admin_role');
        localStorage.removeItem('admin_roles');
        localStorage.removeItem('admin_email');

        // 跳转到登录页
        window.location.href = '/auth/login.html';
    }
}

// ============ 密码重置 ============

async function resetPassword(token, newPassword) {
    try {
        // 调用 fastapi-users 的重置密码接口
        const response = await window.utils.apiRequest('/auth/reset-password/reset-password', {
            method: 'POST',
            body: JSON.stringify({ token, password: newPassword }),
        });
        return response;
    } catch (error) {
        console.error('Reset Password Error:', error);
        throw error;
    }
}

// ============ 发送邮箱验证码（注册时） ============

async function sendEmailCode(email) {
    try {
        // 调用后端发送邮箱验证码接口
        const response = await window.utils.apiRequest('/auth/send-email-code', {
            method: 'POST',
            body: JSON.stringify({ email }),
        });
        return response;
    } catch (error) {
        console.error('Send Email Code Error:', error);
        throw error;
    }
}

// ============ 手机注册 ============

async function registerWithPhone(phone, code, password, inviteCode, utmData) {
    try {
        const body = { phone, code, password };
        if (inviteCode) body.invite_code = inviteCode;
        if (utmData && Object.keys(utmData).length) {
            Object.assign(body, utmData);
        }
        const response = await window.utils.apiRequest('/auth/register-with-phone', {
            method: 'POST',
            body: JSON.stringify(body),
        });

        if (response.access_token) {
            window.utils.setToken(response.access_token);
            if (response.refresh_token) {
                window.utils.setRefreshToken(response.refresh_token);
            }
            await setDefaultOrg();
        }

        return response;
    } catch (error) {
        console.error('Register With Phone Error:', error);
        throw error;
    }
}

// ============ 邮箱验证码注册 ============

async function registerWithEmailCode(email, code, password) {
    try {
        const response = await window.utils.apiRequest('/auth/register-with-email-code', {
            method: 'POST',
            body: JSON.stringify({ email, code, password }),
        });

        if (response.access_token) {
            window.utils.setToken(response.access_token);
            if (response.refresh_token) {
                window.utils.setRefreshToken(response.refresh_token);
            }
            await setDefaultOrg();
        }

        return response;
    } catch (error) {
        console.error('Register With Email Code Error:', error);
        throw error;
    }
}

// ============ 检查密码过期 ============

async function checkPasswordExpiry(email) {
    try {
        const response = await window.utils.apiRequest('/auth/check-password-expiry', {
            method: 'POST',
            body: JSON.stringify({ email }),
        });
        return response;
    } catch (error) {
        console.error('Check Password Expiry Error:', error);
        throw error;
    }
}

// ============ 修改密码 ============

async function changePassword(email, oldPassword, newPassword) {
    try {
        const response = await window.utils.apiRequest('/auth/change-password', {
            method: 'POST',
            body: JSON.stringify({
                email,
                old_password: oldPassword,
                new_password: newPassword,
            }),
        });
        return response;
    } catch (error) {
        console.error('Change Password Error:', error);
        throw error;
    }
}

// ============ 更换邮箱 ============

async function changeEmail(newEmail, code, password) {
    try {
        const response = await window.utils.apiRequest('/auth/change-email', {
            method: 'POST',
            body: JSON.stringify({
                new_email: newEmail,
                code: code,
                password: password,
            }),
        });
        return response;
    } catch (error) {
        console.error('Change Email Error:', error);
        throw error;
    }
}

// ============ 密码强度检查 ============

function checkPasswordStrength(password) {
    let strength = 0;
    const rules = {
        length: password.length >= 8 && password.length <= 20,
        uppercase: /[A-Z]/.test(password),
        lowercase: /[a-z]/.test(password),
        number: /\d/.test(password),
        special: /[@$!%*?&]/.test(password),
    };

    strength = Object.values(rules).filter(Boolean).length;

    return {
        strength, // 0-5
        rules,
        isValid: strength === 5,
        level: strength <= 1 ? 'weak' : strength <= 3 ? 'medium' : 'strong',
    };
}

// ============ 导出 ============

window.auth = {
    login,
    verifyMfa,
    registerWithPhone,
    registerWithEmailCode,
    sendSmsCode,
    sendEmailCode,
    verifySmsCode,
    loginWithPhone: verifySmsCode,
    wechatLogin,
    forgotPassword,
    resetPassword,
    sendResetPasswordSms,
    resetPasswordBySms,
    changePassword,
    changeEmail,
    checkPasswordExpiry,
    checkPasswordStrength,
    logout,
    sendVerificationEmail,
    verifyEmail,
    getCurrentUser,
    updateUserDisplay,
    setDefaultOrg,
    checkPendingInvitations,
};
