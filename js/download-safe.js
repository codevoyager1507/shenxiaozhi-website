/**
 * download-safe.js — 安全下载模块
 * ===================================
 * 解决 Windows MOTW (Mark of the Web) 导致 xlsm 宏被阻止的问题。
 *
 * 两种模式:
 *   1. PC客户端 (PyWebView): 拦截下载链接, 调用 Python API 直接写文件 → 无 MOTW
 *   2. 网页版 (浏览器): 正常下载 + 显示 MOTW 解锁提示
 *
 * 使用方式: 在 chat/index.html 中引入此脚本即可, 自动生效。
 */
(function () {
    'use strict';

    // ──── PyWebView 检测 ────
    // 只检查 pywebview 是否存在，不依赖特定 API 方法
    function isPyWebView() {
        return typeof window.pywebview !== 'undefined';
    }

    // 检查Python端是否实现了 save_download_file（新版客户端）
    function hasPyDownloadAPI() {
        return isPyWebView() && typeof window.pywebview?.api?.save_download_file === 'function';
    }

    // 判断是否是我们的下载 URL
    // 规则：所有 /api/ 下、路径里含 "download" 关键字的全部拦截
    // 覆盖如下命名风格（无需再维护白名单）：
    //   /api/download/...                 /api/download-pipeline-file/...
    //   /api/xxx/download                 /api/xxx-download
    //   /api/xxx/batch-download           /api/xxx/download-zip
    function _isDownloadUrl(href) {
        if (!href) return false;
        // 只看 path 部分，避免 querystring 里的 "download" 误匹配
        const path = href.split('?')[0].split('#')[0];
        return /^\/?(?:https?:\/\/[^/]+)?\/api\/[^?#]*download/i.test(path);
    }

    // 从链接提取文件名
    function _extractFilename(link, href) {
        // 1. 从卡片中的 .truncate 元素提取
        const card = link.closest('.group, [class*="bg-zinc"]') || link;
        const truncEl = card.querySelector('.truncate');
        let filename = truncEl?.textContent?.trim() || '';
        // 2. 从 <a download="..."> 属性
        if (!filename) filename = link.getAttribute('download') || '';
        // 3. 从 URL path 参数解析（cashflow-generate/download?path=...）
        if (!filename) {
            try {
                const urlObj = new URL(href, window.location.href);
                const pathParam = urlObj.searchParams.get('path');
                if (pathParam) filename = pathParam.split(/[/\\]/).pop() || '';
            } catch (_) {}
        }
        // 4. 从 URL 最后一段兜底
        if (!filename) {
            const parts = href.split('/');
            filename = decodeURIComponent(parts[parts.length - 1]?.split('?')[0] || 'download');
        }
        return filename;
    }

    // ──── 全局下载拦截器 (PC客户端) ────
    //
    // 拦截所有指向下载 API 的 <a> 点击:
    //   - 有 Python save_download_file API → 调用 Python 直接保存到工作区下载目录 (绕过 MOTW)
    //   - 无该 API (旧版客户端) → 去掉 target=_blank 触发 WebView2 原生下载
    document.addEventListener('click', function (e) {
        if (!isPyWebView()) return;

        const link = e.target.closest('a[href]');
        if (!link) return;

        const href = link.getAttribute('href') || '';
        if (!_isDownloadUrl(href)) return;

        e.preventDefault();
        e.stopPropagation();

        const filename = _extractFilename(link, href);
        const token = localStorage.getItem('access_token') || '';

        if (hasPyDownloadAPI()) {
            // ── 新版客户端: 调用 Python API 直接保存到工作区，无 MOTW，无弹窗 ──
            link.style.opacity = '0.6';
            link.style.pointerEvents = 'none';

            window.pywebview.api.save_download_file({ url: href, filename: filename, token: token })
                .then(function (result) {
                    link.style.opacity = '';
                    link.style.pointerEvents = '';
                    if (result && result.success) {
                        _showToast('✅ 已保存: ' + (result.path || filename));
                    } else if (result && result.error === 'cancelled') {
                        // 用户取消, 不提示
                    } else {
                        _showToast('❌ 下载失败: ' + (result?.error || '未知错误'));
                    }
                })
                .catch(function (err) {
                    link.style.opacity = '';
                    link.style.pointerEvents = '';
                    _showToast('❌ 下载出错: ' + err);
                });
        } else {
            // ── 旧版客户端: 去掉 target=_blank, 让 WebView2 自行处理下载 ──
            const tmpLink = document.createElement('a');
            tmpLink.href = href;
            tmpLink.download = filename;
            // 不设置 target，由 WebView2 接管下载（保存到系统 Downloads 文件夹）
            document.body.appendChild(tmpLink);
            tmpLink.click();
            document.body.removeChild(tmpLink);
        }
    }, true); // capturing phase, 优先于其他 click handler

    // ──── 同时拦截 window.open 调用 (downloadAllFiles 用了 window.open) ────
    const _origWindowOpen = window.open;
    window.open = function (url, target, features) {
        if (isPyWebView() && typeof url === 'string' && _isDownloadUrl(url)) {
            let filename = 'download.zip';
            const zipMatch = url.match(/download-pipeline-zip\/([^?]+)/);
            if (zipMatch) filename = '审计成果.zip';

            if (hasPyDownloadAPI()) {
                const token = localStorage.getItem('access_token') || '';
                window.pywebview.api.save_download_file({ url: url, filename: filename, token: token })
                    .then(function (result) {
                        if (result && result.success) {
                            _showToast('✅ 已保存: ' + (result.path || filename));
                        } else if (result && result.error !== 'cancelled') {
                            _showToast('❌ 下载失败: ' + (result?.error || '未知错误'));
                        }
                    })
                    .catch(function (err) {
                        _showToast('❌ 下载出错: ' + err);
                    });
            } else {
                const tmpLink = document.createElement('a');
                tmpLink.href = url;
                tmpLink.download = filename;
                document.body.appendChild(tmpLink);
                tmpLink.click();
                document.body.removeChild(tmpLink);
            }
            return null;
        }
        return _origWindowOpen.call(window, url, target, features);
    };

    // ──── 简易 Toast ────
    function _showToast(msg) {
        const el = document.createElement('div');
        el.textContent = msg;
        Object.assign(el.style, {
            position: 'fixed', bottom: '24px', left: '50%', transform: 'translateX(-50%)',
            background: '#1e293b', color: '#f1f5f9', padding: '12px 24px',
            borderRadius: '12px', fontSize: '14px', zIndex: '99999',
            boxShadow: '0 4px 24px rgba(0,0,0,.4)', maxWidth: '80vw',
            whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
        });
        document.body.appendChild(el);
        setTimeout(function () {
            el.style.transition = 'opacity .3s';
            el.style.opacity = '0';
            setTimeout(function () { el.remove(); }, 350);
        }, 3000);
    }

    // ──── MOTW 提示 HTML (网页版用) ────
    /**
     * 生成 MOTW 解锁提示 HTML（当存在 xlsm 文件时显示）
     * @returns {string} HTML string
     */
    function buildMOTWTip() {
        if (isPyWebView()) return ''; // PC客户端不需要

        return `
            <div class="flex items-start gap-3 p-3 mt-2 rounded-xl border border-amber-500/20 bg-amber-500/5 text-xs text-amber-300/80">
                <span class="text-base mt-0.5">⚠️</span>
                <div class="leading-relaxed">
                    <p class="font-medium text-amber-300 mb-1">底稿宏被阻止？</p>
                    <p>Windows 会阻止从网络下载的 xlsm 文件执行宏。解决方法：</p>
                    <p class="mt-1">① <b>推荐</b>：点击上方「打包下载」获取 ZIP，用 <b>7-Zip / WinRAR</b> 解压（不要用 Windows 自带解压）</p>
                    <p>② 右键文件 → 属性 → 勾选底部「<b>解除锁定</b>」→ 确定</p>
                </div>
            </div>`;
    }

    // ──── 导出 ────
    window.DownloadSafe = {
        isPyWebView: isPyWebView,
        buildMOTWTip: buildMOTWTip,
    };

    console.log('[DownloadSafe] 模块已加载, PyWebView:', isPyWebView() ? '是' : '否', '| Python下载API:', hasPyDownloadAPI() ? '是' : '否');
})();
