/**
 * bank-flow-reconcile-module.js — 银行流水 + 科目余额核对 (Tab B, dev-only)
 *
 * 简单傻瓜式三步：① 上传所有文件 ② 点击执行 ③ 下载结果
 *
 *   - 用户拖入混合文件（银行对账单 + 科目余额表 + 可选序时账/明细账）
 *   - 前端不分类，后端 DocTypeClassifier 自动分槽
 *   - 调用 /api/bank-flow-reconcile/{upload,execute,download}
 *
 * 仅在 window.__DEV_FEATURES__ 包含 'reconcile_bank_balance' 时启用。
 */

'use strict';

const BankFlowReconcileModule = {

    _pendingFiles: [],
    _uploadResult: null,    // { task_id, bank_files, balance_files, journal_files, detail_ledger_files, skipped }
    _uploadState: 'idle',   // idle | uploaded | running

    ACCEPT_EXTS: '.pdf,.xlsx,.xls,.csv,.ofd',
    ALL_EXTS: ['.pdf', '.xlsx', '.xls', '.csv', '.ofd'],

    showTaskCard(opts = {}) {
        console.log('[BankFlowReconcile] showTaskCard', opts);
        const { embedded = false, mount = null } = opts;
        if (!embedded) {
            const chatInput = window.ChatInput;
            const welcomeScreen = document.getElementById('welcome-screen');
            const isWelcomeVisible = welcomeScreen && !welcomeScreen.classList.contains('hidden');
            chatInput?.showChatMode?.();
            welcomeScreen?.classList.add('hidden');
            document.getElementById('messages-container')?.classList.remove('hidden');
            if (isWelcomeVisible) {
                window.ChatMessages?.addMessage?.('🔗 银行余额核对', 'user');
            }
        }

        const cardId = 'bfr-upload-' + Date.now();
        const outerStyle = embedded ? '' : 'width:600px;max-width:min(600px,92vw)';
        const outerCls = embedded
            ? 'bfr-upload-card space-y-4'
            : 'bfr-upload-card space-y-4 p-5 rounded-2xl border border-white/20 bg-gradient-to-br from-white/10 to-white/5 oc-upload-card';
        const headerHtml = embedded
            ? `<span class="bfr-status-badge" style="display:none">待上传</span>`
            : `
            <div class="flex items-center justify-between pb-3 border-b border-white/10">
                <div class="flex items-center gap-2">
                    <span class="text-xl">🔗</span>
                    <span class="font-semibold text-lg">银行余额核对</span>
                    <span class="px-2 py-0.5 rounded text-[10px] font-medium bg-amber-500/20 text-amber-300 border border-amber-500/30 oc-badge-amber">DEV</span>
                </div>
                <span class="bfr-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 oc-badge-emerald">待上传</span>
            </div>`;
        const cardHtml = `
        <div id="${cardId}" class="${outerCls}" style="${outerStyle}">
            ${headerHtml}

            <div class="text-sm leading-relaxed space-y-1">
                <p class="text-gray-300">📋 一次上传所有相关文件，系统自动识别并分类：</p>
                <ul class="list-disc list-inside space-y-0.5 text-gray-400 mt-1 text-xs">
                    <li><span class="text-white">银行对账单</span> — PDF / Excel / CSV / OFD（必填，可多家）</li>
                    <li><span class="text-amber-300">科目余额表</span> — 必填，自动识别</li>
                    <li><span class="text-amber-300">序时账</span> — 必填，用于确认科目余额对应的银行账户</li>
                </ul>
                <p class="text-amber-400/80 text-xs mt-2">⚠️ 不支持扫描件和图片；公司名称和账期由系统从流水中自动读取</p>
            </div>

            <!-- 统一上传区 -->
            <div>
                <div class="text-xs text-gray-400 mb-1.5">📂 全部文件</div>
                <div class="bfr-drop relative flex flex-col items-center justify-center gap-2 p-5 rounded-xl border-2 border-dashed border-white/20 hover:border-emerald-400/40 transition-all cursor-pointer"
                     ondragover="event.preventDefault(); this.classList.add('border-emerald-400/60','bg-emerald-500/5')"
                     ondragleave="this.classList.remove('border-emerald-400/60','bg-emerald-500/5')"
                     ondrop="BankFlowReconcileModule._onDrop(event, this)"
                     onclick="this.querySelector('input[type=file]').click()">
                    <input type="file" multiple accept="${this.ACCEPT_EXTS}" class="hidden"
                           onchange="BankFlowReconcileModule._onSelect(event)">
                    <div class="w-9 h-9 rounded-full bg-emerald-500/20 flex items-center justify-center">
                        <svg class="w-4 h-4 text-emerald-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12"/></svg>
                    </div>
                    <span class="text-xs text-gray-400">拖拽全部文件到此处，或点击选择</span>
                    <span class="text-[11px] text-gray-600">PDF / Excel / CSV / OFD</span>
                </div>
                <div class="bfr-file-list hidden mt-2 space-y-1.5 max-h-40 overflow-y-auto"></div>
            </div>

            <div class="oc-action-row">
                <div class="bfr-submit-area">
                    <button onclick="BankFlowReconcileModule.submit(this)" disabled
                        class="bfr-submit-btn w-full px-4 py-3 bg-gradient-to-r from-emerald-600 to-teal-600 rounded-xl text-white font-semibold text-sm hover:opacity-90 transition-all flex items-center justify-center gap-2 shadow-lg shadow-emerald-500/20 disabled:opacity-40 disabled:cursor-not-allowed"
                        style="border:none;cursor:pointer">
                        <span>📤</span><span>上传并核对</span>
                    </button>
                </div>
                <button type="button" onclick="BankFlowReconcileModule._startNewTask(this)" class="oc-new-task-btn">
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
        console.log('[BankFlowReconcile] _startNewTask');
        const card = btn?.closest('.bfr-upload-card');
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
        zone.classList.remove('border-emerald-400/60', 'bg-emerald-500/5');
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
        const card = document.querySelector('.bfr-upload-card');
        if (!card) return;
        const list = card.querySelector('.bfr-file-list');
        if (this._pendingFiles.length === 0) {
            list.classList.add('hidden');
            return;
        }
        list.classList.remove('hidden');
        list.innerHTML = this._pendingFiles.map((f, i) => `
            <div class="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-white/5 border border-white/10 text-xs">
                <span class="truncate text-gray-300 flex-1">📄 ${this._esc(f.name)}</span>
                <span class="text-gray-500 ml-2">${(f.size / 1024).toFixed(0)} KB</span>
                <button onclick="BankFlowReconcileModule._removeFile(${i})" class="ml-2 text-red-400 hover:text-red-300" style="background:none;border:none;cursor:pointer">✕</button>
            </div>
        `).join('');
    },

    _removeFile(idx) {
        this._pendingFiles.splice(idx, 1);
        this._renderList();
        this._refreshSubmitBtn();
    },

    _refreshSubmitBtn() {
        const card = document.querySelector('.bfr-upload-card');
        if (!card) return;
        const btn = card.querySelector('.bfr-submit-btn');
        if (!btn) return;
        btn.disabled = this._pendingFiles.length === 0 || this._uploadState === 'running';
    },

    _esc(s) {
        return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
    },

    async submit(btn) {
        const card = btn.closest('.bfr-upload-card');
        if (!card) return;
        if (this._pendingFiles.length === 0 || this._uploadState === 'running') return;

        this._uploadState = 'running';
        btn.disabled = true;

        const badge = card.querySelector('.bfr-status-badge');
        const setBadge = (text, color) => {
            if (!badge) return;
            badge.textContent = text;
            badge.className = `bfr-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium bg-${color}-500/20 text-${color}-300 border border-${color}-500/30 oc-badge-${color}`;
        };
        const backendUrl = window.ChatInput?.backendUrl || '';

        // Step 1: 上传
        setBadge('上传中', 'emerald');
        btn.innerHTML = '<span>⏳</span><span>上传中...</span>';
        try {
            const fd = new FormData();
            for (const f of this._pendingFiles) fd.append('files', f);
            const upResp = await window.utils.fetchWithAuth(`${backendUrl}/api/bank-flow-reconcile/upload`, {
                method: 'POST', body: fd,
            });
            if (!upResp.ok) {
                const err = await upResp.json().catch(() => ({}));
                throw new Error(err.detail || window.utils.friendlyHttpError(upResp.status, '上传'));
            }
            this._uploadResult = await upResp.json();
            const bf = this._uploadResult.bank_files || [];
            const bal = this._uploadResult.balance_files || [];
            const jrn = this._uploadResult.journal_files || [];
            if (bf.length === 0) throw new Error('未识别到银行对账单');
            if (bal.length === 0) throw new Error('未识别到科目余额表（科目余额表必填）');
            if (jrn.length === 0) throw new Error('未识别到序时账（序时账必填，用于确认科目余额对应的银行账户）');
        } catch (e) {
            setBadge('失败', 'red');
            window.ChatMessages?.addMessage?.(`⚠️ 上传失败: ${e.message}`, 'assistant');
            this._uploadState = 'idle';
            this._pendingFiles = [];
            this._refreshSubmitBtn();
            btn.innerHTML = '<span>📤</span><span>上传并核对</span>';
            return;
        }

        // Step 2: 执行
        setBadge('核对中', 'emerald');
        const totalMB = this._pendingFiles.reduce((s, f) => s + f.size, 0) / 1048576;
        const estSecs = Math.max(30, Math.min(600, Math.ceil(totalMB * 5 + 20)));
        const progress = this._startProgress(card, estSecs);

        try {
            const balancePath = this._uploadResult.balance_files[0].path;
            const journalPath = (this._uploadResult.journal_files || [])[0]?.path || null;
            const detailPath = (this._uploadResult.detail_ledger_files || [])[0]?.path || null;
            const resp = await window.utils.fetchWithAuth(`${backendUrl}/api/bank-flow-reconcile/execute`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    bank_files: this._uploadResult.bank_files.map(x => x.path),
                    balance_file: balancePath,
                    journal_file: journalPath,
                    detail_ledger_file: detailPath,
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

            if (result.success) {
                setBadge('已完成', 'green');
                this._showResultCard(result);
                window.ChatMessages?.addMessage?.('核对完成', 'system', {
                    type: 'bank_flow_reconcile_result',
                    output_files: result.output_files || {},
                    processing_time: result.processing_time,
                    summary: result.summary || {},
                    warnings: result.warnings || [],
                });
                if (window.HistoryCardRegistry?.bindAndSave) {
                    window.HistoryCardRegistry.bindAndSave(result, 'bank_flow_reconcile');
                }
            } else {
                setBadge('失败', 'red');
                window.ChatMessages?.addMessage?.(`⚠️ 核对失败: ${result.error || '未知错误'}`, 'assistant');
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
        const area = card.querySelector('.bfr-submit-area');
        if (!area) return { stop: () => { } };
        const _label = estSecs >= 60 ? `约 ${Math.floor(estSecs / 60)} 分${estSecs % 60 ? estSecs % 60 + '秒' : '钟'}` : `约 ${estSecs} 秒`;
        const steps = ['🏦 解析对账单...', '📊 解析余额表...', '🔢 提取期末余额...', '🔗 撮合 1002.* 银行存款...', '📷 生成核对截图...', '📝 写入审计底稿...'];

        area.innerHTML = `
        <div class="bfr-progress w-full space-y-2 py-0.5">
            <div class="flex items-center justify-between text-xs mb-1">
                <span class="bfr-progress-step text-gray-400">${steps[0]}</span>
                <span class="bfr-progress-pct text-emerald-400 font-mono tabular-nums">0%&nbsp;&nbsp;0.0s</span>
            </div>
            <div class="w-full rounded-full h-2 overflow-hidden" style="background:rgba(255,255,255,0.1)">
                <div class="bfr-progress-bar h-full rounded-full" style="width:0%;background:linear-gradient(90deg,#10b981,#14b8a6);transition:width 0.4s ease"></div>
            </div>
            <div class="bfr-progress-hint text-xs text-gray-500 text-center tracking-wide">⏱ 预计${_label}</div>
        </div>`;
        const bar = area.querySelector('.bfr-progress-bar');
        const pctEl = area.querySelector('.bfr-progress-pct');
        const stepEl = area.querySelector('.bfr-progress-step');
        const hintEl = area.querySelector('.bfr-progress-hint');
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
                    bar.style.background = success ? 'linear-gradient(90deg,#10b981,#14b8a6)' : 'linear-gradient(90deg,#ef4444,#f97316)';
                }
                if (pctEl) pctEl.textContent = '100%\u00a0\u00a0' + elapsed + 's';
                if (stepEl) stepEl.textContent = success ? '✅ 核对完成！' : '❌ 核对失败';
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
            const url = `${backendUrl}/api/bank-flow-reconcile/download?path=${encodeURIComponent(p)}${authSuffix}`;
            if (window.ChatUI?.downloadFileCard) {
                return window.ChatUI.downloadFileCard({
                    url, filename: this._esc(filename),
                    label: `🔗 ${label}`, iconColor: '#10b981', btnColor: '#059669',
                });
            }
            return `<a href="${url}" target="_blank" class="block px-3 py-2 rounded bg-emerald-500/10 border border-emerald-500/20 text-sm text-emerald-200 hover:bg-emerald-500/15">📄 ${this._esc(filename)}</a>`;
        }).join('') || '<p class="text-sm text-gray-500 text-center py-2">无输出文件</p>';

        const elapsed = result.processing_time || 0;
        const timeStr = elapsed >= 60 ? `${Math.floor(elapsed / 60)}:${String(Math.round(elapsed % 60)).padStart(2, '0')}` : `${elapsed}s`;
        const cardHtml = `
        <div class="space-y-3 p-4 rounded-2xl border border-emerald-400/30 bg-gradient-to-br from-emerald-500/5 to-teal-500/5" style="width:600px;max-width:min(600px,92vw)">
            <div class="flex items-center justify-between pb-2 border-b border-white/10">
                <div class="flex items-center gap-2">
                    <span class="text-lg">🔗</span>
                    <span class="font-semibold">银行余额核对完成</span>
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

window.BankFlowReconcileModule = BankFlowReconcileModule;
