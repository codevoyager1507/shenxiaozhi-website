/**
 * audit-report-review-module.js — 复核审计报告统一入口模块 v1.0
 *
 * 职责:
 *   - 首页"复核审计报告"药丸入口
 *   - 显示带两个Tab的统一上传卡片（财审 / 税审）
 *   - 财审Tab委托 ReportReviewModule，税审Tab委托 TaxReportReviewModule
 *   - 保留子模块的 `.rr-upload-card` / `.trr-upload-card` 类名，
 *     使子模块的 closest() 查找能正常工作（不修改原有两个模块）
 *
 * 设计原则:
 *   1. 所有关键函数带 console.log 日志（[AuditReportReview] 前缀）
 *   2. 不含业务逻辑，只做 Tab 编排，业务委托给子模块
 *   3. 暴露 window.AuditReportReviewModule 供外部调用
 *   4. HTML 内的 onclick 统一调用各自子模块的 xxx
 *
 * 依赖: report-review-module.js, tax-report-review-module.js (必须先加载)
 *
 * 版本: 1.0  日期: 2026-05-18
 */

'use strict';

const AuditReportReviewModule = {

    // ──────────────────────────────────────────────────────────
    // ① 主入口 — 显示统一任务卡片（含财审/税审两个Tab）
    // ──────────────────────────────────────────────────────────

    showTaskCard(defaultTab = 'financial') {
        console.log('[AuditReportReview] showTaskCard, defaultTab=', defaultTab);

        // 清理上一个任务的全局状态（防止文件/任务串漏）
        window.ChatInput?.prepareForNewTask?.('audit');

        // 重置两个子模块状态，避免上次操作残留
        if (window.ReportReviewModule) {
            window.ReportReviewModule._pendingFiles = [];
            window.ReportReviewModule._uploadedFilePaths = [];
            window.ReportReviewModule._uploadState = 'idle';
        }
        if (window.TaxReportReviewModule) {
            window.TaxReportReviewModule._pendingFiles = [];
            window.TaxReportReviewModule._uploadedFilePaths = [];
            window.TaxReportReviewModule._uploadState = 'idle';
        }

        // 切换到聊天模式
        const welcomeScreen = document.getElementById('welcome-screen');
        const isWelcomeVisible = welcomeScreen && !welcomeScreen.classList.contains('hidden');
        window.ChatInput?.showChatMode?.();
        welcomeScreen?.classList.add('hidden');
        document.getElementById('messages-container')?.classList.remove('hidden');

        // 用户气泡
        if (isWelcomeVisible) {
            window.ChatMessages?.addMessage?.('🔍 复核审计报告', 'user');
        }

        const cardId = 'arr-upload-' + Date.now();
        const isFinancial = defaultTab === 'financial';

        const cardHtml = `
        <div id="${cardId}" class="arr-upload-card space-y-4 p-5 rounded-2xl border border-white/20 bg-gradient-to-br from-white/10 to-white/5 oc-upload-card" style="width:640px;max-width:min(640px,92vw)">
            <!-- 统一标题栏 -->
            <div class="flex items-center pb-2 border-b border-white/10">
                <span class="text-xl mr-2">🔍</span>
                <span class="font-semibold text-lg text-white">复核审计报告</span>
            </div>

            <!-- Tab 导航栏 -->
            <div class="flex rounded-xl overflow-hidden border border-white/15 arr-tab-bar" style="height:36px">
                <button type="button" data-tab="financial"
                    class="arr-tab-btn flex-1 text-sm font-medium transition-all flex items-center justify-center gap-1.5 ${isFinancial ? 'bg-rose-500/30 text-white border-b-2 border-rose-400 oc-tab-active-rose' : 'text-gray-300 hover:bg-white/5'}"
                    onclick="AuditReportReviewModule.switchTab('financial', this)"
                    style="border:none;cursor:pointer">
                    🔍 复核财审报告
                </button>
                <div class="w-px bg-white/15 flex-shrink-0"></div>
                <button type="button" data-tab="tax"
                    class="arr-tab-btn flex-1 text-sm font-medium transition-all flex items-center justify-center gap-1.5 ${!isFinancial ? 'bg-emerald-500/30 text-white border-b-2 border-emerald-400 oc-tab-active-emerald' : 'text-gray-300 hover:bg-white/5'}"
                    onclick="AuditReportReviewModule.switchTab('tax', this)"
                    style="border:none;cursor:pointer">
                    💼 复核税审报告
                </button>
            </div>

            <!-- ── 财审 Tab Panel ── -->
            <div class="arr-tab-panel" data-panel="financial" ${!isFinancial ? 'style="display:none"' : ''}>
                <!-- 保留 rr-upload-card 类名，供 ReportReviewModule 的 closest() 查找 -->
                <div class="rr-upload-card space-y-4">
                    <!-- 副标题行：测试样本 + 状态badge -->
                    <div class="flex items-center justify-between">
                        <span class="text-xs text-gray-300">对比本年/上年审计报告，逐项核对数据一致性</span>
                        <div class="flex items-center gap-1.5">
                            <div class="flex items-center rounded-lg overflow-hidden border border-white/15" style="height:26px">
                                <button type="button" onclick="AuditSampleHelper.downloadSample('report_review')"
                                    class="flex items-center gap-1 px-2.5 text-xs text-sky-300 hover:bg-sky-500/15 transition-colors h-full"
                                    style="background:rgba(56,189,248,0.08);border:none;cursor:pointer" title="下载测试样本文件">
                                    <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"/></svg>
                                    <span>测试样本</span>
                                </button>
                                <div class="w-px h-full bg-white/15"></div>
                                <button type="button" onclick="AuditSampleHelper.runDemo('report_review', this)"
                                    class="flex items-center gap-1 px-2.5 text-xs text-sky-300 hover:bg-sky-500/15 transition-colors h-full"
                                    style="background:rgba(56,189,248,0.08);border:none;cursor:pointer" title="使用测试样本直接运行演示">
                                    <svg class="w-3.5 h-3.5" fill="currentColor" viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>
                                    <span>样本演示</span>
                                </button>
                            </div>
                            <span class="rr-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium bg-rose-500/20 text-rose-300 border border-rose-500/30 oc-badge-rose">待上传</span>
                        </div>
                    </div>

                    <!-- 应用场景说明 -->
                    <div class="text-xs text-gray-300 space-y-2 leading-relaxed">
                        <p class="text-white font-medium text-sm">📋 应用场景（自动识别）：</p>
                        <div class="space-y-1.5 ml-1">
                            <div class="flex items-start gap-2">
                                <span class="flex-shrink-0 px-1.5 py-0.5 rounded text-xs font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 oc-badge-emerald">推荐</span>
                                <span>上年为<span class="text-emerald-400 font-medium">非扫描件 PDF</span>，本年为 <span class="text-emerald-400 font-medium">PDF / Word</span> — 解析精度最高</span>
                            </div>
                            <div class="flex items-start gap-2">
                                <span class="flex-shrink-0 px-1.5 py-0.5 rounded text-xs font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30 oc-badge-amber">兼容</span>
                                <span>上年为<span class="text-amber-400 font-medium">扫描件 PDF</span>，本年为 <span class="text-amber-400 font-medium">PDF / Word</span> — 自动 OCR 识别，仍可有效提取</span>
                            </div>
                            <div class="flex items-start gap-2">
                                <span class="flex-shrink-0 px-1.5 py-0.5 rounded text-xs font-bold bg-sky-500/20 text-sky-300 border border-sky-500/30 oc-badge-sky">格式</span>
                                <span>上年报告仅支持 <span class="text-sky-400 font-medium">PDF</span>（已签发件），本年支持 <span class="text-sky-400 font-medium">PDF / Word</span></span>
                            </div>
                        </div>
                    </div>

                    <!-- 资料清单提示（默认折叠） -->
                    <div class="rr-checklist-wrapper">
                        <button class="rr-checklist-toggle flex items-center gap-1.5 text-xs text-gray-400 hover:text-rose-300 transition-colors"
                                onclick="ReportReviewModule._toggleChecklist(this)" style="background:none;border:none;cursor:pointer;padding:0">
                            <svg class="w-3.5 h-3.5 transition-transform rr-chevron" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7"/></svg>
                            <span>📎 查看资料清单</span>
                        </button>
                        <div class="rr-checklist hidden mt-2 p-3 rounded-xl bg-white/5 border border-white/10 text-xs text-gray-300 space-y-1.5">
                            <p class="text-white font-medium mb-1">输入数据源：</p>
                            <div class="flex items-center gap-2">
                                <span class="text-rose-400">📄</span>
                                <span><span class="text-white font-medium">本年审计报告</span> — PDF / Word（.doc/.docx）格式</span>
                            </div>
                            <div class="flex items-center gap-2">
                                <span class="text-rose-400">📄</span>
                                <span><span class="text-white font-medium">上年审计报告</span> — PDF格式（必须）</span>
                            </div>
                            <div class="mt-2 pt-2 border-t border-white/10">
                                <p class="text-white font-medium mb-1">输出文档：</p>
                                <div class="flex items-center gap-2">
                                    <span class="text-blue-400">📋</span>
                                    <span>【报告复核】公司名(年份).pdf — 复核总结报告</span>
                                </div>
                                <div class="flex items-center gap-2">
                                    <span class="text-green-400">📊</span>
                                    <span>【报告复核明细】公司名(年份).xlsx — 逐项核对明细</span>
                                </div>
                            </div>
                        </div>
                    </div>

                    <!-- 拖拽上传区 -->
                    <div class="rr-drop-zone relative flex flex-col items-center justify-center gap-2 p-6 rounded-xl border-2 border-dashed border-white/20 hover:border-rose-400/40 transition-all cursor-pointer"
                         ondragover="event.preventDefault(); this.classList.add('border-rose-400/60','bg-rose-500/5')"
                         ondragleave="this.classList.remove('border-rose-400/60','bg-rose-500/5')"
                         ondrop="ReportReviewModule._onDrop(event, this)"
                         onclick="this.querySelector('input[type=file]').click()">
                        <input type="file" multiple accept=".pdf,.doc,.docx" class="hidden"
                               onchange="ReportReviewModule._onFileSelect(event, this.closest('.rr-drop-zone'))">
                        <div class="w-10 h-10 rounded-full bg-rose-500/20 flex items-center justify-center">
                            <svg class="w-5 h-5 text-rose-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12"/>
                            </svg>
                        </div>
                        <span class="text-sm text-gray-200">拖拽文件到此处，或点击选择</span>
                        <span class="text-xs text-gray-400">上传 2 份审计报告（本年 PDF/Word + 上年 PDF）</span>
                    </div>

                    <!-- 已选文件列表 -->
                    <div class="rr-file-list hidden space-y-1.5 max-h-40 overflow-y-auto"></div>

                    <!-- 提交按钮 + 开始新任务 -->
                    <div class="oc-action-row">
                        <div class="rr-submit-area">
                            <button onclick="ReportReviewModule.submit(this)" disabled
                                class="rr-submit-btn w-full px-4 py-3 bg-gradient-to-r from-rose-600 to-orange-600 rounded-xl text-white font-semibold text-sm hover:opacity-90 transition-all flex items-center justify-center gap-2 shadow-lg shadow-rose-500/20 disabled:opacity-40 disabled:cursor-not-allowed"
                                style="border:none;cursor:pointer">
                                <span>🚀</span><span>开始复核</span>
                            </button>
                        </div>
                        <button type="button" onclick="AuditReportReviewModule._startNewTask(this)" class="oc-new-task-btn">
                            <span>＋</span><span>开始新任务</span>
                        </button>
                    </div>
                </div>
            </div>

            <!-- ── 税审 Tab Panel ── -->
            <div class="arr-tab-panel" data-panel="tax" ${isFinancial ? 'style="display:none"' : ''}>
                <!-- 保留 trr-upload-card 类名，供 TaxReportReviewModule 的 closest() 查找 -->
                <div class="trr-upload-card space-y-4">
                    <!-- 副标题行：测试样本 + 状态badge -->
                    <div class="flex items-center justify-between">
                        <span class="text-xs text-gray-300">对比税审报告与申报表，输出 R1-R7 类税务风险</span>
                        <div class="flex items-center gap-1.5">
                            <div class="flex items-center rounded-lg overflow-hidden border border-white/15" style="height:26px">
                                <button type="button" onclick="AuditSampleHelper.downloadSample('tax_report_review')"
                                    class="flex items-center gap-1 px-2.5 text-xs text-sky-300 hover:bg-sky-500/15 transition-colors h-full"
                                    style="background:rgba(56,189,248,0.08);border:none;cursor:pointer" title="下载测试样本文件">
                                    <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"/></svg>
                                    <span>测试样本</span>
                                </button>
                                <div class="w-px h-full bg-white/15"></div>
                                <button type="button" onclick="AuditSampleHelper.runDemo('tax_report_review', this)"
                                    class="flex items-center gap-1 px-2.5 text-xs text-sky-300 hover:bg-sky-500/15 transition-colors h-full"
                                    style="background:rgba(56,189,248,0.08);border:none;cursor:pointer" title="使用测试样本直接运行演示">
                                    <svg class="w-3.5 h-3.5" fill="currentColor" viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>
                                    <span>样本演示</span>
                                </button>
                            </div>
                            <span class="trr-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium bg-rose-500/20 text-rose-300 border border-rose-500/30 oc-badge-rose">待上传</span>
                        </div>
                    </div>

                    <!-- 应用场景说明 -->
                    <div class="text-xs text-gray-300 space-y-2 leading-relaxed">
                        <p class="text-white font-medium text-sm">📋 应用场景（自动识别）：</p>
                        <div class="space-y-1.5 ml-1">
                            <div class="flex items-start gap-2">
                                <span>对比 <span class="text-emerald-400 font-medium">税审报告 (.xlsx 或 .pdf)</span> 与 <span class="text-emerald-400 font-medium">汇算申报表 (.pdf)</span>，自动核对差异并提示风险</span>
                            </div>
                            <div class="flex items-start gap-2">
                                <span class="flex-shrink-0 px-1.5 py-0.5 rounded text-xs font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30 oc-badge-amber">可选</span>
                                <span>追加上年申报表 PDF — 自动开启 <span class="text-amber-400 font-medium">同比波动 / 弥补亏损时效</span> 分析</span>
                            </div>
                            <div class="flex items-start gap-2">
                                <span class="flex-shrink-0 px-1.5 py-0.5 rounded text-xs font-bold bg-sky-500/20 text-sky-300 border border-sky-500/30 oc-badge-sky">范围</span>
                                <span>R1 主表内部勾稽 / R2 跨表勾稽 / R3 弥补亏损 / R7 同比波动 等风险点</span>
                            </div>
                        </div>
                    </div>

                    <!-- 资料清单提示（默认折叠） -->
                    <div class="trr-checklist-wrapper">
                        <button class="trr-checklist-toggle flex items-center gap-1.5 text-xs text-gray-400 hover:text-emerald-300 transition-colors"
                                onclick="TaxReportReviewModule._toggleChecklist(this)" style="background:none;border:none;cursor:pointer;padding:0">
                            <svg class="w-3.5 h-3.5 transition-transform trr-chevron" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7"/></svg>
                            <span>📎 查看资料清单</span>
                        </button>
                        <div class="trr-checklist hidden mt-2 p-3 rounded-xl bg-white/5 border border-white/10 text-xs text-gray-300 space-y-1.5">
                            <p class="text-white font-medium mb-1">输入数据源：</p>
                            <div class="flex items-center gap-2">
                                <span class="text-emerald-400">📊</span>
                                <span><span class="text-white font-medium">税审报告</span> — .xlsx 或 .pdf 格式（事务所出具的税审底稿 / 鉴证报告，必须）</span>
                            </div>
                            <div class="flex items-center gap-2">
                                <span class="text-emerald-400">📄</span>
                                <span><span class="text-white font-medium">本年汇算申报表</span> — .pdf 格式（电子税务局下载，必须）</span>
                            </div>
                            <div class="flex items-center gap-2">
                                <span class="text-emerald-400">📄</span>
                                <span><span class="text-white font-medium">上年汇算申报表</span> — .pdf 格式（可选，用于同比波动 / 弥补亏损时效分析）</span>
                            </div>
                            <div class="mt-2 pt-2 border-t border-white/10">
                                <p class="text-white font-medium mb-1">输出文档：</p>
                                <div class="flex items-center gap-2">
                                    <span class="text-rose-400">📋</span>
                                    <span><span class="text-white font-medium">【税审复核报告】公司名(年度).pdf</span> — 复核总结报告（嵌入差异行裁图证据）</span>
                                </div>
                                <div class="flex items-center gap-2">
                                    <span class="text-emerald-400">📊</span>
                                    <span><span class="text-white font-medium">【税审对比底稿】公司名(年度).xlsx</span> — 逐项对比底稿（含差异总表 + 逐表逐行对比）</span>
                                </div>
                            </div>
                        </div>
                    </div>

                    <!-- 拖拽上传区 -->
                    <div class="trr-drop-zone relative flex flex-col items-center justify-center gap-2 p-6 rounded-xl border-2 border-dashed border-white/20 hover:border-emerald-400/40 transition-all cursor-pointer"
                         ondragover="event.preventDefault(); this.classList.add('border-emerald-400/60','bg-emerald-500/5')"
                         ondragleave="this.classList.remove('border-emerald-400/60','bg-emerald-500/5')"
                         ondrop="TaxReportReviewModule._onDrop(event, this)"
                         onclick="this.querySelector('input[type=file]').click()">
                        <input type="file" multiple accept=".xlsx,.pdf" class="hidden"
                               onchange="TaxReportReviewModule._onFileSelect(event, this.closest('.trr-drop-zone'))">
                        <div class="w-10 h-10 rounded-full bg-emerald-500/20 flex items-center justify-center">
                            <svg class="w-5 h-5 text-emerald-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12"/>
                            </svg>
                        </div>
                        <span class="text-sm text-gray-200">拖拽文件到此处，或点击选择</span>
                        <span class="text-xs text-gray-400">上传 1 份税审xlsx + 1~2 份申报表PDF（本年必须，上年可选）</span>
                    </div>

                    <!-- 已选文件列表 -->
                    <div class="trr-file-list hidden space-y-1.5 max-h-40 overflow-y-auto"></div>

                    <!-- 提交按钮 + 开始新任务 -->
                    <div class="oc-action-row">
                        <div class="trr-submit-area">
                            <button onclick="TaxReportReviewModule.submit(this)" disabled
                                class="trr-submit-btn w-full px-4 py-3 bg-gradient-to-r from-emerald-600 to-teal-600 rounded-xl text-white font-semibold text-sm hover:opacity-90 transition-all flex items-center justify-center gap-2 shadow-lg shadow-emerald-500/20 disabled:opacity-40 disabled:cursor-not-allowed"
                                style="border:none;cursor:pointer">
                                <span>🚀</span><span>开始复核</span>
                            </button>
                        </div>
                        <button type="button" onclick="AuditReportReviewModule._startNewTask(this)" class="oc-new-task-btn">
                            <span>＋</span><span>开始新任务</span>
                        </button>
                    </div>
                </div>
            </div>
        </div>`;

        window.ChatMessages?.addMessageHTML?.(cardHtml, 'assistant');
        console.log('[AuditReportReview] 统一复核卡片已渲染:', cardId);
    },

    /** 「开始新任务」: 清空已上传文件 + 重新渲染卡片，不回欢迎页 */
    _startNewTask(btn) {
        console.log('[AuditReportReview] _startNewTask');
        const card = btn?.closest('.arr-upload-card, [data-arr-root]');
        // arr-upload-card 包含两个 Tab Panel（财审/税审），找最外层卡片节点
        const rootCard = card || btn?.closest('[id^="arr-"]');
        if (rootCard) rootCard.remove();
        // 复用财审 / 税审两个子模块的 state 重置
        if (window.ReportReviewModule) {
            window.ReportReviewModule._pendingFiles = [];
            window.ReportReviewModule._uploadedFilePaths = [];
            window.ReportReviewModule._uploadState = 'idle';
        }
        if (window.TaxReportReviewModule) {
            window.TaxReportReviewModule._pendingFiles = [];
            window.TaxReportReviewModule._uploadedFilePaths = [];
            window.TaxReportReviewModule._uploadState = 'idle';
        }
        this.showTaskCard(this._activeTab || 'financial');
    },

    // ──────────────────────────────────────────────────────────
    // ② Tab 切换 — 更新 Tab 按钮样式 + 显示/隐藏对应 Panel
    // ──────────────────────────────────────────────────────────

    switchTab(tabName, triggerEl) {
        console.log('[AuditReportReview] switchTab:', tabName);

        const card = triggerEl?.closest('.arr-upload-card');
        if (!card) {
            console.warn('[AuditReportReview] switchTab: 找不到 .arr-upload-card 容器');
            return;
        }

        // 更新 Tab 按钮样式
        const tabs = card.querySelectorAll('.arr-tab-btn');
        tabs.forEach(btn => {
            const isActive = btn.dataset.tab === tabName;
            const activeTab = tabName;
            if (isActive) {
                const activeClass = activeTab === 'financial'
                    ? 'oc-tab-active-rose'
                    : 'oc-tab-active-emerald';
                btn.className = `arr-tab-btn flex-1 text-sm font-medium transition-all flex items-center justify-center gap-1.5 ${activeClass}`;
            } else {
                btn.className = 'arr-tab-btn flex-1 text-sm font-medium transition-all flex items-center justify-center gap-1.5 text-gray-300 hover:bg-white/5';
            }
        });

        // 切换 Panel 显示
        const panels = card.querySelectorAll('.arr-tab-panel');
        panels.forEach(panel => {
            panel.style.display = panel.dataset.panel === tabName ? '' : 'none';
        });

        console.log('[AuditReportReview] Tab 已切换至:', tabName);
    },
};

window.AuditReportReviewModule = AuditReportReviewModule;
