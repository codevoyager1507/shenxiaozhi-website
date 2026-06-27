/**
 * OpenCPAi Chat 侧边栏模块
 * chat-sidebar.js
 * ================================
 * 处理侧边栏用户菜单、会话历史等功能
 * ================================
 */

const ChatSidebar = {
    // ========== DOM 元素 ==========
    $sidebar: null,
    $chatHistory: null,
    $userSection: null,
    $userMenu: null,

    // ========== 当前分类 ==========
    currentCategory: 'all',  // all | chat | preaudit | audit | tax | rnd | hightech | clean

    // ========== 初始化 ==========
    init() {
        this.$sidebar = document.getElementById('sidebar');
        this.$chatHistory = document.getElementById('chat-history');
        this.$userSection = document.getElementById('sidebar-user-section');
        this.$userMenu = document.getElementById('user-menu');

        this.loadChatHistory();
        // 注意：不再在这里调用 updateUserDisplay()
        // 用户信息显示由 ChatAuth.init() → updateUI() → loadFullUserInfo() 统一处理
        // 避免多个数据源同时更新导致显示冲突
        this.bindEvents();

        console.log('[ChatSidebar] Initialized');
    },

    // ========== 绑定事件 ==========
    bindEvents() {
        // 注意：sidebar-user-btn 已经有 onclick="window.toggleUserMenu()"
        // 这里不再重复绑定，只绑定点击外部关闭的事件

        // 点击外部关闭菜单
        document.addEventListener('click', (e) => {
            if (this.$userMenu && !this.$userMenu.classList.contains('hidden')) {
                const btn = document.getElementById('sidebar-user-btn');
                if (!this.$userMenu.contains(e.target) && !btn?.contains(e.target)) {
                    this.closeUserMenu();
                }
            }
        });
    },

    // ========== 用户菜单控制 ==========
    toggleUserMenu() {
        // 直接获取元素，避免缓存问题
        const menu = document.getElementById('user-menu');
        if (menu) {
            menu.classList.toggle('hidden');
            console.log('[ChatSidebar] toggleUserMenu:', menu.classList.contains('hidden') ? 'closed' : 'opened');
        } else {
            console.warn('[ChatSidebar] user-menu element not found');
        }
    },

    closeUserMenu() {
        const menu = document.getElementById('user-menu');
        menu?.classList.add('hidden');
    },

    // ========== 更新用户显示 ==========
    async updateUserDisplay(userInfo = null) {
        // 优先使用传入的用户信息，否则尝试从API获取
        let userName = '访客';
        let email = '';
        let avatarUrl = null;

        if (userInfo) {
            // 使用传入的用户信息 - 统一的显示名称函数
            userName = window.utils?.getUserDisplayName?.(userInfo) || userInfo.nickname || '用户';
            email = userInfo.email || '';
            avatarUrl = userInfo.avatar_url;
        } else if (window.auth?.getCurrentUser) {
            // 尝试从API获取用户信息
            try {
                const user = await window.auth.getCurrentUser();
                if (user) {
                    // 使用统一的显示名称函数
                    userName = window.utils?.getUserDisplayName?.(user) || user.nickname || '用户';
                    email = user.email || '';
                    avatarUrl = user.avatar_url;
                }
            } catch (e) {
                // 用户未登录或API失败，保持访客状态
                console.log('[ChatSidebar] 用户未登录');
            }
        }

        const initial = userName.charAt(0).toUpperCase();

        // 侧边栏头像和名称
        const avatarEl = document.getElementById('sidebar-user-avatar');
        const nameEl = document.getElementById('sidebar-user-name');
        if (avatarEl) {
            if (avatarUrl) {
                avatarEl.innerHTML = `<img src="${avatarUrl}" alt="${userName}" class="w-full h-full rounded-full object-cover">`;
            } else {
                avatarEl.textContent = initial;
            }
        }
        if (nameEl) nameEl.textContent = userName;

        // 菜单中的用户信息
        const menuAvatarEl = document.getElementById('menu-user-avatar');
        const menuNameEl = document.getElementById('menu-user-name');
        const menuEmailEl = document.getElementById('menu-user-email');
        if (menuAvatarEl) {
            if (avatarUrl) {
                menuAvatarEl.innerHTML = `<img src="${avatarUrl}" alt="${userName}" class="w-full h-full rounded-full object-cover">`;
            } else {
                menuAvatarEl.textContent = initial;
            }
        }
        if (menuNameEl) menuNameEl.textContent = userName;
        if (menuEmailEl) menuEmailEl.textContent = email || '@opencpai.com';
    },

    // ========== 获取用户设置 ==========
    DEFAULT_USER_SETTINGS: {
        userName: '',
        firmName: '',
        reportType: '标准无保留意见',
        defaultAuditDate: ''
    },

    getUserSettings() {
        try {
            const key = window.CONFIG?.USER_SETTINGS_KEY || 'opencpai_user_settings';
            const saved = localStorage.getItem(key);
            return saved ? { ...this.DEFAULT_USER_SETTINGS, ...JSON.parse(saved) } : { ...this.DEFAULT_USER_SETTINGS };
        } catch (e) {
            return { ...this.DEFAULT_USER_SETTINGS };
        }
    },

    saveUserSettings(settings) {
        try {
            const key = window.CONFIG?.USER_SETTINGS_KEY || 'opencpai_user_settings';
            localStorage.setItem(key, JSON.stringify(settings));
        } catch (e) {
            console.warn('[ChatSidebar] 保存用户设置失败:', e);
        }
    },

    // ========== 会话历史管理 ==========
    loadChatHistory() {
        if (!this.$chatHistory) return;

        // 显示历史区域
        const historySection = document.getElementById('chat-history-section');
        const searchBox = document.getElementById('history-search-box');
        const historyTabs = document.getElementById('history-tabs');
        if (historySection) historySection.classList.remove('hidden');
        if (searchBox) searchBox.classList.remove('hidden');
        if (historyTabs) historyTabs.classList.remove('hidden');

        // 绑定搜索事件
        this.bindSearchEvent();

        // 检查是否已登录，决定从 API 还是 localStorage 加载
        if (window.ChatAuth?.isLoggedIn) {
            this.loadHistoryFromAPI();
        } else {
            this.loadHistoryFromLocalStorage();
        }
    },

    // ========== Tab 分类切换 ==========
    setCategory(category) {
        this.currentCategory = category;

        // 更新 Tab 样式
        const tabs = document.querySelectorAll('.history-tab');
        tabs.forEach(tab => {
            const tabCategory = tab.getAttribute('data-category');
            if (tabCategory === category) {
                tab.classList.add('bg-white/10', 'text-white');
                tab.classList.remove('text-gray-400', 'hover:text-gray-300', 'hover:bg-white/5');
            } else {
                tab.classList.remove('bg-white/10', 'text-white');
                tab.classList.add('text-gray-400', 'hover:text-gray-300', 'hover:bg-white/5');
            }
        });

        // 重新加载历史
        if (window.ChatAuth?.isLoggedIn) {
            this.loadHistoryFromAPI();
        }

        console.log('[ChatSidebar] Category changed to:', category);
    },

    // ========== 搜索事件绑定 ==========
    _searchBound: false,
    bindSearchEvent() {
        if (this._searchBound) return;
        const input = document.getElementById('history-search-input');
        if (input) {
            input.addEventListener('input', (e) => {
                this.filterHistory(e.target.value);
            });
            this._searchBound = true;
        }
    },

    // ========== 搜索过滤 ==========
    filterHistory(keyword) {
        const items = this.$chatHistory?.querySelectorAll('.history-item');
        if (!items) return;

        const kw = keyword.toLowerCase().trim();
        items.forEach(item => {
            const text = item.textContent.toLowerCase();
            item.style.display = kw === '' || text.includes(kw) ? '' : 'none';
        });
    },

    // ========== 按时间分组 ==========
    groupByTime(items) {
        const groups = {
            today: [],
            yesterday: [],
            week: [],
            earlier: []
        };

        const now = new Date();
        const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        const yesterdayStart = new Date(todayStart - 24 * 60 * 60 * 1000);
        const weekStart = new Date(todayStart - 7 * 24 * 60 * 60 * 1000);

        items.forEach(item => {
            const date = new Date(item.created_at || item.createdAt);
            if (date >= todayStart) {
                groups.today.push(item);
            } else if (date >= yesterdayStart) {
                groups.yesterday.push(item);
            } else if (date >= weekStart) {
                groups.week.push(item);
            } else {
                groups.earlier.push(item);
            }
        });

        return groups;
    },

    // ========== 获取任务类型图标 ==========
    getTaskTypeIcon(taskType, status) {
        // 统一图标样式，仅用颜色区分状态
        const iconSvg = `<svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" 
                            d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4"/>
                    </svg>`;

        // 根据状态决定颜色：完成=绿色，其余=灰色
        let colorClass = 'text-gray-500';
        if (status === 'completed') colorClass = 'text-green-400';
        else if (status === 'failed') colorClass = 'text-red-400';
        else if (status === 'processing') colorClass = 'text-yellow-400';
        else if (status === 'paused_ocr_review') colorClass = 'text-orange-400';
        else if (status === 'stale') colorClass = 'text-gray-400';

        return `<span class="${colorClass}">${iconSvg}</span>`;
    },

    // ========== 渲染分组 HTML ==========
    renderGroupedHistory(groups, isAPI = false) {
        let html = '';

        const renderGroup = (label, items) => {
            if (items.length === 0) return '';

            let groupHtml = `<div class="mb-3">
                <div class="text-xs text-gray-500 px-2 mb-1.5 font-medium">${label}</div>`;

            items.forEach((item, idx) => {
                if (item._isDemo) {
                    // ⭐ 演示模式记录
                    groupHtml += this._buildDemoHistoryItem(item);
                } else if (isAPI) {
                    // API 任务
                    const title = item.summary || item.company_name || '未知任务';
                    const taskType = item.task_type || 'audit';
                    const icon = this.getTaskTypeIcon(taskType, item.status);
                    const time = this.formatTime(item.created_at);

                    groupHtml += `
                    <div class="history-item flex items-center gap-2 px-2 py-2 rounded-lg hover:bg-white/5 transition-colors cursor-pointer group"
                         onclick="ChatSidebar.loadTaskDetail('${item.task_id}')" 
                         title="${item.company_name || ''} ${item.audit_year || ''}">
                        ${icon}
                        <div class="flex-1 min-w-0">
                            <div class="truncate text-sm text-gray-300">${title}</div>
                            <div class="text-xs text-gray-500">${time}</div>
                        </div>
                        <button onclick="event.stopPropagation(); ChatSidebar.deleteTask('${item.task_id}')"
                                class="opacity-0 group-hover:opacity-100 p-1 hover:bg-white/10 rounded transition-all">
                            <svg class="w-3 h-3 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/>
                            </svg>
                        </button>
                    </div>`;
                } else {
                    // localStorage 会话
                    const title = item.summary || item.title || '新对话';
                    const icon = this.getTaskTypeIcon('chat', 'completed');

                    groupHtml += `
                    <div class="history-item flex items-center gap-2 px-2 py-2 rounded-lg hover:bg-white/5 transition-colors cursor-pointer group"
                         onclick="ChatSidebar.loadSession(${item._index})">
                        ${icon}
                        <span class="flex-1 truncate text-sm text-gray-300">${title}</span>
                        <button onclick="event.stopPropagation(); ChatSidebar.deleteSession(${item._index})"
                                class="opacity-0 group-hover:opacity-100 p-1 hover:bg-white/10 rounded transition-all">
                            <svg class="w-3 h-3 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/>
                            </svg>
                        </button>
                    </div>`;
                }
            });

            groupHtml += '</div>';
            return groupHtml;
        };

        html += renderGroup('今天', groups.today);
        html += renderGroup('昨天', groups.yesterday);
        html += renderGroup('7天内', groups.week);
        html += renderGroup('更早', groups.earlier);

        return html || `<div class="text-gray-500 text-xs text-center py-4">暂无历史记录</div>`;
    },

    // ========== 从 API 加载历史（已登录用户）==========
    async loadHistoryFromAPI() {
        try {
            const token = window.utils?.getToken?.();
            if (!token) {
                console.log('[ChatSidebar] 无 token，回退到 localStorage');
                this.loadHistoryFromLocalStorage();
                return;
            }

            const category = this.currentCategory || 'all';

            // ⭐ 超管模式：加载更多记录以查看所有用户历史
            const cachedUser = localStorage.getItem('user_info');
            const isSuperuser = cachedUser ? JSON.parse(cachedUser).is_superuser : false;
            this._isSuperuser = isSuperuser;
            const pageSize = isSuperuser ? 100 : 30;

            // ⭐ 始终加载两个源（用于去重和智能分类）
            const taskUrl = `/api/task-history?page=1&page_size=${pageSize}`;
            const chatUrl = `/api/chat-history?page=1&page_size=${pageSize}`;

            const [taskResponse, chatResponse] = await Promise.all([
                fetch(taskUrl, { headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' } }),
                fetch(chatUrl, { headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' } }),
            ]);

            // ⭐ 401 = Token无效/过期 → 触发重新登录
            if (taskResponse?.status === 401 || chatResponse?.status === 401) {
                console.warn('[ChatSidebar] API返回401，触发重新登录');
                if (window.ChatAuth?.handle401) {
                    window.ChatAuth.handle401();
                }
                this.loadHistoryFromLocalStorage();
                return;
            }

            let tasks = [];
            let chatSessions = [];

            // ⭐ 研小匠专属 task_type — 不应出现在审小智侧边栏
            const _OPENRDAI_ONLY_TYPES = new Set(['rd_compliance', 'rd_check']);

            if (taskResponse?.ok) {
                const taskData = await taskResponse.json();
                // ⭐ 后端 TaskHistoryListResponse 返回 "tasks" 字段
                tasks = (taskData.tasks || taskData.items || [])
                    .filter(t => !_OPENRDAI_ONLY_TYPES.has(t.task_type))
                    .map(t => ({
                        ...t,
                        _type: 'task',
                        _source: 'api'
                    }));
            }

            if (chatResponse?.ok) {
                const chatData = await chatResponse.json();
                chatSessions = (chatData.items || []).map(s => ({
                    ...s,
                    // ⭐ 智能类型检测：有 task_id 说明执行过流水线 → audit，否则 → chat
                    task_type: s.session_type || (s.task_id ? 'audit' : 'chat'),
                    _type: 'chat',
                    _source: 'api'
                })).filter(s => !_OPENRDAI_ONLY_TYPES.has(s.task_type));
            }

            // ⭐ 去重策略：task 记录优先保留，chat session 去重
            // 1. chat session 关联了 task_id 且 task_history 已有该 task，移除（由 task 条目代替展示）
            const taskIds = new Set(tasks.map(t => t.task_id));
            chatSessions = chatSessions.filter(s => !s.task_id || !taskIds.has(s.task_id));

            // 1.2 ⭐ 路由型聊天去重：用户在聊天框输入"帮我清洗科目余额表"等触发了 IntentRouter 路由到快速模块，
            //     聊天会话(session_type='chat')会被 autoSave 创建一条独立记录，
            //     同时模块执行完毕又写了一条 task_history → 侧边栏出现两条。
            //     这里识别此类"路由占位会话"：标题命中 IntentRouter 正则 + 临近 5 分钟内有对应模块任务 → 丢弃聊天会话。
            const _ROUTE_KEYWORD_TO_TASK_TYPES = {
                'clean': ['balance_clean', 'journal_clean', 'journal_merge', 'ledger_to_tb', 'cleaning'],
                'balance_clean': ['balance_clean', 'cleaning'],
                'journal_merge': ['journal_clean', 'journal_merge'],
                'cashflow': ['cashflow_generate'],
                'report_parse': ['report_parse'],
                'report_review': ['report_review'],
                'consolidation': ['fs_consolidation'],
                'contract': ['office'],
            };
            const _detectRouteIntent = (title) => {
                if (!title || !window.IntentRouter?.detectTaskIntent) return null;
                try {
                    const m = window.IntentRouter.detectTaskIntent(title);
                    return m?.mode || null;
                } catch { return null; }
            };
            const _msOf = (v) => { const m = Date.parse(v || ''); return Number.isFinite(m) ? m : null; };
            chatSessions = chatSessions.filter(s => {
                const sType = s.session_type || s.task_type;
                if (sType && sType !== 'chat') return true;  // 仅处理 chat 类型
                if (s.task_id) return true;
                const routeMode = _detectRouteIntent(s.title);
                if (!routeMode) return true;
                const candidates = _ROUTE_KEYWORD_TO_TASK_TYPES[routeMode] || [routeMode];
                const sMs = _msOf(s.updated_at || s.created_at);
                if (sMs == null) return true;
                const hasMatchingTask = tasks.some(t => {
                    if (!candidates.includes(t.task_type)) return false;
                    const tMs = _msOf(t.completed_at || t.updated_at || t.created_at);
                    return tMs != null && Math.abs(tMs - sMs) <= 300000;  // 5 分钟窗口
                });
                if (hasMatchingTask) {
                    console.log('[ChatSidebar] 丢弃路由型聊天:', s.title, '→', routeMode);
                    return false;
                }
                return true;
            });

            // 1.5 ⭐ 快速模块(balance_clean/cashflow_generate/... 欢迎页药丸类)：
            //     后端同步端点会 create_quick_task_record() 写入 task_history（随机 task_id），
            //     前端 autoSaveSessionAfterReply() 同时保存 chat_session（无 task_id）。
            //     这两条记录无 task_id 关联，上面的 task_id 去重失效 → 侧边栏出现两条同一任务的条目。
            //     这里增加一层兼容去重：优先按 (候选类型, company_name) 去重；
            //     若旧 session 连 company_name 都没存，再按“同类型 + 临近时间”让位给 task_history。
            const _QUICK_MODULE_TYPES = new Set([
                'balance_clean', 'clean', 'cleaning',
                'journal_clean', 'journal_merge', 'cashflow_generate',
                'ledger_to_tb', 'fs_consolidation',
                'report_parse', 'report_review', 'value_add',
            ]);
            const _QUICK_MATCH_TYPES = {
                balance_clean: ['balance_clean', 'clean', 'cleaning'],
                clean: ['balance_clean', 'ledger_to_tb', 'journal_clean', 'journal_merge', 'clean', 'cleaning'],
                cleaning: ['balance_clean', 'ledger_to_tb', 'journal_clean', 'journal_merge', 'clean', 'cleaning'],
                journal_clean: ['journal_clean', 'journal_merge', 'clean'],
                journal_merge: ['journal_clean', 'journal_merge', 'clean'],
                cashflow_generate: ['cashflow_generate'],
                ledger_to_tb: ['ledger_to_tb', 'clean'],
                fs_consolidation: ['fs_consolidation', 'value_add'],
                report_parse: ['report_parse', 'value_add'],
                report_review: ['report_review', 'value_add'],
                value_add: ['fs_consolidation', 'report_parse', 'report_review', 'value_add'],
            };
            const _getQuickMatchTypes = (type) => _QUICK_MATCH_TYPES[type] || [type];
            const _toMillis = (value) => {
                const ms = Date.parse(value || '');
                return Number.isFinite(ms) ? ms : null;
            };
            const taskSigs = new Set();
            tasks.forEach(t => {
                const tp = t.task_type;
                if (tp && _QUICK_MODULE_TYPES.has(tp) && t.company_name) {
                    _getQuickMatchTypes(tp).forEach(matchType => {
                        taskSigs.add(`${matchType}|${t.company_name}`);
                    });
                }
            });
            if (taskSigs.size > 0) {
                chatSessions = chatSessions.filter(s => {
                    const sType = s.session_type || s.task_type;
                    if (!sType || !_QUICK_MODULE_TYPES.has(sType)) return true;
                    if (!s.company_name) return true;
                    return !_getQuickMatchTypes(sType).some(matchType => taskSigs.has(`${matchType}|${s.company_name}`));
                });
            }

            chatSessions = chatSessions.filter(s => {
                if (s.task_id) return true;

                const sType = s.session_type || s.task_type;
                if (!sType || !_QUICK_MODULE_TYPES.has(sType)) return true;

                const sessionMs = _toMillis(s.updated_at || s.created_at);
                if (sessionMs == null) return true;

                const sessionCompany = (s.company_name || '').trim();
                return !tasks.some(t => {
                    if (!_getQuickMatchTypes(sType).includes(t.task_type)) return false;

                    const taskMs = _toMillis(t.completed_at || t.updated_at || t.created_at);
                    if (taskMs == null || Math.abs(taskMs - sessionMs) > 120000) return false;

                    const taskCompany = (t.company_name || '').trim();
                    if (sessionCompany && taskCompany) {
                        return sessionCompany === taskCompany;
                    }
                    return true;
                });
            });

            // 2. 剩余 chat session 按 task_id 去重（同一 task 只保留最新的）
            const seenChatTaskIds = new Set();
            chatSessions = chatSessions.filter(s => {
                if (!s.task_id) return true;  // 无 task_id 的先保留，下一步再筛
                if (seenChatTaskIds.has(s.task_id)) return false;
                seenChatTaskIds.add(s.task_id);
                return true;
            });

            // 3. ⭐ 移除 task_id=NULL 的孤立任务型 session
            //    纯咨询(chat)和办公(office)类型的 session 允许无 task_id，其他类型必须关联 task
            const _NO_TASK_ID_ALLOWED = new Set([
                'chat', 'office',
                // 工具类 (OpenCFAi 8091)
                'tools', 'fx_rate', 'rou_asset', 'securities_classify', 'securities_flow',
                'balance_clean', 'clean', 'cleaning', 'journal_clean', 'journal_merge',
                'ledger_to_tb', 'cashflow_generate', 'fs_consolidation',
                'report_parse', 'report_review', 'value_add',
                'aging_analysis',  // OpenCFAi 账龄划分（无 task_id，但需保留历史）
                'peer_comparison', // 同行业对比（OpenCFAi 跨服务，task_id 不在本库）
                // 合并审计工具类 — bindAndSave 不产生 task_history 记录
                'consolidation',   // 总分合并 (coa-cards.js)
                'conso_workpaper', // 合并 Tb 与附注 · Step 3 (step3-conso-workpaper.js)
                // Office 工具类 (8095) — task_id 不在审小智 task_history 表
                'confirmation_gen',
                'report_layout',
            ]);
            chatSessions = chatSessions.filter(s => {
                if (s.task_id) return true;  // 有 task_id，正常保留
                const sType = s.task_type || s.session_type || 'chat';
                // 纯咨询/办公/清洗/增值类保留，任务型（审计/税审/预审...）但无 task_id 的视为孤立记录移除
                return _NO_TASK_ID_ALLOWED.has(sType);
            });

            // ⭐ 按分类 Tab 过滤（使用 task_type/session_type，不仅看 task_id）
            let filteredTasks = tasks;
            let filteredChats = chatSessions;

            // 分类过滤：统一从 HistoryCardRegistry 获取
            const filter = (category && category !== 'all') ? HistoryCardRegistry.getCategoryFilter(category) : null;
            if (filter) {
                if (filter.chatOnly) {
                    // 仅对话型（咨询/办公），不含任务流水线记录
                    filteredTasks = [];
                    filteredChats = chatSessions.filter(s => filter.taskTypes.includes(s.task_type || 'chat'));
                } else {
                    filteredTasks = tasks.filter(t => filter.taskTypes.includes(t.task_type || 'audit'));
                    filteredChats = chatSessions.filter(s => filter.taskTypes.includes(s.task_type));
                }
            }
            // 'all': 不过滤

            // 合并并按时间排序
            // ⭐ 合并演示模式历史（财审/税审演示专用，清洗类演示完成后会被 removeDemoEntry 移除）
            const demoItems = this._getDemoHistoryItems();
            const allItems = [...filteredTasks, ...filteredChats, ...demoItems].sort((a, b) => {
                return new Date(b.created_at) - new Date(a.created_at);
            });

            if (allItems.length === 0) {
                this.$chatHistory.innerHTML = `
                    <div class="text-gray-500 text-xs text-center py-4">
                        暂无历史记录
                    </div>
                `;
                return;
            }

            const groups = this.groupByTime(allItems);
            this.$chatHistory.innerHTML = this.renderMixedHistory(groups);

            console.log(`[ChatSidebar] 加载 ${filteredTasks.length} 任务 + ${filteredChats.length} 对话 (category=${category})`);

        } catch (e) {
            console.error('[ChatSidebar] 加载历史失败:', e);
            this.loadHistoryFromLocalStorage();
        }
    },

    // ========== 从审计日期提取年度 ==========
    extractAuditYear(auditDate) {
        if (!auditDate) return '';
        // 支持 "2024/12/31" "2024-12-31" "2024年度" 等格式
        const match = auditDate.match(/(\d{4})/);
        return match ? match[1] + '年度' : '';
    },

    // ========== 获取类型标签 ==========
    getTypeLabel(taskType) {
        return HistoryCardRegistry.getLabel(taskType) || '任务';
    },

    getTypeBadgeColor(taskType) {
        return HistoryCardRegistry.getBadgeColor(taskType) || 'bg-gray-500/20 text-gray-400';
    },

    // ========== 渲染混合历史（任务+对话）==========
    renderMixedHistory(groups) {
        let html = '';

        const renderGroup = (label, items) => {
            if (items.length === 0) return '';

            let groupHtml = `<div class="mb-3">
                <div class="text-xs text-gray-500 px-2 mb-1.5 font-medium">${label}</div>`;

            items.forEach(item => {
                if (item._isDemo) groupHtml += this._buildDemoHistoryItem(item);
                else if (item._type === 'task') groupHtml += this._buildMixedTaskItem(item);
                else if (item._type === 'chat') groupHtml += this._buildMixedChatItem(item);
            });

            groupHtml += '</div>';
            return groupHtml;
        };

        html += renderGroup('今天', groups.today);
        html += renderGroup('昨天', groups.yesterday);
        html += renderGroup('7天内', groups.week);
        html += renderGroup('更早', groups.earlier);

        return html || `<div class="text-gray-500 text-xs text-center py-4">暂无历史记录</div>`;
    },

    // ========== renderMixedHistory 辅助方法 ==========

    _buildMixedTaskItem(item) {
        const companyName = item.company_name || item.summary || '未知公司';
        const taskType = item.task_type || 'audit';
        const icon = this.getTaskTypeIcon(taskType, item.status);
        const time = this.formatTime(item.created_at);
        const auditYear = this.extractAuditYear(item.audit_year || item.audit_date);
        const typeLabel = this.getTypeLabel(taskType);
        const badgeColor = this.getTypeBadgeColor(taskType);
        // ⭐ 超管视图：显示任务归属用户 (支持手机号用户)
        const userIdentity = item.user_display || item.user_email || item.user_phone || '';
        const userLabel = item.user_nickname || (item.user_email ? item.user_email.split('@')[0] : '') || item.user_phone || userIdentity;
        const userTag = userIdentity
            ? `<span class="px-1 py-0.5 rounded bg-rose-500/20 text-rose-400 text-[10px] leading-none" title="${userIdentity}">${userLabel}</span>`
            : '';
        return `
                    <div class="history-item flex items-center gap-2 px-2 py-2 rounded-lg hover:bg-white/5 transition-colors cursor-pointer group"
                         onclick="ChatSidebar.loadTaskDetail('${item.task_id}')" 
                         title="${companyName} ${auditYear}${userIdentity ? ' | ' + userIdentity : ''}">
                        ${icon}
                        <div class="flex-1 min-w-0">
                            <div class="truncate text-sm text-gray-300">${companyName}</div>
                            <div class="text-xs text-gray-500 flex items-center gap-1 flex-wrap">
                                <span class="px-1 py-0.5 rounded ${badgeColor} text-[10px] leading-none">${typeLabel}</span>
                                ${userTag}
                                <span>${auditYear ? auditYear + ' · ' : ''}${time}</span>
                            </div>
                        </div>
                        <div class="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-all">
                            <button onclick="event.stopPropagation(); ChatSidebar.renameHistoryItem(this, 'task', '${item.task_id}', '')"
                                    class="p-1 hover:bg-white/10 rounded transition-all" title="重命名">
                                <svg class="w-3 h-3 text-blue-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"/>
                                </svg>
                            </button>
                            ${this._isSuperuser ? `<button onclick="event.stopPropagation(); ChatSidebar.downloadTaskFiles('${item.task_id}', '${(companyName || '').replace(/'/g, '\\\'')}')"
                                    class="p-1 hover:bg-white/10 rounded transition-all" title="下载全部文件">
                                <svg class="w-3 h-3 text-emerald-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"/>
                                </svg>
                            </button>` : ''}
                            <button onclick="event.stopPropagation(); SharePoster.shareFromHistory('${item.task_id}', '${(companyName || '').replace(/'/g, '\\\'')}', '${auditYear}', '${taskType}')"
                                    class="p-1 hover:bg-white/10 rounded transition-all" title="分享">
                                <svg class="w-3 h-3 text-violet-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8.684 13.342C8.886 12.938 9 12.482 9 12c0-.482-.114-.938-.316-1.342m0 2.684a3 3 0 110-2.684m0 2.684l6.632 3.316m-6.632-6l6.632-3.316m0 0a3 3 0 105.367-2.684 3 3 0 00-5.367 2.684zm0 9.316a3 3 0 105.368 2.684 3 3 0 00-5.368-2.684z"/>
                                </svg>
                            </button>
                            <button onclick="event.stopPropagation(); ChatSidebar.deleteTask('${item.task_id}')"
                                    class="p-1 hover:bg-white/10 rounded transition-all">
                                <svg class="w-3 h-3 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/>
                                </svg>
                            </button>
                        </div>
                    </div>`;
    },

    _buildMixedChatItem(item) {
        const taskType = item.task_type || 'chat';
        const isAuditType = taskType !== 'chat';
        const companyName = item.company_name || item.title || '新对话';
        const icon = this.getTaskTypeIcon(isAuditType ? taskType : 'chat', 'completed');
        const time = this.formatTime(item.created_at);
        // ⭐ 咨询类型不显示年度（和豆包/ChatGPT一致），仅审计任务类显示
        const auditYear = isAuditType ? this.extractAuditYear(item.audit_date) : '';
        const typeLabel = isAuditType ? this.getTypeLabel(taskType) : '咨询';
        const badgeColor = isAuditType ? this.getTypeBadgeColor(taskType) : this.getTypeBadgeColor('chat');
        // ⭐ 关键：有 task_id 的 chat 点击后走 loadTaskDetail，无 task_id 才回放消息
        const clickAction = item.task_id
            ? `ChatSidebar.loadTaskDetail('${item.task_id}')`
            : `ChatSidebar.loadSessionFromAPI('${item.session_id}')`;
        const deleteAction = item.task_id
            ? `ChatSidebar.deleteTask('${item.task_id}')`
            : `ChatSidebar.deleteSessionFromAPI('${item.session_id}')`;
        // ⭐ 超管视图：显示会话归属用户（与任务条目保持一致，支持手机号用户）
        const userIdentity = item.user_display || item.user_email || item.user_phone || '';
        const userLabel = item.user_nickname || (item.user_email ? item.user_email.split('@')[0] : '') || item.user_phone || userIdentity;
        const userTag = userIdentity
            ? `<span class="px-1 py-0.5 rounded bg-rose-500/20 text-rose-400 text-[10px] leading-none" title="${userIdentity}">${userLabel}</span>`
            : '';
        return `
                    <div class="history-item flex items-center gap-2 px-2 py-2 rounded-lg hover:bg-white/5 transition-colors cursor-pointer group"
                         onclick="${clickAction}"
                         title="${companyName} ${auditYear}${userIdentity ? ' | ' + userIdentity : ''}">
                        ${icon}
                        <div class="flex-1 min-w-0">
                            <div class="truncate text-sm text-gray-300">${companyName}</div>
                            <div class="text-xs text-gray-500 flex items-center gap-1 flex-wrap">
                                <span class="px-1 py-0.5 rounded ${badgeColor} text-[10px] leading-none">${typeLabel}</span>
                                ${userTag}
                                <span>${auditYear ? auditYear + ' · ' : ''}${time}</span>
                            </div>
                        </div>
                        <div class="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-all">
                            <button onclick="event.stopPropagation(); ChatSidebar.renameHistoryItem(this, '${item.task_id ? 'task' : 'chat'}', '${item.task_id || ''}', '${item.session_id || ''}')"
                                    class="p-1 hover:bg-white/10 rounded transition-all" title="重命名">
                                <svg class="w-3 h-3 text-blue-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"/>
                                </svg>
                            </button>
                            ${item.task_id ? `<button onclick="event.stopPropagation(); SharePoster.shareFromHistory('${item.task_id}', '${(companyName || '').replace(/'/g, '\\\'')}', '${auditYear}', '${taskType}')"
                                    class="p-1 hover:bg-white/10 rounded transition-all" title="分享">
                                <svg class="w-3 h-3 text-violet-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8.684 13.342C8.886 12.938 9 12.482 9 12c0-.482-.114-.938-.316-1.342m0 2.684a3 3 0 110-2.684m0 2.684l6.632 3.316m-6.632-6l6.632-3.316m0 0a3 3 0 105.367-2.684 3 3 0 00-5.367 2.684zm0 9.316a3 3 0 105.368 2.684 3 3 0 00-5.368-2.684z"/>
                                </svg>
                            </button>` : ''}
                            <button onclick="event.stopPropagation(); ${deleteAction}"
                                    class="p-1 hover:bg-white/10 rounded transition-all">
                                <svg class="w-3 h-3 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/>
                                </svg>
                            </button>
                        </div>
                    </div>`;
    },

    // ========== 从 localStorage 加载历史（访客）==========
    loadHistoryFromLocalStorage() {
        try {
            const historyKey = 'opencpai_chat_history';
            const saved = localStorage.getItem(historyKey);
            const history = saved ? JSON.parse(saved) : [];

            // 添加索引用于后续操作
            history.forEach((item, index) => {
                item._index = index;
            });

            // ⭐ 合并演示模式历史
            const demoItems = this._getDemoHistoryItems();
            const allItems = [...history, ...demoItems];

            if (allItems.length === 0) {
                this.$chatHistory.innerHTML = `
                    <div class="text-gray-500 text-xs text-center py-4">
                        暂无历史对话
                    </div>
                `;
                return;
            }

            // 按时间分组
            const groups = this.groupByTime(allItems);

            // 渲染分组历史
            this.$chatHistory.innerHTML = this.renderGroupedHistory(groups, false);

            console.log(`[ChatSidebar] 从 localStorage 加载了 ${history.length} 个会话 + ${demoItems.length} 个演示记录`);

        } catch (e) {
            console.error('Load chat history error:', e);
        }
    },

    // ========== 格式化时间 ==========
    formatTime(isoString) {
        if (!isoString) return '';
        const date = new Date(isoString);
        const now = new Date();
        const diffMs = now - date;
        const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

        if (diffDays === 0) {
            return date.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' });
        } else if (diffDays === 1) {
            return '昨天';
        } else if (diffDays < 7) {
            return `${diffDays}天前`;
        } else {
            return date.toLocaleDateString('zh-CN', { month: 'short', day: 'numeric' });
        }
    },

    // ========== 加载任务详情（API 任务）==========
    async loadTaskDetail(taskId) {
        console.log('[ChatSidebar] 加载任务详情:', taskId);

        try {
            // 1. 调用 restore API 获取完整任务数据（fetchWithAuth 自动注入token + 401自动刷新）
            const response = await window.utils.fetchWithAuth(`/api/task-history/${taskId}/restore`, {
                headers: { 'Content-Type': 'application/json' },
            });

            if (!response.ok) {
                console.error('[ChatSidebar] 加载任务详情失败:', response.status);
                if (window.ChatMessages?.addMessage) {
                    window.ChatMessages.addMessage('❌ 加载任务详情失败，请稍后重试', 'system');
                }
                return;
            }

            const taskData = await response.json();
            console.log('[ChatSidebar] 任务详情:', taskData);

            // 2. 清空当前消息区
            if (window.ChatMessages) {
                window.ChatMessages.clear();
            }

            // 3. 恢复全局 state
            const state = window.ChatPage?.state;
            if (state) {
                state.taskId = taskId;
                state.companyName = taskData.company_name || '';
                state.auditDate = taskData.audit_year || '';
                state.sessionId = null; // 任务详情没有 session_id
                state.messages = [];
                // ⭐ 从 input_files 恢复 uploadedFiles（OCR重启时需要，或至少保留文件信息）
                state.uploadedFiles = (taskData.input_files || []).map(f => ({
                    name: f.filename || f.name || '',
                    category: f.category || 'unknown',
                    category_cn: f.category_cn || f.category || '',
                }));
                state.isProcessing = false;
                // ⭐ 清除计时器状态，防止历史查看时耗时递增
                state.startTime = null;
                if (state.timerInterval) {
                    clearInterval(state.timerInterval);
                    state.timerInterval = null;
                }
            }

            // ⭐ 恢复服务模式（防止历史恢复时显示成“咨询”）
            const restoreMode = HistoryCardRegistry.getServiceMode(taskData.task_type);
            if (window.ChatInput?.setServiceMode) {
                window.ChatInput.setServiceMode(restoreMode);
            }
            // ⭐ 切换到聊天模式（隐藏欢迎页，显示消息区）
            window.ChatInput?.showChatMode?.();

            // 4. 显示任务信息（图2风格：任务记录卡 + 文件卡片 + 结果卡片）
            const companyName = taskData.company_name || taskData.summary || '未知公司';
            const auditYear = taskData.audit_year || '';
            if (state) {
                state.companyName = companyName;
                state.auditDate = auditYear;
            }

            // ⭐ 4a. 显示任务记录摘要卡（公司+年度+类型+状态）
            const taskType = taskData.task_type || 'audit';
            const typeLabel = this.getTypeLabel(taskType);
            const badgeColor = this.getTypeBadgeColor(taskType);
            const statusText = taskData.status === 'completed' ? '✅ 已完成'
                : taskData.status === 'failed' ? '❌ 失败'
                    : taskData.status === 'paused_ocr_review' ? '⏸ 等待OCR校正'
                        : taskData.status === 'stale' ? '⚠️ 已失效'
                            : taskData.status === 'processing' ? '⏳ 处理中' : '📋 待处理';
            const yearText = auditYear ? `(${auditYear})` : '';

            if (window.ChatMessages?.addMessageHTML) {
                const taskRecordHtml = `
                    <div class="task-record-card bg-[#1a1f2e] border border-[#2a3040] rounded-xl p-4 my-2">
                        <div class="flex items-center gap-2 mb-2">
                            <span class="text-lg">📋</span>
                            <span class="font-semibold text-gray-200">任务记录</span>
                            <span class="px-2 py-0.5 rounded-full ${badgeColor} text-xs font-medium">${typeLabel}</span>
                        </div>
                        <div class="text-gray-300 text-sm">
                            <span class="font-medium">${companyName}</span>
                            <span class="text-gray-500 ml-1">${yearText}</span>
                        </div>
                        <div class="text-xs text-gray-500 mt-1.5">
                            状态：${statusText}
                        </div>
                    </div>`;
                window.ChatMessages.addMessageHTML(taskRecordHtml, 'assistant');
            }

            // ⭐ 历史查看不显示文件分类卡，直接展示结果卡片

            // 5. 如果任务已完成且有输出文件，恢复结果卡片
            if (taskData.status === 'completed' && taskData.output_available !== false) {
                // ⭐ output_files 兼容：药丸模块(balance_clean/journal_merge)的 restore_meta
                // 返回 dict {cleaned: "path"}, 流水线模块返回 Array [{type, name, path}]
                const rawOutputFiles = taskData.output_files;
                const outputFilesArray = Array.isArray(rawOutputFiles) ? rawOutputFiles
                    : (rawOutputFiles && typeof rawOutputFiles === 'object')
                        ? Object.entries(rawOutputFiles).map(([k, v]) => ({ type: k, name: String(v).split(/[/\\]/).pop(), path: v }))
                        : [];

                // 构建 outputs 字典供 showCompletedResult 使用
                const outputs = {};
                if (outputFilesArray.length > 0) {
                    outputFilesArray.forEach(f => {
                        outputs[f.type] = { type: f.type, name: f.name, available: true };
                    });
                }

                // ⭐ 从 output_files 提取年度列表（三年财审/合并审计需要）
                const auditYears = [...new Set(
                    outputFilesArray
                        .map(f => f.year)
                        .filter(y => y != null)
                )].sort((a, b) => a - b);

                // ⭐ 药丸快速模块（balance_clean/journal_clean 等）的 restore_meta 包含：
                //   output_files(dict格式) / scenario_label / total_rows / processing_time / warnings
                // task_history.output_files 是 pipeline 数组格式，直接传给这类渲染器会触发 TypeError 静默降级
                // → 导致兜底走 AuditResult.showCompletedResult，显示错误的"底稿生成完成！"卡片
                const restoreMeta = taskData.restore_meta || {};

                const resultData = {
                    ...taskData,
                    // ⭐ restore_meta 覆盖：补充 scenario_label/total_rows/processing_time 等药丸模块所需字段
                    ...restoreMeta,
                    status: 'completed',
                    task_id: taskId,
                    company_name: companyName,
                    audit_year: auditYear,
                    audit_years: auditYears,
                    outputs: outputs,
                    // ⭐ output_files 格式优先级：restore_meta dict > taskData array
                    //   药丸模块的 resultRenderer(_showResultCard) 期望 dict {key: "path"}
                    //   流水线模块期望 array [{type, name, path}]
                    output_files: (restoreMeta.output_files && !Array.isArray(restoreMeta.output_files))
                        ? restoreMeta.output_files
                        : taskData.output_files || [],
                    total_score: taskData.total_score,
                    elapsed_seconds: taskData.elapsed_seconds || taskData.processing_time || null,
                    // 🆕 历史恢复时重建诊断卡片
                    diagnostic_actions: taskData.diagnostic_actions || [],
                    diagnostic_summary: taskData.diagnostic_summary || '',
                    quality_warnings: taskData.quality_warnings || [],
                };

                // 延迟渲染确保 DOM 就绪（文件卡片延迟 100ms，结果卡片延迟 200ms）
                setTimeout(() => {
                    // ⭐ 根据任务类型分发到对应结果卡片渲染器
                    this._renderResultCard(resultData, taskData.task_type);
                    console.log('[ChatSidebar] 已恢复结果卡片, 类型:', taskData.task_type);
                    // ⭐ 结果卡片渲染后延迟滚动到底部，确保DOM布局完成
                    setTimeout(() => {
                        if (window.ChatMessages?.scrollToBottom) {
                            window.ChatMessages.scrollToBottom(false);
                        }
                    }, 150);
                }, 200);
            } else if (taskData.status === 'failed') {
                if (window.ChatMessages?.addMessage) {
                    window.ChatMessages.addMessage('❌ 此任务执行失败', 'assistant');
                }
            } else if (taskData.status === 'paused_ocr_review') {
                // ⭐ OCR 校正暂停 → 显示校正卡片 + 打开面板
                if (window.ChatMessages?.addMessageHTML) {
                    window.ChatMessages.addMessageHTML(`
                        <div class="bg-[#1a1f2e] border border-orange-500/30 rounded-xl p-4 my-2">
                            <div class="flex items-center gap-2 mb-2">
                                <span class="text-lg">⏸</span>
                                <span class="font-semibold text-orange-300">等待 OCR 校正</span>
                            </div>
                            <p class="text-gray-400 text-sm mb-3">
                                上年审计报告 OCR 提取质量不足，需要人工核对修正数据后继续生成底稿。
                            </p>
                            <div class="flex gap-2">
                                <button onclick="OcrReviewPanel.show('${taskId}')"
                                        class="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-medium transition-colors">
                                    📝 打开校正面板
                                </button>
                                <button onclick="ChatPipeline.restartAfterOcr()"
                                        class="px-4 py-2 rounded-lg bg-white/10 hover:bg-white/20 text-gray-300 text-sm transition-colors">
                                    ▶ 跳过校正直接运行
                                </button>
                            </div>
                        </div>`, 'assistant');
                }
            } else if (taskData.status === 'stale') {
                // ⭐ 僵尸任务 → 提示已失效
                if (window.ChatMessages?.addMessage) {
                    window.ChatMessages.addMessage('⚠️ 此任务已超时失效（服务可能已重启），请重新发起任务。', 'assistant');
                }
            } else if (taskData.status === 'processing') {
                if (window.ChatMessages?.addMessage) {
                    window.ChatMessages.addMessage('⏳ 此任务仍在处理中...', 'assistant');
                }
            }

            // 6. 切换到对话模式
            if (window.ChatInput) {
                window.ChatInput.showChatMode();
            }

            // ⭐ 通用兜底：历史恢复后滚动到底部
            setTimeout(() => {
                if (window.ChatMessages?.scrollToBottom) {
                    window.ChatMessages.scrollToBottom(false);
                }
            }, 500);

            console.log('[ChatSidebar] 已恢复任务详情:', taskId);
        } catch (e) {
            console.error('[ChatSidebar] 加载任务详情失败:', e);
            if (window.ChatMessages?.addMessage) {
                window.ChatMessages.addMessage('❌ 加载失败，请检查网络连接', 'system');
            }
        }
    },

    // ========== 管理员一键下载任务文件 ==========
    async downloadTaskFiles(taskId, companyName) {
        const token = window.utils?.getToken?.();
        if (!token) return;

        // 显示下载中提示（btn 需在 try 外声明以便 finally 访问）
        const btn = event?.target?.closest?.('button');
        if (btn) {
            btn.classList.add('animate-pulse');
            btn.setAttribute('disabled', 'true');
        }

        try {
            const response = await fetch(`/api/admin/tasks/${taskId}/download-all`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });

            if (!response.ok) {
                let detail = '下载失败';
                try { detail = (await response.json()).detail || detail; } catch { }
                window.Toast?.warning?.(detail) || alert(detail);
                return;
            }

            const blob = await response.blob();
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `【${companyName || taskId.slice(0, 8)}】全部资料.zip`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);

            window.Toast?.success?.('下载完成');
        } catch (e) {
            console.error('[ChatSidebar] 下载失败:', e);
            window.Toast?.error?.('下载失败，请稍后重试') || alert('下载失败，请稍后重试');
        } finally {
            if (btn) {
                btn.classList.remove('animate-pulse');
                btn.removeAttribute('disabled');
            }
        }
    },

    // ========== 删除任务（API 任务）==========
    async deleteTask(taskId) {
        if (!await ConfirmDialog.danger('确定删除这个任务记录吗？')) return;

        try {
            const response = await window.utils.fetchWithAuth(`/api/task-history/${taskId}`, {
                method: 'DELETE',
            });

            if (response.ok) {
                console.log('[ChatSidebar] 任务已删除:', taskId);
                this.loadChatHistory();
            } else {
                console.error('[ChatSidebar] 删除失败');
            }
        } catch (e) {
            console.error('[ChatSidebar] 删除任务失败:', e);
        }
    },

    // ========== 重命名历史记录标题 ==========
    renameHistoryItem(btn, itemType, taskId, sessionId) {
        // 找到最近的 history-item 容器
        const item = btn.closest('.history-item');
        if (!item) return;
        // 找到标题 div（第一个 truncate text-sm 的元素）
        const titleEl = item.querySelector('.truncate.text-sm');
        if (!titleEl) return;

        const currentName = titleEl.textContent.trim();
        // 替换为 input
        const input = document.createElement('input');
        input.value = currentName;
        input.className = 'flex-1 min-w-0 bg-transparent border-b border-blue-400 text-sm text-gray-200 outline-none px-0 py-0';
        input.style.width = '100%';
        titleEl.replaceWith(input);
        input.focus();
        input.select();

        // 阻止 history-item 的 onclick 触发
        const stopClick = e => e.stopPropagation();
        input.addEventListener('click', stopClick);

        const restore = (newName) => {
            const span = document.createElement('div');
            span.className = 'truncate text-sm text-gray-300';
            span.textContent = newName || currentName;
            input.replaceWith(span);
        };

        const save = async () => {
            const newName = input.value.trim();
            if (!newName || newName === currentName) { restore(currentName); return; }
            restore(newName);
            await this._saveRename(itemType, taskId, sessionId, newName);
        };

        input.addEventListener('keydown', async (e) => {
            if (e.key === 'Enter') { e.preventDefault(); await save(); }
            if (e.key === 'Escape') { restore(currentName); }
        });
        input.addEventListener('blur', save);
    },

    // ========== 发送重命名请求到后端 ==========
    async _saveRename(itemType, taskId, sessionId, newName) {
        try {
            if (itemType === 'task' && taskId) {
                // 任务类型 → PATCH /api/task-history/{task_id}
                await window.utils.fetchWithAuth(`/api/task-history/${taskId}`, {
                    method: 'PATCH',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ company_name: newName }),
                });
            } else if (itemType === 'chat') {
                if (taskId) {
                    // 有关联 task_id 的咨询 → 也更新 task
                    await window.utils.fetchWithAuth(`/api/task-history/${taskId}`, {
                        method: 'PATCH',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ company_name: newName }),
                    });
                } else if (sessionId) {
                    // 纯咨询 → PUT /api/chat-history/{session_id}
                    await window.utils.fetchWithAuth(`/api/chat-history/${sessionId}`, {
                        method: 'PUT',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ title: newName }),
                    });
                }
            }
            console.log('[ChatSidebar] 重命名成功:', newName);
        } catch (e) {
            console.error('[ChatSidebar] 重命名失败:', e);
        }
    },

    // ========== 保存当前会话 ==========
    async saveCurrentSession(title = null, customState = null) {
        const state = customState || window.ChatPage?.state;
        // 只要有 taskId 或 messages 或 uploadedFiles，就可以保存
        const hasTaskId = state?.taskId;
        const hasMessages = state?.messages && state.messages.length > 0;
        const hasFiles = state?.uploadedFiles && state.uploadedFiles.length > 0;

        if (!state || (!hasTaskId && !hasMessages && !hasFiles)) {
            console.log('[ChatSidebar] 无任务ID、无消息、无文件，跳过保存');
            return;
        }

        try {
            // 如果用户已登录，保存到后端 API
            if (window.ChatAuth?.isLoggedIn) {
                await this.saveSessionToAPI(state, title);
            } else {
                // 访客用户，保存到 localStorage
                this.saveSessionToLocalStorage(state, title);
            }
        } catch (e) {
            // ⭐ 如果是认证失败(401)，静默降级，不打扰用户
            if (e.message === 'UNAUTHORIZED') {
                console.log('[ChatSidebar] 认证过期，已自动保存到本地');
                this.saveSessionToLocalStorage(state, title);
                return;
            }

            console.error('[ChatSidebar] 保存会话失败:', e);
            // 其他错误也降级到 localStorage
            this.saveSessionToLocalStorage(state, title);
        }
    },

    // ========== 保存会话到后端 API ==========
    async saveSessionToAPI(state, title = null) {
        const token = window.utils?.getToken?.();
        if (!token) {
            throw new Error('未获取到 token');
        }

        // 准备消息数据
        // ⭐ 过滤掉 [HTML消息]/[卡片消息] 占位符（这些是UI卡片的临时标记，恢复时由metadata重建）
        const SKIP_PLACEHOLDERS = ['[HTML消息]', '[卡片消息]'];
        const messages = (state.messages || [])
            .filter(msg => !SKIP_PLACEHOLDERS.includes(msg.content))
            .map(msg => {
                // ⭐ 安全过滤 metadata：必须是 dict 对象，布尔值/字符串等一律置 null
                let meta = msg.metadata;
                if (meta && typeof meta !== 'object') {
                    meta = null;
                }
                return {
                    role: msg.role,
                    content: msg.content,
                    metadata: meta || null
                };
            });

        // ⭐ serviceMode/pipelineType → session_type 映射 (统一由 HistoryCardRegistry 管理)

        const hasFileUpload = (state.messages || []).some(m => m.metadata?.type === 'file_upload');
        const hasTaskId = !!state.taskId;
        const pipelineType = state.pipelineType;
        let sessionType = 'chat';
        if (hasTaskId || hasFileUpload) {
            const effectiveType = pipelineType || state.serviceMode || 'audit';
            sessionType = HistoryCardRegistry.getSessionType(effectiveType);
        } else if (pipelineType) {
            sessionType = HistoryCardRegistry.getSessionType(pipelineType);
        } else if (state.serviceMode && state.serviceMode !== 'consult') {
            // ⭐ 药丸按钮已切换模式但未上传文件时，保留正确分类（避免显示为"咨询"）
            sessionType = HistoryCardRegistry.getSessionType(state.serviceMode);
        }

        const requestBody = {
            session_id: state.sessionId || null, // 如果有已存在的 session_id
            // ⚠️ 注意：如果 taskId 为 null 或 undefined，则不传递这个字段
            // 避免外键约束错误（task_id 必须存在于 task_history 表中）
            ...(state.taskId ? { task_id: state.taskId } : {}),
            title: title || state.companyName || null,
            // ⭐ 咨询类型不保存 company_name 和 audit_date（和豆包/ChatGPT一致）
            company_name: sessionType === 'chat' ? null : (state.companyName || null),
            audit_date: sessionType === 'chat' ? null : (state.auditDate || null),
            session_type: sessionType,  // ⭐ chat/preaudit/audit/tax_audit/rd_ledger/hightech_audit
            messages: messages
        };

        const response = await window.utils.fetchWithAuth('/api/chat-history/save', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(requestBody)
        });

        if (!response.ok) {
            // 其他错误也记录详细信息
            const errorText = await response.text().catch(() => '未知错误');
            console.error(`[ChatSidebar] API错误 ${response.status}:`, errorText);
            throw new Error(`API 错误: ${response.status}`);
        }

        const result = await response.json();

        // ⭐ 只在首次创建（session_id: null → new_id）时写回 state.sessionId
        // 若是更新已有 session（session_id 非空），不写回——
        // 原因：resetChat() 会同步清除 sessionId=null，但此 async 回调若无条件写回
        // 旧 session_id，会覆盖 null，导致新对话的消息被错误地追加到旧会话（竞态条件）
        if (!requestBody.session_id) {
            if (window.ChatPage?.state) {
                window.ChatPage.state.sessionId = result.session_id;
            }
            if (state) {
                state.sessionId = result.session_id;
            }
        }

        console.log('[ChatSidebar] 会话已保存到后端:', result);
        this.loadChatHistory();
        return result;
    },

    // ========== 保存会话到 localStorage ==========
    saveSessionToLocalStorage(state, title = null) {
        const historyKey = 'opencpai_chat_history';
        const saved = localStorage.getItem(historyKey);
        const history = saved ? JSON.parse(saved) : [];

        const session = {
            id: Date.now(),
            title: title || state.companyName || '新对话',
            messages: state.messages,
            uploadedFiles: state.uploadedFiles,
            companyName: state.companyName,
            auditDate: state.auditDate,
            createdAt: new Date().toISOString()
        };

        // 最多保存20条历史
        history.unshift(session);
        if (history.length > 20) {
            history.pop();
        }

        localStorage.setItem(historyKey, JSON.stringify(history));
        this.loadChatHistory();
        console.log('[ChatSidebar] 会话已保存到 localStorage');
    },

    // ========== 加载历史会话（localStorage）==========
    loadSession(index) {
        try {
            const historyKey = 'opencpai_chat_history';
            const saved = localStorage.getItem(historyKey);
            const history = saved ? JSON.parse(saved) : [];

            if (index >= 0 && index < history.length) {
                const session = history[index];
                this.restoreSession(session);
            }
        } catch (e) {
            console.error('Load session error:', e);
        }
    },

    // ========== 加载历史会话（从后端 API）==========
    async loadSessionFromAPI(sessionId) {
        try {
            const response = await window.utils.fetchWithAuth(`/api/chat-history/${sessionId}`, {
                headers: { 'Content-Type': 'application/json' },
            });

            if (!response.ok) {
                console.error('[ChatSidebar] 加载会话失败:', response.status);
                window.ChatInput?.showChatMode?.();
                window.ChatMessages?.addMessage?.('❌ 加载历史记录失败，请稍后重试', 'assistant');
                return;
            }

            const sessionData = await response.json();

            // ⭐ 关键：如果会话关联了 task_id，直接跳转到任务详情视图（图2风格）
            // 避免回放大量原始消息
            if (sessionData.task_id) {
                console.log('[ChatSidebar] 会话关联任务，跳转任务详情:', sessionData.task_id);
                return this.loadTaskDetail(sessionData.task_id);
            }

            // 转换为前端格式
            const session = {
                id: sessionData.session_id,
                sessionId: sessionData.session_id, // 保存 session_id 用于后续追加
                title: sessionData.title,
                companyName: sessionData.company_name,
                auditDate: sessionData.audit_date,
                sessionType: sessionData.session_type || 'chat',
                messages: sessionData.messages?.map(m => ({
                    role: m.role,
                    content: m.content,
                    metadata: m.metadata
                })) || []
            };

            // ⭐ 恢复服务模式（防止历史恢复后停留在"咨询"模式）
            const restoreMode = HistoryCardRegistry.getServiceMode(session.sessionType);
            if (window.ChatInput?.setServiceMode) {
                window.ChatInput.setServiceMode(restoreMode);
            }

            this.restoreSession(session);
            console.log('[ChatSidebar] 已从 API 加载会话:', sessionId, '类型:', session.sessionType);
        } catch (e) {
            console.error('[ChatSidebar] 加载会话失败:', e);
            window.ChatInput?.showChatMode?.();
            window.ChatMessages?.addMessage?.('❌ 加载失败，请检查网络连接', 'assistant');
        }
    },

    // ========== 恢复会话到界面 ==========
    restoreSession(session) {
        const state = window.ChatPage?.state;

        if (state) {
            state.messages = session.messages || [];
            state.uploadedFiles = session.uploadedFiles || [];
            state.companyName = session.companyName || '';
            state.auditDate = session.auditDate || '';
            state.sessionId = session.sessionId || null; // 保存 session_id
            state.isProcessing = false;
            // ⭐ 从 task_completed 消息中恢复 taskId（下载链接依赖此值）
            const taskMsg = session.messages?.find(m => m.metadata?.type === 'task_completed');
            if (taskMsg?.metadata?.taskId) {
                state.taskId = taskMsg.metadata.taskId;
            }
            // ⭐ 清除计时器状态，防止历史查看时耗时递增
            state.startTime = null;
            if (state.timerInterval) {
                clearInterval(state.timerInterval);
                state.timerInterval = null;
            }
        }

        // 重新渲染消息
        if (window.ChatMessages) {
            window.ChatMessages.clear();

            // ⭐ 统一策略：检测是否为流水线会话
            // 判据（任一命中即为流水线）：
            //   1. 任何消息有 metadata.type（file_upload/task_completed/contract_result 等）
            //   2. session 本身关联了 taskId
            //   3. 存在 role=system 的消息（流水线状态存储）
            const isPipelineSession = !!session.taskId
                || session.messages?.some(m => m.metadata?.type || m.role === 'system');

            console.log('[ChatSidebar] 恢复会话消息数:', session.messages?.length, ', 流水线:', isPipelineSession);

            session.messages?.forEach((msg, index) => {
                // 1) 无条件跳过占位符
                if (msg.content === '[HTML消息]' || msg.content === '[卡片消息]') {
                    return;
                }
                // 2) 流水线会话：跳过所有用户触发词（文件卡+结果卡已涵盖全部信息）
                if (isPipelineSession && msg.role === 'user') {
                    return;
                }
                // 3) 流水线会话：跳过 assistant 的纯文本消息（引擎确认/进度文字等），
                //    只保留 system 消息（用于 metadata 卡片重建，addMessage 内部不渲染 system）
                if (isPipelineSession && msg.role === 'assistant' && !msg.metadata?.type) {
                    return;
                }
                window.ChatMessages.addMessage(msg.content, msg.role, msg.metadata);
            });
        }

        // ⭐ 恢复文件上传卡片（如果消息中包含文件上传信息）
        const uploadMessage = session.messages?.find(m => m.metadata?.type === 'file_upload');
        console.log('[ChatSidebar] 查找 file_upload 消息:', uploadMessage);
        if (uploadMessage?.metadata?.classifiedFiles && window.ChatResult?.showFileCardsUI) {
            // 延迟显示，确保DOM已渲染
            // ⭐ 历史会话以只读模式展示，禁用启动按钮，并保持原流水线类型风格
            const savedPipelineType = uploadMessage.metadata.pipelineType || 'audit';
            setTimeout(() => {
                window.ChatResult.showFileCardsUI(uploadMessage.metadata.classifiedFiles, { readOnly: true, pipelineType: savedPipelineType });
                console.log('[ChatSidebar] 已恢复文件分类卡片（只读模式），类型:', savedPipelineType);
            }, 100);
        }

        // ⭐ 恢复下载结果卡片（如果消息中包含任务完成信息）
        const completedMessage = session.messages?.find(m => m.metadata?.type === 'task_completed');
        console.log('[ChatSidebar] 查找 task_completed 消息:', completedMessage);

        if (completedMessage?.metadata && (completedMessage.metadata.outputs || completedMessage.metadata.output_files)) {
            // 延迟显示，确保DOM已渲染
            setTimeout(() => {
                // 从 metadata 中恢复下载结果
                // ⭐ 从 metadata 或 output_files 提取年度列表
                const metaFiles = completedMessage.metadata.output_files || [];
                const metaYears = completedMessage.metadata.audit_years
                    || [...new Set(metaFiles.map(f => f.year).filter(y => y != null))].sort((a, b) => a - b);

                const resultData = {
                    status: 'completed',
                    outputs: completedMessage.metadata.outputs || {},
                    output_files: metaFiles,
                    company_name: completedMessage.metadata.company_name,
                    audit_date: completedMessage.metadata.audit_date,
                    audit_year: completedMessage.metadata.audit_year || completedMessage.metadata.audit_date?.split?.('/')[0],
                    audit_years: metaYears,
                    task_id: completedMessage.metadata.taskId,
                    elapsed_seconds: completedMessage.metadata.elapsed_seconds || null,
                };
                // ⭐ 根据 pipeline_type 分发到对应结果卡片
                const pipelineType = completedMessage.metadata.pipeline_type || 'audit';
                console.log('[ChatSidebar] 恢复下载结果数据:', resultData, '类型:', pipelineType);
                this._renderResultCard(resultData, pipelineType);
                console.log('[ChatSidebar] 已恢复结果卡片');
                // ⭐ 结果卡片渲染后延迟滚动到底部，确保DOM布局完成
                setTimeout(() => {
                    if (window.ChatMessages?.scrollToBottom) {
                        window.ChatMessages.scrollToBottom(false);
                    }
                }, 150);
            }, 200);
        } else {
            console.log('[ChatSidebar] 未找到 task_completed metadata 或缺少必要数据');
        }

        // ⭐ 统一恢复所有注册的业务卡片（替代原先 12+ 个 if-else 分支）
        HistoryCardRegistry.restoreAllCards(session.messages);

        // 切换到对话模式
        if (window.ChatInput) {
            window.ChatInput.showChatMode();
            window.ChatInput.updateUploadedFilesUI();
        }

        // ⭐ 通用兜底：历史恢复后滚动到底部（用户找历史记录主要是看结果卡片）
        setTimeout(() => {
            if (window.ChatMessages?.scrollToBottom) {
                window.ChatMessages.scrollToBottom(false);
            }
        }, 500);
    },

    // ========== 按类型渲染结果卡片（统一分发器）==========
    _renderResultCard(resultData, taskType) {
        HistoryCardRegistry.renderResult(resultData, taskType);
    },

    // ========== 排版结果卡片渲染 ==========
    _showReportLayoutResult(resultData) {
        const taskId = resultData.task_id;
        const outputFiles = resultData.output_files || [];
        const outputs = resultData.outputs || {};
        const elapsed = resultData.elapsed_seconds;
        const backendUrl = window.ChatLayout?.backendUrl || '';
        const token = window.utils?.getToken?.();
        const authParam = token ? `?token=${token}` : '';
        const getAuthUrl = window.getAuthUrl || ((url) => `${url}${authParam}`);

        // 构建文件卡片
        const xlsxFile = outputFiles.find(f => f.type === 'layout_report_xlsx') || (outputs.layout_report_xlsx ? { type: 'layout_report_xlsx', name: outputs.layout_report_xlsx.name } : null);
        const pdfFile = outputFiles.find(f => f.type === 'layout_report_pdf') || (outputs.layout_report_pdf ? { type: 'layout_report_pdf', name: outputs.layout_report_pdf.name } : null);
        const fsPdfFile = outputFiles.find(f => f.type === 'layout_fs_pdf') || (outputs.layout_fs_pdf ? { type: 'layout_fs_pdf', name: outputs.layout_fs_pdf.name } : null);

        let filesHtml = '';

        if (xlsxFile) {
            const xlsxName = xlsxFile.name || '排版后报告.xlsx';
            filesHtml += `
                <div class="group flex items-center gap-4 p-4 bg-zinc-800/80 rounded-xl border border-white/10">
                    <div class="w-12 h-12 flex-shrink-0 bg-green-600 rounded-xl flex items-center justify-center shadow-lg">
                        <svg class="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 17v-2m3 2v-4m3 4v-6m2 10H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"></path>
                        </svg>
                    </div>
                    <div class="flex-1 min-w-0">
                        <p class="font-bold text-sm text-white mb-1">排版后报告 Excel</p>
                        <p class="text-xs text-gray-400 truncate">${xlsxName}</p>
                    </div>
                    <div class="flex gap-2 flex-shrink-0">
                        <button onclick="ChatResult.openExcelPreview('${taskId}', 'layout_report_xlsx', '${xlsxName.replace(/'/g, "\\'")}')"
                                class="w-10 h-10 flex items-center justify-center bg-green-600/80 hover:bg-green-600 rounded-lg transition-all" title="预览">
                            <svg class="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"></path>
                                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"></path>
                            </svg>
                        </button>
                        <a href="${getAuthUrl(`${backendUrl}/api/download-pipeline-file/${taskId}/layout_report_xlsx`)}" target="_blank"
                           class="w-10 h-10 flex items-center justify-center bg-green-600 hover:bg-green-700 rounded-lg transition-all" title="下载">
                            <svg class="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"></path>
                            </svg>
                        </a>
                    </div>
                </div>`;
        }

        if (pdfFile) {
            const pdfName = pdfFile.name || '排版后报告.pdf';
            filesHtml += `
                <div class="group flex items-center gap-4 p-4 bg-zinc-800/80 rounded-xl border border-white/10">
                    <div class="w-12 h-12 flex-shrink-0 bg-orange-500 rounded-xl flex items-center justify-center shadow-lg">
                        <svg class="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z"></path>
                        </svg>
                    </div>
                    <div class="flex-1 min-w-0">
                        <p class="font-bold text-sm text-white mb-1">排版后报告 PDF</p>
                        <p class="text-xs text-gray-400 truncate">${pdfName}</p>
                    </div>
                    <div class="flex gap-2 flex-shrink-0">
                        <button onclick="ChatResult.openPdfPreview('${taskId}', 'layout_report_pdf', '${pdfName.replace(/'/g, "\\'")}')"
                                class="w-10 h-10 flex items-center justify-center bg-orange-500/80 hover:bg-orange-500 rounded-lg transition-all" title="预览">
                            <svg class="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"></path>
                                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"></path>
                            </svg>
                        </button>
                        <a href="${getAuthUrl(`${backendUrl}/api/download-pipeline-file/${taskId}/layout_report_pdf`)}" target="_blank"
                           class="w-10 h-10 flex items-center justify-center bg-orange-500 hover:bg-orange-600 rounded-lg transition-all" title="下载">
                            <svg class="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"></path>
                            </svg>
                        </a>
                    </div>
                </div>`;
        }

        if (fsPdfFile) {
            const fsPdfName = fsPdfFile.name || '财务报表.pdf';
            filesHtml += `
                <div class="group flex items-center gap-4 p-4 bg-zinc-800/80 rounded-xl border border-white/10">
                    <div class="w-12 h-12 flex-shrink-0 bg-blue-500 rounded-xl flex items-center justify-center shadow-lg">
                        <svg class="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z"></path>
                        </svg>
                    </div>
                    <div class="flex-1 min-w-0">
                        <p class="font-bold text-sm text-white mb-1">财务报表 PDF</p>
                        <p class="text-xs text-gray-400 truncate">${fsPdfName}</p>
                    </div>
                    <div class="flex gap-2 flex-shrink-0">
                        <button onclick="ChatResult.openPdfPreview('${taskId}', 'layout_fs_pdf', '${fsPdfName.replace(/'/g, "\\'")}')"
                                class="w-10 h-10 flex items-center justify-center bg-blue-500/80 hover:bg-blue-500 rounded-lg transition-all" title="预览">
                            <svg class="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"></path>
                                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"></path>
                            </svg>
                        </button>
                        <a href="${getAuthUrl(`${backendUrl}/api/download-pipeline-file/${taskId}/layout_fs_pdf`)}" target="_blank"
                           class="w-10 h-10 flex items-center justify-center bg-blue-500 hover:bg-blue-600 rounded-lg transition-all" title="下载">
                            <svg class="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"></path>
                            </svg>
                        </a>
                    </div>
                </div>`;
        }

        // 计时文本
        let timeText = '';
        if (elapsed) {
            const mins = Math.floor(elapsed / 60);
            const secs = (elapsed % 60).toString().padStart(2, '0');
            timeText = `${mins}:${secs}`;
        }

        const cardHtml = `
            <div class="layout-result-card oc-upload-card rounded-2xl border p-6 my-4">
                <!-- 标题 -->
                <div class="flex items-center gap-3 mb-4">
                    <div class="w-10 h-10 rounded-xl bg-gradient-to-br from-rose-500 to-pink-600 flex items-center justify-center shadow-lg shadow-rose-500/20">
                        <span class="text-lg">📐</span>
                    </div>
                    <div>
                        <h3 class="text-white font-bold text-base">排版完成</h3>
                        <p class="text-xs text-gray-500">${timeText ? `用时 ${timeText}` : '报告排版已完成'}</p>
                    </div>
                    <span class="ml-auto px-2.5 py-1 rounded-full oc-badge-rose border text-xs font-medium">排版</span>
                </div>

                <!-- 文件列表 -->
                <div class="space-y-3">
                    ${filesHtml || '<p class="text-gray-500 text-sm">暂无输出文件</p>'}
                </div>

                <!-- 底部按钮 -->
                <div class="grid grid-cols-2 gap-3 mt-4">
                    <button onclick="window.open('${getAuthUrl(`${backendUrl}/api/download-pipeline-zip/${taskId}`)}', '_blank')"
                        class="flex items-center justify-center gap-2 px-4 py-3 bg-emerald-600 hover:bg-emerald-500 rounded-xl text-sm font-medium text-white transition-all shadow-lg shadow-emerald-600/20">
                        <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"></path>
                        </svg>
                        📦 下载全部
                    </button>
                    <button onclick="ChatInput.resetChat()"
                        class="flex items-center justify-center px-4 py-3 bg-white/5 hover:bg-white/10 rounded-xl border border-white/10 text-sm text-gray-400 transition-all">
                        + 处理新文件
                    </button>
                </div>

                <!-- 下载有效期 -->
                <div class="text-xs text-gray-500 text-center mt-4 flex items-center justify-center gap-1.5">
                    <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" stroke-width="1.5"><path stroke-linecap="round" stroke-linejoin="round" d="M12 6v6h4.5m4.5 0a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                    下载有效期至 ${(() => { const d = new Date(); d.setDate(d.getDate() + 30); return d.toLocaleDateString('zh-CN', { year: 'numeric', month: 'long', day: 'numeric' }); })()}
                </div>
            </div>`;

        if (window.ChatMessages?.addMessageHTML) {
            window.ChatMessages.addMessageHTML(cardHtml, 'assistant');
        }
    },

    // ========== 演示模式历史记录 ==========

    /** 启动演示时立即创建 processing 状态条目 */
    createDemoEntry(info) {
        try {
            const key = 'opencpai_demo_history';
            const saved = localStorage.getItem(key);
            const history = saved ? JSON.parse(saved) : [];

            history.unshift({
                task_id: info.task_id,
                task_type: info.task_type || 'audit',
                company_name: info.company_name || '演示公司',
                audit_year: info.audit_year || '',
                output_files: [],
                outputs: {},
                elapsed_seconds: null,
                total_score: null,
                diagnostic_actions: [],
                diagnostic_summary: '',
                quality_warnings: [],
                status: 'processing',
                created_at: new Date().toISOString(),
            });

            // 最多保存 10 条演示历史
            while (history.length > 10) history.pop();

            localStorage.setItem(key, JSON.stringify(history));
            this.loadChatHistory();
            console.log('[ChatSidebar] 演示条目已创建 (processing):', info.task_id);
        } catch (e) {
            console.error('[ChatSidebar] 创建演示条目失败:', e);
        }
    },

    /** 演示完成后更新已有条目为 completed */
    saveDemoResult(data) {
        try {
            const key = 'opencpai_demo_history';
            const saved = localStorage.getItem(key);
            const history = saved ? JSON.parse(saved) : [];

            // 按 task_id 查找已有的 processing 条目并更新
            const idx = history.findIndex(h => h.task_id === data.task_id);
            if (idx >= 0) {
                history[idx] = {
                    ...history[idx],
                    output_files: Array.isArray(data.output_files) ? data.output_files : [],
                    outputs: data.outputs || {},
                    elapsed_seconds: data.elapsed_seconds || null,
                    total_score: data.total_score || null,
                    diagnostic_actions: data.diagnostic_actions || [],
                    diagnostic_summary: data.diagnostic_summary || '',
                    quality_warnings: data.quality_warnings || [],
                    company_name: data.company_name || history[idx].company_name,
                    audit_year: data.audit_year || history[idx].audit_year,
                    status: 'completed',
                };
            } else {
                // 兜底：没找到 processing 条目，直接新增
                history.unshift({
                    task_id: data.task_id,
                    task_type: data.task_type || 'audit',
                    company_name: data.company_name || '演示公司',
                    audit_year: data.audit_year || '',
                    output_files: data.output_files || [],
                    outputs: data.outputs || {},
                    elapsed_seconds: data.elapsed_seconds || null,
                    total_score: data.total_score || null,
                    diagnostic_actions: data.diagnostic_actions || [],
                    diagnostic_summary: data.diagnostic_summary || '',
                    quality_warnings: data.quality_warnings || [],
                    status: 'completed',
                    created_at: new Date().toISOString(),
                });
                while (history.length > 10) history.pop();
            }

            localStorage.setItem(key, JSON.stringify(history));
            this.loadChatHistory();
            console.log('[ChatSidebar] 演示结果已更新为 completed:', data.task_id);
        } catch (e) {
            console.error('[ChatSidebar] 保存演示结果失败:', e);
        }
    },

    /** 删除演示条目（用于清洗类演示完成后，后端 task_history 已接管）*/
    removeDemoEntry(taskId) {
        if (!taskId) return;
        try {
            const key = 'opencpai_demo_history';
            const saved = localStorage.getItem(key);
            const history = saved ? JSON.parse(saved) : [];
            const filtered = history.filter(h => h.task_id !== taskId);
            if (filtered.length !== history.length) {
                localStorage.setItem(key, JSON.stringify(filtered));
                this.loadChatHistory();
                console.log('[ChatSidebar] 已删除演示条目:', taskId);
            }
        } catch (e) {
            console.error('[ChatSidebar] 删除演示条目失败:', e);
        }
    },

    /** 获取演示历史条目（格式化为混合列表项）
     *  ⭐ 返回全部 status 的条目。
     *  - 财审/税审演示 (audit-pipeline.js)：不写后端 task_history，必须由 localStorage 完整渲染
 *  - 清洗/现金流演示 (audit-sample-helper.js)：会写后端，完成后调 removeDemoEntry 移除本地条目避免双重显示 */
    _getDemoHistoryItems() {
        try {
            const saved = localStorage.getItem('opencpai_demo_history');
            const history = saved ? JSON.parse(saved) : [];
            return history.map((item, index) => ({
                ...item,
                _type: 'task',
                _source: 'demo',
                _demoIndex: index,
                _isDemo: true,
                summary: item.company_name,
            }));
        } catch {
            return [];
        }
    },

    /** 构建演示历史条目 HTML */
    _buildDemoHistoryItem(item) {
        const taskType = item.task_type || 'audit';
        const isProcessing = item.status === 'processing';
        const icon = this.getTaskTypeIcon(taskType, item.status || 'completed');
        const time = this.formatTime(item.created_at);
        const typeLabel = this.getTypeLabel(taskType);
        const badgeColor = this.getTypeBadgeColor(taskType);
        const companyName = item.company_name || '演示公司';
        const auditYear = this.extractAuditYear(item.audit_year);
        // processing 状态的条目不可点击恢复
        const clickAction = isProcessing ? '' : `ChatSidebar.loadDemoItem(${item._demoIndex})`;
        const cursorClass = isProcessing ? 'opacity-70' : 'cursor-pointer';
        const statusBadge = isProcessing
            ? '<span class="px-1 py-0.5 rounded bg-yellow-500/20 text-yellow-400 text-[10px] leading-none animate-pulse">⏳ 处理中</span>'
            : '<span class="px-1 py-0.5 rounded bg-amber-500/20 text-amber-400 text-[10px] leading-none">演示</span>';

        return `
                    <div class="history-item flex items-center gap-2 px-2 py-2 rounded-lg hover:bg-white/5 transition-colors ${cursorClass} group"
                         ${clickAction ? `onclick="${clickAction}"` : ''}
                         title="${companyName} ${auditYear} (演示)">
                        ${icon}
                        <div class="flex-1 min-w-0">
                            <div class="truncate text-sm text-gray-300">${companyName}</div>
                            <div class="text-xs text-gray-500 flex items-center gap-1 flex-wrap">
                                <span class="px-1 py-0.5 rounded ${badgeColor} text-[10px] leading-none">${typeLabel}</span>
                                ${statusBadge}
                                <span>${auditYear ? auditYear + ' · ' : ''}${time}</span>
                            </div>
                        </div>
                        <div class="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-all">
                            <button onclick="event.stopPropagation(); ChatSidebar.deleteDemoItem(${item._demoIndex})"
                                    class="p-1 hover:bg-white/10 rounded transition-all" title="删除">
                                <svg class="w-3 h-3 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/>
                                </svg>
                            </button>
                        </div>
                    </div>`;
    },

    /** 恢复演示历史条目 */
    loadDemoItem(index) {
        try {
            const saved = localStorage.getItem('opencpai_demo_history');
            const history = saved ? JSON.parse(saved) : [];
            if (index < 0 || index >= history.length) return;

            const item = history[index];
            console.log('[ChatSidebar] 恢复演示记录:', item.company_name);

            // 清空当前消息区
            window.ChatMessages?.clear();

            // 恢复全局 state
            const state = window.ChatPage?.state;
            if (state) {
                state.taskId = item.task_id;
                state.companyName = item.company_name || '';
                state.auditDate = item.audit_year || '';
                state.isProcessing = false;
                state.startTime = null;
                if (state.timerInterval) {
                    clearInterval(state.timerInterval);
                    state.timerInterval = null;
                }
            }

            // 恢复服务模式
            const taskType = item.task_type || 'audit';
            const restoreMode = HistoryCardRegistry.getServiceMode(taskType);
            window.ChatInput?.setServiceMode?.(restoreMode);
            window.ChatInput?.showChatMode?.();

            // 显示任务记录摘要卡
            const typeLabel = this.getTypeLabel(taskType);
            const badgeColor = this.getTypeBadgeColor(taskType);
            const yearText = item.audit_year ? `(${item.audit_year})` : '';

            if (window.ChatMessages?.addMessageHTML) {
                window.ChatMessages.addMessageHTML(`
                    <div class="task-record-card bg-[#1a1f2e] border border-[#2a3040] rounded-xl p-4 my-2">
                        <div class="flex items-center gap-2 mb-2">
                            <span class="text-lg">📋</span>
                            <span class="font-semibold text-gray-200">任务记录</span>
                            <span class="px-2 py-0.5 rounded-full ${badgeColor} text-xs font-medium">${typeLabel}</span>
                            <span class="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-400 text-xs font-medium">演示</span>
                        </div>
                        <div class="text-gray-300 text-sm">
                            <span class="font-medium">${item.company_name}</span>
                            <span class="text-gray-500 ml-1">${yearText}</span>
                        </div>
                        <div class="text-xs text-gray-500 mt-1.5">状态：✅ 已完成</div>
                    </div>`, 'assistant');
            }

            // 构建结果数据并渲染结果卡片（含下载链接）
            const rawOutputFiles = Array.isArray(item.output_files) ? item.output_files : [];
            const auditYears = [...new Set(
                rawOutputFiles.map(f => (f && typeof f === 'object') ? f.year : null).filter(y => y != null)
            )].sort((a, b) => a - b);

            const resultData = {
                status: 'completed',
                task_id: item.task_id,
                company_name: item.company_name,
                audit_year: item.audit_year,
                audit_years: auditYears,
                outputs: item.outputs || {},
                output_files: rawOutputFiles,
                total_score: item.total_score,
                elapsed_seconds: item.elapsed_seconds,
                diagnostic_actions: item.diagnostic_actions || [],
                diagnostic_summary: item.diagnostic_summary || '',
                quality_warnings: item.quality_warnings || [],
            };

            setTimeout(() => {
                this._renderResultCard(resultData, taskType);
                setTimeout(() => window.ChatMessages?.scrollToBottom?.(false), 150);
            }, 200);

            // 通用兜底：滚动到底部
            setTimeout(() => window.ChatMessages?.scrollToBottom?.(false), 500);

            console.log('[ChatSidebar] 已恢复演示记录:', item.task_id);
        } catch (e) {
            console.error('[ChatSidebar] 恢复演示记录失败:', e);
        }
    },

    /** 删除演示历史条目 */
    async deleteDemoItem(index) {
        if (!await ConfirmDialog.danger('确定删除这个演示记录吗？')) return;
        try {
            const key = 'opencpai_demo_history';
            const saved = localStorage.getItem(key);
            const history = saved ? JSON.parse(saved) : [];
            history.splice(index, 1);
            localStorage.setItem(key, JSON.stringify(history));
            this.loadChatHistory();
            console.log('[ChatSidebar] 演示记录已删除');
        } catch (e) {
            console.error('[ChatSidebar] 删除演示记录失败:', e);
        }
    },

    // ========== 删除历史会话（localStorage）==========
    deleteSession(index) {
        try {
            const historyKey = 'opencpai_chat_history';
            const saved = localStorage.getItem(historyKey);
            const history = saved ? JSON.parse(saved) : [];

            if (index >= 0 && index < history.length) {
                history.splice(index, 1);
                localStorage.setItem(historyKey, JSON.stringify(history));
                this.loadChatHistory();
            }
        } catch (e) {
            console.error('Delete session error:', e);
        }
    },

    // ========== 删除历史会话（从后端 API）==========
    async deleteSessionFromAPI(sessionId) {
        if (!await ConfirmDialog.danger('确定删除这个对话记录吗？')) return;

        try {
            const response = await window.utils.fetchWithAuth(`/api/chat-history/${sessionId}`, {
                method: 'DELETE',
            });

            if (response.ok) {
                console.log('[ChatSidebar] 会话已删除:', sessionId);
                this.loadChatHistory();
            } else {
                console.error('[ChatSidebar] 删除会话失败');
            }
        } catch (e) {
            console.error('[ChatSidebar] 删除会话失败:', e);
        }
    },

    // ========== 清空所有历史 ==========
    async clearHistory() {
        if (await ConfirmDialog.warning('确定要清空所有历史对话吗？', '清空')) {
            localStorage.removeItem('opencpai_chat_history');
            this.loadChatHistory();
        }
    },

    // ========== Toast 提示 ==========
    showUpgradeToast() {
        this.closeUserMenu();
        if (window.ChatAuth?.showToast) {
            window.ChatAuth.showToast('💎 付费功能开发中，敬请期待！');
        }
    },

    showComingSoon(feature) {
        this.closeUserMenu();
        if (window.ChatAuth?.showToast) {
            window.ChatAuth.showToast(`🚧 ${feature}功能开发中`);
        }
    },

    // ========== 设置面板 ==========
    openSettingsModal() {
        // 如果已存在则先移除
        this.closeSettingsModal();

        const settings = this.getUserSettings();

        // 创建遮罩层
        const overlay = document.createElement('div');
        overlay.id = 'settingsOverlay';
        overlay.className = 'settings-overlay';
        overlay.onclick = () => this.closeSettingsModal();

        // 创建面板
        const panel = document.createElement('div');
        panel.id = 'settingsPanel';
        panel.className = 'settings-panel';
        panel.onclick = (e) => e.stopPropagation();
        panel.innerHTML = `
            <!-- 头部 -->
            <div class="px-6 py-5 border-b border-white/10 flex items-center justify-between flex-shrink-0">
                <div class="flex items-center gap-4">
                    <div class="w-12 h-12 rounded-full bg-gradient-to-br from-blue-500 to-purple-600 flex items-center justify-center text-white font-bold text-xl shadow-lg shadow-blue-500/30">
                        ${settings.userName ? settings.userName.charAt(0).toUpperCase() : 'C'}
                    </div>
                    <div>
                        <h2 class="text-white font-semibold text-lg">审计配置</h2>
                        <p class="text-zinc-500 text-sm">设置审计任务的默认参数</p>
                    </div>
                </div>
                <button onclick="window.closeSettingsModal()" class="text-zinc-400 hover:text-white transition-colors p-2 hover:bg-white/10 rounded-lg">
                    <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/>
                    </svg>
                </button>
            </div>
            
            <!-- 表单内容（可滚动） -->
            <div class="flex-1 overflow-y-auto p-6 space-y-6">
                <!-- 个人信息分组 -->
                <div class="space-y-4">
                    <h3 class="text-zinc-400 text-xs font-medium uppercase tracking-wider">个人信息</h3>
                    
                    <div>
                        <label class="block text-zinc-300 text-sm mb-2 font-medium">👤 用户名</label>
                        <input type="text" id="settings_userName" 
                            value="${settings.userName || ''}"
                            placeholder="请输入您的姓名"
                            class="w-full px-4 py-3 bg-white/5 border border-white/10 rounded-xl text-white placeholder-zinc-500 focus:outline-none focus:border-blue-500/50 focus:ring-2 focus:ring-blue-500/20 transition-all">
                    </div>
                </div>
                
                <!-- 事务所信息分组 -->
                <div class="space-y-4">
                    <h3 class="text-zinc-400 text-xs font-medium uppercase tracking-wider">事务所信息</h3>
                    
                    <div>
                        <label class="block text-zinc-300 text-sm mb-2 font-medium">🏢 会计师事务所名称</label>
                        <input type="text" id="settings_firmName" 
                            value="${settings.firmName || ''}"
                            placeholder="请输入事务所全称"
                            class="w-full px-4 py-3 bg-white/5 border border-white/10 rounded-xl text-white placeholder-zinc-500 focus:outline-none focus:border-blue-500/50 focus:ring-2 focus:ring-blue-500/20 transition-all">
                    </div>
                </div>
                
                <!-- 审计默认配置分组 -->
                <div class="space-y-4">
                    <h3 class="text-zinc-400 text-xs font-medium uppercase tracking-wider">审计默认配置</h3>
                    
                    <div>
                        <label class="block text-zinc-300 text-sm mb-2 font-medium">📋 默认审计意见类型</label>
                        <select id="settings_reportType" class="dark-select w-full px-4 py-3 rounded-xl border border-white/10 focus:outline-none focus:border-blue-500/50">
                            <option value="标准无保留意见" ${settings.reportType === '标准无保留意见' ? 'selected' : ''}>标准无保留意见</option>
                            <option value="带强调事项段的无保留意见" ${settings.reportType === '带强调事项段的无保留意见' ? 'selected' : ''}>带强调事项段的无保留意见</option>
                            <option value="保留意见" ${settings.reportType === '保留意见' ? 'selected' : ''}>保留意见</option>
                            <option value="否定意见" ${settings.reportType === '否定意见' ? 'selected' : ''}>否定意见</option>
                            <option value="无法表示意见" ${settings.reportType === '无法表示意见' ? 'selected' : ''}>无法表示意见</option>
                        </select>
                    </div>
                    
                    <div>
                        <label class="block text-zinc-300 text-sm mb-2 font-medium">📅 默认审计截止日</label>
                        <input type="text" id="settings_auditDate" 
                            value="${settings.defaultAuditDate || ''}"
                            placeholder="如: 2024/12/31"
                            class="w-full px-4 py-3 bg-white/5 border border-white/10 rounded-xl text-white placeholder-zinc-500 focus:outline-none focus:border-blue-500/50 focus:ring-2 focus:ring-blue-500/20 transition-all">
                        <p class="text-zinc-500 text-xs mt-2">新建审计任务时将自动填入此日期</p>
                    </div>
                </div>
            </div>
            
            <!-- 底部按钮 -->
            <div class="px-6 py-4 border-t border-white/10 flex justify-end gap-3 flex-shrink-0 bg-zinc-900/50">
                <button onclick="window.closeSettingsModal()" 
                    class="px-5 py-2.5 text-zinc-400 hover:text-white hover:bg-white/10 rounded-xl transition-all">
                    取消
                </button>
                <button onclick="window.saveSettingsFromModal()" 
                    class="px-6 py-2.5 bg-gradient-to-r from-blue-600 to-blue-500 hover:from-blue-500 hover:to-blue-400 text-white rounded-xl font-medium transition-all shadow-lg shadow-blue-500/25">
                    保存设置
                </button>
            </div>
        `;

        document.body.appendChild(overlay);
        document.body.appendChild(panel);

        // 触发动画
        requestAnimationFrame(() => {
            overlay.classList.add('active');
            panel.classList.add('active');
        });

        // ESC 关闭
        this._settingsEscHandler = (e) => {
            if (e.key === 'Escape') this.closeSettingsModal();
        };
        document.addEventListener('keydown', this._settingsEscHandler);

        console.log('[ChatSidebar] openSettingsModal opened');
    },

    closeSettingsModal() {
        const overlay = document.getElementById('settingsOverlay');
        const panel = document.getElementById('settingsPanel');

        if (panel) {
            panel.classList.remove('active');
            overlay?.classList.remove('active');
            setTimeout(() => {
                panel.remove();
                overlay?.remove();
            }, 300);
        }

        // 移除ESC事件监听
        if (this._settingsEscHandler) {
            document.removeEventListener('keydown', this._settingsEscHandler);
            this._settingsEscHandler = null;
        }

        console.log('[ChatSidebar] closeSettingsModal closed');
    },

    saveSettingsFromModal() {
        const settings = {
            userName: document.getElementById('settings_userName')?.value.trim() || this.DEFAULT_USER_SETTINGS.userName,
            firmName: document.getElementById('settings_firmName')?.value.trim() || this.DEFAULT_USER_SETTINGS.firmName,
            reportType: document.getElementById('settings_reportType')?.value || this.DEFAULT_USER_SETTINGS.reportType,
            defaultAuditDate: document.getElementById('settings_auditDate')?.value.trim() || this.DEFAULT_USER_SETTINGS.defaultAuditDate
        };
        this.saveUserSettings(settings);
        this.closeSettingsModal();

        // 注意：这里保存的是事务所设置，不是用户个人资料
        // 不应该用设置中的 userName 来更新侧边栏用户显示
        // 侧边栏显示的是登录用户的 nickname，不是事务所联系人名称

        // 显示保存成功提示
        if (window.ChatAuth?.showToast) {
            window.ChatAuth.showToast('✅ 设置已保存');
        }
    }
};

// ========== 编辑个人资料模态框 ==========
function openProfileEditor() {
    // 获取当前用户信息（从多个来源尝试获取）
    let user = { nickname: '', email: '', avatar_url: '' };

    // 来源1: user_info (auth.js 缓存的完整用户信息)
    const cachedUser = localStorage.getItem('user_info');
    if (cachedUser) {
        try {
            user = JSON.parse(cachedUser);
        } catch (e) { }
    }

    // 来源2: opencpai_auth (登录时保存的基本信息)
    if (!user.email) {
        const authData = localStorage.getItem('opencpai_auth');
        if (authData) {
            try {
                const auth = JSON.parse(authData);
                user.email = auth.email || '';
                user.nickname = user.nickname || auth.name || '';
            } catch (e) { }
        }
    }

    const nickname = user.nickname || user.email?.split('@')[0] || '';
    const username = user.email?.split('@')[0] || '';
    const initial = nickname.charAt(0).toUpperCase() || 'U';

    // 统一使用 OpenCPAi 科技风蓝紫渐变色
    const avatarColor = 'from-accent-blue to-accent-purple';

    // 创建模态框
    const overlay = document.createElement('div');
    overlay.id = 'profile-editor-overlay';
    overlay.className = 'fixed inset-0 z-[200] flex items-center justify-center bg-black/80 backdrop-blur-sm';
    overlay.onclick = (e) => { if (e.target === overlay) closeProfileEditor(); };

    overlay.innerHTML = `
        <div class="bg-zinc-900 rounded-2xl w-[400px] max-w-[90vw] shadow-2xl border border-white/10" onclick="event.stopPropagation()">
            <!-- 头部 -->
            <div class="px-6 py-4 border-b border-white/10 flex items-center justify-between">
                <h2 class="text-lg font-semibold text-white">编辑个人资料</h2>
                <button onclick="window.closeProfileEditor()" class="text-gray-400 hover:text-white transition-colors p-1 hover:bg-white/10 rounded">
                    <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/>
                    </svg>
                </button>
            </div>
            
            <!-- 内容 -->
            <div class="p-6">
                <!-- 头像 -->
                <div class="flex justify-center mb-6">
                    <div class="relative">
                        <div id="profile-avatar-preview" class="w-24 h-24 rounded-full bg-gradient-to-br ${avatarColor} flex items-center justify-center text-white font-bold text-3xl shadow-lg">
                            ${initial}
                        </div>
                        <button onclick="window.showComingSoon('上传头像')" class="absolute bottom-0 right-0 w-8 h-8 bg-zinc-700 hover:bg-zinc-600 rounded-full flex items-center justify-center border-2 border-zinc-900 transition-colors">
                            <svg class="w-4 h-4 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z"/>
                                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 13a3 3 0 11-6 0 3 3 0 016 0z"/>
                            </svg>
                        </button>
                    </div>
                </div>
                
                <!-- 显示名称 -->
                <div class="mb-4">
                    <label class="block text-xs text-gray-500 mb-1.5 px-1">显示名称</label>
                    <input id="profile-nickname" type="text" value="${nickname}" placeholder="输入显示名称"
                        class="w-full px-4 py-3 bg-zinc-800 border border-white/10 rounded-xl text-white placeholder-gray-500 focus:outline-none focus:border-teal-500/50 focus:ring-1 focus:ring-teal-500/30 transition-all">
                </div>
                
                <!-- 用户名 -->
                <div class="mb-6">
                    <label class="block text-xs text-gray-500 mb-1.5 px-1">用户名</label>
                    <input id="profile-username" type="text" value="${username}" placeholder="输入用户名"
                        class="w-full px-4 py-3 bg-zinc-800 border border-white/10 rounded-xl text-white placeholder-gray-500 focus:outline-none focus:border-teal-500/50 focus:ring-1 focus:ring-teal-500/30 transition-all">
                </div>
                
                <!-- 提示 -->
                <p class="text-xs text-gray-500 mb-6 px-1">个人资料有助于他人识别你的身份。你的姓名和用户名也将用于 OpenCPAi 应用。</p>
            </div>
            
            <!-- 底部按钮 -->
            <div class="px-6 py-4 border-t border-white/10 flex justify-end gap-3">
                <button onclick="window.closeProfileEditor()" 
                    class="px-4 py-2 text-sm text-gray-400 hover:text-white hover:bg-white/5 rounded-lg transition-colors">
                    取消
                </button>
                <button onclick="window.saveProfile()" 
                    class="px-5 py-2 text-sm bg-white text-black font-medium rounded-lg hover:bg-gray-200 transition-colors">
                    保存
                </button>
            </div>
        </div>
    `;

    document.body.appendChild(overlay);

    // 聚焦到名称输入框
    setTimeout(() => {
        document.getElementById('profile-nickname')?.focus();
    }, 100);
}

function closeProfileEditor() {
    const overlay = document.getElementById('profile-editor-overlay');
    if (overlay) overlay.remove();
}

async function saveProfile() {
    const nickname = document.getElementById('profile-nickname')?.value?.trim();
    const username = document.getElementById('profile-username')?.value?.trim();

    if (!nickname) {
        alert('请输入显示名称');
        return;
    }

    // 获取保存按钮，显示加载状态
    const saveBtn = document.querySelector('#profile-editor-overlay button[onclick="window.saveProfile()"]');
    const originalText = saveBtn?.textContent;
    if (saveBtn) {
        saveBtn.disabled = true;
        saveBtn.textContent = '保存中...';
    }

    try {
        // 调用后端 API 保存用户信息
        if (window.settings?.updateProfile) {
            await window.settings.updateProfile(nickname, null); // avatar_url 暂时不传
        }

        // 更新页面显示
        const sidebarName = document.getElementById('sidebar-user-name');
        const menuName = document.getElementById('menu-user-name');
        const sidebarAvatar = document.getElementById('sidebar-user-avatar');
        const menuAvatar = document.getElementById('menu-user-avatar');
        const initial = nickname.charAt(0).toUpperCase();

        if (sidebarName) sidebarName.textContent = nickname;
        if (menuName) menuName.textContent = nickname;

        // 只有没有头像图片时才更新首字母
        if (sidebarAvatar && !sidebarAvatar.querySelector('img')) {
            sidebarAvatar.textContent = initial;
        }
        if (menuAvatar && !menuAvatar.querySelector('img')) {
            menuAvatar.textContent = initial;
        }

        // 更新本地缓存（使用统一的 user_info key）
        const cachedUser = localStorage.getItem('user_info');
        if (cachedUser) {
            try {
                const user = JSON.parse(cachedUser);
                user.nickname = nickname;
                user._cached_at = Date.now(); // 更新缓存时间
                localStorage.setItem('user_info', JSON.stringify(user));
            } catch (e) {
                console.warn('[ChatSidebar] 更新用户缓存失败:', e);
            }
        }

        closeProfileEditor();

        // 显示保存成功提示
        const toast = document.createElement('div');
        toast.className = 'fixed bottom-4 left-1/2 -translate-x-1/2 px-4 py-2 bg-teal-600 text-white text-sm rounded-lg shadow-lg z-[300]';
        toast.textContent = '✓ 资料已保存';
        document.body.appendChild(toast);
        setTimeout(() => toast.remove(), 2000);

    } catch (error) {
        console.error('[ChatSidebar] 保存用户资料失败:', error);
        alert('保存失败: ' + (error.message || '请稍后重试'));
    } finally {
        // 恢复按钮状态
        if (saveBtn) {
            saveBtn.disabled = false;
            saveBtn.textContent = originalText;
        }
    }
}

// ========== 全局函数（向后兼容） ==========
window.toggleUserMenu = () => ChatSidebar.toggleUserMenu();
window.closeUserMenu = () => ChatSidebar.closeUserMenu();
window.showUpgradeToast = () => ChatSidebar.showUpgradeToast();
window.showComingSoon = (feature) => ChatSidebar.showComingSoon(feature);
window.openSettingsModal = () => ChatSidebar.openSettingsModal();
window.closeSettingsModal = () => ChatSidebar.closeSettingsModal();
window.saveSettingsFromModal = () => ChatSidebar.saveSettingsFromModal();
window.openProfileEditor = openProfileEditor;
window.closeProfileEditor = closeProfileEditor;
window.saveProfile = saveProfile;

// ========== 暴露到全局 ==========
if (typeof window !== 'undefined') {
    window.ChatSidebar = ChatSidebar;
}
