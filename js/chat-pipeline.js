/**
 * OpenCPAi Chat 流水线通用层
 * chat-pipeline.js
 * ================================
 * 职责：配额检查、通用任务轮询、评价组件、委托分发
 * 版本: 3.0.0 - P4 模块化拆分（通用层）
 * 拆分模块: audit-pipeline.js / preaudit-pipeline.js / tax-pipeline.js / rd-pipeline.js
 * ================================
 */

const ChatPipeline = {
    // ========== 配置 ==========
    get backendUrl() {
        return window.CONFIG?.backendUrl || '';
    },
    pollInterval: 2000,

    // ========== 取消当前任务 ==========
    async cancelCurrentTask() {
        // 找到当前正在轮询的任务ID
        const taskId = this._pollState ? Object.keys(this._pollState)[0] : null;
        if (!taskId) {
            console.warn('[ChatPipeline] cancelCurrentTask: 没有正在运行的任务');
            return;
        }

        const btn = document.getElementById('cancel-task-btn');
        if (btn) {
            btn.disabled = true;
            btn.textContent = '取消中...';
            btn.classList.add('text-red-400');
            btn.classList.remove('text-gray-500');
        }

        try {
            const response = await window.utils.fetchWithAuth(
                `${this.backendUrl}/api/task-history/${taskId}/cancel`,
                { method: 'POST' }
            );
            if (response.ok) {
                console.log('[ChatPipeline] 任务已取消:', taskId);
                // 停止轮询
                delete this._pollState[taskId];
                // 重置处理状态
                const pageState = window.ChatPage?.state;
                if (pageState) pageState.isProcessing = false;
                // 隐藏进度卡片
                if (window.ChatProgress?.hide) window.ChatProgress.hide();
                // 显示取消消息
                if (window.ChatMessages?.addMessage) {
                    window.ChatMessages.addMessage('⚠️ 任务已取消，您可以重新提交。', 'assistant');
                }
                // 刷新侧边栏
                try { window.dispatchEvent(new Event('opencpai:task-completed')); } catch (_) { }
            } else {
                const data = await response.json().catch(() => ({}));
                const errMsg = data.detail || '取消失败';
                if (window.ChatMessages?.addMessage) {
                    window.ChatMessages.addMessage(`⚠️ 取消失败：${errMsg}`, 'assistant');
                }
                if (btn) {
                    btn.disabled = false;
                    btn.textContent = '取消';
                    btn.classList.remove('text-red-400');
                    btn.classList.add('text-gray-500');
                }
            }
        } catch (error) {
            console.error('[ChatPipeline] cancelCurrentTask error:', error);
            if (btn) {
                btn.disabled = false;
                btn.textContent = '取消';
                btn.classList.remove('text-red-400');
                btn.classList.add('text-gray-500');
            }
        }
    },

    // ========== 检查配额 ==========
    async checkQuotaBeforeStart(action) {
        console.log('[ChatPipeline] checkQuotaBeforeStart called, action:', action);
        const isLoggedIn = window.ChatAuth?.isLoggedIn ?? false;
        if (!isLoggedIn) {
            return { allowed: true };
        }

        // 使用新的配额检查API
        if (window.membership?.checkQuotaV2) {
            const quotaAction = action || window.membership.QuotaActions.GENERATE_WORKPAPER;
            const result = await window.membership.checkQuotaV2(quotaAction);
            return result;
        }

        // 降级到旧API
        if (window.membership?.checkQuota) {
            return await window.membership.checkQuota(1);
        }

        return { allowed: true };
    },

    // ========== 通用任务状态轮询 ==========
    async pollTaskStatus(taskId, taskType) {
        console.log('[ChatPipeline] pollTaskStatus called, taskId:', taskId, 'taskType:', taskType);
        const state = window.ChatState?.state || window.ChatPage?.state;

        if (!this._pollState) {
            this._pollState = {};
        }
        this._pollState[taskId] = { taskType, lastStep: '', wasQueued: false };

        // 显示简易进度（queued 状态先不显示，等 running 再显示）
        if (!document.getElementById('progress-card') && window.ChatProgress?.show) {
            const typeMap = { 'tax_audit': 'tax', 'quick_preaudit': 'preaudit', 'audit': 'audit', 'audit_and_tax': 'audit_and_tax' };
            window.ChatProgress.show(typeMap[taskType] || 'audit');
        }
        if (window.ChatProgress?.startTimer) {
            window.ChatProgress.startTimer();
        }

        this._doPollTaskStatus(taskId);
    },

    async _doPollTaskStatus(taskId) {
        const pollState = this._pollState?.[taskId];
        if (!pollState) return;

        try {
            const response = await window.utils.fetchWithAuth(`${this.backendUrl}/api/status/${taskId}`);

            // 401 → token 过期
            if (response.status === 401) {
                console.warn('[ChatPipeline._doPollTaskStatus] 401 unauthorized，停止轮询');
                delete this._pollState[taskId];
                if (window.ChatProgress?.hide) window.ChatProgress.hide();
                if (window.ChatMessages?.addMessage) {
                    window.ChatMessages.addMessage('⚠️ 登录已过期，请刷新页面重新登录后继续。', 'assistant');
                }
                return;
            }

            const data = await response.json();
            const terminalFailedStatuses = new Set(['failed', 'not_found', 'error', 'cancelled', 'timeout', 'unknown']);

            // 显示后端返回的步骤
            if (data.current_step && data.current_step !== pollState.lastStep) {
                pollState.lastStep = data.current_step;
                if (window.ChatProgress?.addLogLine) {
                    window.ChatProgress.addLogLine(`🔄 ${data.current_step}`, 'info');
                }
            }

            // 更新进度条
            if (data.progress) {
                const bar = document.getElementById('progress-bar');
                const percent = document.getElementById('progress-percent');
                if (bar) bar.style.width = `${data.progress}%`;
                if (percent) percent.textContent = `${data.progress}%`;
            }

            // ========== 排队状态处理 ==========
            if (data.status === 'queued') {
                pollState.wasQueued = true;
                const pos = data.queue_position || 0;
                const queueMsg = pos > 1
                    ? `⏳ 排队中，前方还有 ${pos - 1} 个任务...`
                    : '⏳ 即将开始处理...';

                // 更新进度卡片标题
                const $title = document.getElementById('progress-title');
                if ($title && !$title.dataset.queueMode) {
                    $title.dataset.queueMode = '1';
                    $title.innerHTML = `⏳ 排队等待中 <span class="text-sm text-gray-400 ml-2">${queueMsg}</span>`;
                } else if ($title) {
                    $title.innerHTML = `⏳ 排队等待中 <span class="text-sm text-gray-400 ml-2">${queueMsg}</span>`;
                }

                // 更新进度条为排队动画
                const bar = document.getElementById('progress-bar');
                if (bar) {
                    bar.style.width = '100%';
                    bar.classList.add('queue-waiting');
                }
                const $percent = document.getElementById('progress-percent');
                if ($percent) $percent.textContent = queueMsg;

                setTimeout(() => this._doPollTaskStatus(taskId), this.pollInterval);
                return;
            }

            // ========== 排队→运行 过渡 ==========
            if (pollState.wasQueued && data.status === 'running') {
                pollState.wasQueued = false;
                const $title = document.getElementById('progress-title');
                if ($title) {
                    delete $title.dataset.queueMode;
                    const state = window.ChatState?.state || window.ChatPage?.state;
                    const config = window.ChatProgress?.pipelineConfigs?.[window.ChatProgress?.currentPipelineType] || {};
                    const companyName = state?.companyName || '...';
                    $title.innerHTML = `🚀 OpenCPAi 引擎正在为「<span id="progress-company">${companyName}</span>」${config.title || '处理'}`;
                }
                const bar = document.getElementById('progress-bar');
                if (bar) bar.classList.remove('queue-waiting');
            }

            if (data.status === 'completed') {
                delete this._pollState[taskId];

                // ⭐ 重置处理状态
                const pageState = window.ChatPage?.state;
                if (pageState) pageState.isProcessing = false;

                if (window.ChatProgress) {
                    window.ChatProgress.stopLogsAnimation?.();
                    window.ChatProgress.hide?.();
                }

                // ⭐ 根据任务类型分发到对应模块（统一走 HistoryCardRegistry）
                HistoryCardRegistry.renderResult(data, pollState.taskType);

                // ⭐ 保存任务完成结果到消息
                const state = window.ChatPage?.state;
                if (state) {
                    state.pipelineType = pollState.taskType || state.serviceMode || 'audit';
                }
                let taskCompletedAdded = false;
                if (state && window.ChatMessages?.addMessage) {
                    window.ChatMessages.addMessage(
                        '任务完成，文件已生成',
                        'system',
                        {
                            type: 'task_completed',
                            pipeline_type: pollState.taskType || state.serviceMode || 'audit',
                            taskId: taskId,
                            outputs: data.outputs || {},
                            output_files: data.output_files || [],
                            company_name: data.company_name || state?.companyName,
                            audit_date: data.audit_date || state?.auditDate,
                            audit_year: data.audit_year || state?.auditDate?.split?.('/')[0],
                            elapsed_seconds: data.elapsed_seconds || null,
                        }
                    );
                    taskCompletedAdded = true;
                }

                // ⭐ 自动保存到历史记录
                if (taskCompletedAdded && window.ChatSidebar?.saveCurrentSession) {
                    const title = data.company_name || state?.companyName || '审计任务';
                    window.ChatSidebar.saveCurrentSession(title);
                    console.log('[ChatPipeline] 轮询任务完成，已保存到历史记录');
                }

                // ⭐ 任务完成后刷新侧边栏点数
                try { window.dispatchEvent(new Event('opencpai:task-completed')); } catch (_) { }

                // ⭐ 评价组件
                this._showTaskRating(taskId, pollState.taskType || state?.serviceMode || 'audit');

            } else if (data.status === 'partial') {
                delete this._pollState[taskId];
                const pageStatePartial = window.ChatPage?.state;
                if (pageStatePartial) pageStatePartial.isProcessing = false;

                if (window.ChatProgress) {
                    window.ChatProgress.stopLogsAnimation?.();
                    window.ChatProgress.hide?.();
                }
                if (window.ChatQuality?.isTbParseFailure && window.ChatQuality.isTbParseFailure(data)) {
                    const tbCardHtml = window.ChatQuality.renderTbFailureCard(data);
                    const $container = document.getElementById('messages-container');
                    if ($container) $container.insertAdjacentHTML('beforeend', tbCardHtml);
                } else if (window.ChatResult?.showPartialResult) {
                    window.ChatResult.showPartialResult(data);
                }

            } else if (data.status === 'paused_ocr_review') {
                delete this._pollState[taskId];
                const pageStateOcr = window.ChatPage?.state;
                if (pageStateOcr) pageStateOcr.isProcessing = false;

                if (window.ChatProgress?.hide) window.ChatProgress.hide();
                if (window.ChatMessages?.addMessage) {
                    const warnMsg = data.ocr_warning
                        || `上年审计报告 OCR 质量不足（BS=${data.ocr_quality_bs || 0}项, IS=${data.ocr_quality_is || 0}项）`;
                    window.ChatMessages.addMessage(`⚠️ ${warnMsg}，请在弹出的校正面板中核对并修正数据。`, 'assistant');
                }
                if (window.OcrReviewPanel?.show) {
                    window.OcrReviewPanel.show(taskId);
                }

            } else if (terminalFailedStatuses.has(data.status)) {
                delete this._pollState[taskId];
                const pageStateFail = window.ChatPage?.state;
                if (pageStateFail) pageStateFail.isProcessing = false;

                if (window.ChatProgress?.hide) {
                    window.ChatProgress.hide();
                }
                if (window.ChatMessages?.addMessage) {
                    const failMsg = data.status === 'not_found'
                        ? '任务状态未找到，可能已失效或服务已重启。'
                        : (data.error || `状态异常：${data.status}`);
                    window.ChatMessages.addMessage(`❌ 任务失败：${failMsg}`, 'assistant');
                }

            } else {
                setTimeout(() => this._doPollTaskStatus(taskId), this.pollInterval);
            }

        } catch (error) {
            console.error('[ChatPipeline._doPollTaskStatus] Error:', error);
            setTimeout(() => this._doPollTaskStatus(taskId), this.pollInterval);
        }
    },

    // ========== 显示剩余配额提示 ==========
    async showRemainingQuotaHint() {
        console.log('[ChatPipeline] showRemainingQuotaHint called');
        const isLoggedIn = window.ChatAuth?.isLoggedIn ?? false;
        if (!isLoggedIn) return;

        try {
            if (!window.membership?.getQuotaSummary) return;

            const quota = await window.membership.getQuotaSummary();
            if (!quota) return;

            const workpaperRemaining = quota.permanent_quotas?.workpaper?.remaining ?? 0;
            const cleanRemaining = quota.daily_quotas?.clean?.remaining ?? 0;

            let hintMessages = [];

            if (workpaperRemaining <= 2 && workpaperRemaining > 0) {
                hintMessages.push(`⚠️ 底稿生成配额剩余 ${workpaperRemaining} 次`);
            } else if (workpaperRemaining <= 0) {
                hintMessages.push(`❗ 底稿生成配额已用完`);
            }

            if (cleanRemaining <= 2 && cleanRemaining > 0) {
                const resetTime = window.membership.formatResetTime?.(quota.reset_info?.daily_reset_at) || '明天';
                hintMessages.push(`⚠️ 今日清洗配额剩余 ${cleanRemaining} 次 (${resetTime}重置)`);
            }

            if (hintMessages.length > 0) {
                const hintHtml = `
<div class="quota-hint bg-yellow-900/20 border border-yellow-500/30 rounded-xl p-3 mt-4">
    <p class="text-sm text-yellow-400">${hintMessages.join('<br>')}</p>
    <a href="/pricing.html" class="text-xs text-yellow-500 hover:underline mt-1 inline-block">查看升级方案 →</a>
</div>`;

                if (window.ChatMessages?.addMessageHTML) {
                    window.ChatMessages.addMessageHTML(hintHtml, 'system');
                }
            }
        } catch (error) {
            console.warn('[ChatPipeline] 获取配额信息失败:', error);
        }
    },

    // ========== 任务完成后评价组件 ==========
    _showTaskRating(taskId, taskType) {
        const $container = document.getElementById('messages-container');
        if (!$container) return;

        const ratingId = `rating-${taskId}`;
        if (document.getElementById(ratingId)) return;

        const typeLabel = {
            'audit': '财审底稿', 'quick_preaudit': '预审检查',
            'tax_audit': '税审底稿', 'rd_ledger': '研发费台账',
            'clean_document': '文件清洗',
        }[taskType] || '任务';

        const html = `
        <div id="${ratingId}" class="flex items-center justify-center gap-3 py-3 px-4 my-2 rounded-xl bg-white/[0.03] border border-white/5 text-sm animate-fade-in">
            <span class="text-gray-400">对本次<strong class="text-gray-300">${typeLabel}</strong>满意吗？</span>
            <button data-rating="up" class="rating-btn group flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white/5 hover:bg-green-500/20 transition-all"
                onclick="window.ChatPipeline._submitRating('${taskId}', '${taskType}', 5, this)">
                <span class="text-lg group-hover:scale-110 transition-transform">👍</span>
                <span class="text-xs text-gray-400 group-hover:text-green-400">满意</span>
            </button>
            <button data-rating="down" class="rating-btn group flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white/5 hover:bg-red-500/20 transition-all"
                onclick="window.ChatPipeline._submitRating('${taskId}', '${taskType}', 1, this)">
                <span class="text-lg group-hover:scale-110 transition-transform">👎</span>
                <span class="text-xs text-gray-400 group-hover:text-red-400">不满意</span>
            </button>
        </div>`;

        $container.insertAdjacentHTML('beforeend', html);

        if (window.ChatMessages?.scrollToBottom) {
            setTimeout(() => window.ChatMessages.scrollToBottom(), 100);
        }
    },

    async _submitRating(taskId, taskType, score, btnEl) {
        console.log('[ChatPipeline] _submitRating called, taskId:', taskId, 'score:', score);
        const ratingDiv = btnEl.closest('[id^="rating-"]');
        if (!ratingDiv) return;

        ratingDiv.querySelectorAll('.rating-btn').forEach(b => b.disabled = true);

        try {
            const resp = await fetch('/api/feedback', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    category: 'other',
                    title: `[任务评价] ${taskType} ${score >= 3 ? '👍' : '👎'}`,
                    content: `任务ID: ${taskId}\n任务类型: ${taskType}\n评分: ${score}/5`,
                    task_id: taskId,
                    rating: score,
                }),
            });
            if (resp.ok) {
                const emoji = score >= 3 ? '👍' : '👎';
                ratingDiv.innerHTML = `<span class="text-gray-500 text-xs py-2">感谢您的反馈 ${emoji}</span>`;
            }
        } catch (err) {
            console.warn('[ChatPipeline] 评价提交失败:', err);
            ratingDiv.innerHTML = `<span class="text-gray-500 text-xs py-2">评价提交失败，请稍后再试</span>`;
        }
    },

    // ========== 委托 shim — 向后兼容 ==========
    start() {
        console.log('[ChatPipeline] Delegating start → AuditPipeline');
        return window.AuditPipeline.start();
    },
    restartAfterOcr() {
        console.log('[ChatPipeline] Delegating restartAfterOcr → AuditPipeline');
        return window.AuditPipeline.restartAfterOcr();
    },
    poll() {
        console.log('[ChatPipeline] Delegating poll → AuditPipeline');
        return window.AuditPipeline.poll();
    },
    startDemo() {
        const state = window.ChatState?.state || window.ChatPage?.state;
        const mode = state?.serviceMode || 'audit';
        if (mode === 'preaudit' && window.PreauditPipeline?.startDemo) {
            console.log('[ChatPipeline] Delegating startDemo → PreauditPipeline (preaudit mode)');
            return window.PreauditPipeline.startDemo();
        }
        console.log('[ChatPipeline] Delegating startDemo → AuditPipeline (audit mode)');
        return window.AuditPipeline.startDemo();
    },
    startPreaudit() {
        console.log('[ChatPipeline] Delegating startPreaudit → PreauditPipeline');
        return window.PreauditPipeline.startPreaudit();
    },
    startTaxAudit() {
        console.log('[ChatPipeline] Delegating startTaxAudit → TaxPipeline');
        return window.TaxPipeline.startTaxAudit();
    },
    startRDPipeline() {
        console.log('[ChatPipeline] Delegating startRDPipeline → RDPipeline');
        return window.RDPipeline.startRDPipeline();
    },
    startReportLayout() {
        console.log('[ChatPipeline] Delegating startReportLayout → RDPipeline');
        return window.RDPipeline.startReportLayout();
    },
};

window.ChatPipeline = ChatPipeline;
