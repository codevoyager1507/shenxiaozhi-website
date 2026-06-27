/**
 * tools/fx-rate-launcher.js — 汇率中间价查询 launcher  v4.0
 * 两种模式:
 *   Tab1 单日汇率    — 单日期 + 5种货币选项，支持快速查询和完整Excel下载
 *   Tab2 多日多汇率  — 批量日期查多种货币 (HKD/USD/EUR/JPY/SGD)，逐条进度
 * 依赖: tools-panel.js (ToolsPanel 对象) 已先加载
 *
 * 历史记录: 每次查询完成后自动调用 _fxRecordHistory() 写入 task_history
 */
'use strict';

Object.assign(ToolsPanel, {

    // ══════════════════════════════════════════════════════════════
    // fx_rate — 汇率中间价查询（三模式入口）
    // ══════════════════════════════════════════════════════════════
    _launchFxRate(opts = {}) {
        const cardId = 'tool-fx-' + Date.now();
        const today = new Date().toISOString().slice(0, 10);

        const FX_CURRENCIES = [
            ['HKD', '🇭🇰 港币'],
            ['USD', '🇺🇸 美元'],
            ['EUR', '🇪🇺 欧元'],
            ['JPY', '🇯🇵 日元'],
            ['SGD', '🇸🇬 新加坡元'],
            ['VND', '🇻🇳 越南盾☆'],  // ☆ 标注非析央行来源
        ];

        // VND 等扩展货币字典（非析央行官方中间价）
        const EXT_CURRENCIES = new Set(['VND']);

        // Tab1 货币单选（快速查询用）
        const singleCbHtml = FX_CURRENCIES.map(([code, label]) => {
            const isExt = EXT_CURRENCIES.has(code);
            const extMark = isExt
                ? `<span class="text-[9px] text-amber-400/80 ml-0.5" title="市场行情汇率，非析央行官方中间价">非官方</span>`
                : '';
            return `
            <label class="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/8 border border-white/15
                           text-xs text-gray-200 cursor-pointer hover:bg-white/12 transition-all select-none">
                <input type="radio" name="fx-rb-${cardId}" value="${code}" ${code === (opts.currency || 'HKD') ? 'checked' : ''}
                       class="fx-single-rb-${cardId} w-3.5 h-3.5 accent-sky-400">
                ${label}${extMark}
            </label>`;
        }).join('');

        // Tab3 货币多选
        const multiCbHtml = FX_CURRENCIES.map(([code, label]) => `
            <label class="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/8 border border-white/15
                           text-xs text-gray-200 cursor-pointer hover:bg-white/12 transition-all select-none">
                <input type="checkbox" value="${code}" ${code === 'HKD' ? 'checked' : ''}
                       class="fx-multi-cb-${cardId} w-3.5 h-3.5 accent-violet-400">
                ${label}
            </label>`).join('');

        const cardHtml = `
        <div id="${cardId}" class="p-5 rounded-2xl border border-white/20 bg-gradient-to-br from-white/10 to-white/5" style="width:560px;max-width:min(560px,92vw)">
            <!-- 标题栏 -->
            <div class="flex items-center justify-between pb-3 border-b border-white/10 mb-4">
                <div class="flex items-center gap-2.5">
                    <span class="text-xl">💱</span>
                    <span class="font-semibold text-base text-white">汇率中间价查询</span>
                </div>
                <span id="${cardId}-badge" class="text-[10px] font-medium px-2.5 py-0.5 rounded-full border border-sky-400/30 bg-sky-400/10 text-sky-300">待查询</span>
            </div>
            <!-- Tab 栏 -->
            <div class="flex gap-1 mb-4 p-1 rounded-xl bg-white/5 border border-white/10">
                <button id="${cardId}-tab-single" class="fx-tab flex-1 py-1.5 rounded-lg text-xs font-medium transition-all"
                        onclick="ToolsPanel._fxSwitchTab('${cardId}','single')">📅 单日汇率</button>
                <button id="${cardId}-tab-multi-multi" class="fx-tab flex-1 py-1.5 rounded-lg text-xs font-medium transition-all"
                        onclick="ToolsPanel._fxSwitchTab('${cardId}','multi-multi')">🌍 多日多汇率</button>
            </div>

            <!-- ── Tab1: 单日汇率 ── -->
            <div id="${cardId}-pane-single" class="fx-pane space-y-3">
                <div class="flex gap-3">
                    <div class="flex-1">
                        <label class="block text-xs text-gray-300 font-medium mb-1.5">查询日期</label>
                        <input id="${cardId}-date" type="date" value="${opts.date || today}"
                            class="w-full bg-white/5 border border-white/15 rounded-xl px-3 py-2.5 text-sm text-white
                                   focus:outline-none focus:border-sky-400/50">
                    </div>
                </div>
                <div>
                    <label class="block text-xs text-gray-300 font-medium mb-2">查询货币</label>
                    <div class="flex flex-wrap gap-2">${singleCbHtml}</div>
                </div>
                <p id="${cardId}-hint-time" class="text-[10px] text-gray-400">⏳ 预估中…</p>
                <div id="${cardId}-result-single" class="hidden"></div>
                <div class="flex gap-2">
                    <button id="${cardId}-btn-quick" onclick="ToolsPanel._submitFxQuick('${cardId}')"
                        class="flex-1 px-3 py-2.5 bg-gradient-to-r from-sky-600/80 to-blue-600/80 border border-sky-400/30 rounded-xl text-white font-medium text-xs
                               hover:opacity-90 transition-all flex items-center justify-center gap-1.5"
                        style="border:none;cursor:pointer">
                        <span>🔍</span><span>快速查询</span>
                    </button>
                    <button id="${cardId}-btn-single" onclick="ToolsPanel._submitFxRate('${cardId}')"
                        class="flex-1 px-3 py-2.5 bg-gradient-to-r from-sky-600 to-blue-600 rounded-xl text-white font-medium text-xs
                               hover:opacity-90 transition-all flex items-center justify-center gap-1.5 shadow-lg shadow-sky-500/20"
                        style="border:none;cursor:pointer">
                        <span>📊</span><span>生成完整Excel（含截图）</span>
                    </button>
                </div>
            </div>

            <!-- ── Tab2: 多日多汇率 ── -->
            <div id="${cardId}-pane-multi-multi" class="fx-pane hidden space-y-3">
                <div class="rounded-xl bg-violet-500/8 border border-violet-400/20 px-3 py-2.5 text-xs text-violet-200/80 leading-relaxed">
                    🌍 <strong class="text-violet-200">多货币批量查询</strong> — 支持港币/美元/欧元/日元/新加坡元，逐条查询并展示进度，完成后生成含汇率明细表和央行公告截图的 Excel。
                </div>
                <div>
                    <label class="block text-xs text-gray-300 font-medium mb-2">选择货币（多选）</label>
                    <div class="flex flex-wrap gap-2">${multiCbHtml}</div>
                </div>
                <div>
                    <div class="flex items-center justify-between mb-1.5">
                        <label class="text-xs text-gray-300 font-medium">日期列表</label>
                        <span id="${cardId}-multi-count" class="text-[10px] text-gray-400">0 个日期</span>
                    </div>
                    <textarea id="${cardId}-multi-dates" rows="5"
                        placeholder="20250714&#10;2025-07-16&#10;2025年12月31日&#10;…（自动识别多种日期格式）"
                        class="w-full bg-white/5 border border-white/15 rounded-xl px-3 py-2.5 text-sm text-white font-mono
                               focus:outline-none focus:border-violet-400/50 resize-y"
                        oninput="ToolsPanel._fxCountDates('${cardId}','multi')"></textarea>
                </div>
                <div class="flex items-center gap-2">
                    <label class="flex items-center gap-2 px-3 py-2 rounded-xl bg-white/8 border border-white/15
                                  text-xs text-gray-300 hover:bg-white/12 cursor-pointer transition-all">
                        <svg class="w-4 h-4 text-violet-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12"/>
                        </svg>
                        上传 xlsx 解析日期
                        <input id="${cardId}-multi-file" type="file" class="hidden" accept=".xlsx,.xls"
                               onchange="ToolsPanel._fxParseDatesFromFile(event,'${cardId}','multi')">
                    </label>
                    <span id="${cardId}-multi-file-hint" class="text-xs text-gray-500">支持含日期列的文件</span>
                </div>
                <div id="${cardId}-result-multi" class="hidden"></div>
                <button id="${cardId}-btn-multi" onclick="ToolsPanel._submitFxBatch('${cardId}','multi')"
                    class="w-full px-4 py-3 bg-gradient-to-r from-violet-600 to-purple-600 rounded-xl text-white font-semibold text-sm
                           hover:opacity-90 transition-all flex items-center justify-center gap-2 shadow-lg shadow-violet-500/20"
                    style="border:none;cursor:pointer">
                    <span>🌍</span><span>批量查询多货币汇率</span>
                </button>
            </div>
        </div>`;

        this._injectCard('💱', '汇率中间价查询', cardHtml);

        setTimeout(() => {
            this._fxSwitchTab(cardId, opts.tab || 'single');
            this._fxRefreshHint(cardId, opts.date || today);
            document.getElementById(`${cardId}-date`)
                ?.addEventListener('change', e => this._fxRefreshHint(cardId, e.target.value));
            // 自动填充多日汇率日期列表（意图识别传入）
            if (opts.dates?.length) {
                const $ta = document.getElementById(`${cardId}-multi-dates`);
                if ($ta) { $ta.value = opts.dates.join('\n'); this._fxCountDates(cardId, 'multi'); }
            }
            // 意图识别：有日期时自动触发快速查询
            if (opts.autoRun === 'quick') {
                setTimeout(() => this._submitFxQuick(cardId), 200);
            }
        }, 0);
    },

    // ── 历史记录：写入 task_history ──────────────────────────────
    /**
     * @param {string} summary     - 摘要文字
     * @param {number} elapsedMs   - 耗时(ms)
     * @param {Object} restoreMeta - 恢复元数据，含 download_token/date/currency/rate 等
     */
    async _fxRecordHistory(summary, elapsedMs = 0, restoreMeta = {}) {
        try {
            const token = window.utils?.getToken?.();
            if (!token) return;
            const base = window.ChatInput?.backendUrl || window.location.origin;
            const taskId = 'fx' + Date.now();
            const createResp = await fetch(`${base}/api/task-history`, {
                method: 'POST',
                headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
                body: JSON.stringify({ task_id: taskId, user_id: 0 }),
            });
            if (!createResp.ok) return;
            await fetch(`${base}/api/task-history/${taskId}/complete`, {
                method: 'POST',
                headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    status: 'completed',
                    task_type: 'fx_rate',
                    summary,
                    elapsed_seconds: Math.round(elapsedMs) / 1000,
                    restore_meta: restoreMeta,
                }),
            });
            // 刷新侧边栏
            setTimeout(() => window.ChatSidebar?.loadChatHistory?.(), 300);
        } catch (e) {
            console.warn('[FxRate] 历史记录写入失败:', e);
        }
    },

    // ── Tab 切换 ──────────────────────────────────────────────────
    _fxSwitchTab(cardId, tab) {
        const $card = document.getElementById(cardId);
        if (!$card) return;
        $card.querySelectorAll('.fx-pane').forEach(p => p.classList.add('hidden'));
        $card.querySelector(`#${cardId}-pane-${tab}`)?.classList.remove('hidden');
        $card.querySelectorAll('.fx-tab').forEach(btn => {
            const active = btn.id === `${cardId}-tab-${tab}`;
            btn.className = `fx-tab flex-1 py-1.5 rounded-lg text-xs font-medium transition-all ${active ? 'bg-sky-500/25 border border-sky-400/40 text-white' : 'text-gray-400 hover:text-gray-200'
                }`;
        });
    },

    // ── 智能日期字符串解析（统一输出 YYYY-MM-DD，失败返回 null）──
    _fxParseDateStr(raw) {
        const s = (raw || '').trim();
        if (!s) return null;
        // 8位纯数字：20250714
        if (/^\d{8}$/.test(s)) return `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}`;
        // 中文格式：2025年7月14日 / 2025年07月14日
        const cn = s.match(/^(\d{4})年(\d{1,2})月(\d{1,2})日?$/);
        if (cn) return `${cn[1]}-${cn[2].padStart(2, '0')}-${cn[3].padStart(2, '0')}`;
        // 分隔符格式：2025-07-14 / 2025/07/14 / 2025.07.14
        const sep = s.match(/^(\d{4})[-\/\.](\d{1,2})[-\/\.](\d{1,2})$/);
        if (sep) return `${sep[1]}-${sep[2].padStart(2, '0')}-${sep[3].padStart(2, '0')}`;
        // 短年份：25-07-14 / 25/07/14 / 25.07.14
        const short = s.match(/^(\d{2})[-\/\.](\d{1,2})[-\/\.](\d{1,2})$/);
        if (short) return `20${short[1]}-${short[2].padStart(2, '0')}-${short[3].padStart(2, '0')}`;
        return null;
    },

    // ── 统计日期数量 ──────────────────────────────────────────────
    _fxCountDates(cardId, mode) {
        const key = mode === 'hkd' ? 'hkd' : 'multi';
        const $ta = document.getElementById(`${cardId}-${key}-dates`);
        const $cnt = document.getElementById(`${cardId}-${key}-count`);
        if (!$ta || !$cnt) return;
        const n = $ta.value.split('\n').map(l => this._fxParseDateStr(l)).filter(Boolean).length;
        $cnt.textContent = `${n} 个日期`;
    },

    // ── 从 xlsx 解析日期 ──────────────────────────────────────────
    async _fxParseDatesFromFile(event, cardId, mode) {
        const file = event.target.files?.[0];
        if (!file) return;
        const key = mode === 'hkd' ? 'hkd' : 'multi';
        const $hint = document.getElementById(`${cardId}-${key}-file-hint`);
        const $ta = document.getElementById(`${cardId}-${key}-dates`);
        if ($hint) $hint.textContent = '解析中…';
        try {
            const fd = new FormData();
            fd.append('file', file);
            const resp = await fetch(`${this._cfaiBase()}/api/tools/fx_rate/parse_dates_xlsx`, {
                method: 'POST', body: fd,
            });
            if (!resp.ok) throw new Error(await resp.text());
            const data = await resp.json();
            if ($ta) { $ta.value = data.dates.join('\n'); this._fxCountDates(cardId, mode); }
            if ($hint) $hint.textContent = `✅ 解析到 ${data.count} 个日期`;
        } catch (e) {
            if ($hint) $hint.textContent = `❌ 解析失败`;
            this._toast(`xlsx 日期解析失败: ${e.message}`);
        }
        event.target.value = '';
    },

    // ──────────────────────────────────────────────────────────────
    // Tab1: 预估时间 hint
    // ──────────────────────────────────────────────────────────────
    async _fxRefreshHint(cardId, dateVal) {
        const $hintTime = document.getElementById(`${cardId}-hint-time`);
        if (!$hintTime || !dateVal) return;
        $hintTime.textContent = '⏳ 预估中…';
        try {
            const base = this._cfaiBase();
            const [statsResp, hasResp] = await Promise.all([
                fetch(`${base}/api/tools/fx_rate/cache/stats`),
                fetch(`${base}/api/tools/fx_rate/cache/has?date=${dateVal}`),
            ]);
            const stats = statsResp.ok ? await statsResp.json() : null;
            const hasData = hasResp.ok ? await hasResp.json() : null;
            const xlsxCached = hasData?.xlsx_cached ?? false;
            const dataCached = hasData?.cached ?? false;
            const src = xlsxCached ? 'xlsx_cache' : (dataCached ? 'cache' : 'network');
            const est = stats?.timing_estimates?.[src] ?? null;
            let hint;
            if (xlsxCached) {
                hint = '⚡ Excel 已缓存，秒开';
            } else if (dataCached) {
                hint = `⚡ 数据已缓存，完整Excel约 <strong class="text-sky-200">${est ? (est.total_ms / 1000).toFixed(0) : '8'}s</strong>`;
            } else {
                hint = `🌐 首次查询完整Excel约 <strong class="text-sky-200">${est ? (est.total_ms / 1000).toFixed(0) : '14'}s</strong>（快速查询 &lt;1s）`;
            }
            $hintTime.innerHTML = hint;
        } catch {
            $hintTime.textContent = '⚠️ 快速查询 <1s，完整Excel首次约 10s';
        }
    },

    // ──────────────────────────────────────────────────────────────
    // Tab1: 快速查询（仅返回汇率数值，不含 Excel）
    // ──────────────────────────────────────────────────────────────
    async _submitFxQuick(cardId) {
        const $card = document.getElementById(cardId);
        if (!$card) return;
        const dateVal = $card.querySelector(`#${cardId}-date`)?.value;
        if (!dateVal) { this._toast('⚠️ 请选择日期'); return; }
        const currency = $card.querySelector(`.fx-single-rb-${cardId}:checked`)?.value || 'HKD';
        const $btn = $card.querySelector(`#${cardId}-btn-quick`);
        const $badge = $card.querySelector(`#${cardId}-badge`);
        const $result = $card.querySelector(`#${cardId}-result-single`);

        $btn.disabled = true;
        $btn.innerHTML = '<svg class="animate-spin w-3.5 h-3.5 inline-block" fill="none" viewBox="0 0 24 24"><circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"/><path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z"/></svg> 查询中…';
        const NAMES = { HKD: '港币', USD: '美元', EUR: '欧元', JPY: '日元', SGD: '新加坡元', VND: '越南盾' };
        const _t0Quick = performance.now();
        try {
            const resp = await fetch(`${this._cfaiBase()}/api/tools/fx_rate/date?date=${dateVal}&currencies=${currency}`);
            if (!resp.ok) { const e = await resp.json().catch(() => ({ detail: resp.statusText })); throw new Error(e.detail || resp.statusText); }
            const data = await resp.json();
            const rate = data.rates?.[currency] || '—';
            const unitLabel = currency === 'VND' ? '元/100单位' : '元/单位';
            $badge.textContent = '✅ 完成';
            $badge.className = 'text-[10px] font-medium px-2.5 py-0.5 rounded-full border border-emerald-400/30 bg-emerald-400/10 text-emerald-300';
            $result.innerHTML = `
                <div class="rounded-xl bg-sky-500/8 border border-sky-400/25 px-4 py-3 space-y-1">
                    <div class="flex items-baseline gap-3 flex-wrap">
                        <span class="text-sky-200 font-semibold text-sm">${data.actual_date}</span>
                        <span class="text-xs text-gray-300">${NAMES[currency] || currency} 兑人民币</span>
                        <span class="text-2xl font-bold text-white tabular-nums">${rate}</span>
                        <span class="text-xs text-gray-400">${unitLabel}</span>
                    </div>
                    ${data.actual_date !== dateVal ? `<p class="text-amber-300 text-[10px]">⚠️ ${dateVal} 无公告，使用最近发布日 ${data.actual_date}</p>` : ''}
                    ${data.ext_source_note ? `<p class="text-amber-400/70 text-[10px]">⚠️ ${data.ext_source_note}</p>` : ''}
                </div>`;
            $result.classList.remove('hidden');
            // 写历史记录
            this._fxRecordHistory(
                `汇率查询：${data.actual_date} ${NAMES[currency] || currency} ${rate}`,
                performance.now() - _t0Quick,
                { type: 'quick', date: dateVal, actual_date: data.actual_date, currency, rate },
            );
        } catch (e) {
            this._toast(`❌ 查询失败：${e.message}`);
            $badge.textContent = '失败';
            $badge.className = 'text-[10px] font-medium px-2.5 py-0.5 rounded-full border border-red-400/30 bg-red-400/10 text-red-300';
        } finally {
            $btn.disabled = false;
            $btn.innerHTML = '<span>🔍</span><span>快速查询</span>';
        }
    },

    // ──────────────────────────────────────────────────────────────
    // Tab1: 生成完整 Excel（24 种货币 + 央行截图）
    // ──────────────────────────────────────────────────────────────
    async _submitFxRate(cardId) {
        const $card = document.getElementById(cardId);
        if (!$card) return;
        const dateVal = $card.querySelector(`#${cardId}-date`)?.value;
        if (!dateVal) { this._toast('⚠️ 请选择截止日期'); return; }
        const currency = $card.querySelector(`.fx-single-rb-${cardId}:checked`)?.value || 'HKD';
        const NAMES = { HKD: '港币', USD: '美元', EUR: '欧元', JPY: '日元', SGD: '新加坡元', VND: '越南盾' };
        const $btn = $card.querySelector(`#${cardId}-btn-single`);
        const $badge = $card.querySelector(`#${cardId}-badge`);
        const $result = $card.querySelector(`#${cardId}-result-single`);
        const $hintTime = $card.querySelector(`#${cardId}-hint-time`);
        $btn.disabled = true;
        $btn.innerHTML = '<svg class="animate-spin w-3.5 h-3.5 inline-block mr-1" fill="none" viewBox="0 0 24 24"><circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"/><path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z"/></svg>生成中…';
        $badge.textContent = '生成中';
        $result.classList.add('hidden'); $result.innerHTML = '';
        const _t0 = performance.now();
        const _ti = setInterval(() => {
            if ($hintTime) {
                const s = ((performance.now() - _t0) / 1000).toFixed(0);
                $hintTime.innerHTML = `⏱️ 生成中… <strong class="text-sky-200">${s}s</strong>`;
            }
        }, 1000);
        try {
            const resp = await fetch(`${this._cfaiBase()}/api/tools/fx_rate/excel_report?date=${dateVal}`);
            if (!resp.ok) { const e = await resp.json().catch(() => ({ detail: resp.statusText })); throw new Error(e.detail || resp.statusText); }
            const data = await resp.json();
            clearInterval(_ti);
            const clientMs = Math.round(performance.now() - _t0);
            $badge.textContent = '✅ 完成';
            $badge.className = 'text-[10px] font-medium px-2.5 py-0.5 rounded-full border border-emerald-400/30 bg-emerald-400/10 text-emerald-300';
            const t = data.timing ?? {};
            const srcLabel = t.source === 'xlsx_cache' ? '⚡ Excel 预存命中' : t.source === 'cache' ? '⚡ 数据缓存命中' : '🌐 网络抓取';
            const totalS = t.total_ms ? (t.total_ms / 1000).toFixed(1) : (clientMs / 1000).toFixed(1);
            // 顺便拿一下选定货币的汇率用于展示
            const focusRate = data.rates?.[currency];
            const focusHtml = focusRate
                ? `<div class="flex items-baseline gap-2 mt-1">
                     <span class="text-xs text-gray-300">${NAMES[currency] || currency}：</span>
                     <span class="text-xl font-bold text-white tabular-nums">${focusRate}</span>
                     <span class="text-xs text-gray-400">元/单位</span>
                   </div>` : '';
            $result.innerHTML = `
                <div class="rounded-xl bg-emerald-500/8 border border-emerald-400/20 px-4 py-3 space-y-2">
                    <p class="text-emerald-300 font-semibold text-sm">✅ ${data.actual_date} 汇率数据（${data.currency_count} 种货币）</p>
                    ${focusHtml}
                    ${data.actual_date !== dateVal ? `<p class="text-amber-300 text-xs">⚠️ ${dateVal} 暂无公告，已使用最近发布日 <strong>${data.actual_date}</strong></p>` : ''}
                    <a href="${this._cfaiBase()}/api/tools/fx_rate/download/${data.download_token}" target="_blank" download
                       class="flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-500/20 border border-emerald-400/30 text-emerald-300 hover:bg-emerald-500/30 transition-colors text-xs font-medium w-fit">
                        📥 下载 Excel（24种货币 + 央行截图）
                    </a>
                    <div class="text-[10px] text-gray-300 flex gap-3 flex-wrap pt-1 border-t border-white/8">
                        <span class="text-gray-200 font-medium">${srcLabel}</span>
                        <span>总 <strong class="text-white">${totalS}s</strong></span>
                        ${t.fetch_ms != null ? `<span>获取 <strong class="text-white">${t.fetch_ms}ms</strong></span>` : ''}
                        ${t.screenshot_ms != null ? `<span>截图 <strong class="text-white">${(t.screenshot_ms / 1000).toFixed(1)}s</strong></span>` : ''}
                    </div>
                </div>`;
            $result.classList.remove('hidden');
            $btn.innerHTML = '<span>📊</span><span>重新生成</span>';
            if ($hintTime) this._fxRefreshHint(cardId, dateVal);
            // 写历史记录
            const focusSummary = focusRate
                ? `单日汇率Excel：${data.actual_date} ${NAMES[currency] || currency} ${focusRate}`
                : `单日汇率Excel：${data.actual_date}`;
            this._fxRecordHistory(focusSummary, clientMs, {
                type: 'single_excel',
                date: dateVal,
                actual_date: data.actual_date,
                currency,
                rate: focusRate || null,
                download_token: data.download_token || null,
                currency_count: data.currency_count || 24,
            });
        } catch (e) {
            clearInterval(_ti);
            this._toast(`❌ 查询失败：${e.message}`);
            $badge.textContent = '失败';
            $badge.className = 'text-[10px] font-medium px-2.5 py-0.5 rounded-full border border-red-400/30 bg-red-400/10 text-red-300';
            $btn.innerHTML = '<span>📊</span><span>生成完整Excel（含截图）</span>';
        } finally {
            $btn.disabled = false;
        }
    },

    // ──────────────────────────────────────────────────────────────
    // Tab2/Tab3: 批量日期 — 逐条查询（进度条）→ 生成 Excel
    // ──────────────────────────────────────────────────────────────
    async _submitFxBatch(cardId, mode) {
        const isHkd = mode === 'hkd';
        const key = isHkd ? 'hkd' : 'multi';
        const $card = document.getElementById(cardId);
        if (!$card) return;

        const $ta = $card.querySelector(`#${cardId}-${key}-dates`);
        const dates = ($ta?.value || '').split('\n').map(l => this._fxParseDateStr(l)).filter(Boolean);
        if (dates.length === 0) { this._toast('⚠️ 请输入日期列表或上传 xlsx'); return; }
        if (dates.length > 100) { this._toast('⚠️ 最多支持 100 个日期'); return; }

        let currencies;
        if (isHkd) {
            currencies = ['HKD'];
        } else {
            currencies = [...$card.querySelectorAll(`.fx-multi-cb-${cardId}:checked`)].map(c => c.value);
            if (currencies.length === 0) { this._toast('⚠️ 请至少选择一种货币'); return; }
        }

        const $btn = $card.querySelector(`#${cardId}-btn-${key}`);
        const $badge = $card.querySelector(`#${cardId}-badge`);
        const $result = $card.querySelector(`#${cardId}-result-${key}`);
        const barColor = isHkd ? 'from-amber-500 to-orange-400' : 'from-violet-500 to-purple-400';

        $btn.disabled = true;
        $badge.textContent = '查询中';
        $badge.className = 'text-[10px] font-medium px-2.5 py-0.5 rounded-full border border-sky-400/30 bg-sky-400/10 text-sky-300';

        // 渲染进度面板
        $result.innerHTML = `
            <div class="rounded-xl bg-white/5 border border-white/10 px-4 py-3 space-y-2">
                <div class="flex items-center justify-between">
                    <span class="text-xs text-gray-300 font-medium">逐条查询进度</span>
                    <span id="${cardId}-prog-text" class="text-[10px] text-gray-400 font-mono">0 / ${dates.length}</span>
                </div>
                <div class="h-2.5 rounded-full bg-white/10 overflow-hidden">
                    <div id="${cardId}-prog-bar" class="h-full rounded-full bg-gradient-to-r ${barColor} transition-all duration-500" style="width:0%"></div>
                </div>
                <div id="${cardId}-prog-log" class="text-[10px] font-mono space-y-0.5 max-h-24 overflow-y-auto pr-1"></div>
                <p id="${cardId}-prog-eta" class="text-[10px] text-gray-500">每个日期约 1s（数据阶段），截图阶段将并行处理</p>
            </div>`;
        $result.classList.remove('hidden');

        const $progText = () => document.getElementById(`${cardId}-prog-text`);
        const $progBar = () => document.getElementById(`${cardId}-prog-bar`);
        const $progLog = () => document.getElementById(`${cardId}-prog-log`);
        const $progEta = () => document.getElementById(`${cardId}-prog-eta`);
        const appendLog = (text, cls = 'text-emerald-400') => {
            const el = document.createElement('div');
            el.textContent = text; el.className = cls;
            $progLog()?.appendChild(el);
            $progLog()?.scrollTo(0, 999999);
        };

        const NAMES = { HKD: '港币', USD: '美元', EUR: '欧元', JPY: '日元', SGD: '新加坡元', VND: '越南盾' };
        const _t0 = performance.now();
        // 客户端计时更新按钮文字
        const _ti = setInterval(() => {
            const s = ((performance.now() - _t0) / 1000).toFixed(0);
            $btn.innerHTML = `<svg class="animate-spin w-4 h-4 inline-block mr-1" fill="none" viewBox="0 0 24 24"><circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"/><path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z"/></svg>查询中… ${s}s`;
        }, 200);

        // ── 阶段1：逐条查询汇率数据（进度 0~80%）─────────────────
        const rows = [];
        let successCount = 0;
        for (let i = 0; i < dates.length; i++) {
            const d = dates[i];
            const dateParam = d;  // 已由 _fxParseDateStr 统一转为 YYYY-MM-DD
            try {
                const resp = await fetch(
                    `${this._cfaiBase()}/api/tools/fx_rate/date?date=${dateParam}&currencies=${currencies.join(',')}`
                );
                if (!resp.ok) throw new Error((await resp.json().catch(() => ({}))).detail || resp.statusText);
                const data = await resp.json();
                rows.push({
                    query_date: dateParam,
                    actual_date: data.actual_date,
                    rates: data.rates,
                    source_url: data.source_url,
                    error: null,
                });
                successCount++;
                const rateStr = currencies.map(c => `${NAMES[c] || c} ${data.rates?.[c] || '—'}`).join('  ');
                appendLog(`✔ ${dateParam}  →  ${rateStr}`, 'text-emerald-400');
            } catch (e) {
                rows.push({
                    query_date: dateParam, actual_date: null,
                    rates: Object.fromEntries(currencies.map(c => [c, null])),
                    source_url: null, error: String(e.message || e),
                });
                appendLog(`✖ ${dateParam}  ${e.message || e}`, 'text-red-400');
            }
            const pct = Math.round(((i + 1) / dates.length) * 80);
            if ($progText()) $progText().textContent = `${i + 1} / ${dates.length}`;
            if ($progBar()) $progBar().style.width = `${pct}%`;
        }

        // ── 阶段2：生成 Excel（含并行截图，进度 80~100%）──────────
        if ($progBar()) $progBar().style.width = '85%';
        if ($progEta()) $progEta().textContent = '📸 生成 Excel + 央行截图（并行抓取，首次每张约 8s）…';
        appendLog('📸 生成 Excel 中…', 'text-sky-300');

        try {
            const resp = await fetch(`${this._cfaiBase()}/api/tools/fx_rate/batch_excel_only`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ rows, currencies }),
            });
            if (!resp.ok) { const err = await resp.json().catch(() => ({ detail: resp.statusText })); throw new Error(err.detail || resp.statusText); }
            const data = await resp.json();
            clearInterval(_ti);
            const elapsed = ((performance.now() - _t0) / 1000).toFixed(1);

            if ($progBar()) $progBar().style.width = '100%';
            if ($progText()) $progText().textContent = `${dates.length} / ${dates.length}`;
            $badge.textContent = '✅ 完成';
            $badge.className = 'text-[10px] font-medium px-2.5 py-0.5 rounded-full border border-emerald-400/30 bg-emerald-400/10 text-emerald-300';

            const failed = rows.filter(r => r.error).length;
            const colorClass = isHkd ? 'text-amber-300' : 'text-violet-300';
            const borderStyle = isHkd ? 'border-amber-400/20 bg-amber-500/8' : 'border-violet-400/20 bg-violet-500/8';
            const btnStyle = isHkd
                ? 'bg-amber-500/20 border border-amber-400/30 text-amber-300 hover:bg-amber-500/30'
                : 'bg-violet-500/20 border border-violet-400/30 text-violet-300 hover:bg-violet-500/30';

            $result.innerHTML = `
                <div class="rounded-xl ${borderStyle} border px-4 py-3 space-y-3">
                    <div class="flex items-center justify-between flex-wrap gap-2">
                        <p class="${colorClass} font-semibold text-sm">✅ 完成 ${successCount}/${dates.length} 个日期 · ${elapsed}s</p>
                        ${failed > 0 ? `<span class="text-xs text-red-300">⚠️ ${failed} 个日期失败</span>` : ''}
                    </div>
                    ${this._fxBatchPreviewTable(rows, currencies)}
                    <a href="${this._cfaiBase()}/api/tools/fx_rate/download/${data.download_token}" target="_blank" download
                       class="flex items-center gap-2 px-4 py-2.5 rounded-xl ${btnStyle} transition-colors text-xs font-semibold w-fit">
                        📥 下载 Excel（汇率明细 + 央行截图）
                    </a>
                </div>`;
            // 写历史记录
            const batchSummary = `多日汇率Excel：${successCount}个日期 · ${currencies.join('/')}`;
            this._fxRecordHistory(batchSummary, performance.now() - _t0, {
                type: 'batch',
                currencies,
                dates_count: successCount,
                download_token: data.download_token || null,
            });
        } catch (e) {
            clearInterval(_ti);
            $badge.textContent = '失败';
            $badge.className = 'text-[10px] font-medium px-2.5 py-0.5 rounded-full border border-red-400/30 bg-red-400/10 text-red-300';
            this._toast(`❌ 生成 Excel 失败：${e.message}`);
            $result.innerHTML = `<div class="text-red-400 text-xs px-2 py-2">❌ ${e.message}</div>`;
        } finally {
            $btn.disabled = false;
            $btn.innerHTML = isHkd ? '<span>🏦</span><span>批量查询港币汇率</span>' : '<span>🌍</span><span>批量查询多货币汇率</span>';
        }
    },

    // ── 历史记录恢复：只读结果卡片 ───────────────────────────────
    /**
     * 从 task_history 恢复时调用。
     * resultData 含 summary / elapsed_seconds 及 restore_meta 展开字段：
     *   type: 'quick'|'single_excel'|'batch'
     *   download_token, date, actual_date, currency, rate, currencies, dates_count
     */
    _showFxRateResultReadOnly(resultData) {
        if (!resultData) return;
        const summary = resultData.summary || '';
        const elapsedS = resultData.elapsed_seconds != null
            ? `${Number(resultData.elapsed_seconds).toFixed(1)}s` : null;
        const cardId = 'fx-ro-' + Date.now();
        const NAMES = { HKD: '港币', USD: '美元', EUR: '欧元', JPY: '日元', SGD: '新加坡元', VND: '越南盾' };

        // restore_meta 展开字段（由 _fxRecordHistory 写入）
        const dlToken = resultData.download_token || null;
        const recDate = resultData.actual_date || resultData.date || null;
        const recCurrency = resultData.currency || null;
        const recRate = resultData.rate || null;
        const recType = resultData.type || null;  // 'quick'|'single_excel'|'batch'
        const cfBase = this._cfaiBase();

        // ── 构建主内容区域 ────────────────────────────────────────
        let bodyHtml = '';
        let actionsHtml = '';

        if (recType === 'batch' || summary.startsWith('多日汇率')) {
            // 批量模式
            const batchM = summary.match(/多日汇率Excel：(\d+)个日期\s*[··]?\s*(.*)/);
            const count = batchM ? batchM[1] : (resultData.dates_count || '?');
            const currencyStr = batchM ? batchM[2]
                : (resultData.currencies ? resultData.currencies.join('/') : '');
            bodyHtml = `
                <div class="rounded-xl bg-sky-500/8 border border-sky-400/25 px-4 py-3 space-y-1.5">
                    <p class="text-sky-200 font-semibold text-sm">✅ 批量汇率 · ${count} 个日期 · ${currencyStr}</p>
                </div>`;
            if (dlToken) {
                actionsHtml += `
                <a href="${cfBase}/api/tools/fx_rate/download/${dlToken}" target="_blank" download
                   class="flex items-center gap-2 px-4 py-2 rounded-xl bg-sky-500/20 border border-sky-400/30 text-sky-300 hover:bg-sky-500/30 transition-colors text-xs font-medium">
                    📥 下载 Excel（汇率明细 + 央行截图）
                </a>`;
            } else {
                actionsHtml += `<p class="text-amber-300/80 text-[11px] pt-1">⚠️ Excel 下载链接已过期，如需数据请重新生成。</p>`;
            }
            actionsHtml += `
            <button onclick="ToolsPanel._launchFxRate()"
                    class="flex items-center gap-2 px-4 py-2 rounded-xl bg-white/10 border border-white/15 text-gray-200 hover:bg-white/15 transition-colors text-xs font-medium">
                💱 重新查询
            </button>`;

        } else if (recType === 'single_excel' || (recType !== 'quick' && summary.includes('Excel'))) {
            // 单日 Excel 模式
            const m = summary.match(/[：:](\d{4}-\d{2}-\d{2})\s+(.+?)\s+([\d.]+)/) ||
                summary.match(/[：:](\d{4}-\d{2}-\d{2})/);
            const date = recDate || (m && m[1]) || '';
            const currencyName = (recCurrency ? NAMES[recCurrency] || recCurrency : null) || (m && m[2]) || '';
            const rate = recRate || (m && m[3]) || '';
            bodyHtml = `
                <div class="rounded-xl bg-emerald-500/8 border border-emerald-400/20 px-4 py-3 space-y-1.5">
                    <p class="text-emerald-300 font-semibold text-sm">✅ ${date} 汇率数据（${resultData.currency_count || 24} 种货币）</p>
                    ${rate ? `
                    <div class="flex items-baseline gap-2">
                        <span class="text-xs text-gray-300">${currencyName}：</span>
                        <span class="text-xl font-bold text-white tabular-nums">${rate}</span>
                        <span class="text-xs text-gray-400">元/单位</span>
                    </div>` : ''}
                </div>`;
            if (dlToken) {
                actionsHtml += `
                <a href="${cfBase}/api/tools/fx_rate/download/${dlToken}" target="_blank" download
                   class="flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-500/20 border border-emerald-400/30 text-emerald-300 hover:bg-emerald-500/30 transition-colors text-xs font-medium">
                    📥 下载 Excel（24种货币 + 央行截图）
                </a>`;
            } else {
                actionsHtml += `
                <button onclick="ToolsPanel._launchFxRate(${date ? JSON.stringify({ date, currency: recCurrency || 'HKD' }) : ''})"
                        class="flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-500/20 border border-emerald-400/30 text-emerald-300 hover:bg-emerald-500/30 transition-colors text-xs font-medium">
                    📊 重新生成 Excel
                </button>`;
            }

        } else {
            // 快速查询（单汇率数值）
            const m = summary.match(/[：:](\d{4}-\d{2}-\d{2})\s+(.+?)\s+([\d.]+)/);
            const date = recDate || (m && m[1]) || '';
            const currencyName = (recCurrency ? NAMES[recCurrency] || recCurrency : null) || (m && m[2]) || '';
            const rate = recRate || (m && m[3]) || '';
            bodyHtml = `
                <div class="rounded-xl bg-sky-500/8 border border-sky-400/25 px-4 py-3">
                    <div class="flex items-baseline gap-3 flex-wrap">
                        <span class="text-sky-200 font-semibold text-sm">${date}</span>
                        <span class="text-xs text-gray-300">${currencyName} 兑人民币</span>
                        <span class="text-2xl font-bold text-white tabular-nums">${rate}</span>
                        <span class="text-xs text-gray-400">元/单位</span>
                    </div>
                </div>`;
            actionsHtml += `
            <button onclick="ToolsPanel._launchFxRate(${date ? JSON.stringify({ date, currency: recCurrency || 'HKD' }) : ''})"
                    class="flex items-center gap-2 px-4 py-2 rounded-xl bg-sky-500/20 border border-sky-400/30 text-sky-300 hover:bg-sky-500/30 transition-colors text-xs font-medium">
                💱 重新查询
            </button>`;
        }

        const elapsedHtml = elapsedS
            ? `<span class="text-[10px] text-gray-400">耗时 ${elapsedS}</span>` : '';

        // ── 卡片 HTML（bg-slate-800 深色固定背景，避免浅色模式透明）──
        const cardHtml = `
        <div id="${cardId}" class="p-5 rounded-2xl border border-white/15 bg-slate-800" style="width:560px;max-width:min(560px,92vw)">
            <div class="flex items-center justify-between pb-3 border-b border-white/10 mb-4">
                <div class="flex items-center gap-2.5">
                    <span class="text-xl">💱</span>
                    <span class="font-semibold text-base text-white">汇率中间价查询</span>
                </div>
                <span class="oc-badge-emerald border text-[10px] font-medium px-2.5 py-0.5 rounded-full">已完成</span>
            </div>
            <div class="space-y-3">
                ${bodyHtml}
                <div class="flex items-center gap-3 flex-wrap pt-1">
                    ${actionsHtml}
                    ${elapsedHtml}
                </div>
            </div>
        </div>`;

        this._injectCard('💱', '汇率中间价查询（历史）', cardHtml);
    },

    // ── 批量结果预览表格 ──────────────────────────────────────────
    _fxBatchPreviewTable(rows, currencies) {
        const NAMES = { HKD: '港币', USD: '美元', EUR: '欧元', JPY: '日元', SGD: '新加坡元', VND: '越南盾' };
        const hdr = currencies.map(c => `<th class="px-2 py-1 text-gray-200">${NAMES[c] || c}</th>`).join('');
        const preview = rows.slice(0, 8).map(r => {
            const cells = currencies.map(c =>
                `<td class="px-2 py-1 text-center font-mono text-[10px] ${r.error ? 'text-red-400' : 'text-gray-200'}">${r.rates?.[c] || '—'}</td>`
            ).join('');
            return `<tr class="border-b border-white/5">
                <td class="px-2 py-1 text-center text-[10px] text-gray-300">${r.query_date}</td>
                <td class="px-2 py-1 text-center text-[10px] text-gray-400">${r.actual_date || '—'}</td>
                ${cells}
            </tr>`;
        }).join('');
        return `<div class="overflow-x-auto rounded-lg border border-white/10">
            <table class="w-full text-[10px] border-collapse">
                <thead class="bg-white/8"><tr>
                    <th class="px-2 py-1 text-gray-200">查询日期</th>
                    <th class="px-2 py-1 text-gray-200">实际日期</th>
                    ${hdr}
                </tr></thead>
                <tbody>${preview}</tbody>
            </table>
            ${rows.length > 8 ? `<p class="text-center text-[10px] text-gray-400 py-1">… 共 ${rows.length} 条，完整数据见 Excel</p>` : ''}
        </div>`;
    },


});
