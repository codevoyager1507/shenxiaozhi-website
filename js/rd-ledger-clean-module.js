/**
 * rd-ledger-clean-module.js — 清洗研发辅助台账模块
 *
 * 范式: 克隆 ip-doc-parse-module 全生命周期范式（单拖拽区版本）
 *
 * 职责:
 *   - 欢迎页「清洗研发辅助台账」入口（pill button）
 *   - 单拖拽区任务卡片: 多年研发支出辅助账 .xls/.xlsx (≤20, ≤100MB)，文件名需含年份
 *   - 调用后端 /api/upload-and-unpack（上传） + /api/run-rd-ledger-clean-pipeline（执行）
 *   - 轮询 /api/status/{task_id} 获取进度 + 结果（毫秒秒表 + 预计时长）
 *   - 显示结果卡片（年份数 / sheet 数 / 下载）
 *   - 历史恢复 _showUploadCardReadOnly / _showResultCardReadOnly
 *
 * 计费: 1 点/次, PRO（专业版）起
 * 版本: 1.0  日期: 2026-06-10
 */

'use strict';

const RdLedgerCleanModule = {

    MAX_FILES: 20,
    MAX_BYTES: 100 * 1024 * 1024,
    ACCEPT_EXTS: ['.xls', '.xlsx', '.zip', '.rar', '.7z'],
    ARCHIVE_EXTS: ['.zip', '.rar', '.7z'],

    // ──────────────────────────────────────────────────────────
    // 工具
    // ──────────────────────────────────────────────────────────

    _esc(s) {
        if (s == null) return '';
        return String(s)
            .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    },

    // ──────────────────────────────────────────────────────────
    // ① 主入口
    // ──────────────────────────────────────────────────────────

    showTaskCard() {
        console.log('[RdLedgerClean] showTaskCard');

        const chatInput = window.ChatInput;
        const welcomeScreen = document.getElementById('welcome-screen');
        const isWelcomeVisible = welcomeScreen && !welcomeScreen.classList.contains('hidden');
        chatInput?.showChatMode?.();
        welcomeScreen?.classList.add('hidden');
        document.getElementById('messages-container')?.classList.remove('hidden');

        if (isWelcomeVisible) {
            window.ChatMessages?.addMessage?.('🧹 清洗研发辅助台账', 'user');
        }

        const cardId = 'rdlc-upload-' + Date.now();
        const cardHtml = `
        <div id="${cardId}" class="rdlc-upload-card space-y-4 p-5 rounded-2xl border border-white/20 bg-gradient-to-br from-white/10 to-white/5 oc-upload-card" style="width:620px;max-width:min(620px,92vw)">
            <!-- 标题栏 -->
            <div class="flex items-center justify-between pb-3 border-b border-white/10">
                <div class="flex items-center gap-2">
                    <span class="text-xl">🧹</span>
                    <span class="font-semibold text-lg">清洗研发辅助台账</span>
                    <span class="text-[10px] text-amber-300 px-1.5 py-0.5 rounded bg-amber-500/10 border border-amber-500/30">⭐专业版</span>
                </div>
                    <div class="flex items-center gap-1.5">
                        <div class="flex items-center rounded-lg overflow-hidden border border-white/15" style="height:26px">
                            <button type="button" onclick="AuditSampleHelper.downloadSample('rd_ledger_clean')"
                                class="flex items-center gap-1 px-2.5 text-xs text-amber-300 hover:bg-amber-500/15 transition-colors h-full"
                                style="background:rgba(245,158,11,0.08);border:none;cursor:pointer" title="下载测试样本文件">
                                <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"/></svg>
                                <span>测试样本</span>
                            </button>
                            <div class="w-px h-full bg-white/15"></div>
                            <button type="button" onclick="AuditSampleHelper.runDemo('rd_ledger_clean', this)"
                                class="flex items-center gap-1 px-2.5 text-xs text-amber-300 hover:bg-amber-500/15 transition-colors h-full"
                                style="background:rgba(245,158,11,0.08);border:none;cursor:pointer" title="使用测试样本直接运行演示">
                                <svg class="w-3.5 h-3.5" fill="currentColor" viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>
                                <span>样本演示</span>
                            </button>
                        </div>
                        <span class="rdlc-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium bg-amber-500/20 text-amber-300 border border-amber-500/30 oc-badge-amber">待上传</span>
                    </div>
            </div>

            <!-- 说明 -->
            <div class="text-xs text-gray-200 space-y-1 leading-relaxed">
                <p>把近 3 年研发支出辅助账一起拖进来（≤20 个 / ≤100 MB），自动清洗为标准化工作簿：</p>
                <ul class="list-disc list-inside text-gray-300 space-y-0.5">
                    <li><span class="text-white">研发支出辅助账 XLS / XLSX</span>（文件名含年份，如「2024年研发台账.xls」）→ 逐年读取标准化</li>
                    <li><span class="text-white">每年输出 2 个 sheet</span>：明细表_YYYY + 研发台账明细汇总_YYYY（含合规过滤标记）</li>
                    <li><span class="text-white">压缩包 ZIP / RAR / 7Z</span>（如有）→ 自动解压后按上述规则识别</li>
                </ul>
            </div>

            <!-- 拖拽区 -->
            <div class="rdlc-drop-zone relative flex flex-col items-center justify-center gap-2 p-5 rounded-xl border-2 border-dashed border-white/20 hover:border-amber-400/40 transition-all cursor-pointer"
                 ondragover="event.preventDefault(); this.classList.add('border-amber-400/60','bg-amber-500/5')"
                 ondragleave="this.classList.remove('border-amber-400/60','bg-amber-500/5')"
                 ondrop="RdLedgerCleanModule._onDrop(event, this)"
                 onclick="this.querySelector('input[type=file]').click()">
                <input type="file" class="hidden" accept=".xls,.xlsx,.zip,.rar,.7z" multiple
                       onchange="RdLedgerCleanModule._onFileSelect(event, this.closest('.rdlc-drop-zone'))">
                <div class="w-10 h-10 rounded-full bg-amber-500/20 flex items-center justify-center">
                    <svg class="w-5 h-5 text-amber-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12"/>
                    </svg>
                </div>
                <span class="text-sm text-gray-100">拖拽台账文件到此处，或点击选择</span>
                <span class="text-xs text-gray-300">支持 XLS / XLSX / ZIP 压缩包 · 单次 ≤20 个 / ≤100 MB · 文件名需含年份</span>
            </div>

            <!-- 文件列表 -->
            <div class="rdlc-file-list hidden mt-2"></div>

            <!-- 提交按钮 / 进度 + 开始新任务 -->
            <div class="oc-action-row">
                <div class="rdlc-submit-area">
                    <button onclick="RdLedgerCleanModule.submit(this)" disabled
                        class="rdlc-submit-btn w-full px-4 py-3 bg-gradient-to-r from-amber-600 to-orange-600 rounded-xl text-white font-semibold text-sm hover:opacity-90 transition-all flex items-center justify-center gap-2 shadow-lg oc-btn-shadow-amber disabled:opacity-40 disabled:cursor-not-allowed"
                        style="border:none;cursor:pointer">
                        <span>🧹</span><span>开始清洗</span>
                    </button>
                </div>
                <button type="button" onclick="RdLedgerCleanModule._startNewTask(this)" class="oc-new-task-btn">
                    <span>＋</span><span>开始新任务</span>
                </button>
            </div>
        </div>`;

        window.ChatMessages?.addMessageHTML?.(cardHtml, 'assistant');

        // 设置 session 类型
        const _setType = (s) => { if (s) s.pipelineType = 'rd_ledger_clean'; };
        _setType(window.ChatState?.state);
        _setType(window.ChatPage?.state);

        // 持久化任务卡数据（供历史恢复）
        window.ChatMessages?.addMessage?.('清洗研发辅助台账任务已创建', 'system', {
            type: 'rd_ledger_clean_task',
            fileNames: [],
        });
    },

    /** 「开始新任务」: 清空已上传文件 + 重新渲染卡片，不回欢迎页 */
    _startNewTask(btn) {
        console.log('[RdLedgerClean] _startNewTask');
        const card = btn?.closest('.rdlc-upload-card');
        if (card) card.remove();
        this._pendingFiles = [];
        this._uploadedTaskId = '';
        this._uploadState = 'idle';
        this._isDemoMode = false;
        this.showTaskCard();
    },

    // ──────────────────────────────────────────────────────────
    // ② 文件选择 / 拖拽
    // ──────────────────────────────────────────────────────────

    _pendingFiles: [],   // File[]
    _uploadedTaskId: '',
    _uploadState: 'idle',
    _isDemoMode: false,

    async _onDrop(event, dropZone) {
        event.preventDefault();
        dropZone.classList.remove('border-amber-400/60', 'bg-amber-500/5');
        const files = window.DropZoneHelper
            ? await window.DropZoneHelper.extractFiles(event.dataTransfer)
            : Array.from(event.dataTransfer?.files || []);
        this._addFiles(files, dropZone);
    },

    _onFileSelect(event, dropZone) {
        const files = Array.from(event.target.files || []);
        this._addFiles(files, dropZone);
        event.target.value = '';
    },

    _addFiles(files, dropZone) {
        if (!files.length) return;

        // 过滤类型
        const valid = files.filter(f => {
            const ext = '.' + (f.name.split('.').pop() || '').toLowerCase();
            return this.ACCEPT_EXTS.includes(ext);
        });
        if (valid.length === 0) {
            window.ChatMessages?.addMessage?.('⚠️ 仅支持 XLS / XLSX / ZIP / RAR / 7Z 文件', 'assistant');
            return;
        }

        // 合并到 _pendingFiles，按文件名去重
        const seen = new Set(this._pendingFiles.map(f => f.name));
        for (const f of valid) {
            if (!seen.has(f.name)) {
                this._pendingFiles.push(f);
                seen.add(f.name);
            }
        }

        if (this._pendingFiles.length > this.MAX_FILES) {
            window.ChatMessages?.addMessage?.(`⚠️ 单次最多 ${this.MAX_FILES} 个文件（当前 ${this._pendingFiles.length} 个）`, 'assistant');
            this._pendingFiles = this._pendingFiles.slice(0, this.MAX_FILES);
        }
        const totalBytes = this._pendingFiles.reduce((s, f) => s + f.size, 0);
        if (totalBytes > this.MAX_BYTES) {
            const mb = (totalBytes / 1024 / 1024).toFixed(1);
            window.ChatMessages?.addMessage?.(`⚠️ 单次上传总大小不能超过 100 MB（当前 ${mb} MB），请删除部分文件后重试`, 'assistant');
        }

        const card = dropZone.closest('.rdlc-upload-card');
        this._renderFileList(card);

        if (this._uploadState === 'idle') {
            this._doUpload(card);
        }
    },

    _renderFileList(card) {
        const listEl = card?.querySelector('.rdlc-file-list');
        if (!listEl) return;
        if (this._pendingFiles.length === 0) {
            listEl.classList.add('hidden');
            listEl.innerHTML = '';
            return;
        }
        listEl.classList.remove('hidden');

        const totalMb = (this._pendingFiles.reduce((s, f) => s + f.size, 0) / 1024 / 1024).toFixed(1);

        const summary = `
            <div class="oc-file-list-header flex items-center gap-2 px-1 pb-2 text-xs sticky top-0">
                <span>📒 ${this._pendingFiles.length} 个文件</span>
                <span class="oc-file-header-muted">· 合计 ${totalMb} MB</span>
                <span class="oc-file-header-muted ml-auto">年份由文件名自动识别</span>
            </div>`;

        const items = this._pendingFiles.map((f, idx) => {
            const sizeMb = (f.size / 1024 / 1024).toFixed(1);
            const yearMatch = f.name.match(/20\d{2}/);
            const yearTag = yearMatch
                ? `<span class="text-xs text-amber-300 shrink-0">${yearMatch[0]} 年</span>`
                : `<span class="text-xs text-red-300 shrink-0" title="文件名未含年份">⚠ 无年份</span>`;
            return `
            <div class="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white/5 text-sm">
                <span>📒</span>
                <span class="flex-1 text-gray-200 truncate">${this._esc(f.name)}</span>
                ${yearTag}
                <span class="text-xs text-gray-400 shrink-0">${sizeMb}MB</span>
                <button onclick="RdLedgerCleanModule._removeFile(${idx}, this)"
                    class="text-xs text-gray-400 hover:text-red-300 transition-colors px-1 shrink-0"
                    style="border:none;background:transparent;cursor:pointer" title="移除">✕</button>
            </div>`;
        }).join('');

        listEl.innerHTML = summary + `<div class="space-y-1.5 max-h-64 overflow-y-auto pr-1 rdlc-file-scroll">${items}</div>`;
    },

    _removeFile(idx, btn) {
        const card = btn.closest('.rdlc-upload-card');
        this._pendingFiles.splice(idx, 1);
        this._renderFileList(card);
        // 移除后重置上传状态，让下次 _addFiles 触发重新上传
        this._uploadedTaskId = '';
        this._uploadState = 'idle';
        this._updateSubmitButton(card);
    },

    // ──────────────────────────────────────────────────────────
    // ③ 上传到 /api/upload-and-unpack
    // ──────────────────────────────────────────────────────────

    async _doUpload(card) {
        if (!this._pendingFiles.length) return;
        this._uploadState = 'uploading';

        const badge = card?.querySelector('.rdlc-status-badge');
        const dropZone = card?.querySelector('.rdlc-drop-zone');
        const submitArea = card?.querySelector('.rdlc-submit-area');

        if (badge) { badge.textContent = '上传中'; badge.className = 'rdlc-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium bg-sky-500/20 text-sky-300 border border-sky-500/30 oc-badge-sky'; }
        if (dropZone) { dropZone.style.pointerEvents = 'none'; dropZone.style.opacity = '0.5'; }

        const totalBytes = this._pendingFiles.reduce((s, f) => s + f.size, 0);
        const totalMb = (totalBytes / 1024 / 1024).toFixed(1);
        if (submitArea) {
            submitArea.innerHTML = `
            <div class="rdlc-upload-progress w-full space-y-2 py-0.5">
                <div class="flex items-center justify-between text-xs">
                    <span class="rdlc-up-step text-gray-200">📤 正在上传 ${this._pendingFiles.length} 个文件...</span>
                    <span class="rdlc-up-pct text-sky-300 font-mono tabular-nums">0%&nbsp;·&nbsp;0.0 / ${totalMb} MB</span>
                </div>
                <div class="w-full rounded-full h-2 overflow-hidden" style="background:rgba(255,255,255,0.1)">
                    <div class="rdlc-up-bar h-full rounded-full"
                         style="width:0%;background:linear-gradient(90deg,#0ea5e9,#f59e0b);transition:width 0.2s linear"></div>
                </div>
            </div>`;
        }

        const backendUrl = window.ChatInput?.backendUrl || '';
        const url = `${backendUrl}/api/upload-and-unpack`;

        try {
            const data = await this._xhrUpload(url, this._pendingFiles, card, totalBytes);
            if (!data.task_id) throw new Error('服务器未返回 task_id');

            this._uploadedTaskId = data.task_id;
            this._uploadState = 'uploaded';

            // 还原提交按钮
            if (submitArea) {
                submitArea.innerHTML = `
                <button onclick="RdLedgerCleanModule.submit(this)"
                    class="rdlc-submit-btn w-full px-4 py-3 bg-gradient-to-r from-amber-600 to-orange-600 rounded-xl text-white font-semibold text-sm hover:opacity-90 transition-all flex items-center justify-center gap-2 shadow-lg oc-btn-shadow-amber"
                    style="border:none;cursor:pointer">
                    <span>🧹</span><span>开始清洗</span>
                </button>`;
            }
            if (badge) { badge.textContent = '待清洗'; badge.className = 'rdlc-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium bg-amber-500/20 text-amber-300 border border-amber-500/30 oc-badge-amber'; }
            if (dropZone) { dropZone.style.pointerEvents = ''; dropZone.style.opacity = ''; }

            console.log('[RdLedgerClean] 上传完成, task_id =', this._uploadedTaskId);
        } catch (e) {
            console.error('[RdLedgerClean] 上传失败:', e);
            this._uploadState = 'idle';
            if (badge) { badge.textContent = '上传失败'; badge.className = 'rdlc-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium bg-red-500/20 text-red-300 border border-red-500/30 oc-badge-red'; }
            if (submitArea) {
                submitArea.innerHTML = `
                <button onclick="RdLedgerCleanModule._doUpload(this.closest('.rdlc-upload-card'))"
                    class="rdlc-submit-btn w-full px-4 py-3 bg-gradient-to-r from-red-600 to-orange-600 rounded-xl text-white font-semibold text-sm hover:opacity-90 transition-all flex items-center justify-center gap-2"
                    style="border:none;cursor:pointer">
                    <span>🔄</span><span>重新上传</span>
                </button>`;
            }
            if (dropZone) { dropZone.style.pointerEvents = ''; dropZone.style.opacity = ''; }
            window.ChatMessages?.addMessage?.(`⚠️ 上传失败: ${e.message}`, 'assistant');
        }
    },

    /** 用 XMLHttpRequest 上传以获取进度事件 */
    _xhrUpload(url, files, card, totalBytes) {
        return new Promise((resolve, reject) => {
            const formData = new FormData();
            for (const f of files) formData.append('files', f);
            // 台账清洗无需后端做文件类型识别
            formData.append('skip_identify', 'true');

            const xhr = new XMLHttpRequest();
            xhr.open('POST', url, true);

            // 鉴权
            const token = window.utils?.getToken?.();
            if (token) xhr.setRequestHeader('Authorization', `Bearer ${token}`);

            const bar = card?.querySelector('.rdlc-up-bar');
            const pctEl = card?.querySelector('.rdlc-up-pct');
            const stepEl = card?.querySelector('.rdlc-up-step');
            const totalMb = (totalBytes / 1024 / 1024).toFixed(1);

            xhr.upload.onprogress = (e) => {
                if (!e.lengthComputable) return;
                const pct = Math.min(100, (e.loaded / e.total) * 100);
                const loadedMb = (e.loaded / 1024 / 1024).toFixed(1);
                if (bar) bar.style.width = pct.toFixed(1) + '%';
                if (pctEl) pctEl.textContent = Math.round(pct) + '%\u00a0·\u00a0' + loadedMb + ' / ' + totalMb + ' MB';
                if (pct >= 100 && stepEl) stepEl.textContent = '🧠 服务器接收中...';
            };

            xhr.onload = () => {
                if (xhr.status >= 200 && xhr.status < 300) {
                    try { resolve(JSON.parse(xhr.responseText || '{}')); }
                    catch (e) { reject(new Error('响应解析失败')); }
                } else {
                    let msg = window.utils.friendlyHttpError(xhr.status);
                    try { const err = JSON.parse(xhr.responseText || '{}'); if (err.detail) msg = err.detail; } catch (_) { }
                    reject(new Error(msg));
                }
            };
            xhr.onerror = () => reject(new Error('网络错误'));
            xhr.onabort = () => reject(new Error('上传已取消'));

            xhr.send(formData);
        });
    },

    _updateSubmitButton(card) {
        const btn = card?.querySelector('.rdlc-submit-btn');
        if (!btn) return;
        btn.disabled = !(this._uploadState === 'uploaded' && !!this._uploadedTaskId);
    },

    // ──────────────────────────────────────────────────────────
    // ④ 提交 — 启动后端流水线 + 轮询
    // ──────────────────────────────────────────────────────────

    async submit(btn) {
        const card = btn.closest('.rdlc-upload-card');
        if (!card) return;

        if (this._uploadState === 'idle' && this._pendingFiles.length) {
            await this._doUpload(card);
            if (this._uploadState !== 'uploaded') return;
        }
        if (this._uploadState !== 'uploaded' || !this._uploadedTaskId) return;

        const xlsCount = this._pendingFiles.filter(f => /\.(xls|xlsx)$/i.test(f.name)).length;
        const archiveCount = this._pendingFiles.filter(f => /\.(zip|rar|7z)$/i.test(f.name)).length;
        if (xlsCount === 0 && archiveCount === 0 && !this._isDemoMode) {
            window.ChatMessages?.addMessage?.('⚠️ 至少需要 1 个研发台账 XLS/XLSX 文件（或包含台账的压缩包）', 'assistant');
            return;
        }

        btn.disabled = true;
        btn.innerHTML = '<span>⏳</span><span>清洗中...</span>';

        const badge = card.querySelector('.rdlc-status-badge');
        if (badge) { badge.textContent = '清洗中'; badge.className = 'rdlc-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium bg-sky-500/20 text-sky-300 border border-sky-500/30 oc-badge-sky animate-pulse'; }

        const backendUrl = window.ChatInput?.backendUrl || '';
        const taskId = this._uploadedTaskId;

        // 启动后端流水线
        try {
            const startResp = await window.utils.fetchWithAuth(`${backendUrl}/api/run-rd-ledger-clean-pipeline`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    source: 'upload',
                    task_id: taskId,
                    company_name: '',
                }),
            });

            if (startResp.status === 402) {
                const err = await startResp.json().catch(() => ({}));
                if (badge) { badge.textContent = '配额不足'; badge.className = 'rdlc-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium bg-amber-500/20 text-amber-300 border border-amber-500/30 oc-badge-amber'; }
                window.ChatMessages?.addMessage?.(`⚠️ ${err.message || '配额不足'}`, 'assistant');
                btn.disabled = false;
                btn.innerHTML = '<span>🧹</span><span>开始清洗</span>';
                return;
            }
            if (startResp.status === 429) {
                const err = await startResp.json().catch(() => ({}));
                if (badge) { badge.textContent = '排队中'; badge.className = 'rdlc-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium bg-amber-500/20 text-amber-300 border border-amber-500/30 oc-badge-amber'; }
                window.ChatMessages?.addMessage?.(`⚠️ ${err.message || '并发达上限'}`, 'assistant');
                btn.disabled = false;
                btn.innerHTML = '<span>🧹</span><span>稍后重试</span>';
                return;
            }
            if (!startResp.ok) {
                const err = await startResp.json().catch(() => ({}));
                throw new Error(err.detail || window.utils.friendlyHttpError(startResp.status));
            }

            // 启动进度条（按台账文件数估时，约 20 秒/年）
            const ledgerNum = this._isDemoMode ? 3 : this._pendingFiles.filter(f => /\.(xls|xlsx)$/i.test(f.name)).length;
            const progress = this._startProgress(card, ledgerNum);
            this._pollStatus(taskId, card, badge, btn, progress);

        } catch (e) {
            console.error('[RdLedgerClean] 启动失败:', e);
            if (badge) { badge.textContent = '失败'; badge.className = 'rdlc-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium bg-red-500/20 text-red-300 border border-red-500/30 oc-badge-red'; }
            window.ChatMessages?.addMessage?.(`⚠️ 启动失败: ${e.message}`, 'assistant');
            btn.disabled = false;
            btn.innerHTML = '<span>🧹</span><span>重新清洗</span>';
        }
    },

    // ──────────────────────────────────────────────────────────
    // ⑤ 进度条 + 毫秒秒表 + 预计时长
    // ──────────────────────────────────────────────────────────

    _startProgress(card, ledgerCount = 0) {
        const area = card.querySelector('.rdlc-submit-area');
        if (!area) return { stop: () => { }, update: () => { } };

        const estSec = Math.max(30, ledgerCount * 20);

        area.innerHTML = `
        <div class="rdlc-progress w-full space-y-2 py-0.5">
            <div class="flex items-center justify-between text-xs mb-1">
                <span class="rdlc-progress-step text-gray-200">🧹 准备清洗 ${ledgerCount || ''} 个年度台账...</span>
                <span class="rdlc-progress-pct text-amber-300 font-mono tabular-nums">00:00.00</span>
            </div>
            <div class="w-full rounded-full h-2 overflow-hidden" style="background:rgba(255,255,255,0.1)">
                <div class="rdlc-progress-bar h-full rounded-full"
                     style="width:0%;background:linear-gradient(90deg,#f59e0b,#f97316);transition:width 0.4s ease"></div>
            </div>
            <div class="text-xs text-gray-300 text-center tracking-wide">⏱ 预计耗时约 ${estSec} 秒（约 20 秒/年）</div>
        </div>`;

        const bar = area.querySelector('.rdlc-progress-bar');
        const pctEl = area.querySelector('.rdlc-progress-pct');
        const stepEl = area.querySelector('.rdlc-progress-step');
        const startTs = Date.now();
        let stoppedFlag = false;
        const fmt = window.UI?.formatTime || ((ms) => (ms / 1000).toFixed(2) + 's');

        // 计时器：100ms 刷新毫秒秒表
        const timer = setInterval(() => {
            if (stoppedFlag) { clearInterval(timer); return; }
            const elapsedMs = Date.now() - startTs;
            if (pctEl) pctEl.textContent = fmt(elapsedMs);
        }, 100);

        return {
            /**
             * @param {number} serverPct  - 后端 progress (0-100)
             * @param {string} currentStep - 后端 current_step 文案
             */
            update(serverPct, currentStep) {
                if (typeof serverPct === 'number' && serverPct > 0 && bar) {
                    const localWidth = parseFloat(bar.style.width) || 0;
                    if (serverPct > localWidth) {
                        bar.style.width = Math.min(98, serverPct) + '%';
                    }
                }
                if (currentStep && stepEl) stepEl.textContent = currentStep;
            },
            stop(success = true) {
                stoppedFlag = true;
                clearInterval(timer);
                const stopMs = Date.now() - startTs;
                if (bar) { bar.style.width = '100%'; bar.style.transition = 'width 0.3s ease'; }
                if (pctEl) pctEl.textContent = fmt(stopMs);
                if (stepEl) stepEl.textContent = success ? '✅ 清洗完成！' : '❌ 清洗失败';
                if (!success && bar) bar.style.background = 'linear-gradient(90deg,#ef4444,#f97316)';
            },
        };
    },

    async _pollStatus(taskId, card, badge, btn, progress) {
        const backendUrl = window.ChatInput?.backendUrl || '';
        const maxAttempts = 600; // 600 * 2s = 20 分钟
        let attempt = 0;
        const self = this;

        const tick = async () => {
            attempt++;
            if (attempt > maxAttempts) {
                progress.stop(false);
                if (badge) { badge.textContent = '超时'; badge.className = 'rdlc-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium bg-red-500/20 text-red-300 border border-red-500/30 oc-badge-red'; }
                window.ChatMessages?.addMessage?.('⚠️ 清洗超时（20 分钟），请稍后查看历史记录', 'assistant');
                return;
            }

            try {
                const resp = await window.utils.fetchWithAuth(`${backendUrl}/api/status/${taskId}`);
                if (!resp.ok) {
                    setTimeout(tick, 2000);
                    return;
                }
                const data = await resp.json();
                const status = data.status || '';
                const pct = data.progress || 0;
                const step = data.current_step || '';

                progress.update(pct, step);

                if (status === 'completed') {
                    progress.stop(true);
                    if (badge) { badge.textContent = '已完成'; badge.className = 'rdlc-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium bg-green-500/20 text-green-300 border border-green-500/30 oc-badge-green'; }

                    const rm = data._result_meta || {};
                    const result = {
                        task_id: taskId,
                        company_name: data.company_name || '清洗研发辅助台账',
                        output_files: data.output_files || [],
                        elapsed_seconds: data.elapsed_seconds || data.elapsed_time || 0,
                        // ⭐ 平铺字段（balance_clean 模式），历史恢复直接可用
                        year_count: rm.year_count ?? 0,
                        years: rm.years ?? '',
                        sheet_count: rm.sheet_count ?? 0,
                        file_count: rm.file_count ?? 0,
                        _result_meta: rm,  // 旧版兼容
                    };
                    self._showResultCard(result);

                    // ⭐ 平铺存储，历史恢复不依赖 _result_meta
                    window.ChatMessages?.addMessage?.('清洗研发辅助台账完成', 'system', {
                        type: 'rd_ledger_clean_result',
                        task_id: taskId,
                        company_name: result.company_name,
                        output_files: result.output_files,
                        elapsed_seconds: result.elapsed_seconds,
                        year_count: result.year_count,
                        years: result.years,
                        sheet_count: result.sheet_count,
                        file_count: result.file_count,
                        _result_meta: rm,  // 旧版兼容
                    });

                    if (window.HistoryCardRegistry?.bindAndSave) {
                        window.HistoryCardRegistry.bindAndSave(result, 'rd_ledger_clean');
                    }

                    self._resetState();
                    return;
                }

                if (status === 'failed' || status === 'error') {
                    progress.stop(false);
                    if (badge) { badge.textContent = '失败'; badge.className = 'rdlc-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium bg-red-500/20 text-red-300 border border-red-500/30 oc-badge-red'; }
                    window.ChatMessages?.addMessage?.(`⚠️ 清洗失败: ${data.error || data.current_step || '未知错误'}`, 'assistant');
                    if (btn) { btn.disabled = false; btn.innerHTML = '<span>🧹</span><span>重新清洗</span>'; }
                    return;
                }

                setTimeout(tick, 2000);
            } catch (e) {
                console.warn('[RdLedgerClean] 轮询出错，2s 后重试:', e);
                setTimeout(tick, 2000);
            }
        };

        setTimeout(tick, 1500);
    },

    _resetState() {
        this._pendingFiles = [];
        this._uploadedTaskId = '';
        this._uploadState = 'idle';
    },

    // ──────────────────────────────────────────────────────────
    // ⑥ 结果卡片
    // ──────────────────────────────────────────────────────────

    _showResultCard(result) {
        console.log('[RdLedgerClean] 显示结果卡片');

        const backendUrl = window.ChatInput?.backendUrl || '';
        const getAuthUrl = window.getAuthUrl || ((u) => {
            const t = window.utils?.getToken?.();
            return t ? `${u}${u.includes('?') ? '&' : '?'}token=${t}` : u;
        });

        const outputFiles = result.output_files || [];
        const mainFile = outputFiles[0] || { name: '清洗研发辅助台账.xlsx', type: 'rd_ledger_clean' };
        const filename = mainFile.name || '清洗研发辅助台账.xlsx';
        const fileType = mainFile.type || 'rd_ledger_clean';
        const taskId = result.task_id || mainFile.task_id || '';
        const downloadUrl = taskId
            ? getAuthUrl(`${backendUrl}/api/download-pipeline-file/${taskId}/${encodeURIComponent(fileType)}`)
            : '#';

        const meta = result._result_meta || {};
        // ⭐ 平铺字段优先（新版），回退到 _result_meta（旧版历史记录兼容）
        const yearCount = result.year_count ?? meta.year_count ?? 0;
        const years = result.years ?? meta.years ?? '';
        const sheetCount = result.sheet_count ?? meta.sheet_count ?? 0;
        const fileCount = result.file_count ?? meta.file_count ?? 0;

        const elapsed = result.elapsed_seconds || 0;
        const timeStr = (window.UI?.formatTime || ((ms) => `${(ms / 1000).toFixed(2)}s`))(elapsed * 1000);

        const metricsHtml = `
            <div class="grid grid-cols-3 gap-3 mb-5">
                <div class="bg-white/5 rounded-xl p-3 text-center">
                    <p class="text-xs text-gray-300 mb-1">清洗年度</p>
                    <p class="text-lg font-bold text-amber-300">${yearCount} 年</p>
                </div>
                <div class="bg-white/5 rounded-xl p-3 text-center">
                    <p class="text-xs text-gray-300 mb-1">输出 Sheet</p>
                    <p class="text-lg font-bold text-orange-300">${sheetCount}</p>
                </div>
                <div class="bg-white/5 rounded-xl p-3 text-center">
                    <p class="text-xs text-gray-300 mb-1">源文件</p>
                    <p class="text-lg font-bold text-gray-200">${fileCount} 个</p>
                </div>
            </div>
            ${years ? `<p class="text-xs text-gray-300 text-center mb-4">覆盖年度：<span class="text-amber-200 font-medium">${this._esc(years)}</span></p>` : ''}`;

        // 下载卡
        const fileCardHtml = window.ChatUI?.downloadFileCard ? window.ChatUI.downloadFileCard({
            label: '标准化研发台账工作簿（明细 + 汇总 × 各年度）',
            filename: this._esc(filename),
            url: downloadUrl,
            iconColor: '#f59e0b',
            btnColor: '#d97706',
        }) : `<a href="${downloadUrl}" download class="block p-4 bg-amber-600/20 rounded-xl text-center text-sm text-amber-300 hover:bg-amber-600/30 transition-all">📥 下载 ${this._esc(filename)}</a>`;

        const html = `
        <div class="bg-gradient-to-b from-gray-800/50 to-gray-900/50 rounded-2xl rounded-tl-sm p-6 border border-white/10" style="width:620px;max-width:min(620px,92vw)">
            <div class="text-center mb-5">
                <div class="w-16 h-16 mx-auto bg-amber-500 rounded-full flex items-center justify-center mb-4 shadow-lg shadow-amber-500/30">
                    <svg class="w-8 h-8 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="3" d="M5 13l4 4L19 7"/></svg>
                </div>
                <h3 class="text-xl font-bold mb-2">🧹 研发辅助台账清洗完成</h3>
                <p class="text-sm text-gray-300">${this._esc(result.company_name || '清洗研发辅助台账')} · 耗时 ${timeStr}</p>
            </div>

            ${metricsHtml}

            <div class="flex flex-col gap-3 mb-4">${fileCardHtml}</div>

            <div class="grid grid-cols-2 gap-3 mt-3 max-w-lg mx-auto">
                <button onclick="window.SharePoster?.shareAuditResult?.({company_name:'${this._esc(result.company_name || '')}',task_type:'rd_ledger_clean',scene:'rd_ledger_clean_complete'})"
                    class="flex items-center justify-center gap-2 px-4 py-3 bg-amber-600 hover:bg-amber-500 rounded-xl text-sm text-white transition-all" style="border:none;cursor:pointer">
                    🔗 分享好友
                </button>
                <button onclick="ChatInput.resetChat()"
                    class="flex items-center justify-center px-4 py-3 bg-white/5 hover:bg-white/10 rounded-xl border border-white/10 text-sm text-gray-300 transition-all" style="cursor:pointer">
                    + 处理新文件
                </button>
            </div>
        </div>`;

        window.ChatMessages?.addMessageHTML?.(html, 'assistant');
    },

    // ──────────────────────────────────────────────────────────
    // ⑦ 历史恢复 — 只读卡片
    // ──────────────────────────────────────────────────────────

    _showUploadCardReadOnly(meta) {
        const names = (meta && meta.fileNames) || [];
        const cardId = 'rdlc-ro-' + Date.now();
        const html = `
        <div id="${cardId}" class="rdlc-upload-card space-y-3 p-5 rounded-2xl border border-white/20 bg-gradient-to-br from-white/10 to-white/5 oc-upload-card" style="width:520px;max-width:min(520px,90vw)">
            <div class="flex items-center justify-between pb-3 border-b border-white/10">
                <div class="flex items-center gap-2">
                    <span class="text-xl">🧹</span>
                    <span class="font-semibold text-lg">清洗研发辅助台账</span>
                </div>
                <span class="px-2.5 py-0.5 rounded-full text-xs font-medium bg-green-500/20 text-green-300 border border-green-500/30 oc-badge-green">已完成</span>
            </div>
            <div class="text-xs text-gray-200 leading-relaxed">
                <p>📒 多年研发支出辅助账 XLS/XLSX → 标准化工作簿（明细表 + 明细汇总 × 各年度）</p>
            </div>
            ${names.length ? `<div class="space-y-1.5">${names.map(n => `
                <div class="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white/5 text-sm">
                    <span class="text-amber-300">📒</span>
                    <span class="flex-1 text-gray-200 truncate">${this._esc(n)}</span>
                </div>`).join('')}</div>` : ''}
        </div>`;
        window.ChatMessages?.addMessageHTML?.(html, 'assistant');
    },

    _showResultCardReadOnly(meta) {
        if (!meta) return;
        // ⭐ 与 balance_clean 完全一致：直接把 meta 传给 _showResultCard
        this._showResultCard(meta);
    },
};

// 暴露到 window
window.RdLedgerCleanModule = RdLedgerCleanModule;
