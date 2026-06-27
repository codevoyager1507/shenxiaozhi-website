/**
 * history-card-registry.js — 历史记录卡片恢复统一注册表 v1.0
 * ==============================================================
 * 解决问题：restoreSession() 中 12+ 个 if-else 恢复分支、
 *           _renderResultCard() 中 10+ 个类型分发、
 *           getTypeLabel/getTypeBadgeColor/CATEGORY_FILTERS 等 7 处散布映射表
 *
 * 新增模块 = register() 一次，不改 chat-sidebar.js
 *
 * 加载顺序：chat-ui.js 之后, chat-sidebar.js 之前
 * 版本: 1.0  日期: 2026-03-28
 */

'use strict';

const HistoryCardRegistry = {

    /** @type {Object<string, RegistryEntry>} taskType → entry */
    _entries: {},

    /** @type {Object<string, string>} alias → canonical taskType */
    _aliases: {},

    /**
     * 注册一个业务类型的历史记录元信息
     *
     * @param {Object} entry
     * @param {string}   entry.taskType     - 主 taskType 标识 (如 'balance_clean')
     * @param {string}   entry.label        - 侧边栏标签文字 (如 '清洗')
     * @param {string}   entry.badgeColor   - Tailwind 颜色类 (如 'bg-emerald-500/20 text-emerald-400')
     * @param {string}   entry.category     - 侧边栏分类归属 (如 'clean')
     * @param {string}   [entry.sessionType]  - 保存时的 session_type
     * @param {string}   [entry.serviceMode]  - 恢复时设置的前端 serviceMode
     * @param {string[]} [entry.aliases]      - 同义 taskType 列表 (历史兼容)
     * @param {boolean}  [entry.chatOnly]     - 此分类仅搜索 chat session (无 task)
     * @param {Array<{metaType:string, restore:Function, delay?:number}>} [entry.cards]
     *        消息 metadata.type → 恢复函数的映射
     * @param {Function} [entry.resultRenderer]  - 任务型结果卡渲染函数 (data) => void
     */
    register(entry) {
        if (!entry.taskType) throw new Error('[HistoryCardRegistry] register: 缺少 taskType');
        this._entries[entry.taskType] = entry;

        // 注册别名
        if (entry.aliases) {
            for (const alias of entry.aliases) {
                this._aliases[alias] = entry.taskType;
                // 别名也写一份 entry 引用，方便直接 lookup
                this._entries[alias] = entry;
            }
        }

        // 自身也算别名
        this._aliases[entry.taskType] = entry.taskType;
    },

    /** 解析 taskType (支持别名) */
    _resolve(taskType) {
        const t = (taskType || '').toLowerCase();
        return this._entries[t] || this._entries[this._aliases[t]] || null;
    },

    // ────────────────────────────────────────────────
    //  查询 API — 替代散布在 sidebar 中的映射表
    // ────────────────────────────────────────────────

    /** taskType → 中文标签 */
    getLabel(taskType) {
        const e = this._resolve(taskType);
        return e?.label || null;
    },

    /** taskType → Tailwind badge 颜色类 */
    getBadgeColor(taskType) {
        const e = this._resolve(taskType);
        return e?.badgeColor || null;
    },

    /** category tab → 属于该分类的 taskType 列表 */
    getCategoryTypes(category) {
        const types = [];
        const seen = new Set();
        for (const [key, entry] of Object.entries(this._entries)) {
            if (entry.category === category && !seen.has(entry.taskType)) {
                seen.add(entry.taskType);
                types.push(entry.taskType);
                // 也加入别名
                if (entry.aliases) types.push(...entry.aliases);
            }
        }
        return types;
    },

    /** category tab → { taskTypes, chatOnly } */
    getCategoryFilter(category) {
        const types = this.getCategoryTypes(category);
        // 仅当该分类下所有条目都只能以 chat 形式展示时，才视为 chatOnly。
        const categoryEntries = Object.values(this._entries)
            .filter(e => e.category === category);
        const chatOnly = categoryEntries.length > 0 && categoryEntries.every(e => e.chatOnly);
        return { taskTypes: types, chatOnly };
    },

    /** 前端 serviceMode → 后端 sessionType */
    getSessionType(serviceMode) {
        const e = this._resolve(serviceMode);
        return e?.sessionType || serviceMode;
    },

    /** 后端 taskType → 前端 serviceMode */
    getServiceMode(taskType) {
        const e = this._resolve(taskType);
        return e?.serviceMode || 'audit';
    },

    // ────────────────────────────────────────────────
    //  共享 — 快速模块绑定 task_id 并保存会话
    // ────────────────────────────────────────────────

    /**
     * 药丸快速模块通用 — 绑定后端返回的 task_id 到 state 并触发 autosave。
     * **所有欢迎页快速模块执行成功后必须调用此方法**，确保 task_history 和
     * chat_session 共享同一 task_id，避免侧边栏出现重复历史记录。
     *
     * 对齐混合流水线的核心不变量：一个任务 = 一个 task_id = 一条侧边栏记录。
     *
     * @param {Object} result       - 后端 execute 响应 (须包含 task_id 字段)
     * @param {string} pipelineType - 模块类型标识 (如 'cashflow_generate')
     */
    bindAndSave(result, pipelineType) {
        const _bind = (s) => {
            if (!s) return;
            s.pipelineType = pipelineType;
            if (result.task_id) s.taskId = result.task_id;
            if (result.company_name) s.companyName = result.company_name;
        };
        _bind(window.ChatState?.state);
        _bind(window.ChatPage?.state);
        window.ChatInput?.autoSaveSessionAfterReply?.();
    },

    // ────────────────────────────────────────────────
    //  恢复 API — 替代 restoreSession 中的 12 个分支
    // ────────────────────────────────────────────────

    /**
     * 自动遍历 messages，对所有匹配注册表的 metadata.type 执行恢复
     * @param {Array} messages - session.messages
     */
    restoreAllCards(messages) {
        if (!messages || messages.length === 0) return;

        // 收集所有注册的 card 恢复规则 (按 delay 排序)
        const allCards = [];
        const seen = new Set();
        for (const entry of Object.values(this._entries)) {
            if (seen.has(entry.taskType)) continue;
            seen.add(entry.taskType);
            if (entry.cards) {
                for (const card of entry.cards) {
                    allCards.push({ ...card, _entry: entry });
                }
            }
        }

        // 按 delay 排序（确保 task 卡先于 result 卡）
        allCards.sort((a, b) => (a.delay || 0) - (b.delay || 0));

        // 遍历执行
        for (const card of allCards) {
            const msg = messages.find(m => m.metadata?.type === card.metaType);
            if (msg?.metadata && card.restore) {
                const delay = card.delay || 50;
                setTimeout(() => {
                    try {
                        card.restore(msg.metadata);
                        console.log(`[HistoryCardRegistry] 恢复卡片: ${card.metaType}`);
                    } catch (err) {
                        console.warn(`[HistoryCardRegistry] 恢复失败: ${card.metaType}`, err);
                    }
                    // 恢复后滚动
                    setTimeout(() => { window.ChatMessages?.scrollToBottom?.(false); }, 150);
                }, delay);
            }
        }
    },

    /**
     * 按 taskType 渲染结果卡片 (替代 _renderResultCard 的 if-else)
     * @param {Object} resultData
     * @param {string} taskType
     * @returns {boolean} 是否找到了注册的渲染器
     */
    renderResult(resultData, taskType) {
        const e = this._resolve(taskType);
        if (e?.resultRenderer) {
            try {
                e.resultRenderer(resultData);
                return true;
            } catch (err) {
                console.error(`[HistoryCardRegistry] 渲染失败: ${taskType}`, err);
            }
        }
        // 兜底：ChatResult.showCompletedResult
        if (window.ChatResult?.showCompletedResult) {
            window.ChatResult.showCompletedResult(resultData);
            return true;
        }
        return false;
    },

    /** 列出所有分类 ID */
    listCategories() {
        const cats = new Set();
        for (const entry of Object.values(this._entries)) {
            if (entry.category) cats.add(entry.category);
        }
        return [...cats];
    },

    /** 列出所有已注册的 taskType（不含别名）*/
    listTaskTypes() {
        const types = new Set();
        for (const entry of Object.values(this._entries)) {
            types.add(entry.taskType);
        }
        return [...types];
    },
};

window.HistoryCardRegistry = HistoryCardRegistry;
