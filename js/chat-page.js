/**
 * OpenCPAi Chat 页面协调器
 * chat-page.js (精简版 v2.0)
 * ================================
 * 职责：协调各子模块初始化，提供向后兼容代理
 * 
 * 子模块：
 * - ChatState: 状态管理 (chat-state.js)
 * - ChatProgress: 进度UI (chat-progress.js)
 * - ChatPipeline: 审计流水线 (chat-pipeline.js)
 * - ChatResult: 结果展示 (chat-result.js)
 * ================================
 * 重构说明：从 800 行拆分为 5 个单一职责模块
 */

const ChatPage = {
    // ========== 配置 ==========
    get backendUrl() {
        return window.CONFIG?.backendUrl || '';
    },
    pollInterval: 2000,
    totalEstimateSeconds: 180,

    // ========== 状态代理 (向后兼容) ==========
    get state() {
        return window.ChatState?.state || this._fallbackState;
    },
    _fallbackState: {
        taskId: null,
        uploadedFiles: [],
        companyName: '',
        auditDate: '',
        reportType: '标准无保留意见',
        firmName: '',
        isProcessing: false,
        messages: [],
        userName: 'CPAier',
        startTime: null,
        timerInterval: null,
        lastStep: '',
    },

    // ========== 初始化 ==========
    init() {
        console.log('[ChatPage] Initializing coordinator v2.0...');

        // 初始化状态模块
        if (window.ChatState?.init) {
            window.ChatState.init();
        }

        // 加载用户设置 (向后兼容)
        this.loadUserSettings();

        // 初始化各子模块
        if (window.ChatAuth?.init) {
            window.ChatAuth.init();
        }
        if (window.ChatMessages?.init) {
            window.ChatMessages.init();
        }
        if (window.ChatInput?.init) {
            window.ChatInput.init();
        }
        if (window.ChatSidebar?.init) {
            window.ChatSidebar.init();
        }
        if (window.ChatConsolidation?.init) {
            window.ChatConsolidation.init();
        }

        console.log('[ChatPage] All modules initialized');
        console.log('🔧 Backend URL:', this.backendUrl);
    },

    // ========== 用户设置代理 ==========
    loadUserSettings() {
        if (window.ChatState?.loadUserSettings) {
            return window.ChatState.loadUserSettings();
        }
        // 向后兼容
        const key = window.CONFIG?.USER_SETTINGS_KEY || 'opencpai_user_settings';
        const defaults = window.CONFIG?.DEFAULT_USER_SETTINGS || {
            firmName: '',
            reportType: '标准无保留意见',
            defaultAuditDate: '',
            userName: '',
        };
        try {
            const saved = localStorage.getItem(key);
            if (saved) {
                return { ...defaults, ...JSON.parse(saved) };
            }
        } catch (e) {
            console.warn('读取用户设置失败:', e);
        }
        return defaults;
    },

    saveUserSettings(settings) {
        if (window.ChatState?.saveUserSettings) {
            return window.ChatState.saveUserSettings(settings);
        }
        // 向后兼容
        const key = window.CONFIG?.USER_SETTINGS_KEY || 'opencpai_user_settings';
        try {
            localStorage.setItem(key, JSON.stringify(settings));
        } catch (e) {
            console.warn('保存用户设置失败:', e);
        }
    },

    // ========== 审计流水线代理 ==========
    async startAuditPipeline() {
        if (window.ChatPipeline?.start) {
            return window.ChatPipeline.start();
        }
        console.warn('[ChatPage] ChatPipeline not loaded');
    },

    async startDemoMode() {
        if (window.ChatPipeline?.startDemo) {
            return window.ChatPipeline.startDemo();
        }
        console.warn('[ChatPage] ChatPipeline not loaded');
    },

    pollTaskStatus() {
        if (window.ChatPipeline?.poll) {
            return window.ChatPipeline.poll();
        }
    },

    // ========== 进度UI代理 ==========
    showProgressCard() {
        if (window.ChatProgress?.show) {
            return window.ChatProgress.show();
        }
    },

    hideProgressCard() {
        if (window.ChatProgress?.hide) {
            return window.ChatProgress.hide();
        }
    },

    addLogLine(message, type) {
        if (window.ChatProgress?.addLogLine) {
            return window.ChatProgress.addLogLine(message, type);
        }
    },

    startTimer() {
        if (window.ChatProgress?.startTimer) {
            return window.ChatProgress.startTimer();
        }
    },

    stopTimer() {
        if (window.ChatProgress?.stopTimer) {
            return window.ChatProgress.stopTimer();
        }
    },

    updateProgress(step, progress, logMessage) {
        if (window.ChatProgress?.updateProgress) {
            return window.ChatProgress.updateProgress(step, progress, logMessage);
        }
    },

    startLogsAnimation() {
        if (window.ChatProgress?.startLogsAnimation) {
            return window.ChatProgress.startLogsAnimation();
        }
    },

    stopLogsAnimation() {
        if (window.ChatProgress?.stopLogsAnimation) {
            return window.ChatProgress.stopLogsAnimation();
        }
    },

    simulateProgress() {
        if (window.ChatProgress?.simulateProgress) {
            return window.ChatProgress.simulateProgress();
        }
    },

    // ========== 结果展示代理 ==========
    showCompletedResult(data) {
        if (window.ChatResult?.showCompletedResult) {
            return window.ChatResult.showCompletedResult(data);
        }
    },

    showFileCardsUI(classifiedFiles, options) {
        if (window.ChatResult?.showFileCardsUI) {
            return window.ChatResult.showFileCardsUI(classifiedFiles, options);
        }
    },

    downloadAllFiles() {
        if (window.ChatResult?.downloadAllFiles) {
            return window.ChatResult.downloadAllFiles();
        }
    },

    confirmAndStart() {
        if (window.ChatResult?.confirmAndStart) {
            return window.ChatResult.confirmAndStart();
        }
    },

    preloadCompanyInfo() {
        if (window.ChatResult?.preloadCompanyInfo) {
            return window.ChatResult.preloadCompanyInfo();
        }
    }
};

// ========== 全局函数（向后兼容） ==========
window.confirmAndStart = () => ChatPage.confirmAndStart();
window.downloadAllFiles = () => ChatPage.downloadAllFiles();
window.resetChat = () => window.ChatInput?.resetChat?.();

// ========== 暴露到全局 ==========
if (typeof window !== 'undefined') {
    window.ChatPage = ChatPage;
}

// ========== 页面加载时初始化 ==========
document.addEventListener('DOMContentLoaded', () => {
    ChatPage.init();
});
