/**
 * OpenCPAi Chat 结果展示模块 (通用层)
 * chat-result.js
 * ================================
 * 职责：通用文件卡片构建 + 文件预览引擎
 * 业务逻辑已委托：
 *   - AuditConfirm (audit-confirm.js): showFileCardsUI, confirmAndStart, preloadCompanyInfo
 *   - AuditResult  (audit-result.js):  showCompletedResult, showPartialResult, downloadAllFiles, shareResult
 * ================================
 */

const ChatResult = {
    // ========== 配置 ==========
    get backendUrl() {
        return window.CONFIG?.backendUrl || '';
    },

    // ========== 委托 → AuditResult ==========
    showCompletedResult(data) {
        if (window.AuditResult?.showCompletedResult) { window.AuditResult.showCompletedResult(data); }
        else { console.warn('[ChatResult] AuditResult 未加载'); }
    },

    showPartialResult(data) {
        if (window.AuditResult?.showPartialResult) { window.AuditResult.showPartialResult(data); }
        else { console.warn('[ChatResult] AuditResult.showPartialResult 未加载'); }
    },

    shareResult() {
        if (window.AuditResult?.shareResult) { window.AuditResult.shareResult(); }
        else { console.warn('[ChatResult] AuditResult.shareResult 未加载'); }
    },

    sharePartialResult() {
        if (window.AuditResult?.sharePartialResult) { window.AuditResult.sharePartialResult(); }
        else { console.warn('[ChatResult] AuditResult.sharePartialResult 未加载'); }
    },

    // ========== 动态文件卡片构建 (通用层 — 保留) ==========

    /**
     * 根据 output_files 中的文件类型动态构建下载卡片 HTML
     * @param {Set<string>} fileTypes - 已有文件类型集合
     * @param {string} taskId
     * @param {string} displayName
     * @param {string} backendUrl
     * @returns {string} HTML
     */
    _buildFileCards(fileTypes, taskId, displayName, backendUrl) {
        const svgDownload = `<svg class="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"></path></svg>`;
        const svgEye = `<svg class="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"></path><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"></path></svg>`;
        let html = '';

        // 联审模式检测
        const _hasTax = fileTypes.has('tax_workpaper') || fileTypes.has('tax_report_pdf') || fileTypes.has('tax_report_xlsx') || fileTypes.has('tax_check_data') || fileTypes.has('counterparty_analysis');
        const _hasFinancial = fileTypes.has('workpaper') || fileTypes.has('audit_report_pdf') || fileTypes.has('audit_report') || fileTypes.has('audit_report_xlsx');
        const isCombined = _hasTax && _hasFinancial;

        // 1. 预审检查报告 PDF（主报告）
        if (fileTypes.has('preaudit_pdf')) {
            html += `
                    <div class="group flex items-center gap-4 p-4 bg-zinc-800/80 rounded-xl border border-white/10 oc-file-row">
                        <div class="w-12 h-12 flex-shrink-0 rounded-xl flex items-center justify-center shadow-lg" style="background:#ec4899">
                            <svg class="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z"></path></svg>
                        </div>
                        <div class="flex-1 min-w-0">
                            <p class="font-bold text-sm text-white mb-1">预审检查报告</p>
                            <p class="text-xs text-gray-400 truncate">【预审检查报告】${displayName}.pdf</p>
                        </div>
                        <div class="flex gap-2">
                            <button onclick="ChatResult.openPdfPreview('${taskId}', 'preaudit_pdf', '【预审检查报告】${displayName}.pdf')"
                                    class="flex-shrink-0 w-10 h-10 flex items-center justify-center rounded-lg transition-all" style="background:rgba(236,72,153,0.8)" title="预览">${svgEye}</button>
                            <a href="${getAuthUrl(`${backendUrl}/api/download-pipeline-file/${taskId}/preaudit_pdf`)}" target="_blank"
                               class="flex-shrink-0 w-10 h-10 flex items-center justify-center rounded-lg transition-all" style="background:#ec4899" title="下载">${svgDownload}</a>
                        </div>
                    </div>`;
        }

        // 2. 预审检查报告明细 (xlsx)
        if (fileTypes.has('preaudit_report')) {
            if (window.MobileAdapter?.shouldLimitExcel) {
                html += window.MobileAdapter.buildExcelGuideCard(`【预审检查报告明细】${displayName}.xlsx`, '预审检查明细');
            } else {
                html += `
                    <div class="group flex items-center gap-4 p-4 bg-zinc-800/80 rounded-xl border border-white/10 oc-file-row">
                        <div class="w-12 h-12 flex-shrink-0 bg-purple-500 rounded-xl flex items-center justify-center shadow-lg">
                            <svg class="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01"></path></svg>
                        </div>
                        <div class="flex-1 min-w-0">
                            <p class="font-bold text-sm text-white mb-1">预审检查明细</p>
                            <p class="text-xs text-gray-400 truncate">【预审检查报告明细】${displayName}.xlsx</p>
                        </div>
                        <div class="flex gap-2">
                            <button onclick="ChatResult.openExcelPreview('${taskId}', 'preaudit_report', '【预审检查报告明细】${displayName}.xlsx')"
                                    class="flex-shrink-0 w-10 h-10 flex items-center justify-center bg-purple-500/80 hover:bg-purple-500 rounded-lg transition-all" title="预览">${svgEye}</button>
                            <a href="${getAuthUrl(`${backendUrl}/api/download-pipeline-file/${taskId}/preaudit_report`)}" target="_blank"
                               class="flex-shrink-0 w-10 h-10 flex items-center justify-center bg-purple-500 hover:bg-purple-600 rounded-lg transition-all" title="下载">${svgDownload}</a>
                        </div>
                    </div>`;
            }
        }

        // 2. 财审底稿
        if (fileTypes.has('workpaper')) {
            if (window.MobileAdapter?.shouldLimitExcel) {
                html += window.MobileAdapter.buildExcelGuideCard(`【财审底稿】${displayName}.xlsm`, '财审底稿');
            } else {
                html += `
                    <a href="${getAuthUrl(`${backendUrl}/api/download-pipeline-file/${taskId}/workpaper`)}" target="_blank"
                       class="group flex items-center gap-4 p-4 bg-zinc-800/80 hover:bg-zinc-700/80 rounded-xl border border-white/10 transition-all oc-file-row">
                        <div class="w-12 h-12 flex-shrink-0 bg-blue-500 rounded-xl flex items-center justify-center shadow-lg">
                            <svg class="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"></path></svg>
                        </div>
                        <div class="flex-1 min-w-0">
                            <p class="font-bold text-sm text-white mb-1">财审底稿</p>
                            <p class="text-xs text-gray-400 truncate">【财审底稿】${displayName}.xlsm</p>
                        </div>
                        <div class="flex-shrink-0 w-10 h-10 flex items-center justify-center bg-blue-500 rounded-lg">${svgDownload}</div>
                    </a>`;
            }
        }

        // 3. 财审报告PDF - 支持预览 (质量门控通过时生成)
        if (fileTypes.has('audit_report_pdf')) {
            html += `
                    <div class="group flex items-center gap-4 p-4 bg-zinc-800/80 rounded-xl border border-white/10 oc-file-row">
                        <div class="w-12 h-12 flex-shrink-0 bg-orange-500 rounded-xl flex items-center justify-center shadow-lg">
                            <svg class="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z"></path></svg>
                        </div>
                        <div class="flex-1 min-w-0">
                            <p class="font-bold text-sm text-white mb-1">财审报告</p>
                            <p class="text-xs text-gray-400 truncate">【财审报告】${displayName}.pdf</p>
                        </div>
                        <div class="flex gap-2">
                            <button onclick="ChatResult.openPdfPreview('${taskId}', 'audit_report_pdf', '【财审报告】${displayName}.pdf')"
                                    class="flex-shrink-0 w-10 h-10 flex items-center justify-center bg-orange-500/80 hover:bg-orange-500 rounded-lg transition-all" title="预览">${svgEye}</button>
                            <a href="${getAuthUrl(`${backendUrl}/api/download-pipeline-file/${taskId}/audit_report_pdf`)}" target="_blank"
                               class="flex-shrink-0 w-10 h-10 flex items-center justify-center bg-orange-500 hover:bg-orange-600 rounded-lg transition-all" title="下载">${svgDownload}</a>
                        </div>
                    </div>`;
        }

        // 4. 财审报告Excel — 隐藏（仅在批量下载ZIP中包含，不单独展示）

        // ── 税审文件（财税联审时追加）──
        // 联审模式下在两组之间加分割线
        if (isCombined) {
            html += `<div class="flex items-center gap-3 my-2">
                        <div class="flex-1 h-px bg-white/10"></div>
                     </div>`;
        }

        // 5. 税审底稿
        if (fileTypes.has('tax_workpaper')) {
            if (window.MobileAdapter?.shouldLimitExcel) {
                html += window.MobileAdapter.buildExcelGuideCard(`【税审底稿】${displayName}.xlsm`, '税审底稿');
            } else {
                html += `
                    <a href="${getAuthUrl(`${backendUrl}/api/download-pipeline-file/${taskId}/tax_workpaper`)}" target="_blank"
                       class="group flex items-center gap-4 p-4 bg-zinc-800/80 hover:bg-zinc-700/80 rounded-xl border border-white/10 transition-all oc-file-row">
                        <div class="w-12 h-12 flex-shrink-0 bg-amber-500 rounded-xl flex items-center justify-center shadow-lg">
                            <svg class="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"></path></svg>
                        </div>
                        <div class="flex-1 min-w-0">
                            <p class="font-bold text-sm text-white mb-1">税审底稿</p>
                            <p class="text-xs text-gray-400 truncate">【税审底稿】${displayName}.xlsm</p>
                        </div>
                        <div class="flex-shrink-0 w-10 h-10 flex items-center justify-center bg-amber-500 rounded-lg">${svgDownload}</div>
                    </a>`;
            }
        }

        // 6. 税审检查数据
        if (fileTypes.has('tax_check_data')) {
            if (window.MobileAdapter?.shouldLimitExcel) {
                html += window.MobileAdapter.buildExcelGuideCard(`【税审检查数据】${displayName}.xlsx`, '税审检查数据');
            } else {
                html += `
                    <div class="group flex items-center gap-4 p-4 bg-zinc-800/80 rounded-xl border border-white/10 oc-file-row">
                        <div class="w-12 h-12 flex-shrink-0 bg-cyan-500 rounded-xl flex items-center justify-center shadow-lg">
                            <svg class="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01"></path></svg>
                        </div>
                        <div class="flex-1 min-w-0">
                            <p class="font-bold text-sm text-white mb-1">税审检查数据</p>
                            <p class="text-xs text-gray-400 truncate">【税审检查数据】${displayName}.xlsx</p>
                        </div>
                        <div class="flex gap-2">
                            <button onclick="ChatResult.openExcelPreview('${taskId}', 'tax_check_data', '【税审检查数据】${displayName}.xlsx')"
                                    class="flex-shrink-0 w-10 h-10 flex items-center justify-center bg-cyan-500/80 hover:bg-cyan-500 rounded-lg transition-all" title="预览">${svgEye}</button>
                            <a href="${getAuthUrl(`${backendUrl}/api/download-pipeline-file/${taskId}/tax_check_data`)}" target="_blank"
                               class="flex-shrink-0 w-10 h-10 flex items-center justify-center bg-cyan-500 hover:bg-cyan-600 rounded-lg transition-all" title="下载">${svgDownload}</a>
                        </div>
                    </div>`;
            }
        }

        // 7. 税审报告PDF - 支持预览
        if (fileTypes.has('tax_report_pdf')) {
            html += `
                    <div class="group flex items-center gap-4 p-4 bg-zinc-800/80 rounded-xl border border-white/10 oc-file-row">
                        <div class="w-12 h-12 flex-shrink-0 bg-amber-500 rounded-xl flex items-center justify-center shadow-lg">
                            <svg class="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z"></path></svg>
                        </div>
                        <div class="flex-1 min-w-0">
                            <p class="font-bold text-sm text-white mb-1">税审报告</p>
                            <p class="text-xs text-gray-400 truncate">【税审报告】${displayName}.pdf</p>
                        </div>
                        <div class="flex gap-2">
                            <button onclick="ChatResult.openFilePreview('${taskId}', 'tax_report_pdf', '【税审报告】${displayName}.pdf')"
                                    class="flex-shrink-0 w-10 h-10 flex items-center justify-center bg-amber-500/80 hover:bg-amber-500 rounded-lg transition-all" title="预览">${svgEye}</button>
                            <a href="${getAuthUrl(`${backendUrl}/api/download-pipeline-file/${taskId}/tax_report_pdf`)}" target="_blank"
                               class="flex-shrink-0 w-10 h-10 flex items-center justify-center bg-amber-500 hover:bg-amber-600 rounded-lg transition-all" title="下载">${svgDownload}</a>
                        </div>
                    </div>`;
        }

        // 8. 税审报告Excel — 隐藏（仅在批量下载ZIP中包含，不单独展示）

        // 9. 对方科目分析（SUMIFS矩阵）
        if (fileTypes.has('counterparty_analysis')) {
            if (window.MobileAdapter?.shouldLimitExcel) {
                html += window.MobileAdapter.buildExcelGuideCard(`【对方科目分析】${displayName}.xlsx`, '对方科目分析');
            } else {
                html += `
                    <div class="group flex items-center gap-4 p-4 bg-zinc-800/80 rounded-xl border border-white/10 oc-file-row">
                        <div class="w-12 h-12 flex-shrink-0 bg-amber-500 rounded-xl flex items-center justify-center shadow-lg">
                            <svg class="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 6h16M4 10h16M4 14h16M4 18h16"></path></svg>
                        </div>
                        <div class="flex-1 min-w-0">
                            <p class="font-bold text-sm text-white mb-1">对方科目分析</p>
                            <p class="text-xs text-gray-400 truncate">【对方科目分析】${displayName}.xlsx</p>
                        </div>
                        <div class="flex gap-2">
                            <button onclick="ChatResult.openExcelPreview('${taskId}', 'counterparty_analysis', '【对方科目分析】${displayName}.xlsx')"
                                    class="flex-shrink-0 w-10 h-10 flex items-center justify-center bg-amber-500/80 hover:bg-amber-500 rounded-lg transition-all" title="预览">${svgEye}</button>
                            <a href="${getAuthUrl(`${backendUrl}/api/download-pipeline-file/${taskId}/counterparty_analysis`)}" target="_blank"
                               class="flex-shrink-0 w-10 h-10 flex items-center justify-center bg-amber-500 hover:bg-amber-600 rounded-lg transition-all" title="下载">${svgDownload}</a>
                        </div>
                    </div>`;
            }
        }

        // 10. MOTW 宏安全提示 — 暂时隐藏（视觉突兀），PC客户端拦截仍生效
        // const hasXlsm = fileTypes.has('workpaper') || fileTypes.has('tax_workpaper');
        // if (hasXlsm && window.DownloadSafe?.buildMOTWTip) {
        //     html += window.DownloadSafe.buildMOTWTip();
        // }

        return html;
    },

    // ========== 委托 → AuditResult ==========
    downloadAllFiles() {
        if (window.AuditResult?.downloadAllFiles) { window.AuditResult.downloadAllFiles(); }
        else { console.warn('[ChatResult] AuditResult.downloadAllFiles 未加载'); }
    },

    // ========== PDF预览功能 (2026-02-05 新增) ==========

    /**
     * 打开PDF预览弹窗
     * @param {string} taskId - 任务ID
     * @param {string} fileType - 文件类型 (audit_report_pdf)
     * @param {string} fileName - 文件名（用于显示）
     */
    // ========== 统一文件预览 (PDF + Excel) ==========

    /**
     * 统一文件预览弹窗 — 所有模块共用的唯一预览入口
     *
     * 用法 A (pipeline 模式 — taskId + fileType):
     *   ChatResult.openFilePreview('abc123', 'audit_report_pdf', '报告.pdf')
     *
     * 用法 B (URL 模式 — 合同/复核等独立端点):
     *   ChatResult.openFilePreview(null, null, '合同.pdf', {
     *       previewUrl:  '/api/report-review/preview?path=...',
     *       downloadUrl: '/api/report-review/download?path=...',
     *   })
     *
     * @param {string|null} taskId   - 任务ID (URL模式传 null)
     * @param {string|null} fileType - 后端 file_type (URL模式传 null)
     * @param {string} fileName      - 显示文件名 + 后缀判断
     * @param {object} [opts]        - 可选: { previewUrl, downloadUrl }
     */
    openFilePreview(taskId, fileType, fileName, opts) {
        console.log('[ChatResult] openFilePreview:', { taskId, fileType, fileName, opts });

        const isPdf = /\.pdf$/i.test(fileName);
        const backendUrl = this.backendUrl;
        const token = window.utils?.getToken?.();

        // URL: 优先使用 opts 传入，否则按 pipeline 模式拼接
        const previewUrl = opts?.previewUrl || getAuthUrl(`${backendUrl}/api/preview-file/${taskId}/${fileType}`);
        const downloadUrl = opts?.downloadUrl || getAuthUrl(`${backendUrl}/api/download-pipeline-file/${taskId}/${fileType}`);

        // 主题色
        const accent = isPdf ? 'orange-500' : 'green-600';
        const accentHv = isPdf ? 'orange-600' : 'green-700';
        const typeLabel = isPdf ? 'PDF 预览' : 'Excel 预览';
        const svgIcon = isPdf
            ? '<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z"></path>'
            : '<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 17v-2m3 2v-4m3 4v-6m2 10H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"></path>';

        // 关闭已有弹窗（防止重叠）
        this.closeFilePreview();

        // 创建预览弹窗
        const modal = document.createElement('div');
        modal.id = 'file-preview-modal';
        modal.className = 'fixed inset-0 z-[9999] flex items-center justify-center';
        modal.innerHTML = `
            <!-- 遮罩层 -->
            <div class="absolute inset-0 bg-black/80 backdrop-blur-sm" onclick="ChatResult.closeFilePreview()"></div>
            <!-- 弹窗内容 -->
            <div class="relative w-[95vw] max-w-6xl h-[90vh] bg-zinc-900 rounded-2xl border border-white/10 shadow-2xl flex flex-col overflow-hidden">
                <!-- 标题栏 -->
                <div class="flex items-center justify-between px-5 py-4 border-b border-white/10 bg-zinc-800/50">
                    <div class="flex items-center gap-3">
                        <div class="w-10 h-10 bg-${accent} rounded-lg flex items-center justify-center">
                            <svg class="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">${svgIcon}</svg>
                        </div>
                        <div>
                            <h3 class="text-base font-semibold text-white">${typeLabel}</h3>
                            <p class="text-xs text-gray-400 truncate max-w-md">${fileName}</p>
                        </div>
                    </div>
                    <div class="flex items-center gap-2">
                        <!-- 下载 -->
                        <a href="${downloadUrl}" target="_blank"
                           class="flex items-center gap-2 px-4 py-2 bg-${accent} hover:bg-${accentHv} rounded-lg text-sm font-medium text-white transition-all">
                            <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"></path>
                            </svg>
                            下载
                        </a>
                        <!-- 新标签页打开（PDF 兜底） -->
                        <a id="file-preview-newtab-btn" href="#" target="_blank"
                           class="w-10 h-10 flex items-center justify-center bg-white/5 hover:bg-white/10 rounded-lg text-gray-400 hover:text-white transition-all ${isPdf ? '' : 'hidden'}"
                           title="在新标签页打开">
                            <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14"></path>
                            </svg>
                        </a>
                        <!-- 关闭 -->
                        <button onclick="ChatResult.closeFilePreview()"
                                class="w-10 h-10 flex items-center justify-center bg-white/5 hover:bg-white/10 rounded-lg text-gray-400 hover:text-white transition-all">
                            <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"></path>
                            </svg>
                        </button>
                    </div>
                </div>
                <!-- 内容区 -->
                <div class="flex-1 ${isPdf ? 'bg-gray-100' : ''} overflow-hidden flex items-center justify-center" id="file-preview-container">
                    <div class="text-gray-500 text-sm">加载中...</div>
                </div>
                ${isPdf ? '<div class="px-5 py-3 border-t border-white/10 bg-zinc-800/50 text-center"><p class="text-xs text-gray-400">可使用浏览器内置工具缩放、翻页。如需编辑请下载文件。</p></div>' : ''}
            </div>
        `;
        document.body.appendChild(modal);

        // —— fetch blob 加载 —— 统一 503 重试 (Excel 文件生成可能延迟)
        const MAX_RETRY = 5;
        const _doFetch = (retryLeft) => {
            fetch(previewUrl, {
                headers: token ? { 'Authorization': `Bearer ${token}` } : {}
            })
                .then(resp => {
                    if (resp.status === 503 && retryLeft > 0) {
                        const container = document.getElementById('file-preview-container');
                        if (container) container.innerHTML = `<div class="text-gray-500 text-sm text-center p-8">文件生成中，正在重试 (${MAX_RETRY + 1 - retryLeft}/${MAX_RETRY})...</div>`;
                        setTimeout(() => _doFetch(retryLeft - 1), 3000);
                        return null;
                    }
                    if (!resp.ok) throw new Error(window.utils.friendlyHttpError(resp.status));
                    return resp.blob();
                })
                .then(blob => {
                    if (!blob) return; // 503 重试中
                    const blobUrl = URL.createObjectURL(blob);
                    const container = document.getElementById('file-preview-container');
                    if (container) {
                        const iframeSrc = isPdf ? `${blobUrl}#toolbar=1&view=FitH` : blobUrl;
                        container.innerHTML = `<iframe src="${iframeSrc}" class="w-full h-full border-0" title="${typeLabel}"></iframe>`;
                        modal._blobUrl = blobUrl;
                    }
                    // PDF: 同步新标签页按钮
                    if (isPdf) {
                        const btn = document.getElementById('file-preview-newtab-btn');
                        if (btn) btn.href = blobUrl;
                    }
                    console.log('[ChatResult] 预览加载完成:', fileName);
                })
                .catch(err => {
                    console.error('[ChatResult] 预览加载失败:', err);
                    const container = document.getElementById('file-preview-container');
                    if (container) {
                        container.innerHTML = `<div class="flex flex-col items-center justify-center h-full gap-4 text-sm bg-zinc-900">
                            <p class="text-red-400">${typeLabel}加载失败: ${err.message}</p>
                            <a href="${downloadUrl}" target="_blank"
                               class="px-5 py-2.5 bg-${accent} hover:bg-${accentHv} rounded-lg text-white font-medium transition-all">直接下载</a>
                        </div>`;
                    }
                });
        };
        _doFetch(MAX_RETRY);

        // 禁止背景滚动
        document.body.style.overflow = 'hidden';

        // ESC键关闭
        this._filePreviewEscHandler = (e) => {
            if (e.key === 'Escape') this.closeFilePreview();
        };
        document.addEventListener('keydown', this._filePreviewEscHandler);
    },

    /** 向后兼容：旧调用方 openPdfPreview / openExcelPreview 统一代理 */
    openPdfPreview(taskId, fileType, fileName) {
        console.log('[ChatResult] openPdfPreview → openFilePreview (兼容)');
        this.openFilePreview(taskId, fileType, fileName);
    },
    openExcelPreview(taskId, fileType, fileName) {
        console.log('[ChatResult] openExcelPreview → openFilePreview (兼容)');
        this.openFilePreview(taskId, fileType, fileName);
    },

    /**
     * 关闭文件预览弹窗（统一入口）
     */
    closeFilePreview() {
        const modal = document.getElementById('file-preview-modal');
        if (modal) {
            if (modal._blobUrl) URL.revokeObjectURL(modal._blobUrl);
            modal.remove();
        }
        document.body.style.overflow = '';
        if (this._filePreviewEscHandler) {
            document.removeEventListener('keydown', this._filePreviewEscHandler);
            this._filePreviewEscHandler = null;
        }
    },
    /** 向后兼容旧 close 调用 */
    closePdfPreview() { this.closeFilePreview(); },
    closeExcelPreview() { this.closeFilePreview(); },

    // ========== 委托 → AuditConfirm ==========
    _renderFirmSelector(...args) {
        if (window.AuditConfirm?._renderFirmSelector) { return window.AuditConfirm._renderFirmSelector(...args); }
        console.warn('[ChatResult] AuditConfirm._renderFirmSelector 未加载'); return '';
    },
    _onFirmSelectChange(selectEl) {
        if (window.AuditConfirm?._onFirmSelectChange) { window.AuditConfirm._onFirmSelectChange(selectEl); }
        else { console.warn('[ChatResult] AuditConfirm._onFirmSelectChange 未加载'); }
    },

    // ========== 委托 → AuditConfirm (showFileCardsUI / preloadCompanyInfo / updateFileChips / confirmAndStart) ==========
    showFileCardsUI(classifiedFiles, options = {}) {
        if (window.AuditConfirm?.showFileCardsUI) { window.AuditConfirm.showFileCardsUI(classifiedFiles, options); }
        else { console.warn('[ChatResult] AuditConfirm.showFileCardsUI 未加载'); }
    },
    async preloadCompanyInfo() {
        if (window.AuditConfirm?.preloadCompanyInfo) { return window.AuditConfirm.preloadCompanyInfo(); }
        console.warn('[ChatResult] AuditConfirm.preloadCompanyInfo 未加载');
    },
    updateFileChips(files) {
        if (window.AuditConfirm?.updateFileChips) { window.AuditConfirm.updateFileChips(files); }
        else { console.warn('[ChatResult] AuditConfirm.updateFileChips 未加载'); }
    },
    confirmAndStart() {
        if (window.AuditConfirm?.confirmAndStart) { window.AuditConfirm.confirmAndStart(); }
        else { console.warn('[ChatResult] AuditConfirm.confirmAndStart 未加载'); }
    }
};

// ========== 暴露到全局 ==========
if (typeof window !== 'undefined') {
    window.ChatResult = ChatResult;
}
