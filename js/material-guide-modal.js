/**
 * material-guide-modal.js — 资料准备指南弹窗 v1.0
 *
 * 职责:
 *   - 点击「需要准备哪些文件？」药丸，弹出 Modal 而非发送聊天消息
 *   - 弹窗内容: 标题 + 模式图标 + 资料表格 + 图片预留区 + 下载清单按钮
 *   - 不污染对话流，可反复打开
 *
 * 设计原则:
 *   1. 配置驱动 — GUIDE_CONFIGS 定义各模式内容
 *   2. 复用 help-modal-overlay CSS 样式模式
 *   3. 所有函数带 [MaterialGuide] 日志前缀
 *   4. 暴露 window.MaterialGuideModal 供外部调用
 *
 * @version 1.0.0 | 2026-04-02
 */

'use strict';

const MaterialGuideModal = {

    /** 当前弹窗 overlay 元素 */
    _$overlay: null,

    // ══════════════════════════════════════════════════════════
    // 配置表
    // ══════════════════════════════════════════════════════════

    GUIDE_CONFIGS: {
        preaudit: {
            icon: '🔍',
            title: '预审检查 — 资料准备指南',
            accentColor: 'blue',
            description: '预审引擎自动扫描五大维度，快速发现账套问题。至少上传科目余额表即可启动，2分钟出结果。',
            materials: [
                { icon: '📊', name: '科目余额表', format: 'Excel (.xlsx)', required: true, note: '必需，系统识别公司名称和审计期间' },
                { icon: '📒', name: '序时账 / 明细账', format: 'Excel (.xlsx)', required: false, important: true, note: '检查维度更全面' },
                { icon: '📈', name: '财务报表（三表）', format: 'Excel / PDF', required: false, important: true, note: '勾稽关系验证更准确' },
                { icon: '📄', name: '上年审计报告', format: 'PDF', required: false, note: '用于期初对比分析' },
            ],
            tips: '💡 文件越完整，检查维度越全面。一次性拖入全部文件即可。',
            checklistFile: null,
            illustration: null,
            smartTips: [
                { icon: '📊', text: '科目余额表如果包含辅助核算，建议先用「帮我解析科目余额表」功能合并，或在财务软件中合并导出' },
                { icon: '📄', text: '审计报告建议提供电子签章版 PDF（纯文本可复制的），扫描件识别可能有偏差' },
                { icon: '📁', text: '文件名建议保留能反映内容的关键词，如“科目余额表2025”，识别更准确' },
                { icon: '📤', text: '多个文件可以一次性拖入上传区，引擎会自动识别每个文件的类型' },
            ],
        },

        audit: {
            icon: '📋',
            title: '财审底稿 — 资料准备指南',
            accentColor: 'violet',
            description: '上传审计资料，引擎自动生成全套审计工作底稿。支持多类输入数据源，文件越完整底稿越详细。',
            materials: [
                { icon: '📊', name: '科目余额表', format: 'Excel (.xlsx)', required: true, note: '必需，财审核心数据源' },
                { icon: '📒', name: '序时账 / 明细账', format: 'Excel (.xlsx)', required: false, important: true, note: '生成更详细的明细审计底稿' },
                { icon: '📈', name: '财务报表（三表）', format: 'Excel / PDF', required: false, important: true, note: '资产负债表 + 利润表 + 现金流量表' },
                { icon: '📄', name: '上年审计报告', format: 'PDF', required: false, note: '用于期初审定数对比' },
                { icon: '📑', name: '增值税申报表', format: 'Excel', required: false, note: '用于税费勾稽验证' },
                { icon: '📑', name: '企业所得税申报表', format: 'Excel', required: false, note: '季度报 / 年度报均可' },
                { icon: '📑', name: '银行对账单', format: 'Excel / PDF', required: false, note: '即将支持' },
            ],
            tips: '💡 至少上传科目余额表即可启动。一次性拖入全部文件，引擎自动识别类型。',
            checklistFile: 'audit',
            illustration: null,
            smartTips: [
                { icon: '📊', text: '科目余额表如果包含辅助核算，建议先用「帮我解析科目余额表」功能合并，或在财务软件中合并导出' },
                { icon: '📄', text: '审计报告建议提供电子签章版 PDF（纯文本可复制的），扫描件识别可能有偏差' },
                { icon: '📑', text: '增值税 / 所得税申报表建议从电子税务局直接导出，保留原始文件名不要修改' },
                { icon: '🏦', text: '银行对账单优先提供 Excel 版或 PDF 纯文本版，图片扫描件暂不支持' },
                { icon: '📁', text: '文件名建议保留能反映内容的关键词，如“科目余额表2025”，识别更准确' },
                { icon: '📤', text: '多个文件可以一次性拖入上传区，引擎会自动识别每个文件的类型' },
            ],
        },

        tax: {
            icon: '💰',
            title: '税审底稿 — 资料准备指南',
            accentColor: 'amber',
            description: '企业所得税汇算清缴鉴证，引擎自动分析税会差异、生成纳税调整明细和G系列申报表。',
            materials: [
                { icon: '📊', name: '科目余额表', format: 'Excel (.xlsx)', required: true, note: '必需，纳税调整分析和 G 系列填报' },
                { icon: '📒', name: '序时账 / 明细账', format: 'Excel (.xlsx)', required: false, important: true, note: '生成详细明细底稿' },
                { icon: '📈', name: '财务报表（三表）', format: 'Excel / PDF', required: false, important: true, note: '资产负债表 + 利润表' },
                { icon: '🏛', name: '上年度汇算清缴申报表', format: 'Excel / PDF', required: false, important: true, note: '上年度 A100000 等主表' },
                { icon: '📑', name: '第四季度所得税预缴申报表', format: 'Excel', required: false, note: '季度预缴 A200000 表' },
            ],
            tips: '💡 税审底稿会自动生成纳税调整明细，分析收入、成本、期间费用的税会差异。',
            checklistFile: 'tax',
            illustration: null,
            smartTips: [
                { icon: '📊', text: '科目余额表如果包含辅助核算，建议先用「帮我解析科目余额表」功能合并，或在财务软件中合并导出' },
                { icon: '📑', text: '汇算清缴申报表、季度预缴表建议从电子税务局直接导出，保留原始文件名' },
                { icon: '📈', text: '财务报表建议提供 Excel 版本，如提供 PDF 请确保是纯文本版而非扫描件' },
                { icon: '📁', text: '文件名建议保留能反映内容的关键词，如“科目余额表2025”，识别更准确' },
                { icon: '📤', text: '多个文件可以一次性拖入上传区，引擎会自动识别每个文件的类型' },
            ],
        },

        audit_and_tax: {
            icon: '📋💰',
            title: '财税联审 — 资料准备指南',
            accentColor: 'violet',
            description: '一次上传，同时生成财审底稿 + 税审底稿。税审复用财审清洗结果，无需重复上传。',
            materials: [
                { icon: '📊', name: '科目余额表', format: 'Excel (.xlsx)', required: true, note: '必需，财审+税审共用' },
                { icon: '📒', name: '序时账 / 明细账', format: 'Excel (.xlsx)', required: false, important: true, note: '生成详细明细底稿' },
                { icon: '📈', name: '财务报表（三表）', format: 'Excel / PDF', required: false, important: true, note: '三表齐全更佳' },
                { icon: '📄', name: '上年审计报告', format: 'PDF', required: false, note: '用于期初对比' },
            ],
            tips: '💡 上传一次文件，引擎先生成财审底稿，成功后自动继续生成税审底稿。',
            checklistFile: 'audit',
            illustration: null,
            smartTips: [
                { icon: '📊', text: '科目余额表如果包含辅助核算，建议先用「帮我解析科目余额表」功能合并，或在财务软件中合并导出' },
                { icon: '📄', text: '审计报告建议提供电子签章版 PDF（纯文本可复制的），扫描件识别可能有偏差' },
                { icon: '📑', text: '申报表建议从电子税务局直接导出，保留原始文件名不要修改' },
                { icon: '📁', text: '文件名建议保留能反映内容的关键词，如“科目余额表2025”，识别更准确' },
                { icon: '📤', text: '多个文件可以一次性拖入上传区，引擎会自动识别每个文件的类型' },
            ],
        },

        rd: {
            icon: '🔬',
            title: '研发加计扣除 — 资料准备指南',
            accentColor: 'emerald',
            description: '根据工时数据自动归集分配研发费用，生成辅助账、台账和研发加计扣除明细。',
            materials: [
                { icon: '📋', name: '资料清单（项目情况表）', format: 'Excel', required: true, note: '必需，包含项目、人员、设备参与信息' },
                { icon: '📒', name: '研发序时账', format: 'Excel', required: true, note: '必需，研发费相关记账凭证' },
                { icon: '💰', name: '个税申报表', format: 'Excel', required: false, important: true, note: '提供12个月' },
                { icon: '🏥', name: '社保明细表', format: 'Excel', required: false, important: true, note: '提供12个月' },
                { icon: '🏭', name: '折旧摊销明细表', format: 'Excel', required: false, note: '设备折旧和无形资产摊销' },
                { icon: '🏦', name: '公积金明细', format: 'Excel', required: false, note: '用于工时版全套输出' },
            ],
            tips: '💡 推荐将全部资料压缩为 ZIP 一次性上传。工时版全套输出需个税+社保+公积金。',
            checklistFile: null,
            illustration: null,
            smartTips: [
                { icon: '📊', text: '资料清单中“项目情况表” Sheet 需包含项目名称、人员、设备参与信息' },
                { icon: '💰', text: '个税 / 社保 / 公积金明细建议提供 12 个月完整数据，分月指明月份' },
                { icon: '📤', text: '推荐将全部资料压缩为 ZIP 一次性上传，引擎会自动解压并识别' },
            ],
        },

        conso: {
            icon: '🏢',
            title: '母子合并审计 — 资料准备指南',
            accentColor: 'indigo',
            description: '六步流水线完成集团合并审计。各步骤独立，可从任意步骤切入；上一步产物自动成为下一步输入。',
            materials: [
                { icon: '📦', name: '集团总 ZIP', format: 'ZIP', required: true, note: 'Step 1 — 根目录下每个子文件夹 = 一个主体' },
                { icon: '📊', name: '各主体科目余额表', format: 'Excel', required: true, note: 'Step 1 — 放在各主体子文件夹内' },
                { icon: '📒', name: '各主体序时账 / 明细账', format: 'Excel', required: true, note: 'Step 1 — 每个主体一份' },
                { icon: '📈', name: '各主体财务报表（三表）', format: 'Excel / PDF', required: true, note: 'Step 1 — BS + IS + CF' },
                { icon: '📘', name: '上年合并审计报告', format: 'PDF', required: false, important: true, note: 'Step 2 — 含合并 BS / IS / CF / 附注，仅用于结构参考' },
                { icon: '📑', name: '单体财审底稿 ×N', format: '.xlsm', required: true, note: 'Step 3 — 文件名: {编号}-【财审底稿】{公司名}.xlsm' },
                { icon: '📋', name: '合并底稿模板', format: '.xlsm / .xlsx', required: true, note: 'Step 3 — 文件名含「合并财审底稿」或「标准模板」' },
                { icon: '🔁', name: '内部交易明细', format: 'Excel', required: false, important: true, note: 'Step 4 — 处理内部往来抵消（可跳过，事后补充亦可）' },
            ],
            tips: '💡 Step 1 直接上传集团总 ZIP，引擎自动批量完成各主体单体预审财审；Step 3 是核心步骤，需要各主体财审底稿 + 合并模板。',
            checklistFile: null,
            illustration: null,
            smartTips: [
                { icon: '📦', text: '集团总 ZIP 内每个子文件夹命名建议用公司简称，名称将直接成为合并稿中的主体列标题' },
                { icon: '📑', text: '单体财审底稿文件名中的编号决定合并列顺序：1 号为母公司，2、3… 为子公司' },
                { icon: '📘', text: '上年合并报告仅用于提取附注结构参考，不会影响今年的计算数字' },
                { icon: '🔁', text: '内部交易抵消（Step 4）可在 Step 3 产出后再补充，不影响 Step 3 文件的可用性' },
            ],
        },
    },

    // ══════════════════════════════════════════════════════════
    // ① 主入口 — 打开弹窗
    // ══════════════════════════════════════════════════════════

    /**
     * 打开指定模式的资料准备指南弹窗
     * @param {string} mode - 'preaudit' | 'audit' | 'tax' | 'audit_and_tax' | 'rd' | 'conso'
     */
    show(mode) {
        const cfg = this.GUIDE_CONFIGS[mode];
        if (!cfg) {
            console.warn('[MaterialGuide] 未知模式:', mode);
            return;
        }
        console.log(`[MaterialGuide] show(${mode})`);

        // 如果已有弹窗则先关闭
        this.close();

        // 创建 overlay
        const overlay = document.createElement('div');
        overlay.className = 'material-guide-overlay';
        overlay.id = 'material-guide-overlay';
        overlay.addEventListener('click', (e) => {
            if (e.target === overlay) this.close();
        });

        // 创建 modal 内容
        overlay.innerHTML = this._renderModal(mode, cfg);

        document.body.appendChild(overlay);
        this._$overlay = overlay;

        // 500ms 内逐步激活（CSS opacity 动画）
        requestAnimationFrame(() => {
            overlay.classList.add('active');
        });

        console.log(`[MaterialGuide] 弹窗已打开: ${mode}`);
    },

    // ══════════════════════════════════════════════════════════
    // ② 关闭弹窗
    // ══════════════════════════════════════════════════════════

    close() {
        const overlay = this._$overlay || document.getElementById('material-guide-overlay');
        if (!overlay) return;
        overlay.classList.remove('active');
        setTimeout(() => overlay.remove(), 250);
        this._$overlay = null;
        console.log('[MaterialGuide] 弹窗已关闭');
    },

    // ══════════════════════════════════════════════════════════
    // ③ 渲染 Modal HTML
    // ══════════════════════════════════════════════════════════

    /**
     * @param {string} mode
     * @param {object} cfg
     * @returns {string}
     */
    _renderModal(mode, cfg) {
        console.log(`[MaterialGuide] _renderModal(${mode})`);

        // 资料表格行
        const tableRows = cfg.materials.map((m, i) => {
            const reqBadge = m.required
                ? '<span class="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-medium bg-red-500/20 text-red-300 border border-red-500/20">必需</span>'
                : m.important
                    ? '<span class="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-medium bg-amber-500/20 text-amber-300 border border-amber-500/20">必须</span>'
                    : '<span class="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-medium bg-blue-500/20 text-blue-300 border border-blue-500/20">推荐</span>';
            return `
                <tr class="${i % 2 === 0 ? 'bg-white/[0.02]' : ''}">
                    <td class="px-3 py-2.5 text-center">${m.icon}</td>
                    <td class="px-3 py-2.5 font-medium text-white">${m.name}</td>
                    <td class="px-3 py-2.5 text-gray-400">${m.format}</td>
                    <td class="px-3 py-2.5 text-center">${reqBadge}</td>
                    <td class="px-3 py-2.5 text-gray-400">${m.note}</td>
                </tr>`;
        }).join('');

        // 资料清单下载按钮
        const downloadHtml = cfg.checklistFile
            ? `<button onclick="MaterialGuideModal._downloadChecklist('${cfg.checklistFile}')"
                   class="flex items-center gap-2 px-4 py-2 rounded-lg bg-${cfg.accentColor}-500/10 hover:bg-${cfg.accentColor}-500/20 border border-${cfg.accentColor}-400/20 text-sm text-${cfg.accentColor}-300 hover:text-${cfg.accentColor}-200 transition-all"
                   style="border-style:solid;cursor:pointer">
                   📥 下载资料准备清单（Excel）
               </button>`
            : '<span class="text-xs text-gray-500">暂无可下载的清单模板</span>';

        // 插图区（预留）
        const illustrationHtml = cfg.illustration
            ? `<div class="mt-4 rounded-xl overflow-hidden border border-white/10">
                   <img src="${cfg.illustration}" alt="示例" class="w-full" loading="lazy">
               </div>`
            : '';

        return `
        <div class="material-guide-modal">
            <!-- 关闭按钮 -->
            <button onclick="MaterialGuideModal.close()"
                class="absolute top-4 right-4 w-8 h-8 flex items-center justify-center rounded-full hover:bg-white/10 transition-colors text-gray-400 hover:text-white"
                style="background:none;border:none;cursor:pointer;z-index:10">
                ✕
            </button>

            <!-- 标题 -->
            <div class="flex items-center gap-3 mb-4">
                <span class="text-2xl">${cfg.icon}</span>
                <h2 class="text-lg font-semibold text-white">${cfg.title}</h2>
            </div>

            <!-- 说明 -->
            <p class="text-sm text-gray-300 leading-relaxed mb-5">${cfg.description}</p>

            <!-- 资料表格 -->
            <div class="rounded-xl border border-white/10 overflow-hidden mb-4">
                <table class="w-full text-xs text-gray-300">
                    <thead>
                        <tr class="bg-white/5 border-b border-white/10">
                            <th class="px-3 py-2 text-center w-10"></th>
                            <th class="px-3 py-2 text-left font-medium text-gray-200">文件名称</th>
                            <th class="px-3 py-2 text-left font-medium text-gray-200">格式</th>
                            <th class="px-3 py-2 text-center font-medium text-gray-200 w-14">状态</th>
                            <th class="px-3 py-2 text-left font-medium text-gray-200">说明</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${tableRows}
                    </tbody>
                </table>
            </div>

            <!-- 提示 -->
            <div class="text-xs text-gray-400 bg-white/[0.03] rounded-lg px-3 py-2 mb-4 border border-white/5">
                ${cfg.tips}
            </div>

            ${this._renderSmartTips(cfg)}

            ${illustrationHtml}

            <!-- 底部操作栏 -->
            <div class="flex items-center justify-between mt-5 pt-4 border-t border-white/10">
                ${downloadHtml}
                <button onclick="MaterialGuideModal.close()"
                    class="px-4 py-2 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-sm text-gray-300 hover:text-white transition-all"
                    style="cursor:pointer">
                    知道了
                </button>
            </div>
        </div>`;
    },

    // ══════════════════════════════════════════════════════════
    // ④ 上传建议（折叠式）
    // ══════════════════════════════════════════════════════════

    /**
     * 渲染 smartTips 折叠区块
     * @param {object} cfg
     * @returns {string}
     */
    _renderSmartTips(cfg) {
        if (!cfg.smartTips || cfg.smartTips.length === 0) return '';

        const tipsHtml = cfg.smartTips.map(t =>
            `<li class="flex items-start gap-2">
                <span class="flex-shrink-0 text-sm mt-0.5">${t.icon}</span>
                <span class="text-xs text-gray-300 leading-relaxed">${t.text}</span>
            </li>`
        ).join('');

        return `
            <details class="mb-4 group">
                <summary class="flex items-center gap-2 cursor-pointer text-xs text-gray-400 hover:text-gray-200 transition-colors select-none">
                    <span class="transition-transform group-open:rotate-90">▶</span>
                    <span>📌 上传建议 — 提升识别准确度</span>
                </summary>
                <ul class="mt-2 space-y-2 pl-4 border-l border-white/10">
                    ${tipsHtml}
                </ul>
            </details>`;
    },

    // ══════════════════════════════════════════════════════════
    // ⑤ 下载资料清单
    // ══════════════════════════════════════════════════════════

    _downloadChecklist(mode) {
        console.log(`[MaterialGuide] 下载资料清单: ${mode}`);
        const backendUrl = window.ChatInput?.backendUrl || '';
        const url = `${backendUrl}/api/download-checklist/${mode}`;
        window.open(url, '_blank');
    },
};

window.MaterialGuideModal = MaterialGuideModal;
