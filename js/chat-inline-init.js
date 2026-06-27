/**
 * chat-inline-init.js — 从 index.html 底部内联脚本提取
 * 包含：定价链接控制 / 侧边栏拖拽 / 无痕模式Popover / 下载按钮平台检测
 * v20260325
 */
/* ========== 1. 8. 定价链接显示控制 ========== */
if (window.OpenCPAiConfig && window.OpenCPAiConfig.SHOW_PRICING) {
    document.querySelectorAll('.nav-pricing-link').forEach(el => {
        el.style.display = '';
        // 拦截跳转，改为弹窗升级
        el.addEventListener('click', function (e) {
            e.preventDefault();
            e.stopPropagation();
            if (window.UpgradeModal) {
                window.UpgradeModal.open();
            } else {
                window.location.href = '/wallet/?action=upgrade';
            }
        });
    });
}
/* ========== 2. 10. 侧边栏拖拽调整宽度 ========== */
(function () {
    const handle = document.getElementById('sidebar-resize-handle');
    if (!handle) return;
    const MIN_W = 200, MAX_W = 480, DEFAULT_W = 256;
    const KEY = 'opencpai-sidebar-width';

    // 恢复保存的宽度
    const saved = parseInt(localStorage.getItem(KEY));
    if (saved && saved >= MIN_W && saved <= MAX_W) {
        document.documentElement.style.setProperty('--sidebar-width', saved + 'px');
    }

    let dragging = false, startX = 0, startW = 0;

    handle.addEventListener('mousedown', (e) => {
        e.preventDefault();
        dragging = true;
        startX = e.clientX;
        startW = parseInt(getComputedStyle(document.documentElement).getPropertyValue('--sidebar-width'));
        handle.classList.add('active');
        document.body.style.cursor = 'col-resize';
        document.body.style.userSelect = 'none';
    });

    document.addEventListener('mousemove', (e) => {
        if (!dragging) return;
        const w = Math.min(MAX_W, Math.max(MIN_W, startW + e.clientX - startX));
        document.documentElement.style.setProperty('--sidebar-width', w + 'px');
    });

    document.addEventListener('mouseup', () => {
        if (!dragging) return;
        dragging = false;
        handle.classList.remove('active');
        document.body.style.cursor = '';
        document.body.style.userSelect = '';
        const w = parseInt(getComputedStyle(document.documentElement).getPropertyValue('--sidebar-width'));
        localStorage.setItem(KEY, w);
    });

    // 双击恢复默认宽度
    handle.addEventListener('dblclick', () => {
        document.documentElement.style.setProperty('--sidebar-width', DEFAULT_W + 'px');
        localStorage.setItem(KEY, DEFAULT_W);
    });
})();
/* ========== 3. 无痕模式 Popover 交互 ========== */
(function () {
    document.addEventListener('click', function (e) {
        var trigger = e.target.closest('[data-privacy-trigger]');
        document.querySelectorAll('.privacy-popover.show').forEach(function (p) {
            if (!trigger || !trigger.contains(p)) {
                p.classList.remove('show');
            }
        });
        if (trigger) {
            // 如果点击的是 popover 内的链接，允许正常导航
            if (e.target.closest('.popover-footer a')) return;
            e.preventDefault();
            e.stopPropagation();
            var popover = trigger.querySelector('.privacy-popover');
            if (popover) popover.classList.toggle('show');
        }
    });
    document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') {
            document.querySelectorAll('.privacy-popover.show').forEach(function (p) {
                p.classList.remove('show');
            });
        }
    });
})();
/* ========== 4. 下载按钮平台自动检测 ========== */
(function () {
    const ua = navigator.userAgent || '';
    const isMac = /Macintosh|Mac OS/i.test(ua);
    const isWindows = /Windows/i.test(ua);
    const isMobile = /iPhone|iPad|Android|Mobile/i.test(ua);
    const platform = isMac ? 'macos' : 'windows';

    const btn = document.getElementById('nav-download-desktop');
    const iconWin = document.getElementById('nav-download-icon-win');
    const iconMac = document.getElementById('nav-download-icon-mac');
    const text = document.getElementById('nav-download-text');

    if (btn) {
        // 移动端隐藏下载按钮 (md:flex 已处理, 但多一层保险)
        if (isMobile) {
            btn.style.display = 'none';
            return;
        }
        // 设置平台对应的下载链接
        btn.href = '/api/download/desktop-app?platform=' + platform;
        // 切换图标和文字
        if (isMac && iconWin && iconMac) {
            iconWin.classList.add('hidden');
            iconMac.classList.remove('hidden');
            if (text) text.textContent = '下载 Mac 版';
        } else {
            if (text) text.textContent = '下载电脑版';
        }
    }
})();
