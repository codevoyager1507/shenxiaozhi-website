/**
 * OpenCPAi 审计任务确认模块
 * audit-confirm.js
 * ================================
 * 职责：
 *   1. showFileCardsUI() — 文件分类确认卡 + 任务参数表单
 *   2. preloadCompanyInfo() — AI识别公司名/审计日期
 *   3. _renderFirmSelector() — 多事务所下拉选择器
 *   4. confirmAndStart() — 确认参数 → 启动引擎
 *   5. updateFileChips() — 补传文件后更新卡片状态
 *
 * 依赖：
 *   - window.ChatMessages
 *   - window.ChatState / window.ChatPage (state)
 *   - window.ChatPipeline (start/startPreaudit/startTaxAudit/startRDPipeline)
 *   - window.ChatSidebar
 *   - window.utils.fetchWithAuth()
 * ================================
 */

const AuditConfirm = {

    get backendUrl() {
        return window.CONFIG?.backendUrl || '';
    },

    // ========== 文件卡片UI ==========
    showFileCardsUI(classifiedFiles, options = {}) {
        console.log('[AuditConfirm] showFileCardsUI', { pipelineType: options.pipelineType });
        const { readOnly = false, pipelineType = 'audit' } = options;
        const state = window.ChatState?.state || window.ChatPage?.state;
        if (state) state.pipelineType = pipelineType;

        // 排版模式跳过任务确认卡
        if (pipelineType === 'report_layout') {
            console.log('[AuditConfirm] report_layout 模式跳过任务确认卡');
            return;
        }

        // 隐藏输入框上方文件 Chips
        const uploadedFilesEl = document.getElementById('uploaded-files');
        if (uploadedFilesEl) uploadedFilesEl.classList.add('hidden');

        const hasBalance = classifiedFiles.balance !== null;
        const hasFiles = state?.uploadedFiles?.length > 0;
        const settings = window.ChatState?.loadUserSettings?.() || window.ChatPage?.loadUserSettings?.() || {};
        const displayAuditDate = readOnly ? (state?.auditDate || settings.defaultAuditDate || '2024/12/31') : (settings.defaultAuditDate || '2024/12/31');
        const disabledAttr = readOnly ? 'disabled' : '';
        const readOnlyOpacity = readOnly ? 'opacity-60 pointer-events-none' : '';
        const inputBg = readOnly ? 'bg-white/5 text-gray-400' : 'bg-white/10 text-white';

        const _isRdLike = pipelineType === 'rd';
        const _isRdTaxCert = pipelineType === 'rd_tax_cert';
        const _isRdSpecialAudit = pipelineType === 'rd_special_audit';
        const _isHightech = pipelineType === 'hightech_audit';
        // rd_tax_cert / rd_special_audit：按 5 种文件类型逐一匹配，计算已识别类数
        const _rdTaxCertTypeCount = _isRdTaxCert ? [
            state?.uploadedFiles?.some(f => /财务报表|资产负债|利润表/.test(f.name)),
            state?.uploadedFiles?.some(f => /余额表|科目余额|余额/.test(f.name)),
            state?.uploadedFiles?.some(f => /序时|凭证/.test(f.name)),
            state?.uploadedFiles?.some(f => /研发费用台账|研发台账|台账/.test(f.name)),
            state?.uploadedFiles?.some(f => /项目情况|研发项目/.test(f.name)),
        ].filter(Boolean).length : 0;
        const _rdSpecialAuditTypeCount = _isRdSpecialAudit ? [
            state?.uploadedFiles?.some(f => /财务报表|资产负债|利润表/.test(f.name)),
            state?.uploadedFiles?.some(f => /余额表|科目余额|余额/.test(f.name)),
            state?.uploadedFiles?.some(f => /序时|凭证/.test(f.name)),
            state?.uploadedFiles?.some(f => /项目情况|研发项目/.test(f.name)),
            state?.uploadedFiles?.some(f => /立项|项目书/.test(f.name)),
        ].filter(Boolean).length : 0;
        // hightech_audit：按 9 类资料逐一匹配
        const _hightechHas = (re) => state?.uploadedFiles?.some(f => re.test(f.name)) || false;
        const _hightechTypes = _isHightech ? {
            audit3y: _hightechHas(/审计报告|财审|财务审计/),
            incomeTax3y: _hightechHas(/所得税.*申报|纳税申报|企业所得税年度/),
            rdLedger3y: _hightechHas(/研发.{0,4}辅助账|研发.{0,4}台账|研发费用台账/),
            productSales: _hightechHas(/高新.*产品|产品.*收入|产品收入台账|PS表/),
            rdProject: _hightechHas(/研发项目|项目情况表|RD表/),
            ip: _hightechHas(/知识产权|知识产权汇总|专利|软著|著作权|商标|证书复印件/),
            personnel: _hightechHas(/人员|科技人员|研发人员/),
            misc: _hightechHas(/资料清单|章程|劳动合同|营业执照|认定证书|发票|合同|增值税/),
        } : null;
        const _hightechTypeCount = _isHightech
            ? Object.values(_hightechTypes).filter(Boolean).length
            : 0;
        const typeCount = _isRdTaxCert ? _rdTaxCertTypeCount
            : _isRdSpecialAudit ? _rdSpecialAuditTypeCount
                : _isHightech ? _hightechTypeCount
                    : _isRdLike ? (state?.uploadedFiles?.length || 0)
                        : [
                            classifiedFiles.balance, classifiedFiles.journal,
                            classifiedFiles.statement?.length > 0, classifiedFiles.prior_report,
                            classifiedFiles.income_tax_annual, classifiedFiles.income_tax_quarterly,
                            classifiedFiles.vat_return
                        ].filter(Boolean).length;
        const totalTypes = (_isRdTaxCert || _isRdSpecialAudit) ? 5
            : _isHightech ? 8
                : _isRdLike ? (state?.uploadedFiles?.length || 0) : 7;

        const renderFileChip = (label, fileData, isRequired, icon) => {
            const hasFile = fileData != null && (Array.isArray(fileData) ? fileData.length > 0 : true);
            if (hasFile) {
                return `<div class="rounded-lg p-2 text-center bg-green-500/20 border border-green-500/30">
                    <div class="text-lg mb-0.5">${icon}</div>
                    <div class="text-xs text-green-300 font-medium">${label}</div>
                </div>`;
            }
            return `<div class="rounded-lg p-2 text-center ${isRequired ? 'bg-amber-500/8 border border-amber-500/20' : 'bg-white/5 border border-white/10'}">
                <div class="text-lg mb-0.5 opacity-40">${icon}</div>
                <div class="text-xs ${isRequired ? 'text-amber-400/70' : 'text-gray-500'}">${label}</div>
                ${isRequired ? '<div class="text-xs text-amber-500/50">必填</div>' : ''}
            </div>`;
        };

        const _rdType = (_isRdLike || _isRdTaxCert || _isRdSpecialAudit) ? (window.ChatInput?.getRDScenarioConfig?.()?.rdType || 'ratio') : '';
        const _isRatio = _rdType === 'ratio';
        const hightechChipsHtml = _isHightech ? `
                <div class="grid grid-cols-4 gap-2">
                    ${renderFileChip('3年财审报告', _hightechTypes.audit3y ? true : null, true, '📊')}
                    ${renderFileChip('3年所得税申报', _hightechTypes.incomeTax3y ? true : null, true, '📑')}
                    ${renderFileChip('3年研发辅助账', _hightechTypes.rdLedger3y ? true : null, true, '📒')}
                    ${renderFileChip('高新产品收入', _hightechTypes.productSales ? true : null, true, '💼')}
                </div>
                <div class="grid grid-cols-4 gap-2">
                    ${renderFileChip('研发项目情况表', _hightechTypes.rdProject ? true : null, true, '📝')}
                    ${renderFileChip('知识产权(汇总+证书)', _hightechTypes.ip ? true : null, true, '🧾')}
                    ${renderFileChip('人员情况表', _hightechTypes.personnel ? true : null, true, '👥')}
                    ${renderFileChip('其他资料', _hightechTypes.misc ? true : null, false, '📋')}
                </div>` : '';
        const rdFileChipsHtml = _isHightech ? hightechChipsHtml
            : (pipelineType === 'rd_tax_cert' || pipelineType === 'rd_special_audit') ? `
                <div class="grid grid-cols-3 gap-2">
                    ${renderFileChip('财务报表', state?.uploadedFiles?.some(f => /财务报表|资产负债|利润表/.test(f.name)) ? true : null, true, '📊')}
                    ${renderFileChip('余额表', state?.uploadedFiles?.some(f => /余额表|科目余额|余额/.test(f.name)) ? true : null, true, '📋')}
                    ${renderFileChip('序时账', state?.uploadedFiles?.some(f => /序时|凭证/.test(f.name)) ? true : null, true, '📒')}
                </div>
                <div class="grid grid-cols-2 gap-2">
                    ${pipelineType === 'rd_tax_cert'
                    ? `${renderFileChip('研发费用台账', state?.uploadedFiles?.some(f => /研发费用台账|研发台账|台账/.test(f.name)) ? true : null, true, '📑')}
                           ${renderFileChip('研发项目情况表', state?.uploadedFiles?.some(f => /项目情况|研发项目/.test(f.name)) ? true : null, true, '📝')}`
                    : `${renderFileChip('项目情况表', state?.uploadedFiles?.some(f => /项目情况|研发项目/.test(f.name)) ? true : null, true, '📝')}
                           ${renderFileChip('立项文件', state?.uploadedFiles?.some(f => /立项|项目书/.test(f.name)) ? true : null, false, '📄')}`}
                </div>` : pipelineType === 'rd' ? (_isRatio ? `
                <div class="grid grid-cols-2 gap-2">
                    ${renderFileChip('项目情况表', state?.uploadedFiles?.some(f => /资料清单|清单|项目情况/.test(f.name)) ? true : null, true, '📋')}
                    ${renderFileChip('序时账', state?.uploadedFiles?.some(f => /序时|凭证/.test(f.name)) ? true : null, true, '📝')}
                </div>
                <div class="grid grid-cols-3 gap-2">
                    ${renderFileChip('个税表', state?.uploadedFiles?.some(f => /个税|个人所得税|综合所得/.test(f.name)) ? true : null, false, '💰')}
                    ${renderFileChip('社保表', state?.uploadedFiles?.some(f => /社保|社会保险/.test(f.name)) ? true : null, false, '🏥')}
                    ${renderFileChip('折旧明细', state?.uploadedFiles?.some(f => /折旧/.test(f.name)) ? true : null, false, '🔧')}
                </div>` : `
                <div class="grid grid-cols-3 gap-2">
                    ${renderFileChip('资料清单', state?.uploadedFiles?.some(f => /资料清单|清单/.test(f.name)) ? true : null, true, '📋')}
                    ${renderFileChip('个税表', state?.uploadedFiles?.some(f => /个税|个人所得税|综合所得/.test(f.name)) ? true : null, true, '💰')}
                    ${renderFileChip('社保表', state?.uploadedFiles?.some(f => /社保|社会保险/.test(f.name)) ? true : null, true, '🏥')}
                </div>
                <div class="grid grid-cols-3 gap-2">
                    ${renderFileChip('序时账', state?.uploadedFiles?.some(f => /序时|凭证/.test(f.name)) ? true : null, true, '📝')}
                    ${renderFileChip('折旧明细', state?.uploadedFiles?.some(f => /折旧/.test(f.name)) ? true : null, true, '🔧')}
                    ${renderFileChip('公积金', state?.uploadedFiles?.some(f => /公积金/.test(f.name)) ? true : null, false, '🏦')}
                </div>`) : `
                <div class="grid grid-cols-4 gap-2">
                    ${renderFileChip('科目余额表', classifiedFiles.balance, true, '📊')}
                    ${renderFileChip('序时账', classifiedFiles.journal, false, '📝')}
                    ${renderFileChip('财务报表', classifiedFiles.statement?.length > 0 ? classifiedFiles.statement : null, false, '📈')}
                    ${renderFileChip('上年审计报告', classifiedFiles.prior_report, false, '📋')}
                </div>
                <div class="grid grid-cols-3 gap-2">
                    ${renderFileChip('四季度企业所得税预缴申报表', classifiedFiles.income_tax_quarterly, false, '🧾')}
                    ${renderFileChip('增值税及附加税费申报表', classifiedFiles.vat_return, false, '🧮')}
                    ${renderFileChip('上年度企业所得税申报表', classifiedFiles.income_tax_annual, false, '📑')}
                </div>`;

        const rdScenario = (_isRdLike || _isRdTaxCert || _isRdSpecialAudit || _isHightech) ? window.ChatInput?.getRDScenarioConfig?.() : null;
        const canStart = (_isRdLike || _isRdTaxCert || _isRdSpecialAudit) ? hasFiles
            : _isHightech ? (_hightechTypeCount >= 5)   // 高新最低要求：7 必填中已识别 ≥5 类
                : hasBalance;
        const noFileMsg = _isRdLike
            ? `⚠️ ${rdScenario?.requiredInputsHint || '请先上传研发资料'}`
            : _isRdTaxCert
                ? '⚠️ 请先上传财务报表、余额表、序时账等研发鉴证资料'
                : _isRdSpecialAudit
                    ? '⚠️ 请先上传财务报表、余额表、序时账、研发项目情况表等专项审计资料'
                    : _isHightech
                        ? '⚠️ 高新专项审计需上传 7 类必填资料（3 年财审/所得税/研发辅助账/产品收入/项目情况/知识产权(汇总+证书)/人员情况表），当前已识别 ' + _hightechTypeCount + ' 类'
                        : '⚠️ 请先上传科目余额表（必填）';

        const pipelineConfig = {
            audit: { title: '📋 财审任务确认', buttonText: '🚀 启动 OpenCPAi 引擎生成审计底稿', buttonId: 'btn-start-engine', showFirmName: true, showReportType: true, firmLabel: '会计师事务所名称' },
            preaudit: { title: '🔍 预审任务确认', buttonText: '🔍 启用 OpenCPAi 引擎生成预审检查报告', buttonId: 'btn-start-engine', showFirmName: false, showReportType: false },
            clean: { title: '🧹 清洗任务确认', buttonText: '🧹 启动数据清洗', buttonId: 'btn-start-engine', showFirmName: false, showReportType: false },
            tax: { title: '💰 税审任务确认', buttonText: '💰 启用 OpenCPAi 引擎生成税审鉴证底稿', buttonId: 'btn-start-engine', showFirmName: false, showTaxFirmName: true, showReportType: false, taxFirmLabel: '税务师事务所名称' },
            rd: { title: '🔬 研发费辅助台账任务确认', buttonText: '🔬 启用 OpenCPAi 引擎生成研发费辅助台账', buttonId: 'btn-start-engine', showFirmName: false, showReportType: false, firmLabel: '税务师事务所名称' },
            rd_tax_cert: { title: '📝 研发加计扣除鉴证任务确认', buttonText: '📝 启用 OpenCPAi 引擎生成研发加计扣除鉴证', buttonId: 'btn-start-engine', showFirmName: false, showTaxFirmName: true, showReportType: false, taxFirmLabel: '税务师事务所名称' },
            rd_special_audit: { title: '🔬 研发专项审计报告任务确认', buttonText: '🔬 启用 OpenCPAi 引擎生成研发专项审计报告', buttonId: 'btn-start-engine', showFirmName: true, showTaxFirmName: false, showReportType: false, firmLabel: '会计师事务所名称' },
            audit_and_tax: { title: '📋💰 财税联审任务确认', buttonText: '🚀 启动 OpenCPAi 引擎生成财审税审底稿', buttonId: 'btn-start-engine', showFirmName: true, showTaxFirmName: true, showReportType: true, firmLabel: '会计师事务所名称', taxFirmLabel: '税务师事务所名称' },
            hightech_audit: { title: '🏆 高新专项审计任务确认', buttonText: '🏆 启用 OpenCPAi 引擎生成高新专项检查数据', buttonId: 'btn-start-engine', showFirmName: false, showTaxFirmName: false, showReportType: false, showFirmTypeSwitch: true, firmLabel: '事务所名称' },
        };
        let config = pipelineConfig[pipelineType] || pipelineConfig.audit;
        if (pipelineType === 'rd' && rdScenario) {
            config = {
                ...config,
                title: `🔬 ${rdScenario.label}任务确认`,
                buttonText: `🔬 启用 OpenCPAi 引擎生成${rdScenario.label}`,
            };
        } else if (pipelineType === 'rd_tax_cert' && rdScenario) {
            config = {
                ...config,
                title: `📝 ${rdScenario.label}任务确认`,
                buttonText: `📝 启用 OpenCPAi 引擎生成${rdScenario.label}`,
            };
        } else if (pipelineType === 'rd_special_audit' && rdScenario) {
            config = {
                ...config,
                title: `🔬 ${rdScenario.label}任务确认`,
                buttonText: `🔬 启用 OpenCPAi 引擎生成${rdScenario.label}`,
            };
        }

        const html = `
            <div class="w-full max-w-2xl space-y-4 p-5 rounded-2xl border border-white/20 bg-gradient-to-br from-white/10 to-white/5 oc-upload-card">
                <div class="flex items-center justify-between pb-3 border-b border-white/10">
                    <div class="flex items-center gap-2">
                        <span class="text-xl">${config.title.split(' ')[0]}</span>
                        <span class="font-semibold text-lg">${config.title.substring(config.title.indexOf(' ') + 1)}</span>
                    </div>
                    <div class="flex items-center gap-2 text-sm">
                        <span class="text-gray-400">已识别</span>
                        <span class="px-2 py-0.5 rounded-full text-xs font-medium ${typeCount >= 2 ? 'bg-green-500/30 text-green-300' : 'bg-yellow-500/30 text-yellow-300'}">${_isRdLike ? typeCount + ' 文件' : typeCount + '/' + totalTypes + ' 类'}</span>
                    </div>
                </div>
                ${config.description ? `
                <div class="px-3 py-2 rounded-lg bg-purple-500/10 border border-purple-400/30 text-xs text-purple-200">
                    💡 ${config.description}
                </div>` : ''}
                ${rdFileChipsHtml}
                <div class="space-y-3 pt-2 ${readOnlyOpacity}">
                    <div class="relative">
                        <label class="text-sm text-gray-400 mb-1.5 block">公司名称 <span class="text-red-400">*</span></label>
                           <input type="text" id="confirm-company-name" value="${readOnly ? (state?.companyName || '') : (pipelineType === 'rd' ? (state?.companyName || '') : '')}" 
                               placeholder="${readOnly ? '' : '🤖 智能识别中...'}"
                               ${disabledAttr}
                               class="w-full px-4 py-2.5 ${inputBg} border border-white/20 rounded-lg placeholder-gray-500 focus:outline-none focus:border-accent-purple transition-all oc-card-input">
                        ${readOnly ? '' : `<div id="company-name-status" class="absolute right-3 top-9 text-xs text-gray-400 flex items-center gap-1">
                            <span class="inline-block w-1.5 h-1.5 rounded-full bg-blue-400 animate-pulse"></span>
                            <span>AI分析中</span>
                        </div>`}
                    </div>
                    ${_isHightech ? (() => {
                // 优先从上传文件名识别近 3 个年份；否则用 currentYear-1 倒推 3 年
                const currentYear = new Date().getFullYear();
                const files = state?.uploadedFiles || [];
                const yearSet = new Set();
                for (const f of files) {
                    const matches = (f.name || '').match(/(20\d{2})/g) || [];
                    for (const y of matches) {
                        const yi = parseInt(y, 10);
                        if (yi >= currentYear - 10 && yi <= currentYear - 1) yearSet.add(yi);
                    }
                }
                const detectedYears = Array.from(yearSet).sort((a, b) => a - b);
                let endYear, startYear, hintExtra = '';
                if (detectedYears.length >= 2) {
                    endYear = detectedYears[detectedYears.length - 1];
                    startYear = detectedYears[0];
                    if (endYear - startYear > 2) startYear = endYear - 2;
                    hintExtra = `（从上传文件识别到 ${detectedYears.join('、')}）`;
                } else {
                    endYear = currentYear - 1; // 高新申报年度=上一年（最新已结年度）
                    startYear = endYear - 2;
                }
                return `
                    <div>
                        <label class="text-sm text-gray-200 mb-1.5 block font-medium">高新认定申报年度区间 <span class="text-red-400">*</span></label>
                        <div class="flex items-center gap-2">
                            <input type="number" id="confirm-hightech-year-start" value="${startYear}" min="2000" max="2099" ${disabledAttr}
                                   placeholder="如：${endYear - 2}"
                                   class="flex-1 px-3 py-2 ${inputBg} border border-white/20 rounded-lg text-sm text-center placeholder-gray-500 focus:outline-none focus:border-accent-purple transition-all oc-card-input">
                            <span class="text-gray-300 text-sm font-medium px-1">年 至</span>
                            <input type="number" id="confirm-hightech-year-end" value="${endYear}" min="2000" max="2099" ${disabledAttr}
                                   placeholder="如：${endYear}"
                                   class="flex-1 px-3 py-2 ${inputBg} border border-white/20 rounded-lg text-sm text-center placeholder-gray-500 focus:outline-none focus:border-accent-purple transition-all oc-card-input">
                            <span class="text-gray-300 text-sm font-medium pl-1">年</span>
                        </div>
                        <p class="mt-1.5 text-xs text-gray-300">💡 申报年度=最新已结年度（${currentYear - 1}）；默认近 3 年区间 ${startYear}-${endYear}${hintExtra}</p>
                        <input type="hidden" id="confirm-audit-date" value="${endYear}/12/31">
                        <input type="hidden" id="confirm-audit-year" value="${endYear}">
                    </div>`;
            })() : (_isRdLike) ? `
                    <div>
                        <label class="text-sm text-gray-400 mb-1.5 block">编制年度</label>
                        <input type="text" id="confirm-audit-date" value="${displayAuditDate.split('/')[0]}" 
                               placeholder="如：2024" ${disabledAttr}
                               class="w-full px-3 py-2 ${inputBg} border border-white/20 rounded-lg text-sm placeholder-gray-500 focus:outline-none focus:border-accent-purple transition-all oc-card-input">
                        <input type="hidden" id="confirm-audit-year" value="${displayAuditDate.split('/')[0]}">
                    </div>` : (_isRdTaxCert) ? `
                    <div class="grid grid-cols-2 gap-3">
                        <div>
                            <label class="text-sm text-gray-400 mb-1.5 block">鉴证截止日</label>
                            <input type="text" id="confirm-audit-date" value="${displayAuditDate}" 
                                   placeholder="如：2024/12/31" ${disabledAttr}
                                   class="w-full px-3 py-2 ${inputBg} border border-white/20 rounded-lg text-sm placeholder-gray-500 focus:outline-none focus:border-accent-purple transition-all oc-card-input">
                        </div>
                        <div>
                            <label class="text-sm text-gray-400 mb-1.5 block">鉴证年度</label>
                            <input type="text" id="confirm-audit-year" value="${displayAuditDate.split('/')[0]}" 
                                   placeholder="如：2024" ${disabledAttr}
                                   class="w-full px-3 py-2 ${inputBg} border border-white/20 rounded-lg text-sm placeholder-gray-500 focus:outline-none focus:border-accent-purple transition-all oc-card-input" readonly>
                        </div>
                    </div>` : `
                    <div class="grid grid-cols-2 gap-3">
                        <div>
                            <label class="text-sm text-gray-400 mb-1.5 block">审计截止日</label>
                            <input type="text" id="confirm-audit-date" value="${displayAuditDate}" 
                                   placeholder="如：2024/12/31" ${disabledAttr}
                                   class="w-full px-3 py-2 ${inputBg} border border-white/20 rounded-lg text-sm placeholder-gray-500 focus:outline-none focus:border-accent-purple transition-all oc-card-input">
                        </div>
                        ${config.showReportType ? `
                        <div>
                            <label class="text-sm text-gray-400 mb-1.5 block">报告类型</label>
                            <select id="confirm-report-type" ${disabledAttr} class="w-full px-3 py-2 bg-zinc-800 border border-white/20 rounded-lg text-sm text-white focus:outline-none focus:border-accent-purple transition-all oc-card-input ${readOnly ? 'pointer-events-none opacity-60' : 'cursor-pointer'}">
                                <option value="标准无保留意见">标准无保留意见</option>
                                <option value="带强调事项段无保留意见">带强调事项段</option>
                                <option value="保留意见">保留意见</option>
                            </select>
                        </div>` : `
                        <div>
                            <label class="text-sm text-gray-400 mb-1.5 block">审计年度</label>
                            <input type="text" id="confirm-audit-year" value="${displayAuditDate.split('/')[0]}" 
                                   placeholder="如：2024" ${disabledAttr}
                                   class="w-full px-3 py-2 ${inputBg} border border-white/20 rounded-lg text-sm placeholder-gray-500 focus:outline-none focus:border-accent-purple transition-all oc-card-input" readonly>
                        </div>`}
                    </div>`}
                    ${config.showFirmName ? `
                    <div>
                        <label class="text-sm text-gray-400 mb-1.5 block">${config.firmLabel || '会计师事务所名称'}</label>
                        ${this._renderFirmSelector(settings, disabledAttr, inputBg, config.defaultFirmName, pipelineType)}
                    </div>` : ''}
                    ${config.showFirmTypeSwitch ? `
                    <div>
                        <label class="text-sm text-gray-200 mb-1.5 block font-medium">出具事务所类型 <span class="text-red-400">*</span></label>
                        ${this._renderHightechFirmTypeSwitch(settings, disabledAttr, inputBg)}
                    </div>` : ''}
                    ${config.showTaxFirmName ? `
                    <div>
                        <label class="text-sm text-gray-400 mb-1.5 block">${config.taxFirmLabel || '税务师事务所名称'}</label>
                        ${this._renderTaxFirmSelector(settings, disabledAttr, inputBg)}
                    </div>` : ''}
                </div>
                ${readOnly ? `
                    <div class="w-full px-4 py-3.5 bg-white/5 border border-white/10 rounded-xl text-gray-400 font-medium flex items-center justify-center gap-2">
                        <span>✅</span><span>引擎已执行完成</span>
                    </div>
                ` : canStart ? `
                    <button id="${config.buttonId}" onclick="ChatResult.confirmAndStart()" class="w-full px-4 py-3.5 bg-gradient-to-r from-accent-purple to-accent-blue shadow-accent-purple/20 rounded-xl text-white font-semibold hover:opacity-90 transition-all flex items-center justify-center gap-2 shadow-lg">
                        <span>${config.buttonText.split(' ')[0]}</span>
                        <span>${config.buttonText.substring(config.buttonText.indexOf(' ') + 1)}</span>
                    </button>
                ` : `
                    <div class="text-center text-yellow-400 text-sm py-2">${noFileMsg}</div>
                `}
            </div>`;

        if (options.replaceElement) {
            // 替换模式：用确认卡片替换原上传卡片内容
            const wrapper = options.replaceElement.closest('.message-content') || options.replaceElement.parentElement;
            if (wrapper) {
                wrapper.innerHTML = html;
                // 浮起动画
                const inner = wrapper.firstElementChild;
                if (inner) {
                    inner.classList.add('message-fade-in');
                    inner.addEventListener('animationend', () => inner.classList.remove('message-fade-in'), { once: true });
                }
            } else {
                options.replaceElement.outerHTML = html;
            }
        } else if (window.ChatMessages?.addMessageHTML) {
            window.ChatMessages.addMessageHTML(html, 'assistant');
        }
        if (!readOnly) {
            this.preloadCompanyInfo();
        }
    },

    // ========== 事务所选择器 ==========
    _renderFirmSelector(settings, disabledAttr, inputBg, defaultFirmName, pipelineType) {
        const isTax = pipelineType === 'tax' || pipelineType === 'rd';
        const firms = isTax ? (settings.taxFirms || []) : (settings.firms || []);
        const currentFirm = defaultFirmName || (isTax ? settings.taxFirmName : settings.firmName) || '';

        if (firms.length <= 1) {
            return `<input type="text" id="confirm-firm-name" value="${currentFirm}" 
                       placeholder="如：审小智会计师事务所（普通合伙）" ${disabledAttr}
                       class="w-full px-4 py-2.5 ${inputBg} border border-white/20 rounded-lg placeholder-gray-500 focus:outline-none focus:border-accent-purple transition-all oc-card-input">`;
        }

        const options = firms.map(f =>
            `<option value="${f.name}" ${f.name === currentFirm ? 'selected' : ''}>${f.name}${f.isDefault ? ' ⭐' : ''}</option>`
        ).join('');

        return `
            <div class="relative">
                <select id="confirm-firm-select" ${disabledAttr} 
                    onchange="AuditConfirm._onFirmSelectChange(this)"
                    class="w-full px-4 py-2.5 bg-zinc-800 border border-white/20 rounded-lg text-sm text-white focus:outline-none focus:border-accent-purple transition-all cursor-pointer oc-card-input">
                    ${options}
                    <option value="__custom__">✏️ 手动输入其他事务所</option>
                </select>
                <input type="hidden" id="confirm-firm-name" value="${currentFirm}">
                <input type="text" id="confirm-firm-custom" 
                       placeholder="请输入事务所全称" ${disabledAttr}
                       class="hidden w-full mt-2 px-4 py-2.5 ${inputBg} border border-white/20 rounded-lg placeholder-gray-500 focus:outline-none focus:border-accent-purple transition-all oc-card-input">
            </div>`;
    },

    // ========== 税务师事务所选择器（联审专用） ==========
    _renderTaxFirmSelector(settings, disabledAttr, inputBg) {
        const firms = settings.taxFirms || [];
        const currentFirm = settings.taxFirmName || '';

        if (firms.length <= 1) {
            return `<input type="text" id="confirm-tax-firm-name" value="${currentFirm}" 
                       placeholder="税务师事务所全称（可在设置中保存）" ${disabledAttr}
                       class="w-full px-4 py-2.5 ${inputBg} border border-white/20 rounded-lg placeholder-gray-500 focus:outline-none focus:border-accent-purple transition-all oc-card-input">`;
        }

        const options = firms.map(f =>
            `<option value="${f.name}" ${f.name === currentFirm ? 'selected' : ''}>${f.name}${f.isDefault ? ' ⭐' : ''}</option>`
        ).join('');

        return `
            <div class="relative">
                <select id="confirm-tax-firm-select" ${disabledAttr} 
                    onchange="AuditConfirm._onTaxFirmSelectChange(this)"
                    class="w-full px-4 py-2.5 bg-zinc-800 border border-white/20 rounded-lg text-sm text-white focus:outline-none focus:border-accent-purple transition-all cursor-pointer oc-card-input">
                    ${options}
                    <option value="__custom__">✏️ 手动输入其他事务所</option>
                </select>
                <input type="hidden" id="confirm-tax-firm-name" value="${currentFirm}">
                <input type="text" id="confirm-tax-firm-custom" 
                       placeholder="请输入税务师事务所全称" ${disabledAttr}
                       class="hidden w-full mt-2 px-4 py-2.5 ${inputBg} border border-white/20 rounded-lg placeholder-gray-500 focus:outline-none focus:border-accent-purple transition-all oc-card-input">
            </div>`;
    },

    _onTaxFirmSelectChange(selectEl) {
        const customInput = document.getElementById('confirm-tax-firm-custom');
        const hiddenInput = document.getElementById('confirm-tax-firm-name');
        if (selectEl.value === '__custom__') {
            if (customInput) { customInput.classList.remove('hidden'); customInput.focus(); customInput.oninput = () => { if (hiddenInput) hiddenInput.value = customInput.value; }; }
            if (hiddenInput) hiddenInput.value = '';
        } else {
            if (customInput) { customInput.classList.add('hidden'); customInput.value = ''; }
            if (hiddenInput) hiddenInput.value = selectEl.value;
        }
    },

    _onFirmSelectChange(selectEl) {
        console.log('[AuditConfirm] _onFirmSelectChange:', selectEl.value);
        const customInput = document.getElementById('confirm-firm-custom');
        const hiddenInput = document.getElementById('confirm-firm-name');

        if (selectEl.value === '__custom__') {
            if (customInput) {
                customInput.classList.remove('hidden');
                customInput.focus();
                customInput.oninput = () => { if (hiddenInput) hiddenInput.value = customInput.value; };
            }
            if (hiddenInput) hiddenInput.value = '';
        } else {
            if (customInput) { customInput.classList.add('hidden'); customInput.value = ''; }
            if (hiddenInput) hiddenInput.value = selectEl.value;
        }
    },

    // ========== 高新专项：事务所类型 Tab + 名称选择（会计师/税务师任一） ==========
    _renderHightechFirmTypeSwitch(settings, disabledAttr, inputBg) {
        const accFirms = settings.firms || [];
        const taxFirms = settings.taxFirms || [];
        const defaultType = (settings.hightechFirmType === 'tax') ? 'tax' : 'accounting';
        const currentAccName = settings.firmName || '';
        const currentTaxName = settings.taxFirmName || '';
        const buildOptions = (list, current) => list.map(f =>
            `<option value="${f.name}" ${f.name === current ? 'selected' : ''}>${f.name}${f.isDefault ? ' ⭐' : ''}</option>`
        ).join('');

        const accInitial = defaultType === 'accounting' ? currentAccName : '';
        const taxInitial = defaultType === 'tax' ? currentTaxName : '';

        return `
            <div class="space-y-2">
                <div class="grid grid-cols-2 gap-2" id="hightech-firm-type-tabs">
                    <button type="button" data-firm-type="accounting" ${disabledAttr}
                        onclick="AuditConfirm._onHightechFirmTypeChange('accounting')"
                        class="ht-firm-tab px-3 py-2 rounded-lg border ${defaultType === 'accounting' ? 'border-accent-purple bg-accent-purple/20 text-white' : 'border-white/15 bg-white/5 text-gray-200'} text-sm font-medium transition-all">
                        📋 会计师事务所
                    </button>
                    <button type="button" data-firm-type="tax" ${disabledAttr}
                        onclick="AuditConfirm._onHightechFirmTypeChange('tax')"
                        class="ht-firm-tab px-3 py-2 rounded-lg border ${defaultType === 'tax' ? 'border-accent-purple bg-accent-purple/20 text-white' : 'border-white/15 bg-white/5 text-gray-200'} text-sm font-medium transition-all">
                        💰 税务师事务所
                    </button>
                </div>
                <input type="hidden" id="confirm-firm-type" value="${defaultType}">

                <!-- 会计师事务所输入区 -->
                <div id="hightech-firm-acc-wrap" class="${defaultType === 'accounting' ? '' : 'hidden'}">
                    ${accFirms.length > 1 ? `
                        <select id="hightech-firm-acc-select" ${disabledAttr}
                            onchange="AuditConfirm._onHightechFirmSelectChange('accounting', this)"
                            class="w-full px-4 py-2.5 bg-zinc-800 border border-white/20 rounded-lg text-sm text-white focus:outline-none focus:border-accent-purple transition-all cursor-pointer oc-card-input">
                            ${buildOptions(accFirms, currentAccName)}
                            <option value="__custom__">✏️ 手动输入其他事务所</option>
                        </select>
                        <input type="text" id="hightech-firm-acc-custom" placeholder="请输入会计师事务所全称" ${disabledAttr}
                            class="hidden w-full mt-2 px-4 py-2.5 ${inputBg} border border-white/20 rounded-lg placeholder-gray-400 focus:outline-none focus:border-accent-purple transition-all oc-card-input">
                    ` : `
                        <input type="text" id="hightech-firm-acc-input" value="${accInitial}" placeholder="请输入会计师事务所全称（设置中可保存常用事务所）" ${disabledAttr}
                            class="w-full px-4 py-2.5 ${inputBg} border border-white/20 rounded-lg placeholder-gray-400 focus:outline-none focus:border-accent-purple transition-all oc-card-input"
                            oninput="AuditConfirm._syncHightechFirmName()">
                    `}
                </div>

                <!-- 税务师事务所输入区 -->
                <div id="hightech-firm-tax-wrap" class="${defaultType === 'tax' ? '' : 'hidden'}">
                    ${taxFirms.length > 1 ? `
                        <select id="hightech-firm-tax-select" ${disabledAttr}
                            onchange="AuditConfirm._onHightechFirmSelectChange('tax', this)"
                            class="w-full px-4 py-2.5 bg-zinc-800 border border-white/20 rounded-lg text-sm text-white focus:outline-none focus:border-accent-purple transition-all cursor-pointer oc-card-input">
                            ${buildOptions(taxFirms, currentTaxName)}
                            <option value="__custom__">✏️ 手动输入其他事务所</option>
                        </select>
                        <input type="text" id="hightech-firm-tax-custom" placeholder="请输入税务师事务所全称" ${disabledAttr}
                            class="hidden w-full mt-2 px-4 py-2.5 ${inputBg} border border-white/20 rounded-lg placeholder-gray-400 focus:outline-none focus:border-accent-purple transition-all oc-card-input">
                    ` : `
                        <input type="text" id="hightech-firm-tax-input" value="${taxInitial}" placeholder="请输入税务师事务所全称（设置中可保存常用事务所）" ${disabledAttr}
                            class="w-full px-4 py-2.5 ${inputBg} border border-white/20 rounded-lg placeholder-gray-400 focus:outline-none focus:border-accent-purple transition-all oc-card-input"
                            oninput="AuditConfirm._syncHightechFirmName()">
                    `}
                </div>

                <!-- 统一隐藏字段：被 confirmAndStart 读取 -->
                <input type="hidden" id="confirm-firm-name" value="${defaultType === 'accounting' ? currentAccName : currentTaxName}">
            </div>
        `;
    },

    _onHightechFirmTypeChange(type) {
        const typeInput = document.getElementById('confirm-firm-type');
        if (typeInput) typeInput.value = type;
        document.querySelectorAll('.ht-firm-tab').forEach(btn => {
            const isActive = btn.dataset.firmType === type;
            btn.classList.toggle('border-accent-purple', isActive);
            btn.classList.toggle('bg-accent-purple/20', isActive);
            btn.classList.toggle('text-white', isActive);
            btn.classList.toggle('border-white/15', !isActive);
            btn.classList.toggle('bg-white/5', !isActive);
            btn.classList.toggle('text-gray-200', !isActive);
        });
        document.getElementById('hightech-firm-acc-wrap')?.classList.toggle('hidden', type !== 'accounting');
        document.getElementById('hightech-firm-tax-wrap')?.classList.toggle('hidden', type !== 'tax');
        this._syncHightechFirmName();
    },

    _onHightechFirmSelectChange(type, selectEl) {
        const customId = type === 'accounting' ? 'hightech-firm-acc-custom' : 'hightech-firm-tax-custom';
        const customInput = document.getElementById(customId);
        if (selectEl.value === '__custom__') {
            if (customInput) {
                customInput.classList.remove('hidden');
                customInput.focus();
                customInput.oninput = () => this._syncHightechFirmName();
            }
        } else {
            if (customInput) { customInput.classList.add('hidden'); customInput.value = ''; }
        }
        this._syncHightechFirmName();
    },

    _syncHightechFirmName() {
        const type = document.getElementById('confirm-firm-type')?.value || 'accounting';
        const hidden = document.getElementById('confirm-firm-name');
        if (!hidden) return;
        let val = '';
        if (type === 'accounting') {
            const sel = document.getElementById('hightech-firm-acc-select');
            const custom = document.getElementById('hightech-firm-acc-custom');
            const input = document.getElementById('hightech-firm-acc-input');
            if (sel) val = (sel.value === '__custom__') ? (custom?.value || '') : sel.value;
            else val = input?.value || '';
        } else {
            const sel = document.getElementById('hightech-firm-tax-select');
            const custom = document.getElementById('hightech-firm-tax-custom');
            const input = document.getElementById('hightech-firm-tax-input');
            if (sel) val = (sel.value === '__custom__') ? (custom?.value || '') : sel.value;
            else val = input?.value || '';
        }
        hidden.value = val.trim();
    },

    // ========== 预加载公司信息 ==========
    async preloadCompanyInfo() {
        console.log('[AuditConfirm] preloadCompanyInfo');
        const state = window.ChatState?.state || window.ChatPage?.state;
        const pipelineType = state?.pipelineType || 'audit';
        const backendUrl = this.backendUrl;
        const companyInput = document.getElementById('confirm-company-name');
        const dateInput = document.getElementById('confirm-audit-date');
        const auditYearInput = document.getElementById('confirm-audit-year');
        const statusEl = document.getElementById('company-name-status');
        const isRDPipeline = ['rd', 'rd_special_audit', 'rd_tax_cert', 'compliance'].includes(pipelineType);
        const metadataApi = isRDPipeline ? '/api/rd-extract-metadata' : '/api/extract-metadata';

        const stages = ['🔍 提取公司信息', isRDPipeline ? '📅 识别编制年度' : '📅 识别审计日期', '🏢 AI分析中'];
        let stageIndex = 0;
        const updateStage = () => {
            if (statusEl && statusEl.dataset.running === 'true') {
                statusEl.innerHTML = `<span class="inline-block w-1.5 h-1.5 rounded-full bg-blue-400 animate-pulse"></span><span>${stages[stageIndex]}</span>`;
                stageIndex = (stageIndex + 1) % stages.length;
            }
        };
        if (statusEl) { statusEl.dataset.running = 'true'; updateStage(); }
        const stageTimer = setInterval(updateStage, 1200);

        try {
            const response = await window.utils.fetchWithAuth(`${backendUrl}${metadataApi}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ task_id: state?.taskId }),
            });
            clearInterval(stageTimer);
            if (statusEl) statusEl.dataset.running = 'false';

            if (response.ok) {
                const info = await response.json();
                if (info.task_id && state) {
                    state.taskId = info.task_id;
                    if (window.ChatSidebar?.saveCurrentSession) {
                        const fallbackTitle = isRDPipeline ? '研发任务' : '审计任务';
                        window.ChatSidebar.saveCurrentSession(info.company_name || state.companyName || fallbackTitle);
                    }
                }
                const currentCompanyValue = companyInput?.value?.trim() || '';
                const hasManualEntry = Boolean(currentCompanyValue);
                if (state && info.recognized_company_name) {
                    state.recognizedCompanyName = info.recognized_company_name;
                }
                if (companyInput && info.company_name && !hasManualEntry) {
                    companyInput.value = info.company_name;
                    companyInput.placeholder = '请输入公司名称';
                    if (state) state.companyName = info.company_name;
                    const sourceMap = {
                        'llm': '🧠 AI智能识别', 'audit_report': '📋 审计报告',
                        'balance_sheet': '📊 资产负债表', 'profit_statement': '📈 利润表',
                        'filename': '📁 文件名', 'excel_author': '📝 编制单位',
                        '审计报告文件名': '📋 审计报告文件名', 'income_tax_content': '🏛️ 所得税申报表',
                        'income_tax_filename': '📄 所得税文件名',
                        'balance_filename': '📊 余额表文件名', 'directory_name': '📂 文件夹名',
                        'tax_bureau_multi': '🏛️ 多份税局文件交叉验证',
                        'tax_bureau_content': '🏛️ 税局文件',
                        'income_tax_annual': '🏛️ 企业所得税年报',
                        'income_tax_quarterly': '🏛️ 企业所得税季报',
                        'vat_return': '🏛️ 增值税申报表',
                        'tax_certificate': '🏛️ 税务登记证',
                        'tax_payment_certificate': '🏛️ 完税证明',
                        'rd_recognition': '🔬 研发资料识别',
                        'user_input': '✍️ 手动输入',
                    };
                    const sourceText = sourceMap[info.company_source] || '智能识别';
                    const confidenceIcon = info.confidence === 'high' ? '✓' : '○';
                    if (statusEl) {
                        statusEl.innerHTML = `<span class="text-green-400">${confidenceIcon} ${sourceText}</span>`;
                        setTimeout(() => { statusEl.innerHTML = `<span class="text-gray-500 text-[10px]">来源: ${sourceText}</span>`; }, 2500);
                    }
                    companyInput.classList.add('border-green-400/50');
                    setTimeout(() => { companyInput.classList.remove('border-green-400/50'); }, 1500);
                } else {
                    if (statusEl) {
                        statusEl.innerHTML = hasManualEntry
                            ? `<span class="text-sky-300">✍️ 已保留手动输入</span>`
                            : `<span class="text-amber-400">⚠️ 请输入公司全称</span>`;
                    }
                    if (companyInput && !hasManualEntry) {
                        companyInput.placeholder = '请输入公司全称';
                        companyInput.classList.add('border-amber-400/70', 'ring-1', 'ring-amber-400/40');
                        setTimeout(() => { companyInput.classList.remove('border-amber-400/70', 'ring-1', 'ring-amber-400/40'); }, 4000);
                        setTimeout(() => { companyInput.focus(); }, 300);
                    }
                }
                if (dateInput && info.audit_date) {
                    if (pipelineType === 'rd') {
                        const matchedYear = String(info.audit_year || info.audit_date || '').match(/\d{4}/);
                        const auditYear = matchedYear ? matchedYear[0] : '';
                        if (auditYear) {
                            dateInput.value = auditYear;
                            if (auditYearInput) auditYearInput.value = auditYear;
                            if (state) {
                                state.auditYear = auditYear;
                                state.auditDate = `${auditYear}/12/31`;
                            }
                        }
                    } else {
                        dateInput.value = info.audit_date;
                        if (auditYearInput) {
                            const auditYear = String(info.audit_date).split('/')[0] || '';
                            if (auditYear) auditYearInput.value = auditYear;
                        }
                        if (state) state.auditDate = info.audit_date;
                    }
                }
            } else {
                if (statusEl) statusEl.innerHTML = `<span class="text-yellow-400">请手动输入</span>`;
                if (companyInput) companyInput.placeholder = '请输入公司全称';
            }
        } catch (e) {
            clearInterval(stageTimer);
            if (statusEl) statusEl.dataset.running = 'false';
            console.log('[AuditConfirm] 元数据提取失败:', e);
            if (statusEl) statusEl.innerHTML = `<span class="text-yellow-400">请手动输入</span>`;
            if (companyInput) companyInput.placeholder = '请输入公司全称';
        }
    },

    // ========== 更新文件类型卡片 ==========
    updateFileChips(files) {
        console.log('[AuditConfirm] updateFileChips:', files?.length);
        const classifiedFiles = { balance: null, journal: null, statement: [], prior_report: null, income_tax_annual: null, income_tax_quarterly: null, vat_return: null };
        files.forEach(f => {
            const cat = f.category;
            if (cat === 'balance') classifiedFiles.balance = f.filename;
            else if (cat === 'journal') classifiedFiles.journal = f.filename;
            else if (['statement', 'balance_sheet', 'profit_statement', 'cash_flow'].includes(cat)) classifiedFiles.statement.push(f.filename);
            else if (['audit_report', 'prior_report', 'audit_report_output'].includes(cat)) classifiedFiles.prior_report = f.filename;
            else if (cat === 'income_tax_annual') classifiedFiles.income_tax_annual = f.filename;
            else if (cat === 'income_tax_quarterly') classifiedFiles.income_tax_quarterly = f.filename;
            else if (['vat_return', 'vat_return_general', 'vat_return_small_scale', 'schedule_vat'].includes(cat)) classifiedFiles.vat_return = f.filename;
        });

        const updateChip = (label, hasFile) => {
            const chips = document.querySelectorAll('.rounded-lg.p-2.text-center');
            chips.forEach(chip => {
                const labelEl = chip.querySelector('.text-xs');
                if (labelEl && labelEl.textContent === label) {
                    if (hasFile) {
                        chip.className = 'rounded-lg p-2 text-center bg-green-500/20 border border-green-500/30';
                        labelEl.className = 'text-xs text-green-300 font-medium';
                    }
                }
            });
        };
        updateChip('科目余额表', classifiedFiles.balance);
        updateChip('序时账', classifiedFiles.journal);
        updateChip('财务报表', classifiedFiles.statement?.length > 0);
        updateChip('上年审计报告', classifiedFiles.prior_report);
        updateChip('四季度企业所得税预缴申报表', classifiedFiles.income_tax_quarterly);
        updateChip('增值税及附加税费申报表', classifiedFiles.vat_return);
        updateChip('上年度企业所得税申报表', classifiedFiles.income_tax_annual);
    },

    // ========== 确认并启动 ==========
    confirmAndStart() {
        console.log('[AuditConfirm] confirmAndStart');
        const state = window.ChatState?.state || window.ChatPage?.state;
        const pipelineType = state?.pipelineType || 'audit';

        const btn = document.getElementById('btn-start-engine');
        if (btn) {
            if (btn.disabled) return;
            btn.disabled = true;
            btn.style.opacity = '0.6';
            btn.style.cursor = 'not-allowed';
            btn.innerHTML = '<span class="inline-block animate-spin mr-2">⏳</span><span>正在启动引擎...</span>';
        }

        setTimeout(() => {
            if (btn && btn.disabled) {
                btn.innerHTML = '<span class="mr-2">✅</span><span>引擎已启动，请查看进度</span>';
                btn.style.opacity = '0.5';
                btn.classList.remove('from-accent-purple', 'to-accent-blue', 'shadow-lg', 'shadow-accent-purple/20');
                btn.classList.add('bg-green-800/30');
                btn.style.background = 'rgba(34,197,94,0.15)';
                const card = btn.closest('.space-y-4');
                if (card) {
                    card.style.opacity = '0.7';
                    card.querySelectorAll('input, select').forEach(el => {
                        el.readOnly = true; el.disabled = true;
                        el.style.opacity = '0.6'; el.style.cursor = 'default';
                    });
                }
            }
        }, 1200);

        const companyName = document.getElementById('confirm-company-name')?.value?.trim() || '';
        const auditDate = document.getElementById('confirm-audit-date')?.value?.trim() || '2024/12/31';
        const rawAuditYear = document.getElementById('confirm-audit-year')?.value?.trim() || '';
        const reportType = document.getElementById('confirm-report-type')?.value || '标准无保留意见';
        const firmType = document.getElementById('confirm-firm-type')?.value || 'accounting';
        // 高新场景下 confirm-firm-name 被 _renderHightechFirmTypeSwitch 同步填充，被下面逻辑统一读取
        if (pipelineType === 'hightech_audit') { this._syncHightechFirmName(); }
        const firmName = document.getElementById('confirm-firm-name')?.value?.trim() || '';
        const taxFirmName = document.getElementById('confirm-tax-firm-name')?.value?.trim() || '';
        const normalizedAuditYear = pipelineType === 'rd'
            ? (rawAuditYear || String(auditDate).match(/\d{4}/)?.[0] || '')
            : (rawAuditYear || String(auditDate).split('/')[0] || '');
        const normalizedAuditDate = pipelineType === 'rd' && normalizedAuditYear
            ? `${normalizedAuditYear}/12/31`
            : auditDate;

        if (!companyName) {
            alert('请输入公司名称');
            document.getElementById('confirm-company-name')?.focus();
            if (btn) {
                btn.disabled = false; btn.style.opacity = '1'; btn.style.cursor = 'pointer';
                const buttonTexts = { audit: '🚀 启动 OpenCPAi 引擎生成审计底稿', preaudit: '🔍 启用 OpenCPAi 引擎生成预审检查报告', clean: '🧹 启动数据清洗', tax: '💰 启用 OpenCPAi 引擎生成税审鉴证底稿', rd: '🔬 启用 OpenCPAi 引擎生成研发费辅助台账', rd_tax_cert: '📝 启用 OpenCPAi 引擎生成研发加计扣除鉴证', rd_special_audit: '🔬 启用 OpenCPAi 引擎生成研发专项审计报告', audit_and_tax: '🚀 启动 OpenCPAi 引擎生成财审税审底稿', hightech_audit: '🏆 启用 OpenCPAi 引擎生成高新专项检查数据' };
                const text = buttonTexts[pipelineType] || buttonTexts.audit;
                btn.innerHTML = `<span>${text.split(' ')[0]}</span><span>${text.substring(text.indexOf(' ') + 1)}</span>`;
            }
            return;
        }

        if ((pipelineType === 'tax' || pipelineType === 'audit_and_tax' || pipelineType === 'rd_tax_cert') && !taxFirmName) {
            alert('请输入税务师事务所名称');
            document.getElementById('confirm-tax-firm-custom')?.classList.contains('hidden')
                ? document.getElementById('confirm-tax-firm-select')?.focus()
                : document.getElementById('confirm-tax-firm-custom')?.focus();
            if (btn) {
                btn.disabled = false; btn.style.opacity = '1'; btn.style.cursor = 'pointer';
                const buttonTexts = { audit: '🚀 启动 OpenCPAi 引擎生成审计底稿', preaudit: '🔍 启用 OpenCPAi 引擎生成预审检查报告', clean: '🧹 启动数据清洗', tax: '💰 启用 OpenCPAi 引擎生成税审鉴证底稿', rd: '🔬 启用 OpenCPAi 引擎生成研发费辅助台账', rd_tax_cert: '📝 启用 OpenCPAi 引擎生成研发加计扣除鉴证', audit_and_tax: '🚀 启动 OpenCPAi 引擎生成财审税审底稿' };
                const text = buttonTexts[pipelineType] || buttonTexts.audit;
                btn.innerHTML = `<span>${text.split(' ')[0]}</span><span>${text.substring(text.indexOf(' ') + 1)}</span>`;
            }
            return;
        }

        // 保存用户设置
        const loadSettings = window.ChatState?.loadUserSettings || window.ChatPage?.loadUserSettings;
        const saveSettings = window.ChatState?.saveUserSettings || window.ChatPage?.saveUserSettings;
        if (loadSettings && saveSettings) {
            const settings = loadSettings.call(window.ChatState || window.ChatPage);
            let shouldSyncAuditConfig = false;
            const ensureFirmInList = (listKey, prefix, name, logLabel) => {
                if (!name) return;
                const firmList = settings[listKey] || [];
                if (firmList.some(f => f.name === name)) return;
                settings[listKey] = [
                    ...firmList,
                    { id: `${prefix}${Date.now()}`, name, englishName: '', address: '', phone: '', isDefault: firmList.length === 0 }
                ];
                shouldSyncAuditConfig = true;
                console.log(`[AuditConfirm] 自动添加新${logLabel}: ${name}`);
            };

            if (pipelineType === 'audit' || pipelineType === 'audit_and_tax') {
                ensureFirmInList('firms', 'firm_', firmName, '事务所');
            }
            if (pipelineType === 'tax' || pipelineType === 'audit_and_tax') {
                ensureFirmInList('taxFirms', 'taxfirm_', taxFirmName, '税务师事务所');
            }
            if (pipelineType === 'rd_tax_cert') {
                ensureFirmInList('taxFirms', 'taxfirm_', taxFirmName, '税务师事务所');
            }
            if (pipelineType === 'rd_special_audit') {
                ensureFirmInList('firms', 'firm_', firmName, '会计师事务所');
            }
            if (pipelineType === 'hightech_audit') {
                if (firmType === 'tax') {
                    ensureFirmInList('taxFirms', 'taxfirm_', firmName, '高新税务师事务所');
                } else {
                    ensureFirmInList('firms', 'firm_', firmName, '高新会计师事务所');
                }
            }

            const nextSettings = {
                ...settings,
                reportType,
                defaultAuditDate: normalizedAuditDate,
            };
            if (firmName) nextSettings.firmName = firmName;
            if (taxFirmName) nextSettings.taxFirmName = taxFirmName;
            if (pipelineType === 'hightech_audit') {
                nextSettings.hightechFirmType = firmType;
                if (firmType === 'tax') nextSettings.taxFirmName = firmName;
                else nextSettings.firmName = firmName;
            }
            saveSettings.call(window.ChatState || window.ChatPage, nextSettings);

            if (shouldSyncAuditConfig) {
                window.AuditModule?.syncToBackend?.();
            }
        }

        if (state) {
            state.companyName = companyName;
            state.auditDate = normalizedAuditDate;
            state.auditYear = normalizedAuditYear;
            state.reportType = reportType;
            if (pipelineType === 'audit_and_tax') {
                state.firmName = firmName;
                state.taxFirmName = taxFirmName;
            } else if (pipelineType === 'tax') {
                state.taxFirmName = taxFirmName;
            } else if (pipelineType === 'rd_tax_cert') {
                state.taxFirmName = taxFirmName;
            } else if (pipelineType === 'rd_special_audit') {
                state.firmName = firmName;
            } else if (pipelineType === 'hightech_audit') {
                state.firmType = firmType;
                state.firmName = firmName;
                if (firmType === 'tax') state.taxFirmName = firmName;
                // 高新申报年度区间（用户填的双输入框，默认 end-2 ~ end）
                const hsRaw = parseInt(document.getElementById('confirm-hightech-year-start')?.value || '0', 10);
                const heRaw = parseInt(document.getElementById('confirm-hightech-year-end')?.value || '0', 10);
                let yStart = hsRaw > 0 ? hsRaw : (parseInt(normalizedAuditYear, 10) - 2);
                let yEnd = heRaw > 0 ? heRaw : parseInt(normalizedAuditYear, 10);
                if (yStart > yEnd) { const t = yStart; yStart = yEnd; yEnd = t; }
                state.reportYearStart = yStart;
                state.reportYearEnd = yEnd;
                state.reportYearsCount = yEnd - yStart + 1;
            } else if (pipelineType === 'rd') {
                state.taxFirmName = firmName;
            } else {
                state.firmName = firmName;
            }
        }

        if (companyName && window.ChatSidebar?.saveCurrentSession) {
            window.ChatSidebar.saveCurrentSession(companyName);
            console.log('[AuditConfirm] 用户确认公司名，已更新历史记录标题:', companyName);
        }

        if (companyName && state?.taskId) {
            window.utils?.fetchWithAuth?.(`/api/task-history/${state.taskId}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ company_name: companyName, audit_year: normalizedAuditDate }),
            }).then(() => {
                console.log('[AuditConfirm] task_history company_name 已更新:', companyName);
            }).catch(e => {
                console.warn('[AuditConfirm] task_history 更新失败(非阻塞):', e);
            });
        }

        // 根据流程类型分发
        if (pipelineType === 'preaudit') {
            window.ChatMessages?.addMessage?.(`🔍 启用 OpenCPAi 引擎生成预审检查报告：${companyName}`, 'user');
            window.ChatPipeline?.startPreaudit?.();
        } else if (pipelineType === 'tax') {
            window.ChatMessages?.addMessage?.(`💰 启用 OpenCPAi 引擎生成税审鉴证底稿：${companyName}`, 'user');
            window.ChatPipeline?.startTaxAudit?.();
        } else if (pipelineType === 'rd') {
            const rdLabel = window.ChatInput?.getRDScenarioConfig?.()?.label || '研发费辅助台账';
            window.ChatMessages?.addMessage?.(`🔬 启用 OpenCPAi 引擎生成${rdLabel}：${companyName}`, 'user');
            window.ChatPipeline?.startRDPipeline?.();
        } else if (pipelineType === 'rd_tax_cert') {
            window.ChatMessages?.addMessage?.(`📝 启用 OpenCPAi 引擎生成研发加计扣除鉴证：${companyName}`, 'user');
            window.ChatPipeline?.startRDPipeline?.();
        } else if (pipelineType === 'rd_special_audit') {
            window.ChatMessages?.addMessage?.(`🔬 启用 OpenCPAi 引擎生成研发专项审计报告：${companyName}`, 'user');
            window.ChatPipeline?.startRDPipeline?.();
        } else if (pipelineType === 'hightech_audit') {
            window.ChatMessages?.addMessage?.(`🏆 启用 OpenCPAi 引擎生成高新专项检查数据：${companyName}`, 'user');
            window.ChatPipeline?.startRDPipeline?.();
        } else if (pipelineType === 'audit_and_tax') {
            window.ChatMessages?.addMessage?.(`🚀 启动引擎生成财审税审底稿：${companyName}`, 'user');
            if (window.ChatPipeline?.start) { window.ChatPipeline.start(); }
            else if (window.ChatPage?.startAuditPipeline) { window.ChatPage.startAuditPipeline(); }
        } else {
            window.ChatMessages?.addMessage?.(`🚀 启动引擎：${companyName}`, 'user');
            if (window.ChatPipeline?.start) { window.ChatPipeline.start(); }
            else if (window.ChatPage?.startAuditPipeline) { window.ChatPage.startAuditPipeline(); }
        }
    },
};

window.AuditConfirm = AuditConfirm;
