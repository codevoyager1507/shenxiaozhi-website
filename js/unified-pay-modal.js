/**
 * unified-pay-modal.js — 统一支付弹窗模块
 *
 * 🔴 唯一支付弹窗入口: 所有页面（Chat / 定价 / 钱包）共用。
 * 复用: billing-v8.js 常量、qrcodegen 库、utils.apiRequest
 *
 * API:
 *   window.UnifiedPay.open({ plan, cycle, onSuccess })
 *   window.UnifiedPay.close()
 *
 * 依赖: billing-v8.js, qrcodegen.min.js, utils (apiRequest)
 * 版本: 1.0.0
 * 创建: 2026-04-12
 */
(function () {
    'use strict';

    const LOG = '[UnifiedPay]';

    // ================================================================
    // 配置常量 — 从 billing-v8.js 复用，此处仅做 fallback 映射
    // ================================================================

    const PLAN_ICONS = { BASIC: '⚡', PRO: '🚀', PREMIUM: '👑', TEAM: '🏢' };
    const PLAN_DESCS = {
        BASIC: '个人/兼职审计员', PRO: '专业审计人员',
        PREMIUM: '小型事务所 · 5人团队', TEAM: '中大型事务所 · 10人团队'
    };
    const PLAN_ACCENTS = {
        BASIC: '#60A5FA', PRO: '#A78BFA', PREMIUM: '#FBBF24', TEAM: '#34D399'
    };
    const CYCLE_SUFFIX = { monthly: '/月', quarterly: '/季', yearly: '/年' };
    const POLL_INTERVAL_MS = 3000;

    // ================================================================
    // 内部状态
    // ================================================================

    let _orderId = null;
    let _pollTimer = null;
    let _done = false;
    let _onSuccess = null;
    let _currentPlan = null;
    let _currentCycle = null;
    let _overlayEl = null;

    // ================================================================
    // DOM 构建 — 懒创建，只创建一次
    // ================================================================

    /** 确保弹窗 DOM 已注入页面 */
    function _ensureDOM() {
        if (_overlayEl) return;
        console.log(LOG, '初始化弹窗 DOM');

        const div = document.createElement('div');
        div.innerHTML = `
        <div id="upm-overlay" class="upm-overlay" onclick="if(event.target===this)window.UnifiedPay.close()">
            <div class="upm-card">
                <button class="upm-close-btn" onclick="window.UnifiedPay.close()" title="关闭">&times;</button>

                <!-- 套餐信息 -->
                <div class="upm-plan-header">
                    <span class="upm-plan-icon" id="upm-icon"></span>
                    <div class="upm-plan-info">
                        <div class="upm-plan-name" id="upm-plan-name"></div>
                        <div class="upm-plan-desc" id="upm-plan-desc"></div>
                    </div>
                </div>

                <!-- 价格 -->
                <div id="upm-price-wrap">
                    <span class="upm-price" id="upm-price"></span>
                </div>
                <div class="upm-cycle" id="upm-cycle"></div>

                <!-- 优惠码（暂时隐藏：支付链条太长影响用户决策） -->
                <div class="upm-coupon-wrap" id="upm-coupon-wrap" style="display:none;">
                    <a class="upm-coupon-toggle" id="upm-coupon-toggle" href="javascript:void(0)"
                       onclick="window.UnifiedPay._toggleCoupon()">有优惠码？</a>
                    <div class="upm-coupon-body" id="upm-coupon-body">
                        <div class="upm-coupon-row">
                            <input type="text" class="upm-coupon-input" id="upm-coupon-input"
                                   placeholder="输入优惠码" maxlength="32" autocomplete="off">
                            <button class="upm-coupon-btn" id="upm-coupon-btn"
                                    onclick="window.UnifiedPay._applyCoupon()">使用</button>
                        </div>
                        <div class="upm-coupon-result" id="upm-coupon-result"></div>
                    </div>
                </div>

                <!-- 加载中 -->
                <div class="upm-loading" id="upm-loading">
                    <div class="upm-spinner"></div>
                    <div class="upm-loading-text">正在创建订单...</div>
                </div>

                <!-- QR 码区域 -->
                <div class="upm-qr-section" id="upm-qr-section">
                    <div class="upm-qr-frame">
                        <canvas class="upm-qr-canvas" id="upm-qr-canvas" width="200" height="200"></canvas>
                    </div>
                    <div class="upm-status waiting" id="upm-status">请使用微信扫码支付</div>
                    <div class="upm-pioneer-badge" style="margin-top:10px;text-align:center;font-size:12px;color:rgba(255,255,255,0.5);letter-spacing:0.5px;">AI 审计先行者</div>
                    <div class="upm-order-no" id="upm-order-no"></div>
                    <div class="upm-actions">
                        <button class="upm-btn-mock" id="upm-mock-btn"
                                onclick="window.UnifiedPay._mockPay()">🧪 模拟支付（测试）</button>
                        <button class="upm-btn-cancel"
                                onclick="window.UnifiedPay.close()">取消支付</button>
                    </div>
                    <div class="upm-mission-slogan" style="margin-top:12px;text-align:center;font-size:11px;color:#6ee7b7;letter-spacing:0.3px;">每一次选择，都是对 AI 审计时代的一次投票</div>
                </div>
            </div>
        </div>`;

        _overlayEl = div.firstElementChild;
        document.body.appendChild(_overlayEl);
    }

    // ================================================================
    // 核心 API: open / close
    // ================================================================

    /**
     * 打开统一支付弹窗
     *
     * @param {Object}   opts
     * @param {string}   opts.plan       - 套餐编码 (BASIC/PRO/PREMIUM/TEAM) 或权益包编码 (BOOST_20/BOOST_50/BOOST_100)
     * @param {string}  [opts.cycle]     - 计费周期 monthly/quarterly/yearly (默认 yearly)
     * @param {number}  [opts.price]     - 显示价格 (元); 不传则从 billing-v8.js 取
     * @param {string}  [opts.label]     - 自定义标题; 不传则用套餐名
     * @param {Function}[opts.onSuccess] - 支付成功回调
     */
    function open(opts) {
        if (!opts || !opts.plan) {
            console.error(LOG, 'open() 缺少 plan 参数');
            return;
        }

        // 防重入: 弹窗已打开时不允许再次打开
        if (_overlayEl && _overlayEl.classList.contains('active')) {
            console.warn(LOG, 'open() 弹窗已打开，忽略重复调用');
            return;
        }

        _ensureDOM();

        const plan = opts.plan;
        const cycle = opts.cycle || 'yearly';
        const B = window.BillingV8;
        const isBoost = plan.startsWith('BOOST_');

        console.log(LOG, '打开支付弹窗', { plan, cycle, isBoost });

        // 存储当前参数
        _currentPlan = plan;
        _currentCycle = cycle;
        _onSuccess = opts.onSuccess || null;
        _done = false;
        _orderId = null;

        // ── 填充套餐信息 ──
        _fillPlanInfo(plan, cycle, opts.price, opts.label, isBoost);

        // ── 重置 UI 状态 ──
        _resetUI();

        // ── 显示弹窗（先展示，让用户可输入优惠码后再下单） ──
        _overlayEl.classList.add('active');

        // ── 发起支付（延迟到用户确认，不立即创建订单） ──
        _awaitAndCreateOrder(plan, cycle, isBoost);
    }

    /** 关闭弹窗 */
    function close() {
        console.log(LOG, '关闭支付弹窗');
        _stopPolling();

        // 取消后端待支付订单（避免僵尸订单堆积）
        if (_orderId && !_done) {
            const cancelId = _orderId;
            window.utils.apiRequest(
                '/v1/payment/order/' + cancelId + '/cancel',
                { method: 'POST' }
            ).catch(e => console.warn(LOG, '取消订单失败(可忽略)', e));
        }

        _orderId = null;
        _done = false;
        _currentPlan = null;
        _currentCycle = null;
        _onSuccess = null;
        if (_overlayEl) {
            _overlayEl.classList.remove('active');
        }
    }

    // ================================================================
    // 套餐信息填充
    // ================================================================

    function _fillPlanInfo(plan, cycle, priceOverride, labelOverride, isBoost) {
        const B = window.BillingV8;

        // 图标
        const iconEl = document.getElementById('upm-icon');
        iconEl.textContent = isBoost ? '⚡' : (PLAN_ICONS[plan] || '📦');

        // 名称
        const nameEl = document.getElementById('upm-plan-name');
        if (labelOverride) {
            nameEl.textContent = labelOverride;
        } else if (isBoost) {
            const bp = B?.BOOST_PACKAGES?.find(p => p.key === plan);
            nameEl.textContent = bp ? bp.label + '（' + bp.credits + '点）' : plan;
        } else {
            nameEl.textContent = B?.PLAN_NAMES?.[plan] || plan;
        }

        // 描述
        const descEl = document.getElementById('upm-plan-desc');
        descEl.textContent = isBoost ? '权益包 · 30天内有效' : (PLAN_DESCS[plan] || '');

        // 价格
        _fillPrice(plan, cycle, priceOverride, isBoost);

        // 周期
        const cycleEl = document.getElementById('upm-cycle');
        cycleEl.textContent = isBoost ? '' : (CYCLE_SUFFIX[cycle] || '/年');

        console.log(LOG, '套餐信息已填充', {
            name: nameEl.textContent,
            desc: descEl.textContent
        });
    }

    /** 填充价格区域 (含首购优惠展示) */
    function _fillPrice(plan, cycle, priceOverride, isBoost) {
        const B = window.BillingV8;
        const priceWrap = document.getElementById('upm-price-wrap');
        const priceEl = document.getElementById('upm-price');

        let displayPrice, originalPrice;

        if (priceOverride != null) {
            displayPrice = priceOverride;
        } else if (isBoost) {
            const bp = B?.BOOST_PACKAGES?.find(p => p.key === plan);
            displayPrice = bp ? bp.price : 0;
        } else {
            const opts = B?.PLAN_PRICING_OPTIONS?.[plan];
            displayPrice = opts?.[cycle] ?? opts?.yearly ?? 0;
        }

        // 首购优惠: 仅非权益包 + 年付
        const firstPrice = !isBoost ? (B?.FIRST_PURCHASE_PRICES?.[plan] ?? null) : null;
        const showFirst = firstPrice && (cycle === 'yearly') && firstPrice < displayPrice;

        if (showFirst) {
            originalPrice = displayPrice;
            displayPrice = firstPrice;
        }

        // 渲染
        const accent = PLAN_ACCENTS[plan] || '#A78BFA';
        if (showFirst) {
            priceWrap.innerHTML = '<span class="upm-price-original">¥' + originalPrice.toLocaleString() + '</span>'
                + '<span class="upm-price" id="upm-price" style="color:' + accent + '">¥' + displayPrice.toLocaleString() + '</span>'
                + '<div class="upm-first-badge">🎁 首购优惠</div>';
        } else {
            priceWrap.innerHTML = '<span class="upm-price" id="upm-price" style="color:' + accent + '">¥' + displayPrice.toLocaleString() + '</span>';
        }

        console.log(LOG, '价格填充', { displayPrice, originalPrice, showFirst });
    }

    // ================================================================
    // UI 状态管理
    // ================================================================

    function _resetUI() {
        // 重置优惠码区域为折叠状态
        const couponInput = document.getElementById('upm-coupon-input');
        if (couponInput) couponInput.value = '';
        const couponResult = document.getElementById('upm-coupon-result');
        if (couponResult) { couponResult.className = 'upm-coupon-result'; couponResult.textContent = ''; }
        const couponBody = document.getElementById('upm-coupon-body');
        if (couponBody) couponBody.classList.remove('expanded');
        const couponToggle = document.getElementById('upm-coupon-toggle');
        if (couponToggle) { couponToggle.style.display = ''; couponToggle.textContent = '有优惠码？'; }

        // URL 参数自动填充优惠码 ?coupon=XXX
        try {
            const urlCode = new URLSearchParams(window.location.search).get('coupon');
            if (urlCode && couponInput && couponBody && couponToggle) {
                couponInput.value = urlCode;
                couponBody.classList.add('expanded');
                couponToggle.style.display = 'none';
                console.log(LOG, 'URL 自动填充优惠码', urlCode);
            }
        } catch (_) { }

        // 显示加载、隐藏QR
        _showLoading(true);
        _showQR(false);

        console.log(LOG, 'UI 已重置');
    }

    function _showLoading(show) {
        const el = document.getElementById('upm-loading');
        if (el) el.style.display = show ? 'block' : 'none';
    }

    function _showQR(show) {
        const el = document.getElementById('upm-qr-section');
        if (el) el.className = 'upm-qr-section' + (show ? ' visible' : '');
    }

    function _setStatus(text, type) {
        const el = document.getElementById('upm-status');
        if (!el) return;
        el.textContent = text;
        el.className = 'upm-status ' + (type || 'waiting');
    }

    // ================================================================
    // 支付流程: 优惠码(可选) → 创建订单 → 渲染QR → 轮询状态
    // ================================================================

    /** 创建订单（URL 优惠码自动带入，手动优惠码通过 _applyCoupon 触发重建） */
    function _awaitAndCreateOrder(plan, cycle, isBoost) {
        _createOrder(plan, cycle, isBoost);
    }

    async function _createOrder(plan, cycle, isBoost) {
        console.log(LOG, '创建订单...', { plan, cycle });

        const couponCode = document.getElementById('upm-coupon-input')?.value.trim();
        // 按用户实际选择的周期下单；后端会按 plan_config 的 monthly/quarterly/yearly_price 计费
        // 若该套餐未配置所选周期价格，后端会回退到 yearly（见 payment_service.get_plan_price_sync）
        const billingCycle = isBoost ? null : (cycle || 'yearly');

        let payUrl = '/v1/payment/pay?plan=' + encodeURIComponent(plan) + '&channel=wechat';
        if (billingCycle) payUrl += '&billing_cycle=' + encodeURIComponent(billingCycle);
        if (couponCode) payUrl += '&coupon_code=' + encodeURIComponent(couponCode);

        // crypto.randomUUID() 仅在 HTTPS / localhost 安全上下文可用，HTTP 局域网需降级
        const _genUUID = () => {
            if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
                return crypto.randomUUID();
            }
            return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
                const r = Math.random() * 16 | 0;
                return (c === 'x' ? r : (r & 0x3 | 0x8)).toString(16);
            });
        };

        try {
            const resp = await window.utils.apiRequest(payUrl, {
                method: 'POST',
                headers: { 'Idempotency-Key': _genUUID() }
            });

            console.log(LOG, '订单创建成功', { orderId: resp.order_id, orderNo: resp.order_no });

            _orderId = resp.order_id;
            _showLoading(false);
            _showQR(true);

            // 渲染 QR 码
            const qrUrl = resp.qr_code_url || '';
            _renderQR(qrUrl);

            // 订单号
            document.getElementById('upm-order-no').textContent = '订单号：' + (resp.order_no || resp.order_id);
            _setStatus('请使用微信扫码支付', 'waiting');

            // Mock 按钮 (测试环境)
            const mockBtn = document.getElementById('upm-mock-btn');
            if (mockBtn) {
                const isMock = !qrUrl || qrUrl.startsWith('data:');
                mockBtn.className = 'upm-btn-mock' + (isMock ? ' visible' : '');
            }

            // 启动轮询
            _startPolling();

        } catch (e) {
            console.error(LOG, '创建订单失败', e);
            close();
            alert(e.message || '创建订单失败');
        }
    }

    // ================================================================
    // QR 码渲染 — 复用 qrcodegen 库
    // ================================================================

    /** 在 canvas 上用 qrcodegen 绘制二维码 */
    function _renderQR(url) {
        const canvas = document.getElementById('upm-qr-canvas');
        if (!canvas) {
            console.warn(LOG, 'QR canvas 未找到');
            return;
        }

        const ctx = canvas.getContext('2d');
        const size = canvas.width;
        ctx.clearRect(0, 0, size, size);

        if (window.qrcodegen && url && !url.startsWith('data:')) {
            try {
                const qr = window.qrcodegen.QrCode.encodeText(
                    url, window.qrcodegen.QrCode.Ecc.MEDIUM
                );
                const cells = qr.size;
                const cellSize = size / (cells + 2);  // 1-cell quiet zone

                ctx.fillStyle = '#FFFFFF';
                ctx.fillRect(0, 0, size, size);
                ctx.fillStyle = '#000000';

                for (let y = 0; y < cells; y++) {
                    for (let x = 0; x < cells; x++) {
                        if (qr.getModule(x, y)) {
                            ctx.fillRect(
                                (x + 1) * cellSize,
                                (y + 1) * cellSize,
                                cellSize, cellSize
                            );
                        }
                    }
                }

                console.log(LOG, 'QR 码渲染成功', { cells });
                return;
            } catch (e) {
                console.warn(LOG, 'qrcodegen 渲染失败', e);
            }
        }

        // data: URI 或 fallback → 显示 mock 提示
        ctx.fillStyle = '#FFF';
        ctx.fillRect(0, 0, size, size);
        ctx.fillStyle = '#333';
        ctx.font = '14px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('测试环境', size / 2, size / 2 - 10);
        ctx.fillText('请点击模拟支付', size / 2, size / 2 + 14);
        console.log(LOG, 'QR 使用 fallback 渲染');
    }

    // ================================================================
    // 支付状态轮询
    // ================================================================

    function _startPolling() {
        _stopPolling();
        _done = false;
        console.log(LOG, '启动支付轮询', { interval: POLL_INTERVAL_MS });
        _pollTimer = setInterval(_checkPayStatus, POLL_INTERVAL_MS);
        _checkPayStatus();  // 立即检查一次
    }

    function _stopPolling() {
        if (_pollTimer) {
            clearInterval(_pollTimer);
            _pollTimer = null;
            console.log(LOG, '停止支付轮询');
        }
    }

    async function _checkPayStatus() {
        if (_done || !_orderId) return;

        try {
            const order = await window.utils.apiRequest(
                '/v1/payment/order/' + _orderId + '/status'
            );

            if (order.payment_status === 'paid') {
                if (_done) return;  // 防重入
                _done = true;
                _stopPolling();

                console.log(LOG, '支付成功!', { orderId: _orderId });
                _setStatus('✓ 支付成功！', 'success');

                // 延迟后关闭并触发回调
                const resultData = { orderId: _orderId, plan: _currentPlan };
                const successFn = _onSuccess;
                setTimeout(() => {
                    close();
                    if (typeof successFn === 'function') {
                        console.log(LOG, '执行 onSuccess 回调', resultData);
                        successFn(resultData);
                    }
                }, 1200);
            }
        } catch (e) {
            // 轮询失败静默忽略，下次重试
        }
    }

    // ================================================================
    // 模拟支付 (测试环境)
    // ================================================================

    async function _mockPay() {
        if (_done || !_orderId) return;
        console.log(LOG, '执行模拟支付', { orderId: _orderId });

        const btn = document.getElementById('upm-mock-btn');
        if (btn) { btn.disabled = true; btn.textContent = '处理中...'; }

        try {
            await window.utils.apiRequest(
                '/v1/payment/mock/complete/' + _orderId,
                { method: 'POST' }
            );
            // 轮询会自动检测到 paid 状态
            console.log(LOG, '模拟支付请求已发送');
        } catch (e) {
            console.error(LOG, '模拟支付失败', e);
            _setStatus(e.message || '模拟支付失败', 'error');
            if (btn) { btn.disabled = false; btn.textContent = '🧪 模拟支付（测试）'; }
        }
    }

    // ================================================================
    // 优惠码：折叠/展开 + 验证并重新下单
    // ================================================================

    /** 切换优惠码输入区折叠/展开 */
    function _toggleCoupon() {
        const body = document.getElementById('upm-coupon-body');
        const toggle = document.getElementById('upm-coupon-toggle');
        if (body) {
            body.classList.toggle('expanded');
            if (toggle) toggle.style.display = body.classList.contains('expanded') ? 'none' : '';
        }
    }

    /** 验证优惠码 → 有效则重新创建订单 */
    async function _applyCoupon() {
        const code = document.getElementById('upm-coupon-input')?.value.trim();
        const resultEl = document.getElementById('upm-coupon-result');
        const btn = document.getElementById('upm-coupon-btn');
        if (!resultEl) return;

        if (!code) {
            resultEl.className = 'upm-coupon-result';
            resultEl.textContent = '';
            return;
        }

        if (!_currentPlan) return;

        console.log(LOG, '验证优惠码', { code, plan: _currentPlan });
        if (btn) { btn.disabled = true; btn.textContent = '验证中...'; }

        // 获取当前价格用于验证 (匹配实际周期和首购价)
        const B = window.BillingV8;
        const isBoost = _currentPlan.startsWith('BOOST_');
        let price;
        if (isBoost) {
            const bp = B?.BOOST_PACKAGES?.find(p => p.key === _currentPlan);
            price = bp ? bp.price : 0;
        } else {
            const opts = B?.PLAN_PRICING_OPTIONS?.[_currentPlan];
            const cycle = _currentCycle || 'yearly';
            price = opts?.[cycle] ?? opts?.yearly ?? 0;
            // 首购价: 仅年付时检查
            if (cycle === 'yearly') {
                const fp = B?.FIRST_PURCHASE_PRICES?.[_currentPlan];
                if (fp && fp < price) price = fp;
            }
        }

        try {
            const r = await window.utils.apiRequest(
                '/v1/payment/coupon/validate?code=' + encodeURIComponent(code)
                + '&plan=' + encodeURIComponent(_currentPlan)
                + '&amount=' + price
            );

            if (r.valid) {
                resultEl.className = 'upm-coupon-result success';
                resultEl.textContent = '✓ ' + r.name + '：¥' + r.original_amount
                    + ' → ¥' + r.final_amount + '（省 ¥' + r.discount_amount + '）';
                console.log(LOG, '优惠码有效，重新创建订单', r);

                // 重新创建订单（带优惠码）
                _stopPolling();
                _showLoading(true);
                _showQR(false);
                const cycle = _currentCycle || 'yearly';
                await _createOrder(_currentPlan, cycle, isBoost);
            } else {
                resultEl.className = 'upm-coupon-result error';
                resultEl.textContent = '✕ ' + r.error;
                console.log(LOG, '优惠码无效', r.error);
            }
        } catch (e) {
            resultEl.className = 'upm-coupon-result error';
            resultEl.textContent = '✕ ' + (e.message || '验证失败');
            console.error(LOG, '优惠码验证请求失败', e);
        } finally {
            if (btn) { btn.disabled = false; btn.textContent = '使用'; }
        }
    }

    /** @deprecated 兼容旧调用 */
    async function _validateCoupon() { return _applyCoupon(); }

    // ================================================================
    // 导出
    // ================================================================

    window.UnifiedPay = {
        open,
        close,
        // 内部方法 (供 HTML onclick 使用)
        _toggleCoupon,
        _applyCoupon,
        _validateCoupon,
        _mockPay,
    };

    console.log(LOG, '模块已加载');
})();
