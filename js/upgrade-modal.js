/**
 * upgrade-modal.js — 套餐升级弹窗（Chat 内 + 全局入口）
 *
 * 在当前页面内弹出轻量套餐选择面板 → 选择后调用 UnifiedPay.open() 完成支付。
 * 用户**不离开当前页面**即可完成升级。
 *
 * 依赖: billing-v8.js, unified-pay-modal.js
 * 版本: 2.1.0
 * 更新: 2026-05-20 — 新增月付/年付切换
 */
(function () {
    'use strict';

    const LOG = '[UpgradeModal]';

    const PLAN_ICONS = { BASIC: '⚡', PRO: '🚀', PREMIUM: '👑', TEAM: '🏢' };
    const PLAN_DESCS = {
        BASIC: '个人/兼职审计员', PRO: '专业审计人员',
        PREMIUM: '小型事务所 · 5人团队', TEAM: '中大型事务所 · 10人团队'
    };
    const PLAN_ACCENTS = {
        BASIC: '#60A5FA', PRO: '#A78BFA', PREMIUM: '#FBBF24', TEAM: '#34D399'
    };

    let _overlayEl = null;
    let _currentCycle = 'yearly'; // 'monthly' | 'yearly'

    /** 构建单个套餐卡片的 HTML */
    function _buildCardHtml(code, cycle) {
        const B = window.BillingV8;
        const name = B.PLAN_NAMES[code] || code;
        const credits = B.MONTHLY_CREDIT_LIMITS[code] || 0;
        const accent = PLAN_ACCENTS[code];
        const isPopular = code === 'PRO';
        const opts = (B.PLAN_PRICING_OPTIONS || {})[code] || {};

        let priceHtml;
        if (cycle === 'monthly') {
            const monthlyPrice = opts.monthly;
            const yearlyPrice = opts.yearly || 0;
            // 用首购价（如有）作为年付比较基准，对新用户更真实
            const firstPrice = B.FIRST_PURCHASE_PRICES?.[code];
            const effectiveYearly = firstPrice || yearlyPrice;
            // 折合月价 = 首购年价 ÷ 12，向上取整
            const monthlyEquiv = monthlyPrice ? Math.ceil(effectiveYearly / 12) : 0;
            priceHtml = '<span style="color:' + accent + ';font-weight:700;font-size:20px">¥' + (monthlyPrice || 0).toLocaleString() + '</span>'
                + '<span style="color:#6B7280;font-size:12px">/月</span>';
            if (monthlyEquiv > 0 && monthlyEquiv < monthlyPrice) {
                priceHtml += '<div style="font-size:10px;color:#FBBF24;margin-top:3px">💡 年付折合 ¥' + monthlyEquiv.toLocaleString() + '/月</div>';
            }
        } else {
            // 年付：优先显示首购优惠价
            const yearlyPrice = opts.yearly || B.PLAN_YEARLY_PRICES[code] || 0;
            const firstPrice = B.FIRST_PURCHASE_PRICES?.[code];
            if (firstPrice) {
                priceHtml = '<span style="text-decoration:line-through;color:#6B7280;font-size:13px">¥' + yearlyPrice.toLocaleString() + '</span> '
                    + '<span style="color:' + accent + ';font-weight:700;font-size:20px">¥' + firstPrice.toLocaleString() + '</span>'
                    + '<span style="color:#6B7280;font-size:12px">/年</span>'
                    + '<div style="font-size:10px;color:#34D399;margin-top:3px">🎁 首购优惠</div>';
            } else {
                priceHtml = '<span style="color:' + accent + ';font-weight:700;font-size:20px">¥' + yearlyPrice.toLocaleString() + '</span>'
                    + '<span style="color:#6B7280;font-size:12px">/年</span>';
            }
        }

        const badge = isPopular
            ? '<span style="position:absolute;top:-8px;right:12px;font-size:10px;padding:2px 8px;border-radius:8px;background:rgba(167,139,250,.2);color:#A78BFA;font-weight:600">推荐</span>'
            : '';

        return '<div class="um-plan-card" data-plan="' + code + '" onclick="UpgradeModal.selectPlan(\'' + code + '\')" '
            + 'style="position:relative;padding:16px;border-radius:12px;border:1px solid rgba(255,255,255,.08);background:rgba(255,255,255,.03);cursor:pointer;transition:all .2s;text-align:center">'
            + badge
            + '<div style="font-size:20px;margin-bottom:4px">' + PLAN_ICONS[code] + '</div>'
            + '<div style="font-weight:600;color:#fff;font-size:14px">' + name + '</div>'
            + '<div style="font-size:11px;color:#6B7280;margin-bottom:8px">' + (PLAN_DESCS[code] || '') + '</div>'
            + '<div>' + priceHtml + '</div>'
            + '<div style="font-size:11px;color:#9CA3AF;margin-top:6px">每月 ' + credits + ' 点</div>'
            + '</div>';
    }

    /** 重渲价格卡片区域 */
    function _renderCards(cycle) {
        _currentCycle = cycle;
        const container = document.getElementById('um-cards');
        if (!container) return;
        const tiers = ['BASIC', 'PRO', 'PREMIUM', 'TEAM'];
        container.innerHTML = tiers.map(code => _buildCardHtml(code, cycle)).join('');

        // 更新切换按钮高亮
        const btnMonthly = document.getElementById('um-btn-monthly');
        const btnYearly = document.getElementById('um-btn-yearly');
        if (btnMonthly && btnYearly) {
            const activeStyle = 'background:rgba(167,139,250,.25);color:#fff;font-weight:600';
            const inactiveStyle = 'background:transparent;color:#9CA3AF;font-weight:400';
            btnMonthly.setAttribute('style', btnMonthly.getAttribute('style').replace(/background[^;]+;color[^;]+;font-weight[^;]+/, cycle === 'monthly' ? activeStyle : inactiveStyle));
            btnYearly.setAttribute('style', btnYearly.getAttribute('style').replace(/background[^;]+;color[^;]+;font-weight[^;]+/, cycle === 'yearly' ? activeStyle : inactiveStyle));
        }
    }

    /** 确保套餐选择面板 DOM 已注入 */
    function _ensureDOM() {
        if (_overlayEl) return;
        console.log(LOG, '初始化套餐选择面板 DOM');

        const B = window.BillingV8;
        if (!B) {
            console.error(LOG, 'BillingV8 未加载，回退到定价页');
            window.location.href = '/pricing/';
            return false;
        }

        const div = document.createElement('div');
        div.innerHTML = `
        <div id="um-overlay" style="position:fixed;inset:0;z-index:9998;background:rgba(0,0,0,.6);backdrop-filter:blur(4px);display:flex;align-items:center;justify-content:center;opacity:0;transition:opacity .3s;pointer-events:none">
            <div style="background:linear-gradient(135deg,#0f172a,#1a1040);border:1px solid rgba(255,255,255,.1);border-radius:20px;padding:28px 32px;max-width:520px;width:92%;box-shadow:0 32px 80px rgba(0,0,0,.5);transform:scale(.95);transition:transform .3s;position:relative">
                <button onclick="UpgradeModal.close()" style="position:absolute;top:14px;right:14px;width:28px;height:28px;border-radius:50%;border:1px solid rgba(255,255,255,.1);background:rgba(255,255,255,.05);color:#9CA3AF;font-size:16px;cursor:pointer">&times;</button>
                <div style="text-align:center;margin-bottom:16px">
                    <div style="font-size:18px;font-weight:700;color:#fff">选择套餐</div>
                    <div style="font-size:12px;color:#6B7280;margin-top:4px">选择适合你的审计套餐</div>
                </div>
                <!-- 月付/年付切换 -->
                <div style="display:flex;justify-content:center;margin-bottom:18px">
                    <div style="display:flex;background:rgba(255,255,255,.06);border-radius:20px;padding:3px;gap:2px">
                        <button id="um-btn-monthly" onclick="UpgradeModal.setCycle('monthly')"
                            style="padding:5px 18px;border-radius:16px;border:none;font-size:13px;cursor:pointer;transition:all .2s;background:transparent;color:#9CA3AF;font-weight:400">月付</button>
                        <button id="um-btn-yearly" onclick="UpgradeModal.setCycle('yearly')"
                            style="padding:5px 18px;border-radius:16px;border:none;font-size:13px;cursor:pointer;transition:all .2s;background:rgba(167,139,250,.25);color:#fff;font-weight:600">年付
                            <span style="font-size:10px;background:#34D399;color:#000;border-radius:4px;padding:1px 4px;margin-left:4px;vertical-align:middle">更划算</span>
                        </button>
                    </div>
                </div>
                <div id="um-cards" style="display:grid;grid-template-columns:repeat(2,1fr);gap:12px"></div>
                <div style="text-align:center;margin-top:16px">
                    <a href="/pricing/" style="font-size:12px;color:#6B7280;text-decoration:none" onmouseover="this.style.color='#A78BFA'" onmouseout="this.style.color='#6B7280'">📊 查看完整定价对比 →</a>
                </div>
                <div style="text-align:center;margin-top:10px;font-size:11px;color:#6ee7b7;letter-spacing:.3px">每一次选择，都是对 AI 审计时代的一次投票</div>
            </div>
        </div>`;

        _overlayEl = div.firstElementChild;

        // 点击背景关闭
        _overlayEl.addEventListener('click', function (e) {
            if (e.target === _overlayEl) close();
        });

        // hover 效果
        const style = document.createElement('style');
        style.textContent = '.um-plan-card:hover{border-color:rgba(167,139,250,.3)!important;background:rgba(255,255,255,.06)!important}';
        document.head.appendChild(style);

        document.body.appendChild(_overlayEl);

        // 初始渲染年付卡片
        _renderCards('yearly');
        return true;
    }

    /** 切换月付/年付 */
    function setCycle(cycle) {
        if (!_overlayEl) return;
        _renderCards(cycle);

        // 切换按钮高亮（直接操作 DOM，避免 style replace 正则问题）
        const btnMonthly = document.getElementById('um-btn-monthly');
        const btnYearly = document.getElementById('um-btn-yearly');
        if (btnMonthly && btnYearly) {
            if (cycle === 'monthly') {
                btnMonthly.style.background = 'rgba(167,139,250,.25)';
                btnMonthly.style.color = '#fff';
                btnMonthly.style.fontWeight = '600';
                btnYearly.style.background = 'transparent';
                btnYearly.style.color = '#9CA3AF';
                btnYearly.style.fontWeight = '400';
            } else {
                btnYearly.style.background = 'rgba(167,139,250,.25)';
                btnYearly.style.color = '#fff';
                btnYearly.style.fontWeight = '600';
                btnMonthly.style.background = 'transparent';
                btnMonthly.style.color = '#9CA3AF';
                btnMonthly.style.fontWeight = '400';
            }
        }
    }

    /** 打开套餐选择面板 */
    function open() {
        // 未登录 → 跳转登录
        const token = localStorage.getItem('access_token');
        if (!token) {
            console.log(LOG, '未登录，跳转登录页');
            window.location.href = '/auth/login.html?redirect=' + encodeURIComponent(window.location.pathname);
            return;
        }

        const ok = _ensureDOM();
        if (ok === false) return;  // fallback 已跳转

        console.log(LOG, '打开套餐选择面板');
        _overlayEl.style.opacity = '1';
        _overlayEl.style.pointerEvents = 'auto';
        if (_overlayEl.firstElementChild) {
            _overlayEl.firstElementChild.style.transform = 'scale(1)';
        }
    }

    /** 关闭套餐选择面板 */
    function close() {
        console.log(LOG, '关闭套餐选择面板');
        if (_overlayEl) {
            _overlayEl.style.opacity = '0';
            _overlayEl.style.pointerEvents = 'none';
            if (_overlayEl.firstElementChild) {
                _overlayEl.firstElementChild.style.transform = 'scale(.95)';
            }
        }
    }

    /** 选择套餐 → 关闭选择面板 → 打开统一支付弹窗 */
    function selectPlan(planCode) {
        console.log(LOG, '选择套餐', planCode, '周期', _currentCycle);
        close();

        if (!window.UnifiedPay) {
            console.error(LOG, 'UnifiedPay 模块未加载，回退到定价页');
            window.location.href = '/pricing/';
            return;
        }

        const B = window.BillingV8;

        window.UnifiedPay.open({
            plan: planCode,
            cycle: _currentCycle,
            onSuccess: function (result) {
                console.log(LOG, '支付成功回调', result);
                // Chat 内: 刷新额度标签
                if (typeof window.loadCreditTag === 'function') {
                    window.loadCreditTag();
                }
                // 刷新用户信息
                if (typeof window.loadUserInfo === 'function') {
                    window.loadUserInfo();
                }
                // Toast 提示
                if (window.utils?.showToast) {
                    const name = B?.PLAN_NAMES?.[planCode] || planCode;
                    window.utils.showToast('🎉 已成功升级到 ' + name + '！', 'success');
                }
            }
        });
    }

    function toggleCompare() { open(); }

    window.UpgradeModal = {
        open, close, toggleCompare, selectPlan, setCycle,
        // 向后兼容
        _select: selectPlan, _setCycle: setCycle, _pay: selectPlan,
        _mockPay() { }, _cancelPay: close, _backToStep1: open,
    };

    console.log(LOG, '模块已加载 v2.1');
})();
