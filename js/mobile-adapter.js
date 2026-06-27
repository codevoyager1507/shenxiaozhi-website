/**
 * OpenCPAi 移动端/小程序适配器
 * mobile-adapter.js
 * ================================
 * 检测运行环境，在移动端/小程序 webview 中：
 *   - Excel 文件: 隐藏下载/预览，显示"请在电脑端查看"
 *   - PDF 文件:   保留预览
 *   - 底部引导:   显示 PC 完整功能提示
 * ================================
 */
const MobileAdapter = (() => {
    const ua = navigator.userAgent || '';

    /** 是否在微信小程序 webview 中 */
    const isMiniProgram = /miniProgram/i.test(ua) || window.__wxjs_environment === 'miniprogram';

    /** 是否移动端浏览器（含小程序） */
    const isMobile = /iPhone|iPad|Android|Mobile/i.test(ua) || isMiniProgram;

    /** 是否需要限制 Excel 下载（移动端 + 小程序均限制） */
    const shouldLimitExcel = isMobile;

    /**
     * 判断文件是否为 Excel 类型
     * @param {string} fileName - 文件名
     * @returns {boolean}
     */
    function isExcelFile(fileName) {
        return /\.(xlsx?|xlsm|csv|et)$/i.test(fileName || '');
    }

    /**
     * 替换 Excel 文件卡片为引导 UI
     * @param {string} fileName - 原文件名
     * @param {string} label - 卡片标题（如"财审底稿"）
     * @returns {string} 替代 HTML
     */
    function buildExcelGuideCard(fileName, label) {
        return `
            <div class="group flex items-center gap-4 p-4 bg-zinc-800/80 rounded-xl border border-white/10 opacity-80">
                <div class="w-12 h-12 flex-shrink-0 bg-gray-600 rounded-xl flex items-center justify-center shadow-lg">
                    <svg class="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2"
                              d="M9 17v-2m3 2v-4m3 4v-6m2 10H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0
                              01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"></path>
                    </svg>
                </div>
                <div class="flex-1 min-w-0">
                    <p class="font-bold text-sm text-white mb-1">${label}</p>
                    <p class="text-xs text-gray-400 truncate">${fileName}</p>
                    <p class="text-xs text-amber-400 mt-1">💻 Excel 文件请在电脑端查看和下载</p>
                </div>
                <div class="flex-shrink-0 w-10 h-10 flex items-center justify-center bg-gray-600/50 rounded-lg" title="请在电脑端操作">
                    <svg class="w-5 h-5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2"
                              d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z"></path>
                    </svg>
                </div>
            </div>`;
    }

    /**
     * 注入移动端底部引导条（PC 完整功能提示）
     * 在 chat 页面 footer 上方显示
     */
    function injectPCGuideBanner() {
        if (!isMobile) return;

        // 防止重复注入
        if (document.getElementById('mobile-pc-guide-banner')) return;

        const banner = document.createElement('div');
        banner.id = 'mobile-pc-guide-banner';
        banner.className = 'fixed bottom-0 left-0 right-0 z-[100] safe-area-bottom';
        banner.innerHTML = `
            <div style="background: linear-gradient(135deg, rgba(59,130,246,0.15), rgba(139,92,246,0.15));
                        border-top: 1px solid rgba(255,255,255,0.1);
                        backdrop-filter: blur(12px);
                        padding: 10px 16px;
                        display: flex; align-items: center; justify-content: space-between;">
                <div style="flex:1; min-width:0;">
                    <p style="font-size:12px; color:#93c5fd; margin:0; font-weight:600;">💻 在电脑端体验完整功能</p>
                    <p style="font-size:11px; color:rgba(255,255,255,0.5); margin:2px 0 0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">
                        底稿下载 · Excel预览 · 报告排版 · 完整审计流程
                    </p>
                </div>
                <button onclick="MobileAdapter.copyPCUrl()" 
                        style="flex-shrink:0; margin-left:12px; padding:6px 14px; border-radius:8px;
                               background:rgba(59,130,246,0.3); border:1px solid rgba(59,130,246,0.5);
                               color:#93c5fd; font-size:12px; font-weight:500; cursor:pointer;">
                    复制网址
                </button>
                <button onclick="MobileAdapter.dismissBanner()"
                        style="flex-shrink:0; margin-left:8px; padding:4px; color:rgba(255,255,255,0.3);
                               background:none; border:none; cursor:pointer; font-size:16px; line-height:1;">
                    ×
                </button>
            </div>`;
        document.body.appendChild(banner);
    }

    /** 复制 PC 端访问地址 */
    function copyPCUrl() {
        const url = 'https://www.opencpai.com/chat/';
        if (navigator.clipboard?.writeText) {
            navigator.clipboard.writeText(url).then(() => {
                if (window.utils?.showToast) {
                    window.utils.showToast('已复制，请在电脑浏览器打开', 'success');
                }
            });
        } else {
            // fallback
            const ta = document.createElement('textarea');
            ta.value = url;
            document.body.appendChild(ta);
            ta.select();
            document.execCommand('copy');
            document.body.removeChild(ta);
            if (window.utils?.showToast) {
                window.utils.showToast('已复制，请在电脑浏览器打开', 'success');
            }
        }
    }

    /** 关闭引导条 */
    function dismissBanner() {
        const el = document.getElementById('mobile-pc-guide-banner');
        if (el) el.remove();
        // 本次会话不再显示
        sessionStorage.setItem('pc_guide_dismissed', '1');
    }

    /** 页面加载后初始化 */
    function init() {
        if (!isMobile) return;
        // 已关闭过则不再显示
        if (sessionStorage.getItem('pc_guide_dismissed') === '1') return;
        // 延迟注入，等页面渲染完
        setTimeout(injectPCGuideBanner, 2000);
    }

    // DOM Ready 时初始化
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }

    return {
        isMiniProgram,
        isMobile,
        shouldLimitExcel,
        isExcelFile,
        buildExcelGuideCard,
        injectPCGuideBanner,
        copyPCUrl,
        dismissBanner,
    };
})();

// 挂载到 window
window.MobileAdapter = MobileAdapter;
