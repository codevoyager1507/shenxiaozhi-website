/**
 * OpenCPAi Chat 研发费流水线模块
 * rd-pipeline.js
 * ================================
 * 职责：研发费辅助台账流水线启动、研发费结果卡片、报告排版
 * 从 chat-pipeline.js 拆分 (P4 模块化)
 * ================================
 */

const RDPipeline = {
    get backendUrl() {
        return window.ChatPipeline?.backendUrl || window.CONFIG?.backendUrl || '';
    },

    // ========== 研发任务卡片上传状态 ==========
    _rdPendingFiles: [],
    _rdUploadState: 'idle', // idle | uploading | uploaded

    // ========== 场景输入输出配置 ==========
    _getRDInputs(scenarioType) {
        const scenario = window.ChatInput?._rdScenarios?.[scenarioType] || {};
        const templateId = scenario.checklistTemplateId || '';
        // 高新台账 / 辅助帐：比例版，仅需项目情况表
        if (scenarioType === 'high_tech_ledger' || scenarioType === 'auxiliary_accounts') {
            return {
                required: [
                    { text: '📋 项目情况表', isChecklist: true, checklistTemplateId: templateId },
                    { text: '📒 研发序时账' },
                ],
                recommended: [],
                optional: [],
            };
        }
        // 工时台账 / 全套：工时版，需完整资料清单 + 三项独立资料
        // 研发加计扣除鉴证：R_Dtax 流水线
        if (scenarioType === 'rd_tax_cert') {
            return {
                required: [
                    { text: '📊 财务报表' },
                    { text: '📋 余额表' },
                    { text: '📒 序时账' },
                    { text: '📑 研发费用台账' },
                    { text: '📝 研发项目情况表' },
                ],
                recommended: [],
                optional: [],
            };
        }
        // 研发专项审计报告：R_Dtax 流水线（会计师事务所出具）
        if (scenarioType === 'rd_special_audit') {
            return {
                required: [
                    { text: '📊 财务报表' },
                    { text: '📋 余额表' },
                    { text: '📒 序时账' },
                    { text: '📝 研发项目情况表' },
                ],
                recommended: [],
                optional: [
                    { text: '📄 项目立项文件 (PDF/Word，可选)' },
                ],
            };
        }
        // 知识产权文档解析: PDF OCR + (可选) 企业汇总表对比
        if (scenarioType === 'ip_doc_parse') {
            return {
                required: [
                    { text: '🪪 专利证书 PDF (1 个或多个)' },
                ],
                recommended: [
                    { text: '📜 企业知识产权汇总表 XLSX (启用对比 + 近3年底稿)' },
                ],
                optional: [
                    { text: '📦 一并打包上传 .zip / .rar 也可' },
                ],
            };
        }
        // 高新认定预审检查：多源数据交叉比对（基于瑞吉/可诺样本「财务数据审核表」实证）
        if (scenarioType === 'hightech_precheck') {
            return {
                required: [
                    { text: '📊 近 3 年年度审计报告 (PDF)' },
                    { text: '📑 高新技术企业认定专项审计报告 (PDF/XLSX)' },
                    { text: '🧾 汇算清缴期间费用明细表 — 表104000 (PDF/XLSX)' },
                    { text: '🧪 汇算清缴研发费加计扣除明细表 — 表107012 (PDF/XLSX)' },
                    { text: '🏅 汇算清缴高新技术企业优惠情况及明细表 — 表107041 (PDF/XLSX)' },
                ],
                recommended: [
                    { text: '📈 统计局数据 — 表107-1 / 107-2 (PDF/截图)' },
                    { text: '🔥 火炬统计年报数据 (导出/截图)' },
                    { text: '🏢 高企发展年报 (高新区/科技局填报)' },
                    { text: '🌱 科技型中小企业评价 (科技部入库填报)' },
                    { text: '🏛️ 省科技厅年报 / 科创委年报' },
                    { text: '📄 中注协备案的研发加计扣除/汇算清缴鉴证报告 (PDF，含防伪二维码)' },
                ],
                optional: [
                    { text: '📋 近 3 年×4 个季度的季报利润表 (税务系统导出)' },
                    { text: '📰 上市公报数据 (仅上市/挂牌企业)' },
                    { text: '🇨🇳 国有企业专项填报数据 (仅国企)' },
                    { text: '📦 一并打包上传 .zip / .rar 也可' },
                ],
            };
        }
        // 高新专项审计报告：高新技术企业认定专项审计流水线
        if (scenarioType === 'hightech_audit') {
            return {
                required: [
                    { text: '📊 3年财审报告 (PDF)' },
                    { text: '📑 3年企业所得税申报表 (PDF)' },
                    { text: '📒 3年研发费用台账 (XLS/XLSX)' },
                ],
                recommended: [],
                optional: [
                    { text: '📜 近 3 年知识产权汇总表' },
                    { text: '💼 近一年高新技术产品(服务)收入明细' },
                    { text: '📝 近 3 年研发项目情况表' },
                    { text: '👥 公司人员情况表 + 研发人员情况表' },
                    { text: '🪪 近三年知识产权证书复印件 (PDF)' },
                    { text: '🧾 3年全量发票查询导出结果' },
                ],
            };
        }
        // 工时台账 / 全套：工时版，需完整资料清单 + 三项独立资料
        const base = {
            required: [
                { text: '📋 资料清单（项目情况表 + 人员、设备、无形资产参与使用情况表）', isChecklist: true, checklistTemplateId: templateId },
                { text: '📒 研发序时账' },
                { text: '💰 个税申报表' },
                { text: '🏥 社保明细表' },
                { text: '🏭 折旧摊销明细表' },
            ],
            recommended: [],
            optional: [],
        };
        if (scenarioType === 'hourly_full_suite') {
            base.optional = [{ text: '🏦 公积金明细' }];
        }
        return base;
    },

    _getRDOutputs(scenarioType) {
        const all = {
            hourly_full_suite: [
                { icon: '📄', label: '研发支出辅助账（2015版）', desc: '按旧版格式生成，适用于税务备案留档' },
                { icon: '📄', label: '研发支出辅助账（2021版）', desc: '按最新版格式生成，用于加计扣除备案' },
                { icon: '📊', label: '研发费用台账', desc: '按项目汇总研发费用，含人员/设备/材料等六大类' },
                { icon: '📋', label: '可加计扣除归集表', desc: '可加计扣除金额归集，直接用于汇算清缴' },
                { icon: '👤', label: '人员费用分配表', desc: '研发人员工资按项目工时比例分配明细' },
                { icon: '⏱️', label: '人员工时分配表', desc: '研发人员各项目投入工时统计' },
                { icon: '🏭', label: '设备折旧分配表', desc: '研发设备折旧费按使用工时分配到各项目' },
                { icon: '💡', label: '无形资产分配表', desc: '无形资产摊销费按使用比例分配到各项目' },
                { icon: '📊', label: '研发费用工时台账', desc: '完整台账，含全部分配明细' },
            ],
            hourly_ledger: [
                { icon: '📊', label: '研发费用工时台账', desc: '完整台账，含全部分配明细' },
            ],
            auxiliary_accounts: [
                { icon: '📄', label: '研发支出辅助账（2015版）', desc: '按旧版格式生成，适用于税务备案留档' },
                { icon: '📄', label: '研发支出辅助账（2021版）', desc: '按最新版格式生成，用于加计扣除备案' },
            ],
            high_tech_ledger: [
                { icon: '📊', label: '研发费用台账(高新)', desc: '高新认定口径台账，按项目归集研发费用' },
            ],
            rd_tax_cert: [
                { icon: '📋', label: '加计扣除鉴证底稿', desc: '含研发费八大类归集、明细及鉴证工作底稿' },
                { icon: '📝', label: '研发费加计扣除鉴证报告', desc: '税务鉴证报告，可作为汇算清缴附报材料' },
            ],
            rd_special_audit: [
                { icon: '📄', label: '研发专项审计报告', desc: '针对单个研发项目的独立审计意见报告 (docx)' },
                { icon: '📋', label: '专项审计工作底稿', desc: '覆盖立项依据、资金合规、支出归集的工作底稿 (xlsx)' },
                { icon: '📊', label: '项目研发支出明细表', desc: '按六大类归集的项目支出明细 (xlsx)' },
            ],
            hightech_audit: [
                { icon: '📊', label: '高新专项检查数据', desc: '三方核对财审/所得税/研发台账，存载全部中间数据 (xlsx)' },
                { icon: '📋', label: '高新专项底稿', desc: '供审计复核使用的高新认定专项审计底稿 (xlsx)' },
            ],
            hightech_precheck: [
                { icon: '📊', label: '高新认定财务数据审核表', desc: '9 大财务指标 × 3 年 × 14 列数据源的交叉矩阵，源间不一致单元格自动标红 (xlsx)' },
                { icon: '🚦', label: '差异预警明细表', desc: '逐项列出营收/研发费/高新收入/净资产/管理费用 在不同来源间的数值偏差及偏差率 (xlsx)' },
                { icon: '📐', label: '高企三大核心指标合规校验', desc: '自动测算研发费用占比、高新收入占比、销售增长率/净资产增长率，并与申报阈值核对 (xlsx)' },
                { icon: '📝', label: '预审结论备忘录', desc: '通过项/需关注项/不通过项汇总，附整改建议，供项目经理/合伙人复核 (docx)' },
            ],
            ip_doc_parse: [
                { icon: '📜', label: '知识产权汇总表 / 综合对比 + 近3年底稿', desc: '单文件 XLSX；仅 PDF → 单 sheet 算法明细；PDF + 企业 XLSX → 双 sheet (综合对比 + 近3年底稿)' },
            ],
        };
        return all[scenarioType] || all.hourly_full_suite;
    },

    _esc(str) {
        const d = document.createElement('div');
        d.textContent = str;
        return d.innerHTML;
    },

    _apiUrl(path) {
        const base = this.backendUrl || '';
        const normalizedPath = path?.startsWith('/') ? path : `/${path || ''}`;
        return `${base}${normalizedPath}`;
    },

    // ========== 研发任务卡片（咨询模式风格）==========
    showRDTaskCard(scenarioType) {
        console.log('[RDPipeline] showRDTaskCard:', scenarioType);

        // 设置场景 + 模式
        if (window.ChatInput) {
            window.ChatInput._rdScenarioType = scenarioType;
            window.ChatInput.setServiceMode?.('rd');
        }

        // 清理上一个任务状态
        window.ChatInput?.prepareForNewTask?.('rd');
        this._rdPendingFiles = [];
        this._rdUploadState = 'idle';

        // 切换到聊天模式
        const welcomeScreen = document.getElementById('welcome-screen');
        const isWelcomeVisible = welcomeScreen && !welcomeScreen.classList.contains('hidden');
        window.ChatInput?.showChatMode?.();
        welcomeScreen?.classList.add('hidden');
        document.getElementById('messages-container')?.classList.remove('hidden');

        // 获取场景配置
        const scenario = window.ChatInput?._rdScenarios?.[scenarioType] || {};
        const label = scenario.label || '研发资料';

        // 用户气泡
        if (isWelcomeVisible) {
            window.ChatMessages?.addMessage?.(scenario.startText || `🔬 生成${label}`, 'user');
        }

        const cardId = 'rd-upload-' + Date.now();

        // 构建输入资料区
        const inputs = this._getRDInputs(scenarioType);
        const templateId = scenario.checklistTemplateId || '';
        const _inputRow = (item, badgeClass, badgeText) => {
            const text = typeof item === 'string' ? item : (item.text || '');
            return `<div class="flex items-center gap-2">
                <span class="flex-shrink-0 px-1.5 py-0.5 rounded text-xs font-bold ${badgeClass}">${badgeText}</span>
                <span class="flex-1 min-w-0">${text}</span></div>`;
        };
        let inputsHtml = '';
        for (const r of inputs.required) {
            inputsHtml += _inputRow(r, 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 oc-badge-emerald', '必须');
        }
        for (const r of inputs.recommended) {
            inputsHtml += _inputRow(r, 'bg-amber-500/20 text-amber-300 border border-amber-500/30 oc-badge-amber', '建议');
        }
        for (const r of inputs.optional) {
            inputsHtml += _inputRow(r, 'bg-gray-500/20 text-gray-300 border border-gray-500/30 oc-badge-gray', '可选');
        }

        // 构建输出文件区（可折叠，带说明）
        const outputs = this._getRDOutputs(scenarioType);
        const outputListHtml = outputs.map(o =>
            `<div class="flex items-start gap-2 py-1">
                <span class="flex-shrink-0">${o.icon}</span>
                <div class="min-w-0">
                    <span class="text-gray-200">${o.label}</span>
                    <span class="text-gray-500 ml-1">— ${o.desc}</span>
                </div>
            </div>`
        ).join('');

        const cardHtml = `
        <div id="${cardId}" class="rd-upload-card space-y-3 p-4 rounded-2xl border border-white/20 bg-gradient-to-br from-white/10 to-white/5 oc-upload-card" style="width:580px;max-width:min(580px,92vw)">
            <!-- 标题栏 -->
            <div class="flex items-center justify-between pb-2.5 border-b border-white/10">
                <div class="flex items-center gap-2">
                    <span class="text-lg">🔬</span>
                    <span class="font-semibold">${this._esc(label)}</span>
                </div>
                <div class="flex items-center gap-1.5">
                    <span class="rd-status-badge px-2 py-0.5 rounded-full text-xs font-medium bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 oc-badge-emerald">待上传</span>
                </div>
            </div>

            ${scenarioType === 'hightech_precheck' ? `
            <!-- 应用场景说明（hightech_precheck 专属）-->
            <div class="space-y-2 text-xs leading-relaxed">
                <div class="flex items-start gap-2 p-3 rounded-xl bg-gradient-to-r from-sky-500/8 to-cyan-500/8 border border-sky-400/25">
                    <span class="text-base flex-shrink-0">🎯</span>
                    <div class="min-w-0 text-slate-200">
                        <div class="font-semibold text-sky-200 mb-1">应用场景</div>
                        <div class="text-slate-300">高新技术企业 <span class="text-sky-200 font-medium">认定 / 重新认定 / 复审</span> 申报前的财务数据一致性预审。同一个财务指标（营业收入、研发费用、高新产品收入、净资产、管理费用等）需要在 <span class="text-sky-200 font-medium">14 个不同来源</span> 的报表/系统中填报，任何一处口径不一致，都可能被科技局、税务局认定为"前后矛盾"甚至"虚假申报"，导致高企资格被取消并补缴税款。</div>
                    </div>
                </div>
                <div class="flex items-start gap-2 p-3 rounded-xl bg-gradient-to-r from-rose-500/8 to-pink-500/8 border border-rose-400/25">
                    <span class="text-base flex-shrink-0">⚠️</span>
                    <div class="min-w-0 text-slate-200">
                        <div class="font-semibold text-rose-200 mb-1">手工痛点</div>
                        <div class="text-slate-300">9 个指标 × 3 年 × 14 列 = <span class="text-rose-200 font-medium">378 个单元格</span> 需要从年报 PDF、税务申报、专项审计报告、统计局填报截图中逐一抄写校对，研发费占比、销售/净资产增长率还要重新换算，任何一处改动都得重核全部 — 极易遗漏。</div>
                    </div>
                </div>
                <div class="flex items-start gap-2 p-3 rounded-xl bg-gradient-to-r from-emerald-500/8 to-teal-500/8 border border-emerald-400/25">
                    <span class="text-base flex-shrink-0">✨</span>
                    <div class="min-w-0 text-slate-200">
                        <div class="font-semibold text-emerald-200 mb-1">引擎产出</div>
                        <div class="text-slate-300">自动解析 14 类数据源 → 拼装 <span class="text-emerald-200 font-medium">9 × 3 × 14 财务数据审核矩阵</span> → 自动标红跨源差异 → 测算 <span class="text-emerald-200 font-medium">研发费占比 / 高新收入占比 / 销售&净资产增长率</span> 并比对高企认定阈值 → 输出预审备忘录。</div>
                    </div>
                </div>
            </div>` : ''}

            <!-- 需要上传的资料 -->
            <div class="text-xs text-gray-300 space-y-1.5 leading-relaxed">
                <div class="flex items-center justify-between flex-wrap gap-2">
                    ${scenarioType === 'hightech_precheck'
                ? `<button class="rd-inputs-toggle flex items-center gap-1.5 text-sm text-white font-medium hover:text-sky-200 transition-colors"
                                onclick="RDPipeline._toggleInputsList(this)" style="background:none;border:none;cursor:pointer;padding:0">
                                <svg class="w-3.5 h-3.5 transition-transform rd-inputs-chevron" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7"/></svg>
                                <span>📋 需要上传的资料</span>
                                <span class="text-gray-400 font-normal">共 ${inputs.required.length + inputs.recommended.length + inputs.optional.length} 项</span>
                            </button>`
                : `<p class="text-white font-medium text-sm mb-0">📋 需要上传的资料：</p>`}
                    <div class="flex items-center rounded-lg overflow-hidden border border-white/15" style="height:28px">
                        ${templateId ? `<button type="button" onclick="RDPipeline._downloadChecklist('${templateId}')"
                            class="flex items-center gap-1.5 px-3 text-xs text-sky-300 hover:bg-sky-500/15 transition-colors h-full"
                            style="background:rgba(56,189,248,0.08);border:none;cursor:pointer;" title="下载资料清单模板">
                            <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"/></svg>
                            <span>资料清单</span>
                        </button>
                        <div class="w-px h-full bg-white/15"></div>
                        <button type="button" onclick="RDPipeline._downloadSamples('${templateId}')"
                            class="flex items-center gap-1.5 px-3 text-xs text-sky-300 hover:bg-sky-500/15 transition-colors h-full"
                            style="background:rgba(56,189,248,0.08);border:none;cursor:pointer;" title="下载测试样本文件">
                            <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"/></svg>
                            <span>测试样本</span>
                        </button>
                        <div class="w-px h-full bg-white/15"></div>` : ''}
                        <button type="button" onclick="RDPipeline._runDemoSample('${scenarioType}')"
                            class="flex items-center gap-1.5 px-3 text-xs text-sky-300 hover:bg-sky-500/15 transition-colors h-full"
                            style="background:rgba(56,189,248,0.08);border:none;cursor:pointer;" title="使用测试样本直接运行演示">
                            <svg class="w-3.5 h-3.5" fill="currentColor" viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>
                            <span>样本演示</span>
                        </button>
                    </div>
                </div>
                <div class="rd-inputs-list space-y-1.5 ml-1 ${scenarioType === 'hightech_precheck' ? 'hidden' : ''}">${inputsHtml}</div>
            </div>

            <!-- 预期输出（折叠式） -->
            <div class="rd-output-wrapper">
                <button class="rd-output-toggle flex items-center gap-1.5 text-xs text-gray-400 hover:text-emerald-300 transition-colors"
                        onclick="RDPipeline._toggleOutputList(this)" style="background:none;border:none;cursor:pointer;padding:0">
                    <svg class="w-3.5 h-3.5 transition-transform rd-output-chevron" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7"/></svg>
                    <span>📦 查看预期输出</span>
                    <span class="text-gray-500">${outputs.length} 个文件</span>
                </button>
                <div class="rd-output-list hidden mt-2 p-3 rounded-xl bg-white/5 border border-white/10 text-xs text-gray-300 space-y-0.5">
                    ${outputListHtml}
                </div>
            </div>

            <!-- 流程步骤 -->
            <div class="flex items-center justify-center gap-1.5 text-xs text-gray-600 pt-1">
                <span class="text-emerald-500">①</span><span>上传</span>
                <span>→</span>
                <span class="text-emerald-500">②</span><span>${this._esc(scenario.step2Label || '填充')}</span>
                <span>→</span>
                <span class="text-emerald-500">③</span><span>${this._esc(scenario.step3Label || '预检')}</span>
                <span>→</span>
                <span class="text-emerald-500">④</span><span>${this._esc(scenario.step4Label || '生成')}</span>
            </div>

            <!-- 拖拽上传区 -->
            <div class="rd-drop-zone relative flex flex-col items-center justify-center gap-2 p-4 rounded-xl border-2 border-dashed border-white/20 hover:border-emerald-400/40 transition-all cursor-pointer"
                 ondragover="event.preventDefault(); this.classList.add('border-emerald-400/60','bg-emerald-500/5')"
                 ondragleave="this.classList.remove('border-emerald-400/60','bg-emerald-500/5')"
                 ondrop="RDPipeline._onRDDrop(event, this)"
                 onclick="this.querySelector('input[type=file]').click()">
                <input type="file" multiple class="hidden" accept=".xls,.xlsx,.xlsm,.csv,.zip,.rar,.7z,.pdf"
                       onchange="RDPipeline._onRDFileSelect(event, this.closest('.rd-drop-zone'))">
                <div class="w-8 h-8 rounded-full bg-emerald-500/20 flex items-center justify-center">
                    <svg class="w-4 h-4 text-emerald-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12"/>
                    </svg>
                </div>
                <span class="text-sm text-gray-200">拖拽文件到此处，或点击选择</span>
                <span class="text-xs text-gray-400">推荐 .xls / .xlsx — 或将完整资料包压缩为 .zip 一次上传</span>
            </div>

            <!-- 已选文件列表 -->
            <div class="rd-file-list hidden space-y-1.5 max-h-40 overflow-y-auto"></div>

            ${scenario.comingSoon ? `
            <!-- 待开发提示横幅 -->
            <div class="flex items-start gap-2 px-3 py-2.5 rounded-xl bg-gradient-to-r from-amber-500/10 to-orange-500/10 border border-amber-400/30 text-xs text-amber-200 leading-relaxed">
                <span class="text-base flex-shrink-0">🚧</span>
                <div class="min-w-0">
                    <div class="font-semibold text-amber-100 mb-0.5">本功能正在研发中</div>
                    <div class="text-amber-200/90">上传框可正常使用以预览资料组装效果，<span class="text-amber-100 font-medium">「开始」按钮暂未开放</span>，敬请期待正式上线。</div>
                </div>
            </div>` : ''}

            <!-- 提交按钮 + 开始新任务 -->
            <div class="oc-action-row">
                <div class="rd-submit-area">
                    <button onclick="RDPipeline.submitRD(this)" disabled
                        data-coming-soon="${scenario.comingSoon ? '1' : '0'}"
                        class="rd-submit-btn w-full px-4 py-3 ${scenario.comingSoon ? 'bg-gradient-to-r from-slate-500/40 to-zinc-500/40' : 'bg-gradient-to-r from-emerald-600 to-teal-600'} rounded-xl text-white font-semibold text-sm hover:opacity-90 transition-all flex items-center justify-center gap-2 shadow-lg ${scenario.comingSoon ? 'shadow-slate-500/10' : 'shadow-emerald-500/20'} disabled:opacity-50 disabled:cursor-not-allowed"
                        style="border:none;cursor:${scenario.comingSoon ? 'not-allowed' : 'pointer'}">
                        <span>${scenario.comingSoon ? '🚧' : '🚀'}</span><span>${scenario.comingSoon ? '待开发，暂不可用' : this._esc((scenario.startText || '开始生成').replace(/^🔬\s*/, ''))}</span>
                    </button>
                </div>
                <button type="button" onclick="RDPipeline._startNewTask(this)" class="oc-new-task-btn">
                    <span>＋</span><span>开始新任务</span>
                </button>
            </div>
        </div>`;

        window.ChatMessages?.addMessageHTML?.(cardHtml, 'assistant');
        console.log('[RDPipeline] 研发任务卡片已渲染:', cardId);
    },

    /** 「开始新任务」: 清空已上传文件 + 重新渲染同一场景卡片，不回欢迎页 */
    _startNewTask(btn) {
        console.log('[RDPipeline] _startNewTask');
        const card = btn?.closest('.rd-upload-card');
        if (card) card.remove();
        this._rdPendingFiles = [];
        const sc = window.ChatInput?._rdScenarioType;
        if (sc) this.showRDTaskCard(sc);
    },

    // ========== 预期输出折叠/展开 ==========
    _toggleOutputList(btn) {
        const wrapper = btn.closest('.rd-output-wrapper');
        const list = wrapper?.querySelector('.rd-output-list');
        const chevron = wrapper?.querySelector('.rd-output-chevron');
        if (!list) return;
        const hidden = list.classList.toggle('hidden');
        if (chevron) chevron.style.transform = hidden ? '' : 'rotate(90deg)';
    },

    // ========== 输入资料折叠/展开（hightech_precheck 默认折叠）==========
    _toggleInputsList(btn) {
        const card = btn.closest('.rd-upload-card');
        const list = card?.querySelector('.rd-inputs-list');
        const chevron = btn.querySelector('.rd-inputs-chevron');
        if (!list) return;
        const hidden = list.classList.toggle('hidden');
        if (chevron) chevron.style.transform = hidden ? '' : 'rotate(90deg)';
    },

    // ========== 资料清单及测试样本打包下载 ==========
    async _downloadFile(url, fallbackName) {
        try {
            const resp = await (window.utils?.fetchWithAuth?.(url) || fetch(url));
            if (!resp.ok) {
                console.warn('[RDPipeline] 下载失败:', resp.status, url);
                window.ChatMessages?.addMessage?.(window.utils.friendlyHttpError(resp.status, '下载'), 'assistant');
                return;
            }
            const blob = await resp.blob();
            const disposition = resp.headers.get('content-disposition') || '';
            const fnMatch = disposition.match(/filename\*?=(?:UTF-8''|"?)([^";]+)/i);
            const filename = fnMatch ? decodeURIComponent(fnMatch[1]) : fallbackName;
            const a = document.createElement('a');
            a.href = URL.createObjectURL(blob);
            a.download = filename;
            document.body.appendChild(a);
            a.click();
            setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 200);
        } catch (err) {
            console.error('[RDPipeline] 下载异常:', err);
            window.ChatMessages?.addMessage?.(`⚠️ 下载异常：${err.message}`, 'assistant');
        }
    },

    async _downloadChecklist(templateId) {
        if (!templateId) return;
        await this._downloadFile(
            this._apiUrl(`/api/rd-checklist/${encodeURIComponent(templateId)}`),
            '研发资料清单.xls'
        );
    },

    async _downloadSamples(templateId) {
        if (!templateId) return;
        await this._downloadFile(
            this._apiUrl(`/api/rd-samples/${encodeURIComponent(templateId)}`),
            '研发测试样本.zip'
        );
    },

    async _downloadSamplePackage(templateId) {
        if (!templateId) return;
        await this._downloadFile(
            this._apiUrl(`/api/rd-sample-package/${encodeURIComponent(templateId)}`),
            '研发资料清单及测试样本.zip'
        );
    },

    // ========== 演示样本一键运行 ==========
    async _runDemoSample(scenarioType) {

        const scenario = window.ChatInput?._rdScenarios?.[scenarioType] || {};
        const label = scenario.label || '研发资料';

        // 发用户气泡
        window.ChatMessages?.addMessage?.(`▶️ 运行样本演示：${label}`, 'user');
        window.ChatMessages?.addMessage?.('⏳ 正在准备演示样本文件...', 'assistant');

        try {
            // Step 1: 调后端准备样本
            const prepResp = await window.utils.fetchWithAuth(this._apiUrl('/api/rd-demo-run'), {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ scenario_type: scenarioType }),
            });
            if (!prepResp.ok) {
                if (await window.utils.handlePipelineError(prepResp)) return;
                const err = await prepResp.json().catch(() => ({}));
                throw new Error(err.detail || window.utils.friendlyHttpError(prepResp.status));
            }
            const prepData = await prepResp.json();
            console.log('[RDPipeline] 演示样本已准备:', prepData);

            // Step 2: 写入全局状态（模拟上传完成）
            const state = window.ChatState?.state || window.ChatPage?.state;
            if (state) {
                state.taskId = prepData.task_id;
                state.companyName = prepData.company_name || '';
                state.recognizedCompanyName = prepData.recognized_company_name || prepData.company_name || '';
                state.uploadedFiles = prepData.files || [];
            }

            // 设置场景
            if (window.ChatInput) {
                window.ChatInput._rdScenarioType = scenarioType;
                window.ChatInput.setServiceMode?.('rd');
            }
            this._rdUploadState = 'uploaded';

            window.ChatMessages?.addMessage?.(
                `✅ 已准备 ${prepData.files_count} 个演示样本文件，开始运行流水线...`,
                'assistant'
            );

            // Step 3: 直接启动流水线
            await this.startRDPipeline();

        } catch (err) {
            console.error('[RDPipeline] 演示运行失败:', err);
            window.ChatMessages?.addMessage?.(`❌ 演示运行失败: ${err.message}`, 'assistant');
        }
    },

    // ========== 研发卡片文件处理 ==========
    _onRDDrop(event, dropZone) {
        event.preventDefault();
        dropZone.classList.remove('border-emerald-400/60', 'bg-emerald-500/5');
        const files = Array.from(event.dataTransfer?.files || []);
        this._addRDFiles(files, dropZone);
    },

    _onRDFileSelect(event, dropZone) {
        this._addRDFiles(Array.from(event.target.files || []), dropZone);
        event.target.value = '';
    },

    _addRDFiles(files, dropZone) {
        const card = dropZone.closest('.rd-upload-card');
        if (!card) return;

        const ALLOWED = ['.xls', '.xlsx', '.xlsm', '.et', '.csv', '.zip', '.rar', '.7z', '.pdf'];
        const valid = files.filter(f => ALLOWED.includes('.' + f.name.split('.').pop().toLowerCase()));

        if (valid.length < files.length) {
            window.ChatMessages?.addMessage?.(`⚠️ 已跳过 ${files.length - valid.length} 个不支持的文件`, 'assistant');
        }

        for (const f of valid) {
            const exists = this._rdPendingFiles.some(p => p.name === f.name && p.size === f.size);
            if (!exists) this._rdPendingFiles.push(f);
        }

        this._renderRDFileList(card);

        // 文件加入后只启用提交按钮，等待用户主动点击确认（不自动上传）
        if (this._rdPendingFiles.length > 0 && this._rdUploadState === 'idle') {
            const btn = card.querySelector('.rd-submit-btn');
            // 待开发功能：按钮永久禁用，仅允许预览上传效果
            if (btn && btn.dataset.comingSoon !== '1') btn.disabled = false;
            const badge = card.querySelector('.rd-status-badge');
            if (badge) {
                badge.textContent = `${this._rdPendingFiles.length} 个文件`;
                badge.className = 'rd-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 oc-badge-emerald';
            }
        }
    },

    _renderRDFileList(card) {
        const listEl = card.querySelector('.rd-file-list');
        if (!listEl) return;
        if (this._rdPendingFiles.length === 0) {
            listEl.classList.add('hidden');
            listEl.innerHTML = '';
            return;
        }
        listEl.classList.remove('hidden');
        const canRemove = this._rdUploadState === 'idle';
        listEl.innerHTML = this._rdPendingFiles.map((f, i) => {
            const sizeMB = (f.size / 1048576).toFixed(1);
            const ext = f.name.split('.').pop().toLowerCase();
            const isZip = ['zip', 'rar', '7z'].includes(ext);
            const icon = isZip ? '📦' : '📄';
            const removeBtn = canRemove
                ? `<button class="text-gray-600 hover:text-red-400 transition-colors text-xs" onclick="event.stopPropagation(); RDPipeline._removeRDFile(${i}, this)">&times;</button>`
                : '';
            return `<div class="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white/5 text-sm">
                <span class="text-emerald-400">${icon}</span>
                <span class="flex-1 text-gray-300 truncate">${this._esc(f.name)}</span>
                <span class="text-xs text-gray-600">${sizeMB}MB</span>
                ${removeBtn}
            </div>`;
        }).join('');
    },

    _removeRDFile(index, el) {
        if (this._rdUploadState !== 'idle') return;
        this._rdPendingFiles.splice(index, 1);
        const card = el.closest('.rd-upload-card');
        if (!card) return;
        this._renderRDFileList(card);
        const btn = card.querySelector('.rd-submit-btn');
        const badge = card.querySelector('.rd-status-badge');
        if (this._rdPendingFiles.length === 0) {
            if (btn) btn.disabled = true;
            if (badge) {
                badge.textContent = '待上传';
                badge.className = 'rd-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 oc-badge-emerald';
            }
        } else {
            if (badge) {
                badge.textContent = `${this._rdPendingFiles.length} 个文件`;
            }
        }
    },

    // ========== 上传进度条（读秒）— 委托给公共组件 ==========
    _showUploadProgress(card) {
        return window.UploadProgress?.show(card, {
            containerSelector: '.rd-submit-area',
            text: '📤 正在上传并识别文件...',
        }) || { stop() { }, remove() { } };
    },

    // ========== 研发卡片上传 ==========
    async _doRDUpload(card) {
        if (this._rdPendingFiles.length === 0) return;

        // ====== 知识产权文档解析: 限制 PDF 数量与总大小 ======
        const scenarioType = window.ChatInput?._rdScenarioType || '';
        if (scenarioType === 'ip_doc_parse') {
            const pdfCount = this._rdPendingFiles.filter(f => /\.pdf$/i.test(f.name)).length;
            const totalBytes = this._rdPendingFiles.reduce((s, f) => s + (f.size || 0), 0);
            const MAX_PDF = 50;
            const MAX_BYTES = 50 * 1024 * 1024;
            if (pdfCount > MAX_PDF) {
                window.ChatMessages?.addMessage?.(`❌ 单次最多上传 ${MAX_PDF} 个 PDF 文件（当前 ${pdfCount} 个）。请分批上传。`, 'assistant');
                return;
            }
            if (totalBytes > MAX_BYTES) {
                const mb = (totalBytes / 1024 / 1024).toFixed(1);
                window.ChatMessages?.addMessage?.(`❌ 单次上传总大小不能超过 50 MB（当前 ${mb} MB）。请压缩或分批上传。`, 'assistant');
                return;
            }
        }

        this._rdUploadState = 'uploading';

        const badge = card.querySelector('.rd-status-badge');
        const btn = card.querySelector('.rd-submit-btn');
        const dropZone = card.querySelector('.rd-drop-zone');

        if (badge) {
            badge.textContent = '上传中';
            badge.className = 'rd-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium bg-sky-500/20 text-sky-300 border border-sky-500/30 oc-badge-sky';
        }
        if (btn) {
            btn.disabled = true;
            btn.innerHTML = '<span>⏳</span><span>上传中...</span>';
        }
        if (dropZone) {
            dropZone.style.pointerEvents = 'none';
            dropZone.style.opacity = '0.5';
        }

        // ⭐ 启动上传读秒进度条
        const uploadProgress = this._showUploadProgress(card);

        const backendUrl = this.backendUrl;

        try {
            let result;
            const ossEnabled = window.OSSUpload && await window.OSSUpload.isEnabled();
            const useOSS = ossEnabled && this._rdPendingFiles.some(f => window.OSSUpload.shouldUseOSS(f));

            if (useOSS) {
                result = await window.OSSUpload.uploadFiles(this._rdPendingFiles);
            } else {
                const formData = new FormData();
                for (const f of this._rdPendingFiles) {
                    formData.append('files', f);
                }
                const resp = await window.utils.fetchWithAuth(`${backendUrl}/api/upload-and-unpack`, {
                    method: 'POST',
                    body: formData,
                });
                if (!resp.ok) {
                    if (await window.utils.handlePipelineError(resp)) return;
                    const errBody = await resp.json().catch(() => ({}));
                    throw new Error(errBody.detail || window.utils.friendlyHttpError(resp.status, '上传'));
                }
                result = await resp.json();
            }

            console.log('[RDPipeline] 上传完成:', result);

            // 保存到全局状态
            const state = window.ChatState?.state || window.ChatPage?.state;
            if (state) {
                if (result.task_id) state.taskId = result.task_id;
                if (result.company_name) state.companyName = result.company_name;
                if (result.recognized_company_name) state.recognizedCompanyName = result.recognized_company_name;
                if (result.audit_date) state.auditDate = result.audit_date;
                if (!state.uploadedFiles) state.uploadedFiles = [];
                if (result.files) {
                    for (const f of result.files) {
                        state.uploadedFiles.push({ name: f.filename, category: f.category });
                    }
                }
            }

            this._rdUploadState = 'uploaded';
            uploadProgress.stop(true);  // ✅ 上传成功，进度条变绿

            if (badge) {
                badge.textContent = '待确认';
                badge.className = 'rd-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium bg-amber-500/20 text-amber-300 border border-amber-500/30 oc-badge-amber';
            }
            if (btn) {
                btn.disabled = true;
                btn.innerHTML = '<span>✅</span><span>上传完成</span>';
            }

            // 上传完成后自动弹出公司名称确认卡片（替换当前上传卡片）
            this._showCompanyConfirmCard(card);

        } catch (e) {
            console.error('[RDPipeline] 上传失败:', e);
            uploadProgress.stop(false);  // ❌ 上传失败，进度条变红
            this._rdUploadState = 'idle';
            if (badge) {
                badge.textContent = '上传失败';
                badge.className = 'rd-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium bg-red-500/20 text-red-300 border border-red-500/30 oc-badge-red';
            }
            if (btn) {
                btn.disabled = false;
                btn.innerHTML = '<span>🔄</span><span>重新上传</span>';
                btn.onclick = () => { btn.onclick = null; this._doRDUpload(card); };
            }
            if (dropZone) {
                dropZone.style.pointerEvents = '';
                dropZone.style.opacity = '';
            }
            window.ChatMessages?.addMessage?.(`⚠️ 上传失败: ${e.message}`, 'assistant');
        }
    },

    // ========== 上传完成后自动弹出公司名称确认卡片 ==========
    _showCompanyConfirmCard(cardEl) {
        const state = window.ChatState?.state || window.ChatPage?.state;
        const scenarioType = window.ChatInput?._rdScenarioType || '';
        const pt = scenarioType === 'rd_tax_cert' ? 'rd_tax_cert'
            : scenarioType === 'rd_special_audit' ? 'rd_special_audit'
                : scenarioType === 'hightech_audit' ? 'hightech_audit'
                    : scenarioType === 'hightech_precheck' ? 'hightech_precheck'
                        : scenarioType === 'ip_doc_parse' ? 'ip_doc_parse'
                            : 'rd';
        if (state) state.pipelineType = pt;
        const classifiedFiles = { balance: null, journal: null, statement: [], prior_report: null, income_tax_annual: null, income_tax_quarterly: null, vat_return: null };
        const showFn = window.AuditConfirm?.showFileCardsUI?.bind(window.AuditConfirm)
            || window.ChatResult?.showFileCardsUI?.bind(window.ChatResult);
        if (showFn) {
            showFn(classifiedFiles, { pipelineType: pt, replaceElement: cardEl || undefined });
        } else {
            // 降级：直接启动流水线
            this.startRDPipeline();
        }
    },

    // ========== 研发卡片提交（降级入口） ==========
    async submitRD(btnEl) {
        const card = btnEl.closest('.rd-upload-card');
        if (this._rdUploadState === 'idle' && this._rdPendingFiles.length > 0) {
            await this._doRDUpload(card);
            return; // _doRDUpload 成功后会自动弹出确认卡片
        }
        if (this._rdUploadState !== 'uploaded') {
            window.ChatMessages?.addMessage?.('请先上传研发资料文件。', 'assistant');
            return;
        }
        // 已上传但确认卡片未显示时的降级处理
        if (btnEl) {
            btnEl.disabled = true;
            btnEl.innerHTML = '<span>✅</span><span>上传完成</span>';
        }
        this._showCompanyConfirmCard(card);
    },

    _getScenarioConfig(data) {
        const state = window.ChatState?.state || window.ChatPage?.state || {};
        const scenarioType = data?.scenario_type || state.rdScenarioType || window.ChatInput?.getRDScenarioType?.();
        const catalog = window.ChatInput?._rdScenarios || {};
        return catalog[scenarioType] || {
            label: '研发费辅助台账',
            filesSummary: '',
            startText: '🔬 生成研发费辅助台账',
        };
    },

    // ========== 报告排版流水线 ==========
    async startReportLayout() {
        console.log('[RDPipeline] startReportLayout called');
        if (window.ChatMessages?.addMessage) {
            window.ChatMessages.addMessage(
                '📐 请使用上方的 **文件转换器** 上传报告文件并点击「开始排版」按钮。\n\n' +
                '> 支持 .xlsx 格式的财审报告',
                'assistant'
            );
        }
    },

    // ========== 研发费辅助台账流水线 ==========
    async startRDPipeline() {
        console.log('[RDPipeline] startRDPipeline called');
        const state = window.ChatState?.state || window.ChatPage?.state;
        if (!state?.taskId) {
            if (window.ChatMessages?.addMessage) {
                window.ChatMessages.addMessage('请先上传文件。', 'assistant');
            }
            return;
        }

        // ⭐ 配额检查
        const quotaResult = await window.ChatPipeline.checkQuotaBeforeStart();
        if (!quotaResult.allowed) {
            if (window.membership?.showQuotaExhaustedModal) {
                window.membership.showQuotaExhaustedModal(
                    'generate_workpaper',
                    quotaResult.message || '底稿生成配额已用完'
                );
            } else if (window.ChatMessages?.addMessage) {
                window.ChatMessages.addMessage(
                    `⚠️ ${quotaResult.message || '配额不足，无法生成辅助台账。请升级套餐或等待配额重置。'}`,
                    'assistant'
                );
            }
            return;
        }

        state.isProcessing = true;
        state.startTime = Date.now();
        state.lastStep = '';

        const scenarioType = window.ChatInput?.getRDScenarioType?.() || 'hourly_full_suite';
        const scenario = this._getScenarioConfig({ scenario_type: scenarioType });
        const rdType = window.ChatInput?.getRDType?.() || scenario.rdType || 'hourly';
        const templateVersion = window.ChatInput?.getRDTemplateVersion?.() || scenario.templateVersion || 'v2021';
        const yearMatch = String(state.auditYear || state.auditDate || '').match(/\d{4}/);
        const auditYear = yearMatch ? parseInt(yearMatch[0], 10) : 0;
        state.rdScenarioType = scenarioType;
        state.rdScenarioLabel = scenario.label;

        // 显示进度卡片
        if (window.ChatProgress?.show) {
            const _progressType = scenarioType === 'hightech_audit' ? 'hightech_audit' : 'rd';
            window.ChatProgress.show(_progressType);
            if (window.ChatProgress?.syncCompanyName) {
                window.ChatProgress.syncCompanyName();
            }
            const _startEmoji = scenarioType === 'hightech_audit' ? '🏆' : '🔬';
            window.ChatProgress.addLogLine(`${_startEmoji} 启用 OpenCPAi 引擎生成${scenario.label}...`, 'info');
        }

        try {
            // 研发加计扣除鉴证走独立的 R_Dtax 流水线
            const isRDTaxCert = scenarioType === 'rd_tax_cert';
            const isRDSpecialAudit = scenarioType === 'rd_special_audit';
            const isHightechAudit = scenarioType === 'hightech_audit';
            const isIpDocParse = scenarioType === 'ip_doc_parse';
            const apiUrl = isRDTaxCert
                ? `${this.backendUrl}/api/run-rdtax-pipeline`
                : isRDSpecialAudit
                    ? `${this.backendUrl}/api/run-rd-special-audit`
                    : isHightechAudit
                        ? `${this.backendUrl}/api/run-hightech-audit-pipeline`
                        : isIpDocParse
                            ? `${this.backendUrl}/api/run-ip-doc-parse-pipeline`
                            : `${this.backendUrl}/api/run-rd-pipeline`;
            const requestBody = isRDTaxCert
                ? {
                    source: 'upload',
                    task_id: state.taskId,
                    company_name: state.companyName || '',
                    tax_firm_name: state.taxFirmName || '',
                    tax_id: state.taxId || '',
                    audit_end_date: state.auditDate || '',
                    year: auditYear,
                }
                : isRDSpecialAudit
                    ? {
                        source: 'upload',
                        task_id: state.taskId,
                        company_name: state.companyName || '',
                        firm_name: state.firmName || '',
                        tax_id: state.taxId || '',
                        audit_end_date: state.auditDate || '',
                        year: auditYear,
                        project_name: state.projectName || '',
                    }
                    : isHightechAudit
                        ? {
                            source: 'upload',
                            task_id: state.taskId,
                            company_name: state.companyName || '',
                            firm_name: state.firmName || '',
                            firm_type: state.firmType || 'accounting',
                            tax_id: state.taxId || '',
                            audit_end_date: state.auditDate || '',
                            year: auditYear,
                            report_year_start: state.reportYearStart || null,
                            report_year_end: state.reportYearEnd || null,
                            report_years_count: state.reportYearsCount || null,
                        }
                        : isIpDocParse
                            ? {
                                source: 'upload',
                                task_id: state.taskId,
                                company_name: state.companyName || '',
                                year: auditYear || null,
                                cutoff_years: 3,
                            }
                            : {
                                source: 'upload',
                                task_id: state.taskId,
                                scenario_type: scenarioType,
                                rd_type: rdType,
                                template_version: templateVersion,
                                company_name: state.companyName || '',
                                recognized_company_name: state.recognizedCompanyName || '',
                                tax_id: state.taxId || '',
                                year: auditYear,
                            };

            const response = await window.utils.fetchWithAuth(apiUrl, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(requestBody),
            });

            // 统一错误处理 (403套餐不足 / 429额度不足)
            if (await window.utils.handlePipelineError(response)) return;

            if (!response.ok) {
                const error = await response.json().catch(() => ({}));
                throw new Error(error.detail || window.utils.friendlyHttpError(response.status));
            }

            const data = await response.json();
            console.log('[RDPipeline] 研发费辅助台账流水线启动:', data);

            if (window.ChatProgress) {
                window.ChatProgress.addLogLine(`🔬 ${scenario.label}引擎已启动...`, 'info');
                window.ChatProgress.startTimer();
                window.ChatProgress.startLogsAnimation?.();
            }

            // 使用通用轮询，task_type 根据场景决定
            const pollTaskType = isRDTaxCert ? 'rd_tax_cert'
                : isRDSpecialAudit ? 'rd_special_audit'
                    : isHightechAudit ? 'hightech_audit'
                        : isIpDocParse ? 'ip_doc_parse'
                            : 'rd_ledger';
            window.ChatPipeline.pollTaskStatus(state.taskId, pollTaskType);

        } catch (error) {
            console.error('[RDPipeline] 研发费流水线启动失败:', error);
            if (window.ChatMessages?.addMessage) {
                window.ChatMessages.addMessage(`❌ 研发费流水线启动失败：${error.message}`, 'assistant');
            }
            state.isProcessing = false;
            if (window.ChatProgress?.hide) {
                window.ChatProgress.hide();
            }
        }
    },

    // ========== 研发费辅助台账结果卡片 ==========
    _showRDResult(data) {
        console.log('[RDPipeline] _showRDResult called');
        const state = window.ChatState?.state || window.ChatPage?.state;
        const scenarioType = data?.scenario_type || state?.rdScenarioType || '';

        // 根据业务场景过滤产物：所有场景不输出主计算表，工时台账和加计扣除备查资料均输出校验报告
        const _SCENARIOS_WITH_VALIDATION = new Set(['hourly_ledger', 'hourly_full_suite']);
        const excludedTypes = new Set(['rd_main_calc']);
        if (!_SCENARIOS_WITH_VALIDATION.has(scenarioType)) {
            excludedTypes.add('rd_validation_report');
        }
        const outputFiles = (data.output_files || []).filter(f => !excludedTypes.has(f.type));

        const taskId = data.task_id || state?.taskId || '';
        const backendUrl = this.backendUrl;
        const scenario = this._getScenarioConfig(data);
        const fileOrder = ['file0', 'file1', 'file2', 'file3', 'file4', 'file5', 'file6', 'file7', 'file8', 'rd_auxiliary_ledger', 'rd_ledger_detail', 'rd_collection', 'rd_personnel_fee', 'rd_personnel_hours', 'rd_equipment', 'rd_intangible', 'rd_validation_report', 'rd_tax_cert_workpaper', 'rd_tax_cert_report', 'rd_tax_cert_output', 'rd_special_audit_report', 'rd_special_audit_workpaper', 'rd_special_audit_detail', 'hightech_check_data', 'hightech_workpaper', 'ip_doc_parse', 'ip_doc_compare'];
        outputFiles.sort((left, right) => {
            const leftIndex = fileOrder.indexOf(left.type);
            const rightIndex = fileOrder.indexOf(right.type);
            return (leftIndex === -1 ? 999 : leftIndex) - (rightIndex === -1 ? 999 : rightIndex);
        });

        // 计算耗时
        let elapsed = 0;
        if (data.elapsed_seconds && data.elapsed_seconds > 0) {
            elapsed = Math.round(data.elapsed_seconds);
        } else if (data.elapsed_time) {
            elapsed = Math.round(data.elapsed_time);
        } else if (state?.isProcessing && state?.startTime) {
            elapsed = Math.floor((Date.now() - state.startTime) / 1000);
        }
        const mins = Math.floor(elapsed / 60);
        const secs = (elapsed % 60).toString().padStart(2, '0');
        const timeStr = `${mins.toString().padStart(2, '0')}:${secs}`;

        const companyName = data.company_name || state?.companyName || '未知公司';
        const auditYear = data.audit_year || (new Date().getFullYear() - 1).toString();
        const displayName = `${companyName}(${auditYear})`;

        // 研发专属统计
        const rdStats = data.rd_stats || {};
        const projectCount = rdStats.project_count || 0;
        const personnelCount = rdStats.personnel_count || 0;
        const totalAmount = rdStats.total_amount || 0;

        const zipDownloadUrl = getAuthUrl(`${backendUrl}/api/download-pipeline-zip/${taskId}`);

        // 门控触发判定：工时业务场景（工时台账 / 工时+备查资料）下，后端会在数据不一致时
        // 删除全部 file0~file8 等业务产物、只保留校验报告。因此只要"过滤后产物 = 仅校验报告"
        // 即视为门控触发，切换为黄色告警样式，并隐藏"业务场景/文件数"小卡片。
        const _HOURLY_GATE_SCENARIOS = new Set(['hourly_ledger', 'hourly_full_suite']);
        const _onlyValidationReport = outputFiles.length > 0
            && outputFiles.every(f => f.type === 'rd_validation_report');
        const gateTriggered = _HOURLY_GATE_SCENARIOS.has(scenarioType) && _onlyValidationReport;
        console.debug('[RDPipeline] gate check', {
            scenarioType,
            outputTypes: outputFiles.map(f => f.type),
            onlyValidationReport: _onlyValidationReport,
            gateTriggered,
        });

        // 统计横条（有数据时显示）
        const statsItems = [];
        if (projectCount > 0) statsItems.push(`🔬 ${projectCount} 个项目`);
        if (personnelCount > 0) statsItems.push(`👤 ${personnelCount} 人`);
        if (totalAmount > 0) statsItems.push(`💰 ¥${totalAmount.toLocaleString('zh-CN', { minimumFractionDigits: 2 })}`);
        const statsHtml = statsItems.length > 0 ? `
                <div class="flex items-center justify-center gap-3 mb-4 py-2.5 px-4 bg-zinc-800/60 rounded-xl text-xs text-gray-300">
                    ${statsItems.join('<span class="text-white/15">|</span>')}
                </div>` : '';

        const scenarioMetaHtml = gateTriggered ? '' : `
                <div class="flex flex-wrap items-center justify-center gap-2 mb-4 text-xs">
                    <span class="px-3 py-1 rounded-full border oc-badge-emerald">${scenario.label}</span>
                    <span class="px-3 py-1 rounded-full bg-white/5 text-gray-300 border border-white/10">${scenario.filesSummary || `${outputFiles.length} 个文件`}</span>
                </div>`;

        // 文件类型配置
        const rdFileConfig = {
            file0: { label: '研发支出辅助账（2015版）', color: 'purple', iconPath: 'M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z' },
            file1: { label: '研发支出辅助账（2021版）', color: 'emerald', iconPath: 'M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z' },
            file2: { label: '研发费用台账', color: 'blue', iconPath: 'M9 17v-2m3 2v-4m3 4v-6m2 10H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z' },
            file3: { label: '可加计扣除归集表', color: 'green', iconPath: 'M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01' },
            file4: { label: '人员费用分配表', color: 'cyan', iconPath: 'M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z' },
            file5: { label: '人员工时分配表', color: 'teal', iconPath: 'M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z' },
            file6: { label: '设备折旧分配表', color: 'orange', iconPath: 'M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.066 2.573c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.573 1.066c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.066-2.573c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z M15 12a3 3 0 11-6 0 3 3 0 016 0z' },
            file7: { label: '无形资产分配表', color: 'rose', iconPath: 'M19.428 15.428a2 2 0 00-1.022-.547l-2.387-.477a6 6 0 00-3.86.517l-.318.158a6 6 0 01-3.86.517L6.05 15.21a2 2 0 00-1.806.547M8 4h8l-1 1v5.172a2 2 0 00.586 1.414l5 5c1.26 1.26.367 3.414-1.415 3.414H4.828c-1.782 0-2.674-2.154-1.414-3.414l5-5A2 2 0 009 10.172V5L8 4z' },
            file8: { label: '研发费用工时台账', color: 'blue', iconPath: 'M9 17v-2m3 2v-4m3 4v-6m2 10H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z' },
            rd_auxiliary_ledger: { label: '研发支出辅助账', color: 'purple', iconPath: 'M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z' },
            rd_ledger_detail: { label: '研发费用台账', color: 'blue', iconPath: 'M9 17v-2m3 2v-4m3 4v-6m2 10H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z' },
            rd_main_calc: { label: '主计算表(已填充)', color: 'emerald', iconPath: 'M9 7h6m0 10v-3m-3 3h.01M9 17h.01M9 14h.01M12 14h.01M15 11h.01M12 11h.01M9 11h.01M7 21h10a2 2 0 002-2V5a2 2 0 00-2-2H7a2 2 0 00-2 2v14a2 2 0 002 2z' },
            rd_validation_report: { label: '校验报告', color: 'amber', iconPath: 'M9 12h6m-6 4h6m-7 4h8a2 2 0 002-2V7.414a1 1 0 00-.293-.707l-4.414-4.414A1 1 0 0012.586 2H8a2 2 0 00-2 2v14a2 2 0 002 2z' },
            rd_collection: { label: '加计扣除归集表', color: 'green', iconPath: 'M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01' },
            rd_personnel_fee: { label: '人员费用分配表', color: 'cyan', iconPath: 'M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z' },
            rd_personnel_hours: { label: '人员工时分配表', color: 'teal', iconPath: 'M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z' },
            rd_equipment: { label: '设备折旧分配表', color: 'orange', iconPath: 'M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.066 2.573c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.573 1.066c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.066-2.573c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z M15 12a3 3 0 11-6 0 3 3 0 016 0z' },
            rd_intangible: { label: '无形资产分配表', color: 'rose', iconPath: 'M19.428 15.428a2 2 0 00-1.022-.547l-2.387-.477a6 6 0 00-3.86.517l-.318.158a6 6 0 01-3.86.517L6.05 15.21a2 2 0 00-1.806.547M8 4h8l-1 1v5.172a2 2 0 00.586 1.414l5 5c1.26 1.26.367 3.414-1.415 3.414H4.828c-1.782 0-2.674-2.154-1.414-3.414l5-5A2 2 0 009 10.172V5L8 4z' },
            rd_tax_cert_workpaper: { label: '加计扣除鉴证底稿', color: 'violet', iconPath: 'M9 17v-2m3 2v-4m3 4v-6m2 10H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z' },
            rd_tax_cert_report: { label: '研发费加计扣除鉴证报告', color: 'blue', iconPath: 'M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z' },
            rd_tax_cert_output: { label: '研发鉴证输出文件', color: 'blue', iconPath: 'M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z' },
            rd_special_audit_report: { label: '研发专项审计报告', color: 'cyan', iconPath: 'M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z' },
            rd_special_audit_workpaper: { label: '专项审计工作底稿', color: 'cyan', iconPath: 'M9 17v-2m3 2v-4m3 4v-6m2 10H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z' },
            rd_special_audit_detail: { label: '项目研发支出明细表', color: 'cyan', iconPath: 'M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z' },
            hightech_check_data: { label: '高新专项检查数据', color: 'purple', iconPath: 'M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z' },
            hightech_workpaper: { label: '高新专项底稿', color: 'violet', iconPath: 'M9 17v-2m3 2v-4m3 4v-6m2 10H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z' },
        };
        const colorClasses = {
            purple: 'bg-purple-500', blue: 'bg-blue-500', green: 'bg-green-600',
            cyan: 'bg-cyan-500', teal: 'bg-teal-500', orange: 'bg-orange-500', rose: 'bg-rose-500',
            emerald: 'bg-emerald-500', amber: 'bg-amber-500', violet: 'bg-violet-500',
        };
        const colorHover = {
            purple: 'bg-purple-500/80 hover:bg-purple-500', blue: 'bg-blue-500/80 hover:bg-blue-500',
            green: 'bg-green-600/80 hover:bg-green-600', cyan: 'bg-cyan-500/80 hover:bg-cyan-500',
            teal: 'bg-teal-500/80 hover:bg-teal-500', orange: 'bg-orange-500/80 hover:bg-orange-500',
            rose: 'bg-rose-500/80 hover:bg-rose-500', emerald: 'bg-emerald-500/80 hover:bg-emerald-500', amber: 'bg-amber-500/80 hover:bg-amber-500',
            violet: 'bg-violet-500/80 hover:bg-violet-500',
        };

        // 生成文件卡片
        const fileCardsHtml = outputFiles.map((f) => {
            const cfg = rdFileConfig[f.type] || { label: '输出文件', color: 'blue', iconPath: 'M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z' };
            const bgColor = colorClasses[cfg.color] || 'bg-blue-500';
            const hoverColor = colorHover[cfg.color] || 'bg-blue-500/80 hover:bg-blue-500';
            const downloadUrl = getAuthUrl(`${backendUrl}/api/download-pipeline-file/${taskId}/${f.type}`);
            const fileName = f.name || 'unknown.xlsx';
            const safeFileName = fileName.replace(/'/g, "\\'");

            return `
                    <div class="group flex items-center gap-4 p-3.5 bg-zinc-800/80 rounded-xl border border-white/10">
                        <div class="w-10 h-10 flex-shrink-0 ${bgColor} rounded-xl flex items-center justify-center shadow-lg">
                            <svg class="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="${cfg.iconPath}"></path>
                            </svg>
                        </div>
                        <div class="flex-1 min-w-0">
                            <p class="font-bold text-sm text-white mb-0.5">${cfg.label}</p>
                            <p class="text-xs text-gray-400 truncate">${fileName}</p>
                        </div>
                        <div class="flex gap-2">
                            <button onclick="ChatResult.openExcelPreview('${taskId}', '${f.type}', '${safeFileName}')"
                                    class="flex-shrink-0 w-9 h-9 flex items-center justify-center ${hoverColor} rounded-lg transition-all" title="预览">
                                <svg class="w-4 h-4 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"></path>
                                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"></path>
                                </svg>
                            </button>
                            <a href="${downloadUrl}" target="_blank"
                               class="flex-shrink-0 w-9 h-9 flex items-center justify-center ${bgColor} hover:opacity-80 rounded-lg transition-all" title="下载">
                                <svg class="w-4 h-4 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"></path>
                                </svg>
                            </a>
                        </div>
                    </div>`;
        }).join('');

        const headerBlockHtml = gateTriggered ? `
                <!-- 门控触发：黄色告警样式 -->
                <div class="text-center mb-6">
                    <div class="w-16 h-16 mx-auto bg-yellow-500 rounded-full flex items-center justify-center mb-4 shadow-lg shadow-yellow-500/30">
                        <svg class="w-8 h-8 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="3" d="M12 9v3m0 3h.01M10.29 3.86l-8.18 14.18A2 2 0 003.84 21h16.32a2 2 0 001.73-2.96L13.71 3.86a2 2 0 00-3.42 0z"></path>
                        </svg>
                    </div>
                    <h3 class="text-xl font-bold mb-2">数据存在差异，请查阅校验报告并修正资料后重新运行</h3>
                    <p class="text-sm text-gray-400 flex items-center justify-center gap-2">
                        <span class="inline-block w-2 h-2 bg-yellow-500 rounded-full"></span>
                        总耗时: ${timeStr}
                    </p>
                </div>
        ` : `
                <!-- 成功图标 -->
                <div class="text-center mb-6">
                    <div class="w-16 h-16 mx-auto bg-green-500 rounded-full flex items-center justify-center mb-4 shadow-lg shadow-green-500/30">
                        <svg class="w-8 h-8 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="3" d="M5 13l4 4L19 7"></path>
                        </svg>
                    </div>
                    <h3 class="text-xl font-bold mb-2">🎉 ${scenario.label}生成完成！</h3>
                    <p class="text-sm text-gray-400 flex items-center justify-center gap-2">
                        <span class="inline-block w-2 h-2 bg-green-500 rounded-full"></span>
                        总耗时: ${timeStr}
                    </p>
                </div>
        `;

        const resultHtml = ChatUI.botCard(`
                ${headerBlockHtml}

                ${scenarioMetaHtml}
                ${statsHtml}

                <!-- 文件卡片 -->
                <div class="flex flex-col gap-2.5 mb-4">
                    ${fileCardsHtml}
                </div>

                <!-- 底部按钮 -->
                <div class="grid grid-cols-3 gap-3 mt-4 max-w-lg mx-auto">
                    <a href="${zipDownloadUrl}" target="_blank"
                       class="flex items-center justify-center gap-2 px-4 py-3 bg-emerald-600 hover:bg-emerald-500 rounded-xl text-sm font-medium text-white transition-all shadow-lg shadow-emerald-600/20">
                        <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"></path>
                        </svg>
                        📦 下载全部
                    </a>
                    <button onclick="ChatResult.shareResult()" class="flex items-center justify-center gap-2 px-4 py-3 bg-gradient-to-r from-violet-600 to-blue-600 hover:from-violet-500 hover:to-blue-500 rounded-xl text-sm font-bold text-white transition-all shadow-lg shadow-violet-600/20">
                        <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8.684 13.342C8.886 12.938 9 12.482 9 12c0-.482-.114-.938-.316-1.342m0 2.684a3 3 0 110-2.684m0 2.684l6.632 3.316m-6.632-6l6.632-3.316m0 0a3 3 0 105.367-2.684 3 3 0 00-5.367 2.684zm0 9.316a3 3 0 105.368 2.684 3 3 0 00-5.368-2.684z"></path>
                        </svg>
                        分享好友
                    </button>
                    <button onclick="ChatInput.resetChat()"
                            class="flex items-center justify-center px-4 py-3 bg-white/5 hover:bg-white/10 rounded-xl border border-white/10 text-sm text-gray-400 transition-all">
                        + 处理新文件
                    </button>
                </div>

                <!-- 下载有效期 -->
                <div class="text-xs text-gray-500 text-center mt-4 flex items-center justify-center gap-1.5">
                    <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" stroke-width="1.5"><path stroke-linecap="round" stroke-linejoin="round" d="M12 6v6h4.5m4.5 0a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                    下载有效期至 ${(() => { const d = new Date(); d.setDate(d.getDate() + 30); return d.toLocaleDateString('zh-CN', { year: 'numeric', month: 'long', day: 'numeric' }); })()}
                </div>

                <!-- 免责声明 -->
                <div class="text-xs text-gray-400 text-center mt-6 px-4 leading-relaxed border-t border-white/10 pt-4">
                    <span class="text-yellow-400 font-medium">⚠️ 免责声明：</span>本系统生成的研发费辅助台账仅供参考，不构成专业意见。AI辅助生成的内容可能存在错误或遗漏，请注册会计师在使用前进行专业复核与判断。
                </div>
        `, { id: 'result-card', innerClass: 'flex-1 max-w-4xl bg-gradient-to-b from-gray-800/50 to-gray-900/50 rounded-2xl rounded-tl-sm p-6 border border-white/10' });

        // ⭐ 直接插入DOM，不经过 addMessageHTML（避免双Jenny头像）
        const $messagesContainer = document.getElementById('messages-container');
        if ($messagesContainer) {
            $messagesContainer.insertAdjacentHTML('beforeend', resultHtml);
        }

        // 多次延迟滚动，确保卡片完全进入视口
        if (window.ChatMessages?.scrollToBottom) {
            window.ChatMessages.scrollToBottom();
            setTimeout(() => window.ChatMessages.scrollToBottom(), 200);
            setTimeout(() => window.ChatMessages.scrollToBottom(), 600);
        }

        // 更新状态
        if (state) {
            state.isProcessing = false;
        }

        // 显示配额提示
        window.ChatPipeline?.showRemainingQuotaHint?.();
    },
};

window.RDPipeline = RDPipeline;
