/**
 * welcome-letter.js — 首次注册欢迎信弹窗
 * 
 * 触发条件: localStorage 中存在 opencpai_show_welcome_letter
 * 弹出时机: chat 页 DOMContentLoaded 后 800ms（等页面稳定）
 * 一次性: 弹出后立即清除标记
 */
(function () {
    'use strict';

    function checkAndShow() {
        const raw = localStorage.getItem('opencpai_show_welcome_letter');
        if (!raw) return;

        // 立即清除，确保只弹一次
        localStorage.removeItem('opencpai_show_welcome_letter');

        let info = {};
        try { info = JSON.parse(raw); } catch (e) { /* ignore */ }
        const userNumber = info.user_number || 0;

        setTimeout(() => showWelcomeLetter(userNumber), 800);
    }

    function showWelcomeLetter(userNumber) {
        // 格式化数字：1024 → "1,024"
        const numStr = userNumber > 0 ? userNumber.toLocaleString() : '—';
        // 创建 modal 容器
        const overlay = document.createElement('div');
        overlay.id = 'welcome-letter-overlay';
        overlay.className = 'fixed inset-0 z-[9999] flex items-center justify-center p-4';
        overlay.style.cssText = 'background:rgba(0,0,0,0.6);backdrop-filter:blur(6px);animation:wl-fadeIn 0.3s ease';

        overlay.innerHTML = `
<style>
@keyframes wl-fadeIn { from{opacity:0} to{opacity:1} }
@keyframes wl-slideUp { from{opacity:0;transform:translateY(30px)} to{opacity:1;transform:translateY(0)} }
@keyframes wl-shimmer { 0%{background-position:-200% 0} 100%{background-position:200% 0} }
</style>
<div class="relative w-full max-w-lg rounded-2xl overflow-hidden shadow-2xl"
     style="animation:wl-slideUp 0.4s ease 0.1s both">
    
    <!-- 顶部渐变装饰条 -->
    <div class="h-1.5" style="background:linear-gradient(90deg,#f97316,#6366f1,#06b6d4,#f97316);background-size:200% 100%;animation:wl-shimmer 3s linear infinite"></div>
    
    <!-- 信纸主体 -->
    <div class="bg-zinc-900 px-8 py-8 sm:px-10 sm:py-10">
        
        <!-- 标题 -->
        <h2 class="text-2xl font-bold text-white mb-1 tracking-tight">写给同行者</h2>
        <p class="text-sm text-gray-400 mb-6">—— 致每一位选择审小智的审计人</p>
        
        <!-- 正文 -->
        <div class="space-y-4 text-[15px] leading-relaxed text-gray-200">
            <p>你好，欢迎加入。</p>
            <p>中国四十万审计从业者，每天 80% 的时间不是在做专业判断——<br>而是在搬运数据、核对格式、手动填底稿。</p>
            <p>不是他们不够优秀，是这个行业从来没有一款工具，<br>能真正理解那些混乱的、非标准化的财务数据。</p>
            <p class="text-orange-300 font-semibold text-base">我们正在改变这件事。</p>
            <p>我们的目标很简单：<br><span class="text-white font-medium">让 AI 处理一切数据，让审计师回归专业判断。</span></p>
            <p>这条路很长。但每一位加入的人，都让这一天更近。</p>
        </div>
        
        <!-- 同行者计数 -->
        <div class="mt-6 text-center">
            <div class="text-sm text-gray-400 mb-1">你是第</div>
            <span class="text-4xl font-extrabold text-sky-400 tracking-tight">${numStr}</span>
            <span class="text-sm text-gray-400 ml-1">位同行者</span>
        </div>
        
        <!-- 路线图 -->
        <div class="mt-5 text-xs text-gray-500 text-center tracking-wider">
            手搓Excel → 插件VBA → <span class="text-orange-400 font-medium">智能审计 ←</span> → 自主鉴证 → 全自动审计
        </div>
        
        <!-- 落款 -->
        <div class="mt-6 flex items-center justify-between">
            <div>
                <p class="text-sm text-gray-400">审小智团队</p>
                <p class="text-xs text-gray-600">OpenCPAi · 审计，由 AI 驱动</p>
            </div>
            <button onclick="document.getElementById('welcome-letter-overlay').remove()"
                class="px-6 py-2.5 rounded-xl bg-gradient-to-r from-orange-500 to-indigo-500 text-white text-sm font-medium hover:opacity-90 transition-opacity shadow-lg shadow-orange-500/20">
                开始使用
            </button>
        </div>
    </div>
</div>`;

        // 点击遮罩关闭
        overlay.addEventListener('click', (e) => {
            if (e.target === overlay) overlay.remove();
        });

        // ESC 关闭
        const escHandler = (e) => {
            if (e.key === 'Escape') { overlay.remove(); document.removeEventListener('keydown', escHandler); }
        };
        document.addEventListener('keydown', escHandler);

        document.body.appendChild(overlay);
    }

    // 导出供通知中心调用
    window.WelcomeLetter = {
        show(userNumber) {
            showWelcomeLetter(userNumber || 0);
        }
    };

    // 页面加载后检查
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', checkAndShow);
    } else {
        checkAndShow();
    }
})();
