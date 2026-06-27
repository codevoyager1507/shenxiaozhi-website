/**
 * OpenCPAi Chat 状态管理模块
 * chat-state.js
 * ================================
 * 职责：全局状态管理 + 用户设置存取
 * ================================
 */

const ChatState = {
    // ========== 全局状态 ==========
    state: {
        taskId: null,
        uploadedFiles: [],
        companyName: '',
        auditDate: '',
        reportType: '标准无保留意见',
        firmName: '',
        taxFirmName: '',
        isProcessing: false,
        messages: [],
        userName: 'CPAier',
        startTime: null,
        timerInterval: null,
        lastStep: '',
        serviceMode: 'consult',  // 服务模式: consult | preaudit | audit | tax | rd | hitech | consolidation (默认咨询)
        consolidationId: null,   // 合并审计任务ID
        consolidationStatus: null, // 合并审计状态
    },

    // ========== 状态访问器 ==========
    get(key) {
        return this.state[key];
    },

    set(key, value) {
        this.state[key] = value;
    },

    reset() {
        this.state.taskId = null;
        this.state.sessionId = null;     // ⭐ 关键：清除 sessionId，确保新对话不复用旧会话
        this.state.pipelineType = null;
        this.state.uploadedFiles = [];
        this.state.companyName = '';
        this.state.taxFirmName = '';
        this.state.isProcessing = false;
        this.state.messages = [];
        this.state.startTime = null;
        this.state.lastStep = '';
        this.state.consolidationId = null;
        this.state.consolidationStatus = null;
    },

    // ========== 用户设置 ==========
    loadUserSettings() {
        const key = window.CONFIG?.USER_SETTINGS_KEY || 'opencpai_user_settings';
        const defaults = window.CONFIG?.DEFAULT_USER_SETTINGS || {
            firmName: '',
            taxFirmName: '',
            reportType: '标准无保留意见',
            defaultAuditDate: '',
            userName: '',
        };

        try {
            const saved = localStorage.getItem(key);
            if (saved) {
                const settings = { ...defaults, ...JSON.parse(saved) };
                this.state.userName = settings.userName;
                this.state.firmName = settings.firmName;
                this.state.taxFirmName = settings.taxFirmName || '';
                this.state.reportType = settings.reportType;
                this.state.auditDate = settings.defaultAuditDate;
                return settings;
            }
        } catch (e) {
            console.warn('读取用户设置失败:', e);
        }
        return defaults;
    },

    saveUserSettings(settings) {
        const key = window.CONFIG?.USER_SETTINGS_KEY || 'opencpai_user_settings';
        try {
            localStorage.setItem(key, JSON.stringify(settings));
        } catch (e) {
            console.warn('保存用户设置失败:', e);
        }
    },

    // ========== 初始化 ==========
    init() {
        console.log('[ChatState] Initializing...');
        this.loadUserSettings();
        // 登录用户从后端同步审计配置（事务所列表等）到 localStorage
        this._syncAuditConfigFromBackend();
    },

    /**
     * 从后端拉取审计配置（事务所、报告类型等）同步到 localStorage
     * Settings 页面有 syncFromBackend，但 Chat 页面之前缺失此逻辑，
     * 导致用户在设置页保存的事务所无法在任务卡片中自动显示。
     */
    async _syncAuditConfigFromBackend() {
        try {
            const token = localStorage.getItem('access_token');
            if (!token) return; // 未登录跳过

            const backendUrl = window.CONFIG?.backendUrl || '';
            const resp = await window.utils?.fetchWithAuth
                ? await window.utils.fetchWithAuth(`${backendUrl}/api/audit-config`)
                : await fetch(`${backendUrl}/api/audit-config`, {
                    headers: { 'Authorization': `Bearer ${token}` },
                });

            if (!resp.ok) return;

            const data = await resp.json();
            const key = window.CONFIG?.USER_SETTINGS_KEY || 'opencpai_user_settings';
            let local = {};
            try {
                const saved = localStorage.getItem(key);
                if (saved) local = JSON.parse(saved);
            } catch (e) { }

            let changed = false;

            // 同步会计师事务所
            if (data.firms?.length > 0) {
                local.firms = data.firms;
                local.firmName = data.firm_name || data.firms.find(f => f.is_default)?.name || data.firms[0]?.name || local.firmName;
                changed = true;
            }
            // 同步税务师事务所
            if (data.tax_firms?.length > 0) {
                local.taxFirms = data.tax_firms;
                local.taxFirmName = data.tax_firm_name || data.tax_firms.find(f => f.is_default)?.name || data.tax_firms[0]?.name || local.taxFirmName;
                changed = true;
            }
            // 同步默认参数
            if (data.default_report_type) {
                local.reportType = data.default_report_type;
                changed = true;
            }
            if (data.default_audit_date) {
                local.defaultAuditDate = data.default_audit_date;
                changed = true;
            }

            if (changed) {
                localStorage.setItem(key, JSON.stringify(local));
                this.loadUserSettings(); // 重新加载到 state
                console.log('[ChatState] ✅ 审计配置已从后端同步', {
                    firms: local.firms?.length || 0,
                    taxFirms: local.taxFirms?.length || 0,
                });
            }
        } catch (e) {
            console.warn('[ChatState] 审计配置同步失败（将使用本地缓存）:', e.message);
        }
    }
};

// ========== 暴露到全局 ==========
if (typeof window !== 'undefined') {
    window.ChatState = ChatState;
}
