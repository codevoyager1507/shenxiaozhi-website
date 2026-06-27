/**
 * ledger-to-tb-module.js — 明细账转科目余额表模块 v1.1
 *
 * 职责:
 *   - 前端入口: "帮我把明细账转为科目余额表"
 *   - 文件上传卡片 (拖拽+点击)
 *   - 调用后端 /api/ledger-to-tb/execute
 *   - 显示转换结果卡片 (科目数+平衡状态+下载)
 *
 * 设计原则:
 *   1. 所有关键函数带 console.log 日志（[LedgerToTB] 前缀）
 *   2. 不依赖 chat-input.js 内部状态，仅通过 window.ChatInput 调用公共方法
 *   3. 暴露 window.LedgerToTBModule 供外部使用
 *
 * 版本: 1.1  日期: 2026-04-23 (批量多文件支持)
 */

'use strict';

const LedgerToTBModule = {

    // ──────────────────────────────────────────────────────────
    // ① 主入口 — 显示上传卡片
    // ──────────────────────────────────────────────────────────

    showTaskCard() {
        console.log('[LedgerToTB] showTaskCard');

        const chatInput = window.ChatInput;
        const welcomeScreen = document.getElementById('welcome-screen');
        const isWelcomeVisible = welcomeScreen && !welcomeScreen.classList.contains('hidden');
        chatInput?.showChatMode?.();
        welcomeScreen?.classList.add('hidden');
        document.getElementById('messages-container')?.classList.remove('hidden');

        if (isWelcomeVisible) {
            window.ChatMessages?.addMessage?.('📒 帮我把明细账转换', 'user');
        }

        const cardId = 'ltb-upload-' + Date.now();

        const cardHtml = `
        <div id="${cardId}" class="ltb-upload-card space-y-4 p-5 rounded-2xl border border-white/20 bg-gradient-to-br from-white/10 to-white/5 oc-upload-card" style="width:620px;max-width:min(620px,92vw)">
            <!-- 标题栏 -->
            <div class="flex items-center justify-between pb-3 border-b border-white/10">
                <div class="flex items-center gap-2">
                    <span class="text-xl">📒</span>
                    <span class="font-semibold text-lg">明细账转换</span>
                </div>
                <div class="flex items-center gap-1.5">
                    <div class="flex items-center rounded-lg overflow-hidden border border-white/15" style="height:26px">
                        <button type="button" onclick="AuditSampleHelper.downloadSample('ledger_to_tb')"
                            class="flex items-center gap-1 px-2.5 text-xs text-sky-300 hover:bg-sky-500/15 transition-colors h-full"
                            style="background:rgba(56,189,248,0.08);border:none;cursor:pointer" title="下载测试样本文件">
                            <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"/></svg>
                            <span>测试样本</span>
                        </button>
                        <div class="w-px h-full bg-white/15"></div>
                        <button type="button" onclick="AuditSampleHelper.runDemo('ledger_to_tb', this)"
                            class="flex items-center gap-1 px-2.5 text-xs text-sky-300 hover:bg-sky-500/15 transition-colors h-full"
                            style="background:rgba(56,189,248,0.08);border:none;cursor:pointer" title="使用测试样本直接运行演示">
                            <svg class="w-3.5 h-3.5" fill="currentColor" viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>
                            <span>样本演示</span>
                        </button>
                    </div>
                    <span class="ltb-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium oc-badge-violet">待上传</span>
                </div>
            </div>

            <!-- Tab 切换 -->
            <div class="flex gap-1 p-1 rounded-lg bg-white/5">
                <button onclick="LedgerToTBModule._switchTab('${cardId}', 'tb')"
                    class="ltb-tab flex-1 px-3 py-2 rounded-md text-sm font-medium transition-all oc-tab-active-violet"
                    data-tab="tb">📒 转科目余额表</button>
                <button onclick="LedgerToTBModule._switchTab('${cardId}', 'journal')"
                    class="ltb-tab flex-1 px-3 py-2 rounded-md text-sm font-medium transition-all text-gray-400 hover:text-gray-200"
                    data-tab="journal">🔁 转序时账</button>
            </div>

            <!-- Panel: 转科目余额表 -->
            <div class="ltb-panel" data-panel="tb">
            <!-- 说明 -->
            <div class="text-xs text-gray-300 space-y-1 leading-relaxed">
                <p>上传三栏式明细账（金蝶/用友格式），自动转换为标准8列科目余额表：</p>
                <ul class="list-disc list-inside space-y-0.5 text-gray-300">
                    <li>自动识别 <span class="text-white font-medium">期初余额</span> + <span class="text-white font-medium">本年累计借贷</span></li>
                    <li>计算 <span class="text-white font-medium">期末余额</span>，含交叉校验</li>
                    <li>科目编码 <span class="text-violet-400 font-medium">层级排序</span>（父子相邻）</li>
                    <li>自动 <span class="text-violet-400 font-medium">试算平衡</span> 检验</li>
                </ul>
                <p class="text-gray-400 mt-1">💡 适用于客户只提供明细账、无余额表的场景</p>
            </div>

            <!-- 拖拽上传区 -->
            <div class="ltb-drop-zone relative flex flex-col items-center justify-center gap-2 p-6 rounded-xl border-2 border-dashed border-white/20 hover:border-violet-400/40 transition-all cursor-pointer"
                 ondragover="event.preventDefault(); this.classList.add('border-violet-400/60','bg-violet-500/5')"
                 ondragleave="this.classList.remove('border-violet-400/60','bg-violet-500/5')"
                 ondrop="LedgerToTBModule._onDrop(event, this)"
                 onclick="this.querySelector('input[type=file]').click()">
                <input type="file" class="hidden"
                       accept=".xls,.xlsx,.xlsm,.et,.csv"
                       multiple
                       onchange="LedgerToTBModule._onFileSelect(event, this.closest('.ltb-drop-zone'))">
                <div class="w-10 h-10 rounded-full bg-violet-500/20 flex items-center justify-center">
                    <svg class="w-5 h-5 text-violet-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12"/>
                    </svg>
                </div>
                <span class="text-sm text-gray-200">拖拽三栏式明细账到此处，或点击选择</span>
                <span class="text-xs text-gray-400">支持 .xls / .xlsx / .csv</span>
            </div>

            <!-- 已选文件列表 -->
            <div class="ltb-file-list hidden space-y-1.5"></div>
            </div>
            <!-- /Panel: 转科目余额表 -->

            <!-- Panel: 转序时账 -->
            <div class="ltb-panel hidden" data-panel="journal">
                <div class="text-xs text-gray-300 space-y-1 leading-relaxed mb-3">
                    <p>上传三栏式明细账，自动转换为标准7列序时账格式：</p>
                    <ul class="list-disc list-inside space-y-0.5 text-gray-300">
                        <li>自动 <span class="text-white font-medium">去除汇总行</span>（父级科目去重 + 科目范围行过滤）</li>
                        <li>标准7列：<span class="text-sky-400 font-medium">日期 / 凭证字号 / 摘要 / 科目编码 / 科目名称 / 借方 / 贷方</span></li>
                        <li>自动过滤 <span class="text-sky-400 font-medium">结转损益</span> 分录</li>
                        <li>与预审检查流水线 <span class="text-sky-400 font-medium">完全一致</span> 的处理逻辑</li>
                    </ul>
                    <p class="text-gray-400 mt-1">💡 适用于客户只提供明细账、无序时账的场景</p>
                </div>
                <div class="ltb-jnl-drop-zone relative flex flex-col items-center justify-center gap-2 p-6 rounded-xl border-2 border-dashed border-white/20 hover:border-sky-400/40 transition-all cursor-pointer"
                     ondragover="event.preventDefault(); this.classList.add('border-sky-400/60','bg-sky-500/5')"
                     ondragleave="this.classList.remove('border-sky-400/60','bg-sky-500/5')"
                     ondrop="LedgerToTBModule._onJnlDrop(event, this)"
                     onclick="this.querySelector('input[type=file]').click()">
                    <input type="file" class="hidden"
                           accept=".xls,.xlsx,.xlsm,.et,.csv"
                           onchange="LedgerToTBModule._onJnlFileSelect(event, this.closest('.ltb-jnl-drop-zone'))">
                    <div class="w-10 h-10 rounded-full bg-sky-500/20 flex items-center justify-center">
                        <svg class="w-5 h-5 text-sky-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12"/>
                        </svg>
                    </div>
                    <span class="text-sm text-gray-200">拖拽三栏式明细账到此处，或点击选择</span>
                    <span class="text-xs text-gray-400">支持 .xls / .xlsx / .csv（单文件）</span>
                </div>
                <div class="ltb-jnl-file-list hidden space-y-1.5 mt-2"></div>
            </div>
            <!-- /Panel: 转序时账 -->

            <!-- 提交按钮 + 开始新任务 -->
            <div class="oc-action-row">
                <div class="ltb-submit-area">
                    <button onclick="LedgerToTBModule.submit(this)" disabled
                        class="ltb-submit-btn w-full px-4 py-3 bg-gradient-to-r from-violet-600 to-purple-600 rounded-xl text-white font-semibold text-sm hover:opacity-90 transition-all flex items-center justify-center gap-2 shadow-lg shadow-violet-500/20 disabled:opacity-40 disabled:cursor-not-allowed"
                        style="border:none;cursor:pointer">
                        <span>🚀</span><span>开始转换</span>
                    </button>
                </div>
                <button type="button" onclick="LedgerToTBModule._startNewTask(this)" class="oc-new-task-btn">
                    <span>＋</span><span>开始新任务</span>
                </button>
            </div>
        </div>`;

        window.ChatMessages?.addMessageHTML?.(cardHtml, 'assistant');
        console.log('[LedgerToTB] 上传卡片已渲染:', cardId);
    },

    /** 「开始新任务」: 清空已上传文件 + 重新渲染卡片，不回欢迎页 */
    _startNewTask(btn) {
        console.log('[LedgerToTB] _startNewTask');
        const card = btn?.closest('.ltb-upload-card');
        if (card) card.remove();
        this._pendingFiles = [];
        this._uploadedFilePaths = [];
        this._uploadState = 'idle';
        this.showTaskCard();
    },

    // ──────────────────────────────────────────────────────────
    // ② 文件选择
    // ──────────────────────────────────────────────────────────

    _pendingFiles: [],        // File[] 待上传文件列表
    _uploadedFilePaths: [],   // string[] 已上传服务器路径列表
    _uploadState: 'idle',    // idle | uploading | uploaded | converting

    async _onDrop(event, dropZone) {
        event.preventDefault();
        dropZone.classList.remove('border-violet-400/60', 'bg-violet-500/5');
        const files = window.DropZoneHelper
            ? await window.DropZoneHelper.extractFiles(event.dataTransfer)
            : Array.from(event.dataTransfer?.files || []);
        if (files.length > 0) this._addFiles(files, dropZone);
    },

    _onFileSelect(event, dropZone) {
        const files = Array.from(event.target.files || []);
        if (files.length > 0) this._addFiles(files, dropZone);
        event.target.value = '';
    },

    _addFiles(newFiles, dropZone) {
        const ALLOWED = ['.xls', '.xlsx', '.xlsm', '.et', '.csv'];
        const MAX = 10;
        const accepted = [];
        const rejected = [];

        for (const f of newFiles) {
            const ext = '.' + f.name.split('.').pop().toLowerCase();
            if (!ALLOWED.includes(ext)) { rejected.push(f.name); continue; }
            if (this._pendingFiles.some(pf => pf.name === f.name)) continue;
            accepted.push(f);
        }

        if (rejected.length > 0) {
            window.ChatMessages?.addMessage?.(`⚠️ 以下文件类型不支持，已跳过：${rejected.join(', ')}`, 'assistant');
        }

        const remaining = MAX - this._pendingFiles.length;
        if (accepted.length > remaining) {
            window.ChatMessages?.addMessage?.(`⚠️ 最多支持 ${MAX} 个文件，已截取前 ${remaining} 个`, 'assistant');
            accepted.splice(remaining);
        }

        if (accepted.length === 0) return;
        this._pendingFiles.push(...accepted);

        const card = dropZone.closest('.ltb-upload-card');
        this._renderFileList(card);

        if (this._uploadState === 'idle') this._doUpload(card);
    },

    _renderFileList(card) {
        const listEl = card?.querySelector('.ltb-file-list');
        if (!listEl) return;

        if (this._pendingFiles.length === 0) {
            listEl.classList.add('hidden');
            listEl.innerHTML = '';
            return;
        }

        listEl.classList.remove('hidden');
        listEl.innerHTML = this._pendingFiles.map((f, i) => {
            const sizeMB = (f.size / 1048576).toFixed(1);
            const isUploaded = i < this._uploadedFilePaths.length;
            const statusIcon = isUploaded
                ? '<span class="text-emerald-400 text-xs">✓</span>'
                : '<span class="text-gray-500 text-xs">○</span>';
            return `
            <div class="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white/5 text-sm">
                ${statusIcon}
                <span class="text-violet-400">📄</span>
                <span class="flex-1 text-gray-300 truncate" title="${this._esc(f.name)}">${this._esc(f.name)}</span>
                <span class="text-xs text-gray-500 shrink-0">${sizeMB}MB</span>
                <button type="button" onclick="LedgerToTBModule._removeFile(${i}, this)"
                    class="text-gray-600 hover:text-red-400 transition-colors shrink-0 ml-1"
                    style="background:none;border:none;cursor:pointer;padding:0;line-height:1"
                    title="移除">✕</button>
            </div>`;
        }).join('');

        const dropZoneSpan = card.querySelector('.ltb-drop-zone span.text-sm');
        if (dropZoneSpan) {
            dropZoneSpan.textContent = `已选 ${this._pendingFiles.length} 个文件，可继续拖入追加`;
        }
    },

    _removeFile(idx, btn) {
        if (this._uploadState === 'uploading' || this._uploadState === 'converting') return;
        const card = btn.closest('.ltb-upload-card');
        this._pendingFiles.splice(idx, 1);
        this._uploadedFilePaths.splice(idx, 1);
        this._renderFileList(card);

        const submitBtn = card?.querySelector('.ltb-submit-btn');
        if (this._pendingFiles.length === 0) {
            this._uploadState = 'idle';
            if (submitBtn) { submitBtn.disabled = true; }
            const badge = card?.querySelector('.ltb-status-badge');
            if (badge) { badge.textContent = '待上传'; badge.className = 'ltb-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium oc-badge-violet'; }
        }
    },

    // ──────────────────────────────────────────────────────────
    // ③ 上传流程
    // ──────────────────────────────────────────────────────────

    async _doUpload(card) {
        if (this._pendingFiles.length === 0) return;
        this._uploadState = 'uploading';
        console.log('[LedgerToTB] 开始上传:', this._pendingFiles.map(f => f.name));

        const badge = card.querySelector('.ltb-status-badge');
        const btn = card.querySelector('.ltb-submit-btn');
        const dropZone = card.querySelector('.ltb-drop-zone');

        if (badge) { badge.textContent = '上传中'; badge.className = 'ltb-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium oc-badge-sky'; }
        if (btn) { btn.disabled = true; btn.innerHTML = '<span>⏳</span><span>上传中...</span>'; btn.style.opacity = '0.6'; }

        const backendUrl = window.ChatInput?.backendUrl || '';

        try {
            // 🛡️ 前置文件大小检查
            if (window.OSSUpload?.checkFileSizeLimit) {
                await window.OSSUpload.checkFileSizeLimit(this._pendingFiles);
            }

            let data;
            const ossEnabled = window.OSSUpload && await window.OSSUpload.isEnabled();
            const useOSS = ossEnabled && this._pendingFiles.some(f => window.OSSUpload.shouldUseOSS(f));

            if (useOSS) {
                data = await window.OSSUpload.uploadToModule(
                    this._pendingFiles,
                    '/api/ledger-to-tb/upload-oss',
                );
            } else {
                const formData = new FormData();
                for (const f of this._pendingFiles) formData.append('files', f);

                const resp = await window.utils.fetchWithAuth(`${backendUrl}/api/ledger-to-tb/upload`, {
                    method: 'POST',
                    body: formData,
                });

                if (!resp.ok) {
                    const err = await resp.json().catch(() => ({}));
                    if (resp.status === 413) {
                        const sizeErr = new Error(err.detail || '文件过大，请升级套餐');
                        sizeErr.isUploadSizeLimit = true;
                        throw sizeErr;
                    }
                    throw new Error(err.detail || window.utils.friendlyHttpError(resp.status, '上传'));
                }

                data = await resp.json();
            }
            console.log('[LedgerToTB] 上传完成:', data);

            if (!data.files || data.files.length === 0) throw new Error('服务器未接收到文件');
            this._uploadedFilePaths = data.files.map(f => f.path);
            this._uploadState = 'uploaded';
            this._renderFileList(card);

            if (badge) { badge.textContent = `待转换 (${this._uploadedFilePaths.length}个)`; badge.className = 'ltb-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium oc-badge-violet'; }
            if (btn) { btn.disabled = false; btn.innerHTML = `<span>🚀</span><span>开始转换${this._pendingFiles.length > 1 ? ` (${this._pendingFiles.length}个文件)` : ''}</span>`; btn.style.opacity = '1'; }
            if (dropZone) { dropZone.style.pointerEvents = ''; dropZone.style.opacity = ''; }

        } catch (e) {
            console.error('[LedgerToTB] 上传失败:', e);
            this._uploadState = 'idle';
            if (badge) { badge.textContent = '上传失败'; badge.className = 'ltb-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium oc-badge-red'; }
            if (btn) { btn.disabled = false; btn.innerHTML = '<span>🚀</span><span>重新上传</span>'; btn.style.opacity = '1'; btn.onclick = () => this._doUpload(card); }
            if (dropZone) { dropZone.style.pointerEvents = ''; dropZone.style.opacity = ''; }
            if (e.isUploadSizeLimit) {
                if (window.OSSUpload?.showSizeLimitMessage) {
                    window.OSSUpload.showSizeLimitMessage(e.message);
                } else {
                    window.ChatMessages?.addMessage?.(`⚠️ ${e.message}`, 'assistant');
                }
            } else {
                window.ChatMessages?.addMessage?.(`⚠️ 上传失败: ${e.message}`, 'assistant');
            }
        }
    },

    // ──────────────────────────────────────────────────────────
    // ④ 转换流程
    // ──────────────────────────────────────────────────────────

    _activeTab: 'tb',  // 'tb' | 'journal'

    _switchTab(cardId, tab) {
        console.log('[LedgerToTB] _switchTab:', tab);
        const card = document.getElementById(cardId);
        if (!card) return;
        this._activeTab = tab;
        const isJournal = tab === 'journal';
        const activeClass = isJournal
            ? 'oc-tab-active-sky'
            : 'oc-tab-active-violet';
        card.querySelectorAll('.ltb-tab').forEach(t => {
            t.className = t.dataset.tab === tab
                ? `ltb-tab flex-1 px-3 py-2 rounded-md text-sm font-medium transition-all ${activeClass}`
                : 'ltb-tab flex-1 px-3 py-2 rounded-md text-sm font-medium transition-all text-gray-400 hover:text-gray-200';
        });
        card.querySelectorAll('.ltb-panel').forEach(p => {
            p.classList.toggle('hidden', p.dataset.panel !== tab);
        });
        const btn = card.querySelector('.ltb-submit-btn');
        if (btn) {
            btn.style.background = isJournal
                ? 'linear-gradient(to right, #0284c7, #0ea5e9)'
                : 'linear-gradient(to right, #7c3aed, #9333ea)';
            btn.disabled = isJournal
                ? (this._jnl_uploadState !== 'uploaded')
                : (this._uploadState !== 'uploaded');
        }
        const badge = card.querySelector('.ltb-status-badge');
        if (badge) {
            const txt = isJournal
                ? (this._jnl_uploadState === 'uploaded' ? '待转换' : '待上传')
                : (this._uploadState === 'uploaded' ? `待转换 (${this._uploadedFilePaths.length}个)` : '待上传');
            const cls = isJournal
                ? 'ltb-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium oc-badge-sky'
                : 'ltb-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium oc-badge-violet';
            badge.textContent = txt;
            badge.className = cls;
        }
    },

    async submit(btn) {
        console.log('[LedgerToTB] submit, activeTab:', this._activeTab);
        if (this._activeTab === 'journal') return this._submitJournal(btn);
        return this._submitTB(btn);
    },

    async _submitTB(btn) {
        const card = btn.closest('.ltb-upload-card');
        if (!card) return;

        if (this._uploadState === 'idle' && this._pendingFiles.length > 0) return this._doUpload(card);
        if (this._uploadState !== 'uploaded' || this._uploadedFilePaths.length === 0) return;

        console.log('[LedgerToTB] 开始转换, 文件数:', this._uploadedFilePaths.length);
        this._uploadState = 'converting';

        btn.disabled = true;
        btn.innerHTML = '<span>⏳</span><span>转换中...</span>';
        btn.style.opacity = '0.6';

        const badge = card.querySelector('.ltb-status-badge');
        if (badge) { badge.textContent = '转换中'; badge.className = 'ltb-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium oc-badge-sky'; }

        const backendUrl = window.ChatInput?.backendUrl || '';

        try {
            const isBatch = this._uploadedFilePaths.length > 1;
            const estSecs = isBatch ? this._uploadedFilePaths.length * 5 : 8;
            const progress = this._startProgress(card, estSecs, isBatch);

            const resp = await window.utils.fetchWithAuth(`${backendUrl}/api/ledger-to-tb/execute`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ file_paths: this._uploadedFilePaths }),
            });

            if (!resp.ok) throw new Error(window.utils.friendlyHttpError(resp.status, '转换'));

            const result = await resp.json();
            console.log('[LedgerToTB] 转换结果:', result);
            progress.stop(result.success);

            if (result.success) {
                if (badge) { badge.textContent = '已完成'; badge.className = 'ltb-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium oc-badge-green'; }
                this._showResultCard(result, this._pendingFiles.length);

                window.ChatMessages?.addMessage?.('转换完成', 'system', {
                    type: 'ledger_to_tb_result',
                    total_accounts: result.total_accounts,
                    leaf_accounts: result.leaf_accounts,
                    balance_ok: result.balance_ok,
                    processing_time: result.processing_time,
                    output_file: result.output_file,
                    mismatches: result.mismatches || [],
                });
                // ⭐ 共享方法：绑定 task_id + pipelineType + autoSave
                if (!this._isDemoMode) HistoryCardRegistry.bindAndSave(result, 'ledger_to_tb');
                this._isDemoMode = false;
            } else {
                if (badge) { badge.textContent = '失败'; badge.className = 'ltb-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium oc-badge-red'; }
                window.ChatMessages?.addMessage?.(`⚠️ 转换失败: ${result.error || '未知错误'}`, 'assistant');
                this._uploadState = 'uploaded';
                btn.disabled = false;
                btn.innerHTML = '<span>🚀</span><span>重新转换</span>';
                btn.style.opacity = '1';
            }

        } catch (e) {
            console.error('[LedgerToTB] 转换失败:', e);
            window.ChatMessages?.addMessage?.(`⚠️ 操作失败: ${e.message}`, 'assistant');
            if (badge) { badge.textContent = '失败'; badge.className = 'ltb-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium oc-badge-red'; }
            this._uploadState = 'uploaded';
            btn.disabled = false;
            btn.innerHTML = '<span>🚀</span><span>重新转换</span>';
            btn.style.opacity = '1';
        } finally {
            this._pendingFiles = [];
            this._uploadedFilePaths = [];
            this._uploadState = 'idle';
        }
    },

    // ──────────────────────────────────────────────────────────
    // ⑤ 进度条
    // ──────────────────────────────────────────────────────────

    _startProgress(card, estSecs = 8, isBatch = false, mode = 'tb') {
        const area = card.querySelector('.ltb-submit-area');
        if (!area) return { stop: () => { } };

        const isJournal = mode === 'journal';
        const barColor = isJournal
            ? 'linear-gradient(90deg,#0284c7,#38bdf8)'
            : 'linear-gradient(90deg,#8b5cf6,#a78bfa)';
        const pctColor = isJournal ? 'text-sky-400' : 'text-violet-400';

        const steps = isJournal ? [
            '📄 读取明细账文件...',
            '🔍 识别科目与凭证行...',
            '🧹 去除汇总行与结转分录...',
            '📋 输出标准7列序时账...',
        ] : isBatch ? [
            '📄 读取多个明细账文件...',
            '🔍 识别科目与汇总行...',
            '🧮 计算余额与平衡验证...',
            '📃 合并输出标准科目余额表...',
        ] : [
            '📄 读取明细账文件...',
            '🔍 识别科目与汇总行...',
            '🧮 计算余额与平衡验证...',
            '📊 输出标准科目余额表...',
        ];

        area.innerHTML = `
        <div class="ltb-progress w-full space-y-2 py-0.5">
            <div class="flex items-center justify-between text-xs mb-1">
                <span class="ltb-progress-step text-gray-400">${steps[0]}</span>
                <span class="ltb-progress-pct ${pctColor} font-mono tabular-nums">0%&nbsp;&nbsp;0.0s</span>
            </div>
            <div class="w-full rounded-full h-2 overflow-hidden" style="background:rgba(255,255,255,0.1)">
                <div class="ltb-progress-bar h-full rounded-full"
                     style="width:0%;background:${barColor};transition:width 0.4s ease"></div>
            </div>
            <div class="text-xs text-gray-500 text-center tracking-wide">⏱ 转换约需 ${estSecs} 秒</div>
        </div>`;

        const bar = area.querySelector('.ltb-progress-bar');
        const pctEl = area.querySelector('.ltb-progress-pct');
        const stepEl = area.querySelector('.ltb-progress-step');

        let val = 0, stepIdx = 0;
        const TARGET = 88, TICK = 200, INC = (TARGET / 12000) * TICK;
        const startTs = Date.now();

        const timer = setInterval(() => {
            val = Math.min(val + INC + Math.random() * 0.3, TARGET);
            const elapsed = ((Date.now() - startTs) / 1000).toFixed(1);
            if (bar) bar.style.width = val.toFixed(1) + '%';
            if (pctEl) pctEl.textContent = Math.round(val) + '%\u00a0\u00a0' + elapsed + 's';
            const idx = Math.min(Math.floor((val / TARGET) * steps.length), steps.length - 1);
            if (idx !== stepIdx) { stepIdx = idx; if (stepEl) stepEl.textContent = steps[idx]; }
        }, TICK);

        return {
            stop(success = true) {
                clearInterval(timer);
                const elapsed = ((Date.now() - startTs) / 1000).toFixed(1);
                if (bar) { bar.style.width = '100%'; bar.style.transition = 'width 0.3s ease'; }
                if (pctEl) pctEl.textContent = '100%\u00a0\u00a0' + elapsed + 's';
                if (stepEl) stepEl.textContent = success ? '✅ 转换完成！' : '❌ 转换失败';
                if (!success && bar) bar.style.background = 'linear-gradient(90deg,#ef4444,#f97316)';
            },
        };
    },

    // ──────────────────────────────────────────────────────────
    // ⑥ 结果卡片
    // ──────────────────────────────────────────────────────────

    _showResultCard(result, fileCount = 1) {
        console.log('[LedgerToTB] 显示结果卡片, 文件数:', fileCount);

        const backendUrl = window.ChatInput?.backendUrl || '';
        const token = window.utils?.getToken?.();
        const authSuffix = token ? `&token=${token}` : '';

        const outputFile = result.output_file || '';
        const filename = outputFile.split(/[/\\]/).pop() || '科目余额表.xlsx';
        const downloadUrl = `${backendUrl}/api/ledger-to-tb/download?path=${encodeURIComponent(outputFile)}${authSuffix}`;

        const balanceIcon = result.balance_ok ? '✅' : '⚠️';
        const balanceText = result.balance_ok ? '试算平衡' : '试算不平衡';
        const balanceColor = result.balance_ok ? 'text-emerald-400' : 'text-amber-400';

        const elapsed = result.processing_time || 0;
        const timeStr = elapsed >= 60 ? `${Math.floor(elapsed / 60)}:${String(Math.round(elapsed % 60)).padStart(2, '0')}` : `${elapsed}s`;

        const fileCountText = fileCount > 1 ? `${fileCount} 个文件合并，` : '';

        // 不一致科目警告
        const mismatchHtml = (result.mismatches || []).length > 0
            ? `<div class="space-y-1 mt-3">${result.mismatches.map(w =>
                `<p class="text-xs text-amber-400/80">⚠️ ${this._esc(w)}</p>`
            ).join('')}</div>`
            : '';

        const expiryDate = (() => { const d = new Date(); d.setDate(d.getDate() + 30); return d.toLocaleDateString('zh-CN', { year: 'numeric', month: 'long', day: 'numeric' }); })();

        const html = `
        <div class="flex-1 max-w-4xl bg-gradient-to-b from-gray-800/50 to-gray-900/50 rounded-2xl rounded-tl-sm p-6 border border-white/10">
            <!-- 成功图标 -->
            <div class="text-center mb-5">
                <div class="w-16 h-16 mx-auto bg-violet-500 rounded-full flex items-center justify-center mb-4 shadow-lg shadow-violet-500/30">
                    <svg class="w-8 h-8 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="3" d="M5 13l4 4L19 7"></path>
                    </svg>
                </div>
                <h3 class="text-xl font-bold mb-2">🎉 转换完成！</h3>
                <p class="text-sm text-gray-400 flex items-center justify-center gap-3">
                    <span>${fileCountText}${result.total_accounts || 0} 个科目（${result.leaf_accounts || 0} 叶子）</span>
                    <span>·</span>
                    <span class="${balanceColor}">${balanceIcon} ${balanceText}</span>
                    <span>·</span>
                    <span>耗时 ${timeStr}</span>
                </p>
            </div>

            <!-- 下载卡片 -->
            <div class="flex flex-col gap-3 mb-4">
                ${ChatUI.downloadFileCard({
            label: '📄 标准8列科目余额表',
            filename: this._esc(filename),
            url: downloadUrl,
            iconColor: '#8b5cf6',
            btnColor: '#7c3aed',
        })}
            </div>
            ${mismatchHtml}
            ${result.error ? `<div class="mt-2 px-3 py-2 rounded-lg bg-amber-500/10 border border-amber-500/20 text-xs text-amber-300">⚠️ ${this._esc(result.error)}</div>` : ''}

            <!-- 底部按钮 -->
            <div class="grid grid-cols-2 gap-3 mt-5 max-w-lg mx-auto">
                <a href="${downloadUrl}" download
                   class="flex items-center justify-center gap-2 px-4 py-3 bg-violet-600 hover:bg-violet-500 rounded-xl text-sm font-medium text-white transition-all shadow-lg shadow-violet-600/20 no-underline" style="border:none;cursor:pointer;text-decoration:none">
                    <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"></path></svg>
                    下载科目余额表
                </a>
                <button onclick="ChatInput.resetChat()" class="flex items-center justify-center px-4 py-3 bg-white/5 hover:bg-white/10 rounded-xl border border-white/10 text-sm text-gray-400 transition-all" style="border:none;cursor:pointer">
                    + 处理新文件
                </button>
            </div>

            <!-- 有效期 -->
            <div class="text-xs text-gray-500 text-center mt-4 flex items-center justify-center gap-1.5">
                <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" stroke-width="1.5"><path stroke-linecap="round" stroke-linejoin="round" d="M12 6v6h4.5m4.5 0a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                下载有效期至 ${expiryDate}
            </div>
        </div>`;

        window.ChatMessages?.addBotCard?.(html);
        console.log('[LedgerToTB] 结果卡片已渲染');
    },

    // ──────────────────────────────────────────────────────────
    // ⑥ 转序时账：文件处理与提交（单文件）
    // ──────────────────────────────────────────────────────────

    _jnl_pendingFile: null,
    _jnl_uploadedPath: '',
    _jnl_uploadState: 'idle',  // idle | uploading | uploaded | converting

    async _onJnlDrop(event, dropZone) {
        event.preventDefault();
        dropZone.classList.remove('border-sky-400/60', 'bg-sky-500/5');
        const files = window.DropZoneHelper
            ? await window.DropZoneHelper.extractFiles(event.dataTransfer)
            : Array.from(event.dataTransfer?.files || []);
        if (files.length > 0) this._addJnlFile(files[0], dropZone);
    },

    _onJnlFileSelect(event, dropZone) {
        const files = Array.from(event.target.files || []);
        if (files.length > 0) this._addJnlFile(files[0], dropZone);
        event.target.value = '';
    },

    _addJnlFile(file, dropZone) {
        console.log('[LedgerToTB] _addJnlFile:', file.name);
        const ALLOWED = ['.xls', '.xlsx', '.xlsm', '.et', '.csv'];
        const ext = '.' + file.name.split('.').pop().toLowerCase();
        if (!ALLOWED.includes(ext)) {
            window.ChatMessages?.addMessage?.(`⚠️ 文件类型不支持：${file.name}`, 'assistant');
            return;
        }
        this._jnl_pendingFile = file;
        const card = dropZone.closest('.ltb-upload-card');
        this._renderJnlFileList(card);
        if (this._jnl_uploadState === 'idle') this._doJnlUpload(card);
    },

    _renderJnlFileList(card) {
        const listEl = card?.querySelector('.ltb-jnl-file-list');
        if (!listEl) return;
        if (!this._jnl_pendingFile) {
            listEl.classList.add('hidden');
            listEl.innerHTML = '';
            return;
        }
        const f = this._jnl_pendingFile;
        const sizeMB = (f.size / 1048576).toFixed(1);
        const isUploaded = this._jnl_uploadedPath !== '';
        listEl.classList.remove('hidden');
        listEl.innerHTML = `
        <div class="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white/5 text-sm">
            ${isUploaded ? '<span class="text-emerald-400 text-xs">✓</span>' : '<span class="text-gray-500 text-xs">○</span>'}
            <span class="text-sky-400">📄</span>
            <span class="flex-1 text-gray-300 truncate" title="${this._esc(f.name)}">${this._esc(f.name)}</span>
            <span class="text-xs text-gray-500 shrink-0">${sizeMB}MB</span>
            <button type="button" onclick="LedgerToTBModule._removeJnlFile(this)"
                class="text-gray-600 hover:text-red-400 transition-colors shrink-0 ml-1"
                style="background:none;border:none;cursor:pointer;padding:0;line-height:1"
                title="移除">✕</button>
        </div>`;
        const span = card.querySelector('.ltb-jnl-drop-zone span.text-sm');
        if (span) span.textContent = `已选：${f.name}`;
    },

    _removeJnlFile(btn) {
        if (this._jnl_uploadState === 'uploading' || this._jnl_uploadState === 'converting') return;
        const card = btn.closest('.ltb-upload-card');
        this._jnl_pendingFile = null;
        this._jnl_uploadedPath = '';
        this._jnl_uploadState = 'idle';
        this._renderJnlFileList(card);
        const submitBtn = card?.querySelector('.ltb-submit-btn');
        if (submitBtn) submitBtn.disabled = true;
        const badge = card?.querySelector('.ltb-status-badge');
        if (badge) { badge.textContent = '待上传'; badge.className = 'ltb-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium oc-badge-sky'; }
        const span = card?.querySelector('.ltb-jnl-drop-zone span.text-sm');
        if (span) span.textContent = '拖拽三栏式明细账到此处，或点击选择';
    },

    async _doJnlUpload(card) {
        if (!this._jnl_pendingFile) return;
        this._jnl_uploadState = 'uploading';
        console.log('[LedgerToTB] _doJnlUpload:', this._jnl_pendingFile.name);

        const badge = card.querySelector('.ltb-status-badge');
        const btn = card.querySelector('.ltb-submit-btn');
        const dropZone = card.querySelector('.ltb-jnl-drop-zone');

        if (badge) { badge.textContent = '上传中'; badge.className = 'ltb-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium oc-badge-sky'; }
        if (btn) { btn.disabled = true; btn.innerHTML = '<span>⏳</span><span>上传中...</span>'; btn.style.opacity = '0.6'; }

        const backendUrl = window.ChatInput?.backendUrl || '';
        try {
            let data;
            const ossEnabled = window.OSSUpload && await window.OSSUpload.isEnabled();
            const useOSS = ossEnabled && window.OSSUpload.shouldUseOSS(this._jnl_pendingFile);

            if (useOSS) {
                data = await window.OSSUpload.uploadToModule([this._jnl_pendingFile], '/api/ledger-to-tb/upload-oss');
            } else {
                const formData = new FormData();
                formData.append('files', this._jnl_pendingFile);
                const resp = await window.utils.fetchWithAuth(`${backendUrl}/api/ledger-to-tb/upload`, { method: 'POST', body: formData });
                if (!resp.ok) { const err = await resp.json().catch(() => ({})); throw new Error(err.detail || window.utils.friendlyHttpError(resp.status, '上传')); }
                data = await resp.json();
            }
            console.log('[LedgerToTB] 上传完成 journal:', data);
            if (!data.files || data.files.length === 0) throw new Error('服务器未接收到文件');
            this._jnl_uploadedPath = data.files[0].path;
            this._jnl_uploadState = 'uploaded';
            this._renderJnlFileList(card);

            if (badge) { badge.textContent = '待上传'; badge.className = 'ltb-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium oc-badge-sky'; }
            if (btn) { btn.disabled = false; btn.innerHTML = '<span>🚀</span><span>开始转换</span>'; btn.style.opacity = '1'; }
            if (dropZone) { dropZone.style.pointerEvents = ''; dropZone.style.opacity = ''; }
        } catch (e) {
            console.error('[LedgerToTB] 上传失败 journal:', e);
            this._jnl_uploadState = 'idle';
            if (badge) { badge.textContent = '上传失败'; badge.className = 'ltb-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium oc-badge-red'; }
            if (btn) { btn.disabled = false; btn.innerHTML = '<span>🚀</span><span>重新上传</span>'; btn.style.opacity = '1'; btn.onclick = () => this._doJnlUpload(card); }
            if (dropZone) { dropZone.style.pointerEvents = ''; dropZone.style.opacity = ''; }
            window.ChatMessages?.addMessage?.(`⚠️ 上传失败: ${e.message}`, 'assistant');
        }
    },

    async _submitJournal(btn) {
        const card = btn.closest('.ltb-upload-card');
        if (!card) return;

        if (this._jnl_uploadState === 'idle' && this._jnl_pendingFile) return this._doJnlUpload(card);
        if (this._jnl_uploadState !== 'uploaded' || !this._jnl_uploadedPath) return;

        console.log('[LedgerToTB] _submitJournal:', this._jnl_uploadedPath);
        this._jnl_uploadState = 'converting';
        btn.disabled = true;
        btn.innerHTML = '<span>⏳</span><span>转换中...</span>';
        btn.style.opacity = '0.6';

        const badge = card.querySelector('.ltb-status-badge');
        if (badge) { badge.textContent = '转换中'; badge.className = 'ltb-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium oc-badge-sky'; }

        const backendUrl = window.ChatInput?.backendUrl || '';
        try {
            const progress = this._startProgress(card, 10, false, 'journal');

            const resp = await window.utils.fetchWithAuth(`${backendUrl}/api/ledger-to-tb/execute-journal`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ file_paths: [this._jnl_uploadedPath] }),
            });
            if (!resp.ok) throw new Error(window.utils.friendlyHttpError(resp.status, '转换'));
            const result = await resp.json();
            console.log('[LedgerToTB] 序时账转换结果:', result);
            progress.stop(result.success);

            if (result.success) {
                if (badge) { badge.textContent = '已完成'; badge.className = 'ltb-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium oc-badge-green'; }
                this._showJournalResultCard(result);
                window.ChatMessages?.addMessage?.('转换完成', 'system', {
                    type: 'ledger_to_journal_result',
                    row_count: result.row_count,
                    processing_time: result.processing_time,
                    output_file: result.output_file,
                });
                if (!this._isDemoMode) HistoryCardRegistry.bindAndSave(result, 'ledger_to_journal');
                this._isDemoMode = false;
            } else {
                if (badge) { badge.textContent = '失败'; badge.className = 'ltb-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium oc-badge-red'; }
                window.ChatMessages?.addMessage?.(`⚠️ 转换失败: ${result.error || '未知错误'}`, 'assistant');
                this._jnl_uploadState = 'uploaded';
                btn.disabled = false;
                btn.innerHTML = '<span>🚀</span><span>重新转换</span>';
                btn.style.opacity = '1';
            }
        } catch (e) {
            console.error('[LedgerToTB] 序时账转换失败:', e);
            window.ChatMessages?.addMessage?.(`⚠️ 操作失败: ${e.message}`, 'assistant');
            if (badge) { badge.textContent = '失败'; badge.className = 'ltb-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium oc-badge-red'; }
            this._jnl_uploadState = 'uploaded';
            btn.disabled = false;
            btn.innerHTML = '<span>🚀</span><span>重新转换</span>';
            btn.style.opacity = '1';
        } finally {
            this._jnl_pendingFile = null;
            this._jnl_uploadedPath = '';
            this._jnl_uploadState = 'idle';
        }
    },

    _showJournalResultCard(result) {
        console.log('[LedgerToTB] _showJournalResultCard, 行数:', result.row_count);

        const backendUrl = window.ChatInput?.backendUrl || '';
        const token = window.utils?.getToken?.();
        const authSuffix = token ? `&token=${token}` : '';

        const outputFile = result.output_file || '';
        const filename = outputFile.split(/[/\\]/).pop() || '序时账.xlsx';
        const downloadUrl = `${backendUrl}/api/ledger-to-tb/download?path=${encodeURIComponent(outputFile)}${authSuffix}`;

        const elapsed = result.processing_time || 0;
        const timeStr = elapsed >= 60 ? `${Math.floor(elapsed / 60)}:${String(Math.round(elapsed % 60)).padStart(2, '0')}` : `${elapsed}s`;
        const expiryDate = (() => { const d = new Date(); d.setDate(d.getDate() + 30); return d.toLocaleDateString('zh-CN', { year: 'numeric', month: 'long', day: 'numeric' }); })();

        const html = `
        <div class="flex-1 max-w-4xl bg-gradient-to-b from-gray-800/50 to-gray-900/50 rounded-2xl rounded-tl-sm p-6 border border-white/10">
            <div class="text-center mb-5">
                <div class="w-16 h-16 mx-auto bg-sky-500 rounded-full flex items-center justify-center mb-4 shadow-lg shadow-sky-500/30">
                    <svg class="w-8 h-8 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="3" d="M5 13l4 4L19 7"></path>
                    </svg>
                </div>
                <h3 class="text-xl font-bold mb-2">🎉 转换完成！</h3>
                <p class="text-sm text-gray-400 flex items-center justify-center gap-3">
                    <span>序时账 ${result.row_count || 0} 行</span>
                    <span>·</span>
                    <span class="text-emerald-400">✅ 标准7列格式</span>
                    <span>·</span>
                    <span>耗时 ${timeStr}</span>
                </p>
            </div>
            <div class="flex flex-col gap-3 mb-4">
                ${ChatUI.downloadFileCard({ label: '📋 标准7列序时账', filename: this._esc(filename), url: downloadUrl, iconColor: '#0284c7', btnColor: '#0369a1' })}
            </div>
            ${result.error ? `<div class="mt-2 px-3 py-2 rounded-lg bg-amber-500/10 border border-amber-500/20 text-xs text-amber-300">⚠️ ${this._esc(result.error)}</div>` : ''}
            <div class="grid grid-cols-2 gap-3 mt-5 max-w-lg mx-auto">
                <a href="${downloadUrl}" download
                   class="flex items-center justify-center gap-2 px-4 py-3 bg-sky-600 hover:bg-sky-500 rounded-xl text-sm font-medium text-white transition-all shadow-lg shadow-sky-600/20 no-underline" style="border:none;cursor:pointer;text-decoration:none">
                    <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"></path></svg>
                    下载序时账
                </a>
                <button onclick="ChatInput.resetChat()" class="flex items-center justify-center px-4 py-3 bg-white/5 hover:bg-white/10 rounded-xl border border-white/10 text-sm text-gray-400 transition-all" style="border:none;cursor:pointer">
                    + 处理新文件
                </button>
            </div>
            <div class="text-xs text-gray-500 text-center mt-4 flex items-center justify-center gap-1.5">
                <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" stroke-width="1.5"><path stroke-linecap="round" stroke-linejoin="round" d="M12 6v6h4.5m4.5 0a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                下载有效期至 ${expiryDate}
            </div>
        </div>`;

        window.ChatMessages?.addBotCard?.(html);
    },

    // ──────────────────────────────────────────────────────────
    // ⑦ 历史恢复 — 只读卡片
    // ──────────────────────────────────────────────────────────

    _showUploadCardReadOnly(meta) {
        const name = meta.fileName || '明细账文件';
        console.log('[LedgerToTB] 恢复只读上传卡:', name);

        const html = `
        <div class="ltb-upload-card space-y-3 p-5 rounded-2xl border border-white/20 bg-gradient-to-br from-white/10 to-white/5 oc-upload-card" style="width:520px;max-width:min(520px,90vw)">
            <div class="flex items-center justify-between pb-3 border-b border-white/10">
                <div class="flex items-center gap-2">
                    <span class="text-xl">📒</span>
                    <span class="font-semibold text-lg">明细账转换</span>
                </div>
                <div class="flex items-center gap-2">
                    <span class="text-xs text-gray-500">1 个文件</span>
                    <span class="px-2.5 py-0.5 rounded-full text-xs font-medium oc-badge-green">已完成</span>
                </div>
            </div>
            <!-- 说明 -->
            <div class="text-xs text-gray-400 leading-relaxed">
                <p>上传三栏式明细账，自动转换为标准8列科目余额表：</p>
                <ul class="list-disc list-inside space-y-0.5 text-gray-500 mt-1">
                    <li><span class="text-gray-300">期初余额 + 本年累计借贷</span> — 自动识别</li>
                    <li><span class="text-gray-300">期末余额</span> — 计算并交叉校验</li>
                    <li><span class="text-gray-300">科目编码层级排序</span> — 父子相邻</li>
                    <li><span class="text-gray-300">试算平衡</span> — 自动检验</li>
                </ul>
                <p class="text-gray-500 mt-1">💡 适用于客户只提供明细账、无余额表的场景</p>
            </div>
            <div class="space-y-1.5">
                <div class="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white/5 text-sm">
                    <span class="text-violet-400">📄</span>
                    <span class="flex-1 text-gray-300 truncate">${this._esc(name)}</span>
                </div>
            </div>
        </div>`;

        window.ChatMessages?.addMessageHTML?.(html, 'assistant');
    },

    // ──────────────────────────────────────────────────────────
    // ⑧ 工具函数
    // ──────────────────────────────────────────────────────────

    _esc(s) {
        if (!s) return '';
        const d = document.createElement('div');
        d.textContent = s;
        return d.innerHTML;
    },
};

// 暴露到全局
if (typeof window !== 'undefined') {
    window.LedgerToTBModule = LedgerToTBModule;
}
