/**
 * 财税联审模块 — 欢迎页药丸 → 任务卡片 → 上传 → 启动流水线
 *
 * 交互流程:
 *   1. 用户点击咨询欢迎页 "📋💰 财审+税审联合出底稿" 药丸
 *   2. 隐藏欢迎页 → 聊天区渲染任务卡片（标题+说明+拖拽上传区+启动按钮）
 *   3. 用户拖拽/选择文件 → 显示文件列表
 *   4. 点击"启动引擎" → 上传至 /api/upload-and-unpack → 弹出 AuditConfirm 确认卡
 *
 * @version 1.0.0 | 2026-03-28
 */

const AuditAndTaxModule = {

    /** 当前待上传的文件 */
    _pendingFiles: [],

    // ──────────────────────────────────────────────────────────
    // ① 显示任务卡片
    // ──────────────────────────────────────────────────────────

    showTaskCard() {
        console.log('[AuditAndTax] showTaskCard');

        // ⭐ 清理上一个任务的全局状态（防止文件/任务串漏）
        window.ChatInput?.prepareForNewTask?.('audit_and_tax');
        this._pendingFiles = [];

        // 先切换到聊天模式（确保消息区可见）
        const welcomeScreen = document.getElementById('welcome-screen');
        const isWelcomeVisible = welcomeScreen && !welcomeScreen.classList.contains('hidden');
        window.ChatInput?.showChatMode?.();
        welcomeScreen?.classList.add('hidden');
        document.getElementById('messages-container')?.classList.remove('hidden');

        // 用户气泡
        if (isWelcomeVisible) {
            window.ChatMessages?.addMessage?.('📋💰 生成财审+税审底稿', 'user');
        }

        // 设置服务模式
        if (window.ChatInput?.setServiceMode) {
            window.ChatInput.setServiceMode('audit_and_tax');
        }

        const cardId = 'aat-upload-' + Date.now();

        const cardHtml = `
        <div id="${cardId}" class="aat-upload-card space-y-4 p-5 rounded-2xl border border-white/20 bg-gradient-to-br from-white/10 to-white/5 oc-upload-card" style="width:620px;max-width:min(620px,92vw)">
            <!-- 标题栏 -->
            <div class="flex items-center justify-between pb-3 border-b border-white/10">
                <div class="flex items-center gap-2">
                    <span class="text-xl">📋💰</span>
                    <span class="font-semibold text-lg">财税联审底稿</span>
                </div>
                <span class="aat-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium bg-amber-500/20 text-amber-300 border border-amber-400/30 oc-badge-amber">⭐ 旗舰版专属</span>
            </div>

            <!-- 流程说明 -->
            <div class="text-xs text-gray-300 space-y-2 leading-relaxed">
                <p class="text-white font-medium text-sm">🔄 一次上传，两份底稿：</p>
                <div class="flex items-center gap-2 text-sm text-gray-300">
                    <span class="flex items-center gap-1"><span class="text-blue-400">①</span> 上传文件</span>
                    <span class="text-gray-600">→</span>
                    <span class="flex items-center gap-1"><span class="text-emerald-400">②</span> 预审+清洗</span>
                    <span class="text-gray-600">→</span>
                    <span class="flex items-center gap-1"><span class="text-blue-400">③</span> 财审底稿</span>
                    <span class="text-gray-600">→</span>
                    <span class="flex items-center gap-1"><span class="text-amber-400">④</span> 税审底稿</span>
                </div>
                <div class="space-y-0.5 mt-1">
                    <div class="flex items-start gap-2">
                        <span class="text-violet-400 flex-shrink-0">✦</span>
                        <span>引擎先生成 <span class="text-blue-300 font-medium">财审底稿</span>，通过门控后自动继续 <span class="text-amber-300 font-medium">税审底稿</span></span>
                    </div>
                    <div class="flex items-start gap-2">
                        <span class="text-violet-400 flex-shrink-0">✦</span>
                        <span>税审复用财审清洗结果，无需重复上传</span>
                    </div>
                </div>
            </div>

            <!-- 资料清单（默认折叠） -->
            <div class="aat-checklist-wrapper">
                <button class="aat-checklist-toggle flex items-center gap-1.5 text-xs text-gray-400 hover:text-violet-300 transition-colors"
                        onclick="AuditAndTaxModule._toggleChecklist(this)" style="background:none;border:none;cursor:pointer;padding:0">
                    <svg class="w-3.5 h-3.5 transition-transform aat-chevron" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7"/></svg>
                    <span>📎 查看资料清单</span>
                </button>
                <div class="aat-checklist hidden mt-2 p-3 rounded-xl bg-white/5 border border-white/10 text-xs text-gray-300 space-y-1.5">
                    <p class="text-white font-medium mb-1">输入数据源：</p>
                    <div class="flex items-center gap-2"><span class="text-violet-400">📊</span><span><span class="text-white font-medium">科目余额表</span> — Excel（必需，财审+税审共用）</span></div>
                    <div class="flex items-center gap-2"><span class="text-violet-400">📒</span><span><span class="text-white font-medium">序时账 / 明细账</span> — Excel（推荐）</span></div>
                    <div class="flex items-center gap-2"><span class="text-violet-400">📈</span><span><span class="text-white font-medium">财务报表</span> — Excel / PDF（推荐，三表齐全更佳）</span></div>
                    <div class="flex items-center gap-2"><span class="text-violet-400">📄</span><span><span class="text-white font-medium">上年审计报告</span> — PDF（可选，用于期初对比）</span></div>
                    <div class="mt-2 pt-2 border-t border-white/10">
                        <p class="text-white font-medium mb-1">输出文档：</p>
                        <div class="flex items-center gap-2"><span class="text-blue-400">📋</span><span>【财审底稿】公司名(年份).xlsm — 审计工作底稿</span></div>
                        <div class="flex items-center gap-2"><span class="text-blue-400">📄</span><span>【财审报告】公司名(年份).pdf — 审计报告</span></div>
                        <div class="flex items-center gap-2"><span class="text-amber-400">📋</span><span>【税审底稿】公司名(年份).xlsm — 税审鉴证底稿</span></div>
                        <div class="flex items-center gap-2"><span class="text-amber-400">📄</span><span>【税审报告】公司名(年份).pdf — 鉴证报告</span></div>
                    </div>
                </div>
            </div>

            <!-- 拖拽上传区 -->
            <div class="aat-drop-zone relative flex flex-col items-center justify-center gap-2 p-6 rounded-xl border-2 border-dashed border-white/20 hover:border-violet-400/40 transition-all cursor-pointer"
                 ondragover="event.preventDefault(); this.classList.add('border-violet-400/60','bg-violet-500/5')"
                 ondragleave="this.classList.remove('border-violet-400/60','bg-violet-500/5')"
                 ondrop="AuditAndTaxModule._onDrop(event, this)"
                 onclick="this.querySelector('input[type=file]').click()">
                <input type="file" multiple class="hidden"
                       onchange="AuditAndTaxModule._onFileSelect(event, this.closest('.aat-drop-zone'))">
                <div class="w-10 h-10 rounded-full bg-violet-500/20 flex items-center justify-center">
                    <svg class="w-5 h-5 text-violet-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12"/>
                    </svg>
                </div>
                <span class="text-sm text-gray-200">拖拽文件到此处，或点击选择</span>
                <span class="text-xs text-gray-400">至少上传科目余额表（.xls / .xlsx），支持一次拖入全部文件</span>
            </div>

            <!-- 已选文件列表 -->
            <div class="aat-file-list hidden space-y-1.5 max-h-40 overflow-y-auto"></div>

            <!-- 提交按钮 + 开始新任务 -->
            <div class="oc-action-row">
                <div class="aat-submit-area">
                    <button onclick="AuditAndTaxModule.submit(this)" disabled
                        class="aat-submit-btn w-full px-4 py-3 bg-gradient-to-r from-violet-600 to-amber-600 rounded-xl text-white font-semibold text-sm hover:opacity-90 transition-all flex items-center justify-center gap-2 shadow-lg shadow-violet-500/20 disabled:opacity-40 disabled:cursor-not-allowed"
                        style="border:none;cursor:pointer">
                        <span>🚀</span><span>启动财税联审引擎</span>
                    </button>
                </div>
                <button type="button" onclick="AuditAndTaxModule._startNewTask(this)" class="oc-new-task-btn">
                    <span>＋</span><span>开始新任务</span>
                </button>
            </div>
        </div>`;

        window.ChatMessages?.addMessageHTML?.(cardHtml, 'assistant');
        console.log('[AuditAndTax] 任务卡片已渲染:', cardId);
    },

    /** 「开始新任务」: 清空已上传文件 + 重新渲染卡片，不回欢迎页 */
    _startNewTask(btn) {
        console.log('[AuditAndTax] _startNewTask');
        const card = btn?.closest('.aat-upload-card');
        if (card) card.remove();
        this._pendingFiles = [];
        this.showTaskCard();
    },

    // ──────────────────────────────────────────────────────────
    // ② 资料清单折叠/展开
    // ──────────────────────────────────────────────────────────

    _toggleChecklist(btn) {
        const wrapper = btn.closest('.aat-checklist-wrapper');
        const list = wrapper?.querySelector('.aat-checklist');
        const chevron = wrapper?.querySelector('.aat-chevron');
        if (!list) return;
        const hidden = list.classList.toggle('hidden');
        if (chevron) chevron.style.transform = hidden ? '' : 'rotate(90deg)';
    },

    // ──────────────────────────────────────────────────────────
    // ③ 文件选择/拖放
    // ──────────────────────────────────────────────────────────

    async _onDrop(e, dropZone) {
        e.preventDefault();
        dropZone.classList.remove('border-violet-400/60', 'bg-violet-500/5');
        const files = window.DropZoneHelper
            ? await window.DropZoneHelper.extractFiles(e.dataTransfer)
            : Array.from(e.dataTransfer.files || []);
        if (files.length > 0) this._addFiles(files, dropZone);
    },

    _onFileSelect(e, dropZone) {
        const files = Array.from(e.target.files || []);
        if (files.length > 0) this._addFiles(files, dropZone);
        e.target.value = '';
    },

    _addFiles(files, dropZone) {
        // 追加到 pending 列表（去重）
        const existingNames = new Set(this._pendingFiles.map(f => f.name));
        for (const f of files) {
            if (!existingNames.has(f.name)) {
                this._pendingFiles.push(f);
                existingNames.add(f.name);
            }
        }

        // 渲染文件列表
        const card = dropZone.closest('.aat-upload-card');
        const $list = card?.querySelector('.aat-file-list');
        const $btn = card?.querySelector('.aat-submit-btn');
        const $badge = card?.querySelector('.aat-status-badge');

        if ($list) {
            $list.classList.remove('hidden');
            $list.innerHTML = this._pendingFiles.map((f, i) => `
                <div class="flex items-center justify-between px-3 py-1.5 rounded-lg bg-white/5 text-xs">
                    <div class="flex items-center gap-2 min-w-0">
                        <span class="text-violet-400">📎</span>
                        <span class="truncate text-gray-200">${this._escHtml(f.name)}</span>
                    </div>
                    <button onclick="AuditAndTaxModule._removeFile(${i}, this)" style="background:none;border:none;cursor:pointer"
                        class="text-gray-500 hover:text-red-400 transition-colors ml-2 flex-shrink-0">✕</button>
                </div>
            `).join('');
        }

        // 启用按钮
        if ($btn) $btn.disabled = false;
        if ($badge) {
            $badge.textContent = `${this._pendingFiles.length} 个文件`;
            $badge.className = 'aat-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium bg-violet-500/20 text-violet-300 border border-violet-500/30 oc-badge-violet';
        }
    },

    _removeFile(index, btnEl) {
        this._pendingFiles.splice(index, 1);
        const card = btnEl.closest('.aat-upload-card');
        if (this._pendingFiles.length > 0) {
            this._addFiles([], card?.querySelector('.aat-drop-zone'));
        } else {
            const $list = card?.querySelector('.aat-file-list');
            const $btn = card?.querySelector('.aat-submit-btn');
            const $badge = card?.querySelector('.aat-status-badge');
            if ($list) { $list.innerHTML = ''; $list.classList.add('hidden'); }
            if ($btn) $btn.disabled = true;
            if ($badge) { $badge.textContent = '待上传'; $badge.className = 'aat-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium bg-violet-500/20 text-violet-300 border border-violet-500/30 oc-badge-violet'; }
        }
    },

    _escHtml(str) {
        const d = document.createElement('div');
        d.textContent = str;
        return d.innerHTML;
    },

    // ──────────────────────────────────────────────────────────
    // ④ 提交：上传文件 → 分类 → 弹出确认卡
    // ──────────────────────────────────────────────────────────

    async submit(btn) {
        if (this._pendingFiles.length === 0) return;

        const card = btn.closest('.aat-upload-card');
        const $badge = card?.querySelector('.aat-status-badge');
        const $dropZone = card?.querySelector('.aat-drop-zone');

        // 禁用按钮+状态
        btn.disabled = true;
        btn.innerHTML = '<span class="inline-block animate-spin mr-2">⏳</span><span>上传中…</span>';
        if ($badge) { $badge.textContent = '上传中'; $badge.className = 'aat-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium bg-sky-500/20 text-sky-300 border border-sky-500/30 oc-badge-sky'; }
        if ($dropZone) { $dropZone.style.pointerEvents = 'none'; $dropZone.style.opacity = '0.5'; }

        const backendUrl = window.ChatInput?.backendUrl || '';

        try {
            var result;
            var ossEnabled = window.OSSUpload && await window.OSSUpload.isEnabled().catch(function () { return false; });
            var useOSS = ossEnabled && this._pendingFiles.some(function (f) { return window.OSSUpload.shouldUseOSS(f); });

            if (useOSS) {
                result = await window.OSSUpload.uploadFiles(this._pendingFiles, null, function (pct, text) {
                    if (btn) btn.innerHTML = '<span class="inline-block animate-spin mr-2">⏳</span><span>智能识别中 ' + pct + '%</span>';
                });
            } else {
                // 构建 FormData
                const formData = new FormData();
                for (const f of this._pendingFiles) {
                    formData.append('files', f);
                }

                const resp = await window.utils.fetchWithAuth(`${backendUrl}/api/upload-and-unpack`, {
                    method: 'POST',
                    body: formData,
                });

                if (!resp.ok) {
                    const errData = await resp.json().catch(() => ({}));
                    throw new Error(errData.detail || window.utils.friendlyHttpError(resp.status));
                }

                result = await resp.json();
            }
            console.log('[AuditAndTax] 上传完成:', result);

            // ⭐ 设置全局 state
            const state = window.ChatState?.state || window.ChatPage?.state || {};
            if (result.task_id) state.taskId = result.task_id;
            if (result.company_name) state.companyName = result.company_name;
            if (result.audit_date) state.auditDate = result.audit_date;
            state.serviceMode = 'audit_and_tax';

            // ⭐ 构建分类文件
            const classifiedFiles = {
                balance: null, journal: null, statement: [],
                prior_report: null, income_tax_annual: null, income_tax_quarterly: null,
                vat_return: null,
            };
            if (!state.uploadedFiles) state.uploadedFiles = [];
            if (result.files) {
                result.files.forEach(f => {
                    state.uploadedFiles.push({ name: f.filename, category: f.category, category_cn: f.category_cn || f.category });
                    if (f.category === 'balance') classifiedFiles.balance = f.filename;
                    else if (f.category === 'journal') classifiedFiles.journal = f.filename;
                    else if (['financial', 'statement', 'balance_sheet', 'profit_statement', 'cash_flow', 'statement_bs', 'statement_is', 'statement_cf'].includes(f.category)) {
                        classifiedFiles.statement.push(f.filename);
                    } else if (['audit_report', 'prior_report', 'audit', 'pdf'].includes(f.category)) {
                        if (f.filename.includes('审计') || f.filename.includes('报告') || f.category !== 'pdf')
                            classifiedFiles.prior_report = f.filename;
                    } else if (f.category === 'income_tax_annual') classifiedFiles.income_tax_annual = f.filename;
                    else if (f.category === 'income_tax_quarterly') classifiedFiles.income_tax_quarterly = f.filename;
                    else if (['vat_return', 'vat_return_general', 'vat_return_small_scale', 'schedule_vat'].includes(f.category)) classifiedFiles.vat_return = f.filename;
                });
            }

            // ⭐ 更新卡片状态 → 完成
            if ($badge) { $badge.textContent = '已上传'; $badge.className = 'aat-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 oc-badge-emerald'; }
            btn.innerHTML = '<span class="mr-2">✅</span><span>上传完成</span>';
            btn.style.opacity = '0.5';
            btn.style.background = 'rgba(34,197,94,0.15)';
            btn.classList.remove('from-violet-600', 'to-amber-600');

            // ⭐ 保存会话到历史
            if (state.taskId && window.ChatSidebar?.saveCurrentSession) {
                const title = state.companyName || `财税联审 ${new Date().toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })}`;
                window.ChatSidebar.saveCurrentSession(title);
            }

            // ⭐ 弹出 AuditConfirm 确认卡片
            setTimeout(() => {
                const showFn = window.ChatResult?.showFileCardsUI?.bind?.(window.ChatResult)
                    || window.ChatPage?.showFileCardsUI?.bind?.(window.ChatPage);
                if (showFn) {
                    showFn(classifiedFiles, { pipelineType: 'audit_and_tax' });
                    console.log('[AuditAndTax] → showFileCardsUI(audit_and_tax)');
                }
            }, 300);

            // 清理
            this._pendingFiles = [];

        } catch (err) {
            console.error('[AuditAndTax] 上传失败:', err);
            if ($badge) { $badge.textContent = '上传失败'; $badge.className = 'aat-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium bg-red-500/20 text-red-300 border border-red-500/30 oc-badge-red'; }
            btn.disabled = false;
            btn.innerHTML = '<span>🔄</span><span>重新上传</span>';
            btn.style.opacity = '1';
            if ($dropZone) { $dropZone.style.pointerEvents = ''; $dropZone.style.opacity = ''; }
            window.ChatMessages?.addMessage?.(`❌ 上传失败: ${err.message}`, 'assistant');
        }
    },
};

window.AuditAndTaxModule = AuditAndTaxModule;
