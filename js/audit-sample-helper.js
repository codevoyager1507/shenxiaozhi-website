/**
 * AuditSampleHelper — 审计模块"测试样本"下载 + "样本演示"一键运行
 *
 * V2 设计: 注入状态 → 触发模块原生 submit() → 复用完整卡片生命周期
 *   - downloadSample(moduleId)       → GET /api/audit-samples/{moduleId}
 *   - runDemo(moduleId, clickedBtn)  → 注入状态 + 触发原生 submit
 */
const AuditSampleHelper = {

    _apiUrl(path) {
        return (window.ChatInput?.backendUrl || '') + path;
    },

    // ──────────────────────────────────────────────────────────
    // 1. 测试样本下载 (保持不变)
    // ──────────────────────────────────────────────────────────
    async downloadSample(moduleId) {
        try {
            const url = this._apiUrl(`/api/audit-samples/${encodeURIComponent(moduleId)}`);
            const resp = await (window.utils?.fetchWithAuth?.(url) || fetch(url));
            if (!resp.ok) {
                console.warn('[AuditSample] 下载失败:', resp.status, url);
                window.ChatMessages?.addMessage?.(window.utils.friendlyHttpError(resp.status, '下载'), 'assistant');
                return;
            }
            const blob = await resp.blob();
            const disposition = resp.headers.get('content-disposition') || '';
            const fnMatch = disposition.match(/filename\*?=(?:UTF-8''|"?)([^";]+)/i);
            const filename = fnMatch ? decodeURIComponent(fnMatch[1]) : `${moduleId}_测试样本.zip`;
            const a = document.createElement('a');
            a.href = URL.createObjectURL(blob);
            a.download = filename;
            document.body.appendChild(a);
            a.click();
            setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 200);
        } catch (err) {
            console.error('[AuditSample] 下载异常:', err);
            window.ChatMessages?.addMessage?.(`⚠️ 下载异常：${err.message}`, 'assistant');
        }
    },

    // ──────────────────────────────────────────────────────────
    // 2. 样本演示 — 注入状态 + 触发原生 submit
    // ──────────────────────────────────────────────────────────

    _labels: {
        balance_clean: '清洗科目余额表',
        journal_merge: '清洗序时账',
        cashflow_gen: '编制现金流量表',
        fs_consolidation: '帮我合并财务报表',
        ledger_to_tb: '明细账转科目余额表',
        report_review: '复核财审报告',
        tax_report_review: '复核税审报告',
        counterparty_analysis: '对方科目分析',
        expense_matrix: '损益费用矩阵',
        cross_period_analysis: '损益跨期分析',
        journal_entry_test: '会计分录测试',
        rd_ledger_clean: '清洗研发辅助台账',
    },

    _modules: {
        balance_clean: () => window.BalanceCleanModule,
        journal_merge: () => window.JournalMergeModule,
        cashflow_gen: () => window.CashflowGenerateModule,
        fs_consolidation: () => window.FSConsolidationModule,
        ledger_to_tb: () => window.LedgerToTBModule,
        report_review: () => window.ReportReviewModule,
        tax_report_review: () => window.TaxReportReviewModule,
        rd_ledger_clean: () => window.RdLedgerCleanModule,
    },

    _cardSel: { balance_clean: '.bc-upload-card', journal_merge: '.jm-upload-card', cashflow_gen: '.cf-upload-card', fs_consolidation: '.fsc-upload-card', ledger_to_tb: '.ltb-upload-card', report_review: '.rr-upload-card', tax_report_review: '.trr-upload-card', rd_ledger_clean: '.rdlc-upload-card' },
    _dropSel: { balance_clean: '.bc-drop-zone', journal_merge: '.jm-drop-zone', cashflow_gen: '.cf-source-drop', fs_consolidation: '.fsc-single-drop', ledger_to_tb: '.ltb-drop-zone', report_review: '.rr-drop-zone', tax_report_review: '.trr-drop-zone', rd_ledger_clean: '.rdlc-drop-zone' },
    _badgeSel: { balance_clean: '.bc-status-badge', journal_merge: '.jm-status-badge', cashflow_gen: '.cf-status-badge', fs_consolidation: '.fsc-status-badge', ledger_to_tb: '.ltb-status-badge', report_review: '.rr-status-badge', tax_report_review: '.trr-status-badge', rd_ledger_clean: '.rdlc-status-badge' },
    _submitSel: { balance_clean: '.bc-submit-btn', journal_merge: '.jm-submit-btn', cashflow_gen: '.cf-submit-btn', fs_consolidation: '.fsc-submit-btn', ledger_to_tb: '.ltb-submit-btn', report_review: '.rr-submit-btn', tax_report_review: '.trr-submit-btn', rd_ledger_clean: '.rdlc-submit-btn' },
    _readyBadge: { balance_clean: '待清洗', journal_merge: '待清洗', cashflow_gen: '待生成', fs_consolidation: '就绪', ledger_to_tb: '待转换', report_review: '待复核', tax_report_review: '待复核', rd_ledger_clean: '待清洗' },
    _taskTypes: { balance_clean: 'balance_clean', journal_merge: 'journal_clean', cashflow_gen: 'cashflow_generate', fs_consolidation: 'fs_consolidation', ledger_to_tb: 'ledger_to_tb', report_review: 'report_review', tax_report_review: 'tax_report_review', rd_ledger_clean: 'rd_ledger_clean' },

    /** 运行样本演示: 注入状态 → 触发模块原生流程 */
    async runDemo(moduleId, clickedBtn) {
        // 对方科目分析 / 损益费用矩阵走专用路径（共用序时账合并卡片，同一头部两个按钮随 Tab 切换）
        if (moduleId === 'counterparty_analysis' || moduleId === 'expense_matrix' || moduleId === 'cross_period_analysis' || moduleId === 'journal_entry_test') {
            return this._runJournalAnalysisDemo(moduleId, clickedBtn);
        }
        const label = this._labels[moduleId] || moduleId;
        const mod = this._modules[moduleId]?.();
        if (!mod) { console.error('[AuditSample] 未知模块:', moduleId); return; }

        // ① 切换到聊天模式
        const chatInput = window.ChatInput;
        chatInput?.showChatMode?.();
        document.getElementById('welcome-screen')?.classList.add('hidden');
        document.getElementById('messages-container')?.classList.remove('hidden');

        // ② 找到已有卡片 或 新建卡片
        let card = clickedBtn?.closest(this._cardSel[moduleId]);
        if (!card) {
            window.ChatMessages?.addMessage?.(`▶️ 运行样本演示：${label}`, 'user');
            mod.showTaskCard();
            await new Promise(r => setTimeout(r, 150));
            const cards = document.querySelectorAll(this._cardSel[moduleId]);
            card = cards[cards.length - 1];
        }
        if (!card) {
            window.ChatMessages?.addMessage?.('❌ 无法创建任务卡片', 'assistant');
            return;
        }

        // ③ 更新徽章为"准备样本"
        const badge = card.querySelector(this._badgeSel[moduleId]);
        if (badge) {
            badge.textContent = '准备样本...';
            badge.className = this._badgeSel[moduleId].slice(1) + ' px-2.5 py-0.5 rounded-full text-xs font-medium bg-amber-500/20 text-amber-300 border border-amber-500/30 animate-pulse oc-badge-amber';
        }

        try {
            // ④ 后端准备样本文件
            const resp = await window.utils.fetchWithAuth(this._apiUrl('/api/audit-demo-prepare'), {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ module_id: moduleId }),
            });
            if (!resp.ok) {
                const err = await resp.json().catch(() => ({}));
                throw new Error(err.detail || window.utils.friendlyHttpError(resp.status));
            }
            const prepData = await resp.json();
            console.log('[AuditSample] 样本已准备:', prepData);

            // ⑤ 注入状态到模块
            this._injectState(moduleId, mod, prepData);

            // ⑤.5 ledger_to_tb 根据当前激活 tab 决定任务类型/标签/拦截方法
            // journal tab → ledger_to_journal；tb tab → ledger_to_tb（默认）
            const isLedgerJournal = moduleId === 'ledger_to_tb' && mod._activeTab === 'journal';
            const effectiveTaskType = isLedgerJournal ? 'ledger_to_journal' : (this._taskTypes[moduleId] || moduleId);
            const effectiveLabel = isLedgerJournal ? '明细账转序时账' : (this._labels[moduleId] || moduleId);
            const effectiveMethod = isLedgerJournal ? '_showJournalResultCard' : null; // null → _interceptResult 内部默认
            console.log('[AuditSample] 演示任务类型:', effectiveTaskType, '标签:', effectiveLabel);

            // ⑥ 更新卡片 UI (隐藏拖拽区、显示文件、更新徽章、启用按钮)
            this._updateCardUI(moduleId, card, prepData);

            // ⑦ 创建演示历史条目
            const demoTaskId = `demo_${effectiveTaskType}_${Date.now()}`;
            window.ChatSidebar?.createDemoEntry?.({
                task_id: demoTaskId,
                task_type: effectiveTaskType,
                company_name: '演示公司',
            });

            // ⑧ 拦截结果方法以保存演示历史
            this._interceptResult(moduleId, mod, demoTaskId, effectiveMethod, effectiveTaskType);

            // ⑨ 自动点击提交按钮
            const submitBtn = card.querySelector(this._submitSel[moduleId]);
            if (submitBtn) {
                submitBtn.disabled = false;
                submitBtn.classList.remove('opacity-50', 'cursor-not-allowed');
                submitBtn.style.opacity = '1';
                submitBtn.click();
            }

        } catch (err) {
            console.error('[AuditSample] 样本演示失败:', err);
            if (badge) {
                badge.textContent = '演示失败';
                badge.className = this._badgeSel[moduleId].slice(1) + ' px-2.5 py-0.5 rounded-full text-xs font-medium bg-red-500/20 text-red-300 border border-red-500/30 oc-badge-red';
            }
            window.ChatMessages?.addMessage?.(`❌ 样本演示失败: ${err.message}`, 'assistant');
        }
    },

    // ──────────────────────────────────────────────────────────
    // 3. 内部工具
    // ──────────────────────────────────────────────────────────

    /** 注入文件路径到模块内部状态 */
    _injectState(moduleId, mod, prepData) {
        switch (moduleId) {
            case 'balance_clean':
                mod._uploadedFilePaths = prepData.file_paths || [];
                mod._uploadState = 'uploaded';
                mod._pendingFiles = [];
                mod._isDemoMode = true;
                break;
            case 'journal_merge':
                mod._uploadedFilePaths = prepData.file_paths || [];
                mod._uploadState = 'uploaded';
                mod._pendingFiles = [];
                mod._isDemoMode = true;
                break;
            case 'cashflow_gen':
                mod._slotPaths = {
                    balance: prepData.balance_path || '',
                    journal: prepData.journal_path || '',
                };
                mod._activeMode = 'source';
                mod._isDemoMode = true;
                break;
            case 'fs_consolidation':
                mod._uploadedPath = prepData.dir_path || prepData.zip_path || '';
                mod._uploadedMode = prepData.dir_path ? 'dir' : 'zip';
                mod._uploadState = 'uploaded';
                mod._pendingFiles = [];
                mod._activeTab = 'single';  // 样本演示走清洗单体报表路径
                mod._isDemoMode = true;
                break;
            case 'ledger_to_tb':
                if (mod._activeTab === 'journal') {
                    // 转序时账 tab：与转余额表共用同一个样本，取第一个文件作为源文件
                    mod._jnl_uploadedPath = (prepData.file_paths || [])[0] || '';
                    mod._jnl_uploadState = 'uploaded';
                    mod._jnl_pendingFile = null;
                    console.log('[AuditSample] 注入 journal 状态, 路径:', mod._jnl_uploadedPath);
                } else {
                    // 转科目余额表 tab（默认）
                    mod._uploadedFilePaths = prepData.file_paths || [];
                    mod._uploadState = 'uploaded';
                    mod._pendingFiles = [];
                    console.log('[AuditSample] 注入 tb 状态, 文件数:', mod._uploadedFilePaths.length);
                }
                mod._isDemoMode = true;
                break;
            case 'report_review':
                mod._uploadedFilePaths = prepData.file_paths || [];
                mod._uploadState = 'uploaded';
                mod._pendingFiles = [];
                mod._isDemoMode = true;
                break;
            case 'tax_report_review':
                mod._uploadedFilePaths = prepData.file_paths || [];
                mod._uploadState = 'uploaded';
                mod._pendingFiles = [];
                mod._isDemoMode = true;
                break;
            case 'rd_ledger_clean':
                // 台账清洗演示：后端已将文件复制到 task_dir，直接注入 task_id
                mod._uploadedTaskId = prepData.task_id || '';
                mod._uploadState = 'uploaded';
                mod._pendingFiles = [];
                mod._isDemoMode = true;
                break;
        }
    },

    /** 更新卡片 UI: 隐藏拖拽区 → 显示演示文件 → 更新徽章 → 启用按钮 */
    _updateCardUI(moduleId, card, prepData) {
        // 隐藏拖拽区域
        // ledger_to_tb journal tab 使用独立的 drop zone 选择器
        const mod = this._modules[moduleId]?.();
        const dropSel = (moduleId === 'ledger_to_tb' && mod?._activeTab === 'journal')
            ? '.ltb-jnl-drop-zone'
            : this._dropSel[moduleId];
        const dropZone = card.querySelector(dropSel);
        if (dropZone) dropZone.classList.add('hidden');

        // cashflow source 模式: 也隐藏描述区
        if (moduleId === 'cashflow_gen') {
            card.querySelectorAll('.cf-panel').forEach(p => {
                if (p.dataset.panel !== 'source') p.classList.add('hidden');
            });
            card.querySelectorAll('.cf-tab').forEach(t => t.style.pointerEvents = 'none');
        }

        // fs_consolidation 样本演示: 强制切到 single（清洗单体报表）Tab
        if (moduleId === 'fs_consolidation') {
            card.querySelectorAll('.fsc-panel').forEach(p => {
                p.classList.toggle('hidden', p.dataset.panel !== 'single');
            });
            card.querySelectorAll('.fsc-tab').forEach(t => {
                if (t.dataset.tab === 'single') {
                    t.className = 'fsc-tab fsc-tab-single flex-1 px-3 py-2 rounded-md text-sm font-medium transition-all bg-violet-500/20 text-violet-300 border border-violet-500/30 oc-tab-active-violet';
                } else {
                    t.className = `fsc-tab fsc-tab-${t.dataset.tab} flex-1 px-3 py-2 rounded-md text-sm font-medium transition-all text-gray-400`;
                    t.style.pointerEvents = 'none';
                }
            });
        }

        // 创建演示文件列表
        const names = this._extractFileNames(moduleId, prepData);
        const infoEl = document.createElement('div');
        infoEl.className = 'audit-demo-files space-y-1.5';
        infoEl.innerHTML = names.map(n => `
            <div class="flex items-center gap-2 px-3 py-2 rounded-lg bg-amber-500/5 border border-amber-500/20 text-sm">
                <span>📄</span>
                <span class="text-gray-200 truncate flex-1">${this._esc(n)}</span>
                <span class="text-xs text-amber-400 font-medium">演示样本</span>
            </div>`).join('');
        if (dropZone?.parentNode) {
            dropZone.parentNode.insertBefore(infoEl, dropZone.nextSibling);
        }

        // 更新徽章
        const badge = card.querySelector(this._badgeSel[moduleId]);
        if (badge) {
            badge.textContent = this._readyBadge[moduleId];
            badge.className = this._badgeSel[moduleId].slice(1) + ' px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 oc-badge-emerald';
        }

        // 启用提交按钮
        const submitBtn = card.querySelector(this._submitSel[moduleId]);
        if (submitBtn) {
            submitBtn.disabled = false;
            submitBtn.classList.remove('opacity-50', 'cursor-not-allowed');
            submitBtn.style.opacity = '1';
        }
    },

    /** 从 prepData 提取文件名列表 */
    _extractFileNames(moduleId, prepData) {
        const extractName = (p) => String(p).split(/[/\\]/).pop();
        if (prepData.file_paths) return prepData.file_paths.map(extractName);
        if (prepData.balance_path && prepData.journal_path) {
            return [extractName(prepData.balance_path), extractName(prepData.journal_path)];
        }
        if (prepData.dir_path) return [`📁 ${prepData.files_count || 3} 个报表文件`];
        return ['演示样本文件'];
    },

    /** 拦截模块的结果方法, 完成后保存演示历史 */
    /**
     * 拦截模块的结果展示方法，完成后保存演示历史并清理后端 task_history
     * @param {string}      moduleId   - 模块ID
     * @param {object}      mod        - 模块实例
     * @param {string}      demoTaskId - 演示任务ID（localStorage 用）
     * @param {string|null} methodName - 覆盖拦截的方法名（null = 自动推断）
     * @param {string|null} taskType   - 覆盖 task_type（null = 用 _taskTypes[moduleId]）
     */
    _interceptResult(moduleId, mod, demoTaskId, methodName = null, taskType = null) {
        // fs_consolidation 用 _renderResult；ledger journal tab 用 _showJournalResultCard；其他用 _showResultCard
        const mName = methodName || (moduleId === 'fs_consolidation' ? '_renderResult' : '_showResultCard');
        const original = mod[mName];
        if (typeof original !== 'function') {
            console.warn('[AuditSample] _interceptResult: 方法不存在:', mName);
            return;
        }

        const effectiveTaskType = taskType || this._taskTypes[moduleId] || moduleId;
        mod[mName] = function (...args) {
            original.apply(mod, args);
            // 还原原始方法
            mod[mName] = original;
            const result = args[0] || {};

            // 演示完成：清洗类演示会写后端 task_history（真实 task_id），
            // 这里移除 localStorage 的演示占位条目，避免侧边栏双重显示。
            // 财审/税审演示走 audit-pipeline.js，task_history 不会写入，由其自己调 saveDemoResult 保留 completed。
            console.log('[AuditSample] 演示完成，移除 localStorage 占位条目, taskType:', effectiveTaskType);
            window.ChatSidebar?.removeDemoEntry?.(demoTaskId);
            // 给后端 task_history 一点时间写入再刷新侧边栏
            setTimeout(() => window.ChatSidebar?.loadChatHistory?.(), 1000);
        };
    },

    _esc(s) {
        const d = document.createElement('div');
        d.textContent = s;
        return d.innerHTML;
    },

    // ──────────────────────────────────────────────────────────
    // 4. 序时账衍生分析（对方科目分析 / 损益费用矩阵）专用演示
    //     — 共用 jm-upload-card 同一卡片，由 Tab 切换
    //     — 不走 _injectState/_updateCardUI/_interceptResult，直接：
    //       prepare → 切 Tab → setServerPath → 点 submit
    // ──────────────────────────────────────────────────────────
    async _runJournalAnalysisDemo(moduleId, clickedBtn) {
        const mod = window.JournalMergeModule;
        if (!mod) { console.error('[AuditSample] JournalMergeModule 未加载'); return; }
        const label = this._labels[moduleId] || moduleId;
        const tabIdx = (moduleId === 'counterparty_analysis') ? 2
            : (moduleId === 'expense_matrix') ? 3
                : (moduleId === 'journal_entry_test') ? 5
                    : 4;
        const dzKey = (moduleId === 'counterparty_analysis') ? '_caDropzone'
            : (moduleId === 'expense_matrix') ? '_emDropzone'
                : (moduleId === 'journal_entry_test') ? '_jtDropzone'
                    : '_cpDropzone';
        const submitSel = (moduleId === 'counterparty_analysis') ? '.jm-ca-submit'
            : (moduleId === 'expense_matrix') ? '.jm-em-submit'
                : (moduleId === 'journal_entry_test') ? '.jm-jt-submit'
                    : '.jm-cp-submit';

        // ① 切到聊天模式
        window.ChatInput?.showChatMode?.();
        document.getElementById('welcome-screen')?.classList.add('hidden');
        document.getElementById('messages-container')?.classList.remove('hidden');

        // ② 找到/创建卡片
        let card = clickedBtn?.closest('.jm-upload-card');
        if (!card) {
            window.ChatMessages?.addMessage?.(`▶️ 运行样本演示：${label}`, 'user');
            mod.showTaskCard();
            await new Promise(r => setTimeout(r, 150));
            const cards = document.querySelectorAll('.jm-upload-card');
            card = cards[cards.length - 1];
        }
        if (!card) {
            window.ChatMessages?.addMessage?.('❌ 无法创建任务卡片', 'assistant');
            return;
        }

        // ③ 切到对应 Tab
        const tabBtn = card.querySelector(`button[data-tab="${tabIdx}"]`);
        if (tabBtn) mod._switchTab(tabBtn, tabIdx);
        await new Promise(r => setTimeout(r, 50));

        // ④ 拉样本
        try {
            const resp = await window.utils.fetchWithAuth(this._apiUrl('/api/audit-demo-prepare'), {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ module_id: moduleId }),
            });
            if (!resp.ok) {
                const err = await resp.json().catch(() => ({}));
                throw new Error(err.detail || window.utils.friendlyHttpError(resp.status));
            }
            const prepData = await resp.json();
            console.log('[AuditSample] 样本已准备:', prepData);

            // ⑤ 注入到 UnifiedDropzone
            const dz = mod[dzKey];
            if (!dz?.setServerPath) {
                throw new Error('UnifiedDropzone 未就绪或缺少 setServerPath（请刷新页面）');
            }
            dz.setServerPath('balance', prepData.balance_path);
            dz.setServerPath('journal', prepData.journal_path);

            // ⑥ 启用并点击 submit
            const submitBtn = card.querySelector(submitSel);
            if (submitBtn) {
                submitBtn.disabled = false;
                submitBtn.click();
            }
        } catch (err) {
            console.error('[AuditSample] 序时账衍生分析样本演示失败:', err);
            window.ChatMessages?.addMessage?.(`❌ 样本演示失败: ${err.message}`, 'assistant');
        }
    },
};

window.AuditSampleHelper = AuditSampleHelper;
