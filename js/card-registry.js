/**
 * card-registry.js — 业务流程注册表 v1.0
 * ========================================
 * 所有业务流的 FlowConfig 集中注册。
 * 新增功能 = 在此文件添加一段 CardPipeline.register({...})
 *
 * 加载顺序：必须在 card-pipeline.js + card-phases.js 之后
 * 版本: 1.0  日期: 2026-03-28
 */

'use strict';

(function () {

    // ──────────────────────────────────────────────────────
    // 科目余额表清洗
    // ──────────────────────────────────────────────────────
    CardPipeline.register({
        id: 'balance-clean',
        title: '清洗科目余额表',
        icon: '🧹',
        color: 'emerald',
        phases: ['upload', 'progress', 'result'],

        upload: {
            accept: ['.xls', '.xlsx', '.xlsm', '.et', '.csv', '.zip', '.rar', '.7z'],
            maxFiles: 20,
            apiUrl: '/api/balance-clean/upload',
            autoUpload: true,
            submitText: '开始清洗',
            hint: '拖拽文件到此处，或点击选择',
            acceptText: '推荐 .xls / .xlsx — 或上传含多家余额表的 .zip 压缩包',
            hints: [
                '<span class="text-white font-medium">单文件</span> — 清洗为标准8列格式',
                '<span class="text-white font-medium">主表+辅助核算表</span> — 自动合并后清洗',
                '<span class="text-white font-medium">多家公司</span> — 合并清洗，输出单一工作簿（叶子汇总版 / 叶子科目版 / 全科目版，共 3 个Sheet）',
                '<span class="text-emerald-400 font-medium">📦 ZIP 压缩包</span> — 自动解压，定位余额表 Excel，批量清洗',
            ],
        },

        progress: {
            apiUrl: '/api/balance-clean/execute',
            pollUrl: '/api/balance-clean/status/{taskId}',
            pollInterval: 2000,
            steps: ['解析文件', '标准化清洗', '生成输出'],
            logs: [
                { time: 500, log: '读取文件结构...' },
                { time: 1500, log: '识别科目层级...' },
                { time: 3000, log: '向量化清洗处理...' },
                { time: 5000, log: '合并科目数据...' },
                { time: 7000, log: '生成标准格式工作簿...' },
            ],
        },

        result: {
            fileTypes: [
                { type: 'cleaned_balance', label: '清洗后科目余额表', icon: '📋', color: 'emerald', previewable: false },
                { type: 'raw_zip', label: '原始文件包', icon: '📦', color: 'gray', previewable: false },
            ],
        },
    });

    // ──────────────────────────────────────────────────────
    // 序时账清洗/聚合
    // ──────────────────────────────────────────────────────
    CardPipeline.register({
        id: 'journal-merge',
        title: '清洗序时账',
        icon: '📒',
        color: 'sky',
        phases: ['upload', 'progress', 'result'],

        upload: {
            accept: ['.xls', '.xlsx', '.xlsm', '.et', '.csv', '.zip', '.rar', '.7z'],
            maxFiles: 30,
            apiUrl: '/api/journal-merge/upload',
            autoUpload: true,
            submitText: '开始清洗',
            hint: '拖拽文件到此处，或点击选择',
            acceptText: '推荐 .xls / .xlsx — 或上传含序时账的 .zip 压缩包',
            hints: [
                '<span class="text-white font-medium">单文件/多文件</span> — 自动识别序时账格式',
                '<span class="text-white font-medium">多月份</span> — 按日期排序、全部聚合',
                '<span class="text-sky-400 font-medium">📦 ZIP 压缩包</span> — 自动解压定位序时账',
            ],
        },

        progress: {
            apiUrl: '/api/journal-merge/execute',
            pollUrl: '/api/journal-merge/status/{taskId}',
            pollInterval: 2000,
            steps: ['解析文件', '格式标准化', '聚合排序', '生成输出'],
            logs: [
                { time: 500, log: '读取文件结构...' },
                { time: 1500, log: '识别序时账格式...' },
                { time: 3000, log: '标准化字段映射...' },
                { time: 5000, log: '按日期排序聚合...' },
                { time: 7000, log: '生成标准凭证簿...' },
            ],
        },

        result: {
            fileTypes: [
                { type: 'cleaned_journal', label: '清洗后序时账', icon: '📒', color: 'sky', previewable: false },
            ],
        },
    });

    // ──────────────────────────────────────────────────────
    // 财务报表汇总
    // ──────────────────────────────────────────────────────
    CardPipeline.register({
        id: 'fs-consolidation',
        title: '汇总财务报表',
        icon: '📊',
        color: 'indigo',
        phases: ['upload', 'progress', 'result'],

        upload: {
            accept: ['.xls', '.xlsx', '.xlsm', '.pdf', '.zip'],
            maxFiles: 10,
            apiUrl: '/api/fs-consolidation/upload',
            autoUpload: true,
            submitText: '开始汇总',
            hint: '拖拽财务报表文件到此处',
            acceptText: '支持 Excel / PDF 格式的资产负债表、利润表、现金流量表',
            hints: [
                '<span class="text-white font-medium">Excel 报表</span> — 直接解析',
                '<span class="text-white font-medium">PDF 报表</span> — OCR 智能提取',
                '<span class="text-indigo-400 font-medium">多家公司</span> — 自动汇总合并',
            ],
        },

        progress: {
            apiUrl: '/api/fs-consolidation/execute',
            pollUrl: '/api/fs-consolidation/status/{taskId}',
            steps: ['解析文件', '识别报表', '数据提取', '汇总输出'],
            logs: [
                { time: 500, log: '读取报表文件...' },
                { time: 2000, log: '识别报表类型 (BS/IS/CF)...' },
                { time: 4000, log: '提取报表数据...' },
                { time: 6000, log: '汇总合并...' },
            ],
        },

        result: {
            fileTypes: [
                { type: 'consolidated_fs', label: '汇总财务报表', icon: '📊', color: 'indigo', previewable: false },
            ],
        },
    });

    // ──────────────────────────────────────────────────────
    // 预审检查
    // ──────────────────────────────────────────────────────
    CardPipeline.register({
        id: 'preaudit',
        title: '预审检查',
        icon: '🔍',
        color: 'purple',
        phases: ['confirm', 'progress', 'result'],

        confirm: {
            message: '将基于已上传的科目余额表执行快速预审检查，检测异常科目和潜在风险。',
            btnText: '🔍 开始预审',
        },

        progress: {
            apiUrl: '/api/quick-preaudit',
            pollUrl: '/api/task/{taskId}/status',
            pollInterval: 2000,
            steps: ['数据验证', '科目分析', '风险检测', '报告生成'],
            logs: [
                { time: 500, log: '验证余额表数据完整性...' },
                { time: 2000, log: '分析科目余额变动...' },
                { time: 4000, log: '执行风险检测规则...' },
                { time: 6000, log: '生成预审检查报告...' },
            ],
        },

        result: {
            fileTypes: [
                { type: 'preaudit_report', label: '预审检查报告', icon: '📋', color: 'purple', previewable: true },
            ],
        },
    });

    // ──────────────────────────────────────────────────────
    // 财审底稿
    // ──────────────────────────────────────────────────────
    CardPipeline.register({
        id: 'audit',
        title: '生成财审底稿',
        icon: '📝',
        color: 'blue',
        phases: ['confirm', 'progress', 'result'],

        confirm: {
            message: '将基于已上传的科目余额表和序时账生成完整财审底稿及审计报告。',
            btnText: '🚀 开始生成底稿',
        },

        progress: {
            apiUrl: '/api/audit/start',
            pollUrl: '/api/task/{taskId}/status',
            pollInterval: 3000,
            steps: ['文件解析', '智能清洗', '生成底稿', '报告生成', '完成'],
            logs: [
                { time: 500, log: '文件上传完成' },
                { time: 1500, log: '检测文件格式...' },
                { time: 3000, log: '启动智能清洗引擎...' },
                { time: 8000, log: '生成审定表...' },
                { time: 15000, log: '填充底稿模板...' },
                { time: 25000, log: '生成审计报告...' },
            ],
        },

        result: {
            fileTypes: [
                { type: 'preaudit_report', label: '预审检查报告', icon: '📋', color: 'purple', previewable: true },
                { type: 'workpaper', label: '财审底稿', icon: '📋', color: 'blue', previewable: false },
                { type: 'audit_report_pdf', label: '审计报告 (PDF)', icon: '📄', color: 'orange', previewable: true },
            ],
        },
    });

    // ──────────────────────────────────────────────────────
    // 税审底稿
    // ──────────────────────────────────────────────────────
    CardPipeline.register({
        id: 'tax',
        title: '生成税审底稿',
        icon: '🧾',
        color: 'amber',
        phases: ['confirm', 'progress', 'result'],

        confirm: {
            message: '将基于已上传资料执行简化税审链路，输出预审检查明细、税审底稿和税审检查数据。',
            btnText: '🚀 开始生成税审底稿',
            warning: '请确保已上传年度企业所得税申报表（必填）',
        },

        progress: {
            apiUrl: '/api/tax-audit/start',
            pollUrl: '/api/task/{taskId}/status',
            pollInterval: 3000,
            steps: ['文件解析', '智能清洗', '纳税调整', '底稿生成', '完成'],
            logs: [
                { time: 500, log: '文件上传完成' },
                { time: 1500, log: '解析企业所得税申报表...' },
                { time: 5000, log: '生成审定表...' },
                { time: 10000, log: '计算纳税调整项...' },
                { time: 20000, log: '填充税审底稿模板...' },
            ],
        },

        result: {
            fileTypes: [
                { type: 'preaudit_report', label: '预审检查明细', icon: '📋', color: 'purple', previewable: true },
                { type: 'tax_workpaper', label: '税审底稿', icon: '📋', color: 'amber', previewable: false },
                { type: 'tax_check_data', label: '税审检查数据', icon: '🧾', color: 'cyan', previewable: true },
            ],
        },
    });

    // ──────────────────────────────────────────────────────
    // 审计报告复核
    // ──────────────────────────────────────────────────────
    CardPipeline.register({
        id: 'report-review',
        title: '复核审计报告',
        icon: '🔎',
        color: 'teal',
        phases: ['upload', 'progress', 'result'],

        upload: {
            accept: ['.pdf', '.doc', '.docx'],
            maxFiles: 5,
            apiUrl: '/api/report-review/upload',
            autoUpload: true,
            submitText: '开始复核',
            hint: '拖拽审计报告 PDF 到此处',
            acceptText: '支持 PDF / Word 格式的审计报告',
            hints: [
                '<span class="text-white font-medium">审计报告 PDF</span> — 自动提取报表数据',
                '<span class="text-white font-medium">交叉核对</span> — 与底稿数据逐项对比',
            ],
        },

        progress: {
            apiUrl: '/api/report-review/execute',
            pollUrl: '/api/report-review/status/{taskId}',
            steps: ['解析报告', '提取数据', '交叉核对', '生成明细'],
            logs: [
                { time: 500, log: '解析审计报告...' },
                { time: 3000, log: '提取财务报表数据...' },
                { time: 6000, log: '逐项交叉核对...' },
                { time: 9000, log: '生成复核明细...' },
            ],
        },

        result: {
            fileTypes: [
                { type: 'review_report', label: '报告复核明细（逐项核对）', icon: '📋', color: 'teal', previewable: true },
            ],
        },
    });

    // ──────────────────────────────────────────────────────
    // 税审报告复核（免费）
    // ──────────────────────────────────────────────────────
    CardPipeline.register({
        id: 'tax-report-review',
        title: '复核税审报告',
        icon: '💼',
        color: 'emerald',
        phases: ['upload', 'progress', 'result'],

        upload: {
            accept: ['.xlsx', '.pdf'],
            maxFiles: 3,
            apiUrl: '/api/tax-report-review/upload',
            autoUpload: true,
            submitText: '开始复核',
            hint: '拖拽税审xlsx + 申报表PDF 到此处',
            acceptText: '支持 .xlsx 税审报告 + .pdf 汇算申报表',
            hints: [
                '<span class="text-white font-medium">税审报告 .xlsx</span> — 事务所内部出具',
                '<span class="text-white font-medium">汇算申报表 .pdf</span> — 电子税务局下载',
                '<span class="text-white font-medium">上年申报表 .pdf</span> — 可选，用于跨年比对',
            ],
        },

        progress: {
            apiUrl: '/api/tax-report-review/execute',
            steps: ['解析税审xlsx', '解析申报表PDF', '逐项交叉核对', '风险扫描', '生成复核报告'],
        },

        result: {
            fileTypes: [
                { type: 'review_pdf', label: '税审复核报告（总结）', icon: '📋', color: 'emerald', previewable: true },
                { type: 'review_detail', label: '税审复核明细（逐项核对）', icon: '📊', color: 'green', previewable: false },
            ],
        },
    });

    // ──────────────────────────────────────────────────────
    // 总分合并财审底稿 (全自定义阶段)
    // ──────────────────────────────────────────────────────
    CardPipeline.register({
        id: 'conso-audit',
        title: '编制总分合并财审底稿',
        icon: '🏢',
        color: 'indigo',
        phases: ['coa-upload', 'coa-confirm', 'coa-progress', 'coa-result'],
        customPhases: {
            'coa-upload': (inst) => window.ConsoAuditCards?.renderUpload(inst),
            'coa-confirm': (inst) => window.ConsoAuditCards?.renderConfirm(inst),
            'coa-progress': (inst) => window.ConsoAuditCards?.renderProgress(inst),
            'coa-result': (inst) => window.ConsoAuditCards?.renderResult(inst),
        },
    });

    console.log(`[CardRegistry] 已注册 ${CardPipeline.listFlows().length} 个业务流程`);
})();
