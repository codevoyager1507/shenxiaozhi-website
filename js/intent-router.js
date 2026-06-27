/**
 * OpenCPAi 意图路由模块
 * intent-router.js
 * ================================
 * 纯逻辑模块：自然语言 → 任务模式 的正则匹配 + 路由执行
 * 
 * 职责：
 *   1. detectTaskIntent(msg) — 正则匹配用户指令，返回目标模式
 *   2. routeToModule(mode, state) — 路由到对应模块/流水线
 *   3. hasFilesForMode(mode, state) — 检查当前文件是否满足模式前提
 * 
 * 依赖：
 *   - window.ChatInput.setServiceMode()
 *   - window.ChatInput._buildClassifiedFiles()
 *   - window.ChatResult.showFileCardsUI()
 *   - window.ChatMessages.addMessage()
 * ================================
 */

const IntentRouter = {
    // ========== 任务路由正则表 ==========
    // 每条规则: { re: RegExp, mode: string, label: string }
    // 优先级按数组顺序，第一个匹配即返回
    TASK_ROUTE_PATTERNS: [
        // 合同（已由 ContractModule 拦截，这里做兜底）
        { re: /(?:生成|做|出|帮我).{0,4}合同/, mode: 'contract', label: '合同生成' },
        // 预审 — 放在财审前面（"帮我预审" 优先于 "帮我审"）
        { re: /(?:预审|快速检查|帮我检查|预审检查)/, mode: 'preaudit', label: '预审检查' },        // 财税联审 — 放在财审/税审前面（“财审+税审” 优先于单独“财审”）
        { re: /(?:财税联审|财审.{0,2}税审|税审.{0,2}财审)/, mode: 'audit_and_tax', label: '财税联审' },        // 财审
        { re: /(?:生成|做|出|帮我).{0,6}(?:财审|审计底稿|审计工作底稿|财务审计)/, mode: 'audit', label: '财审底稿' },
        // 税审
        { re: /(?:生成|做|出|帮我).{0,6}(?:税审|汇算清缴|所得税鉴证|所得税底稿)/, mode: 'tax', label: '税审底稿' },
        // 研发（需要明确动作词或专有词，避免"研发"两字泛触发）
        { re: /(?:生成|做|出|帮我).{0,6}(?:研发台账|研发辅助账|研发工时台账|加计扣除底稿|研发费底稿)/, mode: 'rd', label: '研发加计扣除' },
        // 汇率查询（单日 / 批量，触发汇率卡片）
        { re: /(?:查|查询|帮我查).{0,25}(?:汇率|中间价|港汇|港币汇率)|(?:汇率|中间价).{0,6}(?:查|查询|查一下|看看|是多少|多少钱)|(?:港币|美元|欧元|日元|新加坡元).{0,10}(?:汇率|兑人民币|中间价)|汇率中间价/, mode: 'fx_rate', label: '汇率查询' },
        // 排版
        { re: /(?:排版|转换报告|格式化报告|报告排版|导出PDF)/, mode: 'report_layout', label: '报告排版' },
        // 解析报告
        { re: /(?:解析|提取).{0,4}(?:报告|审计报告|PDF|三表)/, mode: 'report_parse', label: '解析报告' },
        // 复核
        { re: /(?:复核|检查报告|审查报告|复核报告)/, mode: 'report_review', label: '报告复核' },
        // 明细账转余额表
        { re: /(?:明细账|三栏式).{0,6}(?:转|生成|转换).{0,6}(?:余额表|科目余额|TB)/, mode: 'ledger_to_tb', label: '明细账转余额表' },
        // 清洗
        { re: /(?:清洗|标准化|规范化).{0,6}(?:数据|余额表|账套|科目|序时账)/, mode: 'clean', label: '数据清洗' },
        // 现金流
        { re: /(?:编制|生成|做|出|帮我).{0,6}(?:现金流|现金流量表|CF)/, mode: 'cashflow', label: '编制现金流' },
        // 合并
        { re: /(?:合并报表|合并审计|合并底稿|合并财审|总分合并)/, mode: 'consolidation', label: '总分合并财审' },
        // 单独的 "帮我审" 作为财审兜底（放最后，避免误匹配）
        { re: /(?:帮我审|做审计|出底稿|生成底稿)/, mode: 'audit', label: '财审底稿' },
    ],

    // ========== 各模式所需的最低文件条件 ==========
    MODE_FILE_REQUIREMENTS: {
        audit: { required: ['balance'], hint: '请先上传 科目余额表（必填）' },
        audit_and_tax: { required: ['balance'], hint: '请先上传 科目余额表（必填）' },
        tax: { required: ['balance'], hint: '请先上传 科目余额表（必填）' },
        preaudit: { required: ['balance'], hint: '请先上传 科目余额表（必填）' },
        rd: { required: [], hint: '请先上传 资料清单、个税表、社保表等文件' },
        fx_rate: { required: [], hint: '' },
        report_layout: { required: [], hint: '请先上传 财审报告 xlsx 文件' },
        report_review: { required: [], hint: '请先上传 审计报告 PDF 文件' },
        report_parse: { required: [], hint: '请先上传 审计报告 PDF 文件' },
        clean: { required: [], hint: '请先上传需要清洗的文件' },
        cashflow: { required: [], hint: '请上传预审检查报告明细文件' },
        consolidation: { required: [], hint: '请先上传各主体财务资料 ZIP 包' },
        contract: { required: [], hint: '' },
        ledger_to_tb: { required: [], hint: '请先上传 三栏式明细账文件' },
    },

    /**
     * 检测用户消息中的任务意图
     * @param {string} message - 用户输入文本
     * @returns {{ mode: string, label: string } | null} - 匹配到的模式，或 null
     */
    detectTaskIntent(message) {
        if (!message || typeof message !== 'string') return null;
        const msg = message.trim();
        if (msg.length < 2 || msg.length > 200) return null;

        // 能力咨询问句保护：长句结尾含「吗/嘛」且包含能力询问词
        // 例：「SAP导出的余额表只有期初期末...可以生成审计底稿吗？」
        // → 这是在询问产品能不能做，而不是发出任务指令，交给后端 product_consult 处理
        if (
            msg.length > 15
            && /(?:吗|嘛)[？?]?\s*$/.test(msg)
            && /可以|能不能|能否|支持不支持|支持吗|行不行|是否/.test(msg)
        ) {
            console.log(`[IntentRouter] 能力咨询问句，跳过任务路由: "${msg}"`);
            return null;
        }

        // AI 问答问句保护：当输入是问句形式（结尾带?/？或包含怎么/如何/是什么/为什么/哪些/什么意思...），
        // 且开头不含明确的任务祈使（生成/做/出/帮我/给我...），交后端 AI 问答处理，不进入任务路由。
        // 例：「研发费用加计扣除最新政策怎么用？哪些费用可以加计？」→ 走 AI 问答，不弹上传卡。
        const __isQnaShape = (
            /[？?]\s*$/.test(msg)
            || /(?:怎么用|怎么算|怎么写|怎么办|怎么做|怎么样|怎么解释|是什么|什么意思|啥意思|是不是|对不对|有没有|哪些|为什么|为啥|如何(?:用|算|写|做|计算|认定|核算|分配|理解|区分|判断))/.test(msg)
        );
        const __hasImperative = /^(?:生成|做|出|帮我|请生成|请帮|请做|给我|来个|来一)/.test(msg);
        if (__isQnaShape && !__hasImperative) {
            console.log(`[IntentRouter] AI 问答问句，跳过任务路由: "${msg}"`);
            return null;
        }

        for (const pattern of this.TASK_ROUTE_PATTERNS) {
            if (pattern.re.test(msg)) {
                console.log(`[IntentRouter] 正则命中: "${msg}" → ${pattern.mode} (${pattern.label})`);
                return { mode: pattern.mode, label: pattern.label };
            }
        }

        console.log(`[IntentRouter] 正则未命中: "${msg}"`);
        return null;
    },

    /**
     * 检查当前已上传文件是否满足指定模式的前提条件
     * @param {string} mode - 目标模式
     * @param {object} classifiedFiles - 分类后的文件对象
     * @returns {{ satisfied: boolean, hint: string }}
     */
    checkFileRequirements(mode, classifiedFiles) {
        const req = this.MODE_FILE_REQUIREMENTS[mode];
        if (!req) {
            console.warn(`[IntentRouter] 未知模式: ${mode}`);
            return { satisfied: true, hint: '' };
        }

        // 无硬性要求的模式直接通过
        if (!req.required || req.required.length === 0) {
            return { satisfied: true, hint: '' };
        }

        // 检查必填文件
        for (const key of req.required) {
            const val = classifiedFiles?.[key];
            if (!val || (Array.isArray(val) && val.length === 0)) {
                console.log(`[IntentRouter] 文件条件不满足: ${mode} 需要 ${key}`);
                return { satisfied: false, hint: req.hint };
            }
        }

        return { satisfied: true, hint: '' };
    },

    /**
     * 路由到目标模块：设置模式 + 弹确认卡 或 提示上传
     * @param {string} mode - 目标模式
     * @param {object} [options] - 可选参数
     * @param {string} [options.userMessage] - 触发路由的用户消息（用于日志）
     * @param {number} [options.thinkingDuration] - 思考耗时（秒）
     * @returns {boolean} - 是否成功路由
     */
    routeToModule(mode, options = {}) {
        const { userMessage = '', thinkingDuration = 0 } = options;
        console.log(`[IntentRouter] 路由执行: mode=${mode}, userMsg="${userMessage.substring(0, 30)}"`);

        // 特殊模块：合同 → 走 ContractModule
        if (mode === 'contract') {
            if (window.ContractModule?.showTaskCard) {
                window.ContractModule.showTaskCard(null);
                console.log('[IntentRouter] → ContractModule.showTaskCard()');
                return true;
            }
            console.warn('[IntentRouter] ContractModule 未加载');
            return false;
        }

        // 特殊模块：解析报告 → 走 ReportParseModule
        if (mode === 'report_parse') {
            if (window.ReportParseModule?.showTaskCard) {
                window.ChatInput?.showChatMode?.();
                window.ReportParseModule.showTaskCard();
                console.log('[IntentRouter] → ReportParseModule.showTaskCard()');
                return true;
            }
            console.warn('[IntentRouter] ReportParseModule 未加载');
            return false;
        }

        // 特殊模块：复核 → 走 ReportReviewModule
        if (mode === 'report_review') {
            if (window.ReportReviewModule?.showTaskCard) {
                window.ChatInput?.showChatMode?.();
                window.ReportReviewModule.showTaskCard();
                console.log('[IntentRouter] → ReportReviewModule.showTaskCard()');
                return true;
            }
            console.warn('[IntentRouter] ReportReviewModule 未加载');
            return false;
        }

        // 特殊模块：合并 → 走 CardPipeline conso-audit
        if (mode === 'consolidation') {
            if (window.CardPipeline?.start) {
                window.ChatInput?.showChatMode?.();
                CardPipeline.start('conso-audit');
                console.log('[IntentRouter] → CardPipeline.start(conso-audit)');
                return true;
            }
            console.warn('[IntentRouter] CardPipeline 未加载');
            return false;
        }

        // 特殊模块：明细账转余额表 → 走 LedgerToTBModule
        if (mode === 'ledger_to_tb') {
            if (window.LedgerToTBModule?.showTaskCard) {
                window.ChatInput?.showChatMode?.();
                window.LedgerToTBModule.showTaskCard();
                console.log('[IntentRouter] → LedgerToTBModule.showTaskCard()');
                return true;
            }
            console.warn('[IntentRouter] LedgerToTBModule 未加载');
            return false;
        }

        // 特殊模块：现金流量表 → 走 CashflowGenerateModule
        if (mode === 'cashflow') {
            if (window.CashflowGenerateModule?.showTaskCard) {
                window.CashflowGenerateModule.showTaskCard();
                console.log('[IntentRouter] → CashflowGenerateModule.showTaskCard()');
                return true;
            }
            console.warn('[IntentRouter] CashflowGenerateModule 未加载');
            return false;
        }

        // 特殊模块：汇率查询 → 走 ToolsPanel._launchFxRate（提取消息中的日期/货币）
        if (mode === 'fx_rate') {
            if (window.ToolsPanel?._launchFxRate) {
                // 尝试从 userMessage 提取日期和货币偏好
                const opts = {};
                const dateMatch = userMessage.match(/(\d{4})[-年](\d{1,2})[-月](\d{1,2})|(\d{8})/);
                if (dateMatch) {
                    if (dateMatch[4]) {
                        // 8位纯数字: 20260515
                        const s = dateMatch[4];
                        opts.date = `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}`;
                    } else {
                        // 年月日格式，补零
                        opts.date = `${dateMatch[1]}-${dateMatch[2].padStart(2, '0')}-${dateMatch[3].padStart(2, '0')}`;
                    }
                }
                const currMap = { '港币': 'HKD', '港汇': 'HKD', '美元': 'USD', '欧元': 'EUR', '日元': 'JPY', '新加坡元': 'SGD', '越南盾': 'VND', '越南币': 'VND' };
                for (const [k, v] of Object.entries(currMap)) {
                    if (userMessage.includes(k)) { opts.currency = v; break; }
                }
                // 有日期则自动执行快速查询
                if (opts.date) opts.autoRun = 'quick';
                window.ChatInput?.showChatMode?.();
                window.ToolsPanel._launchFxRate(opts);
                console.log('[IntentRouter] → ToolsPanel._launchFxRate()', opts);
                return true;
            }
            console.warn('[IntentRouter] ToolsPanel._launchFxRate 未加载');
            return false;
        }

        // ⭐ 通用任务上传卡片 (TaskUploadCard) — 财审/税审/预审 统一走这个工厂
        // 行为：未上传文件 → 弹完整功能卡片（含资料清单+拖拽区+启动按钮）
        //       已上传文件 → 跳过卡片，直接走文件确认流程
        const state = window.ChatState?.state || window.ChatPage?.state || {};
        const hasFiles = state.uploadedFiles?.length > 0;
        if (!hasFiles && window.TaskUploadCard?.TASK_CONFIGS?.[mode]) {
            window.ChatInput?.showChatMode?.();
            window.TaskUploadCard.show(mode);
            console.log(`[IntentRouter] → TaskUploadCard.show(${mode})`);
            return true;
        }

        // 通用流水线模式：切换 serviceMode
        if (window.ChatInput?.setServiceMode) {
            window.ChatInput.setServiceMode(mode);
        }

        // 检查是否有已上传文件
        if (hasFiles) {
            // 有文件 → 构建分类 → 弹确认卡
            const classifiedFiles = window.ChatInput?._buildClassifiedFiles?.(state.uploadedFiles) || {};
            const fileCheck = this.checkFileRequirements(mode, classifiedFiles);

            if (fileCheck.satisfied) {
                const showFn = window.ChatResult?.showFileCardsUI?.bind?.(window.ChatResult)
                    || window.ChatPage?.showFileCardsUI?.bind?.(window.ChatPage);
                if (showFn) {
                    showFn(classifiedFiles, { pipelineType: mode });
                    console.log(`[IntentRouter] → showFileCardsUI(pipelineType=${mode})`);
                    return true;
                }
            } else {
                // 文件不满足条件
                window.ChatMessages?.addMessage?.(
                    `⚠️ ${fileCheck.hint}\n\n当前文件不满足「${this.MODE_FILE_REQUIREMENTS[mode]?.hint || mode}」的要求。`,
                    'assistant',
                    thinkingDuration ? { thinkingDuration } : undefined
                );
                return true;
            }
        } else {
            // 无文件 → 提示上传
            if (window.ChatInput?._startUploadFlowForMode) {
                window.ChatInput._startUploadFlowForMode(mode, userMessage);
                console.log(`[IntentRouter] → _startUploadFlowForMode(${mode})`);
                return true;
            }
        }

        return false;
    },
};

// 全局挂载
window.IntentRouter = IntentRouter;
