/**
 * bank-flow-module.js — 清洗银行流水模块 v2.0  (dev-only, Tab A)
 *
 * 职责：纯清洗银行流水 (flow_only)。上传银行对账单进、
 * 调用 /api/bank-flow/{upload,execute}、输出流水合集 + 期末余额汇总。
 *
 * 「银行余额核对」拆出到 BankFlowReconcileModule (Tab B)。
 * 「大额双向测试」拆出到 BankGlMatchModule (Tab C)。
 *
 * 仅在 window.__DEV_FEATURES__ 包含 'clean_bank_flow' 时启用。
 */

'use strict';

const BankFlowModule = {

    _pendingBankFiles: [],
    _uploadedBankPaths: [],
    _uploadState: 'idle',  // idle | uploaded | running

    ACCEPT_EXTS: '.pdf,.xlsx,.xls,.csv,.ofd',
    BANK_EXTS: ['.pdf', '.xlsx', '.xls', '.csv', '.ofd'],

    // ──────────────────────────────────────────────────────────
    // ① 主入口
    // ──────────────────────────────────────────────────────────

    showTaskCard(opts = {}) {
        console.log('[BankFlow] showTaskCard', opts);

        const { embedded = false, mount = null } = opts;

        if (!embedded) {
            const chatInput = window.ChatInput;
            const welcomeScreen = document.getElementById('welcome-screen');
            const isWelcomeVisible = welcomeScreen && !welcomeScreen.classList.contains('hidden');
            chatInput?.showChatMode?.();
            welcomeScreen?.classList.add('hidden');
            document.getElementById('messages-container')?.classList.remove('hidden');
            if (isWelcomeVisible) {
                window.ChatMessages?.addMessage?.('🏦 清洗银行流水', 'user');
            }
        }

        const cardId = 'bf-upload-' + Date.now();
        const outerStyle = embedded
            ? ''
            : 'width:600px;max-width:min(600px,92vw)';
        const outerCls = embedded
            ? 'bf-upload-card space-y-4'
            : 'bf-upload-card space-y-4 p-5 rounded-2xl border border-white/20 bg-gradient-to-br from-white/10 to-white/5 oc-upload-card';
        const headerHtml = embedded
            ? `<span class="bf-status-badge" style="display:none">待上传</span>`
            : `
            <div class="flex items-center justify-between pb-3 border-b border-white/10">
                <div class="flex items-center gap-2">
                    <span class="text-xl">🏦</span>
                    <span class="font-semibold text-lg">清洗银行流水</span>
                    <span class="px-2 py-0.5 rounded text-[10px] font-medium bg-amber-500/20 text-amber-300 border border-amber-500/30 oc-badge-amber">DEV</span>
                </div>
                <span class="bf-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium bg-sky-500/20 text-sky-300 border border-sky-500/30 oc-badge-sky">待上传</span>
            </div>`;
        const cardHtml = `
        <div id="${cardId}" class="${outerCls}" style="${outerStyle}">
            ${headerHtml}

            <div class="text-sm leading-relaxed space-y-1">
                <p class="text-gray-300">🏦 上传银行对账单，输出流水合集 + 期末余额汇总。</p>
                <p class="text-amber-400/80 text-xs mt-2">⚠️ 仅支持 PDF / Excel / CSV / OFD —— <span class="text-amber-300">不支持扫描件和图片</span></p>
                <p class="text-gray-500 text-xs">💡 需要与科目余额表核对？请切换到「银行余额核对」标签页。</p>
            </div>

            <!-- 银行对账单上传区 -->
            <div>
                <div class="text-xs text-gray-400 mb-1.5 flex items-center gap-1">
                    <span>🏦</span><span>银行对账单</span>
                    <span class="text-gray-600">(必填，支持多家)</span>
                </div>
                <div class="bf-bank-drop relative flex flex-col items-center justify-center gap-2 p-5 rounded-xl border-2 border-dashed border-white/20 hover:border-sky-400/40 transition-all cursor-pointer"
                     ondragover="event.preventDefault(); this.classList.add('border-sky-400/60','bg-sky-500/5')"
                     ondragleave="this.classList.remove('border-sky-400/60','bg-sky-500/5')"
                     ondrop="BankFlowModule._onBankDrop(event, this)"
                     onclick="this.querySelector('input[type=file]').click()">
                    <input type="file" multiple accept="${this.ACCEPT_EXTS}" class="hidden"
                           onchange="BankFlowModule._onBankSelect(event, this.closest('.bf-bank-drop'))">
                    <div class="w-9 h-9 rounded-full bg-sky-500/20 flex items-center justify-center">
                        <svg class="w-4 h-4 text-sky-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12"/></svg>
                    </div>
                    <span class="text-xs text-gray-400">拖拽对账单到此处，或点击选择</span>
                    <span class="text-[11px] text-gray-600">PDF / Excel / CSV / OFD</span>
                </div>
                <div class="bf-bank-list hidden mt-2 space-y-1.5 max-h-32 overflow-y-auto"></div>
            </div>

            <div class="oc-action-row">
                <div class="bf-submit-area">
                    <button onclick="BankFlowModule.submit(this)" disabled
                        class="bf-submit-btn w-full px-4 py-3 bg-gradient-to-r from-sky-600 to-blue-600 rounded-xl text-white font-semibold text-sm hover:opacity-90 transition-all flex items-center justify-center gap-2 shadow-lg shadow-sky-500/20 disabled:opacity-40 disabled:cursor-not-allowed"
                        style="border:none;cursor:pointer">
                        <span>📤</span><span>上传文件</span>
                    </button>
                </div>
                <button type="button" onclick="BankFlowModule._startNewTask(this)" class="oc-new-task-btn">
                    <span>＋</span><span>开始新任务</span>
                </button>
            </div>
        </div>`;

        if (embedded && mount) {
            mount.innerHTML = cardHtml;
        } else {
            window.ChatMessages?.addMessageHTML?.(cardHtml, 'assistant');
        }
        return cardId;
    },

    /** 「开始新任务」: 清空已上传文件 + 重新渲染卡片，不回欢迎页 */
    _startNewTask(btn) {
        console.log('[BankFlow] _startNewTask');
        const card = btn?.closest('.bf-upload-card');
        if (card) card.remove();
        this._pendingFiles = [];
        this._uploadedFilePaths = [];
        this._uploadState = 'idle';
        this.showTaskCard();
    },

    // ──────────────────────────────────────────────────────────
    // ② 文件选择 / 拖拽
    // ──────────────────────────────────────────────────────────

    _validateExt(filename, allowed) {
        const lower = filename.toLowerCase();
        return allowed.some(ext => lower.endsWith(ext));
    },

    async _onBankDrop(event, zone) {
        event.preventDefault();
        zone.classList.remove('border-sky-400/60', 'bg-sky-500/5');
        const files = window.DropZoneHelper
            ? await window.DropZoneHelper.extractFiles(event.dataTransfer)
            : Array.from(event.dataTransfer.files || []);
        this._addBankFiles(files);
    },

    _onBankSelect(event, zone) {
        const files = Array.from(event.target.files || []);
        this._addBankFiles(files);
    },

    _addBankFiles(files) {
        const valid = [];
        const rejected = [];
        for (const f of files) {
            if (this._validateExt(f.name, this.BANK_EXTS)) {
                valid.push(f);
            } else {
                rejected.push(f.name);
            }
        }
        if (rejected.length > 0) {
            window.ChatMessages?.addMessage?.(
                `⚠️ 以下文件类型不支持，已忽略：${rejected.join('、')}（仅支持 PDF/Excel/CSV/OFD，不支持扫描件和图片）`,
                'assistant'
            );
        }
        this._pendingBankFiles.push(...valid);
        this._renderBankList();
        this._refreshSubmitBtn();
    },

    _renderBankList() {
        const card = document.querySelector('.bf-upload-card');
        if (!card) return;
        const list = card.querySelector('.bf-bank-list');
        if (this._pendingBankFiles.length === 0) {
            list.classList.add('hidden');
            return;
        }
        list.classList.remove('hidden');
        list.innerHTML = this._pendingBankFiles.map((f, i) => `
            <div class="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-white/5 border border-white/10 text-xs">
                <span class="truncate text-gray-300 flex-1">📄 ${this._esc(f.name)}</span>
                <span class="text-gray-500 ml-2">${(f.size / 1024).toFixed(0)} KB</span>
                <button onclick="BankFlowModule._removeBank(${i})" class="ml-2 text-red-400 hover:text-red-300" style="background:none;border:none;cursor:pointer">✕</button>
            </div>
        `).join('');
    },

    _removeBank(idx) {
        this._pendingBankFiles.splice(idx, 1);
        this._renderBankList();
        this._refreshSubmitBtn();
    },

    _refreshSubmitBtn() {
        const card = document.querySelector('.bf-upload-card');
        if (!card) return;
        const btn = card.querySelector('.bf-submit-btn');
        if (!btn) return;
        const hasBank = this._pendingBankFiles.length > 0;
        btn.disabled = !hasBank || this._uploadState === 'running';
        if (this._uploadState === 'idle') {
            btn.innerHTML = `<span>📤</span><span>上传文件并清洗流水</span>`;
        }
    },

    _esc(s) {
        return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
    },

    // ──────────────────────────────────────────────────────────
    // ③ 上传 + 执行
    // ──────────────────────────────────────────────────────────

    async submit(btn) {
        const card = btn.closest('.bf-upload-card');
        if (!card) return;
        if (this._pendingBankFiles.length === 0) return;
        if (this._uploadState === 'running') return;

        this._uploadState = 'running';
        btn.disabled = true;

        const badge = card.querySelector('.bf-status-badge');
        const setBadge = (text, color) => {
            if (!badge) return;
            badge.textContent = text;
            badge.className = `bf-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium bg-${color}-500/20 text-${color}-300 border border-${color}-500/30 oc-badge-${color}`;
        };

        const backendUrl = window.ChatInput?.backendUrl || '';

        // Step 1: 上传
        setBadge('上传中', 'sky');
        btn.innerHTML = '<span>⏳</span><span>上传中...</span>';
        try {
            const fd = new FormData();
            for (const f of this._pendingBankFiles) fd.append('files', f);

            const upResp = await window.utils.fetchWithAuth(`${backendUrl}/api/bank-flow/upload`, {
                method: 'POST',
                body: fd,
            });
            if (!upResp.ok) {
                const err = await upResp.json().catch(() => ({}));
                throw new Error(err.detail || window.utils.friendlyHttpError(upResp.status, '上传'));
            }
            const upData = await upResp.json();
            this._uploadedBankPaths = (upData.bank_files || []).map(x => x.path);

            if (this._uploadedBankPaths.length === 0) {
                throw new Error('未上传任何有效的银行对账单');
            }
        } catch (e) {
            setBadge('失败', 'red');
            window.ChatMessages?.addMessage?.(`⚠️ 上传失败: ${e.message}`, 'assistant');
            this._uploadState = 'idle';
            this._refreshSubmitBtn();
            return;
        }

        // Step 2: 执行
        setBadge('清洗中', 'sky');
        const totalMB = this._pendingBankFiles.reduce((s, f) => s + f.size, 0) / 1048576;
        const estSecs = Math.max(20, Math.min(420, Math.ceil(totalMB * 4 + 15)));
        const progress = this._startProgress(card, estSecs);

        try {
            const resp = await window.utils.fetchWithAuth(`${backendUrl}/api/bank-flow/execute`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    bank_files: this._uploadedBankPaths,
                    balance_file: null,
                }),
            });

            if (resp.status === 429) {
                const q = await resp.json().catch(() => ({}));
                progress.stop(false);
                setBadge('配额不足', 'red');
                window.ChatMessages?.addMessage?.(`⚠️ ${q.message || '配额不足'}`, 'assistant');
                this._uploadState = 'idle';
                this._refreshSubmitBtn();
                return;
            }
            if (!resp.ok) throw new Error(window.utils.friendlyHttpError(resp.status));

            const result = await resp.json();
            progress.stop(result.success);

            if (result.success) {
                setBadge('已完成', 'green');
                this._showResultCard(result);
                window.ChatMessages?.addMessage?.('清洗完成', 'system', {
                    type: 'bank_flow_result',
                    mode: result.mode,
                    mode_label: result.mode_label,
                    flow_count: result.flow_count,
                    total_rows: result.total_rows,
                    reconcile_rows: result.reconcile_rows,
                    processing_time: result.processing_time,
                    output_files: result.output_files || {},
                    warnings: result.warnings || [],
                });
                if (window.HistoryCardRegistry?.bindAndSave) {
                    window.HistoryCardRegistry.bindAndSave(result, 'bank_flow_clean');
                }
            } else {
                setBadge('失败', 'red');
                window.ChatMessages?.addMessage?.(`⚠️ 清洗失败: ${result.error || '未知错误'}`, 'assistant');
            }
        } catch (e) {
            progress.stop(false);
            setBadge('失败', 'red');
            window.ChatMessages?.addMessage?.(`⚠️ 执行失败: ${e.message}`, 'assistant');
        } finally {
            this._pendingBankFiles = [];
            this._uploadedBankPaths = [];
            this._uploadState = 'idle';
        }
    },

    // ──────────────────────────────────────────────────────────
    // ④ 进度条
    // ──────────────────────────────────────────────────────────

    _startProgress(card, estSecs = 20) {
        const area = card.querySelector('.bf-submit-area');
        if (!area) return { stop: () => { } };

        const _estMins = Math.floor(estSecs / 60);
        const _estRemSecs = estSecs % 60;
        const _estLabel = _estMins > 0
            ? (_estRemSecs > 0 ? `约 ${_estMins} 分 ${_estRemSecs} 秒` : `约 ${_estMins} 分钟`)
            : `约 ${estSecs} 秒`;
        const steps = [
            '🏦 解析对账单...',
            '🧮 清洗流水交易明细...',
            '🔢 提取期末余额...',
            '🔗 撮合科目余额表...',
            '📷 生成核对截图...',
            '📊 写入审计底稿...',
        ];

        area.innerHTML = `
        <div class="bf-progress w-full space-y-2 py-0.5">
            <div class="flex items-center justify-between text-xs mb-1">
                <span class="bf-progress-step text-gray-400">${steps[0]}</span>
                <span class="bf-progress-pct text-sky-400 font-mono tabular-nums">0%&nbsp;&nbsp;0.0s</span>
            </div>
            <div class="w-full rounded-full h-2 overflow-hidden" style="background:rgba(255,255,255,0.1)">
                <div class="bf-progress-bar h-full rounded-full"
                     style="width:0%;background:linear-gradient(90deg,#0ea5e9,#3b82f6);transition:width 0.4s ease"></div>
            </div>
            <div class="bf-progress-hint text-xs text-gray-500 text-center tracking-wide">⏱ 预计${_estLabel}，PDF 较多时较慢</div>
        </div>`;

        const bar = area.querySelector('.bf-progress-bar');
        const pctEl = area.querySelector('.bf-progress-pct');
        const stepEl = area.querySelector('.bf-progress-step');
        const hintEl = area.querySelector('.bf-progress-hint');

        let val = 0, stepIdx = 0;
        const TARGET = 88, TICK = 250;
        const INC = (TARGET / (estSecs * 1000 / TICK));
        const startTs = Date.now();

        const timer = setInterval(() => {
            val = Math.min(val + INC + Math.random() * 0.3, TARGET);
            const elapsed = ((Date.now() - startTs) / 1000).toFixed(1);
            if (bar) bar.style.width = val.toFixed(1) + '%';
            if (pctEl) pctEl.textContent = Math.round(val) + '%\u00a0\u00a0' + elapsed + 's';
            if (hintEl && parseFloat(elapsed) > estSecs) {
                hintEl.textContent = '⏳ 文件较大或扫描页较多，仍在处理中...';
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
    // ⑤ 结果卡片
    // ──────────────────────────────────────────────────────────

    _showResultCard(result) {
        const backendUrl = window.ChatInput?.backendUrl || '';
        const token = window.utils?.getToken?.();
        const authSuffix = token ? `&token=${token}` : '';

        const outputEntries = Object.entries(result.output_files || {});
        const fileCardsHtml = outputEntries.map(([label, p]) => {
            const filename = p.split(/[/\\]/).pop();
            const url = `${backendUrl}/api/bank-flow/download?path=${encodeURIComponent(p)}${authSuffix}`;
            const iconColor = label.includes('核对') ? '#10b981' : '#0ea5e9';
            const btnColor = label.includes('核对') ? '#059669' : '#0284c7';
            if (window.ChatUI?.downloadFileCard) {
                return window.ChatUI.downloadFileCard({
                    url, filename: this._esc(filename),
                    label: `🏦 ${label}`, iconColor, btnColor,
                });
            }
            return `<a href="${url}" target="_blank" class="block px-3 py-2 rounded bg-sky-500/10 border border-sky-500/20 text-sm text-sky-200 hover:bg-sky-500/15">📄 ${this._esc(filename)}</a>`;
        }).join('') || '<p class="text-sm text-gray-500 text-center py-2">无输出文件</p>';

        const elapsed = result.processing_time || 0;
        const timeStr = elapsed >= 60 ? `${Math.floor(elapsed / 60)}:${String(Math.round(elapsed % 60)).padStart(2, '0')}` : `${elapsed}s`;

        const warnings = result.warnings || [];
        let warningsHtml = '';
        if (warnings.length > 0) {
            warningsHtml = `
            <details class="mt-3 rounded-lg border border-white/10 overflow-hidden">
                <summary class="px-4 py-2.5 bg-white/5 cursor-pointer text-xs text-gray-400 hover:text-gray-200 select-none">⚠️ 处理过程 ${warnings.length} 条提示（点击展开）</summary>
                <div class="px-4 py-2 text-xs text-gray-400 space-y-1">
                    ${warnings.map(w => `<div>• ${this._esc(w)}</div>`).join('')}
                </div>
            </details>`;
        }

        const html = `
        <div class="bf-result-card space-y-3 p-4 rounded-2xl border border-emerald-500/20 bg-gradient-to-br from-emerald-500/5 to-sky-500/5" style="width:600px;max-width:min(600px,92vw)">
            <div class="flex items-center justify-between">
                <div class="flex items-center gap-2">
                    <span class="text-lg">✅</span>
                    <span class="font-semibold">清洗完成 · ${this._esc(result.mode_label || '银行流水')}</span>
                </div>
                <span class="text-xs text-gray-500">⏱ ${timeStr}</span>
            </div>
            <div class="grid grid-cols-3 gap-2 text-xs">
                <div class="px-3 py-2 rounded-lg bg-white/5 border border-white/10 text-center">
                    <div class="text-sky-300 text-lg font-mono">${result.flow_count || 0}</div>
                    <div class="text-gray-500 mt-0.5">账户数</div>
                </div>
                <div class="px-3 py-2 rounded-lg bg-white/5 border border-white/10 text-center">
                    <div class="text-sky-300 text-lg font-mono">${result.total_rows || 0}</div>
                    <div class="text-gray-500 mt-0.5">流水行数</div>
                </div>
                <div class="px-3 py-2 rounded-lg bg-white/5 border border-white/10 text-center">
                    <div class="text-emerald-300 text-lg font-mono">${result.reconcile_rows || 0}</div>
                    <div class="text-gray-500 mt-0.5">核对项目</div>
                </div>
            </div>
            <div class="space-y-2">${fileCardsHtml}</div>
            ${warningsHtml}
        </div>`;

        window.ChatMessages?.addMessageHTML?.(html, 'assistant');
    },

    // ──────────────────────────────────────────────────────────
    // ⑥ 历史卡恢复
    // ──────────────────────────────────────────────────────────

    restoreFromHistory(meta) {
        if (!meta) return;
        this._showResultCard({
            success: true,
            mode: meta.mode || 'flow_only',
            mode_label: meta.mode_label || '银行流水',
            flow_count: meta.flow_count || 0,
            total_rows: meta.total_rows || 0,
            reconcile_rows: meta.reconcile_rows || 0,
            processing_time: meta.processing_time || 0,
            output_files: meta.output_files || {},
            warnings: meta.warnings || [],
        });
    },
};

window.BankFlowModule = BankFlowModule;
