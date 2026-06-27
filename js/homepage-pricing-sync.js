/**
 * homepage-pricing-sync.js — 首页定价卡片 数据驱动渲染模块
 *
 * 职责: 等 BillingV8 从 /api/v1/plans 加载 DB 真值后, 用 _renderCard() 把
 *       首页 #home-pricing-grid 的 5 张套餐卡片整体渲染出来。
 *       与定价页 (pricing/index.html) 同源同算法, 仅卡片视觉风格沿用首页 Lovable 样式。
 *
 * 真值源: 数据库表 plan_definitions (后台"套餐管理"可改), 经 /api/v1/plans → BillingV8。
 *         本文件不含任何价格 / 点数 / 人数硬编码。
 */
(function () {
    'use strict';

    // 仅"营销文案/样式"配置 — 不含价格/点数/人数等数值 (数值全部来自 BillingV8)
    const PLAN_VIEW = {
        FREE: {
            desc: '零成本体验，效率工具尝鲜',
            boxCls: 'bg-white/5 border border-white/10',
            creditCls: 'text-gray-300',
            bullets: [
                { icon: '✓', text: 'AI问答 · 数据清洗 · 现金流量表（扣点）' },
                { icon: '✓', text: '预审检查报告预览' },
                { icon: '🎁', text: '赠送7天专业版试用 + 首购优惠券' },
            ],
            btn: { text: '注册体验', href: '/auth/login.html', cls: 'border border-white/10 text-gray-300 hover:bg-white/5' },
        },
        BASIC: {
            desc: '经济入门，轻松应对日常轻量审计',
            boxCls: 'bg-white/5 border border-white/10',
            creditCls: 'text-accent-blue',
            bullets: [
                { icon: '✓', text: '数据清洗 + 现金流编制永久免费（不扣点）' },
                { icon: '✓', text: '智能预审检查 · 报告复核 · 联合编制' },
                { icon: '✓', text: '单体财审/税审/研发专审/高新专审' },
                { icon: '✓', text: '__CREDITS_UPLOAD__' },
            ],
            btn: { text: '选择普通版', cls: 'border-2 border-accent-blue bg-transparent text-white hover:bg-accent-blue/10' },
        },
        PRO: {
            popular: true,
            desc: '高频效率之选，功能更齐全',
            boxCls: 'bg-accent-blue/10 border border-accent-blue/30',
            creditCls: 'text-accent-blue',
            extra: '+ 所有底稿编制 + 审计沟通 + 研发台账',
            bullets: [
                { icon: '✓', text: '普通版所有功能' },
                { icon: '✓', text: '母子合并财审所有功能 · 审计沟通' },
                { icon: '✓', text: '研发费用台账 · 工时台账' },
                { icon: '✓', text: '__CREDITS_UPLOAD__' },
                { icon: '🎁', text: '新注册赠送7天专业版体验', bold: true },
            ],
            btn: { text: '选择专业版', cls: 'bg-gradient-brand text-white shadow-brand hover:shadow-elevated hover:scale-[1.02]' },
        },
        PREMIUM: {
            desc: '高级升阶方案，{members}人团队协作',
            boxCls: 'bg-accent-orange/10 border border-accent-orange/30',
            creditCls: 'text-accent-orange',
            extra: '+ 实质性程序 + 研发加计备查',
            bullets: [
                { icon: '✓', text: '专业版全部功能' },
                { icon: '✓', cls: 'text-accent-orange', bold: true, text: '备案助手 · 底稿归档资料自动生成' },
                { icon: '✓', text: '银行流水核查 · 函证自动生成等实质性程序' },
                { icon: '✓', text: '{members}人团队协作 · 权限管理' },
                { icon: '✓', text: '__CREDITS_UPLOAD__' },
            ],
            btn: { text: '选择尊享版', cls: 'border-2 border-accent-orange bg-transparent text-white hover:bg-accent-orange/10' },
        },
        TEAM: {
            desc: '机构级全能平台，适配{members}人团队',
            boxCls: 'bg-accent-purple/10 border border-accent-purple/30',
            creditCls: 'text-accent-purple',
            extra: '+ 增值功能 + 全税种风险分析',
            bullets: [
                { icon: '✓', text: '尊享版全部功能' },
                { icon: '✓', cls: 'text-accent-purple', bold: true, text: '增值功能 · 全税种风险分析' },
                { icon: '✓', text: '财税尽调报告 · 本地文档编制' },
                { icon: '✓', text: '{members}人团队协作 · 专属经理支持' },
                { icon: '✓', text: '__CREDITS_UPLOAD__' },
            ],
            btn: { text: '选择旗舰版', cls: 'border-2 border-accent-purple bg-transparent text-white hover:bg-accent-purple/10' },
        },
    };

    const CYCLE_NAME = { monthly: '月付', quarterly: '季付', yearly: '年付' };
    const CYCLE_SUFFIX = { monthly: '/月', quarterly: '/季', yearly: '/年' };
    const HOVER_ACCENT = { PREMIUM: 'accent-orange', TEAM: 'accent-purple' };

    // 当前选择的周期 (按 plan 记录, 默认年付)
    const _cycleByPlan = {};

    function _yuan(n) {
        if (n == null || isNaN(n)) return '';
        return '¥' + Math.round(Number(n)).toLocaleString();
    }
    function _tpl(s, vars) {
        return String(s).replace(/\{(\w+)\}/g, (_, k) => (vars[k] != null ? vars[k] : ''));
    }

    /** 价格区块 (含周期切换) — 返回 { html, price, cycle } */
    function _priceBlock(plan, B) {
        if (plan === 'FREE') {
            return {
                html: '<span class="font-display text-3xl font-bold text-white">¥0</span>'
                    + '<span class="text-sm text-gray-500">/永久</span>',
                price: 0, cycle: 'yearly',
            };
        }
        const opts = B.PLAN_PRICING_OPTIONS[plan] || {};
        const yearly = opts.yearly != null ? opts.yearly : (B.PLAN_YEARLY_PRICES[plan] || 0);
        const first = B.FIRST_PURCHASE_PRICES[plan];
        const cycles = ['monthly', 'quarterly', 'yearly'].filter(c => c === 'yearly' || opts[c]);
        let cur = _cycleByPlan[plan] || 'yearly';
        if (!cycles.includes(cur)) cur = 'yearly';
        const price = opts[cur] != null ? opts[cur] : yearly;

        // 周期切换 toggle (仅当后台配了月/季价格)
        let toggle = '';
        if (opts.monthly || opts.quarterly) {
            toggle = '<div class="flex gap-1 mb-3 p-1 rounded-lg bg-white/5 border border-white/10">'
                + cycles.map(c => {
                    const active = c === cur;
                    let pct = 0;
                    if (c === 'quarterly' && opts.monthly && opts.quarterly) pct = Math.round((1 - opts.quarterly / (opts.monthly * 3)) * 100);
                    else if (c === 'yearly' && opts.monthly) pct = Math.round((1 - yearly / (opts.monthly * 12)) * 100);
                    const pb = pct > 0 ? ' <span class="text-[10px] text-accent-green">省' + pct + '%</span>' : '';
                    const base = 'flex-1 px-2 py-1 rounded-md text-xs font-medium transition-all';
                    const cls = active
                        ? base + ' bg-accent-blue/20 text-accent-blue border border-accent-blue/30'
                        : base + ' text-gray-400 hover:text-white';
                    return '<button type="button" data-cycle-btn data-plan="' + plan + '" data-cycle="' + c + '" class="' + cls + '">' + CYCLE_NAME[c] + pb + '</button>';
                }).join('') + '</div>';
        }

        // 折合月价 (仅年付显示)
        let alt = '';
        if (cur === 'yearly' && yearly) {
            alt = opts.monthly ? ('月付 ' + _yuan(opts.monthly) + '/月') : ('折合 ' + _yuan(Math.round(yearly / 12)) + '/月');
        }
        const promo = (cur === 'yearly' && first) ? '<div class="promo-price mt-1">🎁 首次购买仅 ' + _yuan(first) + '/年</div>' : '';

        const html = toggle + '<div>'
            + '<span class="font-display text-3xl font-bold text-white">' + _yuan(price) + '</span>'
            + '<span class="text-sm text-gray-500">' + CYCLE_SUFFIX[cur] + '</span>'
            + (alt ? '<div class="text-xs text-accent-green mt-1">' + alt + '</div>' : '')
            + promo
            + '</div>';
        return { html, price, cycle: cur };
    }

    /** 渲染单张卡片 — 所有数值均来自 BillingV8 (DB 真值) */
    function _renderCard(plan, B) {
        const v = PLAN_VIEW[plan];
        if (!v) return '';
        const credits = B.MONTHLY_CREDIT_LIMITS[plan];
        const upload = B.PLAN_UPLOAD_MB[plan];
        const members = B.PLAN_MAX_MEMBERS[plan];
        const days = B.PLAN_RETENTION_DAYS[plan];
        const ret = (typeof B.formatRetention === 'function' && days != null)
            ? B.formatRetention(days)
            : (days ? days + '天' : '-');
        const creditsTxt = (credits != null ? credits : 0).toLocaleString();
        const vars = { members, credits: creditsTxt, upload, ret };
        const creditsUpload = '每月' + creditsTxt + '点 · ' + (upload != null ? upload : '-') + 'MB上传 · 数据保留' + ret;

        const pb = _priceBlock(plan, B);

        const bullets = v.bullets.map(b => {
            const text = b.text === '__CREDITS_UPLOAD__' ? creditsUpload : _tpl(b.text, vars);
            const span = b.bold ? '<span class="font-semibold">' + text + '</span>' : '<span>' + text + '</span>';
            const iconCls = b.cls || 'text-accent-green';
            return '<li class="flex items-start gap-2"><span class="' + iconCls + ' mt-0.5">' + b.icon + '</span>' + span + '</li>';
        }).join('');

        const box = '<div class="' + v.boxCls + ' rounded-lg p-3 mb-5">'
            + '<p class="text-xs text-gray-400">月度点数</p>'
            + '<p class="text-sm font-semibold ' + v.creditCls + '">' + creditsTxt + '点/月</p>'
            + (v.extra ? '<p class="text-xs text-accent-green mt-1">' + v.extra + '</p>' : '')
            + '</div>';

        const hoverAccent = HOVER_ACCENT[plan] || 'accent-blue';
        const frame = v.popular
            ? 'relative flex flex-col p-6 rounded-2xl border border-accent-blue shadow-brand bg-bg-card scale-[1.02] z-10 hover:-translate-y-1 hover:shadow-elevated transition-all duration-300'
            : 'relative flex flex-col p-6 rounded-2xl border border-white/5 shadow-card bg-bg-card hover:shadow-brand hover:border-' + hoverAccent + '/30 hover:-translate-y-1 hover:scale-[1.01] transition-all duration-300';
        const badge = v.popular
            ? '<div class="absolute -top-3 left-1/2 -translate-x-1/2 bg-gradient-brand text-white text-xs font-semibold px-4 py-1 rounded-full">最受欢迎</div>'
            : '';

        let btn;
        if (plan === 'FREE') {
            btn = '<a href="' + v.btn.href + '" class="block w-full text-center py-2.5 px-4 rounded-lg ' + v.btn.cls + ' transition-all text-sm font-medium">' + v.btn.text + '</a>';
        } else {
            btn = '<button type="button" data-pay-btn data-plan="' + plan + '" data-price="' + pb.price + '" data-cycle="' + pb.cycle + '" class="block w-full text-center py-2.5 px-4 rounded-lg ' + v.btn.cls + ' transition-all duration-300 text-sm font-medium">' + v.btn.text + '</button>';
        }

        const name = (B.PLAN_NAMES && B.PLAN_NAMES[plan]) || plan;
        return '<div data-plan="' + plan + '" class="' + frame + '">' + badge
            + '<h3 class="font-display text-xl font-bold text-white">' + name + '</h3>'
            + '<p class="text-sm text-gray-400 mb-4">' + _tpl(v.desc, vars) + '</p>'
            + '<div class="mb-4">' + pb.html + '</div>'
            + box
            + '<ul class="space-y-2.5 mb-6 flex-1 text-sm">' + bullets + '</ul>'
            + btn
            + '</div>';
    }

    function _openPay(plan, price, cycle) {
        const token = localStorage.getItem('access_token');
        if (!token) {
            const ret = encodeURIComponent(window.location.pathname + window.location.search + '#pricing');
            window.location.href = '/auth/login.html?redirect=' + ret;
            return;
        }
        if (!window.UnifiedPay) {
            console.error('[homepage-pricing] UnifiedPay 未加载');
            window.location.href = '/pricing/';
            return;
        }
        window.UnifiedPay.open({
            plan: plan,
            cycle: cycle,
            price: price,
            onSuccess: function () { window.location.href = '/workspace/'; },
        });
    }

    function render() {
        const B = window.BillingV8;
        const grid = document.getElementById('home-pricing-grid');
        if (!B || !grid) return;
        const tiers = B.PLAN_TIERS || ['FREE', 'BASIC', 'PRO', 'PREMIUM', 'TEAM'];
        grid.innerHTML = tiers.map(t => _renderCard(t, B)).join('');

        grid.querySelectorAll('[data-cycle-btn]').forEach(b => {
            b.addEventListener('click', function (e) {
                e.preventDefault();
                _cycleByPlan[b.dataset.plan] = b.dataset.cycle;
                render();
            });
        });
        grid.querySelectorAll('[data-pay-btn]').forEach(b => {
            b.addEventListener('click', function (e) {
                e.preventDefault();
                _openPay(b.dataset.plan, Number(b.dataset.price), b.dataset.cycle);
            });
        });
    }

    function init() {
        // 等 BillingV8 从 /api/v1/plans 同步 DB 真值后再渲染
        if (window.BillingV8 && window.BillingV8.ready) {
            window.BillingV8.ready.then(render).catch(render);
        } else {
            // BillingV8 未就绪 (脚本加载顺序异常), 兜底用当前常量渲染
            setTimeout(render, 100);
        }
        // DB 数据再次刷新时重新渲染
        window.addEventListener('billingv8:plans-ready', render);
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})();
