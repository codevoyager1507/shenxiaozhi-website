/**
 * journal-merge-module.js — 序时账清洗模块 v2.0
 *
 * 职责:
 *   - 欢迎页「📋 帮我清洗序时账」药丸入口
 *   - 调用 /api/journal-merge/upload + /execute
 *   - 支持直接上传 Excel 或含序时账的 ZIP 压缩包
 *
 * 版本: 2.0  日期: 2026-03-23
 */

'use strict';

const JournalMergeModule = {

    _pendingFiles: [],
    _uploadedFilePaths: [],
    _uploadState: 'idle',
    _pendingDownloadPaths: {},
    _pendingDownloadZipName: {},
    _jtDropzone: null,

    // ──────────────────────────────────────────────────────────
    // ① 主入口
    // ──────────────────────────────────────────────────────────

    showTaskCard() {
        console.log('[JournalMerge] showTaskCard');

        const chatInput = window.ChatInput;
        const welcomeScreen = document.getElementById('welcome-screen');
        const isWelcomeVisible = welcomeScreen && !welcomeScreen.classList.contains('hidden');
        chatInput?.showChatMode?.();
        welcomeScreen?.classList.add('hidden');
        document.getElementById('messages-container')?.classList.remove('hidden');

        if (isWelcomeVisible) {
            window.ChatMessages?.addMessage?.('📋 帮我清洗序时账', 'user');
        }

        const cardId = 'jm-upload-' + Date.now();

        const cardHtml = `
        <div id="${cardId}" class="jm-upload-card space-y-4 p-5 rounded-2xl border border-white/20 bg-gradient-to-br from-white/10 to-white/5 oc-upload-card" style="width:630px;max-width:min(630px,92vw)">
            <div class="flex items-center justify-between pb-3 border-b border-white/10">
                <div class="flex items-center gap-2">
                    <span class="text-xl">📋</span>
                    <span class="font-semibold text-lg">清洗序时账</span>
                </div>
                <div class="flex items-center gap-1.5">
                    <div class="flex items-center rounded-lg overflow-hidden border border-white/15" style="height:26px">
                        <button type="button" data-module-id="journal_merge"
                            onclick="AuditSampleHelper.downloadSample(this.dataset.moduleId)"
                            class="jm-sample-download flex items-center gap-1 px-2.5 text-xs text-sky-300 hover:bg-sky-500/15 transition-colors h-full"
                            style="background:rgba(56,189,248,0.08);border:none;cursor:pointer" title="下载测试样本文件">
                            <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"/></svg>
                            <span>测试样本</span>
                        </button>
                        <div class="w-px h-full bg-white/15"></div>
                        <button type="button" data-module-id="journal_merge"
                            onclick="AuditSampleHelper.runDemo(this.dataset.moduleId, this)"
                            class="jm-sample-demo flex items-center gap-1 px-2.5 text-xs text-sky-300 hover:bg-sky-500/15 transition-colors h-full"
                            style="background:rgba(56,189,248,0.08);border:none;cursor:pointer" title="使用测试样本直接运行演示">
                            <svg class="w-3.5 h-3.5" fill="currentColor" viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>
                            <span>样本演示</span>
                        </button>
                    </div>
                    <span class="jm-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium bg-sky-500/20 text-sky-300 border border-sky-500/30 oc-badge-sky">待上传</span>
                </div>
            </div>

            <!-- Tab 切换条 -->
            <div class="jm-tabs flex gap-1 p-1 rounded-xl bg-white/5 border border-white/10">
                <button type="button" data-tab="1" onclick="JournalMergeModule._switchTab(this, 1)"
                    class="jm-tab flex-1 px-3 py-2 rounded-lg text-sm font-medium transition-all bg-sky-500/20 text-sky-300 border border-sky-500/30 oc-tab-active-sky"
                    style="cursor:pointer">清洗序时账</button>
                <button type="button" data-tab="2" onclick="JournalMergeModule._switchTab(this, 2)"
                    class="jm-tab flex-1 px-3 py-2 rounded-lg text-sm font-medium transition-all text-gray-400 hover:text-gray-200 hover:bg-white/5"
                    style="cursor:pointer;background:transparent;border:1px solid transparent">对方科目分析</button>
                <button type="button" data-tab="3" onclick="JournalMergeModule._switchTab(this, 3)"
                    class="jm-tab flex-1 px-3 py-2 rounded-lg text-sm font-medium transition-all text-gray-400 hover:text-gray-200 hover:bg-white/5"
                    style="cursor:pointer;background:transparent;border:1px solid transparent">损益费用矩阵</button>
                <button type="button" data-tab="4" onclick="JournalMergeModule._switchTab(this, 4)"
                    class="jm-tab flex-1 px-3 py-2 rounded-lg text-sm font-medium transition-all text-gray-400 hover:text-gray-200 hover:bg-white/5"
                    style="cursor:pointer;background:transparent;border:1px solid transparent">损益跨期分析</button>
                <button type="button" data-tab="5" onclick="JournalMergeModule._switchTab(this, 5)"
                    class="jm-tab flex-1 px-3 py-2 rounded-lg text-sm font-medium transition-all text-gray-400 hover:text-gray-200 hover:bg-white/5"
                    style="cursor:pointer;background:transparent;border:1px solid transparent">会计分录测试</button>
            </div>

            <!-- Panel 1: 清洗序时账（原功能） -->
            <div class="jm-panel jm-panel-1 space-y-4">
            <div class="text-sm leading-relaxed space-y-1">
                <p class="text-gray-300">支持以下场景（自动识别）：</p>
                <ul class="list-disc list-inside space-y-0.5 text-gray-400 mt-1">
                    <li><span class="text-white">单文件</span> — 支持序时账/明细账，清洗为标准7列格式</li>
                    <li><span class="text-white">多家公司</span> — 各自清洗后按日期排序聚合</li>
                    <li><span class="text-sky-400">📦 ZIP 压缩包</span> — 自动解压，快速定位文件名含「序时账/明细账」的 Excel</li>
                </ul>
                <p class="text-gray-500 mt-1">💡 ZIP 包结构示例：压缩包 → 子文件夹（公司名）→ 序时账或明细账.xlsx</p>
            </div>

            <div class="jm-drop-zone relative flex flex-col items-center justify-center gap-2 p-6 rounded-xl border-2 border-dashed border-white/20 hover:border-sky-400/40 transition-all cursor-pointer"
                 ondragover="event.preventDefault(); this.classList.add('border-sky-400/60','bg-sky-500/5')"
                 ondragleave="this.classList.remove('border-sky-400/60','bg-sky-500/5')"
                 ondrop="JournalMergeModule._onDrop(event, this)"
                 onclick="this.querySelector('input[type=file]').click()">
                <input type="file" multiple class="hidden"
                       onchange="JournalMergeModule._onFileSelect(event, this.closest('.jm-drop-zone'))">
                <div class="w-10 h-10 rounded-full bg-sky-500/20 flex items-center justify-center">
                    <svg class="w-5 h-5 text-sky-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12"/>
                    </svg>
                </div>
                <span class="text-sm text-gray-400">拖拽文件到此处，或点击选择</span>
                <span class="text-xs text-gray-600">推荐 .xls / .xlsx — 或含多家序时账/明细账的 .zip</span>
            </div>

            <div class="jm-file-list hidden space-y-1.5 max-h-40 overflow-y-auto"></div>

            <div class="oc-action-row">
                <div class="jm-submit-area">
                    <button onclick="JournalMergeModule.submit(this)" disabled
                        class="jm-submit-btn w-full px-4 py-3 bg-gradient-to-r from-sky-600 to-blue-600 rounded-xl text-white font-semibold text-sm hover:opacity-90 transition-all flex items-center justify-center gap-2 shadow-lg shadow-sky-500/20 disabled:opacity-40 disabled:cursor-not-allowed"
                        style="border:none;cursor:pointer">
                        <span>🚀</span><span>开始清洗</span>
                    </button>
                </div>
                <button type="button" onclick="JournalMergeModule._startNewTask(this)" class="oc-new-task-btn">
                    <span>＋</span><span>开始新任务</span>
                </button>
            </div>
            </div>

            <!-- Panel 2: 对方科目分析 -->
            <div class="jm-panel jm-panel-2 space-y-4 hidden">
                <div class="text-sm leading-relaxed space-y-1">
                    <p class="text-gray-300">用 SUMIFS 矩阵透视对方科目，定位异常往来 / 高频对手方。</p>
                    <ul class="list-disc list-inside space-y-0.5 text-gray-400 mt-1">
                        <li>输入<span class="text-white">科目余额表</span> + <span class="text-white">序时账/明细账</span></li>
                        <li>按 <span class="text-white">26_KM 注释名</span> 自动生成对方科目矩阵</li>
                        <li>双击单元格<span class="text-sky-400">追源至原始凭证</span>，定位具体业务</li>
                    </ul>
                    <p class="text-gray-500 mt-1">💡 适用于：往来款异常排查 / 资金流向梳理 / 关联方交易识别</p>
                </div>
                <div class="jm-ca-mount"></div>
                <div class="oc-action-row">
                    <div class="jm-ca-submit-area">
                        <button onclick="JournalMergeModule.submitCounterparty(this)" disabled
                            class="jm-ca-submit w-full px-4 py-3 bg-gradient-to-r from-sky-600 to-blue-600 rounded-xl text-white font-semibold text-sm hover:opacity-90 transition-all flex items-center justify-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed"
                            style="border:none;cursor:pointer">
                            <span>🚀</span><span>开始分析</span>
                        </button>
                    </div>
                    <button type="button" onclick="JournalMergeModule._startNewTask(this)" class="oc-new-task-btn">
                        <span>＋</span><span>开始新任务</span>
                    </button>
                </div>
            </div>

            <!-- Panel 3: 费用矩阵 -->
            <div class="jm-panel jm-panel-3 space-y-4 hidden">
                <div class="text-sm leading-relaxed space-y-1">
                    <p class="text-gray-300">穿透损益类科目 + 成本归集，按月生成 21 大类 SUMIFS 矩阵。</p>
                    <ul class="list-disc list-inside space-y-0.5 text-gray-400 mt-1">
                        <li>输入<span class="text-white">科目余额表</span> + <span class="text-white">序时账/明细账</span></li>
                        <li>按 <span class="text-white">21 大类 × 12 月份 × 26_KM 注释名</span> 三维矩阵</li>
                        <li>覆盖<span class="text-sky-400">销售/管理/财务费用 + 主营业务成本</span>，识别异常波动</li>
                    </ul>
                    <p class="text-gray-500 mt-1">💡 适用于：费用结构分析 / 月度趋势识别 / 期间费用合理性测试</p>
                </div>
                <div class="jm-em-mount"></div>
                <div class="oc-action-row">
                    <div class="jm-em-submit-area">
                        <button onclick="JournalMergeModule.submitExpenseMatrix(this)" disabled
                            class="jm-em-submit w-full px-4 py-3 bg-gradient-to-r from-sky-600 to-blue-600 rounded-xl text-white font-semibold text-sm hover:opacity-90 transition-all flex items-center justify-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed"
                            style="border:none;cursor:pointer">
                            <span>🚀</span><span>开始分析</span>
                        </button>
                    </div>
                    <button type="button" onclick="JournalMergeModule._startNewTask(this)" class="oc-new-task-btn">
                        <span>＋</span><span>开始新任务</span>
                    </button>
                </div>
            </div>

            <!-- Panel 4: 损益跨期分析 -->
            <div class="jm-panel jm-panel-4 space-y-4 hidden">
                <div class="text-sm leading-relaxed space-y-1">
                    <p class="text-gray-300">识别"补计提/红冲/跨年度费用"等损益跨期凭证，按置信度高/中/低分级。</p>
                    <ul class="list-disc list-inside space-y-0.5 text-gray-400 mt-1">
                        <li>输入<span class="text-white">科目余额表</span> + <span class="text-white">序时账/明细账</span></li>
                        <li>提取摘要中的年份与凭证年份对比，自动识别<span class="text-sky-400">跨期前年/次年/跨年范围</span></li>
                        <li>结合<span class="text-white">补计提/冲回/上年</span>等强语义词及对方科目特征综合评分</li>
                    </ul>
                    <p class="text-gray-500 mt-1">💡 适用于：截止性测试 / 期间费用合规审查 / 跨期调整事项发现</p>
                </div>
                <div class="jm-cp-mount"></div>
                <div class="oc-action-row">
                    <div class="jm-cp-submit-area">
                        <button onclick="JournalMergeModule.submitCrossPeriod(this)" disabled
                            class="jm-cp-submit w-full px-4 py-3 bg-gradient-to-r from-sky-600 to-blue-600 rounded-xl text-white font-semibold text-sm hover:opacity-90 transition-all flex items-center justify-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed"
                            style="border:none;cursor:pointer">
                            <span>🚀</span><span>开始分析</span>
                        </button>
                    </div>
                    <button type="button" onclick="JournalMergeModule._startNewTask(this)" class="oc-new-task-btn">
                        <span>＋</span><span>开始新任务</span>
                    </button>
                </div>
            </div>

            <!-- Panel 5: 会计分录测试 -->
            <div class="jm-panel jm-panel-5 space-y-4 hidden">
                <div class="text-sm leading-relaxed space-y-1">
                    <p class="text-gray-300">从全量序时账中筛选命中「异常关键词」的凭证，生成会计分录测试底稿。</p>
                    <ul class="list-disc list-inside space-y-0.5 text-gray-400 mt-1">
                        <li>输入<span class="text-white">科目余额表</span> + <span class="text-white">序时账/明细账</span></li>
                        <li>四维检测：<span class="text-sky-400">①舞弊/操纵利润</span>·<span class="text-amber-300">②关联交易</span>·<span class="text-orange-300">③模糊费用</span>·<span class="text-red-300">④不合规敏感</span></li>
                        <li>已排除银行内部划转，按<span class="text-white">关注/提示/一般</span>三级标注严重程度</li>
                    </ul>
                    <p class="text-gray-500 mt-1">💡 适用于：会计分录实质性测试 / 舞弊风险评估 / 关联方异常识别</p>
                </div>
                <div class="jm-jt-mount"></div>
                <div class="oc-action-row">
                    <div class="jm-jt-submit-area">
                        <button onclick="JournalMergeModule.submitEntryTest(this)" disabled
                            class="jm-jt-submit w-full px-4 py-3 bg-gradient-to-r from-sky-600 to-blue-600 rounded-xl text-white font-semibold text-sm hover:opacity-90 transition-all flex items-center justify-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed"
                            style="border:none;cursor:pointer">
                            <span>🚀</span><span>开始测试</span>
                        </button>
                    </div>
                    <button type="button" onclick="JournalMergeModule._startNewTask(this)" class="oc-new-task-btn">
                        <span>＋</span><span>开始新任务</span>
                    </button>
                </div>
            </div>
        </div>`;

        window.ChatMessages?.addMessageHTML?.(cardHtml, 'assistant');
        console.log('[JournalMerge] 上传卡片已渲染:', cardId);

        // 挂载 UnifiedDropzone 到 Panel 2/3（新统一组件，仅这两个 Tab 使用）
        // Panel 1 保持原有逻辑不变
        setTimeout(() => this._mountUnifiedDropzones(cardId), 0);
    },

    /** 「开始新任务」: 清空已上传文件 + 重新渲染卡片，不回欢迎页 */
    _startNewTask(btn) {
        console.log('[JournalMerge] _startNewTask');
        const card = btn?.closest('.jm-upload-card');
        if (card) card.remove();
        this._pendingFiles = [];
        this._uploadedFilePaths = [];
        this._uploadState = 'idle';
        this._balancePath = null;
        this._journalPath = null;
        this.showTaskCard();
    },

    // 挂载 Panel 2/3 的统一拖放组件
    _mountUnifiedDropzones(cardId) {
        if (!window.UnifiedDropzone) {
            console.warn('[JournalMerge] UnifiedDropzone 未加载，Panel 2/3 不可用');
            return;
        }
        const card = document.getElementById(cardId);
        if (!card) return;

        // Panel 2 — 对方科目分析（双槽：balance + journal）
        const caMount = card.querySelector('.jm-ca-mount');
        if (caMount) {
            this._caDropzone = window.UnifiedDropzone.create(caMount, {
                slots: [
                    {
                        key: 'balance',
                        label: '科目余额表',
                        icon: '📊',
                        classify: name => /余额|科目|试算/i.test(name),
                    },
                    {
                        key: 'journal',
                        label: '序时账 / 明细账',
                        icon: '📋',
                        classify: name => /序时|凭证|明细账|明细分类账|明细帐|流水/i.test(name),
                    },
                ],
                accept: '.xls,.xlsx',
                uploadEndpoint: '/api/journal-merge/upload',
                ossEndpoint: '/api/journal-merge/upload-oss',
                helpHint: '科目余额表 + 序时账/明细账 · 支持 .xlsx/.xls',
                onChange: files => {
                    const btn = card.querySelector('.jm-ca-submit');
                    if (btn) btn.disabled = !(files.balance && files.journal);
                },
            });
            console.log('[JournalMerge] Panel 2 UnifiedDropzone 已挂载');
        }

        // Panel 3 — 费用矩阵（双槽：balance + journal，自动按文件名分类）
        const emMount = card.querySelector('.jm-em-mount');
        if (emMount) {
            this._emDropzone = window.UnifiedDropzone.create(emMount, {
                slots: [
                    {
                        key: 'balance',
                        label: '科目余额表',
                        icon: '📊',
                        classify: name => /余额|科目|试算/i.test(name),
                    },
                    {
                        key: 'journal',
                        label: '序时账 / 明细账',
                        icon: '📋',
                        classify: name => /序时|凭证|明细账|明细分类账|明细帐|流水/i.test(name),
                    },
                ],
                accept: '.xls,.xlsx',
                uploadEndpoint: '/api/journal-merge/upload',
                ossEndpoint: '/api/journal-merge/upload-oss',
                helpHint: '科目余额表 + 序时账/明细账 · 支持 .xlsx/.xls',
                onChange: files => {
                    const btn = card.querySelector('.jm-em-submit');
                    if (btn) btn.disabled = !(files.balance && files.journal);
                },
            });
            console.log('[JournalMerge] Panel 3 UnifiedDropzone 已挂载');
        }

        // Panel 4 — 损益跨期分析（双槽：balance + journal）
        const cpMount = card.querySelector('.jm-cp-mount');
        if (cpMount) {
            this._cpDropzone = window.UnifiedDropzone.create(cpMount, {
                slots: [
                    {
                        key: 'balance',
                        label: '科目余额表',
                        icon: '📊',
                        classify: name => /余额|科目|试算/i.test(name),
                    },
                    {
                        key: 'journal',
                        label: '序时账 / 明细账',
                        icon: '📋',
                        classify: name => /序时|凭证|明细账|明细分类账|明细帐|流水/i.test(name),
                    },
                ],
                accept: '.xls,.xlsx',
                uploadEndpoint: '/api/journal-merge/upload',
                ossEndpoint: '/api/journal-merge/upload-oss',
                helpHint: '科目余额表 + 序时账/明细账 · 支持 .xlsx/.xls',
                onChange: files => {
                    const btn = card.querySelector('.jm-cp-submit');
                    if (btn) btn.disabled = !(files.balance && files.journal);
                },
            });
            console.log('[JournalMerge] Panel 4 UnifiedDropzone 已挂载');
        }

        // Panel 5 — 会计分录测试（双槽：balance + journal）
        const jtMount = card.querySelector('.jm-jt-mount');
        if (jtMount) {
            this._jtDropzone = window.UnifiedDropzone.create(jtMount, {
                slots: [
                    {
                        key: 'balance',
                        label: '科目余额表',
                        icon: '📊',
                        classify: name => /余额|科目|试算/i.test(name),
                    },
                    {
                        key: 'journal',
                        label: '序时账 / 明细账',
                        icon: '📋',
                        classify: name => /序时|凭证|明细账|明细分类账|明细帐|流水/i.test(name),
                    },
                ],
                accept: '.xls,.xlsx',
                uploadEndpoint: '/api/journal-merge/upload',
                ossEndpoint: '/api/journal-merge/upload-oss',
                helpHint: '科目余额表 + 序时账/明细账 · 支持 .xlsx/.xls',
                onChange: files => {
                    const btn = card.querySelector('.jm-jt-submit');
                    if (btn) btn.disabled = !(files.balance && files.journal);
                },
            });
            console.log('[JournalMerge] Panel 5 UnifiedDropzone 已挂载');
        }
    },

    // ──────────────────────────────────────────────────────────
    // ② 文件选择
    // ──────────────────────────────────────────────────────────

    async _onDrop(event, dropZone) {
        event.preventDefault();
        dropZone.classList.remove('border-sky-400/60', 'bg-sky-500/5');
        const files = window.DropZoneHelper
            ? await window.DropZoneHelper.extractFiles(event.dataTransfer)
            : Array.from(event.dataTransfer?.files || []);
        this._addFiles(files, dropZone);
    },

    _onFileSelect(event, dropZone) {
        this._addFiles(Array.from(event.target.files || []), dropZone);
        event.target.value = '';
    },

    _addFiles(files, dropZone) {
        const card = dropZone.closest('.jm-upload-card');
        if (!card) return;

        const ALLOWED = ['.xls', '.xlsx', '.xlsm', '.et', '.csv', '.zip', '.rar', '.7z'];
        const valid = files.filter(f => ALLOWED.includes('.' + f.name.split('.').pop().toLowerCase()));

        if (valid.length < files.length) {
            window.ChatMessages?.addMessage?.(`⚠️ 已跳过 ${files.length - valid.length} 个不支持的文件`, 'assistant');
        }

        for (const f of valid) {
            if (!this._pendingFiles.some(p => p.name === f.name && p.size === f.size)) {
                this._pendingFiles.push(f);
            }
        }

        this._renderFileList(card);
        if (valid.length > 0 && this._uploadState === 'idle') {
            this._doUpload(card);
        }
    },

    _renderFileList(card) {
        const listEl = card.querySelector('.jm-file-list');
        if (!listEl) return;
        if (this._pendingFiles.length === 0) { listEl.classList.add('hidden'); listEl.innerHTML = ''; return; }

        listEl.classList.remove('hidden');
        const canRemove = this._uploadState === 'idle';
        listEl.innerHTML = this._pendingFiles.map((f, i) => {
            const ext = f.name.split('.').pop().toLowerCase();
            const isZip = ['zip', 'rar', '7z'].includes(ext);
            const icon = isZip ? '📦' : '📋';
            const hint = isZip ? '<span class="text-xs text-sky-500/70 ml-1">自动提取序时账/明细账</span>' : '';
            const removeBtn = canRemove
                ? `<button class="text-gray-600 hover:text-red-400 text-xs" onclick="JournalMergeModule._removeFile(${i}, this)">&times;</button>`
                : '';
            return `<div class="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white/5 text-sm">
                <span class="text-sky-400">${icon}</span>
                <span class="flex-1 text-gray-300 truncate">${this._esc(f.name)}${hint}</span>
                <span class="text-xs text-gray-500">${(f.size / 1048576).toFixed(1)}MB</span>
                ${removeBtn}
            </div>`;
        }).join('');
    },

    _removeFile(index, el) {
        if (this._uploadState !== 'idle') return;
        this._pendingFiles.splice(index, 1);
        const card = el.closest('.jm-upload-card');
        if (card) this._renderFileList(card);
    },

    // ──────────────────────────────────────────────────────────
    // ③ 上传
    // ──────────────────────────────────────────────────────────

    async _doUpload(card) {
        if (this._pendingFiles.length === 0) return;
        this._uploadState = 'uploading';

        const badge = card.querySelector('.jm-status-badge');
        const btn = card.querySelector('.jm-submit-btn');
        const dropZone = card.querySelector('.jm-drop-zone');

        if (badge) { badge.textContent = '上传中'; badge.className = 'jm-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium bg-sky-500/20 text-sky-300 border border-sky-500/30 oc-badge-sky'; }
        if (btn) { btn.disabled = true; btn.innerHTML = '<span>⏳</span><span>上传中...</span>'; btn.style.opacity = '0.6'; }
        if (dropZone) { dropZone.style.pointerEvents = 'none'; dropZone.style.opacity = '0.5'; }

        // 显示上传进度条
        const uploadProgress = this._showUploadProgress(card);

        const backendUrl = window.ChatInput?.backendUrl || '';

        try {
            // 🛡️ 前置文件大小检查（OSS 和 FormData 两条路径统一拦截）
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
                    '/api/journal-merge/upload-oss',
                    (pct, text) => uploadProgress.update?.(pct, text),
                );
            } else {
                const formData = new FormData();
                for (const f of this._pendingFiles) formData.append('files', f);

                const resp = await window.utils.fetchWithAuth(`${backendUrl}/api/journal-merge/upload`, {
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

            this._uploadedFilePaths = data.journal_files.map(f => f.path).filter(Boolean);
            if (this._uploadedFilePaths.length === 0) throw new Error('无有效文件路径');

            this._uploadState = 'uploaded';
            uploadProgress.stop(true);
            if (dropZone) { dropZone.style.pointerEvents = ''; dropZone.style.opacity = ''; }

            if (data.zip_extracted) {
                const zipList = (data.zip_names || []).join('、') || 'ZIP';
                window.ChatMessages?.addMessage?.(
                    `📦 已从 ${zipList} 中提取 ${data.journal_files.length} 个序时账/明细分类账（跳过 ${data.skipped_count || 0} 个其他文件），请点击「开始清洗」继续。`,
                    'assistant'
                );
            }

            if (badge) { badge.textContent = '待清洗'; badge.className = 'jm-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium bg-sky-500/20 text-sky-300 border border-sky-500/30 oc-badge-sky'; }
            if (btn) {
                btn.disabled = false;
                btn.innerHTML = `<span>🚀</span><span>开始清洗（${data.journal_files.length} 个文件）</span>`;
                btn.style.opacity = '1';
            }

            // ⭐ 持久化任务卡数据（供历史恢复重建上传卡）
            const uploadedFileNames = (data.journal_files || []).map(f => f.name);
            window.ChatMessages?.addMessage?.('清洗任务已提交', 'system', {
                type: 'journal_merge_task',
                fileNames: uploadedFileNames,
            });

        } catch (e) {
            console.error('[JournalMerge] 上传失败:', e);
            this._uploadState = 'idle';
            uploadProgress.stop(false);
            if (badge) { badge.textContent = '上传失败'; badge.className = 'jm-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium bg-red-500/20 text-red-300 border border-red-500/30 oc-badge-red'; }
            if (btn) { btn.disabled = false; btn.innerHTML = '<span>🚀</span><span>重新上传</span>'; btn.style.opacity = '1'; btn.onclick = () => this._doUpload(card); }
            if (dropZone) { dropZone.style.pointerEvents = ''; dropZone.style.opacity = ''; }

            // 🛡️ 文件大小超限 → 友好提示（含升级链接）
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
    // 上传进度条
    // ──────────────────────────────────────────────────────────

    _showUploadProgress(card) {
        const area = card.querySelector('.jm-submit-area');
        if (!area) return { stop: () => { } };

        const existing = area.querySelector('.jm-upload-progress');
        if (existing) existing.remove();

        const div = document.createElement('div');
        div.className = 'jm-upload-progress mb-2 w-full space-y-1.5 py-0.5';
        div.innerHTML = `
            <div class="flex items-center justify-between text-xs mb-1">
                <span class="jm-up-step text-gray-300">📤 正在上传文件...</span>
                <span class="jm-up-right font-mono tabular-nums text-sky-400">0%&nbsp;&nbsp;0.0s</span>
            </div>
            <div class="w-full rounded-full h-2 overflow-hidden" style="background:rgba(255,255,255,0.1)">
                <div class="jm-up-bar h-full rounded-full"
                     style="width:0%;background:linear-gradient(90deg,#0ea5e9,#38bdf8);transition:width 0.35s ease"></div>
            </div>`;
        area.insertBefore(div, area.firstChild);

        const bar = div.querySelector('.jm-up-bar');
        const right = div.querySelector('.jm-up-right');
        const step = div.querySelector('.jm-up-step');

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
                if (step) step.textContent = success ? '✅ 上传完成！' : '❌ 上传失败';
                setTimeout(() => { div.remove(); }, 600);
            },
        };
    },

    // ──────────────────────────────────────────────────────────
    // ④ 执行聚合
    // ──────────────────────────────────────────────────────────

    async submit(btn) {
        const card = btn.closest('.jm-upload-card');
        if (!card) return;
        if (this._uploadState === 'idle' && this._pendingFiles.length > 0) return this._doUpload(card);
        if (this._uploadState !== 'uploaded' || this._uploadedFilePaths.length === 0) return;

        this._uploadState = 'cleaning';
        btn.disabled = true;
        btn.innerHTML = '<span>⏳</span><span>清洗中...</span>';
        btn.style.opacity = '0.6';

        const badge = card.querySelector('.jm-status-badge');
        if (badge) { badge.textContent = '清洗中'; badge.className = 'jm-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium bg-sky-500/20 text-sky-300 border border-sky-500/30 oc-badge-sky'; }

        const backendUrl = window.ChatInput?.backendUrl || '';

        // 根据总文件大小动态估算清洗时长（ZIP 内含多文件时按展开量估算）
        const _totalMB = this._pendingFiles.reduce((s, f) => s + f.size, 0) / 1048576;
        const _estSecs = Math.max(10, Math.min(300, Math.ceil(_totalMB * 1.8 + 5)));
        const progress = this._startProgress(card, _estSecs);

        try {
            const resp = await window.utils.fetchWithAuth(`${backendUrl}/api/journal-merge/execute`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ file_paths: this._uploadedFilePaths }),
            });

            if (resp.status === 429) {
                const quota = await resp.json().catch(() => ({}));
                window.ChatMessages?.addMessage?.(`⚠️ ${quota.message || '配额不足，请明天再试'}`, 'assistant');
                progress.stop(false);
                this._uploadState = 'uploaded';
                if (submitArea) submitArea.innerHTML = `<button onclick="JournalMergeModule.submit(this)" class="jm-submit-btn w-full px-4 py-3 bg-gradient-to-r from-sky-600 to-blue-600 rounded-xl text-white font-semibold text-sm hover:opacity-90 transition-all flex items-center justify-center gap-2" style="border:none;cursor:pointer"><span>🚀</span><span>重试</span></button>`;
                return;
            }

            if (!resp.ok) throw new Error(window.utils.friendlyHttpError(resp.status, '清洗'));
            const result = await resp.json();

            progress.stop(result.success);

            if (result.success) {
                if (badge) { badge.textContent = '已完成'; badge.className = 'jm-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium bg-green-500/20 text-green-300 border border-green-500/30 oc-badge-green'; }
                this._showResultCard(result);
                // ⭐ 持久化结果 metadata（供历史恢复重建下载卡片）
                window.ChatMessages?.addMessage?.('清洗完成', 'system', {
                    type: 'journal_merge_result',
                    scenario: result.scenario,
                    scenario_label: result.scenario_label,
                    total_rows: result.total_rows,
                    processing_time: result.processing_time,
                    output_files: result.output_files || {},
                    warnings: result.warnings || [],
                });
                // ⭐ 共享方法：绑定 task_id + pipelineType + autoSave
                if (!this._isDemoMode) HistoryCardRegistry.bindAndSave(result, 'journal_clean');
                this._isDemoMode = false;
            } else {
                if (badge) { badge.textContent = '失败'; badge.className = 'jm-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium bg-red-500/20 text-red-300 border border-red-500/30 oc-badge-red'; }
                window.ChatMessages?.addMessage?.(`⚠️ 清洗失败: ${result.error || '未知错误'}`, 'assistant');
                this._uploadState = 'uploaded';
            }

        } catch (e) {
            progress.stop(false);
            window.ChatMessages?.addMessage?.(`⚠️ 操作失败: ${e.message}`, 'assistant');
            this._uploadState = 'uploaded';
        } finally {
            this._pendingFiles = [];
            this._uploadedFilePaths = [];
            this._uploadState = 'idle';
        }
    },

    // ──────────────────────────────────────────────────────────
    // ⑤ 进度条（清洗中）
    // ──────────────────────────────────────────────────────────

    _startProgress(card, estSecs = 10) {
        const area = card.querySelector('.jm-submit-area');
        if (!area) return { stop: () => { } };
        const _estMins = Math.floor(estSecs / 60);
        const _estRemSecs = estSecs % 60;
        const _estLabel = _estMins > 0
            ? (_estRemSecs > 0 ? `约 ${_estMins} 分 ${_estRemSecs} 秒` : `约 ${_estMins} 分钟`)
            : `约 ${estSecs} 秒`;

        const steps = [
            '📋 检测文件类型...',
            '🔍 识别清洗场景...',
            '🧹 清洗数据列...',
            '📊 输出标准格式...',
        ];

        area.innerHTML = `
        <div class="jm-progress w-full space-y-2 py-0.5">
            <div class="flex items-center justify-between text-xs mb-1">
                <span class="jm-progress-step text-gray-400">${steps[0]}</span>
                <span class="jm-progress-pct text-sky-400 font-mono tabular-nums">0%&nbsp;&nbsp;0.0s</span>
            </div>
            <div class="w-full rounded-full h-2 overflow-hidden" style="background:rgba(255,255,255,0.1)">
                <div class="jm-progress-bar h-full rounded-full"
                     style="width:0%;background:linear-gradient(90deg,#0ea5e9,#3b82f6);transition:width 0.4s ease"></div>
            </div>
            <div class="jm-progress-hint text-xs text-gray-500 text-center tracking-wide">⏱ 清洗${_estLabel}，请稍候</div>
        </div>`;

        const bar = area.querySelector('.jm-progress-bar');
        const pctEl = area.querySelector('.jm-progress-pct');
        const stepEl = area.querySelector('.jm-progress-step');
        const hintEl = area.querySelector('.jm-progress-hint');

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
    // ⑥ 结果卡片
    // ──────────────────────────────────────────────────────────

    _showResultCard(result) {
        const backendUrl = window.ChatInput?.backendUrl || '';
        const token = window.utils?.getToken?.();
        const authSuffix = token ? `&token=${token}` : '';

        // 文件类型 → 标签 + 图标色
        // 使用 inline style 颜色，避免 Tailwind purge 动态拼接类名
        const _FILE_META = {
            'cleaned': { label: '📋 序时账（已清洗）', iconColor: '#14b8a6', btnColor: '#0d9488' },
            'merged': { label: '📊 合并序时账（全明细版）', iconColor: '#f59e0b', btnColor: '#d97706' },
            'merged_voucher': { label: '🗂️ 合并序时账（凭证摘要版）', iconColor: '#6366f1', btnColor: '#4f46e5' },
        };

        const outputEntries = Object.entries(result.output_files || {});
        const filePaths = outputEntries.map(([, p]) => p);
        const dlKey = 'jm_' + Date.now();
        JournalMergeModule._pendingDownloadPaths[dlKey] = filePaths;

        const fileCardsHtml = outputEntries.map(([key, filePath]) => {
            const meta = _FILE_META[key] || { label: key, iconColor: '#3b82f6', btnColor: '#2563eb' };
            const filename = filePath.split(/[/\\]/).pop();
            const downloadUrl = `${backendUrl}/api/journal-merge/download?path=${encodeURIComponent(filePath)}${authSuffix}`;
            return ChatUI.downloadFileCard({ url: downloadUrl, filename: this._esc(filename), label: meta.label, iconColor: meta.iconColor, btnColor: meta.btnColor });
        }).join('') || '<p class="text-sm text-gray-500 text-center py-2">无输出文件</p>';

        const elapsed = result.processing_time || 0;
        const mins = Math.floor(elapsed / 60);
        const secs = Math.round(elapsed % 60).toString().padStart(2, '0');
        const timeStr = elapsed >= 60 ? `${mins}:${secs}` : `${elapsed}s`;

        // 警告：折叠展示，不展开干扰。明细账自动转换属于正常处理流程，仅供参考
        const warnings = result.warnings || [];
        let warningsHtml = '';
        if (warnings.length > 0) {
            warningsHtml = `
            <details class="mt-3 rounded-lg border border-white/10 overflow-hidden">
                <summary class="px-4 py-2.5 bg-white/5 cursor-pointer text-xs text-gray-400 hover:text-gray-200 transition-colors select-none">
                    ℹ ${warnings.length} 个文件已自动识别类型（展开查看详情）
                </summary>
                <div class="px-4 py-3 space-y-1">
                    ${warnings.map(w => `<p class="text-xs text-gray-500">${this._esc(w)}</p>`).join('')}
                </div>
            </details>`;
        }

        window.ChatMessages?.addBotCard?.(`
        <div class="flex-1 max-w-4xl bg-gradient-to-b from-gray-800/50 to-gray-900/50 rounded-2xl rounded-tl-sm p-6 border border-white/10">
            <div class="text-center mb-5">
                <div class="w-16 h-16 mx-auto bg-emerald-500 rounded-full flex items-center justify-center mb-4 shadow-lg shadow-emerald-500/30">
                    <svg class="w-8 h-8 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="3" d="M5 13l4 4L19 7"></path></svg>
                </div>
                <h3 class="text-xl font-bold mb-2">🎉 清洗完成！</h3>
                <p class="text-sm text-gray-400 flex items-center justify-center gap-2">
                    <span class="inline-block w-2 h-2 bg-emerald-500 rounded-full"></span>
                    ${result.scenario_label} · ${(result.total_rows || 0).toLocaleString()} 行 · 耗时 ${timeStr}
                </p>
            </div>
            <div class="flex flex-col gap-3 mb-4">${fileCardsHtml}</div>
            ${warningsHtml}
            <div class="grid grid-cols-2 gap-3 mt-5 max-w-lg mx-auto">
                <button onclick="JournalMergeModule._downloadAll('${dlKey}')"
                   class="flex items-center justify-center gap-2 px-4 py-3 bg-emerald-600 hover:bg-emerald-500 rounded-xl text-sm font-medium text-white transition-all shadow-lg shadow-emerald-600/20" style="border:none;cursor:pointer">
                    <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"></path></svg>
                    📦 下载全部
                </button>
                <button onclick="ChatInput.resetChat()" class="flex items-center justify-center px-4 py-3 bg-white/5 hover:bg-white/10 rounded-xl border border-white/10 text-sm text-gray-400 transition-all" style="border:1px solid rgba(255,255,255,0.1);cursor:pointer">
                    + 处理新文件
                </button>
            </div>
            <div class="text-xs text-gray-500 text-center mt-4 flex items-center justify-center gap-1.5">
                <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" stroke-width="1.5"><path stroke-linecap="round" stroke-linejoin="round" d="M12 6v6h4.5m4.5 0a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                下载有效期至 ${(() => { const d = new Date(); d.setDate(d.getDate() + 30); return d.toLocaleDateString('zh-CN', { year: 'numeric', month: 'long', day: 'numeric' }); })()}
            </div>
        </div>`);
    },
    async _downloadAll(dlKey) {
        const paths = this._pendingDownloadPaths[dlKey] || [];
        if (!paths.length) { console.warn('[JournalMerge] _downloadAll: 无路径'); return; }

        const backendUrl = window.ChatInput?.backendUrl || '';
        try {
            const resp = await window.utils.fetchWithAuth(`${backendUrl}/api/journal-merge/batch-download`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ paths }),
            });
            if (!resp.ok) throw new Error(window.utils.friendlyHttpError(resp.status));
            const blob = await resp.blob();
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = this._pendingDownloadZipName[dlKey] || '序时账聚合结果.zip';
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            setTimeout(() => URL.revokeObjectURL(url), 10000);
        } catch (e) {
            console.error('[JournalMerge] 批量下载失败:', e);
            window.ChatMessages?.addMessage?.(`⚠️ 下载全部失败: ${e.message}`, 'assistant');
        }
    },
    // ──────────────────────────────────────────────────────────
    // 历史恢复 — 只读卡片
    // ──────────────────────────────────────────────────────────

    _showUploadCardReadOnly(meta) {
        const names = meta.fileNames || [];
        const COLLAPSE_THRESHOLD = 3;
        const collapsed = names.length > COLLAPSE_THRESHOLD;
        const cardId = 'jm-ro-' + Date.now();

        const filesHtml = names.map((name, i) => {
            const hidden = collapsed && i >= COLLAPSE_THRESHOLD ? ' hidden' : '';
            return `<div class="jm-ro-file flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white/5 text-sm${hidden}">
                <span class="text-sky-400">📋</span>
                <span class="flex-1 text-gray-300 truncate">${this._esc(name)}</span>
            </div>`;
        }).join('');

        const toggleHtml = collapsed ? `
            <button class="jm-ro-toggle w-full text-xs text-gray-500 hover:text-sky-400 transition-colors py-1"
                    onclick="JournalMergeModule._toggleReadOnlyFiles('${cardId}')">
                展开全部 ${names.length} 个文件 ▼
            </button>` : '';

        const html = `
        <div id="${cardId}" class="jm-upload-card space-y-3 p-5 rounded-2xl border border-white/20 bg-gradient-to-br from-white/10 to-white/5 oc-upload-card" style="width:546px;max-width:min(546px,90vw)">
            <div class="flex items-center justify-between pb-3 border-b border-white/10">
                <div class="flex items-center gap-2">
                    <span class="text-xl">📋</span>
                    <span class="font-semibold text-lg">清洗序时账</span>
                </div>
                <div class="flex items-center gap-2">
                    <span class="text-xs text-gray-500">${names.length} 个文件</span>
                    <span class="px-2.5 py-0.5 rounded-full text-xs font-medium bg-green-500/20 text-green-300 border border-green-500/30 oc-badge-green">已完成</span>
                </div>
            </div>
            <div class="text-xs text-gray-400 leading-relaxed">
                <p>支持以下场景（自动识别）：</p>
                <ul class="list-disc list-inside space-y-0.5 text-gray-500 mt-1">
                    <li><span class="text-gray-300">单文件</span> — 清洗为标准序时账格式</li>
                    <li><span class="text-gray-300">多家公司</span> — 合并清洗，输出全明细版 + 凭证摘要版</li>
                </ul>
            </div>
            <div class="space-y-1.5">${filesHtml}</div>
            ${toggleHtml}
        </div>`;

        window.ChatMessages?.addMessageHTML?.(html, 'assistant');
    },

    _toggleReadOnlyFiles(cardId) {
        const card = document.getElementById(cardId);
        if (!card) return;
        const btn = card.querySelector('[class*="-ro-toggle"]');
        const hiddenFiles = card.querySelectorAll('[class*="-ro-file"].hidden');
        const allExtraFiles = card.querySelectorAll('[class*="-ro-file"]:not(:nth-child(-n+3))');
        if (hiddenFiles.length > 0) {
            hiddenFiles.forEach(f => f.classList.remove('hidden'));
            if (btn) btn.textContent = '收起 ▲';
        } else {
            allExtraFiles.forEach(f => f.classList.add('hidden'));
            const total = card.querySelectorAll('[class*="-ro-file"]').length;
            if (btn) btn.textContent = `展开全部 ${total} 个文件 ▼`;
        }
    },

    _esc(str) {
        return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    },

    // ──────────────────────────────────────────────────────────
    // ⑥ Tab 切换 + Tab2/Tab3 (对方分析 / 费用矩阵)
    // ──────────────────────────────────────────────────────────

    _switchTab(btn, idx) {
        const card = btn.closest('.jm-upload-card');
        if (!card) return;
        // 切换按钮样式： active 时清除 inline style 避免覆盖 Tailwind 背景色
        card.querySelectorAll('.jm-tab').forEach(b => {
            const i = Number(b.dataset.tab);
            if (i === idx) {
                b.className = 'jm-tab flex-1 px-3 py-2 rounded-lg text-sm font-medium transition-all bg-sky-500/20 text-sky-300 border border-sky-500/30 oc-tab-active-sky';
                b.style.background = '';
                b.style.border = '';
                b.style.cursor = 'pointer';
            } else {
                b.className = 'jm-tab flex-1 px-3 py-2 rounded-lg text-sm font-medium transition-all text-gray-400 hover:text-gray-200 hover:bg-white/5';
                b.style.background = 'transparent';
                b.style.border = '1px solid transparent';
                b.style.cursor = 'pointer';
            }
        });
        // 切换面板
        for (let i = 1; i <= 5; i++) {
            const p = card.querySelector(`.jm-panel-${i}`);
            if (!p) continue;
            if (i === idx) p.classList.remove('hidden');
            else p.classList.add('hidden');
        }

        // 同步头部“测试样本/样本演示”按钮的 moduleId，
        // 使不同子功能用各自的样本（现金流/明细账转换同套路）
        const tabIdToModule = {
            1: 'journal_merge',
            2: 'counterparty_analysis',
            3: 'expense_matrix',
            4: 'cross_period_analysis',
            5: 'journal_entry_test',
        };
        const newModuleId = tabIdToModule[idx];
        if (newModuleId) {
            const dlBtn = card.querySelector('.jm-sample-download');
            const demoBtn = card.querySelector('.jm-sample-demo');
            if (dlBtn) dlBtn.dataset.moduleId = newModuleId;
            if (demoBtn) demoBtn.dataset.moduleId = newModuleId;
        }
    },

    _onSingleSelect(event, tabIdx, slot) {
        // ⚠️ 已废弃：Panel 2/3 改用 UnifiedDropzone 组件，本函数仅保留防止旧 onclick 报错
        console.warn('[JournalMerge] _onSingleSelect 已废弃，请使用 UnifiedDropzone');
    },

    async _uploadSingleViaJournalMerge(file) {
        // 复用 /api/journal-merge/upload，返回服务器路径
        // 保留供其它代码引用，Panel 2/3 已不再调用
        const backendUrl = window.ChatInput?.backendUrl || '';
        const formData = new FormData();
        formData.append('files', file);
        const resp = await window.utils.fetchWithAuth(
            `${backendUrl}/api/journal-merge/upload`,
            { method: 'POST', body: formData },
        );
        if (!resp.ok) {
            const err = await resp.json().catch(() => ({}));
            throw new Error(err.detail || window.utils.friendlyHttpError(resp.status, '上传'));
        }
        const data = await resp.json();
        const path = data.journal_files?.[0]?.path;
        if (!path) throw new Error('上传后未返回有效路径');
        return path;
    },

    // ──────────────────────────────────────
    // ② 序时账衡生分析：对方科目分析 / 损益费用矩阵
    //     复刻现金流生命周期卡片模式：
    //     卡内进度 → 结果卡 (downloadFileCard+批量下载) → metadata 持久化
    // ──────────────────────────────────────
    async submitCounterparty(btn) {
        console.log('[JournalMerge] submitCounterparty start');
        const dz = this._caDropzone;
        if (!dz || !dz.getAllReady()) { console.warn('[JournalMerge] submitCounterparty: 未就绪'); return; }
        const card = btn.closest('.jm-upload-card');
        const badge = card?.querySelector('.jm-status-badge');
        if (badge) { badge.textContent = '分析中'; badge.className = 'jm-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium bg-sky-500/20 text-sky-300 border border-sky-500/30 oc-badge-sky animate-pulse'; }

        // 卡内进度（取代按钮）
        const progress = this._startAnalysisProgress(card, {
            areaSelector: '.jm-ca-submit-area',
            steps: [
                '📤 上传余额表与序时账/明细账...',
                '📊 清洗并匹配科目...',
                '🔗 构建分析口径...',
                '🔍 SUMIFS 矩阵透视对方科目...',
                '📄 输出分析报告...',
            ],
            estSecs: 8,
            hintLabel: '分析',
        });

        try {
            const paths = await dz.uploadAll();
            console.log('[JournalMerge] counterparty paths:', paths);
            const backendUrl = window.ChatInput?.backendUrl || '';
            const resp = await window.utils.fetchWithAuth(
                `${backendUrl}/api/journal-analysis/counterparty`,
                {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        balance_path: paths.balance,
                        journal_path: paths.journal,
                        company: '',
                        period: '',
                    }),
                },
            );
            if (!resp.ok) throw new Error(window.utils.friendlyHttpError(resp.status));
            const result = await resp.json();
            console.log('[JournalMerge] counterparty result:', result);
            progress.stop(!!result.success);

            if (result.success) {
                if (badge) { badge.textContent = '已完成'; badge.className = 'jm-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium bg-green-500/20 text-green-300 border border-green-500/30 oc-badge-green'; }
                this._showCounterpartyResult(result);
                // ⭐ 持久化结果 metadata（供历史恢复重建下载卡片）
                window.ChatMessages?.addMessage?.('对方科目分析完成', 'system', {
                    type: 'counterparty_result',
                    output_files: result.output_files || {},
                    summary: result.summary || {},
                    processing_time: result.processing_time,
                });
                if (!this._isDemoMode) HistoryCardRegistry.bindAndSave(result, 'counterparty');
                this._isDemoMode = false;
            } else {
                if (badge) { badge.textContent = '失败'; badge.className = 'jm-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium bg-red-500/20 text-red-300 border border-red-500/30 oc-badge-red'; }
                window.ChatMessages?.addMessage?.(`⚠️ 分析失败: ${result.error || '未知错误'}`, 'assistant');
            }
        } catch (e) {
            console.error('[JournalMerge] submitCounterparty 失败:', e);
            progress.stop(false);
            if (badge) { badge.textContent = '失败'; badge.className = 'jm-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium bg-red-500/20 text-red-300 border border-red-500/30 oc-badge-red'; }
            window.ChatMessages?.addMessage?.(`⚠️ 操作失败: ${e.message}`, 'assistant');
        } finally {
            dz?.reset();
        }
    },

    async submitExpenseMatrix(btn) {
        console.log('[JournalMerge] submitExpenseMatrix start');
        const dz = this._emDropzone;
        if (!dz || !dz.getAllReady()) { console.warn('[JournalMerge] submitExpenseMatrix: 未就绪'); return; }
        const card = btn.closest('.jm-upload-card');
        const badge = card?.querySelector('.jm-status-badge');
        if (badge) { badge.textContent = '分析中'; badge.className = 'jm-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium bg-sky-500/20 text-sky-300 border border-sky-500/30 oc-badge-sky animate-pulse'; }

        const progress = this._startAnalysisProgress(card, {
            areaSelector: '.jm-em-submit-area',
            steps: [
                '📤 上传余额表与序时账/明细账...',
                '📊 清洗并匹配科目...',
                '🔗 构建分析口径...',
                '📊 21 大类 × 12 月 SUMIFS 矩阵...',
                '📄 输出分析报告...',
            ],
            estSecs: 12,
            hintLabel: '分析',
        });

        try {
            const paths = await dz.uploadAll();
            console.log('[JournalMerge] expense_matrix paths:', paths);
            const backendUrl = window.ChatInput?.backendUrl || '';
            const resp = await window.utils.fetchWithAuth(
                `${backendUrl}/api/journal-analysis/expense-matrix`,
                {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        balance_path: paths.balance,
                        journal_path: paths.journal,
                        company: '',
                        period: '',
                    }),
                },
            );
            if (!resp.ok) throw new Error(window.utils.friendlyHttpError(resp.status));
            const result = await resp.json();
            console.log('[JournalMerge] expense_matrix result:', result);
            progress.stop(!!result.success);

            if (result.success) {
                if (badge) { badge.textContent = '已完成'; badge.className = 'jm-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium bg-green-500/20 text-green-300 border border-green-500/30 oc-badge-green'; }
                this._showExpenseMatrixResult(result);
                window.ChatMessages?.addMessage?.('损益费用矩阵完成', 'system', {
                    type: 'expense_matrix_result',
                    output_files: result.output_files || {},
                    summary: result.summary || {},
                    processing_time: result.processing_time,
                });
                if (!this._isDemoMode) HistoryCardRegistry.bindAndSave(result, 'expense_matrix');
                this._isDemoMode = false;
            } else {
                if (badge) { badge.textContent = '失败'; badge.className = 'jm-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium bg-red-500/20 text-red-300 border border-red-500/30 oc-badge-red'; }
                window.ChatMessages?.addMessage?.(`⚠️ 分析失败: ${result.error || '未知错误'}`, 'assistant');
            }
        } catch (e) {
            console.error('[JournalMerge] submitExpenseMatrix 失败:', e);
            progress.stop(false);
            if (badge) { badge.textContent = '失败'; badge.className = 'jm-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium bg-red-500/20 text-red-300 border border-red-500/30 oc-badge-red'; }
            window.ChatMessages?.addMessage?.(`⚠️ 操作失败: ${e.message}`, 'assistant');
        } finally {
            dz?.reset();
        }
    },

    /**
     * Tab 2/3 专用进度条（复刻 _startProgress 样式）。
     * 使进度面板代替“开始分析”按钮。
     */
    _startAnalysisProgress(card, opts) {
        console.log('[JournalMerge] _startAnalysisProgress', opts.areaSelector);
        const area = card?.querySelector(opts.areaSelector);
        if (!area) { console.warn('[JournalMerge] _startAnalysisProgress: area 未找到', opts.areaSelector); return { stop: () => { } }; }
        const steps = opts.steps || ['分析中...'];
        const estSecs = opts.estSecs || 10;
        const hintLabel = opts.hintLabel || '分析';

        area.innerHTML = `
        <div class="jm-an-progress w-full space-y-2 py-0.5">
            <div class="flex items-center justify-between text-xs mb-1">
                <span class="jm-an-step text-gray-400">${steps[0]}</span>
                <span class="jm-an-pct text-sky-400 font-mono tabular-nums">0%&nbsp;&nbsp;0.0s</span>
            </div>
            <div class="w-full rounded-full h-2 overflow-hidden" style="background:rgba(255,255,255,0.1)">
                <div class="jm-an-bar h-full rounded-full"
                     style="width:0%;background:linear-gradient(90deg,#0ea5e9,#3b82f6);transition:width 0.4s ease"></div>
            </div>
            <div class="jm-an-hint text-xs text-gray-500 text-center tracking-wide">⏱ ${hintLabel}约 ${estSecs} 秒，请稍候</div>
        </div>`;

        const bar = area.querySelector('.jm-an-bar');
        const pctEl = area.querySelector('.jm-an-pct');
        const stepEl = area.querySelector('.jm-an-step');
        const hintEl = area.querySelector('.jm-an-hint');

        let val = 0, stepIdx = 0;
        const TARGET = 88, TICK = 200;
        const INC = (TARGET / (estSecs * 1000)) * TICK;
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
                if (stepEl) stepEl.textContent = success ? '✅ 分析完成！' : '❌ 分析失败';
                if (hintEl) hintEl.textContent = '';
            },
        };
    },

    /** 对方科目分析 - 结果卡片（紧凑风格，与 Tab1 _showResultCard 一致） */
    _showCounterpartyResult(result) {
        console.log('[JournalMerge] _showCounterpartyResult');
        const s = result.summary || {};
        const matrixCount = s.matrix_count || 0;
        const detailRows = s.detail_rows || 0;
        const timeStr = this._fmtElapsed(result.processing_time);
        const subParts = [
            `生成矩阵 ${matrixCount} 个`,
            `${(detailRows).toLocaleString()} 行明细`,
        ];
        if (timeStr) subParts.push(`耗时 ${timeStr}`);
        this._renderAnalysisResultCard(result, {
            title: '🔍 对方科目分析完成！',
            iconBg: 'bg-sky-500',
            iconShadow: 'shadow-sky-500/30',
            dotColor: 'bg-sky-400',
            subtitleText: subParts.join(' · '),
            fileMeta: { 'matrix': { label: '🔍 对方科目分析报告', iconColor: '#0ea5e9', btnColor: '#0284c7' } },
            zipName: '对方科目分析结果.zip',
            taskTypeFlag: 'ca',
        });
    },

    /** 损益费用矩阵 - 结果卡片（紧凑风格） */
    _showExpenseMatrixResult(result) {
        console.log('[JournalMerge] _showExpenseMatrixResult');
        const s = result.summary || {};
        const cats = s.categories_hit || [];
        const detailRows = s.detail_rows || 0;
        const timeStr = this._fmtElapsed(result.processing_time);
        const subParts = [
            `命中 ${cats.length} 大类`,
            `${(detailRows).toLocaleString()} 行明细`,
        ];
        if (timeStr) subParts.push(`耗时 ${timeStr}`);
        this._renderAnalysisResultCard(result, {
            title: '📊 损益费用矩阵完成！',
            iconBg: 'bg-blue-500',
            iconShadow: 'shadow-blue-500/30',
            dotColor: 'bg-blue-400',
            subtitleText: subParts.join(' · '),
            fileMeta: { 'matrix': { label: '📊 损益费用矩阵报告', iconColor: '#3b82f6', btnColor: '#2563eb' } },
            zipName: '费用矩阵分析结果.zip',
            taskTypeFlag: 'em',
        });
    },

    /** 历史恢复 — 对方科目分析结果卡片 */
    _showCounterpartyResultReadOnly(meta) {
        console.log('[JournalMerge] _showCounterpartyResultReadOnly');
        this._showCounterpartyResult({
            success: true,
            output_files: meta.output_files || {},
            summary: meta.summary || {},
            processing_time: meta.processing_time,  // 保留 undefined/0，由 _fmtElapsed 处理
        });
    },

    /** 历史恢复 — 损益费用矩阵结果卡片 */
    _showExpenseMatrixResultReadOnly(meta) {
        console.log('[JournalMerge] _showExpenseMatrixResultReadOnly');
        this._showExpenseMatrixResult({
            success: true,
            output_files: meta.output_files || {},
            summary: meta.summary || {},
            processing_time: meta.processing_time,
        });
    },

    // ──────────────────────────────────────
    // ④ 损益跨期分析 (Tab 4)
    // ──────────────────────────────────────
    async submitCrossPeriod(btn) {
        console.log('[JournalMerge] submitCrossPeriod start');
        const dz = this._cpDropzone;
        if (!dz || !dz.getAllReady()) { console.warn('[JournalMerge] submitCrossPeriod: 未就绪'); return; }
        const card = btn.closest('.jm-upload-card');
        const badge = card?.querySelector('.jm-status-badge');
        if (badge) { badge.textContent = '分析中'; badge.className = 'jm-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium bg-sky-500/20 text-sky-300 border border-sky-500/30 oc-badge-sky animate-pulse'; }

        const progress = this._startAnalysisProgress(card, {
            areaSelector: '.jm-cp-submit-area',
            steps: [
                '📤 上传余额表与序时账/明细账...',
                '📊 清洗并匹配科目...',
                '🔗 构建分析口径...',
                '⏳ 摘要年份提取 + 跨期识别 + 置信度评分...',
                '📄 输出跨期分析报告...',
            ],
            estSecs: 12,
            hintLabel: '分析',
        });

        try {
            const paths = await dz.uploadAll();
            console.log('[JournalMerge] cross_period paths:', paths);
            const backendUrl = window.ChatInput?.backendUrl || '';
            const resp = await window.utils.fetchWithAuth(
                `${backendUrl}/api/journal-analysis/cross-period`,
                {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        balance_path: paths.balance,
                        journal_path: paths.journal,
                        company: '',
                        period: '',
                        min_confidence: 0.50,
                    }),
                },
            );
            if (!resp.ok) throw new Error(window.utils.friendlyHttpError(resp.status));
            const result = await resp.json();
            console.log('[JournalMerge] cross_period result:', result);
            progress.stop(!!result.success);

            if (result.success) {
                if (badge) { badge.textContent = '已完成'; badge.className = 'jm-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium bg-green-500/20 text-green-300 border border-green-500/30 oc-badge-green'; }
                this._showCrossPeriodResult(result);
                window.ChatMessages?.addMessage?.('损益跨期分析完成', 'system', {
                    type: 'cross_period_result',
                    output_files: result.output_files || {},
                    summary: result.summary || {},
                    processing_time: result.processing_time,
                });
                if (!this._isDemoMode) HistoryCardRegistry.bindAndSave(result, 'cross_period');
                this._isDemoMode = false;
            } else {
                if (badge) { badge.textContent = '失败'; badge.className = 'jm-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium bg-red-500/20 text-red-300 border border-red-500/30 oc-badge-red'; }
                window.ChatMessages?.addMessage?.(`⚠️ 分析失败: ${result.error || '未知错误'}`, 'assistant');
            }
        } catch (e) {
            console.error('[JournalMerge] submitCrossPeriod 失败:', e);
            progress.stop(false);
            if (badge) { badge.textContent = '失败'; badge.className = 'jm-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium bg-red-500/20 text-red-300 border border-red-500/30 oc-badge-red'; }
            window.ChatMessages?.addMessage?.(`⚠️ 操作失败: ${e.message}`, 'assistant');
        } finally {
            dz?.reset();
        }
    },

    /** 损益跨期分析 - 结果卡片（紧凑风格） */
    _showCrossPeriodResult(result) {
        console.log('[JournalMerge] _showCrossPeriodResult');
        const s = result.summary || {};
        const voucherCount = s.voucher_count || 0;
        const detailRows = s.detail_rows || 0;
        const highCount = s.high_count || 0;
        const timeStr = this._fmtElapsed(result.processing_time);
        const subParts = [
            `识别 ${voucherCount} 张跨期凭证`,
            `${(detailRows).toLocaleString()} 行明细`,
            `高置信 ${highCount}`,
        ];
        if (timeStr) subParts.push(`耗时 ${timeStr}`);
        this._renderAnalysisResultCard(result, {
            title: '⏳ 损益跨期分析完成！',
            iconBg: 'bg-amber-500',
            iconShadow: 'shadow-amber-500/30',
            dotColor: 'bg-amber-400',
            subtitleText: subParts.join(' · '),
            fileMeta: { 'detail': { label: '⏳ 损益跨期分析报告', iconColor: '#f59e0b', btnColor: '#d97706' } },
            zipName: '损益跨期分析结果.zip',
            taskTypeFlag: 'cp',
        });
    },

    /** 历史恢复 — 损益跨期分析结果卡片 */
    _showCrossPeriodResultReadOnly(meta) {
        console.log('[JournalMerge] _showCrossPeriodResultReadOnly');
        this._showCrossPeriodResult({
            success: true,
            output_files: meta.output_files || {},
            summary: meta.summary || {},
            processing_time: meta.processing_time,
        });
    },

    // ──────────────────────────────────────
    // ⑤ 会计分录测试 (Tab 5)
    // ──────────────────────────────────────
    async submitEntryTest(btn) {
        console.log('[JournalMerge] submitEntryTest start');
        const dz = this._jtDropzone;
        if (!dz || !dz.getAllReady()) { console.warn('[JournalMerge] submitEntryTest: 未就绪'); return; }
        const card = btn.closest('.jm-upload-card');
        const badge = card?.querySelector('.jm-status-badge');
        if (badge) { badge.textContent = '测试中'; badge.className = 'jm-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium bg-sky-500/20 text-sky-300 border border-sky-500/30 oc-badge-sky animate-pulse'; }

        const progress = this._startAnalysisProgress(card, {
            areaSelector: '.jm-jt-submit-area',
            steps: [
                '📤 上传余额表与序时账/明细账...',
                '📊 清洗并匹配科目...',
                '🔗 构建 OC 序时账...',
                '🔍 Z15-X 关键词规则扫描异常凭证...',
                '📝 输出会计分录测试底稿...',
            ],
            estSecs: 15,
            hintLabel: '测试',
        });

        try {
            const paths = await dz.uploadAll();
            console.log('[JournalMerge] entry_test paths:', paths);
            const backendUrl = window.ChatInput?.backendUrl || '';
            const resp = await window.utils.fetchWithAuth(
                `${backendUrl}/api/journal-analysis/entry-test`,
                {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        balance_path: paths.balance,
                        journal_path: paths.journal,
                        company: '',
                        period: '',
                    }),
                },
            );
            if (!resp.ok) throw new Error(window.utils.friendlyHttpError(resp.status));
            const result = await resp.json();
            console.log('[JournalMerge] entry_test result:', result);
            progress.stop(!!result.success);

            if (result.success) {
                if (badge) { badge.textContent = '已完成'; badge.className = 'jm-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium bg-green-500/20 text-green-300 border border-green-500/30 oc-badge-green'; }
                this._showEntryTestResult(result);
                window.ChatMessages?.addMessage?.('会计分录测试完成', 'system', {
                    type: 'entry_test_result',
                    output_files: result.output_files || {},
                    summary: result.summary || {},
                    processing_time: result.processing_time,
                });
                if (!this._isDemoMode) HistoryCardRegistry.bindAndSave(result, 'journal_entry_test');
                this._isDemoMode = false;
            } else {
                if (badge) { badge.textContent = '失败'; badge.className = 'jm-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium bg-red-500/20 text-red-300 border border-red-500/30 oc-badge-red'; }
                window.ChatMessages?.addMessage?.(`⚠️ 测试失败: ${result.error || '未知错误'}`, 'assistant');
            }
        } catch (e) {
            console.error('[JournalMerge] submitEntryTest 失败:', e);
            progress.stop(false);
            if (badge) { badge.textContent = '失败'; badge.className = 'jm-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium bg-red-500/20 text-red-300 border border-red-500/30 oc-badge-red'; }
            window.ChatMessages?.addMessage?.(`⚠️ 操作失败: ${e.message}`, 'assistant');
        } finally {
            dz?.reset();
        }
    },

    /** 会计分录测试 - 结果卡片 */
    _showEntryTestResult(result) {
        console.log('[JournalMerge] _showEntryTestResult');
        const s = result.summary || {};
        const voucherCount = s.voucher_count || 0;
        const hitRows = s.hit_rows || 0;
        const timeStr = this._fmtElapsed(result.processing_time);
        const subParts = [
            `命中 ${voucherCount} 张凭证`,
            `${hitRows.toLocaleString()} 行异常分录`,
        ];
        if (timeStr) subParts.push(`耗时 ${timeStr}`);
        this._renderAnalysisResultCard(result, {
            title: '📝 会计分录测试完成！',
            iconBg: 'bg-violet-500',
            iconShadow: 'shadow-violet-500/30',
            dotColor: 'bg-violet-400',
            subtitleText: subParts.join(' · '),
            fileMeta: { 'workbook': { label: '📝 会计分录测试底稿', iconColor: '#8b5cf6', btnColor: '#7c3aed' } },
            zipName: '会计分录测试结果.zip',
            taskTypeFlag: 'jt',
        });
    },

    /** 历史恢复 — 会计分录测试结果卡片 */
    _showEntryTestResultReadOnly(meta) {
        console.log('[JournalMerge] _showEntryTestResultReadOnly');
        this._showEntryTestResult({
            success: true,
            output_files: meta.output_files || {},
            summary: meta.summary || {},
            processing_time: meta.processing_time,
        });
    },

    /**
     * 耗时格式化（统一保护）：
     *   - undefined / null / 0 / NaN → ''（不显示，避免历史恢复时误导的 0s）
     *   - <60s   → 'X.XXs'
     *   - >=60s  → 'M:SS'
     */
    _fmtElapsed(t) {
        if (t === undefined || t === null) return '';
        const n = Number(t);
        if (!Number.isFinite(n) || n <= 0) return '';
        if (n >= 60) return `${Math.floor(n / 60)}:${String(Math.round(n % 60)).padStart(2, '0')}`;
        return `${n.toFixed(2)}s`;
    },

    /** 统一渲染分析类结果卡（与 _showResultCard 同一风格） */
    _renderAnalysisResultCard(result, cfg) {
        const backendUrl = window.ChatInput?.backendUrl || '';
        const token = window.utils?.getToken?.();
        const authSuffix = token ? `&token=${token}` : '';

        const outputEntries = Object.entries(result.output_files || {});
        const filePaths = outputEntries.map(([, p]) => p);
        const dlKey = `jm${cfg.taskTypeFlag}_` + Date.now();
        JournalMergeModule._pendingDownloadPaths[dlKey] = filePaths;
        JournalMergeModule._pendingDownloadZipName[dlKey] = cfg.zipName;

        const fileCardsHtml = outputEntries.map(([key, filePath]) => {
            const meta = cfg.fileMeta[key] || { label: key, iconColor: '#3b82f6', btnColor: '#2563eb' };
            const filename = filePath.split(/[/\\]/).pop();
            const downloadUrl = `${backendUrl}/api/journal-merge/download?path=${encodeURIComponent(filePath)}${authSuffix}`;
            return ChatUI.downloadFileCard({ url: downloadUrl, filename: this._esc(filename), label: meta.label, iconColor: meta.iconColor, btnColor: meta.btnColor });
        }).join('') || '<p class="text-sm text-gray-500 text-center py-2">无输出文件</p>';

        window.ChatMessages?.addBotCard?.(`
        <div class="flex-1 max-w-4xl bg-gradient-to-b from-gray-800/50 to-gray-900/50 rounded-2xl rounded-tl-sm p-6 border border-white/10">
            <div class="text-center mb-5">
                <div class="w-16 h-16 mx-auto ${cfg.iconBg} rounded-full flex items-center justify-center mb-4 shadow-lg ${cfg.iconShadow}">
                    <svg class="w-8 h-8 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="3" d="M5 13l4 4L19 7"></path></svg>
                </div>
                <h3 class="text-xl font-bold mb-2">${cfg.title}</h3>
                <p class="text-sm text-gray-400 flex items-center justify-center gap-2">
                    <span class="inline-block w-2 h-2 ${cfg.dotColor || 'bg-emerald-500'} rounded-full"></span>
                    ${cfg.subtitleText || ''}
                </p>
            </div>
            <div class="flex flex-col gap-3 mb-4">${fileCardsHtml}</div>
            <div class="grid grid-cols-2 gap-3 mt-5 max-w-lg mx-auto">
                <button onclick="JournalMergeModule._downloadAll('${dlKey}')"
                   class="flex items-center justify-center gap-2 px-4 py-3 bg-emerald-600 hover:bg-emerald-500 rounded-xl text-sm font-medium text-white transition-all shadow-lg shadow-emerald-600/20" style="border:none;cursor:pointer">
                    <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"></path></svg>
                    📦 下载全部
                </button>
                <button onclick="ChatInput.resetChat()" class="flex items-center justify-center px-4 py-3 bg-white/5 hover:bg-white/10 rounded-xl border border-white/10 text-sm text-gray-400 transition-all" style="border:1px solid rgba(255,255,255,0.1);cursor:pointer">
                    + 处理新文件
                </button>
            </div>
            <div class="text-xs text-gray-500 text-center mt-4 flex items-center justify-center gap-1.5">
                <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" stroke-width="1.5"><path stroke-linecap="round" stroke-linejoin="round" d="M12 6v6h4.5m4.5 0a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                下载有效期至 ${(() => { const d = new Date(); d.setDate(d.getDate() + 30); return d.toLocaleDateString('zh-CN', { year: 'numeric', month: 'long', day: 'numeric' }); })()}
            </div>
        </div>`);
    },
};

window.JournalMergeModule = JournalMergeModule;
