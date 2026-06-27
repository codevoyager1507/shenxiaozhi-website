/**
 * contract-module.js — 合同生成交互模块 v1.0
 *
 * 职责:
 *   - 合同意图前置识别（纯 JS 正则，不调 LLM）
 *   - 标准格式文本客户端解析（省后端一次 HTTP）
 *   - 合同任务卡片渲染（左右布局 + 可搜索类型）
 *   - 工商校验 → 确认卡片 → 结构化 JSON 生成
 *   - 生成结果卡片
 *
 * 设计原则:
 *   1. 所有关键函数带 console.log 日志（[Contract] 前缀）
 *   2. 不依赖 chat-input.js 内部状态，仅通过 window.ChatInput 调用公共方法
 *   3. 暴露 window.ContractModule 供外部使用
 *   4. HTML 内的 onclick 统一调用 ContractModule.xxx，不再调 ChatInput.xxx
 *
 * 版本: 1.0  日期: 2026-03-14
 */

'use strict';

// ──────────────────────────────────────────────────────────────
// ① 模块定义
// ──────────────────────────────────────────────────────────────
const ContractModule = {

    /** 后端类型配置缓存 */
    _typesCache: null,

    /** 用户事务所银行信息缓存 */
    _firmBankCache: null,

    /** 用户所有事务所列表缓存 [{id, name, firm_type, bank_account_name, bank_account_no, bank_name, is_default}] */
    _userFirmsCache: null,

    // ──── 意图识别正则 ────────────────────────────────────────
    /** 简短合同指令: "帮我生成合同" / "出合同" / "做合同" 等 */
    SIMPLE_INTENT_RE: /^[\s\p{Emoji}\p{Emoji_Component}]*(?:帮我|请|我要|我想)?(?:生成|出|做|写|创建|起草)(?:一[份个])?合同[\s。？?！!]*$/u,

    /** 标准格式文本: 含"标题"+"委托方" 或 含"标题"+"生成合同" */
    FORMAT_INTENT_RE: /(?=[\s\S]*(?:合同)?标题[：:])(?=[\s\S]*(?:委托方(?:[（(][^）)]*[）)])?[：:]|生成合同|出合同))/,

    // ──── 标准格式字段正则 ────────────────────────────────────
    // 每个字段用 (.+?) 惰性匹配 + 具体字段名前瞻止步，
    // 支持用户把所有字段写在同一行（无换行符）
    // 括号注释模式: 匹配 （甲方）/（乙方） 等可选说明文字
    _PAREN: '(?:[（(][^）)]*[）)])?',

    _FIELD_RES: {
        // 关键: 前瞻终止条件加入 \n，确保多行输入时每行独立捕获
        title: /(?:合同)?标题[：:]\s*(.+?)(?=委托方(?:[（(][^）)]*[）)])?[：:]|受托方(?:[（(][^）)]*[）)])?[：:]|报告交付|截止日[：:]|审计年度|认定年度|纳税年度|金额[：:]|服务费[：:]|项目名称[：:]|\n|$|")/,
        company_name: /委托方(?:[（(][^）)]*[）)])?[：:]\s*(.+?)(?=受托方(?:[（(][^）)]*[）)])?[：:]|报告交付|截止日[：:]|审计年度|认定年度|纳税年度|金额[：:]|服务费[：:]|项目名称[：:]|被审计人|称谓|任职|注册资本|非货币|货币出|\n|$|")/,
        firm_name: /受托方(?:[（(][^）)]*[）)])?[：:]\s*(.+?)(?=委托方(?:[（(][^）)]*[）)])?[：:]|报告交付|截止日[：:]|审计年度|认定年度|纳税年度|金额[：:]|服务费[：:]|项目名称[：:]|被审计人|称谓|任职|注册资本|非货币|货币出|\n|$|")/,
        audit_year: /(?:审计|纳税|认定|研发|服务)?年度[：:]\s*(\d{4})/,
        amount: /(?:金额|服务费|年服务费|费用)[：:]\s*([\d,.]+)/,
        deadline: /(?:报告交付截止日|截止日|交付日)[：:]\s*(.+?)(?=委托方(?:[（(][^）)]*[）)])?[：:]|受托方(?:[（(][^）)]*[）)])?[：:]|审计年度|认定年度|纳税年度|金额[：:]|服务费[：:]|项目名称[：:]|\n|$|")/,
        project_name: /(?:专项)?项目名称[：:]\s*(.+?)(?=委托方(?:[（(][^）)]*[）)])?[：:]|受托方(?:[（(][^）)]*[）)])?[：:]|报告交付|截止日[：:]|审计年度|认定年度|金额[：:]|服务费[：:]|\n|$|")/,
        // ── 离任审计专用字段
        auditee_name: /被审计人(?:姓名)?[：:]\s*(.+?)(?=称谓[：:]|任职起始|任职截止|金额[：:]|服务费[：:]|\n|$)/,
        auditee_gender: /称谓[：:]\s*(.+?)(?=被审计人|任职起始|任职截止|金额[：:]|\n|$)/,
        tenure_start_year: /任职起始(?:年份)?[：:]\s*(\d{4})/,
        tenure_end_year: /任职截止(?:年份)?[：:]\s*(\d{4})/,
        // ── 验资专用字段
        capital_registered: /(?:注册资本|非货币资产金额)[（(]?(?:万元)?[）)]?[：:]\s*([\d,.]+)/,
        capital_amount_a: /非货币出资金额[（(]?(?:万元)?[）)]?[：:]\s*([\d,.]+)/,
        capital_amount_b: /货币出资金额[（(]?(?:万元)?[）)]?[：:]\s*([\d,.]+)/,
        // ── 债转股评估专用字段
        debt_amount: /债务金额[：:]\s*(.+?)(?=拟转股权|拟转比例|基准日|报告交付|截止日|金额[：:]|服务费[：:]|\n|$)/,
        equity_ratio: /拟转股权比例[：:]\s*(.+?)(?=基准日|报告交付|截止日|金额[：:]|服务费[：:]|\n|$)/,
    },

    // ──── TITLE → contract_type 映射（与后端 TITLE_TO_TYPE 保持一致）────
    _TITLE_TO_TYPE: {
        // ── 财务审计
        '审计业务约定书': 'financial_audit',
        '财务报表审计业务约定书': 'financial_audit',
        '财务报表审计': 'financial_audit',
        // ── 税务审计
        '税务审核委托议': 'tax_audit',
        '企业所得税汇算清缴鉴证合同': 'tax_audit',
        '企业所得税汇算清缴鉴证': 'tax_audit',
        '研发费用加计扣除审计合同': 'rd_deduction',
        '研发费用加计扣除审计': 'rd_deduction',
        // ── 审计专项
        '高新技术企业认定审计合同': 'hightech_cert',
        '高新技术企业认定审计': 'hightech_cert',
        '专项审计业务约定书': 'special_audit',
        '特殊目的审计': 'special_audit',
        '研发费用专项审计业务约定书': 'rd_special_audit',
        '研发费用专项审计合同': 'rd_special_audit',
        '研发费用专项审计': 'rd_special_audit',
        '双软认定评估鉴证合同': 'double_soft_assessment',
        '双软认定评估': 'double_soft_assessment',
        '离任审计业务约定书': 'departure_audit',
        '离任审计合同': 'departure_audit',
        '债转股专项审计合同': 'debt_equity_special_audit',
        '债权债务专项审计合同': 'debt_equity_special_audit',
        '资产负债专项审计': 'debt_equity_special_audit',
        // ── 验资
        '货币出资验资业务约定书': 'capital_verify_monetary',
        '货币性资产验资': 'capital_verify_monetary',
        '货币性资产验资报告业务约定书': 'capital_verify_monetary',
        '货币及非货币出资验资业务约定书': 'capital_verify_mixed',
        '综合验资': 'capital_verify_mixed',
        '验资报告业务约定书': 'capital_verify_mixed',
        '非货币出资验资业务约定书': 'capital_verify_non_monetary',
        '非货币性资产验资': 'capital_verify_non_monetary',
        // ── 顾问/代理
        '财税顾问服务协议书': 'consulting_service',
        '企业管理咨询服务合同': 'consulting_service',
        '财税顾问协议': 'tax_advisory',
        '税务咨询服务合同': 'tax_advisory',
        '工商代理服务协议': 'business_agency',
        '商务代理服务合同': 'business_agency',
        '代理记账服务协议': 'ledger_service',
        '代理记账服务合同': 'ledger_service',
        '代理记账': 'ledger_service',
        // ── 评估
        '专利评估合同': 'patent_valuation',
        '专利评估': 'patent_valuation',
        '商标评估合同': 'trademark_valuation',
        '商标评估': 'trademark_valuation',
        '固定资产评估合同': 'fixed_asset_valuation',
        '固定资产评估': 'fixed_asset_valuation',
        '企业价值评估合同': 'enterprise_value_valuation',
        '企业价值评估': 'enterprise_value_valuation',
        '股权转让评估合同': 'equity_transfer_valuation',
        '股权转让评估': 'equity_transfer_valuation',
        '设备捐赠评估合同': 'equipment_donation_valuation',
        '设备捐赠评估': 'equipment_donation_valuation',
        '债转股评估合同': 'debt_equity_valuation',
        '债转股评估': 'debt_equity_valuation',
    },

    // ──────────────────────────────────────────────────────────
    // ② 意图识别（前端纯 JS，零 API 调用）
    // ──────────────────────────────────────────────────────────

    /**
     * 识别消息是否为合同相关意图
     * @param {string} message - 用户输入文本
     * @returns {{ type: 'simple' | 'standard_format' } | null}
     */
    detectIntent(message) {
        if (!message) return null;
        const trimmed = message.trim();

        // 标准格式优先（更具体）
        if (this.FORMAT_INTENT_RE.test(trimmed)) {
            console.log('[Contract] detectIntent → standard_format');
            return { type: 'standard_format' };
        }

        // 简短指令
        if (this.SIMPLE_INTENT_RE.test(trimmed)) {
            console.log('[Contract] detectIntent → simple');
            return { type: 'simple' };
        }

        return null;
    },

    /**
     * 客户端解析标准格式文本 → prefillData
     * 不发 HTTP，纯正则，速度 < 1ms
     *
     * @param {string} text - 标准格式文本
     * @returns {Object} prefillData（可直接传给 showTaskCard）
     */
    parseStandardFormat(text) {
        console.log('[Contract] parseStandardFormat 开始解析...');
        const extract = (re) => {
            const m = text.match(re);
            return m ? m[1].trim() : '';
        };

        const titleRaw = extract(this._FIELD_RES.title);
        const contractType = this._TITLE_TO_TYPE[titleRaw] || 'financial_audit';
        const deadlineRaw = extract(this._FIELD_RES.deadline);

        const prefill = {
            contract_type: contractType,
            title: titleRaw,
            company_name: extract(this._FIELD_RES.company_name),
            firm_name: extract(this._FIELD_RES.firm_name),
            audit_year: extract(this._FIELD_RES.audit_year),
            amount: extract(this._FIELD_RES.amount).replace(/,/g, ''),
            deadline: deadlineRaw ? this._normalizeDate(deadlineRaw) : '',
            project_name: extract(this._FIELD_RES.project_name),
            // 离任审计
            auditee_name: extract(this._FIELD_RES.auditee_name),
            auditee_gender: extract(this._FIELD_RES.auditee_gender),
            tenure_start_year: extract(this._FIELD_RES.tenure_start_year),
            tenure_end_year: extract(this._FIELD_RES.tenure_end_year),
            // 验资
            capital_registered: extract(this._FIELD_RES.capital_registered),
            capital_amount_a: extract(this._FIELD_RES.capital_amount_a),
            capital_amount_b: extract(this._FIELD_RES.capital_amount_b),
        };

        // ── 债转股评估：合并 债务金额 + 拟转股权比例 → project_name
        if (!prefill.project_name) {
            const debtAmt = extract(this._FIELD_RES.debt_amount);
            const eqRatio = extract(this._FIELD_RES.equity_ratio);
            if (debtAmt) {
                prefill.project_name = eqRatio
                    ? `债务${debtAmt}，拟转${eqRatio}股权`
                    : `债务${debtAmt}`;
            }
        }

        console.log('[Contract] parseStandardFormat 结果:', prefill);
        return prefill;
    },

    // ──────────────────────────────────────────────────────────
    // ③ 合同任务卡片（主入口）
    // ──────────────────────────────────────────────────────────

    /**
     * 显示合同任务卡片（空白 or 预填）
     * 不走 LLM；若是标准格式则先客户端解析
     *
     * @param {Object|null} prefillData - 预填数据，null 表示空白表单
     */
    async showTaskCard(prefillData) {
        console.log('[Contract] showTaskCard, prefill:', prefillData);

        const chatInput = window.ChatInput;
        const addMsg = (text) => window.ChatMessages?.addMessage?.(text, 'assistant');

        // 切换到聊天模式（正确 ID: messages-container）
        const welcomeScreen = document.getElementById('welcome-screen');
        const isWelcomeVisible = welcomeScreen && !welcomeScreen.classList.contains('hidden');
        chatInput?.showChatMode?.();
        // showChatMode 不可用时兜底
        welcomeScreen?.classList.add('hidden');
        document.getElementById('messages-container')?.classList.remove('hidden');

        // 如果从欢迎页直接点击，补充用户消息气泡
        if (isWelcomeVisible && !prefillData) {
            window.ChatMessages?.addMessage?.('📝 帮我生成合同', 'user');
        } else if (isWelcomeVisible && prefillData) {
            window.ChatMessages?.addMessage?.('📝 我需要生成一份合同', 'user');
        }

        // ── 首次使用检测: 加载用户事务所列表 ──
        chatInput?.showTypingIndicator?.();
        const userFirms = await this._loadUserFirms(chatInput?.backendUrl);
        chatInput?.hideTypingIndicator?.();

        // 检查是否有任何已配置的事务所
        if (!userFirms || userFirms.length === 0) {
            console.log('[Contract] 用户未配置任何事务所，显示配置卡片');
            this._showFirmSetupCard(prefillData);
            return;
        }

        // 缓存全部用户事务所（含未填银行信息的，下拉选择时也要展示）
        this._userFirmsCache = userFirms;

        chatInput?.showTypingIndicator?.();
        const config = await this._loadTypes(chatInput?.backendUrl);
        chatInput?.hideTypingIndicator?.();

        if (!config) {
            addMsg('⚠️ 合同类型配置加载失败，请确认 Office 服务 (8095) 已启动。');
            return;
        }

        const { groups, contract_types } = config;
        const defaultType = prefillData?.contract_type || 'financial_audit';
        const defaultLabel = contract_types[defaultType]?.label || '财务报表审计';

        // ── Combobox 选项（扁平化，含分组标注）──
        // 根据用户已配置的事务所类型过滤可用合同类型
        const userFirmTypes = new Set(this._userFirmsCache.map(f => f.firm_type || 'accounting'));
        const allTypeOptions = [];
        for (const group of groups) {
            for (const tid of group.types) {
                const tc = contract_types[tid];
                if (!tc) continue;
                // 按 allowed_firm_type 过滤：用户必须有对应类型的事务所
                const allowedType = tc.allowed_firm_type;
                if (allowedType && !userFirmTypes.has(allowedType)) continue;
                allTypeOptions.push({ id: tid, label: tc.label, group: group.label, icon: group.icon });
            }
        }
        const comboItemsHtml = allTypeOptions.map(o => `
            <li data-type-id="${o.id}"
                class="contract-combo-item px-3 py-2 text-sm cursor-pointer flex items-center justify-between
                       ${o.id === defaultType ? 'bg-indigo-600/20 text-indigo-300 font-medium' : 'text-gray-200 hover:bg-indigo-600/20 hover:text-indigo-200'}"
                onclick="ContractModule._selectComboType(this)">
                <span>${o.label}</span>
                <span class="text-xs text-gray-500 ml-2">${o.icon} ${o.group}</span>
            </li>`).join('');

        // ── 已有预填时，类型区可折叠显示（仍可点击修改）──
        const hasPrefillType = !!(prefillData?.contract_type);
        const typeRowHtml = hasPrefillType
            ? `<!-- 已从文本识别合同类型 -->
               <div class="grid grid-cols-[120px_1fr] gap-x-3 items-center py-1.5">
                   <label class="text-sm text-gray-500 text-right">合同类型</label>
                   <div class="contract-type-combo relative">
                       <div class="flex items-center gap-2 px-3 py-2 rounded-lg bg-indigo-600/15 border border-indigo-500/30">
                           <span class="text-sm text-indigo-300 font-medium contract-combo-input" data-type-id="${defaultType}">${defaultLabel}</span>
                           <span class="ml-auto text-xs text-gray-500 cursor-pointer hover:text-gray-300" onclick="ContractModule._toggleComboList(this)">修改 ▾</span>
                       </div>
                       <ul class="contract-combo-list hidden absolute z-50 left-0 right-0 mt-1 max-h-52 overflow-y-auto bg-slate-900/98 border border-white/20 rounded-lg shadow-2xl backdrop-blur-sm">${comboItemsHtml}</ul>
                   </div>
               </div>`
            : `<!-- 空白卡片：combobox 搜索选择 -->
               <div class="grid grid-cols-[120px_1fr] gap-x-3 items-start py-1.5">
                   <label class="text-sm text-gray-500 text-right pt-2">合同类型</label>
                   <div class="contract-type-combo relative">
                       <div class="relative">
                           <input type="text" class="contract-combo-input w-full text-sm text-white bg-white/10 border border-white/20 rounded-lg px-3 py-2 pr-8 focus:outline-none focus:border-indigo-500 transition-all"
                               placeholder="搜索合同类型..." autocomplete="off"
                               data-type-id="${defaultType}" value="${defaultLabel}" />
                           <span class="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none text-xs">▾</span>
                       </div>
                       <ul class="contract-combo-list hidden absolute z-50 left-0 right-0 mt-1 max-h-52 overflow-y-auto bg-slate-900/98 border border-white/20 rounded-lg shadow-2xl backdrop-blur-sm">${comboItemsHtml}</ul>
                   </div>
               </div>`;

        const typeConfig = contract_types[defaultType] || Object.values(contract_types)[0];
        const fieldsHtml = this._renderFields(typeConfig, this._userFirmsCache, prefillData);
        const cardId = 'contract-task-' + Date.now();

        const cardHtml = `
        <div id="${cardId}" class="contract-task-card space-y-3 p-5 rounded-2xl border border-white/20 bg-gradient-to-br from-white/10 to-white/5" style="width:520px;max-width:min(520px,90vw)">
            <div class="flex items-center justify-between pb-3 border-b border-white/10">
                <div class="flex items-center gap-2">
                    <span class="text-xl">📋</span>
                    <span class="font-semibold text-lg">合同任务</span>
                </div>
                <span class="contract-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 oc-badge-indigo">待填写</span>
            </div>

            ${typeRowHtml}

            <!-- 动态字段区 -->
            <div class="contract-fields-area space-y-1">${fieldsHtml}</div>

            <!-- 提交按钮 + 开始新任务 -->
            <div class="oc-action-row pt-2">
                <button onclick="ContractModule.submitTask(this)"
                    class="w-full px-4 py-3 bg-gradient-to-r from-indigo-600 to-purple-600 rounded-xl text-white font-semibold text-sm hover:opacity-90 transition-all flex items-center justify-center gap-2 shadow-lg shadow-indigo-500/20"
                    style="border:none;cursor:pointer">
                    <span>🚀</span><span>提交生成</span>
                </button>
                <button type="button" onclick="ContractModule._startNewTask(this)" class="oc-new-task-btn">
                    <span>＋</span><span>开始新任务</span>
                </button>
            </div>
        </div>`;

        window.ChatMessages?.addMessageHTML?.(cardHtml, 'assistant');

        // 后置绑定
        setTimeout(() => this._bindCardEvents(cardId), 100);
    },

    /** 「开始新任务」: 清空当前卡片表单 + 重新渲染卡片，不回欢迎页 */
    _startNewTask(btn) {
        console.log('[Contract] _startNewTask');
        const card = btn?.closest('.contract-task-card');
        if (card) card.remove();
        this.showTaskCard(null);
    },

    // ──────────────────────────────────────────────────────────
    // ④ 字段渲染
    // ──────────────────────────────────────────────────────────

    /**
     * 渲染动态字段区域（左右布局）
     * @param {Object} typeConfig - 合同类型配置
     * @param {Object} firms - 受托方字典
     * @param {Object|null} prefillData - 预填数据
     */
    _renderFields(typeConfig, firms, prefillData) {
        if (!typeConfig?.fields) return '';
        const allowedFirmType = typeConfig.allowed_firm_type || '';
        return typeConfig.fields.map(field => {
            const val = prefillData?.[field.name] || '';
            return `
            <div class="grid grid-cols-[120px_1fr] gap-x-3 items-center py-1.5">
                <label class="text-sm text-gray-500 text-right">${field.label}${field.required ? ' *' : ''}</label>
                ${this._renderFieldInput(field, firms, val, allowedFirmType)}
            </div>`;
        }).join('');
    },

    /**
     * 渲染单个字段的 input/select
     * 增强: 日期自动标准化、受托方用户事务所列表
     *
     * @param {Object} field - 字段配置
     * @param {Array} userFirms - 用户事务所列表 [{id, name, firm_type, bank_account_name, bank_account_no, bank_name}]
     * @param {string} value - 预填值
     * @param {string} allowedFirmType - 当前合同类型允许的事务所类型 ('accounting'|'tax'|'')
     */
    _renderFieldInput(field, userFirms, value, allowedFirmType) {
        const base = 'w-full text-sm text-white bg-white/10 border border-white/20 rounded-lg px-3 py-2 focus:outline-none focus:border-indigo-500 transition-all';
        const ph = field.placeholder || '';

        switch (field.type) {
            case 'select': {
                const opts = field.options || [];
                if (opts === 'user_firms' || opts === 'firms') {
                    // ⭐ 受托方：从用户自己配置的事务所列表中选择
                    let firms = userFirms || [];
                    // 按合同类型的 allowed_firm_type 过滤事务所
                    if (allowedFirmType) {
                        firms = firms.filter(f => (f.firm_type || 'accounting') === allowedFirmType);
                    }
                    // 操作按钮: + 新增 / ✏️ 编辑
                    const addBtn = `<button type="button" onclick="ContractModule._inlineAddFirm(this, '${allowedFirmType || ''}')" class="text-xs text-green-400 hover:text-green-300 whitespace-nowrap" title="新增事务所">+ 新增</button>`;
                    const editBtn = `<button type="button" onclick="ContractModule._inlineEditFirm(this)" class="text-xs text-indigo-400 hover:text-indigo-300 whitespace-nowrap" title="编辑选中事务所">✏️</button>`;

                    if (firms.length === 0) {
                        const typeHint = allowedFirmType === 'tax' ? '税务师' : '会计师';
                        return `<div class="flex items-center gap-2">
                            <span class="text-sm text-amber-400">⚠️ 暂无${typeHint}事务所</span>
                            ${addBtn}
                        </div>`;
                    }
                    // 找匹配的默认值
                    const prefillVal = value || '';
                    const defaultFirm = prefillVal
                        ? firms.find(f => f.name === prefillVal) || firms.find(f => f.is_default) || firms[0]
                        : firms.find(f => f.is_default) || firms[0];

                    if (firms.length === 1) {
                        const noBankHint = !defaultFirm.bank_account_no ? ' <span class="text-amber-400/60 text-xs">（未填银行）</span>' : '';
                        return `<div class="flex items-center gap-2">
                            <input type="text" data-field="${field.name}" value="${this._escAttr(defaultFirm.name)}"
                                class="${base}" readonly style="cursor:default; opacity:0.9;" />${noBankHint}
                            ${editBtn} ${addBtn}
                        </div>`;
                    }
                    // 多家：下拉选择
                    let optionsHtml = '';
                    for (const f of firms) {
                        const sel = (f.name === defaultFirm.name) ? ' selected' : '';
                        const noBankTag = !f.bank_account_no ? ' ⚠️无银行' : '';
                        optionsHtml += `<option value="${this._escAttr(f.name)}"${sel}>${f.name}${noBankTag}</option>`;
                    }
                    return `<div class="flex items-center gap-2">
                        <select data-field="${field.name}" class="${base}" style="appearance:auto"
                            onchange="ContractModule._onFirmChange(this)">${optionsHtml}</select>
                        ${editBtn} ${addBtn}
                    </div>`;
                }
                if (Array.isArray(opts) && opts.length > 0 && typeof opts[0] === 'object') {
                    // 对象数组: [{value, label}] → <select>（如 auditee_gender 称谓）
                    let html = '';
                    for (const opt of opts) {
                        const sel = (value === opt.value || (!value && field.default === opt.value)) ? ' selected' : '';
                        html += `<option value="${this._escAttr(opt.value)}"${sel}>${opt.label}</option>`;
                    }
                    return `<select data-field="${field.name}" class="${base}" style="appearance:auto">${html}</select>`;
                }
                // 字符串数组
                let html = '<option value="">请选择</option>';
                for (const opt of opts) {
                    const sel = (value === opt || (!value && field.default === opt)) ? ' selected' : '';
                    html += `<option value="${opt}"${sel}>${opt}</option>`;
                }
                return `<select data-field="${field.name}" class="${base}" style="appearance:auto">${html}</select>`;
            }
            case 'year': {
                const yr = value || field.default || String(new Date().getFullYear() - 1);
                return `<input type="number" data-field="${field.name}" value="${yr}" min="2000" max="2099" class="${base}" placeholder="${ph}" />`;
            }
            case 'date': {
                const _dd = new Date();
                _dd.setDate(_dd.getDate() + 30);
                const _y = _dd.getFullYear();
                const _mo = String(_dd.getMonth() + 1).padStart(2, '0');
                const _d = String(_dd.getDate()).padStart(2, '0');
                const defaultDateText = `${_y}/${_mo}/${_d}`;
                const dateVal = value ? value : defaultDateText;
                return `<input type="text" data-field="${field.name}" value="${this._escAttr(dateVal)}" class="${base}" placeholder="如: ${defaultDateText}" />`;
            }
            case 'number': {
                // ⭐ 金额输入框 + 大写提示同行（左右结构）
                return `<div class="flex items-center gap-2">
                    <input type="text" data-field="${field.name}" value="${value}"
                        class="w-44 text-sm text-white bg-white/10 border border-white/20 rounded-lg px-3 py-2 focus:outline-none focus:border-indigo-500 transition-all"
                        placeholder="${ph || '8000'}" inputmode="decimal" />
                    <span class="contract-amount-hint text-xs text-green-400/70 whitespace-nowrap"></span>
                </div>`;
            }
            default: {
                return `<input type="text" data-field="${field.name}" value="${this._escAttr(value)}" class="${base}" placeholder="${ph}" />`;
            }
        }
    },

    // ──────────────────────────────────────────────────────────
    // ⑤ 卡片后置事件绑定
    // ──────────────────────────────────────────────────────────

    /**
     * 绑定卡片内的金额提示 + 类型搜索功能
     * @param {string} cardId - 卡片的 DOM id
     */
    _bindCardEvents(cardId) {
        const card = document.getElementById(cardId);
        if (!card) { console.warn('[Contract] 卡片未找到:', cardId); return; }

        // ── 金额实时大写（输入框下方 hint）──
        this._bindAmountHint(card);

        // ── Combobox 搜索选择（仅输入框模式）──
        const comboInput = card.querySelector('.contract-combo-input');
        const comboList = card.querySelector('.contract-combo-list');
        if (!comboInput || !comboList || comboInput.tagName !== 'INPUT') {
            console.log('[Contract] 卡片绑定完成（预填模式，无combobox输入）', cardId);
            return;
        }

        const allItems = Array.from(comboList.querySelectorAll('.contract-combo-item'));

        const showFiltered = (q) => {
            const lq = q.toLowerCase();
            let anyVisible = false;
            allItems.forEach(li => {
                const match = !lq || li.textContent.toLowerCase().includes(lq);
                li.style.display = match ? '' : 'none';
                if (match) anyVisible = true;
            });
            comboList.classList.toggle('hidden', !anyVisible);
        };

        comboInput.addEventListener('focus', () => showFiltered(comboInput.value));
        comboInput.addEventListener('input', () => showFiltered(comboInput.value));
        comboInput.addEventListener('blur', () => {
            // 延迟 200ms，让 li onclick 能先执行
            setTimeout(() => comboList.classList.add('hidden'), 200);
        });
        comboInput.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') comboList.classList.add('hidden');
            if (e.key === 'Enter') {
                const visible = allItems.find(li => li.style.display !== 'none');
                if (visible) ContractModule._selectComboType(visible);
            }
        });

        console.log('[Contract] 卡片事件绑定完成:', cardId);
    },

    /**
     * 绑定金额字段的实时大写提示（同行 span）
     * @param {HTMLElement} card
     */
    _bindAmountHint(card) {
        const amountInput = card.querySelector('input[data-field="amount"]');
        if (!amountInput) return;
        const hint = amountInput.parentElement?.querySelector('.contract-amount-hint');
        if (!hint) return;

        const update = () => {
            const v = amountInput.value.trim();
            hint.textContent = (v && !isNaN(v) && Number(v) > 0)
                ? `大写：${this._amountToChinese(v)}` : '';
        };
        // 避免重复绑定
        if (amountInput._hintBound) amountInput.removeEventListener('input', amountInput._hintFn);
        amountInput._hintFn = update;
        amountInput._hintBound = true;
        amountInput.addEventListener('input', update);
        if (amountInput.value) update();
        console.log('[Contract] 金额大写提示已绑定');
    },

    /**
     * 「修改」按钮点击 → 展开/收起 combobox 列表
     */
    _toggleComboList(el) {
        const list = el.closest('.contract-type-combo')?.querySelector('.contract-combo-list');
        if (!list) return;
        list.classList.toggle('hidden');
    },

    // ──────────────────────────────────────────────────────────
    // ⑥ 合同类型切换
    // ──────────────────────────────────────────────────────────

    /**
     * Combobox 列表项点击 → 选中合同类型并刷新字段
     * @param {HTMLLIElement} li
     */
    _selectComboType(li) {
        const typeId = li.dataset.typeId;
        const combo = li.closest('.contract-type-combo');
        const card = li.closest('.contract-task-card');
        if (!combo || !card) return;

        const comboList = combo.querySelector('.contract-combo-list');
        comboList?.classList.add('hidden');

        // 更新高亮
        combo.querySelectorAll('.contract-combo-item').forEach(el => {
            el.classList.toggle('bg-indigo-600/20', el === li);
            el.classList.toggle('text-indigo-300', el === li);
            el.classList.toggle('font-medium', el === li);
        });

        // 更新输入框（input模式）或徽章文字（badge模式）
        const comboInput = combo.querySelector('.contract-combo-input');
        const label = li.querySelector('span:first-child')?.textContent.trim() || li.textContent.trim();
        if (comboInput?.tagName === 'INPUT') {
            comboInput.value = label;
            comboInput.dataset.typeId = typeId;
        } else if (comboInput) {
            comboInput.textContent = label;
            comboInput.dataset.typeId = typeId;
        }

        // 刷新字段区
        const config = this._typesCache;
        if (!config) return;
        const typeConfig = config.contract_types[typeId];
        if (!typeConfig) return;
        const fieldsArea = card.querySelector('.contract-fields-area');
        if (fieldsArea) fieldsArea.innerHTML = this._renderFields(typeConfig, this._userFirmsCache || [], null);
        this._bindAmountHint(card);
        console.log('[Contract] 合同类型切换 →', typeId, label);
    },

    /**
     * @deprecated compat — 旧 select onchange 兼容
     */
    _onTypeChange(sel) {
        const typeId = sel.value;
        const card = sel.closest('.contract-task-card');
        const config = this._typesCache;
        if (!card || !config) return;
        const typeConfig = config.contract_types[typeId];
        if (!typeConfig) return;
        const fieldsArea = card.querySelector('.contract-fields-area');
        if (fieldsArea) fieldsArea.innerHTML = this._renderFields(typeConfig, this._userFirmsCache || [], null);
        this._bindAmountHint(card);
        console.log('[Contract] _onTypeChange compat →', typeId);
    },

    // ──────────────────────────────────────────────────────────
    // ⑦ 表单收集 + 提交流程
    // ──────────────────────────────────────────────────────────

    /**
     * 收集卡片表单数据 → 结构化 JSON 对象
     * @param {HTMLElement} cardEl
     * @returns {Object} formData
     */
    _collectFormData(cardEl) {
        const data = {};
        // ⭐ 从 combobox 的 data-type-id 取合同类型
        const comboInput = cardEl.querySelector('.contract-combo-input');
        data.contract_type = comboInput?.dataset?.typeId || 'financial_audit';

        // 取 label 作为 title
        const config = this._typesCache;
        const tc = config?.contract_types?.[data.contract_type];
        data.title = tc?.label || '';

        cardEl.querySelectorAll('[data-field]').forEach(el => {
            data[el.dataset.field] = el.value?.trim() || '';
        });

        // ⭐ 高新认定：自动补充三年联动字段（prev1/prev2），兼容旧版后端
        if (data.audit_year && /^\d{4}$/.test(data.audit_year)) {
            const yr = parseInt(data.audit_year, 10);
            data.audit_year_prev1 = String(yr - 1);
            data.audit_year_prev2 = String(yr - 2);
        }

        console.log('[Contract] 收集表单数据:', data);
        return data;
    },

    /**
     * 用户点击「提交生成」— 主入口
     * 流程: 收集 → 验必填 → 工商校验 → 确认 → 生成
     * @param {HTMLButtonElement} btn
     */
    async submitTask(btn) {
        const card = btn.closest('.contract-task-card');
        if (!card) { console.error('[Contract] submitTask 未找到卡片'); return; }

        const formData = this._collectFormData(card);

        // ── 验必填 ──
        const config = this._typesCache;
        const typeConfig = config?.contract_types?.[formData.contract_type];
        if (typeConfig?.fields) {
            for (const field of typeConfig.fields) {
                if (field.required && !formData[field.name]) {
                    window.ChatMessages?.addMessage?.(`⚠️ 请填写「${field.label}」`, 'assistant');
                    const el = card.querySelector(`[data-field="${field.name}"]`);
                    if (el) {
                        el.classList.add('border-red-500');
                        el.focus();
                        setTimeout(() => el.classList.remove('border-red-500'), 3000);
                    }
                    return;
                }
            }
        }

        btn.disabled = true;
        btn.innerHTML = '<span>⏳</span><span>工商校验中...</span>';
        btn.style.opacity = '0.6';

        // ⭐ 持久化任务卡数据（供历史恢复重建只读卡）
        const contractTypeLabel = card.querySelector('.contract-combo-input')?.value || formData.contract_type;
        const fieldRows = typeConfig?.fields?.map(f => ({ label: f.label, value: formData[f.name] || '' })) || [];
        window.ChatMessages?.addMessage?.('合同任务已提交', 'system', {
            type: 'contract_task',
            contractTypeLabel,
            fieldRows,
            formData
        });
        console.log('[Contract] 任务卡数据已持久化:', contractTypeLabel);

        // ── 工商校验 ──
        const companyName = formData.company_name;
        try {
            const bizData = await this._verifyBusiness(companyName, window.ChatInput?.backendUrl);
            if (bizData?.found && bizData?.data) {
                this._showBizConfirmCard(bizData.data, formData, card, btn);
                return;
            } else {
                this._showBizErrorCard(companyName, bizData?.message || '未查到工商信息', formData, card, btn);
                return;
            }
        } catch (e) {
            console.warn('[Contract] 工商校验失败，跳过:', e);
        }

        // 校验不可用 → 直接生成
        btn.innerHTML = '<span>⏳</span><span>正在生成...</span>';
        const _progress1 = this._startProgressTimer(btn);
        await this._doGenerate(formData, card, btn, _progress1);
    },

    // ──────────────────────────────────────────────────────────
    // ⑦.5 生成进度条
    // ──────────────────────────────────────────────────────────

    /**
     * 在按钮父容器内展示动态进度条，返回控制器 {stop(success)}
     * 进度条从 0% 模拟爬升到 88%（约 9s），API 返回后跳至 100%
     */
    _startProgressTimer(btn) {
        const wrap = btn?.closest('.flex.gap-3') || btn?.parentElement;
        if (!wrap) return { stop: () => { } };

        const steps = [
            '📄 读取合同模板...',
            '✏️ 填充变量数据...',
            '🔄 转换 PDF 格式...',
            '📦 完成打包...',
        ];

        wrap.innerHTML = `
        <div class="contract-gen-progress w-full space-y-2 py-0.5">
            <div class="flex items-center justify-between text-xs mb-1">
                <span class="contract-progress-step text-gray-400">${steps[0]}</span>
                <span class="contract-progress-pct text-indigo-400 font-mono tabular-nums">0%</span>
            </div>
            <div class="w-full rounded-full h-2 overflow-hidden" style="background:rgba(255,255,255,0.1)">
                <div class="contract-progress-bar h-full rounded-full"
                     style="width:0%;background:linear-gradient(90deg,#6366f1,#a855f7);transition:width 0.4s ease"></div>
            </div>
            <div class="text-xs text-gray-500 text-center tracking-wide">⏱ 合同生成约需 10 秒，请稍候</div>
        </div>`;

        const prog = wrap.querySelector('.contract-gen-progress');
        const bar = prog?.querySelector('.contract-progress-bar');
        const pctEl = prog?.querySelector('.contract-progress-pct');
        const stepEl = prog?.querySelector('.contract-progress-step');

        let val = 0, stepIdx = 0;
        const TARGET = 88, TICK = 150, INC = (TARGET / 9000) * TICK;

        const timer = setInterval(() => {
            val = Math.min(val + INC + Math.random() * 0.25, TARGET);
            if (bar) bar.style.width = val.toFixed(1) + '%';
            if (pctEl) pctEl.textContent = Math.round(val) + '%';
            const idx = Math.min(Math.floor((val / TARGET) * steps.length), steps.length - 1);
            if (idx !== stepIdx) { stepIdx = idx; if (stepEl) stepEl.textContent = steps[idx]; }
        }, TICK);

        return {
            stop(success = true) {
                clearInterval(timer);
                if (bar) { bar.style.width = '100%'; bar.style.transition = 'width 0.3s ease'; }
                if (pctEl) pctEl.textContent = '100%';
                if (stepEl) stepEl.textContent = success ? '✅ 生成完成！' : '❌ 生成失败，请重试';
                if (!success && bar) bar.style.background = 'linear-gradient(90deg,#ef4444,#f97316)';
            },
        };
    },

    // ──────────────────────────────────────────────────────────
    // ⑧ 工商校验
    // ──────────────────────────────────────────────────────────

    /**
     * 调用后端工商校验接口 (8088代理 + PG缓存)
     * @param {string} companyName
     * @param {string} backendUrl
     * @returns {Promise<Object>} bizData
     */
    async _verifyBusiness(companyName, backendUrl) {
        console.log('[Contract] 工商校验:', companyName);
        const base = backendUrl || '';

        const resp = await window.utils.fetchWithAuth(`${base}/api/chat/contract/verify-business`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ message: JSON.stringify({ company_name: companyName }) }),
        });

        if (!resp.ok) throw new Error(window.utils.friendlyHttpError(resp.status));
        const data = await resp.json();
        console.log('[Contract] 工商校验响应:', data);

        // 解析嵌套 JSON response
        try {
            return typeof data.response === 'string' ? JSON.parse(data.response) : data.response;
        } catch (e) {
            return null;
        }
    },

    /**
     * 显示工商信息确认卡片
     * @param {Object} bizInfo
     * @param {Object} formData
     * @param {HTMLElement} taskCard
     * @param {HTMLButtonElement} taskBtn
     */
    _showBizConfirmCard(bizInfo, formData, taskCard, taskBtn) {
        console.log('[Contract] 显示工商确认卡片:', bizInfo.companyName || bizInfo.company_name);
        const d = bizInfo;
        const safePayload = this._escAttr(JSON.stringify(formData));

        const fieldRow = (label, value) => value
            ? `<div class="grid grid-cols-[120px_1fr] gap-x-3 py-2 border-b border-white/5">
                   <div class="text-sm text-gray-500 text-right">${label}</div>
                   <div class="text-sm text-gray-200">${value}</div>
               </div>`
            : '';

        const html = `
        <div class="contract-biz-card space-y-3 p-5 rounded-2xl border border-white/20 bg-gradient-to-br from-white/10 to-white/5" style="width:520px;max-width:min(520px,90vw)">
            <div class="flex items-center justify-between pb-3 border-b border-white/10">
                <div class="flex items-center gap-2">
                    <span class="text-xl">🏢</span>
                    <span class="font-semibold text-lg">工商信息确认</span>
                </div>
                <span class="px-2.5 py-0.5 rounded-full text-xs font-medium bg-green-500/20 text-green-300 border border-green-500/30 oc-badge-green">✓ 已查到</span>
            </div>
            <div class="space-y-0">
                ${fieldRow('公司名称', d.companyName || d.company_name)}
                ${fieldRow('统一信用代码', d.creditNo || d.credit_no)}
                ${fieldRow('法定代表人', d.legalPerson || d.legal_person)}
                ${fieldRow('成立日期', d.establishDate || d.establish_date)}
                ${fieldRow('注册资本', d.capital)}
                ${fieldRow('注册地址', d.companyAddress || d.company_address)}
            </div>
            <div class="flex gap-3 pt-2">
                <button onclick="ContractModule.doGenerate(this)"
                    data-form-payload="${safePayload}"
                    class="flex-1 px-4 py-3 bg-gradient-to-r from-green-600 to-emerald-600 rounded-xl text-white font-semibold text-sm hover:opacity-90 transition-all flex items-center justify-center gap-2 shadow-lg shadow-green-500/20"
                    style="border:none;cursor:pointer">
                    <span>✅</span><span>确认无误，生成合同</span>
                </button>
            </div>
        </div>`;

        window.ChatMessages?.addMessageHTML?.(html, 'assistant');

        // ⭐ 持久化工商确认卡数据（供历史恢复重建只读卡）
        window.ChatMessages?.addMessage?.('工商信息已确认', 'system', {
            type: 'contract_biz_confirm',
            bizInfo: {
                companyName: d.companyName || d.company_name,
                creditNo: d.creditNo || d.credit_no,
                legalPerson: d.legalPerson || d.legal_person,
                establishDate: d.establishDate || d.establish_date,
                capital: d.capital,
                companyAddress: d.companyAddress || d.company_address
            },
            formData
        });
        console.log('[Contract] 工商确认卡数据已持久化:', d.companyName || d.company_name);

        // 更新任务卡状态
        if (taskCard) {
            const badge = taskCard.querySelector('.contract-status-badge');
            if (badge) {
                badge.textContent = '已校验';
                badge.className = 'contract-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium bg-green-500/20 text-green-300 border border-green-500/30 oc-badge-green';
            }
        }
        if (taskBtn) {
            taskBtn.disabled = false;
            taskBtn.innerHTML = '<span>🚀</span><span>提交生成</span>';
            taskBtn.style.opacity = '1';
        }
    },

    // ──────────────────────────────────────────────────────────
    // ⑧.5 只读卡片（历史恢复用）
    // ──────────────────────────────────────────────────────────

    /**
     * 恢复只读任务卡片（历史记录回放时调用）
     * @param {Object} meta - contract_task metadata
     */
    _showTaskCardReadOnly(meta) {
        console.log('[Contract] 恢复只读任务卡:', meta.contractTypeLabel);
        const rowsHtml = (meta.fieldRows || [])
            .filter(r => r.value)
            .map(r => `
                <div class="grid grid-cols-[120px_1fr] gap-x-3 py-2 border-b border-white/5">
                    <div class="text-sm text-gray-500 text-right">${r.label}</div>
                    <div class="text-sm text-gray-200">${r.value}</div>
                </div>`).join('');

        const html = `
        <div class="contract-task-card space-y-3 p-5 rounded-2xl border border-white/20 bg-gradient-to-br from-white/10 to-white/5" style="width:520px;max-width:min(520px,90vw)">
            <div class="flex items-center justify-between pb-3 border-b border-white/10">
                <div class="flex items-center gap-2">
                    <span class="text-xl">📋</span>
                    <span class="font-semibold text-lg">合同任务</span>
                    ${meta.contractTypeLabel ? `<span class="text-sm text-gray-400">${meta.contractTypeLabel}</span>` : ''}
                </div>
                <span class="px-2.5 py-0.5 rounded-full text-xs font-medium bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 oc-badge-indigo">已提交</span>
            </div>
            <div class="space-y-0">${rowsHtml}</div>
        </div>`;

        window.ChatMessages?.addMessageHTML?.(html, 'assistant');
    },

    /**
     * 恢复只读工商信息确认卡片（历史记录回放时调用）
     * @param {Object} meta - contract_biz_confirm metadata
     */
    _showBizConfirmCardReadOnly(meta) {
        console.log('[Contract] 恢复只读工商确认卡:', meta.bizInfo?.companyName);
        const d = meta.bizInfo || {};
        const fieldRow = (label, value) => value
            ? `<div class="grid grid-cols-[120px_1fr] gap-x-3 py-2 border-b border-white/5">
                   <div class="text-sm text-gray-500 text-right">${label}</div>
                   <div class="text-sm text-gray-200">${value}</div>
               </div>`
            : '';

        const html = `
        <div class="contract-biz-card space-y-3 p-5 rounded-2xl border border-white/20 bg-gradient-to-br from-white/10 to-white/5" style="width:520px;max-width:min(520px,90vw)">
            <div class="flex items-center justify-between pb-3 border-b border-white/10">
                <div class="flex items-center gap-2">
                    <span class="text-xl">🏢</span>
                    <span class="font-semibold text-lg">工商信息确认</span>
                </div>
                <span class="px-2.5 py-0.5 rounded-full text-xs font-medium bg-green-500/20 text-green-300 border border-green-500/30 oc-badge-green">✓ 已确认</span>
            </div>
            <div class="space-y-0">
                ${fieldRow('公司名称', d.companyName)}
                ${fieldRow('统一信用代码', d.creditNo)}
                ${fieldRow('法定代表人', d.legalPerson)}
                ${fieldRow('成立日期', d.establishDate)}
                ${fieldRow('注册资本', d.capital)}
                ${fieldRow('注册地址', d.companyAddress)}
            </div>
        </div>`;

        window.ChatMessages?.addMessageHTML?.(html, 'assistant');
    },

    /**
     * 显示工商查询失败警告卡片
     */
    _showBizErrorCard(companyName, message, formData, taskCard, taskBtn) {
        console.log('[Contract] 工商查询失败:', message);
        const safePayload = this._escAttr(JSON.stringify(formData));
        const taskCardId = taskCard?.id || '';

        const html = `
        <div class="contract-biz-error-card w-full max-w-2xl space-y-3 p-5 rounded-2xl border border-amber-500/20 bg-gradient-to-br from-amber-500/5 to-white/5">
            <div class="flex items-center gap-2 pb-3 border-b border-amber-500/10">
                <span class="text-xl">⚠️</span>
                <span class="font-semibold text-lg text-amber-300">未查到工商信息</span>
            </div>
            <div class="text-sm text-gray-300 py-2">
                「${this._escAttr(companyName)}」查询无结果。<br>
                请检查公司名称是否正确，或选择仍然生成。
            </div>
            <div class="flex gap-3 pt-2">
                <button onclick="ContractModule.returnToTaskCard('${taskCardId}', this)"
                    class="flex-1 px-4 py-3 bg-gradient-to-r from-slate-600 to-gray-600 rounded-xl text-white font-semibold text-sm hover:opacity-90 transition-all flex items-center justify-center gap-2"
                    style="border:none;cursor:pointer">
                    <span>✏️</span><span>返回修改</span>
                </button>
                <button onclick="ContractModule.doGenerate(this)"
                    data-form-payload="${safePayload}"
                    class="flex-1 px-4 py-3 bg-gradient-to-r from-amber-600 to-orange-600 rounded-xl text-white font-semibold text-sm hover:opacity-90 transition-all flex items-center justify-center gap-2"
                    style="border:none;cursor:pointer">
                    <span>⚡</span><span>仍然生成</span>
                </button>
            </div>
        </div>`;

        window.ChatMessages?.addMessageHTML?.(html, 'assistant');
        if (taskBtn) {
            taskBtn.disabled = false;
            taskBtn.innerHTML = '<span>🚀</span><span>提交生成</span>';
            taskBtn.style.opacity = '1';
        }
    },

    /**
     * 返回任务卡片并聚焦 company_name 字段（供工商未查到卡片的"返回修改"按钮）
     * @param {string} taskCardId
     * @param {HTMLButtonElement} btn
     */
    returnToTaskCard(taskCardId, btn) {
        const card = taskCardId ? document.getElementById(taskCardId) : null;
        if (card) {
            card.scrollIntoView({ behavior: 'smooth', block: 'center' });
            const inp = card.querySelector('[data-field="company_name"]');
            if (inp) { setTimeout(() => { inp.focus(); inp.select(); }, 400); }
        } else {
            // 卡片已离开视口或被移除，重新弹出空白表单
            window.ContractModule.showTaskCard(null);
        }
        // 灰显当前错误卡片
        btn?.closest('.contract-biz-error-card')?.classList.add('opacity-50', 'pointer-events-none');
        console.log('[Contract] 返回任务卡片:', taskCardId);
    },

    // ──────────────────────────────────────────────────────────
    // ⑨ 确认生成（工商卡片按钮 onclick）
    // ──────────────────────────────────────────────────────────

    /**
     * 工商确认后执行生成
     * @param {HTMLButtonElement} btn
     */
    async doGenerate(btn) {
        const payloadStr = btn.getAttribute('data-form-payload');
        if (!payloadStr) { console.error('[Contract] doGenerate: 缺少 data-form-payload'); return; }

        let formData;
        try { formData = JSON.parse(payloadStr); }
        catch (e) { console.error('[Contract] doGenerate JSON parse 失败:', e); return; }

        btn.disabled = true;
        btn.innerHTML = '<span>⏳</span><span>正在生成合同...</span>';
        btn.style.opacity = '0.6';

        const contextCard = btn.closest('.contract-biz-card, .rounded-2xl');
        const _progress2 = this._startProgressTimer(btn);
        await this._doGenerate(formData, contextCard, btn, _progress2);
    },

    // ──────────────────────────────────────────────────────────
    // ⑩ 合同生成 API 调用
    // ──────────────────────────────────────────────────────────

    /**
     * 调用 8088 后端 /contract/generate（结构化 JSON，不走 rawText）
     * @param {Object} formData - 结构化表单数据
     * @param {HTMLElement|null} contextCard - 上下文卡片（用于更新状态）
     * @param {HTMLButtonElement|null} btn - 触发按钮
     */
    async _doGenerate(formData, contextCard, btn, progress = null) {
        console.log('[Contract] 调用生成 API, type=%s, company=%s',
            formData.contract_type, formData.company_name);

        // 注入用户选中的事务所银行信息
        if (!formData.firm_bank && formData.firm_name && this._userFirmsCache) {
            const selectedFirm = this._userFirmsCache.find(f => f.name === formData.firm_name);
            if (selectedFirm) {
                formData.firm_bank = {
                    full_name: selectedFirm.name,
                    bank_account_name: selectedFirm.bank_account_name || selectedFirm.name,
                    bank_account_no: selectedFirm.bank_account_no || '',
                    bank_name: selectedFirm.bank_name || '',
                };
                console.log('[Contract] 注入选中事务所银行信息:', formData.firm_bank);
            }
        }

        const chatInput = window.ChatInput;
        const backendUrl = chatInput?.backendUrl || '';

        chatInput?.showTypingIndicator?.();
        try {
            const resp = await window.utils.fetchWithAuth(`${backendUrl}/api/chat/contract/generate`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ message: JSON.stringify(formData) }),
            });
            chatInput?.hideTypingIndicator?.();
            progress?.stop(true);

            if (!resp.ok) throw new Error(window.utils.friendlyHttpError(resp.status));

            const data = await resp.json();
            console.log('[Contract] 生成响应:', data);

            if (data.metadata?.type === 'contract_result') {
                this._showResultCard(data.metadata);

                // 更新上方卡片
                if (contextCard) {
                    const badge = contextCard.querySelector('[class*="rounded-full"]');
                    if (badge) {
                        badge.textContent = '已生成';
                        badge.className = 'px-2.5 py-0.5 rounded-full text-xs font-medium bg-green-500/20 text-green-300 border border-green-500/30 oc-badge-green';
                    }
                    const btnArea = btn?.closest('.flex.gap-3');
                    if (btnArea) {
                        btnArea.innerHTML = '<div class="w-full px-4 py-3 bg-green-500/10 border border-green-500/20 rounded-xl text-green-300 text-sm font-medium flex items-center justify-center gap-2"><span>✅</span><span>合同已生成</span></div>';
                    }
                }

                // 设置 session 类型
                const _setOffice = (s) => {
                    if (!s) return;
                    s.pipelineType = 'office';
                    if (data.metadata.title) s.companyName = data.metadata.title;
                };
                _setOffice(window.ChatState?.state);
                _setOffice(window.ChatPage?.state);
                // ⭐ 持久化 contract_result metadata（与 task_completed 同一模式），用于历史恢复时重建下载卡片
                window.ChatMessages?.addMessage?.('合同已生成', 'system', data.metadata);
                chatInput?.autoSaveSessionAfterReply?.();
            } else if (data.response) {
                window.ChatMessages?.addMessage?.(data.response, 'assistant');
                if (btn) { btn.innerHTML = '<span>❌</span><span>生成失败</span>'; btn.style.opacity = '0.5'; }
            }
        } catch (e) {
            chatInput?.hideTypingIndicator?.();
            progress?.stop(false);
            console.error('[Contract] 生成失败:', e);
            window.ChatMessages?.addMessage?.('⚠️ 合同生成失败，请确认 Office 服务 (8095) 已启动。', 'assistant');
            if (btn) {
                btn.disabled = false;
                btn.innerHTML = '<span>🚀</span><span>提交生成</span>';
                btn.style.opacity = '1';
            }
        }
    },

    // ──────────────────────────────────────────────────────────
    // ⑪ 结果卡片
    // ──────────────────────────────────────────────────────────

    /**
     * 渲染生成结果卡片（含 DOCX 下载 + PDF 预览/下载）
     * 样式参照 chat-result.js 文件卡片
     * @param {Object} meta - 后端返回的 metadata
     */
    _showResultCard(meta) {
        const { display_filename, contract_id, files, summary } = meta;
        console.log('[Contract] 显示结果卡片:', display_filename, 'files:', files?.length);

        // ── SVG 图标
        const svgDownload = `<svg class="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"></path></svg>`;
        const svgEye = `<svg class="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"></path><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"></path></svg>`;

        // ── 文件卡片（参照 chat-result.js _buildFileCards）
        let fileCardsHtml = '';
        for (const f of (files || [])) {
            const ftype = (f.type || '').toLowerCase();
            const isPdf = ftype === 'pdf';
            const url = f.download_url || '';
            const fname = f.filename || `合同.${ftype}`;

            if (isPdf) {
                // PDF：橙色图标，预览（应用内浮层）+ 下载两个按钮
                // 预览 URL 追加 &inline=1，后端返回 Content-Disposition: inline
                const previewUrl = url.includes('?') ? url + '&inline=1' : url + '?inline=1';
                fileCardsHtml += `
                <div class="group flex items-center gap-4 p-4 bg-zinc-800/80 rounded-xl border border-white/10">
                    <div class="w-12 h-12 flex-shrink-0 bg-orange-500 rounded-xl flex items-center justify-center shadow-lg">
                        <svg class="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z"></path></svg>
                    </div>
                    <div class="flex-1 min-w-0">
                        <p class="font-bold text-sm text-white mb-1">合同 PDF</p>
                        <p class="text-xs text-gray-400 truncate">${this._escAttr(fname)}</p>
                    </div>
                    <div class="flex gap-2">
                        <button onclick="ContractModule._previewFile('${previewUrl}', '${url}', '${this._escAttr(fname)}')"
                                class="flex-shrink-0 w-10 h-10 flex items-center justify-center bg-orange-500/80 hover:bg-orange-500 rounded-lg transition-all" title="预览PDF">${svgEye}</button>
                        <a href="${url}" target="_blank" download="${this._escAttr(fname)}"
                           class="flex-shrink-0 w-10 h-10 flex items-center justify-center bg-orange-500 hover:bg-orange-600 rounded-lg transition-all no-underline" title="下载PDF">${svgDownload}</a>
                    </div>
                </div>`;
            } else {
                // DOCX：蓝色图标，仅下载（浏览器无法原生预览 Word）
                fileCardsHtml += `
                <a href="${url}" target="_blank" download="${this._escAttr(fname)}"
                   class="group flex items-center gap-4 p-4 bg-zinc-800/80 hover:bg-zinc-700/80 rounded-xl border border-white/10 transition-all no-underline">
                    <div class="w-12 h-12 flex-shrink-0 bg-indigo-500 rounded-xl flex items-center justify-center shadow-lg">
                        <svg class="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"></path></svg>
                    </div>
                    <div class="flex-1 min-w-0">
                        <p class="font-bold text-sm text-white mb-1">合同 Word</p>
                        <p class="text-xs text-gray-400 truncate">${this._escAttr(fname)}</p>
                    </div>
                    <div class="flex-shrink-0 w-10 h-10 flex items-center justify-center bg-indigo-500 rounded-lg">${svgDownload}</div>
                </a>`;
            }
        }

        if (!fileCardsHtml) {
            fileCardsHtml = `<p class="text-sm text-gray-500 text-center py-2">暂无可下载文件</p>`;
        }

        const html = `
        <div class="flex-1 max-w-4xl bg-gradient-to-b from-gray-800/50 to-gray-900/50 rounded-2xl rounded-tl-sm p-6 border border-white/10">
            <!-- 成功图标（居中，对标财审） -->
            <div class="text-center mb-6">
                <div class="w-16 h-16 mx-auto bg-green-500 rounded-full flex items-center justify-center mb-4 shadow-lg shadow-green-500/30">
                    <svg class="w-8 h-8 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="3" d="M5 13l4 4L19 7"></path>
                    </svg>
                </div>
                <h3 class="text-xl font-bold mb-1">🎉 合同已生成！</h3>
                <p class="text-xs text-gray-500">编号：${contract_id || ''}</p>
            </div>

            <!-- 文件下载卡片 -->
            <div class="flex flex-col gap-3 mb-4">
                ${fileCardsHtml}
            </div>

            <!-- 底部按钮行（对标财审） -->
            <div class="grid grid-cols-2 gap-3 mt-4 max-w-sm mx-auto">
                <button onclick="ContractModule._downloadAllContractFiles(${JSON.stringify(files || []).replace(/"/g, '&quot;')})"
                        class="flex items-center justify-center gap-2 px-4 py-3 bg-emerald-600 hover:bg-emerald-500 rounded-xl text-sm font-medium text-white transition-all shadow-lg shadow-emerald-600/20">
                    <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"></path>
                    </svg>
                    📦 下载全部
                </button>
                <button onclick="window.ChatInput?.resetChat?.()"
                        class="flex items-center justify-center px-4 py-3 bg-white/5 hover:bg-white/10 rounded-xl border border-white/10 text-sm text-gray-400 transition-all">
                    + 处理新文件
                </button>
            </div>
        </div>`;

        window.ChatMessages?.addMessageHTML?.(html, 'assistant');
    },

    /**
     * 依次打开所有合同文件下载链接
     * @param {Array} files - [{download_url, filename, type}, ...]
     */
    _downloadAllContractFiles(files) {
        if (!files || !files.length) return;
        files.forEach((f, i) => {
            if (f.download_url) {
                setTimeout(() => window.open(f.download_url, '_blank'), i * 300);
            }
        });
    },

    /**
     * 统一预览入口 — 委托给 ChatResult.openFilePreview (URL模式)
     */
    _previewFile(previewUrl, downloadUrl, filename) {
        if (window.ChatResult?.openFilePreview) {
            window.ChatResult.openFilePreview(null, null, filename, { previewUrl, downloadUrl });
        } else {
            window.open(downloadUrl, '_blank');
        }
    },

    /** 向后兼容旧调用 */
    _previewPdf(previewUrl, filename) {
        const downloadUrl = previewUrl.replace(/[?&]inline=1/, '');
        this._previewFile(previewUrl, downloadUrl, filename);
    },
    _closePdfPreview() { window.ChatResult?.closeFilePreview?.(); },

    // ──────────────────────────────────────────────────────────
    // ⑫ 配置加载（8088 代理到 8095）
    // ──────────────────────────────────────────────────────────

    /**
     * 加载合同类型配置（带缓存）
     * @param {string} [backendUrl] - 8088 后端地址
     * @returns {Promise<Object|null>}
     */
    async _loadTypes(backendUrl) {
        if (this._typesCache) return this._typesCache;
        const base = backendUrl || '';
        console.log('[Contract] 加载类型配置 from', base);
        try {
            const resp = await window.utils.fetchWithAuth(`${base}/api/chat/contract/types`);
            if (!resp.ok) throw new Error(window.utils.friendlyHttpError(resp.status));
            const data = await resp.json();
            if (data.success) {
                this._typesCache = data;
                console.log('[Contract] 类型配置加载成功:',
                    Object.keys(data.contract_types).length, '种');
                return data;
            }
            throw new Error(data.detail || 'success=false');
        } catch (e) {
            console.error('[Contract] 类型配置加载失败:', e);
            return null;
        }
    },

    // ──────────────────────────────────────────────────────────
    // ⑬ 工具函数
    // ──────────────────────────────────────────────────────────

    /**
     * 数字金额 → 中文大写
     * @param {number|string} n
     * @returns {string}
     */
    _amountToChinese(n) {
        if (!n || isNaN(n)) return '';
        n = Math.round(Number(n));
        if (n === 0) return '零元整';
        const digits = '零壹贰叁肆伍陆柒捌玖';
        const units = ['', '拾', '佰', '仟'];
        const bigUnits = ['', '万', '亿'];
        let s = String(n), result = '';
        const groups = [];
        while (s.length > 0) { groups.unshift(s.slice(-4)); s = s.slice(0, -4); }
        for (let gi = 0; gi < groups.length; gi++) {
            const g = groups[gi];
            let gStr = '', zeroFlag = false;
            for (let i = 0; i < g.length; i++) {
                const d = parseInt(g[i]), u = g.length - 1 - i;
                if (d === 0) { zeroFlag = true; continue; }
                if (zeroFlag) { gStr += '零'; zeroFlag = false; }
                gStr += digits[d] + units[u];
            }
            if (gStr) result += gStr + bigUnits[groups.length - 1 - gi];
        }
        return result + '元整';
    },

    /**
     * 日期格式标准化 → YYYY-MM-DD（供 input[type=date]）
     * 支持: 2026年4月15日, 2026/04/15, 2026.04.15, 2026-4-15 等
     * @param {string} raw
     * @returns {string}
     */
    _normalizeDate(raw) {
        if (!raw) return '';
        const s = raw.trim();
        let m;
        m = s.match(/(\d{4})\s*年\s*(\d{1,2})\s*月\s*(\d{1,2})\s*日/);
        if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
        m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
        if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
        m = s.match(/^(\d{4})\/(\d{1,2})\/(\d{1,2})$/);
        if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
        m = s.match(/^(\d{4})\.(\d{1,2})\.(\d{1,2})$/);
        if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
        return s;
    },

    /** HTML attribute 转义 防 XSS */
    _escAttr(s) {
        if (!s) return '';
        return String(s)
            .replace(/&/g, '&amp;')
            .replace(/"/g, '&quot;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;');
    },

    // ──────────────────────────────────────────────────────────
    // 用户事务所管理
    // ──────────────────────────────────────────────────────────

    /**
     * 加载用户所有事务所列表（从后端 /api/audit-config）
     * @param {string} backendUrl
     * @returns {Promise<Array>} 用户事务所列表
     */
    async _loadUserFirms(backendUrl) {
        if (this._userFirmsCache) return this._userFirmsCache;
        try {
            const resp = await window.utils.fetchWithAuth(`${backendUrl || ''}/api/audit-config`);
            if (!resp.ok) return [];
            const data = await resp.json();
            // 合并会计师和税务师事务所，标记 firm_type
            const allFirms = [];
            for (const f of (data.firms || [])) {
                allFirms.push({ ...f, firm_type: 'accounting', is_default: f.is_default || false });
            }
            for (const f of (data.tax_firms || [])) {
                allFirms.push({ ...f, firm_type: 'tax', is_default: f.is_default || false });
            }
            console.log('[Contract] 用户事务所列表:', allFirms.length, '家');
            return allFirms;
        } catch (e) {
            console.warn('[Contract] 加载用户事务所失败:', e);
            return [];
        }
    },

    /**
     * 受托方变更回调 — 当用户切换受托方时，根据 firm_type 过滤可用合同类型
     * @param {HTMLSelectElement} sel - 受托方下拉
     */
    _onFirmChange(sel) {
        const firmName = sel.value;
        const card = sel.closest('.contract-task-card');
        if (!card || !this._userFirmsCache) return;

        const selectedFirm = this._userFirmsCache.find(f => f.name === firmName);
        if (!selectedFirm) return;

        const firmType = selectedFirm.firm_type || 'accounting';
        const config = this._typesCache;
        if (!config) return;

        // 获取当前合同类型
        const comboInput = card.querySelector('.contract-combo-input');
        const currentTypeId = comboInput?.dataset?.typeId;
        const currentType = config.contract_types[currentTypeId];

        // 如果当前合同类型与选中的事务所类型不匹配，提示用户
        if (currentType?.allowed_firm_type && currentType.allowed_firm_type !== firmType) {
            const typeLabel = firmType === 'tax' ? '税务类' : '审计类';
            window.ChatMessages?.addMessage?.(
                `💡 「${firmName}」是${firmType === 'tax' ? '税务师' : '会计师'}事务所，请切换合同类型为${typeLabel}合同。`,
                'assistant'
            );
        }
    },

    // ──────────────────────────────────────────────────────────
    // 事务所银行信息配置
    // ──────────────────────────────────────────────────────────

    /**
     * 检查用户是否已配置事务所银行信息
     * @param {string} backendUrl
     * @returns {Promise<{configured, firm_name, bank_account_name, bank_account_no, bank_name}|null>}
     */
    async _checkFirmBankInfo(backendUrl) {
        try {
            const resp = await window.utils.fetchWithAuth(`${backendUrl || ''}/api/audit-config/firm-bank-info`);
            if (!resp.ok) return null;
            return await resp.json();
        } catch (e) {
            console.warn('[Contract] 检查银行信息失败:', e);
            return null;
        }
    },

    // ──────────────────────────────────────────────────────────
    // ⑩ 受托方内联新增/编辑（合同卡片内直接操作）
    // ──────────────────────────────────────────────────────────

    /**
     * 在合同卡片内新增受托方 — 展开内联编辑器
     * @param {HTMLElement} triggerEl - 触发按钮
     * @param {string} defaultFirmType - 默认事务所类型 (accounting|tax)
     */
    _inlineAddFirm(triggerEl, defaultFirmType) {
        const card = triggerEl.closest('.contract-task-card');
        if (!card) return;
        this._showInlineFirmEditor(card, null, defaultFirmType || 'accounting');
    },

    /**
     * 在合同卡片内编辑当前选中的受托方
     * @param {HTMLElement} triggerEl - 触发按钮
     */
    _inlineEditFirm(triggerEl) {
        const card = triggerEl.closest('.contract-task-card');
        if (!card) return;
        const firmField = card.querySelector('[data-field="firm_name"]');
        if (!firmField) return;
        const firmName = firmField.value;
        if (!firmName) return;
        const firmData = (this._userFirmsCache || []).find(f => f.name === firmName);
        if (!firmData) {
            window.ChatMessages?.addMessage?.(`⚠️ 未找到「${firmName}」的信息`, 'assistant');
            return;
        }
        this._showInlineFirmEditor(card, firmData, firmData.firm_type || 'accounting');
    },

    /**
     * 在合同卡片上方显示内联事务所编辑器
     * @param {HTMLElement} contractCard - 合同任务卡片 DOM
     * @param {Object|null} editFirm - 编辑模式传入已有事务所数据，null 为新增
     * @param {string} defaultFirmType - 默认类型
     */
    _showInlineFirmEditor(contractCard, editFirm, defaultFirmType) {
        // 如果已存在编辑器，先移除
        const existing = contractCard.parentElement?.querySelector('.firm-inline-editor');
        if (existing) existing.remove();

        const isEdit = !!editFirm;
        const editorId = 'firm-inline-' + Date.now();
        const inputCls = 'w-full text-sm text-white bg-white/10 border border-white/20 rounded-lg px-3 py-2 focus:outline-none focus:border-amber-500 transition-all';

        // 取值辅助（兼容 snake_case 和 camelCase）
        const v = (key) => {
            if (!editFirm) return '';
            return this._escAttr(editFirm[key] || editFirm[key.replace(/_([a-z])/g, (_, c) => c.toUpperCase())] || '');
        };

        const typeOptions = `
            <option value="accounting" ${defaultFirmType !== 'tax' ? 'selected' : ''}>📋 会计师事务所</option>
            <option value="tax" ${defaultFirmType === 'tax' ? 'selected' : ''}>💰 税务师事务所</option>`;

        const editorHtml = `
        <div id="${editorId}" class="firm-inline-editor space-y-2 p-4 rounded-xl border border-amber-500/30 bg-gradient-to-br from-amber-500/8 to-orange-500/4 mb-3" style="max-width:min(520px,90vw)">
            <div class="flex items-center justify-between pb-2 border-b border-amber-500/15">
                <span class="text-sm font-medium text-amber-300">${isEdit ? '✏️ 编辑受托方' : '➕ 新增受托方'}</span>
                <button type="button" onclick="this.closest('.firm-inline-editor').remove()" class="text-xs text-gray-500 hover:text-gray-300">✕ 关闭</button>
            </div>
            <div class="grid grid-cols-[80px_1fr] gap-x-2 gap-y-1.5 items-center">
                <label class="text-xs text-gray-500 text-right">类型 *</label>
                <select data-bank-field="firm_type" class="${inputCls}" style="appearance:auto; font-size:12px; padding:5px 8px;">${typeOptions}</select>

                <label class="text-xs text-gray-500 text-right">全称 *</label>
                <input type="text" data-bank-field="firm_name" value="${v('name')}" class="${inputCls}" style="font-size:12px; padding:5px 8px;" placeholder="事务所全称" />

                <label class="text-xs text-gray-500 text-right">英文名</label>
                <input type="text" data-bank-field="english_name" value="${v('english_name')}" class="${inputCls}" style="font-size:12px; padding:5px 8px;" placeholder="选填" />

                <label class="text-xs text-gray-500 text-right">地址</label>
                <input type="text" data-bank-field="address" value="${v('address')}" class="${inputCls}" style="font-size:12px; padding:5px 8px;" placeholder="选填" />

                <label class="text-xs text-gray-500 text-right">电话</label>
                <input type="tel" data-bank-field="phone" value="${v('phone')}" class="${inputCls}" style="font-size:12px; padding:5px 8px;" placeholder="选填" />
            </div>
            <div style="border-top:1px solid rgba(245,158,11,0.12); margin:4px 0;"></div>
            <div class="text-xs text-amber-400/60 pl-[92px]">💳 收款账户</div>
            <div class="grid grid-cols-[80px_1fr] gap-x-2 gap-y-1.5 items-center">
                <label class="text-xs text-gray-500 text-right">开户名</label>
                <input type="text" data-bank-field="bank_account_name" value="${v('bank_account_name')}" class="${inputCls}" style="font-size:12px; padding:5px 8px;" placeholder="通常与全称一致" />

                <label class="text-xs text-gray-500 text-right">银行账号</label>
                <input type="text" data-bank-field="bank_account_no" value="${v('bank_account_no')}" class="${inputCls}" style="font-size:12px; padding:5px 8px;" placeholder="对公账户号" />

                <label class="text-xs text-gray-500 text-right">开户行</label>
                <input type="text" data-bank-field="bank_name" value="${v('bank_name')}" class="${inputCls}" style="font-size:12px; padding:5px 8px;" placeholder="XX银行XX支行" />
            </div>
            <button type="button" onclick="ContractModule._saveInlineFirm(this)"
                class="w-full mt-1 px-3 py-2 bg-gradient-to-r from-amber-600 to-orange-600 rounded-lg text-white font-medium text-sm hover:opacity-90 transition-all flex items-center justify-center gap-1.5"
                style="border:none;cursor:pointer">
                <span>💾</span><span>${isEdit ? '保存修改' : '保存新事务所'}</span>
            </button>
        </div>`;

        // 插入到合同卡片前面（同一消息容器内）
        contractCard.insertAdjacentHTML('beforebegin', editorHtml);

        // 自动聚焦 + 事务所名→开户名联动
        setTimeout(() => {
            const editor = document.getElementById(editorId);
            if (!editor) return;
            const nameInput = editor.querySelector('[data-bank-field="firm_name"]');
            if (!isEdit) nameInput?.focus();
            const bankAccNameInput = editor.querySelector('[data-bank-field="bank_account_name"]');
            if (nameInput && bankAccNameInput) {
                nameInput.addEventListener('blur', () => {
                    if (!bankAccNameInput.value && nameInput.value) bankAccNameInput.value = nameInput.value;
                });
            }
        }, 50);
    },

    /**
     * 保存内联编辑器的事务所 → 后端 + localStorage → 刷新合同卡片下拉
     * @param {HTMLButtonElement} btn
     */
    async _saveInlineFirm(btn) {
        const editor = btn.closest('.firm-inline-editor');
        if (!editor) return;

        const fields = {};
        editor.querySelectorAll('[data-bank-field]').forEach(el => {
            fields[el.dataset.bankField] = el.value?.trim() || '';
        });

        if (!fields.firm_name) {
            const el = editor.querySelector('[data-bank-field="firm_name"]');
            el?.classList.add('border-red-500');
            el?.focus();
            setTimeout(() => el?.classList.remove('border-red-500'), 3000);
            return;
        }

        btn.disabled = true;
        btn.innerHTML = '<span>⏳</span><span>保存中...</span>';
        btn.style.opacity = '0.6';

        const backendUrl = window.ChatInput?.backendUrl || '';
        try {
            const resp = await window.utils.fetchWithAuth(`${backendUrl}/api/audit-config/firm-bank-info`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(fields),
            });
            if (!resp.ok) throw new Error(window.utils.friendlyHttpError(resp.status));
            const result = await resp.json();
            if (!result.success) throw new Error(result.message || '保存失败');

            // 同步 localStorage
            this._syncFirmToLocalStorage(fields);

            // 清除缓存 → 重新加载
            this._userFirmsCache = null;
            const userFirms = await this._loadUserFirms(backendUrl);
            this._userFirmsCache = userFirms;

            // 找到相邻的合同卡片并刷新受托方下拉
            const contractCard = editor.nextElementSibling?.classList?.contains('contract-task-card')
                ? editor.nextElementSibling
                : editor.parentElement?.querySelector('.contract-task-card');
            if (contractCard) {
                const comboInput = contractCard.querySelector('.contract-combo-input');
                const typeId = comboInput?.dataset?.typeId || 'financial_audit';
                const config = this._typesCache;
                const typeConfig = config?.contract_types?.[typeId];
                if (typeConfig) {
                    const fieldsArea = contractCard.querySelector('.contract-fields-area');
                    if (fieldsArea) {
                        fieldsArea.innerHTML = this._renderFields(typeConfig, this._userFirmsCache || [], { firm_name: fields.firm_name });
                        this._bindAmountHint(contractCard);
                    }
                }
            }

            // 移除编辑器
            editor.remove();
            console.log('[Contract] 内联保存事务所成功:', fields.firm_name);

        } catch (e) {
            console.error('[Contract] 内联保存事务所失败:', e);
            window.ChatMessages?.addMessage?.(`⚠️ 保存失败：${e.message}`, 'assistant');
            btn.disabled = false;
            btn.innerHTML = '<span>💾</span><span>保存</span>';
            btn.style.opacity = '1';
        }
    },

    /**
     * 显示事务所银行信息配置卡片（首次使用合同功能时）
     * @param {Object|null} pendingPrefill - 待处理的合同预填数据（配置完成后继续）
     */
    _showFirmSetupCard(pendingPrefill) {
        const cardId = 'firm-setup-' + Date.now();
        const prefillJson = pendingPrefill ? this._escAttr(JSON.stringify(pendingPrefill)) : '';

        const inputCls = 'w-full text-sm text-white bg-white/10 border border-white/20 rounded-lg px-3 py-2 focus:outline-none focus:border-amber-500 transition-all';

        const html = `
        <div id="${cardId}" class="firm-setup-card space-y-3 p-5 rounded-2xl border border-amber-500/30 bg-gradient-to-br from-amber-500/10 to-orange-500/5" style="width:520px;max-width:min(520px,90vw)">
            <div class="flex items-center justify-between pb-3 border-b border-amber-500/20">
                <div class="flex items-center gap-2">
                    <span class="text-xl">🏢</span>
                    <span class="font-semibold text-lg">配置受托方信息</span>
                </div>
                <span class="firm-setup-badge px-2.5 py-0.5 rounded-full text-xs font-medium bg-amber-500/20 text-amber-300 border border-amber-500/30 oc-badge-amber">首次设置</span>
            </div>

            <p class="text-sm text-gray-400">合同生成需要受托方信息，请填写后直接保存，会自动同步到个人设置：</p>

            <div class="space-y-2">
                <!-- 事务所类型 -->
                <div class="grid grid-cols-[100px_1fr] gap-x-3 items-center py-1">
                    <label class="text-sm text-gray-500 text-right">事务所类型 <span class="text-red-400">*</span></label>
                    <select data-bank-field="firm_type" class="${inputCls}" style="appearance:auto">
                        <option value="accounting">📋 会计师事务所（财审/高新/研发专审）</option>
                        <option value="tax">💰 税务师事务所（企业所得税汇算清缴鉴证）</option>
                    </select>
                </div>
                <!-- 事务所全称 -->
                <div class="grid grid-cols-[100px_1fr] gap-x-3 items-center py-1">
                    <label class="text-sm text-gray-500 text-right">事务所全称 <span class="text-red-400">*</span></label>
                    <input type="text" data-bank-field="firm_name" class="${inputCls}" placeholder="如：XX会计师事务所(普通合伙)" />
                </div>
                <!-- 英文名（选填） -->
                <div class="grid grid-cols-[100px_1fr] gap-x-3 items-center py-1">
                    <label class="text-sm text-gray-500 text-right">英文名</label>
                    <input type="text" data-bank-field="english_name" class="${inputCls}" placeholder="选填，用于审计报告封面" />
                </div>
                <!-- 地址 + 电话 -->
                <div class="grid grid-cols-[100px_1fr_1fr] gap-x-3 items-center py-1">
                    <label class="text-sm text-gray-500 text-right">地址/电话</label>
                    <input type="text" data-bank-field="address" class="${inputCls}" placeholder="事务所地址（选填）" />
                    <input type="tel" data-bank-field="phone" class="${inputCls}" placeholder="联系电话（选填）" />
                </div>

                <!-- 分隔线 -->
                <div style="border-top:1px solid rgba(245,158,11,0.15); margin:6px 0;"></div>
                <div class="text-xs text-amber-400/70 pl-[112px]">💳 收款账户（合同中显示的银行信息）</div>

                <!-- 开户名 -->
                <div class="grid grid-cols-[100px_1fr] gap-x-3 items-center py-1">
                    <label class="text-sm text-gray-500 text-right">开户名</label>
                    <input type="text" data-bank-field="bank_account_name" class="${inputCls}" placeholder="通常与事务所全称一致（选填）" />
                </div>
                <!-- 银行账号 -->
                <div class="grid grid-cols-[100px_1fr] gap-x-3 items-center py-1">
                    <label class="text-sm text-gray-500 text-right">银行账号</label>
                    <input type="text" data-bank-field="bank_account_no" class="${inputCls}" placeholder="对公账户号（选填）" />
                </div>
                <!-- 开户行 -->
                <div class="grid grid-cols-[100px_1fr] gap-x-3 items-center py-1">
                    <label class="text-sm text-gray-500 text-right">开户行</label>
                    <input type="text" data-bank-field="bank_name" class="${inputCls}" placeholder="如：XX银行XX支行（选填）" />
                </div>
            </div>

            <div class="pt-2">
                <button onclick="ContractModule._saveFirmBankInfo(this)"
                    data-pending-prefill="${prefillJson}"
                    class="w-full px-4 py-3 bg-gradient-to-r from-amber-600 to-orange-600 rounded-xl text-white font-semibold text-sm hover:opacity-90 transition-all flex items-center justify-center gap-2 shadow-lg shadow-amber-500/20"
                    style="border:none;cursor:pointer">
                    <span>💾</span><span>保存并继续生成合同</span>
                </button>
            </div>
            <p class="text-xs text-gray-600 text-center">保存后自动同步到个人设置，可在 <a href="/settings/main.html#audit" target="_blank" class="text-indigo-400 hover:text-indigo-300">设置页</a> 管理多家事务所</p>
        </div>`;

        window.ChatMessages?.addMessageHTML?.(html, 'assistant');

        // 自动填充：事务所全称 → 开户名联动
        setTimeout(() => {
            const card = document.getElementById(cardId);
            if (!card) return;
            const firmInput = card.querySelector('[data-bank-field="firm_name"]');
            const bankNameInput = card.querySelector('[data-bank-field="bank_account_name"]');
            if (firmInput && bankNameInput) {
                firmInput.addEventListener('blur', () => {
                    if (!bankNameInput.value && firmInput.value) {
                        bankNameInput.value = firmInput.value;
                    }
                });
            }
        }, 100);
    },

    /**
     * 保存事务所信息 → 后端 + localStorage 同步 → 继续显示合同任务卡片
     * @param {HTMLButtonElement} btn
     */
    async _saveFirmBankInfo(btn) {
        const card = btn.closest('.firm-setup-card');
        if (!card) return;

        const fields = {};
        card.querySelectorAll('[data-bank-field]').forEach(el => {
            fields[el.dataset.bankField] = el.value?.trim() || '';
        });

        // 仅事务所类型和全称必填，其余选填
        const required = [
            { key: 'firm_type', label: '事务所类型' },
            { key: 'firm_name', label: '事务所全称' },
        ];
        for (const r of required) {
            if (!fields[r.key]) {
                window.ChatMessages?.addMessage?.(`⚠️ 请填写「${r.label}」`, 'assistant');
                const el = card.querySelector(`[data-bank-field="${r.key}"]`);
                if (el) {
                    el.classList.add('border-red-500');
                    el.focus();
                    setTimeout(() => el.classList.remove('border-red-500'), 3000);
                }
                return;
            }
        }

        btn.disabled = true;
        btn.innerHTML = '<span>⏳</span><span>保存中...</span>';
        btn.style.opacity = '0.6';

        const backendUrl = window.ChatInput?.backendUrl || '';
        try {
            // ① 保存到后端
            const resp = await window.utils.fetchWithAuth(`${backendUrl}/api/audit-config/firm-bank-info`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(fields),
            });

            if (!resp.ok) throw new Error(window.utils.friendlyHttpError(resp.status));
            const result = await resp.json();
            if (!result.success) throw new Error(result.message || '保存失败');

            // ② 同步写入 localStorage（让设置页也能立即看到）
            this._syncFirmToLocalStorage(fields);

            // ③ 更新卡片状态
            const badge = card.querySelector('.firm-setup-badge');
            if (badge) {
                badge.textContent = '✅ 已保存';
                badge.className = 'firm-setup-badge px-2.5 py-0.5 rounded-full text-xs font-medium bg-green-500/20 text-green-300 border border-green-500/30 oc-badge-green';
            }
            btn.innerHTML = '<span>✅</span><span>已保存</span>';
            btn.style.background = 'rgba(34,197,94,0.2)';

            // 清除缓存，下次 showTaskCard 重新加载
            this._userFirmsCache = null;
            this._firmBankCache = null;

            window.ChatMessages?.addMessage?.('✅ 受托方信息已保存（已同步到个人设置），正在加载合同表单...', 'assistant');

            // 恢复合同任务卡片
            const pendingPrefill = btn.dataset.pendingPrefill;
            let prefill = null;
            if (pendingPrefill) {
                try { prefill = JSON.parse(pendingPrefill); } catch { }
            }
            setTimeout(() => this.showTaskCard(prefill), 500);

        } catch (e) {
            console.error('[Contract] 保存事务所信息失败:', e);
            window.ChatMessages?.addMessage?.(`⚠️ 保存失败：${e.message}`, 'assistant');
            btn.disabled = false;
            btn.innerHTML = '<span>💾</span><span>保存并继续生成合同</span>';
            btn.style.opacity = '1';
        }
    },

    /**
     * 将聊天卡片保存的事务所信息同步写入 localStorage，确保设置页能立即看到
     * @param {Object} fields - { firm_type, firm_name, english_name, address, phone, bank_account_name, bank_account_no, bank_name }
     */
    _syncFirmToLocalStorage(fields) {
        const STORAGE_KEY = 'opencpai_user_settings';
        let settings = {};
        try {
            const saved = localStorage.getItem(STORAGE_KEY);
            if (saved) settings = JSON.parse(saved);
        } catch { }

        const isTax = fields.firm_type === 'tax';
        const listKey = isTax ? 'taxFirms' : 'firms';
        let firmList = settings[listKey] || [];

        const newFirm = {
            id: (isTax ? 'taxfirm_' : 'firm_') + Date.now(),
            name: fields.firm_name,
            englishName: fields.english_name || '',
            address: fields.address || '',
            phone: fields.phone || '',
            bankAccountName: fields.bank_account_name || '',
            bankAccountNo: fields.bank_account_no || '',
            bankName: fields.bank_name || '',
            isDefault: firmList.length === 0,  // 第一家自动设为默认
        };

        // 有同名就更新，否则新增
        const existIdx = firmList.findIndex(f => f.name === newFirm.name);
        if (existIdx >= 0) {
            firmList[existIdx] = { ...firmList[existIdx], ...newFirm, id: firmList[existIdx].id, isDefault: firmList[existIdx].isDefault };
        } else {
            firmList.push(newFirm);
        }

        settings[listKey] = firmList;

        // 更新顶层默认名
        const defaultFirm = firmList.find(f => f.isDefault) || firmList[0];
        if (defaultFirm) {
            const nameKey = isTax ? 'taxFirmName' : 'firmName';
            settings[nameKey] = defaultFirm.name;
        }

        localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
        console.log('[Contract] 事务所信息已同步到 localStorage:', newFirm.name, isTax ? '(税务)' : '(审计)');
    },
};

// ──────────────────────────────────────────────────────────────
// ② 暴露全局（HTML onclick 使用）
// ──────────────────────────────────────────────────────────────
window.ContractModule = ContractModule;

// 向后兼容：保留 ChatInput.xxx 代理（chat-input.js 中旧绑定）
// 若 ChatInput 已加载，挂载代理；否则等待 DOMContentLoaded
function _mountCompatShims() {
    if (!window.ChatInput) return;
    // 用 ContractModule 覆盖 ChatInput 上的合同方法
    window.ChatInput.showContractTaskCard = (prefill) => ContractModule.showTaskCard(prefill);
    window.ChatInput._onContractTypeChange = (sel) => ContractModule._onTypeChange(sel);
    window.ChatInput.submitContractTask = (btn) => ContractModule.submitTask(btn);
    window.ChatInput.doContractGenerate = (btn) => ContractModule.doGenerate(btn);
    window.ChatInput._showContractResultCard = (meta) => ContractModule._showResultCard(meta);
    console.log('[Contract] 兼容性代理挂载完成');
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', _mountCompatShims);
} else {
    // 等 ChatInput 加载完再挂（它可能在本文件之后加载）
    setTimeout(_mountCompatShims, 0);
}
