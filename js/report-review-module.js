/**
 * report-review-module.js — 审计报告复核模块 v1.0
 *
 * 职责:
 *   - 欢迎页"复核财审报告"药丸入口
 *   - 任务卡片（应用场景描述 + 资料清单提示 + 文件上传）
 *   - 调用后端 /api/report-review/upload + /api/report-review/execute
 *   - 显示复核结果卡片（下载PDF+XLSX）
 *
 * 设计原则:
 *   1. 所有关键函数带 console.log 日志（[ReportReview] 前缀）
 *   2. 不依赖 chat-input.js 内部状态，仅通过 window.ChatInput 调用公共方法
 *   3. 暴露 window.ReportReviewModule 供外部使用
 *   4. HTML 内的 onclick 统一调用 ReportReviewModule.xxx
 *
 * 版本: 1.0  日期: 2026-03-26
 */

'use strict';

const ReportReviewModule = {

    // ──────────────────────────────────────────────────────────
    // ① 主入口 — 显示任务卡片
    // ──────────────────────────────────────────────────────────

    showTaskCard() {
        console.log('[ReportReview] showTaskCard');

        // ⭐ 清理上一个任务的全局状态（防止文件/任务串漏）
        window.ChatInput?.prepareForNewTask?.('audit');

        const chatInput = window.ChatInput;

        // 切换到聊天模式
        const welcomeScreen = document.getElementById('welcome-screen');
        const isWelcomeVisible = welcomeScreen && !welcomeScreen.classList.contains('hidden');
        chatInput?.showChatMode?.();
        welcomeScreen?.classList.add('hidden');
        document.getElementById('messages-container')?.classList.remove('hidden');

        // 用户气泡
        if (isWelcomeVisible) {
            window.ChatMessages?.addMessage?.('🔍 复核财审报告', 'user');
        }

        const cardId = 'rr-upload-' + Date.now();

        const cardHtml = `
        <div id="${cardId}" class="rr-upload-card space-y-4 p-5 rounded-2xl border border-white/20 bg-gradient-to-br from-white/10 to-white/5 oc-upload-card" style="width:620px;max-width:min(620px,92vw)">
            <!-- 标题栏 -->
            <div class="flex items-center justify-between pb-3 border-b border-white/10">
                <div class="flex items-center gap-2">
                    <span class="text-xl">🔍</span>
                    <span class="font-semibold text-lg">复核财审报告</span>
                </div>
                <div class="flex items-center gap-1.5">
                    <div class="flex items-center rounded-lg overflow-hidden border border-white/15" style="height:26px">
                        <button type="button" onclick="AuditSampleHelper.downloadSample('report_review')"
                            class="flex items-center gap-1 px-2.5 text-xs text-sky-300 hover:bg-sky-500/15 transition-colors h-full"
                            style="background:rgba(56,189,248,0.08);border:none;cursor:pointer" title="下载测试样本文件">
                            <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"/></svg>
                            <span>测试样本</span>
                        </button>
                        <div class="w-px h-full bg-white/15"></div>
                        <button type="button" onclick="AuditSampleHelper.runDemo('report_review', this)"
                            class="flex items-center gap-1 px-2.5 text-xs text-sky-300 hover:bg-sky-500/15 transition-colors h-full"
                            style="background:rgba(56,189,248,0.08);border:none;cursor:pointer" title="使用测试样本直接运行演示">
                            <svg class="w-3.5 h-3.5" fill="currentColor" viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>
                            <span>样本演示</span>
                        </button>
                    </div>
                    <span class="rr-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium bg-rose-500/20 text-rose-300 border border-rose-500/30 oc-badge-rose">待上传</span>
                </div>
            </div>

            <!-- 应用场景说明 -->
            <div class="text-xs text-gray-300 space-y-2 leading-relaxed">
                <p class="text-white font-medium text-sm">📋 应用场景（自动识别）：</p>
                <div class="space-y-1.5 ml-1">
                    <div class="flex items-start gap-2">
                        <span class="flex-shrink-0 px-1.5 py-0.5 rounded text-xs font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 oc-badge-emerald">推荐</span>
                        <span>上年为<span class="text-emerald-400 font-medium">非扫描件 PDF</span>，本年为 <span class="text-emerald-400 font-medium">PDF / Word</span> — 解析精度最高</span>
                    </div>
                    <div class="flex items-start gap-2">
                        <span class="flex-shrink-0 px-1.5 py-0.5 rounded text-xs font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30 oc-badge-amber">兼容</span>
                        <span>上年为<span class="text-amber-400 font-medium">扫描件 PDF</span>，本年为 <span class="text-amber-400 font-medium">PDF / Word</span> — 自动 OCR 识别，仍可有效提取</span>
                    </div>
                    <div class="flex items-start gap-2">
                        <span class="flex-shrink-0 px-1.5 py-0.5 rounded text-xs font-bold bg-sky-500/20 text-sky-300 border border-sky-500/30 oc-badge-sky">格式</span>
                        <span>上年报告仅支持 <span class="text-sky-400 font-medium">PDF</span>（已签发件），本年支持 <span class="text-sky-400 font-medium">PDF / Word</span></span>
                    </div>
                </div>
            </div>

            <!-- 资料清单提示（默认折叠） -->
            <div class="rr-checklist-wrapper">
                <button class="rr-checklist-toggle flex items-center gap-1.5 text-xs text-gray-400 hover:text-rose-300 transition-colors"
                        onclick="ReportReviewModule._toggleChecklist(this)" style="background:none;border:none;cursor:pointer;padding:0">
                    <svg class="w-3.5 h-3.5 transition-transform rr-chevron" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7"/></svg>
                    <span>📎 查看资料清单</span>
                </button>
                <div class="rr-checklist hidden mt-2 p-3 rounded-xl bg-white/5 border border-white/10 text-xs text-gray-300 space-y-1.5">
                    <p class="text-white font-medium mb-1">输入数据源：</p>
                    <div class="flex items-center gap-2">
                        <span class="text-rose-400">📄</span>
                        <span><span class="text-white font-medium">本年审计报告</span> — PDF / Word（.doc/.docx）格式</span>
                    </div>
                    <div class="flex items-center gap-2">
                        <span class="text-rose-400">📄</span>
                        <span><span class="text-white font-medium">上年审计报告</span> — PDF格式（必须）</span>
                    </div>
                    <div class="mt-2 pt-2 border-t border-white/10">
                        <p class="text-white font-medium mb-1">输出文档：</p>
                        <div class="flex items-center gap-2">
                            <span class="text-blue-400">📋</span>
                            <span>【报告复核】公司名(年份).pdf — 复核总结报告</span>
                        </div>
                        <div class="flex items-center gap-2">
                            <span class="text-green-400">📊</span>
                            <span>【报告复核明细】公司名(年份).xlsx — 逐项核对明细</span>
                        </div>
                    </div>
                </div>
            </div>

            <!-- 拖拽上传区 -->
            <div class="rr-drop-zone relative flex flex-col items-center justify-center gap-2 p-6 rounded-xl border-2 border-dashed border-white/20 hover:border-rose-400/40 transition-all cursor-pointer"
                 ondragover="event.preventDefault(); this.classList.add('border-rose-400/60','bg-rose-500/5')"
                 ondragleave="this.classList.remove('border-rose-400/60','bg-rose-500/5')"
                 ondrop="ReportReviewModule._onDrop(event, this)"
                 onclick="this.querySelector('input[type=file]').click()">
                <input type="file" multiple accept=".pdf,.doc,.docx" class="hidden"
                       onchange="ReportReviewModule._onFileSelect(event, this.closest('.rr-drop-zone'))">
                <div class="w-10 h-10 rounded-full bg-rose-500/20 flex items-center justify-center">
                    <svg class="w-5 h-5 text-rose-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12"/>
                    </svg>
                </div>
                <span class="text-sm text-gray-200">拖拽文件到此处，或点击选择</span>
                <span class="text-xs text-gray-400">上传 2 份审计报告（本年 PDF/Word + 上年 PDF）</span>
            </div>

            <!-- 已选文件列表 -->
            <div class="rr-file-list hidden space-y-1.5 max-h-40 overflow-y-auto"></div>

            <!-- 提交按钮 + 开始新任务 -->
            <div class="oc-action-row">
                <div class="rr-submit-area">
                    <button onclick="ReportReviewModule.submit(this)" disabled
                        class="rr-submit-btn w-full px-4 py-3 bg-gradient-to-r from-rose-600 to-orange-600 rounded-xl text-white font-semibold text-sm hover:opacity-90 transition-all flex items-center justify-center gap-2 shadow-lg shadow-rose-500/20 disabled:opacity-40 disabled:cursor-not-allowed"
                        style="border:none;cursor:pointer">
                        <span>🚀</span><span>开始复核</span>
                    </button>
                </div>
                <button type="button" onclick="ReportReviewModule._startNewTask(this)" class="oc-new-task-btn">
                    <span>＋</span><span>开始新任务</span>
                </button>
            </div>
        </div>`;

        window.ChatMessages?.addMessageHTML?.(cardHtml, 'assistant');
        console.log('[ReportReview] 上传卡片已渲染:', cardId);
    },

    /** 「开始新任务」: 清空已上传文件 + 重新渲染卡片，不回欢迎页 */
    _startNewTask(btn) {
        console.log('[ReportReview] _startNewTask');
        const card = btn?.closest('.rr-upload-card');
        if (card) card.remove();
        this._pendingFiles = [];
        this._uploadedFilePaths = [];
        this._uploadState = 'idle';
        this.showTaskCard();
    },

    // ──────────────────────────────────────────────────────────
    // ② 资料清单折叠/展开
    // ──────────────────────────────────────────────────────────

    _toggleChecklist(btn) {
        const wrapper = btn.closest('.rr-checklist-wrapper');
        if (!wrapper) return;
        const checklist = wrapper.querySelector('.rr-checklist');
        const chevron = btn.querySelector('.rr-chevron');
        if (!checklist) return;

        const isHidden = checklist.classList.contains('hidden');
        if (isHidden) {
            checklist.classList.remove('hidden');
            if (chevron) chevron.style.transform = 'rotate(90deg)';
        } else {
            checklist.classList.add('hidden');
            if (chevron) chevron.style.transform = '';
        }
    },

    // ──────────────────────────────────────────────────────────
    // ③ 文件选择事件 — 选中即上传
    // ──────────────────────────────────────────────────────────

    _pendingFiles: [],
    _uploadedFilePaths: [],
    _uploadState: 'idle', // idle | uploading | uploaded | reviewing
    _pendingDownloadPaths: {},
    _lastReviewResult: null,

    /**
     * 分享复核成就海报
     */
    _shareResult() {
        if (window.SharePoster && this._lastReviewResult) {
            window.SharePoster.shareReviewResult(this._lastReviewResult);
        } else {
            console.warn('[ReportReview] SharePoster 或复核结果不可用');
        }
    },

    async _onDrop(event, dropZone) {
        event.preventDefault();
        dropZone.classList.remove('border-rose-400/60', 'bg-rose-500/5');
        const files = window.DropZoneHelper
            ? await window.DropZoneHelper.extractFiles(event.dataTransfer)
            : Array.from(event.dataTransfer?.files || []);
        console.log('[ReportReview] 拖拽文件:', files.length);
        this._addFiles(files, dropZone);
    },

    _onFileSelect(event, dropZone) {
        const files = Array.from(event.target.files || []);
        console.log('[ReportReview] 选择文件:', files.length);
        this._addFiles(files, dropZone);
        event.target.value = '';
    },

    _addFiles(files, dropZone) {
        const card = dropZone.closest('.rr-upload-card');
        if (!card) return;

        const valid = files.filter(f => {
            const ext = '.' + f.name.split('.').pop().toLowerCase();
            return ['.pdf', '.doc', '.docx'].includes(ext);
        });

        if (valid.length < files.length) {
            const skipped = files.length - valid.length;
            window.ChatMessages?.addMessage?.(`⚠️ 已跳过 ${skipped} 个不支持的文件（仅支持 .pdf / .doc / .docx）`, 'assistant');
        }

        // 追加（去重按文件名+大小）
        for (const f of valid) {
            const exists = this._pendingFiles.some(p => p.name === f.name && p.size === f.size);
            if (!exists) this._pendingFiles.push(f);
        }

        this._renderFileList(card);

        // 选中后立即上传
        if (valid.length > 0 && this._uploadState === 'idle') {
            this._doUpload(card);
        }
    },

    _renderFileList(card) {
        const listEl = card.querySelector('.rr-file-list');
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
            const removeBtn = canRemove
                ? `<button class="text-gray-600 hover:text-red-400 transition-colors text-xs" onclick="ReportReviewModule._removeFile(${i}, this)">&times;</button>`
                : '';
            return `
            <div class="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white/5 text-sm">
                <span class="text-rose-400">📄</span>
                <span class="flex-1 text-gray-300 truncate">${this._esc(f.name)}</span>
                <span class="text-xs text-gray-600">${sizeMB}MB</span>
                ${removeBtn}
            </div>`;
        }).join('');
    },

    _removeFile(index, el) {
        if (this._uploadState !== 'idle') return;
        this._pendingFiles.splice(index, 1);
        const card = el.closest('.rr-upload-card');
        if (card) this._renderFileList(card);
        console.log('[ReportReview] 移除文件, 剩余:', this._pendingFiles.length);
    },

    // ──────────────────────────────────────────────────────────
    // ④ 上传流程
    // ──────────────────────────────────────────────────────────

    async _doUpload(card) {
        if (this._pendingFiles.length === 0) return;
        this._uploadState = 'uploading';
        console.log('[ReportReview] 开始上传, 文件数:', this._pendingFiles.length);

        const badge = card.querySelector('.rr-status-badge');
        const btn = card.querySelector('.rr-submit-btn');
        const dropZone = card.querySelector('.rr-drop-zone');

        if (badge) {
            badge.textContent = '上传中';
            badge.className = 'rr-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium bg-sky-500/20 text-sky-300 border border-sky-500/30 oc-badge-sky';
        }
        if (btn) {
            btn.disabled = true;
            btn.innerHTML = '<span>⏳</span><span>上传中...</span>';
            btn.style.opacity = '0.6';
        }
        if (dropZone) {
            dropZone.style.pointerEvents = 'none';
            dropZone.style.opacity = '0.5';
        }

        const uploadProgress = this._showUploadProgress(card);
        const backendUrl = window.ChatInput?.backendUrl || '';

        try {
            // 🆕 OSS 直传：公网或大文件时绕过 CF Tunnel
            let uploadData;
            const ossEnabled = window.OSSUpload && await window.OSSUpload.isEnabled();
            const useOSS = ossEnabled && this._pendingFiles.some(f => window.OSSUpload.shouldUseOSS(f));

            if (useOSS) {
                uploadData = await window.OSSUpload.uploadToModule(
                    this._pendingFiles,
                    '/api/report-review/upload-oss',
                    (pct, text) => uploadProgress.update?.(pct, text),
                );
            } else {
                const formData = new FormData();
                for (const f of this._pendingFiles) {
                    formData.append('files', f);
                }

                const uploadResp = await window.utils.fetchWithAuth(`${backendUrl}/api/report-review/upload`, {
                    method: 'POST',
                    body: formData,
                });

                if (!uploadResp.ok) {
                    const errBody = await uploadResp.json().catch(() => ({}));
                    throw new Error(errBody.detail || window.utils.friendlyHttpError(uploadResp.status, '上传'));
                }
                uploadData = await uploadResp.json();
            }
            console.log('[ReportReview] 上传完成:', uploadData);

            if (!uploadData.pdf_files || uploadData.pdf_files.length === 0) {
                throw new Error('服务器未找到有效的审计报告PDF');
            }

            this._uploadedFilePaths = uploadData.pdf_files.map(f => f.path).filter(Boolean);
            if (this._uploadedFilePaths.length === 0) throw new Error('无有效文件路径');

            this._uploadState = 'uploaded';
            uploadProgress.stop(true);

            // ⭐ 立即设置 pipelineType，确保后续 autoSave 能正确识别会话类型
            if (window.ChatState?.state) window.ChatState.state.pipelineType = 'report_review';

            if (badge) {
                badge.textContent = '待复核';
                badge.className = 'rr-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium bg-rose-500/20 text-rose-300 border border-rose-500/30 oc-badge-rose';
            }
            if (btn) {
                btn.disabled = false;
                btn.innerHTML = `<span>🚀</span><span>开始复核（${uploadData.pdf_files.length} 份报告）</span>`;
                btn.style.opacity = '1';
            }

            window.ChatMessages?.addMessage?.('复核任务已提交', 'system', {
                type: 'report_review_task',
                fileNames: uploadData.pdf_files.map(f => f.name),
            });

        } catch (e) {
            console.error('[ReportReview] 上传失败:', e);
            this._uploadState = 'idle';
            uploadProgress.stop(false);

            if (badge) {
                badge.textContent = '上传失败';
                badge.className = 'rr-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium bg-red-500/20 text-red-300 border border-red-500/30 oc-badge-red';
            }
            if (btn) {
                btn.disabled = false;
                btn.innerHTML = '<span>🚀</span><span>重新上传</span>';
                btn.style.opacity = '1';
                btn.onclick = () => this._doUpload(card);
            }
            if (dropZone) {
                dropZone.style.pointerEvents = '';
                dropZone.style.opacity = '';
            }
            window.ChatMessages?.addMessage?.(`⚠️ 上传失败: ${e.message}`, 'assistant');
        }
    },

    _showUploadProgress(card) {
        const area = card.querySelector('.rr-submit-area');
        if (!area) return { stop: () => { } };

        const existing = area.querySelector('.rr-upload-progress');
        if (existing) existing.remove();

        const div = document.createElement('div');
        div.className = 'rr-upload-progress mb-2 w-full space-y-1.5 py-0.5';
        div.innerHTML = `
            <div class="flex items-center justify-between text-xs mb-1">
                <span class="rr-up-step text-gray-300">📤 正在上传审计报告...</span>
                <span class="rr-up-right font-mono tabular-nums text-rose-400">0%&nbsp;&nbsp;0.0s</span>
            </div>
            <div class="w-full rounded-full h-2 overflow-hidden" style="background:rgba(255,255,255,0.1)">
                <div class="rr-up-bar h-full rounded-full"
                     style="width:0%;background:linear-gradient(90deg,#f43f5e,#fb923c);transition:width 0.35s ease"></div>
            </div>`;
        area.insertBefore(div, area.firstChild);

        const bar = div.querySelector('.rr-up-bar');
        const right = div.querySelector('.rr-up-right');
        const step = div.querySelector('.rr-up-step');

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
    // ⑤ 复核流程
    // ──────────────────────────────────────────────────────────

    async submit(btn) {
        const card = btn.closest('.rr-upload-card');
        if (!card) return;

        if (this._uploadState === 'idle' && this._pendingFiles.length > 0) {
            return this._doUpload(card);
        }
        if (this._uploadState !== 'uploaded' || this._uploadedFilePaths.length === 0) return;

        console.log('[ReportReview] 开始复核, 文件数:', this._uploadedFilePaths.length);
        this._uploadState = 'reviewing';

        btn.disabled = true;
        btn.innerHTML = '<span>⏳</span><span>复核中...</span>';
        btn.style.opacity = '0.6';

        const badge = card.querySelector('.rr-status-badge');
        if (badge) {
            badge.textContent = '复核中';
            badge.className = 'rr-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium bg-sky-500/20 text-sky-300 border border-sky-500/30 oc-badge-sky';
        }

        const backendUrl = window.ChatInput?.backendUrl || '';

        try {
            const progress = this._startProgress(card, 180);

            const reviewResp = await window.utils.fetchWithAuth(`${backendUrl}/api/report-review/execute`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ file_paths: this._uploadedFilePaths }),
            });

            // ⭐ 套餐等级不足 → 引导升级
            if (reviewResp.status === 403) {
                progress.stop(false);
                const err = await reviewResp.json().catch(() => ({}));
                const detail = err.detail || {};
                const planLabel = { FREE: '免费版', BASIC: '普通版', PRO: '专业版', PREMIUM: '尊享版', TEAM: '旗舰版' };
                const currentLabel = planLabel[detail.current_plan] || detail.current_plan || '免费版';
                const requiredLabel = planLabel[detail.required_plan] || '专业版';
                window.ChatMessages?.addMessage?.(
                    `您当前的套餐为「${currentLabel}」，复核财审报告功能需要「${requiredLabel}」及以上套餐。\n\n[👉 前往我的钱包升级](/wallet)`,
                    'assistant'
                );
                this._uploadState = 'uploaded';
                btn.disabled = false;
                btn.innerHTML = '<span>🚀</span><span>开始复核</span>';
                btn.style.opacity = '1';
                if (badge) {
                    badge.textContent = '待复核';
                    badge.className = 'rr-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium bg-amber-500/20 text-amber-300 border border-amber-500/30 oc-badge-amber';
                }
                return;
            }

            if (reviewResp.status === 429) {
                progress.stop(false);
                const quota = await reviewResp.json().catch(() => ({}));
                const msg = (quota.message || quota.detail || '')
                    .includes('频繁')
                    ? '操作太频繁了，请稍等片刻再试 ⏳'
                    : `今日复核额度已用完，明日自动恢复。\n\n也可以前往钱包购买额度包立即使用 [👉 前往我的钱包](/wallet)`;
                window.ChatMessages?.addMessage?.(msg, 'assistant');
                this._uploadState = 'uploaded';
                btn.disabled = false;
                btn.innerHTML = '<span>🚀</span><span>开始复核</span>';
                btn.style.opacity = '1';
                return;
            }

            if (!reviewResp.ok) throw new Error(window.utils.friendlyHttpError(reviewResp.status, '复核'));

            const result = await reviewResp.json();
            console.log('[ReportReview] 复核结果:', result);

            progress.stop(result.success);

            if (result.success) {
                if (badge) {
                    badge.textContent = '已完成';
                    badge.className = 'rr-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium bg-green-500/20 text-green-300 border border-green-500/30 oc-badge-green';
                }
                this._showResultCard(result);

                window.ChatMessages?.addMessage?.('复核完成', 'system', {
                    type: 'report_review_result',
                    company_name: result.company_name,
                    review_year: result.review_year,
                    total_checks: result.total_checks,
                    issues_found: result.issues_found,
                    issues: result.issues || [],
                    processing_time: result.processing_time,
                    output_files: result.output_files || {},
                    warnings: result.warnings || [],
                });
                // ⭐ 共享方法：绑定 task_id + pipelineType + autoSave
                if (!this._isDemoMode) HistoryCardRegistry.bindAndSave(result, 'report_review');
                this._isDemoMode = false;
            } else {
                if (badge) {
                    badge.textContent = '失败';
                    badge.className = 'rr-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium bg-red-500/20 text-red-300 border border-red-500/30 oc-badge-red';
                }
                window.ChatMessages?.addMessage?.(`⚠️ 复核失败: ${result.error || '未知错误'}`, 'assistant');
                this._uploadState = 'uploaded';
                btn.disabled = false;
                btn.innerHTML = '<span>🚀</span><span>重新复核</span>';
                btn.style.opacity = '1';
            }

        } catch (e) {
            console.error('[ReportReview] 复核失败:', e);
            window.ChatMessages?.addMessage?.(`⚠️ 操作失败: ${e.message}`, 'assistant');
            if (badge) {
                badge.textContent = '失败';
                badge.className = 'rr-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium bg-red-500/20 text-red-300 border border-red-500/30 oc-badge-red';
            }
            this._uploadState = 'uploaded';
            btn.disabled = false;
            btn.innerHTML = '<span>🚀</span><span>重新复核</span>';
            btn.style.opacity = '1';
        } finally {
            this._pendingFiles = [];
            this._uploadedFilePaths = [];
            this._uploadState = 'idle';
        }
    },

    // ──────────────────────────────────────────────────────────
    // ⑥ 进度条（含计时器 MM:SS.CC）
    // ──────────────────────────────────────────────────────────

    _startProgress(card, estSecs = 30) {
        const area = card.querySelector('.rr-submit-area');
        if (!area) return { stop: () => { } };

        const steps = [
            '📄 解析PDF文本...',
            '🔍 提取财务报表数据...',
            '📊 交叉核对上下年数据...',
            '✍️ 生成复核报告...',
        ];

        area.innerHTML = `
        <div class="rr-progress w-full space-y-2 py-0.5">
            <!-- 计时器 -->
            <div class="flex items-center justify-between mb-1">
                <span class="rr-progress-step text-xs text-gray-400">${steps[0]}</span>
                <div class="flex items-center gap-2 bg-black/30 px-2.5 py-1 rounded-lg">
                    <div class="w-2 h-2 bg-rose-500 rounded-full rr-timer-pulse" style="animation:pulse 1.5s ease-in-out infinite"></div>
                    <span class="rr-timer-display font-mono text-sm text-rose-400">00:00.00</span>
                </div>
            </div>
            <!-- 进度条 + 百分比 -->
            <div class="flex items-center justify-between text-xs mb-1">
                <span class="rr-progress-pct text-rose-400 font-mono tabular-nums">0%</span>
                <span class="rr-progress-hint text-gray-500">预计约 ${estSecs} 秒</span>
            </div>
            <div class="w-full rounded-full h-2.5 overflow-hidden" style="background:rgba(255,255,255,0.1)">
                <div class="rr-progress-bar h-full rounded-full"
                     style="width:0%;background:linear-gradient(90deg,#f43f5e,#fb923c);transition:width 0.4s ease"></div>
            </div>
        </div>`;

        const bar = area.querySelector('.rr-progress-bar');
        const pctEl = area.querySelector('.rr-progress-pct');
        const stepEl = area.querySelector('.rr-progress-step');
        const hintEl = area.querySelector('.rr-progress-hint');
        const timerEl = area.querySelector('.rr-timer-display');
        const pulseEl = area.querySelector('.rr-timer-pulse');

        let val = 0, stepIdx = 0;
        const TARGET = 88, TICK = 200, INC = (TARGET / (estSecs * 1000)) * TICK;
        const startTs = Date.now();

        // 计时器 — MM:SS.CC (厘秒精度)
        const timerInterval = setInterval(() => {
            const elapsedMs = Date.now() - startTs;
            const totalSeconds = Math.floor(elapsedMs / 1000);
            const mins = Math.floor(totalSeconds / 60).toString().padStart(2, '0');
            const secs = (totalSeconds % 60).toString().padStart(2, '0');
            const centisecs = Math.floor((elapsedMs % 1000) / 10).toString().padStart(2, '0');
            if (timerEl) timerEl.textContent = `${mins}:${secs}.${centisecs}`;
        }, 50);

        // 进度条递增
        const progressInterval = setInterval(() => {
            val = Math.min(val + INC + Math.random() * 0.3, TARGET);
            const elapsed = ((Date.now() - startTs) / 1000).toFixed(1);
            if (bar) bar.style.width = val.toFixed(1) + '%';
            if (pctEl) pctEl.textContent = Math.round(val) + '%';
            if (hintEl && parseFloat(elapsed) > estSecs) {
                hintEl.textContent = '⏳ 报告较长，仍在处理中...';
            }
            const idx = Math.min(Math.floor((val / TARGET) * steps.length), steps.length - 1);
            if (idx !== stepIdx) { stepIdx = idx; if (stepEl) stepEl.textContent = steps[idx]; }
        }, TICK);

        return {
            stop(success = true) {
                clearInterval(timerInterval);
                clearInterval(progressInterval);
                const elapsedMs = Date.now() - startTs;
                const totalSeconds = Math.floor(elapsedMs / 1000);
                const mins = Math.floor(totalSeconds / 60).toString().padStart(2, '0');
                const secs = (totalSeconds % 60).toString().padStart(2, '0');
                const centisecs = Math.floor((elapsedMs % 1000) / 10).toString().padStart(2, '0');
                if (timerEl) timerEl.textContent = `${mins}:${secs}.${centisecs}`;
                if (bar) { bar.style.width = '100%'; bar.style.transition = 'width 0.3s ease'; }
                if (pctEl) pctEl.textContent = '100%';
                if (stepEl) stepEl.textContent = success ? '✅ 复核完成！' : '❌ 复核失败';
                if (hintEl) hintEl.textContent = success ? '' : '❌ 处理失败，请重试';
                if (pulseEl) pulseEl.style.animation = 'none';
                if (!success && bar) bar.style.background = 'linear-gradient(90deg,#ef4444,#f97316)';
                if (success && bar) bar.style.background = 'linear-gradient(90deg,#10b981,#14b8a6)';
                if (success && pulseEl) pulseEl.style.background = '#10b981';
                if (timerEl && success) timerEl.style.color = '#34d399';
            },
        };
    },

    // ──────────────────────────────────────────────────────────
    // ⑦ 结果卡片
    // ──────────────────────────────────────────────────────────

    /**
     * 将 pipeline 规则编号翻译为用户可读的一句话提示
     */
    _humanizeIssue(issue) {
        const ruleId = (issue.rule || '').toUpperCase();
        const desc = issue.desc || '';    // check_name（含科目名）
        const detail = issue.detail || ''; // opinion（金额差异）
        // 组合：科目描述 + 金额差异
        const summary = desc && detail ? `${desc}\n${detail}` : (detail || desc);
        // 归类标签
        if (ruleId.startsWith('R1-EQ')) return { label: '权益变动表', summary };
        if (ruleId.startsWith('R1-BS')) return { label: '资产负债表', summary };
        if (ruleId.startsWith('R1-IS')) return { label: '利润表', summary };
        if (ruleId.startsWith('R1-CF')) return { label: '现金流量表', summary };
        if (ruleId.startsWith('R1')) return { label: '四表平衡', summary };
        if (ruleId.startsWith('R2')) return { label: '跨年衔接', summary };
        if (ruleId.startsWith('R3')) return { label: '跨年一致性', summary };
        if (ruleId.startsWith('R4')) return { label: '附注核对', summary };
        if (ruleId.startsWith('R5')) return { label: '列校验', summary };
        if (ruleId.startsWith('R6')) return { label: '结构完整性', summary };
        if (ruleId.startsWith('R7')) return { label: '格式排版', summary };
        if (ruleId.startsWith('R8')) return { label: '工商信息', summary };
        return { label: '复核', summary };
    },

    /**
     * 构建"重要提示"面板 HTML（可折叠，放在下载文件下方）
     */
    _buildTipsPanel(issues, panelId) {
        if (!issues || issues.length === 0) return '';

        const issueRows = issues.map(i => {
            const isFail = i.status === 'FAIL';
            const h = this._humanizeIssue(i);
            const dotColor = isFail ? 'bg-red-400' : 'bg-amber-400';
            const tagHtml = isFail
                ? '<span class="px-1.5 py-0.5 text-[10px] rounded bg-red-500/20 text-red-300 border border-red-500/30 oc-badge-red">差异</span>'
                : '<span class="px-1.5 py-0.5 text-[10px] rounded bg-amber-500/20 text-amber-300 border border-amber-500/30 oc-badge-amber">警告</span>';
            // summary 可含 \n，分行显示：首行为科目描述，次行为金额差异
            const lines = (h.summary || '').split('\n').filter(Boolean);
            const summaryHtml = lines.length > 1
                ? `<p class="text-sm text-gray-100 font-medium leading-relaxed">${this._esc(lines[0])}</p>
                   <p class="text-xs text-gray-400 leading-relaxed mt-0.5">${this._esc(lines.slice(1).join('；'))}</p>`
                : `<p class="text-sm text-gray-200 leading-relaxed">${this._esc(lines[0] || '')}</p>`;
            return `<div class="flex gap-2.5 py-2.5 border-b border-white/5 last:border-0">
                <span class="w-2 h-2 rounded-full ${dotColor} flex-shrink-0 mt-1.5"></span>
                <div class="flex-1 min-w-0">
                    <div class="flex items-center gap-2 mb-1">
                        <span class="text-xs font-medium text-amber-200/80">${this._esc(h.label)}</span>
                        ${tagHtml}
                    </div>
                    ${summaryHtml}
                </div>
            </div>`;
        }).join('');

        return `
        <div class="mt-4 rounded-xl border border-amber-500/20 bg-gradient-to-b from-amber-950/30 to-gray-900/30 overflow-hidden">
            <button onclick="ReportReviewModule._toggleIssues('${panelId}')"
                    class="w-full flex items-center justify-between px-4 py-3 hover:bg-white/5 transition-all text-sm"
                    style="border:none;cursor:pointer;background:transparent">
                <span class="flex items-center gap-2 text-amber-200">
                    <span class="text-base">🔔</span>
                    <span class="font-medium">重要提示</span>
                    <span class="text-xs text-amber-400/70">${issues.length} 项需要关注</span>
                </span>
                <svg class="w-4 h-4 text-gray-400 transition-transform rr-issues-arrow" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7"></path></svg>
            </button>
            <div id="${panelId}" class="hidden px-4 py-2 border-t border-white/5 max-h-72 overflow-y-auto">
                ${issueRows}
            </div>
        </div>`;
    },

    _showResultCard(result) {
        console.log('[ReportReview] 显示结果卡片');

        const backendUrl = window.ChatInput?.backendUrl || '';
        const token = window.utils?.getToken?.();
        const authSuffix = token ? `&token=${token}` : '';

        const _FILE_LABELS = {
            'review_pdf': '📋 报告复核（总结报告）',
            'review_detail': '📊 报告复核明细（逐项核对）',
        };
        const _FILE_COLORS = {
            'review_pdf': { icon: '#f43f5e', btn: '#e11d48' },
            'review_detail': { icon: '#10b981', btn: '#059669' },
        };

        const outputEntries = Object.entries(result.output_files || {});
        let fileCardsHtml = '';
        const filePaths = [];

        for (const [key, filePath] of outputEntries) {
            const label = _FILE_LABELS[key] || key;
            const safePath = filePath.replace(/\\/g, '/');
            const filename = safePath.split('/').pop();
            const downloadUrl = `${backendUrl}/api/report-review/download?path=${encodeURIComponent(safePath)}${authSuffix}`;
            filePaths.push(safePath);
            const colors = _FILE_COLORS[key] || { icon: '#f43f5e', btn: '#e11d48' };
            const previewFn = `ReportReviewModule._preview('${this._esc(safePath).replace(/'/g, "\\'")}','${this._esc(filename).replace(/'/g, "\\'")}')`
            fileCardsHtml += this._fileCardWithPreview({
                label, filename: this._esc(filename), url: downloadUrl,
                iconColor: colors.icon, btnColor: colors.btn,
                previewFn,
            });
        }

        if (!fileCardsHtml) {
            fileCardsHtml = '<p class="text-sm text-gray-500 text-center py-2">无输出文件</p>';
        }

        const warningsHtml = (result.warnings || []).length > 0
            ? `<div class="space-y-1 mt-3">${result.warnings.map(w =>
                `<p class="text-xs text-amber-400/80">⚠️ ${this._esc(w)}</p>`
            ).join('')}</div>`
            : '';

        const elapsed = result.processing_time || 0;
        const timeStr = elapsed >= 60
            ? `${Math.floor(elapsed / 60)}:${Math.round(elapsed % 60).toString().padStart(2, '0')}`
            : `${elapsed}s`;

        const companyName = result.company_name || '未知公司';
        const reviewYear = result.review_year || '';
        const totalChecks = result.total_checks || 0;
        const issuesFound = result.issues_found || 0;

        const issueColor = issuesFound > 0 ? 'text-amber-400' : 'text-emerald-400';
        const issueIcon = issuesFound > 0 ? '⚠️' : '✅';

        // "重要提示" 面板（放在下载文件下方）
        const issues = result.issues || [];
        const issuesPanelId = 'rr-issues-' + Date.now();
        const tipsPanelHtml = this._buildTipsPanel(issues, issuesPanelId);

        const dlKey = 'rr_' + Date.now();
        ReportReviewModule._pendingDownloadPaths[dlKey] = filePaths;

        // 缓存结果数据，供分享海报使用
        const outputFileNames = outputEntries.map(([, p]) => p.replace(/\\/g, '/').split('/').pop());
        ReportReviewModule._lastReviewResult = {
            company_name: result.company_name,
            review_year: result.review_year,
            processing_time: result.processing_time,
            total_checks: result.total_checks,
            issues_found: result.issues_found,
            output_file_names: outputFileNames,
        };

        const expiryDate = (() => {
            const d = new Date();
            d.setDate(d.getDate() + 30);
            return d.toLocaleDateString('zh-CN', { year: 'numeric', month: 'long', day: 'numeric' });
        })();

        const html = `
        <div class="flex-1 max-w-4xl bg-gradient-to-b from-gray-800/50 to-gray-900/50 rounded-2xl rounded-tl-sm p-6 border border-white/10 oc-result-card">
            <!-- 成功图标 -->
            <div class="text-center mb-5">
                <div class="w-16 h-16 mx-auto bg-emerald-500 rounded-full flex items-center justify-center mb-4 shadow-lg shadow-emerald-500/30">
                    <svg class="w-8 h-8 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="3" d="M5 13l4 4L19 7"></path>
                    </svg>
                </div>
                <h3 class="text-xl font-bold mb-2">🎉 复核完成！</h3>
                <p class="text-sm text-gray-400 flex items-center justify-center gap-2">
                    <span class="inline-block w-2 h-2 bg-emerald-500 rounded-full"></span>
                    ${this._esc(companyName)}(${reviewYear}) · ${totalChecks} 项检查 · <span class="${issueColor}">${issueIcon} ${issuesFound} 项差异</span> · 耗时 ${timeStr}
                </p>
            </div>

            <!-- 下载卡片（优先展示） -->
            <div class="flex flex-col gap-3 mb-4">
                ${fileCardsHtml}
            </div>

            <!-- 底部按钮 -->
            <div class="grid grid-cols-3 gap-3 max-w-lg mx-auto">
                <button onclick="ReportReviewModule._downloadAll('${dlKey}')"
                   class="flex items-center justify-center gap-2 px-4 py-3 bg-emerald-600 hover:bg-emerald-500 rounded-xl text-sm font-medium text-white transition-all shadow-lg shadow-emerald-600/20" style="border:none;cursor:pointer">
                    <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"></path></svg>
                    📦 下载全部
                </button>
                <button onclick="ReportReviewModule._shareResult()" class="flex items-center justify-center gap-1.5 px-4 py-3 bg-gradient-to-r from-violet-600 to-blue-600 hover:from-violet-500 hover:to-blue-500 rounded-xl text-sm font-medium text-white transition-all" style="border:none;cursor:pointer">
                    <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8.684 13.342C8.886 12.938 9 12.482 9 12c0-.482-.114-.938-.316-1.342m0 2.684a3 3 0 110-2.684m0 2.684l6.632 3.316m-6.632-6l6.632-3.316m0 0a3 3 0 105.367-2.684 3 3 0 00-5.367 2.684zm0 9.316a3 3 0 105.368 2.684 3 3 0 00-5.368-2.684z"></path></svg>
                    分享成就
                </button>
                <button onclick="ChatInput.resetChat()" class="flex items-center justify-center px-4 py-3 bg-white/5 hover:bg-white/10 rounded-xl border border-white/10 text-sm text-gray-400 transition-all">
                    + 复核新报告
                </button>
            </div>

            <!-- 重要提示（可折叠，在下载文件和按钮下方） -->
            ${tipsPanelHtml}
            ${warningsHtml}

            <!-- 下载有效期 -->
            <div class="text-xs text-gray-500 text-center mt-4 flex items-center justify-center gap-1.5">
                <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" stroke-width="1.5"><path stroke-linecap="round" stroke-linejoin="round" d="M12 6v6h4.5m4.5 0a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                下载有效期至 ${expiryDate}
            </div>
        </div>`;

        window.ChatMessages?.addBotCard?.(html);
        console.log('[ReportReview] 结果卡片已渲染');
    },

    // ──────────────────────────────────────────────────────────
    // ⑧ 历史恢复 — 只读卡片
    // ──────────────────────────────────────────────────────────

    /**
     * 恢复只读上传卡片（历史记录回放时由 chat-sidebar 调用）
     * @param {Object} meta - report_review_task metadata
     */
    _showUploadCardReadOnly(meta) {
        const names = meta.fileNames || [];
        console.log('[ReportReview] 恢复只读上传卡:', names.length);

        const COLLAPSE_THRESHOLD = 3;
        const collapsed = names.length > COLLAPSE_THRESHOLD;
        const cardId = 'rr-ro-' + Date.now();

        const filesHtml = names.map((name, i) => {
            const hidden = collapsed && i >= COLLAPSE_THRESHOLD ? ' hidden' : '';
            return `
            <div class="rr-ro-file flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white/5 text-sm${hidden}">
                <span class="text-emerald-400">📄</span>
                <span class="flex-1 text-gray-300 truncate">${this._esc(name)}</span>
            </div>`;
        }).join('');

        const toggleHtml = collapsed ? `
            <button class="rr-ro-toggle w-full text-xs text-gray-500 hover:text-emerald-400 transition-colors py-1"
                    onclick="ReportReviewModule._toggleReadOnlyFiles('${cardId}')">
                展开全部 ${names.length} 个文件 ▼
            </button>` : '';

        const html = `
        <div id="${cardId}" class="rr-upload-card space-y-3 p-5 rounded-2xl border border-white/20 bg-gradient-to-br from-white/10 to-white/5 oc-upload-card" style="width:520px;max-width:min(520px,90vw)">
            <div class="flex items-center justify-between pb-3 border-b border-white/10">
                <div class="flex items-center gap-2">
                    <span class="text-xl">🔍</span>
                    <span class="font-semibold text-lg">复核财审报告</span>
                </div>
                <div class="flex items-center gap-2">
                    <span class="text-xs text-gray-500">${names.length} 个文件</span>
                    <span class="px-2.5 py-0.5 rounded-full text-xs font-medium bg-green-500/20 text-green-300 border border-green-500/30 oc-badge-green">已完成</span>
                </div>
            </div>
            <div class="text-xs text-gray-400 leading-relaxed">
                <p>上传本年+上年审计报告，自动逐项核对生成复核报告。</p>
            </div>
            <div class="space-y-1.5">${filesHtml}</div>
            ${toggleHtml}
        </div>`;

        window.ChatMessages?.addMessageHTML?.(html, 'assistant');
    },

    /** 展开/折叠只读卡的文件列表 */
    _toggleReadOnlyFiles(cardId) {
        const card = document.getElementById(cardId);
        if (!card) return;
        const files = card.querySelectorAll('.rr-ro-file.hidden');
        const btn = card.querySelector('.rr-ro-toggle');
        if (files.length > 0) {
            files.forEach(f => f.classList.remove('hidden'));
            if (btn) btn.innerHTML = '收起 ▲';
        } else {
            const allFiles = card.querySelectorAll('.rr-ro-file');
            allFiles.forEach((f, i) => { if (i >= 3) f.classList.add('hidden'); });
            if (btn) btn.innerHTML = `展开全部 ${allFiles.length} 个文件 ▼`;
        }
    },

    /**
     * 恢复只读结果卡片（历史记录回放时由 chat-sidebar 调用）
     * @param {Object} meta - report_review_result metadata
     */
    _showResultCardReadOnly(meta) {
        console.log('[ReportReview] 恢复只读结果卡:', meta);

        const backendUrl = window.ChatInput?.backendUrl || '';
        const token = window.utils?.getToken?.();
        const authSuffix = token ? `&token=${token}` : '';

        const _FILE_LABELS = {
            'review_pdf': '📋 报告复核（总结报告）',
            'review_detail': '📊 报告复核明细（逐项核对）',
        };
        const _FILE_COLORS = {
            'review_pdf': { icon: '#f43f5e', btn: '#e11d48' },
            'review_detail': { icon: '#10b981', btn: '#059669' },
        };

        const outputEntries = Object.entries(meta.output_files || {});
        let fileCardsHtml = '';
        for (const [key, filePath] of outputEntries) {
            const label = _FILE_LABELS[key] || key;
            const safePath = filePath.replace(/\\/g, '/');
            const filename = safePath.split('/').pop();
            const downloadUrl = `${backendUrl}/api/report-review/download?path=${encodeURIComponent(safePath)}${authSuffix}`;
            const colors = _FILE_COLORS[key] || { icon: '#f43f5e', btn: '#e11d48' };
            const previewFn = `ReportReviewModule._preview('${this._esc(safePath).replace(/'/g, "\\'")}','${this._esc(filename).replace(/'/g, "\\'")}')`
            fileCardsHtml += this._fileCardWithPreview({
                label, filename: this._esc(filename), url: downloadUrl,
                iconColor: colors.icon, btnColor: colors.btn,
                previewFn,
            });
        }

        const companyName = meta.company_name || '';
        const reviewYear = meta.review_year || '';
        const totalChecks = meta.total_checks || 0;
        const issuesFound = meta.issues_found || 0;
        const issueIcon = issuesFound > 0 ? '⚠️' : '✅';
        const issueColor = issuesFound > 0 ? 'text-amber-400' : 'text-emerald-400';

        // "重要提示" 面板（只读恢复，同样用 _buildTipsPanel）
        const roIssues = meta.issues || [];
        const roIssuesPanelId = 'rr-issues-ro-' + Date.now();
        const tipsPanelHtml = this._buildTipsPanel(roIssues, roIssuesPanelId);

        const html = `
        <div class="flex-1 max-w-4xl bg-gradient-to-b from-gray-800/50 to-gray-900/50 rounded-2xl rounded-tl-sm p-5 border border-white/10 oc-result-card">
            <div class="flex items-center gap-2 mb-3">
                <span class="text-xl">🔍</span>
                <span class="font-semibold">复核财审报告</span>
                <span class="px-2 py-0.5 rounded-full text-xs bg-green-500/20 text-green-300 border border-green-500/30 oc-badge-green">已完成</span>
            </div>
            <p class="text-xs text-gray-400 mb-3">${this._esc(companyName)}${reviewYear ? '(' + reviewYear + ')' : ''} · ${totalChecks} 项检查 · <span class="${issueColor}">${issueIcon} ${issuesFound} 项差异</span></p>
            <div class="flex flex-col gap-3 mb-3">${fileCardsHtml}</div>
            ${tipsPanelHtml}
        </div>`;

        window.ChatMessages?.addBotCard?.(html);
    },

    // ──────────────────────────────────────────────────────────
    // ⑨ 工具函数
    // ──────────────────────────────────────────────────────────

    _toggleIssues(panelId) {
        const panel = document.getElementById(panelId);
        if (!panel) return;
        const hidden = panel.classList.toggle('hidden');
        const arrow = panel.previousElementSibling?.querySelector('.rr-issues-arrow');
        if (arrow) arrow.style.transform = hidden ? '' : 'rotate(180deg)';
    },

    async _downloadAll(dlKey) {
        const paths = this._pendingDownloadPaths[dlKey] || [];
        if (!paths.length) { console.warn('[ReportReview] _downloadAll: 无路径'); return; }

        const backendUrl = window.ChatInput?.backendUrl || '';
        try {
            const resp = await window.utils.fetchWithAuth(`${backendUrl}/api/report-review/batch-download`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ paths }),
            });
            if (!resp.ok) throw new Error(window.utils.friendlyHttpError(resp.status));
            const blob = await resp.blob();
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = '审计报告复核结果.zip';
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            setTimeout(() => URL.revokeObjectURL(url), 10000);
        } catch (e) {
            console.error('[ReportReview] 批量下载失败:', e);
            window.ChatMessages?.addMessage?.(`⚠️ 下载全部失败: ${e.message}`, 'assistant');
        }
    },

    _esc(s) {
        if (!s) return '';
        const d = document.createElement('div');
        d.textContent = s;
        return d.innerHTML;
    },

    // ──────────────────────────────────────────────────────────
    // ⑩ 文件卡片 + 预览
    // ──────────────────────────────────────────────────────────

    /**
     * 带预览按钮的文件卡片 (替代 ChatUI.downloadFileCard)
     */
    _fileCardWithPreview(f) {
        const iconColor = f.iconColor || '#3b82f6';
        const btnColor = f.btnColor || '#2563eb';
        const previewBtnColor = f.previewBtnColor || btnColor;
        const fileIcon = `<svg class="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"/></svg>`;
        const eyeIcon = `<svg class="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"/><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"/></svg>`;
        const dlIcon = `<svg class="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"/></svg>`;
        return (
            `<div class="group flex items-center gap-4 p-4 bg-zinc-800/80 rounded-xl border border-white/10 transition-all oc-file-row">` +
            `<div class="w-12 h-12 flex-shrink-0 rounded-xl flex items-center justify-center shadow-lg" style="background:${iconColor}">${fileIcon}</div>` +
            `<div class="flex-1 min-w-0">` +
            `<p class="font-bold text-sm text-white mb-1">${f.label || ''}</p>` +
            `<p class="text-xs text-gray-400 truncate">${f.filename || ''}</p>` +
            `</div>` +
            `<button onclick="${f.previewFn}" title="预览" class="flex-shrink-0 w-10 h-10 flex items-center justify-center rounded-lg transition-all cursor-pointer hover:opacity-80" style="border:none;background:${previewBtnColor}cc">${eyeIcon}</button>` +
            `<a href="${f.url || '#'}" target="_blank" download="${f.filename || ''}" title="下载" class="flex-shrink-0 w-10 h-10 flex items-center justify-center rounded-lg transition-all no-underline" style="background:${btnColor}">${dlIcon}</a>` +
            `</div>`
        );
    },

    /**
     * 统一预览入口 — 委托给 ChatResult.openFilePreview (URL模式)
     */
    _preview(filePath, fileName) {
        const backendUrl = window.ChatInput?.backendUrl || '';
        const token = window.utils?.getToken?.();
        const previewUrl = `${backendUrl}/api/report-review/preview?path=${encodeURIComponent(filePath)}`;
        const downloadUrl = `${backendUrl}/api/report-review/download?path=${encodeURIComponent(filePath)}${token ? '&token=' + token : ''}`;
        if (window.ChatResult?.openFilePreview) {
            window.ChatResult.openFilePreview(null, null, fileName, { previewUrl, downloadUrl });
        } else {
            window.open(downloadUrl, '_blank');
        }
    },

    /** 向后兼容旧调用 */
    _previewPdf(filePath, fileName) { this._preview(filePath, fileName); },
    _previewExcel(filePath, fileName) { this._preview(filePath, fileName); },
    _closePreview() { window.ChatResult?.closeFilePreview?.(); },
};

// 挂载到 window
window.ReportReviewModule = ReportReviewModule;

// 兼容 ChatInput 代理
if (window.ChatInput) {
    window.ChatInput.showReportReviewTaskCard = () => ReportReviewModule.showTaskCard();
}
document.addEventListener('DOMContentLoaded', () => {
    if (window.ChatInput && !window.ChatInput.showReportReviewTaskCard) {
        window.ChatInput.showReportReviewTaskCard = () => ReportReviewModule.showTaskCard();
    }
});
