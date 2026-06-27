/**
 * OpenCPAi 审计结果展示模块
 * audit-result.js
 * ================================
 * 职责：
 *   1. showCompletedResult() — 完成结果卡片（含下载/预览/分享）
 *   2. showPartialResult() — 部分完成结果（预审OK, 财审失败）
 *   3. downloadAllFiles() — 打包下载全部文件
 *   4. shareResult() / sharePartialResult() — 分享海报
 *
 * 依赖：
 *   - window.ChatResult._buildFileCards() (通用层保留)
 *   - window.ChatQuality (质量检查)
 *   - window.ChatMessages
 *   - window.SharePoster
 *   - window.ChatUI.botCard()
 * ================================
 */

const AuditResult = {

    get backendUrl() {
        return window.CONFIG?.backendUrl || '';
    },

    // ========== 完成结果展示 ==========
    showCompletedResult(data) {
        console.log('[AuditResult] showCompletedResult');
        const state = window.ChatState?.state || window.ChatPage?.state;

        try { window.dispatchEvent(new Event('opencpai:task-completed')); } catch (_) { }

        let elapsed = 0;
        if (data.elapsed_seconds && data.elapsed_seconds > 0) {
            elapsed = Math.round(data.elapsed_seconds);
        } else if (state?.isProcessing && state?.startTime) {
            elapsed = Math.floor((Date.now() - state.startTime) / 1000);
        }
        const mins = Math.floor(elapsed / 60);
        const secs = (elapsed % 60).toString().padStart(2, '0');
        const timeStr = `${mins.toString().padStart(2, '0')}:${secs}`;

        const companyName = data.company_name || state?.companyName || '未知公司';
        const auditYear = data.audit_year || new Date().getFullYear().toString();
        if (state) {
            state.companyName = companyName;
            state.elapsedSeconds = elapsed;
        }
        const displayName = `${companyName}(${auditYear})`;
        const taskId = data.task_id || state?.taskId;
        const backendUrl = this.backendUrl;

        const outputFiles = data.output_files || [];
        const fileTypes = new Set(outputFiles.map(f => f.type));

        // 预审检查模式检测：输出文件只包含预审类型（无底稿/审定表）
        const _preauditTypes = new Set(['preaudit_pdf', 'preaudit_report']);
        const isPreauditOnly = outputFiles.length > 0 && outputFiles.every(f => _preauditTypes.has(f.type));

        // 联审模式检测：同时包含财审+税审文件
        const hasTaxFiles = fileTypes.has('tax_workpaper') || fileTypes.has('tax_report_pdf') || fileTypes.has('tax_report_xlsx') || fileTypes.has('tax_check_data') || fileTypes.has('counterparty_analysis');
        const hasFinancialFiles = fileTypes.has('workpaper') || fileTypes.has('audit_report_pdf') || fileTypes.has('audit_report') || fileTypes.has('audit_report_xlsx');
        const resultTitle = isPreauditOnly ? '🎉 预审检查完成！'
            : (hasTaxFiles && hasFinancialFiles) ? '🎉 财审税审底稿生成完成！'
                : hasTaxFiles ? '🎉 税审底稿生成完成！'
                    : '🎉 底稿生成完成！';

        // _buildFileCards 保留在 ChatResult 通用层
        const fileCardsHtml = window.ChatResult?._buildFileCards?.(fileTypes, taskId, displayName, backendUrl) || '';

        const qualityWarnings = data.quality_warnings || [];
        const diagnosticActions = data.diagnostic_actions || [];
        const diagnosticSummary = data.diagnostic_summary || '';

        // 缓存诊断数据供反馈弹窗引用
        window._lastDiagnosticActions = diagnosticActions;
        window._lastQualityWarnings = qualityWarnings;

        const qualityHtml = window.ChatQuality
            ? ChatQuality.renderWarnings(qualityWarnings, diagnosticActions, diagnosticSummary, taskId)
            : '';

        // ⭐ 预审规则引擎提示（如BS期初净资产差异）
        // 若 qualityWarnings 中已有 opening_reclass 提示，说明 ReconciliationChecker 已给出更精准的说明，无需重复显示
        const hasOpeningReclassHint = qualityWarnings.some(w => w.category === 'opening_reclass');
        let hintsHtml = '';
        const hints = data.preaudit_result?.hints || {};
        if (!hasOpeningReclassHint && hints.bs_opening_diff && Math.abs(hints.bs_opening_diff.net_diff) > 1) {
            const bsDiff = hints.bs_opening_diff;
            const absDiff = Math.abs(bsDiff.net_diff).toLocaleString('zh-CN', { maximumFractionDigits: 2 });
            const srcCount = (bsDiff.source_items || []).length;
            const srcList = (bsDiff.source_items || []).map(([name, amt]) => {
                const sign = amt >= 0 ? '+' : '';
                return `<li class="text-xs oc-hint-orange-muted">${name}: <code class="oc-hint-orange px-1 rounded">${sign}${amt.toLocaleString('zh-CN', { maximumFractionDigits: 2 })}</code></li>`;
            }).join('');
            hintsHtml = `
            <div class="mt-3 rounded-lg border oc-hint-orange p-3">
                <p class="text-sm oc-hint-orange-title flex items-center gap-2">
                    <span>⚠️</span>
                    <strong>BS期初净资产差异</strong>: ${absDiff} 元
                </p>
                <p class="text-xs oc-hint-orange-muted mt-1">
                    重分类配对 ${bsDiff.pair_count || 0} 组（已对冲 ${bsDiff.pair_zero_count || 0} 组，残余 ${bsDiff.pair_nonzero_count || 0} 组）
                </p>
                ${srcCount > 0 ? `<details class="mt-2"><summary class="text-xs oc-hint-orange-sub cursor-pointer">差异来源 (${srcCount}项)</summary><ul class="mt-1 space-y-0.5 pl-3">${srcList}</ul></details>` : ''}
            </div>`;
        }

        const hasReport = fileTypes.has('audit_report_pdf') || fileTypes.has('audit_report');
        const isTaxOnly = hasTaxFiles && !hasFinancialFiles;
        let nextStepsHtml = '';
        if (isPreauditOnly) {
            // 预审检查结果：不提及底稿/排版
            nextStepsHtml = `
            <div class="mt-4 mb-2 rounded-xl border border-teal-500/15 bg-teal-500/5 overflow-hidden">
                <div class="px-4 py-3">
                    <p class="text-sm text-teal-300/90">
                        <span class="mr-1.5">📋</span>预审检查报告已生成，请下载查看分析结果。如需生成审计底稿，请上传完整的科目余额表和序时账继续处理。
                    </p>
                </div>
            </div>`;
        } else if (isTaxOnly) {
            // 纯税审结果：仅预审明细 + 税审底稿 + 税审检查数据
            nextStepsHtml = `
            <div class="mt-4 mb-2 rounded-xl border border-orange-500/15 bg-orange-500/5 overflow-hidden">
                <div class="px-4 py-3">
                    <p class="text-sm text-orange-300/90">
                        <span class="mr-1.5">📋</span>单独税审链路现仅输出预审检查明细、税审底稿和税审检查数据。请优先核对检查数据与底稿，不再生成税审报告文件。
                    </p>
                </div>
            </div>`;
        } else if (!hasReport && window.ChatQuality && diagnosticActions.length === 0) {
            const hasQualityErrors = qualityWarnings.some(w => w.level === 'error');
            if (!hasQualityErrors) {
                nextStepsHtml = ChatQuality.renderNextSteps(data);
            }
        }

        // 门控检查：有诊断动作或有 error 级警告 → 警告状态
        const gateCheckFailed = diagnosticActions.length > 0 || qualityWarnings.some(w => w.level === 'error');
        const headerIconHtml = gateCheckFailed
            ? `<div class="w-16 h-16 mx-auto bg-amber-500 rounded-full flex items-center justify-center mb-4 shadow-lg shadow-amber-500/30">
                        <svg class="w-8 h-8 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M12 9v4m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"></path>
                        </svg>
                    </div>`
            : `<div class="w-16 h-16 mx-auto bg-green-500 rounded-full flex items-center justify-center mb-4 shadow-lg shadow-green-500/30">
                        <svg class="w-8 h-8 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="3" d="M5 13l4 4L19 7"></path>
                        </svg>
                    </div>`;
        const headerTitle = gateCheckFailed
            ? (isPreauditOnly ? '🔔 预审检查完成，存在待修正项' : '🔔 底稿已生成，存在勾稽差异')
            : resultTitle;
        const headerDotClass = gateCheckFailed ? 'bg-amber-500' : 'bg-green-500';

        const resultHtml = ChatUI.botCard(`
                <div class="text-center mb-6">
                    ${headerIconHtml}
                    <h3 class="text-xl font-bold mb-2">${headerTitle}</h3>
                    <p class="text-sm text-gray-400 flex items-center justify-center gap-2">
                        <span class="inline-block w-2 h-2 ${headerDotClass} rounded-full"></span>
                        总耗时: ${timeStr}
                    </p>
                </div>
                <div class="flex flex-col gap-3 mb-4">${fileCardsHtml}</div>
                ${qualityHtml}
                ${hintsHtml}
                ${nextStepsHtml}
                <div class="grid grid-cols-3 gap-3 mt-4 max-w-lg mx-auto">
                    <button onclick="ChatResult.downloadAllFiles()" class="flex items-center justify-center gap-2 px-4 py-3 bg-emerald-600 hover:bg-emerald-500 rounded-xl text-sm font-medium text-white transition-all shadow-lg shadow-emerald-600/20">
                        <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"></path>
                        </svg>
                        📦 下载全部
                    </button>
                    <button onclick="ChatResult.shareResult()" class="flex items-center justify-center gap-2 px-4 py-3 bg-gradient-to-r from-violet-600 to-blue-600 hover:from-violet-500 hover:to-blue-500 rounded-xl text-sm font-bold text-white transition-all shadow-lg shadow-violet-600/20">
                        <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8.684 13.342C8.886 12.938 9 12.482 9 12c0-.482-.114-.938-.316-1.342m0 2.684a3 3 0 110-2.684m0 2.684l6.632 3.316m-6.632-6l6.632-3.316m0 0a3 3 0 105.367-2.684 3 3 0 00-5.367 2.684zm0 9.316a3 3 0 105.368 2.684 3 3 0 00-5.368-2.684z"></path>
                        </svg>
                        分享好友
                    </button>
                    <button onclick="ChatInput.resetChat()" class="flex items-center justify-center px-4 py-3 bg-white/5 hover:bg-white/10 rounded-xl border border-white/10 text-sm text-gray-400 transition-all">
                        + 处理新文件
                    </button>
                </div>
                <div class="flex items-center justify-center gap-4 mt-3">
                    <span class="text-xs text-gray-500">本次结果满意吗？</span>
                    <button onclick="AuditResult._handleRating('${taskId || ''}', 5, this)" class="rating-btn inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs text-gray-400 hover:text-green-400 hover:bg-green-500/10 transition-all" title="满意">
                        👍
                    </button>
                    <button onclick="AuditResult._handleRating('${taskId || ''}', 1, this)" class="rating-btn inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs text-gray-400 hover:text-rose-400 hover:bg-rose-500/10 transition-all" title="不满意">
                        👎
                    </button>
                </div>
                <div class="text-xs text-gray-500 text-center mt-4 flex items-center justify-center gap-1.5">
                    <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" stroke-width="1.5"><path stroke-linecap="round" stroke-linejoin="round" d="M12 6v6h4.5m4.5 0a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                    下载有效期至 ${(() => { const d = new Date(); d.setDate(d.getDate() + 30); return d.toLocaleDateString('zh-CN', { year: 'numeric', month: 'long', day: 'numeric' }); })()}
                </div>
                <div class="text-xs text-gray-400 text-center mt-6 px-4 leading-relaxed border-t border-white/10 pt-4">
                    <span class="text-yellow-400 font-medium">⚠️ 免责声明：</span>${isPreauditOnly
                ? '本系统生成的预审检查报告仅供参考，不构成专业意见。AI辅助生成的内容可能存在错误或遗漏，请注册会计师在使用前进行专业复核与判断。'
                : '本系统生成的底稿仅供参考，不构成专业意见。AI辅助生成的内容可能存在错误或遗漏，请注册会计师在使用前进行专业复核与判断。最终审计结论应由具有执业资格的专业人员负责。'}
                </div>
        `, { id: 'result-card', innerClass: 'flex-1 max-w-4xl bg-gradient-to-b from-gray-800/50 to-gray-900/50 rounded-2xl rounded-tl-sm p-6 border border-white/10 oc-result-card' });

        const $messagesContainer = document.getElementById('messages-container');
        if ($messagesContainer) {
            $messagesContainer.insertAdjacentHTML('beforeend', resultHtml);
        }

        // ⭐ LLM科目推断折叠提示卡（与预审流程保持一致）
        const llmSuggestions = (data.preaudit_result?.hints || {}).llm_km_suggestions || [];
        if (llmSuggestions.length > 0 && $messagesContainer) {
            const cardId = `llm-km-card-${Date.now()}`;
            const bodyId = `llm-km-body-${Date.now()}`;
            const highCount = llmSuggestions.filter(s => s.confidence === 'high').length;
            const midCount = llmSuggestions.filter(s => s.confidence === 'medium').length;
            const rowsHtml = llmSuggestions.map(s => {
                const badge = s.confidence === 'high'
                    ? '<span class="px-1.5 py-0.5 rounded text-xs font-medium bg-green-500/20 text-green-400">高信心</span>'
                    : '<span class="px-1.5 py-0.5 rounded text-xs font-medium bg-yellow-500/20 text-yellow-400">中信心</span>';
                const reasoningShort = (s.reasoning || '').length > 60 ? (s.reasoning || '').slice(0, 60) + '\u2026' : (s.reasoning || '');
                const reasoningCell = reasoningShort
                    ? `<td class="py-1.5 text-gray-500 text-[11px] max-w-[180px]" title="${(s.reasoning || '').replace(/"/g, '&quot;')}">${reasoningShort}</td>`
                    : '<td></td>';
                return `<tr class="border-b border-white/5">
                    <td class="py-1.5 pr-3 text-gray-300 text-xs font-mono">${s.code || ''}</td>
                    <td class="py-1.5 pr-3 text-white text-xs">${s.name || ''}</td>
                    <td class="py-1.5 pr-3 text-blue-300 text-xs font-mono">${s.suggested_oc_id || ''}</td>
                    <td class="py-1.5 pr-3 text-gray-300 text-xs">${s.llm_standard_name || ''}</td>
                    <td class="py-1.5 pr-3">${badge}</td>
                    ${reasoningCell}
                </tr>`;
            }).join('');
            const llmCardHtml = `
<div id="${cardId}" class="max-w-4xl mx-auto my-2 rounded-xl border border-amber-500/30 bg-amber-950/20 overflow-hidden">
    <button onclick="document.getElementById('${bodyId}').classList.toggle('hidden'); this.querySelector('.chevron').classList.toggle('rotate-180')"
            class="w-full flex items-center gap-2 px-4 py-3 text-left hover:bg-amber-500/10 transition-colors">
        <span class="text-amber-400 text-base">🤖</span>
        <div class="flex-1">
            <span class="text-sm font-medium text-amber-300">AI辅助科目名称推断</span>
            <span class="ml-2 text-xs text-amber-400/70">共 ${llmSuggestions.length} 条</span>
            ${highCount > 0 ? `<span class="ml-1.5 px-1.5 py-0.5 rounded bg-green-500/20 text-green-400 text-xs">${highCount} 高信心</span>` : ''}
            ${midCount > 0 ? `<span class="ml-1 px-1.5 py-0.5 rounded bg-yellow-500/20 text-yellow-400 text-xs">${midCount} 中信心</span>` : ''}
        </div>
        <span class="text-xs text-gray-500 mr-1">点击展开</span>
        <svg class="chevron w-4 h-4 text-amber-400/60 transition-transform" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7"></path>
        </svg>
    </button>
    <div id="${bodyId}" class="hidden px-4 pb-4">
        <p class="text-xs text-amber-300/70 mb-3">以下科目因名称不在OC标准字典中，AI自动推断了对应的标准科目代码。<strong class="text-amber-300">请人工复核后确认。</strong>详情已写入预审检查报告"检查意见"Sheet。</p>
        <div class="overflow-x-auto">
            <table class="w-full text-left">
                <thead>
                    <tr class="border-b border-white/10">
                        <th class="pb-1.5 pr-3 text-xs text-gray-500 font-medium">科目编码</th>
                        <th class="pb-1.5 pr-3 text-xs text-gray-500 font-medium">科目名称</th>
                        <th class="pb-1.5 pr-3 text-xs text-gray-500 font-medium">推断OC代码</th>
                        <th class="pb-1.5 pr-3 text-xs text-gray-500 font-medium">OC标准名称</th>
                        <th class="pb-1.5 pr-3 text-xs text-gray-500 font-medium">置信度</th>
                        <th class="pb-1.5 text-xs text-gray-500 font-medium">推理依据</th>
                    </tr>
                </thead>
                <tbody>${rowsHtml}</tbody>
            </table>
        </div>
    </div>
</div>`;
            $messagesContainer.insertAdjacentHTML('beforeend', llmCardHtml);
        }

        if (window.ChatMessages?.scrollToBottom) {
            window.ChatMessages.scrollToBottom();
            setTimeout(() => window.ChatMessages.scrollToBottom(), 200);
            setTimeout(() => window.ChatMessages.scrollToBottom(), 600);
            setTimeout(() => {
                const resultCard = document.getElementById('result-card');
                if (resultCard) resultCard.scrollIntoView({ behavior: 'smooth', block: 'end' });
            }, 900);
        }
    },

    // ========== 满意度评分处理 ==========
    async _handleRating(taskId, rating, btnEl) {
        // 高亮选中按钮，禁用所有评分按钮
        const container = btnEl?.parentElement;
        if (container) {
            container.querySelectorAll('.rating-btn').forEach(b => {
                b.disabled = true;
                b.classList.add('opacity-50', 'pointer-events-none');
            });
            btnEl.classList.remove('opacity-50');
            btnEl.classList.add(rating === 5 ? 'text-green-400' : 'text-rose-400');
        }

        const ok = await window.FeedbackConsentModal?.submitRating(taskId, rating);
        if (container) {
            const label = container.querySelector('.text-gray-500');
            if (label) label.textContent = ok ? '感谢反馈！' : '提交失败';
        }
    },

    // ========== 部分完成结果 ==========
    showPartialResult(data) {
        console.log('[AuditResult] showPartialResult');
        const state = window.ChatState?.state || window.ChatPage?.state;

        try { window.dispatchEvent(new Event('opencpai:task-completed')); } catch (_) { }

        let elapsed = 0;
        if (data.elapsed_seconds && data.elapsed_seconds > 0) {
            elapsed = Math.round(data.elapsed_seconds);
        } else if (state?.isProcessing && state?.startTime) {
            elapsed = Math.floor((Date.now() - state.startTime) / 1000);
        }
        const mins = Math.floor(elapsed / 60);
        const secs = (elapsed % 60).toString().padStart(2, '0');
        const timeStr = `${mins.toString().padStart(2, '0')}:${secs}`;

        const companyName = data.company_name || state?.companyName || '未知公司';
        const auditYear = data.audit_year || new Date().getFullYear().toString();
        if (state) state.companyName = companyName;
        const displayName = `${companyName}(${auditYear})`;
        const taskId = data.task_id || state?.taskId;
        const backendUrl = this.backendUrl;
        const financialError = data.financial_error || '底稿/报告生成引擎异常';

        const outputFiles = data.output_files || [];
        const fileTypes = new Set(outputFiles.map(f => f.type));

        let fileCardsHtml = '';
        if (fileTypes.has('preaudit_report')) {
            fileCardsHtml += `
                    <div class="group flex items-center gap-4 p-4 bg-zinc-800/80 rounded-xl border border-white/10 oc-file-row">
                        <div class="w-12 h-12 flex-shrink-0 bg-purple-500 rounded-xl flex items-center justify-center shadow-lg">
                            <svg class="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01"></path>
                            </svg>
                        </div>
                        <div class="flex-1 min-w-0">
                            <p class="font-bold text-sm text-white mb-1">预审检查报告</p>
                            <p class="text-xs text-gray-400 truncate">【预审检查报告】${displayName}.xlsx</p>
                        </div>
                        <div class="flex gap-2">
                            <button onclick="ChatResult.openExcelPreview('${taskId}', 'preaudit_report', '【预审检查报告】${displayName}.xlsx')"
                                    class="flex-shrink-0 w-10 h-10 flex items-center justify-center bg-purple-500/80 hover:bg-purple-500 rounded-lg transition-all" title="预览">
                                <svg class="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"></path><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"></path></svg>
                            </button>
                            <a href="${getAuthUrl(`${backendUrl}/api/download-pipeline-file/${taskId}/preaudit_report`)}" target="_blank"
                               class="flex-shrink-0 w-10 h-10 flex items-center justify-center bg-purple-500 hover:bg-purple-600 rounded-lg transition-all" title="下载">
                                <svg class="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"></path></svg>
                            </a>
                        </div>
                    </div>`;
        }

        const missingItems = [];
        if (!fileTypes.has('workpaper')) missingItems.push('财审底稿');
        if (!fileTypes.has('audit_report_pdf') && !fileTypes.has('audit_report')) missingItems.push('财审报告');
        const missingHtml = missingItems.map(name => `
                    <div class="flex items-center gap-4 p-4 bg-zinc-900/50 rounded-xl border border-white/5 opacity-50">
                        <div class="w-12 h-12 flex-shrink-0 bg-gray-600 rounded-xl flex items-center justify-center">
                            <svg class="w-6 h-6 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M18.364 18.364A9 9 0 005.636 5.636m12.728 12.728A9 9 0 015.636 5.636m12.728 12.728L5.636 5.636"></path></svg>
                        </div>
                        <div class="flex-1 min-w-0">
                            <p class="font-bold text-sm text-gray-400 mb-1">${name}</p>
                            <p class="text-xs text-gray-500">生成失败，未能输出</p>
                        </div>
                    </div>`).join('');

        const resultHtml = ChatUI.botCard(`
                <div class="text-center mb-6">
                    <div class="w-16 h-16 mx-auto bg-yellow-500 rounded-full flex items-center justify-center mb-4 shadow-lg shadow-yellow-500/30">
                        <svg class="w-8 h-8 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="3" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4.5c-.77-.833-2.694-.833-3.464 0L3.34 16.5c-.77.833.192 2.5 1.732 2.5z"></path>
                        </svg>
                    </div>
                    <h3 class="text-xl font-bold mb-2">⚠️ 预审完成，底稿未生成</h3>
                    <p class="text-sm text-yellow-400/80 mb-1">预审检查报告已成功生成，但财审底稿和报告生成失败</p>
                    <p class="text-xs text-gray-500 mt-2">原因：${financialError}</p>
                    <p class="text-sm text-gray-400 flex items-center justify-center gap-2 mt-2">
                        <span class="inline-block w-2 h-2 bg-yellow-500 rounded-full"></span>
                        总耗时: ${timeStr}
                    </p>
                </div>
                <div class="flex flex-col gap-3 mb-4">${fileCardsHtml}${missingHtml}</div>
                ${(data.diagnostic_actions?.length > 0 && window.ChatQuality)
                ? ChatQuality.renderDiagnostics(data.diagnostic_actions, data.diagnostic_summary || '') : ''}
                <div class="flex gap-3 mt-4 justify-center">
                    <button onclick="ChatResult.sharePartialResult()" class="flex items-center justify-center gap-2 px-5 py-3 bg-gradient-to-r from-violet-600 to-blue-600 hover:from-violet-500 hover:to-blue-500 rounded-xl text-sm font-bold text-white transition-all active:scale-95 shadow-lg shadow-violet-600/20">
                        <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8.684 13.342C8.886 12.938 9 12.482 9 12c0-.482-.114-.938-.316-1.342m0 2.684a3 3 0 110-2.684m0 2.684l6.632 3.316m-6.632-6l6.632-3.316m0 0a3 3 0 105.367-2.684 3 3 0 00-5.367 2.684zm0 9.316a3 3 0 105.368 2.684 3 3 0 00-5.368-2.684z"/></svg>
                        分享预审报告
                    </button>
                    <button onclick="ChatInput.resetChat()" class="flex items-center justify-center gap-2 px-5 py-3 bg-gradient-to-r from-blue-500 to-cyan-500 hover:from-blue-600 hover:to-cyan-600 rounded-xl text-sm font-medium transition-all active:scale-95">
                        🔄 重新上传处理
                    </button>
                </div>
                <div class="text-xs text-gray-400 text-center mt-4 px-4 leading-relaxed border-t border-white/10 pt-4">
                    <span class="text-yellow-400 font-medium">💡 提示：</span>可能原因包括科目余额表格式不兼容、缺少必要字段等。请检查上传文件后重试，或联系技术支持。
                </div>
        `, { id: 'result-card', avatar: { variant: 'warning' }, innerClass: 'flex-1 max-w-4xl bg-gradient-to-b from-yellow-900/20 to-gray-900/50 rounded-2xl rounded-tl-sm p-6 border border-yellow-500/30' });

        const $messagesContainer = document.getElementById('messages-container');
        if ($messagesContainer) {
            $messagesContainer.insertAdjacentHTML('beforeend', resultHtml);
        }

        if (window.ChatMessages?.scrollToBottom) {
            window.ChatMessages.scrollToBottom();
            setTimeout(() => window.ChatMessages.scrollToBottom(), 200);
            setTimeout(() => window.ChatMessages.scrollToBottom(), 600);
            setTimeout(() => {
                const resultCard = document.getElementById('result-card');
                if (resultCard) resultCard.scrollIntoView({ behavior: 'smooth', block: 'end' });
            }, 900);
        }
    },

    // ========== 下载功能 ==========
    downloadAllFiles() {
        console.log('[AuditResult] downloadAllFiles');
        const state = window.ChatState?.state || window.ChatPage?.state;
        const taskId = state?.taskId;
        if (!taskId) return;
        window.open(getAuthUrl(`${this.backendUrl}/api/download-pipeline-zip/${taskId}`), '_blank');
    },

    // ========== 分享功能 ==========
    shareResult() {
        console.log('[AuditResult] shareResult');
        const state = window.ChatState?.state || {};
        const fileNames = [];
        document.querySelectorAll('#result-card .font-bold.text-sm.text-white').forEach(el => {
            const name = el.textContent?.trim();
            if (name) fileNames.push(name);
        });
        let elapsed = state.elapsedSeconds || 0;
        if (!elapsed && state.startTime) elapsed = Math.floor((Date.now() - state.startTime) / 1000);
        const data = {
            task_id: state.taskId, company_name: state.companyName || '未知公司',
            audit_year: state.auditDate ? state.auditDate.split('/')[0] : new Date().getFullYear().toString(),
            elapsed_seconds: elapsed, output_files: fileNames, task_type: state.serviceMode || 'audit',
        };
        if (window.SharePoster) { window.SharePoster.shareAuditResult(data); }
        else { console.warn('[AuditResult] SharePoster 模块未加载'); }
    },

    sharePartialResult() {
        console.log('[AuditResult] sharePartialResult');
        const state = window.ChatState?.state || {};
        const fileNames = [];
        document.querySelectorAll('#result-card .font-bold.text-sm.text-white').forEach(el => {
            const name = el.textContent?.trim();
            if (name) fileNames.push(name);
        });
        let elapsed = state.elapsedSeconds || 0;
        if (!elapsed && state.startTime) elapsed = Math.floor((Date.now() - state.startTime) / 1000);
        const data = {
            task_id: state.taskId, company_name: state.companyName || '未知公司',
            audit_year: state.auditDate ? state.auditDate.split('/')[0] : new Date().getFullYear().toString(),
            elapsed_seconds: elapsed,
            output_files: fileNames.length > 0 ? fileNames : ['预审检查报告'],
            task_type: state.serviceMode || 'audit', scene: 'preaudit_complete',
        };
        if (window.SharePoster) { window.SharePoster.shareAuditResult(data); }
        else { console.warn('[AuditResult] SharePoster 模块未加载'); }
    },
};

window.AuditResult = AuditResult;
