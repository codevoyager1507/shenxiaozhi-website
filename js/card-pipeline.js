/**
 * card-pipeline.js — 统一卡片流水线核心框架 v1.0
 * ==============================================
 * 解决问题：15+ 业务模块重复实现上传→确认→进度→结果四阶段卡片
 * 新增功能 = 写一个配置对象 + 0~1 个自定义钩子
 *
 * 加载顺序：必须在 chat-ui.js 之后、业务模块之前加载
 * 版本: 1.0  日期: 2026-03-28
 */

'use strict';

const CardPipeline = {

    // ──────── 注册表 ────────
    _flows: {},       // flowId → FlowConfig
    _instances: {},   // instanceId → { flowId, phase, cardId, state, ... }
    _activeId: null,  // 当前活跃实例 ID

    // ──────── 注册流程 ────────
    /**
     * 注册一个业务流程配置
     * @param {FlowConfig} config
     */
    register(config) {
        if (!config.id) throw new Error('[CardPipeline] register: 缺少 id');
        if (!config.phases || !config.phases.length) throw new Error('[CardPipeline] register: 缺少 phases');
        this._flows[config.id] = config;
        console.log(`[CardPipeline] 已注册: ${config.id} (${config.title})`);
    },

    /** 获取配置 */
    getConfig(flowId) {
        return this._flows[flowId] || null;
    },

    /** 列出所有已注册流程 (供 TaskChooserCard 等使用) */
    listFlows() {
        return Object.values(this._flows).map(f => ({
            id: f.id, title: f.title, icon: f.icon, color: f.color
        }));
    },

    // ──────── 启动流程 ────────
    /**
     * 启动一个流程实例
     * @param {string} flowId - 已注册的流程 ID
     * @param {Object} [opts] - { files, taskId, extraData, ... }
     * @returns {string} instanceId
     */
    start(flowId, opts) {
        const config = this._flows[flowId];
        if (!config) {
            console.error(`[CardPipeline] 未注册的流程: ${flowId}`);
            return null;
        }

        const instanceId = flowId + '-' + Date.now();
        const instance = {
            id: instanceId,
            flowId: flowId,
            config: config,
            phaseIndex: 0,
            phase: config.phases[0],
            state: {},        // 各阶段共享状态
            opts: opts || {},
        };

        // 预设状态
        instance.state.pendingFiles = [];
        instance.state.uploadedPaths = [];
        instance.state.taskId = opts?.taskId || null;
        instance.state.backendUrl = window.ChatInput?.backendUrl || '';

        this._instances[instanceId] = instance;
        this._activeId = instanceId;

        console.log(`[CardPipeline] 启动: ${flowId} → 阶段: ${instance.phase}`);

        // 切换到聊天模式
        this._ensureChatMode(config);

        // 渲染第一个阶段
        this._renderPhase(instanceId);

        return instanceId;
    },

    // ──────── 阶段推进 ────────
    /**
     * 推进到下一阶段
     */
    advance(instanceId) {
        const inst = this._instances[instanceId];
        if (!inst) return;

        inst.phaseIndex++;
        if (inst.phaseIndex >= inst.config.phases.length) {
            console.log(`[CardPipeline] ${inst.flowId} 所有阶段完成`);
            this._activeId = null;
            return;
        }

        inst.phase = inst.config.phases[inst.phaseIndex];
        console.log(`[CardPipeline] ${inst.flowId} 推进到: ${inst.phase}`);
        this._renderPhase(instanceId);
    },

    /** 获取活跃实例 */
    getActive() {
        return this._activeId ? this._instances[this._activeId] : null;
    },

    /** 获取实例 */
    getInstance(instanceId) {
        return this._instances[instanceId] || null;
    },

    // ──────── 内部：阶段渲染分发 ────────
    _renderPhase(instanceId) {
        const inst = this._instances[instanceId];
        if (!inst) return;

        const phase = inst.phase;
        const renderer = window.CardPhases;
        if (!renderer) {
            console.error('[CardPipeline] CardPhases 未加载');
            return;
        }

        switch (phase) {
            case 'upload':
                renderer.renderUpload(inst);
                break;
            case 'confirm':
                renderer.renderConfirm(inst);
                break;
            case 'progress':
                renderer.renderProgress(inst);
                break;
            case 'result':
                renderer.renderResult(inst);
                break;
            default:
                // 自定义阶段 — 检查配置中的 customPhases
                if (inst.config.customPhases && inst.config.customPhases[phase]) {
                    inst.config.customPhases[phase](inst);
                } else {
                    console.warn(`[CardPipeline] 未知阶段: ${phase}`);
                }
        }
    },

    // ──────── 内部：切换到聊天模式 ────────
    _ensureChatMode(config) {
        const chatInput = window.ChatInput;
        const welcomeScreen = document.getElementById('welcome-screen');
        const isWelcomeVisible = welcomeScreen && !welcomeScreen.classList.contains('hidden');

        chatInput?.showChatMode?.();
        welcomeScreen?.classList.add('hidden');
        document.getElementById('messages-container')?.classList.remove('hidden');

        if (isWelcomeVisible) {
            window.ChatMessages?.addMessage?.(`${config.icon} ${config.title}`, 'user');
        }
    },

    // ──────── 工具函数 ────────
    _esc(str) {
        const d = document.createElement('div');
        d.textContent = str;
        return d.innerHTML;
    },
};

window.CardPipeline = CardPipeline;
