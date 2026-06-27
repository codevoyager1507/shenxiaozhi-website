/**
 * OpenCPAi 主题管理器 v1.0
 * =========================
 * 
 * 功能：
 * 1. 主题切换（dark/light）
 * 2. 自动保存到 localStorage
 * 3. 跟随系统偏好（可选）
 * 
 * 使用方法：
 * <script src="/js/theme-manager.js"></script>
 * 
 * API：
 * - ThemeManager.get()        获取当前主题
 * - ThemeManager.set(theme)   设置主题
 * - ThemeManager.toggle()     在深色/浅色间切换
 * - ThemeManager.useSystem()  跟随系统
 */

(function () {
    'use strict';

    const STORAGE_KEY = 'opencpai-theme';
    const VALID_THEMES = ['dark', 'light'];
    const DEFAULT_THEME = 'light';

    // 强制清除旧主题缓存，使用浅色主题
    localStorage.setItem('opencpai-theme', 'light');

    const ThemeManager = {
        /**
         * 获取当前主题
         * @returns {string} 'dark' | 'light'
         */
        get() {
            return document.documentElement.getAttribute('data-theme') || DEFAULT_THEME;
        },

        /**
         * 设置主题
         * @param {string} theme - 'dark' | 'light' | 'system'
         */
        set(theme) {
            if (theme === 'system') {
                this.useSystem();
                return;
            }

            if (!VALID_THEMES.includes(theme)) {
                console.warn(`[ThemeManager] Invalid theme: ${theme}. Using default.`);
                theme = DEFAULT_THEME;
            }

            document.documentElement.setAttribute('data-theme', theme);
            localStorage.setItem(STORAGE_KEY, theme);

            // 触发自定义事件
            window.dispatchEvent(new CustomEvent('themechange', {
                detail: { theme }
            }));
        },

        /**
         * 在深色和浅色之间切换
         */
        toggle() {
            const current = this.get();
            const next = current === 'dark' ? 'light' : 'dark';
            this.set(next);
        },

        /**
         * 跟随系统主题偏好
         */
        useSystem() {
            const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
            const theme = prefersDark ? 'dark' : 'light';
            document.documentElement.setAttribute('data-theme', theme);
            localStorage.setItem(STORAGE_KEY, 'system');
        },

        /**
         * 初始化
         * @param {string} defaultTheme - 默认主题
         */
        init(defaultTheme = DEFAULT_THEME) {
            // 从 localStorage 读取用户保存的主题偏好
            const saved = localStorage.getItem(STORAGE_KEY);
            if (saved === 'system') {
                this.useSystem();
            } else if (saved && VALID_THEMES.includes(saved)) {
                this.set(saved);
            } else {
                // 无缓存时使用默认深色主题（浅色主题需要先修复 theme.css 对比度）
                this.set(defaultTheme);
            }
        },

        /**
         * 获取主题显示名称
         * @param {string} theme 
         * @returns {string}
         */
        getDisplayName(theme) {
            const names = {
                'dark': '深色模式',
                'light': '浅色模式',
                'system': '跟随系统'
            };
            return names[theme] || theme;
        },

        /**
         * 获取主题图标（用于 UI）
         * @param {string} theme 
         * @returns {string} Lucide icon name
         */
        getIcon(theme) {
            const icons = {
                'dark': 'moon',
                'light': 'sun',
                'system': 'monitor'
            };
            return icons[theme] || 'sun';
        }
    };

    // 页面加载时自动初始化
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', () => ThemeManager.init());
    } else {
        ThemeManager.init();
    }

    // 暴露到全局
    window.ThemeManager = ThemeManager;

})();
