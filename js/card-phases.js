/**
 * card-phases.js — 四阶段渲染器 v1.0
 * ====================================
 * 为 CardPipeline 提供 Upload / Confirm / Progress / Result 四个标准阶段的
 * HTML 渲染 + 事件绑定 + 状态管理。
 *
 * 加载顺序：必须在 card-pipeline.js 之后
 * 版本: 1.0  日期: 2026-03-28
 */

'use strict';

const CardPhases = {

    // ================================================================
    //  UPLOAD 阶段 — 拖拽/选择/上传文件
    // ================================================================
    renderUpload(inst) {
        const cfg = inst.config;
        const up = cfg.upload || {};
        const color = cfg.color || 'emerald';
        const cardId = `cp-upload-${inst.id}`;

        const hints = up.hints || [];
        const hintsHtml = hints.length > 0
            ? `<div class="text-xs text-gray-300 space-y-1 leading-relaxed">
                <p>支持以下场景（自动识别）：</p>
                <ul class="list-disc list-inside space-y-0.5 text-gray-300">
                    ${hints.map(h => `<li>${h}</li>`).join('')}
                </ul>
               </div>`
            : '';

        const hintText = up.hint || '拖拽文件到此处，或点击选择';
        const acceptText = up.acceptText || '推荐 .xls / .xlsx';

        const cardHtml = `
        <div id="${cardId}" class="cp-upload-card space-y-4 p-5 rounded-2xl border border-white/20 bg-gradient-to-br from-white/10 to-white/5 oc-upload-card" style="width:600px;max-width:min(600px,92vw)" data-instance="${inst.id}">
            <!-- 标题栏 -->
            <div class="flex items-center justify-between pb-3 border-b border-white/10">
                <div class="flex items-center gap-2">
                    <span class="text-xl">${cfg.icon}</span>
                    <span class="font-semibold text-lg">${cfg.title}</span>
                </div>
                <span class="cp-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium bg-${color}-500/20 text-${color}-300 border border-${color}-500/30 oc-badge-${color}">待上传</span>
            </div>

            ${hintsHtml}

            <!-- 拖拽上传区 -->
            <div class="cp-drop-zone relative flex flex-col items-center justify-center gap-2 p-6 rounded-xl border-2 border-dashed border-white/20 hover:border-${color}-400/40 transition-all cursor-pointer"
                 ondragover="event.preventDefault(); this.classList.add('border-${color}-400/60','bg-${color}-500/5')"
                 ondragleave="this.classList.remove('border-${color}-400/60','bg-${color}-500/5')"
                 ondrop="CardPhases._onDrop(event, '${inst.id}')"
                 onclick="this.querySelector('input[type=file]').click()">
                <input type="file" multiple class="hidden"
                       accept="${(up.accept || []).join(',')}"
                       onchange="CardPhases._onFileSelect(event, '${inst.id}')">
                <div class="w-10 h-10 rounded-full bg-${color}-500/20 flex items-center justify-center">
                    <svg class="w-5 h-5 text-${color}-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12"/>
                    </svg>
                </div>
                <span class="text-sm text-gray-200">${hintText}</span>
                <span class="text-xs text-gray-400">${acceptText}</span>
            </div>

            <!-- 已选文件列表 -->
            <div class="cp-file-list hidden space-y-1.5 max-h-40 overflow-y-auto"></div>

            <!-- 上传进度条 -->
            <div class="cp-upload-progress hidden">
                <div class="w-full bg-gray-700 rounded-full h-1.5">
                    <div class="cp-progress-bar bg-${color}-500 h-1.5 rounded-full transition-all" style="width:0%"></div>
                </div>
                <p class="text-xs text-gray-400 mt-1 cp-progress-text">上传中...</p>
            </div>

            <!-- 提交按钮 + 开始新任务 -->
            <div class="oc-action-row">
                <div class="cp-submit-area">
                    <button onclick="CardPhases._onSubmit('${inst.id}')" disabled
                        class="cp-submit-btn w-full px-4 py-3 bg-gradient-to-r from-${color}-600 to-teal-600 rounded-xl text-white font-semibold text-sm hover:opacity-90 transition-all flex items-center justify-center gap-2 shadow-lg shadow-${color}-500/20 disabled:opacity-40 disabled:cursor-not-allowed"
                        style="border:none;cursor:pointer">
                        <span>🚀</span><span>${up.submitText || '开始处理'}</span>
                    </button>
                </div>
                <button type="button" onclick="CardPhases._startNewTask(this)" class="oc-new-task-btn">
                    <span>＋</span><span>开始新任务</span>
                </button>
            </div>
        </div>`;

        window.ChatMessages?.addMessageHTML?.(cardHtml, 'assistant');
        console.log(`[CardPhases] Upload 卡片已渲染: ${cardId}`);
    },

    /** 「开始新任务」: 清空已上传文件 + 重新渲染 upload 阶段，不回欢迎页 */
    _startNewTask(btn) {
        console.log('[CardPhases] _startNewTask');
        const card = btn?.closest('.cp-upload-card');
        const instanceId = card?.dataset?.instance;
        if (card) card.remove();
        if (!instanceId || !window.CardPipeline?.getInstance) return;
        const inst = window.CardPipeline.getInstance(instanceId);
        if (!inst) return;
        // 重置该实例的上传状态
        inst.uploadFiles = [];
        inst.uploadedPaths = [];
        inst.uploadState = 'idle';
        this.renderUpload(inst);
    },

    // ──── Upload 事件处理 ────

    async _onDrop(event, instanceId) {
        event.preventDefault();
        const dropZone = event.currentTarget;
        const color = this._getColor(instanceId);
        dropZone.classList.remove(`border-${color}-400/60`, `bg-${color}-500/5`);
        const files = window.DropZoneHelper
            ? await window.DropZoneHelper.extractFiles(event.dataTransfer)
            : Array.from(event.dataTransfer?.files || []);
        console.log(`[CardPhases] 拖拽文件: ${files.length}`);
        this._addFiles(instanceId, files);
    },

    _onFileSelect(event, instanceId) {
        const files = Array.from(event.target.files || []);
        console.log(`[CardPhases] 选择文件: ${files.length}`);
        this._addFiles(instanceId, files);
        event.target.value = '';
    },

    _addFiles(instanceId, files) {
        const inst = CardPipeline.getInstance(instanceId);
        if (!inst) return;

        const up = inst.config.upload || {};
        const accept = up.accept || ['.xls', '.xlsx', '.xlsm', '.zip'];

        const valid = files.filter(f => {
            const ext = '.' + f.name.split('.').pop().toLowerCase();
            return accept.some(a => a.toLowerCase() === ext);
        });

        if (valid.length < files.length) {
            const skipped = files.length - valid.length;
            window.ChatMessages?.addMessage?.(`⚠️ 已跳过 ${skipped} 个不支持的文件`, 'assistant');
        }

        // 去重追加
        for (const f of valid) {
            const exists = inst.state.pendingFiles.some(p => p.name === f.name && p.size === f.size);
            if (!exists) inst.state.pendingFiles.push(f);
        }

        // 限制数量
        const max = up.maxFiles || 50;
        if (inst.state.pendingFiles.length > max) {
            inst.state.pendingFiles = inst.state.pendingFiles.slice(0, max);
            window.ChatMessages?.addMessage?.(`⚠️ 最多支持 ${max} 个文件`, 'assistant');
        }

        this._renderFileList(instanceId);

        // 选中后自动上传 (如果配置了 autoUpload)
        if (valid.length > 0 && (up.autoUpload !== false) && inst.state._uploadState !== 'uploading') {
            this._doUpload(instanceId);
        }
    },

    _renderFileList(instanceId) {
        const inst = CardPipeline.getInstance(instanceId);
        if (!inst) return;

        const card = document.querySelector(`[data-instance="${instanceId}"]`);
        if (!card) return;

        const listEl = card.querySelector('.cp-file-list');
        if (!listEl) return;

        const files = inst.state.pendingFiles;
        if (files.length === 0) {
            listEl.classList.add('hidden');
            listEl.innerHTML = '';
            return;
        }

        listEl.classList.remove('hidden');
        const color = inst.config.color || 'emerald';
        const canRemove = inst.state._uploadState !== 'uploading';

        listEl.innerHTML = files.map((f, i) => {
            const sizeMB = (f.size / 1048576).toFixed(1);
            const ext = f.name.split('.').pop().toLowerCase();
            const isZip = ['zip', 'rar', '7z'].includes(ext);
            const icon = isZip ? '📦' : '📄';
            const removeBtn = canRemove
                ? `<button class="text-gray-600 hover:text-red-400 transition-colors text-xs" onclick="CardPhases._removeFile('${instanceId}', ${i})">&times;</button>`
                : '';
            return `
            <div class="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white/5 text-sm">
                <span class="text-${color}-400">${icon}</span>
                <span class="flex-1 text-gray-300 truncate">${CardPipeline._esc(f.name)}</span>
                <span class="text-xs text-gray-600">${sizeMB}MB</span>
                ${removeBtn}
            </div>`;
        }).join('');
    },

    _removeFile(instanceId, index) {
        const inst = CardPipeline.getInstance(instanceId);
        if (!inst || inst.state._uploadState === 'uploading') return;
        inst.state.pendingFiles.splice(index, 1);
        this._renderFileList(instanceId);
    },

    // ──── Upload 上传逻辑 ────

    async _doUpload(instanceId) {
        const inst = CardPipeline.getInstance(instanceId);
        if (!inst || inst.state.pendingFiles.length === 0) return;

        inst.state._uploadState = 'uploading';
        const card = document.querySelector(`[data-instance="${instanceId}"]`);
        if (!card) return;

        const color = inst.config.color || 'emerald';
        const badge = card.querySelector('.cp-status-badge');
        const btn = card.querySelector('.cp-submit-btn');
        const dropZone = card.querySelector('.cp-drop-zone');
        const progressEl = card.querySelector('.cp-upload-progress');
        const progressBar = card.querySelector('.cp-progress-bar');
        const progressText = card.querySelector('.cp-progress-text');

        // 更新 UI: 上传中
        if (badge) {
            badge.textContent = '上传中';
            badge.className = `cp-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium bg-sky-500/20 text-sky-300 border border-sky-500/30 oc-badge-sky`;
        }
        if (btn) { btn.disabled = true; }
        if (dropZone) { dropZone.style.pointerEvents = 'none'; dropZone.style.opacity = '0.5'; }
        if (progressEl) { progressEl.classList.remove('hidden'); }

        // 模拟进度条
        let pct = 0;
        const progressTimer = setInterval(() => {
            pct = Math.min(pct + Math.random() * 8 + 2, 88);
            if (progressBar) progressBar.style.width = pct + '%';
        }, 300);

        const apiUrl = inst.config.upload.apiUrl;
        const backendUrl = inst.state.backendUrl;

        try {
            const formData = new FormData();
            for (const f of inst.state.pendingFiles) {
                formData.append('files', f);
            }

            const resp = await window.utils.fetchWithAuth(`${backendUrl}${apiUrl}`, {
                method: 'POST', body: formData,
            });

            clearInterval(progressTimer);

            if (!resp.ok) {
                if (await window.utils.handlePipelineError(resp)) return;
                const errBody = await resp.json().catch(() => ({}));
                throw new Error(errBody.detail || window.utils.friendlyHttpError(resp.status, '上传'));
            }

            const data = await resp.json();
            if (progressBar) progressBar.style.width = '100%';
            if (progressText) progressText.textContent = '上传完成';

            // 存储上传结果
            inst.state.uploadedPaths = data.uploaded_files || data.files || [];
            inst.state.uploadResult = data;
            inst.state._uploadState = 'uploaded';

            // 更新 UI: 上传完成
            if (badge) {
                badge.textContent = '已就绪';
                badge.className = `cp-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium bg-${color}-500/20 text-${color}-300 border border-${color}-500/30 oc-badge-${color}`;
            }
            if (btn) { btn.disabled = false; }

            console.log(`[CardPhases] 上传完成, 文件数: ${inst.state.uploadedPaths.length}`);

            // 触发钩子
            if (inst.config.onUploadDone) {
                inst.config.onUploadDone(inst, data);
            }

        } catch (err) {
            clearInterval(progressTimer);
            console.error('[CardPhases] 上传失败:', err);
            inst.state._uploadState = 'idle';

            if (badge) {
                badge.textContent = '上传失败';
                badge.className = `cp-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium bg-red-500/20 text-red-300 border border-red-500/30 oc-badge-red`;
            }
            if (dropZone) { dropZone.style.pointerEvents = ''; dropZone.style.opacity = ''; }
            if (progressEl) { progressEl.classList.add('hidden'); }

            window.ChatMessages?.addMessage?.(`❌ 上传失败: ${err.message}`, 'assistant');
        }
    },

    _onSubmit(instanceId) {
        const inst = CardPipeline.getInstance(instanceId);
        if (!inst) return;

        console.log(`[CardPhases] 提交: ${inst.flowId}`);

        // 如果有前置钩子
        if (inst.config.onBeforeSubmit) {
            const pass = inst.config.onBeforeSubmit(inst);
            if (pass === false) return;
        }

        // 推进到下一阶段
        CardPipeline.advance(instanceId);
    },

    // ================================================================
    //  CONFIRM 阶段 — 确认启动
    // ================================================================
    renderConfirm(inst) {
        const cfg = inst.config;
        const confirm = cfg.confirm || {};
        const color = cfg.color || 'blue';
        const cardId = `cp-confirm-${inst.id}`;

        const message = confirm.message || `即将开始${cfg.title}，确认启动吗？`;
        const btnText = confirm.btnText || `🚀 开始${cfg.title}`;

        // 如果设置 autoStart，直接跳过
        if (confirm.autoStart) {
            CardPipeline.advance(inst.id);
            return;
        }

        const warningHtml = confirm.warning
            ? `<div class="flex items-start gap-2 p-3 rounded-lg bg-amber-500/10 border border-amber-500/20">
                <span class="text-amber-400">⚠️</span>
                <span class="text-xs text-amber-200">${confirm.warning}</span>
               </div>`
            : '';

        const cardHtml = `
        <div id="${cardId}" class="cp-confirm-card space-y-4 p-5 rounded-2xl border border-white/20 bg-gradient-to-br from-white/10 to-white/5 oc-upload-card" style="width:600px;max-width:min(600px,92vw)" data-instance="${inst.id}">
            <div class="flex items-center gap-2 pb-3 border-b border-white/10">
                <span class="text-xl">${cfg.icon}</span>
                <span class="font-semibold text-lg">${cfg.title}</span>
                <span class="px-2.5 py-0.5 rounded-full text-xs font-medium bg-${color}-500/20 text-${color}-300 border border-${color}-500/30 oc-badge-${color}">待确认</span>
            </div>

            <p class="text-sm text-gray-300">${message}</p>
            ${warningHtml}

            <button onclick="CardPipeline.advance('${inst.id}')"
                class="w-full px-4 py-3 bg-gradient-to-r from-${color}-600 to-teal-600 rounded-xl text-white font-semibold text-sm hover:opacity-90 transition-all flex items-center justify-center gap-2 shadow-lg"
                style="border:none;cursor:pointer">
                ${btnText}
            </button>
        </div>`;

        window.ChatMessages?.addMessageHTML?.(cardHtml, 'assistant');
    },

    // ================================================================
    //  PROGRESS 阶段 — 进度 + 轮询
    // ================================================================
    renderProgress(inst) {
        const cfg = inst.config;
        const prog = cfg.progress || {};
        const color = cfg.color || 'blue';
        const cardId = `cp-progress-${inst.id}`;
        const steps = prog.steps || ['处理中'];

        // 构建步骤指示器（复用 ChatUI.steps）
        const stepsData = steps.map((s, i) => ({
            label: s,
            state: i === 0 ? 'running' : 'pending'
        }));
        const stepsHtml = window.ChatUI?.steps?.(stepsData, { id: `cp-steps-${inst.id}` }) || '';

        const cardHtml = `
        <div id="${cardId}" class="cp-progress-card space-y-4 p-5 rounded-2xl border border-white/20 bg-gradient-to-br from-white/10 to-white/5 oc-upload-card" style="width:600px;max-width:min(600px,92vw)" data-instance="${inst.id}">
            <div class="flex items-center justify-between pb-3 border-b border-white/10">
                <div class="flex items-center gap-2">
                    <span class="text-xl">${cfg.icon}</span>
                    <span class="font-semibold text-lg">${cfg.title}</span>
                </div>
                <span class="cp-progress-badge px-2.5 py-0.5 rounded-full text-xs font-medium bg-${color}-500/20 text-${color}-300 border border-${color}-500/30 animate-pulse oc-badge-${color}">处理中</span>
            </div>

            ${stepsHtml}

            <!-- 进度条 -->
            <div class="w-full bg-gray-700 rounded-full h-2">
                <div class="cp-main-progress-bar bg-gradient-to-r from-${color}-500 to-teal-500 h-2 rounded-full transition-all duration-500" style="width:5%"></div>
            </div>

            <!-- 日志流 -->
            <div class="cp-log-list space-y-1 max-h-48 overflow-y-auto text-xs font-mono" id="cp-logs-${inst.id}"></div>

            <!-- 计时器 -->
            <div class="cp-timer text-xs text-gray-500 text-right">耗时: 0s</div>
        </div>`;

        window.ChatMessages?.addMessageHTML?.(cardHtml, 'assistant');

        // 启动计时器
        inst.state._progressStartTime = Date.now();
        inst.state._timerInterval = setInterval(() => {
            const el = document.querySelector(`#${cardId} .cp-timer`);
            if (el) {
                const sec = Math.floor((Date.now() - inst.state._progressStartTime) / 1000);
                el.textContent = `耗时: ${sec}s`;
            }
        }, 1000);

        // 启动日志动画
        this._startLogAnimation(inst);

        // 启动后端任务 + 轮询
        this._executeAndPoll(inst);
    },

    _startLogAnimation(inst) {
        const logs = inst.config.progress?.logs || [];
        if (logs.length === 0) return;

        const logContainer = document.getElementById(`cp-logs-${inst.id}`);
        if (!logContainer) return;

        logs.forEach(entry => {
            setTimeout(() => {
                if (!logContainer.isConnected) return;
                const line = document.createElement('div');
                line.className = 'flex items-center gap-2 text-gray-400 message-fade-in';
                line.innerHTML = `<span class="text-${inst.config.color || 'emerald'}-400">▸</span> ${CardPipeline._esc(entry.log)}`;
                logContainer.appendChild(line);
                logContainer.scrollTop = logContainer.scrollHeight;
            }, entry.time);
        });
    },

    async _executeAndPoll(inst) {
        const prog = inst.config.progress || {};
        const backendUrl = inst.state.backendUrl;
        const steps = prog.steps || [];
        const cardId = `cp-progress-${inst.id}`;

        try {
            // 1. 启动任务
            const startUrl = prog.apiUrl;
            const startBody = prog.buildStartBody
                ? prog.buildStartBody(inst)
                : { files: inst.state.uploadedPaths, ...(inst.state.uploadResult || {}) };

            const startResp = await window.utils.fetchWithAuth(`${backendUrl}${startUrl}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(startBody),
            });

            if (!startResp.ok) {
                if (await window.utils.handlePipelineError(startResp)) return;
                const errBody = await startResp.json().catch(() => ({}));
                throw new Error(errBody.detail || window.utils.friendlyHttpError(startResp.status));
            }
            const startData = await startResp.json();
            inst.state.taskId = startData.task_id || startData.taskId;

            // 2. 轮询
            const pollUrlTpl = prog.pollUrl;
            const pollInterval = prog.pollInterval || 2000;

            const poll = async () => {
                if (!document.querySelector(`#${cardId}`)) {
                    clearInterval(inst.state._pollTimer);
                    return;
                }

                const pollUrl = pollUrlTpl.replace('{taskId}', inst.state.taskId);
                try {
                    const resp = await window.utils.fetchWithAuth(`${backendUrl}${pollUrl}`);
                    if (!resp.ok) return;
                    const data = await resp.json();

                    // 更新进度条
                    const pct = data.progress || data.percent || 0;
                    const bar = document.querySelector(`#${cardId} .cp-main-progress-bar`);
                    if (bar) bar.style.width = Math.min(pct, 100) + '%';

                    // 更新步骤状态
                    const currentStep = data.step || data.current_step || 0;
                    if (currentStep > 0 && steps.length > 0) {
                        this._updateStepIndicator(inst, currentStep);
                    }

                    // 添加服务端日志
                    if (data.log || data.message) {
                        this._addServerLog(inst, data.log || data.message);
                    }

                    // 完成
                    const status = data.status || '';
                    if (status === 'completed' || status === 'done' || status === 'success') {
                        clearInterval(inst.state._pollTimer);
                        clearInterval(inst.state._timerInterval);

                        // 更新 UI
                        if (bar) bar.style.width = '100%';
                        const badge = document.querySelector(`#${cardId} .cp-progress-badge`);
                        if (badge) {
                            badge.textContent = '已完成';
                            badge.classList.remove('animate-pulse');
                            badge.className = badge.className.replace(/bg-\w+-500\/20/g, 'bg-green-500/20')
                                .replace(/text-\w+-300/g, 'text-green-300')
                                .replace(/border-\w+-500\/30/g, 'border-green-500/30');
                        }

                        // 全部步骤标记完成
                        this._updateStepIndicator(inst, steps.length);

                        // 存储结果
                        inst.state.taskResult = data;

                        // 触发钩子
                        if (inst.config.onTaskDone) {
                            inst.config.onTaskDone(inst, data);
                        }

                        // 推进到下一阶段
                        setTimeout(() => CardPipeline.advance(inst.id), 800);
                        return;
                    }

                    // 失败
                    if (status === 'failed' || status === 'error') {
                        clearInterval(inst.state._pollTimer);
                        clearInterval(inst.state._timerInterval);
                        const badge = document.querySelector(`#${cardId} .cp-progress-badge`);
                        if (badge) {
                            badge.textContent = '失败';
                            badge.classList.remove('animate-pulse');
                            badge.className = badge.className.replace(/bg-\w+-500\/20/g, 'bg-red-500/20')
                                .replace(/text-\w+-300/g, 'text-red-300');
                        }
                        this._addServerLog(inst, `❌ ${data.error || '任务失败'}`, 'error');
                    }

                } catch (pollErr) {
                    console.warn('[CardPhases] 轮询异常:', pollErr.message);
                }
            };

            inst.state._pollTimer = setInterval(poll, pollInterval);
            poll(); // 立即执行一次

        } catch (err) {
            console.error('[CardPhases] 启动任务失败:', err);
            clearInterval(inst.state._timerInterval);
            window.ChatMessages?.addMessage?.(`❌ 启动失败: ${err.message}`, 'assistant');
        }
    },

    _updateStepIndicator(inst, currentStep) {
        const stepsEl = document.getElementById(`cp-steps-${inst.id}`);
        if (!stepsEl) return;

        const items = stepsEl.querySelectorAll('.step-item');
        items.forEach((item, i) => {
            const dot = item.querySelector('div');
            if (!dot) return;
            if (i + 1 < currentStep) {
                dot.className = 'w-6 h-6 mx-auto mb-1 rounded-full bg-green-500 flex items-center justify-center';
            } else if (i + 1 === currentStep) {
                dot.className = 'w-6 h-6 mx-auto mb-1 rounded-full bg-blue-500 step-running flex items-center justify-center';
            }
            // 已是 pending 的不用改
        });
    },

    _addServerLog(inst, message, type) {
        const logContainer = document.getElementById(`cp-logs-${inst.id}`);
        if (!logContainer || !logContainer.isConnected) return;

        const color = type === 'error' ? 'red' : (inst.config.color || 'emerald');
        const icon = type === 'error' ? '✗' : '▸';
        const line = document.createElement('div');
        line.className = `flex items-center gap-2 text-gray-400 message-fade-in`;
        line.innerHTML = `<span class="text-${color}-400">${icon}</span> ${CardPipeline._esc(message)}`;
        logContainer.appendChild(line);
        logContainer.scrollTop = logContainer.scrollHeight;
    },

    // ================================================================
    //  RESULT 阶段 — 文件下载卡片
    // ================================================================
    renderResult(inst) {
        const cfg = inst.config;
        const res = cfg.result || {};
        const taskResult = inst.state.taskResult || {};
        const color = cfg.color || 'blue';
        const cardId = `cp-result-${inst.id}`;
        const backendUrl = inst.state.backendUrl;
        const taskId = inst.state.taskId;

        // 企业名/文件显示名
        const displayName = taskResult.company_name || taskResult.display_name || '';

        // 从后端结果中获取可下载文件
        const outputFiles = taskResult.output_files || taskResult.files || [];

        // 构建文件卡片
        const fileCardsHtml = this._buildResultFileCards(inst, outputFiles, backendUrl, taskId, displayName);

        // 统计信息
        const statsHtml = taskResult.stats
            ? `<div class="text-xs text-gray-400 space-y-1 mt-2">
                ${Object.entries(taskResult.stats).map(([k, v]) => `<div class="flex justify-between"><span>${k}</span><span class="text-white">${v}</span></div>`).join('')}
               </div>`
            : '';

        const cardHtml = `
        <div id="${cardId}" class="cp-result-card space-y-4 p-5 rounded-2xl border border-white/20 bg-gradient-to-br from-white/10 to-white/5 oc-upload-card" style="width:600px;max-width:min(600px,92vw)" data-instance="${inst.id}">
            <div class="flex items-center justify-between pb-3 border-b border-white/10">
                <div class="flex items-center gap-2">
                    <span class="text-xl">✅</span>
                    <span class="font-semibold text-lg">${cfg.title} — 完成</span>
                </div>
                <span class="px-2.5 py-0.5 rounded-full text-xs font-medium bg-green-500/20 text-green-300 border border-green-500/30 oc-badge-green">已完成</span>
            </div>

            ${displayName ? `<p class="text-sm text-gray-300">${CardPipeline._esc(displayName)}</p>` : ''}

            <div class="space-y-3">
                ${fileCardsHtml}
            </div>

            ${statsHtml}
        </div>`;

        window.ChatMessages?.addMessageHTML?.(cardHtml, 'assistant');

        // 触发钩子
        if (inst.config.onResultShown) {
            inst.config.onResultShown(inst);
        }
    },

    _buildResultFileCards(inst, outputFiles, backendUrl, taskId, displayName) {
        const fileTypes = inst.config.result?.fileTypes || [];

        // 如果配置了 fileTypes 映射，以配置为准构建
        if (fileTypes.length > 0 && outputFiles.length > 0) {
            return outputFiles.map(file => {
                const ft = fileTypes.find(t => t.type === file.type || t.type === file.file_type);
                if (!ft) return ''; // 未定义的类型不显示

                const url = file.url || `${backendUrl}/api/download/${taskId}/${file.filename || file.name}`;
                const filename = file.filename || file.name || ft.label;

                // 预览按钮
                const previewBtn = ft.previewable
                    ? `<button onclick="CardPhases._previewFile('${inst.id}', '${CardPipeline._esc(url)}', '${CardPipeline._esc(filename)}')"
                         class="flex-shrink-0 w-10 h-10 flex items-center justify-center rounded-lg bg-white/10 hover:bg-white/20 transition-all" title="预览">
                        👁
                       </button>`
                    : '';

                return window.ChatUI?.downloadFileCard?.({
                    label: ft.label,
                    filename: filename,
                    url: url,
                    iconColor: this._colorToHex(ft.color || inst.config.color),
                    btnColor: this._colorToHex(ft.color || inst.config.color),
                }) || '';
            }).join('');
        }

        // 兜底：直接渲染后端返回的文件列表
        return outputFiles.map(file => {
            const url = file.url || `${backendUrl}/api/download/${taskId}/${file.filename || file.name}`;
            return window.ChatUI?.downloadFileCard?.({
                label: file.label || file.name || '输出文件',
                filename: file.filename || file.name,
                url: url,
                iconColor: this._colorToHex(inst.config.color),
                btnColor: this._colorToHex(inst.config.color),
            }) || '';
        }).join('');
    },

    _previewFile(instanceId, url, filename) {
        // 优先委托给 ChatResult 的统一预览
        if (window.ChatResult?.openFilePreview) {
            const inst = CardPipeline.getInstance(instanceId);
            window.ChatResult.openFilePreview(inst?.state?.taskId, null, filename, { url });
        } else {
            window.open(url, '_blank');
        }
    },

    // ──── 工具函数 ────

    _getColor(instanceId) {
        const inst = CardPipeline.getInstance(instanceId);
        return inst?.config?.color || 'emerald';
    },

    _colorToHex(color) {
        const map = {
            emerald: '#10b981', green: '#22c55e', sky: '#0ea5e9',
            blue: '#3b82f6', indigo: '#6366f1', purple: '#a855f7',
            amber: '#f59e0b', orange: '#f97316', red: '#ef4444',
            teal: '#14b8a6',
        };
        return map[color] || '#3b82f6';
    },
};

window.CardPhases = CardPhases;
