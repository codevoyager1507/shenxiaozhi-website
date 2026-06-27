/**
 * OpenCPAi 智能任务选择卡模块
 * task-chooser-card.js
 * ================================
 * 纯UI模块：文件上传后、用户未选模式时，展示推荐操作卡片
 * 
 * 职责：
 *   1. show(classifiedFiles) — 根据文件类型渲染推荐按钮卡片
 *   2. _rankRecommendations(classifiedFiles) — 智能排序推荐列表
 *   3. _onChoose(mode) — 用户点击推荐按钮的回调
 * 
 * 依赖：
 *   - window.IntentRouter.routeToModule()
 *   - window.ChatMessages.addMessageHTML() / addMessage()
 *   - window.ChatInput.setServiceMode()
 *   - window.ChatInput.$input (更新 placeholder)
 * ================================
 */

const TaskChooserCard = {
    // ========== 推荐项配置 ==========
    RECOMMENDATIONS: {
        preaudit: { icon: '🔍', label: '预审检查', desc: '快速发现账套问题' },
        audit: { icon: '📊', label: '生成财审底稿', desc: '一键生成全套工作底稿' },
        tax: { icon: '💰', label: '生成税审底稿', desc: '汇算清缴鉴证底稿' },
        rd: { icon: '🔬', label: '研发加计扣除', desc: '研发费辅助台账' },
        clean: { icon: '🧹', label: '清洗数据', desc: '标准化财务账套' },
        report_layout: { icon: '📐', label: '排版报告', desc: '自动排版+导出PDF' },
        report_review: { icon: '✅', label: '复核报告', desc: '审计报告智能复核' },
        consolidation: { icon: '🏢', label: '合并审计', desc: '多主体合并底稿' },
    },

    /**
     * 根据已分类文件智能排序推荐列表
     * @param {object} classifiedFiles - { balance, journal, statement, prior_report, ... }
     * @returns {string[]} - 推荐模式列表（按优先级排序）
     */
    _rankRecommendations(classifiedFiles) {
        const cf = classifiedFiles || {};
        const hasBalance = !!cf.balance;
        const hasJournal = !!cf.journal;
        const hasStatement = Array.isArray(cf.statement) ? cf.statement.length > 0 : !!cf.statement;
        const hasPriorReport = !!cf.prior_report;
        // ⭐ 只有年度申报表才强推税审；季度/增值税属于财审输入数据
        const hasTaxAnnual = !!cf.income_tax_annual;
        const hasVAT = !!cf.vat_return;

        const ranked = [];

        // 有年度企业所得税申报表 → 税审优先
        if (hasTaxAnnual) {
            ranked.push('tax');
        }

        // 有余额表 + 序时账 → 财审优先
        if (hasBalance && hasJournal) {
            ranked.push('audit');
            if (!ranked.includes('tax')) ranked.push('tax');
            ranked.push('preaudit');
        }
        // 有余额表但无序时账 → 预审优先
        else if (hasBalance) {
            ranked.push('preaudit');
            ranked.push('audit');
        }

        // 有审计报告 PDF → 复核（报告复核仅支持 PDF）
        if (hasPriorReport) {
            ranked.push('report_review');
        }

        // 清洗总是可用
        if (hasBalance || hasJournal || hasStatement) {
            ranked.push('clean');
        }

        // ⭐ 排版选项
        ranked.push('report_layout');

        // 去重 + 限制最多6个推荐（支持2行）
        const seen = new Set();
        const result = [];
        for (const mode of ranked) {
            if (!seen.has(mode) && result.length < 6) {
                seen.add(mode);
                result.push(mode);
            }
        }

        // 至少保证有2个推荐（兜底：预审 + 财审）
        if (result.length === 0) {
            result.push('preaudit', 'audit');
        } else if (result.length === 1) {
            if (!result.includes('audit')) result.push('audit');
            else result.push('preaudit');
        }

        console.log(`[TaskChooserCard] 推荐排序: [${result.join(', ')}]`);
        return result;
    },

    /**
     * 展示"智能任务选择卡"
     * @param {object} classifiedFiles - 分类后的文件对象
     */
    show(classifiedFiles) {
        console.log('[TaskChooserCard] 展示智能任务选择卡');

        const modes = this._rankRecommendations(classifiedFiles);

        // 生成推荐按钮 HTML
        const buttonsHtml = modes.map(mode => {
            const rec = this.RECOMMENDATIONS[mode];
            if (!rec) return '';
            return `<button 
                onclick="TaskChooserCard._onChoose('${mode}')" 
                class="flex items-center gap-2 px-4 py-2.5 rounded-xl border border-white/10 hover:border-accent-purple/50 hover:bg-accent-purple/10 transition-all text-sm text-gray-300 hover:text-white"
                title="${rec.desc}"
            >
                <span class="text-base">${rec.icon}</span>
                <span>${rec.label}</span>
            </button>`;
        }).join('\n');

        const cardHtml = `
<div class="task-chooser-card bg-gradient-to-br from-slate-900/50 to-slate-800/30 border border-white/10 rounded-2xl p-5 my-4 max-w-lg">
    <div class="mb-4">
        <h3 class="text-white font-medium text-sm mb-1">接下来您想做什么？</h3>
        <p class="text-gray-500 text-xs">选择操作，或在输入框直接输入指令</p>
    </div>
    
    <div class="flex flex-wrap gap-2 mb-4">
        ${buttonsHtml}
    </div>
    
    <div class="flex items-center gap-2 text-xs text-gray-600">
        <span>💡</span>
        <span>也可以输入 "帮我预审" / "做财审底稿" / "帮我排版" 等指令</span>
    </div>
</div>`;

        if (window.ChatMessages?.addMessageHTML) {
            window.ChatMessages.addMessageHTML(cardHtml, 'assistant');
        }

        // 更新输入框 placeholder 提示
        this._updatePlaceholder();

        // 保存 classifiedFiles 供后续路由使用
        this._pendingClassifiedFiles = classifiedFiles;
    },

    /**
     * 用户点击推荐按钮
     * @param {string} mode - 目标模式
     */
    _onChoose(mode) {
        console.log(`[TaskChooserCard] 用户选择: ${mode}`);

        // 移除选择卡（视觉上标记为"已选择"）
        const $card = document.querySelector('.task-chooser-card');
        if ($card) {
            const rec = this.RECOMMENDATIONS[mode];
            $card.innerHTML = `
                <div class="flex items-center gap-2 text-sm text-green-400">
                    <span>✓</span>
                    <span>已选择：${rec?.icon || ''} ${rec?.label || mode}</span>
                </div>`;
            $card.classList.remove('p-5');
            $card.classList.add('p-3');
        }

        // 路由到对应模块
        const classifiedFiles = this._pendingClassifiedFiles;
        if (window.IntentRouter?.routeToModule) {
            window.IntentRouter.routeToModule(mode, {
                userMessage: `用户点击推荐: ${mode}`,
            });
        } else {
            // 降级：直接走 showFileCardsUI
            const showFn = window.ChatResult?.showFileCardsUI?.bind?.(window.ChatResult)
                || window.ChatPage?.showFileCardsUI?.bind?.(window.ChatPage);
            if (showFn && classifiedFiles) {
                if (window.ChatInput?.setServiceMode) {
                    window.ChatInput.setServiceMode(mode);
                }
                showFn(classifiedFiles, { pipelineType: mode });
            }
        }
    },

    /**
     * 更新输入框 placeholder（已上传文件 + 未选模式状态）
     */
    _updatePlaceholder() {
        const $input = window.ChatInput?.$input;
        if ($input) {
            $input.placeholder = '输入指令：帮我预审 / 生成财审底稿 / 帮我排版...';
            console.log('[TaskChooserCard] placeholder 已更新为指令提示');
        }
    },

    // 暂存的文件分类数据
    _pendingClassifiedFiles: null,
};

// 全局挂载
window.TaskChooserCard = TaskChooserCard;
