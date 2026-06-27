/**
 * task-upload-card.js — 通用任务上传卡片工厂 v1.0
 *
 * 职责:
 *   - 为预审/财审/税审三种模式提供统一的"任务卡片"交互入口
 *   - 卡片包含: 标题栏 + 流程步骤 + 功能说明 + 资料清单(折叠) + 拖拽上传 + 文件列表 + 启动按钮
 *   - 提交后调用 /api/upload-and-unpack → showFileCardsUI 进入确认流程
 *
 * 设计原则:
 *   1. 配置驱动 — TASK_CONFIGS 定义各模式差异，渲染逻辑统一
 *   2. 复用现有模块 — ChatInput / ChatMessages / ChatResult / OSSUpload / utils
 *   3. 所有函数带 [TaskUploadCard] 日志前缀
 *   4. 暴露 window.TaskUploadCard 供外部调用
 *
 * 架构参考: audit-and-tax-module.js (AuditAndTaxModule)
 *
 * @version 1.0.0 | 2026-04-02
 */

'use strict';

const TaskUploadCard = {

    /** 当前待上传文件（按模式隔离） */
    _pendingFiles: [],

    /** 当前活跃的模式 */
    _activeMode: null,

    // ══════════════════════════════════════════════════════════
    // 配置表 — 各模式的差异化内容
    // ══════════════════════════════════════════════════════════

    TASK_CONFIGS: {
        preaudit: {
            icon: '🔍',
            title: '预审检查报告',
            accentColor: 'blue',
            badge: '免费体验',
            badgeClass: 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 oc-badge-emerald',
            steps: [
                { color: 'text-blue-400', label: '上传文件' },
                { color: 'text-blue-400', label: '自动识别' },
                { color: 'text-blue-400', label: '风险扫描' },
                { color: 'text-blue-400', label: '生成报告' },
            ],
            features: [
                '自动扫描 <span class="text-blue-300 font-medium">五大维度</span>：数据完整性、勾稽关系、异常金额、会计处理、期间完整',
                '约 2 分钟出结果，输出 PDF 报告 + Excel 明细',
            ],
            checklist: {
                inputs: [
                    { icon: '📊', name: '科目余额表', format: 'Excel', required: true, desc: '必需，系统识别公司和期间' },
                    { icon: '📒', name: '序时账 / 明细账', format: 'Excel', required: false, desc: '推荐，检查更全面' },
                    { icon: '📈', name: '财务报表', format: 'Excel / PDF', required: false, desc: '推荐，勾稽验证更准确' },
                    { icon: '📄', name: '上年审计报告', format: 'PDF', required: false, desc: '可选，期初对比' },
                ],
                outputs: [
                    { icon: '📋', text: '【预审检查报告】公司名(年份).pdf' },
                    { icon: '📊', text: '【预审检查报告明细】公司名(年份).xlsx' },
                ],
            },
            submitLabel: '🚀 启动预审检查',
            submitGradient: 'from-blue-600 to-cyan-600',
            submitShadow: 'shadow-blue-500/20',
            dropBorderHover: 'border-blue-400/40',
            dropBorderActive: 'border-blue-400/60',
            dropBgActive: 'bg-blue-500/5',
            userMessage: '🔍 生成预审检查报告',
            pipelineType: 'preaudit',
            checklistFile: null,
        },

        audit: {
            icon: '📋',
            title: '财审底稿',
            accentColor: 'violet',
            badge: '',
            badgeClass: '',
            steps: [
                { color: 'text-violet-400', label: '上传文件' },
                { color: 'text-violet-400', label: '智能识别' },
                { color: 'text-violet-400', label: '清洗归集' },
                { color: 'text-violet-400', label: '生成底稿' },
            ],
            features: [
                '一键生成全套 <span class="text-violet-300 font-medium">审计工作底稿</span>（审定表 + 明细底稿 + 审计报告）',
                '支持 7 类输入数据，文件越完整底稿越详细',
            ],
            checklist: {
                inputs: [
                    { icon: '📊', name: '科目余额表', format: 'Excel', required: true, desc: '必需，财审核心数据源' },
                    { icon: '📒', name: '序时账 / 明细账', format: 'Excel', required: false, desc: '推荐，生成更详细的明细底稿' },
                    { icon: '📈', name: '财务报表', format: 'Excel / PDF', required: false, desc: '推荐，资产负债表 + 利润表 + 现金流量表' },
                    { icon: '📄', name: '上年审计报告', format: 'PDF', required: false, desc: '可选，用于期初审定数对比' },
                    { icon: '📑', name: '增值税申报表', format: 'Excel', required: false, desc: '可选，用于税费勾稽' },
                    { icon: '📑', name: '企业所得税申报表', format: 'Excel', required: false, desc: '可选（季度/年度均可）' },
                    { icon: '📑', name: '银行对账单', format: 'Excel / PDF', required: false, desc: '可选，即将支持' },
                ],
                outputs: [
                    { icon: '📋', text: '【财审底稿】公司名(年份).xlsm — 全套审计工作底稿' },
                    { icon: '📄', text: '【财审报告】公司名(年份).pdf — 审计报告' },
                ],
            },
            submitLabel: '🚀 启动财审引擎',
            submitGradient: 'from-violet-600 to-blue-600',
            submitShadow: 'shadow-violet-500/20',
            dropBorderHover: 'border-violet-400/40',
            dropBorderActive: 'border-violet-400/60',
            dropBgActive: 'bg-violet-500/5',
            userMessage: '📋 生成财审底稿',
            pipelineType: 'audit',
            checklistFile: 'audit',
        },

        tax: {
            icon: '💰',
            title: '税审底稿',
            accentColor: 'amber',
            badge: '',
            badgeClass: '',
            steps: [
                { color: 'text-amber-400', label: '上传文件' },
                { color: 'text-amber-400', label: '科目识别' },
                { color: 'text-amber-400', label: '纳税调整' },
                { color: 'text-amber-400', label: '生成底稿' },
            ],
            features: [
                '自动生成 <span class="text-amber-300 font-medium">纳税调整明细</span>，分析收入、成本、期间费用的税会差异',
                '输出 G 系列申报表 + 鉴证底稿 + 鉴证报告',
            ],
            checklist: {
                inputs: [
                    { icon: '📊', name: '科目余额表', format: 'Excel', required: true, desc: '必需，纳税调整分析和 G 系列填报' },
                    { icon: '📒', name: '序时账 / 明细账', format: 'Excel', required: false, desc: '推荐，生成明细底稿' },
                    { icon: '📈', name: '财务报表', format: 'Excel / PDF', required: false, desc: '推荐，资产负债表 + 利润表' },
                    { icon: '�', name: '上年度汇算清缴申报表', format: 'Excel / PDF', required: false, desc: '推荐，上年度 A100000 等主表' },
                    { icon: '📑', name: '第四季度所得税预缴申报表', format: 'Excel', required: false, desc: '可选，季度预缴 A200000 表' },
                ],
                outputs: [
                    { icon: '📋', text: '【税审底稿】公司名(年份).xlsm — 税审鉴证底稿' },
                    { icon: '📄', text: '【税审报告】公司名(年份).pdf — 鉴证报告' },
                ],
            },
            submitLabel: '🚀 启动税审引擎',
            submitGradient: 'from-amber-600 to-orange-600',
            submitShadow: 'shadow-amber-500/20',
            dropBorderHover: 'border-amber-400/40',
            dropBorderActive: 'border-amber-400/60',
            dropBgActive: 'bg-amber-500/5',
            userMessage: '💰 生成税审底稿',
            pipelineType: 'tax',
            checklistFile: 'tax',
        },
    },

    // ══════════════════════════════════════════════════════════
    // ① 主入口 — 显示任务卡片
    // ══════════════════════════════════════════════════════════

    /**
     * 显示指定模式的任务上传卡片
     * @param {string} mode - 'preaudit' | 'audit' | 'tax'
     * @param {object} [opts] - 可选参数 { subtitle: '执行企业会计准则的小型微利企业', serviceMode: 'audit_medium' }
     *   serviceMode: 覆盖默认 service_mode，用于区分 audit 下不同子类型（audit_sme/audit_medium 等）
     */
    show(mode, opts) {
        const cfg = this.TASK_CONFIGS[mode];
        if (!cfg) {
            console.error('[TaskUploadCard] 未知模式:', mode);
            return;
        }
        // opts.serviceMode 允许药丸按钮覆盖实际 service_mode（区分账套类型/版本等级）
        const effectiveServiceMode = opts?.serviceMode || mode;
        console.log(`[TaskUploadCard] show(${mode}) serviceMode=${effectiveServiceMode}`);

        this._activeMode = mode;
        this._activeSubtitle = opts?.subtitle || '';
        this._activeServiceMode = effectiveServiceMode;
        this._pendingFiles = [];

        // 清理上一个任务的全局状态
        window.ChatInput?.prepareForNewTask?.(effectiveServiceMode);

        // 切换到聊天模式
        const welcomeScreen = document.getElementById('welcome-screen');
        const isWelcomeVisible = welcomeScreen && !welcomeScreen.classList.contains('hidden');
        window.ChatInput?.showChatMode?.();
        welcomeScreen?.classList.add('hidden');
        document.getElementById('messages-container')?.classList.remove('hidden');

        // 用户气泡
        if (isWelcomeVisible) {
            window.ChatMessages?.addMessage?.(cfg.userMessage, 'user');
        }

        // 设置服务模式（使用 effectiveServiceMode 而非 mode，确保后端收到正确的 service_mode）
        if (window.ChatInput?.setServiceMode) {
            window.ChatInput.setServiceMode(effectiveServiceMode);
        }

        const cardId = `tuc-${mode}-${Date.now()}`;
        const cardHtml = this._renderCard(cardId, mode, cfg, this._activeSubtitle);

        window.ChatMessages?.addMessageHTML?.(cardHtml, 'assistant');
        console.log(`[TaskUploadCard] 卡片已渲染: ${cardId}`);
    },

    /** 「开始新任务」: 清空已上传文件 + 重新渲染当前模式卡片，不回欢迎页 */
    _startNewTask(btn) {
        console.log('[TaskUploadCard] _startNewTask');
        const card = btn?.closest('.tuc-upload-card');
        if (card) card.remove();
        const mode = this._activeMode;
        this._pendingFiles = [];
        if (mode && this.TASK_CONFIGS[mode]) {
            const cfg = this.TASK_CONFIGS[mode];
            const cardId = 'tuc-' + Date.now();
            const html = this._renderCard(cardId, mode, cfg, this._activeSubtitle);
            window.ChatMessages?.addMessageHTML?.(html, 'assistant');
        }
    },

    // ══════════════════════════════════════════════════════════
    // ② 渲染卡片 HTML
    // ══════════════════════════════════════════════════════════

    /**
     * @param {string} cardId
     * @param {string} mode
     * @param {object} cfg
     * @param {string} [subtitle]
     * @returns {string} HTML
     */
    _renderCard(cardId, mode, cfg, subtitle) {
        console.log(`[TaskUploadCard] _renderCard(${mode})`);

        // 步骤指引
        const stepsHtml = cfg.steps.map((s, i) => {
            const arrow = i < cfg.steps.length - 1 ? '<span class="text-gray-600">→</span>' : '';
            return `<span class="flex items-center gap-1"><span class="${s.color}">①②③④⑤⑥⑦⑧</span> ${s.label}</span>${arrow}`.replace(/①②③④⑤⑥⑦⑧/, ['①', '②', '③', '④', '⑤', '⑥', '⑦', '⑧'][i]);
        }).join('\n                    ');

        // 功能说明
        const featuresHtml = cfg.features.map(f =>
            `<div class="flex items-start gap-2"><span class="${cfg.steps[0].color} flex-shrink-0">✦</span><span>${f}</span></div>`
        ).join('\n');

        // 资料清单 — 输入
        const inputsHtml = cfg.checklist.inputs.map(item => {
            const reqTag = item.required
                ? '<span class="text-white font-medium">' + item.name + '</span>'
                : '<span class="text-white font-medium">' + item.name + '</span>';
            const reqBadge = item.required
                ? ' <span class="text-[10px] text-red-400">（必需）</span>'
                : '';
            return `<div class="flex items-center gap-2"><span class="${cfg.steps[0].color}">${item.icon}</span><span>${reqTag}${reqBadge} — ${item.format}（${item.desc}）</span></div>`;
        }).join('\n');

        // 资料清单 — 输出
        const outputsHtml = cfg.checklist.outputs.map(item =>
            `<div class="flex items-center gap-2"><span class="${cfg.steps[0].color}">${item.icon}</span><span>${item.text}</span></div>`
        ).join('\n');

        // 资料清单下载按钮（如有）
        const downloadBtnHtml = cfg.checklistFile
            ? `<div class="mt-2 pt-2 border-t border-white/10">
                    <button onclick="TaskUploadCard._downloadChecklist('${cfg.checklistFile}')"
                        class="flex items-center gap-1.5 text-xs text-${cfg.accentColor}-300 hover:text-${cfg.accentColor}-200 transition-colors"
                        style="background:none;border:none;cursor:pointer;padding:2px 0">
                        📥 <span class="underline underline-offset-2">下载资料准备清单</span>
                    </button>
                </div>`
            : '';

        // 徽章
        const badgeHtml = cfg.badge
            ? `<span class="tuc-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium ${cfg.badgeClass} oc-badge-${cfg.accentColor || 'violet'}">${cfg.badge}</span>`
            : `<span class="tuc-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium bg-${cfg.accentColor}-500/20 text-${cfg.accentColor}-300 border border-${cfg.accentColor}-500/30 oc-badge-${cfg.accentColor || 'violet'}">待上传</span>`;

        // 子标题（区分审计类型）
        const subtitleHtml = subtitle
            ? `<span class="text-sm font-normal text-${cfg.accentColor}-300 ml-1.5">${subtitle}</span>`
            : '';

        return `
        <div id="${cardId}" class="tuc-upload-card space-y-4 p-5 rounded-2xl border border-white/20 bg-gradient-to-br from-white/10 to-white/5 oc-upload-card" style="width:620px;max-width:min(620px,92vw)" data-mode="${mode}">
            <!-- 标题栏 -->
            <div class="flex items-center justify-between pb-3 border-b border-white/10">
                <div class="flex items-center gap-2">
                    <span class="text-xl">${cfg.icon}</span>
                    <span class="font-semibold text-lg">${cfg.title}</span>${subtitleHtml}
                </div>
                ${badgeHtml}
            </div>

            <!-- 流程步骤 -->
            <div class="flex items-center gap-2 text-sm text-gray-300">
                ${stepsHtml}
            </div>

            <!-- 功能说明 -->
            <div class="text-xs text-gray-300 space-y-1 leading-relaxed">
                ${featuresHtml}
            </div>

            <!-- 资料清单（默认折叠） -->
            <div class="tuc-checklist-wrapper">
                <button class="tuc-checklist-toggle flex items-center gap-1.5 text-xs text-gray-400 hover:text-${cfg.accentColor}-300 transition-colors"
                        onclick="TaskUploadCard._toggleChecklist(this)" style="background:none;border:none;cursor:pointer;padding:0">
                    <svg class="w-3.5 h-3.5 transition-transform tuc-chevron" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7"/></svg>
                    <span>📎 查看资料清单</span>
                </button>
                <div class="tuc-checklist hidden mt-2 p-3 rounded-xl bg-white/5 border border-white/10 text-xs text-gray-300 space-y-1.5 oc-card-section">
                    <p class="text-white font-medium mb-1">输入数据源：</p>
                    ${inputsHtml}
                    <div class="mt-2 pt-2 border-t border-white/10">
                        <p class="text-white font-medium mb-1">输出文档：</p>
                        ${outputsHtml}
                    </div>
                    ${downloadBtnHtml}
                </div>
            </div>

            <!-- 拖拽上传区 -->
            <div class="tuc-drop-zone relative flex flex-col items-center justify-center gap-2 p-6 rounded-xl border-2 border-dashed border-white/20 hover:${cfg.dropBorderHover} transition-all cursor-pointer oc-drop-zone"
                 ondragover="event.preventDefault(); this.classList.add('${cfg.dropBorderActive}','${cfg.dropBgActive}')"
                 ondragleave="this.classList.remove('${cfg.dropBorderActive}','${cfg.dropBgActive}')"
                 ondrop="TaskUploadCard._onDrop(event, this)"
                 onclick="this.querySelector('input[type=file]').click()">
                <input type="file" multiple class="hidden" accept=".xlsx,.xls,.xlsm,.csv,.zip,.rar,.7z,.pdf"
                       onchange="TaskUploadCard._onFileSelect(event, this.closest('.tuc-drop-zone'))">
                <div class="w-10 h-10 rounded-full bg-${cfg.accentColor}-500/20 flex items-center justify-center oc-badge-${cfg.accentColor || 'violet'}">
                    <svg class="w-5 h-5 text-${cfg.accentColor}-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12"/>
                    </svg>
                </div>
                <span class="text-sm text-gray-200">拖拽文件到此处，或点击选择</span>
                <span class="text-xs text-gray-400">至少上传科目余额表（.xls / .xlsx），支持一次拖入全部文件</span>
            </div>

            <!-- 已选文件列表 -->
            <div class="tuc-file-list hidden space-y-1.5 max-h-40 overflow-y-auto"></div>

            <!-- 提交按钮 + 开始新任务 -->
            <div class="oc-action-row">
                <div class="tuc-submit-area">
                    <button onclick="TaskUploadCard.submit(this)" disabled
                        class="tuc-submit-btn w-full px-4 py-3 bg-gradient-to-r ${cfg.submitGradient} rounded-xl text-white font-semibold text-sm hover:opacity-90 transition-all flex items-center justify-center gap-2 ${cfg.submitShadow} shadow-lg disabled:opacity-40 disabled:cursor-not-allowed"
                        style="border:none;cursor:pointer">
                        <span>${cfg.submitLabel}</span>
                    </button>
                </div>
                <button type="button" onclick="TaskUploadCard._startNewTask(this)" class="oc-new-task-btn">
                    <span>＋</span><span>开始新任务</span>
                </button>
            </div>
        </div>`;
    },

    // ══════════════════════════════════════════════════════════
    // ③ 资料清单折叠/展开
    // ══════════════════════════════════════════════════════════

    _toggleChecklist(btn) {
        const wrapper = btn.closest('.tuc-checklist-wrapper');
        const list = wrapper?.querySelector('.tuc-checklist');
        const chevron = wrapper?.querySelector('.tuc-chevron');
        if (!list) return;
        const hidden = list.classList.toggle('hidden');
        if (chevron) chevron.style.transform = hidden ? '' : 'rotate(90deg)';
        console.log(`[TaskUploadCard] 资料清单${hidden ? '折叠' : '展开'}`);
    },

    // ══════════════════════════════════════════════════════════
    // ④ 资料清单下载
    // ══════════════════════════════════════════════════════════

    _downloadChecklist(mode) {
        console.log(`[TaskUploadCard] 下载资料清单: ${mode}`);
        const backendUrl = window.ChatInput?.backendUrl || '';
        const url = `${backendUrl}/api/download-checklist/${mode}`;
        window.open(url, '_blank');
    },

    // ══════════════════════════════════════════════════════════
    // ⑤ 文件选择/拖放
    // ══════════════════════════════════════════════════════════

    async _onDrop(e, dropZone) {
        e.preventDefault();
        const cfg = this._getActiveConfig(dropZone);
        dropZone.classList.remove(cfg?.dropBorderActive || '', cfg?.dropBgActive || '');
        // 使用 DropZoneHelper 支持文件夹递归拖入
        const files = window.DropZoneHelper
            ? await window.DropZoneHelper.extractFiles(e.dataTransfer)
            : Array.from(e.dataTransfer.files || []);
        if (files.length > 0) {
            console.log(`[TaskUploadCard] 拖入 ${files.length} 个文件`);
            this._addFiles(files, dropZone);
        } else if (window.ChatMessages?.addMessage) {
            window.ChatMessages.addMessage(
                '⚠️ 未检测到文件。如果是从压缩包中拖入的，请先解压到文件夹再拖入，或者直接上传整个压缩包。',
                'assistant'
            );
        }
    },

    _onFileSelect(e, dropZone) {
        const files = Array.from(e.target.files || []);
        if (files.length > 0) {
            console.log(`[TaskUploadCard] 选择 ${files.length} 个文件`);
            this._addFiles(files, dropZone);
        }
        e.target.value = '';
    },

    _addFiles(files, dropZone) {
        const existingNames = new Set(this._pendingFiles.map(f => f.name));
        for (const f of files) {
            if (!existingNames.has(f.name)) {
                this._pendingFiles.push(f);
                existingNames.add(f.name);
            }
        }

        const card = dropZone.closest('.tuc-upload-card');
        const $list = card?.querySelector('.tuc-file-list');
        const $btn = card?.querySelector('.tuc-submit-btn');
        const $badge = card?.querySelector('.tuc-status-badge');
        const mode = card?.dataset.mode;
        const cfg = this.TASK_CONFIGS[mode] || {};

        if ($list) {
            $list.classList.remove('hidden');
            $list.innerHTML = this._pendingFiles.map((f, i) => `
                <div class="flex items-center justify-between px-3 py-1.5 rounded-lg bg-white/5 text-xs oc-card-section">
                    <div class="flex items-center gap-2 min-w-0">
                        <span class="text-${cfg.accentColor || 'violet'}-400">📎</span>
                        <span class="truncate text-gray-200">${this._escHtml(f.name)}</span>
                        <span class="text-gray-500 flex-shrink-0">${this._formatSize(f.size)}</span>
                    </div>
                    <button onclick="TaskUploadCard._removeFile(${i}, this)" style="background:none;border:none;cursor:pointer"
                        class="text-gray-500 hover:text-red-400 transition-colors ml-2 flex-shrink-0">✕</button>
                </div>
            `).join('');
        }

        if ($btn) $btn.disabled = false;
        if ($badge) {
            $badge.textContent = `${this._pendingFiles.length} 个文件`;
            $badge.className = `tuc-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium bg-${cfg.accentColor || 'violet'}-500/20 text-${cfg.accentColor || 'violet'}-300 border border-${cfg.accentColor || 'violet'}-500/30 oc-badge-${cfg.accentColor || 'violet'}`;
        }

        console.log(`[TaskUploadCard] 文件列表更新: ${this._pendingFiles.length} 个`);
    },

    _removeFile(index, btnEl) {
        console.log(`[TaskUploadCard] 移除文件: ${this._pendingFiles[index]?.name}`);
        this._pendingFiles.splice(index, 1);
        const card = btnEl.closest('.tuc-upload-card');
        if (this._pendingFiles.length > 0) {
            this._addFiles([], card?.querySelector('.tuc-drop-zone'));
        } else {
            const $list = card?.querySelector('.tuc-file-list');
            const $btn = card?.querySelector('.tuc-submit-btn');
            const $badge = card?.querySelector('.tuc-status-badge');
            const mode = card?.dataset.mode;
            const cfg = this.TASK_CONFIGS[mode] || {};
            if ($list) { $list.innerHTML = ''; $list.classList.add('hidden'); }
            if ($btn) $btn.disabled = true;
            if ($badge) {
                $badge.textContent = '待上传';
                $badge.className = `tuc-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium bg-${cfg.accentColor || 'violet'}-500/20 text-${cfg.accentColor || 'violet'}-300 border border-${cfg.accentColor || 'violet'}-500/30 oc-badge-${cfg.accentColor || 'violet'}`;
            }
        }
    },

    // ══════════════════════════════════════════════════════════
    // ⑥ 提交：上传文件 → 分类 → 弹出确认卡
    // ══════════════════════════════════════════════════════════

    async submit(btn) {
        if (this._pendingFiles.length === 0) return;

        const card = btn.closest('.tuc-upload-card');
        const mode = card?.dataset.mode;
        const cfg = this.TASK_CONFIGS[mode];
        if (!cfg) {
            console.error('[TaskUploadCard] submit: 未知模式');
            return;
        }

        console.log(`[TaskUploadCard] submit(${mode}), ${this._pendingFiles.length} 个文件`);

        const $badge = card?.querySelector('.tuc-status-badge');
        const $dropZone = card?.querySelector('.tuc-drop-zone');

        // 禁用按钮
        btn.disabled = true;
        btn.innerHTML = '<span class="inline-block animate-spin mr-2">⏳</span><span>上传中…</span>';
        if ($badge) {
            $badge.textContent = '上传中';
            $badge.className = 'tuc-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium bg-sky-500/20 text-sky-300 border border-sky-500/30 oc-badge-sky';
        }
        if ($dropZone) { $dropZone.style.pointerEvents = 'none'; $dropZone.style.opacity = '0.5'; }

        const backendUrl = window.ChatInput?.backendUrl || '';

        try {
            // 🛡️ 前置文件大小检查（OSS 和 FormData 两条路径统一拦截）
            if (window.OSSUpload?.checkFileSizeLimit) {
                await window.OSSUpload.checkFileSizeLimit(this._pendingFiles);
            }

            let result;
            const ossEnabled = window.OSSUpload && await window.OSSUpload.isEnabled().catch(() => false);
            const useOSS = ossEnabled && this._pendingFiles.some(f => window.OSSUpload.shouldUseOSS(f));

            if (useOSS) {
                result = await window.OSSUpload.uploadFiles(this._pendingFiles, null, (pct) => {
                    if (btn) btn.innerHTML = `<span class="inline-block animate-spin mr-2">⏳</span><span>智能识别中 ${pct}%</span>`;
                });
            } else {
                const formData = new FormData();
                for (const f of this._pendingFiles) {
                    formData.append('files', f);
                }

                const resp = await window.utils.fetchWithAuth(`${backendUrl}/api/upload-and-unpack`, {
                    method: 'POST',
                    body: formData,
                });

                if (!resp.ok) {
                    const errData = await resp.json().catch(() => ({}));
                    if (resp.status === 413) {
                        const sizeErr = new Error(errData.detail || '文件过大，请升级套餐');
                        sizeErr.isUploadSizeLimit = true;
                        throw sizeErr;
                    }
                    const errMsg = errData.detail || errData.error
                        || (errData.details?.length ? errData.details.join('; ') : null)
                        || window.utils.friendlyHttpError(resp.status);
                    throw new Error(errMsg);
                }

                result = await resp.json();
            }

            console.log(`[TaskUploadCard] 上传完成(${mode}):`, result);

            // 设置全局 state
            const state = window.ChatState?.state || window.ChatPage?.state || {};
            if (result.task_id) state.taskId = result.task_id;
            if (result.company_name) state.companyName = result.company_name;
            if (result.audit_date) state.auditDate = result.audit_date;
            // 使用 _activeServiceMode（含子模式覆盖，如 audit_demo/audit_sme 等），而非 card.dataset.mode
            state.serviceMode = this._activeServiceMode || mode;

            // 构建分类文件
            const classifiedFiles = {
                balance: null, journal: null, statement: [],
                prior_report: null, income_tax_annual: null,
                income_tax_quarterly: null, vat_return: null,
            };
            if (!state.uploadedFiles) state.uploadedFiles = [];
            if (result.files) {
                result.files.forEach(f => {
                    state.uploadedFiles.push({
                        name: f.filename,
                        category: f.category,
                        category_cn: f.category_cn || f.category,
                    });
                    this._classifyFile(f, classifiedFiles);
                });
            }

            // 更新卡片状态
            if ($badge) {
                $badge.textContent = '已上传';
                $badge.className = 'tuc-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 oc-badge-emerald';
            }
            btn.innerHTML = '<span class="mr-2">✅</span><span>上传完成</span>';
            btn.style.opacity = '0.5';
            btn.style.background = 'rgba(34,197,94,0.15)';
            btn.className = btn.className.replace(/from-\S+/g, '').replace(/to-\S+/g, '');

            // 保存会话
            if (state.taskId && window.ChatSidebar?.saveCurrentSession) {
                const title = state.companyName || `${cfg.title} ${new Date().toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })}`;
                window.ChatSidebar.saveCurrentSession(title);
            }

            // 弹出确认卡片
            setTimeout(() => {
                const showFn = window.ChatResult?.showFileCardsUI?.bind?.(window.ChatResult)
                    || window.ChatPage?.showFileCardsUI?.bind?.(window.ChatPage);
                if (showFn) {
                    showFn(classifiedFiles, { pipelineType: cfg.pipelineType });
                    console.log(`[TaskUploadCard] → showFileCardsUI(${cfg.pipelineType})`);
                }
            }, 300);

            this._pendingFiles = [];

        } catch (err) {
            console.error(`[TaskUploadCard] 上传失败(${mode}):`, err);
            if ($badge) {
                $badge.textContent = '上传失败';
                $badge.className = 'tuc-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium bg-red-500/20 text-red-300 border border-red-500/30 oc-badge-red';
            }
            btn.disabled = false;
            btn.innerHTML = '<span>🔄</span><span>重新上传</span>';
            btn.style.opacity = '1';
            if ($dropZone) { $dropZone.style.pointerEvents = ''; $dropZone.style.opacity = ''; }
            if (err.isUploadSizeLimit) {
                if (window.OSSUpload?.showSizeLimitMessage) {
                    window.OSSUpload.showSizeLimitMessage(err.message);
                } else {
                    window.ChatMessages?.addMessage?.(`⚠️ ${err.message}`, 'assistant');
                }
            } else {
                window.ChatMessages?.addMessage?.(`❌ 上传失败: ${err.message}`, 'assistant');
            }
        }
    },

    // ══════════════════════════════════════════════════════════
    // ⑦ 工具方法
    // ══════════════════════════════════════════════════════════

    /** 文件分类（复用 AuditAndTaxModule 的逻辑） */
    _classifyFile(f, classified) {
        const cat = f.category;
        const fname = f.filename || '';
        if (cat === 'balance') classified.balance = fname;
        else if (cat === 'journal') classified.journal = fname;
        else if (['financial', 'statement', 'balance_sheet', 'profit_statement', 'cash_flow', 'statement_bs', 'statement_is', 'statement_cf'].includes(cat)) {
            classified.statement.push(fname);
        } else if (['audit_report', 'prior_report', 'audit', 'pdf'].includes(cat)) {
            if (fname.includes('审计') || fname.includes('报告') || cat !== 'pdf') {
                classified.prior_report = fname;
            }
        } else if (cat === 'income_tax_annual') classified.income_tax_annual = fname;
        else if (cat === 'income_tax_quarterly') classified.income_tax_quarterly = fname;
        else if (['vat_return', 'vat_return_general', 'vat_return_small_scale', 'schedule_vat'].includes(cat)) {
            classified.vat_return = fname;
        }
    },

    /** 获取拖放区所属卡片的配置 */
    _getActiveConfig(dropZone) {
        const card = dropZone?.closest('.tuc-upload-card');
        const mode = card?.dataset.mode;
        return mode ? this.TASK_CONFIGS[mode] : null;
    },

    /** HTML 转义 */
    _escHtml(str) {
        const d = document.createElement('div');
        d.textContent = str;
        return d.innerHTML;
    },

    /** 文件大小格式化 */
    _formatSize(bytes) {
        if (bytes < 1024) return bytes + ' B';
        if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
        return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
    },
};

window.TaskUploadCard = TaskUploadCard;
