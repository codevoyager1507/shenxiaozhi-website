/**
 * 微信用户完成注册模块
 * complete-reg.js
 * ================================
 * PENDING 用户必须绑定手机号 + 邀请码才能使用系统
 * ================================
 */
const CompleteReg = (() => {
    let _countdown = 0;
    let _timer = null;

    function _getBackendUrl() {
        return window.ChatAuth?.backendUrl
            || window.ChatInput?.backendUrl
            || '';
    }

    function _getToken() {
        const key = window.ChatAuth?.TOKEN_KEY || 'opencpai_token';
        return localStorage.getItem(key) || '';
    }

    function _showError(msg) {
        const el = document.getElementById('complete-reg-error');
        if (!el) return;
        el.textContent = msg;
        el.style.display = 'block';
    }

    function _hideError() {
        const el = document.getElementById('complete-reg-error');
        if (el) el.style.display = 'none';
    }

    /** 显示弹窗（不可关闭，ESC/点击外部均无效） */
    function show() {
        const modal = document.getElementById('complete-reg-modal');
        if (modal) {
            modal.style.display = 'flex';
        }
        // 阻止 ESC 关闭
        if (!show._escBound) {
            document.addEventListener('keydown', function(e) {
                if (e.key === 'Escape') {
                    const m = document.getElementById('complete-reg-modal');
                    if (m && m.style.display === 'flex') {
                        e.preventDefault();
                        e.stopPropagation();
                    }
                }
            }, true);
            show._escBound = true;
        }
    }

    /** 隐藏弹窗（仅内部调用） */
    function _hide() {
        const modal = document.getElementById('complete-reg-modal');
        if (modal) modal.style.display = 'none';
    }

    /** 发送短信验证码 */
    async function sendCode() {
        _hideError();
        const phone = (document.getElementById('reg-phone')?.value || '').trim();

        if (!/^1[3-9]\d{9}$/.test(phone)) {
            _showError('请输入正确的11位手机号');
            return;
        }

        const btn = document.getElementById('reg-send-code-btn');
        if (_countdown > 0 || !btn) return;

        btn.disabled = true;
        btn.style.opacity = '0.5';

        try {
            const resp = await fetch(`${_getBackendUrl()}/api/auth/send-phone-code`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${_getToken()}`,
                },
                body: JSON.stringify({ phone }),
            });

            if (!resp.ok) {
                let msg = '验证码发送失败';
                try {
                    const data = await resp.json();
                    if (data.detail) msg = data.detail;
                } catch (_) {}
                if (resp.status === 401) msg = '登录已过期，请重新扫码登录';
                throw new Error(msg);
            }

            // 开始倒计时
            _countdown = 60;
            btn.textContent = `${_countdown}s`;
            _timer = setInterval(() => {
                _countdown--;
                if (_countdown <= 0) {
                    clearInterval(_timer);
                    _timer = null;
                    btn.textContent = '获取验证码';
                    btn.disabled = false;
                    btn.style.opacity = '1';
                } else {
                    btn.textContent = `${_countdown}s`;
                }
            }, 1000);

            if (window.utils?.showToast) {
                window.utils.showToast('验证码已发送', 'success');
            }
        } catch (e) {
            _showError(e.message);
            btn.disabled = false;
            btn.style.opacity = '1';
        }
    }

    /** 提交完成注册 */
    async function submit() {
        _hideError();
        const phone = (document.getElementById('reg-phone')?.value || '').trim();
        const code = (document.getElementById('reg-code')?.value || '').trim();
        const inviteCode = (document.getElementById('reg-invite-code')?.value || '').trim();

        if (!/^1[3-9]\d{9}$/.test(phone)) {
            _showError('请输入正确的11位手机号');
            return;
        }
        if (!/^\d{6}$/.test(code)) {
            _showError('请输入6位短信验证码');
            return;
        }
        if (!inviteCode) {
            _showError('请输入邀请码');
            return;
        }

        const btn = document.getElementById('reg-submit-btn');
        if (btn) {
            btn.disabled = true;
            btn.textContent = '提交中...';
        }

        try {
            const resp = await fetch(`${_getBackendUrl()}/api/auth/complete-registration`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${_getToken()}`,
                },
                body: JSON.stringify({
                    phone,
                    code,
                    invite_code: inviteCode,
                }),
            });

            const data = await resp.json().catch(() => ({}));

            if (!resp.ok) {
                let msg = data.detail || '注册失败';
                if (resp.status === 401) msg = '登录已过期，请重新扫码登录';
                throw new Error(msg);
            }

            // 注册成功
            _hide();

            // 合并账户场景：后端返回了新 token，需要替换
            if (data.access_token) {
                const key = window.ChatAuth?.TOKEN_KEY || 'opencpai_token';
                localStorage.setItem(key, data.access_token);
            }

            if (window.utils?.showToast) {
                window.utils.showToast(`🎉 ${data.message || '注册成功！'}`, 'success', 3000);
            }

            // 合并场景直接刷新页面（token 已换，需重新加载用户信息）
            if (data.merged) {
                setTimeout(() => location.reload(), 1500);
                return;
            }

            // 刷新用户信息（会更新 subscription_tier）
            if (window.ChatAuth?._fetchAndUpdateUserInfo) {
                await window.ChatAuth._fetchAndUpdateUserInfo();
            }

            // 刷新点数显示
            if (window.refreshCreditTag) {
                window.refreshCreditTag();
            }
        } catch (e) {
            _showError(e.message);
        } finally {
            if (btn) {
                btn.disabled = false;
                btn.textContent = '完成注册';
            }
        }
    }

    /** 退出登录（清除 token 回到登录页） */
    function logout() {
        const key = window.ChatAuth?.TOKEN_KEY || 'opencpai_token';
        localStorage.removeItem(key);
        window.location.href = '/auth/login.html';
    }

    return {
        show,
        sendCode,
        submit,
        logout,
    };
})();
