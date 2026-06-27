/**
 * OpenCPAi 文件暂存区模块
 * file-staging.js
 * ================================
 * 职责：
 *   1. 多次拖入/手动选择文件的累积暂存（同名去重）
 *   2. 暂存区 UI 渲染（文件列表 + 拖拽追加 + 确认/取消）
 *   3. 确认上传：注入 $fileInput → 触发 handleFileSelect
 *   4. _buildClassifiedFiles(): 已上传文件按类型分类
 * 
 * 依赖（通过 init 注入）：
 *   - $fileInput: HTMLInputElement — 主文件上传控件
 *   - acceptTypes: string — 可接受的文件类型
 * ================================
 */

const FileStaging = {
    // ========== 状态 ==========
    _files: [],
    _active: false,
    _$fileInput: null,
    _acceptTypes: '.xlsx,.xls,.xlsm,.csv,.zip,.rar,.7z,.pdf',
    _collapsed: false,

    // 文件限制（可按订阅等级动态调整 — setLimits() / applySubscriptionLimits()）
    _limits: {
        maxFileCount: 20,        // 单次最多文件数
        maxFileSizeMB: 200,      // 单文件最大 MB（旗舰版默认）
        maxTotalSizeMB: 200,     // 总大小最大 MB
    },

    // 订阅等级限制预设 (V8)
    _SUBSCRIPTION_TIERS: {
        FREE: { maxFileCount: 5, maxFileSizeMB: 10, maxTotalSizeMB: 10 },
        BASIC: { maxFileCount: 10, maxFileSizeMB: 50, maxTotalSizeMB: 50 },
        PRO: { maxFileCount: 20, maxFileSizeMB: 100, maxTotalSizeMB: 100 },
        PREMIUM: { maxFileCount: 30, maxFileSizeMB: 300, maxTotalSizeMB: 300 },
        TEAM: { maxFileCount: 50, maxFileSizeMB: 500, maxTotalSizeMB: 500 },
    },
    _ALLOWED_EXT: new Set(['xlsx', 'xls', 'xlsm', 'csv', 'zip', 'rar', '7z', 'pdf']),
    _BLOCKED_EXT: new Set([
        'jpg', 'jpeg', 'png', 'gif', 'bmp', 'webp', 'svg', 'ico', 'tiff', 'tif',
        'exe', 'bat', 'sh', 'cmd', 'ps1', 'msi', 'dll', 'com', 'scr',
        'mp3', 'mp4', 'avi', 'mov', 'wmv', 'mkv', 'wav', 'ogg',
    ]),
    _currentTier: 'PREMIUM',  // 当前订阅等级
    _TIER_LABELS: { FREE: '免费版', BASIC: '普通版', PRO: '专业版', PREMIUM: '尊享版', TEAM: '旗舰版' },
    _TIER_ORDER: ['FREE', 'BASIC', 'PRO', 'PREMIUM', 'TEAM'],

    /**
     * 初始化暂存区（由 ChatInput.init 调用）
     * @param {object} options
     * @param {HTMLInputElement} options.$fileInput - 主文件上传控件
     * @param {string} [options.acceptTypes] - 可接受的文件类型
     */
    init(options = {}) {
        if (options.$fileInput) this._$fileInput = options.$fileInput;
        if (options.acceptTypes) this._acceptTypes = options.acceptTypes;
        console.log('[FileStaging] 初始化完成');
    },

    /** 动态调整限制（按订阅等级） */
    setLimits({ maxFileCount, maxFileSizeMB, maxTotalSizeMB } = {}) {
        if (maxFileCount) this._limits.maxFileCount = maxFileCount;
        if (maxFileSizeMB) this._limits.maxFileSizeMB = maxFileSizeMB;
        if (maxTotalSizeMB) this._limits.maxTotalSizeMB = maxTotalSizeMB;
        console.log('[FileStaging] 限制已更新:', this._limits);
    },

    /**
     * 按订阅等级自动设置限制
     * @param {'FREE'|'BASIC'|'PRO'|'PREMIUM'|'TEAM'} tier
     */
    applySubscriptionLimits(tier) {
        const preset = this._SUBSCRIPTION_TIERS[tier];
        if (!preset) { console.warn('[FileStaging] 未知订阅等级:', tier); return; }
        Object.assign(this._limits, preset);
        this._currentTier = tier;
        console.log(`[FileStaging] 订阅等级 ${tier} → 限制:`, this._limits);
    },

    // ========== 暂存区操作 ==========

    /**
     * 将文件追加到暂存区（支持多次拖入/选择，同名去重）
     * @param {File[]} newFiles
     */
    addFiles(newFiles) {
        if (!newFiles || newFiles.length === 0) return;

        // ⭐ 安全过滤：类型/大小/数量
        const { accepted, rejected } = this._validateAndFilter(newFiles);
        if (rejected.length > 0) this._showRejectedToast(rejected);
        if (accepted.length === 0) return;

        const existNames = new Set(this._files.map(f => f.name));
        let addedCount = 0;
        for (const f of accepted) {
            if (existNames.has(f.name)) {
                const idx = this._files.findIndex(x => x.name === f.name);
                if (idx >= 0) this._files[idx] = f;
            } else {
                this._files.push(f);
                existNames.add(f.name);
                addedCount++;
            }
        }

        this._active = true;
        this._collapsed = false;
        this.renderUI();
        console.log(`[FileStaging] 暂存区: +${accepted.length} 文件 (去重后共 ${this._files.length} 个)`);
    },

    /**
     * 从拖拽事件添加文件（⭐ 支持文件夹递归、混合拖入）
     * @param {DataTransfer} dataTransfer
     */
    async addFromDrop(dataTransfer) {
        const files = await this._extractFilesFromDrop(dataTransfer);
        if (!files || files.length === 0) {
            // 从压缩包查看器 (7-Zip/WinRAR) 直接拖入时浏览器可能拿不到文件
            if (window.ChatMessages?.addMessage) {
                window.ChatMessages.addMessage(
                    '⚠️ 未检测到文件。如果是从压缩包中拖入的，请先解压到文件夹再拖入，或者直接上传整个压缩包（支持 .zip / .rar / .7z）。',
                    'assistant'
                );
            }
            return;
        }
        this.addFiles(files);
    },

    /** 递归提取拖拽中的所有文件（含文件夹内容） */
    async _extractFilesFromDrop(dataTransfer) {
        const items = dataTransfer?.items;
        if (!items || items.length === 0) return Array.from(dataTransfer?.files || []);

        // 尝试 webkitGetAsEntry（支持文件夹递归）
        const promises = [];
        let hasEntry = false;
        for (const item of items) {
            const entry = item.webkitGetAsEntry?.();
            if (entry) {
                hasEntry = true;
                promises.push(this._readEntry(entry));
            } else if (item.kind === 'file') {
                const f = item.getAsFile();
                if (f) promises.push(Promise.resolve([f]));
            }
        }
        const results = (await Promise.all(promises)).flat().filter(Boolean);

        // ⭐ 若 entry 方式读取为空但 dataTransfer.files 有内容，回退到 files
        //   （压缩包虚拟文件夹拖出的文件 entry.file() 会静默失败）
        if (results.length === 0 && dataTransfer.files?.length > 0) {
            console.log('[FileStaging] webkitGetAsEntry 失败，回退到 dataTransfer.files');
            return Array.from(dataTransfer.files);
        }
        return results;
    },

    /** 递归读取 FileSystemEntry（文件或目录） */
    async _readEntry(entry) {
        if (entry.isFile) {
            return new Promise(resolve => entry.file(f => resolve([f]), () => resolve([])));
        }
        if (entry.isDirectory) {
            const reader = entry.createReader();
            const entries = await new Promise(resolve => {
                const all = [];
                const read = () => reader.readEntries(batch => {
                    if (batch.length === 0) resolve(all);
                    else { all.push(...batch); read(); }
                }, () => resolve(all));
                read();
            });
            return (await Promise.all(entries.map(e => this._readEntry(e)))).flat();
        }
        return [];
    },

    /**
     * 从暂存区移除指定索引的文件
     * @param {number} index
     */
    removeFile(index) {
        if (index >= 0 && index < this._files.length) {
            const removed = this._files[index];
            this._files.splice(index, 1);
            console.log(`[FileStaging] 移除文件: ${removed?.name} (剩余 ${this._files.length})`);
            if (this._files.length === 0) {
                this.clear();
            } else {
                this.renderUI();
            }
        }
    },

    /**
     * 清空暂存区并移除对话流内的卡片
     */
    clear() {
        this._files = [];
        this._active = false;
        // 移除对话流内的 staging 卡片（整个 message-wrapper）
        const card = document.getElementById('staging-card');
        if (card) {
            const wrapper = card.closest('.message-wrapper');
            if (wrapper) wrapper.remove();
            else card.remove();
        }
        console.log('[FileStaging] 暂存区已清空');
    },

    /**
     * 确认上传：把暂存区文件注入 $fileInput → 走正常 handleFileSelect
     */
    confirmUpload() {
        if (this._files.length === 0) return;
        console.log(`[FileStaging] 确认上传 ${this._files.length} 个文件`);

        const files = this._files;
        this._files = [];
        this._active = false;

        // 移除对话流内的 staging 卡片
        const card = document.getElementById('staging-card');
        if (card) {
            const wrapper = card.closest('.message-wrapper');
            if (wrapper) wrapper.remove();
            else card.remove();
        }

        const $input = this._$fileInput || window.ChatInput?.$fileInput;
        if ($input) {
            const dt = new DataTransfer();
            for (const f of files) dt.items.add(f);
            $input.files = dt.files;
            $input.dispatchEvent(new Event('change', { bubbles: true }));
        }
    },

    /**
     * "继续添加" → 打开文件选择器（选完后追加到暂存区）
     */
    addMore() {
        console.log('[FileStaging] 打开文件选择器追加文件');
        const tempInput = document.createElement('input');
        tempInput.type = 'file';
        tempInput.multiple = true;
        tempInput.accept = this._acceptTypes;
        tempInput.addEventListener('change', () => {
            if (tempInput.files?.length > 0) {
                this.addFiles(Array.from(tempInput.files));
            }
        });
        tempInput.click();
    },

    // ========== UI 渲染 ==========

    /**
     * 渲染/更新暂存区 UI — 对话流内嵌卡片
     * 首次：通过 ChatMessages.addBotCard 注入对话流
     * 后续：直接更新已有卡片的 innerHTML
     */
    renderUI() {
        // ⭐ 确保对话区可见（用户可能从欢迎页拖入）
        if (window.ChatInput?.showChatMode) {
            window.ChatInput.showChatMode();
        }

        const files = this._files;
        const totalMB = files.reduce((s, f) => s + f.size, 0) / 1024 / 1024;
        const maxCount = this._limits.maxFileCount;
        const pct = Math.min(files.length / maxCount, 1);
        const capacityColor = pct >= 0.9 ? 'text-red-400' : pct >= 0.7 ? 'text-amber-400' : 'text-gray-500';
        const barColor = pct >= 0.9 ? '#ef4444' : pct >= 0.7 ? '#f59e0b' : '#6366f1';

        const extBadge = (name) => {
            const ext = (name.split('.').pop() || '').toLowerCase().slice(0, 4);
            const colorMap = {
                pdf: 'bg-red-900/40 text-red-300', xlsx: 'bg-green-900/40 text-green-300',
                xls: 'bg-green-900/40 text-green-300', xlsm: 'bg-green-900/40 text-green-300',
                zip: 'bg-violet-900/40 text-violet-300', rar: 'bg-violet-900/40 text-violet-300',
                csv: 'bg-yellow-900/40 text-yellow-300',
            };
            const cls = colorMap[ext] || 'bg-zinc-700/40 text-zinc-400';
            return `<span class="inline-block px-1.5 py-0.5 rounded text-[10px] font-bold uppercase ${cls}">${ext || '?'}</span>`;
        };

        const fileRows = files.map((f, i) => {
            const sizeMB = (f.size / 1024 / 1024).toFixed(1);
            const shortName = f.name.length > 40 ? f.name.substring(0, 37) + '…' : f.name;
            return `<div class="flex items-center gap-2.5 px-4 py-2.5 hover:bg-white/[0.03] transition-colors" style="border-bottom:1px solid rgba(255,255,255,0.04)">
                ${extBadge(f.name)}
                <span class="flex-1 text-sm text-gray-200 truncate">${shortName}</span>
                <span class="text-xs text-gray-400 tabular-nums flex-shrink-0">${sizeMB}MB</span>
                <button onclick="FileStaging.removeFile(${i})" class="w-5 h-5 flex items-center justify-center rounded hover:bg-red-900/30 text-gray-600 hover:text-red-400 transition-colors flex-shrink-0" title="移除">
                    <svg class="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M6 18L18 6M6 6l12 12"/></svg>
                </button>
            </div>`;
        }).join('');

        const cardInnerHtml = `
            <div class="flex items-center gap-2.5 px-4 py-3 cursor-pointer select-none" style="border-bottom:1px solid rgba(255,255,255,0.06)" onclick="FileStaging._toggleCollapse()">
                <span class="text-base">📂</span>
                <span class="text-sm font-semibold text-white flex-1">待上传文件</span>
                <span class="text-xs tabular-nums ${capacityColor}">${files.length}/${maxCount} · ${totalMB.toFixed(1)} MB</span>
                <svg class="w-3 h-3 text-gray-600 transition-transform ${this._collapsed ? '' : 'rotate-180'}" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7"/></svg>
            </div>
            <div style="height:2px;background:rgba(255,255,255,0.04);overflow:hidden">
                <div style="height:100%;width:${(pct * 100).toFixed(0)}%;background:${barColor};transition:width 0.3s"></div>
            </div>
            <div id="staging-file-list" class="${this._collapsed ? 'hidden' : ''}" style="max-height:180px;overflow-y:auto">
                ${fileRows}
            </div>
            <div id="staging-drop-hint" class="hidden px-4 py-2 text-center text-xs text-violet-400 bg-violet-500/10" style="border-top:1px solid rgba(139,92,246,0.2)">
                📥 松开即可添加文件
            </div>
            <div class="flex items-center gap-2 px-4 py-3" style="border-top:1px solid rgba(255,255,255,0.06)">
                <button onclick="FileStaging.addMore()" class="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs text-gray-400 hover:text-white transition-all">
                    <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 4v16m8-8H4"/></svg>
                    继续添加
                </button>
                <span class="text-xs text-gray-500 select-none">或拖入此卡片</span>
                <div class="flex-1"></div>
                <button onclick="FileStaging.clear()" class="px-3 py-1.5 rounded-lg text-xs text-gray-500 hover:text-gray-300 hover:bg-white/5 transition-all">
                    取消
                </button>
                <button onclick="FileStaging.confirmUpload()" class="flex items-center gap-1.5 px-5 py-2 rounded-lg bg-violet-600 hover:bg-violet-500 text-sm text-white font-medium transition-all shadow-lg shadow-violet-600/20">
                    <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7"/></svg>
                    确认上传 (${files.length})
                </button>
            </div>
        `;

        const existingCard = document.getElementById('staging-card');
        if (existingCard) {
            // 更新已有卡片
            existingCard.innerHTML = cardInnerHtml;
        } else {
            // 首次：注入对话流
            const cardHtml = `<div id="staging-card" class="w-full max-w-lg overflow-hidden" style="background:rgba(24,24,32,0.97);border:1px solid rgba(255,255,255,0.1);border-radius:12px">${cardInnerHtml}</div>`;
            if (window.ChatMessages?.addBotCard) {
                window.ChatMessages.addBotCard(cardHtml);
            } else {
                // 降级：直接插入消息容器
                const $c = document.getElementById('messages-container');
                if ($c) $c.insertAdjacentHTML('beforeend', `<div class="message-wrapper flex gap-3">${cardHtml}</div>`);
            }
        }

        this._bindDragDrop();

        // 滚动到底部
        const $container = document.getElementById('messages-container');
        if ($container) $container.scrollTo({ top: $container.scrollHeight, behavior: 'smooth' });

        console.log(`[FileStaging] 对话流卡片已渲染: ${files.length} 个文件`);
    },

    /**
     * 为暂存区绑定拖拽事件（拖入追加文件）
     */
    _bindDragDrop() {
        const area = document.getElementById('staging-card');
        const hint = document.getElementById('staging-drop-hint');
        if (!area) return;

        if (area._dragBound) return;
        area._dragBound = true;

        let dragCounter = 0;

        area.addEventListener('dragenter', (e) => {
            e.preventDefault();
            dragCounter++;
            if (dragCounter === 1) {
                area.style.borderColor = 'rgba(139, 92, 246, 0.6)';
                area.style.background = 'rgba(139, 92, 246, 0.06)';
                if (hint) hint.classList.remove('hidden');
            }
        });
        area.addEventListener('dragover', (e) => {
            e.preventDefault();
            e.dataTransfer.dropEffect = 'copy';
        });
        area.addEventListener('dragleave', (e) => {
            e.preventDefault();
            dragCounter--;
            if (dragCounter <= 0) {
                dragCounter = 0;
                area.style.borderColor = '';
                area.style.background = '';
                if (hint) hint.classList.add('hidden');
            }
        });
        area.addEventListener('drop', (e) => {
            e.preventDefault();
            e.stopPropagation();
            dragCounter = 0;
            area.style.borderColor = '';
            area.style.background = '';
            if (hint) hint.classList.add('hidden');

            this.addFromDrop(e.dataTransfer);
        });
    },

    // ========== 文件校验 ==========

    /** 校验文件类型/大小/数量 */
    _validateAndFilter(files) {
        const { maxFileCount, maxFileSizeMB, maxTotalSizeMB } = this._limits;
        const currentCount = this._files.length;
        const currentSize = this._files.reduce((s, f) => s + f.size, 0);
        const accepted = [], rejected = [];
        for (const f of files) {
            const ext = (f.name.split('.').pop() || '').toLowerCase();
            if (this._BLOCKED_EXT.has(ext) || (ext && !this._ALLOWED_EXT.has(ext))) {
                const isImg = ['jpg', 'jpeg', 'png', 'gif', 'bmp', 'webp', 'svg', 'ico', 'tiff'].includes(ext);
                rejected.push({ name: f.name, reason: isImg ? '不支持图片文件' : `不支持 .${ext} 格式` });
                continue;
            }
            if (f.size === 0) { rejected.push({ name: f.name, reason: '空文件' }); continue; }
            if (f.size / 1048576 > maxFileSizeMB) {
                rejected.push({ name: f.name, reason: `超出单文件限制 (${maxFileSizeMB}MB)` });
                continue;
            }
            if (currentCount + accepted.length >= maxFileCount) {
                rejected.push({ name: f.name, reason: `超出数量限制 (最多${maxFileCount}个)` });
                continue;
            }
            const total = currentSize + accepted.reduce((s, a) => s + a.size, 0) + f.size;
            if (total / 1048576 > maxTotalSizeMB) {
                rejected.push({ name: f.name, reason: `总大小超出限制 (${maxTotalSizeMB}MB)` });
                continue;
            }
            accepted.push(f);
        }
        return { accepted, rejected };
    },

    /** 显示被拒绝文件的提示（限额相关拒绝 → 附带升级引导） */
    _showRejectedToast(rejected) {
        const grouped = {};
        rejected.forEach(r => { grouped[r.reason] = grouped[r.reason] || []; grouped[r.reason].push(r.name); });
        const lines = Object.entries(grouped).map(([reason, names]) =>
            `${reason}: ${names.length > 2 ? names.slice(0, 2).join('、') + ` 等${names.length}个` : names.join('、')}`
        );
        const msg = `⚠️ 以下文件已跳过\n${lines.join('\n')}`;
        if (window.ChatMessages?.addMessage) {
            window.ChatMessages.addMessage(msg, 'assistant');
        } else {
            console.warn('[FileStaging]', msg);
        }

        // ⭐ 限额相关拒绝 → 升级引导卡片
        const hasLimitReject = rejected.some(r =>
            r.reason.includes('限制') || r.reason.includes('超出')
        );
        if (hasLimitReject && this._currentTier !== 'TEAM') {
            this._showUpgradeCard();
        }
    },

    /** 获取下一个可升级的等级 */
    _getNextTier() {
        const idx = this._TIER_ORDER.indexOf(this._currentTier);
        if (idx < 0 || idx >= this._TIER_ORDER.length - 1) return null;
        return this._TIER_ORDER[idx + 1];
    },

    /** 显示升级引导卡片 */
    _showUpgradeCard() {
        const nextTier = this._getNextTier();
        if (!nextTier) return;
        const nextLabel = this._TIER_LABELS[nextTier];
        const nextLimits = this._SUBSCRIPTION_TIERS[nextTier];
        const currentLabel = this._TIER_LABELS[this._currentTier];

        // ⭐ 确保对话区可见
        if (window.ChatInput?.showChatMode) window.ChatInput.showChatMode();

        const cardHtml = `<div class="w-full max-w-lg p-4 rounded-xl border border-amber-500/20 space-y-3" style="background:linear-gradient(135deg,rgba(245,158,11,0.06),rgba(255,255,255,0.03))">
            <div class="flex items-center gap-2">
                <span class="text-lg">🔒</span>
                <span class="text-sm font-semibold text-amber-300">文件超出当前订阅限制</span>
            </div>
            <div class="text-xs text-gray-400 leading-relaxed">
                当前订阅：<span class="text-gray-200 font-medium">${currentLabel}</span>（单文件 ${this._limits.maxFileSizeMB}MB · 总计 ${this._limits.maxTotalSizeMB}MB · 最多 ${this._limits.maxFileCount} 个文件）<br>
                无法上传超出限制的文件，升级订阅以解锁更大容量。
            </div>
            <div class="flex items-center gap-3 pt-1">
                <button onclick="window.location.href='/pricing/'" class="flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm text-white font-medium transition-all shadow-lg shadow-violet-600/20" style="background:linear-gradient(135deg,#7c3aed,#4f46e5)">
                    ⬆️ 升级到${nextLabel}
                </button>
                <span class="text-xs text-gray-500">单文件 ${nextLimits.maxFileSizeMB}MB · 最多 ${nextLimits.maxFileCount} 个</span>
            </div>
        </div>`;

        if (window.ChatMessages?.addBotCard) {
            window.ChatMessages.addBotCard(cardHtml);
        } else if (window.ChatMessages?.addMessageHTML) {
            window.ChatMessages.addMessageHTML(cardHtml, 'assistant');
        }
    },

    /** 切换文件列表折叠/展开 */
    _toggleCollapse() {
        this._collapsed = !this._collapsed;
        this.renderUI();
    },

    // ========== 文件分类工具 ==========

    /**
     * 将已上传文件按类型分类
     * @param {Array<{name: string, category: string}>} uploadedFiles
     * @returns {object} classifiedFiles
     */
    buildClassifiedFiles(uploadedFiles) {
        const classified = {
            balance: null,
            journal: null,
            statement: [],
            prior_report: null,
            income_tax_annual: null,
            income_tax_quarterly: null,
            vat_return: null,
        };

        (uploadedFiles || []).forEach(f => {
            const cat = f.category;
            const name = f.name || f.filename || '未知文件';

            if (cat === 'balance') {
                classified.balance = name;
            } else if (cat === 'journal') {
                classified.journal = name;
            } else if (['financial', 'statement', 'balance_sheet', 'profit_statement', 'cash_flow', 'statement_bs', 'statement_is', 'statement_cf'].includes(cat)) {
                classified.statement.push(name);
            } else if (['audit_report', 'prior_report', 'audit'].includes(cat)) {
                classified.prior_report = name;
            } else if (cat === 'income_tax_annual') {
                classified.income_tax_annual = name;
            } else if (cat === 'income_tax_quarterly') {
                classified.income_tax_quarterly = name;
            } else if (cat === 'vat_return') {
                classified.vat_return = name;
            }
        });

        console.log(`[FileStaging] 文件分类: balance=${!!classified.balance}, journal=${!!classified.journal}, statement=${classified.statement.length}`);
        return classified;
    },

    // ========== 状态查询 ==========

    /** @returns {boolean} 暂存区是否有文件 */
    get isActive() { return this._active; },

    /** @returns {File[]} 暂存区文件列表（只读副本） */
    get files() { return [...this._files]; },

    /** @returns {number} 暂存区文件数量 */
    get count() { return this._files.length; },
};

// 全局挂载
window.FileStaging = FileStaging;
