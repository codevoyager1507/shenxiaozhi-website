/**
 * aging-module.js — 账龄划分模块 v3.1
 *
 * 后端: OpenCPAiOS-1.0 (8088) /api/tools/ar_aging/
 *   POST /analyze       — 多文件上传 + 多科目前缀
 *   POST /detect-type   — 自动检测文件类型
 *   GET  /download/{token} — 下载底稿
 *   GET  /template/{mode}  — 下载账龄划分模板
 *
 * 版本: 3.1 (2026-06-25: 迁移至 1.0 主后端)
 */

'use strict';

const AgingModule = {

    // 6 个常用往来科目（不含长期应收/付款）
    SUBJECTS: [
        { name: '应收账款', prefix: '1122', type: 'asset' },
        { name: '预付账款', prefix: '1123', type: 'asset' },
        { name: '其他应收款', prefix: '1221', type: 'asset' },
        { name: '应付账款', prefix: '2202', type: 'liability' },
        { name: '预收账款', prefix: '2203', type: 'liability' },
        { name: '其他应付款', prefix: '2241', type: 'liability' },
    ],

    AGING_LABELS: ['1年以内', '1-2年', '2-3年', '3-4年', '4-5年', '5年以上'],

    // 两种模式
    MODE_FIFO: 'fifo',          // 本期余额表 + 上年账龄表（FIFO 继承）
    MODE_FIRSTTIME: 'firsttime',// 多年历史余额表（首次划分，无上期表）

    // cardId → { files: [{file, detected}], subjects: [], mode }
    _state: {},

    // ──────────────────────────────────────────────────────────
    // ① 主入口
    // ──────────────────────────────────────────────────────────
    showTaskCard() {
        const welcomeScreen = document.getElementById('welcome-screen');
        const isWelcomeVisible = welcomeScreen && !welcomeScreen.classList.contains('hidden');
        window.ChatInput?.showChatMode?.();
        welcomeScreen?.classList.add('hidden');
        document.getElementById('messages-container')?.classList.remove('hidden');

        if (isWelcomeVisible) {
            window.ChatMessages?.addMessage?.('📅 账龄划分', 'user');
        }

        const cardId = 'aging-' + Date.now();
        this._state[cardId] = { files: [], subjects: [], mode: this.MODE_FIFO };

        const cardHtml = this._buildCardHtml(cardId);
        window.ChatMessages?.addMessageHTML?.(cardHtml);

        // ⭐ 持久化任务卡 metadata（供历史恢复重建任务卡）
        window.ChatMessages?.addMessage?.('账龄划分任务已创建', 'system', {
            type: 'aging_task',
            cardId,
        });
        setTimeout(() => this._bindCardEvents(cardId), 80);
    },

    // ──────────────────────────────────────────────────────────
    // ② 卡片 HTML
    // ──────────────────────────────────────────────────────────
    _buildCardHtml(cardId) {
        const agingPills = this.AGING_LABELS.map(l =>
            `<span class="px-2.5 py-1 rounded-full text-xs border border-orange-400/20 bg-orange-500/10 text-orange-300">${l}</span>`
        ).join('');

        const checkboxHtml = this.SUBJECTS.map(s => {
            const checked = s.prefix === '1122' ? ' checked' : '';
            const bdr = s.type === 'asset' ? 'border-blue-500/30' : 'border-amber-500/30';
            const bg = s.type === 'asset' ? 'bg-blue-500/10' : 'bg-amber-500/10';
            const txt = s.type === 'asset' ? 'text-blue-200' : 'text-amber-200';
            return `<label class="flex items-center gap-2 px-3 py-2 rounded-xl border ${bdr} ${bg} cursor-pointer hover:opacity-80 transition-all select-none">
  <input type="checkbox" class="aging-subject-cb w-4 h-4 accent-orange-400"
    data-card="${cardId}" data-prefix="${s.prefix}" data-name="${s.name}"${checked}
    onchange="AgingModule._onSubjectChange('${cardId}')">
  <span class="text-xs font-semibold ${txt}">${s.name}</span>
  <span class="text-[10px] text-gray-300">${s.prefix}</span>
</label>`;
        }).join('');

        return `
<div id="${cardId}" class="aging-card space-y-4 p-5 rounded-2xl border border-white/20 bg-gradient-to-br from-white/10 to-white/5 oc-upload-card" style="width:640px;max-width:min(640px,92vw)">

  <!-- 标题栏 -->
  <div class="flex items-center justify-between pb-3 border-b border-white/10">
    <div class="flex items-center gap-2">
      <span class="text-xl">📅</span>
      <span class="font-semibold text-lg">账龄划分</span>
      <span class="px-2 py-0.5 rounded-full text-[10px] bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 oc-badge-emerald">免费</span>
    </div>
    <div class="flex items-center gap-2">
      <button type="button" onclick="AgingModule._downloadTemplate('${cardId}')"
        class="px-2.5 py-1 rounded-lg text-[11px] font-medium bg-blue-500/10 text-blue-300 border border-blue-500/30 hover:bg-blue-500/20 transition-all flex items-center gap-1">
        📥 账龄划分模板
      </button>
      <span id="${cardId}-status" class="px-2.5 py-0.5 rounded-full text-xs font-medium bg-orange-500/20 text-orange-300 border border-orange-500/30 oc-badge-orange">待上传</span>
    </div>
  </div>

  <!-- 模式 Tab -->
  <div class="flex gap-1 p-1 rounded-xl bg-white/5 border border-white/10">
    <button type="button" id="${cardId}-tab-fifo"
      onclick="AgingModule._switchMode('${cardId}','fifo')"
      class="flex-1 py-2 rounded-lg text-xs font-medium transition-all bg-orange-500/20 text-orange-200 border border-orange-500/40 oc-badge-orange">
      🔄 连续划分
    </button>
    <button type="button" id="${cardId}-tab-firsttime"
      onclick="AgingModule._switchMode('${cardId}','firsttime')"
      class="flex-1 py-2 rounded-lg text-xs font-medium transition-all bg-transparent text-gray-300 border border-transparent hover:bg-white/5">
      📚 首次划分（多年）
    </button>
  </div>

  <!-- 说明（随模式切换） -->
  <div id="${cardId}-desc" class="text-xs text-gray-200 p-3 rounded-xl bg-white/5 leading-relaxed">
    上传<span class="text-white font-medium">本期科目余额表</span>，可附<span class="text-white font-medium">上年账龄表</span>，系统按上年账龄分布继承推演本年账龄。可同时选多个科目，每个科目生成单独工作表。
  </div>

  <!-- 单一文件上传区（自动识别类型） -->
  <div class="space-y-2">
    <div class="flex items-center gap-2">
      <label class="text-sm text-gray-100 font-medium">上传文件</label>
      <span class="px-1.5 py-0.5 rounded text-[10px] bg-orange-500/20 text-orange-300 oc-badge-orange">必填</span>
      <span id="${cardId}-upload-hint" class="text-[10px] text-gray-300 ml-1">自动识别类型，可同时上传余额表和账龄表</span>
    </div>
    <div id="${cardId}-drop"
         class="flex flex-col items-center justify-center gap-2 p-6 rounded-xl border-2 border-dashed border-white/20 hover:border-orange-400/40 transition-all cursor-pointer"
         ondragover="event.preventDefault();this.classList.add('border-orange-400/60','bg-orange-500/5')"
         ondragleave="this.classList.remove('border-orange-400/60','bg-orange-500/5')"
         ondrop="AgingModule._onDrop(event,'${cardId}')"
         onclick="document.getElementById('${cardId}-input').click()">
      <input id="${cardId}-input" type="file" class="hidden" accept=".xlsx,.xls" multiple
             onchange="AgingModule._onFilesSelected(event,'${cardId}')">
      <svg class="w-8 h-8 text-orange-400/60" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5"
          d="M9 13h6m-3-3v6m5 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"/>
      </svg>
      <p id="${cardId}-drop-text" class="text-sm text-gray-200 text-center">
        点击或拖拽上传
        <span class="text-orange-300 font-medium">科目余额表</span>
        <span class="text-gray-300"> + </span>
        <span class="text-orange-200">上年账龄表</span>（可选）
      </p>
      <p id="${cardId}-drop-sub" class="text-xs text-gray-300">支持同时拖入余额表与上年账龄表（.xlsx），系统自动识别</p>
    </div>
    <!-- 已选文件列表（含识别状态） -->
    <div id="${cardId}-file-list" class="space-y-1.5"></div>
  </div>

  <!-- 进度区（执行时显示） -->
  <div id="${cardId}-progress-area" class="hidden w-full space-y-2">
    <div class="flex items-center justify-between text-xs">
      <span id="${cardId}-p-step" class="text-gray-400"></span>
      <span id="${cardId}-p-pct" class="text-orange-400 font-mono tabular-nums">0%&nbsp;&nbsp;0.0s</span>
    </div>
    <div class="w-full rounded-full h-2 overflow-hidden" style="background:rgba(255,255,255,0.1)">
      <div id="${cardId}-p-bar" class="h-full rounded-full" style="width:0%;background:linear-gradient(90deg,#f97316,#f59e0b);transition:width 0.4s ease"></div>
    </div>
    <div id="${cardId}-p-hint" class="text-xs text-gray-500 text-center tracking-wide"></div>
  </div>

  <!-- 执行按钮 -->
  <button id="${cardId}-exec" disabled
    onclick="AgingModule._execute('${cardId}')"
    class="w-full py-2.5 rounded-xl text-sm font-medium transition-all bg-orange-500/10 text-orange-500/50 border border-orange-500/20 cursor-not-allowed">
    请上传科目余额表
  </button>

</div>`;
    },

    // ──────────────────────────────────────────────────────────
    // ③ 事件处理
    // ──────────────────────────────────────────────────────────
    _onSubjectChange(cardId) {
        this._refreshExecBtn(cardId);
    },

    /** 批量勾选 / 清空所有往来科目复选框 */
    _toggleAllSubjects(cardId, checked) {
        const boxes = document.querySelectorAll(
            `.aging-subject-cb[data-card="${cardId}"]`
        );
        boxes.forEach(box => { box.checked = !!checked; });
        console.log(`[Aging] ${checked ? '全选' : '清空'}往来科目 → ${boxes.length} 项`);
        this._refreshExecBtn(cardId);
    },

    _onFilesSelected(event, cardId) {
        const files = Array.from(event.target.files || []);
        if (files.length) this._addFiles(cardId, files);
    },

    async _onDrop(event, cardId) {
        event.preventDefault();
        document.getElementById(`${cardId}-drop`)
            ?.classList.remove('border-orange-400/60', 'bg-orange-500/5');
        const rawFiles = window.DropZoneHelper
            ? await window.DropZoneHelper.extractFiles(event.dataTransfer)
            : Array.from(event.dataTransfer.files || []);
        const files = rawFiles.filter(f => /\.(xlsx|xls)$/i.test(f.name));
        if (files.length) this._addFiles(cardId, files);
    },

    async _addFiles(cardId, newFiles) {
        const state = this._state[cardId];
        if (!state) return;
        const maxFiles = state.mode === this.MODE_FIRSTTIME ? 5 : 2;

        for (const file of newFiles) {
            if (state.files.length >= maxFiles) break;
            if (state.files.some(e => e.file.name === file.name)) continue;

            // 首次划分模式：所有文件都是余额表，不调 detect-type
            if (state.mode === this.MODE_FIRSTTIME) {
                state.files.push({ file, detected: 'balance' });
                this._renderFileList(cardId);
                this._refreshExecBtn(cardId);
                continue;
            }

            const entry = { file, detected: 'detecting' };
            state.files.push(entry);
            this._renderFileList(cardId);

            try {
                entry.detected = await this._detectFileType(file);
            } catch (_) {
                entry.detected = 'balance';  // 识别失败默认当余额表
            }
            this._renderFileList(cardId);
            this._refreshExecBtn(cardId);
        }
    },

    // ────────────────────────────────────────
    // 模式切换
    // ────────────────────────────────────────
    _switchMode(cardId, mode) {
        const state = this._state[cardId];
        if (!state || state.mode === mode) return;
        state.mode = mode;

        // 切换 tab 高亮
        const tabFifo = document.getElementById(`${cardId}-tab-fifo`);
        const tabFt = document.getElementById(`${cardId}-tab-firsttime`);
        const activeCls = 'bg-orange-500/20 text-orange-200 border border-orange-500/40 oc-badge-orange';
        const idleCls = 'bg-transparent text-gray-300 border border-transparent hover:bg-white/5';
        const baseCls = 'flex-1 py-2 rounded-lg text-xs font-medium transition-all';
        if (tabFifo) tabFifo.className = `${baseCls} ${mode === 'fifo' ? activeCls : idleCls}`;
        if (tabFt) tabFt.className = `${baseCls} ${mode === 'firsttime' ? activeCls : idleCls}`;

        // 更新说明文字
        const desc = document.getElementById(`${cardId}-desc`);
        const hint = document.getElementById(`${cardId}-upload-hint`);
        const dropText = document.getElementById(`${cardId}-drop-text`);
        const dropSub = document.getElementById(`${cardId}-drop-sub`);
        if (mode === 'firsttime') {
            if (desc) desc.innerHTML = '上传 <span class="text-white font-medium">2～5 份多年科目余额表</span>（如 2023/2024/2025 三年），系统按年度链式推演得到最新年度的账龄分布（1年以内 / 1-2 / 2-3 / 3-4 / 4-5 / 5年以上）。';
            if (hint) hint.textContent = '请上传 2～5 份多年余额表（不需要账龄表）';
            if (dropText) dropText.innerHTML = '点击或拖拽上传 <span class="text-orange-300 font-medium">多年科目余额表</span>';
            if (dropSub) dropSub.textContent = '支持同时选择 2～5 份 .xlsx，文件名建议包含年份';
        } else {
            if (desc) desc.innerHTML = '上传<span class="text-white font-medium">本期科目余额表</span>，可附<span class="text-white font-medium">上年账龄表</span>，系统按上年账龄分布继承推演本年账龄。可同时选多个科目，每个科目生成单独工作表。';
            if (hint) hint.textContent = '自动识别类型，可同时上传余额表和账龄表';
            if (dropText) dropText.innerHTML = '点击或拖拽上传 <span class="text-orange-300 font-medium">科目余额表</span> <span class="text-gray-300"> + </span><span class="text-orange-200">上年账龄表</span>（可选）';
            if (dropSub) dropSub.textContent = '支持同时拖入余额表与上年账龄表（.xlsx），系统自动识别';
        }

        // 切换后清空已选文件（避免跨模式文件误用）
        state.files = [];
        this._renderFileList(cardId);
        this._refreshExecBtn(cardId);
        console.log(`[Aging] 切换模式 → ${mode}`);
    },

    async _detectFileType(file) {
        const apiBase = this._apiBase();
        const fd = new FormData();
        fd.append('file', file);
        try {
            const res = await fetch(`${apiBase}/api/tools/ar_aging/detect-type`, {
                method: 'POST', body: fd,
            });
            if (res.ok) {
                const data = await res.json();
                return data.file_type || 'balance';
            }
        } catch (e) {
            console.warn('[Aging] detect-type 调用失败:', e);
        }
        return 'balance';
    },

    _renderFileList(cardId) {
        const listEl = document.getElementById(`${cardId}-file-list`);
        if (!listEl) return;
        const state = this._state[cardId];
        if (!state?.files.length) { listEl.innerHTML = ''; return; }

        listEl.innerHTML = state.files.map((entry, idx) => {
            let badge, dot;
            if (entry.detected === 'detecting') {
                badge = `<span class="px-1.5 py-0.5 rounded text-[10px] bg-blue-500/20 text-blue-300 animate-pulse">识别中…</span>`;
                dot = 'text-blue-400';
            } else if (entry.detected === 'balance') {
                badge = `<span class="px-1.5 py-0.5 rounded text-[10px] bg-orange-500/20 text-orange-300 oc-badge-orange">📊 余额表</span>`;
                dot = 'text-orange-400';
            } else {
                badge = `<span class="px-1.5 py-0.5 rounded text-[10px] bg-purple-500/20 text-purple-300 oc-badge-purple">📅 上年账龄表</span>`;
                dot = 'text-purple-400';
            }
            return `<div class="flex items-center justify-between px-3 py-2 rounded-lg bg-white/5 border border-white/10">
  <div class="flex items-center gap-2 min-w-0">
    <span class="${dot} shrink-0">✅</span>
    <span class="text-xs text-gray-300 truncate">${entry.file.name}</span>
    ${badge}
  </div>
  <button class="text-gray-500 hover:text-red-400 text-xs ml-2 shrink-0 transition-colors"
    onclick="AgingModule._removeFile('${cardId}', ${idx})">✕</button>
</div>`;
        }).join('');
    },

    _removeFile(cardId, idx) {
        const state = this._state[cardId];
        if (!state) return;
        state.files.splice(idx, 1);
        this._renderFileList(cardId);
        this._refreshExecBtn(cardId);
    },

    _getCheckedPrefixes(cardId) {
        return this.SUBJECTS.map(s => s.prefix);
    },

    _refreshExecBtn(cardId) {
        const state = this._state[cardId];
        if (!state) return;

        const hasBalance = state.files.some(
            e => e.detected === 'balance' || e.detected === 'detecting'
        );
        const execBtn = document.getElementById(`${cardId}-exec`);
        if (!execBtn) return;

        if (hasBalance) {
            execBtn.disabled = false;
            execBtn.textContent = '开始账龄划分';
            execBtn.className = 'w-full py-2.5 rounded-xl text-sm font-medium transition-all bg-orange-500/20 text-orange-300 border border-orange-500/40 oc-badge-orange hover:bg-orange-500/30 cursor-pointer';
        } else {
            execBtn.disabled = true;
            execBtn.textContent = '请上传科目余额表';
            execBtn.className = 'w-full py-2.5 rounded-xl text-sm font-medium transition-all bg-orange-500/10 text-orange-500/50 border border-orange-500/20 cursor-not-allowed';
        }
    },

    // ──────────────────────────────────────────────────────────
    // ④ 执行账龄划分
    // ──────────────────────────────────────────────────────────
    async _execute(cardId) {
        const state = this._state[cardId];
        if (!state) return;

        const prefixes = this._getCheckedPrefixes(cardId);
        if (!prefixes.length) return;
        const balanceFiles = state.files.filter(
            e => e.detected === 'balance' || e.detected === 'detecting'
        );
        if (!balanceFiles.length) return;

        const statusEl = document.getElementById(`${cardId}-status`);
        if (statusEl) {
            statusEl.textContent = '处理中';
            statusEl.className = 'px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-500/20 text-blue-300 border border-blue-500/30 oc-badge-blue';
        }

        const progress = this._startProgress(cardId);

        try {
            const apiBase = this._apiBase();
            const formData = new FormData();
            for (const entry of state.files) {
                formData.append('files', entry.file);
            }
            formData.append('account_prefixes', prefixes.join(','));
            formData.append('mode', state.mode || this.MODE_FIFO);

            const res = await fetch(`${apiBase}/api/tools/ar_aging/analyze`, {
                method: 'POST',
                body: formData,
            });

            if (!res.ok) {
                let detail = window.utils.friendlyHttpError(res.status);
                try { detail = (await res.json()).detail || detail; } catch (_) { }
                throw new Error(detail);
            }

            const data = await res.json();
            const { elapsed } = progress.stop(true);
            data.processing_time = elapsed;   // 注入耗时供结果卡显示
            this._showResultCard(data);

            if (statusEl) {
                statusEl.textContent = '完成';
                statusEl.className = 'px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 oc-badge-emerald';
            }

            // ⭐ 持久化结果 metadata（供历史恢复重建结果卡片）
            window.ChatMessages?.addMessage?.('账龄划分完成', 'system', {
                type: 'aging_result',
                mode: state.mode,
                filename: data.filename || '账龄底稿.xlsx',
                results: data.results || [],
                years: data.years || [],
                token: data.token || '',
                processing_time: elapsed,
            });
            // ⭐ 绑定 task_id + 触发侧边栏历史保存
            HistoryCardRegistry.bindAndSave(data, 'aging_analysis');

        } catch (err) {
            progress.stop(false);
            console.error('[Aging] 执行失败:', err);
            this._showError(cardId, err.message);
        }
    },

    // ──────────────────────────────────────────────────────────
    // ⑤ 结果卡片（支持多科目）
    // ──────────────────────────────────────────────────────────
    _showResultCard(data) {
        const apiBase = this._apiBase();
        const token = data.token || '';
        const filename = data.filename || '账龄明细表.xlsx';
        const results = data.results || [];
        const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

        const totalSubjects = results.length;
        const totalRows = results.reduce((s, r) => s + (r.summary?.row_count || 0), 0);
        const years = data.years || [];
        const isFirsttime = data.mode === 'firsttime';
        const elapsed = data.processing_time || 0;
        const timeStr = elapsed >= 60
            ? `${Math.floor(elapsed / 60)}:${String(Math.round(elapsed % 60)).padStart(2, '0')}`
            : `${elapsed}s`;

        // 副标题：firsttime 显示年度范围，fifo 显示科目数
        const subtitle = isFirsttime
            ? (years.length >= 2
                ? `${years[0]}—${years[years.length - 1]} 年 · 共 ${years.length} 年度 · 耗时 ${timeStr}`
                : `首次划分（含重分类） · 耗时 ${timeStr}`)
            : `${totalSubjects} 个科目 · ${totalRows} 条往来 · 耗时 ${timeStr}`;
        const modeLabel = isFirsttime ? '首次划分（含重分类）' : `${totalSubjects} 个科目`;
        const downloadUrl = `${apiBase}/api/tools/ar_aging/download/${encodeURIComponent(token)}`;

        const resultSections = results.map(r => {
            const summary = r.summary || {};
            const buckets = summary.buckets || {};
            const totalEnd = summary.total_ending || 0;
            const totalFmt = Number(totalEnd).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

            const bucketRows = this.AGING_LABELS.map(label => {
                const val = buckets[label] ?? 0;
                const pct = totalEnd > 0 ? (val / totalEnd * 100).toFixed(1) : '0.0';
                return `<tr class="border-t border-white/5">
  <td class="py-1 text-gray-200">${label}</td>
  <td class="py-1 text-right text-orange-200 tabular-nums">${Number(val).toLocaleString('zh-CN', { minimumFractionDigits: 2 })}</td>
  <td class="py-1 text-right text-gray-300 tabular-nums">${pct}%</td>
</tr>`;
            }).join('');

            const newAlert = summary.new_counterparties > 0
                ? `<p class="text-xs text-amber-300 mt-1">⚠️ ${summary.new_counterparties} 个新往来方已划入"1年以内"</p>` : '';
            const warnAlert = summary.warning_rows > 0
                ? `<p class="text-xs text-amber-300 mt-1">⚠️ ${summary.warning_rows} 行期末为负，已全额归入"1年以内"，请核查</p>` : '';

            return `
<div class="pb-4 border-b border-white/10 last:border-0 last:pb-0">
  <div class="flex items-center justify-between mb-2">
    <span class="text-sm font-semibold text-orange-200">📊 ${esc(r.name)}（${esc(r.prefix)}）</span>
    <span class="text-xs text-gray-400">${summary.row_count ?? 0} 条往来</span>
  </div>
  <p class="text-xs text-gray-400 mb-1.5">期末余额合计：<span class="text-orange-200 font-medium">${totalFmt}</span></p>
  <table class="w-full text-xs mb-1">
    <thead><tr class="text-gray-500">
      <th class="text-left py-1 font-normal">区间</th>
      <th class="text-right py-1 font-normal">金额</th>
      <th class="text-right py-1 font-normal">占比</th>
    </tr></thead>
    <tbody>${bucketRows}</tbody>
  </table>
  ${newAlert}${warnAlert}
</div>`;
        }).join('');

        const downloadCard = window.ChatUI?.downloadFileCard ? window.ChatUI.downloadFileCard({
            label: '📊 账龄底稿',
            filename: esc(filename),
            url: downloadUrl,
            iconColor: '#f97316',
            btnColor: '#ea580c',
        }) : `<a href="${downloadUrl}" target="_blank"
            class="flex items-center gap-2 px-4 py-3 rounded-xl text-sm border border-orange-500/30 bg-orange-500/10 text-orange-300 hover:bg-orange-500/20 transition-all">
            <svg class="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2"
                d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"/>
            </svg>
            <span>📊 下载账龄底稿 — ${esc(filename)}</span>
        </a>`;

        const html = `
<div class="bg-gradient-to-b from-gray-800/50 to-gray-900/50 rounded-2xl rounded-tl-sm p-6 border border-white/10" style="width:620px;max-width:min(620px,92vw)">
    <!-- 顶部图标 + 标题 -->
    <div class="text-center mb-5">
        <div class="w-16 h-16 mx-auto bg-orange-500 rounded-full flex items-center justify-center mb-4 shadow-lg shadow-orange-500/30">
            <svg class="w-8 h-8 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="3" d="M5 13l4 4L19 7"></path>
            </svg>
        </div>
        <h3 class="text-xl font-bold mb-2">📅 账龄划分完成！</h3>
        <p class="text-sm text-gray-400">${esc(subtitle)}</p>
    </div>

    <!-- 关键指标 -->
    <div class="grid grid-cols-2 gap-3 mb-5">
        ${isFirsttime ? `
        <div class="bg-white/5 rounded-xl p-3 text-center">
            <p class="text-xs text-gray-500 mb-1">年度范围</p>
            <p class="text-lg font-bold text-orange-300">${years.length >= 2 ? years[0] + '—' + years[years.length - 1] : '多年'}</p>
        </div>
        <div class="bg-white/5 rounded-xl p-3 text-center">
            <p class="text-xs text-gray-500 mb-1">年度数量</p>
            <p class="text-lg font-bold text-gray-200">${years.length || '—'} 年</p>
        </div>` : `
        <div class="bg-white/5 rounded-xl p-3 text-center">
            <p class="text-xs text-gray-500 mb-1">科目数量</p>
            <p class="text-lg font-bold text-orange-300">${totalSubjects} 个</p>
        </div>
        <div class="bg-white/5 rounded-xl p-3 text-center">
            <p class="text-xs text-gray-500 mb-1">往来记录</p>
            <p class="text-lg font-bold text-gray-200">${totalRows} 条</p>
        </div>`}
    </div>

    <!-- 各科目明细 -->
    <div class="space-y-1 mb-5">${resultSections}</div>

    <!-- 下载 -->
    <div class="flex flex-col gap-3 mb-2">${downloadCard}</div>
    <p class="text-xs text-gray-600 text-center mb-4">下载链接进程内有效，重启服务后需重新生成</p>

    <!-- 处理新文件 -->
    <div class="max-w-lg mx-auto mt-3">
        <button onclick="ChatInput.resetChat()" class="w-full flex items-center justify-center px-4 py-3 bg-white/5 hover:bg-white/10 rounded-xl border border-white/10 text-sm text-gray-400 transition-all" style="cursor:pointer">
            + 处理新文件
        </button>
    </div>

    <!-- 赞/踩反馈 -->
    <div class="flex items-center justify-center gap-4 mt-4">
        <span class="text-xs text-gray-500">这个结果对你有帮助吗？</span>
        <button class="p-1.5 rounded-lg hover:bg-white/10 transition-all text-gray-400 hover:text-green-400" title="有帮助" style="border:none;cursor:pointer;background:transparent">
            <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M14 10h4.764a2 2 0 011.789 2.894l-3.5 7A2 2 0 0115.263 21h-4.017c-.163 0-.326-.02-.485-.06L7 20m7-10V5a2 2 0 00-2-2h-.095c-.5 0-.905.405-.905.905 0 .714-.211 1.412-.608 2.006L7 11v9m7-10h-2M7 20H5a2 2 0 01-2-2v-6a2 2 0 012-2h2.5"></path></svg>
        </button>
        <button class="p-1.5 rounded-lg hover:bg-white/10 transition-all text-gray-400 hover:text-red-400" title="没帮助" style="border:none;cursor:pointer;background:transparent">
            <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10 14H5.236a2 2 0 01-1.789-2.894l3.5-7A2 2 0 018.736 3h4.018a2 2 0 01.485.06L17 4m-7 10v2a3.5 3.5 0 003.5 3.5h.5m-4-6h2m4-10h2a2 2 0 012 2v6a2 2 0 01-2 2h-2.5"></path></svg>
        </button>
    </div>
</div>`;

        window.ChatMessages?.addMessageHTML?.(html, 'assistant');
        console.log('[Aging] 结果卡片已显示，科目数=' + results.length);
    },

    // ──────────────────────────────────────────────────────────
    // ⑥ 错误显示
    // ──────────────────────────────────────────────────────────
    _showError(cardId, message) {
        const execBtn = document.getElementById(`${cardId}-exec`);
        if (execBtn) {
            execBtn.disabled = false;
            execBtn.textContent = '重新划分';
            execBtn.className = 'w-full py-2.5 rounded-xl text-sm font-medium transition-all bg-orange-500/20 text-orange-300 border border-orange-500/40 oc-badge-orange hover:bg-orange-500/30 cursor-pointer';
        }
        const statusEl = document.getElementById(`${cardId}-status`);
        if (statusEl) {
            statusEl.textContent = '失败';
            statusEl.className = 'px-2.5 py-0.5 rounded-full text-xs font-medium bg-red-500/20 text-red-300 border border-red-500/30 oc-badge-red';
        }
        window.ChatMessages?.addMessageHTML?.(`
<div class="p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-sm text-red-300">
  ❌ 账龄划分失败：${message}
  <p class="text-xs text-gray-400 mt-1">提示：请确认余额表为 OC 标准8列格式，且所选科目存在末级明细科目。</p>
</div>`);
    },

    // ──────────────────────────────────────────────────────────
    // ⑦ 历史恢复 — 只读
    // ──────────────────────────────────────────────────────────
    _showTaskCardReadOnly(meta) {
        window.ChatMessages?.addMessageHTML?.(`
<div class="p-4 rounded-2xl border border-white/20 bg-gradient-to-br from-white/10 to-white/5 text-sm" style="width:560px;max-width:min(560px,92vw)">
  <div class="flex items-center justify-between">
    <div class="flex items-center gap-2">
      <span class="text-xl">📅</span>
      <span class="font-semibold">账龄划分</span>
    </div>
    <span class="px-2.5 py-0.5 rounded-full text-xs font-medium bg-green-500/20 text-green-300 border border-green-500/30 oc-badge-green">已完成</span>
  </div>
</div>`);
    },

    _showResultCardReadOnly(meta) {
        // 直接复用 _showResultCard，meta 结构与 result 兼容
        this._showResultCard({
            mode: meta.mode || '',
            filename: meta.filename || '账龄底稿.xlsx',
            results: meta.results || [],
            years: meta.years || [],
            token: meta.token || '',
            processing_time: meta.processing_time || 0,
        });
    },

    // ──────────────────────────────────────────────────────────
    // 工具函数
    // ──────────────────────────────────────────────────────────
    _startProgress(cardId) {
        const state = this._state[cardId];
        const mode = state?.mode || this.MODE_FIFO;

        let steps, timeHint;
        if (mode === this.MODE_FIRSTTIME) {
            steps = [
                '📊 清洗多年余额表...',
                '📅 识别年度排序...',
                '🔗 构建往来账龄数据...',
                '📋 重分类后账龄计算...',
                '📄 写入多Sheet工作簿...',
            ];
            timeHint = '⏱ 首次划分约需 20-40 秒，请稍候';
        } else {
            steps = [
                '🔍 识别文件类型...',
                '📊 读取科目余额表...',
                '📅 FIFO 账龄推演...',
                '📄 写入账龄底稿...',
            ];
            timeHint = '⏱ 连续划分约需 10-20 秒，请稍候';
        }

        const progressArea = document.getElementById(`${cardId}-progress-area`);
        const execBtn = document.getElementById(`${cardId}-exec`);
        const stepEl = document.getElementById(`${cardId}-p-step`);
        const pctEl = document.getElementById(`${cardId}-p-pct`);
        const bar = document.getElementById(`${cardId}-p-bar`);
        const hintEl = document.getElementById(`${cardId}-p-hint`);

        if (progressArea) progressArea.classList.remove('hidden');
        if (execBtn) execBtn.style.display = 'none';
        if (stepEl) stepEl.textContent = steps[0];
        if (hintEl) hintEl.textContent = timeHint;

        let val = 0, stepIdx = 0;
        const startTs = Date.now();

        const timer = setInterval(() => {
            const baseInc = val < 50 ? 2.0 : val < 75 ? 0.8 : 0.2;
            val = Math.min(val + baseInc + Math.random() * 0.3, 88);
            const elapsed = ((Date.now() - startTs) / 1000).toFixed(1);
            if (bar) bar.style.width = val.toFixed(1) + '%';
            if (pctEl) pctEl.textContent = Math.round(val) + '%\u00a0\u00a0' + elapsed + 's';
            const idx = Math.min(Math.floor((val / 88) * steps.length), steps.length - 1);
            if (idx !== stepIdx) { stepIdx = idx; if (stepEl) stepEl.textContent = steps[idx]; }
        }, 200);

        return {
            stop(success = true) {
                clearInterval(timer);
                const elapsed = parseFloat(((Date.now() - startTs) / 1000).toFixed(1));
                if (bar) { bar.style.width = '100%'; bar.style.transition = 'width 0.3s ease'; }
                if (pctEl) pctEl.textContent = '100%\u00a0\u00a0' + elapsed + 's';
                if (stepEl) stepEl.textContent = success ? '✅ 划分完成！' : '❌ 划分失败';
                if (!success && bar) bar.style.background = 'linear-gradient(90deg,#ef4444,#f97316)';
                setTimeout(() => {
                    if (progressArea) progressArea.classList.add('hidden');
                    // 成功时按钮保持隐藏，结果卡片中有"+ 处理新文件"；失败时才恢复
                    if (!success && execBtn) {
                        execBtn.style.display = '';
                        execBtn.disabled = false;
                        execBtn.textContent = '重新划分';
                        execBtn.className = 'w-full py-2.5 rounded-xl text-sm font-medium transition-all bg-orange-500/20 text-orange-300 border border-orange-500/40 oc-badge-orange hover:bg-orange-500/30 cursor-pointer';
                    }
                }, success ? 1500 : 800);
                return { elapsed };  // ⭐ 供 _execute 注入到 data.processing_time
            },
        };
    },

    _downloadTemplate(cardId) {
        const state = this._state[cardId];
        const mode = state?.mode || this.MODE_FIFO;
        const apiBase = this._apiBase();
        const url = `${apiBase}/api/tools/ar_aging/template/${mode}`;
        const a = document.createElement('a');
        a.href = url;
        a.download = mode === this.MODE_FIRSTTIME ? '首次划分账龄.xlsx' : '连续划分账龄.xlsx';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
    },

    _apiBase() {
        // 账龄接口挂载在 8088 主后端（app/routers/ar_aging.py）
        // 使用标准 backendUrl，与 journal-merge-module 等保持一致
        return window.ChatInput?.backendUrl || '';
    },

    _bindCardEvents(cardId) {
        this._refreshExecBtn(cardId);
        console.log(`[Aging] 卡片就绪 cardId=${cardId}`);
    },
};

window.AgingModule = AgingModule;
