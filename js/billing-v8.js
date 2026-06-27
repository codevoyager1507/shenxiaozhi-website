/**
 * 计费 V8 — 前端统一常量 & 工具模块
 *
 * 🔴 唯一真值源: 套餐定义、权益包定价、展示名称、格式化工具
 * 禁止在其他 JS/HTML 中硬编码套餐名称、价格、配额数值。
 *
 * 版本: 8.1.0
 * 对应后端: app/billing_v8_constants.py
 * V8.0→V8.1: daily_calls → monthly_credits (月度点数, 按功能加权扣点)
 */

(function () {
    'use strict';

    // ================================================================
    // 套餐定义 (与后端 PLAN_* 常量一一对应)
    // ================================================================

    /** 套餐层级编码 */
    const PLAN_TIERS = ['FREE', 'BASIC', 'PRO', 'PREMIUM', 'TEAM'];

    /** 套餐显示名 */
    const PLAN_NAMES = {
        FREE: '免费版',
        BASIC: '普通版',
        PRO: '专业版',
        PREMIUM: '尊享版',
        TEAM: '旗舰版',
    };

    /** 套餐等级 (用于前端比较) */
    const PLAN_LEVELS = {
        FREE: 0, BASIC: 1, PRO: 2, PREMIUM: 3, TEAM: 4,
    };

    /** 年费定价 (元) — 向后兼容，新代码请用 PLAN_PRICING_OPTIONS */
    const PLAN_YEARLY_PRICES = {
        FREE: 0, BASIC: 698, PRO: 4680, PREMIUM: 19800, TEAM: 59800,
    };

    /** 多周期定价 (V8.1 唯一定价源) */
    const PLAN_PRICING_OPTIONS = {
        FREE: { yearly: 0 },
        BASIC: { monthly: 68, yearly: 698 },
        PRO: { monthly: 399, yearly: 4680 },
        PREMIUM: { yearly: 19800 },
        TEAM: { yearly: 59800 },
    };

    /** 首购优惠价 (仅首次购买年费套餐) */
    const FIRST_PURCHASE_PRICES = {
        BASIC: 360, PRO: 2980,
    };

    /** 各周期天数 */
    const BILLING_CYCLE_DAYS = {
        monthly: 30, quarterly: 90, yearly: 365,
    };

    /** V8.1 月度点数限额 */
    const MONTHLY_CREDIT_LIMITS = {
        FREE: 30, BASIC: 30, PRO: 200, PREMIUM: 1200, TEAM: 5000,
    };
    // 向后兼容别名 — 迁移期内旧代码用，新代码禁用
    const DAILY_CALL_LIMITS = MONTHLY_CREDIT_LIMITS;

    /** V8.1 功能点数消耗 (非免费功能统一 1 点/次) */
    const FEATURE_CREDIT_COSTS = {
        // A 类: 免费 (0 点)
        ai_chat: 0, contract_gen: 0, clean_balance: 0,
        clean_journal: 0, clean_statement: 0, gen_cashflow: 0,
        ledger_to_tb: 0, ledger_to_journal: 0,
        counterparty_analysis: 0, expense_matrix: 0, cross_period_analysis: 0,
        journal_entry_test: 0,
        // B 类: 基础付费 (1 点)
        parse_prior_report: 1, report_layout: 1,
        preaudit_check: 1, review_report: 1,
        financial_audit: 1, tax_audit: 1, rd_audit: 1,
        financial_audit_sme: 1, financial_audit_npo: 1,
        financial_audit_demo: 1, financial_audit_medium: 1,
        financial_audit_sme_medium: 1,  // 执行小企业会计准则的中小企业（专业版）
        financial_audit_non_listed: 1, financial_audit_listed: 1,
        // E 类: 全球化准则 (1 点, PREMIUM 起, 待开发)
        financial_audit_hk_ifrs: 1, financial_audit_us_gaap: 1,
        financial_audit_sg_sfrs: 1, financial_audit_au_aasb: 1, financial_audit_ifrs: 1,
        hightech_audit: 1,
        hightech_precheck: 1,
        // C 类: 进阶 (1 点)
        consolidation_audit: 1, multi_year_audit: 1,
        combined_audit_tax: 1, audit_adjustment: 1,
        audit_communication: 1, audit_suggestion: 1,
        rd_ledger: 1, rd_hourly_ledger: 1, rd_auxiliary_accounts: 1,
        rd_ledger_clean: 1,
        invoice_clean: 1,
        invoice_clean: 1,
        // D 类: 高级 (1 点)
        filing_assistant: 1, archive_gen: 1, bank_reconcile: 1,
        voucher_sampling: 1, rd_deduction_backup: 1,
        // A 类 dev-only 免费功能 (0 点)
        confirmation_gen: 0, aging_analysis: 0,
        // E 类: 旗舰 (1 点)
        due_diligence: 1, tax_risk_analysis: 1,
    };

    /** 并发任务上限 */
    const PLAN_CONCURRENT = {
        FREE: 1, BASIC: 2, PRO: 3, PREMIUM: 5, TEAM: 20,
    };

    /** 上传大小上限 (MB) */
    const PLAN_UPLOAD_MB = {
        FREE: 10, BASIC: 50, PRO: 100, PREMIUM: 200, TEAM: 500,
    };

    /** 存储空间上限 (GB) */
    const PLAN_STORAGE_GB = {
        FREE: 0.2, BASIC: 1, PRO: 5, PREMIUM: 50, TEAM: 200,
    };

    /** 数据保留期 (天) */
    const PLAN_RETENTION_DAYS = {
        FREE: 7, BASIC: 30, PRO: 180, PREMIUM: 365, TEAM: 730,
    };

    /** 团队人数上限 */
    const PLAN_MAX_MEMBERS = {
        FREE: 1, BASIC: 1, PRO: 1, PREMIUM: 5, TEAM: 20,
    };

    /** 机构版套餐 (共享池模式) */
    const ORG_PLANS = new Set(['PREMIUM', 'TEAM']);

    // ================================================================
    // 权益包 (Boost)
    // ================================================================

    // BOOST_PACKAGES: 兜底默认值，启动后会被 fetchBoostPackagesFromAPI 覆盖为 DB 实时数据
    // 真值源: 后端 credit_packages 表；接口: GET /api/v1/wallet/packages/public
    const BOOST_PACKAGES = [
        { key: 'BOOST_20', credits: 20, price: 100, label: '轻量包' },
        { key: 'BOOST_50', credits: 50, price: 200, label: '标准包' },
        { key: 'BOOST_100', credits: 100, price: 300, label: '豪华包' },
    ];

    /** V8.1: 权益包30天内有效 */
    const BOOST_EXPIRY_MODE = 'days_30';
    // 向后兼容
    const BOOST_EXPIRY_DAYS = 30;

    // ================================================================
    // 新用户赠送
    // ================================================================

    /** V8.2: 新用户赠送 100 点(30天有效) + PRO 功能 7 天 */
    const NEW_USER_TRIAL = {
        bonusCredits: 100,
        creditsExpiryDays: 30,
        plan: 'PRO',
        durationDays: 14,
        // 向后兼容
        dailyCallsLimit: 10,
        monthlyCreditsLimit: 200,
    };

    /** V8.1 任务奖励体系 */
    const TASK_REWARDS = {
        share_social: { credits: 10, label: '分享到朋友圈/微信群', maxPerDay: 1 },
        follow_wechat: { credits: 20, label: '关注公众号并绑定', maxTotal: 1 },
        invite_user: { credits: 50, label: '邀请1位新用户注册', maxPerDay: 99 },
        fill_survey: { credits: 10, label: '填写反馈问卷', maxPerDay: 1 },
        daily_login: { credits: 2, label: '每日首次登录', maxPerDay: 1 },
    };

    // ================================================================
    // A类免费功能 (不扣点数)
    // ================================================================

    const FREE_FEATURES = new Set([
        'ai_chat',
        'contract_gen',
        'clean_balance',
        'clean_journal',
        'clean_statement',
        'gen_cashflow',
        'counterparty_analysis',
        'expense_matrix',
        'cross_period_analysis',
        'journal_entry_test',
    ]);

    // ================================================================
    // 功能最低套餐要求
    // ================================================================

    const FEATURE_MIN_PLAN = {
        // B 类: BASIC 起（普通版）
        parse_prior_report: 'BASIC',
        preaudit_check: 'BASIC',
        financial_audit: 'BASIC',              // 执行企业会计准则的小型微利企业
        financial_audit_sme: 'BASIC',          // 执行小企业会计准则的小型微利企业
        financial_audit_npo: 'BASIC',          // 民办非营利组织
        financial_audit_demo: 'BASIC',         // 简易演示模式
        tax_audit: 'BASIC',
        rd_audit: 'BASIC',
        hightech_audit: 'BASIC',
        hightech_precheck: 'BASIC',
        report_layout: 'BASIC',
        review_report: 'BASIC',              // V8.1: was PRO
        review_tax_report: 'BASIC',          // V8.2: 税审报告复核升为付费（普通版起）
        // C 类: PRO 起（专业版）
        financial_audit_medium: 'PRO',         // 执行企业会计准则的中小企业（含上期数）
        financial_audit_sme_medium: 'PRO',     // 执行小企业会计准则的中小企业（含上期数）
        consolidation_audit: 'PRO',      // 合并审计（专业版，V8.2）
        multi_year_audit: 'PRO',
        combined_audit_tax: 'PRO',
        audit_adjustment: 'PRO',
        audit_communication: 'PRO',
        audit_suggestion: 'PRO',
        rd_ledger: 'PRO',                    // V8.1: was PREMIUM
        rd_hourly_ledger: 'PRO',             // V8.1: was PREMIUM
        rd_auxiliary_accounts: 'PRO',         // V8.1.2: 研发费用辅助帐，与 rd_ledger 同级
        rd_ledger_clean: 'PRO',              // 清洗研发辅助台账（专业版, 1 点/次）
        invoice_clean: 'PRO',               // 清洗全量发票明细（专业版, 1 点/次）
        // D 类: PREMIUM 起（尊享版）
        financial_audit_non_listed: 'PREMIUM', // 执行企业会计准则的非上市公司（待开发）
        financial_audit_listed: 'PREMIUM',     // 执行企业会计准则的上市公司（待开发）
        // E 类: 全球化准则 PREMIUM 起（待开发）
        financial_audit_hk_ifrs: 'PREMIUM',    // 香港 HK-IFRS
        financial_audit_us_gaap: 'PREMIUM',    // 美国 US GAAP
        financial_audit_sg_sfrs: 'PREMIUM',    // 新加坡 SG-SFRS
        financial_audit_au_aasb: 'PREMIUM',    // 澳大利亚 AU AASB
        financial_audit_ifrs: 'PREMIUM',       // 国际 IFRS
        filing_assistant: 'PREMIUM',
        archive_gen: 'PREMIUM',
        bank_reconcile: 'PREMIUM',
        confirmation_gen: 'PREMIUM',
        voucher_sampling: 'PREMIUM',
        rd_deduction_backup: 'PREMIUM',      // V8.1: was TEAM
        // E 类: TEAM 起
        due_diligence: 'TEAM',
        tax_risk_analysis: 'TEAM',
    };

    // ================================================================
    // 客服与培训权益
    // ================================================================

    const PLAN_SUPPORT = {
        FREE: '社群支持', BASIC: '社群支持', PRO: '普通客服', PREMIUM: '专属客服', TEAM: '专属经理',
    };
    const PLAN_TRAINING = {
        FREE: '基础视频', BASIC: '基础视频', PRO: '视频+文档+直播', PREMIUM: '视频+文档+直播', TEAM: '定制培训',
    };

    // ================================================================
    // 功能矩阵展示配置 (数据驱动 — 改这里即改所有对比表)
    // ================================================================

    const FEATURE_DISPLAY_CONFIG = [
        {
            category: '免费功能', icon: '🆓', features: [
                { key: 'ai_chat', label: 'AI智能问答', desc: '基于大语言模型的审计智能助手，支持准则查询、审计实务问答、报告措辞建议等，对接审计知识库与准则库。' },
                { key: 'contract_gen', label: '智能生成合同', desc: '根据业务类型（审计/税审/评估/咨询）自动生成标准合同，支持自定义条款模板和电子签章。' },
                { key: 'clean_balance', label: '清洗科目余额表', desc: '智能识别各类科目余额表格式（金蝶/用友/浪潮等），自动清洗为OC标准格式，支持多Sheet/多期/合并。' },
                { key: 'clean_journal', label: '清洗序时账', desc: '自动合并多月序时账，统一字段格式，清洗辅助核算列，生成标准化明细账数据。' },
                { key: 'clean_statement', label: '清洗未审财务报表', desc: '解析Excel格式的资产负债表、利润表、现金流量表，标准化项目名称并校验勾稽关系。' },
                { key: 'gen_cashflow', label: '现金流量表编制', desc: '根据科目余额表和序时账自动编制现金流量表，支持直接法和间接法，自动校验勾稽关系。' },
                { key: 'clean_bank_flow', label: '清洗银行流水', desc: '解析 PDF/Excel/CSV/OFD 格式银行对账单，自动汇总各账户期末余额，输出流水合集。', comingSoon: true },
                { key: 'reconcile_bank_balance', label: '银行余额核对', desc: '银行对账单 + 科目余额表，自动核对 1002.* 银行存款叶子科目，生成"上表下截图"审计底稿。', comingSoon: true },
                { key: 'bank_gl_match_large', label: '大额银行流水双向测试', desc: '银行对账单 + 序时账/明细账，对≥指定阈值的大额发生额做双向核对（GL→Bank / Bank→GL），自动扣除银行间互转/内部往来/手续费/利息/结汇等。', comingSoon: true },
            ]
        },
        {
            category: '预审检查', icon: '🔍', features: [
                { key: 'parse_prior_report', label: '财审报告PDF解析', desc: 'OCR识别上年审计报告PDF，自动提取三张报表数据（BS/IS/CF），作为本期审计的期初数据来源。' },
                { key: 'preaudit_check', label: '预审检查', override: { FREE: '预览' }, desc: '上传余额表即可一键生成预审检查报告，涵盖资产结构分析、异常科目预警、重大错报风险评估等30+检查项。' },
            ]
        },
        {
            category: '底稿编制', icon: '📝', features: [
                { key: 'financial_audit', label: '单体财审报告', desc: '全自动生成审计底稿（审定表+明细表）、审计报告和三张报表，支持调整分录和交叉索引，一键出Word报告。' },
                { key: 'tax_audit', label: '税审报告', desc: '基于余额表和序时账自动填报企业所得税汇算清缴鉴证底稿，生成A/B/C/D审定表及G系列申报表附表。' },
                { key: 'rd_audit', label: '研发费用专审', desc: '自动归集研发费用（人员/材料/折旧/设备），按项目分摊工时，生成研发费用辅助账和专审报告。' },
                { key: 'hightech_audit', label: '高新专审报告', desc: '根据高新技术企业认定标准，自动计算研发费用占比、高新收入占比，生成专项审计报告。', comingSoon: true },
                { key: 'report_layout', label: '报告排版', desc: '自动调整审计报告Word排版：统一字体字号、页边距、页码编号、目录生成、签章占位，输出印刷级PDF。' },
            ]
        },
        {
            category: '联合编制', icon: '🔗', features: [
                { key: 'consolidation_audit', label: '总分合并财审报告', desc: '总公司+分公司数据自动汇总，一键生成总分合并财审底稿及审计报告。' },
                { key: 'multi_year_audit', label: '多年单体联编', desc: '同一公司多个年度审计底稿联合编制，自动衔接期初数据，批量生成多年审计报告。' },
                { key: 'combined_audit_tax', label: '财审+税审联编', desc: '一次上传数据同时生成财务审计和税务审计底稿，共享清洗后的余额表和序时账数据，避免重复劳动。' },
            ]
        },
        {
            category: '报告复核与沟通', icon: '💬', features: [
                { key: 'review_report', label: '复核财审报告', desc: 'AI逐项复核财审报告：检查数据一致性、报告措辞合规性、附注披露完整性，输出复核意见清单。' },
                { key: 'review_tax_report', label: '复核税审报告', desc: '对比事务所出具的税审报告 (.xlsx 或 .pdf) 与汇算申报表 (.pdf)，逐项核对表单填报 / 数值 / 同义词描述差异，输出 R1-R7 类税务风险提示与含差异行裁图证据的 PDF 复核报告。' },
                { key: 'audit_adjustment', label: '审计调整沟通', desc: '自动生成审计调整事项沟通函，列明调整分录、金额影响及调整依据，支持导出给被审计单位确认。', comingSoon: true },
                { key: 'audit_communication', label: '审计过程沟通', desc: '生成审计过程中发现的问题沟通函，包括内控缺陷、会计差错、信息收集清单等。', comingSoon: true },
                { key: 'audit_suggestion', label: '审计建议书', desc: '基于审计发现自动生成管理建议书，按风险等级排序，提供具体改进措施和预期效果说明。', comingSoon: true },
            ]
        },
        {
            category: '报告备案与归档', icon: '📁', features: [
                { key: 'filing_assistant', label: '备案助手', desc: '根据各地注协要求，自动整理备案所需材料清单，生成目录和封面，辅助一键提交电子备案。', comingSoon: true },
                { key: 'archive_gen', label: '归档资料自动生成', desc: '自动生成归档目录、索引页、资料装订顺序，按事务所模板输出完整归档文件包。', comingSoon: true },
            ]
        },
        {
            category: '实质性程序', icon: '🔧', features: [
                { key: 'bank_reconcile', label: '银行流水核查', desc: '导入银行回单和序时账，自动逐笔匹配核对，标记未达账项和异常交易，生成银行余额调节表。', comingSoon: true },
                { key: 'confirmation_gen', label: '函证自动生成', desc: '根据余额表往来科目自动生成应收/应付/银行函证，支持批量导出和回函核对。', comingSoon: true },
                { key: 'voucher_sampling', label: '凭证抽查工具', desc: '按金额分层或随机抽样选取凭证，生成抽查清单，记录检查结论，自动计算覆盖率。', comingSoon: true },
            ]
        },
        {
            category: '增值功能', icon: '💎', features: [
                { key: 'rd_ledger', label: '研发费用台账(高新)', desc: '按项目、费用类别自动汇总研发支出明细，生成符合高新认定要求的研发费用台账。' },
                { key: 'rd_ledger_clean', label: '清洗研发辅助台账', desc: '上传近三年研发支出辅助账，自动逐年标准化并输出明细表 + 明细汇总工作簿，含合规过滤标记。' },
                { key: 'rd_auxiliary_accounts', label: '研发费用辅助帐', desc: '同时输出 2015 版和 2021 版研发费用辅助帐，自动归集各科目研发支出明细。' },
                { key: 'rd_hourly_ledger', label: '研发工时台账', desc: '按人员/项目记录和分配研发工时，自动计算人工成本分摊比例，生成工时分配表。' },
                { key: 'rd_deduction_backup', label: '加计扣除备查资料', desc: '自动生成研发费用加计扣除备查资料，包括项目立项书、费用归集表、人员名单等全套文档。' },
            ]
        },
        {
            category: '财税分析', icon: '📊', features: [
                { key: 'due_diligence', label: '财税尽调报告', desc: '基于财务数据和税务信息，自动进行财税健康度分析，生成尽职调查报告和风险提示。', comingSoon: true },
                { key: 'tax_risk_analysis', label: '全税种风险分析', desc: '覆盖增值税/企业所得税/个税/印花税等全税种，自动扫描异常指标，输出税务风险评估报告。', comingSoon: true },
            ]
        },
    ];

    /**
     * 动态渲染功能对比表格 (数据驱动，修改常量即自动更新)
     * @param {string} containerId - 目标容器 id
     * @param {Object} [opts] - showResources / showTeam
     */
    function renderFeatureComparisonTable(containerId, opts = {}) {
        const el = document.getElementById(containerId);
        if (!el) return;
        const { showResources = true, showTeam = true } = opts;
        const T = PLAN_TIERS;
        const th = T.map(t => {
            const p = PLAN_YEARLY_PRICES[t];
            const cls = t === 'PRO' ? ' text-accent-blue' : t === 'PREMIUM' ? ' text-accent-orange' : '';
            return `<th class="text-center py-3 px-2${cls}">${PLAN_NAMES[t]} ${p ? '¥' + p.toLocaleString() : '¥0'}</th>`;
        }).join('');
        let r = `<tr class="border-b border-white/5"><td class="py-3 px-3">每月点数额度 <span class="text-gray-600 text-xs" title="免费功能不扣点，正式功能统一 1 点/次，任务未成功不扣点">(ℹ️ 正式功能统一 1 点/次，未成功不扣点)</span></td>`
            + T.map(t => `<td class="text-center py-3 px-2">${MONTHLY_CREDIT_LIMITS[t]}点/月</td>`).join('') + '</tr>';
        for (const cat of FEATURE_DISPLAY_CONFIG) {
            const isPaid = cat.category !== '免费功能';
            const catLabel = isPaid
                ? `${cat.icon} ${cat.category} <span class="text-xs text-gray-500 font-normal ml-2">付费功能</span>`
                : `${cat.icon} ${cat.category}`;
            r += `<tr class="border-b border-white/5 bg-white/[0.02]"><td class="py-3 px-3 font-medium text-gray-300" colspan="6">${catLabel}</td></tr>`;
            for (const f of cat.features) {
                const isComingSoon = f.comingSoon === true;
                const cells = T.map(t => {
                    if (isComingSoon) {
                        const min = FEATURE_MIN_PLAN[f.key] || 'BASIC';
                        return PLAN_LEVELS[t] >= PLAN_LEVELS[min]
                            ? '<td class="text-center py-3 px-2 text-gray-600">🔜</td>'
                            : '<td class="text-center py-3 px-2 text-gray-700">—</td>';
                    }
                    if (f.override?.[t] !== undefined) return `<td class="text-center py-3 px-2">${f.override[t]}</td>`;
                    if (FREE_FEATURES.has(f.key)) return t === T[0]
                        ? '<td class="text-center py-3 px-2 text-accent-green">✓ 免费</td>'
                        : '<td class="text-center py-3 px-2 text-accent-green">✓</td>';
                    const min = FEATURE_MIN_PLAN[f.key] || 'BASIC';
                    return PLAN_LEVELS[t] >= PLAN_LEVELS[min]
                        ? '<td class="text-center py-3 px-2 text-accent-green">✓</td>'
                        : '<td class="text-center py-3 px-2">❌</td>';
                }).join('');
                const comingSoonBadge = isComingSoon
                    ? ' <span class="bv8-coming-soon">待开发</span>'
                    : '';
                const infoBtn = f.desc
                    ? ` <button class="bv8-feat-info" data-feat-key="${f.key}" title="查看详情"><svg class="w-3.5 h-3.5 inline-block opacity-40 hover:opacity-100 transition-opacity" fill="none" stroke="currentColor" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" stroke-width="2"/><path stroke-width="2" d="M12 16v-4m0-4h.01"/></svg></button>`
                    : '';
                const rowCls = isComingSoon ? 'border-b border-white/5 opacity-60' : 'border-b border-white/5';
                r += `<tr class="${rowCls}"><td class="py-3 px-3 pl-8">${f.label}${comingSoonBadge}${infoBtn}</td>${cells}</tr>`;
            }
        }
        if (showResources) {
            r += '<tr class="border-b border-white/5 bg-white/[0.02]"><td class="py-3 px-3 font-medium text-gray-300" colspan="6">⚡ 资源与权益</td></tr>';
            const res = [
                ['单文件上传', PLAN_UPLOAD_MB, v => v + 'MB'],
                ['数据存储空间', PLAN_STORAGE_GB, formatStorage],
                ['并发任务数', PLAN_CONCURRENT, v => String(v)],
                ['历史数据保留', PLAN_RETENTION_DAYS, formatRetention],
                ['专属客服', PLAN_SUPPORT, v => v],
                ['培训资料', PLAN_TRAINING, v => v],
            ];
            for (const [label, vals, fmt] of res) {
                r += `<tr class="border-b border-white/5"><td class="py-3 px-3 pl-8">${label}</td>`
                    + T.map(t => `<td class="text-center py-3 px-2">${fmt(vals[t], t)}</td>`).join('') + '</tr>';
            }
        }
        if (showTeam) {
            r += '<tr class="border-b border-white/5 bg-white/[0.02]"><td class="py-3 px-3 font-medium text-gray-300" colspan="6">👥 团队功能</td></tr>';
            r += '<tr class="border-b border-white/5"><td class="py-3 px-3 pl-8">团队人数</td>'
                + T.map(t => PLAN_MAX_MEMBERS[t] > 1
                    ? `<td class="text-center py-3 px-2 text-accent-green">${PLAN_MAX_MEMBERS[t]}人</td>`
                    : '<td class="text-center py-3 px-2">❌</td>').join('') + '</tr>';
            r += '<tr class="border-b border-white/5"><td class="py-3 px-3 pl-8">权限设置</td>'
                + T.map(t => PLAN_LEVELS[t] >= PLAN_LEVELS.PREMIUM
                    ? '<td class="text-center py-3 px-2 text-accent-green">✓</td>'
                    : '<td class="text-center py-3 px-2">❌</td>').join('') + '</tr>';
        }
        el.innerHTML = `<table class="w-full max-w-6xl mx-auto text-sm"><thead><tr class="border-b border-white/10"><th class="text-left py-3 px-3">功能模块</th>${th}</tr></thead><tbody class="text-gray-400">${r}</tbody></table>`;

        // 功能详情弹窗卡片 — 事件委托
        _initFeaturePopover(el);
    }

    // ================================================================
    // 功能详情弹窗卡片 (复用任务卡片风格)
    // ================================================================

    let _popoverEl = null;

    function _buildFeatureDescMap() {
        const m = {};
        for (const cat of FEATURE_DISPLAY_CONFIG) {
            for (const f of cat.features) {
                if (f.desc) {
                    m[f.key] = { label: f.label, desc: f.desc, icon: cat.icon, category: cat.category, comingSoon: f.comingSoon === true };
                }
            }
        }
        return m;
    }

    function _ensurePopover() {
        if (_popoverEl) return _popoverEl;
        const d = document.createElement('div');
        d.id = 'bv8-feat-popover';
        d.className = 'fixed z-[999] hidden';
        d.innerHTML = `
            <div class="bv8-pop-card rounded-2xl border border-white/20 bg-gradient-to-br from-white/10 to-white/5 shadow-2xl"
                 style="width:340px;max-width:92vw;backdrop-filter:blur(24px);background:rgba(15,23,42,0.97)">
                <div class="flex items-center justify-between p-4 pb-2 border-b border-white/10">
                    <div class="flex items-center gap-2">
                        <span class="text-lg" id="bv8-pop-icon"></span>
                        <span class="font-semibold text-white text-sm" id="bv8-pop-title"></span>
                    </div>
                    <span class="text-xs text-gray-500 px-2 py-0.5 rounded-full border border-white/10" id="bv8-pop-cat"></span>
                </div>
                <div class="p-4 pt-3">
                    <p class="text-sm text-gray-300 leading-relaxed" id="bv8-pop-desc"></p>
                    <div class="mt-3 pt-3 border-t border-white/10 flex items-center justify-between">
                        <span class="text-xs text-gray-500" id="bv8-pop-plan"></span>
                        <span class="text-xs text-gray-500" id="bv8-pop-cost"></span>
                    </div>
                </div>
            </div>`;
        document.body.appendChild(d);
        // 点击外部关闭
        document.addEventListener('click', (e) => {
            if (_popoverEl && !_popoverEl.contains(e.target) && !e.target.closest('.bv8-feat-info')) {
                _popoverEl.classList.add('hidden');
            }
        });
        _popoverEl = d;
        return d;
    }

    function _initFeaturePopover(containerEl) {
        const descMap = _buildFeatureDescMap();
        containerEl.addEventListener('click', (e) => {
            const btn = e.target.closest('.bv8-feat-info');
            if (!btn) return;
            e.stopPropagation();
            const key = btn.dataset.featKey;
            const info = descMap[key];
            if (!info) return;

            const pop = _ensurePopover();
            pop.querySelector('#bv8-pop-icon').textContent = info.icon;
            pop.querySelector('#bv8-pop-title').textContent = info.label;
            pop.querySelector('#bv8-pop-cat').textContent = info.category;
            pop.querySelector('#bv8-pop-desc').textContent = info.desc;
            // 套餐和计费
            const minPlan = FEATURE_MIN_PLAN[key];
            const isFree = FREE_FEATURES.has(key);
            pop.querySelector('#bv8-pop-plan').textContent = isFree ? '🆓 所有版本可用' : `最低版本：${PLAN_NAMES[minPlan] || '入门版'}`;
            const costText = isFree ? '免费 · 不扣点' : info.comingSoon ? '🔜 待开发上线' : '1 点/次';
            pop.querySelector('#bv8-pop-cost').textContent = costText;

            // 定位
            const rect = btn.getBoundingClientRect();
            let top = rect.bottom + 8;
            let left = rect.left - 40;
            // 防止超出视口
            if (left + 340 > window.innerWidth) left = window.innerWidth - 360;
            if (left < 8) left = 8;
            if (top + 200 > window.innerHeight) top = rect.top - 200;
            pop.style.top = top + 'px';
            pop.style.left = left + 'px';
            pop.classList.remove('hidden');
        });
    }

    // ================================================================
    // 工具函数
    // ================================================================

    /**
     * 获取套餐显示名
     * @param {string} planCode - 套餐编码 (如 "BASIC", "PRO_MONTHLY")
     * @returns {string}
     */
    function getPlanDisplayName(planCode) {
        if (!planCode) return PLAN_NAMES.FREE;
        // 去掉 _MONTHLY/_YEARLY 后缀后匹配
        const normalized = planCode.toUpperCase().replace(/_MONTHLY|_YEARLY/g, '');
        return PLAN_NAMES[normalized] || planCode;
    }

    /**
     * 获取套餐等级数值
     * @param {string} planCode
     * @returns {number}
     */
    function getPlanLevel(planCode) {
        const normalized = (planCode || '').toUpperCase().replace(/_MONTHLY|_YEARLY/g, '');
        return PLAN_LEVELS[normalized] ?? 0;
    }

    /**
     * 套餐 A 是否 >= 套餐 B
     */
    function isPlanAtLeast(userPlan, requiredPlan) {
        return getPlanLevel(userPlan) >= getPlanLevel(requiredPlan);
    }

    /**
     * 判断是否为机构版套餐
     */
    function isOrgPlan(planCode) {
        const normalized = (planCode || '').toUpperCase().replace(/_MONTHLY|_YEARLY/g, '');
        return ORG_PLANS.has(normalized);
    }

    /**
     * 功能是否免费
     */
    function isFreeFeat(action) {
        return FREE_FEATURES.has(action);
    }

    /**
     * 获取功能最低套餐要求
     * @returns {string|null} null 表示免费
     */
    function getFeatureMinPlan(action) {
        if (FREE_FEATURES.has(action)) return null;
        return FEATURE_MIN_PLAN[action] || 'BASIC';
    }

    /**
     * 格式化金额 (分 → 元 或 直接元)
     */
    function formatPrice(yuan) {
        if (yuan === 0) return '免费';
        return `¥${Number(yuan).toLocaleString()}`;
    }

    /**
     * 格式化存储空间
     */
    function formatStorage(gb) {
        if (gb >= 1024) return `${(gb / 1024).toFixed(0)} TB`;
        if (gb >= 1) return `${gb} GB`;
        return `${Math.round(gb * 1024)} MB`;
    }

    /**
     * 格式化保留期
     */
    function formatRetention(days) {
        if (days >= 730) return '2年';
        if (days >= 365) return '1年';
        if (days >= 30) return `${Math.floor(days / 30)}个月`;
        return `${days}天`;
    }

    /**
     * 从后端 /api/v1/plans 动态加载套餐并同步更新本地常量
     * @returns {Promise<Array>}
     */
    async function fetchPlansFromAPI() {
        try {
            // 优先用 utils.apiRequest (会自动加 /api 前缀和鉴权头);
            // 在没加载 utils.js 的页面 (如官网首页) 降级为直接 fetch /api/v1/plans
            let data;
            if (window.utils?.apiRequest) {
                data = await window.utils.apiRequest('/v1/plans');
            } else {
                const resp = await fetch('/api/v1/plans', { credentials: 'omit' });
                if (!resp.ok) throw new Error('HTTP ' + resp.status);
                data = await resp.json();
            }
            const plans = Array.isArray(data) ? data : [];
            // 用 API 数据覆盖本地静态常量（DB 是唯一真值源）
            for (const p of plans) {
                const k = p.name;
                if (!k) continue;
                if (p.yearly_price != null) PLAN_YEARLY_PRICES[k] = p.yearly_price;
                if (p.monthly_credits_limit != null) MONTHLY_CREDIT_LIMITS[k] = p.monthly_credits_limit;
                if (p.level != null) PLAN_LEVELS[k] = p.level;
                if (p.display_name) PLAN_NAMES[k] = p.display_name;
                // 资源限额（管理后台可调，须同步覆盖）
                if (p.max_concurrent != null) PLAN_CONCURRENT[k] = p.max_concurrent;
                if (p.max_upload_mb != null) PLAN_UPLOAD_MB[k] = p.max_upload_mb;
                if (p.storage_gb != null) PLAN_STORAGE_GB[k] = p.storage_gb;
                if (p.retention_days != null) PLAN_RETENTION_DAYS[k] = p.retention_days;
                if (p.max_members != null) PLAN_MAX_MEMBERS[k] = p.max_members;
                // 多周期定价
                const opts = {};
                if (p.monthly_price) opts.monthly = p.monthly_price;
                if (p.quarterly_price) opts.quarterly = p.quarterly_price;
                if (p.yearly_price != null) opts.yearly = p.yearly_price;
                if (Object.keys(opts).length) PLAN_PRICING_OPTIONS[k] = opts;
                // 首购优惠价
                if (p.first_purchase_price) {
                    FIRST_PURCHASE_PRICES[k] = p.first_purchase_price;
                } else {
                    delete FIRST_PURCHASE_PRICES[k];
                }
            }
            // 同步导出对象
            if (window.BillingV8) {
                window.BillingV8.PLAN_YEARLY_PRICES = PLAN_YEARLY_PRICES;
                window.BillingV8.PLAN_PRICING_OPTIONS = PLAN_PRICING_OPTIONS;
                window.BillingV8.FIRST_PURCHASE_PRICES = FIRST_PURCHASE_PRICES;
                window.BillingV8.MONTHLY_CREDIT_LIMITS = MONTHLY_CREDIT_LIMITS;
                window.BillingV8.PLAN_LEVELS = PLAN_LEVELS;
                window.BillingV8.PLAN_NAMES = PLAN_NAMES;
                window.BillingV8.PLAN_CONCURRENT = PLAN_CONCURRENT;
                window.BillingV8.PLAN_UPLOAD_MB = PLAN_UPLOAD_MB;
                window.BillingV8.PLAN_STORAGE_GB = PLAN_STORAGE_GB;
                window.BillingV8.PLAN_RETENTION_DAYS = PLAN_RETENTION_DAYS;
                window.BillingV8.PLAN_MAX_MEMBERS = PLAN_MAX_MEMBERS;
            }
            // 通知订阅者（钱包/定价页）DB 数据已就绪，可重新渲染
            try {
                window.dispatchEvent(new CustomEvent('billingv8:plans-ready', { detail: { plans } }));
            } catch (_) { /* IE 兼容 */ }
            return plans;
        } catch (e) {
            console.warn('[BillingV8] fetchPlans failed, using static constants:', e.message);
            return PLAN_TIERS.map(name => ({
                name,
                display_name: PLAN_NAMES[name],
                yearly_price: PLAN_YEARLY_PRICES[name],
                monthly_credit_limit: MONTHLY_CREDIT_LIMITS[name],
                max_concurrent: PLAN_CONCURRENT[name],
                max_upload_mb: PLAN_UPLOAD_MB[name],
                storage_gb: PLAN_STORAGE_GB[name],
                retention_days: PLAN_RETENTION_DAYS[name],
                max_members: PLAN_MAX_MEMBERS[name],
                level: PLAN_LEVELS[name],
            }));
        }
    }

    // ================================================================
    // 导出
    // ================================================================

    /**
     * 从后端 /api/v1/wallet/packages/public 动态加载权益包定价
     * 用 DB 数据覆盖本地兜底常量，同步更新 window.BillingV8.BOOST_PACKAGES
     * 加载成功后派发 'billingv8:boost-ready' 事件，供页面重新渲染
     * @returns {Promise<Array>}
     */
    async function fetchBoostPackagesFromAPI() {
        try {
            const url = '/api/wallet/packages/public?product_id=audit';
            const resp = await fetch(url, { credentials: 'omit' });
            if (!resp.ok) throw new Error('HTTP ' + resp.status);
            const data = await resp.json();
            const list = Array.isArray(data?.packages) ? data.packages : [];
            if (!list.length) throw new Error('empty packages');
            // 清空后替换（保持引用不变）
            BOOST_PACKAGES.length = 0;
            for (const p of list) {
                BOOST_PACKAGES.push({
                    key: p.plan_code || ('BOOST_' + p.boost_calls),
                    credits: p.boost_calls,
                    price: p.price_yuan,
                    label: p.name,
                    validity_days: p.validity_days,
                    is_featured: p.is_featured,
                });
            }
            if (window.BillingV8) {
                window.BillingV8.BOOST_PACKAGES = BOOST_PACKAGES;
            }
            try {
                window.dispatchEvent(new CustomEvent('billingv8:boost-ready', { detail: { packages: BOOST_PACKAGES } }));
            } catch (_) { /* IE 兼容 */ }
            return BOOST_PACKAGES;
        } catch (e) {
            console.warn('[BillingV8] fetchBoostPackages 失败，使用兜底常量:', e.message);
            return BOOST_PACKAGES;
        }
    }

    /**
     * 获取功能单次消耗点数
     * @param {string} action - feature_key
     * @returns {number} 0 表示免费
     */
    function getFeatureCreditCost(action) {
        if (FREE_FEATURES.has(action)) return 0;
        return FEATURE_CREDIT_COSTS[action] ?? 1;
    }

    window.BillingV8 = {
        // 常量
        PLAN_TIERS,
        PLAN_NAMES,
        PLAN_LEVELS,
        PLAN_YEARLY_PRICES,
        PLAN_PRICING_OPTIONS,
        FIRST_PURCHASE_PRICES,
        BILLING_CYCLE_DAYS,
        MONTHLY_CREDIT_LIMITS,
        DAILY_CALL_LIMITS,          // 向后兼容别名
        FEATURE_CREDIT_COSTS,
        PLAN_CONCURRENT,
        PLAN_UPLOAD_MB,
        PLAN_STORAGE_GB,
        PLAN_RETENTION_DAYS,
        PLAN_MAX_MEMBERS,
        ORG_PLANS,
        BOOST_PACKAGES,
        BOOST_EXPIRY_MODE,
        BOOST_EXPIRY_DAYS,          // 向后兼容
        NEW_USER_TRIAL,
        TASK_REWARDS,
        FREE_FEATURES,
        FEATURE_MIN_PLAN,
        PLAN_SUPPORT,
        PLAN_TRAINING,
        FEATURE_DISPLAY_CONFIG,

        // 工具函数
        getPlanDisplayName,
        getPlanLevel,
        isPlanAtLeast,
        isOrgPlan,
        isFreeFeat,
        getFeatureMinPlan,
        getFeatureCreditCost,
        formatPrice,
        formatStorage,
        formatRetention,
        fetchPlansFromAPI,
        fetchBoostPackagesFromAPI,
        renderFeatureComparisonTable,
    };

    // 页面加载后自动从 API 同步最新定价；
    // 暴露 ready Promise 供消费方 await（确保用 DB 数据渲染而不是硬编码兜底）
    window.BillingV8.ready = fetchPlansFromAPI().catch(() => null);
    fetchBoostPackagesFromAPI().catch(() => { });

})();
