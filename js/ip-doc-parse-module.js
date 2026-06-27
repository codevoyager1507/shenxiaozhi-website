/**
 * ip-doc-parse-module.js — 知识产权文档解析模块
 *
 * 范式: 克隆 cashflow-generate-module 全生命周期范式（单拖拽区版本）
 *
 * 职责:
 *   - 欢迎页「解析知识产权文档」入口（pill button）
 *   - 单拖拽区任务卡片: 多个 PDF 专利证书 (≤50, ≤50MB) + 可选 1 个 XLSX 汇总表
 *   - 调用后端 /api/upload-and-unpack（上传） + /api/run-ip-doc-parse-pipeline（执行）
 *   - 轮询 /api/status/{task_id} 获取进度 + 结果
 *   - 显示结果卡片（PDF 数 / 对比差异数 / 下载）
 *   - 历史恢复 _showUploadCardReadOnly / _showResultCardReadOnly
 *
 * 计费: 1 点/次, PRO（专业版）起
 * 版本: 2.0  日期: 2026-05-19
 */

'use strict';

const IPDocParseModule = {

    MAX_FILES: 50,
    MAX_BYTES: 50 * 1024 * 1024,
    ACCEPT_EXTS: ['.pdf', '.xlsx', '.xls', '.zip', '.rar', '.7z'],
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
        console.log('[IPDocParse] showTaskCard');

        const chatInput = window.ChatInput;
        const welcomeScreen = document.getElementById('welcome-screen');
        const isWelcomeVisible = welcomeScreen && !welcomeScreen.classList.contains('hidden');
        chatInput?.showChatMode?.();
        welcomeScreen?.classList.add('hidden');
        document.getElementById('messages-container')?.classList.remove('hidden');

        if (isWelcomeVisible) {
            window.ChatMessages?.addMessage?.('📜 解析知识产权文档', 'user');
        }

        const cardId = 'ipdp-upload-' + Date.now();
        const cardHtml = `
        <div id="${cardId}" class="ipdp-upload-card space-y-4 p-5 rounded-2xl border border-white/20 bg-gradient-to-br from-white/10 to-white/5 oc-upload-card" style="width:620px;max-width:min(620px,92vw)">
            <!-- 标题栏 -->
            <div class="flex items-center justify-between pb-3 border-b border-white/10">
                <div class="flex items-center gap-2">
                    <span class="text-xl">📜</span>
                    <span class="font-semibold text-lg">解析知识产权文档</span>
                    <span class="text-[10px] text-amber-300 px-1.5 py-0.5 rounded bg-amber-500/10 border border-amber-500/30">⭐专业版</span>
                </div>
                <span class="ipdp-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-500/20 text-blue-300 border border-blue-500/30 oc-badge-blue">待上传</span>
            </div>

            <!-- 说明 -->
            <div class="text-xs text-gray-200 space-y-1 leading-relaxed">
                <p>把所有相关文件一起拖进来（≤50 个 / ≤50 MB），后端会自动识别：</p>
                <ul class="list-disc list-inside text-gray-300 space-y-0.5">
                    <li><span class="text-white">PDF 专利证书</span> → OCR 识别专利号/名称/类型/授权日期</li>
                    <li><span class="text-white">企业知识产权汇总表 XLSX</span>（如有）→ 自动比对差异 + 生成近 3 年底稿</li>
                    <li><span class="text-white">压缩包 ZIP / RAR / 7Z</span>（如有）→ 自动解压后按上述规则识别</li>
                </ul>
            </div>

            <!-- 拖拽区 -->
            <div class="ipdp-drop-zone relative flex flex-col items-center justify-center gap-2 p-5 rounded-xl border-2 border-dashed border-white/20 hover:border-indigo-400/40 transition-all cursor-pointer"
                 ondragover="event.preventDefault(); this.classList.add('border-indigo-400/60','bg-indigo-500/5')"
                 ondragleave="this.classList.remove('border-indigo-400/60','bg-indigo-500/5')"
                 ondrop="IPDocParseModule._onDrop(event, this)"
                 onclick="this.querySelector('input[type=file]').click()">
                <input type="file" class="hidden" accept=".pdf,.xlsx,.xls,.zip,.rar,.7z" multiple
                       onchange="IPDocParseModule._onFileSelect(event, this.closest('.ipdp-drop-zone'))">
                <div class="w-10 h-10 rounded-full bg-indigo-500/20 flex items-center justify-center">
                    <svg class="w-5 h-5 text-indigo-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12"/>
                    </svg>
                </div>
                <span class="text-sm text-gray-100">拖拽文件到此处，或点击选择</span>
                <span class="text-xs text-gray-300">支持 PDF / XLSX / ZIP 压缩包 · 单次 ≤50 个 / ≤50 MB · 文件类型由后续解析自动识别</span>
            </div>

            <!-- 文件列表 -->
            <div class="ipdp-file-list hidden mt-2"></div>

            <!-- 提交按钮 / 进度 + 开始新任务 -->
            <div class="oc-action-row">
                <div class="ipdp-submit-area">
                    <button onclick="IPDocParseModule.submit(this)" disabled
                        class="ipdp-submit-btn w-full px-4 py-3 bg-gradient-to-r from-indigo-600 to-purple-600 rounded-xl text-white font-semibold text-sm hover:opacity-90 transition-all flex items-center justify-center gap-2 shadow-lg shadow-indigo-500/20 disabled:opacity-40 disabled:cursor-not-allowed"
                        style="border:none;cursor:pointer">
                        <span>📜</span><span>开始解析</span>
                    </button>
                </div>
                <button type="button" onclick="IPDocParseModule._startNewTask(this)" class="oc-new-task-btn">
                    <span>＋</span><span>开始新任务</span>
                </button>
            </div>
        </div>`;

        window.ChatMessages?.addMessageHTML?.(cardHtml, 'assistant');

        // 设置 session 类型
        const _setType = (s) => { if (s) s.pipelineType = 'ip_doc_parse'; };
        _setType(window.ChatState?.state);
        _setType(window.ChatPage?.state);

        // 持久化任务卡数据（供历史恢复）
        window.ChatMessages?.addMessage?.('知识产权文档解析任务已创建', 'system', {
            type: 'ip_doc_parse_task',
            fileNames: [],
        });
    },

    /** 「开始新任务」: 清空已上传文件 + 重新渲染卡片，不回欢迎页 */
    _startNewTask(btn) {
        console.log('[IPDocParse] _startNewTask');
        const card = btn?.closest('.ipdp-upload-card');
        if (card) card.remove();
        this._pendingFiles = [];
        this._uploadedTaskId = '';
        this._uploadState = 'idle';
        this.showTaskCard();
    },

    // ──────────────────────────────────────────────────────────
    // ② 文件选择 / 拖拽
    // ──────────────────────────────────────────────────────────

    _pendingFiles: [],   // File[]
    _uploadedTaskId: '',
    _uploadState: 'idle',

    async _onDrop(event, dropZone) {
        event.preventDefault();
        dropZone.classList.remove('border-indigo-400/60', 'bg-indigo-500/5');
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
            window.ChatMessages?.addMessage?.('⚠️ 仅支持 PDF / XLSX / ZIP / RAR / 7Z 文件', 'assistant');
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

        // 前端配额校验：仅控制文件数量上限 + 总大小，**不**识别文件类型，统一委托后端解析
        if (this._pendingFiles.length > this.MAX_FILES) {
            window.ChatMessages?.addMessage?.(`⚠️ 单次最多 ${this.MAX_FILES} 个文件（当前 ${this._pendingFiles.length} 个）`, 'assistant');
            this._pendingFiles = this._pendingFiles.slice(0, this.MAX_FILES);
        }
        const totalBytes = this._pendingFiles.reduce((s, f) => s + f.size, 0);
        if (totalBytes > this.MAX_BYTES) {
            const mb = (totalBytes / 1024 / 1024).toFixed(1);
            window.ChatMessages?.addMessage?.(`⚠️ 单次上传总大小不能超过 50 MB（当前 ${mb} MB），请删除部分文件后重试`, 'assistant');
        }

        const card = dropZone.closest('.ipdp-upload-card');
        this._renderFileList(card);

        if (this._uploadState === 'idle') {
            this._doUpload(card);
        } else if (this._uploadState === 'uploaded') {
            // 二次拖入新文件：重置状态，重新上传所有文件（含新加的）
            this._uploadedTaskId = '';
            this._uploadState = 'idle';
            const badge = card?.querySelector('.ipdp-status-badge');
            if (badge) { badge.textContent = '待上传'; badge.className = 'ipdp-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-500/20 text-blue-300 border border-blue-500/30 oc-badge-blue'; }
            this._doUpload(card);
        }
    },

    _renderFileList(card) {
        const listEl = card?.querySelector('.ipdp-file-list');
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
                <span>📄 ${this._pendingFiles.length} 个文件</span>
                <span class="oc-file-header-muted">· 合计 ${totalMb} MB</span>
                <span class="oc-file-header-muted ml-auto">文件类型由后续解析自动识别</span>
            </div>`;

        const items = this._pendingFiles.map((f, idx) => {
            const sizeMb = (f.size / 1024 / 1024).toFixed(1);
            return `
            <div class="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white/5 text-sm">
                <span>📄</span>
                <span class="flex-1 text-gray-200 truncate">${this._esc(f.name)}</span>
                <span class="text-xs text-gray-400 shrink-0">${sizeMb}MB</span>
                <button onclick="IPDocParseModule._removeFile(${idx}, this)"
                    class="text-xs text-gray-400 hover:text-red-300 transition-colors px-1 shrink-0"
                    style="border:none;background:transparent;cursor:pointer" title="移除">✕</button>
            </div>`;
        }).join('');

        listEl.innerHTML = summary + `<div class="space-y-1.5 max-h-64 overflow-y-auto pr-1 ipdp-file-scroll">${items}</div>`;
    },

    _removeFile(idx, btn) {
        const card = btn.closest('.ipdp-upload-card');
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

        const badge = card?.querySelector('.ipdp-status-badge');
        const btn = card?.querySelector('.ipdp-submit-btn');
        const dropZone = card?.querySelector('.ipdp-drop-zone');
        const submitArea = card?.querySelector('.ipdp-submit-area');

        if (badge) { badge.textContent = '上传中'; badge.className = 'ipdp-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium bg-sky-500/20 text-sky-300 border border-sky-500/30 oc-badge-sky'; }
        if (dropZone) { dropZone.style.pointerEvents = 'none'; dropZone.style.opacity = '0.5'; }

        // 渲染上传进度条 UI（占据 submit-area，避免按钮被点）
        const totalBytes = this._pendingFiles.reduce((s, f) => s + f.size, 0);
        const totalMb = (totalBytes / 1024 / 1024).toFixed(1);
        if (submitArea) {
            submitArea.innerHTML = `
            <div class="ipdp-upload-progress w-full space-y-2 py-0.5">
                <div class="flex items-center justify-between text-xs">
                    <span class="ipdp-up-step text-gray-200">📤 正在上传 ${this._pendingFiles.length} 个文件...</span>
                    <span class="ipdp-up-pct text-sky-300 font-mono tabular-nums">0%&nbsp;·&nbsp;0.0 / ${totalMb} MB</span>
                </div>
                <div class="w-full rounded-full h-2 overflow-hidden" style="background:rgba(255,255,255,0.1)">
                    <div class="ipdp-up-bar h-full rounded-full"
                         style="width:0%;background:linear-gradient(90deg,#0ea5e9,#6366f1);transition:width 0.2s linear"></div>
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
                <button onclick="IPDocParseModule.submit(this)"
                    class="ipdp-submit-btn w-full px-4 py-3 bg-gradient-to-r from-indigo-600 to-purple-600 rounded-xl text-white font-semibold text-sm hover:opacity-90 transition-all flex items-center justify-center gap-2 shadow-lg shadow-indigo-500/20"
                    style="border:none;cursor:pointer">
                    <span>📜</span><span>开始解析</span>
                </button>`;
            }
            if (badge) { badge.textContent = '待解析'; badge.className = 'ipdp-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-500/20 text-blue-300 border border-blue-500/30 oc-badge-blue'; }
            if (dropZone) { dropZone.style.pointerEvents = ''; dropZone.style.opacity = ''; }

            console.log('[IPDocParse] 上传完成, task_id =', this._uploadedTaskId);
        } catch (e) {
            console.error('[IPDocParse] 上传失败:', e);
            this._uploadState = 'idle';
            if (badge) { badge.textContent = '上传失败'; badge.className = 'ipdp-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium bg-red-500/20 text-red-300 border border-red-500/30 oc-badge-red'; }
            if (submitArea) {
                submitArea.innerHTML = `
                <button onclick="IPDocParseModule._doUpload(this.closest('.ipdp-upload-card'))"
                    class="ipdp-submit-btn w-full px-4 py-3 bg-gradient-to-r from-red-600 to-orange-600 rounded-xl text-white font-semibold text-sm hover:opacity-90 transition-all flex items-center justify-center gap-2"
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
            // 知识产权解析无需后端做文件类型识别 / R_D 公司名识别
            formData.append('skip_identify', 'true');

            const xhr = new XMLHttpRequest();
            xhr.open('POST', url, true);

            // 鉴权
            const token = window.utils?.getToken?.();
            if (token) xhr.setRequestHeader('Authorization', `Bearer ${token}`);

            const bar = card?.querySelector('.ipdp-up-bar');
            const pctEl = card?.querySelector('.ipdp-up-pct');
            const stepEl = card?.querySelector('.ipdp-up-step');
            const totalMb = (totalBytes / 1024 / 1024).toFixed(1);

            xhr.upload.onprogress = (e) => {
                if (!e.lengthComputable) return;
                const pct = Math.min(100, (e.loaded / e.total) * 100);
                const loadedMb = (e.loaded / 1024 / 1024).toFixed(1);
                if (bar) bar.style.width = pct.toFixed(1) + '%';
                if (pctEl) pctEl.textContent = Math.round(pct) + '%\u00a0·\u00a0' + loadedMb + ' / ' + totalMb + ' MB';
                if (pct >= 100 && stepEl) stepEl.textContent = '🧠 智能识别中...';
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
        const btn = card?.querySelector('.ipdp-submit-btn');
        if (!btn) return;
        btn.disabled = !(this._uploadState === 'uploaded' && !!this._uploadedTaskId);
    },

    // ──────────────────────────────────────────────────────────
    // ④ 提交 — 启动后端流水线 + 轮询
    // ──────────────────────────────────────────────────────────

    async submit(btn) {
        const card = btn.closest('.ipdp-upload-card');
        if (!card) return;

        if (this._uploadState === 'idle' && this._pendingFiles.length) {
            await this._doUpload(card);
            if (this._uploadState !== 'uploaded') return;
        }
        if (this._uploadState !== 'uploaded' || !this._uploadedTaskId) return;

        const pdfCount = this._pendingFiles.filter(f => /\.pdf$/i.test(f.name)).length;
        const archiveCount = this._pendingFiles.filter(f => /\.(zip|rar|7z)$/i.test(f.name)).length;
        if (pdfCount === 0 && archiveCount === 0) {
            window.ChatMessages?.addMessage?.('⚠️ 至少需要 1 个 PDF 专利证书（或包含证书的压缩包）', 'assistant');
            return;
        }

        btn.disabled = true;
        btn.innerHTML = '<span>⏳</span><span>解析中...</span>';

        const badge = card.querySelector('.ipdp-status-badge');
        if (badge) { badge.textContent = '解析中'; badge.className = 'ipdp-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium bg-sky-500/20 text-sky-300 border border-sky-500/30 oc-badge-sky animate-pulse'; }

        const backendUrl = window.ChatInput?.backendUrl || '';
        const taskId = this._uploadedTaskId;

        // 启动后端流水线
        try {
            const startResp = await window.utils.fetchWithAuth(`${backendUrl}/api/run-ip-doc-parse-pipeline`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    source: 'upload',
                    task_id: taskId,
                    company_name: '',
                    cutoff_years: 3,
                }),
            });

            if (startResp.status === 402) {
                const err = await startResp.json().catch(() => ({}));
                if (badge) { badge.textContent = '配额不足'; badge.className = 'ipdp-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium bg-amber-500/20 text-amber-300 border border-amber-500/30 oc-badge-amber'; }
                window.ChatMessages?.addMessage?.(`⚠️ ${err.message || '配额不足'}`, 'assistant');
                btn.disabled = false;
                btn.innerHTML = '<span>📜</span><span>开始解析</span>';
                return;
            }
            if (startResp.status === 429) {
                const err = await startResp.json().catch(() => ({}));
                if (badge) { badge.textContent = '排队中'; badge.className = 'ipdp-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium bg-amber-500/20 text-amber-300 border border-amber-500/30 oc-badge-amber'; }
                window.ChatMessages?.addMessage?.(`⚠️ ${err.message || '并发达上限'}`, 'assistant');
                btn.disabled = false;
                btn.innerHTML = '<span>📜</span><span>稍后重试</span>';
                return;
            }
            if (!startResp.ok) {
                const err = await startResp.json().catch(() => ({}));
                throw new Error(err.detail || window.utils.friendlyHttpError(startResp.status));
            }

            // 启动进度条（按 PDF 数估时，5s/PDF）
            const pdfNumForProgress = this._pendingFiles.filter(f => /\.pdf$/i.test(f.name)).length;
            const progress = this._startProgress(card, pdfNumForProgress);
            this._pollStatus(taskId, card, badge, btn, progress);

        } catch (e) {
            console.error('[IPDocParse] 启动失败:', e);
            if (badge) { badge.textContent = '失败'; badge.className = 'ipdp-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium bg-red-500/20 text-red-300 border border-red-500/30 oc-badge-red'; }
            window.ChatMessages?.addMessage?.(`⚠️ 启动失败: ${e.message}`, 'assistant');
            btn.disabled = false;
            btn.innerHTML = '<span>📜</span><span>重新解析</span>';
        }
    },

    // ──────────────────────────────────────────────────────────
    // ⑤ 进度条 + 轮询
    // ──────────────────────────────────────────────────────────

    _startProgress(card, pdfCount = 0) {
        const area = card.querySelector('.ipdp-submit-area');
        if (!area) return { stop: () => { }, update: () => { } };

        const hasPdf = pdfCount > 0;

        area.innerHTML = `
        <div class="ipdp-progress w-full space-y-2 py-0.5">
            <div class="flex items-center justify-between text-xs mb-1">
                <span class="ipdp-progress-step text-gray-200">${hasPdf ? `📜 准备解析 ${pdfCount} 张专利证书...` : '📊 处理中...'}</span>
                <span class="ipdp-progress-pct text-indigo-300 font-mono tabular-nums">0 / ${pdfCount}&nbsp;&nbsp;00:00.00</span>
            </div>
            <div class="w-full rounded-full h-2 overflow-hidden" style="background:rgba(255,255,255,0.1)">
                <div class="ipdp-progress-bar h-full rounded-full"
                     style="width:0%;background:linear-gradient(90deg,#6366f1,#a855f7);transition:width 0.4s ease"></div>
            </div>
            ${hasPdf ? `<div class="text-xs text-gray-300 text-center tracking-wide">⏱ 预计耗时约 ${Math.max(30, pdfCount * 5)} 秒（约 5 秒/张 PDF）</div>` : ''}
        </div>`;

        const bar = area.querySelector('.ipdp-progress-bar');
        const pctEl = area.querySelector('.ipdp-progress-pct');
        const stepEl = area.querySelector('.ipdp-progress-step');
        const startTs = Date.now();
        let stoppedFlag = false;
        let lastDone = 0;
        let lastTotal = pdfCount;
        const fmt = window.UI?.formatTime || ((ms) => (ms / 1000).toFixed(2) + 's');

        // 计时器：仅刷新右侧秒表，不再估算进度
        const timer = setInterval(() => {
            if (stoppedFlag) { clearInterval(timer); return; }
            const elapsedMs = Date.now() - startTs;
            if (pctEl) pctEl.textContent = `${lastDone} / ${lastTotal || pdfCount}\u00a0\u00a0${fmt(elapsedMs)}`;
        }, 100);

        return {
            /**
             * @param {number} serverPct  - 后端 progress (0-100)
             * @param {string} currentStep - 后端 current_step 文案
             * @param {number} pdfDone    - 已解析张数（后端 pdf_done）
             * @param {number} pdfTotal   - 总张数（后端 pdf_total）
             */
            update(serverPct, currentStep, pdfDone, pdfTotal) {
                // 优先用后端实际 pdf_done/pdf_total 驱动进度条
                if (typeof pdfDone === 'number' && typeof pdfTotal === 'number' && pdfTotal > 0) {
                    lastDone = pdfDone;
                    lastTotal = pdfTotal;
                    const realPct = Math.min(85, (pdfDone / pdfTotal) * 85);
                    if (bar) bar.style.width = realPct.toFixed(1) + '%';
                    if (stepEl) stepEl.textContent = `🔍 正在解析第 ${pdfDone} / ${pdfTotal} 张专利证书...`;
                } else if (typeof serverPct === 'number' && serverPct > 0 && bar) {
                    // 兜底：后端整体进度驱动（非 PDF 解析阶段，如写 xlsx）
                    const localWidth = parseFloat(bar.style.width) || 0;
                    if (serverPct > localWidth + 3) {
                        bar.style.width = Math.min(98, serverPct) + '%';
                    }
                    if (currentStep && stepEl) stepEl.textContent = currentStep;
                }
            },
            stop(success = true) {
                stoppedFlag = true;
                clearInterval(timer);
                const stopMs = Date.now() - startTs;
                if (bar) { bar.style.width = '100%'; bar.style.transition = 'width 0.3s ease'; }
                if (pctEl) pctEl.textContent = `${lastTotal} / ${lastTotal}\u00a0\u00a0${fmt(stopMs)}`;
                if (stepEl) stepEl.textContent = success ? '✅ 解析完成！' : '❌ 解析失败';
                if (!success && bar) bar.style.background = 'linear-gradient(90deg,#ef4444,#f97316)';
            },
        };
    },

    async _pollStatus(taskId, card, badge, btn, progress) {
        const backendUrl = window.ChatInput?.backendUrl || '';
        const maxAttempts = 600; // 600 * 2s = 20 分钟
        let attempt = 0;

        const tick = async () => {
            attempt++;
            if (attempt > maxAttempts) {
                progress.stop(false);
                if (badge) { badge.textContent = '超时'; badge.className = 'ipdp-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium bg-red-500/20 text-red-300 border border-red-500/30 oc-badge-red'; }
                window.ChatMessages?.addMessage?.('⚠️ 解析超时（20 分钟），请稍后查看历史记录', 'assistant');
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
                const pdfDone = typeof data.pdf_done === 'number' ? data.pdf_done : undefined;
                const pdfTotal = typeof data.pdf_total === 'number' ? data.pdf_total : undefined;

                progress.update(pct, step, pdfDone, pdfTotal);

                if (status === 'completed') {
                    progress.stop(true);
                    if (badge) { badge.textContent = '已完成'; badge.className = 'ipdp-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium bg-green-500/20 text-green-300 border border-green-500/30 oc-badge-green'; }

                    const rm = data._result_meta || {};
                    const result = {
                        task_id: taskId,
                        company_name: data.company_name || '知识产权文档解析',
                        output_files: data.output_files || [],
                        elapsed_seconds: data.elapsed_seconds || data.elapsed_time || 0,
                        // ⭐ 平铺字段（balance_clean 模式），历史恢复直接可用
                        pdf_count: rm.pdf_count ?? 0,
                        ent_records: rm.ent_records ?? 0,
                        diff_count: rm.diff_count ?? 0,
                        has_comparison: rm.has_comparison ?? false,
                        _result_meta: rm,  // 旧版兼容
                    };
                    this._showResultCard(result);

                    // ⭐ 平铺存储（与 cashflow / balance_clean 一致，历史恢复不再依赖 _result_meta）
                    window.ChatMessages?.addMessage?.('知识产权文档解析完成', 'system', {
                        type: 'ip_doc_parse_result',
                        task_id: taskId,
                        company_name: result.company_name,
                        output_files: result.output_files,
                        elapsed_seconds: result.elapsed_seconds,
                        pdf_count: result.pdf_count,
                        ent_records: result.ent_records,
                        diff_count: result.diff_count,
                        has_comparison: result.has_comparison,
                        _result_meta: rm,  // 旧版兼容
                    });

                    if (window.HistoryCardRegistry?.bindAndSave) {
                        window.HistoryCardRegistry.bindAndSave(result, 'ip_doc_parse');
                    }

                    this._resetState();
                    return;
                }

                if (status === 'failed' || status === 'error') {
                    progress.stop(false);
                    if (badge) { badge.textContent = '失败'; badge.className = 'ipdp-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium bg-red-500/20 text-red-300 border border-red-500/30 oc-badge-red'; }
                    window.ChatMessages?.addMessage?.(`⚠️ 解析失败: ${data.error || data.current_step || '未知错误'}`, 'assistant');
                    if (btn) { btn.disabled = false; btn.innerHTML = '<span>📜</span><span>重新解析</span>'; }
                    return;
                }

                setTimeout(tick, 2000);
            } catch (e) {
                console.warn('[IPDocParse] 轮询出错，2s 后重试:', e);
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
        console.log('[IPDocParse] 显示结果卡片');

        const backendUrl = window.ChatInput?.backendUrl || '';
        const getAuthUrl = window.getAuthUrl || ((u) => {
            const t = window.utils?.getToken?.();
            return t ? `${u}${u.includes('?') ? '&' : '?'}token=${t}` : u;
        });

        const outputFiles = result.output_files || [];
        const mainFile = outputFiles[0] || { name: '知识产权汇总表.xlsx', type: 'ip_doc_parse' };
        const filename = mainFile.name || '知识产权汇总表.xlsx';
        const fileType = mainFile.type || 'ip_doc_parse';
        const taskId = result.task_id || mainFile.task_id || '';
        const downloadUrl = taskId
            ? getAuthUrl(`${backendUrl}/api/download-pipeline-file/${taskId}/${encodeURIComponent(fileType)}`)
            : '#';

        const meta = result._result_meta || {};
        // ⭐ 平铺字段优先（新版），回退到 _result_meta（旧版历史记录兼容）
        const pdfCount = result.pdf_count ?? meta.pdf_count ?? 0;
        const entRecords = result.ent_records ?? meta.ent_records ?? 0;
        const diffCount = result.diff_count ?? meta.diff_count ?? 0;
        const hasComparison = result.has_comparison ?? meta.has_comparison ?? false;

        const elapsed = result.elapsed_seconds || 0;
        const timeStr = (window.UI?.formatTime || ((ms) => `${(ms / 1000).toFixed(2)}s`))(elapsed * 1000);

        const hasAnomaly = hasComparison && diffCount > 0;
        const title = hasComparison
            ? (diffCount > 0 ? '📜 知识产权对比完成（有差异）' : '📜 知识产权对比完成')
            : '📜 知识产权解析完成';

        // 指标
        const metricsHtml = hasComparison ? `
            <div class="grid grid-cols-3 gap-3 mb-5">
                <div class="bg-white/5 rounded-xl p-3 text-center">
                    <p class="text-xs text-gray-300 mb-1">PDF 证书</p>
                    <p class="text-lg font-bold text-indigo-300">${pdfCount}</p>
                </div>
                <div class="bg-white/5 rounded-xl p-3 text-center">
                    <p class="text-xs text-gray-300 mb-1">企业汇总</p>
                    <p class="text-lg font-bold text-blue-300">${entRecords}</p>
                </div>
                <div class="bg-white/5 rounded-xl p-3 text-center">
                    <p class="text-xs text-gray-300 mb-1">${diffCount === 0 ? '✅ 一致' : '⚠️ 差异'}</p>
                    <p class="text-lg font-bold ${diffCount === 0 ? 'text-green-300' : 'text-amber-300'}">${diffCount}</p>
                </div>
            </div>
            ${diffCount > 0 ? `<p class="text-xs text-amber-200 text-center mb-4">发现 ${diffCount} 条差异，请打开对比表逐一核查</p>` : ''}` : `
            <div class="grid grid-cols-2 gap-3 mb-5">
                <div class="bg-white/5 rounded-xl p-3 text-center">
                    <p class="text-xs text-gray-300 mb-1">解析证书</p>
                    <p class="text-lg font-bold text-indigo-300">${pdfCount} 条</p>
                </div>
                <div class="bg-white/5 rounded-xl p-3 text-center">
                    <p class="text-xs text-gray-300 mb-1">耗时</p>
                    <p class="text-lg font-bold text-gray-200">${timeStr}</p>
                </div>
            </div>`;

        // 下载卡
        const fileCardHtml = window.ChatUI?.downloadFileCard ? window.ChatUI.downloadFileCard({
            label: hasComparison ? '知识产权对比表（双 Sheet）' : '知识产权汇总表',
            filename: this._esc(filename),
            url: downloadUrl,
            iconColor: '#6366f1',
            btnColor: '#4f46e5',
        }) : `<a href="${downloadUrl}" download class="block p-4 bg-indigo-600/20 rounded-xl text-center text-sm text-indigo-300 hover:bg-indigo-600/30 transition-all">📥 下载 ${this._esc(filename)}</a>`;

        const html = `
        <div class="bg-gradient-to-b from-gray-800/50 to-gray-900/50 rounded-2xl rounded-tl-sm p-6 border border-white/10" style="width:620px;max-width:min(620px,92vw)">
            <div class="text-center mb-5">
                <div class="w-16 h-16 mx-auto ${hasAnomaly ? 'bg-amber-500' : 'bg-indigo-500'} rounded-full flex items-center justify-center mb-4 shadow-lg ${hasAnomaly ? 'shadow-amber-500/30' : 'shadow-indigo-500/30'}">
                    ${hasAnomaly
                ? `<svg class="w-8 h-8 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"/></svg>`
                : `<svg class="w-8 h-8 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="3" d="M5 13l4 4L19 7"/></svg>`}
                </div>
                <h3 class="text-xl font-bold mb-2">${title}</h3>
                <p class="text-sm text-gray-300">${this._esc(result.company_name || '知识产权文档解析')} · 耗时 ${timeStr}</p>
            </div>

            ${metricsHtml}

            <div class="flex flex-col gap-3 mb-4">${fileCardHtml}</div>

            <div class="grid grid-cols-2 gap-3 mt-3 max-w-lg mx-auto">
                <button onclick="window.SharePoster?.shareAuditResult?.({company_name:'${this._esc(result.company_name || '')}',task_type:'ip_doc_parse',scene:'ip_doc_complete'})"
                    class="flex items-center justify-center gap-2 px-4 py-3 bg-indigo-600 hover:bg-indigo-500 rounded-xl text-sm text-white transition-all" style="border:none;cursor:pointer">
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
        const cardId = 'ipdp-ro-' + Date.now();
        const html = `
        <div id="${cardId}" class="ipdp-upload-card space-y-3 p-5 rounded-2xl border border-white/20 bg-gradient-to-br from-white/10 to-white/5 oc-upload-card" style="width:520px;max-width:min(520px,90vw)">
            <div class="flex items-center justify-between pb-3 border-b border-white/10">
                <div class="flex items-center gap-2">
                    <span class="text-xl">📜</span>
                    <span class="font-semibold text-lg">解析知识产权文档</span>
                </div>
                <span class="px-2.5 py-0.5 rounded-full text-xs font-medium bg-green-500/20 text-green-300 border border-green-500/30 oc-badge-green">已完成</span>
            </div>
            <div class="text-xs text-gray-200 leading-relaxed">
                <p>📜 PDF 专利证书 + 可选 📊 企业汇总表 XLSX → 知识产权汇总表 / 综合对比</p>
            </div>
            ${names.length ? `<div class="space-y-1.5">${names.map(n => `
                <div class="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white/5 text-sm">
                    <span class="text-indigo-300">📄</span>
                    <span class="flex-1 text-gray-200 truncate">${this._esc(n)}</span>
                </div>`).join('')}</div>` : ''}
        </div>`;
        window.ChatMessages?.addMessageHTML?.(html, 'assistant');
    },

    _showResultCardReadOnly(meta) {
        if (!meta) return;
        // ⭐ 与 balance_clean 完全一致：直接把 meta 传给 _showResultCard
        //   新版记录：meta 有平铺的 pdf_count / ent_records / diff_count / has_comparison
        //   旧版记录：meta._result_meta 有这些字段，_showResultCard 内部 ?? 链自动回退
        this._showResultCard(meta);
    },
};

// 暴露到 window
window.IPDocParseModule = IPDocParseModule;
