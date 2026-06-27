/**
 * OpenCPAi Chat 输入模块
 * chat-input.js
 * ================================
 * 处理用户输入、附件上传、发送消息等功能
 * ================================
 */

const ChatInput = {
    // ========== DOM 元素 ==========
    $input: null,
    $sendBtn: null,
    $attachBtn: null,
    $attachDropdown: null,
    $fileInput: null,
    $uploadedFiles: null,

    // ========== 状态 ==========
    currentFileType: 'any',

    // ========== 文件暂存区 (委托 FileStaging 模块) ==========
    get _stagingFiles() { return window.FileStaging?._files || []; },
    set _stagingFiles(v) { if (window.FileStaging) window.FileStaging._files = v; },
    get _stagingActive() { return window.FileStaging?._active || false; },
    set _stagingActive(v) { if (window.FileStaging) window.FileStaging._active = v; },

    // ========== 配置 ==========
    get backendUrl() {
        return window.CONFIG?.backendUrl || '';
    },

    // hightech_precheck 功能暂停开发，从展示顺序中移除 (2026-06-10)
    _rdScenarioOrder: ['high_tech_ledger', 'auxiliary_accounts', 'hourly_ledger', 'hourly_full_suite', 'rd_tax_cert', 'rd_special_audit', 'hightech_audit'],

    _rdScenarioIcons: {
        high_tech_ledger: '🏷️',
        auxiliary_accounts: '📚',
        hourly_ledger: '⏱️',
        hourly_full_suite: '🧾',
        rd_tax_cert: '📝',
        rd_special_audit: '🔬',
        hightech_audit: '🏆',
        hightech_precheck: '🔎',
    },

    _rdScenarioThemes: {
        high_tech_ledger: {
            idleBg: 'linear-gradient(135deg, rgba(245,158,11,0.12), rgba(249,115,22,0.08))',
            idleBorder: 'rgba(251,191,36,0.20)',
            idleText: 'rgba(253,230,138,0.92)',
            activeBg: 'linear-gradient(135deg, rgba(245,158,11,0.24), rgba(249,115,22,0.18))',
            activeBorder: 'rgba(251,191,36,0.42)',
            activeText: '#fef3c7',
            shadow: '0 0 18px rgba(245,158,11,0.16)',
        },
        auxiliary_accounts: {
            idleBg: 'linear-gradient(135deg, rgba(99,102,241,0.12), rgba(139,92,246,0.08))',
            idleBorder: 'rgba(129,140,248,0.20)',
            idleText: 'rgba(196,181,253,0.92)',
            activeBg: 'linear-gradient(135deg, rgba(99,102,241,0.24), rgba(139,92,246,0.18))',
            activeBorder: 'rgba(167,139,250,0.42)',
            activeText: '#ede9fe',
            shadow: '0 0 18px rgba(129,140,248,0.16)',
        },
        hourly_ledger: {
            idleBg: 'linear-gradient(135deg, rgba(14,165,233,0.12), rgba(6,182,212,0.08))',
            idleBorder: 'rgba(56,189,248,0.20)',
            idleText: 'rgba(186,230,253,0.92)',
            activeBg: 'linear-gradient(135deg, rgba(14,165,233,0.24), rgba(6,182,212,0.18))',
            activeBorder: 'rgba(34,211,238,0.42)',
            activeText: '#e0f2fe',
            shadow: '0 0 18px rgba(34,211,238,0.16)',
        },
        hourly_full_suite: {
            idleBg: 'linear-gradient(135deg, rgba(16,185,129,0.12), rgba(20,184,166,0.08))',
            idleBorder: 'rgba(52,211,153,0.20)',
            idleText: 'rgba(167,243,208,0.92)',
            activeBg: 'linear-gradient(135deg, rgba(16,185,129,0.24), rgba(20,184,166,0.18))',
            activeBorder: 'rgba(52,211,153,0.42)',
            activeText: '#ecfdf5',
            shadow: '0 0 18px rgba(52,211,153,0.16)',
        },
        rd_tax_cert: {
            idleBg: 'linear-gradient(135deg, rgba(244,63,94,0.12), rgba(236,72,153,0.08))',
            idleBorder: 'rgba(251,113,133,0.20)',
            idleText: 'rgba(254,205,211,0.92)',
            activeBg: 'linear-gradient(135deg, rgba(244,63,94,0.24), rgba(236,72,153,0.18))',
            activeBorder: 'rgba(251,113,133,0.42)',
            activeText: '#fff1f2',
            shadow: '0 0 18px rgba(244,63,94,0.16)',
        },
        rd_special_audit: {
            idleBg: 'linear-gradient(135deg, rgba(6,182,212,0.12), rgba(8,145,178,0.08))',
            idleBorder: 'rgba(34,211,238,0.20)',
            idleText: 'rgba(165,243,252,0.92)',
            activeBg: 'linear-gradient(135deg, rgba(6,182,212,0.24), rgba(8,145,178,0.18))',
            activeBorder: 'rgba(34,211,238,0.42)',
            activeText: '#cffafe',
            shadow: '0 0 18px rgba(6,182,212,0.16)',
        },
        hightech_audit: {
            idleBg: 'linear-gradient(135deg, rgba(168,85,247,0.14), rgba(217,70,239,0.10))',
            idleBorder: 'rgba(192,132,252,0.24)',
            idleText: 'rgba(233,213,255,0.94)',
            activeBg: 'linear-gradient(135deg, rgba(168,85,247,0.28), rgba(217,70,239,0.20))',
            activeBorder: 'rgba(192,132,252,0.48)',
            activeText: '#f3e8ff',
            shadow: '0 0 20px rgba(168,85,247,0.20)',
        },
        hightech_precheck: {
            idleBg: 'linear-gradient(135deg, rgba(100,116,139,0.12), rgba(71,85,105,0.08))',
            idleBorder: 'rgba(148,163,184,0.22)',
            idleText: 'rgba(226,232,240,0.92)',
            activeBg: 'linear-gradient(135deg, rgba(100,116,139,0.24), rgba(71,85,105,0.18))',
            activeBorder: 'rgba(148,163,184,0.42)',
            activeText: '#f1f5f9',
            shadow: '0 0 16px rgba(100,116,139,0.18)',
        },
    },

    _rdScenarios: {
        high_tech_ledger: {
            label: '研发费用台账(高新)',
            description: '仅输出研发费用台账(高新)。',
            filesSummary: '仅 file2 · 1 个文件',
            requiredInputsHint: '需上传：项目情况表 + 研发序时账',
            uploadHint: '📋 项目情况表 · 📒 研发序时账<br><span class="text-emerald-400/70">💡 仅输出高新台账 file2，推荐压缩为 ZIP 一次上传</span>',
            step2Label: '费用归集',
            step3Label: '台账生成',
            step4Label: '结果交付',
            startText: '🔬 生成研发费用台账(高新)',
            rdType: 'ratio',
            templateVersion: 'v2021',
            checklistTemplateId: 'ratio_compatible',
        },
        auxiliary_accounts: {
            label: '研发费用辅助帐',
            description: '同时输出 2015 版和 2021 版研发费用辅助帐。',
            filesSummary: 'file0 + file1 · 2 个文件',
            requiredInputsHint: '需上传：项目情况表 + 研发序时账',
            uploadHint: '📋 项目情况表 · 📒 研发序时账<br><span class="text-emerald-400/70">💡 同时输出 2015 + 2021 辅助账，推荐压缩为 ZIP 一次上传</span>',
            step2Label: '费用归集',
            step3Label: '辅助账生成',
            step4Label: '结果交付',
            startText: '🔬 生成研发费用辅助帐',
            rdType: 'ratio',
            templateVersion: 'v2021',
            checklistTemplateId: 'ratio_compatible',
        },
        hourly_ledger: {
            label: '研发费用工时台账',
            description: '仅输出研发费用工时台账。',
            filesSummary: '仅 file8 · 1 个文件',
            requiredInputsHint: '需上传：资料清单 + 研发序时账 + 个税申报表 + 社保明细表 + 折旧摊销明细表',
            uploadHint: '📋 资料清单 · 📒 研发序时账 · 💰 个税申报表 · 🏥 社保明细表 · 🏭 折旧摊销明细表<br><span class="text-emerald-400/70">💡 仅输出工时台账 file8，推荐压缩为 ZIP 一次上传</span>',
            step2Label: '费用归集',
            step3Label: '分配计算',
            step4Label: '台账生成',
            startText: '🔬 生成研发费用工时台账',
            rdType: 'hourly',
            templateVersion: 'v2021',
            checklistTemplateId: 'hourly_full',
        },
        hourly_full_suite: {
            label: '加计扣除备查资料',
            description: '输出加计扣除备查资料全套。',
            filesSummary: '全套 9 个文件',
            requiredInputsHint: '需上传：资料清单 + 研发序时账 + 个税申报表 + 社保明细表 + 折旧摊销明细表 + 公积金(如有)',
            uploadHint: '📋 资料清单 · 📒 研发序时账 · 💰 个税申报表 · 🏥 社保明细表 · 🏭 折旧摊销明细表<br>🏦 公积金(如有)<br><span class="text-emerald-400/70">💡 推荐将完整资料包压缩为 ZIP 一次性上传</span>',
            step2Label: '费用归集',
            step3Label: '分配计算',
            step4Label: '文件生成',
            startText: '🔬 生成加计扣除备查资料',
            rdType: 'hourly',
            templateVersion: 'v2021',
            checklistTemplateId: 'hourly_full',
        },
        rd_tax_cert: {
            label: '研发加计扣除鉴证',
            description: '生成研发费加计扣除税务鉴证底稿及报告。',
            filesSummary: '底稿 + 鉴证报告',
            requiredInputsHint: '需上传：财务报表、余额表、序时账、研发费用台账、研发项目情况表',
            uploadHint: '📊 财务报表 · 📋 余额表 · 📒 序时账 · 📑 研发费用台账 · 📝 研发项目情况表<br><span class="text-rose-400/70">💡 推荐将完整资料包压缩为 ZIP 一次性上传</span>',
            step2Label: '费用归集',
            step3Label: '鉴证计算',
            step4Label: '底稿生成',
            startText: '📝 生成研发加计扣除鉴证',
            rdType: 'rdtax',
            templateVersion: 'v2021',
            checklistTemplateId: '',
        },
        rd_special_audit: {
            label: '研发专项审计报告',
            description: '针对单个研发项目（如政府补助项目验收、专项资金审计）出具会计师事务所的独立审计意见。',
            filesSummary: '审计报告 + 底稿 + 支出明细',
            requiredInputsHint: '需上传：财务报表、余额表、序时账、研发项目情况表、项目立项文件(可选)',
            uploadHint: '📊 财务报表 · 📋 余额表 · 📒 序时账 · 📝 项目情况表 · 📄 立项文件(可选)<br><span class="text-cyan-400/70">💡 会计师事务所出具的独立审计报告，推荐压缩为 ZIP 一次性上传</span>',
            step2Label: '项目归集',
            step3Label: '审计调整',
            step4Label: '报告生成',
            startText: '🔬 生成研发专项审计报告',
            rdType: 'rdtax',
            templateVersion: 'v2021',
            checklistTemplateId: '',
        },
        hightech_audit: {
            label: '复核高新财务资料',
            description: '针对高新技术企业认定，按近 3 年财审/所得税申报/研发台账/知识产权/产品收入/人员/发票一键归集，输出【高新专项检查数据】与【高新专项底稿】。',
            filesSummary: '检查数据 + 专项底稿',
            requiredInputsHint: '需上传：3 年财审报告、3 年所得税申报表、3 年研发费用台账、近 3 年知识产权汇总表、近一年高新技术产品(服务)收入明细、近 3 年研发项目情况表、公司人员及研发人员情况表、近 3 年知识产权证书复印件、3 年全量发票查询导出结果',
            uploadHint: '📊 3年财审报告 · 📑 3年所得税申报表 · 📒 3年研发费用台账 · 📜 知识产权汇总表 · 💼 高新产品收入明细<br>📝 3年研发项目情况表 · 👥 公司人员/研发人员情况 · 🪪 知识产权证书复印件 · 🧾 3年全量发票查询<br><span class="text-purple-300/80">💡 高新技术企业认定专项审计 · 推荐压缩为 ZIP 一次性上传</span>',
            step2Label: '资料归集',
            step3Label: '指标核算',
            step4Label: '底稿生成',
            startText: '🏆 复核高新财务资料',
            rdType: 'hightech',
            templateVersion: 'v2024',
            checklistTemplateId: '',
        },
        hightech_precheck: {
            label: '高新认定预审检查',
            description: '【待开发】 高新技术企业认定申报前的多源数据一致性预审：将核心指标（营业收入 / 研发费用 / 高新产品收入 / 净资产 / 管理费用 / 总收入 / 研发费用占比 / 销售收入增长率 / 净资产增长率）在年度审计报告、季度税务利润表、汇算清缴 104000/107012/107041、统计局年报、火炬统计年报、高企发展年报、科技型中小企业评价、省科技厅年报、科创委年报等 10+ 数据源之间横向交叉核查，自动定位差异并标红，输出【高新认定预审检查底稿】，规避申报数据口径不一致的认定风险。',
            filesSummary: '高新认定预审检查底稿 (待开发)',
            requiredInputsHint: '【待开发】需上传：3 年年度审计报告 PDF + 3 年高新专项审计报告 PDF + 12 张季度利润表（税务系统导出）+ 汇算清缴申报表（104000/107012/107041）+ 统计局/火炬/高企/省科技厅/科创委等年报数据',
            uploadHint: '📊 3年年度审计报告 · 🏆 3年高新专项审计报告 · 📅 12张季度利润表 · 📑 汇算清缴104000/107012/107041<br>🏛️ 统计局年报 · 🔥 火炬统计年报 · 📈 高企发展年报 · ⭐ 科技型中小企业评价 · 🏢 省科技厅年报 · 🧪 科创委年报<br><span class="text-slate-300/80">🚧 该功能正在研发中，敬请期待</span>',
            step2Label: '多源解析',
            step3Label: '交叉核查',
            step4Label: '差异标红',
            startText: '🔎 生成高新认定预审检查底稿',
            rdType: 'hightech',
            templateVersion: 'v2024',
            checklistTemplateId: '',
            comingSoon: true,
        },
        ip_doc_parse: {
            label: '解析知识产权文档',
            description: 'PDF 专利证书 OCR 解析 + 企业知识产权汇总表对比，输出符合高新认定要求的「近3年知识产权汇总表」底稿，或对比差异报告。',
            filesSummary: '知识产权汇总表 / 对比报告',
            requiredInputsHint: '需上传：专利证书 PDF (1 个或多个)，可选：企业提供的「知识产权汇总表/登记表」XLSX',
            uploadHint: '🪪 专利证书 PDF (必需) · 📜 企业知识产权汇总表 XLSX (可选)<br><span class="text-amber-400/70">💡 仅上传 PDF → 输出算法解析明细；同时上传 XLSX → 输出算法 vs 企业 对比 + 近3年底稿</span>',
            step2Label: 'PDF 解析',
            step3Label: '汇总对比',
            step4Label: '底稿生成',
            startText: '📜 解析知识产权文档',
            rdType: 'ip_doc_parse',
            templateVersion: 'v1',
            checklistTemplateId: '',
        },
    },

    // ========== 初始化 ==========
    init() {
        this.$input = document.getElementById('chat-input');
        this.$sendBtn = document.getElementById('send-btn');
        this.$attachBtn = document.getElementById('attach-btn');
        this.$attachDropdown = document.getElementById('attach-dropdown');
        this.$fileInput = document.getElementById('file-input');
        this.$uploadedFiles = document.getElementById('uploaded-files');

        if (!this.$input || !this.$sendBtn) {
            console.warn('[ChatInput] Required elements not found');
            return;
        }

        this.bindEvents();
        this.bindInputDragDrop();

        // 初始化暂存区模块
        if (window.FileStaging?.init) {
            window.FileStaging.init({
                $fileInput: this.$fileInput,
                acceptTypes: this.$fileInput?.accept || '.xlsx,.xls,.xlsm,.csv,.zip,.rar,.7z,.pdf',
            });
        }

        this._renderRDScenarioButtons();
        this._loadRDScenarioCatalog();

        console.log('[ChatInput] Initialized');
    },

    async _loadRDScenarioCatalog() {
        const backendUrl = this.backendUrl;
        if (!backendUrl) return;

        try {
            const response = await window.utils.fetchWithAuth(`${backendUrl}/api/rd-scenarios`);
            if (!response.ok) return;

            const payload = await response.json().catch(() => ({}));
            const scenarios = payload?.data?.scenarios;
            if (!Array.isArray(scenarios) || scenarios.length === 0) return;

            const mapped = this._mapRDScenarioCatalog(scenarios);
            if (Object.keys(mapped).length === 0) return;

            const remoteOrder = scenarios
                .map((item) => item?.scenario_type)
                .filter((scenarioType) => typeof scenarioType === 'string' && scenarioType.length > 0);
            const localExtras = this._rdScenarioOrder.filter((scenarioType) => !remoteOrder.includes(scenarioType));
            this._rdScenarioOrder = [...remoteOrder, ...localExtras];
            this._rdScenarios = { ...this._rdScenarios, ...mapped };
            if (this._rdScenarioType && !this._rdScenarios[this._rdScenarioType]) {
                this._rdScenarioType = '';
            }

            this._renderRDScenarioButtons();
            if (typeof this._applyRDScenarioUI === 'function') {
                this._applyRDScenarioUI();
            }
            console.log('[ChatInput] 已同步研发场景目录:', Object.keys(mapped));
        } catch (error) {
            console.warn('[ChatInput] 加载研发场景目录失败，使用本地默认配置:', error?.message || error);
        }
    },

    _mapRDScenarioCatalog(catalog) {
        const mapped = {};
        const defaultSteps = {
            high_tech_ledger: { step2Label: '费用归集', step3Label: '台账生成', step4Label: '结果交付' },
            auxiliary_accounts: { step2Label: '费用归集', step3Label: '辅助账生成', step4Label: '结果交付' },
            hourly_ledger: { step2Label: '费用归集', step3Label: '分配计算', step4Label: '台账生成' },
            hourly_full_suite: { step2Label: '费用归集', step3Label: '分配计算', step4Label: '文件生成' },
        };

        const startTextMap = {
            high_tech_ledger: '🔬 生成研发费用台账(高新)',
            auxiliary_accounts: '🔬 生成研发费用辅助帐',
            hourly_ledger: '🔬 生成研发费用工时台账',
            hourly_full_suite: '🔬 生成加计扣除备查资料',
        };

        for (const item of catalog) {
            const scenarioType = item?.scenario_type;
            if (!scenarioType) continue;

            const isRatio = item.mode === 'ratio_compatible';
            const localScenario = this._rdScenarios[scenarioType] || {};
            const steps = defaultSteps[scenarioType] || { step2Label: '费用归集', step3Label: '结果生成', step4Label: '结果交付' };
            const uploadHint = localScenario.uploadHint || `${item.required_inputs_hint || '请按场景要求上传资料'}<br><span class="text-emerald-400/70">💡 ${item.files_summary || '输出文件按场景自动生成'}</span>`;
            mapped[scenarioType] = {
                ...localScenario,
                label: item.label || localScenario.label || '研发费辅助台账',
                description: item.description || localScenario.description || '',
                filesSummary: item.files_summary || localScenario.filesSummary || '',
                requiredInputsHint: item.required_inputs_hint || localScenario.requiredInputsHint || '',
                uploadHint,
                step2Label: steps.step2Label,
                step3Label: steps.step3Label,
                step4Label: steps.step4Label,
                startText: startTextMap[scenarioType] || localScenario.startText || `🔬 生成${item.label || '研发资料'}`,
                rdType: isRatio ? 'ratio' : 'hourly',
                templateVersion: localScenario.templateVersion || 'v2021',
                checklistTemplateId: item.checklist_template_id || localScenario.checklistTemplateId || '',
            };
        }

        return mapped;
    },

    _getRDScenarioEntries() {
        const entries = [];
        const seen = new Set();
        const orderedTypes = Array.isArray(this._rdScenarioOrder) ? this._rdScenarioOrder : [];

        for (const scenarioType of orderedTypes) {
            if (seen.has(scenarioType) || !this._rdScenarios[scenarioType]) continue;
            seen.add(scenarioType);
            entries.push({ scenarioType, ...this._rdScenarios[scenarioType] });
        }

        for (const scenarioType of Object.keys(this._rdScenarios)) {
            if (seen.has(scenarioType)) continue;
            seen.add(scenarioType);
            entries.push({ scenarioType, ...this._rdScenarios[scenarioType] });
        }

        return entries;
    },

    _getRDScenarioTheme(scenarioType) {
        return this._rdScenarioThemes[scenarioType] || this._rdScenarioThemes.hourly_full_suite;
    },

    _applyRDScenarioButtonStyle(button, scenarioType, active) {
        if (!button) return;

        const theme = this._getRDScenarioTheme(scenarioType);
        button.style.borderColor = active ? theme.activeBorder : theme.idleBorder;
        button.style.background = active ? theme.activeBg : theme.idleBg;
        button.style.color = active ? theme.activeText : theme.idleText;
        button.style.boxShadow = active ? theme.shadow : 'none';
    },

    _renderRDScenarioButtons() {
        const selectorEl = document.getElementById('rd-scenario-selector');
        if (!selectorEl) return;

        const entries = this._getRDScenarioEntries();
        if (!entries.length) {
            selectorEl.innerHTML = '';
            return;
        }

        const activeScenarioType = this.getRDScenarioType(false);
        selectorEl.innerHTML = entries.map((scenario) => {
            const icon = this._rdScenarioIcons[scenario.scenarioType] || '🔬';
            const isActive = scenario.scenarioType === activeScenarioType;
            const theme = this._getRDScenarioTheme(scenario.scenarioType);
            const borderColor = isActive ? theme.activeBorder : theme.idleBorder;
            const background = isActive ? theme.activeBg : theme.idleBg;
            const textColor = isActive ? theme.activeText : theme.idleText;
            const shadow = isActive ? theme.shadow : 'none';
            return `
                <button type="button" data-scenario-type="${scenario.scenarioType}"
                    class="rd-scenario-btn inline-flex items-center gap-2 px-5 py-2.5 rounded-full border text-sm font-medium transition-all hover:-translate-y-0.5"
                    style="border-color: ${borderColor}; background: ${background}; color: ${textColor}; box-shadow: ${shadow};">
                    <span class="text-base">${icon}</span>
                    <span>${scenario.label || '研发费辅助台账'}</span>
                </button>
            `;
        }).join('');
    },

    // ========== 输入框拖拽上传 ==========
    bindInputDragDrop() {
        const wrapper = document.getElementById('input-box-wrapper');
        const overlay = document.getElementById('input-drop-overlay');
        if (!wrapper || !overlay) return;

        let dragCounter = 0;

        // 阻止全局浏览器默认拖拽行为（防止文件直接打开）
        document.addEventListener('dragover', (e) => e.preventDefault());
        document.addEventListener('drop', (e) => e.preventDefault());

        wrapper.addEventListener('dragenter', (e) => {
            e.preventDefault();
            dragCounter++;
            if (dragCounter === 1) overlay.classList.add('active');
        });

        wrapper.addEventListener('dragover', (e) => {
            e.preventDefault();
            e.dataTransfer.dropEffect = 'copy';
        });

        wrapper.addEventListener('dragleave', (e) => {
            e.preventDefault();
            dragCounter--;
            if (dragCounter <= 0) {
                dragCounter = 0;
                overlay.classList.remove('active');
            }
        });

        wrapper.addEventListener('drop', (e) => {
            e.preventDefault();
            e.stopPropagation();
            dragCounter = 0;
            overlay.classList.remove('active');

            const files = e.dataTransfer?.files;
            if (files && files.length > 0) {
                // ⭐ 拖拽上传也需要登录检测
                if (!this._requireLogin()) return;
                // ⭐ 上传进行中禁止重复拖拽
                if (window.FileUpload?._uploading) {
                    if (window.ChatMessages?.addMessage) window.ChatMessages.addMessage('⏳ 文件正在上传中，请等待完成', 'assistant');
                    return;
                }

                const state = window.ChatPage?.state || {};

                // ⭐ 所有模式统一：无任务时走暂存区（断点续传，允许继续添加文件）
                const welcomeVisible = !document.getElementById('welcome-screen')?.classList.contains('hidden');
                if ((welcomeVisible || this._stagingActive) && !state.taskId) {
                    if (window.FileStaging?.addFromDrop) {
                        window.FileStaging.addFromDrop(e.dataTransfer);
                    } else {
                        this._addToStaging(Array.from(files));
                    }
                    return;
                }

                // 已有任务时 → 直传（原有行为）
                if (this.$fileInput) {
                    const dt = new DataTransfer();
                    for (const f of files) dt.items.add(f);
                    this.$fileInput.files = dt.files;
                    this.$fileInput.dispatchEvent(new Event('change', { bubbles: true }));
                }
                console.log(`[ChatInput] 拖拽上传 ${files.length} 个文件`);
            } else {
                // 从压缩包查看器拖入时 DataTransfer.files 可能为空
                if (window.ChatMessages?.addMessage) {
                    window.ChatMessages.addMessage(
                        '⚠️ 未检测到文件。如果是从压缩包中拖入的，请先解压到文件夹再拖入，或者直接上传整个压缩包（支持 .zip / .rar / .7z）。',
                        'assistant'
                    );
                }
            }
        });

        console.log('[ChatInput] 输入框拖拽上传已绑定');

        // ── 欢迎页「上传文件」卡片也支持拖拽 ─────────────────
        this._bindWelcomeCardDragDrop();
    },

    /**
     * 在欢迎页"上传文件"卡片上绑定 drag-and-drop。
     * 拖入文件 → 进入暂存区（可多次追加），点确认再上传。
     */
    _bindWelcomeCardDragDrop() {
        const card = document.getElementById('action-upload');
        if (!card) return;

        card.addEventListener('dragenter', (e) => {
            e.preventDefault();
            card.classList.add('dragover');
        });
        card.addEventListener('dragover', (e) => {
            e.preventDefault();
            e.dataTransfer.dropEffect = 'copy';
            card.classList.add('dragover');
        });
        card.addEventListener('dragleave', (e) => {
            if (!card.contains(e.relatedTarget)) {
                card.classList.remove('dragover');
            }
        });
        card.addEventListener('drop', (e) => {
            e.preventDefault();
            e.stopPropagation();
            card.classList.remove('dragover');

            if (!this._requireLogin()) return;

            if (window.FileStaging?.addFromDrop) {
                window.FileStaging.addFromDrop(e.dataTransfer);
            } else {
                const files = e.dataTransfer?.files;
                if (files && files.length > 0) {
                    this._addToStaging(Array.from(files));
                }
            }
        });
        console.log('[ChatInput] 欢迎卡片拖拽已绑定');
    },

    // ========== 文件暂存区逻辑 ==========

    /**
     * 将文件追加到暂存区 — 委托 FileStaging
     * @param {File[]} newFiles
     */
    _addToStaging(newFiles) {
        if (window.FileStaging?.addFiles) {
            window.FileStaging.addFiles(newFiles);
        } else {
            console.warn('[ChatInput] FileStaging 未加载, _addToStaging 降级忽略');
        }
    },

    /** 从暂存区移除指定文件 — 委托 FileStaging */
    _removeFromStaging(index) {
        if (window.FileStaging?.removeFile) {
            window.FileStaging.removeFile(index);
        }
    },

    /** 清空暂存区并恢复欢迎卡片 — 委托 FileStaging */
    _clearStaging() {
        if (window.FileStaging?.clear) {
            window.FileStaging.clear();
        }
    },

    /** 确认上传 — 委托 FileStaging */
    _confirmStagingUpload() {
        if (window.FileStaging?.confirmUpload) {
            window.FileStaging.confirmUpload();
        }
    },

    /** 渲染暂存区UI — 委托 FileStaging */
    _renderStagingUI() {
        if (window.FileStaging?.renderUI) {
            window.FileStaging.renderUI();
        }
    },

    /** "继续添加" — 委托 FileStaging */
    _stagingAddMore() {
        if (window.FileStaging?.addMore) {
            window.FileStaging.addMore();
        }
    },

    /** 暂存区拖拽绑定 — 委托 FileStaging */
    _bindStagingDragDrop() {
        if (window.FileStaging?._bindDragDrop) {
            window.FileStaging._bindDragDrop();
        }
    },

    // ========== 绑定事件 ==========
    bindEvents() {
        // 输入框高度自适应
        this.$input?.addEventListener('input', () => {
            this.$input.style.height = 'auto';
            this.$input.style.height = Math.min(this.$input.scrollHeight, 128) + 'px';
            if (this.$sendBtn) {
                this.$sendBtn.disabled = !this.$input.value.trim();
            }
        });

        // 发送按钮点击
        this.$sendBtn?.addEventListener('click', () => this.handleSend());

        // Enter 键发送
        this.$input?.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                this.handleSend();
            }
        });

        // 附件按钮 - 登录检测后，无任务走暂存选择，有任务直传
        this.$attachBtn?.addEventListener('click', (e) => {
            e.stopPropagation();
            if (!this._requireLogin()) return;
            // ⭐ 上传进行中禁止重复操作
            if (window.FileUpload?._uploading) {
                if (window.ChatMessages?.addMessage) window.ChatMessages.addMessage('⏳ 文件正在上传中，请等待完成', 'assistant');
                return;
            }

            const state = window.ChatPage?.state || {};
            const welcomeVisible = !document.getElementById('welcome-screen')?.classList.contains('hidden');
            if ((welcomeVisible || this._stagingActive) && !state.taskId) {
                // 无任务时：打开选择器，选完后进暂存区
                FileStaging.addMore();
                return;
            }
            this.$fileInput?.click();
        });

        // 文件选择变化
        this.$fileInput?.addEventListener('change', (e) => this.handleFileSelect(e));

        // 演示模式按钮
        document.getElementById('action-demo')?.addEventListener('click', () => {
            if (window.ChatPage?.startDemoMode) {
                window.ChatPage.startDemoMode();
            }
        });

        // ========== 服务模式选择 (豆包风格) ==========
        this.bindServiceModePills();

        // ========== 🧪 devOnly hint 按钮：非本地环境隐藏 ==========
        {
            const isLocal = window.CONFIG?.isLocalDev || window.OpenCPAiConfig?.isLocalDev;
            if (!isLocal) {
                document.querySelectorAll('[data-dev-only]').forEach(el => el.style.display = 'none');
            }
        }

        // ========== URL参数自动切换模式 ==========
        // 支持 /chat?mode=preaudit 等从 dashboard 快速入口跳转
        try {
            const urlParams = new URLSearchParams(window.location.search);
            const urlMode = urlParams.get('mode');
            if (urlMode && this.SERVICE_MODE_CONFIG[urlMode]?.enabled) {
                this.setServiceMode(urlMode);
                console.log(`[ChatInput] URL参数自动切换模式: ${urlMode}`);
            }
            // engine switching removed — always uses full (V4 shared_context)
        } catch (e) {
            console.warn('[ChatInput] URL参数解析失败:', e);
        }

        // 新对话按钮
        document.getElementById('new-chat-btn')?.addEventListener('click', () => this.resetChat());
        document.getElementById('mobile-new-chat')?.addEventListener('click', () => this.resetChat());

        // 上传按钮（欢迎界面）— 点击打开文件选择器，选完后进入暂存区
        document.getElementById('action-upload')?.addEventListener('click', () => {
            if (!this._requireLogin()) return;
            this._stagingAddMore();
        });

        // 「生成预审检查报告」按钮 → 任务卡片
        document.getElementById('action-preaudit')?.addEventListener('click', () => {
            if (!this._requireLogin()) return;
            if (window.TaskUploadCard) {
                window.TaskUploadCard.show('preaudit');
            } else {
                this.setServiceMode('preaudit');
                this.startQuickPreauditFlow();
            }
        });

        // 「生成财审底稿」按钮 → 任务卡片
        document.getElementById('action-audit')?.addEventListener('click', () => {
            if (!this._requireLogin()) return;
            if (window.TaskUploadCard) {
                window.TaskUploadCard.show('audit');
            } else {
                this.setServiceMode('audit');
                this._startUploadFlowForMode('audit', '📋 生成财审底稿');
            }
        });

        // 「生成税审底稿」按钮 → 任务卡片
        document.getElementById('action-tax')?.addEventListener('click', () => {
            if (!this._requireLogin()) return;
            if (window.TaskUploadCard) {
                window.TaskUploadCard.show('tax');
            } else {
                this.setServiceMode('tax');
                this._startUploadFlowForMode('tax', '💰 生成税审底稿');
            }
        });

        // 「财税联审」按钮 — 由 HTML onclick="AuditAndTaxModule.showTaskCard()" 直接处理
        // 不再重复绑定 addEventListener，避免触发两次

        // 「上传研发资料」按钮 - 登录检测 + 选研发模式 + 触发上传
        document.getElementById('action-rd-upload')?.addEventListener('click', () => {
            if (!this._requireLogin()) return;
            this.setServiceMode('rd');
            this.$fileInput?.click();
        });

        // 「生成研发费辅助台账」按钮 - 登录检测 + 选研发模式 + 触发上传
        document.getElementById('action-rd-start')?.addEventListener('click', () => {
            if (!this._requireLogin()) return;
            this.setServiceMode('rd');
            this._startUploadFlowForMode('rd', this.getRDScenarioConfig().startText || '🔬 生成研发资料');
        });

        // ===== 研发版本选择器 =====
        this._initRDVersionSelector();

        // ===== 合并审计模块初始化 =====
        // 旧合并欢迎页已由 consolidation-audit-module.js 接管
        // window.ConsolidationWelcome?.init();  // ← 已废弃

        // ===== 排版转换器：委托给 ChatLayout 模块 =====
        window.ChatLayout?.init();

        // 「财审：需要准备哪些文件？」→ 弹窗
        document.getElementById('action-audit-howto')?.addEventListener('click', () => {
            if (window.MaterialGuideModal) {
                window.MaterialGuideModal.show('audit');
            } else {
                this.showChatMode();
                window.ChatMessages?.addMessage?.('📖 财审底稿需要准备哪些文件？', 'user');
                window.ChatMessages?.addMessage?.('📖 请查看资料准备指南（模块加载中…）', 'assistant');
            }
        });

        // 「税审：需要准备哪些文件？」→ 弹窗
        document.getElementById('action-tax-howto')?.addEventListener('click', () => {
            if (window.MaterialGuideModal) {
                window.MaterialGuideModal.show('tax');
            } else {
                this.showChatMode();
                window.ChatMessages?.addMessage?.('📖 税审底稿需要准备哪些文件？', 'user');
                window.ChatMessages?.addMessage?.('📖 请查看资料准备指南（模块加载中…）', 'assistant');
            }
        });

        // 「财税联审：需要准备哪些文件？」→ 弹窗
        document.getElementById('action-audit-and-tax-howto')?.addEventListener('click', () => {
            if (window.MaterialGuideModal) {
                window.MaterialGuideModal.show('audit_and_tax');
            } else {
                this.showChatMode();
                window.ChatMessages?.addMessage?.('📖 财税联审需要准备哪些文件？', 'user');
                window.ChatMessages?.addMessage?.('📖 请查看资料准备指南（模块加载中…）', 'assistant');
            }
        });

        // 「预审：检查哪些内容？」→ 弹窗
        document.getElementById('action-preaudit-howto')?.addEventListener('click', () => {
            if (window.MaterialGuideModal) {
                window.MaterialGuideModal.show('preaudit');
            } else {
                this.showChatMode();
                window.ChatMessages?.addMessage?.('📖 预审检查哪些内容？', 'user');
                window.ChatMessages?.addMessage?.('📖 请查看资料准备指南（模块加载中…）', 'assistant');
            }
        });

        // 「需要准备哪些文件？」按钮 - 发送说明
        document.getElementById('action-rd-howto')?.addEventListener('click', () => {
            this.showChatMode();
            if (window.ChatMessages?.addMessage) {
                const scenario = this.getRDScenarioConfig();
                window.ChatMessages.addMessage(`📖 ${scenario.label}需要准备哪些文件？`, 'user');
                window.ChatMessages.addMessage(
                    `📖 **${scenario.label} — 资料准备清单**\n\n` +
                    `场景说明：${scenario.description}\n\n` +
                    `输出摘要：${scenario.filesSummary}\n\n` +
                    '**推荐资料：**\n\n' +
                    '| 序号 | 文件名称 | 格式 | 说明 |\n' +
                    '|------|---------|------|------|\n' +
                    '| 1 | 📋 资料清单 | Excel | 项目情况表 + 人员、设备、无形资产参与使用情况表 |\n' +
                    '| 2 | 📒 研发序时账 | Excel | 研发费相关的记账凭证列表 |\n' +
                    '| 3 | 💰 个税申报表 | Excel | 综合所得扣缴申报表，建议提供12个月 |\n' +
                    '| 4 | 🏥 社保明细表 | Excel | 社会保险费申报明细，建议提供12个月 |\n' +
                    '| 5 | 🏭 折旧摊销明细表 | Excel | 设备折旧、无形资产摊销相关资料 |\n' +
                    '| 6 | 🏦 公积金明细 | Excel | 有公积金数据时建议提供，用于工时版全套输出 |\n\n' +
                    `> 💡 **提示**: ${scenario.requiredInputsHint}。推荐将全部资料压缩为 ZIP 一次性上传。`,
                    'assistant'
                );
            }
        });

        // 其他建议提问按钮 - 通用处理
        document.querySelectorAll('.suggest-prompt').forEach(btn => {
            btn.addEventListener('click', () => {
                // 跳过已单独绑定的按钮
                if (['action-preaudit', 'action-audit', 'action-tax', 'action-rd-start', 'action-rd-howto', 'action-preaudit-howto', 'action-audit-howto', 'action-tax-howto', 'action-layout-howto', 'consolidation-start-btn', 'action-conso-howto', 'action-conso-upload',
                    'action-audit-and-tax', 'action-audit-and-tax-go', 'action-audit-and-tax-howto',
                    'action-gen-contract'  // ⭐ 合同按钮有独立 onclick，禁止触发消息发送
                ].includes(btn.id)) return;

                // 跳过「即将推出」按钮
                if (btn.classList.contains('suggest-coming-soon')) {
                    this.showToast('🚧 该功能即将推出，敬请期待！');
                    return;
                }

                const text = btn.textContent.trim();

                // 默认发送消息
                if (this.$input) {
                    this.$input.value = text;
                    if (this.$sendBtn) this.$sendBtn.disabled = false;
                    this.handleSend();
                }
            });
        });
    },

    // ========== 发送消息 ==========
    handleSend() {
        const message = this.$input?.value?.trim();
        if (!message) return;

        // ⭐ 清除文件卡片操作按钮（若存在）
        document.getElementById('file-card-actions')?.remove();

        // 清空输入框
        this.$input.value = '';
        this.$input.style.height = 'auto';
        if (this.$sendBtn) this.$sendBtn.disabled = true;

        // 切换到聊天模式
        this.showChatMode();

        // 添加用户消息
        if (window.ChatMessages?.addMessage) {
            window.ChatMessages.addMessage(message, 'user');
        }

        // 处理意图
        this.processIntent(message);
    },

    // ========== 处理用户意图 ==========
    async processIntent(message) {
        const state = window.ChatPage?.state || {};

        // ⭐ AI 对话配额检查（仅登录用户）
        const isLoggedIn = window.ChatAuth?.isLoggedIn ?? false;
        if (isLoggedIn && window.membership?.checkQuotaV2) {
            try {
                const quotaResult = await window.membership.checkQuotaV2(
                    window.membership.QuotaActions.AI_CHAT
                );
                if (!quotaResult.allowed) {
                    if (window.ChatMessages?.addMessage) {
                        window.ChatMessages.addMessage(
                            `⚠️ ${quotaResult.message || '今日AI对话点数已用完，明天再来试试吧~'}`,
                            'assistant'
                        );
                    }
                    return;
                }
            } catch (error) {
                console.warn('[ChatInput] 配额检查失败，继续执行:', error);
            }
        }

        // ⭐ 本地正则前置拦截 — 明确任务指令秒级路由，跳过LLM
        if (window.IntentRouter?.detectTaskIntent) {
            const taskIntent = window.IntentRouter.detectTaskIntent(message);
            if (taskIntent) {
                console.log(`[ChatInput] 前置正则路由命中: ${taskIntent.mode} (${taskIntent.label})`);
                if (window.IntentRouter.routeToModule) {
                    window.IntentRouter.routeToModule(taskIntent.mode, { userMessage: message });
                    return;
                }
            }
        }

        // ⭐ 合同意图前置拦截 — 直接路由到 Office，不走 LLM，零延迟
        if (window.ContractModule) {
            const ci = window.ContractModule.detectIntent(message);
            if (ci) {
                console.log('[ChatInput] 合同意图拦截 →', ci.type);
                if (ci.type === 'standard_format') {
                    const prefill = window.ContractModule.parseStandardFormat(message);
                    window.ContractModule.showTaskCard(prefill);
                } else {
                    window.ContractModule.showTaskCard(null);
                }
                return;
            }
        }

        // 先尝试 LLM API
        try {
            this.showTypingIndicator();

            // 收集最近 3 轮对话历史（用于知识库上下文）
            const recentHistory = (window.ChatState?.state?.messages || [])
                .filter(m => m.role === 'user' || m.role === 'assistant')
                .slice(-6)
                .map(m => ({ role: m.role, content: (m.content || '').slice(0, 500) }));

            const response = await window.utils.fetchWithAuth(`${this.backendUrl}/api/chat/intent`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    message: message,
                    has_files: state.uploadedFiles?.length > 0,
                    file_categories: state.uploadedFiles?.map(f => f.category) || [],
                    history: recentHistory,
                })
            });

            this.hideTypingIndicator();
            const thinkingDuration = this.getLastThinkingDuration();

            // 处理配额不足响应
            if (response.status === 429) {
                const error = await response.json().catch(() => ({}));
                if (window.ChatMessages?.addMessage) {
                    window.ChatMessages.addMessage(
                        `⚠️ ${error.message || 'AI对话配额不足'}`,
                        'assistant'
                    );
                }
                return;
            }

            if (!response.ok) throw new Error(window.utils.friendlyHttpError(response.status));

            const data = await response.json();
            console.log('🧠 Intent:', data);

            // 处理响应 (带思考耗时)
            const addReplyWithDuration = (text) => {
                if (window.ChatMessages?.addMessage) {
                    window.ChatMessages.addMessage(text, 'assistant', { thinkingDuration });
                }
            };

            // ⭐ 合同任务卡片 — 弹出可编辑表单（空白或预填）
            if (data.metadata?.type === 'contract_task_card') {
                this.showContractTaskCard(data.metadata.prefill_data || null);
                // 设置会话类型为 office
                const _setOffice = (s) => { if (s) s.pipelineType = 'office'; };
                _setOffice(window.ChatState?.state);
                _setOffice(window.ChatPage?.state);
                this.autoSaveSessionAfterReply();
            }
            // ⭐ 合同结果 — 生成完成，渲染结果卡片
            else if (data.metadata?.type === 'contract_result') {
                this._showContractResultCard(data.metadata);
                const _setState = (s) => {
                    if (!s) return;
                    s.pipelineType = 'office';
                    if (data.metadata.title) s.companyName = data.metadata.title;
                };
                _setState(window.ChatState?.state);
                _setState(window.ChatPage?.state);
                // ⭐ 用 system 消息持久化 metadata（与 task_completed 同一模式），用于历史恢复时重建下载卡片
                window.ChatMessages?.addMessage?.('合同已生成', 'system', data.metadata);
                this.autoSaveSessionAfterReply();
            }
            // ⭐ 路由意图 — LLM 识别出 route_audit / route_tax / route_preaudit 等
            else if (data.intent?.startsWith?.('route_')) {
                const routeMode = data.intent.replace('route_', '');
                console.log(`[ChatInput] LLM 路由意图: ${data.intent} → mode=${routeMode}`);

                if (window.IntentRouter?.routeToModule) {
                    const routed = window.IntentRouter.routeToModule(routeMode, {
                        userMessage: message,
                        thinkingDuration,
                    });
                    if (!routed) {
                        addReplyWithDuration(data.response || `已切换到「${routeMode}」模式，请上传文件后开始。`);
                    }
                } else {
                    // IntentRouter 未加载 → 降级：仅切换模式 + 回复
                    console.warn('[ChatInput] IntentRouter 未加载, 降级处理 route_*');
                    if (this.setServiceMode) this.setServiceMode(routeMode);
                    addReplyWithDuration(data.response || `已切换到「${routeMode}」模式，请上传文件后开始。`);
                }
                this.autoSaveSessionAfterReply();
            }
            else if (data.action === 'clarify' && data.response) {
                addReplyWithDuration(data.response);
                this.autoSaveSessionAfterReply();
            } else if (data.action === 'start_pipeline') {
                if (state.uploadedFiles?.length === 0) {
                    addReplyWithDuration('请先上传文件（科目余额表必填）');
                    this.autoSaveSessionAfterReply();
                } else {
                    this.startPipelineDirectly();
                }
            } else if (data.response) {
                addReplyWithDuration(data.response);
                this.autoSaveSessionAfterReply();
            }

            // ⭐ AI 对话成功后刷新剩余点数指示器
            window.updateChatQuotaIndicator?.();
            window.refreshCreditTag?.();

        } catch (error) {
            this.hideTypingIndicator();
            console.error('Intent API error:', error);
            this.processIntentLocal(message);
        }
    },

    // ========== 本地意图处理（降级方案） ==========
    processIntentLocal(message) {
        const msg = message.toLowerCase();
        const state = window.ChatPage?.state || {};

        // ⭐ Layer 3: IntentRouter 正则前置匹配（LLM不可用时的零延迟路由）
        if (window.IntentRouter?.detectTaskIntent) {
            const taskIntent = window.IntentRouter.detectTaskIntent(message);
            if (taskIntent) {
                console.log(`[ChatInput] 本地正则路由命中: ${taskIntent.mode} (${taskIntent.label})`);
                window.IntentRouter.routeToModule(taskIntent.mode, { userMessage: message });
                return;
            }
        }

        // 提取公司+日期信息
        const info = this.extractCompanyInfo(message);
        if (info) {
            if (state) {
                state.companyName = info.company;
                state.auditDate = info.date;
            }
        }

        // 确认生成/启动引擎意图
        if ((msg.includes('确认') && msg.includes('生成')) ||
            (msg.includes('启动') && msg.includes('引擎')) ||
            (msg.includes('开始') && msg.includes('生成'))) {
            if (state.uploadedFiles?.length === 0) {
                if (window.ChatMessages?.addMessage) {
                    window.ChatMessages.addMessage('请先上传文件（科目余额表、序时账等），我需要这些数据来生成底稿。', 'assistant');
                }
                return;
            }
            this.startPipelineDirectly();
            return;
        }

        // 设置公司信息
        if (info) {
            const response = state.uploadedFiles?.length > 0
                ? `已记录：\n• 公司：${info.company}\n• 截止日期：${info.date}\n\n点击「启动引擎」按钮开始生成底稿。`
                : `已记录：\n• 公司：${info.company}\n• 截止日期：${info.date}\n\n请上传文件后再生成底稿。`;
            if (window.ChatMessages?.addMessage) {
                window.ChatMessages.addMessage(response, 'assistant');
            }
            return;
        }

        // 帮助
        if (msg.includes('如何') || msg.includes('帮助') || msg.includes('使用')) {
            if (window.ChatMessages?.addMessage) {
                window.ChatMessages.addMessage(
                    '**使用流程：**\n\n1. 📤 上传文件（科目余额表等）\n2. 📝 确认公司名称和日期\n3. 🚀 点击「确认生成审计底稿」按钮',
                    'assistant'
                );
            }
            return;
        }

        // 默认回复
        if (window.ChatMessages?.addMessage) {
            window.ChatMessages.addMessage(
                '有什么可以帮你？\n\n• 📤 上传文件（科目余额表等）\n• 📝 确认公司信息\n• 🚀 点击「确认生成审计底稿」按钮',
                'assistant'
            );
        }
    },

    // ========== 提取公司信息 ==========
    extractCompanyInfo(text) {
        const companyPatterns = [
            /(?:公司|企业)(?:名称|全称)?[：:是]?\s*([^，,。\n]+(?:公司|企业|集团))/,
            /为\s*([^，,。\n]+(?:公司|企业|集团))\s*(?:做|生成|出)/,
            /([^，,。\n]+(?:有限公司|股份公司|集团公司))/,
        ];

        const datePatterns = [
            /(\d{4})[\/\-\.年](\d{1,2})[\/\-\.月](\d{1,2})[日号]?/,
            /(\d{4})[\/\-\.](\d{1,2})[\/\-\.](\d{1,2})/,
            /(\d{4})年?(?:度|年末|年底|年终)?/,
        ];

        let company = null;
        let date = null;

        for (const pattern of companyPatterns) {
            const match = text.match(pattern);
            if (match) {
                company = match[1].trim();
                break;
            }
        }

        for (const pattern of datePatterns) {
            const match = text.match(pattern);
            if (match) {
                if (match[3]) {
                    date = `${match[1]}/${match[2].padStart(2, '0')}/${match[3].padStart(2, '0')}`;
                } else {
                    date = `${match[1]}/12/31`;
                }
                break;
            }
        }

        if (company || date) {
            return {
                company: company || '',
                date: date || '2024/12/31'
            };
        }
        return null;
    },

    // ========== 直接启动引擎 ==========
    startPipelineDirectly() {
        const serviceMode = this.getServiceMode();
        const modeLabel = this.SERVICE_MODE_CONFIG[serviceMode]?.label || serviceMode;

        if (window.ChatMessages?.addMessage) {
            window.ChatMessages.addMessage(`🚀 启动OpenCPAi引擎 (${modeLabel}模式)...`, 'user');
        }
        const state = window.ChatPage?.state;
        if (state) {
            state.companyName = '';
            state.auditDate = '';
        }

        // 根据服务模式路由到不同流水线
        if (serviceMode === 'tax') {
            // 税审模式 → 税审流水线
            if (window.ChatPipeline?.startTaxAudit) {
                window.ChatPipeline.startTaxAudit();
            } else {
                console.warn('[ChatInput] ChatPipeline.startTaxAudit not loaded');
            }
        } else if (serviceMode === 'rd') {
            // 研发模式 → 研发费辅助台账流水线
            if (window.ChatPipeline?.startRDPipeline) {
                window.ChatPipeline.startRDPipeline();
            } else {
                console.warn('[ChatInput] ChatPipeline.startRDPipeline not loaded');
            }
        } else if (serviceMode === 'report_layout') {
            // 排版模式 → 报告排版流水线
            if (window.ChatPipeline?.startReportLayout) {
                window.ChatPipeline.startReportLayout();
            } else {
                console.warn('[ChatInput] ChatPipeline.startReportLayout not loaded');
            }
        } else {
            // 预审/财审模式 → 混合流水线
            if (window.ChatPage?.startAuditPipeline) {
                window.ChatPage.startAuditPipeline();
            }
        }
    },

    // ========== 研发场景选择器 ==========
    _initRDVersionSelector() {
        const selectorEl = document.getElementById('rd-scenario-selector');
        if (!selectorEl) return;

        if (this._rdScenarioType && !this._rdScenarios[this._rdScenarioType]) {
            this._rdScenarioType = '';
        }
        this._renderRDScenarioButtons();

        const applyScenarioUI = () => {
            const selectedScenarioType = this.getRDScenarioType(false);
            const hasSelection = Boolean(selectedScenarioType);
            selectorEl.querySelectorAll('.rd-scenario-btn').forEach((btn) => {
                const active = btn.dataset.scenarioType === selectedScenarioType;
                btn.classList.toggle('rd-scenario-active', active);
                this._applyRDScenarioButtonStyle(btn, btn.dataset.scenarioType, active);
            });

            const detailPanel = document.getElementById('rd-scenario-detail-panel');
            if (detailPanel) {
                detailPanel.classList.toggle('hidden', !hasSelection);
            }

            if (!hasSelection) {
                return;
            }

            const scenario = this.getRDScenarioConfig(false);
            if (!scenario) return;

            const detailBadge = document.getElementById('rd-scenario-detail-badge');
            if (detailBadge) {
                detailBadge.textContent = scenario.label || '研发业务场景';
            }

            const introEl = document.getElementById('rd-scenario-intro');
            if (introEl) {
                introEl.textContent = scenario.description || `${scenario.label || '研发场景'}已选定，上传对应资料后即可进入自动生成流程。`;
            }

            const resourceHint = document.getElementById('rd-resource-hint');
            if (resourceHint) {
                resourceHint.innerHTML = `
                    <div class="flex flex-wrap justify-center gap-2 mb-3">
                        <span class="inline-flex items-center px-2 py-1 rounded-full bg-sky-500/15 text-sky-300">${scenario.filesSummary}</span>
                    </div>
                    <div>${scenario.requiredInputsHint}</div>
                `;
            }

            const uploadHint = document.getElementById('rd-upload-hint');
            if (uploadHint) uploadHint.innerHTML = scenario.uploadHint;

            const step2Label = document.getElementById('rd-step2-label');
            const step3Label = document.getElementById('rd-step3-label');
            const step4Label = document.getElementById('rd-step4-label');
            const startText = document.getElementById('rd-start-text');

            if (step2Label) step2Label.textContent = scenario.step2Label;
            if (step3Label) step3Label.textContent = scenario.step3Label;
            if (step4Label) step4Label.textContent = scenario.step4Label;
            if (startText) startText.textContent = scenario.startText;
        };

        this._applyRDScenarioUI = applyScenarioUI;

        selectorEl.addEventListener('click', (e) => {
            const btn = e.target.closest('.rd-scenario-btn');
            if (!btn) return;

            const scenarioType = btn.dataset.scenarioType;
            if (!scenarioType) return;

            this._rdScenarioType = this._rdScenarioType === scenarioType ? '' : scenarioType;
            applyScenarioUI();

            console.log('[ChatInput] 研发业务场景切换:', this._rdScenarioType || '未选择');
        });

        applyScenarioUI();
    },

    getRDScenarioType(useDefault = true) {
        if (this._rdScenarioType && this._rdScenarios[this._rdScenarioType]) {
            return this._rdScenarioType;
        }

        if (!useDefault) {
            return '';
        }

        return this._rdScenarioOrder[0] || 'hourly_full_suite';
    },

    getRDScenarioConfig(useDefault = true) {
        return this._rdScenarios[this.getRDScenarioType(useDefault)] || this._rdScenarios.hourly_full_suite;
    },

    /**
     * 获取当前选中的研发版本
     * @returns {'ratio'|'hourly'}
     */
    getRDType() {
        return this.getRDScenarioConfig().rdType || 'hourly';
    },

    /**
     * 获取当前选中的模板版本
     * @returns {'v2021'|'v2015'}
     */
    getRDTemplateVersion() {
        return this.getRDScenarioConfig().templateVersion || 'v2021';
    },

    // ========== 登录检测（所有上传入口必须过此门） ==========
    _requireLogin() {
        const token = window.utils?.getToken?.();
        const isExpired = token && window.utils?.isTokenExpired?.(token);
        if (!token || isExpired) {
            const msg = isExpired ? '登录已过期，请重新登录' : '请先登录后再上传文件';
            if (window.utils?.showToast) {
                window.utils.showToast(msg, 'warning');
            }
            if (typeof window.openAuthModal === 'function') {
                window.openAuthModal('login');
            } else {
                window.location.href = '/auth/login.html?redirect=' + encodeURIComponent(window.location.pathname);
            }
            return false;
        }
        return true;
    },

    // ========== 文件上传（委托 FileUpload 模块） ==========
    async handleFileSelect(e) {
        if (window.FileUpload?.handleFileSelect) {
            return window.FileUpload.handleFileSelect.call(this, e);
        }
        console.warn('[ChatInput] FileUpload 模块未加载');
    },

    // ========== 更新已上传文件UI ==========
    // ========== 已上传文件UI (已移除, 文件状态在确认卡片中展示) ==========
    updateUploadedFilesUI() {
        // 不再在输入框上方显示文件chips，确认卡片已有完整文件状态
        if (this.$uploadedFiles) {
            this.$uploadedFiles.classList.add('hidden');
            this.$uploadedFiles.innerHTML = '';
        }
    },

    // ========== 删除文件 ==========
    removeFile(index) {
        const state = window.ChatPage?.state;
        if (state?.uploadedFiles) {
            state.uploadedFiles.splice(index, 1);
            this.updateUploadedFilesUI();
        }
    },

    // ========== AI回复后自动保存会话（防抖） ==========
    _saveTimeout: null,
    autoSaveSessionAfterReply() {
        // 防抖：避免短时间内多次保存
        if (this._saveTimeout) {
            clearTimeout(this._saveTimeout);
        }

        this._saveTimeout = setTimeout(() => {
            const state = window.ChatPage?.state;
            if (state && state.messages && state.messages.length >= 2) {
                // 至少有一轮对话（用户+AI）才保存
                if (window.ChatSidebar?.saveCurrentSession) {
                    // 生成会话标题：取第一条用户消息的前20个字符
                    const firstUserMsg = state.messages.find(m => m.role === 'user');
                    const title = firstUserMsg ?
                        firstUserMsg.content.substring(0, 20) + (firstUserMsg.content.length > 20 ? '...' : '') :
                        '新对话';

                    window.ChatSidebar.saveCurrentSession(title);
                    console.log('[ChatInput] AI回复后自动保存会话:', title);
                }
            }
        }, 1000); // 1秒后保存，避免频繁保存
    },

    // ========== 服务模式切换 (豆包风格) ==========
    SERVICE_MODE_CONFIG: {
        consult: { label: '咨询', icon: '💬', placeholder: '你好，有什么我能帮你的吗？', enabled: true, isConsult: true },
        preaudit: { label: '预审', icon: '🔍', placeholder: '上传财务资料，快速生成预审报告', enabled: true },
        audit: { label: '财审·企业准则小微', icon: '📋', placeholder: '上传全套资料，一键生成审计底稿', enabled: true },
        audit_medium: { label: '财审·企业准则中小', icon: '📋', placeholder: '上传全套资料，一键生成审计底稿', enabled: true },
        audit_sme: { label: '财审·小企准则小微', icon: '📋', placeholder: '上传全套资料，一键生成审计底稿', enabled: true },
        audit_sme_medium: { label: '财审·小企准则中小', icon: '📋', placeholder: '上传全套资料，一键生成审计底稿', enabled: true },
        audit_npo: { label: '财审·非营利', icon: '📋', placeholder: '上传全套资料，一键生成审计底稿', enabled: true },
        audit_demo: { label: '财审·演示', icon: '📋', placeholder: '上传全套资料，一键生成审计底稿', enabled: true },
        audit_non_listed: { label: '财审·非上市', icon: '📋', placeholder: '上传全套资料，一键生成审计底稿', enabled: true, devOnly: true },
        audit_listed: { label: '财审·上市', icon: '📋', placeholder: '上传全套资料，一键生成审计底稿', enabled: true, devOnly: true },
        // 全球化准则（待开发）
        audit_hk_ifrs: { label: 'HK-IFRS', icon: '🇭🇰', placeholder: '香港会计准则 HK-IFRS — 待开发', enabled: false, devOnly: true },
        audit_us_gaap: { label: 'US GAAP', icon: '🇺🇸', placeholder: '美国通用会计准则 US GAAP — 待开发', enabled: false, devOnly: true },
        audit_sg_sfrs: { label: 'SG-SFRS', icon: '🇸🇬', placeholder: '新加坡财务报告准则 SG-SFRS — 待开发', enabled: false, devOnly: true },
        audit_au_aasb: { label: 'AU AASB', icon: '🇦🇺', placeholder: '澳大利亚会计准则 AU AASB — 待开发', enabled: false, devOnly: true },
        audit_ifrs: { label: 'IFRS', icon: '🌐', placeholder: '国际财务报告准则 IFRS — 待开发', enabled: false, devOnly: true },
        tax: { label: '税审', icon: '💰', placeholder: '上传财务资料，一键生成汇算清缴底稿', enabled: true },
        audit_and_tax: { label: '增值·财税联审', icon: '📋💰', placeholder: '上传全套财务资料+所得税申报表，一键生成财审+税审底稿（旗舰版专属）', enabled: true, requiresPlan: 'TEAM' },
        rd: { label: '研发', icon: '🔬', placeholder: '上传资料清单、个税表、社保表，生成研发辅助台账', enabled: true },
        report_layout: { label: '排版', icon: '📐', placeholder: '上传财审报告xlsx，自动排版优化并导出PDF', enabled: true },
        consolidation: { label: '增值·总分合并财审', icon: '🏢', placeholder: '上传总分公司各主体财务资料ZIP包，一键生成总分合并财审底稿（旗舰版专属）', enabled: true, requiresPlan: 'TEAM' },
        consolidation_parent_sub: { label: '合并', icon: '🏢', placeholder: '集团母子合并审计 · 六步独立生命周期', enabled: true, devOnly: true },
        tools: { label: '工具', icon: '🔧', placeholder: '财务小工具箱 — 证券流水、汇率查询、使用权资产等独立工具', enabled: true, isTools: true },
        // hitech: { label: '高新', icon: '🏆', placeholder: '高新技术企业认定专项审计（即将上线）', enabled: false }, // 暂时隐藏
    },

    bindServiceModePills() {
        const isLocal = window.CONFIG?.isLocalDev || window.OpenCPAiConfig?.isLocalDev;
        const devOnlySet = window.CONFIG?.DEV_ONLY_FEATURES || window.OpenCPAiConfig?.DEV_ONLY_FEATURES || new Set();
        document.querySelectorAll('.svc-mode-btn').forEach(btn => {
            const mode = btn.dataset.mode;
            // 🧪 devOnly 功能：非本地环境直接隐藏按钮
            if (mode && devOnlySet.has(mode) && !isLocal) {
                btn.style.display = 'none';
                return;
            }
            btn.addEventListener('click', () => {
                const mode = btn.dataset.mode;
                if (!mode) return;
                const config = this.SERVICE_MODE_CONFIG[mode];
                if (!config?.enabled) {
                    this.showToast?.(`🚧 ${config?.label || mode} 功能即将上线，敬请期待！`);
                    return;
                }

                // ⚠️ 合并（8母子）：旧 workbench 已废弃，走正常欢迎页流程即可。

                const state = window.ChatState?.state || window.ChatPage?.state;
                const currentMode = state?.serviceMode || 'consult';

                // 已经是当前模式
                if (mode === currentMode) {
                    this.showWelcomeMode();
                    return;
                }

                // ⭐ 有内容（消息/文件/任务）→ 保存当前会话到历史，然后开始新会话
                // 即使 isProcessing=true 也允许切换，后端任务独立运行，稍后可从历史记录找回
                const hasContent = state && (
                    (state.messages && state.messages.length > 0) ||
                    (state.uploadedFiles && state.uploadedFiles.length > 0) ||
                    state.taskId
                );

                if (hasContent) {
                    const wasProcessing = state?.isProcessing;
                    console.log(`[ChatInput] 切换模式 ${currentMode} → ${mode}，保存当前会话${wasProcessing ? '（后端任务继续运行）' : ''}`);
                    this.resetChat(mode);  // 保存到历史 + 清空视图 + 跳转到目标模式欢迎页
                } else {
                    // 无内容（纯欢迎页状态）→ 直接切换模式
                    this.setServiceMode(mode);
                    this.showWelcomeMode();
                }
            });
        });
    },

    setServiceMode(mode) {
        const config = this.SERVICE_MODE_CONFIG[mode];
        if (!config) return;

        // 更新按钮激活状态
        document.querySelectorAll('.svc-mode-btn').forEach(btn => {
            btn.classList.toggle('active', btn.dataset.mode === mode);
        });

        // 更新全局状态
        const state = window.ChatState?.state || window.ChatPage?.state;
        if (state) {
            state.serviceMode = mode;
        }

        // 更新输入框placeholder
        if (this.$input) {
            this.$input.placeholder = config.placeholder;
        }

        // ⭐ 切换欢迎页内容（咨询模式 vs 底稿模式）
        this.updateWelcomeContent(mode);

        console.log(`[ChatInput] 服务模式切换: ${mode} (${config.label})`);
    },

    // ========== 模式引导语配置 ==========
    WELCOME_MODE_DESC: {
        consult: '<span class="text-blue-400">OpenCPAi</span> 智能辅助审计助手，懂审计，更懂你',
        preaudit: '<span class="text-blue-400">OpenCPAi</span> 智能助手，陪你高效完成审计底稿',
        audit: '<span class="text-blue-400">OpenCPAi</span> 智能助手，陪你高效完成审计底稿',
        audit_sme: '<span class="text-blue-400">OpenCPAi</span> 智能助手，小企业会计准则财审底稿',
        audit_npo: '<span class="text-blue-400">OpenCPAi</span> 智能助手，民办非营利组织财审底稿',
        audit_demo: '<span class="text-blue-400">OpenCPAi</span> 智能助手，简易演示模式',
        audit_medium: '<span class="text-blue-400">OpenCPAi</span> 智能助手，中小企业财审底稿',
        audit_non_listed: '<span class="text-blue-400">OpenCPAi</span> 智能助手，非上市公司财审底稿',
        audit_listed: '<span class="text-blue-400">OpenCPAi</span> 智能助手，上市公司财审底稿',
        tax: '<span class="text-blue-400">OpenCPAi</span> 智能助手，陪你高效完成税审底稿',
        audit_and_tax: '<span class="text-blue-400">OpenCPAi</span> 智能助手，财审+税审一次搞定',
        rd: '<span class="text-blue-400">OpenCPAi</span> 智能助手，一键生成研发费加计扣除辅助台账',
        report_layout: '<span class="text-blue-400">OpenCPAi</span> 智能助手，财审报告一键排版 + PDF导出',
        consolidation: '<span class="text-blue-400">OpenCPAi</span> 智能助手，一键完成总分合并财审底稿',
        consolidation_parent_sub: '<span class="text-blue-400">OpenCPAi</span> 智能助手，集团母子合并审计 · 六步独立流水',
        tools: '财务小工具箱 — 独立专项工具，精准高效',
    },

    // ========== 切换欢迎页内容 ==========
    updateWelcomeContent(mode) {
        const isConsult = this.SERVICE_MODE_CONFIG[mode]?.isConsult;
        const isRD = (mode === 'rd');
        const isReportLayout = (mode === 'report_layout');
        const isConsolidation = (mode === 'consolidation' || mode === 'consolidation_parent_sub');
        const isTools = (mode === 'tools');
        // 所有 audit* 子模式都归入 workpaper
        const isWorkpaper = !isConsult && !isRD && !isReportLayout && !isConsolidation && !isTools;

        const $consultWelcome = document.getElementById('welcome-consult');
        const $workpaperWelcome = document.getElementById('welcome-workpaper');
        const $rdWelcome = document.getElementById('welcome-rd');
        const $reportLayoutWelcome = document.getElementById('welcome-report-layout');
        const $consolidationWelcome = document.getElementById('welcome-consolidation');
        const $toolsWelcome = document.getElementById('welcome-tools');

        if ($consultWelcome) $consultWelcome.classList.toggle('hidden', !isConsult);
        if ($workpaperWelcome) $workpaperWelcome.classList.toggle('hidden', !isWorkpaper);
        if ($rdWelcome) $rdWelcome.classList.toggle('hidden', !isRD);
        if ($reportLayoutWelcome) $reportLayoutWelcome.classList.toggle('hidden', !isReportLayout);
        if ($consolidationWelcome) $consolidationWelcome.classList.toggle('hidden', !isConsolidation);
        if ($toolsWelcome) $toolsWelcome.classList.toggle('hidden', !isTools);

        // ⭐ 更新模式引导语
        const $modeDesc = document.getElementById('welcome-mode-desc');
        if ($modeDesc) {
            $modeDesc.innerHTML = this.WELCOME_MODE_DESC[mode] || this.WELCOME_MODE_DESC.consult;
        }

        // ⭐ 合并预审检查报告：卡片模式，由 showTaskCard 在聊天流中渲染
        // (不再在欢迎页渲染，改为 bindServiceModePills / resetChat 中调用 showTaskCard)

        // 底稿模式内：按 mode 显示对应步骤指引+药丸
        if (isWorkpaper) {
            ['preaudit', 'audit', 'tax', 'audit_and_tax'].forEach(m => {
                const $pills = document.getElementById(`wp-pills-${m}`);
                if ($pills) $pills.classList.toggle('hidden', mode !== m);
            });
            // 新的 audit 子模式也显示 audit 的步骤指引
            const auditSubModes = ['audit_sme', 'audit_sme_medium', 'audit_npo', 'audit_demo', 'audit_medium', 'audit_non_listed', 'audit_listed',
                'audit_hk_ifrs', 'audit_us_gaap', 'audit_sg_sfrs', 'audit_au_aasb', 'audit_ifrs'];
            if (auditSubModes.includes(mode)) {
                const $auditPills = document.getElementById('wp-pills-audit');
                if ($auditPills) $auditPills.classList.remove('hidden');
            }
            // Quick Actions 玻璃卡片：audit主模式和audit子模式均隐藏，其余显示
            const $quickActions = document.getElementById('wp-quick-actions');
            if ($quickActions) {
                const hideQuickActions = mode === 'audit' || auditSubModes.includes(mode);
                $quickActions.classList.toggle('hidden', hideQuickActions);
            }
            // 财审分类网格：audit 主模式和子模式均显示
            const $auditTypeGrid = document.getElementById('audit-type-pills-grid');
            if ($auditTypeGrid) {
                $auditTypeGrid.classList.toggle('hidden', mode !== 'audit' && !auditSubModes.includes(mode));
            }
        }
    },

    getServiceMode() {
        const state = window.ChatState?.state || window.ChatPage?.state;
        return state?.serviceMode || 'audit';
    },

    // ========== 新任务状态准备 ==========
    /**
     * 为新任务准备干净状态：保存旧会话 + 清空全局状态 + 清空UI
     * 所有 showTaskCard() 入口必须先调用此方法，防止文件/任务跨会话串漏
     * @param {string} [targetMode] - 目标服务模式（可选，传入则同时切换模式）
     */
    prepareForNewTask(targetMode) {
        const state = window.ChatPage?.state;

        // ⭐ 先保存当前会话到历史记录（只有实际有内容时才保存）
        const hasContent = state && (
            (state.messages && state.messages.length > 0) ||
            (state.uploadedFiles && state.uploadedFiles.length > 0) ||
            state.taskId
        );

        if (hasContent && window.ChatSidebar?.saveCurrentSession) {
            window.ChatSidebar.saveCurrentSession();
            console.log('[ChatInput] prepareForNewTask: 已保存当前会话');
        }

        // 清空全局状态
        if (state) {
            state.messages = [];
            state.uploadedFiles = [];
            state.taskId = null;
            state.sessionId = null;
            state.pipelineType = null;
            state.companyName = '';
            state.auditDate = '';
            state.isProcessing = false;
        }

        // 清空消息容器
        const $mc = document.getElementById('messages-container');
        if ($mc) $mc.innerHTML = '';

        // 更新文件UI
        this.updateUploadedFilesUI();

        // 清空文件暂存区
        this._stagingFiles = [];
        this._stagingActive = false;
        document.getElementById('staging-area')?.remove();

        // 可选：同时切换服务模式
        if (targetMode) this.setServiceMode(targetMode);
    },

    // ========== 重置聊天 ==========
    /**
     * 重置聊天状态，保存当前会话后清空消息，切换到目标模式的欢迎页
     * @param {string} targetMode - 目标服务模式，默认 'consult'（咨询）
     */
    resetChat(targetMode = 'consult') {
        this.prepareForNewTask(targetMode);
        this.showWelcomeMode();
    },

    // ========== 界面模式切换 ==========
    showChatMode() {
        document.getElementById('welcome-screen')?.classList.add('hidden');
        document.getElementById('messages-container')?.classList.remove('hidden');
    },

    // ========== 排版转换器 → 已迁移到 chat-layout.js ==========

    showWelcomeMode() {
        document.getElementById('welcome-screen')?.classList.remove('hidden');
        document.getElementById('messages-container')?.classList.add('hidden');
    },

    // ========== 思考计时指示器 (Gemini 风格) ==========
    _thinkingStartTime: null,
    _thinkingTimerInterval: null,
    _thinkingDuration: 0,

    showTypingIndicator() {
        const $messagesContainer = document.getElementById('messages-container');
        if (!$messagesContainer) return;

        // 记录开始时间
        this._thinkingStartTime = performance.now();
        this._thinkingDuration = 0;

        const indicator = document.createElement('div');
        indicator.id = 'typing-indicator';
        indicator.className = 'message-fade-in flex gap-3 items-start';
        indicator.innerHTML = `
            ${ChatUI.avatar({ innerClass: 'thinking-avatar' })}
            <div class="flex flex-col gap-1.5">
                <div class="thinking-bubble rounded-2xl rounded-tl-sm px-4 py-3 flex items-center gap-3 border border-white/5">
                    <div class="flex items-center gap-1.5">
                        <span class="typing-dot typing-dot-glow w-2 h-2 rounded-full"></span>
                        <span class="typing-dot typing-dot-glow w-2 h-2 rounded-full"></span>
                        <span class="typing-dot typing-dot-glow w-2 h-2 rounded-full"></span>
                    </div>
                    <span class="thinking-text">审小智思考中</span>
                    <span class="thinking-timer" id="thinking-timer" title="思考耗时">0.0s</span>
                </div>
            </div>
        `;
        $messagesContainer.appendChild(indicator);
        window.ChatMessages?.scrollToBottom?.();

        // 启动计时器 (每 100ms 更新)
        const timerEl = indicator.querySelector('#thinking-timer');
        this._thinkingTimerInterval = setInterval(() => {
            const elapsed = (performance.now() - this._thinkingStartTime) / 1000;
            this._thinkingDuration = elapsed;
            if (timerEl) {
                timerEl.textContent = elapsed < 10
                    ? `${elapsed.toFixed(1)}s`
                    : `${elapsed.toFixed(0)}s`;
            }
        }, 100);
    },

    hideTypingIndicator() {
        // 停止计时器
        if (this._thinkingTimerInterval) {
            clearInterval(this._thinkingTimerInterval);
            this._thinkingTimerInterval = null;
        }
        // 记录最终耗时
        if (this._thinkingStartTime) {
            this._thinkingDuration = (performance.now() - this._thinkingStartTime) / 1000;
        }
        document.getElementById('typing-indicator')?.remove();
    },

    /**
     * 获取上次思考耗时（秒），用于在回复消息上显示
     */
    getLastThinkingDuration() {
        return this._thinkingDuration;
    },

    // ========== 快速预审检查报告流程 (委托 PreauditModule) ==========
    startQuickPreauditFlow() {
        if (window.PreauditModule?.startFlow) {
            window.PreauditModule.startFlow();
        } else {
            console.warn('[ChatInput] PreauditModule 未加载');
            this._startUploadFlowForMode('preaudit', '📝 生成检查报告');
        }
    },

    // ========== 文件卡片内嵌操作按钮 — 咨询模式专用 ==========

    /**
     * 在识别卡片底部嵌入操作按钮（基于流水线输入数据源要求）
     * 规则：只展示当前文件能进入的流水线；标签精简（2-4字）
     */
    _showFileCardActions(classifiedFiles) {
        const card = document.getElementById('unified-file-card');
        if (!card) return;

        const state = window.ChatPage?.state || {};
        const uploadedFiles = state.uploadedFiles || [];
        const fileNames = uploadedFiles.map(f => f.name || '');
        const fileCats = uploadedFiles.map(f => f.category || '');

        const cf = classifiedFiles;
        const hasBalance = !!cf.balance;
        const hasJournal = !!cf.journal;
        const hasStatement = cf.statement && cf.statement.length > 0;
        const hasTaxAnnual = !!cf.income_tax_annual;
        const hasPdf = fileNames.some(n => /\.pdf$/i.test(n));
        const hasXlsx = fileNames.some(n => /\.xlsx?$/i.test(n));
        const hasRDFiles = fileNames.some(n => /研发|加计扣除|工时|人员费用/.test(n));
        const hasReportLayoutFile = fileNames.some(n => /【财审报告】.*\.xlsx?$/i.test(n));
        const hasPriorReport = !!cf.prior_report;
        const hasZip = fileNames.some(n => /\.zip$/i.test(n));
        // 报告复核需要两份PDF（当年+上年），计算审计报告类PDF数量
        const auditPdfCount = uploadedFiles.filter(f =>
            /\.pdf$/i.test(f.name || '') &&
            (/审计|报告/.test(f.name || '') || ['audit_report', 'prior_report', 'audit'].includes(f.category))
        ).length;

        // ⭐ 基于流水线输入数据源要求，只展示可用操作；标签精简
        const actions = [];

        // — 核心审计流水线 —
        if (hasBalance) actions.push({ mode: 'preaudit', icon: '🔍', label: '预审' });
        if (hasBalance) actions.push({ mode: 'audit', icon: '📊', label: '财审' });
        if (hasTaxAnnual && hasBalance) actions.push({ mode: 'tax', icon: '💰', label: '税审' });
        if (hasRDFiles) actions.push({ mode: 'rd', icon: '🔬', label: '研发费' });

        // — 清洗（按实际文件类型细分） —
        if (hasBalance) actions.push({ mode: 'clean', icon: '🧹', label: '清洗余额表' });
        if (hasJournal) actions.push({ mode: 'clean', icon: '🧹', label: '清洗序时账' });
        if (hasStatement) actions.push({ mode: 'clean', icon: '🧹', label: '清洗报表' });

        // — 报告相关 —
        if (hasPdf) actions.push({ mode: 'report_parse', icon: '📑', label: '解析报告' });
        if (auditPdfCount >= 2) actions.push({ mode: 'report_review', icon: '✅', label: '复核报告' });
        if (hasReportLayoutFile || (!hasBalance && hasXlsx))
            actions.push({ mode: 'report_layout', icon: '📐', label: '排版' });

        // — 合并审计 —
        if (hasZip || (hasBalance && uploadedFiles.length >= 3))
            actions.push({ mode: 'consolidation', icon: '🏢', label: '总分合并财审' });

        // 兜底：无任何可用操作 → 根据文件类型给合理选项
        if (actions.length === 0) {
            if (hasPdf) actions.push({ mode: 'report_parse', icon: '📑', label: '解析报告' });
            else if (hasXlsx) actions.push({ mode: 'report_layout', icon: '📐', label: '排版' });
            else actions.push({ mode: 'clean', icon: '🧹', label: '清洗' });
        }

        const buttonsHtml = actions.map(a =>
            `<button onclick="ChatInput._onFileCardAction('${a.mode}')" class="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.06] hover:border-violet-400/30 text-xs text-gray-400 hover:text-white transition-all">
                <span>${a.icon}</span> ${a.label}
            </button>`
        ).join('');

        const actionsHtml = `<div id="file-card-actions" class="flex flex-wrap items-center gap-2 px-4 py-3" style="border-top:1px solid rgba(255,255,255,0.06)">
            <span class="text-[10px] text-gray-600 mr-1">选择操作</span>
            ${buttonsHtml}
        </div>`;

        card.insertAdjacentHTML('beforeend', actionsHtml);

        // 更新输入框提示
        if (this.$input) {
            this.$input.placeholder = '也可以直接输入：帮我预审 / 做财审 / 清洗余额表...';
        }

        const $container = document.getElementById('messages-container');
        if ($container) $container.scrollTo({ top: $container.scrollHeight, behavior: 'smooth' });

        console.log(`[ChatInput] 卡片嵌入操作按钮: [${actions.map(a => a.mode).join(', ')}]`);
    },

    /**
     * 卡片操作按钮点击 — 路由到对应流水线
     */
    _onFileCardAction(mode) {
        // 移除按钮栏
        document.getElementById('file-card-actions')?.remove();

        // 通过 IntentRouter 路由
        if (window.IntentRouter?.routeToModule) {
            window.IntentRouter.routeToModule(mode, { userMessage: `用户选择: ${mode}` });
        } else {
            // 降级：直接走确认卡
            this.setServiceMode(mode);
            const state = window.ChatPage?.state || {};
            if (state.uploadedFiles?.length > 0) {
                const cf = window.FileStaging?.buildClassifiedFiles?.(state.uploadedFiles) || {};
                const showFn = window.ChatResult?.showFileCardsUI || window.ChatPage?.showFileCardsUI;
                if (showFn) showFn(cf, { pipelineType: mode });
            }
        }
    },

    // ========== 通用：按服务模式启动上传流程 ==========
    _startUploadFlowForMode(mode, userMsg) {
        const state = window.ChatPage?.state || {};

        // 切换到聊天模式
        this.showChatMode();

        // 添加用户消息
        if (window.ChatMessages?.addMessage) {
            window.ChatMessages.addMessage(userMsg, 'user');
        }

        // 检查是否已上传文件
        if (!state.uploadedFiles || state.uploadedFiles.length === 0) {
            if (window.ChatMessages?.addMessage) {
                // ⭐ 根据模式显示不同的文件提示
                const uploadHint = (mode === 'rd')
                    ? (() => {
                        const scenario = this.getRDScenarioConfig();
                        return `🔬 **请先上传${scenario.label}所需资料**\n\n` +
                            `${scenario.requiredInputsHint}\n\n` +
                            '推荐资料：\n' +
                            '• 📋 资料清单\n' +
                            '• 📒 研发序时账\n' +
                            '• 💰 个税申报表（工时版全套建议12个月）\n' +
                            '• 🏥 社保申报表（工时版全套建议12个月）\n' +
                            '• 🏦 公积金明细（如有）\n' +
                            '• 🏭 折旧/摊销明细（如有）\n\n' +
                            '点击左下角📎按钮上传文件。';
                    })()
                    : '📤 **请先上传文件**\n\n至少上传科目余额表：\n\n' +
                    '• 📊 科目余额表（必填）\n' +
                    '• 📋 序时账（可选）\n' +
                    '• 📑 财务报表（可选）\n' +
                    '• 📄 上年审计报告PDF（可选）\n\n' +
                    '点击左下角📎按钮上传文件。';
                window.ChatMessages.addMessage(uploadHint, 'assistant');
            }

            // 记住用户意图：上传后自动进入对应流程
            if (state) {
                state.pendingPipelineType = mode;
            }

            // 打开文件选择
            setTimeout(() => {
                this.$fileInput?.click();
            }, 500);
            return;
        }

        // 已有文件 → 用完整的文件卡片流程
        const classifiedFiles = this._buildClassifiedFiles(state.uploadedFiles);
        if (window.ChatPage?.showFileCardsUI) {
            window.ChatPage.showFileCardsUI(classifiedFiles, { pipelineType: mode });
        }
    },

    // ========== 从 uploadedFiles 构建分类结构 ==========
    _buildClassifiedFiles(uploadedFiles) {
        // 委托 FileStaging 模块
        if (window.FileStaging?.buildClassifiedFiles) {
            return window.FileStaging.buildClassifiedFiles(uploadedFiles);
        }
        // 降级：内联最小化实现
        const classified = { balance: null, journal: null, statement: [], prior_report: null, income_tax_annual: null, income_tax_quarterly: null, vat_return: null };
        (uploadedFiles || []).forEach(f => {
            const cat = f.category, name = f.name || f.filename || '未知文件';
            if (cat === 'balance') classified.balance = name;
            else if (cat === 'journal') classified.journal = name;
            else if (['financial', 'statement', 'balance_sheet', 'profit_statement', 'cash_flow', 'statement_bs', 'statement_is', 'statement_cf'].includes(cat)) classified.statement.push(name);
            else if (['audit_report', 'prior_report', 'audit'].includes(cat)) classified.prior_report = name;
            else if (cat === 'income_tax_annual') classified.income_tax_annual = name;
            else if (cat === 'income_tax_quarterly') classified.income_tax_quarterly = name;
            else if (cat === 'vat_return') classified.vat_return = name;
        });
        return classified;
    },

    // 执行快速预审 (委托 PreauditModule)
    async executeQuickPreaudit() {
        if (window.PreauditModule?.execute) {
            await window.PreauditModule.execute();
        } else {
            console.warn('[ChatInput] PreauditModule 未加载');
        }
    },

    // ========== 文档清洗流程 (委托 CleanModule) ==========
    startCleanDocumentFlow() {
        if (window.CleanModule?.startFlow) {
            window.CleanModule.startFlow();
        } else {
            console.warn('[ChatInput] CleanModule 未加载, 降级提示');
            this.showChatMode();
            window.ChatMessages?.addMessage?.('❌ 清洗模块未加载，请刷新页面重试', 'assistant');
        }
    },

    showCleanDocumentConfirmCard(state) {
        if (window.CleanModule?.showConfirmCard) {
            window.CleanModule.showConfirmCard(state);
        } else {
            console.warn('[ChatInput] CleanModule.showConfirmCard 未加载');
        }
    },

    async executeCleanDocument() {
        if (window.CleanModule?.execute) {
            await window.CleanModule.execute();
        } else {
            console.warn('[ChatInput] CleanModule.execute 未加载');
        }
    },

    // 获取文件类型图标
    getFileIcon(category) {
        const icons = {
            'balance': '📊',
            'journal': '📋',
            'statement': '📑',
            'statement_bs': '📑',
            'statement_is': '📑',
            'statement_cf': '📑',
            'balance_sheet': '📑',
            'profit_statement': '📑',
            'cash_flow': '📑',
            'report': '📄',
            'audit_report': '📄',
            'prior_report': '📄',
            'bank_statement': '🏦',
            'vat_return': '🏛️',
            'tax_certificate': '🏛️',
            'income_tax_annual': '🏛️',
            'income_tax_quarterly': '🏛️',
            'tax_payment_certificate': '🏛️',
            // 辅助明细清单
            'payroll': '👥',
            'schedule_fixed_assets': '🏭',
            'schedule_intangible': '💡',
            'schedule_prepaid': '🗂️',
            'schedule_inventory': '📦',
            'schedule_receivable': '💳',
            'schedule_payable': '💰',
            'schedule_other': '🗃️',
            'other': '📁'
        };
        return icons[category] || '📁';
    },

    // ========== Toast 提示 ==========
    showToast(message, duration = 2500) {
        // 优先用全局已有的 showToast
        if (window.ChatAuth?.showToast) {
            window.ChatAuth.showToast(message);
            return;
        }
        // fallback: 简易 toast
        const el = document.createElement('div');
        el.textContent = message;
        Object.assign(el.style, {
            position: 'fixed', bottom: '100px', left: '50%', transform: 'translateX(-50%)',
            padding: '10px 24px', borderRadius: '12px', fontSize: '14px', zIndex: '9999',
            background: 'rgba(30,30,46,0.95)', color: '#fff', border: '1px solid rgba(255,255,255,0.15)',
            boxShadow: '0 8px 24px rgba(0,0,0,0.4)', transition: 'opacity 0.3s'
        });
        document.body.appendChild(el);
        setTimeout(() => { el.style.opacity = '0'; setTimeout(() => el.remove(), 300); }, duration);
    },

    // ========== 合同生成交互方法（已迁移到 contract-module.js，这里保留代理供旧 HTML onclick 使用）==========

    /** @deprecated 使用 ContractModule._typesCache */
    _contractTypesCache: null,

    /** @deprecated → ContractModule._loadTypes */
    async _loadContractTypes() {
        return window.ContractModule?._loadTypes(this.backendUrl) ?? null;
    },

    /** @deprecated → ContractModule._amountToChinese */
    _amountToChinese(n) { return window.ContractModule?._amountToChinese(n) ?? ''; },

    /** @deprecated → ContractModule._escAttr */
    _escAttr(s) { return window.ContractModule?._escAttr(s) ?? String(s || ''); },

    /**
     * 显示合同任务卡片（代理到 ContractModule.showTaskCard）
     * 欢迎页按钮 onclick 和后端 contract_task_card 回调均使用此入口。
     * @param {Object|null} prefillData - 预填数据，null 表示空白表单
     */
    async showContractTaskCard(prefillData) {
        console.log('[合同] showContractTaskCard → ContractModule, prefill:', prefillData);
        if (window.ContractModule) {
            await window.ContractModule.showTaskCard(prefillData);
            return;
        }
        // ContractModule 未加载时的兜底
        this.showChatMode();
        window.ChatMessages?.addMessage?.('⚠️ 合同模块未加载，请刷新页面重试。', 'assistant');
    },

    /**
     * 显示科目余额表清洗卡片（代理到 BalanceCleanModule.showTaskCard）
     * 欢迎页药丸按钮 onclick 可选调用此入口。
     */
    showBalanceCleanTaskCard() {
        console.log('[清洗] showBalanceCleanTaskCard → BalanceCleanModule');
        if (window.BalanceCleanModule) {
            window.BalanceCleanModule.showTaskCard();
            return;
        }
        this.showChatMode();
        window.ChatMessages?.addMessage?.('⚠️ 清洗模块未加载，请刷新页面重试。', 'assistant');
    },

    /**
     * 显示清洗全量发票明细卡片（代理到 InvoiceCleanModule.showTaskCard）
     */
    showInvoiceCleanTaskCard() {
        console.log('[发票清洗] showInvoiceCleanTaskCard → InvoiceCleanModule');
        if (window.InvoiceCleanModule) {
            window.InvoiceCleanModule.showTaskCard();
            return;
        }
        this.showChatMode();
        window.ChatMessages?.addMessage?.('⚠️ 发票清洗模块未加载，请刷新页面重试。', 'assistant');
    },

    /**
     * 显示明细账转科目余额表卡片（代理到 LedgerToTBModule.showTaskCard）
     */
    showLedgerToTBTaskCard() {
        console.log('[转换] showLedgerToTBTaskCard → LedgerToTBModule');
        if (window.LedgerToTBModule) {
            window.LedgerToTBModule.showTaskCard();
            return;
        }
        this.showChatMode();
        window.ChatMessages?.addMessage?.('⚠️ 明细账转换模块未加载，请刷新页面重试。', 'assistant');
    },

    // ========== 合同方法已迁移到 contract-module.js ==========
};

// ========== 全局函数（向后兼容） ==========
window.removeFile = (index) => ChatInput.removeFile(index);
window.addMoreFiles = () => {
    if (window.ChatMessages?.addMessage) {
        window.ChatMessages.addMessage('请继续上传文件，完成后点击「启动OpenCPAi引擎生成审计底稿」', 'assistant');
    }
};
window.startEngineDirectly = () => ChatInput.startPipelineDirectly();
window.proceedToStep2 = () => ChatInput.startPipelineDirectly();

// ========== 暴露到全局 ==========
if (typeof window !== 'undefined') {
    window.ChatInput = ChatInput;
}
