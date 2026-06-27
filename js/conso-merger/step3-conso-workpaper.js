/**
 * conso-merger/step3-conso-workpaper.js
 * ─────────────────────────────────────────────────────────
 * Step 3 · 合并 Tb 与附注 — 全生命周期任务卡片
 *
 * 后端: /api/conso-workpaper/{upload, start, progress, download}
 *
 * 阶段:
 *   A. 上传 ZIP（含 N 个单体 .xlsm + 1 个合并模板）
 *   B. 解析结果 — 列出识别的实体 + 模板，让用户确认项目名/年度
 *   C. 执行中 — 进度条 + 阶段日志（轮询 progress）
 *   D. 完成 — 统计 + 下载按钮
 */
(function (global) {
    'use strict';

    const POLL_MS = 1500;
    const CARD_W = 'width:660px;max-width:min(660px,92vw)';

    const STAGE_LABELS = {
        uploaded: '已上传',
        discovering: '扫描实体',
        reading: '批量读取',
        linking: '链接 Z7',
        writing: '数据写入',
        formula: '公式修复',
        saving: '保存',
        done: '完成',
        failed: '失败',
    };

    const state = {
        stage: 'A',
        sessionId: null,
        pendingFile: null,
        uploadResp: null,
        pollTimer: null,
        latest: null,
        xlsxCountLimit: 0,    // 由 /limits 动态加载；0 = 不可用（需 PRO+）
        projectName: '',
        auditYear: '2024',
    };

    function _esc(v) {
        return String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;')
            .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }
    function _el(id) { return document.getElementById(id); }
    function _backend() { return (global.ChatInput && global.ChatInput.backendUrl) || ''; }
    function _authHeaders() {
        const h = { Accept: 'application/json' };
        const t = global.utils && global.utils.getToken && global.utils.getToken();
        if (t) h.Authorization = 'Bearer ' + t;
        return h;
    }
    function _fmtSize(n) {
        if (!n) return '0 KB';
        if (n < 1024 * 1024) return (n / 1024).toFixed(0) + ' KB';
        return (n / 1024 / 1024).toFixed(1) + ' MB';
    }
    function _fmtElapsed(s) {
        return global.ElapsedTimer ? global.ElapsedTimer.format(s) : (s ? s.toFixed(1) + 's' : '0s');
    }
    function _container() { return _el('cw-card-body'); }
    function _stopPolling() {
        if (state.pollTimer) { clearInterval(state.pollTimer); state.pollTimer = null; }
    }

    // ============================================================
    //  入口
    // ============================================================
    function showCard() {
        if (global.ChatInput && global.ChatInput.prepareForNewTask) {
            global.ChatInput.prepareForNewTask('conso-workpaper');
        }
        // 切换聊天模式
        const welcome = _el('welcome-screen');
        const wasWelcome = welcome && !welcome.classList.contains('hidden');
        if (global.ChatInput && global.ChatInput.showChatMode) global.ChatInput.showChatMode();
        if (wasWelcome && global.ChatMessages && global.ChatMessages.addMessage) {
            global.ChatMessages.addMessage('📚 启动【合并 Tb 与附注】任务', 'user');
        }
        const exist = _el('cw-card');
        if (exist) {
            exist.scrollIntoView({ behavior: 'smooth', block: 'center' });
            return;
        }
        const html = ''
            + '<div id="cw-card" class="space-y-0 rounded-2xl border border-indigo-400/20 bg-gradient-to-br from-[#1a1f2e]/95 to-[#12161f]/95 backdrop-blur-xl shadow-2xl overflow-hidden" style="' + CARD_W + '">'
            + '<div class="px-5 py-4 border-b border-indigo-400/10 bg-gradient-to-r from-indigo-500/10 via-blue-500/10 to-indigo-500/10">'
            + '<div class="flex items-center gap-3">'
            + '<span class="text-2xl">📚</span>'
            + '<div class="min-w-0">'
            + '<h3 class="text-base font-semibold text-indigo-200">合并 Tb 与附注 · Step 3</h3>'
            + '<p class="text-xs text-gray-300 mt-0.5">上传单体底稿 ZIP，一键聚合生成第一版合并财审底稿</p>'
            + '</div>'
            + '<span id="cw-status-badge" class="ml-auto px-2.5 py-0.5 rounded-full text-xs font-medium oc-badge-indigo">待上传</span>'
            + '</div></div>'
            + '<div id="cw-card-body" class="p-5"></div>'
            + '</div>';
        if (global.ChatMessages && global.ChatMessages.addMessageHTML) {
            global.ChatMessages.addMessageHTML(html, 'assistant');
        }
        _stopPolling();
        _renderStageA().catch(console.error);
        if (global.ChatMessages && global.ChatMessages.scrollToBottom) global.ChatMessages.scrollToBottom();
    }

    function _setBadge(text, tone) {
        const el = _el('cw-status-badge');
        if (!el) return;
        const map = {
            indigo: 'oc-badge-indigo',
            emerald: 'oc-badge-emerald',
            sky: 'oc-badge-sky',
            amber: 'oc-badge-amber',
            red: 'oc-badge-red',
            blue: 'oc-badge-blue',
        };
        el.textContent = text;
        el.className = 'ml-auto px-2.5 py-0.5 rounded-full text-xs font-medium ' + (map[tone] || map.indigo);
    }

    // ============================================================
    //  Stage A: 上传 — 使用共享 FileDropBox（支持 ZIP / 散装文件 / 追加）
    // ============================================================
    async function _renderStageA() {
        state.stage = 'A';
        state.dropBox = null;
        state.pendingFiles = [];
        _setBadge('待上传', 'indigo');
        const c = _container();
        if (!c) return;
        c.innerHTML = ''
            + '<div class="space-y-4">'
            + '<div class="text-xs text-gray-300 leading-relaxed bg-white/[0.03] border border-white/8 rounded-xl px-3 py-2.5">'
            + '<div class="font-medium text-white mb-1.5">📦 需要的文件</div>'
            + '<ul class="text-[11px] text-gray-300 space-y-1 list-disc pl-4">'
            + '<li><b class="text-rose-300">必需</b>：N 个单体底稿（每家公司一个 <span class="font-mono bg-white/5 px-0.5 rounded">.xlsx</span> 文件）'
            + '<br><span class="text-[10px] text-gray-500 ml-1">文件名格式：{编号}-【财审底稿】{公司名}{年份}.xlsx（编号决定合并列顺序，1 为母公司）</span>'
            + '</li>'
            + '</ul>'
            + '<div class="mt-1.5 rounded-lg border border-white/8 overflow-hidden">'
            + '<button id="cw-eg-toggle" class="w-full flex items-center gap-1.5 px-3 py-1.5 hover:bg-white/[0.03] transition-colors text-left">'
            + '<span class="arr text-gray-500 text-[9px]">▶</span>'
            + '<span class="text-[11px] text-gray-400">📂 查看文件命名示例</span>'
            + '</button>'
            + '<div id="cw-eg-body" class="hidden px-3 pb-2.5 space-y-0.5">'
            + '<div class="text-[10px] text-gray-500 mb-1">将所有 .xlsx 文件放在同一目录（或打包成 ZIP），文件名包含编号和公司名即可自动分组：</div>'
            + '<div class="font-mono text-[10px] bg-black/20 rounded-lg p-2 space-y-0.5 border border-white/5">'
            + '<div class="text-gray-200">📄 1-【财审底稿】联信智擎（深圳）科技有限公司2025.xlsx</div>'
            + '<div class="text-gray-200">📄 2-【财审底稿】联信智擎（北京）科技有限公司2025.xlsx</div>'
            + '<div class="text-gray-200">📄 3-【财审底稿】联信智擎（上海）科技有限公司2025.xlsx</div>'
            + '<div class="text-gray-500">📄 … （支持 2022、(2022)、_2022 等年份格式）</div>'
            + '</div>'
            + '</div>'
            + '</div>'
            + '<ul class="text-[11px] text-gray-300 space-y-1 list-disc pl-4 mt-1.5">'
            + '<li>合并模板 — <b class="text-emerald-300">系统已内置</b>，无需上传；如需自定义可放入名称含「合并财审底稿」「标准模板」的 <span class="font-mono">.xlsx</span></li>'
            + '<li>两种上传方式任选：① ZIP 一次性上传 ② 直接拖拽散装文件（支持多次追加）</li>'
            + '</ul>'
            + '</div>'
            + '<div id="cw-dropbox-mount"></div>'
            + '<div class="grid grid-cols-2 gap-2.5">'
            + '<label class="text-xs text-gray-300 space-y-1">'
            + '<span>项目名 / 集团名</span>'
            + '<input id="cw-project-name" type="text" placeholder="如：联信智擎集团" class="w-full px-3 py-2 rounded-lg bg-white/5 border border-white/10 text-sm text-white focus:border-indigo-400/40 focus:outline-none">'
            + '</label>'
            + '<label class="text-xs text-gray-300 space-y-1">'
            + '<span>审计年度</span>'
            + '<input id="cw-audit-year" type="text" value="2024" class="w-full px-3 py-2 rounded-lg bg-white/5 border border-white/10 text-sm text-white focus:border-indigo-400/40 focus:outline-none">'
            + '</label>'
            + '</div>'
            + '<button id="cw-upload-btn" disabled class="w-full py-3 rounded-xl bg-gradient-to-r from-indigo-500 to-blue-500 text-white font-semibold text-sm disabled:opacity-30 disabled:cursor-not-allowed hover:opacity-90 transition flex items-center justify-center gap-2">'
            + '<span>📤</span><span id="cw-upload-label">上传并解析</span>'
            + '</button>'
            + '</div>';

        // 折叠示例展开
        var egToggle = _el('cw-eg-toggle');
        if (egToggle) {
            egToggle.addEventListener('click', function () {
                var body = _el('cw-eg-body');
                if (!body) return;
                body.classList.toggle('hidden');
                var arr = egToggle.querySelector('span.arr');
                if (arr) arr.textContent = body.classList.contains('hidden') ? '▶' : '▼';
            });
        }

        if (!global.FileDropBox) {
            console.error('[CW/stageA] FileDropBox 组件未加载');
            if (global.utils && global.utils.toast) global.utils.toast('上传组件未加载，请刷新页面', 'error');
            return;
        }
        const upBtn = _el('cw-upload-btn');
        const upLbl = _el('cw-upload-label');

        // 从后端动态读取单文件上限（按 plan），失败则兜底 200MB
        let perFileCap = 200 * 1024 * 1024;
        let subHint = '支持 .zip / .xlsm / .xlsx · 可多次追加';
        try {
            const r = await fetch(_backend() + '/api/conso-workpaper/limits', {
                headers: _authHeaders(), credentials: 'include',
            });
            if (r.ok) {
                const body = await r.json();
                if (body.per_file_bytes > 0) {
                    perFileCap = body.per_file_bytes;
                    subHint = '支持 .zip / .xlsx · 单文件 ≤ ' + body.per_file_mb
                        + ' MB · 合计 ≤ ' + body.total_mb + ' MB';
                }
                if (body.xlsx_count_limit >= 0) {
                    state.xlsxCountLimit = body.xlsx_count_limit;
                }
            }
        } catch (err) {
            console.warn('[CW/stageA] 读取 /limits 失败，使用默认 200MB:', err);
        }

        // 套餐不可用：在上传按鈕上方渲染锁定提示
        if (state.xlsxCountLimit === 0) {
            const lockEl = document.createElement('div');
            lockEl.id = 'cw-plan-lock';
            lockEl.className = 'rounded-xl border border-amber-400/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-200 flex items-start gap-2.5';
            lockEl.innerHTML = '🔒 <div><b class="text-amber-100">此功能需要专业版及以上套餐</b>'
                + '<div class="mt-0.5 text-amber-300/80">合并 Tb 与附注仅开放给专业版（PRO）、尊享版（PREMIUM）、旗舰版（TEAM）用户，'
                + '请升级套餐后使用。</div></div>';
            upBtn.parentNode.insertBefore(lockEl, upBtn);
            upBtn.disabled = true;
        }

        state.dropBox = global.FileDropBox.mount(_el('cw-dropbox-mount'), {
            accept: '.zip,.xlsm,.xlsx',
            multiple: true,
            appendable: true,
            icon: '📦',
            color: 'indigo',
            hint: '点击选择 或 拖拽文件',
            subHint: subHint,
            maxSize: perFileCap,
            onChange: function (files) {
                state.pendingFiles = files;
                // 套餐锁定状态不做 onChange 处理
                if (state.xlsxCountLimit === 0) return;
                // 统计 xlsx 文件数（不含 zip），检查是否超出套餐限制
                const xlsxFiles = files.filter(function (f) { return /\.xlsx$/i.test(f.name); });
                const overLimit = xlsxFiles.length > state.xlsxCountLimit;
                let warnEl = _el('cw-xlsx-warn');
                if (overLimit) {
                    if (!warnEl) {
                        warnEl = document.createElement('div');
                        warnEl.id = 'cw-xlsx-warn';
                        warnEl.className = 'mt-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2.5 text-[11px] text-amber-200 flex items-start gap-2';
                        upBtn.parentNode.insertBefore(warnEl, upBtn);
                    }
                    warnEl.innerHTML = '🔒 <div><b>已超出当前套餐限额（' + state.xlsxCountLimit + ' 个）</b>'
                        + '<div class="mt-0.5 text-amber-300/80">已选 ' + xlsxFiles.length
                        + ' 个 .xlsx，请升级套餐或减少文件数量。</div></div>';
                    upBtn.disabled = true;
                } else {
                    if (warnEl) warnEl.remove();
                    upBtn.disabled = files.length === 0;
                }
                if (upLbl) upLbl.textContent = files.length === 0
                    ? '上传并解析'
                    : '上传并解析（' + files.length + ' 个文件）';
            },
        });

        upBtn.addEventListener('click', _doUpload);
    }

    async function _doUpload() {
        const files = (state.dropBox && state.dropBox.getFiles()) || [];
        if (!files.length) return;
        const upBtn = _el('cw-upload-btn');
        const proj = (_el('cw-project-name').value || '').trim();
        const year = (_el('cw-audit-year').value || '2024').trim();

        upBtn.disabled = true;
        upBtn.innerHTML = '<span class="inline-block w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></span><span>上传中...</span>';
        _setBadge('上传中', 'sky');

        const form = new FormData();
        files.forEach(function (f) { form.append('files', f, f.name); });
        form.append('project_name', proj);
        form.append('audit_year', year);

        try {
            const r = await fetch(_backend() + '/api/conso-workpaper/upload', {
                method: 'POST',
                headers: _authHeaders(),
                body: form,
            });
            if (!r.ok) {
                const txt = await r.text();
                throw new Error('上传失败 (' + r.status + '): ' + txt.slice(0, 200));
            }
            const j = await r.json();
            state.sessionId = j.session_id;
            state.uploadResp = j;
            _renderStageB(j);
        } catch (e) {
            console.error('[CW/upload]', e);
            upBtn.disabled = false;
            upBtn.innerHTML = '<span>📤</span><span>上传并解析</span>';
            _setBadge('上传失败', 'red');
            if (global.utils && global.utils.toast) global.utils.toast(String(e.message || e), 'error');
            else alert(String(e.message || e));
        }
    }

    // ============================================================
    //  Stage B: 解析结果确认
    // ============================================================
    function _renderStageB(resp) {
        state.stage = 'B';
        _setBadge('待启动', 'indigo');
        const c = _container();
        if (!c) return;
        const entities = resp.entities || [];
        const wpFiles = resp.workpaper_files || [];
        const tpl = resp.template_file || '';
        const warnings = resp.warnings || [];
        const mergeMode = resp.merge_mode || 'first_time';
        const existingTb = resp.existing_tb_file || '';
        const isRefresh = mergeMode === 'refresh';

        // refresh 模式: 有合并TB即可; 首次模式: 需要模板
        const ok = entities.length > 0 && (isRefresh ? !!existingTb : !!tpl);

        let warnHtml = '';
        if (warnings.length) {
            warnHtml = '<div class="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-200 leading-5 space-y-0.5">'
                + warnings.map(function (w) { return '⚠️ ' + _esc(w); }).join('<br>')
                + '</div>';
        }

        // ⭐ 模式徽章
        const modeBadgeHtml = isRefresh
            ? '<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-violet-500/20 text-violet-300 border border-violet-500/30 text-[11px] font-medium">🔄 二次刷新模式</span>'
            : '<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 text-[11px] font-medium">✨ 首次合并模式</span>';

        // ⭐ 模板/合并TB显示行
        const tplRowHtml = isRefresh
            ? ('<div><span class="text-gray-500">现有合并TB：</span>' + (existingTb
                ? '<span class="text-violet-300">🔄 ' + _esc(existingTb) + '</span>'
                : '<span class="text-red-400">✗ 缺失</span>') + '</div>')
            : ('<div><span class="text-gray-500">合并模板：</span>' + (tpl
                ? '<span class="text-emerald-400">✓ ' + _esc(tpl) + '</span>'
                : '<span class="text-red-400">✗ 缺失</span>') + '</div>');

        // ⭐ 刷新模式提示
        const refreshHintHtml = isRefresh
            ? '<div class="rounded-lg border border-violet-500/20 bg-violet-500/5 px-3 py-2 text-[11px] text-violet-200 leading-5">'
            + '🔄 <b>刷新模式</b>：将清空并重写底稿分配涉及的 sheet，保留 Z7 外链及用户对其他 sheet 的修改。'
            + '</div>'
            : '';

        c.innerHTML = ''
            + '<div class="space-y-4">'
            + '<div class="rounded-xl border border-white/10 bg-white/[0.03] p-3">'
            + '<div class="flex items-center justify-between">'
            + '<div class="text-xs text-gray-400">会话 <span class="font-mono text-gray-300">' + _esc(resp.session_id) + '</span></div>'
            + modeBadgeHtml
            + '</div>'
            + '<div class="mt-2 grid grid-cols-2 gap-2 text-xs">'
            + '<div><span class="text-gray-500">单体底稿：</span><span class="text-white font-medium">' + entities.length + ' 个</span></div>'
            + tplRowHtml
            + '</div>'
            + '</div>'
            + refreshHintHtml
            + warnHtml
            + (entities.length
                ? '<div class="rounded-xl border border-white/10 bg-white/[0.02] max-h-52 overflow-y-auto">'
                + '<div class="px-3 py-2 text-[11px] text-gray-400 border-b border-white/5 sticky top-0 bg-[#1a1f2e] flex items-center justify-between">'
                + '<span>识别到的实体（按编号排序）</span>'
                + '<span class="text-gray-500">可直接点击编辑简称</span>'
                + '</div>'
                + '<div class="px-3 py-2 grid grid-cols-2 gap-x-3 gap-y-1.5">'
                + entities.map(function (s, i) {
                    // 解析 "N-简称" 格式，拆出编号和简称分别展示
                    const dashIdx = s.indexOf('-');
                    const num = dashIdx >= 0 ? s.slice(0, dashIdx) : String(i + 1);
                    const label = dashIdx >= 0 ? s.slice(dashIdx + 1) : s;
                    return '<div class="flex items-center gap-1.5">'
                        + '<span class="text-gray-500 text-[11px] w-4 shrink-0">' + _esc(num) + '.</span>'
                        + '<input type="text" data-cw-entity-idx="' + i + '" value="' + _esc(label) + '" '
                        + 'class="cw-entity-label flex-1 min-w-0 px-1.5 py-0.5 rounded bg-white/5 border border-transparent hover:border-white/15 focus:border-indigo-400/40 focus:outline-none text-[11px] text-gray-200 focus:bg-white/8 transition-colors">'
                        + '</div>';
                }).join('')
                + '</div></div>'
                : '')
            + '<div class="grid grid-cols-2 gap-2.5">'
            + '<label class="text-xs text-gray-300 space-y-1">'
            + '<span>项目名（可调整）</span>'
            + '<input id="cw-b-project" type="text" value="' + _esc(resp.project_name || '') + '" class="w-full px-3 py-2 rounded-lg bg-white/5 border border-white/10 text-sm text-white focus:border-indigo-400/40 focus:outline-none">'
            + '</label>'
            + '<label class="text-xs text-gray-300 space-y-1">'
            + '<span>年度</span>'
            + '<input id="cw-b-year" type="text" value="' + _esc(resp.audit_year || '2024') + '" class="w-full px-3 py-2 rounded-lg bg-white/5 border border-white/10 text-sm text-white focus:border-indigo-400/40 focus:outline-none">'
            + '</label>'
            + '</div>'
            + '<button id="cw-start-btn" ' + (ok ? '' : 'disabled') + ' class="w-full py-3 rounded-xl bg-gradient-to-r from-indigo-500 to-blue-500 text-white font-semibold text-sm disabled:opacity-30 disabled:cursor-not-allowed hover:opacity-90 transition flex items-center justify-center gap-2">'
            + '<span>' + (isRefresh ? '🔄' : '🚀') + '</span><span>' + (isRefresh ? '启动刷新合并' : '启动合并') + '</span>'
            + '</button>'
            + '</div>';

        const startBtn = _el('cw-start-btn');
        if (startBtn) startBtn.addEventListener('click', _doStart);
    }

    async function _doStart() {
        const sid = state.sessionId;
        if (!sid) return;
        const proj = (_el('cw-b-project').value || '').trim();
        const year = (_el('cw-b-year').value || '2024').trim();
        const btn = _el('cw-start-btn');

        // 收集用户可能编辑过的实体简称
        const entityInputs = document.querySelectorAll('.cw-entity-label');
        const entityLabels = [];
        if (entityInputs.length > 0) {
            const origEntities = (state.uploadResp && state.uploadResp.entities) || [];
            entityInputs.forEach(function (inp, i) {
                // 还原为 "N-简称" 格式
                const origVal = origEntities[i] || '';
                const dashIdx = origVal.indexOf('-');
                const num = dashIdx >= 0 ? origVal.slice(0, dashIdx) : String(i + 1);
                const newLabel = (inp.value || '').trim() || (dashIdx >= 0 ? origVal.slice(dashIdx + 1) : origVal);
                entityLabels.push(num + '-' + newLabel);
            });
        }

        // 存入 state 供历史记录使用
        state.projectName = proj;
        state.auditYear = year;

        if (btn) {
            btn.disabled = true;
            btn.innerHTML = '<span class="inline-block w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></span><span>启动中...</span>';
        }
        try {
            const body = { project_name: proj, audit_year: year };
            if (entityLabels.length > 0) body.entity_labels = entityLabels;
            const r = await fetch(_backend() + '/api/conso-workpaper/' + encodeURIComponent(sid) + '/start', {
                method: 'POST',
                headers: Object.assign({ 'Content-Type': 'application/json' }, _authHeaders()),
                body: JSON.stringify(body),
            });
            if (!r.ok && r.status !== 202) {
                const txt = await r.text();
                throw new Error('启动失败 (' + r.status + '): ' + txt.slice(0, 200));
            }
            _renderStageC();
            _startPolling();
        } catch (e) {
            console.error('[CW/start]', e);
            if (btn) {
                btn.disabled = false;
                btn.innerHTML = '<span>🚀</span><span>启动合并</span>';
            }
            _setBadge('启动失败', 'red');
            if (global.utils && global.utils.toast) global.utils.toast(String(e.message || e), 'error');
            else alert(String(e.message || e));
        }
    }

    // ============================================================
    //  Stage C: 执行中
    // ============================================================
    function _renderStageC() {
        state.stage = 'C';
        _setBadge('执行中', 'sky');
        const c = _container();
        if (!c) return;
        c.innerHTML = ''
            + '<div class="space-y-4">'
            + '<div>'
            + '<div class="flex items-center justify-between text-xs mb-2">'
            + '<span id="cw-stage-text" class="text-gray-300 font-medium">准备中...</span>'
            + '<span id="cw-elapsed" class="text-indigo-300 font-mono">00:00.00</span>'
            + '</div>'
            + '<div class="h-2 rounded-full bg-white/5 overflow-hidden">'
            + '<div id="cw-progress-bar" class="h-full bg-gradient-to-r from-indigo-500 to-blue-500 transition-all duration-300" style="width: 0%"></div>'
            + '</div>'
            + '<div class="text-[11px] text-gray-500 mt-1.5"><span id="cw-pct">0</span>% · <span id="cw-msg">--</span></div>'
            + '</div>'
            + '<div class="rounded-xl border border-white/10 bg-black/30 max-h-52 overflow-y-auto p-2.5">'
            + '<div id="cw-log-list" class="text-[11px] font-mono text-gray-400 space-y-0.5"></div>'
            + '</div>'
            + '</div>';
        // 启动客户端实时计时器
        if (global.ElapsedTimer) global.ElapsedTimer.start('cw-elapsed');
    }

    function _startPolling() {
        _stopPolling();
        const sid = state.sessionId;
        if (!sid) return;
        async function tick() {
            try {
                const r = await fetch(_backend() + '/api/conso-workpaper/' + encodeURIComponent(sid) + '/progress', {
                    headers: _authHeaders(),
                });
                if (!r.ok) return;
                const j = await r.json();
                state.latest = j;
                _applyProgress(j);
                if (j.status === 'done') {
                    _stopPolling();
                    _renderStageD(j);
                } else if (j.status === 'failed') {
                    _stopPolling();
                    _renderStageError(j);
                }
            } catch (e) {
                console.warn('[CW/poll]', e);
            }
        }
        tick();
        state.pollTimer = setInterval(tick, POLL_MS);
    }

    function _applyProgress(j) {
        const stageEl = _el('cw-stage-text');
        const pctEl = _el('cw-pct');
        const msgEl = _el('cw-msg');
        const barEl = _el('cw-progress-bar');
        const logEl = _el('cw-log-list');
        if (stageEl) stageEl.textContent = STAGE_LABELS[j.stage] || j.stage;
        if (pctEl) pctEl.textContent = j.progress_pct;
        if (msgEl) msgEl.textContent = j.current_message || '';
        if (barEl) barEl.style.width = (j.progress_pct || 0) + '%';
        // elapsed 由 ElapsedTimer 客户端实时驱动, 不再从后端覆盖
        // (后端 elapsed_seconds 仅在完成页面展示最终耗时)
        if (logEl) {
            logEl.innerHTML = (j.logs || []).map(function (line) {
                return '<div class="leading-5">' + _esc(line) + '</div>';
            }).join('');
            logEl.scrollTop = logEl.scrollHeight;
        }
    }

    // ============================================================
    //  Stage D: 完成
    // ============================================================
    function _renderStageD(j) {
        state.stage = 'D';
        if (global.ElapsedTimer) global.ElapsedTimer.stop('cw-elapsed');
        _setBadge('已完成', 'emerald');
        const c = _container();
        if (!c) return;
        const stats = j.stats || {};
        const isRefresh = j.merge_mode === 'refresh';
        const hasZip = !!j.output_zip_filename;
        const dlFilename = hasZip ? j.output_zip_filename : j.output_filename;

        // ⭐ 统计 box 内容（refresh 模式显示清空统计，首次显示 Z7 链接数）
        const topStatsHtml = isRefresh
            ? _statBox('实体', stats.entities)
            + _statBox('清空 sheet', stats.sheets_cleaned)
            + _statBox('删除行', stats.deleted_rows)
            : _statBox('实体', stats.entities)
            + _statBox('Z7 公式', stats.z7_links)
            + _statBox('修复公式', stats.formulas_fixed);

        c.innerHTML = ''
            + '<div class="space-y-4">'
            + '<div class="rounded-xl border oc-success-banner p-4 text-center">'
            + '<div class="text-3xl mb-2">' + (isRefresh ? '🔄' : '✅') + '</div>'
            + '<div class="text-sm font-semibold oc-success-title">'
            + (isRefresh ? '刷新合并完成' : '首次合并完成')
            + '（耗时 ' + _fmtElapsed(j.elapsed_seconds) + '）</div>'
            + '<div class="text-[11px] oc-success-sub mt-1 break-all">'
            + (hasZip ? '📦 ' : '') + _esc(dlFilename) + '</div>'
            + '</div>'
            + '<div class="grid grid-cols-3 gap-2 text-center">'
            + topStatsHtml
            + _statBox('Sheet', stats.sheets_written) + _statBox('行数', stats.rows_written) + _statBox('扩行 +', (stats.rows_inserted || 0) + ' 行')
            + '</div>'
            + '<div class="rounded-xl border border-white/10 bg-black/30 max-h-40 overflow-y-auto p-2.5">'
            + '<div class="text-[11px] font-mono text-gray-400 space-y-0.5">'
            + (j.logs || []).map(function (l) { return '<div class="leading-5">' + _esc(l) + '</div>'; }).join('')
            + '</div>'
            + '</div>'
            + '<div class="grid grid-cols-2 gap-2.5">'
            + '<button id="cw-download-btn" class="py-3 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 text-white font-semibold text-sm hover:opacity-90 transition flex items-center justify-center gap-2">'
            + '<span>⬇️</span><span>' + (hasZip ? '下载 ZIP 包' : '下载合并底稿') + '</span>'
            + '</button>'
            + '<button id="cw-restart-btn" class="py-3 rounded-xl bg-white/10 hover:bg-white/15 text-gray-200 font-medium text-sm transition flex items-center justify-center gap-2 border border-white/10">'
            + '<span>🔄</span><span>新任务</span>'
            + '</button>'
            + '</div>'
            + '</div>';
        const dlBtn = _el('cw-download-btn');
        if (dlBtn) dlBtn.addEventListener('click', _doDownload);
        const rsBtn = _el('cw-restart-btn');
        if (rsBtn) rsBtn.addEventListener('click', function () {
            state.sessionId = null;
            state.pendingFile = null;
            state.uploadResp = null;
            state.latest = null;
            _renderStageA().catch(console.error);
        });

        // ── 写入历史记录 ──────────────────────────────────────
        try {
            const histMeta = {
                sessionId: state.sessionId,
                projectName: state.projectName,
                auditYear: state.auditYear,
                entityCount: j.stats ? (j.stats.entities || 0) : 0,
                outputFile: j.output_zip_filename || j.output_filename || '',
                elapsedSeconds: j.elapsed_seconds || 0,
                mergeMode: j.merge_mode || 'first_time',
            };
            global.HistoryCardRegistry?.bindAndSave?.(histMeta, 'conso_workpaper');
            // ⭐ 直接保存（不依赖 autoSaveSessionAfterReply 的 >=2 消息门控）
            const saveTitle = '合并 Tb 与附注 · ' + (state.projectName || histMeta.auditYear || '');
            global.ChatSidebar?.saveCurrentSession?.(saveTitle);
        } catch (e) {
            console.warn('[CW/stageD] bindAndSave failed:', e);
        }
    }

    function _statBox(label, value) {
        return ''
            + '<div class="rounded-lg border border-white/8 bg-white/[0.03] py-2">'
            + '<div class="text-base font-semibold text-white">' + _esc(value == null ? '—' : value) + '</div>'
            + '<div class="text-[10px] text-gray-500 mt-0.5">' + _esc(label) + '</div>'
            + '</div>';
    }

    function _doDownload() {
        const sid = state.sessionId;
        if (!sid) return;
        const url = _backend() + '/api/conso-workpaper/' + encodeURIComponent(sid) + '/download';
        // 优先用 ZIP 文件名，fallback 到单文件名
        const fallbackName = (state.latest && (state.latest.output_zip_filename || state.latest.output_filename))
            || 'consolidation.zip';
        fetch(url, { headers: _authHeaders() })
            .then(function (r) {
                if (!r.ok) throw new Error('下载失败 ' + r.status);
                return r.blob().then(function (b) { return { b: b, name: _filenameFromHeaders(r) }; });
            })
            .then(function (o) {
                const a = document.createElement('a');
                a.href = URL.createObjectURL(o.b);
                a.download = o.name || fallbackName;
                document.body.appendChild(a);
                a.click();
                a.remove();
                setTimeout(function () { URL.revokeObjectURL(a.href); }, 5000);
            })
            .catch(function (e) {
                if (global.utils && global.utils.toast) global.utils.toast(String(e.message || e), 'error');
                else alert(String(e.message || e));
            });
    }

    function _filenameFromHeaders(r) {
        const cd = r.headers.get('Content-Disposition') || '';
        const m = cd.match(/filename\*?=(?:UTF-8'')?([^;]+)/i);
        if (!m) return '';
        try { return decodeURIComponent(m[1].replace(/^"|"$/g, '')); } catch (_) { return m[1]; }
    }

    // ============================================================
    //  Stage Error
    // ============================================================
    function _renderStageError(j) {
        if (global.ElapsedTimer) global.ElapsedTimer.stop('cw-elapsed');
        _setBadge('失败', 'red');
        const c = _container();
        if (!c) return;
        c.innerHTML = ''
            + '<div class="space-y-3">'
            + '<div class="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-200">'
            + '<div class="font-semibold mb-1">❌ 合并失败</div>'
            + '<div class="font-mono text-[11px] break-all leading-5">' + _esc(j.error || '未知错误') + '</div>'
            + '</div>'
            + '<div class="rounded-xl border border-white/10 bg-black/30 max-h-40 overflow-y-auto p-2.5">'
            + '<div class="text-[11px] font-mono text-gray-400 space-y-0.5">'
            + (j.logs || []).map(function (l) { return '<div class="leading-5">' + _esc(l) + '</div>'; }).join('')
            + '</div></div>'
            + '<button id="cw-restart-btn" class="w-full py-3 rounded-xl bg-white/10 hover:bg-white/15 text-gray-200 font-medium text-sm transition flex items-center justify-center gap-2 border border-white/10">'
            + '<span>🔄</span><span>重新开始</span></button>'
            + '</div>';
        const rsBtn = _el('cw-restart-btn');
        if (rsBtn) rsBtn.addEventListener('click', function () {
            state.sessionId = null;
            state.pendingFile = null;
            _renderStageA().catch(console.error);
        });
    }

    // ── 只读恢复卡 ────────────────────────────────────────────
    function _showUploadCardReadOnly(meta) {
        const info = [meta.projectName, meta.auditYear && (meta.auditYear + '年')].filter(Boolean).join(' · ');
        const html = '<div class="space-y-0 rounded-2xl border border-indigo-400/20 bg-gradient-to-br from-[#1a1f2e]/95 to-[#12161f]/95 backdrop-blur-xl overflow-hidden" style="' + CARD_W + '">'
            + '<div class="px-5 py-4 border-b border-indigo-400/10 bg-gradient-to-r from-indigo-500/10 via-blue-500/10 to-indigo-500/10">'
            + '<div class="flex items-center gap-3"><span class="text-2xl">📚</span>'
            + '<div class="min-w-0"><h3 class="text-base font-semibold text-indigo-200">合并 Tb 与附注 · Step 3</h3></div>'
            + '<div class="ml-auto flex items-center gap-2">' + (info ? '<span class="text-xs text-gray-400">' + _esc(info) + '</span>' : '')
            + '<span class="px-2.5 py-0.5 rounded-full text-xs font-medium oc-badge-emerald">已完成</span></div>'
            + '</div></div></div>';
        if (global.ChatMessages && global.ChatMessages.addMessageHTML) {
            global.ChatMessages.addMessageHTML(html, 'assistant');
        }
    }

    function _showResultCardReadOnly(meta) {
        const info = [meta.projectName, meta.auditYear && (meta.auditYear + '年')].filter(Boolean).join(' · ');
        const elapsed = meta.elapsedSeconds ? _fmtElapsed(meta.elapsedSeconds) : '';
        const outName = meta.outputFile ? String(meta.outputFile).split(/[\\/]/).pop() : '合并底稿.xlsx';
        const sid = meta.sessionId;
        const html = '<div class="space-y-0 rounded-2xl border border-indigo-400/20 bg-gradient-to-br from-[#1a1f2e]/95 to-[#12161f]/95 backdrop-blur-xl overflow-hidden" style="' + CARD_W + '">'
            + '<div class="px-5 py-4 border-b border-indigo-400/10 bg-gradient-to-r from-indigo-500/10 via-blue-500/10 to-indigo-500/10">'
            + '<div class="flex items-center gap-3"><span class="text-2xl">📚</span>'
            + '<div class="min-w-0"><h3 class="text-base font-semibold text-indigo-200">合并 Tb 与附注 · Step 3</h3></div>'
            + '<span class="ml-auto px-2.5 py-0.5 rounded-full text-xs font-medium oc-badge-emerald">已完成 ✅</span></div></div>'
            + '<div class="p-4 space-y-3">'
            + '<div class="flex items-center justify-between text-xs text-gray-300">'
            + '<span class="text-gray-400">' + _esc(info) + '</span>'
            + (elapsed ? '<span class="text-gray-500">耗时 ' + elapsed + '</span>' : '') + '</div>'
            + (sid && outName ? '<div class="flex items-center gap-3 p-3 rounded-xl border border-white/10 bg-zinc-800/60 cursor-pointer" onclick="ConsoMergerStep3._downloadFromHistory(\'' + _esc(sid) + '\',\'' + _esc(outName) + '\')">'
                + '<div class="w-9 h-9 shrink-0 bg-indigo-500/20 rounded-lg flex items-center justify-center text-lg">📁</div>'
                + '<div class="flex-1 min-w-0"><p class="text-sm text-white font-medium truncate">' + _esc(outName) + '</p>'
                + '<p class="text-[11px] text-gray-400 mt-0.5">合并财审底稿</p></div>'
                + '<div class="w-9 h-9 shrink-0 bg-indigo-600 hover:bg-indigo-500 rounded-lg flex items-center justify-center text-white text-lg">⬇️</div></div>' : '')
            + '</div></div>';
        if (global.ChatMessages && global.ChatMessages.addMessageHTML) {
            global.ChatMessages.addMessageHTML(html, 'assistant');
        }
    }

    function _downloadFromHistory(sid, fn) {
        if (!sid) return;
        const url = _backend() + '/api/conso-workpaper/' + encodeURIComponent(sid) + '/download';
        fetch(url, { headers: _authHeaders() })
            .then(function (r) {
                if (!r.ok) throw new Error('下载失败 ' + r.status);
                return r.blob().then(function (b) { return { b: b }; });
            })
            .then(function (o) {
                const a = document.createElement('a');
                a.href = URL.createObjectURL(o.b);
                a.download = fn;
                document.body.appendChild(a); a.click(); a.remove();
                setTimeout(function () { URL.revokeObjectURL(a.href); }, 5000);
            })
            .catch(function (e) { if (global.utils && global.utils.toast) global.utils.toast(String(e.message || e), 'error'); });
    }

    global.ConsoMergerStep3 = {
        showCard: showCard,
        _showUploadCardReadOnly: _showUploadCardReadOnly,
        _showResultCardReadOnly: _showResultCardReadOnly,
        _downloadFromHistory: _downloadFromHistory,
    };
})(window);
