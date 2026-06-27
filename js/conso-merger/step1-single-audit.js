/**
 * conso-merger/step1-single-audit.js
 * ─────────────────────────────────────────────────────────
 * Step 1 · 单体财审底稿生成（合并审计专用）
 *
 * 与单体财审流水线的区别：
 *   ① 使用 .xlsx 无宏模板（【单体财审底稿】标准模板_CF_20260417.xlsx）
 *   ② 不输出 PDF（skip_report: true）
 *   ③ 产出 .xlsx 底稿直接供 Step3 合并使用
 *
 * 后端 API（复用现有端点）:
 *   POST /api/upload-and-unpack       → 上传 + 分类
 *   POST /api/run-hybrid-pipeline     → 启动(template_key + skip_report)
 *   GET  /api/status/{task_id}        → 轮询进度
 *   GET  /api/download-pipeline-zip/{task_id} → 下载压缩包
 *
 * 阶段:
 *   A. 上传文件（FileDropBox，科目余额表/序时账/财务报表/上年审计报告）
 *   B. 识别确认 — 显示文件分类 + 公司名/年度确认
 *   C. 执行中 — 进度条 + 步骤日志
 *   D. 完成 — 下载底稿 + 再做一家
 */
(function (global) {
    'use strict';

    var POLL_MS = 2000;
    var CARD_W = 'width:660px;max-width:min(660px,92vw)';

    var state = {
        stage: 'A',
        taskId: null,
        dropBox: null,
        pendingFiles: [],
        classifyResp: null,
        pollTimer: null,
        cardCount: 0,
        // 多主体 ZIP 批量模式
        isMultiEntity: false,
        sessionId: null,
        entities: [],   // [{idx, name, task_id, status, progress, step, done, failed, ...}]
        entityCountLimit: null, // 由 /api/conso-audit/limits 动态加载；0 = 不可用（需 PRO+）
    };

    function _esc(v) {
        return String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;')
            .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }
    function _el(id) { return document.getElementById(id); }
    function _backend() { return (global.ChatInput && global.ChatInput.backendUrl) || ''; }
    function _authHeaders() {
        var h = { Accept: 'application/json' };
        var t = global.utils && global.utils.getToken && global.utils.getToken();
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
    function _container() { return _el('s1-card-body'); }
    function _stopPolling() {
        if (state.pollTimer) { clearInterval(state.pollTimer); state.pollTimer = null; }
    }

    // ─── 文件分类中文映射 ─────────────────────────────
    var CATEGORY_CN = {
        balance: '科目余额表', journal: '序时账', statement: '财务报表',
        financial_statement: '财务报表', prior_report: '上年审计报告',
        prior_audit: '上年审计报告', detail_ledger: '明细账',
        other: '其他',
    };
    var CATEGORY_ICON = {
        balance: '📊', journal: '📒', statement: '📈',
        financial_statement: '📈', prior_report: '📄',
        prior_audit: '📄', detail_ledger: '📋', other: '📎',
    };

    // ============================================================
    //  入口 — 在聊天区插入卡片
    // ============================================================
    function showCard() {
        if (global.ChatInput && global.ChatInput.prepareForNewTask) {
            global.ChatInput.prepareForNewTask('conso-step1');
        }
        var welcome = _el('welcome-screen');
        var wasWelcome = welcome && !welcome.classList.contains('hidden');
        if (global.ChatInput && global.ChatInput.showChatMode) global.ChatInput.showChatMode();
        if (wasWelcome && global.ChatMessages && global.ChatMessages.addMessage) {
            global.ChatMessages.addMessage('📦 启动【单体财审底稿生成】任务（合并 Step1）', 'user');
        }
        // 允许多张卡片共存（每次新建一张）
        state.cardCount++;
        var cardId = 's1-card';
        var bodyId = 's1-card-body';

        var html = ''
            + '<div id="' + cardId + '" class="space-y-0 rounded-2xl border border-emerald-400/20 bg-gradient-to-br from-[#1a1f2e]/95 to-[#12161f]/95 backdrop-blur-xl shadow-2xl overflow-hidden" style="' + CARD_W + '">'
            + '<div class="px-5 py-4 border-b border-emerald-400/10 bg-gradient-to-r from-emerald-500/10 via-teal-500/10 to-emerald-500/10">'
            + '<div class="flex items-center gap-3">'
            + '<span class="text-2xl">📦</span>'
            + '<div class="min-w-0">'
            + '<h3 class="text-base font-semibold text-emerald-200">单体财审底稿 · Step 1</h3>'
            + '<p class="text-xs text-gray-300 mt-0.5">上传一家公司的资料，生成 .xlsx 财审底稿（供 Step3 合并）</p>'
            + '</div>'
            + '<span id="s1-status-badge" class="ml-auto px-2.5 py-0.5 rounded-full text-xs font-medium border bg-emerald-500/15 text-emerald-300 border-emerald-500/30">待上传</span>'
            + '</div></div>'
            + '<div id="' + bodyId + '" class="p-5"></div>'
            + '</div>';

        if (global.ChatMessages && global.ChatMessages.addMessageHTML) {
            global.ChatMessages.addMessageHTML(html, 'assistant');
        }
        _stopPolling();
        _renderStageA();
        _loadEntityCountLimit();
        if (global.ChatMessages && global.ChatMessages.scrollToBottom) global.ChatMessages.scrollToBottom();
    }

    function _setBadge(text, tone) {
        var el = _el('s1-status-badge');
        if (!el) return;
        var map = {
            emerald: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
            sky: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
            amber: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
            red: 'bg-red-500/15 text-red-300 border-red-500/30',
        };
        el.textContent = text;
        el.className = 'ml-auto px-2.5 py-0.5 rounded-full text-xs font-medium border ' + (map[tone] || map.emerald);
    }

    // ============================================================
    //  Stage A: 上传 — FileDropBox（科目余额表/序时账/财务报表/PDF）
    // ============================================================
    function _renderStageA() {
        state.stage = 'A';
        state.dropBox = null;
        state.pendingFiles = [];
        state.taskId = null;
        state.classifyResp = null;
        state.isMultiEntity = false;
        state.sessionId = null;
        state.entities = [];
        _setBadge('待上传', 'emerald');
        var c = _container();
        if (!c) return;
        c.innerHTML = ''
            + '<div class="space-y-4">'
            + '<div class="text-xs text-gray-300 leading-6 bg-white/[0.03] border border-white/8 rounded-xl px-3 py-2.5">'
            + '<div class="font-medium text-white mb-1">📋 一家公司需要的文件</div>'
            + '<ul class="text-[11px] text-gray-300 space-y-0.5 list-disc pl-4">'
            + '<li>科目余额表 <span class="text-gray-300">Excel</span>（<b class="text-rose-300">必需</b>）</li>'
            + '<li>序时账 / 明细账 <span class="text-gray-300">Excel</span>（<b class="text-rose-300">必需</b>）</li>'
            + '<li>财务报表 <span class="text-gray-300">Excel / PDF</span>（<b class="text-rose-300">必需</b>）</li>'
            + '<li>上年审计报告 <span class="text-gray-300">PDF</span>（<b class="text-sky-300">推荐</b>）</li>'
            + '</ul>'
            + '</div>'
            + '<details id="s1-batch-zip-tip" class="rounded-lg border border-sky-500/20 bg-sky-500/5 overflow-hidden">'
            + '<summary class="px-3 py-2 text-[11px] text-sky-300 cursor-pointer list-none flex items-center gap-1.5 hover:bg-sky-500/10 transition-colors">'
            + '<span>💡 也可上传 <b>整合 ZIP</b>（各子文件夹 = 一个主体），自动识别多个主体批量生成底稿</span>'
            + '<span class="ml-auto text-sky-400/60 text-[10px]">查看命名规则 ▾</span>'
            + '</summary>'
            + '<div class="px-3 pb-3 pt-1 text-[11px] font-mono leading-6 text-gray-400 bg-black/20 border-t border-sky-500/15">'
            + '<div class="text-gray-300 font-sans mb-0.5">📁 合并资料.zip</div>'
            + '<div class="pl-3 border-l border-white/8 space-y-0.5">'
            + '<div>1-母公司名称/ <span class="text-emerald-400/80 font-sans">← 序号1 自动识别为母公司</span></div>'
            + '<div>2-子公司A/</div>'
            + '<div>3-子公司B/ ...</div>'
            + '</div>'
            + '<div class="mt-1 text-amber-400/80 font-sans">⚠️ 文件夹命名必须以「序号-」开头，序号1默认为母公司</div>'
            + '</div>'
            + '</details>'
            + '<div id="s1-dropbox-mount"></div>'
            + '<div class="grid grid-cols-2 gap-2.5">'
            + '<label class="text-xs text-gray-300 space-y-1">'
            + '<span>公司名称</span>'
            + '<input id="s1-company" type="text" placeholder="如：深圳市XX科技有限公司" class="w-full px-3 py-2 rounded-lg bg-white/5 border border-white/10 text-sm text-white focus:border-emerald-400/40 focus:outline-none">'
            + '</label>'
            + '<label class="text-xs text-gray-300 space-y-1">'
            + '<span>审计截止日</span>'
            + '<input id="s1-end-date" type="text" value="2026/12/31" class="w-full px-3 py-2 rounded-lg bg-white/5 border border-white/10 text-sm text-white focus:border-emerald-400/40 focus:outline-none">'
            + '</label>'
            + '</div>'
            + '<button id="s1-upload-btn" disabled class="w-full py-3 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 text-white font-semibold text-sm disabled:opacity-30 disabled:cursor-not-allowed hover:opacity-90 transition flex items-center justify-center gap-2">'
            + '<span>📤</span><span id="s1-upload-label">上传并识别</span>'
            + '</button>'
            + '</div>';

        if (!global.FileDropBox) {
            console.error('[S1] FileDropBox 组件未加载');
            return;
        }
        var upBtn = _el('s1-upload-btn');
        var upLbl = _el('s1-upload-label');

        state.dropBox = global.FileDropBox.mount(_el('s1-dropbox-mount'), {
            accept: '.xlsx,.xls,.xlsm,.csv,.zip,.rar,.7z,.pdf',
            multiple: true,
            appendable: true,
            icon: '📊',
            color: 'emerald',
            hint: '点击选择 或 拖拽文件',
            subHint: '支持 Excel / PDF / ZIP 压缩包',
            maxSize: 200 * 1024 * 1024,
            onChange: function (files) {
                state.pendingFiles = files;
                upBtn.disabled = files.length === 0;
                if (upLbl) upLbl.textContent = files.length === 0
                    ? '上传并识别'
                    : '上传并识别（' + files.length + ' 个文件）';
            },
        });

        upBtn.addEventListener('click', _doUpload);
    }

    // ============================================================
    //  上传 → /api/upload-and-unpack（单主体）
    //          或 /api/conso-audit/upload（单个ZIP → 多主体）
    // ============================================================
    function _doUpload() {
        var files = (state.dropBox && state.dropBox.getFiles()) || [];
        if (!files.length) return;

        // 单个 ZIP → 多主体批量模式
        if (files.length === 1 && /\.zip$/i.test(files[0].name)) {
            state.isMultiEntity = true;
            _doUploadMultiEntity(files[0]);
            return;
        }
        state.isMultiEntity = false;

        var upBtn = _el('s1-upload-btn');
        upBtn.disabled = true;
        upBtn.innerHTML = '<span class="inline-block w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></span><span>上传中...</span>';
        _setBadge('上传中', 'sky');

        var form = new FormData();
        files.forEach(function (f) { form.append('files', f, f.name); });

        fetch(_backend() + '/api/upload-and-unpack', {
            method: 'POST',
            headers: _authHeaders(),
            body: form,
        })
            .then(function (r) {
                if (!r.ok) return r.text().then(function (t) { throw new Error('上传失败 (' + r.status + '): ' + t.slice(0, 200)); });
                return r.json();
            })
            .then(function (j) {
                state.taskId = j.task_id;
                state.classifyResp = j;
                _renderStageB(j);
            })
            .catch(function (e) {
                console.error('[S1/upload]', e);
                upBtn.disabled = false;
                upBtn.innerHTML = '<span>📤</span><span>上传并识别</span>';
                _setBadge('上传失败', 'red');
                if (global.utils && global.utils.toast) global.utils.toast(String(e.message || e), 'error');
            });
    }

    // ============================================================
    //  Stage B: 文件分类确认 + 参数
    // ============================================================
    function _renderStageB(resp) {
        state.stage = 'B';
        _setBadge('待确认', 'emerald');
        var c = _container();
        if (!c) return;
        var filesArr = resp.files || [];
        var companyGuess = resp.company_name || '';
        var dateGuess = resp.audit_date || '2024/12/31';

        // 用上传时填写的值覆盖
        var userCompany = (_el('s1-company') && _el('s1-company').value || '').trim();
        var userDate = (_el('s1-end-date') && _el('s1-end-date').value || '').trim();
        if (userCompany) companyGuess = userCompany;
        if (userDate) dateGuess = userDate;

        var fileListHtml = filesArr.map(function (f) {
            var cat = f.category || 'other';
            var icon = CATEGORY_ICON[cat] || '📎';
            var label = f.category_cn || CATEGORY_CN[cat] || cat;
            return '<div class="flex items-center gap-2 text-[11px] text-gray-300">'
                + '<span>' + icon + '</span>'
                + '<span class="truncate flex-1">' + _esc(f.filename) + '</span>'
                + '<span class="text-gray-500">' + label + '</span>'
                + '</div>';
        }).join('');

        c.innerHTML = ''
            + '<div class="space-y-4">'
            + '<div class="rounded-xl border border-white/10 bg-white/[0.03] p-3">'
            + '<div class="text-xs text-gray-300 mb-2">已识别 <span class="text-white font-medium">' + filesArr.length + '</span> 个文件</div>'
            + '<div class="space-y-1 max-h-36 overflow-y-auto">' + fileListHtml + '</div>'
            + '</div>'
            + '<div class="grid grid-cols-2 gap-2.5">'
            + '<label class="text-xs text-gray-300 space-y-1">'
            + '<span>公司名称</span>'
            + '<input id="s1-b-company" type="text" value="' + _esc(companyGuess) + '" class="w-full px-3 py-2 rounded-lg bg-white/5 border border-white/10 text-sm text-white focus:border-emerald-400/40 focus:outline-none">'
            + '</label>'
            + '<label class="text-xs text-gray-300 space-y-1">'
            + '<span>审计截止日</span>'
            + '<input id="s1-b-date" type="text" value="' + _esc(dateGuess) + '" class="w-full px-3 py-2 rounded-lg bg-white/5 border border-white/10 text-sm text-white focus:border-emerald-400/40 focus:outline-none">'
            + '</label>'
            + '</div>'
            + '<button id="s1-start-btn" class="w-full py-3 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 text-white font-semibold text-sm hover:opacity-90 transition flex items-center justify-center gap-2">'
            + '<span>🚀</span><span>启动财审（.xlsx 底稿，无 PDF）</span>'
            + '</button>'
            + '</div>';

        var startBtn = _el('s1-start-btn');
        if (startBtn) startBtn.addEventListener('click', _doStart);
    }

    // ============================================================
    //  启动 → /api/run-hybrid-pipeline (template_key + skip_report)
    // ============================================================
    function _doStart() {
        var tid = state.taskId;
        if (!tid) return;
        var companyName = (_el('s1-b-company').value || '').trim();
        var endDate = (_el('s1-b-date').value || '2024/12/31').trim();
        var btn = _el('s1-start-btn');
        if (btn) {
            btn.disabled = true;
            btn.innerHTML = '<span class="inline-block w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></span><span>启动中...</span>';
        }
        _setBadge('启动中', 'sky');

        fetch(_backend() + '/api/run-hybrid-pipeline', {
            method: 'POST',
            headers: Object.assign({ 'Content-Type': 'application/json' }, _authHeaders()),
            body: JSON.stringify({
                source: 'upload',
                task_id: tid,
                mode: 'pro',
                service_mode: 'audit',
                company_name: companyName,
                audit_end_date: endDate,
                template_key: 'financial_audit_conso',
                skip_report: true,
            }),
        })
            .then(function (r) {
                if (!r.ok) return r.text().then(function (t) { throw new Error('启动失败 (' + r.status + '): ' + t.slice(0, 200)); });
                return r.json();
            })
            .then(function () {
                _renderStageC();
                _startPolling();
            })
            .catch(function (e) {
                console.error('[S1/start]', e);
                if (btn) { btn.disabled = false; btn.innerHTML = '<span>🚀</span><span>启动财审</span>'; }
                _setBadge('启动失败', 'red');
                if (global.utils && global.utils.toast) global.utils.toast(String(e.message || e), 'error');
            });
    }

    // ============================================================
    //  Stage C: 执行中 — 进度条
    // ============================================================
    function _renderStageC() {
        state.stage = 'C';
        _setBadge('执行中', 'sky');
        var c = _container();
        if (!c) return;
        c.innerHTML = ''
            + '<div class="space-y-4">'
            + '<div>'
            + '<div class="flex items-center justify-between text-xs mb-2">'
            + '<span id="s1-step-text" class="text-gray-300 font-medium">准备中...</span>'
            + '<span id="s1-elapsed" class="text-emerald-300 font-mono">00:00.00</span>'
            + '</div>'
            + '<div class="h-2 rounded-full bg-white/5 overflow-hidden">'
            + '<div id="s1-progress-bar" class="h-full bg-gradient-to-r from-emerald-500 to-teal-500 transition-all duration-300" style="width:0%"></div>'
            + '</div>'
            + '<div class="text-[11px] text-gray-500 mt-1.5"><span id="s1-pct">0</span>% · <span id="s1-msg">--</span></div>'
            + '</div>'
            + '<div class="rounded-xl border border-white/10 bg-black/30 max-h-48 overflow-y-auto p-2.5">'
            + '<div id="s1-log-list" class="text-[11px] font-mono text-gray-400 space-y-0.5"></div>'
            + '</div>'
            + '</div>';
        // 启动客户端实时计时器
        if (global.ElapsedTimer) global.ElapsedTimer.start('s1-elapsed');
    }

    function _startPolling() {
        _stopPolling();
        var tid = state.taskId;
        if (!tid) return;
        function tick() {
            fetch(_backend() + '/api/status/' + encodeURIComponent(tid), {
                headers: _authHeaders(),
            })
                .then(function (r) { return r.ok ? r.json() : null; })
                .then(function (j) {
                    if (!j) return;
                    _applyProgress(j);
                    if (j.status === 'completed' || j.status === 'partial') {
                        _stopPolling();
                        _renderStageD(j);
                    } else if (j.status === 'failed') {
                        _stopPolling();
                        _renderStageError(j);
                    }
                })
                .catch(function (e) { console.warn('[S1/poll]', e); });
        }
        tick();
        state.pollTimer = setInterval(tick, POLL_MS);
    }

    function _applyProgress(j) {
        var stepEl = _el('s1-step-text');
        var pctEl = _el('s1-pct');
        var msgEl = _el('s1-msg');
        var barEl = _el('s1-progress-bar');
        var logEl = _el('s1-log-list');
        if (stepEl) stepEl.textContent = j.current_step || '';
        if (pctEl) pctEl.textContent = j.progress || 0;
        if (msgEl) msgEl.textContent = j.current_step || '';
        if (barEl) barEl.style.width = (j.progress || 0) + '%';
        // elapsed 由 ElapsedTimer 客户端实时驱动, 不从后端覆盖
        if (logEl && j.messages && j.messages.length) {
            logEl.innerHTML = j.messages.map(function (m) {
                return '<div class="leading-5">' + _esc(m) + '</div>';
            }).join('');
            logEl.scrollTop = logEl.scrollHeight;
        }
    }

    // ============================================================
    //  Stage D: 完成
    // ============================================================
    function _renderStageD(j) {
        state.stage = 'D';
        if (global.ElapsedTimer) global.ElapsedTimer.stop('s1-elapsed');
        _setBadge('已完成', 'emerald');
        var c = _container();
        if (!c) return;
        var company = j.company_name || '';
        var elapsed = _fmtElapsed(j.elapsed_seconds || (j.timing && j.timing.total_seconds) || 0);

        // 找到底稿文件名
        var wpFile = '';
        var outFiles = j.output_files || [];
        for (var i = 0; i < outFiles.length; i++) {
            if (outFiles[i].type === 'workpaper') {
                wpFile = outFiles[i].name || outFiles[i].filename || '';
                break;
            }
        }

        c.innerHTML = ''
            + '<div class="space-y-4">'
            + '<div class="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-center">'
            + '<div class="text-3xl mb-2">✅</div>'
            + '<div class="text-sm font-semibold text-emerald-200">'
            + _esc(company) + ' 底稿已生成（耗时 ' + elapsed + '）'
            + '</div>'
            + (wpFile ? '<div class="text-[11px] text-emerald-300/80 mt-1 break-all">' + _esc(wpFile) + '</div>' : '')
            + '</div>'
            + '<div class="grid grid-cols-2 gap-2.5">'
            + '<button id="s1-download-btn" class="py-3 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 text-white font-semibold text-sm hover:opacity-90 transition flex items-center justify-center gap-2">'
            + '<span>⬇️</span><span>下载底稿包</span>'
            + '</button>'
            + '<button id="s1-new-btn" class="py-3 rounded-xl bg-white/10 hover:bg-white/15 text-gray-200 font-medium text-sm transition flex items-center justify-center gap-2 border border-white/10">'
            + '<span>➕</span><span>再做一家</span>'
            + '</button>'
            + '</div>'
            + '</div>';

        var dlBtn = _el('s1-download-btn');
        if (dlBtn) dlBtn.addEventListener('click', _doDownload);
        var newBtn = _el('s1-new-btn');
        if (newBtn) newBtn.addEventListener('click', function () {
            // 不复用卡片，新开一张
            showCard();
        });
    }

    function _doDownload() {
        var tid = state.taskId;
        if (!tid) return;
        var url = _backend() + '/api/download-pipeline-zip/' + encodeURIComponent(tid);
        fetch(url, { headers: _authHeaders() })
            .then(function (r) {
                if (!r.ok) throw new Error('下载失败 ' + r.status);
                var cd = r.headers.get('Content-Disposition') || '';
                var m = cd.match(/filename\*?=(?:UTF-8'')?([^;]+)/i);
                var name = '';
                if (m) try { name = decodeURIComponent(m[1].replace(/^"|"$/g, '')); } catch (_) { name = m[1]; }
                return r.blob().then(function (b) { return { b: b, name: name }; });
            })
            .then(function (o) {
                var a = document.createElement('a');
                a.href = URL.createObjectURL(o.b);
                a.download = o.name || 'step1-workpaper.zip';
                document.body.appendChild(a);
                a.click();
                a.remove();
                setTimeout(function () { URL.revokeObjectURL(a.href); }, 5000);
            })
            .catch(function (e) {
                if (global.utils && global.utils.toast) global.utils.toast(String(e.message || e), 'error');
            });
    }

    // ============================================================
    //  Stage Error
    // ============================================================
    function _renderStageError(j) {
        if (global.ElapsedTimer) global.ElapsedTimer.stop('s1-elapsed');
        _setBadge('失败', 'red');
        var c = _container();
        if (!c) return;
        c.innerHTML = ''
            + '<div class="space-y-3">'
            + '<div class="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-200">'
            + '<div class="font-semibold mb-1">❌ 财审失败</div>'
            + '<div class="font-mono text-[11px] break-all leading-5">' + _esc(j.error || j.current_step || '未知错误') + '</div>'
            + '</div>'
            + '<button id="s1-retry-btn" class="w-full py-3 rounded-xl bg-white/10 hover:bg-white/15 text-gray-200 font-medium text-sm transition flex items-center justify-center gap-2 border border-white/10">'
            + '<span>🔄</span><span>重新上传</span></button>'
            + '</div>';
        var retryBtn = _el('s1-retry-btn');
        if (retryBtn) retryBtn.addEventListener('click', function () {
            _renderStageA();
        });
    }

    // ============================================================
    //  多主体 ZIP 批量模式
    // ============================================================

    function _cleanEntityName(raw) {
        var s = raw.trim();
        s = s.replace(/^\d{1,3}[-._、\s]+/, '');
        s = s.replace(/[-_\s]*(资料|数据|财务资料|财务|文件|材料|档案|报告|底稿)\s*$/, '');
        s = s.replace(/[（(]\d{4}[）)]\s*$/, '');
        return s.trim() || raw.trim();
    }

    function _doUploadMultiEntity(file) {
        var upBtn = _el('s1-upload-btn');
        if (upBtn) {
            upBtn.disabled = true;
            upBtn.innerHTML = '<span class="inline-block w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></span><span>识别主体中...</span>';
        }
        _setBadge('识别中', 'sky');

        var userDate = (_el('s1-end-date') && _el('s1-end-date').value || '').trim();

        var form = new FormData();
        form.append('zip_file', file, file.name);
        form.append('mode', 'pro');
        form.append('parallel_limit', '2');

        fetch(_backend() + '/api/conso-audit/upload', {
            method: 'POST',
            headers: _authHeaders(),
            body: form,
        })
            .then(function (r) {
                if (!r.ok) {
                    return r.json().catch(function () { return { detail: 'ZIP识别失败 (' + r.status + ')' }; })
                        .then(function (body) {
                            var err = new Error((body && body.detail) || 'ZIP识别失败 (' + r.status + ')');
                            err.status = r.status;
                            throw err;
                        });
                }
                return r.json();
            })
            .then(function (j) {
                state.sessionId = j.session_id;
                state.entities = (j.detected_entities || []).map(function (e) {
                    return {
                        idx: e.idx,
                        name: _cleanEntityName(e.name || ''),
                        rawName: e.name || '',
                        task_id: null,
                        status: 'pending',
                        progress: 0,
                        step: '',
                        done: false,
                        failed: false,
                        outputFiles: [],
                        has_balance: e.has_balance,
                        has_journal: e.has_journal,
                        has_statement: e.has_statement,
                        has_prior_report: e.has_prior_report,
                    };
                });
                var defaultDate = userDate || (j.audit_year ? j.audit_year + '/12/31' : '2024/12/31');
                _renderStageBMulti(j, defaultDate);
            })
            .catch(function (e) {
                console.error('[S1/uploadMulti]', e);
                if (upBtn) { upBtn.disabled = false; upBtn.innerHTML = '<span>📤</span><span>上传并识别</span>'; }
                if (e.status === 403) {
                    _setBadge('套餐受限', 'amber');
                    var c = _container();
                    if (c) {
                        var banner = document.createElement('div');
                        banner.className = 'mt-3 rounded-xl border border-amber-400/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-200 flex items-start gap-2.5';
                        banner.innerHTML = '🔒 <div><b class="text-amber-100">批量模式套餐限制</b>'
                            + '<div class="mt-0.5 text-amber-300/80">' + _esc(e.message)
                            + '<br>专业版（PRO）≤ 5家 · 尊享版（PREMIUM）≤ 50家 · 旗舰版（TEAM）≤ 100家。</div></div>';
                        c.appendChild(banner);
                    }
                    return;
                }
                _setBadge('识别失败', 'red');
                if (global.utils && global.utils.toast) global.utils.toast(String(e.message || e), 'error');
            });
    }

    // ============================================================
    //  套餐主体数上限 — 从 /api/conso-audit/limits 动态加载
    // ============================================================
    function _loadEntityCountLimit() {
        fetch(_backend() + '/api/conso-audit/limits', { headers: _authHeaders() })
            .then(function (r) { return r.ok ? r.json() : null; })
            .then(function (body) {
                if (!body) return;
                state.entityCountLimit = typeof body.entity_count_limit === 'number'
                    ? body.entity_count_limit : 0;
                var tip = _el('s1-batch-zip-tip');
                if (!tip) return;
                var sumEl = tip.querySelector('summary span:first-child');
                if (!sumEl) return;
                if (state.entityCountLimit === 0) {
                    // 无权限：更新提示样式为锁定
                    tip.className = tip.className.replace('border-sky-500/20', 'border-amber-500/20')
                        .replace('bg-sky-500/5', 'bg-amber-500/5');
                    var sumFull = tip.querySelector('summary');
                    if (sumFull) sumFull.className = sumFull.className.replace('text-sky-300', 'text-amber-300/70');
                    sumEl.innerHTML = '🔒 <b>整合 ZIP 批量模式</b>（需专业版及以上：PRO≤5家 · PREMIUM≤50家 · TEAM≤100家）';
                } else {
                    sumEl.innerHTML = '💡 也可上传 <b>整合 ZIP</b>（各子文件夹 = 一个主体），批量生成底稿'
                        + '（当前套餐上限 <b class="text-sky-200">' + state.entityCountLimit + '</b> 家）';
                }
            })
            .catch(function (err) { console.warn('[S1/limits]', err); });
    }

    function _renderStageBMulti(resp, defaultDate) {
        state.stage = 'B_MULTI';
        _setBadge('待确认', 'emerald');
        var c = _container();
        if (!c) return;
        var entities = state.entities;
        var warnings = resp.root_warnings || [];

        var rowsHtml = entities.map(function (e) {
            var icons = '';
            if (e.has_balance) icons += '<span title="余额表">📊</span>';
            if (e.has_journal) icons += '<span title="序时账">📒</span>';
            if (e.has_statement) icons += '<span title="报表">📈</span>';
            if (e.has_prior_report) icons += '<span title="上年报告">📄</span>';
            return '<tr class="border-b border-white/5 last:border-0">'
                + '<td class="py-1.5 pr-2 text-gray-500 text-center text-[11px]">' + (e.idx + 1) + '</td>'
                + '<td class="py-1.5 pr-2"><input type="text" value="' + _esc(e.name) + '" data-idx="' + e.idx + '" class="ename-input w-full px-2 py-1 rounded bg-white/5 border border-white/10 text-xs text-white focus:border-emerald-400/40 focus:outline-none"></td>'
                + '<td class="py-1.5 text-[11px] text-gray-400 whitespace-nowrap">' + (icons || '<span class="text-gray-600">—</span>') + '</td>'
                + '</tr>';
        }).join('');

        var warnHtml = warnings.length
            ? '<div class="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-300">'
            + warnings.map(function (w) { return '⚠️ ' + _esc(w); }).join('<br>') + '</div>'
            : '';

        c.innerHTML = ''
            + '<div class="space-y-4">'
            + '<div class="rounded-xl border border-white/10 bg-white/[0.03] p-3">'
            + '<div class="text-xs text-gray-400 mb-2.5">已识别 <span class="font-semibold text-white">' + entities.length + '</span> 个主体（可编辑名称）</div>'
            + '<table class="w-full text-xs"><thead><tr class="text-gray-500 text-[11px] border-b border-white/5">'
            + '<th class="pb-1 pr-2 font-normal text-center w-6">#</th>'
            + '<th class="pb-1 pr-2 font-normal text-left">主体名称</th>'
            + '<th class="pb-1 font-normal text-left">文件</th>'
            + '</tr></thead><tbody>' + rowsHtml + '</tbody></table>'
            + '</div>'
            + warnHtml
            + '<label class="text-xs text-gray-300 space-y-1 block">'
            + '<span>统一审计截止日</span>'
            + '<input id="s1-multi-date" type="text" value="' + _esc(defaultDate) + '" class="w-full px-3 py-2 rounded-lg bg-white/5 border border-white/10 text-sm text-white focus:border-emerald-400/40 focus:outline-none">'
            + '</label>'
            + '<button id="s1-start-multi-btn" class="w-full py-3 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 text-white font-semibold text-sm hover:opacity-90 transition flex items-center justify-center gap-2">'
            + '<span>🚀</span><span>批量启动 ' + entities.length + ' 家财审</span>'
            + '</button>'
            + '</div>';

        c.querySelectorAll('.ename-input').forEach(function (input) {
            input.addEventListener('change', function () {
                var idx = parseInt(input.getAttribute('data-idx'), 10);
                var ent = state.entities.find(function (e) { return e.idx === idx; });
                if (ent) ent.name = input.value.trim() || ent.rawName;
            });
        });

        var startBtn = _el('s1-start-multi-btn');
        if (startBtn) startBtn.addEventListener('click', _doStartMulti);
    }

    /**
     * 并发信号量：最多同时执行 concurrency 个任务函数，剩余排队
     * @param {number} concurrency - 最大并发数
     * @param {Function[]} taskFns  - 每个元素是返回 Promise 的工厂函数
     * @returns {Promise<any[]>}
     */
    function _pLimit(concurrency, taskFns) {
        return new Promise(function (resolve) {
            var total = taskFns.length;
            if (total === 0) return resolve([]);
            var results = new Array(total);
            var running = 0;
            var nextIdx = 0;

            function launch() {
                while (running < concurrency && nextIdx < total) {
                    (function (i) {
                        running++;
                        taskFns[i]().then(function (r) {
                            results[i] = r;
                        }).catch(function (err) {
                            results[i] = { error: err };
                        }).finally(function () {
                            running--;
                            if (nextIdx < total) {
                                launch();
                            } else if (running === 0) {
                                resolve(results);
                            }
                        });
                    })(nextIdx++);
                }
            }
            launch();
        });
    }

    function _doStartMulti() {
        var sid = state.sessionId;
        if (!sid) return;
        var endDate = (_el('s1-multi-date') && _el('s1-multi-date').value || '2024/12/31').trim();
        var btn = _el('s1-start-multi-btn');
        if (btn) {
            btn.disabled = true;
            btn.innerHTML = '<span class="inline-block w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></span><span>准备任务中...</span>';
        }
        _setBadge('准备中', 'sky');

        fetch(_backend() + '/api/conso-audit/' + encodeURIComponent(sid) + '/create-single-tasks', {
            method: 'POST',
            headers: Object.assign({ 'Content-Type': 'application/json' }, _authHeaders()),
            body: JSON.stringify({ audit_end_date: endDate }),
        })
            .then(function (r) {
                if (!r.ok) return r.text().then(function (t) { throw new Error('创建任务失败 (' + r.status + '): ' + t.slice(0, 200)); });
                return r.json();
            })
            .then(function (j) {
                var effectiveDate = j.audit_end_date || endDate;
                // 将后端分配的 task_id 回填到 entities
                (j.tasks || []).forEach(function (t) {
                    var ent = state.entities.find(function (e) { return e.idx === t.idx; });
                    if (ent) ent.task_id = t.task_id;
                });

                // 按计划并发上限分批启动（默认3，和服务端 ConcurrencyGuard PRO 一致）
                var BATCH_CONCURRENT = (state.parallelLimit || 3);
                var valid = state.entities.filter(function (e) { return e.task_id; });
                return _pLimit(BATCH_CONCURRENT, valid.map(function (e) {
                    return function () {
                        // 拼接输出用公司名：如果用户没输入序号前缀，自动拼 "{idx+1}-{name}"
                        var outName = e.name;
                        if (!/^\d{1,3}\s*[-－]/.test(outName)) {
                            outName = (e.idx + 1) + '-' + outName;
                        }
                        return fetch(_backend() + '/api/run-hybrid-pipeline', {
                            method: 'POST',
                            headers: Object.assign({ 'Content-Type': 'application/json' }, _authHeaders()),
                            body: JSON.stringify({
                                source: 'upload',
                                task_id: e.task_id,
                                mode: 'pro',
                                service_mode: 'audit',
                                company_name: outName,
                                audit_end_date: effectiveDate,
                                template_key: 'financial_audit_conso',
                                skip_report: true,
                            }),
                        }).then(function (r) {
                            if (!r.ok) return r.text().then(function (t) {
                                e.status = 'failed'; e.step = '启动失败: ' + t.slice(0, 80);
                            });
                            e.status = 'running';
                        }).catch(function (err) {
                            e.status = 'failed'; e.step = String(err.message || err);
                        });
                    };
                }));
            })
            .then(function () {
                _renderStageCMulti();
                _startPollingMulti();
            })
            .catch(function (e) {
                console.error('[S1/startMulti]', e);
                if (btn) { btn.disabled = false; btn.innerHTML = '<span>🚀</span><span>批量启动</span>'; }
                _setBadge('启动失败', 'red');
                if (global.utils && global.utils.toast) global.utils.toast(String(e.message || e), 'error');
            });
    }

    function _renderStageCMulti() {
        state.stage = 'C_MULTI';
        _setBadge('执行中', 'sky');
        var c = _container();
        if (!c) return;

        var rows = state.entities.map(function (e) {
            var initStep = e.status === 'failed'
                ? '<span class="text-red-400">启动失败</span>'
                : '准备中...';
            return '<tr id="s1-ent-row-' + e.idx + '" class="border-b border-white/5 last:border-0">'
                + '<td class="py-2 pr-3 text-xs text-gray-200 font-medium truncate" style="max-width:180px">' + _esc(e.name) + '</td>'
                + '<td class="py-2 pr-3" style="min-width:110px">'
                + '<div class="h-1.5 rounded-full bg-white/10 overflow-hidden"><div id="s1-bar-' + e.idx + '" class="h-full bg-gradient-to-r from-emerald-500 to-teal-500 transition-all duration-300" style="width:0%"></div></div>'
                + '<div class="text-[10px] text-gray-500 mt-0.5"><span id="s1-pct-' + e.idx + '">0</span>%</div>'
                + '</td>'
                + '<td class="py-2 text-[11px] text-gray-400 truncate" style="max-width:160px" id="s1-step-' + e.idx + '">' + initStep + '</td>'
                + '</tr>';
        }).join('');

        c.innerHTML = ''
            + '<div class="space-y-3">'
            + '<div class="flex items-center justify-between">'
            + '<span class="text-xs text-gray-300">批量执行进度（' + state.entities.length + ' 家）</span>'
            + '<span id="s1-multi-elapsed" class="text-xs text-emerald-300 font-mono">00:00.00</span>'
            + '</div>'
            + '<div class="rounded-xl border border-white/10 bg-white/[0.03] overflow-hidden px-2">'
            + '<table class="w-full text-xs"><tbody>' + rows + '</tbody></table>'
            + '</div>'
            + '</div>';

        if (global.ElapsedTimer) global.ElapsedTimer.start('s1-multi-elapsed');
    }

    function _startPollingMulti() {
        _stopPolling();
        function tick() {
            var active = state.entities.filter(function (e) { return e.task_id && !e.done && !e.failed; });
            if (!active.length) {
                _stopPolling();
                if (global.ElapsedTimer) global.ElapsedTimer.stop('s1-multi-elapsed');
                _renderStageDMulti();
                return;
            }
            active.forEach(function (e) {
                fetch(_backend() + '/api/status/' + encodeURIComponent(e.task_id), {
                    headers: _authHeaders(),
                })
                    .then(function (r) { return r.ok ? r.json() : null; })
                    .then(function (j) {
                        if (!j) return;
                        e.progress = j.progress || 0;
                        e.step = j.current_step || '';
                        var barEl = _el('s1-bar-' + e.idx);
                        var pctEl = _el('s1-pct-' + e.idx);
                        var stepEl = _el('s1-step-' + e.idx);
                        if (barEl) barEl.style.width = e.progress + '%';
                        if (pctEl) pctEl.textContent = e.progress;
                        if (stepEl) stepEl.textContent = e.step;

                        if (j.status === 'completed' || j.status === 'partial') {
                            e.done = true; e.status = 'completed';
                            e.outputFiles = j.output_files || [];
                            if (barEl) barEl.style.width = '100%';
                            if (pctEl) pctEl.textContent = '100';
                            if (stepEl) stepEl.innerHTML = '<span class="text-emerald-400">✅ 完成</span>';
                        } else if (j.status === 'failed') {
                            e.failed = true; e.status = 'failed';
                            e.errorMsg = j.error || j.current_step || '未知错误';
                            if (stepEl) stepEl.innerHTML = '<span class="text-red-400">❌ ' + _esc(e.errorMsg) + '</span>';
                        }

                        var allDone = state.entities.every(function (en) { return en.done || en.failed || !en.task_id; });
                        if (allDone) {
                            _stopPolling();
                            if (global.ElapsedTimer) global.ElapsedTimer.stop('s1-multi-elapsed');
                            _renderStageDMulti();
                        }
                    })
                    .catch(function (err) { console.warn('[S1/pollMulti]', e.name, err); });
            });
        }
        tick();
        state.pollTimer = setInterval(tick, POLL_MS);
    }

    function _doDownloadEntity(taskId, name) {
        var url = _backend() + '/api/download-pipeline-zip/' + encodeURIComponent(taskId);
        fetch(url, { headers: _authHeaders() })
            .then(function (r) {
                if (!r.ok) throw new Error('下载失败 ' + r.status);
                return r.blob().then(function (b) { return b; });
            })
            .then(function (blob) {
                var a = document.createElement('a');
                a.href = URL.createObjectURL(blob);
                a.download = name + '.zip';
                document.body.appendChild(a);
                a.click();
                a.remove();
                setTimeout(function () { URL.revokeObjectURL(a.href); }, 5000);
            })
            .catch(function (e) {
                if (global.utils && global.utils.toast) global.utils.toast(String(e.message || e), 'error');
            });
    }

    function _renderStageDMulti() {
        state.stage = 'D_MULTI';
        var FOLD_LIMIT = 8;
        var doneCount = state.entities.filter(function (e) { return e.done; }).length;
        var failCount = state.entities.filter(function (e) { return e.failed; }).length;
        _setBadge(failCount ? '部分完成' : '全部完成', failCount ? 'amber' : 'emerald');
        var c = _container();
        if (!c) return;

        var allEnts = state.entities.filter(function (e) { return e.task_id; });
        var needFold = allEnts.length > FOLD_LIMIT;

        // ── 顶部统计横幅 ──────────────────────────────────
        var statHtml;
        if (failCount === 0) {
            statHtml = '<div class="rounded-xl border border-emerald-500/25 bg-gradient-to-br from-emerald-900/30 to-gray-900/40 p-4">'
                + '<div class="flex items-center gap-3">'
                + '<div class="w-10 h-10 rounded-full bg-emerald-500/20 flex items-center justify-center text-xl shrink-0">✅</div>'
                + '<div>'
                + '<div class="text-sm font-semibold text-emerald-200">' + doneCount + ' 家全部完成</div>'
                + '<div class="text-[11px] text-gray-400 mt-0.5">各主体底稿已就绪，可逐一下载，或导入 Step 3 合并</div>'
                + '</div></div></div>';
        } else {
            statHtml = '<div class="rounded-xl border border-amber-500/25 bg-gradient-to-br from-amber-900/20 to-gray-900/40 p-4">'
                + '<div class="flex items-center gap-3">'
                + '<div class="w-10 h-10 rounded-full bg-amber-500/20 flex items-center justify-center text-xl shrink-0">⚠️</div>'
                + '<div>'
                + '<div class="text-sm font-semibold text-amber-200">' + doneCount + ' 家完成 · <span class="text-red-300">' + failCount + ' 家失败</span></div>'
                + '<div class="text-[11px] text-gray-400 mt-0.5">已完成主体可立即下载，失败主体请检查资料后重试</div>'
                + '</div></div></div>';
        }

        // ── 失败主体详情卡 ─────────────────────────────────
        var failBannerHtml = '';
        if (failCount > 0) {
            var failItems = state.entities.filter(function (e) { return e.failed; }).map(function (e) {
                return '<div class="flex items-start gap-2 py-1.5 border-b border-red-500/10 last:border-0">'
                    + '<span class="text-red-400 text-xs shrink-0 mt-0.5">❌</span>'
                    + '<div class="min-w-0">'
                    + '<span class="text-xs text-red-200 font-medium">' + _esc(e.name) + '</span>'
                    + (e.errorMsg ? '<div class="text-[11px] text-red-300/60 mt-0.5 leading-4">' + _esc(e.errorMsg) + '</div>' : '')
                    + '</div></div>';
            }).join('');
            failBannerHtml = '<div class="rounded-xl border border-red-500/30 bg-red-500/[0.06] p-3">'
                + '<div class="flex items-center gap-2 mb-2">'
                + '<span class="text-sm">⛔</span>'
                + '<span class="text-xs font-semibold text-red-300">' + failCount + ' 家失败 — 请检查以下主体的资料</span>'
                + '</div>'
                + '<div>' + failItems + '</div>'
                + '</div>';
        }

        // ── 实体行构建器 ──────────────────────────────────
        function _buildRow(e) {
            var isDone = e.done;
            var isFailed = e.failed;
            var dot = isDone
                ? '<span class="inline-block w-1.5 h-1.5 rounded-full bg-emerald-400 mr-1"></span>'
                : (isFailed ? '<span class="inline-block w-1.5 h-1.5 rounded-full bg-red-400 mr-1"></span>' : '');
            var statusHtml = isDone
                ? '<span class="inline-flex items-center text-emerald-400">' + dot + '完成</span>'
                : (isFailed
                    ? '<span class="inline-flex items-center text-red-400">' + dot + '失败</span>'
                    : '<span class="text-gray-500">跳过</span>');
            var dlBtnHtml = isDone
                ? '<button data-taskid="' + _esc(e.task_id) + '" data-name="' + _esc(e.name) + '"'
                + ' class="s1-dl-ent-btn inline-flex items-center gap-1 text-[11px] px-2.5 py-1 rounded-lg'
                + ' bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/35 border border-emerald-500/25 transition-colors cursor-pointer">'
                + '<svg class="w-3 h-3 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"/></svg>'
                + '<span>下载</span></button>'
                : (isFailed ? '<span class="text-[11px] text-red-400/40">—</span>' : '');
            var rowBg = isFailed ? ' bg-red-500/[0.03]' : '';
            return '<tr class="border-b border-white/5 last:border-0' + rowBg + '">'
                + '<td class="py-2 pl-3 pr-3 text-xs text-gray-200 truncate" style="max-width:180px">' + _esc(e.name) + '</td>'
                + '<td class="py-2 pr-3 text-[11px] whitespace-nowrap">' + statusHtml + '</td>'
                + '<td class="py-2 pr-3">' + dlBtnHtml + '</td>'
                + '</tr>';
        }

        var visRows = allEnts.slice(0, FOLD_LIMIT).map(_buildRow).join('');
        var hidRows = needFold ? allEnts.slice(FOLD_LIMIT).map(_buildRow).join('') : '';
        var extraCount = allEnts.length - FOLD_LIMIT;

        var tableHtml = '<div class="rounded-xl border border-white/10 bg-white/[0.03] overflow-hidden">'
            + '<table class="w-full text-xs">'
            + '<thead><tr class="text-gray-500 text-[11px] border-b border-white/5">'
            + '<th class="py-2 pl-3 pr-3 font-normal text-left">主体</th>'
            + '<th class="py-2 pr-3 font-normal text-left">状态</th>'
            + '<th class="py-2 pr-3 font-normal text-left">操作</th>'
            + '</tr></thead>'
            + '<tbody id="s1-dm-vis">' + visRows + '</tbody>'
            + (needFold ? '<tbody id="s1-dm-hid" style="display:none">' + hidRows + '</tbody>' : '')
            + '</table>'
            + (needFold
                ? '<button id="s1-dm-fold" class="w-full py-2 text-[11px] text-sky-400 hover:text-sky-300 border-t border-white/5 bg-white/[0.015] hover:bg-white/5 transition-colors">'
                + '展开全部 ' + extraCount + ' 家 ▾</button>'
                : '')
            + '</div>';

        // ── 组装 ───────────────────────────────────────────
        c.innerHTML = '<div class="space-y-3">'
            + statHtml
            + failBannerHtml
            + tableHtml
            + (doneCount > 0
                ? '<button id="s1-dl-all-btn" class="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-medium text-sm transition flex items-center justify-center gap-2 shadow-lg shadow-emerald-600/20">'
                + '<svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"/></svg>'
                + '<span>下载全部底稿</span></button>'
                : '')
            + '<button id="s1-new-multi-btn" class="w-full py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-gray-400 text-xs border border-white/10 flex items-center justify-center gap-1.5 transition">'
            + '<span>➕</span><span>重新上传</span></button>'
            + '</div>';

        // ── 事件绑定 ──────────────────────────────────────
        c.querySelectorAll('.s1-dl-ent-btn').forEach(function (btn) {
            btn.addEventListener('click', function () {
                _doDownloadEntity(btn.getAttribute('data-taskid'), btn.getAttribute('data-name'));
            });
        });

        var foldBtn = _el('s1-dm-fold');
        if (foldBtn) {
            var _expanded = false;
            foldBtn.addEventListener('click', function () {
                _expanded = !_expanded;
                var hid = document.getElementById('s1-dm-hid');
                if (hid) hid.style.display = _expanded ? '' : 'none';
                foldBtn.textContent = _expanded ? '收起 ▴' : ('展开全部 ' + extraCount + ' 家 ▾');
            });
        }

        var dlAllBtn = _el('s1-dl-all-btn');
        if (dlAllBtn) {
            dlAllBtn.addEventListener('click', function () {
                var dones = state.entities.filter(function (e) { return e.done && e.task_id; });
                if (!dones.length) return;
                dlAllBtn.disabled = true;
                dlAllBtn.innerHTML = '<span class="inline-block w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></span><span>打包中...</span>';

                fetch(_backend() + '/api/download-batch-structured', {
                    method: 'POST',
                    headers: Object.assign({ 'Content-Type': 'application/json' }, _authHeaders()),
                    body: JSON.stringify({ task_ids: dones.map(function (e) { return e.task_id; }) }),
                })
                    .then(function (r) {
                        if (!r.ok) return r.text().then(function (t) { throw new Error('打包失败 (' + r.status + '): ' + t.slice(0, 200)); });
                        var cd = r.headers.get('Content-Disposition') || '';
                        var m = cd.match(/filename\*?=(?:UTF-8'')?([^;]+)/i);
                        var fname = '财审底稿汇总.zip';
                        if (m) { try { fname = decodeURIComponent(m[1].replace(/^"|"$/g, '')); } catch (_) { fname = m[1]; } }
                        return r.blob().then(function (b) { return { b: b, name: fname }; });
                    })
                    .then(function (o) {
                        var a = document.createElement('a');
                        a.href = URL.createObjectURL(o.b);
                        a.download = o.name;
                        document.body.appendChild(a);
                        a.click();
                        a.remove();
                        setTimeout(function () { URL.revokeObjectURL(a.href); }, 5000);
                        dlAllBtn.disabled = false;
                        dlAllBtn.innerHTML = '<svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"/></svg><span>下载全部底稿</span>';
                    })
                    .catch(function (e) {
                        console.error('[S1/dlAll]', e);
                        dlAllBtn.disabled = false;
                        dlAllBtn.innerHTML = '<svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"/></svg><span>下载全部底稿</span>';
                        if (global.utils && global.utils.toast) global.utils.toast(String(e.message || e), 'error');
                    });
            });
        }

        var newBtn = _el('s1-new-multi-btn');
        if (newBtn) newBtn.addEventListener('click', function () { showCard(); });
    }

    global.ConsoMergerStep1 = { showCard: showCard };
})(window);
