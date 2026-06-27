/**
 * tools/rou-asset-launcher.js — 使用权资产测算 launcher
 * 依赖: tools-panel.js (ToolsPanel 对象) 已先加载
 * 挂载: Object.assign(ToolsPanel, { ... })
 */
'use strict';

Object.assign(ToolsPanel, {
    // ── 合同文件引用存储（合同识别 Tab 用）──────────────────────────
    _rouContractFiles: {},  // cardId → File

    // ══════════════════════════════════════════════════════════════
    // rou_asset — 使用权资产测算 (v3: 三标签+合同AI识别+演示模式)
    // ══════════════════════════════════════════════════════════════

    /** 演示模式预设值（黄金案例） */
    _rouDemoValues() {
        return {
            start: '2027-01-01', end: '2031-12-31',
            rate: '0.042', rent: '11026907.60', interval: '12',
            vat: '0.09', queryDate: '2027-12-31',
            lessor: '蚌埠新途产业运营管理有限公司',
            assetDesc: '蚌埠新途仓储用房', contractNo: 'DEMO-2027-001',
        };
    },

    _launchRouAsset() {
        const cardId = 'tool-rou-' + Date.now();
        const base = this._cfaiBase();
        const cardHtml = `
        <div id="${cardId}" class="space-y-3 p-5 rounded-2xl border border-white/20 bg-gradient-to-br from-white/10 to-white/5" style="width:620px;max-width:min(620px,92vw)">
            <!-- 标题行 -->
            <div class="flex items-center justify-between pb-3 border-b border-white/10">
                <div class="flex items-center gap-2.5">
                    <span class="text-xl">🏢</span>
                    <span class="font-semibold text-base">使用权资产测算</span>
                </div>
                <div class="flex items-center gap-2">
                    <button onclick="ToolsPanel._rouFillDemo('${cardId}')"
                        class="text-[10px] px-2.5 py-0.5 rounded-full border border-amber-400/40 bg-amber-400/10 text-amber-300 hover:bg-amber-400/20 cursor-pointer transition-colors"
                        style="border:1px solid;background:none">✨ 演示模式</button>
                    <span id="${cardId}-badge" class="text-[10px] font-medium px-2.5 py-0.5 rounded-full border border-violet-400/30 bg-violet-400/10 text-violet-300">待计算</span>
                </div>
            </div>

            <!-- 标签页切换 -->
            <div class="flex gap-1 p-1 rounded-xl bg-white/5 border border-white/10">
                <button id="${cardId}-tab-single" onclick="ToolsPanel._rouTab('${cardId}','single')"
                    class="flex-1 py-1.5 text-xs rounded-lg font-medium transition-all bg-violet-500/30 text-violet-200 border border-violet-400/30"
                    style="cursor:pointer;border:none">单体资产</button>
                <button id="${cardId}-tab-ledger" onclick="ToolsPanel._rouTab('${cardId}','ledger')"
                    class="flex-1 py-1.5 text-xs rounded-lg font-medium transition-all text-gray-400 hover:text-gray-300"
                    style="cursor:pointer;border:none">多资产台账</button>
                <button id="${cardId}-tab-contract" onclick="ToolsPanel._rouTab('${cardId}','contract')"
                    class="flex-1 py-1.5 text-xs rounded-lg font-medium transition-all text-gray-400 hover:text-gray-300"
                    style="cursor:pointer;border:none">🤖 合同识别</button>
            </div>

            <!-- ── 单体资产 Tab ── -->
            <div id="${cardId}-pane-single">
                <!-- 基础参数 -->
                <div class="grid grid-cols-2 gap-3">
                    <div>
                        <label class="block text-xs text-gray-400 mb-1">租赁开始日 *</label>
                        <input id="${cardId}-start" type="date" required
                            class="w-full bg-white/5 border border-white/15 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-violet-400/50">
                    </div>
                    <div>
                        <label class="block text-xs text-gray-400 mb-1">租赁结束日 *</label>
                        <input id="${cardId}-end" type="date" required
                            class="w-full bg-white/5 border border-white/15 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-violet-400/50">
                    </div>
                </div>
                <div class="grid grid-cols-2 gap-3 mt-3">
                    <div>
                        <label class="block text-xs text-gray-400 mb-1">年折现率 * <span class="text-gray-500">(如 0.042)</span></label>
                        <input id="${cardId}-rate" type="text" placeholder="0.042" required
                            class="w-full bg-white/5 border border-white/15 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-violet-400/50">
                    </div>
                    <div>
                        <label class="block text-xs text-gray-400 mb-1">支付间隔月数</label>
                        <select id="${cardId}-interval"
                            class="w-full bg-[#16191f] border border-white/15 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-violet-400/50">
                            <option value="1">月付（1）</option>
                            <option value="3">季付（3）</option>
                            <option value="12" selected>年付（12）</option>
                        </select>
                    </div>
                </div>

                <!-- 付款模式切换 -->
                <div class="mt-3 flex items-center gap-3">
                    <span class="text-xs text-gray-400">付款模式</span>
                    <div class="flex gap-1 p-0.5 rounded-lg bg-white/5 border border-white/10">
                        <button id="${cardId}-mode-fixed" onclick="ToolsPanel._rouPayMode('${cardId}','fixed')"
                            class="px-3 py-1 text-xs rounded-md font-medium bg-violet-500/30 text-violet-200 transition-all"
                            style="cursor:pointer;border:none">固定等额</button>
                        <button id="${cardId}-mode-variable" onclick="ToolsPanel._rouPayMode('${cardId}','variable')"
                            class="px-3 py-1 text-xs rounded-md font-medium text-gray-400 hover:text-gray-300 transition-all"
                            style="cursor:pointer;border:none">可变付款</button>
                    </div>
                    <a href="${base}/api/tools/rou_asset/template/single" target="_blank"
                        class="ml-auto text-[10px] text-violet-400 hover:text-violet-300 underline underline-offset-2">
                        📄 下载输入模板
                    </a>
                </div>

                <!-- 固定付款 -->
                <div id="${cardId}-fixed-block" class="mt-3">
                    <label class="block text-xs text-gray-400 mb-1">每期租金（含税）*</label>
                    <input id="${cardId}-rent" type="text" placeholder="10116392.40"
                        class="w-full bg-white/5 border border-white/15 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-violet-400/50">
                </div>

                <!-- 可变付款（隐藏） -->
                <div id="${cardId}-variable-block" class="mt-3 hidden">
                    <div class="flex items-center justify-between mb-2">
                        <label class="text-xs text-gray-400">付款计划（期序号 + 含税金额）</label>
                        <button onclick="ToolsPanel._rouAddPayRow('${cardId}')"
                            class="text-[10px] px-2 py-0.5 rounded border border-violet-400/30 text-violet-300 hover:bg-violet-500/10"
                            style="cursor:pointer;background:none">+ 添加一行</button>
                    </div>
                    <div id="${cardId}-pay-rows" class="space-y-2">
                        <!-- 行由 JS 动态生成 -->
                    </div>
                </div>

                <div class="grid grid-cols-2 gap-3 mt-3">
                    <div>
                        <label class="block text-xs text-gray-400 mb-1">增值税率</label>
                        <input id="${cardId}-vat" type="text" value="0.09"
                            class="w-full bg-white/5 border border-white/15 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-violet-400/50">
                    </div>
                    <div>
                        <label class="block text-xs text-gray-400 mb-1">时点查询日 <span class="text-gray-500">(可选)</span></label>
                        <input id="${cardId}-query-date" type="date"
                            class="w-full bg-white/5 border border-white/15 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-violet-400/50">
                    </div>
                </div>
                <div class="grid grid-cols-2 gap-3 mt-3">
                    <div>
                        <label class="block text-xs text-gray-400 mb-1">出租方名称 <span class="text-gray-500">(可选)</span></label>
                        <input id="${cardId}-lessor" type="text" placeholder="蚌埠新途产业运营管理有限公司"
                            class="w-full bg-white/5 border border-white/15 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-violet-400/50">
                    </div>
                    <div>
                        <label class="block text-xs text-gray-400 mb-1">资产描述 <span class="text-gray-500">(可选)</span></label>
                        <input id="${cardId}-asset-desc" type="text" placeholder="仓储用房A栋"
                            class="w-full bg-white/5 border border-white/15 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-violet-400/50">
                    </div>
                </div>

                <!-- 结果区 -->
                <div id="${cardId}-result" class="hidden mt-3 rounded-xl bg-violet-500/8 border border-violet-400/20 px-4 py-3 space-y-1.5 text-xs"></div>

                <button id="${cardId}-btn" onclick="ToolsPanel._submitRouAsset('${cardId}')"
                    class="mt-3 w-full px-4 py-3 bg-gradient-to-r from-violet-600 to-purple-600 rounded-xl text-white font-semibold text-sm
                           hover:opacity-90 transition-all flex items-center justify-center gap-2 shadow-lg shadow-violet-500/20"
                    style="border:none;cursor:pointer">
                    <span>🏢</span><span>开始计算</span>
                </button>
            </div>

            <!-- ── 多资产台账 Tab（默认隐藏） ── -->
            <div id="${cardId}-pane-ledger" class="hidden">
                <div class="flex items-center justify-between mb-3">
                    <p class="text-xs text-gray-400">输入多个资产合同参数，一键生成含超链接的台账 Excel。</p>
                    <a href="${base}/api/tools/rou_asset/template/ledger" target="_blank"
                        class="text-[10px] text-violet-400 hover:text-violet-300 underline underline-offset-2 whitespace-nowrap ml-3">
                        📄 下载台账模板
                    </a>
                </div>

                <div id="${cardId}-ledger-assets" class="space-y-3">
                    <!-- 动态添加资产行 -->
                </div>

                <div class="flex gap-2 mt-3">
                    <button onclick="ToolsPanel._rouAddLedgerAsset('${cardId}')"
                        class="flex-1 px-3 py-2 rounded-xl border border-dashed border-violet-400/30 text-violet-300 text-xs hover:bg-violet-500/10 transition-all"
                        style="cursor:pointer;background:none">+ 添加资产</button>
                    <div>
                        <label class="block text-xs text-gray-400 mb-1">统一查询日（可选）</label>
                        <input id="${cardId}-ledger-qdate" type="date"
                            class="bg-white/5 border border-white/15 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-violet-400/50">
                    </div>
                </div>

                <div id="${cardId}-ledger-result" class="hidden mt-3 rounded-xl bg-violet-500/8 border border-violet-400/20 px-4 py-3 text-xs"></div>

                <button id="${cardId}-ledger-btn" onclick="ToolsPanel._submitRouLedger('${cardId}')"
                    class="mt-3 w-full px-4 py-3 bg-gradient-to-r from-violet-600 to-purple-600 rounded-xl text-white font-semibold text-sm
                           hover:opacity-90 transition-all flex items-center justify-center gap-2 shadow-lg shadow-violet-500/20"
                    style="border:none;cursor:pointer">
                    <span>📋</span><span>生成台账</span>
                </button>
            </div>
            <!-- ── 合同识别 Tab（AI 自动提取参数） ── -->
            <div id="${cardId}-pane-contract" class="hidden space-y-3">
                <!-- 功能简介 -->
                <div class="rounded-xl bg-white/5 border border-white/10 px-4 py-2.5 text-xs text-gray-400 leading-relaxed">
                    上传<span class="text-white font-medium">租赁合同文件</span>，AI（CPA 角色）自动识别：
                    <ul class="mt-1.5 ml-3 space-y-0.5 list-disc">
                        <li>出租方 / 承租方 / <span class="text-emerald-300">租赁期限</span></li>
                        <li><span class="text-emerald-300">折现率</span>（依据 CAS 21 自动匹配 LPR）</li>
                        <li><span class="text-emerald-300">付款计划</span>（自动剔除物业费、水电费）</li>
                        <li>识别结果可<span class="text-violet-300">一键填入计算表单</span>再确认</li>
                    </ul>
                </div>
                <!-- 文件上传区 -->
                <div>
                    <label class="block text-xs text-gray-400 mb-1.5">租赁合同文件 <span class="text-gray-500">.pdf / .docx / .xlsx / .txt</span></label>
                    <div id="${cardId}-drop-contract"
                         class="relative flex items-center gap-3 p-4 rounded-xl border-2 border-dashed border-white/20
                                hover:border-violet-400/40 transition-all cursor-pointer"
                         ondragover="event.preventDefault(); this.classList.add('border-violet-400/60','bg-violet-500/5')"
                         ondragleave="this.classList.remove('border-violet-400/60','bg-violet-500/5')"
                         ondrop="ToolsPanel._onRouContractDrop(event,'${cardId}')"
                         onclick="document.getElementById('${cardId}-input-contract').click()">
                        <input id="${cardId}-input-contract" type="file" class="hidden"
                               accept=".pdf,.docx,.xlsx,.xls,.txt"
                               onchange="ToolsPanel._onRouContractFileChange(event,'${cardId}')">
                        <div class="w-9 h-9 rounded-lg bg-violet-500/20 flex items-center justify-center flex-shrink-0">
                            <svg class="w-5 h-5 text-violet-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2"
                                      d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"/>
                            </svg>
                        </div>
                        <div>
                            <p id="${cardId}-hint-contract" class="text-sm text-gray-400">拖拽合同文件到此处，或点击选择</p>
                            <p class="text-xs text-gray-600 mt-0.5">支持扫描件 PDF（自动 OCR）· Word · Excel 付款计划表 · TXT</p>
                        </div>
                    </div>
                </div>
                <!-- 补充指令 -->
                <div>
                    <label class="block text-xs text-gray-400 mb-1">补充指令 <span class="text-gray-500">（可选）</span></label>
                    <textarea id="${cardId}-instruction" rows="2"
                        placeholder="例：折现率用 LPR，租金不含物业费和水电费；第1年免租2026-01-01至2026-06-30"
                        class="w-full bg-white/5 border border-white/15 rounded-xl px-3 py-2 text-xs text-white
                               placeholder-gray-600 focus:outline-none focus:border-violet-400/50 resize-none"></textarea>
                </div>
                <!-- 识别结果 -->
                <div id="${cardId}-contract-result" class="hidden rounded-xl bg-white/5 border border-white/10 px-4 py-3 text-xs space-y-2"></div>
                <!-- 操作按钮 -->
                <button id="${cardId}-contract-btn" onclick="ToolsPanel._submitRouParseContract('${cardId}')" disabled
                    class="w-full px-4 py-3 bg-gradient-to-r from-violet-600 to-fuchsia-600 rounded-xl text-white font-semibold text-sm
                           hover:opacity-90 transition-all flex items-center justify-center gap-2 shadow-lg shadow-violet-500/20
                           disabled:opacity-40 disabled:cursor-not-allowed"
                    style="border:none;cursor:pointer">
                    <span>🤖</span><span>AI 识别合同</span>
                </button>
            </div>

        </div>`;
        this._injectCard('🏢', '使用权资产测算', cardHtml);
        // 初始化：添加一个默认台账资产行
        this._rouAddLedgerAsset(cardId);
    },

    /** 标签页切换（single / ledger / contract）*/
    _rouTab(cardId, tab) {
        const $card = document.getElementById(cardId);
        if (!$card) return;
        const tabs = ['single', 'ledger', 'contract'];
        tabs.forEach(t => {
            const $tab = $card.querySelector(`#${cardId}-tab-${t}`);
            const $pane = $card.querySelector(`#${cardId}-pane-${t}`);
            if (!$tab || !$pane) return;
            if (t === tab) {
                $tab.className = 'flex-1 py-1.5 text-xs rounded-lg font-medium transition-all bg-violet-500/30 text-violet-200 border border-violet-400/30';
                $pane.classList.remove('hidden');
            } else {
                $tab.className = 'flex-1 py-1.5 text-xs rounded-lg font-medium transition-all text-gray-400 hover:text-gray-300';
                $pane.classList.add('hidden');
            }
        });
    },

    /** 付款模式切换 */
    _rouPayMode(cardId, mode) {
        const $card = document.getElementById(cardId);
        if (!$card) return;
        const isVar = mode === 'variable';
        $card.querySelector(`#${cardId}-fixed-block`).classList.toggle('hidden', isVar);
        $card.querySelector(`#${cardId}-variable-block`).classList.toggle('hidden', !isVar);
        const btnFixed = $card.querySelector(`#${cardId}-mode-fixed`);
        const btnVar = $card.querySelector(`#${cardId}-mode-variable`);
        btnFixed.className = `px-3 py-1 text-xs rounded-md font-medium transition-all ${isVar ? 'text-gray-400 hover:text-gray-300' : 'bg-violet-500/30 text-violet-200'}`;
        btnVar.className = `px-3 py-1 text-xs rounded-md font-medium transition-all ${isVar ? 'bg-violet-500/30 text-violet-200' : 'text-gray-400 hover:text-gray-300'}`;
        if (isVar && $card.querySelector(`#${cardId}-pay-rows`).children.length === 0) {
            // 默认 5 行年付（演示）
            [12, 24, 36, 48, 60].forEach(seq => this._rouAddPayRow(cardId, seq));
        }
    },

    /** 添加一行可变付款 */
    _rouAddPayRow(cardId, defaultSeq = '') {
        const $rows = document.getElementById(`${cardId}-pay-rows`);
        if (!$rows) return;
        const idx = $rows.children.length;
        const div = document.createElement('div');
        div.className = 'flex gap-2 items-center';
        div.innerHTML = `
            <input type="number" placeholder="期序号" value="${defaultSeq}"
                class="w-24 bg-white/5 border border-white/15 rounded-xl px-2 py-1.5 text-xs text-white focus:outline-none focus:border-violet-400/50"
                data-pay-seq>
            <input type="text" placeholder="含税金额"
                class="flex-1 bg-white/5 border border-white/15 rounded-xl px-2 py-1.5 text-xs text-white focus:outline-none focus:border-violet-400/50"
                data-pay-amt>
            <button onclick="this.closest('div').remove()" class="text-gray-500 hover:text-red-400 text-xs px-1" style="cursor:pointer;background:none;border:none">✕</button>
        `;
        $rows.appendChild(div);
    },

    /** 演示模式：预填黄金案例 */
    _rouFillDemo(cardId) {
        const $card = document.getElementById(cardId);
        if (!$card) return;
        const d = this._rouDemoValues();
        $card.querySelector(`#${cardId}-start`).value = d.start;
        $card.querySelector(`#${cardId}-end`).value = d.end;
        $card.querySelector(`#${cardId}-rate`).value = d.rate;
        $card.querySelector(`#${cardId}-rent`).value = d.rent;
        $card.querySelector(`#${cardId}-interval`).value = d.interval;
        $card.querySelector(`#${cardId}-vat`).value = d.vat;
        $card.querySelector(`#${cardId}-query-date`).value = d.queryDate;
        $card.querySelector(`#${cardId}-lessor`).value = d.lessor;
        $card.querySelector(`#${cardId}-asset-desc`).value = d.assetDesc;
        this._rouPayMode(cardId, 'fixed');
        this._rouTab(cardId, 'single');
        const $badge = $card.querySelector(`#${cardId}-badge`);
        $badge.textContent = '演示数据';
        $badge.className = 'text-[10px] font-medium px-2.5 py-0.5 rounded-full border border-amber-400/30 bg-amber-400/10 text-amber-300';
    },

    /** 添加台账资产行 */
    _rouAddLedgerAsset(cardId) {
        const $container = document.getElementById(`${cardId}-ledger-assets`);
        if (!$container || $container.children.length >= 10) return;
        const idx = $container.children.length + 1;
        const div = document.createElement('div');
        div.className = 'p-3 rounded-xl bg-white/5 border border-white/10 space-y-2';
        div.innerHTML = `
            <div class="flex items-center justify-between">
                <span class="text-xs text-violet-300 font-medium">资产 ${idx}</span>
                <button onclick="this.closest('div.p-3').remove()" class="text-gray-500 hover:text-red-400 text-xs" style="cursor:pointer;background:none;border:none">✕ 删除</button>
            </div>
            <div class="grid grid-cols-3 gap-2">
                <input type="text" placeholder="资产描述" data-la-desc
                    class="col-span-2 bg-white/5 border border-white/15 rounded-lg px-2 py-1.5 text-xs text-white focus:outline-none focus:border-violet-400/50">
                <input type="text" placeholder="合同编号" data-la-cno
                    class="bg-white/5 border border-white/15 rounded-lg px-2 py-1.5 text-xs text-white focus:outline-none focus:border-violet-400/50">
                <input type="date" placeholder="开始日" data-la-start
                    class="bg-white/5 border border-white/15 rounded-lg px-2 py-1.5 text-xs text-white focus:outline-none focus:border-violet-400/50">
                <input type="date" placeholder="结束日" data-la-end
                    class="bg-white/5 border border-white/15 rounded-lg px-2 py-1.5 text-xs text-white focus:outline-none focus:border-violet-400/50">
                <input type="text" placeholder="折现率(如0.042)" data-la-rate
                    class="bg-white/5 border border-white/15 rounded-lg px-2 py-1.5 text-xs text-white focus:outline-none focus:border-violet-400/50">
                <input type="text" placeholder="年付租金(含税)" data-la-rent
                    class="col-span-2 bg-white/5 border border-white/15 rounded-lg px-2 py-1.5 text-xs text-white focus:outline-none focus:border-violet-400/50">
                <select data-la-interval
                    class="bg-[#16191f] border border-white/15 rounded-lg px-2 py-1.5 text-xs text-white focus:outline-none focus:border-violet-400/50">
                    <option value="1">月付</option>
                    <option value="3">季付</option>
                    <option value="12" selected>年付</option>
                </select>
            </div>`;
        $container.appendChild(div);
    },

    async _submitRouAsset(cardId) {
        const $card = document.getElementById(cardId);
        if (!$card) return;
        const start = $card.querySelector(`#${cardId}-start`).value.trim();
        const end = $card.querySelector(`#${cardId}-end`).value.trim();
        const rate = $card.querySelector(`#${cardId}-rate`).value.trim();
        const interval = parseInt($card.querySelector(`#${cardId}-interval`).value, 10);
        const vat = $card.querySelector(`#${cardId}-vat`).value.trim() || '0.09';
        const queryDate = $card.querySelector(`#${cardId}-query-date`).value.trim() || null;
        const lessor = $card.querySelector(`#${cardId}-lessor`).value.trim();
        const assetDesc = $card.querySelector(`#${cardId}-asset-desc`).value.trim();

        // 判断付款模式
        const isVariable = $card.querySelector(`#${cardId}-variable-block`) &&
            !$card.querySelector(`#${cardId}-variable-block`).classList.contains('hidden');

        let rent = '0';
        let paySchedule = null;
        if (isVariable) {
            const rows = $card.querySelectorAll(`#${cardId}-pay-rows > div`);
            paySchedule = [];
            for (const row of rows) {
                const seq = row.querySelector('[data-pay-seq]').value.trim();
                const amt = row.querySelector('[data-pay-amt]').value.trim();
                if (seq && amt) paySchedule.push({ period_seq: parseInt(seq, 10), amount_with_vat: amt });
            }
            if (!paySchedule.length) {
                this._toast('⚠️ 可变付款：请至少填写一行付款计划');
                return;
            }
        } else {
            rent = $card.querySelector(`#${cardId}-rent`).value.trim();
        }

        if (!start || !end || !rate || (!isVariable && !rent)) {
            this._toast('⚠️ 请填写必填字段（开始日、结束日、折现率、租金）');
            return;
        }

        const $btn = document.getElementById(`${cardId}-btn`);
        const $badge = $card.querySelector(`#${cardId}-badge`);
        const $result = $card.querySelector(`#${cardId}-result`);
        $btn.disabled = true;
        $btn.innerHTML = '<svg class="animate-spin w-4 h-4 text-white" fill="none" viewBox="0 0 24 24"><circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"/><path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z"/></svg><span>计算中…</span>';
        $badge.textContent = '计算中';
        $result.classList.add('hidden');
        $result.innerHTML = '';
        try {
            const body = {
                lease_start: start, lease_end: end,
                annual_discount_rate: rate,
                payment_per_period_with_vat: rent,
                payment_interval_months: interval,
                vat_rate: vat,
                query_date: queryDate,
                lessor_name: lessor,
                asset_description: assetDesc,
            };
            if (isVariable) body.payment_schedule = paySchedule;
            const resp = await fetch(`${this._cfaiBase()}/api/tools/rou_asset/calculate`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(body),
            });
            if (!resp.ok) {
                const err = await resp.json().catch(() => ({ detail: resp.statusText }));
                throw new Error(err.detail || resp.statusText);
            }
            const data = await resp.json();
            const fmt = v => parseFloat(v).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
            $badge.textContent = '✅ 完成';
            $badge.className = 'text-[10px] font-medium px-2.5 py-0.5 rounded-full border border-emerald-400/30 bg-emerald-400/10 text-emerald-300';
            let html = `
                <p class="text-violet-300 font-semibold mb-2">✅ 计算完成${data.is_variable ? ' <span class="text-amber-300">(可变付款模式)</span>' : ''}</p>
                <div class="grid grid-cols-2 gap-x-4 gap-y-1 text-gray-300">
                    <span class="text-gray-500">租赁期月数</span><span>${data.lease_months} 个月</span>
                    <span class="text-gray-500">月折现率</span><span>${data.monthly_discount_rate}</span>
                    <span class="text-gray-500">付款时点</span><span>${data.payment_timing}</span>
                    <span class="text-gray-500">使用权资产原值</span><span class="text-violet-300 font-medium">${fmt(data.rou_asset_cost)}</span>
                    <span class="text-gray-500">初始租赁负债</span><span>${fmt(data.initial_lease_liability)}</span>
                    <span class="text-gray-500">未确认融资费用</span><span>${fmt(data.total_finance_cost)}</span>
                    <span class="text-gray-500">每期折旧</span><span>${fmt(data.per_period_depreciation)}</span>
                </div>
            `;
            if (data.validation_errors?.length) {
                html += `<p class="text-amber-400 mt-2">⚠️ ${data.validation_errors.join('；')}</p>`;
            }
            html += `
                <a href="${this._cfaiBase()}/api/tools/rou_asset/download/${data.download_token}"
                   target="_blank" download
                   class="mt-3 flex items-center gap-2 px-4 py-2 rounded-xl bg-violet-500/20 border border-violet-400/30
                          text-violet-300 hover:bg-violet-500/30 transition-colors text-xs font-medium w-fit">
                    📥 下载 Excel 底稿
                </a>
            `;
            $result.innerHTML = html;
            $result.classList.remove('hidden');
            $btn.innerHTML = '<span>🏢</span><span>重新计算</span>';
        } catch (e) {
            this._toast(`❌ 计算失败：${e.message}`);
            $badge.textContent = '失败';
            $badge.className = 'text-[10px] font-medium px-2.5 py-0.5 rounded-full border border-red-400/30 bg-red-400/10 text-red-300';
            $btn.innerHTML = '<span>🏢</span><span>开始计算</span>';
        } finally {
            $btn.disabled = false;
        }
    },

    async _submitRouLedger(cardId) {
        const $card = document.getElementById(cardId);
        if (!$card) return;
        const $assets = $card.querySelectorAll(`#${cardId}-ledger-assets > div.p-3`);
        if (!$assets.length) {
            this._toast('⚠️ 请至少添加一个资产');
            return;
        }
        const contracts = [];
        for (const $a of $assets) {
            const desc = $a.querySelector('[data-la-desc]').value.trim();
            const cno = $a.querySelector('[data-la-cno]').value.trim();
            const start = $a.querySelector('[data-la-start]').value.trim();
            const end = $a.querySelector('[data-la-end]').value.trim();
            const rate = $a.querySelector('[data-la-rate]').value.trim();
            const rent = $a.querySelector('[data-la-rent]').value.trim();
            const intv = $a.querySelector('[data-la-interval]').value;
            if (!start || !end || !rate || !rent) {
                this._toast('⚠️ 请确保所有资产均填写完整（开始日/结束日/折现率/租金为必填）');
                return;
            }
            contracts.push({
                lease_start: start, lease_end: end,
                annual_discount_rate: rate,
                payment_per_period_with_vat: rent,
                payment_interval_months: parseInt(intv, 10),
                asset_description: desc,
                contract_no: cno,
            });
        }
        const queryDate = $card.querySelector(`#${cardId}-ledger-qdate`).value.trim() || null;

        const $btn = document.getElementById(`${cardId}-ledger-btn`);
        const $result = $card.querySelector(`#${cardId}-ledger-result`);
        $btn.disabled = true;
        $btn.innerHTML = '<svg class="animate-spin w-4 h-4 text-white" fill="none" viewBox="0 0 24 24"><circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"/><path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z"/></svg><span>生成中…</span>';
        $result.classList.add('hidden');
        try {
            const resp = await fetch(`${this._cfaiBase()}/api/tools/rou_asset/ledger`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ contracts, query_date: queryDate }),
            });
            if (!resp.ok) {
                const err = await resp.json().catch(() => ({ detail: resp.statusText }));
                throw new Error(err.detail || resp.statusText);
            }
            const data = await resp.json();
            const failCount = data.validation_summary.filter(r => r.status === 'error').length;
            const errList = data.validation_summary
                .filter(r => r.status === 'error')
                .map(r => `<li>资产${r.index}(${r.asset})：${r.errors.join(', ')}</li>`)
                .join('');
            $result.innerHTML = `
                <p class="text-emerald-300 font-semibold mb-2">✅ 台账生成完成（共 ${data.asset_count} 个资产）</p>
                ${failCount ? `<p class="text-amber-400 text-xs mb-2">⚠️ ${failCount} 个资产计算失败：<ul class="list-disc ml-4">${errList}</ul></p>` : ''}
                <a href="${this._cfaiBase()}/api/tools/rou_asset/download/${data.download_token}"
                   target="_blank" download
                   class="flex items-center gap-2 px-4 py-2 rounded-xl bg-violet-500/20 border border-violet-400/30
                          text-violet-300 hover:bg-violet-500/30 transition-colors text-xs font-medium w-fit">
                    📥 下载台账 Excel
                </a>
            `;
            $result.classList.remove('hidden');
            $btn.innerHTML = '<span>📋</span><span>重新生成</span>';
        } catch (e) {
            this._toast(`❌ 台账生成失败：${e.message}`);
            $btn.innerHTML = '<span>📋</span><span>生成台账</span>';
        } finally {
            $btn.disabled = false;
        }
    },

    // ══════════════════════════════════════════════════════════════
    // 合同识别 Tab — 文件上传 + LLM 提取 + 一键填入
    // ══════════════════════════════════════════════════════════════

    _onRouContractDrop(event, cardId) {
        event.preventDefault();
        const drop = document.getElementById(`${cardId}-drop-contract`);
        if (drop) drop.classList.remove('border-violet-400/60', 'bg-violet-500/5');
        const file = event.dataTransfer?.files?.[0];
        if (file) this._setRouContractFile(cardId, file);
    },

    _onRouContractFileChange(event, cardId) {
        const file = event.target.files?.[0];
        if (file) this._setRouContractFile(cardId, file);
    },

    _setRouContractFile(cardId, file) {
        if (!this._rouContractFiles) this._rouContractFiles = {};
        this._rouContractFiles[cardId] = file;
        const $hint = document.getElementById(`${cardId}-hint-contract`);
        if ($hint) {
            $hint.textContent = `✅ ${file.name}`;
            $hint.className = 'text-sm text-violet-300 font-medium';
        }
        const $drop = document.getElementById(`${cardId}-drop-contract`);
        if ($drop) {
            $drop.classList.add('border-violet-400/40');
            $drop.classList.remove('border-white/20');
        }
        const $btn = document.getElementById(`${cardId}-contract-btn`);
        if ($btn) $btn.disabled = false;
        const $badge = document.getElementById(`${cardId}-badge`);
        if ($badge) {
            $badge.textContent = '待识别';
            $badge.className = 'text-[10px] font-medium px-2.5 py-0.5 rounded-full border border-violet-400/30 bg-violet-400/10 text-violet-300';
        }
    },

    async _submitRouParseContract(cardId) {
        const $card = document.getElementById(cardId);
        if (!$card) return;
        const file = this._rouContractFiles?.[cardId];
        if (!file) { this._toast('⚠️ 请先选择合同文件'); return; }

        const instruction = $card.querySelector(`#${cardId}-instruction`)?.value.trim() || '';
        const $btn = document.getElementById(`${cardId}-contract-btn`);
        const $badge = document.getElementById(`${cardId}-badge`);
        const $result = document.getElementById(`${cardId}-contract-result`);

        $btn.disabled = true;
        $btn.innerHTML = '<svg class="animate-spin w-4 h-4 text-white" fill="none" viewBox="0 0 24 24"><circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"/><path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z"/></svg><span>AI 识别中（10~30 秒）…</span>';
        $badge.textContent = 'AI 识别中';
        $badge.className = 'text-[10px] font-medium px-2.5 py-0.5 rounded-full border border-amber-400/30 bg-amber-400/10 text-amber-300';
        $result.classList.add('hidden');

        try {
            const fd = new FormData();
            fd.append('file', file, file.name);
            fd.append('instruction', instruction);
            const resp = await fetch(`${this._cfaiBase()}/api/tools/rou_asset/parse_contract`, {
                method: 'POST', body: fd,
            });
            if (!resp.ok) {
                const err = await resp.json().catch(() => ({ detail: resp.statusText }));
                throw new Error(err.detail || resp.statusText);
            }
            const d = await resp.json();

            // 置信度徽章
            const confLabel = { high: '🟢 高', medium: '🟡 中', low: '🔴 低' }[d.extraction_confidence] ?? '—';
            const confCls = { high: 'text-emerald-300', medium: 'text-amber-300', low: 'text-red-300' }[d.extraction_confidence] ?? '';

            let html = `
                <p class="font-semibold text-violet-300 mb-2">✅ 识别完成 — 请核对后填入计算表单</p>
                <div class="grid grid-cols-2 gap-x-4 gap-y-1 text-gray-300">
                    <span class="text-gray-500">出租方</span><span>${d.lessor_name || '—'}</span>
                    <span class="text-gray-500">承租方</span><span>${d.lessee_name || '—'}</span>
                    <span class="text-gray-500">资产描述</span><span>${d.asset_description || '—'}</span>
                    <span class="text-gray-500">合同编号</span><span>${d.contract_no || '—'}</span>
                    <span class="text-gray-500">租赁开始日</span><span class="text-violet-300 font-medium">${d.lease_start || '—'}</span>
                    <span class="text-gray-500">租赁结束日</span><span class="text-violet-300 font-medium">${d.lease_end || '—'}</span>
                    <span class="text-gray-500">年折现率</span>
                    <span class="text-violet-300 font-medium">${d.annual_discount_rate ?? '—'}
                        <span class="text-gray-500 font-normal text-[10px]">(${d.discount_rate_basis})</span>
                    </span>
                    <span class="text-gray-500">付款模式</span><span>${d.has_variable_payment ? '可变付款' : '固定等额'}</span>
                    <span class="text-gray-500">每期租金（含税）</span><span>${d.payment_per_period_with_vat ?? '—'}</span>
                    <span class="text-gray-500">支付间隔月数</span><span>${d.payment_interval_months}</span>
                    <span class="text-gray-500">增值税率</span><span>${d.vat_rate}</span>
                    <span class="text-gray-500">识别置信度</span><span class="${confCls} font-medium">${confLabel}</span>
                </div>`;

            if (d.llm_notes) {
                html += `<div class="mt-2 p-2.5 rounded-lg bg-amber-500/10 border border-amber-400/20 text-amber-300 text-[11px] leading-relaxed">
                    💡 CPA 注：${d.llm_notes}</div>`;
            }

            if (d.has_variable_payment && d.payment_segments?.length) {
                const rows = d.payment_segments.map(s =>
                    `<tr><td class="pr-3 py-0.5 text-gray-500">${s.period_start ?? ''}~${s.period_end ?? ''}</td>
                     <td class="pr-3 py-0.5 font-mono">${s.monthly_rent_with_vat}</td>
                     <td class="py-0.5 text-gray-500">${s.note || ''}</td></tr>`
                ).join('');
                html += `<div class="mt-2"><p class="text-gray-500 mb-1">付款分段计划：</p>
                    <table class="text-xs w-full">${rows}</table></div>`;
            }

            // 文字预览（折叠）
            if (d.contract_text_preview) {
                const preview = d.contract_text_preview.replace(/</g, '&lt;').replace(/>/g, '&gt;');
                html += `<details class="mt-2"><summary class="text-[10px] text-gray-500 cursor-pointer hover:text-gray-400">
                    查看文字识别预览（前 500 字）</summary>
                    <div class="mt-1 p-2 rounded bg-white/5 text-[10px] text-gray-500 leading-relaxed whitespace-pre-wrap break-all">${preview}</div>
                </details>`;
            }

            // 用 data-* 属性安全传递 JSON，避免内联脚本 XSS
            const safeJson = JSON.stringify(d)
                .replace(/&/g, '\\u0026').replace(/</g, '\\u003c').replace(/>/g, '\\u003e')
                .replace(/"/g, '&quot;');
            html += `<button data-parsed="${safeJson}"
                onclick="ToolsPanel._rouFillFromParsed('${cardId}', JSON.parse(this.dataset.parsed))"
                class="mt-3 w-full px-4 py-2.5 rounded-xl bg-violet-500/20 border border-violet-400/30 text-violet-300
                       hover:bg-violet-500/30 transition-colors text-xs font-semibold"
                style="cursor:pointer;border:1px solid rgba(167,139,250,0.3)">
                ✏️ 填入计算表单（可继续调整后计算）
            </button>`;

            $result.innerHTML = html;
            $result.classList.remove('hidden');
            $badge.textContent = '✅ 识别完成';
            $badge.className = 'text-[10px] font-medium px-2.5 py-0.5 rounded-full border border-emerald-400/30 bg-emerald-400/10 text-emerald-300';
            $btn.innerHTML = '<span>🤖</span><span>重新识别</span>';
        } catch (e) {
            this._toast(`❌ 识别失败：${e.message}`);
            $badge.textContent = '识别失败';
            $badge.className = 'text-[10px] font-medium px-2.5 py-0.5 rounded-full border border-red-400/30 bg-red-400/10 text-red-300';
            $btn.innerHTML = '<span>🤖</span><span>AI 识别合同</span>';
        } finally {
            $btn.disabled = false;
        }
    },

    /** 把 LLM 解析结果填入单体资产表单，切换到「单体资产」Tab */
    _rouFillFromParsed(cardId, d) {
        const $card = document.getElementById(cardId);
        if (!$card) return;

        const sv = (suffix, v) => {
            const el = $card.querySelector(`#${cardId}-${suffix}`);
            if (el && v != null && v !== '') el.value = v;
        };

        sv('start', d.lease_start);
        sv('end', d.lease_end);
        sv('rate', d.annual_discount_rate);
        sv('vat', d.vat_rate || '0.09');
        sv('lessor', d.lessor_name);
        sv('asset-desc', d.asset_description);

        const $interval = $card.querySelector(`#${cardId}-interval`);
        if ($interval && d.payment_interval_months) {
            $interval.value = String(d.payment_interval_months);
        }

        if (d.has_variable_payment && d.payment_segments?.length) {
            this._rouPayMode(cardId, 'variable');
            const $rows = $card.querySelector(`#${cardId}-pay-rows`);
            if ($rows) {
                $rows.innerHTML = '';
                d.payment_segments.forEach((seg, i) => {
                    const div = document.createElement('div');
                    div.className = 'flex gap-2 items-center';
                    div.innerHTML = `
                        <input type="number" value="${i + 1}"
                            class="w-24 bg-white/5 border border-white/15 rounded-xl px-2 py-1.5 text-xs text-white focus:outline-none focus:border-violet-400/50"
                            data-pay-seq>
                        <input type="text" value="${seg.monthly_rent_with_vat ?? ''}"
                            class="flex-1 bg-white/5 border border-white/15 rounded-xl px-2 py-1.5 text-xs text-white focus:outline-none focus:border-violet-400/50"
                            data-pay-amt>
                        <span class="text-gray-600 text-[10px] whitespace-nowrap shrink-0">${seg.note || ''}</span>
                        <button onclick="this.closest('div').remove()"
                            class="text-gray-500 hover:text-red-400 text-xs px-1"
                            style="cursor:pointer;background:none;border:none">✕</button>`;
                    $rows.appendChild(div);
                });
            }
        } else if (d.payment_per_period_with_vat) {
            this._rouPayMode(cardId, 'fixed');
            sv('rent', d.payment_per_period_with_vat);
        }

        this._rouTab(cardId, 'single');
        this._toast('✅ 已填入，请核对参数后点击「开始计算」');
    },

});

