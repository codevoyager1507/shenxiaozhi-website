/**
 * coa-cards.js — 总分合并财审底稿 CardPipeline 自定义阶段
 * =====================================================
 * 4 个自定义阶段: coa-upload → coa-confirm → coa-progress → coa-result
 * 每个阶段渲染独立卡片到聊天流 (不再同一 DOM 原地替换)
 *
 * 版本: 4.0  日期: 2026-03-31
 * 变更: 确认卡输入字段(母公司/事务所/年度/基准日)、上传进度条、日志美化、下载全部+分享按钮
 * 依赖: card-pipeline.js, card-registry.js (已注册 conso-audit)
 */
(function () {
    'use strict';

    const POLL_MS = 3000;
    const LS_KEY = 'coa_session_id';
    const MAX_ZIP_MB = 500;
    const W = 'width:660px;max-width:min(660px,92vw)';
    const API = '/api/conso-audit';

    // ── 工具 ───────────────────────────────────────────
    const _esc = v => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const _backend = () => window.ChatInput?.backendUrl || '';
    const _authH = () => { const h = { Accept: 'application/json' }; const t = window.utils?.getToken?.(); if (t) h.Authorization = `Bearer ${t}`; return h; };
    const _jsonH = () => ({ ..._authH(), 'Content-Type': 'application/json' });
    const _fmtSize = n => n < 1048576 ? (n / 1024).toFixed(0) + ' KB' : (n / 1048576).toFixed(1) + ' MB';
    const _fmtEl = s => { if (!s) return ''; const m = Math.floor(s / 60), ss = Math.round(s % 60); return m > 0 ? m + '分' + ss + '秒' : ss + '秒'; };
    const _tick = v => v
        ? '<span class="inline-flex items-center justify-center w-5 h-5 rounded-full bg-emerald-500/20 text-emerald-400 text-[10px]">\u2713</span>'
        : '<span class="inline-flex items-center justify-center w-5 h-5 rounded-full bg-red-500/10 text-red-400/60 text-[10px]">\u2717</span>';
    const _entityIcon = e => {
        const p = (e.phase || 'pending').toLowerCase(), g = (e.gate || '').toLowerCase();
        if (p === 'done') return g === 'fail' ? '\u26d4' : g === 'warn' ? '\u26a0\ufe0f' : '\u2705';
        if (p === 'running') return '\u23f3';
        if (p === 'skipped') return '\u26d4';
        return '\u23f8\ufe0f';
    };
    const _gatePill = g => {
        g = (g || '').toLowerCase();
        const cls = g === 'warn' ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
            : g === 'fail' ? 'bg-red-500/15 text-red-300 border-red-500/30'
                : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30';
        const label = g === 'warn' ? 'WARN' : g === 'fail' ? 'FAIL' : 'PASS';
        return `<span class="text-[10px] px-2 py-0.5 rounded-full border font-medium ${cls}">${label}</span>`;
    };

    // ── SVG ────────────────────────────────────────────
    const SVG = {
        cloud: '<svg class="w-6 h-6 text-emerald-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12"/></svg>',
        check: '<svg class="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="3" d="M5 13l4 4L19 7"/></svg>',
        dl: '<svg class="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"/></svg>',
        file: '<svg class="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"/></svg>',
        chev: '<svg class="w-4 h-4 transition-transform" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7"/></svg>',
        grip: '<svg class="w-4 h-4 text-gray-600" fill="currentColor" viewBox="0 0 24 24"><circle cx="9" cy="6" r="1.5"/><circle cx="15" cy="6" r="1.5"/><circle cx="9" cy="12" r="1.5"/><circle cx="15" cy="12" r="1.5"/><circle cx="9" cy="18" r="1.5"/><circle cx="15" cy="18" r="1.5"/></svg>',
        restart: '<svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"/></svg>',
    };

    // ── 下载辅助 ──────────────────────────────────────
    function _download(sid, nameOrPath) {
        if (!sid || !nameOrPath) return;
        const fn = String(nameOrPath).split(/[\\/]/).pop();
        fetch(`${_backend()}${API}/${sid}/download/${encodeURIComponent(fn)}`, { headers: _authH() })
            .then(r => r.ok ? r.blob() : Promise.reject('HTTP ' + r.status))
            .then(blob => { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = fn; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); })
            .catch(e => alert('下载失败：' + e));
    }

    // ================================================================
    //  Phase 1: coa-upload — ZIP上传 + Phase0 主体识别
    // ================================================================
    function renderUpload(inst) {
        const id = `coa-up-${inst.id}`;
        const S = inst.state;
        S.logs = [];

        // 步骤说明 2x2
        const steps = [
            ['1', '\ud83d\udce6', '上传 ZIP', '自动识别合并主体'],
            ['2', '\ud83d\udd0d', '逐主体预审', '清洗余额表/报表/序时账'],
            ['3', '\ud83d\udcca', '聚合报告', '合并预审检查报告'],
            ['4', '\ud83d\udcdd', '生成底稿', '总分合并财审底稿 + 审计报告'],
        ];
        const stepsH = steps.map(s =>
            `<div class="flex items-start gap-2.5 p-2.5 rounded-xl bg-white/[0.03] border border-white/5">
                <div class="w-7 h-7 rounded-lg bg-indigo-500/15 flex items-center justify-center shrink-0"><span class="text-sm">${s[1]}</span></div>
                <div class="min-w-0"><div class="text-xs font-medium text-white leading-tight">Step ${s[0]}: ${s[2]}</div>
                <div class="text-[11px] text-gray-500 leading-tight mt-0.5">${s[3]}</div></div></div>`
        ).join('');

        const html = `
        <div id="${id}" class="space-y-0 rounded-2xl border border-indigo-400/20 bg-gradient-to-br from-[#1a1f2e]/95 to-[#12161f]/95 backdrop-blur-xl shadow-2xl overflow-hidden oc-upload-card" style="${W}">
            <div class="px-6 py-4 border-b border-indigo-400/10 bg-gradient-to-r from-indigo-500/10 via-blue-500/10 to-indigo-500/10">
                <div class="flex items-center gap-3">
                    <span class="text-2xl">\ud83c\udfe2</span>
                    <div><h3 class="text-base font-semibold text-indigo-200">编制总分合并财审底稿</h3>
                    <p class="text-xs text-gray-400 mt-0.5">上传总分公司审计资料 ZIP，一键完成多主体预审 + 聚合 + 底稿生成</p></div>
                    <span id="${id}-badge" class="ml-auto px-2.5 py-0.5 rounded-full text-xs font-medium border bg-emerald-500/20 text-emerald-300 border-emerald-500/30 oc-badge-emerald">待上传</span>
                </div>
            </div>
            <div class="p-5 space-y-4">
                <div class="grid grid-cols-2 gap-2">${stepsH}</div>

                <!-- 资料准备说明 -->
                <div class="text-xs text-gray-300 space-y-2 leading-relaxed">
                    <p class="text-white font-medium text-sm">\ud83d\udccb 所需文件（每个主体一套）：</p>
                    <div class="space-y-1.5 ml-1">
                        <div class="flex items-start gap-2"><span class="flex-shrink-0 px-1.5 py-0.5 rounded text-xs font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 oc-badge-emerald">必须</span>
                        <span><span class="text-emerald-400 font-medium">科目余额表</span> + <span class="text-emerald-400 font-medium">序时账/明细账</span> + <span class="text-emerald-400 font-medium">资产负债表</span> + <span class="text-emerald-400 font-medium">利润表</span></span></div>
                        <div class="flex items-start gap-2"><span class="flex-shrink-0 px-1.5 py-0.5 rounded text-xs font-bold bg-sky-500/20 text-sky-300 border border-sky-500/30 oc-badge-sky">建议</span>
                        <span>上年审计报告（PDF），<span class="text-indigo-300">总分合并财审报告</span>（放在 ZIP 根目录）</span></div>
                        <div class="flex items-start gap-2"><span class="flex-shrink-0 px-1.5 py-0.5 rounded text-xs font-bold bg-gray-500/20 text-gray-400 border border-gray-500/30">可选</span>
                        <span>增值税申报表（用于现金流量表编制）</span></div>
                    </div>
                </div>

                <!-- 目录结构（折叠）-->
                <div class="rounded-xl border border-white/10 bg-white/[0.02] overflow-hidden">
                    <button class="coa-guide-toggle w-full flex items-center justify-between px-4 py-2.5 hover:bg-white/[0.02] transition-colors">
                        <span class="text-xs font-medium text-gray-300 flex items-center gap-1.5">\ud83d\udcc2 查看资料目录结构</span>
                        <span class="coa-guide-chev text-gray-500 transition-transform">${SVG.chev}</span></button>
                    <div class="coa-guide-body hidden px-4 pb-3">
                        <div class="text-[11px] text-gray-400 leading-6 font-mono bg-black/20 rounded-lg p-3 border border-white/5">
                            <div class="text-gray-300 font-sans font-medium mb-1">\ud83d\udcc1 合并审计资料.zip</div>
                            <div class="pl-2 border-l border-white/10 ml-1 space-y-0.5">
                                <div>\ud83d\udcc4 上年合并审计报告.pdf <span class="text-gray-600">\u2190 根目录</span></div>
                                <div>\ud83d\udcc1 母公司名称/ <span class="text-emerald-400/70">\u2190 必需</span></div>
                                <div class="pl-4 space-y-0.5">
                                    <div>\u251c\u2500\u2500 科目余额表.xlsx <span class="text-emerald-400/70">必需</span></div>
                                    <div>\u251c\u2500\u2500 序时账.xlsx <span class="text-emerald-400/70">必需</span></div>
                                    <div>\u251c\u2500\u2500 财务报表.xlsx <span class="text-emerald-400/70">必需</span></div>
                                    <div>\u251c\u2500\u2500 上年审计报告.pdf <span class="text-sky-400/70">建议</span></div>
                                    <div>\u2514\u2500\u2500 增值税申报表.pdf <span class="text-gray-500">可选</span></div>
                                </div>
                                <div>\ud83d\udcc1 子公司A/</div><div>\ud83d\udcc1 子公司B/ ...</div>
                            </div>
                            <div class="mt-2 text-amber-400/80 font-sans text-[11px]">\u26a0\ufe0f 每个主体必须单独文件夹，不支持散放根目录</div>
                        </div>
                    </div>
                </div>

                <!-- 拖拽区 -->
                <div class="coa-drop relative flex flex-col items-center justify-center gap-2.5 p-7 rounded-xl border-2 border-dashed border-white/15 hover:border-emerald-400/40 hover:bg-emerald-500/[0.03] transition-all cursor-pointer group">
                    <input type="file" accept=".zip" class="hidden coa-zip-input">
                    <div class="w-12 h-12 rounded-full bg-emerald-500/15 flex items-center justify-center group-hover:bg-emerald-500/25 transition-colors">${SVG.cloud}</div>
                    <div class="text-sm text-gray-200 font-medium">拖拽合并审计资料 ZIP 到此处</div>
                    <div class="text-xs text-gray-500">或点击选择文件 \u00b7 仅 .zip \u00b7 最大 ${MAX_ZIP_MB} MB</div>
                </div>

                <!-- 已选文件 -->
                <div class="coa-file-area hidden">
                    <div class="flex items-center gap-3 p-3 rounded-xl border border-blue-500/25 bg-blue-500/[0.06]">
                        <div class="w-10 h-10 rounded-xl bg-blue-500/20 flex items-center justify-center shrink-0"><span class="text-lg">\ud83d\udce6</span></div>
                        <div class="flex-1 min-w-0"><div class="coa-fname text-sm text-blue-200 font-medium truncate"></div>
                        <div class="coa-fsize text-[11px] text-blue-300/60 mt-0.5"></div></div>
                        <button class="coa-fclear text-gray-500 hover:text-white transition-colors p-1">\u2715</button>
                    </div>
                    <button class="coa-upload-btn mt-3 w-full px-4 py-3 bg-gradient-to-r from-emerald-600 to-teal-600 rounded-xl text-white font-semibold text-sm hover:opacity-90 transition-all flex items-center justify-center gap-2 shadow-lg shadow-emerald-500/20 disabled:opacity-40 disabled:cursor-not-allowed" style="border:none;cursor:pointer">
                        <span>\ud83d\udce4</span><span>上传并解析主体</span></button>
                    <div class="coa-up-err hidden mt-2 text-xs text-red-400 px-1"></div>
                </div>


            </div>
        </div>`;

        window.ChatMessages?.addMessageHTML?.(html, 'assistant');
        _bindUpload(inst, id);
        _loadEntityCountLimit(inst, id);
    }

    // ── 套餐限制检查 ─────────────────────────────────────
    function _loadEntityCountLimit(inst, id) {
        const card = document.getElementById(id);
        if (!card) return;
        fetch(`${_backend()}${API}/limits`, { headers: _authH() })
            .then(r => r.ok ? r.json() : null)
            .then(body => {
                if (!body) return;
                const limit = typeof body.entity_count_limit === 'number' ? body.entity_count_limit : 0;
                inst.state.entityCountLimit = limit;
                const badge = card.querySelector(`#${id}-badge`);
                if (limit === 0) {
                    // 无权限 → 加锁定 banner，隐藏拖拽区
                    const drop = card.querySelector('.coa-drop');
                    if (drop) {
                        const lockEl = document.createElement('div');
                        lockEl.className = 'rounded-xl border border-amber-400/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-200 flex items-start gap-2.5';
                        lockEl.innerHTML = '<span class="text-base shrink-0">\ud83d\udd12</span>'
                            + '<div><b class="text-amber-100 font-semibold">需要专业版及以上套餐</b>'
                            + '<div class="mt-0.5 text-amber-300/80">总分合并预审仅对专业版（PRO，\u2264 5\u5bb6）、尊享版（PREMIUM，\u2264 50\u5bb6）、旗舰版（TEAM，\u2264 100\u5bb6）开放。</div></div>';
                        drop.parentNode.insertBefore(lockEl, drop);
                        drop.classList.add('hidden');
                    }
                    if (badge) { badge.textContent = '套餐受限'; badge.className = 'ml-auto px-2.5 py-0.5 rounded-full text-xs font-medium border bg-amber-500/20 text-amber-300 border-amber-500/30 oc-badge-amber'; }
                } else {
                    // 有权限 → 更新提示文字，显示上限
                    const hint = card.querySelector('.coa-drop .text-xs.text-gray-500');
                    if (hint) hint.textContent = `或点击选择文件 · 仅 .zip · 最大 ${MAX_ZIP_MB} MB · 当前套餐最多 ${limit} 家`;
                }
            })
            .catch(err => console.warn('[coa-cards/limits]', err));
    }

    function _bindUpload(inst, id) {
        const card = document.getElementById(id);
        if (!card) return;
        const S = inst.state;

        const drop = card.querySelector('.coa-drop');
        const input = card.querySelector('.coa-zip-input');
        const fileArea = card.querySelector('.coa-file-area');
        const fname = card.querySelector('.coa-fname');
        const fsize = card.querySelector('.coa-fsize');
        const errEl = card.querySelector('.coa-up-err');
        const badge = card.querySelector(`#${id}-badge`);

        const showErr = msg => { if (errEl) { errEl.textContent = msg; errEl.classList.toggle('hidden', !msg); } };

        const onZip = file => {
            if (!file.name.toLowerCase().endsWith('.zip')) { showErr('只支持 .zip 格式'); return; }
            if (file.size > MAX_ZIP_MB * 1048576) { showErr(`文件超过 ${MAX_ZIP_MB} MB 限制`); return; }
            S.pendingFile = file;
            fname.textContent = file.name;
            fsize.textContent = _fmtSize(file.size);
            fileArea?.classList.remove('hidden');
            drop?.classList.add('hidden');
            showErr('');
        };

        // 折叠
        card.querySelector('.coa-guide-toggle')?.addEventListener('click', () => {
            const body = card.querySelector('.coa-guide-body');
            const chev = card.querySelector('.coa-guide-chev');
            if (!body) return;
            const h = body.classList.toggle('hidden');
            if (chev) chev.style.transform = h ? '' : 'rotate(180deg)';
        });

        drop?.addEventListener('click', () => input?.click());
        input?.addEventListener('change', e => { if (e.target.files?.[0]) onZip(e.target.files[0]); });
        drop?.addEventListener('dragover', e => { e.preventDefault(); drop.classList.add('border-emerald-400/60', 'bg-emerald-500/[0.05]'); });
        drop?.addEventListener('dragleave', () => drop.classList.remove('border-emerald-400/60', 'bg-emerald-500/[0.05]'));
        drop?.addEventListener('drop', e => { e.preventDefault(); drop.classList.remove('border-emerald-400/60', 'bg-emerald-500/[0.05]'); if (e.dataTransfer?.files?.[0]) onZip(e.dataTransfer.files[0]); });

        card.querySelector('.coa-fclear')?.addEventListener('click', () => {
            S.pendingFile = null;
            if (input) input.value = '';
            fileArea?.classList.add('hidden');
            drop?.classList.remove('hidden');
        });

        card.querySelector('.coa-upload-btn')?.addEventListener('click', () => _doUpload(inst, id));

        // 每次打开都是新任务，清除旧会话ID
        localStorage.removeItem(LS_KEY);
    }

    async function _doUpload(inst, id) {
        const S = inst.state;
        if (!S.pendingFile) return;
        if (!window.utils?.getToken?.()) { if (typeof window.openAuthModal === 'function') window.openAuthModal('login'); return; }

        const card = document.getElementById(id);
        const btn = card?.querySelector('.coa-upload-btn');
        const badge = card?.querySelector(`#${id}-badge`);
        const fileArea = card?.querySelector('.coa-file-area');

        // 估算时间: 基础10s + 每50MB约5s
        const sizeMB = (S.pendingFile.size || 0) / 1048576;
        const estSec = Math.max(8, Math.round(10 + sizeMB / 10));

        // 替换按钮区为进度条
        if (fileArea) {
            fileArea.innerHTML = `
                <div class="space-y-3">
                    <div class="flex items-center gap-3 p-3 rounded-xl border border-blue-500/25 bg-blue-500/[0.06]">
                        <div class="w-10 h-10 rounded-xl bg-blue-500/20 flex items-center justify-center shrink-0 animate-pulse"><span class="text-lg">\ud83d\udce6</span></div>
                        <div class="flex-1 min-w-0"><div class="text-sm text-blue-200 font-medium truncate">${_esc(S.pendingFile.name)}</div>
                        <div class="text-[11px] text-blue-300/60 mt-0.5">${_fmtSize(S.pendingFile.size)}</div></div>
                    </div>
                    <div class="space-y-2">
                        <div class="flex items-center justify-between text-xs">
                            <span class="coa-up-step text-blue-300">正在上传文件\u2026</span>
                            <span class="coa-up-est text-gray-500">\u9884\u8ba1 ${estSec} \u79d2</span>
                        </div>
                        <div class="h-2.5 rounded-full bg-white/8 overflow-hidden">
                            <div class="coa-up-pbar h-full rounded-full bg-gradient-to-r from-blue-500 to-indigo-500 transition-all duration-700 ease-out" style="width:5%"></div>
                        </div>
                        <div class="text-[11px] text-gray-500 coa-up-detail">\u6b63\u5728\u89e3\u538b\u5e76\u8bc6\u522b\u5408\u5e76\u4e3b\u4f53\u2026</div>
                    </div>
                </div>`;
        }
        if (badge) { badge.textContent = '\u4e0a\u4f20\u4e2d'; badge.className = 'ml-auto px-2.5 py-0.5 rounded-full text-xs font-medium border bg-sky-500/20 text-sky-300 border-sky-500/30 oc-badge-sky'; }

        // 模拟进度动画
        const pbar = card?.querySelector('.coa-up-pbar');
        const stepEl = card?.querySelector('.coa-up-step');
        const detailEl = card?.querySelector('.coa-up-detail');
        const estEl = card?.querySelector('.coa-up-est');
        let pct = 5, elapsed = 0;
        const progTimer = setInterval(() => {
            elapsed++;
            const remaining = Math.max(0, estSec - elapsed);
            if (estEl) estEl.textContent = remaining > 0 ? `\u5269\u4f59\u7ea6 ${remaining} \u79d2` : '\u5373\u5c06\u5b8c\u6210\u2026';
            if (pct < 30) { pct += 3; if (stepEl) stepEl.textContent = '\u6b63\u5728\u4e0a\u4f20\u6587\u4ef6\u2026'; }
            else if (pct < 60) { pct += 2; if (stepEl) stepEl.textContent = '\u89e3\u538b\u5e76\u626b\u63cf\u76ee\u5f55\u7ed3\u6784\u2026'; if (detailEl) detailEl.textContent = '\u8bc6\u522b\u5404\u4e3b\u4f53\u6587\u4ef6\u5939\u53ca\u8d44\u6599\u7c7b\u578b'; }
            else if (pct < 85) { pct += 1; if (stepEl) stepEl.textContent = '\u68c0\u6d4b\u5404\u4e3b\u4f53\u8d44\u6599\u5b8c\u6574\u6027\u2026'; if (detailEl) detailEl.textContent = '\u6821\u9a8c\u4f59\u989d\u8868\u3001\u5e8f\u65f6\u8d26\u3001\u62a5\u8868\u3001\u5ba1\u8ba1\u62a5\u544a\u7b49'; }
            else { pct = Math.min(pct + 0.5, 92); }
            if (pbar) pbar.style.width = pct + '%';
        }, 1000);

        const fd = new FormData();
        fd.append('zip_file', S.pendingFile);
        fd.append('mode', 'pro');
        fd.append('parallel_limit', '3');

        try {
            const resp = await fetch(`${_backend()}${API}/upload`, { method: 'POST', headers: _authH(), body: fd });
            clearInterval(progTimer);
            if (!resp.ok) {
                const e = await resp.json().catch(() => ({ detail: 'HTTP ' + resp.status }));
                if (resp.status === 403) {
                    const planErr = new Error(e.detail || '套餐限制，无法使用此功能');
                    planErr.isPlanLimit = true;
                    throw planErr;
                }
                throw new Error(e.detail || 'HTTP ' + resp.status);
            }
            if (pbar) pbar.style.width = '100%';
            if (stepEl) stepEl.textContent = '\u89e3\u6790\u5b8c\u6210 \u2705';
            if (detailEl) detailEl.textContent = '';
            const data = await resp.json();
            S.sessionId = data.session_id;
            S.entities = Array.isArray(data.detected_entities) ? data.detected_entities : [];
            S.consolidatedPdf = data.consolidated_pdf || null;
            S.rootPdfFiles = Array.isArray(data.root_pdf_files) ? data.root_pdf_files : [];
            S.rootWarnings = Array.isArray(data.root_warnings) ? data.root_warnings : [];
            S.parentCompany = data.parent_company || '';
            S.auditYear = data.audit_year || '';
            localStorage.setItem(LS_KEY, S.sessionId);

            // 更新上传卡为已完成
            if (badge) { badge.textContent = '已解析 \u2713'; badge.className = 'ml-auto px-2.5 py-0.5 rounded-full text-xs font-medium border bg-green-500/20 text-green-300 border-green-500/30 oc-badge-green'; }

            window.ChatMessages?.addMessage?.('合并预审任务已创建', 'system', {
                type: 'conso_audit_task', fileName: S.pendingFile?.name || 'consolidation.zip',
                entityCount: S.entities.length, parentCompany: S.parentCompany, auditYear: S.auditYear, sessionId: S.sessionId,
            });

            CardPipeline.advance(inst.id);
        } catch (err) {
            clearInterval(progTimer);
            if (err.isPlanLimit) {
                // 套餐限制 → 显示 amber 升级提示，隐藏进度条区域
                if (fileArea) {
                    fileArea.innerHTML = `<div class="rounded-xl border border-amber-400/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-200 flex items-start gap-2.5">
                        <span class="text-base shrink-0">\ud83d\udd12</span>
                        <div><b class="text-amber-100 font-semibold">套餐限制</b>
                        <div class="mt-0.5 text-amber-300/80">${_esc(err.message)}</div>
                        <div class="mt-1 text-amber-300/60">专业版（PRO）\u2264 5\u5bb6 · 尊享版（PREMIUM）\u2264 50\u5bb6 · 旗舰版（TEAM）\u2264 100\u5bb6</div></div></div>`;
                }
                if (badge) { badge.textContent = '套餐受限'; badge.className = 'ml-auto px-2.5 py-0.5 rounded-full text-xs font-medium border bg-amber-500/20 text-amber-300 border-amber-500/30 oc-badge-amber'; }
            } else {
                if (pbar) { pbar.style.width = '100%'; pbar.className = pbar.className.replace('from-blue-500 to-indigo-500', 'from-red-500 to-red-600'); }
                if (stepEl) stepEl.textContent = '\u4e0a\u4f20\u5931\u8d25';
                if (detailEl) { detailEl.textContent = err.message; detailEl.className = 'text-[11px] text-red-400 coa-up-detail'; }
                if (badge) { badge.textContent = '\u4e0a\u4f20\u5931\u8d25'; badge.className = 'ml-auto px-2.5 py-0.5 rounded-full text-xs font-medium border bg-red-500/20 text-red-300 border-red-500/30 oc-badge-red'; }
            }
        }
    }

    // _checkResumable 已移除：每次打开总分合并财审卡片都是全新任务

    // ================================================================
    //  智能识别名称清洗 — 去除文件夹常见前缀/后缀
    // ================================================================
    function _cleanEntityName(raw) {
        if (!raw) return raw;
        let s = raw.trim();
        // 去除数字序号前缀，如 "1-", "02-", "3.", "4、"
        s = s.replace(/^\d{1,3}[-._、\s]+/, '');
        // 去除常见资料后缀，如 "-资料", "-数据", "-财务", "-文件", "_资料" 等
        s = s.replace(/[-_\s]*(资料|数据|财务资料|财务|文件|材料|档案|报告|底稿)\s*$/g, '');
        // 去除括号年份，如 "(2024)" 或 "（2024）"
        s = s.replace(/[（(]\d{4}[）)]\s*$/, '');
        return s.trim() || raw.trim();
    }

    // ================================================================
    //  Phase 2: coa-confirm — 主体确认 + 启动
    // ================================================================
    function renderConfirm(inst) {
        const S = inst.state;
        const id = `coa-cf-${inst.id}`;
        const entities = S.entities || [];
        const total = entities.length;

        // 加载用户设置（事务所名称等）
        const settings = window.ChatState?.loadUserSettings?.() || window.ChatPage?.loadUserSettings?.() || {};
        const firmName = settings.firmName || '';
        const firms = settings.firms || [];
        const detectedYear = S.auditYear || String(new Date().getFullYear());
        const detectedEndDate = S.auditEndDate || `${detectedYear}-12-31`;

        // 智能清洗母公司名称
        if (S.parentCompany) S.parentCompany = _cleanEntityName(S.parentCompany);

        const rowsH = entities.map((e, i) => {
            const role = e.role || 'subsidiary';
            const isP = role === 'parent';
            const bc = isP ? 'border-l-2 border-l-emerald-400 border-emerald-500/20 bg-emerald-500/[0.04]' : 'border-white/8 bg-black/15';
            const displayName = _cleanEntityName(e.name || e.folder || '主体' + (i + 1));
            return `<div class="coa-entity-row flex items-center gap-1.5 rounded-lg border ${bc} px-2.5 py-2 text-xs hover:bg-white/[0.03] transition-colors" data-index="${i}">
                <div class="w-5 text-center text-gray-500 shrink-0 font-mono">${i + 1}</div>
                <div class="flex-1 min-w-0"><input class="coa-ename w-full rounded-md border border-white/12 bg-white/[0.04] px-2 py-1 text-xs text-white focus:border-blue-400/60 focus:bg-white/[0.07] focus:outline-none transition-colors" value="${_esc(displayName)}"></div>
                <div class="w-16 shrink-0"><select class="coa-erole w-full rounded-md border border-white/8 bg-black/30 px-1 py-1 text-[11px] text-gray-300 focus:outline-none">
                    <option value="parent"${isP ? ' selected' : ''}>母公司</option><option value="subsidiary"${!isP ? ' selected' : ''}>子公司</option></select></div>
                <div class="flex items-center gap-1 shrink-0">${_tick(e.has_balance)}${_tick(e.has_journal)}${_tick(e.has_statement)}${_tick(e.has_prior_report)}</div>
                <div class="coa-drag-handle w-5 text-center shrink-0 cursor-grab opacity-40 hover:opacity-100 transition-opacity">${SVG.grip}</div>
            </div>`;
        }).join('');

        // PDF area
        let pdfH = '';
        if (S.consolidatedPdf) {
            pdfH = `<div class="flex items-center gap-2 p-3 rounded-xl border border-emerald-500/20 bg-emerald-500/[0.05]">
                <div class="w-8 h-8 rounded-lg bg-emerald-500/20 flex items-center justify-center shrink-0"><span class="text-sm">\ud83d\udcc4</span></div>
                <div class="flex-1 min-w-0"><div class="text-xs text-emerald-200 font-medium truncate">${_esc(S.consolidatedPdf)}</div>
                <div class="text-[10px] text-emerald-300/50 mt-0.5">总分合并财审 PDF \u00b7 自动识别 \u2705</div></div></div>`;
        } else {
            pdfH = `<div class="coa-pdf-zone p-3 rounded-xl border border-amber-500/20 bg-amber-500/[0.05]">
                <div class="text-xs text-amber-300 font-medium">\u26a0\ufe0f 未找到上年合并审计报告</div>
                <div class="text-[11px] text-gray-400 mt-1">上传上年审计报告 PDF 可自动写入上年审定数据</div>
                <div class="coa-pdf-upload-area mt-2.5">
                    <div class="coa-pdf-drop flex items-center gap-2.5 p-3 rounded-lg border border-dashed border-white/30 bg-white/[0.03] hover:border-sky-400/60 hover:bg-sky-500/[0.06] transition-all cursor-pointer">
                        <input type="file" accept=".pdf" class="hidden coa-pdf-input">
                        <div class="w-8 h-8 rounded-lg bg-sky-500/25 flex items-center justify-center shrink-0"><span class="text-sm">\ud83d\udcc4</span></div>
                        <div class="flex-1 min-w-0">
                            <div class="text-xs text-gray-100">拖拽或点击上传上年审计报告 PDF</div>
                            <div class="text-[11px] text-gray-400 mt-0.5">仅 .pdf</div>
                        </div>
                    </div>
                    <div class="coa-pdf-selected hidden mt-2 flex items-center gap-2 p-2.5 rounded-lg border border-sky-500/25 bg-sky-500/[0.06]">
                        <span class="text-sm shrink-0">\ud83d\udcc4</span>
                        <div class="flex-1 min-w-0"><span class="coa-pdf-fname text-xs text-sky-200 font-medium truncate block"></span></div>
                        <button class="coa-pdf-clear text-gray-500 hover:text-white transition-colors text-xs">\u2715</button>
                    </div>
                    <div class="coa-pdf-done hidden mt-2 flex items-center gap-2 p-2.5 rounded-lg border border-emerald-500/20 bg-emerald-500/[0.05]">
                        <span class="text-sm shrink-0">\u2705</span>
                        <div class="flex-1 min-w-0"><span class="coa-pdf-fname-done text-xs text-emerald-200 font-medium truncate block"></span></div>
                    </div>
                    <div class="coa-pdf-err hidden mt-1 text-[11px] text-red-400"></div>
                </div>
                <div class="mt-2 flex flex-wrap gap-2">
                    <button class="coa-skip-pdf rounded-lg border border-white/15 px-3 py-1.5 text-xs text-gray-400 hover:text-white hover:border-white/25 transition-colors">\u23ed\ufe0f 跳过上年解析</button>
                </div>
            </div>`;
        }

        // 事务所输入：如果用户设置了多个事务所则显示下拉
        let firmInputH;
        if (firms.length > 1) {
            const opts = firms.map(f => `<option value="${_esc(f.name)}"${f.name === firmName ? ' selected' : ''}> ${_esc(f.name)}${f.isDefault ? ' \u2b50' : ''}</option>`).join('');
            firmInputH = `<select id="${id}-firm" class="w-full px-3 py-2 bg-black/30 border border-white/15 rounded-lg text-sm text-white focus:outline-none focus:border-blue-400/50 transition-colors cursor-pointer">${opts} <option value="">其他\u2026</option></select>`;
        } else {
            firmInputH = `<input type="text" id="${id}-firm" value="${_esc(firmName)}" placeholder="事务所全称（可在设置中保存）" class="w-full px-3 py-2 bg-white/[0.06] border border-white/15 rounded-lg text-sm text-white placeholder-gray-500 focus:outline-none focus:border-blue-400/50 transition-colors">`;
        }

        // 年度选项
        const yr = parseInt(detectedYear, 10) || new Date().getFullYear();
        const yearOpts = [yr - 2, yr - 1, yr, yr + 1].map(y => `<option value="${y}"${y === yr ? ' selected' : ''}> ${y}</option>`).join('');

        const html = `
            <div id="${id}" class="space-y-0 rounded-2xl border border-indigo-400/20 bg-gradient-to-br from-[#1a1f2e]/95 to-[#12161f]/95 backdrop-blur-xl shadow-2xl overflow-hidden oc-upload-card" style="${W}">
            <div class="px-6 py-4 border-b border-indigo-400/10 bg-gradient-to-r from-indigo-500/10 via-blue-500/10 to-indigo-500/10">
                <div class="flex items-center gap-3">
                    <span class="text-2xl">\ud83c\udfe2</span>
                    <div><h3 class="text-base font-semibold text-indigo-200">确认合并审计信息</h3></div>
                    <span class="ml-auto px-2.5 py-0.5 rounded-full text-xs font-medium border bg-sky-500/20 text-sky-300 border-sky-500/30 oc-badge-sky">已识别 ${total} 个主体</span>
                </div>
            </div>
            <div class="p-5 space-y-4">
                <!-- 审计信息表单 -->
                <div class="space-y-3">
                    <div class="relative">
                        <label class="text-sm text-gray-400 mb-1.5 block">母公司名称 <span class="text-red-400">*</span></label>
                        <input type="text" id="${id}-parent" value="${_esc(S.parentCompany || '')}" placeholder="请输入母公司全称"
                            class="w-full px-4 py-2.5 bg-white/[0.06] text-white border border-white/15 rounded-lg placeholder-gray-500 focus:outline-none focus:border-blue-400/50 transition-all">
                        ${S.parentCompany ? `<div class="absolute right-3 top-9 text-xs text-green-400">\u2713 \u667a\u80fd\u8bc6\u522b</div>` : ''}
                    </div>
                    <div class="grid grid-cols-2 gap-3">
                        <div>
                            <label class="text-sm text-gray-400 mb-1.5 block">审计年度</label>
                            <select id="${id}-year" class="w-full px-3 py-2 bg-black/30 border border-white/15 rounded-lg text-sm text-white focus:outline-none focus:border-blue-400/50 transition-colors cursor-pointer">${yearOpts}</select>
                        </div>
                        <div>
                            <label class="text-sm text-gray-400 mb-1.5 block">审计基准日</label>
                            <input type="date" id="${id}-enddate" value="${_esc(detectedEndDate)}"
                                class="w-full px-3 py-2 bg-black/30 border border-white/15 rounded-lg text-sm text-white focus:outline-none focus:border-blue-400/50 transition-colors">
                        </div>
                    </div>
                    <div>
                        <label class="text-sm text-gray-400 mb-1.5 block">会计师事务所</label>
                        ${firmInputH}
                    </div>
                </div>

                <!-- 主体列表 -->
                <div class="rounded-xl border border-white/8 bg-white/[0.02] overflow-hidden">
                    <div class="flex items-center gap-1.5 px-2.5 py-2 text-[10px] text-gray-500 border-b border-white/5 bg-white/[0.02]">
                        <div class="w-5 text-center shrink-0">#</div><div class="flex-1">主体名称</div><div class="w-16 shrink-0">角色</div>
                        <div class="flex items-center gap-1 shrink-0"><span class="w-5 text-center" title="余额表">余</span><span class="w-5 text-center" title="序时账">序</span><span class="w-5 text-center" title="报表">报</span><span class="w-5 text-center" title="上年报告">上</span></div>
                        <div class="w-5 shrink-0"></div>
                    </div>
                    <div class="coa-rows space-y-0.5 p-1 max-h-[320px] overflow-y-auto">${rowsH}</div>
                </div>
                ${pdfH}
                ${S.rootWarnings?.length ? '<div class="space-y-1">' + S.rootWarnings.map(w => `<div class="text-[11px] text-amber-400/80 px-1">\u26a0\ufe0f ${_esc(w)}</div>`).join('') + '</div>' : ''}
                <div class="coa-cf-err hidden text-xs text-red-400 px-1"></div>
                <div class="flex items-center gap-2 text-xs text-gray-400 px-1"><span>并行度</span>
                    <select class="coa-parallel rounded-md border border-white/10 bg-black/30 px-2 py-1 text-xs text-gray-200 focus:outline-none">
                        ${[1, 2, 3, 4, 5, 6, 8, 10].map(n => `<option value="${n}"${n === 3 ? ' selected' : ''}>${n}</option>`).join('')}
                    </select><span class="text-gray-600 text-[11px]">建议 2\u20134</span></div>
                <div class="flex gap-2 pt-1">
                    <button class="coa-start flex-1 px-4 py-3 bg-gradient-to-r from-blue-600 to-indigo-600 rounded-xl text-white font-semibold text-sm hover:opacity-90 transition-all flex items-center justify-center gap-2 shadow-lg shadow-blue-500/20" style="border:none;cursor:pointer"><span>\ud83d\ude80</span><span>开始合并预审</span></button>
                    <button class="coa-back px-4 py-3 rounded-xl border border-white/10 text-xs text-gray-400 hover:text-white hover:border-white/20 transition-all" style="border-style:solid;cursor:pointer">重新上传</button>
                </div>
            </div>
        </div>`;

        window.ChatMessages?.addMessageHTML?.(html, 'assistant');
        _bindConfirm(inst, id);
    }

    function _bindConfirm(inst, id) {
        const card = document.getElementById(id);
        if (!card) return;
        const S = inst.state;

        // ── 主体行拖拽排序（仅 grip handle 触发，input/select 不受影响）──
        function bindRowDrag() {
            const container = card.querySelector('.coa-rows');
            if (!container) return;
            let dragIdx = -1;
            container.querySelectorAll('.coa-entity-row').forEach(function (row) {
                const grip = row.querySelector('.coa-drag-handle');
                if (!grip) return;
                grip.addEventListener('mousedown', function () { row.setAttribute('draggable', 'true'); });
                row.addEventListener('dragstart', function (e) {
                    dragIdx = parseInt(row.dataset.index || '-1', 10);
                    e.dataTransfer?.setData('text/plain', String(dragIdx));
                    row.classList.add('opacity-50');
                });
                row.addEventListener('dragend', function () {
                    row.removeAttribute('draggable');
                    row.classList.remove('opacity-50');
                });
                row.addEventListener('dragover', function (e) { e.preventDefault(); });
                row.addEventListener('drop', function (e) {
                    e.preventDefault();
                    const to = parseInt(row.dataset.index || '-1', 10);
                    if (dragIdx < 0 || to < 0 || dragIdx === to) return;
                    // 先保存编辑中的名称/角色
                    container.querySelectorAll('.coa-entity-row').forEach(function (r) {
                        const ri = parseInt(r.dataset.index || '-1', 10);
                        if (ri < 0 || ri >= S.entities.length) return;
                        const nameIn = r.querySelector('.coa-ename');
                        const roleIn = r.querySelector('.coa-erole');
                        if (nameIn) S.entities[ri].name = nameIn.value;
                        if (roleIn) S.entities[ri].role = roleIn.value;
                    });
                    const moved = S.entities.splice(dragIdx, 1)[0];
                    S.entities.splice(to, 0, moved);
                    // 重建 rows DOM
                    const newRowsH = S.entities.map(function (en, ni) {
                        const isP = (en.role || 'subsidiary') === 'parent';
                        const bc = isP ? 'border-l-2 border-l-emerald-400 border-emerald-500/20 bg-emerald-500/[0.04]' : 'border-white/8 bg-black/15';
                        return `<div class="coa-entity-row flex items-center gap-1.5 rounded-lg border ${bc} px-2.5 py-2 text-xs hover:bg-white/[0.03] transition-colors" data-index="${ni}">
                            <div class="w-5 text-center text-gray-500 shrink-0 font-mono">${ni + 1}</div>
                            <div class="flex-1 min-w-0"><input class="coa-ename w-full rounded-md border border-white/12 bg-white/[0.04] px-2 py-1 text-xs text-white focus:border-blue-400/60 focus:bg-white/[0.07] focus:outline-none transition-colors" value="${_esc(en.name || en.folder || '\u4e3b\u4f53' + (ni + 1))}"></div>
                            <div class="w-16 shrink-0"><select class="coa-erole w-full rounded-md border border-white/8 bg-black/30 px-1 py-1 text-[11px] text-gray-300 focus:outline-none">
                                <option value="parent"${isP ? ' selected' : ''}>\u6bcd\u516c\u53f8</option><option value="subsidiary"${!isP ? ' selected' : ''}>\u5b50\u516c\u53f8</option></select></div>
                            <div class="flex items-center gap-1 shrink-0">${_tick(en.has_balance)}${_tick(en.has_journal)}${_tick(en.has_statement)}${_tick(en.has_prior_report)}</div>
                            <div class="coa-drag-handle w-5 text-center shrink-0 cursor-grab opacity-40 hover:opacity-100 transition-opacity">${SVG.grip}</div>
                        </div>`;
                    }).join('');
                    container.innerHTML = newRowsH;
                    bindRowDrag();
                });
            });
        }
        bindRowDrag();

        card.querySelector('.coa-skip-pdf')?.addEventListener('click', function () {
            S.skipPriorReport = true;
            this.textContent = '\u23ed\ufe0f 已跳过上年';
            this.disabled = true;
            this.classList.add('opacity-50');
        });

        // ── 上年审计报告 PDF 上传 ──
        const pdfZone = card.querySelector('.coa-pdf-zone');
        if (pdfZone) {
            const pdfDrop = pdfZone.querySelector('.coa-pdf-drop');
            const pdfInput = pdfZone.querySelector('.coa-pdf-input');
            const pdfSelected = pdfZone.querySelector('.coa-pdf-selected');
            const pdfFname = pdfZone.querySelector('.coa-pdf-fname');
            const pdfErr = pdfZone.querySelector('.coa-pdf-err');
            const pdfDone = pdfZone.querySelector('.coa-pdf-done');
            const pdfFnameDone = pdfZone.querySelector('.coa-pdf-fname-done');

            const showPdfErr = msg => { if (pdfErr) { pdfErr.textContent = msg; pdfErr.classList.toggle('hidden', !msg); } };

            const onPdfFile = file => {
                if (!file.name.toLowerCase().endsWith('.pdf')) { showPdfErr('只支持 .pdf 格式'); return; }
                S._pendingPdf = file;
                if (pdfFname) pdfFname.textContent = file.name;
                pdfDrop?.classList.add('hidden');
                pdfSelected?.classList.remove('hidden');
                showPdfErr('');
                // 自动上传
                _uploadPdf(inst, id);
            };

            pdfDrop?.addEventListener('click', () => pdfInput?.click());
            pdfInput?.addEventListener('change', e => { if (e.target.files?.[0]) onPdfFile(e.target.files[0]); });
            pdfDrop?.addEventListener('dragover', e => { e.preventDefault(); pdfDrop.classList.add('border-sky-400/60'); });
            pdfDrop?.addEventListener('dragleave', () => pdfDrop.classList.remove('border-sky-400/60'));
            pdfDrop?.addEventListener('drop', e => { e.preventDefault(); pdfDrop.classList.remove('border-sky-400/60'); if (e.dataTransfer?.files?.[0]) onPdfFile(e.dataTransfer.files[0]); });

            pdfZone.querySelector('.coa-pdf-clear')?.addEventListener('click', () => {
                S._pendingPdf = null;
                if (pdfInput) pdfInput.value = '';
                pdfSelected?.classList.add('hidden');
                pdfDrop?.classList.remove('hidden');
            });
        }

        card.querySelector('.coa-back')?.addEventListener('click', () => {
            localStorage.removeItem(LS_KEY);
            S.sessionId = null; S.entities = [];
            inst.phaseIndex = -1;
            CardPipeline.advance(inst.id);
        });

        card.querySelector('.coa-start')?.addEventListener('click', () => _doStart(inst, id));
    }

    async function _uploadPdf(inst, id) {
        const S = inst.state;
        if (!S._pendingPdf || !S.sessionId) return;
        const card = document.getElementById(id);
        const pdfZone = card?.querySelector('.coa-pdf-zone');
        const pdfErr = pdfZone?.querySelector('.coa-pdf-err');
        const pdfSelected = pdfZone?.querySelector('.coa-pdf-selected');
        const pdfDrop = pdfZone?.querySelector('.coa-pdf-drop');
        const pdfDone = pdfZone?.querySelector('.coa-pdf-done');
        const pdfFnameDone = pdfZone?.querySelector('.coa-pdf-fname-done');
        const skipBtn = pdfZone?.querySelector('.coa-skip-pdf');
        const showPdfErr = msg => { if (pdfErr) { pdfErr.textContent = msg; pdfErr.classList.toggle('hidden', !msg); } };

        const fd = new FormData();
        fd.append('pdf_file', S._pendingPdf);
        try {
            const resp = await fetch(`${_backend()}${API}/supplement-pdf/${S.sessionId}`, {
                method: 'POST', headers: _authH(), body: fd,
            });
            if (!resp.ok) {
                const e = await resp.json().catch(() => ({ detail: 'HTTP ' + resp.status }));
                throw new Error(e.detail || 'HTTP ' + resp.status);
            }
            const data = await resp.json();
            S.consolidatedPdf = data.filename || S._pendingPdf.name;
            S.skipPriorReport = false;
            // 切换到已上传完成状态
            pdfSelected?.classList.add('hidden');
            pdfDrop?.classList.add('hidden');
            if (pdfFnameDone) pdfFnameDone.textContent = S.consolidatedPdf;
            pdfDone?.classList.remove('hidden');
            if (skipBtn) skipBtn.classList.add('hidden');
            // 更新提示文案
            const titleEl = pdfZone?.querySelector('.text-amber-300');
            if (titleEl) { titleEl.textContent = '\u2705 已上传上年审计报告'; titleEl.className = titleEl.className.replace('text-amber-300', 'text-emerald-300'); }
            const subtitleEl = pdfZone?.querySelectorAll('.text-gray-400')?.[0];
            if (subtitleEl && subtitleEl.classList.contains('text-[11px]')) subtitleEl.textContent = '上年审定数据将自动写入底稿';
            // 更新区域边框样式
            pdfZone.className = pdfZone.className.replace('border-amber-500/20', 'border-emerald-500/20').replace('bg-amber-500/[0.05]', 'bg-emerald-500/[0.05]');
        } catch (err) {
            showPdfErr('上传失败：' + err.message);
            pdfSelected?.classList.add('hidden');
            pdfDrop?.classList.remove('hidden');
        }
    }

    async function _doStart(inst, id) {
        const S = inst.state;
        const card = document.getElementById(id);
        const btn = card?.querySelector('.coa-start');
        const errEl = card?.querySelector('.coa-cf-err');
        const showErr = msg => { if (errEl) { errEl.textContent = msg; errEl.classList.toggle('hidden', !msg); } };

        // 收集表单信息
        const parentCompany = card?.querySelector(`#${id}-parent`)?.value?.trim() || '';
        const auditYear = card?.querySelector(`#${id}-year`)?.value || '';
        const auditEndDate = card?.querySelector(`#${id}-enddate`)?.value || '';
        const firmName = card?.querySelector(`#${id}-firm`)?.value?.trim() || '';

        // 校验：母公司名称必填
        if (!parentCompany) { showErr('请填写母公司名称'); card?.querySelector(`#${id}-parent`)?.focus(); return; }

        // 收集编辑后的主体信息
        const rows = card?.querySelectorAll('.coa-entity-row') || [];
        const entities = Array.from(rows).map((row, i) => ({
            idx: S.entities[i]?.idx ?? i,
            name: row.querySelector('.coa-ename')?.value?.trim() || S.entities[i]?.name || '主体' + (i + 1),
            role: row.querySelector('.coa-erole')?.value || S.entities[i]?.role || 'subsidiary',
            folder: S.entities[i]?.folder || S.entities[i]?.name || 'entity_' + (i + 1),
        }));

        // 校验：只允许一个母公司 (#6)
        const parentCount = entities.filter(e => e.role === 'parent').length;
        if (parentCount === 0) { showErr('请至少将一个主体指定为"母公司"'); return; }
        if (parentCount > 1) { showErr('只能有一个母公司，请检查角色设置'); return; }

        S.entities = entities;
        S.parentCompany = parentCompany;
        S.auditYear = auditYear;
        showErr('');

        if (btn) { btn.disabled = true; btn.innerHTML = '<span>\u23f3</span><span>启动中\u2026</span>'; }

        const req = {
            entities,
            parallel_limit: parseInt(card?.querySelector('.coa-parallel')?.value || '3', 10),
            skip_prior_report: S.skipPriorReport || false,
            parent_company: parentCompany,
            audit_year: auditYear,
            audit_end_date: auditEndDate,
            firm_name: firmName,
        };

        try {
            const resp = await fetch(`${_backend()}${API}/${S.sessionId}/start`, {
                method: 'POST', headers: _jsonH(), body: JSON.stringify(req),
            });
            if (resp.status === 403) {
                const e = await resp.json().catch(() => ({}));
                const d = e.detail || {};
                const labels = { FREE: '免费版', BASIC: '普通版', PRO: '专业版', PREMIUM: '尊享版', TEAM: '旗舰版' };
                window.ChatMessages?.addMessage?.(`您当前的套餐为「${labels[d.current_plan] || '免费版'}」，总分合并财审功能需要「${labels[d.required_plan] || '旗舰版'}」及以上套餐。\n\n[👉 前往我的钱包升级](/wallet)`, 'assistant');
                if (btn) { btn.disabled = false; btn.innerHTML = '<span>\ud83d\ude80</span><span>开始合并预审</span>'; }
                return;
            }
            if (resp.status === 429) {
                const e = await resp.json().catch(() => ({}));
                const msg = String(e.message || e.detail || '').includes('频繁') ? '操作太频繁了，请稍等片刻再试 \u23f3' : '底稿生成额度已用完。\n\n[👉 前往我的钱包](/wallet)';
                window.ChatMessages?.addMessage?.(msg, 'assistant');
                if (btn) { btn.disabled = false; btn.innerHTML = '<span>\ud83d\ude80</span><span>开始合并预审</span>'; }
                return;
            }
            if (!resp.ok && resp.status !== 202) throw new Error('HTTP ' + resp.status);

            // 更新确认卡片状态
            const badge = card?.querySelector('.ml-auto');
            if (badge) { badge.textContent = '已启动 \u2713'; badge.className = badge.className.replace(/bg-sky-500\/20/, 'bg-green-500/20').replace(/text-sky-300/, 'text-green-300').replace(/border-sky-500\/30/, 'border-green-500/30'); }

            CardPipeline.advance(inst.id);
        } catch (err) {
            window.ChatMessages?.addMessage?.('启动失败：' + err.message, 'assistant');
            if (btn) { btn.disabled = false; btn.innerHTML = '<span>\ud83d\ude80</span><span>开始合并预审</span>'; }
        }
    }

    // ================================================================
    //  Phase 3: coa-progress — Phase1 + PhaseM + Phase2
    // ================================================================
    const MERGE_STEPS = [
        '汇总各主体科目数据',
        '整理序时账明细',
        '编制合并资产负债表 / 利润表',
        '核对增值税申报数据',
        '解析上年审定数据',
        '生成合并预审检查报告',
    ];

    function renderProgress(inst) {
        const S = inst.state;
        const id = `coa-pg-${inst.id}`;
        const total = S.entities?.length || 0;
        S._startTs = Date.now();

        const entityRowsH = (S.entities || []).map((e, i) =>
            `<div class="coa-erow flex items-center gap-2 rounded-lg border border-white/6 border-l-2 border-l-transparent bg-black/15 px-2.5 py-2 text-xs" data-idx="${i}">
                <div class="w-5 text-center shrink-0 coa-eicon">\u23f8\ufe0f</div>
                <div class="w-5 text-right text-gray-500 shrink-0 font-mono">${i + 1}</div>
                <div class="w-28 text-gray-200 truncate shrink-0 font-medium">${_esc(e.name || '')}</div>
                <div class="flex-1 coa-estep text-gray-600 truncate">等待中</div>
                <div class="coa-egate shrink-0"></div>
            </div>`
        ).join('');

        const mergeH = MERGE_STEPS.map((label, i) =>
            `<div class="coa-mstep flex items-center justify-between rounded-lg border border-white/6 bg-black/15 px-3 py-2.5 text-xs" data-step="${i}">
                <span class="text-gray-300">${label}</span>
                <span class="coa-mflag text-gray-600 text-[11px] font-medium">等待</span>
            </div>`
        ).join('');

        const html = `
            <div id="${id}" class="space-y-0 rounded-2xl border border-indigo-400/20 bg-gradient-to-br from-[#1a1f2e]/95 to-[#12161f]/95 backdrop-blur-xl shadow-2xl overflow-hidden oc-upload-card" style="${W}">
            <div class="px-6 py-4 border-b border-indigo-400/10 bg-gradient-to-r from-indigo-500/10 via-blue-500/10 to-indigo-500/10">
                <div class="flex items-center gap-3">
                    <span class="text-2xl">\ud83c\udfe2</span>
                    <div><h3 class="text-base font-semibold text-indigo-200">合并预审执行中</h3>
                    <p class="coa-phase-label text-xs text-gray-400 mt-0.5">正在逐一审核各主体资料 (${total} 个主体)</p></div>
                    <span id="${id}-badge" class="ml-auto px-2.5 py-0.5 rounded-full text-xs font-medium border bg-sky-500/20 text-sky-300 border-sky-500/30 oc-badge-sky animate-pulse">执行中</span>
                </div>
            </div>
            <div class="p-5 space-y-4">
                <!-- Phase1 进度 -->
                <div class="coa-p1-section">
                    <div class="flex items-center justify-between mb-2">
                        <span class="text-xs text-gray-400">各主体审核进度</span>
                        <span class="coa-ptext text-xs text-gray-300 font-mono">0 / ${total}</span>
                    </div>
                    <div class="h-2.5 rounded-full bg-white/8 overflow-hidden">
                        <div class="coa-pbar h-full rounded-full bg-gradient-to-r from-blue-500 to-indigo-500 transition-all duration-500 ease-out" style="width:0%"></div>
                    </div>
                    <div id="${id}-erows" class="mt-3 space-y-1 max-h-[300px] overflow-y-auto pr-0.5">${entityRowsH}</div>
                </div>

                <!-- PhaseM 聚合 (初始隐藏) -->
                <div class="coa-merge-section hidden">
                    <div class="text-xs text-gray-400 mb-2">数据聚合</div>
                    <div class="space-y-1.5">${mergeH}</div>
                </div>

                <!-- Phase2 底稿 (初始隐藏) -->
                <div class="coa-p2-section hidden">
                    <div class="flex items-center justify-between mb-2">
                        <span class="text-xs text-gray-400">生成总分合并财审底稿</span>
                        <span class="coa-p2-status text-xs text-blue-300 animate-pulse">生成中\u2026</span>
                    </div>
                    <div class="h-2 rounded-full bg-white/8 overflow-hidden">
                        <div class="coa-p2-bar h-full rounded-full bg-gradient-to-r from-indigo-500 to-purple-500 transition-all duration-500" style="width:20%"></div>
                    </div>
                </div>

                <!-- 日志 -->
                <div class="rounded-xl border border-white/8 bg-white/[0.02] p-3">
                    <div class="text-[11px] text-gray-500 mb-1.5">实时日志</div>
                    <div class="coa-logs space-y-0.5 max-h-[120px] overflow-y-auto"></div>
                </div>

                <div class="coa-timer text-xs text-gray-500 text-right">耗时: 0s</div>
            </div>
        </div>`;

        window.ChatMessages?.addMessageHTML?.(html, 'assistant');
        _startPolling(inst, id);
    }

    function _startPolling(inst, id) {
        const S = inst.state;

        // 计时器
        S._timerInt = setInterval(() => {
            const el = document.querySelector(`#${id} .coa-timer`);
            if (el) el.textContent = `耗时: ${Math.floor((Date.now() - S._startTs) / 1000)} s`;
        }, 1000);

        const poll = async () => {
            if (!S.sessionId || !document.getElementById(id)) { _stopPoll(S); return; }
            try {
                const resp = await fetch(`${_backend()}${API}/${S.sessionId}/progress`, { headers: _authH() });
                if (!resp.ok) return;
                const data = await resp.json();
                S.latestProgress = data;
                _syncEntities(S, data.entities);
                _updateProgressCard(inst, id, data);
            } catch (_) { }
        };

        S._pollTimer = setInterval(poll, POLL_MS);
        poll();
    }

    function _stopPoll(S) {
        if (S._pollTimer) { clearInterval(S._pollTimer); S._pollTimer = null; }
        if (S._timerInt) { clearInterval(S._timerInt); S._timerInt = null; }
    }

    function _syncEntities(S, arr) {
        if (!Array.isArray(arr)) return;
        S.entities = arr.map((e, i) => ({
            ...(S.entities[i] || {}), ...e,
            phase: e.phase || e.status || 'pending',
            gate: (e.gate || e.gate_level || '').toLowerCase(),
        }));
    }

    // 日志美化映射：将后端内部术语替换为用户友好文案
    const _LOG_MAP = [
        [/Phase1|phase1|PHASE1/gi, '逐主体审核'],
        [/PhaseM|phase_merge|PHASE_MERGE/gi, '数据聚合'],
        [/Phase2|phase2|PHASE2/gi, '底稿生成'],
        [/leaf.*aggr|叶子.*聚合/gi, '汇总科目数据'],
        [/OC.*recode|OC.*重编码/gi, '标准化科目编码'],
        [/journal.*aggr|序时账.*聚合/gi, '整理序时账'],
        [/BS.*IS|资产负债.*利润/gi, '编制报表'],
        [/VAT.*aggr|增值税.*聚合/gi, '核对增值税'],
        [/PDF.*pars|PDF.*解析/gi, '解析审计报告'],
        [/write.*report|写入.*报告/gi, '生成报告'],
        [/balance_cleaner|BalanceCleaner/g, '余额表清洗'],
        [/journal_cleaner|JournalCleaner/g, '序时账清洗'],
        [/statement_parser|StatementParser/g, '报表解析'],
        [/orchestrat/gi, '任务调度'],
    ];
    function _beautifyLog(msg) {
        let s = msg;
        for (const [re, rep] of _LOG_MAP) s = s.replace(re, rep);
        return s;
    }

    function _addLog(id, msg) {
        const el = document.querySelector(`#${id} .coa - logs`);
        if (!el) return;
        const ts = new Date().toLocaleTimeString('zh-CN', { hour12: false });
        const d = document.createElement('div');
        d.className = 'text-[11px] text-gray-500 font-mono leading-5 pl-1';
        d.textContent = `[${ts}] ${_beautifyLog(msg)} `;
        el.appendChild(d);
        if (el.children.length > 15) el.removeChild(el.firstChild);
        el.scrollTop = el.scrollHeight;
    }

    function _updateProgressCard(inst, id, data) {
        const card = document.getElementById(id);
        if (!card) return;
        const S = inst.state;
        const phase = data.current_phase;
        const total = data.total || S.entities.length;
        const done = data.completed || 0;

        // Phase1 进度更新
        const pct = total > 0 ? Math.round((done / total) * 100) : 0;
        const pbar = card.querySelector('.coa-pbar');
        const ptext = card.querySelector('.coa-ptext');
        if (pbar) pbar.style.width = pct + '%';
        if (ptext) ptext.textContent = `${done} / ${total}`;

        // 实体行更新
        const rowsC = card.querySelector(`#${id}-erows`);
        if (rowsC) {
            (S.entities || []).forEach((e, i) => {
                const row = rowsC.querySelector(`[data-idx="${i}"]`);
                if (!row) return;
                const p = (e.phase || 'pending').toLowerCase();
                const g = (e.gate || '').toLowerCase();
                row.querySelector('.coa-eicon').textContent = _entityIcon(e);
                const stepEl = row.querySelector('.coa-estep');
                if (p === 'done') { stepEl.textContent = '完成 ' + (e.elapsed > 0 ? Math.round(e.elapsed) + 's' : ''); stepEl.className = 'flex-1 coa-estep text-gray-300 truncate'; }
                else if (p === 'running') { stepEl.textContent = e.current_step || '执行中\u2026'; stepEl.className = 'flex-1 coa-estep text-blue-300 truncate'; }
                else if (p === 'skipped') { stepEl.textContent = '已跳过'; stepEl.className = 'flex-1 coa-estep text-red-400/70 truncate'; }
                const gateEl = row.querySelector('.coa-egate');
                if (gateEl) gateEl.innerHTML = (p === 'done' && g) ? _gatePill(g) : '';
                // 左边框颜色
                row.classList.remove('border-l-transparent', 'border-l-blue-400', 'border-l-emerald-400', 'border-l-amber-400', 'border-l-red-400');
                row.classList.add(p === 'done' ? (g === 'fail' ? 'border-l-red-400' : g === 'warn' ? 'border-l-amber-400' : 'border-l-emerald-400')
                    : p === 'running' ? 'border-l-blue-400' : 'border-l-transparent');
                row.classList.toggle('animate-pulse', p === 'running');
            });
        }

        // phase label
        const phaseLabel = card.querySelector('.coa-phase-label');
        const badge = card.querySelector(`#${id}-badge`);

        // PhaseM 聚合
        if (phase === 'phase_merge' || phase === 'phase_report') {
            card.querySelector('.coa-merge-section')?.classList.remove('hidden');
            if (phaseLabel) phaseLabel.textContent = '正在汇总各主体数据\u2026';
            if (badge) { badge.textContent = '聚合中'; badge.className = badge.className.replace(/bg-sky-500\/20/, 'bg-amber-500/20').replace(/text-sky-300/, 'text-amber-300').replace(/border-sky-500\/30/, 'border-amber-500/30').replace(/oc-badge-\w+/g, 'oc-badge-amber'); }
            _updateMergeFlags(card, phase);
        }

        // Phase2
        if (phase === 'phase2') {
            _updateMergeFlags(card, 'done');
            card.querySelector('.coa-p2-section')?.classList.remove('hidden');
            if (phaseLabel) phaseLabel.textContent = '正在生成总分合并财审底稿\u2026';
            if (badge) { badge.textContent = '底稿生成中'; badge.className = badge.className.replace(/bg-\w+-500\/20/g, 'bg-indigo-500/20').replace(/text-\w+-300/g, 'text-indigo-300').replace(/border-\w+-500\/30/g, 'border-indigo-500/30').replace(/oc-badge-\w+/g, 'oc-badge-indigo'); }
            const p2bar = card.querySelector('.coa-p2-bar');
            if (p2bar) p2bar.style.width = '60%';
        }

        // Done
        if (phase === 'done') {
            _stopPoll(S);
            _updateMergeFlags(card, 'done');
            if (badge) { badge.textContent = '已完成 \u2705'; badge.classList.remove('animate-pulse'); badge.className = badge.className.replace(/bg-\w+-500\/20/g, 'bg-green-500/20').replace(/text-\w+-300/g, 'text-green-300').replace(/border-\w+-500\/30/g, 'border-green-500/30').replace(/oc-badge-\w+/g, 'oc-badge-green'); }
            if (phaseLabel) phaseLabel.textContent = '全部完成';
            const p2bar = card.querySelector('.coa-p2-bar');
            if (p2bar) p2bar.style.width = '100%';
            const p2s = card.querySelector('.coa-p2-status');
            if (p2s) { p2s.textContent = '完成 \u2705'; p2s.classList.remove('animate-pulse'); }

            // 自动推进到结果卡片
            S.resultData = data;
            setTimeout(() => CardPipeline.advance(inst.id), 600);
            return;
        }

        // Failed
        if (phase === 'failed') {
            _stopPoll(S);
            if (badge) { badge.textContent = '失败 \u274c'; badge.classList.remove('animate-pulse'); badge.className = badge.className.replace(/bg-\w+-500\/20/g, 'bg-red-500/20').replace(/text-\w+-300/g, 'text-red-300').replace(/border-\w+-500\/30/g, 'border-red-500/30').replace(/oc-badge-\w+/g, 'oc-badge-red'); }
            if (phaseLabel) phaseLabel.textContent = '执行失败';
            _addLog(id, '\u274c ' + (data.error || '未知错误'));
        }

        // 日志
        if (data.recent_logs?.length) {
            data.recent_logs.forEach(msg => _addLog(id, msg));
        }
    }

    function _updateMergeFlags(card, phase) {
        const steps = card.querySelectorAll('.coa-mstep');
        let flags;
        switch (phase) {
            case 'phase_merge': flags = ['\u2705', '\u2705', '\u23f3', '等待', '等待', '等待']; break;
            case 'phase_report': flags = ['\u2705', '\u2705', '\u2705', '\u2705', '\u23f3', '\u23f3']; break;
            case 'done': flags = ['\u2705', '\u2705', '\u2705', '\u2705', '\u2705', '\u2705']; break;
            default: flags = ['\u23f3', '等待', '等待', '等待', '等待', '等待'];
        }
        steps.forEach((el, i) => {
            const f = el.querySelector('.coa-mflag');
            if (!f) return;
            f.textContent = flags[i] || '等待';
            f.className = flags[i] === '\u2705' ? 'coa-mflag text-emerald-400 text-[11px] font-medium'
                : flags[i] === '\u23f3' ? 'coa-mflag text-blue-400 text-[11px] font-medium animate-pulse'
                    : 'coa-mflag text-gray-600 text-[11px] font-medium';
        });
    }

    // ================================================================
    //  Phase 4: coa-result — 完成结果卡
    // ================================================================
    function renderResult(inst) {
        const S = inst.state;
        const id = `coa-rs-${inst.id}`;
        const data = S.resultData || S.latestProgress || {};
        const entities = Array.isArray(data.entities) ? data.entities : S.entities || [];
        const pass = entities.filter(e => (e.gate || e.gate_level || '').toLowerCase() === 'pass').length;
        const warn = entities.filter(e => (e.gate || e.gate_level || '').toLowerCase() === 'warn').length;
        const fail = entities.filter(e => ['fail'].includes((e.gate || e.gate_level || '').toLowerCase()) || (e.phase || e.status) === 'skipped').length;

        const outputFile = data.output_file || null;
        const entityZip = data.entity_reports_zip || null;
        const workpaper = data.phase2_workpaper || null;
        const elapsed = data.elapsed_seconds ? _fmtEl(data.elapsed_seconds) : '';
        const parentName = data.parent_company || S.parentCompany || '';
        const year = data.audit_year || S.auditYear || '';

        const outName = outputFile ? String(outputFile).split(/[\\/]/).pop() : `【合并预审检查报告】${parentName}${year ? '(' + year + ')' : ''}.xlsx`;
        const wpName = workpaper ? String(workpaper).split(/[\\/]/).pop() : '';

        const detailRows = entities.map((e, i) => {
            const icon = _entityIcon(e);
            const g = (e.gate || e.gate_level || 'pass').toLowerCase();
            const el = e.elapsed > 0 ? Math.round(e.elapsed) + 's' : '';
            return `<div class="flex items-center gap-2 rounded-lg border border-white/6 bg-black/15 px-2.5 py-1.5 text-xs">
                <div class="w-5 text-center shrink-0">${icon}</div>
                <div class="flex-1 text-gray-200 truncate font-medium">${_esc(e.name || S.entities[i]?.name || '')}</div>
                <div class="text-gray-500 shrink-0">${el}</div>
                <div class="shrink-0">${_gatePill(g)}</div>
            </div>`;
        }).join('');

        const html = `
        <div id="${id}" class="space-y-0 rounded-2xl border border-indigo-400/20 bg-gradient-to-br from-[#1a1f2e]/95 to-[#12161f]/95 backdrop-blur-xl shadow-2xl overflow-hidden oc-upload-card" style="${W}">
            <div class="px-6 py-4 border-b border-indigo-400/10 bg-gradient-to-r from-indigo-500/10 via-blue-500/10 to-indigo-500/10">
                <div class="flex items-center gap-3">
                    <span class="text-2xl">\ud83c\udfe2</span>
                    <div><h3 class="text-base font-semibold text-indigo-200">编制总分合并财审底稿</h3></div>
                    <span class="ml-auto px-2.5 py-0.5 rounded-full text-xs font-medium border bg-green-500/20 text-green-300 border-green-500/30 oc-badge-green">已完成 \u2705</span>
                </div>
            </div>
            <div class="p-5 space-y-4">
                <!-- 成功图标 -->
                <div class="text-center py-2">
                    <div class="w-14 h-14 mx-auto bg-emerald-500 rounded-full flex items-center justify-center shadow-lg shadow-emerald-500/30">${SVG.check}</div>
                    <h3 class="text-lg font-bold text-white mt-3">\ud83c\udf89 合并预审完成！</h3>
                    <p class="text-xs text-gray-400 mt-1 flex items-center justify-center gap-1.5">
                        <span class="inline-block w-1.5 h-1.5 bg-emerald-500 rounded-full"></span>
                        ${entities.length} 个主体${elapsed ? ' \u00b7 耗时 ' + elapsed : ''}</p>
                </div>

                <!-- 统计网格 -->
                <div class="grid grid-cols-${elapsed ? '4' : '3'} gap-2">
                    <div class="rounded-xl border border-emerald-500/25 bg-emerald-500/[0.08] p-3 text-center"><div class="text-2xl font-bold text-emerald-300">${pass}</div><div class="text-[11px] text-gray-400 mt-0.5">通过 \ud83d\udfe2</div></div>
                    <div class="rounded-xl border border-amber-500/25 bg-amber-500/[0.08] p-3 text-center"><div class="text-2xl font-bold text-amber-300">${warn}</div><div class="text-[11px] text-gray-400 mt-0.5">警告 \ud83d\udfe1</div></div>
                    <div class="rounded-xl border border-red-500/25 bg-red-500/[0.08] p-3 text-center"><div class="text-2xl font-bold text-red-300">${fail}</div><div class="text-[11px] text-gray-400 mt-0.5">失败/跳过</div></div>
                    ${elapsed ? `<div class="rounded-xl border border-white/10 bg-white/[0.03] p-3 text-center"><div class="text-lg font-bold text-gray-200">${_esc(elapsed)}</div><div class="text-[11px] text-gray-400 mt-0.5">总耗时</div></div>` : ''}
                </div>

                <!-- 下载区 -->
                <div class="space-y-2">
                    ${outputFile ? `<button class="coa-dl-main group w-full flex items-center gap-4 p-4 bg-zinc-800/60 hover:bg-zinc-700/60 rounded-xl border border-white/10 transition-all text-left oc-file-row" style="cursor:pointer">
                        <div class="w-12 h-12 shrink-0 bg-blue-500 rounded-xl flex items-center justify-center shadow-lg shadow-blue-500/25">${SVG.file}</div>
                        <div class="flex-1 min-w-0"><p class="font-semibold text-sm text-white">${_esc(outName)}</p>
                        <p class="text-[11px] text-gray-400 mt-0.5 leading-relaxed">汇总_叶子科目 \u00b7 汇总_OC序时账 \u00b7 汇总_未审BS/IS \u00b7 上年审定 \u00b7 主体汇总</p></div>
                        <div class="w-10 h-10 shrink-0 bg-blue-600 hover:bg-blue-500 rounded-lg flex items-center justify-center transition-colors">${SVG.dl}</div>
                    </button>` : ''}

                    ${workpaper ? `<button class="coa-dl-wp group w-full flex items-center gap-4 p-4 bg-zinc-800/60 hover:bg-zinc-700/60 rounded-xl border border-indigo-500/20 transition-all text-left oc-file-row" style="cursor:pointer">
                        <div class="w-12 h-12 shrink-0 bg-indigo-500 rounded-xl flex items-center justify-center shadow-lg shadow-indigo-500/25">${SVG.file}</div>
                        <div class="flex-1 min-w-0"><p class="font-semibold text-sm text-white">${_esc(wpName)}</p>
                        <p class="text-[11px] text-gray-400 mt-0.5 leading-relaxed">总分合并财审底稿 \u00b7 审定表 \u00b7 调整分录 \u00b7 审计报告</p></div>
                        <div class="w-10 h-10 shrink-0 bg-indigo-600 hover:bg-indigo-500 rounded-lg flex items-center justify-center transition-colors">${SVG.dl}</div>
                    </button>` : ''}

                    ${entityZip ? `<button class="coa-dl-zip group w-full flex items-center gap-4 p-3 bg-zinc-800/40 hover:bg-zinc-700/40 rounded-xl border border-white/8 transition-all text-left oc-file-row" style="cursor:pointer">
                        <div class="w-10 h-10 shrink-0 bg-indigo-500/80 rounded-xl flex items-center justify-center shadow-lg">${SVG.dl}</div>
                        <div class="flex-1 min-w-0"><p class="text-sm text-gray-200 font-medium">\ud83d\udce6 各主体单独预审报告 (ZIP)</p></div>
                    </button>` : ''}
                </div>

                <!-- 底部按钮 -->
                <div class="grid grid-cols-3 gap-2">
                    <button class="coa-dl-all flex items-center justify-center gap-1.5 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-500 rounded-xl text-sm font-medium text-white transition-all" style="cursor:pointer">${SVG.dl}<span>下载全部</span></button>
                    <button class="coa-share flex items-center justify-center gap-1.5 px-4 py-2.5 bg-gradient-to-r from-violet-600 to-blue-600 hover:from-violet-500 hover:to-blue-500 rounded-xl text-sm font-bold text-white transition-all" style="cursor:pointer">
                        <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8.684 13.342C8.886 12.938 9 12.482 9 12c0-.482-.114-.938-.316-1.342m0 2.684a3 3 0 110-2.684m0 2.684l6.632 3.316m-6.632-6l6.632-3.316m0 0a3 3 0 105.367-2.684 3 3 0 00-5.367 2.684zm0 9.316a3 3 0 105.368 2.684 3 3 0 00-5.368-2.684z"/></svg>
                        <span>分享好友</span></button>
                    <button class="coa-restart flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-sm text-gray-400 hover:text-white transition-all" style="cursor:pointer">${SVG.restart}<span>新建任务</span></button>
                </div>

                <!-- 各主体详情 (折叠) -->
                <div class="rounded-xl border border-white/8 bg-white/[0.02] overflow-hidden">
                    <button class="coa-detail-toggle w-full flex items-center justify-between px-4 py-2.5 hover:bg-white/[0.02] transition-colors">
                        <span class="text-xs font-medium text-gray-300">\ud83d\udcca 各主体执行结果</span>
                        <span class="coa-detail-chev text-gray-500">${SVG.chev}</span></button>
                    <div class="coa-detail-body hidden px-3 pb-3 space-y-1">${detailRows}</div>
                </div>
            </div>
        </div>`;

        window.ChatMessages?.addMessageHTML?.(html, 'assistant');

        const card = document.getElementById(id);
        if (!card) return;

        card.querySelector('.coa-dl-main')?.addEventListener('click', () => _download(S.sessionId, outputFile));
        card.querySelector('.coa-dl-wp')?.addEventListener('click', () => _download(S.sessionId, workpaper));
        card.querySelector('.coa-dl-zip')?.addEventListener('click', () => _download(S.sessionId, entityZip));

        // 下载全部：后端打包为单个 ZIP 下载（避免浏览器阻止多文件下载）
        card.querySelector('.coa-dl-all')?.addEventListener('click', () => {
            if (!S.sessionId) return;
            const btn = card.querySelector('.coa-dl-all');
            if (btn) { btn.disabled = true; btn.querySelector('span').textContent = '打包中…'; }
            const hdrs = {}; const t = window.utils?.getToken?.(); if (t) hdrs.Authorization = `Bearer ${t}`;
            fetch(`${_backend()}${API}/${S.sessionId}/download-all`, { headers: hdrs })
                .then(r => {
                    if (!r.ok) return Promise.reject('HTTP ' + r.status);
                    const cd = r.headers.get('content-disposition') || '';
                    const m = cd.match(/filename\*?=(?:UTF-8''|"?)([^";]+)/i);
                    const fn = m ? decodeURIComponent(m[1]) : `【全部文件】${parentName}(${year}).zip`;
                    return r.blob().then(blob => ({ blob, fn }));
                })
                .then(({ blob, fn }) => {
                    const a = document.createElement('a');
                    a.href = URL.createObjectURL(blob);
                    a.download = fn;
                    a.click();
                    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
                })
                .catch(e => alert('下载失败：' + e))
                .finally(() => { if (btn) { btn.disabled = false; btn.querySelector('span').textContent = '下载全部'; } });
        });

        // 分享好友
        card.querySelector('.coa-share')?.addEventListener('click', () => {
            if (window.ChatResult?.shareResult) window.ChatResult.shareResult();
            else if (window.AuditResult?.shareResult) window.AuditResult.shareResult();
        });

        card.querySelector('.coa-detail-toggle')?.addEventListener('click', () => {
            const body = card.querySelector('.coa-detail-body');
            const chev = card.querySelector('.coa-detail-chev');
            if (!body) return;
            const h = body.classList.toggle('hidden');
            if (chev) chev.style.transform = h ? '' : 'rotate(180deg)';
        });

        card.querySelector('.coa-restart')?.addEventListener('click', () => {
            localStorage.removeItem(LS_KEY);
            CardPipeline.start('conso-audit');
        });

        // 存储结果 system 消息
        window.ChatMessages?.addMessage?.('合并预审完成', 'system', {
            type: 'conso_audit_result',
            entityCount: entities.length, pass, warn, fail,
            parentCompany: parentName, auditYear: year,
            outputFile, entityZip, phase2Workpaper: workpaper,
            elapsedSeconds: data.elapsed_seconds || 0,
            sessionId: S.sessionId,
        });
        window.ChatInput?.autoSaveSessionAfterReply?.();

        // 写入历史侧边栏
        try {
            window.HistoryCardRegistry?.bindAndSave?.({
                sessionId: S.sessionId,
                parentCompany: parentName,
                auditYear: year,
                entityCount: entities.length,
                pass, warn, fail,
                outputFile: outputFile || workpaper || '',
                elapsedSeconds: data.elapsed_seconds || 0,
                fileName: S.fileName || '',
            }, 'consolidation');
            // ⭐ 直接保存（不依赖 autoSaveSessionAfterReply 的 >=2 消息门控）
            window.ChatSidebar?.saveCurrentSession?.(
                '总分合并 · ' + (parentName || year || '')
            );
        } catch (e) {
            console.warn('[CoaCards] bindAndSave failed:', e);
        }
    }

    // ================================================================
    //  暴露 ConsoAuditCards (供 card-registry customPhases 调用)
    // ================================================================
    window.ConsoAuditCards = {
        renderUpload,
        renderConfirm,
        renderProgress,
        renderResult,
    };

    // ── 向后兼容 + 历史恢复 ──
    window.ConsolidationAuditModule = {
        showTaskCard() { CardPipeline.start('conso-audit'); },
        showWorkspace() { CardPipeline.start('conso-audit'); },
        reset() { },
        _showUploadCardReadOnly(meta) {
            const info = [meta.entityCount > 0 && meta.entityCount + ' 个主体', meta.parentCompany, meta.auditYear && meta.auditYear + '年'].filter(Boolean).join(' \u00b7 ');
            const html = `<div class="space-y-0 rounded-2xl border border-indigo-400/20 bg-gradient-to-br from-[#1a1f2e]/95 to-[#12161f]/95 backdrop-blur-xl overflow-hidden oc-upload-card" style="${W}">
                <div class="px-6 py-4 border-b border-indigo-400/10 bg-gradient-to-r from-indigo-500/10 via-blue-500/10 to-indigo-500/10">
                    <div class="flex items-center gap-3"><span class="text-2xl">\ud83c\udfe2</span>
                    <div><h3 class="text-base font-semibold text-indigo-200">编制总分合并财审底稿</h3></div>
                    <div class="ml-auto flex items-center gap-2">${info ? '<span class="text-xs text-gray-500">' + _esc(info) + '</span>' : ''}
                    <span class="px-2.5 py-0.5 rounded-full text-xs font-medium border bg-green-500/20 text-green-300 border-green-500/30 oc-badge-green">已完成</span></div></div></div>
                <div class="p-5"><div class="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white/5 text-sm">
                    <span class="text-indigo-400">\ud83d\udce6</span><span class="flex-1 text-gray-300 truncate">${_esc(meta.fileName || 'consolidation.zip')}</span>
                </div></div></div>`;
            window.ChatMessages?.addMessageHTML?.(html, 'assistant');
        },
        _showResultCardReadOnly(meta) {
            const elapsed = meta.elapsedSeconds ? _fmtEl(meta.elapsedSeconds) : '';
            const outName = meta.outputFile ? String(meta.outputFile).split(/[\\/]/).pop() : '合并预审检查报告.xlsx';
            const sid = meta.sessionId;
            const html = `<div class="space-y-0 rounded-2xl border border-indigo-400/20 bg-gradient-to-br from-[#1a1f2e]/95 to-[#12161f]/95 backdrop-blur-xl overflow-hidden oc-upload-card" style="${W}">
                <div class="px-6 py-4 border-b border-indigo-400/10 bg-gradient-to-r from-indigo-500/10 via-blue-500/10 to-indigo-500/10">
                    <div class="flex items-center gap-3"><span class="text-2xl">\ud83c\udfe2</span>
                    <div><h3 class="text-base font-semibold text-indigo-200">编制总分合并财审底稿</h3></div>
                    <span class="ml-auto px-2.5 py-0.5 rounded-full text-xs font-medium border bg-green-500/20 text-green-300 border-green-500/30 oc-badge-green">已完成 \u2705</span></div></div>
                <div class="p-5 space-y-4">
                    <div class="text-center py-2">
                        <div class="w-14 h-14 mx-auto bg-emerald-500 rounded-full flex items-center justify-center shadow-lg shadow-emerald-500/30">${SVG.check}</div>
                        <h3 class="text-lg font-bold text-white mt-3">\ud83c\udf89 合并预审完成！</h3>
                        <p class="text-xs text-gray-400 mt-1">${meta.entityCount || 0} 个主体${elapsed ? ' \u00b7 耗时 ' + elapsed : ''}</p></div>
                    <div class="grid grid-cols-3 gap-2">
                        <div class="rounded-xl border border-emerald-500/25 bg-emerald-500/[0.08] p-3 text-center"><div class="text-2xl font-bold text-emerald-300">${meta.pass || 0}</div><div class="text-[11px] text-gray-400 mt-0.5">通过</div></div>
                        <div class="rounded-xl border border-amber-500/25 bg-amber-500/[0.08] p-3 text-center"><div class="text-2xl font-bold text-amber-300">${meta.warn || 0}</div><div class="text-[11px] text-gray-400 mt-0.5">警告</div></div>
                        <div class="rounded-xl border border-red-500/25 bg-red-500/[0.08] p-3 text-center"><div class="text-2xl font-bold text-red-300">${meta.fail || 0}</div><div class="text-[11px] text-gray-400 mt-0.5">失败</div></div></div>
                    ${meta.outputFile ? `<div class="flex items-center gap-3 p-3 rounded-xl border border-white/10 bg-zinc-800/60 cursor-pointer oc-file-row" onclick="ConsolidationAuditModule._downloadFromHistory('${_esc(sid)}','${_esc(String(meta.outputFile).split(/[\\/]/).pop())}')">
                        <div class="w-10 h-10 shrink-0 bg-blue-500 rounded-xl flex items-center justify-center">${SVG.file}</div>
                        <div class="flex-1 min-w-0"><p class="text-sm text-white font-medium truncate">${_esc(outName)}</p></div>
                        <div class="w-10 h-10 shrink-0 bg-blue-600 rounded-lg flex items-center justify-center">${SVG.dl}</div></div>` : ''}
                </div></div>`;
            window.ChatMessages?.addMessageHTML?.(html, 'assistant');
        },
        _downloadFromHistory(sid, fn) { _download(sid, fn); },
    };

    console.log('[CoaCards] v4.0 loaded — 4 custom phases for conso-audit');
})();
