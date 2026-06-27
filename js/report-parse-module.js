/**
 * report-parse-module.js — 审计报告解析独立模块 v1.0
 *
 * 职责:
 *   - 欢迎页"帮我解析审计报告"药丸入口
 *   - 场景选择 (仅三表 / 三表+附注)
 *   - 文件上传卡片 (拖拽+点击，仅PDF)
 *   - 调用后端 /api/report-parse/upload + /api/report-parse/execute
 *   - 显示解析结果卡片 (含下载)
 *
 * 设计原则:
 *   1. 所有关键函数带 console.log 日志（[ReportParse] 前缀）
 *   2. 不依赖 chat-input.js 内部状态，仅通过 window.ChatInput 调用公共方法
 *   3. 暴露 window.ReportParseModule 供外部使用
 *   4. 复用 ChatUI.downloadFileCard() 统一下载卡片
 *
 * 版本: 1.0  日期: 2026-03-26
 */

'use strict';

const ReportParseModule = {

    // ── 状态 ──────────────────────────────────────────────
    _pendingFile: null,
    _uploadedFilePath: '',
    _uploadState: 'idle', // idle | uploading | uploaded | parsing
    _selectedMode: 'statements_only',

    // ──────────────────────────────────────────────────────────
    // ① 主入口 — 显示任务卡片
    // ──────────────────────────────────────────────────────────

    showTaskCard() {
        console.log('[ReportParse] showTaskCard');

        // ⭐ 清理上一个任务的全局状态（防止文件/任务串漏）
        window.ChatInput?.prepareForNewTask?.('audit');

        const chatInput = window.ChatInput;

        // 切到聊天模式
        const welcomeScreen = document.getElementById('welcome-screen');
        const isWelcomeVisible = welcomeScreen && !welcomeScreen.classList.contains('hidden');
        chatInput?.showChatMode?.();
        welcomeScreen?.classList.add('hidden');
        document.getElementById('messages-container')?.classList.remove('hidden');

        if (isWelcomeVisible) {
            window.ChatMessages?.addMessage?.('📄 帮我解析审计报告', 'user');
        }

        const cardId = 'rp-upload-' + Date.now();

        const cardHtml = `
        <div id="${cardId}" class="rp-upload-card space-y-4 p-5 rounded-2xl border border-white/20 bg-gradient-to-br from-white/10 to-white/5 oc-upload-card" style="width:600px;max-width:min(600px,92vw)">
            <!-- 标题栏 -->
            <div class="flex items-center justify-between pb-3 border-b border-white/10">
                <div class="flex items-center gap-2">
                    <span class="text-xl">📄</span>
                    <span class="font-semibold text-lg">解析审计报告</span>
                </div>
                <span class="rp-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium bg-amber-500/20 text-amber-300 border border-amber-500/30 oc-badge-amber">待上传</span>
            </div>

            <!-- 应用场景选择 -->
            <div class="space-y-2">
                <p class="text-xs text-gray-300 font-medium">选择解析场景：</p>
                <div class="flex flex-col gap-2">
                    <label class="rp-mode-option flex items-start gap-3 p-3 rounded-xl border border-white/10 hover:border-amber-400/30 cursor-pointer transition-all bg-white/5"
                           onclick="ReportParseModule._selectMode('statements_only', this)">
                        <input type="radio" name="rp-mode" value="statements_only" checked
                               class="mt-0.5 accent-amber-500">
                        <div>
                            <span class="text-sm text-white font-medium">📊 仅解析三张报表</span>
                            <p class="text-xs text-gray-400 mt-0.5">提取资产负债表(BS)、利润表(IS)、现金流量表(CF)的期末/本期数据</p>
                        </div>
                    </label>
                    <label class="rp-mode-option flex items-start gap-3 p-3 rounded-xl border border-white/10 hover:border-amber-400/30 cursor-pointer transition-all"
                           onclick="ReportParseModule._selectMode('statements_and_notes', this)">
                        <input type="radio" name="rp-mode" value="statements_and_notes"
                               class="mt-0.5 accent-amber-500">
                        <div>
                            <span class="text-sm text-white font-medium">📊 三表 + 附注解析</span>
                            <p class="text-xs text-gray-400 mt-0.5">在三表基础上，解析纯文本型审计报告附注（实收资本、固定资产等明细科目）</p>
                        </div>
                    </label>
                </div>
            </div>

            <!-- 资料清单提示（默认隐藏） -->
            <div class="rp-material-hint">
                <button class="text-xs text-gray-500 hover:text-amber-400 transition-colors flex items-center gap-1"
                        onclick="ReportParseModule._toggleMaterialHint(this)">
                    <svg class="w-3.5 h-3.5 rp-hint-arrow transition-transform" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7"/></svg>
                    📋 资料清单说明
                </button>
                <div class="rp-hint-content hidden mt-2 p-3 rounded-lg bg-white/5 border border-white/5 text-xs text-gray-400 space-y-1">
                    <p><span class="text-amber-300 font-medium">输入：</span>上年审计报告 PDF（含财务报表页的完整审计报告）</p>
                    <p><span class="text-amber-300 font-medium">输出：</span>【报告解析】时间戳.xlsx</p>
                    <ul class="list-disc list-inside ml-2 space-y-0.5">
                        <li>BS上年审定 — 资产负债表期末数</li>
                        <li>IS上年审定 — 利润表本期数</li>
                        <li>CF上年审定 — 现金流量表本期数</li>
                        <li>报告附注 — 附注明细数据（仅场景2）</li>
                    </ul>
                    <p class="text-gray-500 mt-1">💡 扫描件PDF也支持，但文本型PDF解析更快更准确。</p>
                </div>
            </div>

            <!-- 拖拽上传区 -->
            <div class="rp-drop-zone relative flex flex-col items-center justify-center gap-2 p-6 rounded-xl border-2 border-dashed border-white/20 hover:border-amber-400/40 transition-all cursor-pointer"
                 ondragover="event.preventDefault(); this.classList.add('border-amber-400/60','bg-amber-500/5')"
                 ondragleave="this.classList.remove('border-amber-400/60','bg-amber-500/5')"
                 ondrop="ReportParseModule._onDrop(event, this)"
                 onclick="this.querySelector('input[type=file]').click()">
                <input type="file" accept=".pdf" class="hidden"
                       onchange="ReportParseModule._onFileSelect(event, this.closest('.rp-drop-zone'))">
                <div class="w-10 h-10 rounded-full bg-amber-500/20 flex items-center justify-center">
                    <svg class="w-5 h-5 text-amber-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12"/>
                    </svg>
                </div>
                <span class="text-sm text-gray-200">拖拽PDF文件到此处，或点击选择</span>
                <span class="text-xs text-gray-400">仅支持 .pdf 格式（上年审计报告）</span>
            </div>

            <!-- 已选文件 -->
            <div class="rp-file-info hidden flex items-center gap-2 px-3 py-2 rounded-lg bg-white/5 text-sm">
                <span class="text-amber-400">📄</span>
                <span class="rp-file-name flex-1 text-gray-300 truncate"></span>
                <span class="rp-file-size text-xs text-gray-600"></span>
            </div>

            <!-- 提交按钮 + 开始新任务 -->
            <div class="oc-action-row">
                <div class="rp-submit-area">
                    <button onclick="ReportParseModule.submit(this)" disabled
                        class="rp-submit-btn w-full px-4 py-3 bg-gradient-to-r from-amber-600 to-orange-600 rounded-xl text-white font-semibold text-sm hover:opacity-90 transition-all flex items-center justify-center gap-2 shadow-lg shadow-amber-500/20 disabled:opacity-40 disabled:cursor-not-allowed"
                        style="border:none;cursor:pointer">
                        <span>🚀</span><span>开始解析</span>
                    </button>
                </div>
                <button type="button" onclick="ReportParseModule._startNewTask(this)" class="oc-new-task-btn">
                    <span>＋</span><span>开始新任务</span>
                </button>
            </div>
        </div>`;

        window.ChatMessages?.addMessageHTML?.(cardHtml, 'assistant');
        console.log('[ReportParse] 上传卡片已渲染:', cardId);
    },

    /** 「开始新任务」: 清空已上传文件 + 重新渲染卡片，不回欢迎页 */
    _startNewTask(btn) {
        console.log('[ReportParse] _startNewTask');
        const card = btn?.closest('.rp-upload-card');
        if (card) card.remove();
        this._pendingFiles = [];
        this._uploadedFilePaths = [];
        this._uploadState = 'idle';
        this.showTaskCard();
    },

    // ──────────────────────────────────────────────────────────
    // ② 场景选择
    // ──────────────────────────────────────────────────────────

    _selectMode(mode, label) {
        console.log('[ReportParse] 选择模式:', mode);
        this._selectedMode = mode;
        const card = label.closest('.rp-upload-card');
        if (!card) return;
        card.querySelectorAll('.rp-mode-option').forEach(opt => {
            opt.classList.remove('bg-white/5', 'border-amber-400/30');
        });
        label.classList.add('bg-white/5', 'border-amber-400/30');
    },

    // ──────────────────────────────────────────────────────────
    // ③ 资料清单展开/折叠
    // ──────────────────────────────────────────────────────────

    _toggleMaterialHint(btn) {
        const content = btn.parentElement.querySelector('.rp-hint-content');
        const arrow = btn.querySelector('.rp-hint-arrow');
        if (!content) return;
        const hidden = content.classList.toggle('hidden');
        if (arrow) arrow.style.transform = hidden ? '' : 'rotate(90deg)';
        console.log('[ReportParse] 资料清单:', hidden ? '隐藏' : '展开');
    },

    // ──────────────────────────────────────────────────────────
    // ④ 文件选择 + 上传
    // ──────────────────────────────────────────────────────────

    _onDrop(event, dropZone) {
        event.preventDefault();
        dropZone.classList.remove('border-amber-400/60', 'bg-amber-500/5');
        const files = Array.from(event.dataTransfer?.files || []);
        console.log('[ReportParse] 拖拽文件:', files.length);
        if (files.length > 0) this._handleFile(files[0], dropZone);
    },

    _onFileSelect(event, dropZone) {
        const files = Array.from(event.target.files || []);
        console.log('[ReportParse] 选择文件:', files.length);
        if (files.length > 0) this._handleFile(files[0], dropZone);
        event.target.value = '';
    },

    _handleFile(file, dropZone) {
        const ext = '.' + file.name.split('.').pop().toLowerCase();
        if (ext !== '.pdf') {
            window.ChatMessages?.addMessage?.('⚠️ 仅支持PDF文件，请上传审计报告PDF', 'assistant');
            return;
        }

        this._pendingFile = file;
        const card = dropZone.closest('.rp-upload-card');
        if (!card) return;

        // 显示文件信息
        const fileInfo = card.querySelector('.rp-file-info');
        if (fileInfo) {
            fileInfo.classList.remove('hidden');
            const nameEl = fileInfo.querySelector('.rp-file-name');
            const sizeEl = fileInfo.querySelector('.rp-file-size');
            if (nameEl) nameEl.textContent = file.name;
            if (sizeEl) sizeEl.textContent = (file.size / 1048576).toFixed(1) + 'MB';
        }

        console.log('[ReportParse] 文件就绪:', file.name);

        // 选中后立即上传
        if (this._uploadState === 'idle') {
            this._doUpload(card);
        }
    },

    async _doUpload(card) {
        if (!this._pendingFile) return;
        this._uploadState = 'uploading';
        console.log('[ReportParse] 开始上传:', this._pendingFile.name);

        const badge = card.querySelector('.rp-status-badge');
        const btn = card.querySelector('.rp-submit-btn');
        const dropZone = card.querySelector('.rp-drop-zone');

        if (badge) {
            badge.textContent = '上传中';
            badge.className = 'rp-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium bg-sky-500/20 text-sky-300 border border-sky-500/30 oc-badge-sky';
        }
        if (btn) { btn.disabled = true; btn.innerHTML = '<span>⏳</span><span>上传中...</span>'; }
        if (dropZone) { dropZone.style.pointerEvents = 'none'; dropZone.style.opacity = '0.5'; }

        const uploadProgress = this._showUploadProgress(card);
        const backendUrl = window.ChatInput?.backendUrl || '';

        try {
            // 🛡️ 前置文件大小检查（OSS 和 FormData 两条路径统一拦截）
            if (window.OSSUpload?.checkFileSizeLimit) {
                await window.OSSUpload.checkFileSizeLimit([this._pendingFile]);
            }

            // 🆕 OSS 直传：公网或大文件时绕过 CF Tunnel
            let data;
            const ossEnabled = window.OSSUpload && await window.OSSUpload.isEnabled();
            const useOSS = ossEnabled && window.OSSUpload.shouldUseOSS(this._pendingFile);

            if (useOSS) {
                data = await window.OSSUpload.uploadToModule(
                    [this._pendingFile],
                    '/api/report-parse/upload-oss',
                    (pct, text) => uploadProgress.update?.(pct, text),
                );
            } else {
                const formData = new FormData();
                formData.append('files', this._pendingFile);

                const resp = await window.utils.fetchWithAuth(`${backendUrl}/api/report-parse/upload`, {
                    method: 'POST',
                    body: formData,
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
            console.log('[ReportParse] 上传完成:', data);
            this._uploadedFilePath = data.file_path;
            this._uploadState = 'uploaded';
            uploadProgress.stop(true);

            if (badge) {
                badge.textContent = '待解析';
                badge.className = 'rp-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium bg-amber-500/20 text-amber-300 border border-amber-500/30 oc-badge-amber';
            }
            if (btn) { btn.disabled = false; btn.innerHTML = '<span>🚀</span><span>开始解析</span>'; btn.style.opacity = '1'; }

            // 持久化任务卡片信息（供历史恢复）
            window.ChatMessages?.addMessage?.('解析任务已提交', 'system', {
                type: 'report_parse_task',
                fileNames: [this._pendingFile.name],
            });

        } catch (e) {
            console.error('[ReportParse] 上传失败:', e);
            this._uploadState = 'idle';
            uploadProgress.stop(false);
            if (badge) {
                badge.textContent = '上传失败';
                badge.className = 'rp-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium bg-red-500/20 text-red-300 border border-red-500/30 oc-badge-red';
            }
            if (btn) { btn.disabled = false; btn.innerHTML = '<span>🚀</span><span>重新上传</span>'; }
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

    _showUploadProgress(card) {
        const area = card.querySelector('.rp-submit-area');
        if (!area) return { stop: () => { } };

        const existing = area.querySelector('.rp-upload-progress');
        if (existing) existing.remove();

        const div = document.createElement('div');
        div.className = 'rp-upload-progress mb-2 w-full space-y-1.5 py-0.5';
        div.innerHTML = `
            <div class="flex items-center justify-between text-xs mb-1">
                <span class="rp-up-step text-gray-300">📤 正在上传文件...</span>
                <span class="rp-up-right font-mono tabular-nums text-sky-400">0%\u00a0\u00a00.0s</span>
            </div>
            <div class="w-full rounded-full h-2 overflow-hidden" style="background:rgba(255,255,255,0.1)">
                <div class="rp-up-bar h-full rounded-full"
                     style="width:0%;background:linear-gradient(90deg,#f59e0b,#f97316);transition:width 0.35s ease"></div>
            </div>`;
        area.insertBefore(div, area.firstChild);

        const bar = div.querySelector('.rp-up-bar');
        const right = div.querySelector('.rp-up-right');
        const step = div.querySelector('.rp-up-step');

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
                        ? 'linear-gradient(90deg,#f59e0b,#f97316)'
                        : 'linear-gradient(90deg,#ef4444,#f97316)';
                }
                if (right) right.textContent = '100%\u00a0\u00a0' + elapsed + 's';
                if (step) step.textContent = success ? '✅ 上传完成！' : '❌ 上传失败';
                setTimeout(() => { div.remove(); }, 600);
            },
        };
    },

    // ──────────────────────────────────────────────────────────
    // ⑤ 执行解析
    // ──────────────────────────────────────────────────────────

    async submit(btn) {
        const card = btn.closest('.rp-upload-card');
        if (!card) return;

        if (this._uploadState === 'idle' && this._pendingFile) {
            return this._doUpload(card);
        }
        if (this._uploadState !== 'uploaded' || !this._uploadedFilePath) return;

        console.log('[ReportParse] 开始解析, 模式:', this._selectedMode);
        this._uploadState = 'parsing';

        btn.disabled = true;
        btn.innerHTML = '<span>⏳</span><span>解析中...</span>';
        btn.style.opacity = '0.6';

        const badge = card.querySelector('.rp-status-badge');
        if (badge) {
            badge.textContent = '解析中';
            badge.className = 'rp-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium bg-sky-500/20 text-sky-300 border border-sky-500/30 oc-badge-sky';
        }

        const backendUrl = window.ChatInput?.backendUrl || '';
        const estSecs = this._selectedMode === 'statements_and_notes' ? 90 : 60;

        try {
            const progress = this._startProgress(card, estSecs);

            const resp = await window.utils.fetchWithAuth(`${backendUrl}/api/report-parse/execute`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    file_path: this._uploadedFilePath,
                    mode: this._selectedMode,
                }),
            });

            // ⭐ 套餐等级不足 → 引导升级
            if (resp.status === 403) {
                progress.stop(false);
                const err = await resp.json().catch(() => ({}));
                const detail = err.detail || {};
                const planLabel = { FREE: '免费版', BASIC: '普通版', PRO: '专业版', PREMIUM: '尊享版', TEAM: '旗舰版' };
                const currentLabel = planLabel[detail.current_plan] || detail.current_plan || '免费版';
                const requiredLabel = planLabel[detail.required_plan] || '专业版';
                window.ChatMessages?.addMessage?.(
                    `您当前的套餐为「${currentLabel}」，解析审计报告功能需要「${requiredLabel}」及以上套餐。\n\n[👉 前往我的钱包升级](/wallet)`,
                    'assistant'
                );
                this._uploadState = 'uploaded';
                btn.disabled = false;
                btn.innerHTML = '<span>🚀</span><span>开始解析</span>';
                btn.style.opacity = '1';
                if (badge) {
                    badge.textContent = '待解析';
                    badge.className = 'rp-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium bg-amber-500/20 text-amber-300 border border-amber-500/30 oc-badge-amber';
                }
                return;
            }

            if (resp.status === 429) {
                progress.stop(false);
                const quota = await resp.json().catch(() => ({}));
                const msg = (quota.message || quota.detail || '')
                    .includes('频繁')
                    ? '操作太频繁了，请稍等片刻再试 ⏳'
                    : `今日解析额度已用完，明日自动恢复。\n\n也可以前往钱包购买额度包立即使用 [👉 前往我的钱包](/wallet)`;
                window.ChatMessages?.addMessage?.(msg, 'assistant');
                this._uploadState = 'uploaded';
                btn.disabled = false;
                btn.innerHTML = '<span>🚀</span><span>开始解析</span>';
                btn.style.opacity = '1';
                return;
            }

            if (!resp.ok) throw new Error(window.utils.friendlyHttpError(resp.status, '解析'));

            const result = await resp.json();
            console.log('[ReportParse] 解析结果:', result);
            progress.stop(result.success);

            if (result.success) {
                if (badge) {
                    badge.textContent = '已完成';
                    badge.className = 'rp-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium bg-green-500/20 text-green-300 border border-green-500/30 oc-badge-green';
                }
                this._showResultCard(result);

                // 持久化
                window.ChatMessages?.addMessage?.('解析完成', 'system', {
                    type: 'report_parse_result',
                    mode: result.mode,
                    bs_count: result.bs_count,
                    is_count: result.is_count,
                    cf_count: result.cf_count,
                    notes_count: result.notes_count,
                    processing_time: result.processing_time,
                    output_path: result.output_path,
                    company_name: result.company_name,
                    report_year: result.report_year,
                });
                // ⭐ 共享方法：绑定 task_id + pipelineType + autoSave
                HistoryCardRegistry.bindAndSave(result, 'report_parse');
            } else {
                if (badge) {
                    badge.textContent = '失败';
                    badge.className = 'rp-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium bg-red-500/20 text-red-300 border border-red-500/30 oc-badge-red';
                }
                window.ChatMessages?.addMessage?.(`⚠️ 解析失败: ${result.error || '未知错误'}`, 'assistant');
                this._uploadState = 'uploaded';
                btn.disabled = false;
                btn.innerHTML = '<span>🚀</span><span>重新解析</span>';
                btn.style.opacity = '1';
            }

        } catch (e) {
            console.error('[ReportParse] 解析失败:', e);
            window.ChatMessages?.addMessage?.(`⚠️ 操作失败: ${e.message}`, 'assistant');
            if (badge) {
                badge.textContent = '失败';
                badge.className = 'rp-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium bg-red-500/20 text-red-300 border border-red-500/30 oc-badge-red';
            }
            this._uploadState = 'uploaded';
            btn.disabled = false;
            btn.innerHTML = '<span>🚀</span><span>重新解析</span>';
            btn.style.opacity = '1';
        } finally {
            this._pendingFile = null;
            this._uploadedFilePath = '';
            this._uploadState = 'idle';
        }
    },

    // ──────────────────────────────────────────────────────────
    // ⑥ 进度条（非线性 + 计时）
    // ──────────────────────────────────────────────────────────

    _startProgress(card, estSecs = 15) {
        const area = card.querySelector('.rp-submit-area');
        if (!area) return { stop: () => { } };

        const steps = [
            '📄 检测PDF类型...',
            '🔍 提取财务报表...',
            '📊 解析报表数据...',
            '📝 写入Excel...',
        ];
        const stepsWithNotes = [
            '📄 检测PDF类型...',
            '🔍 提取财务报表...',
            '📊 解析报表数据...',
            '📖 解析报告附注...',
            '📝 写入Excel...',
        ];
        const activeSteps = this._selectedMode === 'statements_and_notes' ? stepsWithNotes : steps;

        area.innerHTML = `
        <div class="rp-progress w-full space-y-2 py-0.5">
            <div class="flex items-center justify-between text-xs mb-1">
                <span class="rp-progress-step text-gray-400">${activeSteps[0]}</span>
                <span class="rp-progress-pct text-amber-400 font-mono tabular-nums">0%\u00a0\u00a00.0s</span>
            </div>
            <div class="w-full rounded-full h-2 overflow-hidden" style="background:rgba(255,255,255,0.1)">
                <div class="rp-progress-bar h-full rounded-full"
                     style="width:0%;background:linear-gradient(90deg,#f59e0b,#f97316);transition:width 0.4s ease"></div>
            </div>
            <div class="rp-progress-hint text-xs text-gray-500 text-center tracking-wide">⏱ 预计约需 ${estSecs} 秒，请稍候</div>
        </div>`;

        const bar = area.querySelector('.rp-progress-bar');
        const pctEl = area.querySelector('.rp-progress-pct');
        const stepEl = area.querySelector('.rp-progress-step');
        const hintEl = area.querySelector('.rp-progress-hint');

        let val = 0, stepIdx = 0;
        const TARGET = 88, TICK = 200, INC = (TARGET / (estSecs * 1000)) * TICK;
        const startTs = Date.now();

        const timer = setInterval(() => {
            val = Math.min(val + INC + Math.random() * 0.3, TARGET);
            const elapsed = ((Date.now() - startTs) / 1000).toFixed(1);
            if (bar) bar.style.width = val.toFixed(1) + '%';
            if (pctEl) pctEl.textContent = Math.round(val) + '%\u00a0\u00a0' + elapsed + 's';
            if (hintEl && parseFloat(elapsed) > estSecs) {
                hintEl.textContent = '⏳ 文件较大，仍在处理中...';
            }
            const idx = Math.min(Math.floor((val / TARGET) * activeSteps.length), activeSteps.length - 1);
            if (idx !== stepIdx) { stepIdx = idx; if (stepEl) stepEl.textContent = activeSteps[idx]; }
        }, TICK);

        return {
            stop(success = true) {
                clearInterval(timer);
                const elapsed = ((Date.now() - startTs) / 1000).toFixed(1);
                if (bar) { bar.style.width = '100%'; bar.style.transition = 'width 0.3s ease'; }
                if (pctEl) pctEl.textContent = '100%\u00a0\u00a0' + elapsed + 's';
                if (stepEl) stepEl.textContent = success ? '✅ 解析完成！' : '❌ 解析失败';
                if (hintEl) hintEl.textContent = success ? '' : '❌ 处理失败，请重试';
                if (!success && bar) bar.style.background = 'linear-gradient(90deg,#ef4444,#f97316)';
            },
        };
    },

    // ──────────────────────────────────────────────────────────
    // ⑦ 结果卡片
    // ──────────────────────────────────────────────────────────

    _showResultCard(result) {
        console.log('[ReportParse] 显示结果卡片');

        const backendUrl = window.ChatInput?.backendUrl || '';
        const token = window.utils?.getToken?.();
        const authSuffix = token ? `&token=${token}` : '';

        const filename = (result.output_path || '').split(/[/\\]/).pop() || '【报告解析】.xlsx';
        const downloadUrl = `${backendUrl}/api/report-parse/download?path=${encodeURIComponent(result.output_path)}${authSuffix}`;

        const fileCardHtml = ChatUI.downloadFileCard({
            label: '📄 报告解析结果',
            filename: this._esc(filename),
            url: downloadUrl,
            iconColor: '#10b981',
            btnColor: '#059669',
        });

        // 统计信息
        const statItems = [
            `BS ${result.bs_count || 0} 项`,
            `IS ${result.is_count || 0} 项`,
            `CF ${result.cf_count || 0} 项`,
        ];
        if (result.notes_count > 0) {
            statItems.push(`附注 ${result.notes_count} 项`);
        }

        // 处理耗时
        const elapsed = result.processing_time || 0;
        const mins = Math.floor(elapsed / 60);
        const secs = Math.round(elapsed % 60).toString().padStart(2, '0');
        const timeStr = mins > 0 ? `${mins}:${secs}` : `${elapsed}s`;

        // 模式标签
        const modeLabel = result.mode === 'statements_and_notes' ? '三表+附注' : '仅三表';

        // 警告
        const warningsHtml = (result.warnings || []).length > 0
            ? `<div class="space-y-1 mt-3">${result.warnings.map(w =>
                `<p class="text-xs text-amber-400/80">⚠️ ${this._esc(w)}</p>`
            ).join('')}</div>`
            : '';

        // 下载有效期
        const expiryDate = (() => {
            const d = new Date();
            d.setDate(d.getDate() + 30);
            return d.toLocaleDateString('zh-CN', { year: 'numeric', month: 'long', day: 'numeric' });
        })();

        const html = `
        <div class="bg-gradient-to-b from-gray-800/50 to-gray-900/50 rounded-2xl rounded-tl-sm p-6 border border-white/10" style="width:600px;max-width:min(600px,92vw)">
            <!-- 成功图标 -->
            <div class="text-center mb-5">
                <div class="w-16 h-16 mx-auto bg-emerald-500 rounded-full flex items-center justify-center mb-4 shadow-lg shadow-emerald-500/30">
                    <svg class="w-8 h-8 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="3" d="M5 13l4 4L19 7"></path>
                    </svg>
                </div>
                <h3 class="text-xl font-bold mb-2">🎉 解析完成！</h3>
                <p class="text-sm text-gray-400 flex items-center justify-center gap-2">
                    <span class="inline-block w-2 h-2 bg-emerald-500 rounded-full"></span>
                    ${modeLabel} · ${statItems.join(' · ')} · 耗时 ${timeStr}
                </p>
                ${result.company_name ? `<p class="text-xs text-gray-500 mt-1">${this._esc(result.company_name)} (${this._esc(result.report_year)})</p>` : ''}
            </div>

            <!-- 下载卡片 -->
            <div class="flex flex-col gap-3 mb-4">
                ${fileCardHtml}
            </div>
            ${warningsHtml}

            <!-- 底部操作区: 分享 + 解析新文件 -->
            <div class="grid grid-cols-2 gap-3 mt-5 max-w-lg mx-auto">
                <button onclick="window.SharePoster?.shareAuditResult?.({company_name:'${result.company_name ? this._esc(result.company_name) : ''}',task_type:'report_parse',scene:'report_parse_complete'})" class="flex items-center justify-center gap-2 px-4 py-3 bg-emerald-600 hover:bg-emerald-500 rounded-xl text-sm text-white transition-all" style="border:none;cursor:pointer">
                    🔗 分享好友
                </button>
                <button onclick="ChatInput.resetChat()" class="flex items-center justify-center px-4 py-3 bg-white/5 hover:bg-white/10 rounded-xl border border-white/10 text-sm text-gray-400 transition-all" style="border:1px solid rgba(255,255,255,0.1);cursor:pointer">
                    + 解析新文件
                </button>
            </div>

            <!-- 下载有效期 -->
            <div class="text-xs text-gray-500 text-center mt-4 flex items-center justify-center gap-1.5">
                <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" stroke-width="1.5"><path stroke-linecap="round" stroke-linejoin="round" d="M12 6v6h4.5m4.5 0a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                下载有效期至 ${expiryDate}
            </div>
        </div>`;

        window.ChatMessages?.addBotCard?.(html);
        console.log('[ReportParse] 结果卡片已渲染');
    },

    // ──────────────────────────────────────────────────────────
    // ⑧ 历史恢复 — 只读卡片
    // ──────────────────────────────────────────────────────────

    // ──────────────────────────────────────────────────────────
    // ⑧ 历史恢复 — 只读卡片
    // ──────────────────────────────────────────────────────────

    /**
     * 恢复只读上传卡片（历史记录回放时由 chat-sidebar 调用）
     * @param {Object} meta - report_parse_task metadata
     */
    _showUploadCardReadOnly(meta) {
        const names = meta.fileNames || [];
        console.log('[ReportParse] 恢复只读上传卡:', names.length);

        const filesHtml = names.map(name => `
            <div class="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white/5 text-sm">
                <span class="text-emerald-400">📄</span>
                <span class="flex-1 text-gray-300 truncate">${this._esc(name)}</span>
            </div>`
        ).join('');

        const html = `
        <div class="rp-upload-card space-y-3 p-5 rounded-2xl border border-white/20 bg-gradient-to-br from-white/10 to-white/5 oc-upload-card" style="width:520px;max-width:min(520px,90vw)">
            <div class="flex items-center justify-between pb-3 border-b border-white/10">
                <div class="flex items-center gap-2">
                    <span class="text-xl">📄</span>
                    <span class="font-semibold text-lg">解析审计报告</span>
                </div>
                <div class="flex items-center gap-2">
                    <span class="text-xs text-gray-500">${names.length} 个文件</span>
                    <span class="px-2.5 py-0.5 rounded-full text-xs font-medium bg-green-500/20 text-green-300 border border-green-500/30 oc-badge-green">已完成</span>
                </div>
            </div>
            <div class="text-xs text-gray-400 leading-relaxed">
                <p>上传审计报告 PDF，自动解析三表+附注数据。</p>
            </div>
            <div class="space-y-1.5">${filesHtml}</div>
        </div>`;

        window.ChatMessages?.addMessageHTML?.(html, 'assistant');
    },

    _showResultCardReadOnly(meta) {
        console.log('[ReportParse] 恢复只读结果卡:', meta);

        const backendUrl = window.ChatInput?.backendUrl || '';
        const token = window.utils?.getToken?.();
        const authSuffix = token ? `&token=${token}` : '';

        const outputPath = meta.output_path || '';
        const filename = outputPath.split(/[/\\]/).pop() || '【报告解析】.xlsx';
        const downloadUrl = `${backendUrl}/api/report-parse/download?path=${encodeURIComponent(outputPath)}${authSuffix}`;

        const modeLabel = meta.mode === 'statements_and_notes' ? '三表+附注' : '仅三表';
        const statItems = [`BS ${meta.bs_count || 0}`, `IS ${meta.is_count || 0}`, `CF ${meta.cf_count || 0}`];
        if ((meta.notes_count || 0) > 0) statItems.push(`附注 ${meta.notes_count}`);

        const fileCardHtml = ChatUI.downloadFileCard({
            label: '📄 报告解析结果', filename: this._esc(filename),
            url: downloadUrl, iconColor: '#10b981', btnColor: '#059669',
        });

        const html = `
        <div class="bg-gradient-to-b from-gray-800/50 to-gray-900/50 rounded-2xl rounded-tl-sm p-5 border border-white/10" style="width:600px;max-width:min(600px,92vw)">
            <div class="flex items-center gap-2 mb-3">
                <span class="text-xl">📄</span>
                <span class="font-semibold">解析审计报告</span>
                <span class="px-2 py-0.5 rounded-full text-xs bg-green-500/20 text-green-300 border border-green-500/30 oc-badge-green">已完成</span>
            </div>
            <p class="text-xs text-gray-400 mb-3">${modeLabel} · ${statItems.join(' · ')}${meta.company_name ? ' · ' + this._esc(meta.company_name) : ''}</p>
            <div class="flex flex-col gap-3">${fileCardHtml}</div>
        </div>`;

        window.ChatMessages?.addBotCard?.(html);
    },

    // ──────────────────────────────────────────────────────────
    // ⑨ 工具函数
    // ──────────────────────────────────────────────────────────

    _esc(s) {
        if (!s) return '';
        const d = document.createElement('div');
        d.textContent = s;
        return d.innerHTML;
    },
};

// 挂载到 window
window.ReportParseModule = ReportParseModule;

// 兼容 ChatInput 代理
if (window.ChatInput) {
    window.ChatInput.showReportParseTaskCard = () => ReportParseModule.showTaskCard();
}
document.addEventListener('DOMContentLoaded', () => {
    if (window.ChatInput && !window.ChatInput.showReportParseTaskCard) {
        window.ChatInput.showReportParseTaskCard = () => ReportParseModule.showTaskCard();
    }
});
