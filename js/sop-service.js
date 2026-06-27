/**
 * sop-service.js — SOP 服务入口渲染模块
 * ====================================================
 * 职责：
 *   1. 提供 SopService.initHomepage()  — 官网 SOP1/SOP2 渲染（无需登录）
 *   2. 提供 SopService.initWorkbench() — 工作台 SOP3/SOP4 渲染（依赖登录态）
 *   3. 动态显示/隐藏规则：
 *      SOP1/SOP2: 始终显示
 *      SOP3: isLogin === true
 *      SOP4: isLogin && tier in PREMIUM_TIERS
 *
 * 依赖：
 *   - window.QRModal（qr-modal.js）
 *   - window.Auth.getCurrentUser（auth.js），仅工作台模式使用
 *
 * 二维码配置（后端暂未提供URL时使用本地图片占位）：
 *   可通过 window.SOP_OVERRIDES = { sop1: 'https://...', ... } 在页面中覆盖
 * ====================================================
 */

const SopService = (() => {
    const LOG = '[SopService]';

    // -------- 高级套餐 tier 列表（尊享版及旗舰版） --------
    const PREMIUM_TIERS = new Set([
        'PREMIUM', 'PREMIUM_MONTHLY', 'PREMIUM_YEARLY',
        'TEAM', 'TEAM_MONTHLY', 'TEAM_YEARLY',
        'CUSTOM'
    ]);

    // -------- 默认二维码配置（可被后端提供的 URL 覆盖） --------
    function _getConfig() {
        const overrides = window.SOP_OVERRIDES || {};
        return {
            sop1: {
                id: 'sop1',
                imageUrl: overrides.sop1 || '/www-assets/sop/sop1-community.png',
                title: '扫码加入 AI 审计社群',
                description: '与数百位审计从业者共同探讨，获取最新产品动态与行业干货',
                btnLabel: '加入 AI 审计社群',
                btnIcon: '👥'
            },
            sop2: {
                id: 'sop2',
                imageUrl: overrides.sop2 || '/www-assets/sop/sop2-presale.png',
                title: '扫码添加售前顾问',
                description: '扫码添加售前顾问，获取报价与演示',
                btnLabel: '联系客服',
                btnIcon: '💬'
            },
            sop3: {
                id: 'sop3',
                imageUrl: overrides.sop3 || '/www-assets/sop/sop3-support.png',
                title: '售后支持',
                description: '扫码联系专属售后支持，获取技术支持与问题解答',
                btnLabel: '售后支持',
                btnIcon: '🛎️'
            },
            sop4: {
                id: 'sop4',
                imageUrl: overrides.sop4 || '/www-assets/sop/sop4-premium.png',
                title: '尊享专属客服',
                description: '尊享客户专属服务 · 扫码添加您的专属客户经理',
                btnLabel: '尊享专属客服',
                btnIcon: '⭐'
            }
        };
    }

    // -------- 工具：打开对应 QRModal --------
    function _openQR(sopKey) {
        const cfg = _getConfig()[sopKey];
        if (!cfg) {
            console.warn(`${LOG} 未知 SOP key: ${sopKey}`);
            return;
        }
        console.log(`${LOG} 打开 QR 弹窗: ${sopKey}`);
        window.QRModal.open({
            title: cfg.title,
            description: cfg.description,
            imageUrl: cfg.imageUrl
        });
    }

    // -------- SOP1/SOP2 官网（已直接写入 HTML，不再动态创建） --------
    // SOP1 社群专区: 直接写在 index.html 的 help-section 之前
    // SOP2 悬浮按钮: 直接写在 index.html 的 </main> 之后
    // 两者的 onclick 直接调用 QRModal.open(...)，无需 JS 注入

    // -------- SOP3/SOP4 工作台 --------

    /**
     * 在工作台侧边栏渲染 SOP3/SOP4 入口
     * @param {boolean} isLogin  是否已登录
     * @param {string|null} tier 后端 subscription_tier
     */
    function _renderWorkbenchEntries(isLogin, tier) {
        console.log(`${LOG} 渲染工作台 SOP3/SOP4`, { isLogin, tier });

        // ====== 策略：嵌入侧边栏底部（用户信息区域上方） ======
        // 目标容器：#sop-sidebar-slot（预埋在 chat/index.html 侧边栏中）
        // 回退方案：若 slot 不存在，在侧边栏底部动态插入
        let panel = document.getElementById('sop-sidebar-slot');
        if (!panel) {
            // 尝试在 sidebar-user-loggedin 的父容器前面插入
            const userSection = document.querySelector('#sidebar-user-loggedin')?.closest('.flex-shrink-0');
            if (userSection) {
                panel = document.createElement('div');
                panel.id = 'sop-sidebar-slot';
                panel.className = 'sop-sidebar-panel';
                userSection.parentNode.insertBefore(panel, userSection);
                console.log(`${LOG} sop-sidebar-slot 动态插入到侧边栏用户区域上方`);
            } else {
                // 终极回退：仍然使用悬浮面板
                panel = document.createElement('div');
                panel.id = 'sop-sidebar-slot';
                panel.className = 'sop-support-panel';
                document.body.appendChild(panel);
                console.log(`${LOG} sop-sidebar-slot 回退到 body 悬浮`);
            }
        }

        // 清空并重新渲染（状态变化时可重调）
        panel.innerHTML = '';

        const cfgSop3 = _getConfig().sop3;
        const cfgSop4 = _getConfig().sop4;
        const isPremium = isLogin && tier && PREMIUM_TIERS.has(tier);

        // SOP4 尊享专属（premium 在 SOP3 上方，更醒目）
        if (isPremium) {
            console.log(`${LOG} 渲染 SOP4 尊享专属客服，tier=${tier}`);
            const sop4El = document.createElement('button');
            sop4El.id = 'sop4-btn';
            sop4El.className = 'sop-sidebar-entry sop-sidebar-entry--premium';
            sop4El.setAttribute('aria-label', '打开尊享专属客服二维码');
            sop4El.innerHTML = `
                <span class="sop-sidebar-icon">${cfgSop4.btnIcon}</span>
                <span class="sop-sidebar-label">${cfgSop4.btnLabel}</span>
            `;
            sop4El.addEventListener('click', () => _openQR('sop4'));
            panel.appendChild(sop4El);
        }

        // SOP3 已迁移到右侧 .site-sidebar "客服" 入口，不再渲染浮动按钮
        document.getElementById('sop3-float-wrap')?.remove();

        // ====== 根据 tier 动态切换右侧栏"客服"按钮的二维码 ======
        // 普通用户 → sop3（群二维码 + "扫码加入售后支持群"）
        // 高级用户 → sop4（个人二维码 + "扫码联系专属售后支持"）
        const supportBtn = document.getElementById('sidebar-support-btn');
        const supportImg = document.getElementById('sidebar-support-popover-img');
        const supportText = document.getElementById('sidebar-support-popover-text');
        if (supportBtn) {
            if (isPremium) {
                const cfg = cfgSop4;
                supportBtn.setAttribute('onclick',
                    `QRModal.open({title:'${cfg.title}',description:'${cfg.description}',imageUrl:'${cfg.imageUrl}'})`);
                if (supportImg) { supportImg.src = cfg.imageUrl; supportImg.alt = cfg.title; }
                if (supportText) supportText.textContent = '扫码联系专属售后支持';
                console.log(`${LOG} 右侧栏客服 → SOP4 尊享二维码`);
            } else {
                const cfg = cfgSop3;
                supportBtn.setAttribute('onclick',
                    `QRModal.open({title:'${cfg.title}',description:'${cfg.description}',imageUrl:'${cfg.imageUrl}'})`);
                if (supportImg) { supportImg.src = cfg.imageUrl; supportImg.alt = cfg.title; }
                if (supportText) supportText.textContent = '扫码加入售后支持群';
                console.log(`${LOG} 右侧栏客服 → SOP3 普通群二维码`);
            }
        }

        // 若未登录，面板为空，不占空间；同时移除悬浮 SOP3
        if (!isLogin) {
            panel.style.display = 'none';
            document.getElementById('sop3-float-wrap')?.remove();
        } else {
            panel.style.display = '';
        }
    }

    // -------- 公开 API --------

    /**
     * 官网首页初始化（SOP1 + SOP2 已直接写入 HTML）
     * 仅用于验证和日志
     */
    function initHomepage() {
        console.log(`${LOG} initHomepage() — SOP1/SOP2 已由HTML静态渲染`);
        const sop1 = document.getElementById('sop1-btn');
        const sop2 = document.getElementById('sop2-float-btn');
        console.log(`${LOG} SOP1 btn: ${sop1 ? 'OK' : 'MISSING'}, SOP2 float: ${sop2 ? 'OK' : 'MISSING'}`);
    }

    /**
     * 工作台初始化（SOP3 + SOP4）
     * 从 localStorage 读取登录态和套餐信息（与 ChatAuth 保持一致）
     */
    async function initWorkbench() {
        console.log(`${LOG} initWorkbench() 开始`);
        try {
            const token = localStorage.getItem('access_token');
            const authStr = localStorage.getItem('opencpai_auth');
            const isLogin = !!(token && authStr);
            console.log(`${LOG} token=${!!token}, auth=${!!authStr}, isLogin=${isLogin}`);

            let tier = null;
            if (isLogin) {
                // 尝试从缓存的完整用户信息获取 subscription_tier
                const cachedUser = localStorage.getItem('user_info');
                if (cachedUser) {
                    try {
                        const user = JSON.parse(cachedUser);
                        tier = user.subscription_tier || null;
                        console.log(`${LOG} 从 user_info 缓存获取 tier=${tier}`);
                    } catch (e) {
                        console.warn(`${LOG} user_info 解析失败`, e);
                    }
                }
                // 若缓存无 tier，尝试通过 API 获取
                if (!tier) {
                    try {
                        const getUser = window.auth?.getCurrentUser;
                        if (getUser) {
                            const user = await getUser();
                            tier = user?.subscription_tier || null;
                            console.log(`${LOG} 从 API 获取 tier=${tier}`);
                        }
                    } catch (apiErr) {
                        console.warn(`${LOG} API 获取 tier 失败，使用默认`, apiErr);
                    }
                }
            }

            _renderWorkbenchEntries(isLogin, tier);
        } catch (err) {
            console.error(`${LOG} initWorkbench 异常，默认未登录渲染`, err);
            _renderWorkbenchEntries(false, null);
        }
    }

    /**
     * 刷新工作台入口（登录/退出后可调用）
     * 例如：在 ChatAuth 的 updateUI 回调后调用 SopService.refreshWorkbench()
     */
    async function refreshWorkbench() {
        console.log(`${LOG} refreshWorkbench() 重新拉取状态`);
        // 清空 slot 内容，重新渲染
        const panel = document.getElementById('sop-sidebar-slot');
        if (panel) panel.innerHTML = '';
        document.getElementById('sop3-float-wrap')?.remove();
        await initWorkbench();
    }

    return { initHomepage, initWorkbench, refreshWorkbench };
})();

window.SopService = SopService;
console.log('[SopService] 模块加载完成');
