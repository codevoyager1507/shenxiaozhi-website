/**
 * FilePreview - 文件预览模块
 * 
 * 功能:
 *   - 右侧面板预览工作区文件
 *   - 支持: 图片、PDF、Excel/CSV、纯文本
 *   - 可拖拽调整面板宽度
 *   - 键盘快捷键 (ESC 关闭)
 * 
 * 依赖:
 *   - Platform.js (检测桌面/Web环境)
 *   - config.js (API 地址)
 * 
 * @version 1.0.0
 * @date 2026-02-18
 */

window.FilePreview = (() => {
    'use strict';

    // ========== 状态 ==========
    let isOpen = false;
    let currentPath = null;
    let currentBlobUrl = null;  // 用于释放 blob URL 防内存泄漏
    const STORAGE_KEY = 'opencpai-preview-width';
    const DEFAULT_WIDTH = 480;
    const MIN_WIDTH = 320;
    const MAX_WIDTH = 900;

    // 文件类型 → 图标映射
    const TYPE_ICONS = {
        image: '🖼️',
        pdf: '📕',
        excel: '📊',
        text: '📝',
        unsupported: '📄',
    };

    // 文件扩展名 → 预览类型
    const EXT_MAP = {
        // 图片
        '.png': 'image', '.jpg': 'image', '.jpeg': 'image',
        '.gif': 'image', '.bmp': 'image', '.svg': 'image', '.webp': 'image',
        // PDF
        '.pdf': 'pdf',
        // Excel
        '.xlsx': 'excel', '.xls': 'excel', '.xlsm': 'excel',
        '.csv': 'excel', '.et': 'excel',
        // 文本
        '.txt': 'text', '.log': 'text', '.md': 'text',
        '.json': 'text', '.xml': 'text', '.yaml': 'text', '.yml': 'text',
        '.py': 'text', '.js': 'text', '.css': 'text', '.html': 'text',
        '.ini': 'text', '.cfg': 'text',
    };

    // ========== DOM 引用 ==========
    function getPanel() { return document.getElementById('file-preview-panel'); }
    function getContent() { return document.getElementById('preview-content'); }
    function getFilename() { return document.getElementById('preview-filename'); }
    function getFilesize() { return document.getElementById('preview-filesize'); }
    function getTypeIcon() { return document.getElementById('preview-type-icon'); }

    // ========== 核心方法 ==========

    /**
     * 打开文件预览
     * @param {string} filePath - 文件绝对路径
     * @param {string} [fileName] - 文件名 (可选，自动从路径提取)
     */
    async function open(filePath, fileName) {
        if (!filePath) return;

        // 提取文件名
        const name = fileName || filePath.split(/[/\\]/).pop();
        const ext = '.' + name.split('.').pop().toLowerCase();
        const previewType = EXT_MAP[ext] || 'unsupported';

        // 如果已打开同一文件，直接返回
        if (isOpen && currentPath === filePath) return;
        currentPath = filePath;

        // 显示面板
        _showPanel();

        // 更新头部信息
        _updateHeader(name, previewType);

        // 显示 loading
        _showLoading();

        // 根据类型加载内容
        try {
            switch (previewType) {
                case 'image':
                    await _loadImage(filePath);
                    break;
                case 'pdf':
                    await _loadPdf(filePath);
                    break;
                case 'excel':
                    await _loadExcel(filePath);
                    break;
                case 'text':
                    await _loadText(filePath);
                    break;
                default:
                    _showUnsupported(ext);
            }
        } catch (err) {
            _showError(err.message || '加载失败');
        }
    }

    /**
     * 关闭预览面板
     */
    function close() {
        const panel = getPanel();
        if (!panel) return;

        isOpen = false;
        currentPath = null;
        _releaseBlobUrl();

        panel.classList.add('hidden-panel');
        document.documentElement.style.setProperty('--preview-width', '0px');

        // 清空内容
        const content = getContent();
        if (content) {
            content.innerHTML = `
                <div id="preview-placeholder">
                    <svg fill="none" stroke="currentColor" viewBox="0 0 24 24" style="width:48px;height:48px;opacity:.3">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5"
                            d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"/>
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5"
                            d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"/>
                    </svg>
                    <span style="font-size:13px">点击文件即可预览</span>
                </div>`;
        }
    }

    /**
     * 切换预览面板
     */
    function toggle() {
        if (isOpen) {
            close();
        }
        // 没有打开的路径时不做任何事
    }

    /**
     * 是否正在显示
     */
    function isVisible() {
        return isOpen;
    }

    // ========== 内部方法 ==========

    function _showPanel() {
        const panel = getPanel();
        if (!panel) return;

        isOpen = true;
        panel.classList.remove('hidden-panel');

        // 恢复保存的宽度
        const saved = parseInt(localStorage.getItem(STORAGE_KEY));
        const width = (saved && saved >= MIN_WIDTH && saved <= MAX_WIDTH) ? saved : DEFAULT_WIDTH;
        document.documentElement.style.setProperty('--preview-width', width + 'px');
    }

    function _updateHeader(filename, type) {
        const nameEl = getFilename();
        const iconEl = getTypeIcon();
        if (nameEl) nameEl.textContent = filename;
        if (iconEl) iconEl.textContent = TYPE_ICONS[type] || TYPE_ICONS.unsupported;
    }

    function _showLoading() {
        const content = getContent();
        if (!content) return;
        _releaseBlobUrl();
        content.innerHTML = `
            <div class="preview-loading">
                <div class="spinner"></div>
                <span>加载中...</span>
            </div>`;
    }

    function _showError(message) {
        const content = getContent();
        if (!content) return;
        content.innerHTML = `
            <div class="preview-unsupported">
                <span style="font-size:36px">❌</span>
                <span style="color:#f87171">${_escapeHtml(message)}</span>
            </div>`;
    }

    function _showUnsupported(ext) {
        const content = getContent();
        if (!content) return;
        content.innerHTML = `
            <div class="preview-unsupported">
                <div class="file-ext">${_escapeHtml(ext)}</div>
                <span>不支持预览此文件类型</span>
                <span style="font-size:11px;color:#4b5563">双击文件可在资源管理器中打开</span>
            </div>`;
    }

    function _releaseBlobUrl() {
        if (currentBlobUrl) {
            URL.revokeObjectURL(currentBlobUrl);
            currentBlobUrl = null;
        }
    }

    function _getApiBase() {
        if (window.OpenCPAiConfig && window.OpenCPAiConfig.API_BASE) {
            return window.OpenCPAiConfig.API_BASE;
        }
        return '';
    }

    function _getAuthHeaders() {
        const headers = {};
        const token = localStorage.getItem('access_token');
        if (token) {
            headers['Authorization'] = `Bearer ${token}`;
        }
        return headers;
    }

    // ========== 加载方法 ==========

    async function _loadImage(filePath) {
        const content = getContent();
        if (!content) return;

        const url = `${_getApiBase()}/api/preview-local-file?path=${encodeURIComponent(filePath)}`;
        const resp = await fetch(url, { headers: _getAuthHeaders() });

        if (!resp.ok) throw new Error(window.utils.friendlyHttpError(resp.status));

        const blob = await resp.blob();
        _releaseBlobUrl();
        currentBlobUrl = URL.createObjectURL(blob);

        content.innerHTML = `<img src="${currentBlobUrl}" alt="预览" 
            style="max-width:100%;height:auto;display:block;margin:0 auto;padding:16px"
            ondragstart="return false" />`;

        // 更新文件大小
        _updateFileSize(blob.size);
    }

    async function _loadPdf(filePath) {
        const content = getContent();
        if (!content) return;

        const url = `${_getApiBase()}/api/preview-local-file?path=${encodeURIComponent(filePath)}`;
        const resp = await fetch(url, { headers: _getAuthHeaders() });

        if (!resp.ok) throw new Error(window.utils.friendlyHttpError(resp.status));

        const blob = await resp.blob();
        _releaseBlobUrl();
        currentBlobUrl = URL.createObjectURL(blob);

        // 使用 embed 标签展示 PDF (比 iframe 对 PDF 支持更好)
        content.innerHTML = `<embed src="${currentBlobUrl}" type="application/pdf" 
            style="width:100%;height:100%;border:none" />`;

        _updateFileSize(blob.size);
    }

    async function _loadExcel(filePath) {
        const content = getContent();
        if (!content) return;

        const url = `${_getApiBase()}/api/preview-local-file?path=${encodeURIComponent(filePath)}`;
        const resp = await fetch(url, { headers: _getAuthHeaders() });

        if (!resp.ok) throw new Error(window.utils.friendlyHttpError(resp.status));

        const html = await resp.text();

        // 使用 iframe srcdoc 方式加载 HTML
        content.innerHTML = `<iframe srcdoc="${_escapeAttr(html)}" 
            style="width:100%;height:100%;border:none;background:#1e1e2e"></iframe>`;

        // 从 Content-Length 获取文件大小 (如果有)
        const cl = resp.headers.get('content-length');
        if (cl) _updateFileSize(parseInt(cl));
    }

    async function _loadText(filePath) {
        const content = getContent();
        if (!content) return;

        const url = `${_getApiBase()}/api/preview-local-file?path=${encodeURIComponent(filePath)}`;
        const resp = await fetch(url, { headers: _getAuthHeaders() });

        if (!resp.ok) throw new Error(window.utils.friendlyHttpError(resp.status));

        const text = await resp.text();
        content.innerHTML = `<pre>${_escapeHtml(text)}</pre>`;

        _updateFileSize(new Blob([text]).size);
    }

    function _updateFileSize(bytes) {
        const el = getFilesize();
        if (!el) return;
        if (bytes < 1024) {
            el.textContent = bytes + ' B';
        } else if (bytes < 1048576) {
            el.textContent = (bytes / 1024).toFixed(1) + ' KB';
        } else {
            el.textContent = (bytes / 1048576).toFixed(1) + ' MB';
        }
    }

    // ========== 工具函数 ==========

    function _escapeHtml(str) {
        const div = document.createElement('div');
        div.textContent = str;
        return div.innerHTML;
    }

    function _escapeAttr(str) {
        return str.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    }

    // ========== 初始化 ==========

    function init() {
        // ESC 关闭
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && isOpen) {
                close();
            }
        });

        // 预览面板拖拽调整宽度
        _initResizeHandle();

        console.log('[FilePreview] ✅ 模块已初始化');
    }

    function _initResizeHandle() {
        const handle = document.getElementById('preview-resize-handle');
        if (!handle) return;

        let dragging = false, startX = 0, startW = 0;

        handle.addEventListener('mousedown', (e) => {
            e.preventDefault();
            dragging = true;
            startX = e.clientX;
            startW = parseInt(getComputedStyle(document.documentElement).getPropertyValue('--preview-width'));
            handle.classList.add('active');
            document.body.style.cursor = 'col-resize';
            document.body.style.userSelect = 'none';
        });

        document.addEventListener('mousemove', (e) => {
            if (!dragging) return;
            // 向左拖 = 变宽 (startX - clientX 为正值)
            const delta = startX - e.clientX;
            const w = Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, startW + delta));
            document.documentElement.style.setProperty('--preview-width', w + 'px');
        });

        document.addEventListener('mouseup', () => {
            if (!dragging) return;
            dragging = false;
            handle.classList.remove('active');
            document.body.style.cursor = '';
            document.body.style.userSelect = '';
            const w = parseInt(getComputedStyle(document.documentElement).getPropertyValue('--preview-width'));
            localStorage.setItem(STORAGE_KEY, w);
        });

        // 双击恢复默认宽度
        handle.addEventListener('dblclick', () => {
            document.documentElement.style.setProperty('--preview-width', DEFAULT_WIDTH + 'px');
            localStorage.setItem(STORAGE_KEY, DEFAULT_WIDTH);
        });
    }

    // 页面加载后初始化
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }

    // ========== 导出 ==========
    return {
        open,
        close,
        toggle,
        isVisible,
    };
})();
