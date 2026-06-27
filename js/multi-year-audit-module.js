/**
 * multi-year-audit-module.js
 * ─────────────────────────────────────────────────────────
 * 三年财审底稿 — Chat 卡片模块 v2.0
 *
 * 流程:
 *   药丸入口 → 上传卡片 → POST /api/upload-and-unpack
 *   → POST /api/multi-year-audit/analyze （年度归组+公司识别）
 *   → 三年任务确认卡（复用 AuditConfirm 风格）
 *   → 用户确认 → POST /api/multi-year-audit/start
 *   → ChatProgress 进度卡 → GET /api/status/{taskId} 轮询
 *   → ChatResult / 自定义结果卡
 *
 * 版本: 2.0  日期: 2026-03-28
 */
(function (global) {
    'use strict';

    // ── 常量 ──────────────────────────────────────────────────
    const CARD_W = 'width:660px;max-width:min(660px,92vw)';

    // ── SVG 图标 ─────────────────────────────────────────────
    const SVG = {
        cloud: '<svg class="w-6 h-6 text-emerald-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12"/></svg>',
    };

    // ── 状态 ──────────────────────────────────────────────────
    const state = {
        taskId: null,
        stage: 'upload',      // upload → confirm → running → done / error
        files: [],
        analyzeResult: null,  // analyze API 返回的年度分析结果
    };

    // ── 文件类型定义（5 类）─────────────────
    const FILE_TYPES = [
        { key: 'balance', label: '科目余额表', icon: '📊', required: true },
        { key: 'journal', label: '序时账', icon: '📝', required: true },
        { key: 'statement_bs', label: '资产负债表', icon: '📋', required: true },
        { key: 'statement_is', label: '利润表', icon: '📈', required: true },
        { key: 'vat_return', label: '增值税及附加税费申报表', icon: '🧾', required: false },
    ];

    // ── 工具函数 ──────────────────────────────────────────────
    function _backend() { return window.ChatInput?.backendUrl || ''; }
    function _esc(v) {
        return String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;')
            .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }
    function _authHeaders() {
        const h = { Accept: 'application/json' };
        const t = window.utils?.getToken?.();
        if (t) h.Authorization = `Bearer ${t}`;
        return h;
    }
    function _jsonHeaders() {
        const h = _authHeaders();
        h['Content-Type'] = 'application/json';
        return h;
    }

    /** 生成年份 <option> 列表 */
    function _yearOptions(selected, min, max) {
        let html = '';
        for (let y = min; y <= max; y++) {
            html += `<option value="${y}" ${y === selected ? 'selected' : ''}>${y}年</option>`;
        }
        return html;
    }

    // ═══════════════════════════════════════════════════
    // showTaskCard — 入口（上传卡 + 说明）
    // ═══════════════════════════════════════════════════

    function showTaskCard() {
        // ⭐ 清理上一个任务的全局状态（防止文件/任务串漏）
        window.ChatInput?.prepareForNewTask?.('multi_year_audit');
        state.files = [];
        state.taskId = null;
        state.stage = 'upload';
        state.analyzeResult = null;

        // 切换到聊天模式
        window.ChatInput?.showChatMode?.();
        window.ChatMessages?.addMessage?.('📅 帮我编制三年财审底稿', 'user');

        const html = `
        <div id="mya-card" style="${CARD_W}"
             class="mx-auto rounded-2xl bg-gradient-to-br from-[#1a1f2e]/95 to-[#12161f]/95 oc-upload-card
                    backdrop-blur-xl border border-amber-400/20 shadow-2xl overflow-hidden">
            <!-- 标题 -->
            <div class="px-6 py-4 border-b border-amber-400/10
                        bg-gradient-to-r from-amber-500/10 via-violet-500/10 to-amber-500/10">
                <div class="flex items-center gap-3">
                    <span class="text-2xl">📅</span>
                    <div>
                        <h3 class="text-base font-semibold text-amber-200">编制三年财审底稿</h3>
                        <p class="text-xs text-gray-400 mt-0.5">
                            上传3年科目余额表 + 序时账 + 财务报表，一键生成三年底稿
                        </p>
                    </div>
                    <span class="ml-auto px-2 py-0.5 rounded-full bg-amber-500/20
                                text-[10px] text-amber-400 border border-amber-500/30 oc-badge-amber">
                        ⭐ 旗舰版
                    </span>
                </div>
            </div>

            <!-- 卡片主体 -->
            <div id="mya-body" class="p-5">
                ${_uploadSection()}
            </div>
        </div>`;

        window.ChatMessages?.addMessageHTML?.(html, 'assistant');
    }

    // ═══════════════════════════════════════════════════
    // 上传区
    // ═══════════════════════════════════════════════════

    function _uploadSection() {
        return `
        <div class="space-y-4">
            <!-- 资料准备说明 -->
            <div class="text-xs text-gray-300 space-y-2 leading-relaxed">
                <p class="text-white font-medium text-sm">📋 所需文件（每年一套）：</p>
                <div class="space-y-1.5 ml-1">
                    <div class="flex items-start gap-2">
                        <span class="flex-shrink-0 px-1.5 py-0.5 rounded text-xs font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 oc-badge-emerald">必须</span>
                        <span><span class="text-emerald-400 font-medium">科目余额表</span> + <span class="text-emerald-400 font-medium">序时账/明细账</span> + <span class="text-emerald-400 font-medium">资产负债表</span> + <span class="text-emerald-400 font-medium">利润表</span></span>
                    </div>
                    <div class="flex items-start gap-2">
                        <span class="flex-shrink-0 px-1.5 py-0.5 rounded text-xs font-bold bg-sky-500/20 text-sky-300 border border-sky-500/30 oc-badge-sky">建议</span>
                        <span>现金流量表、<span class="text-amber-300">增值税及附加税费申报表</span>（用于现金流量表编制）、首年上年审计报告（如有）</span>
                    </div>
                </div>
            </div>

            <!-- 资料清单（默认折叠） -->
            <div class="mya-checklist-wrapper">
                <button class="mya-checklist-toggle flex items-center gap-1.5 text-xs text-gray-400 hover:text-amber-300 transition-colors"
                        onclick="MultiYearAuditModule._toggleChecklist(this)" style="background:none;border:none;cursor:pointer;padding:0">
                    <svg class="w-3.5 h-3.5 transition-transform mya-chevron" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7"/></svg>
                    <span>📎 查看资料清单</span>
                </button>
                <div class="mya-checklist hidden mt-2 p-3 rounded-xl bg-white/5 border border-white/10 text-xs text-gray-300 space-y-2">
                    <!-- 方式一 -->
                    <div>
                        <p class="text-amber-300 font-medium mb-1">📂 方式一：文件名带年份标识（推荐）</p>
                        <div class="pl-3 space-y-0.5 text-gray-400">
                            <p>将所有文件放在同一目录，每个文件名包含年份即可自动分组：</p>
                            <div class="mt-1 p-2 rounded-lg bg-black/20 font-mono text-[11px] text-gray-300 space-y-0.5">
                                <p>📄 2022年科目余额表.xlsx</p>
                                <p>📄 2023年科目余额表.xlsx</p>
                                <p>📄 2024年科目余额表.xlsx</p>
                                <p>📄 2022年序时账.xlsx</p>
                                <p>📄 2022-2024年利润表.xlsx</p>
                                <p class="text-gray-500">…支持 2022年、(2022)、_2022 等格式</p>
                            </div>
                        </div>
                    </div>
                    <!-- 方式二 -->
                    <div class="pt-2 border-t border-white/10">
                        <p class="text-amber-300 font-medium mb-1">📁 方式二：按年份建文件夹</p>
                        <div class="pl-3 space-y-0.5 text-gray-400">
                            <p>在一级文件夹名称中包含年份，系统按文件夹名识别年度：</p>
                            <div class="mt-1 p-2 rounded-lg bg-black/20 font-mono text-[11px] text-gray-300 space-y-0.5">
                                <p>📁 2022年/</p>
                                <p>&nbsp;&nbsp;📄 科目余额表.xlsx</p>
                                <p>&nbsp;&nbsp;📄 序时账.xlsx</p>
                                <p>📁 2023年/ ...</p>
                                <p>📁 2024年/ ...</p>
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            <!-- 拖拽上传区 -->
            <div id="mya-dropzone"
                 class="border-2 border-dashed border-gray-600/50 rounded-xl p-6 text-center
                        hover:border-amber-400/40 transition-colors cursor-pointer"
                 ondrop="MultiYearAuditModule._onDrop(event)"
                 ondragover="event.preventDefault(); this.classList.add('border-amber-400/40')"
                 ondragleave="this.classList.remove('border-amber-400/40')"
                 onclick="document.getElementById('mya-file-input').click()">
                ${SVG.cloud}
                <p class="text-sm text-gray-400 mt-2">拖拽文件到此处，或 <span class="text-amber-400">点击选择</span></p>
                <p class="text-[10px] text-gray-600 mt-1">支持 ZIP / Excel / PDF，最多 500MB</p>
                <input id="mya-file-input" type="file" multiple accept=".xlsx,.xls,.pdf,.zip,.rar,.7z"
                       class="hidden" onchange="MultiYearAuditModule._onFileSelect(event)">
            </div>

            <!-- 已选文件列表 -->
            <div id="mya-file-list" class="space-y-1 text-xs max-h-32 overflow-y-auto"></div>

            <!-- 上传进度条（默认隐藏） -->
            <div id="mya-upload-progress" class="hidden">
                <div class="w-full bg-gray-700/50 rounded-full h-1.5 overflow-hidden">
                    <div id="mya-progress-bar"
                         class="h-1.5 rounded-full transition-all duration-300
                                bg-gradient-to-r from-amber-500 to-violet-500"
                         style="width:0%"></div>
                </div>
                <div class="flex items-center justify-between mt-1.5">
                    <p id="mya-progress-text" class="text-xs text-gray-400">上传中...</p>
                    <div class="flex items-center gap-2">
                        <span id="mya-elapsed-timer" class="text-xs text-gray-500 font-mono" style="font-variant-numeric:tabular-nums">00:00</span>
                        <p id="mya-progress-pct" class="text-xs text-amber-400/80 font-mono">0%</p>
                    </div>
                </div>
            </div>

            <!-- 启动按钮 -->
            <button id="mya-start-btn"
                    class="w-full py-2.5 rounded-xl font-medium text-sm transition-all
                           bg-gradient-to-r from-amber-500 to-violet-500 text-white
                           hover:from-amber-400 hover:to-violet-400
                           disabled:opacity-40 disabled:cursor-not-allowed"
                    onclick="MultiYearAuditModule._uploadAndAnalyze()"
                    disabled>
                📤 上传并识别文件
            </button>
        </div>`;
    }

    // ═══════════════════════════════════════════════════
    // 文件处理
    // ═══════════════════════════════════════════════════

    function _onDrop(e) {
        e.preventDefault();
        e.currentTarget.classList.remove('border-amber-400/40');
        _addFiles(Array.from(e.dataTransfer.files));
    }

    function _onFileSelect(e) {
        _addFiles(Array.from(e.target.files));
        e.target.value = '';
    }

    function _addFiles(files) {
        state.files.push(...files);
        _renderFileList();
        const btn = document.getElementById('mya-start-btn');
        if (btn) btn.disabled = state.files.length === 0;
    }

    function _renderFileList() {
        const el = document.getElementById('mya-file-list');
        if (!el) return;
        if (state.files.length === 0) { el.innerHTML = ''; return; }
        el.innerHTML = state.files.map((f, i) => `
            <div class="flex items-center justify-between px-3 py-1.5 rounded-lg
                        bg-gray-800/30 border border-gray-700/30">
                <span class="text-gray-300 truncate max-w-[80%]">📄 ${_esc(f.name)}</span>
                <button class="text-red-400/60 hover:text-red-400 text-xs"
                        onclick="MultiYearAuditModule._removeFile(${i})">✕</button>
            </div>
        `).join('');
    }

    function _removeFile(idx) {
        state.files.splice(idx, 1);
        _renderFileList();
        const btn = document.getElementById('mya-start-btn');
        if (btn) btn.disabled = state.files.length === 0;
    }

    // ═══════════════════════════════════════════════════
    // 上传 → 分析 → 显示确认卡
    // ═══════════════════════════════════════════════════

    async function _uploadAndAnalyze() {
        const btn = document.getElementById('mya-start-btn');
        if (btn) { btn.disabled = true; btn.textContent = '⏳ 上传文件中...'; }

        // 显示进度条
        const progressEl = document.getElementById('mya-upload-progress');
        const progressBar = document.getElementById('mya-progress-bar');
        const progressText = document.getElementById('mya-progress-text');
        const progressPct = document.getElementById('mya-progress-pct');
        const elapsedEl = document.getElementById('mya-elapsed-timer');
        if (progressEl) progressEl.classList.remove('hidden');

        // 禁用拖拽区
        const dropzone = document.getElementById('mya-dropzone');
        if (dropzone) { dropzone.style.pointerEvents = 'none'; dropzone.style.opacity = '0.4'; }

        // ⭐ 读秒计时器（每 30ms 更新，格式 MM:SS.cc）
        const _startTime = performance.now();
        const elapsedTimer = setInterval(() => {
            const ms = performance.now() - _startTime;
            const totalSec = Math.floor(ms / 1000);
            const min = String(Math.floor(totalSec / 60)).padStart(2, '0');
            const sec = String(totalSec % 60).padStart(2, '0');
            const cs = String(Math.floor((ms % 1000) / 10)).padStart(2, '0');
            if (elapsedEl) elapsedEl.textContent = `${min}:${sec}.${cs}`;
        }, 30);

        // 模拟进度动画（上传阶段 0→60%，分析阶段 60→88%）
        let pct = 0;
        const uploadTimer = setInterval(() => {
            pct = Math.min(pct + Math.random() * 6 + 1.5, 60);
            if (progressBar) progressBar.style.width = pct + '%';
            if (progressPct) progressPct.textContent = Math.round(pct) + '%';
        }, 350);

        try {
            // Step 1: 上传
            const taskId = await _uploadFiles();
            state.taskId = taskId;

            // 上传完成 → 进度跳到 65%，切换到分析阶段
            clearInterval(uploadTimer);
            pct = 65;
            if (progressBar) progressBar.style.width = '65%';
            if (progressPct) progressPct.textContent = '65%';
            if (progressText) progressText.textContent = '🔍 识别年度归组中...';
            if (btn) btn.textContent = '🔍 识别年度归组中...';

            const analyzeTimer = setInterval(() => {
                pct = Math.min(pct + Math.random() * 4 + 1, 88);
                if (progressBar) progressBar.style.width = pct + '%';
                if (progressPct) progressPct.textContent = Math.round(pct) + '%';
            }, 500);

            // Step 2: 分析
            const resp = await fetch(`${_backend()}/api/multi-year-audit/analyze`, {
                method: 'POST',
                headers: _jsonHeaders(),
                body: JSON.stringify({ task_id: taskId }),
            });

            clearInterval(analyzeTimer);
            clearInterval(elapsedTimer);

            if (!resp.ok) {
                const err = await resp.json().catch(() => ({}));
                throw new Error(err.detail || `分析失败 (${resp.status})`);
            }

            // 完成 → 100%，冻结计时器显示最终耗时
            if (progressBar) progressBar.style.width = '100%';
            if (progressPct) progressPct.textContent = '100%';
            if (progressText) progressText.textContent = '✅ 文件已上传并识别';

            const analyzeData = await resp.json();
            state.analyzeResult = analyzeData;

            // Step 3: 显示确认卡
            _showConfirmCard(analyzeData);

        } catch (err) {
            clearInterval(uploadTimer);
            clearInterval(elapsedTimer);
            console.error('[MYA] 上传/分析失败:', err);
            if (progressBar) { progressBar.style.width = '100%'; progressBar.classList.add('!bg-red-500'); }
            if (progressText) progressText.textContent = '❌ 上传失败';
            if (progressPct) progressPct.textContent = '';
            _showError(err.message);
        }
    }

    async function _uploadFiles() {
        const form = new FormData();
        for (const f of state.files) form.append('files', f);

        const resp = await fetch(`${_backend()}/api/upload-and-unpack`, {
            method: 'POST',
            headers: _authHeaders(),
            body: form,
        });

        if (!resp.ok) throw new Error('文件上传失败');
        const data = await resp.json();

        // 设置 pipelineType
        const _s = window.ChatState?.state || window.ChatPage?.state;
        if (_s) {
            _s.pipelineType = 'multi_year_audit';
            _s.taskId = data.task_id;
        }
        return data.task_id;
    }

    // ═══════════════════════════════════════════════════
    // 任务确认卡（核心 UI）— 独立卡片，通过 addMessageHTML 插入
    // ═══════════════════════════════════════════════════

    function _showConfirmCard(data) {
        state.stage = 'confirm';

        // ── Step 1: 灰化上传卡 ──
        const uploadCard = document.getElementById('mya-card');
        if (uploadCard) {
            uploadCard.style.opacity = '0.5';
            uploadCard.style.pointerEvents = 'none';
        }
        const uploadBtn = document.getElementById('mya-start-btn');
        if (uploadBtn) {
            uploadBtn.disabled = true;
            uploadBtn.textContent = '✅ 文件已上传并识别';
        }

        // ── Step 2: 构建确认卡 ──
        const years = data.audit_years || [];
        const summary = data.years_summary || {};
        const companyName = data.company_name || '';
        const planWarning = data.plan_warning || '';
        const yearsDetected = data.years_detected || [];

        const startYear = years[0] || new Date().getFullYear() - 2;
        const endYear = years[years.length - 1] || new Date().getFullYear();
        const minOpt = startYear - 3;
        const maxOpt = endYear + 2;

        const loadSettings = window.ChatState?.loadUserSettings || window.ChatPage?.loadUserSettings;
        const settings = loadSettings?.call(window.ChatState || window.ChatPage) || {};

        const html = `
        <div id="mya-confirm-card" style="${CARD_W}"
             class="mx-auto rounded-2xl bg-gradient-to-br from-[#1a1f2e]/95 to-[#12161f]/95 oc-upload-card
                    backdrop-blur-xl border border-amber-400/20 shadow-2xl overflow-hidden">
            <!-- 标题 -->
            <div class="px-6 py-4 border-b border-amber-400/10
                        bg-gradient-to-r from-amber-500/10 via-violet-500/10 to-amber-500/10">
                <div class="flex items-center justify-between">
                    <div class="flex items-center gap-2">
                        <span class="text-xl">📅</span>
                        <span class="font-semibold text-lg text-amber-200">三年财审任务确认</span>
                    </div>
                    <div class="flex items-center gap-2 text-sm">
                        <span class="text-gray-400">识别到</span>
                        <span id="mya-year-count" class="px-2 py-0.5 rounded-full text-xs font-medium
                                     ${years.length >= 2 ? 'bg-green-500/30 text-green-300' : 'bg-yellow-500/30 text-yellow-300'}">
                            ${years.length} 个年度
                        </span>
                    </div>
                </div>
            </div>

            <!-- 主体 -->
            <div class="p-5 space-y-4">
                ${planWarning ? `
                <div class="px-3 py-2.5 rounded-lg border border-yellow-500/40 bg-yellow-500/10 text-yellow-200 text-sm flex items-start gap-2">
                    <span class="shrink-0">⚠️</span>
                    <div>
                        <div class="font-medium">${_esc(planWarning)}</div>
                        <div class="text-xs text-yellow-300/80 mt-0.5">
                            已识别年份：${yearsDetected.length ? yearsDetected.join('、') : '无'}。请补充至少 3 个年度的科目余额表/序时账/财务报表再继续。
                        </div>
                    </div>
                </div>
                ` : ''}
                <!-- 每年文件识别状态 -->
                <div id="mya-year-tabs-container">
                    ${_renderYearFileTabs(years, summary)}
                </div>

                <!-- 表单区 -->
                <div class="space-y-3 pt-1">
                    <div class="relative">
                        <label class="text-sm text-gray-400 mb-1.5 block">公司名称 <span class="text-red-400">*</span></label>
                        <input type="text" id="mya-company-name" value="${_esc(companyName)}"
                               placeholder="请输入公司全称"
                               class="w-full px-4 py-2.5 bg-white/10 text-white border border-white/20 rounded-lg
                                      placeholder-gray-500 focus:outline-none focus:border-accent-purple transition-all">
                        ${companyName ? '<div class="absolute right-3 top-9 text-xs text-green-400">✓ 智能识别</div>' : ''}
                    </div>
                    <div class="grid grid-cols-2 gap-3">
                        <div>
                            <label class="text-sm text-gray-400 mb-1.5 block">审计期间</label>
                            <div class="flex items-center gap-2">
                                <select id="mya-year-start" onchange="MultiYearAuditModule._onAuditYearChange()"
                                        class="flex-1 px-3 py-2 bg-zinc-800 border border-white/20 rounded-lg text-sm text-white oc-card-input
                                               focus:outline-none focus:border-accent-purple transition-all cursor-pointer">
                                    ${_yearOptions(startYear, minOpt, maxOpt)}
                                </select>
                                <span class="text-gray-400 text-sm">~</span>
                                <select id="mya-year-end" onchange="MultiYearAuditModule._onAuditYearChange()"
                                        class="flex-1 px-3 py-2 bg-zinc-800 border border-white/20 rounded-lg text-sm text-white oc-card-input
                                               focus:outline-none focus:border-accent-purple transition-all cursor-pointer">
                                    ${_yearOptions(endYear, minOpt, maxOpt)}
                                </select>
                            </div>
                        </div>
                        <div>
                            <label class="text-sm text-gray-400 mb-1.5 block">报告类型</label>
                            <select id="mya-report-type"
                                    class="w-full px-3 py-2 bg-zinc-800 border border-white/20 rounded-lg text-sm text-white oc-card-input
                                           focus:outline-none focus:border-accent-purple transition-all cursor-pointer">
                                <option value="标准无保留意见">标准无保留意见</option>
                                <option value="带强调事项段无保留意见">带强调事项段</option>
                                <option value="保留意见">保留意见</option>
                            </select>
                        </div>
                    </div>
                    <div>
                        <label class="text-sm text-gray-400 mb-1.5 block">会计师事务所名称</label>
                        ${_renderFirmInput(settings)}
                    </div>
                </div>

                <!-- 启动按钮 -->
                <button id="mya-confirm-btn"
                        onclick="MultiYearAuditModule._confirmAndStart()"
                        class="w-full px-4 py-3.5 bg-gradient-to-r from-accent-purple to-accent-blue
                               shadow-accent-purple/20 rounded-xl text-white font-semibold
                               hover:opacity-90 transition-all flex items-center justify-center gap-2 shadow-lg">
                    <span>🚀</span>
                    <span>启动 OpenCPAi 引擎生成三年审计底稿</span>
                </button>
            </div>
        </div>`;

        // ── Step 3: 作为独立消息卡片插入 ──
        window.ChatMessages?.addMessageHTML?.(html, 'assistant');
    }

    /**
     * 渲染每年文件识别 Tab 面板
     */
    function _renderYearFileTabs(years, summary) {
        if (!years.length) return '<p class="text-sm text-red-400">⚠️ 未识别到任何年度文件</p>';

        // 生成 tab 按钮
        const tabs = years.map((yr, i) => {
            const s = summary[yr] || {};
            const total = FILE_TYPES.reduce((n, ft) => n + (s[ft.key] > 0 ? 1 : 0), 0);
            const reqCount = FILE_TYPES.filter(ft => ft.required).length;
            const reqMet = FILE_TYPES.filter(ft => ft.required && s[ft.key] > 0).length;
            const allReq = reqMet === reqCount;
            return `<button class="mya-tab-btn px-3 py-1.5 rounded-lg text-xs font-medium transition-all
                            ${i === 0 ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30 oc-badge-amber'
                    : 'bg-white/5 text-gray-400 border border-white/10 hover:bg-white/10'}"
                           onclick="MultiYearAuditModule._switchYearTab(${yr})" data-year="${yr}">
                        ${yr}年
                        <span class="ml-1 ${allReq ? 'text-green-400' : 'text-amber-400'}">${total}/${FILE_TYPES.length}</span>
                    </button>`;
        }).join('');

        // 生成每年的文件 chips（默认只显示第一年）
        const panels = years.map((yr, i) => {
            const s = summary[yr] || {};
            // 序时账: journal + detail_ledger 合并计数
            const chipHas = (ft) => {
                if (ft.key === 'journal') return (s['journal'] > 0 || s['detail_ledger'] > 0);
                return s[ft.key] > 0;
            };
            return `<div class="mya-year-panel ${i === 0 ? '' : 'hidden'}" data-year-panel="${yr}">
                <div class="grid grid-cols-5 gap-2">
                    ${FILE_TYPES.map(ft => _renderFileChip(ft, chipHas(ft))).join('')}
                </div>
            </div>`;
        }).join('');

        return `
            <div class="space-y-3">
                <div class="flex gap-2 flex-wrap">${tabs}</div>
                ${panels}
            </div>`;
    }

    function _renderFileChip(ft, hasFile) {
        if (hasFile) {
            return `<div class="rounded-lg p-2 text-center bg-green-500/20 border border-green-500/30">
                <div class="text-lg mb-0.5">${ft.icon}</div>
                <div class="text-xs text-green-300 font-medium">${ft.label}</div>
            </div>`;
        }
        const isReq = ft.required;
        return `<div class="rounded-lg p-2 text-center ${isReq ? 'bg-amber-500/8 border border-amber-500/20' : 'bg-white/5 border border-white/10'}">
            <div class="text-lg mb-0.5 opacity-40">${ft.icon}</div>
            <div class="text-xs ${isReq ? 'text-amber-400/70' : 'text-gray-500'}">${ft.label}</div>
            ${isReq ? '<div class="text-[10px] text-amber-500/50">必填</div>' : ''}
        </div>`;
    }

    function _switchYearTab(year) {
        const ACTIVE = ['bg-amber-500/20', 'text-amber-300', 'border-amber-500/30'];
        const INACTIVE = ['bg-white/5', 'text-gray-400', 'border-white/10', 'hover:bg-white/10'];

        document.querySelectorAll('.mya-tab-btn').forEach(btn => {
            const isTarget = parseInt(btn.dataset.year) === year;
            // 先移除两组样式，再添加目标样式
            [...ACTIVE, ...INACTIVE].forEach(c => btn.classList.remove(c));
            (isTarget ? ACTIVE : INACTIVE).forEach(c => btn.classList.add(c));
        });
        // 切换 panel
        document.querySelectorAll('.mya-year-panel').forEach(p => {
            p.classList.toggle('hidden', parseInt(p.dataset.yearPanel) !== year);
        });
    }

    function _renderFirmInput(settings) {
        const firms = settings.firms || [];
        const currentFirm = settings.firmName || '';
        if (firms.length <= 1) {
            return `<input type="text" id="mya-firm-name" value="${_esc(currentFirm)}"
                       placeholder="事务所全称（可在设置中保存多个事务所）"
                       class="w-full px-4 py-2.5 bg-white/10 text-white border border-white/20 rounded-lg
                              placeholder-gray-500 focus:outline-none focus:border-accent-purple transition-all">`;
        }
        const options = firms.map(f =>
            `<option value="${_esc(f.name)}" ${f.name === currentFirm ? 'selected' : ''}>${_esc(f.name)}${f.isDefault ? ' ⭐' : ''}</option>`
        ).join('');
        return `<div class="relative">
            <select id="mya-firm-select" onchange="MultiYearAuditModule._onFirmSelectChange(this)"
                    class="w-full px-4 py-2.5 bg-zinc-800 border border-white/20 rounded-lg text-sm text-white oc-card-input
                           focus:outline-none focus:border-accent-purple transition-all cursor-pointer">
                ${options}
                <option value="__custom__">✏️ 手动输入其他事务所</option>
            </select>
            <input type="hidden" id="mya-firm-name" value="${_esc(currentFirm)}">
            <input type="text" id="mya-firm-custom" placeholder="请输入事务所全称"
                   class="hidden w-full mt-2 px-4 py-2.5 bg-white/10 text-white border border-white/20 rounded-lg
                          placeholder-gray-500 focus:outline-none focus:border-accent-purple transition-all">
        </div>`;
    }

    function _onFirmSelectChange(sel) {
        const custom = document.getElementById('mya-firm-custom');
        const hidden = document.getElementById('mya-firm-name');
        if (sel.value === '__custom__') {
            if (custom) { custom.classList.remove('hidden'); custom.focus(); custom.oninput = () => { if (hidden) hidden.value = custom.value; }; }
            if (hidden) hidden.value = '';
        } else {
            if (custom) { custom.classList.add('hidden'); custom.value = ''; }
            if (hidden) hidden.value = sel.value;
        }
    }

    /**
     * 审计期间下拉框联动：重新生成年度 Tab 面板 + 更新年度徽标
     */
    function _onAuditYearChange() {
        const startY = parseInt(document.getElementById('mya-year-start')?.value);
        const endY = parseInt(document.getElementById('mya-year-end')?.value);
        if (!startY || !endY || startY > endY) return;

        const years = [];
        for (let y = startY; y <= endY; y++) years.push(y);

        // 更新年度徽标
        const badge = document.getElementById('mya-year-count');
        if (badge) {
            badge.textContent = `${years.length} 个年度`;
            badge.className = badge.className
                .replace(/bg-\w+-500\/30 text-\w+-300/g, '')
                + (years.length >= 2 ? ' bg-green-500/30 text-green-300' : ' bg-yellow-500/30 text-yellow-300');
        }

        // 重新渲染年度文件 Tab 面板
        const container = document.getElementById('mya-year-tabs-container');
        if (container) {
            const summary = state.analyzeResult?.years_summary || {};
            container.innerHTML = _renderYearFileTabs(years, summary);
        }
    }

    // ═══════════════════════════════════════════════════
    // 确认并启动
    // ═══════════════════════════════════════════════════

    async function _confirmAndStart() {
        const companyName = document.getElementById('mya-company-name')?.value?.trim() || '';
        if (!companyName) {
            alert('请输入公司名称');
            document.getElementById('mya-company-name')?.focus();
            return;
        }

        const firmName = document.getElementById('mya-firm-name')?.value?.trim() || '';
        const reportType = document.getElementById('mya-report-type')?.value || '标准无保留意见';

        // 从年份下拉框读取审计年度
        const startY = parseInt(document.getElementById('mya-year-start')?.value);
        const endY = parseInt(document.getElementById('mya-year-end')?.value);
        const auditYears = [];
        if (startY && endY) {
            for (let y = startY; y <= endY; y++) auditYears.push(y);
        }

        const btn = document.getElementById('mya-confirm-btn');
        if (btn) {
            btn.disabled = true;
            btn.style.opacity = '0.6';
            btn.innerHTML = '<span class="inline-block animate-spin mr-2">⏳</span><span>正在启动引擎...</span>';
        }

        // 灰化整个确认卡
        setTimeout(() => {
            if (btn && btn.disabled) {
                btn.innerHTML = '<span class="mr-2">✅</span><span>引擎已启动，请查看进度</span>';
                btn.style.background = 'rgba(34,197,94,0.15)';
                const card = document.getElementById('mya-confirm-card');
                if (card) {
                    card.style.opacity = '0.7';
                    card.querySelectorAll('input, select').forEach(el => {
                        el.readOnly = true; el.disabled = true; el.style.opacity = '0.6';
                    });
                }
            }
        }, 1200);

        // 保存到 state
        const pageState = window.ChatState?.state || window.ChatPage?.state;
        if (pageState) {
            pageState.companyName = companyName;
            pageState.firmName = firmName;
            pageState.reportType = reportType;
            pageState.pipelineType = 'multi_year_audit';
        }

        // 保存用户设置
        const loadSettings = window.ChatState?.loadUserSettings || window.ChatPage?.loadUserSettings;
        const saveSettings = window.ChatState?.saveUserSettings || window.ChatPage?.saveUserSettings;
        if (loadSettings && saveSettings) {
            const s = loadSettings.call(window.ChatState || window.ChatPage);
            saveSettings.call(window.ChatState || window.ChatPage, { ...s, firmName, reportType });
            if (firmName) {
                const firmList = s.firms || [];
                if (!firmList.some(f => f.name === firmName)) {
                    s.firms = [...firmList, { id: 'firm_' + Date.now(), name: firmName, isDefault: firmList.length === 0 }];
                    saveSettings.call(window.ChatState || window.ChatPage, s);
                }
            }
        }

        // 保存侧边栏标题
        if (companyName && window.ChatSidebar?.saveCurrentSession) {
            window.ChatSidebar.saveCurrentSession(companyName);
        }

        // 用户消息
        const yearRange = auditYears.length >= 2 ? `${auditYears[0]}~${auditYears[auditYears.length - 1]}` : (auditYears[0] || '');
        window.ChatMessages?.addMessage?.(`🚀 启动引擎：${companyName}（${yearRange}年三年财审）`, 'user');

        try {
            // 显示 ChatProgress 进度卡
            if (window.ChatProgress?.show) {
                window.ChatProgress.show('multi_year_audit');
                window.ChatProgress.syncCompanyName?.();
                window.ChatProgress.addLogLine?.('🚀 启动三年财审引擎...', 'info');
            }

            // 调用 start API
            const resp = await fetch(`${_backend()}/api/multi-year-audit/start`, {
                method: 'POST',
                headers: _jsonHeaders(),
                body: JSON.stringify({
                    task_id: state.taskId,
                    company_name: companyName,
                    firm_name: firmName,
                    report_type: reportType,
                    audit_years: auditYears,
                }),
            });

            if (!resp.ok) {
                const err = await resp.json().catch(() => ({}));
                throw new Error(err.detail || `启动失败 (${resp.status})`);
            }

            // 启动计时器和日志动画
            if (window.ChatProgress) {
                window.ChatProgress.startTimer?.();
                window.ChatProgress.startLogsAnimation?.();
            }

            // 复用 AuditPipeline 轮询机制（通过 /api/status/{taskId}）
            state.stage = 'running';
            _startPolling();

        } catch (err) {
            console.error('[MYA] 启动失败:', err);
            if (window.ChatProgress?.hide) window.ChatProgress.hide();
            window.ChatMessages?.addMessage?.(`❌ 启动失败：${err.message}`, 'assistant');
            if (pageState) pageState.isProcessing = false;
        }
    }

    // ═══════════════════════════════════════════════════
    // 进度轮询（复用 /api/status/{taskId}）
    // ═══════════════════════════════════════════════════

    function _startPolling() {
        if (state.pollTimer) clearInterval(state.pollTimer);
        state.pollTimer = setInterval(_poll, 2000);
        _poll();
    }

    async function _poll() {
        if (!state.taskId) return;

        try {
            const resp = await fetch(`${_backend()}/api/status/${state.taskId}`, {
                headers: _authHeaders(),
            });
            if (!resp.ok) return;

            const data = await resp.json();

            // 更新进度条
            if (data.progress) {
                const bar = document.getElementById('progress-bar');
                const pct = document.getElementById('progress-percent');
                if (bar) bar.style.width = `${data.progress}%`;
                if (pct) pct.textContent = `${data.progress}%`;
            }

            // 更新步骤日志
            if (data.current_step && data.current_step !== state._lastStep) {
                state._lastStep = data.current_step;
                window.ChatProgress?.addLogLine?.(`🔄 ${data.current_step}`, 'info');
            }

            // 更新公司名
            if (data.company_name) {
                const $c = document.getElementById('progress-company');
                if ($c) $c.textContent = data.company_name;
            }

            // 终态处理
            const terminalStatuses = new Set(['completed', 'failed', 'gate_warning', 'cancelled', 'not_found', 'error']);
            if (terminalStatuses.has(data.status)) {
                clearInterval(state.pollTimer);
                state.pollTimer = null;

                const pageState = window.ChatState?.state || window.ChatPage?.state;
                if (pageState) pageState.isProcessing = false;

                if (data.status === 'completed') {
                    if (window.ChatProgress) {
                        window.ChatProgress.stopLogsAnimation?.();
                        window.ChatProgress.addLogLine?.('✅ 三年财审底稿完成！', 'success');
                        window.ChatProgress.updateProgress?.('complete', 100, '✅ 任务完成！');
                        window.ChatProgress.hide?.();
                    }
                    // ⭐ 使用多年专用结果卡片
                    _showMultiYearResult(data);
                    // 保存到历史
                    if (window.ChatMessages?.addMessage) {
                        window.ChatMessages.addMessage('任务完成，文件已生成', 'system', {
                            type: 'task_completed',
                            pipeline_type: 'multi_year_audit',
                            taskId: state.taskId,
                            outputs: data.outputs || {},
                            output_files: data.output_files || [],
                            company_name: data.company_name,
                            elapsed_seconds: data.elapsed_seconds,
                            audit_years: data.audit_years || [],
                        });
                    }
                    if (window.ChatSidebar?.saveCurrentSession) {
                        window.ChatSidebar.saveCurrentSession(data.company_name || pageState?.companyName || '三年财审');
                    }
                    window.ChatPipeline?.showRemainingQuotaHint?.();

                } else if (data.status === 'gate_warning') {
                    if (window.ChatProgress) {
                        window.ChatProgress.stopLogsAnimation?.();
                        window.ChatProgress.hide?.();
                    }
                    _showGateWarning(data);

                } else {
                    // failed / not_found / error
                    if (window.ChatProgress) {
                        window.ChatProgress.stopLogsAnimation?.();
                        window.ChatProgress.hide?.();
                    }
                    const failMsg = data.error || `状态异常：${data.status}`;
                    window.ChatMessages?.addMessage?.(`❌ 任务失败：${failMsg}`, 'assistant');
                }
            }
        } catch (e) {
            console.warn('[MYA] poll error:', e);
        }
    }

    // ═══════════════════════════════════════════════════
    // 多年结果卡片
    // ═══════════════════════════════════════════════════

    function _showMultiYearResult(data) {
        console.log('[MYA] showMultiYearResult', data);
        const pageState = window.ChatState?.state || window.ChatPage?.state;

        try { window.dispatchEvent(new Event('opencpai:task-completed')); } catch (_) { }

        // ── 耗时 ──
        let elapsed = Math.round(data.elapsed_seconds || 0);
        if (!elapsed && pageState?.startTime) {
            elapsed = Math.floor((Date.now() - pageState.startTime) / 1000);
        }
        const mins = Math.floor(elapsed / 60);
        const secs = (elapsed % 60).toString().padStart(2, '0');
        const timeStr = `${mins.toString().padStart(2, '0')}:${secs}`;

        const companyName = data.company_name || pageState?.companyName || '未知公司';
        const taskId = data.task_id || state.taskId;
        const backendUrl = _backend();
        const outputFiles = data.output_files || [];
        // ⭐ audit_years 优先从 data 获取，兜底从 output_files 提取（历史恢复场景）
        let auditYears = (data.audit_years || []).sort((a, b) => a - b);
        if (auditYears.length === 0 && outputFiles.length > 0) {
            auditYears = [...new Set(outputFiles.map(f => f.year).filter(y => y != null))].sort((a, b) => a - b);
        }
        if (pageState) {
            pageState.companyName = companyName;
            pageState.elapsedSeconds = elapsed;
        }

        // ── 按年度分组 ──
        const byYear = {};
        for (const f of outputFiles) {
            const y = f.year || 'unknown';
            if (!byYear[y]) byYear[y] = [];
            byYear[y].push(f);
        }

        // ── SVG 图标（与单体卡片一致 w-5 h-5） ──
        const svgDl = `<svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"></path></svg>`;
        const svgEye = `<svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"></path><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"></path></svg>`;
        const svgChevron = `<svg class="w-5 h-5 transition-transform duration-200" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7"></path></svg>`;

        // ── 文件类型图标（SVG 与单体卡片一致） ──
        const FILE_TYPE_CONFIG = {
            preaudit_report: {
                label: '预审检查报告', color: 'purple', preview: 'excel',
                svg: `<svg class="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01"></path></svg>`,
            },
            workpaper: {
                label: '财审底稿', color: 'blue', preview: null,
                svg: `<svg class="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"></path></svg>`,
            },
            audit_report_pdf: {
                label: '财审报告', color: 'orange', preview: 'pdf',
                svg: `<svg class="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z"></path></svg>`,
            },
        };

        // ── 每年文件列表（按年折叠） ──
        let yearSectionsHtml = '';
        for (const [idx, year] of auditYears.entries()) {
            const files = byYear[year] || [];
            const displayName = `${companyName}(${year})`;
            const fileCount = files.filter(f => FILE_TYPE_CONFIG[f.type]).length;
            let fileRowsHtml = '';

            for (const f of files) {
                const cfg = FILE_TYPE_CONFIG[f.type];
                if (!cfg) continue;

                const dlUrl = getAuthUrl(`${backendUrl}/api/download-pipeline-file/${taskId}/${f.type}?year=${year}`);

                // 预览按钮
                let previewBtn = '';
                if (cfg.preview === 'pdf') {
                    previewBtn = `<button onclick="ChatResult.openFilePreview('${taskId}', '${f.type}', '${_esc(f.name)}', {previewUrl: '${backendUrl}/api/preview-file/${taskId}/${f.type}?year=${year}', downloadUrl: '${dlUrl}'})"
                        class="flex-shrink-0 w-10 h-10 flex items-center justify-center bg-${cfg.color}-500/60 hover:bg-${cfg.color}-500 rounded-lg transition-all" title="预览">${svgEye}</button>`;
                } else if (cfg.preview === 'excel') {
                    previewBtn = `<button onclick="ChatResult.openExcelPreview('${taskId}', '${f.type}', '${_esc(f.name)}')"
                        class="flex-shrink-0 w-10 h-10 flex items-center justify-center bg-${cfg.color}-500/60 hover:bg-${cfg.color}-500 rounded-lg transition-all" title="预览">${svgEye}</button>`;
                }

                fileRowsHtml += `
                    <div class="flex items-center gap-4 p-4 bg-zinc-800/80 rounded-xl border border-white/10 oc-file-row">
                        <div class="w-12 h-12 flex-shrink-0 bg-${cfg.color}-500 rounded-xl flex items-center justify-center shadow-lg">
                            ${cfg.svg}
                        </div>
                        <div class="flex-1 min-w-0">
                            <p class="font-bold text-sm text-white mb-1">${cfg.label}</p>
                            <p class="text-xs text-gray-400 truncate">${_esc(f.name)}</p>
                        </div>
                        <div class="flex gap-2">
                            ${previewBtn}
                            <a href="${dlUrl}" target="_blank"
                               class="flex-shrink-0 w-10 h-10 flex items-center justify-center bg-${cfg.color}-500 hover:bg-${cfg.color}-600 rounded-lg transition-all text-white" title="下载">${svgDl}</a>
                        </div>
                    </div>`;
            }

            if (!fileRowsHtml) {
                fileRowsHtml = `<p class="text-sm text-gray-500 py-4 text-center">⚠️ 该年度生成失败或无输出</p>`;
            }

            const panelId = `mya-year-${year}`;
            yearSectionsHtml += `
                <div class="rounded-xl border border-white/10 overflow-hidden">
                    <button onclick="MultiYearAuditModule._toggleYear('${panelId}')"
                            class="w-full flex items-center justify-between px-4 py-3 bg-zinc-800/60 hover:bg-zinc-700/60 transition-colors cursor-pointer oc-file-row">
                        <div class="flex items-center gap-3">
                            <span class="px-2.5 py-1 rounded-lg text-sm font-bold bg-amber-500/20 text-amber-300">${year}</span>
                            <span class="text-sm text-gray-300">${displayName}</span>
                            <span class="text-xs text-gray-500">${fileCount}份文件</span>
                        </div>
                        <span id="${panelId}-chevron" class="text-gray-400 transform rotate-0 transition-transform duration-200">${svgChevron}</span>
                    </button>
                    <div id="${panelId}" class="hidden">
                        <div class="space-y-2 p-3">${fileRowsHtml}</div>
                    </div>
                </div>`;
        }

        // ── 年度范围 ──
        const yearRange = auditYears.length > 0
            ? `${auditYears[0]}-${auditYears[auditYears.length - 1]}`
            : '';

        // ── 统计 ──
        const totalFiles = outputFiles.filter(f => FILE_TYPE_CONFIG[f.type]).length;

        // ── 组装卡片 ──
        const resultHtml = ChatUI.botCard(`
                <div class="text-center mb-5">
                    <div class="w-16 h-16 mx-auto bg-green-500 rounded-full flex items-center justify-center mb-3 shadow-lg shadow-green-500/30">
                        <svg class="w-8 h-8 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="3" d="M5 13l4 4L19 7"></path>
                        </svg>
                    </div>
                    <h3 class="text-lg font-bold mb-1">🎉 三年财审底稿完成！</h3>
                    <p class="text-sm text-gray-400">
                        ${companyName}（${yearRange}）· ${auditYears.length}个年度 · ${totalFiles}份文件 · 耗时 ${timeStr}
                    </p>
                </div>

                <div class="space-y-3 mb-5">${yearSectionsHtml}</div>

                <div class="grid grid-cols-3 gap-3 mt-4 max-w-lg mx-auto">
                    <button onclick="MultiYearAuditModule._downloadAll()"
                            class="flex items-center justify-center gap-2 px-4 py-3 bg-emerald-600 hover:bg-emerald-500 rounded-xl text-sm font-medium text-white transition-all">
                        ${svgDl} 下载全部
                    </button>
                    <button onclick="ChatResult.shareResult()"
                            class="flex items-center justify-center gap-2 px-4 py-3 bg-gradient-to-r from-violet-600 to-blue-600 hover:from-violet-500 hover:to-blue-500 rounded-xl text-sm font-bold text-white transition-all">
                        <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8.684 13.342C8.886 12.938 9 12.482 9 12c0-.482-.114-.938-.316-1.342m0 2.684a3 3 0 110-2.684m0 2.684l6.632 3.316m-6.632-6l6.632-3.316m0 0a3 3 0 105.367-2.684 3 3 0 00-5.367 2.684zm0 9.316a3 3 0 105.368 2.684 3 3 0 00-5.368-2.684z"></path></svg>
                        分享好友
                    </button>
                    <button onclick="ChatInput.resetChat()"
                            class="flex items-center justify-center px-4 py-3 bg-white/5 hover:bg-white/10 rounded-xl border border-white/10 text-sm text-gray-400 transition-all">
                        + 处理新文件
                    </button>
                </div>
                <div class="text-xs text-gray-500 text-center mt-4 flex items-center justify-center gap-1.5">
                    <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" stroke-width="1.5"><path stroke-linecap="round" stroke-linejoin="round" d="M12 6v6h4.5m4.5 0a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                    下载有效期至 ${(() => { const d = new Date(); d.setDate(d.getDate() + 30); return d.toLocaleDateString('zh-CN', { year: 'numeric', month: 'long', day: 'numeric' }); })()}
                </div>
                <div class="text-xs text-gray-400 text-center mt-4 px-4 leading-relaxed border-t border-white/10 pt-4">
                    <span class="text-yellow-400 font-medium">⚠️ 免责声明：</span>本系统生成的底稿仅供参考，不构成专业意见。AI辅助生成的内容可能存在错误或遗漏，请注册会计师在使用前进行专业复核与判断。最终审计结论应由具有执业资格的专业人员负责。
                </div>
        `, { id: 'mya-result-card', innerClass: 'flex-1 max-w-4xl bg-gradient-to-b from-gray-800/50 to-gray-900/50 rounded-2xl rounded-tl-sm p-6 border border-white/10 oc-result-card' });

        const $c = document.getElementById('messages-container');
        if ($c) $c.insertAdjacentHTML('beforeend', resultHtml);

        if (window.ChatMessages?.scrollToBottom) {
            window.ChatMessages.scrollToBottom();
            setTimeout(() => window.ChatMessages.scrollToBottom(), 200);
            setTimeout(() => {
                const el = document.getElementById('mya-result-card');
                if (el) el.scrollIntoView({ behavior: 'smooth', block: 'end' });
            }, 600);
        }
    }

    function _downloadAll() {
        const taskId = state.taskId;
        if (!taskId) return;
        window.open(getAuthUrl(`${_backend()}/api/download-pipeline-zip/${taskId}`), '_blank');
    }

    function _toggleYear(panelId) {
        const panel = document.getElementById(panelId);
        const chevron = document.getElementById(panelId + '-chevron');
        if (!panel) return;
        const isOpen = !panel.classList.contains('hidden');
        if (isOpen) {
            panel.classList.add('hidden');
            if (chevron) chevron.classList.remove('rotate-180');
        } else {
            panel.classList.remove('hidden');
            if (chevron) chevron.classList.add('rotate-180');
        }
    }

    // ═══════════════════════════════════════════════════
    // 门控警告
    // ═══════════════════════════════════════════════════

    function _showGateWarning(data) {
        state.stage = 'gate';
        const html = window.ChatUI?.botCard?.(`
            <div class="space-y-4 max-w-lg">
                <div class="p-4 rounded-xl bg-amber-500/10 border border-amber-500/20">
                    <p class="text-sm font-medium text-amber-300">⚠️ 三年门控校验有警告</p>
                    <p class="text-xs text-gray-400 mt-1">
                        部分年度的数据一致性校验未通过（如期初数≠上年期末数）。可选择继续（忽略警告）或终止。
                    </p>
                </div>
                <div class="flex gap-3">
                    <button class="flex-1 py-2 rounded-xl text-sm font-medium
                                   bg-amber-500/20 text-amber-300 hover:bg-amber-500/30
                                   border border-amber-500/30 transition-all"
                            onclick="MultiYearAuditModule._gateContinue()">
                        ▶️ 继续执行
                    </button>
                    <button class="flex-1 py-2 rounded-xl text-sm font-medium
                                   bg-gray-700/30 text-gray-400 hover:bg-gray-700/50
                                   border border-gray-600/30 transition-all"
                            onclick="MultiYearAuditModule._gateAbort()">
                        ✋ 终止
                    </button>
                </div>
            </div>
        `) || '';
        if (html) {
            const $c = document.getElementById('messages-container');
            if ($c) $c.insertAdjacentHTML('beforeend', html);
        } else {
            window.ChatMessages?.addMessageHTML?.(`
                <div class="space-y-3 max-w-lg">
                    <div class="p-4 rounded-xl bg-amber-500/10 border border-amber-500/20">
                        <p class="text-sm font-medium text-amber-300">⚠️ 门控校验有警告</p>
                        <p class="text-xs text-gray-400 mt-1">部分年度数据一致性校验未通过。</p>
                    </div>
                    <div class="flex gap-3">
                        <button class="flex-1 py-2 rounded-xl text-sm bg-amber-500/20 text-amber-300 border border-amber-500/30 oc-badge-amber"
                                onclick="MultiYearAuditModule._gateContinue()">▶️ 继续</button>
                        <button class="flex-1 py-2 rounded-xl text-sm bg-gray-700/30 text-gray-400 border border-gray-600/30"
                                onclick="MultiYearAuditModule._gateAbort()">✋ 终止</button>
                    </div>
                </div>
            `, 'assistant');
        }
    }

    async function _gateContinue() {
        try {
            const resp = await fetch(
                `${_backend()}/api/multi-year-audit/${state.taskId}/gate-continue`,
                { method: 'POST', headers: _jsonHeaders(), body: JSON.stringify({ force: true }) },
            );
            if (resp.ok) {
                // 重新显示进度卡并继续轮询
                if (window.ChatProgress?.show) {
                    window.ChatProgress.show('multi_year_audit');
                    window.ChatProgress.startTimer?.();
                    window.ChatProgress.startLogsAnimation?.();
                    window.ChatProgress.addLogLine?.('▶️ 门控确认，继续执行财审...', 'info');
                }
                state.stage = 'running';
                _startPolling();
            }
        } catch (e) {
            window.ChatMessages?.addMessage?.(`❌ 门控确认失败: ${e.message}`, 'assistant');
        }
    }

    function _gateAbort() {
        window.ChatMessages?.addMessage?.('✋ 已终止三年财审', 'assistant');
    }

    // ═══════════════════════════════════════════════════
    // 错误展示
    // ═══════════════════════════════════════════════════

    function _showError(msg) {
        const body = document.getElementById('mya-body');
        if (body) {
            body.innerHTML = `
            <div class="p-4 rounded-xl bg-red-500/10 border border-red-500/20 text-center">
                <p class="text-sm text-red-300">❌ ${_esc(msg)}</p>
                <button class="mt-3 px-4 py-1.5 rounded-lg text-xs
                               bg-gray-700/30 text-gray-300 hover:bg-gray-700/50
                               border border-gray-600/30"
                        onclick="MultiYearAuditModule.showTaskCard()">
                    🔄 重试
                </button>
            </div>`;
        }
    }

    // ═══════════════════════════════════════════════════
    // 工具
    // ═══════════════════════════════════════════════════

    function _toggleChecklist(btn) {
        const wrapper = btn.closest('.mya-checklist-wrapper');
        if (!wrapper) return;
        const checklist = wrapper.querySelector('.mya-checklist');
        const chevron = btn.querySelector('.mya-chevron');
        if (!checklist) return;
        const isHidden = checklist.classList.contains('hidden');
        if (isHidden) {
            checklist.classList.remove('hidden');
            if (chevron) chevron.style.transform = 'rotate(90deg)';
        } else {
            checklist.classList.add('hidden');
            if (chevron) chevron.style.transform = '';
        }
    }

    // ═══════════════════════════════════════════════════
    // 导出
    // ═══════════════════════════════════════════════════

    const MultiYearAuditModule = {
        showTaskCard,
        _toggleChecklist,
        _onDrop,
        _onFileSelect,
        _removeFile,
        _uploadAndAnalyze,
        _switchYearTab,
        _onFirmSelectChange,
        _onAuditYearChange,
        _confirmAndStart,
        _gateContinue,
        _gateAbort,
        _downloadAll,
        _toggleYear,
        _showMultiYearResult,
    };

    global.MultiYearAuditModule = MultiYearAuditModule;

})(typeof window !== 'undefined' ? window : this);
