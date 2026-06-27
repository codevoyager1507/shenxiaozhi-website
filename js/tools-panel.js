/**
 * OpenCPAi Chat — 财务小工具箱面板
 * tools-panel.js  v2.0
 * ================================
 * 职责：渲染 #welcome-tools 四宫格入口，点击后注入 chat 任务卡片
 *   - 四宫格：只显示图标 + 中文名，点击后展示工具卡片（与现金流量表同模式）
 *   - 工具卡片注入到 chat messages 区域（非 modal 弹窗）
 * ================================
 */

'use strict';

const ToolsPanel = {

    // ── 文件引用存储（证券流水分析用）────────────────────────────
    _sfFiles: {},   // cardId → { flow: File|null }

    // ── 渲染入口 ──────────────────────────────────────────────────
    // v3 (2026-05-01): 改造为搜索瀑布流 — 从 /api/v2/features/catalog 拉取
    //                  保留 _launchFxRate / _launchSecuritiesFlow / _launchRouAsset
    //                  作为本地 launcher（其他功能跳转到对应后端 endpoint）
    _catalog: [],            // 全部 feature catalog
    _activeCategory: 'all',  // 当前过滤分类
    _searchKeyword: '',      // 当前搜索关键词

    // ── 仅本地开发可见（T4 服务器隐藏）──────────────────────────────
    DEV_ONLY_FEATURE_IDS: [
        'F009_rou_asset',           // 使用权资产/租赁负债模型生成器（开发中）
    ],

    // ── 工具栏可见白名单 ──────────────────────────────────────────
    // 添加新工具: 把 featureId 加入此数组 + 在 LOCAL_LAUNCHERS 注册实现函数
    VISIBLE_FEATURE_IDS: [
        'F009_rou_asset',           // 使用权资产/租赁负债模型生成器
        'F028_securities_classify', // 有价证券核算分类
        'F070_fx_rate',             // 汇率中间价查询（OpenCFAi 8091）
        'F071_contract_gen',        // 合同生成（OpenCPAi-Office 8095）
        'F073_data_asset_report',   // 数据产品会计处理指导意见生成（OpenCFAi 8091）
        'F074_peer_comparison',     // 同行业数据对比（OpenCFAi 8091）
    ],

    // 本地实现的 launcher (id 必须与 catalog feature.id 对应)
    LOCAL_LAUNCHERS: {
        'F009_rou_asset': '_launchRouAsset',
        'F028_securities_classify': '_launchSecuritiesFlow',
        'F070_fx_rate': '_launchFxRate',
        'F071_contract_gen': '_launchContractGen',
        'F073_data_asset_report': '_launchDataAssetReport',
        'F074_peer_comparison': '_launchPeerComparison',
    },

    // catalog 中没有的本地虚拟条目（已全部注册到 catalog，保留为空数组降级兜底）
    _LOCAL_VIRTUAL_FEATURES: [],

    async render() {
        const $panel = document.getElementById('welcome-tools');
        if (!$panel) return;
        if ($panel.dataset.rendered === '1') return;

        // 注入一次性 chip 样式
        if (!document.getElementById('tools-panel-v2-style')) {
            const style = document.createElement('style');
            style.id = 'tools-panel-v2-style';
            style.textContent = `
                .tools-chip{display:inline-block;padding:3px 10px;border-radius:9999px;
                    background:rgba(55,65,81,0.5);border:1px solid rgba(75,85,99,0.4);
                    color:#d1d5db;font-size:11px;cursor:pointer;transition:all 0.15s;user-select:none;}
                .tools-chip:hover{background:rgba(75,85,99,0.6);color:#fff;}
                .tools-chip.active{background:rgba(59,130,246,0.25);border-color:rgba(59,130,246,0.5);color:#fff;}
                .line-clamp-2{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;}
            `;
            document.head.appendChild(style);
        }

        // 先渲染骨架（即使 API 失败也能展示本地工具）
        $panel.innerHTML = this._buildSkeleton();
        $panel.dataset.rendered = '1';

        try {
            const base = window.AppConfig?.getApiBaseUrl?.() || '';
            const res = await fetch(`${base}/api/v2/features/catalog`);
            if (!res.ok) throw new Error(window.utils.friendlyHttpError(res.status));
            const data = await res.json();
            this._catalog = data.items || [];
            console.log(`[ToolsPanel] catalog 加载 ${this._catalog.length} 项`);
        } catch (err) {
            console.warn('[ToolsPanel] catalog API 失败，回退本地 TOOLS:', err);
            this._catalog = [];
        }
        // 白名单过滤 + 注入虚拟条目（fx_rate 等不在 catalog 的本地工具）
        const whitelist = new Set(this.VISIBLE_FEATURE_IDS);
        this._catalog = this._catalog.filter(f => whitelist.has(f.id));
        for (const v of this._LOCAL_VIRTUAL_FEATURES) {
            if (whitelist.has(v.id) && !this._catalog.find(f => f.id === v.id)) {
                this._catalog.push(v);
            }
        }
        // 🧪 devOnly 过滤：非本地环境隐藏开发中工具
        const isLocal = window.CONFIG?.isLocalDev || window.OpenCPAiConfig?.isLocalDev;
        if (!isLocal) {
            const devOnlySet = new Set(this.DEV_ONLY_FEATURE_IDS);
            this._catalog = this._catalog.filter(f => !devOnlySet.has(f.id));
        }
        // 按白名单顺序排序
        const order = new Map(this.VISIBLE_FEATURE_IDS.map((id, i) => [id, i]));
        this._catalog.sort((a, b) => (order.get(a.id) ?? 999) - (order.get(b.id) ?? 999));
        console.log(`[ToolsPanel] 白名单过滤后 ${this._catalog.length} 项（isLocal=${!!isLocal}）`);
        this._renderWaterfall($panel);
        this._bindWaterfallEvents($panel);
    },

    _buildSkeleton() {
        return `
            <div class="max-w-3xl mx-auto animate-slide-up delay-2">
                <p class="text-center text-xs text-gray-500 mb-3">财务小工具箱 · 实时检索 / Cmd+K 快速调用</p>
                <div class="flex items-center gap-2 mb-3">
                    <input id="tools-search" type="text" placeholder="搜索工具：余额表 / 银行流水 / 函证..."
                           class="flex-1 px-3 py-2 rounded-lg bg-gray-800/50 border border-gray-700/50
                                  text-sm text-white placeholder-gray-500 focus:outline-none
                                  focus:border-blue-400/50 transition" />
                    <span class="text-[10px] text-gray-500 hidden sm:inline">⌘K</span>
                </div>
                <div id="tools-chips" class="flex flex-wrap gap-1.5 mb-3"></div>
                <div id="tools-grid" class="flex flex-wrap gap-2 justify-center max-h-[280px] overflow-y-auto"></div>
            </div>
        `;
    },

    _renderWaterfall($panel) {
        const items = this._filtered();
        const $grid = $panel.querySelector('#tools-grid');
        const $chips = $panel.querySelector('#tools-chips');
        if ($chips) $chips.innerHTML = this._buildChips();
        if (!$grid) return;
        if (items.length === 0) {
            $grid.innerHTML = `<div class="w-full text-center text-xs text-gray-500 py-8">无匹配工具</div>`;
            return;
        }
        $grid.innerHTML = items.map(f => this._buildCardV2(f)).join('');
    },

    _buildChips() {
        // 按 history.category 聚合
        const counter = {};
        this._catalog.forEach(f => {
            const c = f.history_category || 'tools';
            counter[c] = (counter[c] || 0) + 1;
        });
        const labels = {
            all: '全部', clean: '清洗', preaudit: '预审', audit: '审计',
            tax: '税务', value_add: '增值', tools: '工具',
        };
        const total = this._catalog.length;
        const chips = [`<span class="tools-chip ${this._activeCategory === 'all' ? 'active' : ''}" data-cat="all">${labels.all} (${total})</span>`];
        Object.entries(counter).sort((a, b) => b[1] - a[1]).forEach(([k, v]) => {
            const isActive = this._activeCategory === k;
            chips.push(
                `<span class="tools-chip ${isActive ? 'active' : ''}" data-cat="${k}">${labels[k] || k} (${v})</span>`
            );
        });
        return chips.join('');
    },

    _filtered() {
        let list = this._catalog;
        if (this._activeCategory !== 'all') {
            list = list.filter(f => f.history_category === this._activeCategory);
        }
        if (this._searchKeyword) {
            const kw = this._searchKeyword.toLowerCase();
            list = list.filter(f => {
                const hay = [f.name, f.description, ...(f.tags || []), ...(f.search_keywords || [])].join(' ').toLowerCase();
                return hay.includes(kw);
            });
        }
        return list;
    },

    _buildCardV2(f) {
        const blocked = f.is_blocked;
        const cost = f.credit_cost > 0 ? `${f.credit_cost}点` : '免费';
        return `
            <button class="tools-cell-v2 inline-flex items-center gap-1.5 px-4 py-2 rounded-full
                        border transition-all duration-150 select-none
                        ${blocked
                ? 'opacity-40 cursor-not-allowed border-gray-700/40 bg-gray-800/30 text-gray-500'
                : 'cursor-pointer border-gray-600/50 bg-gray-800/40 text-white hover:border-blue-400/60 hover:bg-gray-700/50 hover:brightness-110 active:scale-[0.97]'}"
                 data-feature-id="${f.id}" ${blocked ? 'data-blocked="1"' : ''}
                 title="${(f.description || '').replace(/"/g, '&quot;')}">
                <span style="font-size:1rem;line-height:1">${f.icon || '🧰'}</span>
                <span class="text-sm font-medium leading-tight">${f.name}</span>
                <span class="text-[10px] text-gray-400">${cost}</span>
                ${blocked ? '<span class="text-[9px] text-amber-400 ml-0.5">未就绪</span>' : ''}
            </button>
        `;
    },

    _bindWaterfallEvents($panel) {
        // 搜索框
        const $search = $panel.querySelector('#tools-search');
        if ($search) {
            $search.addEventListener('input', e => {
                this._searchKeyword = e.target.value.trim();
                this._renderWaterfall($panel);
            });
        }
        // chips
        $panel.addEventListener('click', e => {
            const chip = e.target.closest('.tools-chip');
            if (chip) {
                this._activeCategory = chip.dataset.cat;
                this._renderWaterfall($panel);
                return;
            }
            const cell = e.target.closest('.tools-cell-v2');
            if (cell && cell.dataset.blocked !== '1') {
                this._launchFeature(cell.dataset.featureId);
            }
        });
    },

    _launchFeature(featureId) {
        console.log('[ToolsPanel] 启动 feature:', featureId);
        const localFn = this.LOCAL_LAUNCHERS[featureId];
        if (localFn && typeof this[localFn] === 'function') {
            this[localFn]();
            return;
        }
        // 路由到对应 placement
        const meta = this._catalog.find(f => f.id === featureId);
        if (!meta) {
            this._toast('未找到该功能');
            return;
        }
        const port = meta.placement?.port;
        // 大部分非本地 launcher 暂未实现 — 给提示
        this._toast(`🚧 ${meta.name} 即将上线 (${meta.placement?.service}:${port})`);
    },

    /**
     * registerLauncher(featureId, fn)
     * 模块化扩展接口 — 外部工具模块注册自己的启动函数，不需要修改本文件。
     * 例：在 fx-rate-tool.js 末尾调用 ToolsPanel.registerLauncher('F070_fx_rate', () => {...})
     * @param {string} featureId  catalog feature id
     * @param {Function} fn       启动函数（无参）
     */
    registerLauncher(featureId, fn) {
        if (typeof fn !== 'function') return;
        this.LOCAL_LAUNCHERS[featureId] = '__ext_' + featureId;
        this['__ext_' + featureId] = fn;
        console.log('[ToolsPanel] 外部 launcher 已注册:', featureId);
    },

    // ── 通用：注入 chat 卡片 ──────────────────────────────────────
    _injectCard(emoji, title, cardHtml) {
        const chatInput = window.ChatInput;
        const welcomeScreen = document.getElementById('welcome-screen');
        const isWelcomeVisible = welcomeScreen && !welcomeScreen.classList.contains('hidden');
        chatInput?.showChatMode?.();
        welcomeScreen?.classList.add('hidden');
        document.getElementById('messages-container')?.classList.remove('hidden');
        if (isWelcomeVisible) {
            window.ChatMessages?.addMessage?.(`${emoji} ${title}`, 'user');
        }
        window.ChatMessages?.addMessageHTML?.(cardHtml, 'assistant');
    },

    _cfaiBase() {
        // 走 8088 同源代理 /api/cfai/* → 后端转发到 8091
        if (window.__cfaiDirect) {
            return `${window.location.protocol}//${window.location.hostname}:8091`;
        }
        return '/api/cfai';
    },


    // -- Tool launchers split to separate files (Object.assign onto ToolsPanel) --------
    //   www/js/tools/fx-rate-launcher.js    <- _launchFxRate / _fxRefreshHint / _submitFxRate
    //   www/js/tools/securities-launcher.js <- _launchSecuritiesFlow / _onSfDrop / _submitSecuritiesFlow
    //   www/js/tools/rou-asset-launcher.js  <- _rouDemoValues / _launchRouAsset / _rouTab / _submitRouAsset

    // ══════════════════════════════════════════════════════════════
    // Toast 提示
    // ══════════════════════════════════════════════════════════════
    _toast(msg, duration = 3500) {
        const el = document.createElement('div');
        el.className = [
            'fixed top-5 left-1/2 -translate-x-1/2 z-[999]',
            'px-5 py-3 rounded-xl bg-[#1a1d28] border border-white/15',
            'text-sm text-white shadow-xl pointer-events-none',
        ].join(' ');
        el.textContent = msg;
        document.body.appendChild(el);
        setTimeout(() => el.remove(), duration);
    },

    // ══════════════════════════════════════════════════════════════
    // contract_gen — 合同生成（代理到 ContractModule）
    // ══════════════════════════════════════════════════════════════
    _launchContractGen() {
        if (window.ChatInput?.showContractTaskCard) {
            window.ChatInput.showContractTaskCard(null);
        } else {
            this._toast('⚠️ 合同模块未加载，请刷新页面重试');
        }
    },
};

// ── 自动挂载：每次切换到 tools 模式时渲染一次 ────────────────────────────────
(function () {
    const _hook = () => {
        const origUpdate = window.ChatInput?.updateWelcomeContent?.bind(window.ChatInput);
        if (!origUpdate) {
            setTimeout(_hook, 300);
            return;
        }
        window.ChatInput.updateWelcomeContent = function (mode) {
            origUpdate(mode);
            if (mode === 'tools') ToolsPanel.render();
        };
    };
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', _hook);
    } else {
        _hook();
    }
})();

window.ToolsPanel = ToolsPanel;
