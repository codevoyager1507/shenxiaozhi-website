/**
 * fs-consolidation-module.js — 帮我合并财务报表模块 v2.0
 *
 * 功能模式（双 Tab）:
 *   Tab 1「清洗单体报表」— 上传单家公司财务报表，提取 BS/IS/CF，输出清洗结果
 *   Tab 2「合并财务报表」— 上传多家公司报表（ZIP），逐家清洗后汇总输出（不含附注）
 *
 * ─── 三种"合并"的区分 ───────────────────────────────────────────────────────
 *  ① 合并财务报表（本模块 Tab 2）
 *       = 将多家机构/分支的财务报表数字汇总叠加，输出汇总三表 + 横向对比展开
 *         【不含附注、不出底稿】，适合集团内部管理报表或资金归集场景
 *
 *  ② 母子合并财务报表审计（opencpai 主流水线 consolidation_audit）
 *       = 母公司 + 子公司按股权比例抵消，出具含附注的合并报表 + 完整审计底稿
 *         【含附注、含底稿】，属于法定审计范畴
 *
 *  ③ 总分合并财务报表审计（opencpai 主流水线 branch_audit）
 *       = 总公司 + 分支机构财务数据合并汇总，出具含附注的合并报表
 *         【含附注、含底稿】，属于法定审计范畴
 * ─────────────────────────────────────────────────────────────────────────────
 *
 * 设计原则:
 *   1. 所有关键函数带 console.log 日志（[FSConsolidation] 前缀）
 *   2. 不依赖 chat-input.js 内部状态，仅通过 window.ChatInput 调用公共方法
 *   3. 暴露 window.FSConsolidationModule 供外部使用
 *
 * 版本: 2.0  日期: 2026-04-29
 */

'use strict';

const FSConsolidationModule = {

    // ──────────────────────────────────────────────────────────
    // ① 主入口 — 显示上传卡片
    // ──────────────────────────────────────────────────────────

    showTaskCard() {
        console.log('[FSConsolidation] showTaskCard');

        // 每次开新卡片时重置状态
        this._pendingFiles = [];
        this._uploadedPath = '';
        this._uploadedMode = '';
        this._uploadState = 'idle';

        const chatInput = window.ChatInput;

        // 切换到聊天模式
        const welcomeScreen = document.getElementById('welcome-screen');
        const isWelcomeVisible = welcomeScreen && !welcomeScreen.classList.contains('hidden');
        chatInput?.showChatMode?.();
        welcomeScreen?.classList.add('hidden');
        document.getElementById('messages-container')?.classList.remove('hidden');

        // 用户气泡
        if (isWelcomeVisible) {
            window.ChatMessages?.addMessage?.('📊 帮我合并财务报表', 'user');
        }

        const cardId = 'fsc-upload-' + Date.now();

        const cardHtml = `
        <div id="${cardId}" class="fsc-upload-card space-y-4 p-5 rounded-2xl border border-white/20 bg-gradient-to-br from-white/10 to-white/5 oc-upload-card" style="width:600px;max-width:min(600px,92vw)">
            <!-- 标题栏 -->
            <div class="flex items-center justify-between pb-3 border-b border-white/10">
                <div class="flex items-center gap-2">
                    <span class="text-xl">📊</span>
                    <span class="font-semibold text-lg">帮我合并财务报表</span>
                </div>
                <div class="flex items-center gap-1.5">
                    <div class="flex items-center rounded-lg overflow-hidden border border-white/15" style="height:26px">
                        <button type="button" onclick="AuditSampleHelper.downloadSample('fs_consolidation')"
                            class="flex items-center gap-1 px-2.5 text-xs text-sky-300 hover:bg-sky-500/15 transition-colors h-full"
                            style="background:rgba(56,189,248,0.08);border:none;cursor:pointer" title="下载测试样本文件">
                            <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"/></svg>
                            <span>测试样本</span>
                        </button>
                        <div class="w-px h-full bg-white/15"></div>
                        <button type="button" onclick="AuditSampleHelper.runDemo('fs_consolidation', this)"
                            class="flex items-center gap-1 px-2.5 text-xs text-sky-300 hover:bg-sky-500/15 transition-colors h-full"
                            style="background:rgba(56,189,248,0.08);border:none;cursor:pointer" title="使用测试样本直接运行演示">
                            <svg class="w-3.5 h-3.5" fill="currentColor" viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>
                            <span>样本演示</span>
                        </button>
                    </div>
                    <span class="fsc-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium oc-badge-violet">待上传</span>
                </div>
            </div>

            <!-- 模式切换 Tab -->
            <div class="flex gap-1 p-1 rounded-lg bg-white/5">
                <button onclick="FSConsolidationModule._switchTab('${cardId}', 'single')"
                    class="fsc-tab fsc-tab-single flex-1 px-3 py-2 rounded-md text-sm font-medium transition-all oc-tab-active-violet"
                    data-tab="single">
                    📄 清洗单体报表
                </button>
                <button onclick="FSConsolidationModule._switchTab('${cardId}', 'multi')"
                    class="fsc-tab fsc-tab-multi flex-1 px-3 py-2 rounded-md text-sm font-medium transition-all text-gray-400 hover:text-gray-200"
                    data-tab="multi">
                    📊 合并财务报表（简版）
                </button>
            </div>

            <!-- Panel: 清洗单体报表 -->
            <div class="fsc-panel fsc-panel-single" data-panel="single">
                <div class="text-xs text-gray-300 space-y-1 leading-relaxed mb-3">
                    <p>上传<span class="text-white font-medium">单家公司</span>的财务报表，自动提取 BS / IS / CF</p>
                    <ul class="list-disc list-inside space-y-0.5 text-gray-400 mt-1">
                        <li><span class="text-gray-200">单个 xlsx</span> — 含一个或多个 Sheet（资产负债表 / 利润表 / 现金流量表）</li>
                        <li><span class="text-gray-200">多个 xlsx</span> — 每个文件含一类报表，系统自动识别并提取</li>
                    </ul>
                </div>
                <div class="fsc-drop-zone fsc-single-drop relative flex flex-col items-center justify-center gap-2 p-6 rounded-xl border-2 border-dashed border-white/20 hover:border-violet-400/40 transition-all cursor-pointer"
                     ondragover="event.preventDefault(); this.classList.add('border-violet-400/60','bg-violet-500/5')"
                     ondragleave="this.classList.remove('border-violet-400/60','bg-violet-500/5')"
                     ondrop="FSConsolidationModule._onDrop(event, this)"
                     onclick="this.querySelector('input[type=file]').click()">
                    <input type="file" accept=".xlsx,.xls,.xlsm,.et" multiple class="hidden"
                           onchange="FSConsolidationModule._onFileSelect(event, this.closest('.fsc-drop-zone'))">
                    <div class="w-10 h-10 rounded-full bg-violet-500/20 flex items-center justify-center">
                        <svg class="w-5 h-5 text-violet-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12"/>
                        </svg>
                    </div>
                    <span class="text-sm text-gray-200">拖拽文件到此处，或点击选择</span>
                    <span class="text-xs text-gray-400">.xlsx / .xls — 支持单个多 Sheet 文件或多个分开文件</span>
                </div>
            </div>

            <!-- Panel: 合并财务报表（不含附注版本，仅汇总数字；含附注版本见母子/总分合并审计流水线） -->
            <div class="fsc-panel fsc-panel-multi hidden" data-panel="multi">
                <div class="text-xs text-gray-300 space-y-1 leading-relaxed mb-3">
                    <p>上传 <span class="text-white font-medium">ZIP 压缩包</span>，每个一级文件夹 = 一家机构</p>
                    <ul class="list-disc list-inside space-y-0.5 text-gray-400 mt-1">
                        <li>自动识别各文件夹中的财务报表 → 逐家清洗 → 输出汇总三表 + 横向对比展开 × 6</li>
                        <li>也可直接上传多个 xlsx — 每个文件视为一家机构</li>
                    </ul>
                    <p class="text-gray-400 mt-1">💡 ZIP 结构：压缩包 → 子文件夹（机构名）→ 财务报表.xlsx</p>
                </div>
                <div class="fsc-drop-zone fsc-multi-drop relative flex flex-col items-center justify-center gap-2 p-6 rounded-xl border-2 border-dashed border-white/20 hover:border-violet-400/40 transition-all cursor-pointer"
                     ondragover="event.preventDefault(); this.classList.add('border-violet-400/60','bg-violet-500/5')"
                     ondragleave="this.classList.remove('border-violet-400/60','bg-violet-500/5')"
                     ondrop="FSConsolidationModule._onDrop(event, this)"
                     onclick="this.querySelector('input[type=file]').click()">
                    <input type="file" accept=".xlsx,.xls,.et,.zip" multiple class="hidden"
                           onchange="FSConsolidationModule._onFileSelect(event, this.closest('.fsc-drop-zone'))">
                    <div class="w-10 h-10 rounded-full bg-violet-500/20 flex items-center justify-center">
                        <svg class="w-5 h-5 text-violet-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z"/>
                        </svg>
                    </div>
                    <span class="text-sm text-gray-200">拖拽 ZIP 压缩包或多个文件到此处，或点击选择</span>
                    <span class="text-xs text-gray-400">推荐 .zip 压缩包 — 内含各机构财务报表 xlsx</span>
                </div>
            </div>

            <!-- 已选文件列表 -->
            <div class="fsc-file-list hidden space-y-1.5 max-h-40 overflow-y-auto"></div>

            <!-- 提交按钮 + 开始新任务 -->
            <div class="oc-action-row">
                <div class="fsc-submit-area">
                    <button onclick="FSConsolidationModule.submit(this)" disabled
                        class="fsc-submit-btn w-full px-4 py-3 bg-gradient-to-r from-violet-600 to-purple-600 rounded-xl text-white font-semibold text-sm hover:opacity-90 transition-all flex items-center justify-center gap-2 shadow-lg shadow-violet-500/20 disabled:opacity-40 disabled:cursor-not-allowed"
                        style="border:none;cursor:pointer">
                        <span>🔍</span><span>开始清洗</span>
                    </button>
                </div>
                <button type="button" onclick="FSConsolidationModule._startNewTask(this)" class="oc-new-task-btn">
                    <span>＋</span><span>开始新任务</span>
                </button>
            </div>
        </div>`;

        window.ChatMessages?.addMessageHTML?.(cardHtml, 'assistant');
        console.log('[FSConsolidation] 上传卡片已渲染:', cardId);
    },

    /** 「开始新任务」: 清空已上传文件 + 重新渲染卡片，不回欢迎页 */
    _startNewTask(btn) {
        console.log('[FSConsolidation] _startNewTask');
        const card = btn?.closest('.fsc-upload-card');
        if (card) card.remove();
        this._pendingFiles = [];
        this._uploadedFilePaths = [];
        this._uploadState = 'idle';
        this.showTaskCard();
    },

    // ──────────────────────────────────────────────────────────
    // ② 文件选择
    // ──────────────────────────────────────────────────────────

    /** 当前待上传的 File 对象列表 */
    _pendingFiles: [],
    /** 上传完成后的服务器路径 */
    _uploadedPath: '',
    /** 'zip' | 'dir' */
    _uploadedMode: '',
    /** 上传状态 idle | uploading | uploaded */
    _uploadState: 'idle',
    /** 当前激活的 Tab: 'single'（清洗单体）| 'multi'（合并财务报表，不含附注） */
    _activeTab: 'single',

    async _onDrop(event, dropZone) {
        event.preventDefault();
        dropZone.classList.remove('border-violet-400/60', 'bg-violet-500/5');
        const files = window.DropZoneHelper
            ? await window.DropZoneHelper.extractFiles(event.dataTransfer)
            : Array.from(event.dataTransfer?.files || []);
        console.log('[FSConsolidation] 拖拽文件:', files.length);
        this._addFiles(files, dropZone);
    },

    _onFileSelect(event, dropZone) {
        const files = Array.from(event.target.files || []);
        console.log('[FSConsolidation] 选择文件:', files.length);
        this._addFiles(files, dropZone);
        event.target.value = ''; // 允许重复选择同一文件
    },

    _addFiles(files, dropZone) {
        const card = dropZone.closest('.fsc-upload-card');
        if (!card) return;

        const ALLOWED = this._activeTab === 'single'
            ? ['.xls', '.xlsx', '.xlsm', '.et']
            : ['.xls', '.xlsx', '.xlsm', '.et', '.zip'];
        const valid = files.filter(f => {
            const ext = '.' + f.name.split('.').pop().toLowerCase();
            return ALLOWED.includes(ext);
        });

        if (valid.length < files.length) {
            const skipped = files.length - valid.length;
            window.ChatMessages?.addMessage?.(`⚠️ 已跳过 ${skipped} 个不支持的文件（支持 Excel / ZIP）`, 'assistant');
        }

        for (const f of valid) {
            const exists = this._pendingFiles.some(p => p.name === f.name && p.size === f.size);
            if (!exists) this._pendingFiles.push(f);
        }

        this._renderFileList(card);

        if (valid.length > 0 && this._uploadState === 'idle') {
            this._doUpload(card);
        }
    },

    _renderFileList(card) {
        const listEl = card.querySelector('.fsc-file-list');
        if (!listEl) return;

        if (this._pendingFiles.length === 0) {
            listEl.classList.add('hidden');
            listEl.innerHTML = '';
            return;
        }

        listEl.classList.remove('hidden');
        const canRemove = this._uploadState === 'idle';
        listEl.innerHTML = this._pendingFiles.map((f, i) => {
            const sizeMB = (f.size / 1048576).toFixed(1);
            const ext = f.name.split('.').pop().toLowerCase();
            const isZip = ext === 'zip';
            const icon = isZip ? '📦' : '📄';
            const hint = isZip ? '<span class="text-xs text-violet-400/70 ml-1">自动解压</span>' : '';
            const removeBtn = canRemove
                ? `<button class="text-gray-600 hover:text-red-400 transition-colors text-xs" onclick="FSConsolidationModule._removeFile(${i}, this)">&times;</button>`
                : '';
            return `
            <div class="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white/5 text-sm">
                <span class="text-violet-400">${icon}</span>
                <span class="flex-1 text-gray-300 truncate">${this._esc(f.name)}${hint}</span>
                <span class="text-xs text-gray-600">${sizeMB}MB</span>
                ${removeBtn}
            </div>`;
        }).join('');
    },

    _removeFile(index, el) {
        if (this._uploadState !== 'idle') return;
        this._pendingFiles.splice(index, 1);
        const card = el.closest('.fsc-upload-card');
        if (card) this._renderFileList(card);
        console.log('[FSConsolidation] 移除文件, 剩余:', this._pendingFiles.length);
    },

    // ──────────────────────────────────────────────────────────
    // Tab 切换
    // ──────────────────────────────────────────────────────────

    _switchTab(cardId, tab) {
        const card = document.getElementById(cardId);
        if (!card || this._activeTab === tab) return;

        // 重置上传状态
        this._pendingFiles = [];
        this._uploadedPath = '';
        this._uploadedMode = '';
        this._uploadState = 'idle';
        this._activeTab = tab;

        const activeColor = 'oc-tab-active-violet';

        // 更新 Tab 按钮样式
        card.querySelectorAll('.fsc-tab').forEach(t => {
            t.className = t.dataset.tab === tab
                ? `fsc-tab fsc-tab-${tab} flex-1 px-3 py-2 rounded-md text-sm font-medium transition-all ${activeColor}`
                : `fsc-tab fsc-tab-${t.dataset.tab} flex-1 px-3 py-2 rounded-md text-sm font-medium transition-all text-gray-400 hover:text-gray-200`;
        });

        // 切换 Panel 显示
        card.querySelectorAll('.fsc-panel').forEach(p => {
            p.classList.toggle('hidden', p.dataset.panel !== tab);
        });

        // 清空文件列表
        const fileList = card.querySelector('.fsc-file-list');
        if (fileList) { fileList.classList.add('hidden'); fileList.innerHTML = ''; }

        // 重置提交按钮
        const btn = card.querySelector('.fsc-submit-btn');
        if (btn) {
            btn.disabled = true;
            btn.style.opacity = '';
            const icon = btn.querySelector('span:first-child');
            const label = btn.querySelector('span:last-child');
            if (icon) icon.textContent = tab === 'multi' ? '📊' : '🔍';
            if (label) label.textContent = tab === 'multi' ? '开始合并' : '开始清洗';
        }

        // 重置状态徽章
        this._setStatus(card, '待上传', 'violet');
        console.log('[FSConsolidation] 切换Tab:', tab);
    },

    // ──────────────────────────────────────────────────────────
    // ③ 上传文件
    // ──────────────────────────────────────────────────────────

    async _doUpload(card) {
        if (this._pendingFiles.length === 0) return;
        this._uploadState = 'uploading';
        console.log('[FSConsolidation] 上传文件:', this._pendingFiles.map(f => f.name));

        const btn = card.querySelector('.fsc-submit-btn');
        if (btn) { btn.disabled = true; btn.style.opacity = '0.6'; }
        const dropZone = card.querySelector('.fsc-drop-zone');
        if (dropZone) { dropZone.style.pointerEvents = 'none'; dropZone.style.opacity = '0.6'; }

        const uploadProgress = this._showUploadProgress(card);
        const backendUrl = window.ChatInput?.backendUrl || '';

        try {
            // 🛡️ 前置文件大小检查
            if (window.OSSUpload?.checkFileSizeLimit) {
                await window.OSSUpload.checkFileSizeLimit(this._pendingFiles);
            }

            // 🆕 OSS 直传：公网或大文件时绕过 CF Tunnel
            let data;
            const ossEnabled = window.OSSUpload && await window.OSSUpload.isEnabled();
            const useOSS = ossEnabled && this._pendingFiles.some(f => window.OSSUpload.shouldUseOSS(f));

            if (useOSS) {
                data = await window.OSSUpload.uploadToModule(
                    this._pendingFiles,
                    '/api/fs-consolidation/upload-oss',
                    (pct, text) => uploadProgress.update?.(pct, text),
                );
            } else {
                const formData = new FormData();
                for (const f of this._pendingFiles) formData.append('files', f);

                const resp = await window.utils.fetchWithAuth(`${backendUrl}/api/fs-consolidation/upload`, {
                    method: 'POST', body: formData,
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

            if (data?.zip_path) {
                this._uploadedPath = data.zip_path;
                this._uploadedMode = 'zip';
            } else if (data?.dir_path) {
                this._uploadedPath = data.dir_path;
                this._uploadedMode = 'dir';
            } else {
                throw new Error('上传响应缺少文件路径');
            }

            uploadProgress.stop(true);
            this._uploadState = 'uploaded';
            this._setStatus(card, '就绪', 'violet');
            if (btn) { btn.disabled = false; btn.style.opacity = '1'; }
            if (dropZone) { dropZone.style.pointerEvents = ''; dropZone.style.opacity = ''; }

            // ⭐ ZIP 关键字提取反馈（类似余额表清洗的体验）
            if (data?.zip_extracted && data?.fs_files?.length > 0) {
                const zipList = (data.zip_names || []).join('、');
                const found = data.fs_files.length;
                const skipped = data.skipped_count || 0;
                const fileNames = data.fs_files.map(f => f.name).join('、');
                window.ChatMessages?.addMessage?.(
                    `📦 已从 ${zipList} 中提取 ${found} 个财务报表：${fileNames}` +
                    (skipped > 0 ? `（跳过 ${skipped} 个无关文件）` : ''),
                    'assistant'
                );
                // 更新卡片内的文件列表
                this._updateFileListFromServer(card, data.fs_files);
            }

            console.log('[FSConsolidation] 上传成功:', this._uploadedMode, this._uploadedPath);
        } catch (err) {
            console.error('[FSConsolidation] 上传失败:', err);
            uploadProgress.stop(false);
            this._uploadState = 'idle';
            this._setStatus(card, '上传失败', 'red');
            if (btn) { btn.disabled = false; btn.style.opacity = '1'; }
            if (dropZone) { dropZone.style.pointerEvents = ''; dropZone.style.opacity = ''; }
            if (err.isUploadSizeLimit) {
                if (window.OSSUpload?.showSizeLimitMessage) {
                    window.OSSUpload.showSizeLimitMessage(err.message);
                } else {
                    window.ChatMessages?.addMessage?.(`⚠️ ${err.message}`, 'assistant');
                }
            } else {
                window.ChatMessages?.addMessage?.(`⚠️ 上传失败: ${err.message}`, 'assistant');
            }
        }
    },

    _showUploadProgress(card) {
        const area = card.querySelector('.fsc-submit-area');
        if (!area) return { stop: () => { } };

        const existing = area.querySelector('.fsc-upload-progress');
        if (existing) existing.remove();

        const div = document.createElement('div');
        div.className = 'fsc-upload-progress mb-2 w-full space-y-1.5 py-0.5';
        div.innerHTML = `
            <div class="flex items-center justify-between text-xs mb-1">
                <span class="fsc-up-step text-gray-300">📤 正在上传文件...</span>
                <span class="fsc-up-right font-mono tabular-nums text-violet-400">0%&nbsp;&nbsp;0.0s</span>
            </div>
            <div class="w-full rounded-full h-2 overflow-hidden" style="background:rgba(255,255,255,0.1)">
                <div class="fsc-up-bar h-full rounded-full"
                     style="width:0%;background:linear-gradient(90deg,#8b5cf6,#a78bfa);transition:width 0.35s ease"></div>
            </div>`;
        area.insertBefore(div, area.firstChild);

        const bar = div.querySelector('.fsc-up-bar');
        const right = div.querySelector('.fsc-up-right');
        const step = div.querySelector('.fsc-up-step');

        let pct = 0;
        const startTs = Date.now();
        const timer = setInterval(() => {
            const elapsed = ((Date.now() - startTs) / 1000).toFixed(1);
            const inc = pct < 50 ? 2.5 : pct < 75 ? 1.0 : 0.3;
            pct = Math.min(pct + inc + Math.random() * 0.4, 88);
            if (bar) bar.style.width = pct.toFixed(1) + '%';
            if (right) right.textContent = Math.round(pct) + '%\u00a0\u00a0' + elapsed + 's';
        }, 200);

        return {
            stop(success = true) {
                clearInterval(timer);
                const elapsed = ((Date.now() - startTs) / 1000).toFixed(1);
                if (bar) {
                    bar.style.width = '100%';
                    bar.style.background = success
                        ? 'linear-gradient(90deg,#10b981,#14b8a6)'
                        : 'linear-gradient(90deg,#ef4444,#f97316)';
                }
                if (right) right.textContent = '100%\u00a0\u00a0' + elapsed + 's';
                if (step) step.textContent = success ? '\u2705 上传完成！' : '\u274c 上传失败';
                setTimeout(() => { div.remove(); }, 600);
            },
        };
    },

    // ──────────────────────────────────────────────────────────
    // ④ 提交清洗请求
    // ──────────────────────────────────────────────────────────

    async submit(btn) {
        const card = btn.closest('.fsc-upload-card');
        console.log('[FSConsolidation] submit');

        if (!this._uploadedPath) {
            console.warn('[FSConsolidation] 文件尚未上传完成');
            return;
        }

        // 禁用按钮，显示进度
        btn.disabled = true;
        btn.style.opacity = '0.6';
        this._setStatus(card, '处理中', 'yellow');

        const backendUrl = window.ChatInput?.backendUrl || '';
        const progress = this._startProgress(card, 10);

        try {
            const resp = await window.utils.fetchWithAuth(`${backendUrl}/api/fs-consolidation/execute`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(
                    this._uploadedMode === 'zip'
                        ? { zip_path: this._uploadedPath, process_mode: this._activeTab }
                        : { dir_path: this._uploadedPath, process_mode: this._activeTab }
                ),
            });

            if (resp.status === 429) {
                const quota = await resp.json().catch(() => ({}));
                progress.stop(false);
                window.ChatMessages?.addMessage?.(`⚠️ ${quota.message || '配额不足，请明天再试'}`, 'assistant');
                btn.disabled = false;
                btn.style.opacity = '1';
                btn.innerHTML = '<span>🚀</span><span>重试</span>';
                this._setStatus(card, '就绪', 'violet');
                return;
            }

            const data = await resp.json();
            console.log('[FSConsolidation] 执行结果:', data);

            if (data.error && data.error !== '') {
                throw new Error(data.error);
            }

            progress.stop(true);

            // ⭐ 持久化任务卡数据（供历史恢复）
            window.ChatMessages?.addMessage?.('清洗任务已提交', 'system', {
                type: 'fsc_task',
                fileNames: this._pendingFiles.map(f => f.name),
            });

            this._renderResult(data, card);

            // ⭐ 持久化结果 metadata（供历史恢复重建下载卡片）
            window.ChatMessages?.addMessage?.('汇总完成', 'system', {
                type: 'fsc_result',
                entity_count: data.entity_count,
                entities: data.entities,
                output_file: data.output_file,
                processing_time: data.processing_time,
                warnings: data.warnings || [],
            });

            // ⭐ 共享方法：绑定 task_id + pipelineType + autoSave
            if (!this._isDemoMode) HistoryCardRegistry.bindAndSave(data, 'fs_consolidation');
            this._isDemoMode = false;
        } catch (err) {
            console.error('[FSConsolidation] 执行失败:', err);
            progress.stop(false);
            this._setStatus(card, '处理失败', 'red');
            btn.disabled = false;
            btn.style.opacity = '1';
            btn.innerHTML = '<span>🚀</span><span>重试</span>';
            window.ChatMessages?.addMessage?.(
                `❌ 清洗失败：${err.message}`, 'assistant'
            );
        }
    },

    _startProgress(card, estSecs = 10) {
        const area = card.querySelector('.fsc-submit-area');
        if (!area) return { stop: () => { } };

        const steps = [
            '📊 检测报表文件...',
            '🔍 识别资产负债表...',
            '🧹 清洗列标映射...',
            '📊 输出汇总表格...',
        ];

        area.innerHTML = `
        <div class="fsc-progress w-full space-y-2 py-0.5">
            <div class="flex items-center justify-between text-xs mb-1">
                <span class="fsc-progress-step text-gray-400">${steps[0]}</span>
                <span class="fsc-progress-pct text-violet-400 font-mono tabular-nums">0%&nbsp;&nbsp;0.0s</span>
            </div>
            <div class="w-full rounded-full h-2 overflow-hidden" style="background:rgba(255,255,255,0.1)">
                <div class="fsc-progress-bar h-full rounded-full"
                     style="width:0%;background:linear-gradient(90deg,#8b5cf6,#a78bfa);transition:width 0.4s ease"></div>
            </div>
            <div class="fsc-progress-hint text-xs text-gray-500 text-center tracking-wide">⏱ 清洗约需 ${estSecs} 秒，请稍候</div>
        </div>`;

        const bar = area.querySelector('.fsc-progress-bar');
        const pctEl = area.querySelector('.fsc-progress-pct');
        const stepEl = area.querySelector('.fsc-progress-step');
        const hintEl = area.querySelector('.fsc-progress-hint');

        let val = 0, stepIdx = 0;
        const TARGET = 88, TICK = 200, INC = (TARGET / 12000) * TICK;
        const startTs = Date.now();

        const timer = setInterval(() => {
            val = Math.min(val + INC + Math.random() * 0.3, TARGET);
            const elapsed = ((Date.now() - startTs) / 1000).toFixed(1);
            if (bar) bar.style.width = val.toFixed(1) + '%';
            if (pctEl) pctEl.textContent = Math.round(val) + '%\u00a0\u00a0' + elapsed + 's';
            if (hintEl && parseFloat(elapsed) > estSecs) {
                hintEl.textContent = '⏳ 文件较大，仍在处理中...';
            }
            const idx = Math.min(Math.floor((val / TARGET) * steps.length), steps.length - 1);
            if (idx !== stepIdx) { stepIdx = idx; if (stepEl) stepEl.textContent = steps[idx]; }
        }, TICK);

        return {
            stop(success = true) {
                clearInterval(timer);
                const elapsed = ((Date.now() - startTs) / 1000).toFixed(1);
                if (bar) {
                    bar.style.width = '100%';
                    bar.style.background = success
                        ? 'linear-gradient(90deg,#10b981,#14b8a6)'
                        : 'linear-gradient(90deg,#ef4444,#f97316)';
                }
                if (pctEl) pctEl.textContent = '100%\u00a0\u00a0' + elapsed + 's';
                if (stepEl) stepEl.textContent = success ? '✅ 清洗完成！' : '❌ 清洗失败';
                if (hintEl) hintEl.textContent = '';
            },
        };
    },

    // ──────────────────────────────────────────────────────────
    // ⑤ 渲染结果卡片
    // ──────────────────────────────────────────────────────────

    _renderResult(data, uploadCard) {
        console.log('[FSConsolidation] 渲染结果, 实体数:', data.entity_count);

        // 上传卡片改为只读已完成（不隐藏）
        if (uploadCard) {
            this._setStatus(uploadCard, '已完成', 'green');
            const submitArea = uploadCard.querySelector('.fsc-submit-area');
            if (submitArea) submitArea.remove();
            const dropZone = uploadCard.querySelector('.fsc-drop-zone');
            if (dropZone) dropZone.style.pointerEvents = 'none';
        }

        const backendUrl = window.ChatInput?.backendUrl || '';
        const token = window.utils?.getToken?.();
        const authSuffix = token ? `&token=${token}` : '';
        const downloadUrl = `${backendUrl}/api/fs-consolidation/download?path=${encodeURIComponent(data.output_file)}${authSuffix}`;

        // 统计有效门店数
        const validCount = (data.entities || []).filter(e => e.bs_count > 0 || e.is_count > 0 || e.cf_count > 0).length;
        const zeroCount = data.entity_count - validCount;

        // 门店表格行
        const entityRows = (data.entities || []).map(e => {
            const allZero = e.bs_count === 0 && e.is_count === 0 && e.cf_count === 0;
            return `
            <tr class="border-t border-white/5 hover:bg-white/5 transition-colors">
                <td class="py-2 px-3 text-sm ${allZero ? 'text-gray-500' : 'text-gray-200'}">${this._esc(e.entity_name)}</td>
                <td class="py-2 px-3 text-center text-xs ${e.bs_count > 0 ? 'text-green-400' : 'text-gray-600'}">
                    ${e.bs_count > 0 ? `✓ ${e.bs_count}项` : '—'}
                </td>
                <td class="py-2 px-3 text-center text-xs ${e.is_count > 0 ? 'text-green-400' : 'text-gray-600'}">
                    ${e.is_count > 0 ? `✓ ${e.is_count}项` : '—'}
                </td>
                <td class="py-2 px-3 text-center text-xs ${e.cf_count > 0 ? 'text-green-400' : 'text-gray-600'}">
                    ${e.cf_count > 0 ? `✓ ${e.cf_count}项` : '—'}
                </td>
                <td class="py-2 px-3 text-center text-xs">
                    ${allZero ? '<span class="text-gray-500">空白</span>' : '<span class="text-green-400">✓</span>'}
                </td>
            </tr>`;
        }).join('');

        // 告警已抑制 — 后端日志仍记录，前端不显示

        // 处理耗时
        const elapsed = data.processing_time || 0;
        const timeStr = elapsed >= 60 ? `${Math.floor(elapsed / 60)}:${Math.round(elapsed % 60).toString().padStart(2, '0')}` : `${elapsed}s`;

        const resultHtml = `
        <div class="fsc-result-card flex-1 max-w-4xl bg-gradient-to-b from-gray-800/50 to-gray-900/50 rounded-2xl rounded-tl-sm p-6 border border-white/10">
            <!-- 成功图标 -->
            <div class="text-center mb-5">
                <div class="w-16 h-16 mx-auto bg-violet-500 rounded-full flex items-center justify-center mb-4 shadow-lg shadow-violet-500/30">
                    <svg class="w-8 h-8 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="3" d="M5 13l4 4L19 7"></path>
                    </svg>
                </div>
                <h3 class="text-xl font-bold mb-2">${data.entity_count === 1 ? '📄 清洗完成' : '📊 汇总完成'}</h3>
                <p class="text-sm text-gray-400 flex items-center justify-center gap-2">
                    <span class="inline-block w-2 h-2 bg-violet-500 rounded-full"></span>
                    ${data.entity_count === 1 ? '单体报表' : `${data.entity_count} 家 · ${validCount} 家有效`} · 耗时 ${timeStr}
                </p>
            </div>

            <!-- 输出说明 -->
            <div class="text-xs text-gray-400 leading-relaxed mb-4 text-center">
                ${data.entity_count === 1
                ? '输出 <span class="text-gray-200 font-medium">3 张 Sheet</span>：资产负债表（BS）+ 利润表（IS）+ 现金流量表（CF）'
                : '输出 <span class="text-gray-200 font-medium">9 张 Sheet</span>：汇总三表（BS/IS/CF）+ 横向对比展开（期末/期初 × 3）'
            }
            </div>

            <!-- 下载卡片 -->
            <div class="flex flex-col gap-3 mb-4">
                <a href="${downloadUrl}" download
                   class="group flex items-center gap-4 p-4 bg-zinc-800/80 hover:bg-zinc-700/80 rounded-xl border border-violet-500/30 transition-all no-underline">
                    <div class="w-12 h-12 flex-shrink-0 bg-violet-500 rounded-xl flex items-center justify-center shadow-lg">
                        <svg class="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 17v-2m3 2v-4m3 4v-6m2 10H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"/>
                        </svg>
                    </div>
                    <div class="flex-1 min-w-0">
                        <p class="font-bold text-sm text-white mb-1">${data.entity_count === 1 ? '📄 已清洗财务报表' : '📊 汇总财务报表'}</p>
                        <p class="text-xs text-gray-400">${data.entity_count === 1 ? 'BS / IS / CF 三表' : `${data.entity_count} 家 · 汇总三表 + 横向对比共 9 个 Sheet`}</p>
                    </div>
                    <div class="flex-shrink-0 w-10 h-10 flex items-center justify-center bg-violet-500 hover:bg-violet-600 rounded-lg transition-all">
                        <svg class="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"></path>
                        </svg>
                    </div>
                </a>
            </div>

            <!-- 门店明细表 -->
            <details class="rounded-lg border border-white/10 overflow-hidden">
                <summary class="px-4 py-2.5 bg-white/5 cursor-pointer text-sm text-gray-300 hover:text-white transition-colors">
                    ${data.entity_count === 1 ? '📋 报表提取明细' : `📋 分支机构明细（${validCount} 家有效 / ${zeroCount} 家空白）`}
                </summary>
                <div class="overflow-auto max-h-56">
                    <table class="w-full text-left">
                        <thead>
                            <tr class="bg-white/5">
                                <th class="py-2 px-3 text-xs text-gray-400 font-medium">分支机构名称</th>
                                <th class="py-2 px-3 text-xs text-gray-400 font-medium text-center">BS</th>
                                <th class="py-2 px-3 text-xs text-gray-400 font-medium text-center">IS</th>
                                <th class="py-2 px-3 text-xs text-gray-400 font-medium text-center">CF</th>
                                <th class="py-2 px-3 text-xs text-gray-400 font-medium text-center">状态</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${entityRows}
                        </tbody>
                    </table>
                </div>
            </details>



            <!-- 底部按钮 — 双列对齐 balance-clean -->
            <div class="grid grid-cols-2 gap-3 mt-5 max-w-lg mx-auto">
                <a href="${downloadUrl}" download
                   class="flex items-center justify-center gap-2 px-4 py-3 bg-violet-600 hover:bg-violet-500 rounded-xl text-sm font-medium text-white transition-all shadow-lg shadow-violet-600/20 no-underline" style="border:none;cursor:pointer">
                    <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"></path></svg>
                    📦 下载全部
                </a>
                <button onclick="ChatInput.resetChat()" class="flex items-center justify-center px-4 py-3 bg-white/5 hover:bg-white/10 rounded-xl border border-white/10 text-sm text-gray-400 transition-all" style="border:none;cursor:pointer">
                    + 处理新文件
                </button>
            </div>

            <!-- 下载有效期 -->
            <div class="text-xs text-gray-500 text-center mt-4 flex items-center justify-center gap-1.5">
                <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" stroke-width="1.5"><path stroke-linecap="round" stroke-linejoin="round" d="M12 6v6h4.5m4.5 0a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                下载有效期至 ${(() => { const d = new Date(); d.setDate(d.getDate() + 30); return d.toLocaleDateString('zh-CN', { year: 'numeric', month: 'long', day: 'numeric' }); })()}
            </div>
        </div>`;

        window.ChatMessages?.addBotCard?.(resultHtml);
        console.log('[FSConsolidation] 结果卡片已渲染');
    },

    // ──────────────────────────────────────────────────────────
    // ⑥ 历史恢复 — 只读卡片
    // ──────────────────────────────────────────────────────────

    _showUploadCardReadOnly(meta) {
        // meta.fileNames (array) 是新格式，meta.fileName (string) 是旧兼容
        const fileNames = meta.fileNames || (meta.fileName ? [meta.fileName] : []);
        console.log('[FSConsolidation] 恢复只读上传卡:', fileNames);

        const fileListHtml = fileNames.length > 0
            ? fileNames.map(fn => `
                <div class="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-violet-500/10 border border-violet-500/20">
                    <span class="text-violet-400">${fn.endsWith('.zip') ? '📦' : '📄'}</span>
                    <span class="text-gray-300 text-sm truncate">${this._esc(fn)}</span>
                </div>`).join('')
            : '<div class="text-gray-500 text-sm px-3">已上传文件</div>';

        const html = `
        <div class="fsc-upload-card space-y-3 p-5 rounded-2xl border border-white/20 bg-gradient-to-br from-white/10 to-white/5 oc-upload-card" style="width:600px;max-width:min(600px,92vw)">
            <div class="flex items-center justify-between pb-3 border-b border-white/10">
                <div class="flex items-center gap-2">
                    <span class="text-xl">📊</span>
                    <span class="font-semibold text-lg">帮我合并财务报表</span>
                </div>
                <span class="px-2.5 py-0.5 rounded-full text-xs font-medium oc-badge-green">已完成</span>
            </div>
            <div class="space-y-1.5">${fileListHtml}</div>
        </div>`;

        window.ChatMessages?.addMessageHTML?.(html, 'assistant');
    },

    /**
     * 任务历史恢复 — 从 task restore API 数据渲染结果卡
     * resultData 格式: { task_id, company_name, elapsed_seconds, output_files: [{type,name}], ... }
     */
    _showResultCardReadOnly(resultData) {
        console.log('[FSConsolidation] 恢复只读结果卡(任务)', resultData?.task_id);

        // 如果 task 恢复数据里携带了 fsc_meta（entities / output_file），则用完整渲染
        const fscMeta = resultData?.fsc_meta;
        if (fscMeta?.output_file && fscMeta?.entities) {
            return this._renderResult(fscMeta, null);
        }

        // 否则用精简卡片 — 仅显示摘要 + 下载（task_history 可能没存完整 entities）
        const backendUrl = window.ChatInput?.backendUrl || '';
        const token = window.utils?.getToken?.();
        const authSuffix = token ? `&token=${token}` : '';
        const elapsed = resultData?.elapsed_seconds;
        const timeStr = elapsed ? (elapsed >= 60 ? `${Math.floor(elapsed / 60)}:${Math.round(elapsed % 60).toString().padStart(2, '0')}` : `${Math.round(elapsed)}s`) : '';

        // 尝试从 output_files 找到汇总表文件
        const outputFile = (resultData?.output_files || []).find(f => f.type === 'consolidated_fs');
        const downloadUrl = outputFile
            ? `${backendUrl}/api/fs-consolidation/download?path=${encodeURIComponent(outputFile.name)}${authSuffix}`
            : '';

        const downloadBlock = downloadUrl
            ? `<a href="${downloadUrl}" download
                   class="group flex items-center gap-4 p-4 bg-zinc-800/80 hover:bg-zinc-700/80 rounded-xl border border-violet-500/30 transition-all no-underline">
                    <div class="w-12 h-12 flex-shrink-0 bg-violet-500 rounded-xl flex items-center justify-center shadow-lg">
                        <svg class="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 17v-2m3 2v-4m3 4v-6m2 10H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"/>
                        </svg>
                    </div>
                    <div class="flex-1 min-w-0">
                        <p class="font-bold text-sm text-white mb-1">📊 汇总财务报表</p>
                        <p class="text-xs text-gray-400">点击下载</p>
                    </div>
                    <div class="flex-shrink-0 w-10 h-10 flex items-center justify-center bg-violet-500 hover:bg-violet-600 rounded-lg transition-all">
                        <svg class="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"></path>
                        </svg>
                    </div>
                </a>`
            : '<p class="text-gray-500 text-sm text-center">输出文件已过期或不可用</p>';

        const resultHtml = `
        <div class="fsc-result-card flex-1 max-w-4xl bg-gradient-to-b from-gray-800/50 to-gray-900/50 rounded-2xl rounded-tl-sm p-6 border border-white/10">
            <div class="text-center mb-5">
                <div class="w-16 h-16 mx-auto bg-violet-500 rounded-full flex items-center justify-center mb-4 shadow-lg shadow-violet-500/30">
                    <svg class="w-8 h-8 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="3" d="M5 13l4 4L19 7"></path>
                    </svg>
                </div>
                <h3 class="text-xl font-bold mb-2">📊 汇总完成</h3>
                ${timeStr ? `<p class="text-sm text-gray-400">耗时 ${timeStr}</p>` : ''}
            </div>
            <div class="flex flex-col gap-3 mb-4">${downloadBlock}</div>
            <div class="grid grid-cols-2 gap-3 mt-5 max-w-lg mx-auto">
                ${downloadUrl ? `<a href="${downloadUrl}" download class="flex items-center justify-center gap-2 px-4 py-3 bg-violet-600 hover:bg-violet-500 rounded-xl text-sm font-medium text-white transition-all shadow-lg shadow-violet-600/20 no-underline" style="border:none;cursor:pointer">
                    📦 下载全部
                </a>` : '<div></div>'}
                <button onclick="ChatInput.resetChat()" class="flex items-center justify-center px-4 py-3 bg-white/5 hover:bg-white/10 rounded-xl border border-white/10 text-sm text-gray-400 transition-all" style="border:none;cursor:pointer">
                    + 处理新文件
                </button>
            </div>
        </div>`;

        window.ChatMessages?.addBotCard?.(resultHtml);
    },

    _esc(str) {
        const d = document.createElement('div');
        d.textContent = str || '';
        return d.innerHTML;
    },

    // ──────────────────────────────────────────────────────────
    // ⑦ 工具方法
    // ──────────────────────────────────────────────────────────

    _setStatus(card, text, color) {
        const badge = card?.querySelector('.fsc-status-badge');
        if (!badge) return;
        const colorMap = {
            violet: 'oc-badge-violet',
            yellow: 'oc-badge-yellow',
            green: 'oc-badge-green',
            red: 'oc-badge-red',
        };
        badge.className = `fsc-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium ${colorMap[color] || colorMap.violet}`;
        badge.textContent = text;
    },

    /** ZIP 解压提取后更新卡片内文件列表（显示提取到的财务报表文件名） */
    _updateFileListFromServer(card, fsFiles) {
        const listEl = card?.querySelector('.fsc-file-list');
        if (!listEl || !fsFiles?.length) return;
        listEl.classList.remove('hidden');
        listEl.innerHTML = fsFiles.map(f => {
            return `
            <div class="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white/5 text-sm">
                <span class="text-green-400">✓</span>
                <span class="flex-1 text-gray-300 truncate">${this._esc(f.name)}</span>
                <span class="text-xs text-green-400/60">已提取</span>
            </div>`;
        }).join('');
    },
};

// 挂载到全局，供 HTML onclick 调用
window.FSConsolidationModule = FSConsolidationModule;
