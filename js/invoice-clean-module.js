/**
 * invoice-clean-module.js — 清洗全量发票明细模块
 *
 * 范式: 克隆 ip-doc-parse-module 全生命周期范式（单拖拽区版本）
 *
 * 职责:
 *   - 研发欢迎页「清洗全量发票明细」入口（pill button）
 *   - 单拖拽区任务卡片: 多个 XLSX 发票文件 (≤20, ≤50MB)
 *   - 调用后端 /api/upload-and-unpack（上传）+ /api/run-invoice-clean-pipeline（执行）
 *   - 轮询 /api/status/{task_id} 获取进度 + 结果
 *   - 显示结果卡片（文件数 / 发票行数 / 货物种类 / 总金额 / 下载）
 *   - 历史恢复 _showUploadCardReadOnly / _showResultCardReadOnly
 *
 * 计费: 0 点（免费功能，需登录）
 * 版本: 1.0  日期: 2026-05-28
 */

'use strict';

const InvoiceCleanModule = {

    MAX_FILES: 20,
    MAX_BYTES: 50 * 1024 * 1024,
    ACCEPT_EXTS: ['.xlsx', '.xls'],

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
        console.log('[InvoiceClean] showTaskCard');

        const chatInput = window.ChatInput;
        const welcomeScreen = document.getElementById('welcome-screen');
        const isWelcomeVisible = welcomeScreen && !welcomeScreen.classList.contains('hidden');
        chatInput?.showChatMode?.();
        welcomeScreen?.classList.add('hidden');
        document.getElementById('messages-container')?.classList.remove('hidden');

        if (isWelcomeVisible) {
            window.ChatMessages?.addMessage?.('🧾 清洗全量发票明细', 'user');
        }

        const cardId = 'ic-upload-' + Date.now();
        const cardHtml = `
        <div id="${cardId}" class="ic-upload-card space-y-4 p-5 rounded-2xl border border-white/20 bg-gradient-to-br from-white/10 to-white/5 oc-upload-card" style="width:620px;max-width:min(620px,92vw)">
            <!-- 标题栏 -->
            <div class="flex items-center justify-between pb-3 border-b border-white/10">
                <div class="flex items-center gap-2">
                    <span class="text-xl">🧾</span>
                    <span class="font-semibold text-lg">清洗全量发票明细</span>
                    <span class="text-[10px] text-emerald-400 px-1.5 py-0.5 rounded bg-emerald-500/10 border border-emerald-500/30">✅ 免费</span>
                </div>
                <span class="ic-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-500/20 text-blue-300 border border-blue-500/30 oc-badge-blue">待上传</span>
            </div>

            <!-- 说明 -->
            <div class="text-xs text-gray-200 space-y-1 leading-relaxed">
                <p>批量导入每月发票查询导出 XLSX（≤20 个 / ≤50 MB），自动合并输出：</p>
                <ul class="list-disc list-inside text-gray-300 space-y-0.5">
                    <li><span class="text-white">发票汇总</span> → 按货物/服务名称汇总含税额，含"是否高新产品/服务"待填列</li>
                    <li><span class="text-white">全量明细</span> → 所有发票行合并，标注来源月份、去重处理</li>
                </ul>
            </div>

            <!-- 拖拽区 -->
            <div class="ic-drop-zone relative flex flex-col items-center justify-center gap-2 p-5 rounded-xl border-2 border-dashed border-white/20 hover:border-emerald-400/40 transition-all cursor-pointer"
                 ondragover="event.preventDefault(); this.classList.add('border-emerald-400/60','bg-emerald-500/5')"
                 ondragleave="this.classList.remove('border-emerald-400/60','bg-emerald-500/5')"
                 ondrop="InvoiceCleanModule._onDrop(event, this)"
                 onclick="this.querySelector('input[type=file]').click()">
                <input type="file" class="hidden" accept=".xlsx,.xls" multiple
                       onchange="InvoiceCleanModule._onFileSelect(event, this.closest('.ic-drop-zone'))">
                <div class="w-10 h-10 rounded-full bg-emerald-500/20 flex items-center justify-center">
                    <svg class="w-5 h-5 text-emerald-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12"/>
                    </svg>
                </div>
                <span class="text-sm text-gray-100">拖拽文件到此处，或点击选择</span>
                <span class="text-xs text-gray-300">支持 XLSX / XLS · 单次 ≤20 个 / ≤50 MB</span>
            </div>

            <!-- 文件列表 -->
            <div class="ic-file-list hidden mt-2"></div>

            <!-- 提交按钮 + 开始新任务 -->
            <div class="oc-action-row">
                <div class="ic-submit-area">
                    <button onclick="InvoiceCleanModule.submit(this)" disabled
                        class="ic-submit-btn w-full px-4 py-3 bg-gradient-to-r from-emerald-600 to-teal-600 rounded-xl text-white font-semibold text-sm hover:opacity-90 transition-all flex items-center justify-center gap-2 shadow-lg shadow-emerald-500/20 disabled:opacity-40 disabled:cursor-not-allowed"
                        style="border:none;cursor:pointer">
                        <span>🧾</span><span>开始清洗</span>
                    </button>
                </div>
                <button type="button" onclick="InvoiceCleanModule._startNewTask(this)" class="oc-new-task-btn">
                    <span>＋</span><span>开始新任务</span>
                </button>
            </div>
        </div>`;

        window.ChatMessages?.addMessageHTML?.(cardHtml, 'assistant');

        // 设置 session 类型
        const _setType = (s) => { if (s) s.pipelineType = 'invoice_clean'; };
        _setType(window.ChatState?.state);
        _setType(window.ChatPage?.state);

        // 持久化任务卡数据（供历史恢复）
        window.ChatMessages?.addMessage?.('全量发票明细清洗任务已创建', 'system', {
            type: 'invoice_clean_task',
            fileNames: [],
        });
    },

    /** 「开始新任务」: 清空已上传文件 + 重新渲染卡片，不回欢迎页 */
    _startNewTask(btn) {
        console.log('[InvoiceClean] _startNewTask');
        const card = btn?.closest('.ic-upload-card');
        if (card) card.remove();
        this._pendingFiles = [];
        this._uploadedTaskId = '';
        this._uploadState = 'idle';
        this.showTaskCard();
    },

    // ──────────────────────────────────────────────────────────
    // ② 文件选择 / 拖拽
    // ──────────────────────────────────────────────────────────

    _pendingFiles: [],
    _uploadedTaskId: '',
    _uploadState: 'idle',

    async _onDrop(event, dropZone) {
        event.preventDefault();
        dropZone.classList.remove('border-emerald-400/60', 'bg-emerald-500/5');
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

        const valid = files.filter(f => {
            const ext = '.' + (f.name.split('.').pop() || '').toLowerCase();
            return this.ACCEPT_EXTS.includes(ext);
        });
        if (valid.length === 0) {
            window.ChatMessages?.addMessage?.('⚠️ 仅支持 XLSX / XLS 文件', 'assistant');
            return;
        }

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
            window.ChatMessages?.addMessage?.(`⚠️ 总大小不能超过 50 MB（当前 ${mb} MB）`, 'assistant');
        }

        const card = dropZone.closest('.ic-upload-card');
        this._renderFileList(card);

        if (this._uploadState === 'idle') {
            this._doUpload(card);
        }
    },

    _renderFileList(card) {
        const listEl = card?.querySelector('.ic-file-list');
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
            </div>`;

        const items = this._pendingFiles.map((f, idx) => {
            const sizeMb = (f.size / 1024 / 1024).toFixed(1);
            return `
            <div class="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white/5 text-sm">
                <span class="text-emerald-300">📊</span>
                <span class="flex-1 text-gray-200 truncate">${this._esc(f.name)}</span>
                <span class="text-xs text-gray-400 shrink-0">${sizeMb}MB</span>
                <button onclick="InvoiceCleanModule._removeFile(${idx}, this)"
                    class="text-xs text-gray-400 hover:text-red-300 transition-colors px-1 shrink-0"
                    style="border:none;background:transparent;cursor:pointer" title="移除">✕</button>
            </div>`;
        }).join('');

        listEl.innerHTML = summary + `<div class="space-y-1.5 max-h-64 overflow-y-auto pr-1">${items}</div>`;
    },

    _removeFile(idx, btn) {
        const card = btn.closest('.ic-upload-card');
        this._pendingFiles.splice(idx, 1);
        this._renderFileList(card);
        this._uploadedTaskId = '';
        this._uploadState = 'idle';
        const submitBtn = card?.querySelector('.ic-submit-btn');
        if (submitBtn) submitBtn.disabled = true;
    },

    // ──────────────────────────────────────────────────────────
    // ③ 上传到 /api/upload-and-unpack
    // ──────────────────────────────────────────────────────────

    async _doUpload(card) {
        if (!this._pendingFiles.length) return;
        this._uploadState = 'uploading';

        const badge = card?.querySelector('.ic-status-badge');
        const dropZone = card?.querySelector('.ic-drop-zone');
        const submitArea = card?.querySelector('.ic-submit-area');

        if (badge) { badge.textContent = '上传中'; badge.className = 'ic-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium bg-sky-500/20 text-sky-300 border border-sky-500/30 oc-badge-sky'; }
        if (dropZone) { dropZone.style.pointerEvents = 'none'; dropZone.style.opacity = '0.5'; }

        const totalBytes = this._pendingFiles.reduce((s, f) => s + f.size, 0);
        const totalMb = (totalBytes / 1024 / 1024).toFixed(1);
        if (submitArea) {
            submitArea.innerHTML = `
            <div class="ic-upload-progress w-full space-y-2 py-0.5">
                <div class="flex items-center justify-between text-xs">
                    <span class="ic-up-step text-gray-200">📤 正在上传 ${this._pendingFiles.length} 个文件...</span>
                    <span class="ic-up-pct text-sky-300 font-mono tabular-nums">0%&nbsp;·&nbsp;0.0 / ${totalMb} MB</span>
                </div>
                <div class="w-full rounded-full h-2 overflow-hidden" style="background:rgba(255,255,255,0.1)">
                    <div class="ic-up-bar h-full rounded-full"
                         style="width:0%;background:linear-gradient(90deg,#0ea5e9,#10b981);transition:width 0.2s linear"></div>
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

            if (submitArea) {
                submitArea.innerHTML = `
                <button onclick="InvoiceCleanModule.submit(this)"
                    class="ic-submit-btn w-full px-4 py-3 bg-gradient-to-r from-emerald-600 to-teal-600 rounded-xl text-white font-semibold text-sm hover:opacity-90 transition-all flex items-center justify-center gap-2 shadow-lg shadow-emerald-500/20"
                    style="border:none;cursor:pointer">
                    <span>🧾</span><span>开始清洗</span>
                </button>`;
            }
            if (badge) { badge.textContent = '待清洗'; badge.className = 'ic-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-500/20 text-blue-300 border border-blue-500/30 oc-badge-blue'; }
            if (dropZone) { dropZone.style.pointerEvents = ''; dropZone.style.opacity = ''; }

            console.log('[InvoiceClean] 上传完成, task_id =', this._uploadedTaskId);
        } catch (e) {
            console.error('[InvoiceClean] 上传失败:', e);
            this._uploadState = 'idle';
            if (badge) { badge.textContent = '上传失败'; badge.className = 'ic-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium bg-red-500/20 text-red-300 border border-red-500/30 oc-badge-red'; }
            if (submitArea) {
                submitArea.innerHTML = `
                <button onclick="InvoiceCleanModule._doUpload(this.closest('.ic-upload-card'))"
                    class="ic-submit-btn w-full px-4 py-3 bg-gradient-to-r from-red-600 to-orange-600 rounded-xl text-white font-semibold text-sm hover:opacity-90 transition-all flex items-center justify-center gap-2"
                    style="border:none;cursor:pointer">
                    <span>🔄</span><span>重新上传</span>
                </button>`;
            }
            if (dropZone) { dropZone.style.pointerEvents = ''; dropZone.style.opacity = ''; }
            window.ChatMessages?.addMessage?.(`⚠️ 上传失败: ${e.message}`, 'assistant');
        }
    },

    _xhrUpload(url, files, card, totalBytes) {
        return new Promise((resolve, reject) => {
            const formData = new FormData();
            for (const f of files) formData.append('files', f);
            formData.append('skip_identify', 'true');

            const xhr = new XMLHttpRequest();
            xhr.open('POST', url, true);

            const token = window.utils?.getToken?.();
            if (token) xhr.setRequestHeader('Authorization', `Bearer ${token}`);

            const bar = card?.querySelector('.ic-up-bar');
            const pctEl = card?.querySelector('.ic-up-pct');
            const stepEl = card?.querySelector('.ic-up-step');
            const totalMb = (totalBytes / 1024 / 1024).toFixed(1);

            xhr.upload.onprogress = (e) => {
                if (!e.lengthComputable) return;
                const pct = Math.min(100, (e.loaded / e.total) * 100);
                const loadedMb = (e.loaded / 1024 / 1024).toFixed(1);
                if (bar) bar.style.width = pct.toFixed(1) + '%';
                if (pctEl) pctEl.textContent = Math.round(pct) + '%\u00a0·\u00a0' + loadedMb + ' / ' + totalMb + ' MB';
                if (pct >= 100 && stepEl) stepEl.textContent = '🧠 处理中...';
            };

            xhr.onload = () => {
                if (xhr.status >= 200 && xhr.status < 300) {
                    try { resolve(JSON.parse(xhr.responseText || '{}')); }
                    catch (e) { reject(new Error('响应解析失败')); }
                } else {
                    let msg = `HTTP ${xhr.status}`;
                    try {
                        const err = JSON.parse(xhr.responseText || '{}');
                        const detail = err.detail || err.message || err.error;
                        if (Array.isArray(detail)) msg = detail.map((item) => item?.msg || item?.message || JSON.stringify(item)).join('；');
                        else if (detail) msg = String(detail);
                    } catch (_) {
                        if (xhr.responseText) msg = xhr.responseText.slice(0, 300);
                    }
                    reject(new Error(msg));
                }
            };
            xhr.onerror = () => reject(new Error('网络错误'));
            xhr.onabort = () => reject(new Error('上传已取消'));

            xhr.send(formData);
        });
    },

    // ──────────────────────────────────────────────────────────
    // ④ 提交 — 启动后端流水线 + 轮询
    // ──────────────────────────────────────────────────────────

    async submit(btn) {
        const card = btn.closest('.ic-upload-card');
        if (!card) return;

        if (this._uploadState === 'idle' && this._pendingFiles.length) {
            await this._doUpload(card);
            if (this._uploadState !== 'uploaded') return;
        }
        if (this._uploadState !== 'uploaded' || !this._uploadedTaskId) return;

        const companyName = '';

        btn.disabled = true;
        btn.innerHTML = '<span>⏳</span><span>清洗中...</span>';

        const badge = card.querySelector('.ic-status-badge');
        if (badge) { badge.textContent = '清洗中'; badge.className = 'ic-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium bg-sky-500/20 text-sky-300 border border-sky-500/30 animate-pulse oc-badge-sky'; }

        const backendUrl = window.ChatInput?.backendUrl || '';
        const taskId = this._uploadedTaskId;

        try {
            const startResp = await window.utils.fetchWithAuth(`${backendUrl}/api/run-invoice-clean-pipeline`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    source: 'upload',
                    task_id: taskId,
                    company_name: companyName,
                }),
            });

            if (startResp.status === 429) {
                const err = await startResp.json().catch(() => ({}));
                if (badge) { badge.textContent = '排队中'; badge.className = 'ic-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium bg-amber-500/20 text-amber-300 border border-amber-500/30 oc-badge-amber'; }
                window.ChatMessages?.addMessage?.(`⚠️ ${err.message || '并发达上限，请稍后重试'}`, 'assistant');
                btn.disabled = false;
                btn.innerHTML = '<span>🧾</span><span>稍后重试</span>';
                return;
            }
            if (!startResp.ok) {
                const err = await startResp.json().catch(() => ({}));
                throw new Error(err.detail || window.utils.friendlyHttpError(startResp.status));
            }

            const fileCount = this._pendingFiles.length;
            const progress = this._startProgress(card, fileCount);
            this._pollStatus(taskId, card, badge, btn, progress);

        } catch (e) {
            console.error('[InvoiceClean] 启动失败:', e);
            if (badge) { badge.textContent = '失败'; badge.className = 'ic-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium bg-red-500/20 text-red-300 border border-red-500/30 oc-badge-red'; }
            window.ChatMessages?.addMessage?.(`⚠️ 启动失败: ${e.message}`, 'assistant');
            btn.disabled = false;
            btn.innerHTML = '<span>🧾</span><span>重新清洗</span>';
        }
    },

    // ──────────────────────────────────────────────────────────
    // ⑤ 进度条 + 轮询
    // ──────────────────────────────────────────────────────────

    _startProgress(card, fileCount = 0) {
        const area = card.querySelector('.ic-submit-area');
        if (!area) return { stop: () => { }, update: () => { } };

        // 每个文件约 1.5s，最少 5s，最多 120s
        const estimatedMs = Math.min(120000, Math.max(5000, fileCount * 1500));
        const estimatedSec = Math.round(estimatedMs / 1000);

        area.innerHTML = `
        <div class="ic-progress w-full space-y-2 py-0.5">
            <div class="flex items-center justify-between text-xs mb-1">
                <span class="ic-progress-step text-gray-200">🧾 正在处理 ${fileCount} 个发票文件...</span>
                <span class="ic-progress-pct text-emerald-300 font-mono tabular-nums">0%&nbsp;&nbsp;00:00</span>
            </div>
            <div class="w-full rounded-full h-2 overflow-hidden" style="background:rgba(255,255,255,0.1)">
                <div class="ic-progress-bar h-full rounded-full"
                     style="width:0%;background:linear-gradient(90deg,#10b981,#0d9488);transition:width 0.3s ease"></div>
            </div>
            <div class="ic-eta-text text-[11px] text-gray-400 text-right">预计 ${estimatedSec} 秒完成</div>
        </div>`;

        const bar = area.querySelector('.ic-progress-bar');
        const pctEl = area.querySelector('.ic-progress-pct');
        const stepEl = area.querySelector('.ic-progress-step');
        const etaEl = area.querySelector('.ic-eta-text');
        const startTs = Date.now();
        let stoppedFlag = false;
        let currentPct = 0;

        const fmt = (ms) => {
            const s = Math.floor(ms / 1000);
            const m = Math.floor(s / 60);
            return `${String(m).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
        };

        // 时间驱动进度：ease-out 曲线，0 → 95% over estimatedMs
        const timer = setInterval(() => {
            if (stoppedFlag) { clearInterval(timer); return; }
            const elapsedMs = Date.now() - startTs;
            const ratio = Math.min(1, elapsedMs / estimatedMs);
            const target = Math.min(95, ratio * 95 * (2 - ratio)); // ease-out
            if (target > currentPct) {
                currentPct = target;
                if (bar) bar.style.width = currentPct.toFixed(1) + '%';
            }
            if (pctEl) pctEl.textContent = `${Math.round(currentPct)}%\u00a0\u00a0${fmt(elapsedMs)}`;
            if (etaEl) {
                const remainMs = Math.max(0, estimatedMs - elapsedMs);
                etaEl.textContent = remainMs > 1500
                    ? `预计还需 ${Math.round(remainMs / 1000)} 秒`
                    : '即将完成...';
            }
        }, 200);

        return {
            update(_serverPct, currentStep) {
                // 只更新步骤文字，进度条由时间驱动
                if (currentStep && stepEl) stepEl.textContent = currentStep;
            },
            stop(success = true) {
                stoppedFlag = true;
                clearInterval(timer);
                const stopMs = Date.now() - startTs;
                if (bar) { bar.style.width = '100%'; bar.style.transition = 'width 0.3s ease'; }
                if (pctEl) pctEl.textContent = `100%\u00a0\u00a0${fmt(stopMs)}`;
                if (stepEl) stepEl.textContent = success ? '✅ 清洗完成！' : '❌ 清洗失败';
                if (etaEl) etaEl.textContent = success ? `总耗时 ${(stopMs / 1000).toFixed(1)} 秒` : '';
                if (!success && bar) bar.style.background = 'linear-gradient(90deg,#ef4444,#f97316)';
            },
        };
    },

    async _pollStatus(taskId, card, badge, btn, progress) {
        const backendUrl = window.ChatInput?.backendUrl || '';
        const maxAttempts = 300; // 300 * 2s = 10 分钟
        let attempt = 0;

        const tick = async () => {
            attempt++;
            if (attempt > maxAttempts) {
                progress.stop(false);
                if (badge) { badge.textContent = '超时'; badge.className = 'ic-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium bg-red-500/20 text-red-300 border border-red-500/30 oc-badge-red'; }
                window.ChatMessages?.addMessage?.('⚠️ 清洗超时（10 分钟），请稍后查看历史记录', 'assistant');
                return;
            }

            try {
                const resp = await window.utils.fetchWithAuth(`${backendUrl}/api/status/${taskId}`);
                if (!resp.ok) { setTimeout(tick, 2000); return; }
                const data = await resp.json();
                const status = data.status || '';

                progress.update(data.progress || 0, data.current_step || '');

                if (status === 'completed') {
                    progress.stop(true);
                    if (badge) { badge.textContent = '已完成'; badge.className = 'ic-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium bg-green-500/20 text-green-300 border border-green-500/30 oc-badge-green'; }

                    // ⭐ 扁平化指标 (复用现金流模式)：所有指标直接平铺到 metadata 顶层
                    //   避免依赖后端内存 tasks 字典 → 历史记录从 PG 恢复时直接可用
                    const rm = data._result_meta || {};
                    console.log('[InvoiceClean] /api/status data:', data);
                    console.log('[InvoiceClean] _result_meta:', rm);
                    const result = {
                        task_id: taskId,
                        company_name: data.company_name || '全量发票明细清洗',
                        output_files: data.output_files || [],
                        elapsed_seconds: data.elapsed_seconds || data.elapsed_time || 0,
                        file_count: rm.file_count ?? data.file_count ?? 0,
                        invoice_count: rm.invoice_count ?? data.invoice_count ?? 0,
                        product_count: rm.product_count ?? data.product_count ?? 0,
                        total_amount: rm.total_amount ?? data.total_amount ?? '0.00',
                    };
                    this._showResultCard(result);

                    window.ChatMessages?.addMessage?.('全量发票明细清洗完成', 'system', {
                        type: 'invoice_clean_result',
                        task_id: taskId,
                        company_name: result.company_name,
                        output_files: result.output_files,
                        elapsed_seconds: result.elapsed_seconds,
                        file_count: result.file_count,
                        invoice_count: result.invoice_count,
                        product_count: result.product_count,
                        total_amount: result.total_amount,
                    });

                    if (window.HistoryCardRegistry?.bindAndSave) {
                        window.HistoryCardRegistry.bindAndSave(result, 'invoice_clean');
                    }

                    this._resetState();
                    return;
                }

                if (status === 'failed' || status === 'error') {
                    progress.stop(false);
                    if (badge) { badge.textContent = '失败'; badge.className = 'ic-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium bg-red-500/20 text-red-300 border border-red-500/30 oc-badge-red'; }
                    window.ChatMessages?.addMessage?.(`⚠️ 清洗失败: ${data.error || data.current_step || '未知错误'}`, 'assistant');
                    if (btn) { btn.disabled = false; btn.innerHTML = '<span>🧾</span><span>重新清洗</span>'; }
                    return;
                }

                setTimeout(tick, 2000);
            } catch (e) {
                console.warn('[InvoiceClean] 轮询出错，2s 后重试:', e);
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
    // ⑥ 结果卡片（风格与 ip-doc-parse 一致）
    // ──────────────────────────────────────────────────────────

    _showResultCard(result) {
        console.log('[InvoiceClean] 显示结果卡片', result);

        const backendUrl = window.ChatInput?.backendUrl || '';
        const getAuthUrl = window.getAuthUrl || ((u) => {
            const t = window.utils?.getToken?.();
            return t ? `${u}${u.includes('?') ? '&' : '?'}token=${t}` : u;
        });

        const outputFiles = result.output_files || [];
        const mainFile = outputFiles[0] || { name: '发票明细汇总.xlsx', type: 'invoice_clean' };
        const filename = mainFile.name || '发票明细汇总.xlsx';
        const fileType = mainFile.type || 'invoice_clean';
        const taskId = result.task_id || mainFile.task_id || '';
        const downloadUrl = taskId
            ? getAuthUrl(`${backendUrl}/api/download-pipeline-file/${taskId}/${encodeURIComponent(fileType)}`)
            : '#';

        // 兼容两种 meta 结构：扁平字段（新版/现金流模式）或嵌套 _result_meta（旧版兼容）
        const meta = result._result_meta || {};
        const fileCount = result.file_count ?? meta.file_count ?? 0;
        const invoiceCount = result.invoice_count ?? meta.invoice_count ?? 0;
        const productCount = result.product_count ?? meta.product_count ?? 0;
        const totalAmount = result.total_amount ?? meta.total_amount ?? '0.00';

        const elapsed = result.elapsed_seconds || 0;
        const timeStr = (window.UI?.formatTime || ((ms) => `${(ms / 1000).toFixed(2)}s`))(elapsed * 1000);
        const coName = result.company_name || '全量发票明细清洗';

        const metricsHtml = `
            <div class="grid grid-cols-3 gap-3 mb-5">
                <div class="bg-white/5 rounded-xl p-3 text-center">
                    <p class="text-xs text-gray-400 mb-1">来源文件</p>
                    <p class="text-lg font-bold text-blue-300">${fileCount}</p>
                </div>
                <div class="bg-white/5 rounded-xl p-3 text-center">
                    <p class="text-xs text-gray-400 mb-1">发票条数</p>
                    <p class="text-lg font-bold text-blue-200">${Number(invoiceCount).toLocaleString()}</p>
                </div>
                <div class="bg-white/5 rounded-xl p-3 text-center">
                    <p class="text-xs text-gray-400 mb-1">货物种类</p>
                    <p class="text-lg font-bold text-gray-200">${productCount}</p>
                </div>
            </div>
            <div class="flex items-center justify-between px-4 py-3 rounded-xl bg-white/5 border border-white/10 mb-4">
                <span class="text-sm text-gray-300">💰 含税总金额</span>
                <span class="text-lg font-bold text-white">¥ ${totalAmount} 元</span>
            </div>`;

        // 下载卡（复用 ChatUI 工具函数）
        const fileCardHtml = window.ChatUI?.downloadFileCard ? window.ChatUI.downloadFileCard({
            label: '发票明细汇总（归集汇总 + 全量明细）',
            filename: this._esc(filename),
            url: downloadUrl,
            iconColor: '#3b82f6',
            btnColor: '#2563eb',
        }) : `<a href="${downloadUrl}" download="${this._esc(filename)}"
            class="flex items-center gap-3 p-4 bg-blue-600/15 rounded-xl border border-blue-500/25 hover:bg-blue-600/25 transition-all" style="text-decoration:none">
            <span class="text-2xl">📥</span>
            <div class="flex-1 min-w-0">
                <div class="text-sm font-semibold text-white truncate">发票明细汇总（归集汇总 + 全量明细）</div>
                <div class="text-xs text-gray-300 truncate">${this._esc(filename)}</div>
            </div>
            <span class="shrink-0 px-3 py-1.5 rounded-lg bg-blue-500 text-white text-xs font-medium">下载</span>
        </a>`;

        const html = `
        <div class="bg-gradient-to-b from-gray-800/50 to-gray-900/50 rounded-2xl rounded-tl-sm p-6 border border-white/10" style="width:620px;max-width:min(620px,92vw)">
            <div class="text-center mb-5">
                <div class="w-16 h-16 mx-auto bg-blue-500 rounded-full flex items-center justify-center mb-4 shadow-lg shadow-blue-500/30">
                    <svg class="w-8 h-8 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="3" d="M5 13l4 4L19 7"/>
                    </svg>
                </div>
                <h3 class="text-xl font-bold mb-2">🧾 发票明细清洗完成</h3>
                <p class="text-sm text-gray-400">${this._esc(coName)} · 耗时 ${timeStr}</p>
            </div>

            ${metricsHtml}

            <div class="flex flex-col gap-3 mb-4">${fileCardHtml}</div>

            <div class="grid grid-cols-2 gap-3 mt-3 max-w-lg mx-auto">
                <button onclick="window.SharePoster?.shareAuditResult?.({company_name:'${this._esc(coName)}',task_type:'invoice_clean',scene:'invoice_clean_complete'})"
                    class="flex items-center justify-center gap-2 px-4 py-3 bg-blue-600 hover:bg-blue-500 rounded-xl text-sm text-white transition-all" style="border:none;cursor:pointer">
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
        const html = `
        <div class="ic-upload-card space-y-3 p-5 rounded-2xl border border-white/20 bg-gradient-to-br from-white/10 to-white/5 oc-upload-card" style="width:520px;max-width:min(520px,90vw)">
            <div class="flex items-center justify-between pb-3 border-b border-white/10">
                <div class="flex items-center gap-2">
                    <span class="text-xl">🧾</span>
                    <span class="font-semibold text-lg">清洗全量发票明细</span>
                </div>
                <span class="px-2.5 py-0.5 rounded-full text-xs font-medium bg-green-500/20 text-green-300 border border-green-500/30 oc-badge-green">已完成</span>
            </div>
            <div class="text-xs text-gray-200 leading-relaxed">
                <p>📊 发票 XLSX 查询导出 → 发票汇总 + 全量明细</p>
            </div>
            ${names.length ? `<div class="space-y-1.5">${names.map(n => `
                <div class="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white/5 text-sm">
                    <span class="text-emerald-300">📊</span>
                    <span class="flex-1 text-gray-200 truncate">${this._esc(n)}</span>
                </div>`).join('')}</div>` : ''}
        </div>`;
        window.ChatMessages?.addMessageHTML?.(html, 'assistant');
    },

    _showResultCardReadOnly(meta) {
        if (!meta) return;
        console.log('[InvoiceClean] 恢复只读结果卡:', meta?.company_name);
        // ⭐ 与 balance_clean 完全一致：直接把 meta 传给 _showResultCard
        //   新版记录：meta 有平铺的 file_count / invoice_count / product_count / total_amount
        //   旧版记录：meta._result_meta 有这些字段，_showResultCard 内部 ?? 链自动回退
        this._showResultCard(meta);
    },
};

window.InvoiceCleanModule = InvoiceCleanModule;
