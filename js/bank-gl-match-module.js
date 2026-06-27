/**
 * bank-gl-match-module.js — 大额银行流水双向测试 (Tab C, dev-only)
 *
 * 简单傻瓜式三步：① 上传所有文件 ② 设置阈值并执行 ③ 下载结果
 *
 *   - 用户拖入混合文件（银行对账单 + 序时账 或 明细账）
 *   - 大额阈值默认 100000，可调
 *   - 调用 /api/bank-gl-match/{upload,execute,download}
 *
 * ⚠️ 当前匹配引擎未实现，执行后会提示"引擎开发中"。
 *
 * 仅在 window.__DEV_FEATURES__ 包含 'bank_gl_match_large' 时启用。
 */

'use strict';

const BankGlMatchModule = {

    _pendingFiles: [],
    _uploadResult: null,
    _uploadState: 'idle',

    ACCEPT_EXTS: '.pdf,.xlsx,.xls,.csv,.ofd',
    ALL_EXTS: ['.pdf', '.xlsx', '.xls', '.csv', '.ofd'],

    showTaskCard(opts = {}) {
        console.log('[BankGlMatch] showTaskCard', opts);
        const { embedded = false, mount = null } = opts;
        if (!embedded) {
            const chatInput = window.ChatInput;
            const welcomeScreen = document.getElementById('welcome-screen');
            const isWelcomeVisible = welcomeScreen && !welcomeScreen.classList.contains('hidden');
            chatInput?.showChatMode?.();
            welcomeScreen?.classList.add('hidden');
            document.getElementById('messages-container')?.classList.remove('hidden');
            if (isWelcomeVisible) {
                window.ChatMessages?.addMessage?.('🔍 大额银行流水双向测试', 'user');
            }
        }

        const cardId = 'bgm-upload-' + Date.now();
        const outerStyle = embedded ? '' : 'width:600px;max-width:min(600px,92vw)';
        const outerCls = embedded
            ? 'bgm-upload-card space-y-4'
            : 'bgm-upload-card space-y-4 p-5 rounded-2xl border border-white/20 bg-gradient-to-br from-white/10 to-white/5 oc-upload-card';
        const headerHtml = embedded
            ? `<span class="bgm-status-badge" style="display:none">待上传</span>`
            : `
            <div class="flex items-center justify-between pb-3 border-b border-white/10">
                <div class="flex items-center gap-2">
                    <span class="text-xl">🔍</span>
                    <span class="font-semibold text-lg">大额银行流水双向测试</span>
                    <span class="px-2 py-0.5 rounded text-[10px] font-medium bg-amber-500/20 text-amber-300 border border-amber-500/30 oc-badge-amber">DEV</span>
                </div>
                <span class="bgm-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium bg-violet-500/20 text-violet-300 border border-violet-500/30 oc-badge-violet">待上传</span>
            </div>`;
        const cardHtml = `
        <div id="${cardId}" class="${outerCls}" style="${outerStyle}">
            ${headerHtml}

            <div class="text-sm leading-relaxed space-y-1">
                <p class="text-gray-300">📋 大额银行流水双向核查（≥阈值的发生额）：</p>
                <ul class="list-disc list-inside space-y-0.5 text-gray-400 mt-1 text-xs">
                    <li>方向一：明细账 → 银行流水</li>
                    <li>方向二：银行流水 → 明细账</li>
                    <li>自动扣除：银行间互转 / 内部往来 / 手续费 / 利息 / 结汇</li>
                </ul>
                <p class="text-amber-400/80 text-xs mt-2">⚠️ 上传银行对账单 + 序时账（或明细账）。不支持扫描件/图片。</p>
                <p class="text-rose-400/80 text-[11px]">⚙️ 引擎开发中，本次仅做文件入库与流程验证。</p>
            </div>

            <div>
                <div class="text-xs text-gray-400 mb-1.5">📂 全部文件</div>
                <div class="bgm-drop relative flex flex-col items-center justify-center gap-2 p-5 rounded-xl border-2 border-dashed border-white/20 hover:border-violet-400/40 transition-all cursor-pointer"
                     ondragover="event.preventDefault(); this.classList.add('border-violet-400/60','bg-violet-500/5')"
                     ondragleave="this.classList.remove('border-violet-400/60','bg-violet-500/5')"
                     ondrop="BankGlMatchModule._onDrop(event, this)"
                     onclick="this.querySelector('input[type=file]').click()">
                    <input type="file" multiple accept="${this.ACCEPT_EXTS}" class="hidden"
                           onchange="BankGlMatchModule._onSelect(event)">
                    <div class="w-9 h-9 rounded-full bg-violet-500/20 flex items-center justify-center">
                        <svg class="w-4 h-4 text-violet-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12"/></svg>
                    </div>
                    <span class="text-xs text-gray-400">拖拽全部文件到此处，或点击选择</span>
                    <span class="text-[11px] text-gray-600">PDF / Excel / CSV / OFD</span>
                </div>
                <div class="bgm-file-list hidden mt-2 space-y-1.5 max-h-40 overflow-y-auto"></div>
            </div>

            <!-- 公司名 + 阈值 + 审计基准日 -->
            <div class="grid grid-cols-3 gap-2">
                <input type="text" class="bgm-company-input px-3 py-2 rounded-lg bg-white/5 border border-white/10 text-sm text-white placeholder-gray-500 focus:border-violet-400/50 focus:outline-none"
                       placeholder="公司名称（选填）" />
                <input type="number" class="bgm-threshold-input px-3 py-2 rounded-lg bg-white/5 border border-white/10 text-sm text-white placeholder-gray-500 focus:border-violet-400/50 focus:outline-none"
                       placeholder="大额阈值" value="100000" min="0" step="10000" />
                <input type="date" class="bgm-date-input px-3 py-2 rounded-lg bg-white/5 border border-white/10 text-sm text-white focus:border-violet-400/50 focus:outline-none" />
            </div>

            <div class="oc-action-row">
                <div class="bgm-submit-area">
                    <button onclick="BankGlMatchModule.submit(this)" disabled
                        class="bgm-submit-btn w-full px-4 py-3 bg-gradient-to-r from-violet-600 to-purple-600 rounded-xl text-white font-semibold text-sm hover:opacity-90 transition-all flex items-center justify-center gap-2 shadow-lg shadow-violet-500/20 disabled:opacity-40 disabled:cursor-not-allowed"
                        style="border:none;cursor:pointer">
                        <span>📤</span><span>上传并执行</span>
                    </button>
                </div>
                <button type="button" onclick="BankGlMatchModule._startNewTask(this)" class="oc-new-task-btn">
                    <span>＋</span><span>开始新任务</span>
                </button>
            </div>
        </div>`;

        if (embedded && mount) {
            mount.innerHTML = cardHtml;
        } else {
            window.ChatMessages?.addMessageHTML?.(cardHtml, 'assistant');
        }
        setTimeout(() => {
            const card = document.getElementById(cardId);
            if (!card) return;
            const dateInput = card.querySelector('.bgm-date-input');
            if (dateInput && !dateInput.value) {
                const y = new Date().getFullYear() - 1;
                dateInput.value = `${y}-12-31`;
            }
        }, 50);
        return cardId;
    },

    /** 「开始新任务」: 清空已上传文件 + 重新渲染卡片，不回欢迎页 */
    _startNewTask(btn) {
        console.log('[BankGlMatch] _startNewTask');
        const card = btn?.closest('.bgm-upload-card');
        if (card) card.remove();
        this._pendingFiles = [];
        this._uploadedFilePaths = [];
        this._uploadState = 'idle';
        this.showTaskCard();
    },

    _validateExt(filename) {
        const lower = filename.toLowerCase();
        return this.ALL_EXTS.some(ext => lower.endsWith(ext));
    },

    async _onDrop(event, zone) {
        event.preventDefault();
        zone.classList.remove('border-violet-400/60', 'bg-violet-500/5');
        const files = window.DropZoneHelper
            ? await window.DropZoneHelper.extractFiles(event.dataTransfer)
            : Array.from(event.dataTransfer.files || []);
        this._addFiles(files);
    },

    _onSelect(event) {
        this._addFiles(Array.from(event.target.files || []));
    },

    _addFiles(files) {
        const valid = [];
        const rejected = [];
        for (const f of files) {
            if (this._validateExt(f.name)) valid.push(f);
            else rejected.push(f.name);
        }
        if (rejected.length > 0) {
            window.ChatMessages?.addMessage?.(
                `⚠️ 以下文件类型不支持，已忽略：${rejected.join('、')}`, 'assistant'
            );
        }
        this._pendingFiles.push(...valid);
        this._renderList();
        this._refreshSubmitBtn();
    },

    _renderList() {
        const card = document.querySelector('.bgm-upload-card');
        if (!card) return;
        const list = card.querySelector('.bgm-file-list');
        if (this._pendingFiles.length === 0) {
            list.classList.add('hidden');
            return;
        }
        list.classList.remove('hidden');
        list.innerHTML = this._pendingFiles.map((f, i) => `
            <div class="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-white/5 border border-white/10 text-xs">
                <span class="truncate text-gray-300 flex-1">📄 ${this._esc(f.name)}</span>
                <span class="text-gray-500 ml-2">${(f.size / 1024).toFixed(0)} KB</span>
                <button onclick="BankGlMatchModule._removeFile(${i})" class="ml-2 text-red-400 hover:text-red-300" style="background:none;border:none;cursor:pointer">✕</button>
            </div>
        `).join('');
    },

    _removeFile(idx) {
        this._pendingFiles.splice(idx, 1);
        this._renderList();
        this._refreshSubmitBtn();
    },

    _refreshSubmitBtn() {
        const card = document.querySelector('.bgm-upload-card');
        if (!card) return;
        const btn = card.querySelector('.bgm-submit-btn');
        if (!btn) return;
        btn.disabled = this._pendingFiles.length === 0 || this._uploadState === 'running';
    },

    _esc(s) {
        return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
    },

    async submit(btn) {
        const card = btn.closest('.bgm-upload-card');
        if (!card) return;
        if (this._pendingFiles.length === 0 || this._uploadState === 'running') return;

        this._uploadState = 'running';
        btn.disabled = true;

        const badge = card.querySelector('.bgm-status-badge');
        const setBadge = (text, color) => {
            if (!badge) return;
            badge.textContent = text;
            badge.className = `bgm-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium bg-${color}-500/20 text-${color}-300 border border-${color}-500/30 oc-badge-${color}`;
        };
        const backendUrl = window.ChatInput?.backendUrl || '';

        // Step 1: 上传
        setBadge('上传中', 'violet');
        btn.innerHTML = '<span>⏳</span><span>上传中...</span>';
        try {
            const fd = new FormData();
            for (const f of this._pendingFiles) fd.append('files', f);
            const upResp = await window.utils.fetchWithAuth(`${backendUrl}/api/bank-gl-match/upload`, {
                method: 'POST', body: fd,
            });
            if (!upResp.ok) {
                const err = await upResp.json().catch(() => ({}));
                throw new Error(err.detail || window.utils.friendlyHttpError(upResp.status, '上传'));
            }
            this._uploadResult = await upResp.json();
            const bf = this._uploadResult.bank_files || [];
            const jf = this._uploadResult.journal_files || [];
            const df = this._uploadResult.detail_ledger_files || [];
            if (bf.length === 0) throw new Error('未识别到银行对账单');
            if (jf.length === 0 && df.length === 0) throw new Error('未识别到序时账或明细账');
        } catch (e) {
            setBadge('失败', 'red');
            window.ChatMessages?.addMessage?.(`⚠️ 上传失败: ${e.message}`, 'assistant');
            this._uploadState = 'idle';
            this._pendingFiles = [];
            this._refreshSubmitBtn();
            btn.innerHTML = '<span>📤</span><span>上传并执行</span>';
            return;
        }

        // Step 2: 执行
        setBadge('执行中', 'violet');
        const company = card.querySelector('.bgm-company-input')?.value?.trim() || '';
        const auditDate = card.querySelector('.bgm-date-input')?.value || '';
        const threshold = parseFloat(card.querySelector('.bgm-threshold-input')?.value || '100000') || 100000;
        const totalMB = this._pendingFiles.reduce((s, f) => s + f.size, 0) / 1048576;
        const estSecs = Math.max(30, Math.min(600, Math.ceil(totalMB * 5 + 25)));
        const progress = this._startProgress(card, estSecs);

        try {
            const journalPath = (this._uploadResult.journal_files || [])[0]?.path || null;
            const detailPath = (this._uploadResult.detail_ledger_files || [])[0]?.path || null;
            const resp = await window.utils.fetchWithAuth(`${backendUrl}/api/bank-gl-match/execute`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    bank_files: this._uploadResult.bank_files.map(x => x.path),
                    journal_file: journalPath,
                    detail_ledger_file: detailPath,
                    company_name: company,
                    audit_date: auditDate,
                    large_amount_threshold: threshold,
                }),
            });

            if (resp.status === 429) {
                const q = await resp.json().catch(() => ({}));
                progress.stop(false);
                setBadge('配额不足', 'red');
                window.ChatMessages?.addMessage?.(`⚠️ ${q.message || '配额不足'}`, 'assistant');
                this._uploadState = 'idle';
                return;
            }
            if (!resp.ok) throw new Error(window.utils.friendlyHttpError(resp.status));
            const result = await resp.json();
            progress.stop(result.success);

            if (result.status === 'ENGINE_NOT_IMPLEMENTED') {
                setBadge('引擎开发中', 'amber');
                window.ChatMessages?.addMessage?.(
                    `⚙️ 文件已成功识别并入库，但匹配引擎尚在开发中（下一批交付）。\n  - 银行对账单: ${result.summary?.bank_files || 0} 份\n  - 序时账: ${result.summary?.has_journal ? '已上传' : '未上传'}\n  - 明细账: ${result.summary?.has_detail_ledger ? '已上传' : '未上传'}\n  - 大额阈值: ${result.summary?.large_amount_threshold || threshold}`,
                    'assistant'
                );
            } else if (result.success) {
                setBadge('已完成', 'green');
                this._showResultCard(result);
                if (window.HistoryCardRegistry?.bindAndSave) {
                    window.HistoryCardRegistry.bindAndSave(result, 'bank_gl_match_large');
                }
            } else {
                setBadge('失败', 'red');
                window.ChatMessages?.addMessage?.(`⚠️ 执行失败: ${result.error || '未知错误'}`, 'assistant');
            }
        } catch (e) {
            progress.stop(false);
            setBadge('失败', 'red');
            window.ChatMessages?.addMessage?.(`⚠️ 执行失败: ${e.message}`, 'assistant');
        } finally {
            this._pendingFiles = [];
            this._uploadResult = null;
            this._uploadState = 'idle';
        }
    },

    _startProgress(card, estSecs = 30) {
        const area = card.querySelector('.bgm-submit-area');
        if (!area) return { stop: () => { } };
        const _label = estSecs >= 60 ? `约 ${Math.floor(estSecs / 60)} 分${estSecs % 60 ? estSecs % 60 + '秒' : '钟'}` : `约 ${estSecs} 秒`;
        const steps = ['🏦 解析对账单...', '📒 解析序时账/明细账...', '💰 抽取大额发生额...', '🚫 排除扣除项...', '🔗 双向匹配...', '📝 输出审计底稿...'];

        area.innerHTML = `
        <div class="bgm-progress w-full space-y-2 py-0.5">
            <div class="flex items-center justify-between text-xs mb-1">
                <span class="bgm-progress-step text-gray-400">${steps[0]}</span>
                <span class="bgm-progress-pct text-violet-400 font-mono tabular-nums">0%&nbsp;&nbsp;0.0s</span>
            </div>
            <div class="w-full rounded-full h-2 overflow-hidden" style="background:rgba(255,255,255,0.1)">
                <div class="bgm-progress-bar h-full rounded-full" style="width:0%;background:linear-gradient(90deg,#8b5cf6,#a855f7);transition:width 0.4s ease"></div>
            </div>
            <div class="bgm-progress-hint text-xs text-gray-500 text-center tracking-wide">⏱ 预计${_label}</div>
        </div>`;
        const bar = area.querySelector('.bgm-progress-bar');
        const pctEl = area.querySelector('.bgm-progress-pct');
        const stepEl = area.querySelector('.bgm-progress-step');
        const hintEl = area.querySelector('.bgm-progress-hint');
        let val = 0, stepIdx = 0;
        const TARGET = 88, TICK = 250;
        const INC = (TARGET / (estSecs * 1000 / TICK));
        const startTs = Date.now();
        const timer = setInterval(() => {
            val = Math.min(val + INC + Math.random() * 0.3, TARGET);
            const elapsed = ((Date.now() - startTs) / 1000).toFixed(1);
            if (bar) bar.style.width = val.toFixed(1) + '%';
            if (pctEl) pctEl.textContent = Math.round(val) + '%\u00a0\u00a0' + elapsed + 's';
            if (hintEl && parseFloat(elapsed) > estSecs) hintEl.textContent = '⏳ 仍在处理...';
            const idx = Math.min(Math.floor((val / TARGET) * steps.length), steps.length - 1);
            if (idx !== stepIdx) { stepIdx = idx; if (stepEl) stepEl.textContent = steps[idx]; }
        }, TICK);
        return {
            stop(success = true) {
                clearInterval(timer);
                const elapsed = ((Date.now() - startTs) / 1000).toFixed(1);
                if (bar) {
                    bar.style.width = '100%';
                    bar.style.background = success ? 'linear-gradient(90deg,#8b5cf6,#a855f7)' : 'linear-gradient(90deg,#ef4444,#f97316)';
                }
                if (pctEl) pctEl.textContent = '100%\u00a0\u00a0' + elapsed + 's';
                if (stepEl) stepEl.textContent = success ? '✅ 双向测试完成！' : '❌ 执行失败';
                if (hintEl) hintEl.textContent = '';
            },
        };
    },

    _showResultCard(result) {
        const backendUrl = window.ChatInput?.backendUrl || '';
        const token = window.utils?.getToken?.();
        const authSuffix = token ? `&token=${token}` : '';
        const outputEntries = Object.entries(result.output_files || {});
        const fileCardsHtml = outputEntries.map(([label, p]) => {
            const filename = String(p).split(/[/\\]/).pop();
            const url = `${backendUrl}/api/bank-gl-match/download?path=${encodeURIComponent(p)}${authSuffix}`;
            if (window.ChatUI?.downloadFileCard) {
                return window.ChatUI.downloadFileCard({
                    url, filename: this._esc(filename),
                    label: `🔍 ${label}`, iconColor: '#8b5cf6', btnColor: '#7c3aed',
                });
            }
            return `<a href="${url}" target="_blank" class="block px-3 py-2 rounded bg-violet-500/10 border border-violet-500/20 text-sm text-violet-200 hover:bg-violet-500/15">📄 ${this._esc(filename)}</a>`;
        }).join('') || '<p class="text-sm text-gray-500 text-center py-2">无输出文件</p>';

        const elapsed = result.processing_time || 0;
        const timeStr = elapsed >= 60 ? `${Math.floor(elapsed / 60)}:${String(Math.round(elapsed % 60)).padStart(2, '0')}` : `${elapsed}s`;
        const cardHtml = `
        <div class="space-y-3 p-4 rounded-2xl border border-violet-400/30 bg-gradient-to-br from-violet-500/5 to-purple-500/5" style="width:600px;max-width:min(600px,92vw)">
            <div class="flex items-center justify-between pb-2 border-b border-white/10">
                <div class="flex items-center gap-2">
                    <span class="text-lg">🔍</span>
                    <span class="font-semibold">大额双向测试完成</span>
                </div>
                <span class="text-xs text-gray-400">⏱ ${timeStr}</span>
            </div>
            <div class="space-y-2">${fileCardsHtml}</div>
        </div>`;
        window.ChatMessages?.addMessageHTML?.(cardHtml, 'assistant');
    },

    restoreFromHistory(meta) {
        if (!meta) return;
        this._showResultCard({
            success: true,
            output_files: meta.output_files || {},
            processing_time: meta.processing_time || 0,
        });
    },
};

window.BankGlMatchModule = BankGlMatchModule;
