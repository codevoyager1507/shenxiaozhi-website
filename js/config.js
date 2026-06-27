/**
 * OpenCPAi 前端配置
 * ================================
 * 🔧 所有开关和配置都在这里修改
 * ================================
 */

// 智能检测环境
const isLocalDev = window.location.hostname === 'localhost' ||
    window.location.hostname === '127.0.0.1';

// 🌐 检测是否是局域网访问（192.168.x.x 或 10.x.x.x 或 172.16-31.x.x）
const isLanAccess = /^(192\.168\.|10\.|172\.(1[6-9]|2[0-9]|3[01])\.)/.test(window.location.hostname);

// 🖥️ 检测是否是 Windows 主机名访问（无点的短主机名，如 opencpai、my-pc）
const isLanHostname = !window.location.hostname.includes('.') &&
    window.location.hostname !== 'localhost';

// 🔗 检测是否是 openctai.com 域名（API走Vercel反向代理，同源）
const isOpenCTAi = window.location.hostname.endsWith('openctai.com');

// 🎯 动态计算后端URL
// 本地/局域网：相对路径（同源）
// opencpai.com 子域名：通过 CF Tunnel 由 FastAPI 直接服务，使用相对路径（同源）
const isOpencpaiCom = window.location.hostname.endsWith('opencpai.com');
function getBackendUrl() {
    if (isLocalDev) {
        return `http://127.0.0.1:${window.location.port}`;
    } else if (isLanAccess || isLanHostname) {
        return `http://${window.location.hostname}:${window.location.port}`;
    } else if (isOpencpaiCom || isOpenCTAi) {
        // CF Tunnel 同源：前端与 API 均由同一 FastAPI 实例提供
        return '';
    } else {
        return 'https://api.opencpai.com';
    }
}

const OpenCPAiConfig = {
    // MiMo AI API
    MIMO_API: {
        endpoint: 'https://token-plan-cn.xiaomimimo.com/v1',
        key: 'tp-cwrqbol5wha8oghj2e5ukjkshp0w8itmqrhgh57u02q6y516',
        model: 'mimo-v2-pro',
    },
    // ========== 🧪 开发中功能（仅本地可见，生产隐藏）==========
    // 本地 (localhost/127.0.0.1) 显示，T4生产自动隐藏
    isLocalDev: isLocalDev,
    DEV_ONLY_FEATURES: new Set([]),

    // ========== 💰 定价页面配置 ==========
    // 设为 true 显示定价页面，false 隐藏（暂时关闭定价功能）
    SHOW_PRICING: true,

    // ========== � 邀请制注册 ==========
    // 设为 true 强制要求邀请码才能注册，false 邀请码可选
    INVITE_ONLY: true,

    // ========== �🔐 密码验证配置 ==========
    // 设为 true 开启密码验证，false 关闭
    SHOW_PASSWORD_GATE: false,

    // Session存储key
    ACCESS_KEY: 'opencpai_access_verified',

    // ========== 🌐 API 配置 ==========
    API_BASE: '',  // 留空表示同源，可改为 'http://192.168.1.38:8100'

    // ⭐ 智能检测：本地/局域网/公网自动切换
    backendUrl: '',  // Using MiMo API directly

    // 轮询间隔
    pollInterval: 2000,

    // ========== 🔑 存储 Key ==========
    AUTH_KEY: 'opencpai_auth',
    TOKEN_KEY: 'access_token',
    SMS_CODE_KEY: 'sms_code_id',
    USER_SETTINGS_KEY: 'opencpai_user_settings',

    // ========== ⏱️ 轮询配置 ==========
    POLL_INTERVAL: 1000,        // 状态轮询间隔(ms)
    BATCH_POLL_INTERVAL: 2000,  // 批量模式轮询间隔(ms)

    // ========== 📁 文件配置 ==========
    MAX_FILE_SIZE: 100 * 1024 * 1024,  // 最大文件大小 100MB
    ALLOWED_EXTENSIONS: ['.xls', '.xlsx', '.pdf', '.zip', '.rar', '.7z', '.csv'],

    // 文件类型配置（用于附件上传）
    fileTypes: {
        balance: { icon: '📊', name: '科目余额表', accept: '.xlsx,.xls' },
        journal: { icon: '📒', name: '序时账', accept: '.xlsx,.xls' },
        statement: { icon: '📑', name: '财务报表', accept: '.xlsx,.xls,.pdf' },
        report: { icon: '📋', name: '上年审计报告', accept: '.xlsx,.xls,.pdf' },
        any: { icon: '📎', name: '其他文件', accept: '.xlsx,.xls,.csv,.pdf,.zip,.rar' }
    },

    // ========== 🎨 UI 配置 ==========
    PROGRESS_SIMULATION_SPEED: 100,  // 模拟进度更新间隔(ms)
    LOG_MAX_LINES: 100,              // 日志最大行数
    TOAST_DURATION: 3000,            // Toast 显示时长(ms)

    // ========== 👤 默认用户设置 ==========
    DEFAULT_USER_SETTINGS: {
        firmName: '',
        reportType: '标准无保留意见',
        defaultAuditDate: '',
        userName: '',
        firms: [],  // ⭐ 多事务所列表
    },

    // ========== 🔧 调试配置 ==========
    DEBUG: false,  // 开启调试日志
    isLocalDev: isLocalDev,
};

// 导出配置（兼容模块和全局）
if (typeof window !== 'undefined') {
    window.OpenCPAiConfig = OpenCPAiConfig;
    window.CONFIG = OpenCPAiConfig;  // 兼容 chat/index.html 中的 CONFIG 引用
}

// 启动时打印配置信息
console.log('🔧 Backend URL:', OpenCPAiConfig.backendUrl, isLocalDev ? '(本地模式)' : '(远程模式)');
