/**
 * OpenCPAi Chat 质量检查展示模块
 * chat-quality.js
 * ================================
 * 职责：渲染质量警告卡片、TB解析失败独立卡片
 * 
 * 数据源：hybrid_pipeline → tasks[task_id].quality_warnings
 * 警告结构：{ level, category, title, detail, suggestions }
 * ================================
 */

const ChatQuality = {

    /**
     * 渲染质量检查统一卡片
     * 当有 diagnosticActions 时：诊断模式（坦白 + 智能引导 + 指引）
     * 无 diagnosticActions 时：原始警告模式
     * @param {Array} warnings - quality_warnings 数组
     * @param {Array} [diagnosticActions] - diagnostic_actions 数组
     * @param {string} [diagnosticSummary] - 一句话摘要
     * @returns {string} HTML 字符串
     */
    renderWarnings(warnings, diagnosticActions, diagnosticSummary, taskId) {
        if ((!warnings || warnings.length === 0) && (!diagnosticActions || diagnosticActions.length === 0)) return '';

        // 有诊断数据时：统一卡片（坦白 + 诊断条目 + 指引）
        if (diagnosticActions && diagnosticActions.length > 0) {
            return this._renderDiagnosticCard(warnings || [], diagnosticActions, diagnosticSummary || '', taskId);
        }

        // 无诊断数据：原始警告模式
        return this._renderWarningCard(warnings);
    },

    /**
     * 诊断模式卡片：坦白 + 智能引导 + 指引（合二为一）
     */
    _renderDiagnosticCard(warnings, actions, summary, taskId) {
        const scenarioIcons = {
            'A': '📄', 'B': '🔍', 'C': '📊', 'D': '📋', 'E': '📁', 'F': '⚖️',
        };

        // 诊断条目（取 top 3）
        const topActions = actions.slice(0, 3);
        const itemsHtml = topActions.map(a => {
            const icon = scenarioIcons[a.scenario] || '⚠️';
            const sheetTag = a.sheet_ref
                ? `<span class="ml-1.5 px-1.5 py-0.5 text-[10px] rounded bg-white/5 text-gray-500 font-mono">${this._escapeHtml(a.sheet_ref)}</span>`
                : '';
            // impact 定量信息
            let impactHtml = '';
            if (a.impact) {
                const parts = [];
                if (a.impact.affected_items > 0) parts.push(`影响 ${a.impact.affected_items} 项勾稽`);
                if (a.impact.max_diff != null) {
                    const v = a.impact.max_diff;
                    const formatted = Math.abs(v).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
                    const sign = v < 0 ? '-' : '';
                    const color = v < 0 ? 'text-rose-400' : 'text-amber-400';
                    parts.push(`最大差异 <span class="font-mono ${color}">${sign}${formatted}</span> 元`);
                }
                if (parts.length > 0) {
                    impactHtml = `<p class="text-[11px] text-gray-500 mt-0.5">${parts.join('，')}</p>`;
                }
            }
            return `
            <div class="flex items-start gap-2 py-1.5">
                <span class="flex-shrink-0 text-xs mt-0.5">${icon}</span>
                <div class="flex-1 min-w-0">
                    <p class="text-xs text-gray-200">${this._escapeHtml(a.title)}${sheetTag}</p>
                    ${impactHtml}
                </div>
            </div>`;
        }).join('');

        // warning 级别提醒（排除已被诊断场景覆盖的 category）
        const extraWarnings = warnings.filter(w => w.category !== 'report_skipped' && w.category !== 'reconciliation' && w.category !== 'ocr_missing' && w.level === 'warning');
        const extraHtml = extraWarnings.map(w =>
            `<div class="flex items-start gap-2 py-1.5">
                <span class="flex-shrink-0 text-xs mt-0.5">💡</span>
                <p class="text-xs text-amber-300/80">${this._escapeHtml(w.title)}</p>
            </div>`
        ).join('');

        return `
        <div class="quality-check-card mt-4 mb-2 rounded-2xl border border-amber-500/20 overflow-hidden" style="background: linear-gradient(180deg, rgba(30,30,42,0.85) 0%, rgba(22,22,30,0.7) 100%);">
            <div class="px-4 py-2.5 border-b border-white/5">
                <p class="text-sm text-amber-200/90">
                    <span class="mr-1.5">🔔</span>底稿存在勾稽差异，暂未生成审计报告初稿。
                </p>
                <p class="text-xs text-gray-400 mt-0.5">以下是可能的原因和建议，修正后可切换至「📐 排版」模式生成报告。</p>
            </div>
            <div class="px-4 py-2 divide-y divide-white/[0.03]">
                ${itemsHtml}
                ${extraHtml}
            </div>
            <div class="px-4 py-2 border-t border-white/5 flex justify-end">
                <button onclick="FeedbackConsentModal.show('${taskId || ''}', window._lastDiagnosticActions, window._lastQualityWarnings)" class="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs text-gray-400 hover:text-blue-300 hover:bg-blue-500/10 rounded-lg transition-all" title="将诊断信息反馈给开发团队">
                    <span>📩</span>反馈给开发团队
                </button>
            </div>
        </div>`;
    },

    /**
     * 原始警告模式卡片（无诊断数据时 fallback）
     */
    _renderWarningCard(warnings) {
        const displayWarnings = warnings.filter(w => w.category !== 'report_skipped');
        const reportSkipped = warnings.find(w => w.category === 'report_skipped');
        if (displayWarnings.length === 0 && !reportSkipped) return '';

        const errorCount = displayWarnings.filter(w => w.level === 'error').length;
        const warnCount = displayWarnings.filter(w => w.level === 'warning').length;
        const hasErrors = errorCount > 0;

        let pillsHtml = '';
        if (errorCount > 0) {
            pillsHtml += `<span class="inline-flex items-center px-2.5 py-1 text-xs rounded-full bg-rose-500/15 text-rose-300 border border-rose-500/20 font-medium">${errorCount} 项需修正</span> `;
        }
        if (warnCount > 0) {
            pillsHtml += `<span class="inline-flex items-center px-2.5 py-1 text-xs rounded-full bg-amber-500/12 text-amber-300 border border-amber-500/15 font-medium">${warnCount} 项提醒</span>`;
        }

        const itemsHtml = displayWarnings.map(w => this._renderWarningItem(w)).join('');
        const footerHtml = reportSkipped ? this._renderGuidanceFooter(reportSkipped) : '';
        const borderColor = hasErrors ? 'border-rose-500/20' : 'border-amber-500/15';

        return `
        <div class="quality-check-card mt-4 mb-2 rounded-2xl ${borderColor} border overflow-hidden" style="background: linear-gradient(180deg, rgba(30,30,42,0.85) 0%, rgba(22,22,30,0.7) 100%);">
            <div class="flex items-center justify-between px-4 py-2.5 border-b border-white/5">
                <span class="text-xs font-medium text-gray-400">质量检查</span>
                <div class="flex items-center gap-1.5">${pillsHtml}</div>
            </div>
            <div class="px-4 py-2.5 space-y-2">
                ${itemsHtml}
            </div>
            ${footerHtml}
        </div>`;
    },

    /**
     * 渲染 TB 解析失败独立卡片（Situation C: 科目余额表无法解析）
     * @param {Object} data - 任务数据 { company_name, audit_year, error_type, financial_error, ... }
     * @returns {string} HTML 字符串
     */
    renderTbFailureCard(data) {
        const companyName = data.company_name || '未知公司';
        const auditYear = data.audit_year || new Date().getFullYear().toString();
        const displayName = `${companyName}(${auditYear})`;

        const causes = [
            { icon: '📄', text: '科目余额表未被成功识别 — 文件名或Sheet名不符合常见规律' },
            { icon: '🔧', text: '格式不标准 — SAP等ERP导出格式暂不支持（正在适配中）' },
            { icon: '📊', text: '无法清洗为标准8列 — 列名变体或合并单元格导致识别失败' },
        ];
        const causeHtml = causes.map(c =>
            `<li class="flex items-start gap-2 text-sm text-gray-300">
                <span class="flex-shrink-0 mt-0.5">${c.icon}</span>
                <span>${c.text}</span>
            </li>`
        ).join('');

        return ChatUI.botCard(`
                <!-- 失败图标 -->
                <div class="text-center mb-5">
                    <div class="w-14 h-14 mx-auto bg-red-500/20 rounded-full flex items-center justify-center mb-3">
                        <svg class="w-7 h-7 text-red-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L4.082 16.5c-.77.833.192 2.5 1.732 2.5z"></path>
                        </svg>
                    </div>
                    <h3 class="text-lg font-bold text-red-300 mb-1">科目余额表解析失败</h3>
                    <p class="text-sm text-gray-400">${displayName}</p>
                </div>

                <!-- 可能原因 -->
                <div class="mb-5 p-4 bg-red-500/5 rounded-xl border border-red-500/10">
                    <p class="text-sm font-medium text-red-300 mb-3">可能原因：</p>
                    <ul class="space-y-2.5">${causeHtml}</ul>
                </div>

                <!-- 引导操作 -->
                <div class="p-4 bg-blue-500/5 rounded-xl border border-blue-500/10 mb-4">
                    <p class="text-sm font-medium text-blue-300 mb-2">💡 建议操作：</p>
                    <p class="text-sm text-gray-300 leading-relaxed">
                        请确认科目余额表为标准8列格式（科目编码、科目名称、方向、期初借/贷、本期借/贷、期末借/贷），
                        重新上传。系统将重新识别并清洗数据。
                    </p>
                </div>

                ${(data.diagnostic_actions && data.diagnostic_actions.length > 0)
                ? this.renderDiagnostics(data.diagnostic_actions, data.diagnostic_summary || '')
                : ''}

                <!-- 底部按钮 -->
                <div class="flex gap-3 justify-center">
                    <button onclick="ChatInput.resetChat()" class="px-5 py-2.5 bg-blue-600 hover:bg-blue-500 rounded-xl text-sm font-medium text-white transition-all">
                        重新上传
                    </button>
                    <button onclick="ChatResult.downloadAllFiles()" class="px-5 py-2.5 bg-white/5 hover:bg-white/10 rounded-xl border border-white/10 text-sm text-gray-400 transition-all">
                        下载预审报告
                    </button>
                </div>
        `, { avatar: { variant: 'error' }, innerClass: 'flex-1 max-w-4xl bg-gradient-to-b from-gray-800/50 to-gray-900/50 rounded-2xl rounded-tl-sm p-6 border border-red-500/20' });
    },

    /**
     * 判断是否为 TB 解析失败
     * @param {Object} data - 任务数据
     * @returns {boolean}
     */
    isTbParseFailure(data) {
        return data.error_type === 'tb_parse_failed'
            || (data.financial_error || '').includes('叶子科目数据均为空');
    },

    // ========== 内部方法 ==========

    /**
     * 渲染单条警告项
     */
    _renderWarningItem(warning) {
        // 勾稽校验 → 专属结构化展示
        if (warning.category === 'reconciliation') {
            return this._renderReconciliationItem(warning);
        }

        // 期初提示类（opening_reclass / opening_adj_source）→ oc-hint-blue token
        if (warning.category === 'opening_reclass' || warning.category === 'opening_adj_source') {
            return this._renderOpeningHintItem(warning);
        }

        // 通用警告/提醒项（内联样式，兼容旧数据）
        const levelStyles = {
            error: { icon: '⚠️', bg: 'rgba(244,63,94,0.06)', border: 'rgba(244,63,94,0.15)', title: 'text-rose-300', iconBg: 'rgba(244,63,94,0.12)' },
            warning: { icon: '💡', bg: 'rgba(245,158,11,0.05)', border: 'rgba(245,158,11,0.12)', title: 'text-amber-300', iconBg: 'rgba(245,158,11,0.10)' },
            info: { icon: 'ℹ️', bg: 'rgba(59,130,246,0.05)', border: 'rgba(59,130,246,0.12)', title: 'text-blue-300', iconBg: 'rgba(59,130,246,0.10)' },
        };
        const s = levelStyles[warning.level] || levelStyles.info;

        const detailHtml = warning.detail
            ? `<p class="text-xs text-gray-400 mt-1.5 leading-relaxed">${this._escapeHtml(warning.detail)}</p>`
            : '';

        let suggestionsHtml = '';
        if (warning.suggestions && warning.suggestions.length > 0) {
            const items = warning.suggestions.map(sg =>
                `<li class="flex items-start gap-1.5">
                    <span class="text-gray-600 mt-px">›</span>
                    <span>${this._escapeHtml(sg)}</span>
                </li>`
            ).join('');
            suggestionsHtml = `<ul class="mt-2 space-y-1.5 text-xs text-gray-500">${items}</ul>`;
        }

        return `
        <div class="rounded-lg p-3" style="background: ${s.bg}; border: 1px solid ${s.border}">
            <div class="flex items-start gap-2">
                <span class="text-xs flex-shrink-0 mt-0.5">${s.icon}</span>
                <div class="flex-1 min-w-0">
                    <p class="text-sm font-medium ${s.title}">${this._escapeHtml(warning.title)}</p>
                    ${detailHtml}
                    ${suggestionsHtml}
                </div>
            </div>
        </div>`;
    },

    /**
     * 期初提示专用渲染（opening_reclass / opening_adj_source）
     * 使用 oc-hint-blue token，深色/浅色模式自动适配
     */
    _renderOpeningHintItem(warning) {
        const detailHtml = warning.detail
            ? `<p class="text-xs oc-hint-blue-muted mt-1.5 leading-relaxed">${this._escapeHtml(warning.detail)}</p>`
            : '';

        let suggestionsHtml = '';
        if (warning.suggestions && warning.suggestions.length > 0) {
            const items = warning.suggestions.map(sg =>
                `<li class="flex items-start gap-1.5">
                    <span class="oc-hint-blue-muted mt-px" style="font-size:0.6rem">›</span>
                    <span class="oc-hint-blue-muted">${this._escapeHtml(sg)}</span>
                </li>`
            ).join('');
            suggestionsHtml = `<ul class="mt-2 space-y-1.5 text-xs">${items}</ul>`;
        }

        return `
        <div class="rounded-lg border p-3 oc-hint-blue">
            <div class="flex items-start gap-2">
                <span class="text-xs flex-shrink-0 mt-0.5">ℹ️</span>
                <div class="flex-1 min-w-0">
                    <p class="text-sm font-semibold oc-hint-blue-title">${this._escapeHtml(warning.title)}</p>
                    ${detailHtml}
                    ${suggestionsHtml}
                </div>
            </div>
        </div>`;
    },

    /**
     * 渲染勾稽校验专属卡片（结构化明细表格）
     */
    _renderReconciliationItem(warning) {
        const lines = (warning.detail || '').split('\n').filter(l => l.trim());

        const rowsHtml = lines.map(line => {
            // 格式: "项目名（底稿编号）: 本期=金额元, 上期=金额元"
            const match = line.match(/^(.+?)（(.*?)）[：:]\s*(.+)$/);
            if (!match) {
                return `<div class="text-xs text-gray-400 py-1.5">${this._escapeHtml(line)}</div>`;
            }
            const [, itemName, code, valuesStr] = match;
            const displayName = code ? `${itemName}` : itemName;
            const codeTag = code ? `<span class="ml-1.5 px-1.5 py-0.5 text-[10px] rounded bg-white/10 text-gray-300 font-mono">${this._escapeHtml(code)}</span>` : '';

            // 解析所有 期=金额 对（金额含逗号和小数点，如 -622,191.08元）
            const valPairs = [...valuesStr.matchAll(/([本上]期)[=＝]\s*(-?[\d,.]+)元?/g)];
            const valsHtml = valPairs.map(v => {
                const period = v[1];
                const amount = v[2];
                const isNeg = amount.startsWith('-');
                return `<span class="inline-flex items-center gap-1">
                    <span class="text-[10px] text-gray-500">${period}</span>
                    <span class="font-mono text-xs ${isNeg ? 'text-rose-400' : 'text-amber-400'}">${this._escapeHtml(amount)}</span>
                </span>`;
            }).join('<span class="text-gray-600 mx-0.5">·</span>');

            return `
            <div class="flex items-center justify-between py-1.5 border-b border-white/[0.03] last:border-0">
                <div class="flex items-center min-w-0 mr-2">
                    <span class="text-xs text-gray-300 truncate">${this._escapeHtml(displayName)}</span>
                    ${codeTag}
                </div>
                <div class="text-xs whitespace-nowrap flex-shrink-0">${valsHtml}</div>
            </div>`;
        }).join('');

        return `
        <div class="rounded-lg overflow-hidden" style="background: rgba(244,63,94,0.05); border: 1px solid rgba(244,63,94,0.15)">
            <div class="flex items-center gap-2 px-3 py-2">
                <span class="text-xs">⚖️</span>
                <p class="text-sm font-medium text-rose-300">${this._escapeHtml(warning.title)}</p>
            </div>
            <div class="mx-3 mb-2.5 rounded-md px-2.5 py-0.5" style="background: rgba(0,0,0,0.2)">
                ${rowsHtml}
            </div>
        </div>`;
    },

    /**
     * 渲染底部 Jenny 指引（报告未生成时）
     */
    _renderGuidanceFooter(reportSkipped) {
        return `
        <div class="px-4 py-2.5 border-t border-white/5">
            <p class="text-xs text-gray-400">
                <span class="text-blue-400">💡</span> 修正底稿后切换至「<span class="text-blue-400 font-medium">📐 排版</span>」模式上传，即可生成审计报告
            </p>
        </div>`;
    },

    /**
     * HTML 转义
     */
    _escapeHtml(text) {
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    },

    // ========== 诊断操作引导卡片 ==========

    /**
     * 渲染智能诊断引导（有温度版）
     * 当勾稽门控不通过时：坦诚承认问题 + 一句话摘要 + 简要根因 + 下一步
     * @param {Array} actions - diagnostic_actions 数组
     * @param {string} [summary] - diagnostic_summary 一句话摘要
     * @returns {string} HTML 字符串
     */
    renderDiagnostics(actions, summary) {
        if (!actions || actions.length === 0) return '';

        const scenarioIcons = {
            'A': '📄', 'B': '🔍', 'C': '📊', 'D': '📋', 'E': '📁', 'F': '⚖️',
        };

        // 一句话摘要
        const summaryText = summary || actions[0]?.action || '';

        // 根因条目（精简展示）
        const itemsHtml = actions.map(a => {
            const icon = scenarioIcons[a.scenario] || '⚠️';
            return `
            <div class="flex items-start gap-2.5 py-2">
                <span class="flex-shrink-0 text-sm mt-0.5">${icon}</span>
                <div class="flex-1 min-w-0">
                    <p class="text-sm text-gray-200">${this._escapeHtml(a.title)}</p>
                    <p class="text-xs text-gray-500 mt-0.5">${this._escapeHtml(a.description)}</p>
                </div>
            </div>`;
        }).join('');

        return `
        <div class="mt-4 mb-2 rounded-xl border border-amber-500/20 bg-gradient-to-b from-amber-950/30 to-gray-900/30 overflow-hidden">
            <div class="px-4 py-3 border-b border-white/5">
                <p class="text-sm text-amber-200/90">
                    <span class="mr-1.5">🔔</span>底稿存在勾稽差异，暂未生成审计报告初稿。<br>
                    <span class="text-xs text-gray-400">以下是可能的原因和建议，修正后可切换至「📐 排版」模式生成报告。</span>
                </p>
            </div>
            ${summaryText ? `
            <div class="px-4 py-2.5 bg-blue-500/8 border-b border-white/5">
                <p class="text-sm text-blue-300">
                    <span class="font-medium mr-1">💡</span>${this._escapeHtml(summaryText)}
                </p>
            </div>` : ''}
            <div class="px-4 py-2 divide-y divide-white/5">
                ${itemsHtml}
            </div>
        </div>`;
    },

    // ========== 下一步引导卡片 ==========

    /**
     * 渲染"下一步操作"引导卡片（勾稽通过时显示）
     * @param {Object} data - 任务数据 { quality_warnings, output_files, ... }
     * @returns {string} HTML 字符串
     */
    renderNextSteps(data) {
        const hasWarnings = (data.quality_warnings || []).length > 0;

        const msg = hasWarnings
            ? '底稿已生成，但存在部分风险提示，请特别关注上方标记项。'
            : '底稿已生成，请下载后在 Excel 中核对数据。';

        return `
        <div class="mt-4 mb-2 rounded-xl border border-blue-500/15 bg-blue-500/5 overflow-hidden">
            <div class="px-4 py-3">
                <p class="text-sm text-blue-300/90">
                    <span class="mr-1.5">📋</span>${msg}
                    确认无误后，切换至「<span class="text-blue-400 font-medium">📐 排版</span>」模式上传底稿，即可生成审计报告。
                </p>
            </div>
        </div>`;
    },
};

// 全局注册
window.ChatQuality = ChatQuality;
