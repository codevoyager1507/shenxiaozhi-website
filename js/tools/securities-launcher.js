/**
 * tools/securities-launcher.js — 证券流水分析 launcher
 * 依赖: tools-panel.js (ToolsPanel 对象) 已先加载
 * 挂载: Object.assign(ToolsPanel, { ... })
 */
'use strict';

Object.assign(ToolsPanel, {
    // ══════════════════════════════════════════════════════════════
    // securities_flow — 证券流水分析
    // ══════════════════════════════════════════════════════════════
    _launchSecuritiesFlow() {
        const cardId = 'tool-sf-' + Date.now();
        this._sfFiles[cardId] = { flow: null };
        const cardHtml = `
        <div id="${cardId}" class="space-y-4 p-5 rounded-2xl border border-white/20 bg-gradient-to-br from-white/10 to-white/5" style="width:580px;max-width:min(580px,92vw)">
            <!-- 标题栏 -->
            <div class="flex items-center justify-between pb-3 border-b border-white/10">
                <div class="flex items-center gap-2.5">
                    <span class="text-xl">📈</span>
                    <div>
                        <span class="font-semibold text-base">证券流水分析</span>
                        <span class="ml-2 text-[10px] text-gray-500">持仓 · 转账 · 流水分析</span>
                    </div>
                </div>
                <span id="${cardId}-badge" class="text-[10px] font-medium px-2.5 py-0.5 rounded-full border border-white/20 bg-white/5 text-gray-400">待上传</span>
            </div>
            <!-- 简介 -->
            <div class="rounded-xl bg-white/5 border border-white/10 px-4 py-2.5 text-xs text-gray-400 leading-relaxed">
                上传券商导出的<span class="text-white font-medium">证券账户交易流水 xlsx</span>，自动输出：
                <span class="text-emerald-300">持仓明细（加权成本法）</span>·
                <span class="text-emerald-300">银证转账汇总</span>
            </div>
            <!-- 上传区 -->
            <div>
                <label class="block text-xs text-gray-400 mb-1.5">证券账户交易流水 <span class="text-gray-500">.xlsx / .xls</span></label>
                <div id="${cardId}-drop-flow"
                     class="relative flex items-center gap-3 p-4 rounded-xl border-2 border-dashed border-white/20
                            hover:border-emerald-400/40 transition-all cursor-pointer"
                     ondragover="event.preventDefault(); this.classList.add('border-emerald-400/60','bg-emerald-500/5')"
                     ondragleave="this.classList.remove('border-emerald-400/60','bg-emerald-500/5')"
                     ondrop="ToolsPanel._onSfDrop(event, '${cardId}', 'flow')"
                     onclick="document.getElementById('${cardId}-input-flow').click()">
                    <input id="${cardId}-input-flow" type="file" class="hidden" accept=".xlsx,.xls"
                           onchange="ToolsPanel._onSfFileChange(event, '${cardId}', 'flow')">
                    <div class="w-9 h-9 rounded-lg bg-emerald-500/20 flex items-center justify-center flex-shrink-0">
                        <svg class="w-5 h-5 text-emerald-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12"/>
                        </svg>
                    </div>
                    <div>
                        <p id="${cardId}-hint-flow" class="text-sm text-gray-400">拖拽或点击上传交易流水文件</p>
                        <p class="text-xs text-gray-600 mt-0.5">支持招商、华泰、国泰君安、国信等主流券商格式</p>
                    </div>
                </div>
            </div>
            <!-- 进度区（分析时显示） -->
            <div id="${cardId}-progress" class="hidden space-y-3">
                <div class="flex items-center justify-between">
                    <span class="text-xs text-gray-500 font-medium">分析进度</span>
                    <span id="${cardId}-elapsed" class="text-xs font-mono text-gray-500 tabular-nums">0 ms</span>
                </div>
                <div id="${cardId}-steps" class="space-y-2"></div>
            </div>
            <!-- 结果区（完成后显示） -->
            <div id="${cardId}-result" class="hidden"></div>
            <!-- 操作按钮 -->
            <button id="${cardId}-btn" onclick="ToolsPanel._submitSecuritiesFlow('${cardId}')" disabled
                class="w-full px-4 py-3 bg-gradient-to-r from-emerald-600 to-teal-600 rounded-xl text-white font-semibold text-sm
                       hover:opacity-90 transition-all flex items-center justify-center gap-2 shadow-lg shadow-emerald-500/20
                       disabled:opacity-40 disabled:cursor-not-allowed"
                style="border:none;cursor:pointer">
                <span>📈</span><span>开始分析</span>
            </button>
        </div>`;
        this._injectCard('📈', '证券流水分析', cardHtml);
    },

    _onSfDrop(event, cardId, fileKey) {
        event.preventDefault();
        const dropEl = document.getElementById(`${cardId}-drop-${fileKey}`);
        if (dropEl) dropEl.classList.remove('border-emerald-400/60', 'bg-emerald-500/5');
        const file = event.dataTransfer?.files?.[0];
        if (file) this._setSfFile(cardId, fileKey, file);
    },

    _onSfFileChange(event, cardId, fileKey) {
        const file = event.target.files?.[0];
        if (file) this._setSfFile(cardId, fileKey, file);
    },

    _setSfFile(cardId, fileKey, file) {
        if (!this._sfFiles[cardId]) this._sfFiles[cardId] = { flow: null };
        this._sfFiles[cardId][fileKey] = file;
        const $hint = document.getElementById(`${cardId}-hint-${fileKey}`);
        if ($hint) {
            $hint.textContent = `✅ ${file.name}`;
            $hint.classList.add('text-emerald-300');
            $hint.classList.remove('text-gray-400', 'text-sm');
        }
        const $drop = document.getElementById(`${cardId}-drop-${fileKey}`);
        if ($drop) {
            $drop.classList.add('border-emerald-400/40');
            $drop.classList.remove('border-white/20');
        }
        const f = this._sfFiles[cardId];
        const $btn = document.getElementById(`${cardId}-btn`);
        if ($btn && f.flow) $btn.disabled = false;
        const $badge = document.getElementById(`${cardId}-badge`);
        if ($badge) {
            $badge.textContent = '待分析';
            $badge.className = 'text-[10px] font-medium px-2.5 py-0.5 rounded-full border border-amber-400/30 bg-amber-400/10 text-amber-300';
        }
    },

    async _submitSecuritiesFlow(cardId) {
        const $card = document.getElementById(cardId);
        if (!$card) return;
        const files = this._sfFiles?.[cardId];
        if (!files?.flow) { this._toast('⚠️ 请先上传交易流水文件'); return; }

        const $btn = $card.querySelector(`#${cardId}-btn`);
        const $badge = $card.querySelector(`#${cardId}-badge`);
        const $result = $card.querySelector(`#${cardId}-result`);
        const $progress = $card.querySelector(`#${cardId}-progress`);
        const $steps = $card.querySelector(`#${cardId}-steps`);
        const $elapsed = $card.querySelector(`#${cardId}-elapsed`);

        // ── 分析步骤 ────────────────────────────────────────────────────
        const STEPS = [
            '解析流水数据',
            '计算持仓成本（加权成本法）',
            '银证转账 & 公允价值分析',
            '生成 Excel 报告',
        ];
        const STEP_INTERVAL = 900;   // 每步约 900ms 切换
        const TICK_MS = 50;          // 计时器刷新间隔

        // ── 初始化进度区 ─────────────────────────────────────────────────
        $steps.innerHTML = STEPS.map((s, i) => `
            <div id="${cardId}-step-${i}" class="flex items-center gap-2.5 transition-all duration-300">
                <div id="${cardId}-step-dot-${i}" class="w-4 h-4 rounded-full flex-shrink-0 bg-white/10 border border-white/20"></div>
                <span id="${cardId}-step-label-${i}" class="text-xs text-gray-600">${s}</span>
            </div>
        `).join('');

        $btn.disabled = true;
        $btn.innerHTML = '<svg class="animate-spin w-4 h-4 text-white" fill="none" viewBox="0 0 24 24"><circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"/><path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z"/></svg><span>分析中…</span>';
        $badge.textContent = '分析中';
        $badge.className = 'text-[10px] font-medium px-2.5 py-0.5 rounded-full border border-sky-400/30 bg-sky-400/10 text-sky-300';
        $result.classList.add('hidden');
        $result.innerHTML = '';
        $progress.classList.remove('hidden');

        const t0 = Date.now();
        let currentStep = 0;
        let done = false;

        // 计时器（每 50ms 更新一次显示）
        const tickTimer = setInterval(() => {
            if (!done) $elapsed.textContent = `${Date.now() - t0} ms`;
        }, TICK_MS);

        // 步骤推进（模拟进度）
        const advanceStep = (idx) => {
            if (idx >= STEPS.length) return;
            // 前一步标记完成
            for (let i = 0; i < idx; i++) {
                const dot = $card.querySelector(`#${cardId}-step-dot-${i}`);
                const label = $card.querySelector(`#${cardId}-step-label-${i}`);
                if (dot) { dot.className = 'w-4 h-4 rounded-full flex-shrink-0 bg-emerald-500/60 border border-emerald-400/80'; dot.innerHTML = '<svg class="w-2.5 h-2.5 text-white m-auto mt-[3px]" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="3" d="M5 13l4 4L19 7"/></svg>'; }
                if (label) label.className = 'text-xs text-emerald-400/70';
            }
            // 当前步高亮
            const dot = $card.querySelector(`#${cardId}-step-dot-${idx}`);
            const label = $card.querySelector(`#${cardId}-step-label-${idx}`);
            if (dot) { dot.className = 'w-4 h-4 rounded-full flex-shrink-0 animate-pulse bg-sky-500/70 border border-sky-400/80'; dot.innerHTML = ''; }
            if (label) label.className = 'text-xs text-sky-300 font-medium';
        };

        advanceStep(0);
        const stepTimer = setInterval(() => {
            currentStep++;
            if (currentStep < STEPS.length) {
                advanceStep(currentStep);
            } else {
                clearInterval(stepTimer);
            }
        }, STEP_INTERVAL);

        try {
            const formData = new FormData();
            formData.append('flow_file', files.flow);
            const resp = await fetch(`${this._cfaiBase()}/api/tools/securities_flow/analyze`, {
                method: 'POST',
                body: formData,
            });
            if (!resp.ok) {
                const err = await resp.json().catch(() => ({ detail: resp.statusText }));
                throw new Error(err.detail || resp.statusText);
            }
            const data = await resp.json();
            const elapsed = Date.now() - t0;
            done = true;

            clearInterval(tickTimer);
            clearInterval(stepTimer);
            $elapsed.textContent = `${elapsed} ms`;

            // 所有步骤标记完成
            STEPS.forEach((_, i) => {
                const dot = $card.querySelector(`#${cardId}-step-dot-${i}`);
                const label = $card.querySelector(`#${cardId}-step-label-${i}`);
                if (dot) { dot.className = 'w-4 h-4 rounded-full flex-shrink-0 bg-emerald-500/60 border border-emerald-400/80'; dot.innerHTML = '<svg class="w-2.5 h-2.5 text-white m-auto mt-[3px]" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="3" d="M5 13l4 4L19 7"/></svg>'; }
                if (label) label.className = 'text-xs text-emerald-400/70';
            });

            $badge.textContent = '✅ 完成';
            $badge.className = 'text-[10px] font-medium px-2.5 py-0.5 rounded-full border border-emerald-400/30 bg-emerald-400/10 text-emerald-300';

            // ── 结果摘要 ──────────────────────────────────────────────────
            const posCount = data.position_count ?? 0;
            const xferCount = data.transfer_count ?? 0;
            const fvCount = data.fair_value_count ?? 0;
            const gc001 = (data.gc001_count ?? 0) > 0;
            const company = data.company || '';
            const date = data.report_date || '';

            let statsHtml = `
                <div class="grid grid-cols-3 gap-2 mb-3">
                    <div class="rounded-xl bg-white/5 border border-white/10 px-3 py-2 text-center">
                        <div class="text-lg font-bold text-emerald-300">${posCount}</div>
                        <div class="text-[10px] text-gray-500 mt-0.5">持仓只数</div>
                    </div>
                    <div class="rounded-xl bg-white/5 border border-white/10 px-3 py-2 text-center">
                        <div class="text-lg font-bold text-sky-300">${xferCount}</div>
                        <div class="text-[10px] text-gray-500 mt-0.5">银证转账</div>
                    </div>
                    <div class="rounded-xl bg-white/5 border border-white/10 px-3 py-2 text-center">
                        <div class="text-lg font-bold text-violet-300">${elapsed < 1000 ? elapsed + ' ms' : (elapsed / 1000).toFixed(1) + ' s'}</div>
                        <div class="text-[10px] text-gray-500 mt-0.5">用时</div>
                    </div>
                </div>`;

            let tagsHtml = '';
            if (company) tagsHtml += `<span class="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] bg-white/5 border border-white/15 text-gray-300">${company}</span> `;
            if (date) tagsHtml += `<span class="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] bg-white/5 border border-white/15 text-gray-300">${date}</span> `;
            if (gc001) tagsHtml += `<span class="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] bg-amber-500/10 border border-amber-400/30 text-amber-300">含 GC001 国债逆回购</span> `;
            if (fvCount) tagsHtml += `<span class="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] bg-violet-500/10 border border-violet-400/30 text-violet-300">公允价值 ${fvCount} 条</span> `;

            $result.innerHTML = `
                <div class="rounded-xl bg-emerald-500/8 border border-emerald-400/20 px-4 py-3 space-y-3">
                    <div class="flex items-center gap-2">
                        <span class="text-emerald-300 font-semibold text-sm">✅ 分析完成</span>
                    </div>
                    ${statsHtml}
                    ${tagsHtml ? `<div class="flex flex-wrap gap-1.5">${tagsHtml}</div>` : ''}
                    <a href="${this._cfaiBase()}/api/tools/securities_flow/download/${data.download_token}"
                       target="_blank" download
                       class="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-500/20 border border-emerald-400/30
                              text-emerald-300 hover:bg-emerald-500/30 transition-colors text-xs font-semibold w-fit">
                        📥 下载流水分析报告
                    </a>
                </div>
            `;
            $result.classList.remove('hidden');
            $btn.innerHTML = '<span>📈</span><span>重新分析</span>';

        } catch (e) {
            done = true;
            clearInterval(tickTimer);
            clearInterval(stepTimer);
            $progress.classList.add('hidden');
            $badge.textContent = '失败';
            $badge.className = 'text-[10px] font-medium px-2.5 py-0.5 rounded-full border border-red-400/30 bg-red-400/10 text-red-300';
            this._toast(`❌ ${e.message}`);
            $btn.innerHTML = '<span>📈</span><span>开始分析</span>';
        } finally {
            $btn.disabled = false;
        }
    },

});
