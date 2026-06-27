(function () {
    'use strict';

    const form = document.getElementById('channel-application-form');
    const sendBtn = document.getElementById('channel-send-code-btn');
    const successBox = document.getElementById('channel-success-box');
    const submitBtn = document.getElementById('channel-submit-btn');
    const partnerCountEl = document.getElementById('approved-partner-count');
    const contactBtn = document.getElementById('channel-contact-btn');
    let cooldown = 0;
    let timer = null;

    function openServiceQr() {
        if (window.QRModal?.open) {
            window.QRModal.open({
                title: '扫码添加渠道顾问',
                description: '添加时请备注“伙伴申请 + 姓名”，我们会尽快审核联系您。',
                imageUrl: '/www-assets/sop/sop2-presale.png',
            });
        }
    }

    function toast(message, type = 'info') {
        if (window.utils?.showToast) {
            window.utils.showToast(message, type);
            return;
        }
        alert(message);
    }

    function setButtonState() {
        if (!sendBtn) return;
        sendBtn.disabled = cooldown > 0;
        sendBtn.textContent = cooldown > 0 ? `${cooldown}s 后重发` : '发送验证码';
    }

    function startCooldown() {
        cooldown = 60;
        setButtonState();
        clearInterval(timer);
        timer = setInterval(() => {
            cooldown -= 1;
            if (cooldown <= 0) {
                clearInterval(timer);
                cooldown = 0;
            }
            setButtonState();
        }, 1000);
    }

    async function sendCode() {
        const phone = document.getElementById('phone').value.trim();
        if (!/^1[3-9]\d{9}$/.test(phone)) {
            toast('请输入有效的手机号', 'warning');
            return;
        }
        const resp = await fetch('/api/channel/applications/send-code', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ phone }),
        });
        const data = await resp.json().catch(() => ({}));
        if (!resp.ok) {
            toast(data.detail || '验证码发送失败', 'error');
            return;
        }
        toast('验证码已发送，请注意查收', 'success');
        startCooldown();
    }

    async function loadPublicConfig() {
        try {
            const resp = await fetch('/api/channel/public/config');
            const data = await resp.json().catch(() => ({}));
            if (!resp.ok) {
                return;
            }
            if (partnerCountEl && Number.isFinite(data.approved_partner_count)) {
                partnerCountEl.textContent = String(data.approved_partner_count);
            }
        } catch (_error) {
            // 静默失败，页面保留默认值 0
        }
    }

    async function submitApplication(event) {
        event.preventDefault();
        submitBtn.disabled = true;
        submitBtn.textContent = '提交中...';
        try {
            const data = new FormData(form);
            const resp = await fetch('/api/channel/applications', {
                method: 'POST',
                body: data,
                headers: window.utils?.getToken?.() ? { Authorization: `Bearer ${window.utils.getToken()}` } : {},
            });
            const result = await resp.json().catch(() => ({}));
            if (!resp.ok) {
                throw new Error(result.detail || '提交失败');
            }
            form.reset();
            successBox.classList.remove('hidden');
            toast('申请已提交，我们会尽快审核联系您', 'success');
            openServiceQr();
        } catch (error) {
            toast(error.message || '提交失败，请稍后重试', 'error');
        } finally {
            submitBtn.disabled = false;
            submitBtn.textContent = '提交合作申请';
        }
    }

    sendBtn?.addEventListener('click', sendCode);
    contactBtn?.addEventListener('click', openServiceQr);
    form?.addEventListener('submit', submitApplication);
    setButtonState();
    loadPublicConfig();
})();
