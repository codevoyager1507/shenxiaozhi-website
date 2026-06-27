/**
 * cashflow-generate-module.js — 现金流量表生成模块 (双模式)
 *
 * 职责:
 *   - 欢迎页「帮我编制现金流」药丸入口
 *   - 双模式任务卡片:
 *     Mode 1 (从原始文件): 上传科目余额表+序时账 → 后端清洗+生成
 *     Mode 2 (从预审明细): 上传预审检查报告明细 → 直接生成
 *   - 调用后端 /api/cashflow-generate/execute
 *   - 显示生成结果卡片 (CF033/差异/下载)
 *
 * 版本: 2.0  日期: 2026-04-02
 */

'use strict';

const CashflowGenerateModule = {

    // ──────────────────────────────────────────────────────────
    // ① 主入口 — 显示双模式卡片
    // ──────────────────────────────────────────────────────────

    showTaskCard() {
        console.log('[CashflowGen] showTaskCard (dual-mode)');

        const chatInput = window.ChatInput;
        const welcomeScreen = document.getElementById('welcome-screen');
        const isWelcomeVisible = welcomeScreen && !welcomeScreen.classList.contains('hidden');
        chatInput?.showChatMode?.();
        welcomeScreen?.classList.add('hidden');
        document.getElementById('messages-container')?.classList.remove('hidden');

        if (isWelcomeVisible) {
            window.ChatMessages?.addMessage?.('💰 帮我编制现金流', 'user');
        }

        const cardId = 'cf-upload-' + Date.now();

        const cardHtml = `
        <div id="${cardId}" class="cf-upload-card space-y-4 p-5 rounded-2xl border border-white/20 bg-gradient-to-br from-white/10 to-white/5 oc-upload-card" style="width:620px;max-width:min(620px,92vw)">
            <!-- 标题栏 -->
            <div class="flex items-center justify-between pb-3 border-b border-white/10">
                <div class="flex items-center gap-2">
                    <span class="text-xl">💰</span>
                    <span class="font-semibold text-lg">编制现金流量表</span>
                </div>
                <div class="flex items-center gap-1.5">
                    <div class="flex items-center rounded-lg overflow-hidden border border-white/15" style="height:26px">
                        <button type="button" onclick="AuditSampleHelper.downloadSample('cashflow_gen')"
                            class="flex items-center gap-1 px-2.5 text-xs text-sky-300 hover:bg-sky-500/15 transition-colors h-full"
                            style="background:rgba(56,189,248,0.08);border:none;cursor:pointer" title="下载测试样本文件">
                            <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"/></svg>
                            <span>测试样本</span>
                        </button>
                        <div class="w-px h-full bg-white/15"></div>
                        <button type="button" onclick="AuditSampleHelper.runDemo('cashflow_gen', this)"
                            class="flex items-center gap-1 px-2.5 text-xs text-sky-300 hover:bg-sky-500/15 transition-colors h-full"
                            style="background:rgba(56,189,248,0.08);border:none;cursor:pointer" title="使用测试样本直接运行演示">
                            <svg class="w-3.5 h-3.5" fill="currentColor" viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>
                            <span>样本演示</span>
                        </button>
                    </div>
                    <span class="cf-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium oc-badge-blue">待上传</span>
                </div>
            </div>

            <!-- 模式切换 Tab -->
            <div class="flex gap-1 p-1 rounded-lg bg-white/5">
                <button onclick="CashflowGenerateModule._switchTab('${cardId}', 'source')"
                    class="cf-tab cf-tab-source flex-1 px-3 py-2 rounded-md text-sm font-medium transition-all oc-tab-active-blue"
                    data-tab="source">
                    📁 从原始文件
                </button>
                <button onclick="CashflowGenerateModule._switchTab('${cardId}', 'batch')"
                    class="cf-tab cf-tab-batch flex-1 px-3 py-2 rounded-md text-sm font-medium transition-all text-gray-400 hover:text-gray-200"
                    data-tab="batch">
                    📊 编制合并现金流量表
                </button>
            </div>

            <!-- Mode 1: 从原始文件 -->
            <div class="cf-panel cf-panel-source" data-panel="source">
                <div class="text-xs text-gray-300 space-y-1 leading-relaxed mb-3">
                    <p>上传 <span class="text-white font-medium">科目余额表</span> + <span class="text-white font-medium">序时账</span>（共2个文件），系统自动识别并编制现金流量表</p>
                    <p class="text-gray-400">💡 TB清洗 → 科目映射 → 序时账OC标准化 → 编制现金流</p>
                </div>

                <!-- 单区域多文件上传 -->
                <div class="cf-source-drop relative flex flex-col items-center justify-center gap-2 p-5 rounded-xl border-2 border-dashed border-white/20 hover:border-blue-400/40 transition-all cursor-pointer"
                     ondragover="event.preventDefault(); this.classList.add('border-blue-400/60','bg-blue-500/5')"
                     ondragleave="this.classList.remove('border-blue-400/60','bg-blue-500/5')"
                     ondrop="CashflowGenerateModule._onSourceDrop(event, this)"
                     onclick="this.querySelector('input[type=file]').click()">
                    <input type="file" class="hidden" accept=".xlsx,.xls,.xlsm" multiple
                           onchange="CashflowGenerateModule._onSourceSelect(event, this.closest('.cf-source-drop'))">
                    <div class="w-10 h-10 rounded-full bg-blue-500/20 flex items-center justify-center">
                        <svg class="w-5 h-5 text-blue-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12"/>
                        </svg>
                    </div>
                    <span class="text-sm text-gray-200">拖拽 2 个文件到此处，或点击选择</span>
                    <span class="text-xs text-gray-400">科目余额表 + 序时账 · 支持 .xlsx/.xls/.xlsm</span>
                </div>

                <!-- 识别结果列表 -->
                <div class="cf-source-files hidden space-y-1.5 mt-2"></div>
            </div>

            <!-- Mode 2: 从预审明细 (已隐藏，保留供内部测试) -->
            <div class="cf-panel cf-panel-direct hidden" data-panel="direct">
                <div class="text-xs text-gray-300 space-y-1 leading-relaxed mb-3">
                    <p>请上传包含以下 Sheet 的 Excel 文件：</p>
                    <ul class="list-disc list-inside space-y-0.5 text-gray-300">
                        <li><span class="text-white font-medium">12_OC序时账</span> — 标准化后的序时账</li>
                        <li><span class="text-white font-medium">4_叶子科目</span> — 叶子科目余额表</li>
                    </ul>
                    <p class="text-gray-400 mt-1">💡 推荐使用「预审检查报告明细」文件（已包含所有标准化数据）</p>
                </div>

                <div class="cf-drop-zone relative flex flex-col items-center justify-center gap-2 p-5 rounded-xl border-2 border-dashed border-white/20 hover:border-blue-400/40 transition-all cursor-pointer"
                     ondragover="event.preventDefault(); this.classList.add('border-blue-400/60','bg-blue-500/5')"
                     ondragleave="this.classList.remove('border-blue-400/60','bg-blue-500/5')"
                     ondrop="CashflowGenerateModule._onDrop(event, this)"
                     onclick="this.querySelector('input[type=file]').click()">
                    <input type="file" class="hidden" accept=".xlsx,.xls,.xlsm"
                           onchange="CashflowGenerateModule._onFileSelect(event, this.closest('.cf-drop-zone'))">
                    <div class="w-10 h-10 rounded-full bg-blue-500/20 flex items-center justify-center">
                        <svg class="w-5 h-5 text-blue-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12"/>
                        </svg>
                    </div>
                    <span class="text-sm text-gray-200">拖拽文件到此处，或点击选择</span>
                    <span class="text-xs text-gray-400">支持 .xlsx / .xls / .xlsm</span>
                </div>
                <div class="cf-file-list hidden space-y-1.5 mt-2"></div>
            </div>

            <!-- Mode 3: 合并模式 -->
            <div class="cf-panel cf-panel-batch hidden" data-panel="batch">
                <div class="text-xs text-gray-300 space-y-1 leading-relaxed mb-3">
                    <p>上传 <span class="text-white font-medium">ZIP 压缩包</span>，每个一级文件夹 = 一家公司主体</p>
                    <p class="text-gray-400">💡 系统自动识别各文件夹中的余额表和序时账 → 逐家编制 → 合并汇总</p>
                </div>

                <div class="cf-batch-drop relative flex flex-col items-center justify-center gap-2 p-5 rounded-xl border-2 border-dashed border-white/20 hover:border-blue-400/40 transition-all cursor-pointer"
                     ondragover="event.preventDefault(); this.classList.add('border-blue-400/60','bg-blue-500/5')"
                     ondragleave="this.classList.remove('border-blue-400/60','bg-blue-500/5')"
                     ondrop="CashflowGenerateModule._onBatchDrop(event, this)"
                     onclick="this.querySelector('input[type=file]').click()">
                    <input type="file" class="hidden" accept=".zip,.rar,.7z"
                           onchange="CashflowGenerateModule._onBatchSelect(event, this.closest('.cf-batch-drop'))">
                    <div class="w-10 h-10 rounded-full bg-purple-500/20 flex items-center justify-center">
                        <svg class="w-5 h-5 text-purple-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z"/>
                        </svg>
                    </div>
                    <span class="text-sm text-gray-200">拖拽 ZIP 压缩包到此处，或点击选择</span>
                    <span class="text-xs text-gray-400">每个子文件夹 = 一家公司（含余额表+序时账）</span>
                </div>

                <!-- 主体识别结果 -->
                <div class="cf-batch-entities hidden mt-3 space-y-2"></div>
            </div>

            <!-- 提交按钮 + 开始新任务 -->
            <div class="oc-action-row">
                <div class="cf-submit-area">
                    <button onclick="CashflowGenerateModule.submit(this)" disabled
                        class="cf-submit-btn w-full px-4 py-3 bg-gradient-to-r from-blue-600 to-indigo-600 rounded-xl text-white font-semibold text-sm hover:opacity-90 transition-all flex items-center justify-center gap-2 shadow-lg shadow-blue-500/20 disabled:opacity-40 disabled:cursor-not-allowed"
                        style="border:none;cursor:pointer">
                        <span>💰</span><span>开始编制现金流</span>
                    </button>
                </div>
                <button type="button" onclick="CashflowGenerateModule._startNewTask(this)" class="oc-new-task-btn">
                    <span>＋</span><span>开始新任务</span>
                </button>
            </div>
        </div>`;

        window.ChatMessages?.addMessageHTML?.(cardHtml, 'assistant');

        // ⭐ 设置 session 类型
        const _setType = (s) => { if (s) s.pipelineType = 'cashflow_generate'; };
        _setType(window.ChatState?.state);
        _setType(window.ChatPage?.state);

        // ⭐ 持久化任务卡数据（供历史恢复）
        window.ChatMessages?.addMessage?.('现金流量表任务已创建', 'system', {
            type: 'cashflow_generate_task',
            mode: 'dual',
        });
    },

    /** 「开始新任务」: 清空已上传文件 + 重新渲染卡片，不回欢迎页 */
    _startNewTask(btn) {
        console.log('[CashflowGen] _startNewTask');
        const card = btn?.closest('.cf-upload-card');
        if (card) card.remove();
        this._resetState();
        this.showTaskCard();
    },

    // ──────────────────────────────────────────────────────────
    // ② 模式切换
    // ──────────────────────────────────────────────────────────

    _activeMode: 'source',  // 'source' | 'direct' | 'batch'

    _switchTab(cardId, mode) {
        const card = document.getElementById(cardId);
        if (!card) return;
        this._activeMode = mode;

        const activeColor = mode === 'batch' ? 'oc-tab-active-purple' : 'oc-tab-active-blue';

        // Tab 样式
        card.querySelectorAll('.cf-tab').forEach(t => {
            t.className = t.dataset.tab === mode
                ? 'cf-tab cf-tab-' + mode + ' flex-1 px-3 py-2 rounded-md text-sm font-medium transition-all ' + activeColor
                : 'cf-tab cf-tab-' + t.dataset.tab + ' flex-1 px-3 py-2 rounded-md text-sm font-medium transition-all text-gray-400 hover:text-gray-200';
        });

        // Panel 显示
        card.querySelectorAll('.cf-panel').forEach(p => {
            p.classList.toggle('hidden', p.dataset.panel !== mode);
        });

        // 重置按钮状态
        this._updateSubmitButton(card);

        // 提交按钮渐变色随模式切换
        const submitBtn = card.querySelector('.cf-submit-btn');
        if (submitBtn) {
            submitBtn.style.background = mode === 'batch'
                ? 'linear-gradient(to right, #7c3aed, #9333ea)'
                : 'linear-gradient(to right, #2563eb, #4f46e5)';
        }
    },

    // ──────────────────────────────────────────────────────────
    // ③ Mode 1: 单区域多文件上传 + 自动识别
    // ──────────────────────────────────────────────────────────

    _slotFiles: { balance: null, journal: null },
    _slotPaths: { balance: '', journal: '' },

    /** 文件名关键词自动分类 */
    _classifyFile(name) {
        const n = name.toLowerCase();
        if (/余额|tb|trial.?bal|科目.*表|balance/i.test(n)) return 'balance';
        if (/序时|凭证|journal|日记账|分录/i.test(n)) return 'journal';
        return null;
    },

    async _onSourceDrop(event, dropZone) {
        event.preventDefault();
        dropZone.classList.remove('border-blue-400/60', 'bg-blue-500/5');
        // 使用 DropZoneHelper 支持文件夹递归拖入
        const files = window.DropZoneHelper
            ? await window.DropZoneHelper.extractFiles(event.dataTransfer)
            : Array.from(event.dataTransfer?.files || []);
        this._processSourceFiles(files, dropZone);
    },

    _onSourceSelect(event, dropZone) {
        const files = Array.from(event.target.files || []);
        this._processSourceFiles(files, dropZone);
        event.target.value = '';
    },

    _processSourceFiles(files, dropZone) {
        const excelFiles = files.filter(f => /\.(xlsx|xls|xlsm)$/i.test(f.name));
        if (excelFiles.length === 0) {
            window.ChatMessages?.addMessage?.('⚠️ 仅支持 Excel 文件（.xlsx/.xls/.xlsm）', 'assistant');
            return;
        }
        if (excelFiles.length > 2) {
            window.ChatMessages?.addMessage?.('⚠️ 最多选择 2 个文件（科目余额表 + 序时账）', 'assistant');
            return;
        }

        // 自动分类
        const classified = { balance: null, journal: null };
        const unclassified = [];

        for (const f of excelFiles) {
            const type = this._classifyFile(f.name);
            if (type && !classified[type]) {
                classified[type] = f;
            } else {
                unclassified.push(f);
            }
        }

        // 未能自动识别的 → 填入空槽
        for (const f of unclassified) {
            if (!classified.balance) { classified.balance = f; }
            else if (!classified.journal) { classified.journal = f; }
        }

        // 更新状态
        if (classified.balance) this._slotFiles.balance = classified.balance;
        if (classified.journal) this._slotFiles.journal = classified.journal;

        // 渲染识别结果列表
        const card = dropZone.closest('.cf-upload-card');
        this._renderSourceFiles(card);

        // 收缩拖拽区（保持可见，允许再次拖入替换/补充）
        if (this._slotFiles.balance || this._slotFiles.journal) {
            dropZone.classList.add('py-2', 'px-4');
            dropZone.classList.remove('p-5');
            const hint = dropZone.querySelector('span.text-sm');
            if (hint) hint.textContent = '继续拖入文件可替换';
            const subHint = dropZone.querySelector('span.text-xs');
            if (subHint) subHint.textContent = '拖入同类型文件将覆盖对应槽位';
            // 隐藏大图标
            const iconWrap = dropZone.querySelector('.w-10');
            if (iconWrap) iconWrap.classList.add('hidden');
        }

        // 逐个上传
        if (this._slotFiles.balance) this._doSourceUpload('balance', this._slotFiles.balance, card);
        if (this._slotFiles.journal) this._doSourceUpload('journal', this._slotFiles.journal, card);
    },

    _renderSourceFiles(card) {
        const listEl = card?.querySelector('.cf-source-files');
        if (!listEl) return;
        listEl.classList.remove('hidden');

        const items = [
            { key: 'balance', icon: '📊', label: '科目余额表', bgClass: 'bg-emerald-500/5 border border-emerald-500/20' },
            { key: 'journal', icon: '📋', label: '序时账', bgClass: 'bg-blue-500/5 border border-blue-500/20' },
        ];

        listEl.innerHTML = items.map(({ key, icon, label, bgClass }) => {
            const f = this._slotFiles[key];
            if (!f) return `
                <div class="flex items-center gap-2 px-3 py-2 rounded-lg bg-white/5 text-sm">
                    <span>${icon}</span>
                    <span class="flex-1 text-gray-500">${label} — 未选择</span>
                    <span class="cf-source-status text-xs text-gray-600" data-key="${key}">❌</span>
                </div>`;
            const sizeMB = (f.size / 1048576).toFixed(1);
            return `
                <div class="flex items-center gap-2 px-3 py-2 rounded-lg ${bgClass} text-sm">
                    <span>${icon}</span>
                    <div class="flex-1 min-w-0">
                        <p class="text-gray-200 truncate">${this._esc(f.name)}</p>
                        <p class="text-xs text-gray-500">${label} · ${sizeMB}MB</p>
                    </div>
                    <span class="cf-source-status text-xs text-gray-400" data-key="${key}">⏳</span>
                </div>`;
        }).join('');

        // 如果只选了1个文件，提示还需要另一个
        const missing = [];
        if (!this._slotFiles.balance) missing.push('科目余额表');
        if (!this._slotFiles.journal) missing.push('序时账');
        if (missing.length > 0) {
            listEl.innerHTML += `
                <div class="flex items-center gap-2 mt-1">
                    <span class="text-xs text-amber-400">⚠️ 还需上传: ${missing.join('、')}</span>
                    <span class="text-xs text-gray-500">拖入文件到上方区域即可补充</span>
                </div>`;
        }
    },

    _sourceTaskId: '',  // from_source 模式共享的上传目录ID

    async _doSourceUpload(slotName, file, card) {
        const backendUrl = window.ChatInput?.backendUrl || '';
        const statusEl = card?.querySelector(`.cf-source-status[data-key="${slotName}"]`);
        if (statusEl) { statusEl.textContent = '⏳'; statusEl.className = 'cf-source-status text-xs text-sky-400'; }

        try {
            const formData = new FormData();
            formData.append('files', file);
            // 复用已有 task_id，确保两个文件在同一目录
            let url = `${backendUrl}/api/cashflow-generate/upload`;
            if (this._sourceTaskId) {
                url += `?task_id=${encodeURIComponent(this._sourceTaskId)}`;
            }
            const resp = await window.utils.fetchWithAuth(url, {
                method: 'POST', body: formData,
            });
            if (!resp.ok) throw new Error(window.utils.friendlyHttpError(resp.status));
            const data = await resp.json();
            if (!data.files?.length) throw new Error('服务器未保存文件');
            // 记住第一次上传返回的 task_id，后续复用
            if (!this._sourceTaskId && data.task_id) {
                this._sourceTaskId = data.task_id;
            }
            this._slotPaths[slotName] = data.files[0].path;
            if (statusEl) { statusEl.textContent = '✅'; statusEl.className = 'cf-source-status text-xs text-green-400 font-medium'; }
        } catch (e) {
            console.error(`[CashflowGen] ${slotName} 上传失败:`, e);
            if (statusEl) { statusEl.textContent = '❌ 失败'; statusEl.className = 'cf-source-status text-xs text-red-400'; }
            this._slotPaths[slotName] = '';
        }

        this._updateSubmitButton(card);
    },

    // ──────────────────────────────────────────────────────────
    // ④ Mode 2: 单文件选择 (保留原逻辑)
    // ──────────────────────────────────────────────────────────

    _pendingFile: null,
    _uploadedFilePath: '',
    _uploadState: 'idle',

    _onDrop(event, dropZone) {
        event.preventDefault();
        dropZone.classList.remove('border-blue-400/60', 'bg-blue-500/5');
        const files = Array.from(event.dataTransfer?.files || []);
        if (files.length > 0) this._setFile(files[0], dropZone);
    },

    _onFileSelect(event, dropZone) {
        const files = Array.from(event.target.files || []);
        if (files.length > 0) this._setFile(files[0], dropZone);
        event.target.value = '';
    },

    _setFile(file, dropZone) {
        const ext = '.' + file.name.split('.').pop().toLowerCase();
        if (!['.xlsx', '.xls', '.xlsm'].includes(ext)) {
            window.ChatMessages?.addMessage?.('⚠️ 仅支持 Excel 文件（.xlsx/.xls/.xlsm）', 'assistant');
            return;
        }
        this._pendingFile = file;
        const card = dropZone.closest('.cf-upload-card');
        this._renderFileInfo(card);

        if (this._uploadState === 'idle') {
            this._doUpload(card);
        }
    },

    _renderFileInfo(card) {
        const listEl = card?.querySelector('.cf-file-list');
        if (!listEl || !this._pendingFile) return;
        listEl.classList.remove('hidden');
        const f = this._pendingFile;
        const sizeMB = (f.size / 1048576).toFixed(1);
        listEl.innerHTML = `
            <div class="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white/5 text-sm">
                <span class="text-blue-400">📄</span>
                <span class="flex-1 text-gray-300 truncate">${this._esc(f.name)}</span>
                <span class="text-xs text-gray-600">${sizeMB}MB</span>
            </div>`;
    },

    // ──────────────────────────────────────────────────────────
    // ⑤ 上传 (Mode 2)
    // ──────────────────────────────────────────────────────────

    async _doUpload(card) {
        if (!this._pendingFile) return;
        this._uploadState = 'uploading';

        const badge = card.querySelector('.cf-status-badge');
        const btn = card.querySelector('.cf-submit-btn');
        const dropZone = card.querySelector('.cf-drop-zone');

        if (badge) { badge.textContent = '上传中'; badge.className = 'cf-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium oc-badge-sky'; }
        if (btn) { btn.disabled = true; btn.innerHTML = '<span>⏳</span><span>上传中...</span>'; }
        if (dropZone) { dropZone.style.pointerEvents = 'none'; dropZone.style.opacity = '0.5'; }

        const backendUrl = window.ChatInput?.backendUrl || '';

        try {
            const formData = new FormData();
            formData.append('files', this._pendingFile);

            const resp = await window.utils.fetchWithAuth(`${backendUrl}/api/cashflow-generate/upload`, {
                method: 'POST',
                body: formData,
            });

            if (!resp.ok) {
                const err = await resp.json().catch(() => ({}));
                throw new Error(err.detail || window.utils.friendlyHttpError(resp.status, '上传'));
            }

            const data = await resp.json();
            console.log('[CashflowGen] 上传完成:', data);

            if (!data.files || data.files.length === 0) throw new Error('服务器未保存文件');
            this._uploadedFilePath = data.files[0].path;
            this._uploadState = 'uploaded';

            if (badge) { badge.textContent = '待生成'; badge.className = 'cf-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium oc-badge-blue'; }
            if (btn) { btn.disabled = false; btn.innerHTML = '<span>💰</span><span>开始编制现金流</span>'; }

        } catch (e) {
            console.error('[CashflowGen] 上传失败:', e);
            this._uploadState = 'idle';
            if (badge) { badge.textContent = '上传失败'; badge.className = 'cf-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium oc-badge-red'; }
            if (btn) { btn.disabled = false; btn.innerHTML = '<span>💰</span><span>重新上传</span>'; btn.onclick = () => this._doUpload(card); }
            if (dropZone) { dropZone.style.pointerEvents = ''; dropZone.style.opacity = ''; }
            window.ChatMessages?.addMessage?.(`⚠️ 上传失败: ${e.message}`, 'assistant');
        }
    },

    // ──────────────────────────────────────────────────────────
    // ⑥ 按钮状态更新
    // ──────────────────────────────────────────────────────────

    _updateSubmitButton(card) {
        if (!card) return;
        const btn = card.querySelector('.cf-submit-btn');
        if (!btn) return;

        let ready = false;
        if (this._activeMode === 'source') {
            ready = !!(this._slotPaths.balance && this._slotPaths.journal);
        } else if (this._activeMode === 'batch') {
            ready = this._batchReady;
        } else {
            ready = this._uploadState === 'uploaded' && !!this._uploadedFilePath;
        }
        btn.disabled = !ready;
    },

    // ──────────────────────────────────────────────────────────
    // ⑦ 执行生成 (统一入口)
    // ──────────────────────────────────────────────────────────

    async submit(btn) {
        const card = btn.closest('.cf-upload-card');
        if (!card) return;

        // Mode batch: 走独立流程
        if (this._activeMode === 'batch') {
            return this._submitBatch(btn, card);
        }

        // Mode 2: 需要先完成上传
        if (this._activeMode === 'direct') {
            if (this._uploadState === 'idle' && this._pendingFile) {
                return this._doUpload(card);
            }
            if (this._uploadState !== 'uploaded' || !this._uploadedFilePath) return;
        }

        // Mode 1: 检查两个槽位已上传
        if (this._activeMode === 'source') {
            if (!this._slotPaths.balance || !this._slotPaths.journal) {
                window.ChatMessages?.addMessage?.('⚠️ 请上传科目余额表和序时账两个文件', 'assistant');
                return;
            }
        }

        console.log('[CashflowGen] 开始生成, mode=' + this._activeMode);

        btn.disabled = true;
        btn.innerHTML = '<span>⏳</span><span>生成中...</span>';

        const badge = card.querySelector('.cf-status-badge');
        if (badge) { badge.textContent = '生成中'; badge.className = 'cf-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium oc-badge-sky animate-pulse'; }

        const backendUrl = window.ChatInput?.backendUrl || '';

        // 构建请求体
        let reqBody;
        if (this._activeMode === 'source') {
            reqBody = {
                mode: 'from_source',
                balance_path: this._slotPaths.balance,
                journal_path: this._slotPaths.journal,
            };
        } else {
            reqBody = {
                mode: 'direct',
                file_paths: [this._uploadedFilePath],
            };
        }

        try {
            const progress = this._startProgress(card);

            const resp = await window.utils.fetchWithAuth(`${backendUrl}/api/cashflow-generate/execute`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(reqBody),
            });

            if (resp.status === 429) {
                progress.stop(false);
                window.ChatMessages?.addMessage?.('⚠️ 配额不足，请稍后再试', 'assistant');
                btn.disabled = false;
                btn.innerHTML = '<span>💰</span><span>开始编制现金流</span>';
                return;
            }

            if (!resp.ok) throw new Error(window.utils.friendlyHttpError(resp.status, '生成'));

            const result = await resp.json();
            console.log('[CashflowGen] 生成结果:', result);
            progress.stop(result.success);

            if (result.success) {
                if (badge) { badge.textContent = '已完成'; badge.className = 'cf-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium oc-badge-green'; }
                this._showResultCard(result);

                // ⭐ 持久化结果 metadata（供历史恢复重建结果卡片）
                window.ChatMessages?.addMessage?.('现金流量表生成完成', 'system', {
                    type: 'cashflow_generate_result',
                    company_name: result.company_name,
                    cf033: result.cf033,
                    diff: result.diff,
                    total_entries: result.total_entries,
                    noise_removed: result.noise_removed,
                    processing_time: result.processing_time,
                    output_path: result.output_path,
                });
                // ⭐ 共享方法：绑定 task_id + pipelineType + autoSave
                if (!this._isDemoMode) HistoryCardRegistry.bindAndSave(result, 'cashflow_generate');
                this._isDemoMode = false;
            } else {
                if (badge) { badge.textContent = '失败'; badge.className = 'cf-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium oc-badge-red'; }
                window.ChatMessages?.addMessage?.(`⚠️ 生成失败: ${result.error || '未知错误'}`, 'assistant');
                btn.disabled = false;
                btn.innerHTML = '<span>💰</span><span>重新生成</span>';
            }
        } catch (e) {
            console.error('[CashflowGen] 生成失败:', e);
            window.ChatMessages?.addMessage?.(`⚠️ 操作失败: ${e.message}`, 'assistant');
            if (badge) { badge.textContent = '失败'; badge.className = 'cf-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium oc-badge-red'; }
            btn.disabled = false;
            btn.innerHTML = '<span>💰</span><span>重新生成</span>';
        } finally {
            this._resetState();
        }
    },

    _resetState() {
        this._pendingFile = null;
        this._uploadedFilePath = '';
        this._uploadState = 'idle';
        this._slotFiles = { balance: null, journal: null };
        this._slotPaths = { balance: '', journal: '' };
        this._sourceTaskId = '';
        this._batchTaskId = '';
        this._batchEntities = [];
        this._batchReady = false;
    },

    // ──────────────────────────────────────────────────────────
    // ⑧ 进度条
    // ──────────────────────────────────────────────────────────

    _startProgress(card, options = {}) {
        const area = card.querySelector('.cf-submit-area');
        if (!area) return { stop: () => { } };

        const entityCount = options.entityCount || 0;
        const isBatch = entityCount > 0;

        // 批量模式: 按主体数量动态生成步骤
        let steps;
        let timeHint;
        if (isBatch) {
            steps = [];
            for (let i = 1; i <= entityCount; i++) {
                steps.push(`📋 正在处理第 ${i}/${entityCount} 家主体...`);
            }
            steps.push('📊 合并汇总工作簿...');
            // ~5s/家 + 3s汇总
            const estSec = entityCount * 5 + 3;
            timeHint = `⏱ ${entityCount} 家主体，预计约 ${estSec} 秒`;
        } else {
            const stepsSource = [
                '📊 清洗科目余额表...',
                '🗂️ 生成叶子科目...',
                '📋 清洗序时账...',
                '🔗 OC标准代码映射...',
                '💰 现金流分类与汇总...',
                '📄 输出现金流量表...',
            ];
            const stepsDirect = [
                '📋 解析序时账与叶子科目...',
                '🔍 凭证分组与噪声消除...',
                '💰 现金流分类映射...',
                '📊 汇总与勾稽校验...',
                '📄 输出现金流量表...',
            ];
            steps = this._activeMode === 'source' ? stepsSource : stepsDirect;
            timeHint = this._activeMode === 'source' ? '⏱ 清洗+生成约需 30-60 秒' : '⏱ 生成约需 10-30 秒';
        }

        area.innerHTML = `
        <div class="cf-progress w-full space-y-2 py-0.5">
            <div class="flex items-center justify-between text-xs mb-1">
                <span class="cf-progress-step text-gray-400">${steps[0]}</span>
                <span class="cf-progress-pct text-blue-400 font-mono tabular-nums">0%&nbsp;&nbsp;0.0s</span>
            </div>
            <div class="w-full rounded-full h-2 overflow-hidden" style="background:rgba(255,255,255,0.1)">
                <div class="cf-progress-bar h-full rounded-full"
                     style="width:0%;background:linear-gradient(90deg,#3b82f6,#6366f1);transition:width 0.4s ease"></div>
            </div>
            <div class="text-xs text-gray-500 text-center tracking-wide">${timeHint}，请稍候</div>
        </div>`;

        const bar = area.querySelector('.cf-progress-bar');
        const pctEl = area.querySelector('.cf-progress-pct');
        const stepEl = area.querySelector('.cf-progress-step');

        let val = 0, stepIdx = 0;
        const startTs = Date.now();

        // 批量模式: 根据主体数量降低增速，防止过早到达88%
        // 单体 ~15s 到88%, 批量 ~(entityCount*5+3)s 到88%
        const speedFactor = isBatch ? Math.max(0.15, 1 / entityCount) : 1;

        const timer = setInterval(() => {
            const baseInc = val < 50 ? 2.0 : val < 75 ? 0.8 : 0.2;
            const inc = baseInc * speedFactor;
            val = Math.min(val + inc + Math.random() * 0.3 * speedFactor, 88);
            const elapsed = ((Date.now() - startTs) / 1000).toFixed(1);
            if (bar) bar.style.width = val.toFixed(1) + '%';
            if (pctEl) pctEl.textContent = Math.round(val) + '%\u00a0\u00a0' + elapsed + 's';
            const idx = Math.min(Math.floor((val / 88) * steps.length), steps.length - 1);
            if (idx !== stepIdx) { stepIdx = idx; if (stepEl) stepEl.textContent = steps[idx]; }
        }, 200);

        return {
            stop(success = true) {
                clearInterval(timer);
                const elapsed = ((Date.now() - startTs) / 1000).toFixed(1);
                if (bar) { bar.style.width = '100%'; bar.style.transition = 'width 0.3s ease'; }
                if (pctEl) pctEl.textContent = '100%\u00a0\u00a0' + elapsed + 's';
                if (stepEl) stepEl.textContent = success ? '✅ 生成完成！' : '❌ 生成失败';
                if (!success && bar) bar.style.background = 'linear-gradient(90deg,#ef4444,#f97316)';
            },
        };
    },

    // ──────────────────────────────────────────────────────────
    // ⑨ 结果卡片
    // ──────────────────────────────────────────────────────────

    _showResultCard(result) {
        console.log('[CashflowGen] 显示结果卡片:', result.company_name);

        const backendUrl = window.ChatInput?.backendUrl || '';
        const token = window.utils?.getToken?.();
        const authSuffix = token ? `&token=${token}` : '';

        const filename = (result.output_path || '').split(/[/\\]/).pop() || '【现金流量表】.xlsx';
        const downloadUrl = `${backendUrl}/api/cashflow-generate/download?path=${encodeURIComponent(result.output_path)}${authSuffix}`;

        const cf033 = (result.cf033 || 0).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
        const diff = result.diff || 0;
        const diffStr = diff.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
        const diffOk = diff < 1;
        const elapsed = result.processing_time || 0;
        const timeStr = elapsed >= 60 ? `${Math.floor(elapsed / 60)}:${String(Math.round(elapsed % 60)).padStart(2, '0')}` : `${elapsed}s`;

        const html = `
        <div class="bg-gradient-to-b from-gray-800/50 to-gray-900/50 rounded-2xl rounded-tl-sm p-6 border border-white/10" style="width:620px;max-width:min(620px,92vw)">
            <div class="text-center mb-5">
                <div class="w-16 h-16 mx-auto bg-blue-500 rounded-full flex items-center justify-center mb-4 shadow-lg shadow-blue-500/30">
                    <svg class="w-8 h-8 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="3" d="M5 13l4 4L19 7"></path>
                    </svg>
                </div>
                <h3 class="text-xl font-bold mb-2">💰 现金流量表已生成！</h3>
                <p class="text-sm text-gray-400">${this._esc(result.company_name)} · 耗时 ${timeStr}</p>
            </div>

            <!-- 关键指标 -->
            <div class="grid grid-cols-3 gap-3 mb-5">
                <div class="bg-white/5 rounded-xl p-3 text-center">
                    <p class="text-xs text-gray-500 mb-1">CF033 净增加额</p>
                    <p class="text-lg font-bold text-blue-300">${cf033}</p>
                </div>
                <div class="bg-white/5 rounded-xl p-3 text-center">
                    <p class="text-xs text-gray-500 mb-1">勾稽差异</p>
                    <p class="text-lg font-bold ${diffOk ? 'text-green-300' : 'text-red-300'}">${diffStr}</p>
                </div>
                <div class="bg-white/5 rounded-xl p-3 text-center">
                    <p class="text-xs text-gray-500 mb-1">分类明细</p>
                    <p class="text-lg font-bold text-gray-200">${result.total_entries || 0} 条</p>
                </div>
            </div>

            ${result.noise_removed > 0 ? `
            <p class="text-xs text-gray-500 text-center mb-4">🔇 噪声消除: ${result.noise_removed} 条过渡科目已配对消除</p>
            ` : ''}

            <!-- 下载 -->
            <div class="flex flex-col gap-3 mb-4">
                ${window.ChatUI?.downloadFileCard ? window.ChatUI.downloadFileCard({
            label: '💰 现金流量表（2-Sheet）',
            filename: this._esc(filename),
            url: downloadUrl,
            iconColor: '#3b82f6',
            btnColor: '#2563eb',
        }) : `<a href="${downloadUrl}" class="block p-4 bg-blue-600/20 rounded-xl text-center text-sm text-blue-300 hover:bg-blue-600/30 transition-all" download>📥 下载 ${this._esc(filename)}</a>`}
            </div>

            <p class="text-xs text-gray-600 text-center mb-4">文件包含: 现金流量表 · 序时账分类明细</p>

            <!-- 底部操作区: 分享 + 处理新文件 -->
            <div class="grid grid-cols-2 gap-3 mt-3 max-w-lg mx-auto">
                <button onclick="window.SharePoster?.shareAuditResult?.({company_name:'${this._esc(result.company_name)}',task_type:'cashflow_generate',scene:'cashflow_complete'})" class="flex items-center justify-center gap-2 px-4 py-3 bg-blue-600 hover:bg-blue-500 rounded-xl text-sm text-white transition-all" style="border:none;cursor:pointer">
                    🔗 分享好友
                </button>
                <button onclick="ChatInput.resetChat()" class="flex items-center justify-center px-4 py-3 bg-white/5 hover:bg-white/10 rounded-xl border border-white/10 text-sm text-gray-400 transition-all" style="border:1px solid rgba(255,255,255,0.1);cursor:pointer">
                    + 处理新文件
                </button>
            </div>

            <!-- 赞/踩反馈 -->
            <div class="flex items-center justify-center gap-4 mt-4">
                <span class="text-xs text-gray-500">这个结果对你有帮助吗？</span>
                <button class="cf-feedback-btn p-1.5 rounded-lg hover:bg-white/10 transition-all text-gray-400 hover:text-green-400" data-feedback="like" title="有帮助" style="border:none;cursor:pointer;background:transparent" onclick="window.CashflowGenerateModule._submitFeedback(this,'like')">
                    <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M14 10h4.764a2 2 0 011.789 2.894l-3.5 7A2 2 0 0115.263 21h-4.017c-.163 0-.326-.02-.485-.06L7 20m7-10V5a2 2 0 00-2-2h-.095c-.5 0-.905.405-.905.905 0 .714-.211 1.412-.608 2.006L7 11v9m7-10h-2M7 20H5a2 2 0 01-2-2v-6a2 2 0 012-2h2.5"></path></svg>
                </button>
                <button class="cf-feedback-btn p-1.5 rounded-lg hover:bg-white/10 transition-all text-gray-400 hover:text-red-400" data-feedback="dislike" title="没帮助" style="border:none;cursor:pointer;background:transparent" onclick="window.CashflowGenerateModule._submitFeedback(this,'dislike')">
                    <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10 14H5.236a2 2 0 01-1.789-2.894l3.5-7A2 2 0 018.736 3h4.018a2 2 0 01.485.06L17 4m-7 10v2a3.5 3.5 0 003.5 3.5h.5m-4-6h2m4-10h2a2 2 0 012 2v6a2 2 0 01-2 2h-2.5"></path></svg>
                </button>
            </div>
        </div>`;

        window.ChatMessages?.addMessageHTML?.(html, 'assistant');
    },

    // ──────────────────────────────────────────────────────────
    // ⑨-B 合并模式: ZIP 上传 + 主体识别 + 批量执行
    // ──────────────────────────────────────────────────────────

    _batchTaskId: '',
    _batchEntities: [],
    _batchReady: false,

    _onBatchDrop(event, dropZone) {
        event.preventDefault();
        dropZone.classList.remove('border-blue-400/60', 'bg-blue-500/5');
        const file = event.dataTransfer?.files?.[0];
        if (file) this._processBatchFile(file, dropZone);
    },

    _onBatchSelect(event, dropZone) {
        const file = event.target?.files?.[0];
        if (file) this._processBatchFile(file, dropZone);
        event.target.value = '';
    },

    async _processBatchFile(file, dropZone) {
        if (!/\.(zip|rar|7z)$/i.test(file.name)) {
            window.ChatMessages?.addMessage?.('⚠️ 仅支持 ZIP/RAR/7Z 压缩包', 'assistant');
            return;
        }

        const card = dropZone.closest('.cf-upload-card');
        const entitiesArea = card?.querySelector('.cf-batch-entities');

        // 显示上传中状态
        dropZone.innerHTML = `
            <div class="flex items-center gap-3">
                <div class="animate-spin w-5 h-5 border-2 border-purple-400 border-t-transparent rounded-full"></div>
                <span class="text-sm text-gray-300">正在上传并解析 ${this._esc(file.name)} ...</span>
            </div>`;

        const backendUrl = window.ChatInput?.backendUrl || '';
        const formData = new FormData();
        formData.append('file', file);

        try {
            const resp = await window.utils.fetchWithAuth(`${backendUrl}/api/cashflow-generate/upload-zip`, {
                method: 'POST',
                body: formData,
            });

            if (!resp.ok) {
                const err = await resp.json().catch(() => ({ detail: window.utils.friendlyHttpError(resp.status) }));
                throw new Error(err.detail || window.utils.friendlyHttpError(resp.status, '上传'));
            }

            const data = await resp.json();
            this._batchTaskId = data.task_id;
            this._batchEntities = data.entities || [];

            // 渲染识别结果
            dropZone.classList.add('hidden');
            if (entitiesArea) {
                entitiesArea.classList.remove('hidden');
                this._renderBatchEntities(entitiesArea, data);
            }

            // 有就绪主体就启用按钮
            const readyCount = this._batchEntities.filter(e => e.ready).length;
            this._batchReady = readyCount > 0;
            this._updateSubmitButton(card);

        } catch (e) {
            console.error('[CashflowGen] ZIP上传失败:', e);
            dropZone.innerHTML = `
                <div class="text-center">
                    <p class="text-sm text-red-400 mb-2">❌ ${this._esc(e.message)}</p>
                    <button onclick="this.closest('.cf-batch-drop').classList.remove('hidden'); CashflowGenerateModule._resetBatchDrop(this.closest('.cf-batch-drop'))"
                        class="text-xs text-purple-400 hover:text-purple-300 underline">重新选择</button>
                </div>`;
        }
    },

    _resetBatchDrop(dropZone) {
        dropZone.innerHTML = `
            <input type="file" class="hidden" accept=".zip,.rar,.7z"
                   onchange="CashflowGenerateModule._onBatchSelect(event, this.closest('.cf-batch-drop'))">
            <div class="w-10 h-10 rounded-full bg-purple-500/20 flex items-center justify-center">
                <svg class="w-5 h-5 text-purple-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z"/>
                </svg>
            </div>
            <span class="text-sm text-gray-200">拖拽 ZIP 压缩包到此处，或点击选择</span>
            <span class="text-xs text-gray-400">每个子文件夹 = 一家公司（含余额表+序时账）</span>`;
        dropZone.onclick = () => dropZone.querySelector('input[type=file]')?.click();
    },

    _renderBatchEntities(area, data) {
        const entities = data.entities || [];
        const warnings = data.warnings || [];
        const readyCount = entities.filter(e => e.ready).length;

        let entityItems = '';
        for (const e of entities) {
            const icon = e.ready ? '✅' : '⚠️';
            const nameColor = e.ready ? 'text-white' : 'text-yellow-300';
            const balLabel = e.balance_file ? e.balance_file.split(/[/\\]/).pop() : '未找到';
            const jourLabel = e.journal_file ? e.journal_file.split(/[/\\]/).pop() : '未找到';
            entityItems += `
            <div class="flex items-start gap-2 p-2 rounded-lg bg-white/5 text-xs">
                <span class="mt-0.5">${icon}</span>
                <div class="flex-1 min-w-0">
                    <p class="${nameColor} font-medium truncate">${this._esc(e.name)}</p>
                    <p class="text-gray-500 truncate">余额表: ${this._esc(balLabel)}</p>
                    <p class="text-gray-500 truncate">序时账: ${this._esc(jourLabel)}</p>
                </div>
            </div>`;
        }

        let warningHtml = '';
        if (warnings.length > 0) {
            warningHtml = `<div class="mt-2 p-2 rounded-lg bg-yellow-500/10 text-xs text-yellow-400 space-y-0.5">`;
            for (const w of warnings.slice(0, 5)) {
                warningHtml += `<p>⚠️ ${this._esc(w)}</p>`;
            }
            if (warnings.length > 5) warningHtml += `<p>...还有 ${warnings.length - 5} 条警告</p>`;
            warningHtml += `</div>`;
        }

        const html = `
            <details open class="rounded-lg border border-white/10 overflow-hidden">
                <summary class="flex items-center justify-between px-3 py-2 bg-white/5 cursor-pointer text-sm text-gray-300 hover:text-white transition-colors">
                    <span>📋 识别到 ${entities.length} 个主体</span>
                    <span class="text-xs ${readyCount === entities.length ? 'text-green-400' : 'text-yellow-400'}">
                        ${readyCount}/${entities.length} 就绪
                    </span>
                </summary>
                <div class="space-y-1 p-2 max-h-64 overflow-y-auto">
                    ${entityItems}
                    ${warningHtml}
                </div>
            </details>`;

        area.innerHTML = html;
    },

    async _submitBatch(btn, card) {
        const readyEntities = this._batchEntities.filter(e => e.ready);
        if (!readyEntities.length) return;

        console.log('[CashflowGen] 批量生成, 主体数=' + readyEntities.length);

        btn.disabled = true;
        btn.innerHTML = '<span>⏳</span><span>批量生成中...</span>';

        const badge = card.querySelector('.cf-status-badge');
        if (badge) { badge.textContent = '生成中'; badge.className = 'cf-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium oc-badge-sky animate-pulse'; }

        const backendUrl = window.ChatInput?.backendUrl || '';
        const reqBody = {
            task_id: this._batchTaskId,
            entities: readyEntities.map(e => ({
                name: e.name,
                balance_path: e.balance_file,
                journal_path: e.journal_file,
            })),
        };

        try {
            const progress = this._startProgress(card, { entityCount: readyEntities.length });

            const resp = await window.utils.fetchWithAuth(`${backendUrl}/api/cashflow-generate/batch-execute`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(reqBody),
            });

            if (!resp.ok) throw new Error(window.utils.friendlyHttpError(resp.status, '批量生成'));

            const result = await resp.json();
            console.log('[CashflowGen] 批量结果:', result);
            progress.stop(result.success);

            if (result.success) {
                if (badge) { badge.textContent = '已完成'; badge.className = 'cf-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium oc-badge-green'; }
                this._showBatchResultCard(result);

                // ⭐ 持久化结果 metadata（供历史恢复重建结果卡片）
                window.ChatMessages?.addMessage?.('合并现金流量表生成完成', 'system', {
                    type: 'cashflow_generate_batch_result',
                    success_count: result.success_count,
                    fail_count: result.fail_count,
                    total: result.total,
                    summary_path: result.summary_path,
                    results: result.results,
                    processing_time: result.processing_time,
                });
                // ⭐ 绑定 task_id + pipelineType + autoSave（与单体模式一致）
                if (!this._isDemoMode) HistoryCardRegistry.bindAndSave(result, 'cashflow_generate');
                this._isDemoMode = false;
            } else {
                if (badge) { badge.textContent = '失败'; badge.className = 'cf-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium oc-badge-red'; }
                window.ChatMessages?.addMessage?.(`⚠️ 批量生成失败: ${result.error || '未知错误'}`, 'assistant');
                btn.disabled = false;
                btn.innerHTML = '<span>💰</span><span>重新生成</span>';
            }
        } catch (e) {
            console.error('[CashflowGen] 批量生成失败:', e);
            window.ChatMessages?.addMessage?.(`⚠️ 操作失败: ${e.message}`, 'assistant');
            if (badge) { badge.textContent = '失败'; badge.className = 'cf-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium oc-badge-red'; }
            btn.disabled = false;
            btn.innerHTML = '<span>💰</span><span>重新生成</span>';
        } finally {
            this._resetState();
        }
    },

    _showBatchResultCard(result) {
        console.log('[CashflowGen] 显示批量结果卡片');

        const backendUrl = window.ChatInput?.backendUrl || '';
        const token = window.utils?.getToken?.();
        const authSuffix = token ? `&token=${token}` : '';

        const timeStr = result.processing_time >= 60
            ? `${Math.floor(result.processing_time / 60)}:${String(Math.round(result.processing_time % 60)).padStart(2, '0')}`
            : `${result.processing_time}s`;

        // 失败列表 (仅显示失败项)
        const failResults = (result.results || []).filter(r => !r.success);
        let failHtml = '';
        if (failResults.length > 0) {
            let failRows = '';
            for (const r of failResults) {
                failRows += `
                <div class="flex items-center gap-2 text-xs p-2 rounded-lg bg-red-500/10">
                    <span>❌</span>
                    <span class="flex-1 text-white truncate">${this._esc(r.company_name)}</span>
                    <span class="text-red-300 truncate">${this._esc(r.error || '生成失败')}</span>
                </div>`;
            }
            failHtml = `
            <div class="mb-4 space-y-1">
                <p class="text-xs text-red-400 mb-1">⚠️ ${failResults.length} 家生成失败：</p>
                ${failRows}
            </div>`;
        }

        // 汇总下载卡片 (单一工作簿)
        const sumFilename = result.summary_path ? (result.summary_path.split(/[/\\]/).pop() || '合并现金流量表.xlsx') : '';
        const sumUrl = result.summary_path ? `${backendUrl}/api/cashflow-generate/download?path=${encodeURIComponent(result.summary_path)}${authSuffix}` : '';

        // 成功实体明细 (折叠)
        const okResults = (result.results || []).filter(r => r.success);
        let entityRows = '';
        for (const r of okResults) {
            const diffOk = (r.diff || 0) < 1;
            const diffColor = diffOk ? 'text-green-400' : 'text-yellow-400';
            const diffStr = (r.diff || 0).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
            entityRows += `
            <tr class="border-t border-white/5 hover:bg-white/5 transition-colors">
                <td class="py-1.5 px-3 text-sm text-gray-200">${this._esc(r.company_name)}</td>
                <td class="py-1.5 px-3 text-center text-xs ${diffColor}">差异 ${diffStr}</td>
                <td class="py-1.5 px-3 text-center text-xs text-gray-500">${r.total_entries || 0}条</td>
            </tr>`;
        }

        const html = `
        <div class="bg-gradient-to-b from-gray-800/50 to-gray-900/50 rounded-2xl rounded-tl-sm p-6 border border-white/10" style="width:620px;max-width:min(620px,92vw)">
            <!-- 成功图标 -->
            <div class="text-center mb-5">
                <div class="w-16 h-16 mx-auto bg-purple-500 rounded-full flex items-center justify-center mb-4 shadow-lg shadow-purple-500/30">
                    <svg class="w-8 h-8 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="3" d="M5 13l4 4L19 7"></path>
                    </svg>
                </div>
                <h3 class="text-xl font-bold mb-2">📊 合并现金流量表已生成！</h3>
                <p class="text-sm text-gray-400 flex items-center justify-center gap-2">
                    <span class="inline-block w-2 h-2 bg-purple-500 rounded-full"></span>
                    ${result.success_count} 家成功 · 耗时 ${timeStr}
                </p>
            </div>

            ${failHtml}

            <!-- 输出说明 -->
            <div class="text-xs text-gray-400 leading-relaxed mb-4 text-center">
                输出 <span class="text-gray-200 font-medium">${result.success_count * 2 + 2} 张 Sheet</span>：
                合并汇总（现金流量表 + 序时账明细）+ 各公司（现金流量表 + 序时账明细）
            </div>

            <!-- 下载卡片 -->
            ${sumUrl ? `
            <div class="flex flex-col gap-3 mb-4">
                <a href="${sumUrl}" download
                   class="group flex items-center gap-4 p-4 bg-zinc-800/80 hover:bg-zinc-700/80 rounded-xl border border-purple-500/30 transition-all no-underline">
                    <div class="w-12 h-12 flex-shrink-0 bg-purple-500 rounded-xl flex items-center justify-center shadow-lg">
                        <svg class="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 17v-2m3 2v-4m3 4v-6m2 10H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"/>
                        </svg>
                    </div>
                    <div class="flex-1 min-w-0">
                        <p class="font-bold text-sm text-white mb-1">📊 合并现金流量表</p>
                        <p class="text-xs text-gray-400">${this._esc(sumFilename)}</p>
                    </div>
                    <div class="flex-shrink-0 w-10 h-10 flex items-center justify-center bg-purple-500 hover:bg-purple-600 rounded-lg transition-all">
                        <svg class="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"></path>
                        </svg>
                    </div>
                </a>
            </div>` : ''}

            <!-- 实体明细 (折叠) -->
            ${okResults.length > 0 ? `
            <details class="rounded-lg border border-white/10 overflow-hidden mb-4">
                <summary class="px-4 py-2.5 bg-white/5 cursor-pointer text-sm text-gray-300 hover:text-white transition-colors">
                    📋 各公司明细（${okResults.length} 家成功）
                </summary>
                <div class="overflow-auto max-h-48">
                    <table class="w-full text-left">
                        <thead>
                            <tr class="bg-white/5">
                                <th class="py-1.5 px-3 text-xs text-gray-400 font-medium">公司名称</th>
                                <th class="py-1.5 px-3 text-xs text-gray-400 font-medium text-center">勾稽差异</th>
                                <th class="py-1.5 px-3 text-xs text-gray-400 font-medium text-center">分类条目</th>
                            </tr>
                        </thead>
                        <tbody>${entityRows}</tbody>
                    </table>
                </div>
            </details>` : ''}

            <!-- 底部按钮 -->
            <div class="grid grid-cols-2 gap-3 mt-3 max-w-lg mx-auto">
                ${sumUrl ? `
                <a href="${sumUrl}" download
                   class="flex items-center justify-center gap-2 px-4 py-3 bg-purple-600 hover:bg-purple-500 rounded-xl text-sm font-medium text-white transition-all shadow-lg shadow-purple-600/20 no-underline" style="border:none;cursor:pointer">
                    <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"></path></svg>
                    📦 下载全部
                </a>` : '<div></div>'}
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

        window.ChatMessages?.addMessageHTML?.(html, 'assistant');
    },

    // ──────────────────────────────────────────────────────────
    // 工具
    // ──────────────────────────────────────────────────────────

    /** 赞/踩反馈 (POST /api/feature-feedback) */
    async _submitFeedback(btn, rating) {
        const container = btn.closest('div');
        if (!container) return;
        // 互斥: 取消同级按钮高亮
        container.querySelectorAll('.cf-feedback-btn').forEach(b => {
            b.classList.remove('text-green-400', 'text-red-400');
            b.classList.add('text-gray-400');
        });
        btn.classList.remove('text-gray-400');
        btn.classList.add(rating === 'like' ? 'text-green-400' : 'text-red-400');

        try {
            const backendUrl = window.ChatInput?.backendUrl || '';
            await window.utils.fetchWithAuth(`${backendUrl}/api/feature-feedback`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ feature: 'cashflow_generate', rating }),
            });
        } catch (e) {
            console.warn('[CashflowGen] 反馈提交失败:', e);
        }
    },

    _esc(s) {
        if (!s) return '';
        const d = document.createElement('div');
        d.textContent = s;
        return d.innerHTML;
    },

    // ──────────────────────────────────────────────────────────
    // ⑩ 历史恢复 — 只读卡片
    // ──────────────────────────────────────────────────────────

    /**
     * 恢复只读任务卡片 (从历史记录)
     */
    _showTaskCardReadOnly(meta) {
        console.log('[CashflowGen] 恢复只读任务卡');

        const html = `
        <div class="cf-upload-card space-y-3 p-5 rounded-2xl border border-white/20 bg-gradient-to-br from-white/10 to-white/5 oc-upload-card" style="width:620px;max-width:min(620px,92vw)">
            <div class="flex items-center justify-between pb-3 border-b border-white/10">
                <div class="flex items-center gap-2">
                    <span class="text-xl">💰</span>
                    <span class="font-semibold text-lg">编制现金流量表</span>
                </div>
                <span class="px-2.5 py-0.5 rounded-full text-xs font-medium oc-badge-green">已完成</span>
            </div>
            <div class="text-xs text-gray-400 leading-relaxed">
                <p>💡 双模式: 支持从原始文件(科目余额表+序时账)清洗后生成，或直接从预审明细生成现金流量表。</p>
            </div>
        </div>`;

        window.ChatMessages?.addMessageHTML?.(html, 'assistant');
    },

    /**
     * 恢复只读结果卡片 (从历史记录)
     */
    _showResultCardReadOnly(meta) {
        console.log('[CashflowGen] 恢复只读结果卡:', meta?.company_name);

        // 直接复用 _showResultCard，meta 结构与 result 兼容
        this._showResultCard({
            company_name: meta.company_name || '',
            cf033: meta.cf033 || 0,
            diff: meta.diff || 0,
            total_entries: meta.total_entries || 0,
            noise_removed: meta.noise_removed || 0,
            processing_time: meta.processing_time || 0,
            output_path: meta.output_path || '',
            success: true,
        });
    },

    /**
     * 恢复只读批量结果卡片 (从历史记录)
     */
    _showBatchResultCardReadOnly(meta) {
        console.log('[CashflowGen] 恢复只读批量结果卡:', meta?.success_count);

        this._showBatchResultCard({
            success: true,
            success_count: meta.success_count || 0,
            fail_count: meta.fail_count || 0,
            total: meta.total || 0,
            summary_path: meta.summary_path || '',
            results: meta.results || [],
            processing_time: meta.processing_time || 0,
        });
    },
};

window.CashflowGenerateModule = CashflowGenerateModule;
