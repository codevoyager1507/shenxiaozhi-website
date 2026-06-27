/**
 * OpenCPAi 平台检测与统一 API 抽象层
 * platform.js
 * ================================
 * 检测运行环境（Web / Desktop）
 * 提供统一的 API 调用接口，自动选择 HTTP 或 PyBridge
 * ================================
 */

const Platform = {
    // ========== 环境检测 ==========

    /**
     * 是否桌面端（PyWebView）
     */
    isDesktop() {
        return !!(window.pywebview && window.pywebview.api);
    },

    /**
     * 是否 Web 端
     */
    isWeb() {
        return !this.isDesktop();
    },

    /**
     * 获取平台名称
     */
    getPlatform() {
        return this.isDesktop() ? 'desktop' : 'web';
    },

    // ========== 统一 API 调用 ==========

    /**
     * 调用后端 API（自动选择 HTTP 或 PyBridge）
     * @param {string} method - API 方法名
     * @param {object} params - 参数
     * @returns {Promise<any>}
     */
    async call(method, params = {}) {
        if (this.isDesktop()) {
            return await this._callPyBridge(method, params);
        } else {
            return await this._callHTTP(method, params);
        }
    },

    /**
     * PyBridge 调用（桌面端）
     */
    async _callPyBridge(method, params) {
        try {
            const api = window.pywebview.api;
            if (typeof api[method] === 'function') {
                return await api[method](params);
            } else {
                console.warn(`[Platform] PyBridge 方法不存在: ${method}`);
                return { success: false, error: `方法不存在: ${method}` };
            }
        } catch (error) {
            console.error(`[Platform] PyBridge 调用失败: ${method}`, error);
            return { success: false, error: error.message };
        }
    },

    /**
     * HTTP 调用（Web 端）
     */
    async _callHTTP(method, params) {
        try {
            const baseUrl = window.OpenCPAiConfig?.backendUrl || '';
            const response = await fetch(`${baseUrl}/api/${method}`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    ...this._getAuthHeaders()
                },
                body: JSON.stringify(params)
            });
            return await response.json();
        } catch (error) {
            console.error(`[Platform] HTTP 调用失败: ${method}`, error);
            return { success: false, error: error.message };
        }
    },

    /**
     * 获取认证头
     */
    _getAuthHeaders() {
        const token = localStorage.getItem(window.OpenCPAiConfig?.TOKEN_KEY || 'access_token');
        return token ? { 'Authorization': `Bearer ${token}` } : {};
    },

    // ========== 桌面端专属功能（工作区相关） ==========

    /**
     * 打开文件夹选择器（桌面端专属）
     * @returns {Promise<{path: string|null}>}
     */
    async openFolderDialog() {
        if (!this.isDesktop()) {
            console.warn('[Platform] openFolderDialog 仅桌面端可用');
            return { path: null, error: '仅桌面端可用' };
        }
        return await this._callPyBridge('open_folder', {});
    },

    /**
     * 列出文件夹内容（桌面端专属）
     * @param {string} path - 文件夹路径
     * @returns {Promise<Array>}
     */
    async listFiles(path) {
        if (!this.isDesktop()) {
            return { success: false, error: '仅桌面端可用', files: [] };
        }
        return await this._callPyBridge('list_files', { path });
    },

    /**
     * 获取工作区列表（桌面端专属）
     * @returns {Promise<Array>}
     */
    async getWorkspaces() {
        if (!this.isDesktop()) {
            // Web 端从 localStorage 读取
            const stored = localStorage.getItem('opencpai_workspaces');
            return stored ? JSON.parse(stored) : [];
        }
        return await this._callPyBridge('get_workspaces', {});
    },

    /**
     * 添加工作区（桌面端专属）
     * @param {string} path - 工作区路径
     * @returns {Promise<{success: boolean}>}
     */
    async addWorkspace(path) {
        if (!this.isDesktop()) {
            return { success: false, error: '仅桌面端可用' };
        }
        return await this._callPyBridge('add_workspace', { path });
    },

    /**
     * 移除工作区（桌面端专属）
     * @param {string} path - 工作区路径
     * @returns {Promise<{success: boolean}>}
     */
    async removeWorkspace(path) {
        if (!this.isDesktop()) {
            return { success: false, error: '仅桌面端可用' };
        }
        return await this._callPyBridge('remove_workspace', { path });
    },

    /**
     * 启动文件监控（桌面端专属）
     * @param {string} path - 监控路径
     * @returns {Promise<{success: boolean}>}
     */
    async watchFolder(path) {
        if (!this.isDesktop()) {
            return { success: false, error: '仅桌面端可用' };
        }
        return await this._callPyBridge('watch_folder', { path });
    },

    /**
     * 停止文件监控（桌面端专属）
     * @param {string} path - 监控路径
     * @returns {Promise<{success: boolean}>}
     */
    async unwatchFolder(path) {
        if (!this.isDesktop()) {
            return { success: false, error: '仅桌面端可用' };
        }
        return await this._callPyBridge('unwatch_folder', { path });
    },

    /**
     * 在系统文件管理器中打开路径（桌面端专属）
     * @param {string} path - 文件或文件夹路径
     */
    async openInExplorer(path) {
        if (!this.isDesktop()) {
            return { success: false, error: '仅桌面端可用' };
        }
        return await this._callPyBridge('open_in_explorer', { path });
    },

    /**
     * 获取桌面客户端版本（桌面端专属）
     * @returns {Promise<string>}
     */
    async getDesktopVersion() {
        if (!this.isDesktop()) {
            return null;
        }
        return await this._callPyBridge('get_version', {});
    },

    // ========== 通用功能（两端都支持） ==========

    /**
     * 上传文件
     * 桌面端：直接传文件路径
     * Web端：使用 FormData 上传
     */
    async uploadFile(file, options = {}) {
        if (this.isDesktop() && typeof file === 'string') {
            // 桌面端：传递本地文件路径
            return await this._callPyBridge('upload_local_file', {
                path: file,
                ...options
            });
        } else {
            // Web端：使用 FormData
            const formData = new FormData();
            formData.append('file', file);
            Object.keys(options).forEach(key => {
                formData.append(key, options[key]);
            });

            const baseUrl = window.OpenCPAiConfig?.backendUrl || '';
            const response = await fetch(`${baseUrl}/api/upload`, {
                method: 'POST',
                headers: this._getAuthHeaders(),
                body: formData
            });
            return await response.json();
        }
    },

    // ========== 初始化 ==========

    init() {
        console.log(`[Platform] 初始化完成，当前环境: ${this.getPlatform()}`);

        // 桌面端：等待 PyBridge 就绪
        if (this.isDesktop()) {
            console.log('[Platform] 桌面模式，PyBridge 已就绪');
            // 触发桌面端初始化事件
            window.dispatchEvent(new CustomEvent('platform:desktop-ready'));
        } else {
            console.log('[Platform] Web 模式');
            window.dispatchEvent(new CustomEvent('platform:web-ready'));
        }

        // 触发通用就绪事件
        window.dispatchEvent(new CustomEvent('platform:ready', {
            detail: { platform: this.getPlatform() }
        }));
    }
};

// 暴露到全局
window.Platform = Platform;

// 页面加载后初始化
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => Platform.init());
} else {
    Platform.init();
}
