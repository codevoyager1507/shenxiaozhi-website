/**
 * history-card-entries.js — 所有业务模块的历史卡片注册 v1.0
 * =============================================================
 * 新增模块 = 在此文件添加一段 HistoryCardRegistry.register({...})
 * 不需要改 chat-sidebar.js
 *
 * 加载顺序：history-card-registry.js 之后
 * 版本: 1.0  日期: 2026-03-28
 */

'use strict';

(function () {

    const R = HistoryCardRegistry;

    // ══════════════════════════════════════════════
    //  咨询类
    // ══════════════════════════════════════════════
    R.register({
        taskType: 'chat',
        label: '咨询',
        badgeColor: 'bg-emerald-500/20 text-emerald-400 oc-badge-emerald',
        category: 'chat',
        chatOnly: true,
        sessionType: 'chat',
        serviceMode: 'consult',
        aliases: ['consult'],
    });

    // ══════════════════════════════════════════════
    //  工具类 — 合同生成（原 "办公" 分类，已并入工具 tab）
    // ══════════════════════════════════════════════
    R.register({
        taskType: 'office',
        label: '合同生成',
        badgeColor: 'bg-orange-500/20 text-orange-400 oc-badge-orange',
        category: 'tools',
        chatOnly: true,
        sessionType: 'office',
        serviceMode: 'office',
        aliases: ['contract'],
        cards: [
            {
                metaType: 'contract_task',
                restore: (meta) => window.ContractModule?._showTaskCardReadOnly?.(meta),
                delay: 50,
            },
            {
                metaType: 'contract_biz_confirm',
                restore: (meta) => window.ContractModule?._showBizConfirmCardReadOnly?.(meta),
                delay: 100,
            },
            {
                metaType: 'contract_result',
                restore: (meta) => window.ContractModule?._showResultCard?.(meta),
                delay: 200,
            },
        ],
    });

    // ══════════════════════════════════════════════
    //  清洗类 — 科目余额表
    // ══════════════════════════════════════════════
    R.register({
        taskType: 'balance_clean',
        label: '清洗',
        badgeColor: 'bg-emerald-500/20 text-emerald-400 oc-badge-emerald',
        category: 'clean',
        sessionType: 'clean',
        serviceMode: 'preaudit',
        aliases: ['cleaning'],
        cards: [
            {
                metaType: 'balance_clean_task',
                restore: (meta) => window.BalanceCleanModule?._showUploadCardReadOnly?.(meta),
                delay: 50,
            },
            {
                metaType: 'balance_clean_result',
                restore: (meta) => window.BalanceCleanModule?._showResultCard?.(meta),
                delay: 100,
            },
        ],
        resultRenderer: (data) => {
            if (window.BalanceCleanModule?._showResultCard) {
                window.BalanceCleanModule._showResultCard(data);
            }
        },
    });

    // ══════════════════════════════════════════════
    //  转换类 — 明细账转科目余额表
    // ══════════════════════════════════════════════
    R.register({
        taskType: 'ledger_to_tb',
        label: '转换',
        badgeColor: 'bg-violet-500/20 text-violet-400 oc-badge-violet',
        category: 'clean',
        sessionType: 'clean',
        serviceMode: 'preaudit',
        aliases: ['detail_ledger_to_tb'],
        cards: [
            {
                metaType: 'ledger_to_tb_task',
                restore: (meta) => window.LedgerToTBModule?._showUploadCardReadOnly?.(meta),
                delay: 50,
            },
            {
                metaType: 'ledger_to_tb_result',
                restore: (meta) => window.LedgerToTBModule?._showResultCard?.(meta),
                delay: 100,
            },
        ],
        resultRenderer: (data) => {
            if (window.LedgerToTBModule?._showResultCard) {
                window.LedgerToTBModule._showResultCard(data);
            }
        },
    });

    // ══════════════════════════════════════════════
    //  转换类 — 明细账转序时账
    // ══════════════════════════════════════════════
    R.register({
        taskType: 'ledger_to_journal',
        label: '转换',
        badgeColor: 'bg-teal-500/20 text-teal-400 oc-badge-teal',
        category: 'clean',
        sessionType: 'clean',
        serviceMode: 'preaudit',
        cards: [
            {
                metaType: 'ledger_to_journal_task',
                restore: (meta) => window.LedgerToTBModule?._showUploadCardReadOnly?.(meta),
                delay: 50,
            },
            {
                metaType: 'ledger_to_journal_result',
                restore: (meta) => window.LedgerToTBModule?._showJournalResultCard?.(meta),
                delay: 100,
            },
        ],
        resultRenderer: (data) => {
            window.LedgerToTBModule?._showJournalResultCard?.(data);
        },
    });

    // ══════════════════════════════════════════════
    //  清洗类 — 通用清洗
    // ══════════════════════════════════════════════
    R.register({
        taskType: 'clean',
        label: '清洗',
        badgeColor: 'bg-emerald-500/20 text-emerald-400 oc-badge-emerald',
        category: 'clean',
        chatOnly: true,
        sessionType: 'clean',
        serviceMode: 'preaudit',
        aliases: ['cleaning', 'clean_document'],
        resultRenderer: (data) => {
            if (window.PreauditPipeline?._showCleanDocumentResult) {
                window.PreauditPipeline._showCleanDocumentResult(data);
            } else {
                window.ChatResult?.showCompletedResult?.(data);
            }
        },
    });

    // ══════════════════════════════════════════════
    //  清洗类 — 序时账
    // ══════════════════════════════════════════════
    R.register({
        taskType: 'journal_clean',
        label: '清洗',
        badgeColor: 'bg-emerald-500/20 text-emerald-400 oc-badge-emerald',
        category: 'clean',
        sessionType: 'clean',
        serviceMode: 'preaudit',
        aliases: ['journal_merge'],
        cards: [
            {
                metaType: 'journal_merge_task',
                restore: (meta) => window.JournalMergeModule?._showUploadCardReadOnly?.(meta),
                delay: 50,
            },
            {
                metaType: 'journal_merge_result',
                restore: (meta) => window.JournalMergeModule?._showResultCard?.(meta),
                delay: 100,
            },
        ],
        resultRenderer: (data) => {
            if (window.JournalMergeModule?._showResultCard) {
                window.JournalMergeModule._showResultCard(data);
            }
        },
    });

    // ══════════════════════════════════════════════
    //  清洗类 — 银行流水（dev-only）
    // ══════════════════════════════════════════════
    R.register({
        taskType: 'bank_flow_clean',
        label: '清洗银行流水',
        badgeColor: 'bg-sky-500/20 text-sky-300 oc-badge-sky',
        category: 'clean',
        sessionType: 'clean',
        serviceMode: 'preaudit',
        aliases: ['bank_flow'],
        cards: [
            {
                metaType: 'bank_flow_result',
                restore: (meta) => window.BankFlowModule?.restoreFromHistory?.(meta),
                delay: 100,
            },
        ],
        resultRenderer: (data) => {
            if (window.BankFlowModule?._showResultCard) {
                window.BankFlowModule._showResultCard(data);
            }
        },
    });

    // ══════════════════════════════════════════════
    //  核对类 — 银行余额核对 (Tab B, dev-only)
    // ══════════════════════════════════════════════
    R.register({
        taskType: 'bank_flow_reconcile',
        label: '银行余额核对',
        badgeColor: 'bg-emerald-500/20 text-emerald-300 oc-badge-emerald',
        category: 'clean',
        sessionType: 'clean',
        serviceMode: 'preaudit',
        aliases: ['reconcile_bank_balance'],
        cards: [
            {
                metaType: 'bank_flow_reconcile_result',
                restore: (meta) => window.BankFlowReconcileModule?.restoreFromHistory?.(meta),
                delay: 100,
            },
        ],
        resultRenderer: (data) => {
            if (window.BankFlowReconcileModule?._showResultCard) {
                window.BankFlowReconcileModule._showResultCard(data);
            }
        },
    });

    // ══════════════════════════════════════════════
    //  核查类 — 大额银行流水双向测试 (Tab C, dev-only)
    // ══════════════════════════════════════════════
    R.register({
        taskType: 'bank_gl_match_large',
        label: '大额双向测试',
        badgeColor: 'bg-violet-500/20 text-violet-300 oc-badge-violet',
        category: 'clean',
        sessionType: 'clean',
        serviceMode: 'preaudit',
        aliases: ['bank_gl_match'],
        cards: [
            {
                metaType: 'bank_gl_match_result',
                restore: (meta) => window.BankGlMatchModule?.restoreFromHistory?.(meta),
                delay: 100,
            },
        ],
        resultRenderer: (data) => {
            if (window.BankGlMatchModule?._showResultCard) {
                window.BankGlMatchModule._showResultCard(data);
            }
        },
    });

    // ══════════════════════════════════════════════
    //  分析类 — 对方科目分析（序时账衍生）
    // ══════════════════════════════════════════════
    R.register({
        taskType: 'counterparty',
        label: '对方科目分析',
        badgeColor: 'bg-sky-500/20 text-sky-400 oc-badge-sky',
        category: 'value_add',
        sessionType: 'value_add',
        serviceMode: 'preaudit',
        aliases: ['counterparty_analysis'],
        cards: [
            {
                metaType: 'counterparty_result',
                restore: (meta) => window.JournalMergeModule?._showCounterpartyResultReadOnly?.(meta),
                delay: 100,
            },
        ],
        resultRenderer: (data) => {
            if (window.JournalMergeModule?._showCounterpartyResult) {
                window.JournalMergeModule._showCounterpartyResult(data);
            }
        },
    });

    // ══════════════════════════════════════════════
    //  分析类 — 损益费用矩阵（序时账衍生）
    // ══════════════════════════════════════════════
    R.register({
        taskType: 'expense_matrix',
        label: '费用矩阵',
        badgeColor: 'bg-blue-500/20 text-blue-400 oc-badge-blue',
        category: 'value_add',
        sessionType: 'value_add',
        serviceMode: 'preaudit',
        cards: [
            {
                metaType: 'expense_matrix_result',
                restore: (meta) => window.JournalMergeModule?._showExpenseMatrixResultReadOnly?.(meta),
                delay: 100,
            },
        ],
        resultRenderer: (data) => {
            if (window.JournalMergeModule?._showExpenseMatrixResult) {
                window.JournalMergeModule._showExpenseMatrixResult(data);
            }
        },
    });

    // ══════════════════════════════════════════════
    //  分析类 — 损益跨期分析（序时账衍生）
    // ══════════════════════════════════════════════
    R.register({
        taskType: 'cross_period',
        label: '损益跨期分析',
        badgeColor: 'bg-amber-500/20 text-amber-400 oc-badge-amber',
        category: 'value_add',
        sessionType: 'value_add',
        serviceMode: 'preaudit',
        aliases: ['cross_period_analysis'],
        cards: [
            {
                metaType: 'cross_period_result',
                restore: (meta) => window.JournalMergeModule?._showCrossPeriodResultReadOnly?.(meta),
                delay: 100,
            },
        ],
        resultRenderer: (data) => {
            if (window.JournalMergeModule?._showCrossPeriodResult) {
                window.JournalMergeModule._showCrossPeriodResult(data);
            }
        },
    });

    // ══════════════════════════════════════════════
    //  分析类 — 会计分录测试（序时账衍生）
    // ══════════════════════════════════════════════
    R.register({
        taskType: 'journal_entry_test',
        label: '会计分录测试',
        badgeColor: 'bg-violet-500/20 text-violet-400 oc-badge-violet',
        category: 'value_add',
        sessionType: 'value_add',
        serviceMode: 'preaudit',
        aliases: ['journal_entry_test'],
        cards: [
            {
                metaType: 'entry_test_result',
                restore: (meta) => window.JournalMergeModule?._showEntryTestResultReadOnly?.(meta),
                delay: 100,
            },
        ],
        resultRenderer: (data) => {
            if (window.JournalMergeModule?._showEntryTestResult) {
                window.JournalMergeModule._showEntryTestResult(data);
            }
        },
    });

    // ══════════════════════════════════════════════
    //  合并类 — 合并财务报表简版（不含附注，帮我合并财务报表）
    // ══════════════════════════════════════════════
    R.register({
        taskType: 'fs_consolidation',
        label: '合并财务报表简版',
        badgeColor: 'bg-violet-500/20 text-violet-400 oc-badge-violet',
        category: 'value_add',
        sessionType: 'fs_consolidation',
        serviceMode: 'preaudit',
        cards: [
            {
                metaType: 'fsc_task',
                restore: (meta) => window.FSConsolidationModule?._showUploadCardReadOnly?.(meta),
                delay: 50,
            },
            {
                metaType: 'fsc_result',
                restore: (meta) => window.FSConsolidationModule?._renderResult?.(meta, null),
                delay: 100,
            },
        ],
        resultRenderer: (data) => {
            if (window.FSConsolidationModule?._showResultCardReadOnly) {
                window.FSConsolidationModule._showResultCardReadOnly(data);
            } else {
                window.ChatResult?.showCompletedResult?.(data);
            }
        },
    });

    // ══════════════════════════════════════════════
    //  清洗类 — 现金流量表
    // ══════════════════════════════════════════════
    R.register({
        taskType: 'cashflow_generate',
        label: '清洗·现金流',
        badgeColor: 'bg-cyan-500/20 text-cyan-400 oc-badge-cyan',
        category: 'clean',
        sessionType: 'cashflow_generate',
        serviceMode: 'preaudit',
        cards: [
            {
                metaType: 'cashflow_generate_task',
                restore: (meta) => window.CashflowGenerateModule?._showTaskCardReadOnly?.(meta),
                delay: 50,
            },
            {
                metaType: 'cashflow_generate_result',
                restore: (meta) => window.CashflowGenerateModule?._showResultCardReadOnly?.(meta),
                delay: 100,
            },
            {
                metaType: 'cashflow_generate_batch_result',
                restore: (meta) => window.CashflowGenerateModule?._showBatchResultCardReadOnly?.(meta),
                delay: 100,
            },
        ],
        resultRenderer: (data) => {
            if (data?.mode === 'batch') {
                window.CashflowGenerateModule?._showBatchResultCardReadOnly?.(data);
            } else if (window.CashflowGenerateModule?._showResultCardReadOnly) {
                window.CashflowGenerateModule._showResultCardReadOnly(data);
            }
        },
    });

    // ══════════════════════════════════════════════
    //  预审类
    // ══════════════════════════════════════════════
    R.register({
        taskType: 'preaudit',
        label: '预审',
        badgeColor: 'bg-green-500/20 text-green-400 oc-badge-green',
        category: 'preaudit',
        sessionType: 'preaudit',
        serviceMode: 'preaudit',
        aliases: ['quick_preaudit'],
        resultRenderer: (data) => {
            if (window.PreauditPipeline?._showQuickPreauditResult) {
                window.PreauditPipeline._showQuickPreauditResult(data);
            } else {
                window.ChatResult?.showCompletedResult?.(data);
            }
        },
    });

    // ══════════════════════════════════════════════
    //  财审类
    // ══════════════════════════════════════════════
    R.register({
        taskType: 'audit',
        label: '财审',
        badgeColor: 'bg-blue-500/20 text-blue-400 oc-badge-blue',
        category: 'audit',
        sessionType: 'audit',
        serviceMode: 'audit',
        aliases: ['annual_audit'],
    });

    R.register({
        taskType: 'special_audit',
        label: '专审',
        badgeColor: 'bg-blue-500/20 text-blue-400 oc-badge-blue',
        category: 'audit',
        sessionType: 'audit',
        serviceMode: 'audit',
    });

    // ══════════════════════════════════════════════
    //  税审类
    // ══════════════════════════════════════════════
    R.register({
        taskType: 'tax_audit',
        label: '税审',
        badgeColor: 'bg-amber-500/20 text-amber-400 oc-badge-amber',
        category: 'tax',
        sessionType: 'tax_audit',
        serviceMode: 'tax',
        aliases: ['tax'],
        resultRenderer: (data) => {
            if (window.TaxPipeline?._showTaxAuditResult) {
                window.TaxPipeline._showTaxAuditResult(data);
            } else {
                window.ChatResult?.showCompletedResult?.(data);
            }
        },
    });

    // ══════════════════════════════════════════════
    //  增值类 — 财税联审
    // ══════════════════════════════════════════════
    R.register({
        taskType: 'audit_and_tax',
        label: '增值·财税联审',
        badgeColor: 'bg-violet-500/20 text-violet-400 oc-badge-violet',
        category: 'value_add',
        sessionType: 'audit_and_tax',
        serviceMode: 'audit_and_tax',
        resultRenderer: (data) => {
            window.ChatResult?.showCompletedResult?.(data);
        },
    });

    // ══════════════════════════════════════════════
    //  增值类 — 三年财审
    // ══════════════════════════════════════════════
    R.register({
        taskType: 'multi_year_audit',
        label: '增值·三年财审',
        badgeColor: 'bg-violet-500/20 text-violet-400 oc-badge-violet',
        category: 'value_add',
        sessionType: 'multi_year_audit',
        serviceMode: 'audit',
        aliases: ['value_add_multi_year_audit'],
        resultRenderer: (data) => {
            if (window.MultiYearAuditModule?._showMultiYearResult) {
                window.MultiYearAuditModule._showMultiYearResult(data);
            } else {
                window.ChatResult?.showCompletedResult?.(data);
            }
        },
    });

    // ══════════════════════════════════════════════
    //  合并类 — 总分合并完整版（含附注+底稿，branch_audit 流水线）
    // ══════════════════════════════════════════════
    R.register({
        taskType: 'consolidation',
        label: '总分合并完整版',
        badgeColor: 'bg-violet-500/20 text-violet-400 oc-badge-violet',
        category: 'value_add',
        sessionType: 'consolidation',
        serviceMode: 'consolidation',
        cards: [
            {
                metaType: 'conso_audit_task',
                restore: (meta) => window.ConsolidationAuditModule?._showUploadCardReadOnly?.(meta),
                delay: 50,
            },
            {
                metaType: 'conso_audit_result',
                restore: (meta) => window.ConsolidationAuditModule?._showResultCardReadOnly?.(meta),
                delay: 100,
            },
        ],
        resultRenderer: (data) => {
            if (window.ConsolidationAuditModule?._showResultCardReadOnly) {
                window.ConsolidationAuditModule._showResultCardReadOnly(data);
            } else if (window.ConsolidationResult?.render) {
                const $c = document.getElementById('messages-container');
                if ($c) {
                    const cardEl = window.ConsolidationResult.render(data);
                    $c.appendChild(cardEl);
                }
            } else {
                window.ChatResult?.showCompletedResult?.(data);
            }
        },
    });

    // ══════════════════════════════════════════════
    //  合并类 — 母子合并完整版（含附注+底稿，subsidiary_audit 流水线）
    // ══════════════════════════════════════════════
    R.register({
        taskType: 'subsidiary_audit',
        label: '母子合并完整版',
        badgeColor: 'bg-violet-500/20 text-violet-400 oc-badge-violet',
        category: 'value_add',
        sessionType: 'subsidiary_audit',
        serviceMode: 'consolidation',
        cards: [
            {
                metaType: 'conso_audit_task',
                restore: (meta) => window.ConsolidationAuditModule?._showUploadCardReadOnly?.(meta),
                delay: 50,
            },
            {
                metaType: 'conso_audit_result',
                restore: (meta) => window.ConsolidationAuditModule?._showResultCardReadOnly?.(meta),
                delay: 100,
            },
        ],
        resultRenderer: (data) => {
            if (window.ConsolidationAuditModule?._showResultCardReadOnly) {
                window.ConsolidationAuditModule._showResultCardReadOnly(data);
            } else {
                window.ChatResult?.showCompletedResult?.(data);
            }
        },
    });

    // ══════════════════════════════════════════════
    //  增值类 — 合并 Tb 与附注 (母子合并 Step 3)
    // ══════════════════════════════════════════════
    R.register({
        taskType: 'conso_workpaper',
        label: '合并 Tb 与附注',
        badgeColor: 'bg-indigo-500/20 text-indigo-400 oc-badge-indigo',
        category: 'value_add',
        sessionType: 'conso_workpaper',
        serviceMode: 'consolidation',
        cards: [
            {
                metaType: 'conso_workpaper_task',
                restore: (meta) => window.ConsoMergerStep3?._showUploadCardReadOnly?.(meta),
                delay: 50,
            },
            {
                metaType: 'conso_workpaper_result',
                restore: (meta) => window.ConsoMergerStep3?._showResultCardReadOnly?.(meta),
                delay: 100,
            },
        ],
        resultRenderer: (data) => {
            if (window.ConsoMergerStep3?._showResultCardReadOnly) {
                window.ConsoMergerStep3._showResultCardReadOnly(data);
            } else {
                window.ChatResult?.showCompletedResult?.(data);
            }
        },
    });

    // ══════════════════════════════════════════════
    //  增值类 — 报告复核
    // ══════════════════════════════════════════════
    R.register({
        taskType: 'report_review',
        label: '增值·报告复核',
        badgeColor: 'bg-violet-500/20 text-violet-400 oc-badge-violet',
        category: 'value_add',
        sessionType: 'report_review',
        serviceMode: 'audit',
        cards: [
            {
                metaType: 'report_review_task',
                restore: (meta) => window.ReportReviewModule?._showUploadCardReadOnly?.(meta),
                delay: 50,
            },
            {
                metaType: 'report_review_result',
                restore: (meta) => window.ReportReviewModule?._showResultCardReadOnly?.(meta),
                delay: 100,
            },
        ],
        resultRenderer: (data) => {
            if (!window.ReportReviewModule?._showResultCardReadOnly) return;
            // output_files: 后端 restore 返回 [{type, name, path}]，需转为 {review_pdf: path} dict
            let outputFilesDict = data.output_files;
            if (Array.isArray(data.output_files)) {
                outputFilesDict = {};
                data.output_files.forEach(f => {
                    if (f.type && f.path) outputFilesDict[f.type] = f.path;
                });
            }
            // quality_warnings 中可能携带复核元数据
            const qw = (data.quality_warnings && data.quality_warnings.length > 0 && typeof data.quality_warnings[0] === 'object' && data.quality_warnings[0].total_checks != null)
                ? data.quality_warnings[0] : {};
            window.ReportReviewModule._showResultCardReadOnly({
                ...data,
                output_files: outputFilesDict,
                review_year: data.review_year || qw.review_year || data.audit_year || '',
                total_checks: data.total_checks || qw.total_checks || 0,
                issues_found: data.issues_found || qw.issues_found || 0,
                issues: data.issues || qw.issues || [],
            });
        },
    });

    // ══════════════════════════════════════════════
    //  免费类 — 税审报告复核（V4.4）
    // ══════════════════════════════════════════════
    R.register({
        taskType: 'tax_report_review',
        label: '税审复核',
        badgeColor: 'bg-emerald-500/20 text-emerald-400 oc-badge-emerald',
        category: 'value_add',
        sessionType: 'tax_report_review',
        serviceMode: 'audit',
        cards: [
            {
                metaType: 'tax_report_review_task',
                restore: (meta) => window.TaxReportReviewModule?._showUploadCardReadOnly?.(meta),
                delay: 50,
            },
            {
                metaType: 'tax_report_review_result',
                restore: (meta) => window.TaxReportReviewModule?._showResultCardReadOnly?.(meta),
                delay: 100,
            },
        ],
        resultRenderer: (data) => {
            if (!window.TaxReportReviewModule?._showResultCardReadOnly) return;
            let outputFilesDict = data.output_files;
            if (Array.isArray(data.output_files)) {
                outputFilesDict = {};
                data.output_files.forEach(f => {
                    if (f.type && f.path) outputFilesDict[f.type] = f.path;
                });
            }
            const qw = (data.quality_warnings && data.quality_warnings.length > 0
                && typeof data.quality_warnings[0] === 'object'
                && data.quality_warnings[0].total_checks != null)
                ? data.quality_warnings[0] : {};
            window.TaxReportReviewModule._showResultCardReadOnly({
                ...data,
                output_files: outputFilesDict,
                period: data.period || qw.period || '',
                total_checks: data.total_checks || qw.total_checks || 0,
                issues_found: (data.fail_count || qw.fail_count || 0)
                    + (data.warn_count || qw.warn_count || 0)
                    + (data.risk_count || qw.risk_count || 0),
                issues: data.issues || qw.issues || [],
            });
        },
    });

    // ══════════════════════════════════════════════
    //  增值类 — 报告解析
    // ══════════════════════════════════════════════
    R.register({
        taskType: 'report_parse',
        label: '增值·报告解析',
        badgeColor: 'bg-violet-500/20 text-violet-400 oc-badge-violet',
        category: 'value_add',
        sessionType: 'value_add',
        serviceMode: 'audit',
        cards: [
            {
                metaType: 'report_parse_task',
                restore: (meta) => window.ReportParseModule?._showUploadCardReadOnly?.(meta),
                delay: 50,
            },
            {
                metaType: 'report_parse_result',
                restore: (meta) => window.ReportParseModule?._showResultCardReadOnly?.(meta),
                delay: 100,
            },
        ],
        resultRenderer: (data) => {
            if (window.ReportParseModule?._showResultCardReadOnly) {
                window.ReportParseModule._showResultCardReadOnly(data);
            }
        },
    });

    // ══════════════════════════════════════════════
    //  增值类 — 通用增值
    // ══════════════════════════════════════════════
    R.register({
        taskType: 'value_add',
        label: '增值',
        badgeColor: 'bg-violet-500/20 text-violet-400 oc-badge-violet',
        category: 'value_add',
        sessionType: 'value_add',
        serviceMode: 'audit',
    });

    // ══════════════════════════════════════════════
    //  研发类
    // ══════════════════════════════════════════════
    R.register({
        taskType: 'rd_ledger',
        label: '研发',
        badgeColor: 'bg-cyan-500/20 text-cyan-400 oc-badge-cyan',
        category: 'rnd',
        sessionType: 'rd_ledger',
        serviceMode: 'rd',
        aliases: ['rnd_audit', 'rd'],
        resultRenderer: (data) => {
            if (window.RDPipeline?._showRDResult) {
                window.RDPipeline._showRDResult(data);
            } else {
                window.ChatResult?.showCompletedResult?.(data);
            }
        },
    });

    // ══════════════════════════════════════════════
    //  研发加计扣除鉴证类
    // ══════════════════════════════════════════════
    R.register({
        taskType: 'rd_tax_cert',
        label: '研发鉴证',
        badgeColor: 'bg-violet-500/20 text-violet-400 oc-badge-violet',
        category: 'rnd',
        sessionType: 'rd_tax_cert',
        serviceMode: 'rd',
        aliases: ['rdtax'],
        resultRenderer: (data) => {
            if (window.RDPipeline?._showRDResult) {
                window.RDPipeline._showRDResult(data);
            } else {
                window.ChatResult?.showCompletedResult?.(data);
            }
        },
    });

    R.register({
        taskType: 'rd_special_audit',
        label: '研发审计',
        badgeColor: 'bg-cyan-500/20 text-cyan-400 oc-badge-cyan',
        category: 'rnd',
        sessionType: 'rd_special_audit',
        serviceMode: 'rd',
        aliases: ['rd_audit', 'rdspecial'],
        resultRenderer: (data) => {
            if (window.RDPipeline?._showRDResult) {
                window.RDPipeline._showRDResult(data);
            } else {
                window.ChatResult?.showCompletedResult?.(data);
            }
        },
    });

    // ══════════════════════════════════════════════
    //  高新类
    // ══════════════════════════════════════════════
    R.register({
        taskType: 'hightech_audit',
        label: '高新',
        badgeColor: 'bg-purple-500/20 text-purple-400 oc-badge-purple',
        category: 'hightech',
        sessionType: 'hightech_audit',
        serviceMode: 'rd',
        aliases: ['hitech', 'hightech'],
        resultRenderer: (data) => {
            if (window.RDPipeline?._showRDResult) {
                window.RDPipeline._showRDResult(data);
            } else {
                window.ChatResult?.showCompletedResult?.(data);
            }
        },
    });

    R.register({
        taskType: 'ip_doc_parse',
        label: '知识产权',
        badgeColor: 'bg-indigo-500/20 text-indigo-300 oc-badge-indigo',
        category: 'hightech',
        sessionType: 'ip_doc_parse',
        serviceMode: 'rd',
        cards: [
            {
                metaType: 'ip_doc_parse_task',
                restore: (meta) => window.IPDocParseModule?._showUploadCardReadOnly?.(meta),
            },
            {
                metaType: 'ip_doc_parse_result',
                restore: (meta) => window.IPDocParseModule?._showResultCardReadOnly?.(meta),
            },
        ],
        resultRenderer: (data) => {
            if (window.IPDocParseModule?._showResultCard) {
                window.IPDocParseModule._showResultCard(data);
            } else {
                window.ChatResult?.showCompletedResult?.(data);
            }
        },
    });

    R.register({
        taskType: 'invoice_clean',
        label: '发票清洗',
        badgeColor: 'bg-emerald-500/20 text-emerald-400 oc-badge-emerald',
        category: 'hightech',
        sessionType: 'invoice_clean',
        serviceMode: 'rd',
        cards: [
            {
                metaType: 'invoice_clean_task',
                restore: (meta) => window.InvoiceCleanModule?._showUploadCardReadOnly?.(meta),
            },
            {
                metaType: 'invoice_clean_result',
                restore: (meta) => window.InvoiceCleanModule?._showResultCardReadOnly?.(meta),
            },
        ],
        resultRenderer: (data) => {
            if (window.InvoiceCleanModule?._showResultCard) {
                window.InvoiceCleanModule._showResultCard(data);
            } else {
                window.ChatResult?.showCompletedResult?.(data);
            }
        },
    });

    R.register({
        taskType: 'rd_ledger_clean',
        label: '台账清洗',
        badgeColor: 'bg-amber-500/20 text-amber-300 oc-badge-amber',
        category: 'hightech',
        sessionType: 'rd_ledger_clean',
        serviceMode: 'rd',
        cards: [
            {
                metaType: 'rd_ledger_clean_task',
                restore: (meta) => window.RdLedgerCleanModule?._showUploadCardReadOnly?.(meta),
            },
            {
                metaType: 'rd_ledger_clean_result',
                restore: (meta) => window.RdLedgerCleanModule?._showResultCardReadOnly?.(meta),
            },
        ],
        resultRenderer: (data) => {
            if (window.RdLedgerCleanModule?._showResultCard) {
                window.RdLedgerCleanModule._showResultCard(data);
            } else {
                window.ChatResult?.showCompletedResult?.(data);
            }
        },
    });

    // ══════════════════════════════════════════════
    //  排版类
    // ══════════════════════════════════════════════
    R.register({
        taskType: 'report_layout',
        label: '排版',
        badgeColor: 'bg-rose-500/20 text-rose-400 oc-badge-rose',
        category: 'layout',
        sessionType: 'report_layout',
        serviceMode: 'audit',
        resultRenderer: (data) => {
            // 排版有专门渲染器在 ChatSidebar 中，后续可迁出
            if (window.ChatSidebar?._showReportLayoutResult) {
                window.ChatSidebar._showReportLayoutResult(data);
            }
        },
    });

    // ══════════════════════════════════════════════
    //  工具类 — 财小匠三件套（OpenCFAi 8091）
    // ══════════════════════════════════════════════
    R.register({
        taskType: 'fx_rate',
        label: '汇率中间价',
        badgeColor: 'bg-sky-500/20 text-sky-300 oc-badge-sky',
        category: 'tools',
        chatOnly: true,
        sessionType: 'fx_rate',
        serviceMode: 'tools',
        aliases: ['exchange_rate', 'fx'],
        resultRenderer: (data) => {
            window.ToolsPanel?._showFxRateResultReadOnly?.(data);
        },
        cards: [
            {
                metaType: 'fx_rate_result',
                restore: (meta) => window.ToolsPanel?._showFxRateResultReadOnly?.(meta),
                delay: 50,
            },
        ],
    });

    R.register({
        taskType: 'rou_asset',
        label: '使用权资产',
        badgeColor: 'bg-violet-500/20 text-violet-400 oc-badge-violet',
        category: 'tools',
        chatOnly: true,
        sessionType: 'rou_asset',
        serviceMode: 'tools',
        aliases: ['lease', 'right_of_use'],
        cards: [
            {
                metaType: 'rou_asset_result',
                restore: (meta) => window.ToolsPanel?._showRouAssetResultReadOnly?.(meta),
                delay: 50,
            },
        ],
    });

    R.register({
        taskType: 'securities_classify',
        label: '有价证券分析',
        badgeColor: 'bg-emerald-500/20 text-emerald-400 oc-badge-emerald',
        category: 'tools',
        chatOnly: true,
        sessionType: 'securities_classify',
        serviceMode: 'tools',
        aliases: ['securities', 'securities_flow'],
        cards: [
            {
                metaType: 'securities_classify_result',
                restore: (meta) => window.ToolsPanel?._showSecuritiesResultReadOnly?.(meta),
                delay: 50,
            },
        ],
    });

    R.register({
        taskType: 'peer_comparison',
        label: '同行业对比',
        badgeColor: 'bg-indigo-500/20 text-indigo-400 oc-badge-indigo',
        category: 'tools',
        chatOnly: true,
        sessionType: 'peer_comparison',
        serviceMode: 'tools',
        aliases: ['industry_comparison', 'peer_compare'],
        cards: [
            {
                metaType: 'peer_comparison_result',
                restore: (meta) => window.ToolsPanel?._showPeerComparisonResultReadOnly?.(meta),
                delay: 50,
            },
        ],
    });

    // ══════════════════════════════════════════════
    //  工具类 — 函证生成（dev-only，免费）
    // ══════════════════════════════════════════════
    R.register({
        taskType: 'confirmation_gen',
        label: '函证生成',
        badgeColor: 'bg-teal-500/20 text-teal-400 oc-badge-teal',
        category: 'tools',
        sessionType: 'confirmation_gen',
        serviceMode: 'preaudit',
        aliases: ['confirmation_letter', 'cgen'],
        cards: [
            {
                metaType: 'confirmation_gen_task',
                restore: (meta) => window.ConfirmationGenModule?._showTaskCardReadOnly?.(meta),
                delay: 50,
            },
            {
                metaType: 'confirmation_gen_result',
                restore: (meta) => window.ConfirmationGenModule?._showResultCardReadOnly?.(meta),
                delay: 100,
            },
        ],
        resultRenderer: (data) => {
            window.ConfirmationGenModule?._showResultCard?.(data, data?.tab || 'trade');
        },
    });

    // ══════════════════════════════════════════════
    //  工具类 — 账龄划分（dev-only，免费）
    // ══════════════════════════════════════════════
    R.register({
        taskType: 'aging_analysis',
        label: '账龄划分',
        badgeColor: 'bg-orange-500/20 text-orange-400 oc-badge-orange',
        category: 'tools',
        sessionType: 'aging_analysis',
        serviceMode: 'preaudit',
        aliases: ['aging', 'aging_report'],
        cards: [
            {
                metaType: 'aging_task',
                restore: (meta) => window.AgingModule?._showTaskCardReadOnly?.(meta),
                delay: 50,
            },
            {
                metaType: 'aging_result',
                restore: (meta) => window.AgingModule?._showResultCardReadOnly?.(meta),
                delay: 100,
            },
        ],
        resultRenderer: (data) => {
            window.AgingModule?._showResultCard?.(data);
        },
    });

    console.log(`[HistoryCardEntries] 已注册 ${HistoryCardRegistry.listTaskTypes().length} 个业务类型`);

})();
