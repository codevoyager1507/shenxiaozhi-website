/**
 * OpenCPAi UI 工具模块
 * ui.js
 * ================================
 * 处理UI交互、Toast提示、日志显示等
 * ================================
 */

const UI = {
    // 元素引用缓存
    elements: {},

    /**
     * 初始化UI模块
     */
    init() {
        this.cacheElements();
    },

    /**
     * 缓存常用DOM元素
     */
    cacheElements() {
        const ids = [
            'uploadZone', 'uploadText', 'fileInput', 'fileList',
            'progressSection', 'progressBar', 'statusText', 'progressText',
            'resultSection', 'errorSection', 'errorMessage',
            'timerDisplay', 'logContent', 'totalTime'
        ];
        ids.forEach(id => {
            this.elements[id] = document.getElementById(id);
        });
    },

    /**
     * 显示Toast提示
     */
    showToast(message, type = 'info', duration = 3000) {
        // 移除已有的toast
        const existingToast = document.querySelector('.toast-notification');
        if (existingToast) existingToast.remove();

        const colors = {
            success: 'from-green-500 to-emerald-600',
            error: 'from-red-500 to-rose-600',
            warning: 'from-yellow-500 to-orange-600',
            info: 'from-blue-500 to-indigo-600'
        };

        const icons = {
            success: '<svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7"></path></svg>',
            error: '<svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"></path></svg>',
            warning: '<svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"></path></svg>',
            info: '<svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>'
        };

        const toast = document.createElement('div');
        toast.className = `toast-notification fixed top-4 right-4 z-50 flex items-center gap-3 px-4 py-3 rounded-xl shadow-lg bg-gradient-to-r ${colors[type] || colors.info} text-white transform translate-x-full opacity-0 transition-all duration-300`;
        toast.innerHTML = `
            <span class="flex-shrink-0">${icons[type] || icons.info}</span>
            <span class="font-medium">${message}</span>
        `;

        document.body.appendChild(toast);

        // 动画入场
        requestAnimationFrame(() => {
            toast.classList.remove('translate-x-full', 'opacity-0');
        });

        // 自动消失
        setTimeout(() => {
            toast.classList.add('translate-x-full', 'opacity-0');
            setTimeout(() => toast.remove(), 300);
        }, duration);
    },

    /**
     * 添加日志
     */
    addLog(message, color = 'text-green-400') {
        const logContent = this.elements.logContent || document.getElementById('logContent');
        if (!logContent) return;

        const logLine = document.createElement('div');
        logLine.className = 'log-line flex items-start gap-2';
        logLine.innerHTML = `<span class="text-blue-400 flex-shrink-0">➜</span><span class="${color}">${message}</span>`;
        logContent.appendChild(logLine);

        // 滚动到底部
        requestAnimationFrame(() => {
            logContent.scrollTop = logContent.scrollHeight;
        });
    },

    /**
     * 清空日志
     */
    clearLogs() {
        const logContent = this.elements.logContent || document.getElementById('logContent');
        if (logContent) {
            logContent.innerHTML = '<div class="log-line flex items-start gap-2"><span class="text-blue-400">➜</span><span class="text-gray-400">等待开始...</span></div>';
        }
    },

    /**
     * 更新进度条
     */
    updateProgress(percent, statusText = '') {
        const progressBar = this.elements.progressBar || document.getElementById('progressBar');
        const progressText = this.elements.progressText || document.getElementById('progressText');
        const statusEl = this.elements.statusText || document.getElementById('statusText');

        if (progressBar) progressBar.style.width = percent + '%';
        if (progressText) progressText.textContent = percent + '%';
        if (statusEl && statusText) statusEl.textContent = statusText;
    },

    /**
     * 更新步骤状态
     */
    updateStep(stepName, status) {
        const step = document.querySelector(`[data-step="${stepName}"]`);
        if (!step) return;

        const circle = step.querySelector('div');
        const text = step.querySelector('span');

        if (status === 'active') {
            circle.className = 'w-6 h-6 rounded-full bg-blue-600 flex items-center justify-center animate-pulse';
            circle.innerHTML = '<span class="text-xs text-white">●</span>';
            text.className = 'text-blue-600 font-medium';
        } else if (status === 'completed') {
            circle.className = 'w-6 h-6 rounded-full bg-green-600 flex items-center justify-center';
            circle.innerHTML = '<svg class="w-4 h-4 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7"></path></svg>';
            text.className = 'text-green-600';
        }
    },

    /**
     * 显示/隐藏区域
     */
    showSection(sectionId) {
        const section = document.getElementById(sectionId);
        if (section) section.classList.remove('hidden');
    },

    hideSection(sectionId) {
        const section = document.getElementById(sectionId);
        if (section) section.classList.add('hidden');
    },

    /**
     * 显示错误
     */
    showError(message) {
        const errorSection = this.elements.errorSection || document.getElementById('errorSection');
        const errorMessage = this.elements.errorMessage || document.getElementById('errorMessage');

        if (errorSection && errorMessage) {
            errorMessage.textContent = message;
            errorSection.classList.remove('hidden');
        }

        this.showToast('❌ ' + message, 'error');
    },

    /**
     * 格式化文件大小
     */
    formatFileSize(bytes) {
        if (bytes < 1024) return bytes + ' B';
        if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
        return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
    },

    /**
     * 格式化时间（支持毫秒）
     */
    formatTime(milliseconds) {
        const totalSeconds = Math.floor(milliseconds / 1000);
        const mins = Math.floor(totalSeconds / 60);
        const secs = totalSeconds % 60;
        const ms = Math.floor((milliseconds % 1000) / 10);
        return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}.${ms.toString().padStart(2, '0')}`;
    },

    /**
     * 反馈浮窗切换
     */
    toggleFeedback() {
        const card = document.getElementById('feedbackCard');
        if (card) card.classList.toggle('hidden');
    },

    showFeedback() {
        document.getElementById('feedbackCard')?.classList.remove('hidden');
    },

    // ========== Modal 弹窗管理 ==========

    /**
     * 显示弹窗
     * @param {string} modalId - 弹窗元素ID
     */
    showModal(modalId) {
        const modal = document.getElementById(modalId);
        if (modal) {
            modal.classList.remove('hidden');
            document.body.style.overflow = 'hidden';
        }
    },

    /**
     * 隐藏弹窗
     * @param {string} modalId - 弹窗元素ID
     */
    hideModal(modalId) {
        const modal = document.getElementById(modalId);
        if (modal) {
            modal.classList.add('hidden');
            document.body.style.overflow = '';
        }
    },

    /**
     * 切换弹窗
     * @param {string} modalId - 弹窗元素ID
     */
    toggleModal(modalId) {
        const modal = document.getElementById(modalId);
        if (modal) {
            if (modal.classList.contains('hidden')) {
                this.showModal(modalId);
            } else {
                this.hideModal(modalId);
            }
        }
    },

    // ========== Dropdown 下拉菜单管理 ==========

    /**
     * 显示下拉菜单
     * @param {string} dropdownId - 下拉菜单元素ID
     */
    showDropdown(dropdownId) {
        const dropdown = document.getElementById(dropdownId);
        if (dropdown) {
            dropdown.classList.remove('hidden');
        }
    },

    /**
     * 隐藏下拉菜单
     * @param {string} dropdownId - 下拉菜单元素ID
     */
    hideDropdown(dropdownId) {
        const dropdown = document.getElementById(dropdownId);
        if (dropdown) {
            dropdown.classList.add('hidden');
        }
    },

    /**
     * 切换下拉菜单
     * @param {string} dropdownId - 下拉菜单元素ID
     */
    toggleDropdown(dropdownId) {
        const dropdown = document.getElementById(dropdownId);
        if (dropdown) {
            dropdown.classList.toggle('hidden');
        }
    },

    /**
     * 隐藏所有下拉菜单
     * @param {Array<string>} excludeIds - 排除的ID列表
     */
    hideAllDropdowns(excludeIds = []) {
        const dropdowns = document.querySelectorAll('[id$="-dropdown"], [id$="-menu"]');
        dropdowns.forEach(dropdown => {
            if (!excludeIds.includes(dropdown.id)) {
                dropdown.classList.add('hidden');
            }
        });
    },

    // ========== 认证错误提示 ==========

    /**
     * 显示认证错误（在弹窗内）
     * @param {string} message - 错误信息
     */
    showAuthError(message) {
        const errorDiv = document.getElementById('auth-error');
        if (errorDiv) {
            errorDiv.textContent = message;
            errorDiv.classList.remove('hidden');
            // 3秒后自动隐藏
            setTimeout(() => {
                errorDiv.classList.add('hidden');
            }, 3000);
        }
    },

    /**
     * 隐藏认证错误
     */
    hideAuthError() {
        const errorDiv = document.getElementById('auth-error');
        if (errorDiv) {
            errorDiv.classList.add('hidden');
        }
    }
};

// 全局函数（向后兼容）
function showToast(message, type, duration) { UI.showToast(message, type, duration); }
function addLog(message, color) { UI.addLog(message, color); }
function updateStep(stepName, status) { UI.updateStep(stepName, status); }
function formatFileSize(bytes) { return UI.formatFileSize(bytes); }
function formatTime(ms) { return UI.formatTime(ms); }
function toggleFeedback() { UI.toggleFeedback(); }
function showFeedback() { UI.showFeedback(); }
function showError(message) { UI.showError(message); }
function showAuthError(message) { UI.showAuthError(message); }

// 暴露到全局
if (typeof window !== 'undefined') {
    window.UI = UI;
}
