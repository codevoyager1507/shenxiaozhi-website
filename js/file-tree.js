/**
 * OpenCPAi 文件树组件
 * file-tree.js
 * ================================
 * 桌面端专属：递归渲染文件夹结构
 * 支持展开/折叠、文件类型图标、右键菜单
 * ================================
 */

const FileTree = {
    // ========== 状态 ==========
    expandedPaths: new Set(),  // 已展开的路径
    selectedPath: null,        // 当前选中的路径
    currentWorkspace: null,    // 当前工作区

    // ========== 文件图标 ==========
    ICONS: {
        // 文件夹
        folder: `<svg class="w-4 h-4 text-yellow-400" fill="currentColor" viewBox="0 0 20 20"><path d="M2 6a2 2 0 012-2h5l2 2h5a2 2 0 012 2v6a2 2 0 01-2 2H4a2 2 0 01-2-2V6z"/></svg>`,
        folderOpen: `<svg class="w-4 h-4 text-yellow-400" fill="currentColor" viewBox="0 0 20 20"><path fill-rule="evenodd" d="M2 6a2 2 0 012-2h4l2 2h4a2 2 0 012 2v1H8a3 3 0 00-3 3v1.5a1.5 1.5 0 01-3 0V6z" clip-rule="evenodd"/><path d="M6 12a2 2 0 012-2h8a2 2 0 012 2v2a2 2 0 01-2 2H2h2a2 2 0 002-2v-2z"/></svg>`,

        // 文档
        excel: `<svg class="w-4 h-4 text-green-500" viewBox="0 0 24 24" fill="currentColor"><path d="M14,2H6A2,2 0 0,0 4,4V20A2,2 0 0,0 6,22H18A2,2 0 0,0 20,20V8L14,2M18,20H6V4H13V9H18V20M12.9,14.5L15.8,19H14L12,15.6L10,19H8.2L11.1,14.5L8.2,10H10L12,13.4L14,10H15.8L12.9,14.5Z"/></svg>`,
        pdf: `<svg class="w-4 h-4 text-red-500" viewBox="0 0 24 24" fill="currentColor"><path d="M14,2H6A2,2 0 0,0 4,4V20A2,2 0 0,0 6,22H18A2,2 0 0,0 20,20V8L14,2M13,9V3.5L18.5,9H13M10.5,11C11.33,11 12,11.67 12,12.5V13.5C12,14.33 11.33,15 10.5,15H9.5V17H8V11H10.5M10.5,13.5H9.5V12.5H10.5V13.5M14.5,11C15.33,11 16,11.67 16,12.5V15.5C16,16.33 15.33,17 14.5,17H12.5V11H14.5M14.5,15.5H14V12.5H14.5V15.5M17,11H20V12.5H18.5V13.5H19.5V15H18.5V17H17V11Z"/></svg>`,
        word: `<svg class="w-4 h-4 text-blue-500" viewBox="0 0 24 24" fill="currentColor"><path d="M14,2H6A2,2 0 0,0 4,4V20A2,2 0 0,0 6,22H18A2,2 0 0,0 20,20V8L14,2M15.5,17L13.5,12L11.5,17H10L8,11H9.5L10.75,15L12.75,10H14.25L16.25,15L17.5,11H19L17,17H15.5M13,9V3.5L18.5,9H13Z"/></svg>`,

        // 默认
        file: `<svg class="w-4 h-4 text-gray-400" fill="currentColor" viewBox="0 0 20 20"><path fill-rule="evenodd" d="M4 4a2 2 0 012-2h4.586A2 2 0 0112 2.586L15.414 6A2 2 0 0116 7.414V16a2 2 0 01-2 2H6a2 2 0 01-2-2V4z" clip-rule="evenodd"/></svg>`,
    },

    /**
     * 获取文件图标
     */
    getIcon(item) {
        if (item.type === 'folder') {
            return this.expandedPaths.has(item.path) ? this.ICONS.folderOpen : this.ICONS.folder;
        }

        const ext = item.extension?.toLowerCase() || '';
        if (['.xlsx', '.xls'].includes(ext)) return this.ICONS.excel;
        if (ext === '.pdf') return this.ICONS.pdf;
        if (['.doc', '.docx'].includes(ext)) return this.ICONS.word;
        return this.ICONS.file;
    },

    // ========== 渲染方法 ==========

    /**
     * 渲染工作区面板（桌面端专属）
     */
    async renderWorkspacePanel(containerId) {
        const container = document.getElementById(containerId);
        if (!container) return;

        // 获取工作区列表
        const workspaces = await Platform.getWorkspaces();

        container.innerHTML = `
            <!-- 工作区头部 -->
            <div class="flex items-center justify-between px-2 py-2 border-b border-white/5">
                <span class="text-xs text-gray-400 uppercase tracking-wider">工作区</span>
                <button onclick="FileTree.addWorkspace()" 
                    class="p-1 rounded hover:bg-white/10 text-gray-400 hover:text-white transition-colors"
                    title="添加工作区">
                    <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 4v16m8-8H4"/>
                    </svg>
                </button>
            </div>
            
            <!-- 工作区列表 -->
            <div id="workspace-list" class="py-1">
                ${workspaces.length === 0 ? `
                    <div class="px-3 py-4 text-center">
                        <div class="text-gray-500 text-sm mb-2">暂无工作区</div>
                        <button onclick="FileTree.addWorkspace()"
                            class="text-xs text-accent-blue hover:underline">
                            + 添加文件夹
                        </button>
                    </div>
                ` : workspaces.map(ws => this.renderWorkspaceItem(ws)).join('')}
            </div>
            
            <!-- 文件树区域 -->
            <div id="file-tree-content" class="border-t border-white/5 mt-1 pt-1 hidden">
                <div id="file-tree-items" class="py-1"></div>
            </div>
        `;
    },

    /**
     * 渲染单个工作区项
     */
    renderWorkspaceItem(workspace) {
        const isActive = this.currentWorkspace?.root_path === workspace.root_path;
        const isExpanded = isActive && !document.getElementById('file-tree-content')?.classList.contains('hidden');
        const name = workspace.name || workspace.root_path.split(/[/\\]/).pop();

        return `
            <div class="workspace-item group"
                data-path="${workspace.root_path}">
                <div class="flex items-center gap-2 px-2 py-1.5 rounded-lg cursor-pointer
                    ${isActive ? 'bg-white/10' : 'hover:bg-white/5'} transition-colors"
                    onclick="FileTree.toggleWorkspace('${workspace.root_path.replace(/\\/g, '\\\\')}')"
                    oncontextmenu="FileTree.showWorkspaceMenu(event, '${workspace.root_path.replace(/\\/g, '\\\\')}')">
                    
                    <!-- 展开/收起箭头 -->
                    <span class="w-4 h-4 flex items-center justify-center text-gray-500 transform transition-transform ${isExpanded ? 'rotate-90' : ''}">
                        <svg class="w-3 h-3" fill="currentColor" viewBox="0 0 20 20">
                            <path fill-rule="evenodd" d="M7.293 14.707a1 1 0 010-1.414L10.586 10 7.293 6.707a1 1 0 011.414-1.414l4 4a1 1 0 010 1.414l-4 4a1 1 0 01-1.414 0z" clip-rule="evenodd"/>
                        </svg>
                    </span>
                    
                    <svg class="w-4 h-4 ${isActive ? 'text-accent-blue' : 'text-yellow-400'}" fill="currentColor" viewBox="0 0 20 20">
                        <path d="M2 6a2 2 0 012-2h5l2 2h5a2 2 0 012 2v6a2 2 0 01-2 2H4a2 2 0 01-2-2V6z"/>
                    </svg>
                    <span class="text-sm text-gray-200 truncate flex-1">${name}</span>
                    <button onclick="event.stopPropagation(); FileTree.removeWorkspace('${workspace.root_path.replace(/\\/g, '\\\\')}')"
                        class="p-1 rounded opacity-0 group-hover:opacity-100 hover:bg-white/10 text-gray-400 hover:text-red-400 transition-all"
                        title="移除工作区">
                        <svg class="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/>
                        </svg>
                    </button>
                </div>
            </div>
        `;
    },

    /**
     * 渲染文件树
     */
    async renderFileTree(items, containerId = 'file-tree-items', level = 0) {
        const container = document.getElementById(containerId);
        if (!container) return;

        if (!items || items.length === 0) {
            container.innerHTML = `<div class="px-3 py-2 text-gray-500 text-sm">空文件夹</div>`;
            return;
        }

        container.innerHTML = items.map(item => this.renderTreeItem(item, level)).join('');
    },

    /**
     * 渲染单个文件/文件夹项
     */
    renderTreeItem(item, level = 0) {
        const isExpanded = this.expandedPaths.has(item.path);
        const isSelected = this.selectedPath === item.path;
        const indent = level * 12;

        return `
            <div class="tree-item" data-path="${item.path}" data-type="${item.type}">
                <div class="flex items-center gap-1 px-2 py-1 rounded cursor-pointer
                    ${isSelected ? 'bg-accent-blue/20 text-white' : 'hover:bg-white/5 text-gray-300'}
                    transition-colors group"
                    style="padding-left: ${8 + indent}px"
                    onclick="FileTree.handleItemClick('${item.path.replace(/\\/g, '\\\\')}', '${item.type}')"
                    ondblclick="FileTree.handleItemDblClick('${item.path.replace(/\\/g, '\\\\')}', '${item.type}')"
                    oncontextmenu="FileTree.showContextMenu(event, '${item.path.replace(/\\/g, '\\\\')}', '${item.type}')">
                    
                    <!-- 展开/折叠箭头 -->
                    ${item.type === 'folder' ? `
                        <span class="w-4 h-4 flex items-center justify-center text-gray-500 transform transition-transform ${isExpanded ? 'rotate-90' : ''}">
                            <svg class="w-3 h-3" fill="currentColor" viewBox="0 0 20 20">
                                <path fill-rule="evenodd" d="M7.293 14.707a1 1 0 010-1.414L10.586 10 7.293 6.707a1 1 0 011.414-1.414l4 4a1 1 0 010 1.414l-4 4a1 1 0 01-1.414 0z" clip-rule="evenodd"/>
                            </svg>
                        </span>
                    ` : `<span class="w-4"></span>`}
                    
                    <!-- 图标 -->
                    ${this.getIcon(item)}
                    
                    <!-- 文件名 -->
                    <span class="text-sm truncate flex-1">${item.name}</span>
                    
                    <!-- 大小（文件） -->
                    ${item.type === 'file' && item.size ? `
                        <span class="text-xs text-gray-500 opacity-0 group-hover:opacity-100 transition-opacity">
                            ${this.formatSize(item.size)}
                        </span>
                    ` : ''}
                </div>
                
                <!-- 子项容器 -->
                ${item.type === 'folder' && isExpanded ? `
                    <div class="tree-children" id="tree-children-${this.pathToId(item.path)}">
                        <!-- 子项将动态加载 -->
                    </div>
                ` : ''}
            </div>
        `;
    },

    // ========== 事件处理 ==========

    /**
     * 添加工作区
     */
    async addWorkspace() {
        if (!Platform.isDesktop()) return;

        const result = await Platform.openFolderDialog();
        if (result.path) {
            await Platform.addWorkspace(result.path);
            await this.renderWorkspacePanel('workspace-panel');
            await this.selectWorkspace(result.path);
        }
    },

    /**
     * 移除工作区
     */
    async removeWorkspace(path) {
        if (!Platform.isDesktop()) return;

        await Platform.removeWorkspace(path);
        if (this.currentWorkspace?.root_path === path) {
            this.currentWorkspace = null;
            document.getElementById('file-tree-content')?.classList.add('hidden');
        }
        await this.renderWorkspacePanel('workspace-panel');
    },

    /**
     * 切换工作区展开/收起
     */
    async toggleWorkspace(path) {
        if (!Platform.isDesktop()) return;

        const fileTreeContent = document.getElementById('file-tree-content');
        const isCurrentWorkspace = this.currentWorkspace?.root_path === path;
        const isExpanded = isCurrentWorkspace && !fileTreeContent?.classList.contains('hidden');

        if (isExpanded) {
            // 收起当前工作区
            fileTreeContent?.classList.add('hidden');

            // 更新箭头方向
            const workspaceItem = document.querySelector(`.workspace-item[data-path="${CSS.escape(path)}"]`);
            const arrow = workspaceItem?.querySelector('span.transform');
            if (arrow) {
                arrow.classList.remove('rotate-90');
            }
        } else {
            // 展开/切换工作区
            await this.selectWorkspace(path);
        }
    },

    /**
     * 选择工作区（展开并加载文件树）
     */
    async selectWorkspace(path) {
        if (!Platform.isDesktop()) return;

        this.currentWorkspace = { root_path: path };
        this.expandedPaths.clear();
        this.expandedPaths.add(path);

        // 更新工作区列表高亮和箭头
        document.querySelectorAll('.workspace-item > div').forEach(el => {
            el.classList.remove('bg-white/10');
            el.classList.add('hover:bg-white/5');
            // 重置所有箭头
            const arrow = el.querySelector('span.transform');
            if (arrow) {
                arrow.classList.remove('rotate-90');
            }
        });

        // 高亮并旋转当前工作区的箭头
        const currentItem = document.querySelector(`.workspace-item[data-path="${CSS.escape(path)}"] > div`);
        if (currentItem) {
            currentItem.classList.add('bg-white/10');
            currentItem.classList.remove('hover:bg-white/5');
            const arrow = currentItem.querySelector('span.transform');
            if (arrow) {
                arrow.classList.add('rotate-90');
            }
        }

        // 加载文件树
        const result = await Platform.listFiles(path);
        if (result.success) {
            document.getElementById('file-tree-content')?.classList.remove('hidden');
            await this.renderFileTree(result.items || result.files);
        }
    },

    /**
     * 处理项目点击（点击文件夹名称也能展开/收起，点击文件触发预览）
     */
    async handleItemClick(path, type) {
        this.selectedPath = path;

        // 更新选中样式
        document.querySelectorAll('.tree-item > div').forEach(el => {
            el.classList.remove('bg-accent-blue/20', 'text-white');
            el.classList.add('text-gray-300');
        });
        const selectedItem = document.querySelector(`.tree-item[data-path="${CSS.escape(path)}"] > div`);
        if (selectedItem) {
            selectedItem.classList.add('bg-accent-blue/20', 'text-white');
            selectedItem.classList.remove('text-gray-300');
        }

        // 如果是文件夹，展开/收起
        if (type === 'folder') {
            await this.toggleFolder(path);
        } else if (type === 'file') {
            // ⭐ 如果是文件，触发文件预览
            if (window.FilePreview) {
                const fileName = path.split(/[/\\]/).pop();
                window.FilePreview.open(path, fileName);
            }
        }
    },

    /**
     * 切换文件夹展开/折叠（VS Code 风格）
     */
    async toggleFolder(path) {
        console.log('[FileTree] toggleFolder 被调用:', path);

        // 查找树项元素 - 使用更精确的选择器
        const treeItem = document.querySelector(`.tree-item[data-path="${CSS.escape(path)}"]`);
        if (!treeItem) {
            console.error('[FileTree] 找不到树项:', path);
            return;
        }

        const isExpanded = this.expandedPaths.has(path);
        const childrenContainerId = `tree-children-${this.pathToId(path)}`;
        let childrenContainer = document.getElementById(childrenContainerId);

        // 找到行容器
        const itemRow = treeItem.querySelector(':scope > div');
        if (!itemRow) {
            console.error('[FileTree] 找不到行容器');
            return;
        }

        // 找到箭头元素（第一个带有 transform 类的 span）
        const arrow = itemRow.querySelector('span.transform');

        console.log('[FileTree] toggleFolder 状态:', {
            path,
            isExpanded,
            hasArrow: !!arrow,
            hasContainer: !!childrenContainer,
            arrowClasses: arrow?.className
        });

        if (isExpanded) {
            // === 收起文件夹 ===
            console.log('[FileTree] 收起文件夹');
            this.expandedPaths.delete(path);

            // 移除子容器
            if (childrenContainer) {
                childrenContainer.remove();
                console.log('[FileTree] 已移除子容器');
            }

            // 旋转箭头回原位
            if (arrow) {
                arrow.classList.remove('rotate-90');
                console.log('[FileTree] 箭头已复位');
            }

            // 更新文件夹图标为关闭状态
            this.updateFolderIcon(itemRow, false);

        } else {
            // === 展开文件夹 ===
            console.log('[FileTree] 展开文件夹');
            this.expandedPaths.add(path);

            // 旋转箭头指向下
            if (arrow) {
                arrow.classList.add('rotate-90');
                console.log('[FileTree] 箭头已旋转, 当前类:', arrow.className);
            } else {
                console.error('[FileTree] 找不到箭头元素！');
            }

            // 更新文件夹图标为打开状态
            this.updateFolderIcon(itemRow, true);

            // 创建子容器
            if (!childrenContainer) {
                childrenContainer = document.createElement('div');
                childrenContainer.className = 'tree-children';
                childrenContainer.id = childrenContainerId;
                treeItem.appendChild(childrenContainer);
                console.log('[FileTree] 已创建子容器:', childrenContainerId);
            }

            // 计算缩进
            const nextLevel = this.getLevel(path) + 1;
            const indent = 8 + nextLevel * 12;

            // 显示加载中
            childrenContainer.innerHTML = `
                <div class="px-3 py-1 text-gray-500 text-xs" style="padding-left: ${indent}px">
                    加载中...
                </div>
            `;

            // 异步加载子项
            try {
                console.log('[FileTree] 开始加载子项...');
                const result = await Platform.listFiles(path);
                console.log('[FileTree] Platform.listFiles 结果:', result);

                if (result.success) {
                    const items = result.items || result.files || [];
                    console.log('[FileTree] 子项数量:', items.length);

                    if (items.length === 0) {
                        childrenContainer.innerHTML = `
                            <div class="px-3 py-1 text-gray-500 text-xs" style="padding-left: ${indent}px">
                                (空文件夹)
                            </div>
                        `;
                    } else {
                        const html = items.map(item =>
                            this.renderTreeItem(item, nextLevel)
                        ).join('');
                        childrenContainer.innerHTML = html;
                        console.log('[FileTree] 子项已渲染');
                    }
                } else {
                    console.error('[FileTree] 加载失败:', result.error);
                    childrenContainer.innerHTML = `
                        <div class="px-3 py-1 text-red-400 text-xs" style="padding-left: ${indent}px">
                            加载失败: ${result.error || '未知错误'}
                        </div>
                    `;
                }
            } catch (error) {
                console.error('[FileTree] 加载子项异常:', error);
                childrenContainer.innerHTML = `
                    <div class="px-3 py-1 text-red-400 text-xs" style="padding-left: ${indent}px">
                        加载失败: ${error.message || '未知错误'}
                    </div>
                `;
            }
        }
    },

    /**
     * 更新文件夹图标（打开/关闭状态）
     */
    updateFolderIcon(itemRow, isOpen) {
        if (!itemRow) return;

        // 找到文件夹图标（黄色的 SVG）
        const folderIcon = itemRow.querySelector('svg.text-yellow-400, svg.text-yellow-500');
        if (folderIcon) {
            folderIcon.outerHTML = isOpen ? this.ICONS.folderOpen : this.ICONS.folder;
        }
    },

    /**
     * 处理双击
     */
    async handleItemDblClick(path, type) {
        if (type === 'file') {
            // 双击文件：在资源管理器中打开
            await Platform.openInExplorer(path);
        }
    },

    /**
     * 检查登录状态，未登录则弹出登录框
     * @param {Function} action - 需要执行的操作
     * @returns {boolean} - 是否已登录
     */
    requireLogin(action) {
        const token = window.utils?.getToken();

        // 调试日志
        console.log('[FileTree] requireLogin 检查:');
        console.log('  - window.utils 存在:', !!window.utils);
        console.log('  - token:', token ? token.substring(0, 20) + '...' : 'null');

        // 如果没有 token，说明未登录
        if (!token) {
            console.log('[FileTree] 用户未登录 (无token)，弹出登录框');
            if (window.utils?.showToast) {
                window.utils.showToast('请先登录后再执行此操作', 'warning');
            }
            if (typeof window.openAuthModal === 'function') {
                window.openAuthModal('login');
            } else {
                console.warn('[FileTree] 找不到 openAuthModal 函数');
            }
            return false;
        }

        // 检查 token 是否过期
        const isExpired = window.utils?.isTokenExpired ? window.utils.isTokenExpired(token) : false;
        console.log('  - isExpired:', isExpired);

        if (isExpired) {
            console.log('[FileTree] Token已过期，弹出登录框');
            if (window.utils?.showToast) {
                window.utils.showToast('登录已过期，请重新登录', 'warning');
            }
            if (typeof window.openAuthModal === 'function') {
                window.openAuthModal('login');
            }
            return false;
        }

        // 已登录，执行操作
        console.log('[FileTree] 用户已登录，执行操作');
        if (action && typeof action === 'function') {
            action();
        }
        return true;
    },

    /**
     * 显示右键菜单
     */
    showContextMenu(event, path, type) {
        event.preventDefault();
        event.stopPropagation();

        // 移除已有菜单
        this.hideContextMenu();

        const menu = document.createElement('div');
        menu.id = 'file-tree-context-menu';
        menu.className = 'fixed z-50 bg-gray-800 border border-white/10 rounded-lg shadow-xl py-1 min-w-[180px]';
        menu.style.left = event.clientX + 'px';
        menu.style.top = event.clientY + 'px';

        // 📌 需要登录的操作使用 requireLogin 包装
        const menuItems = type === 'folder' ? [
            { icon: '📋', label: '复制路径', action: () => this.copyPath(path) },
            { icon: '📂', label: '在资源管理器中打开', action: () => Platform.openInExplorer(path) },
            { divider: true },
            { icon: '🔍', label: '预审检查', action: () => this.requireLogin(() => this.startPipelineFromFolder(path, 'preaudit')), requiresAuth: true, tag: '1点' },
            { icon: '📋', label: '生成财审底稿', action: () => this.requireLogin(() => this.startPipelineFromFolder(path, 'audit')), requiresAuth: true, tag: '1点' },
            { icon: '💰', label: '生成税审底稿', action: () => this.requireLogin(() => this.startPipelineFromFolder(path, 'tax')), requiresAuth: true, tag: '1点' },
            { icon: '📋💰', label: '财税联审', action: () => this.requireLogin(() => this.startPipelineFromFolder(path, 'audit_and_tax')), requiresAuth: true, tag: '1点' },
            { icon: '🏢', label: '总分合并财审', action: () => this.requireLogin(() => this.startPipelineFromFolder(path, 'consolidation')), requiresAuth: true, tag: '1点' },
            { icon: '🔬', label: '研发费辅助台账', action: () => this.requireLogin(() => this.startPipelineFromFolder(path, 'rd')), requiresAuth: true, tag: '1点' },
            { icon: '📐', label: '报告排版', action: () => this.requireLogin(() => this.startPipelineFromFolder(path, 'report_layout')), requiresAuth: true, tag: '1点' },
        ] : [
            { icon: '📋', label: '复制路径', action: () => this.copyPath(path) },
            { icon: '📂', label: '在资源管理器中打开', action: () => Platform.openInExplorer(path) },
            { divider: true },
            { icon: '🔍', label: '识别文件类型', action: () => this.requireLogin(() => this.classifyFile(path)), requiresAuth: true, tag: '🆓' },
            { icon: '🧹', label: '智能清洗(自动识别)', action: () => this.requireLogin(() => this.cleanFile(path)), requiresAuth: true, tag: '🆓' },
            { divider: true },
            { icon: '📊', label: '清洗余额表', action: () => this.requireLogin(() => this.cleanFileAs(path, 'balance')), requiresAuth: true, tag: '🆓' },
            { icon: '📝', label: '清洗序时账', action: () => this.requireLogin(() => this.cleanFileAs(path, 'journal')), requiresAuth: true, tag: '🆓' },
            { icon: '📈', label: '清洗财务报表', action: () => this.requireLogin(() => this.cleanFileAs(path, 'statement')), requiresAuth: true, tag: '🆓' },
            { icon: '🔄', label: '明细账转余额表', action: () => this.requireLogin(() => this.cleanFileAs(path, 'ledger_to_tb')), requiresAuth: true, tag: '🆓' },
        ];

        // 生成菜单HTML，每个按钮有唯一ID
        let buttonIndex = 0;
        menu.innerHTML = menuItems.map((item, idx) => {
            if (item.divider) {
                return `<div class="border-t border-white/10 my-1"></div>`;
            }
            const btnId = `ctx-menu-btn-${buttonIndex++}`;
            const tagHtml = item.tag
                ? (item.tag === '🆓'
                    ? '<span class="ml-auto text-[10px] px-1.5 py-0.5 rounded bg-green-500/20 text-green-400">🆓免费</span>'
                    : `<span class="ml-auto text-[10px] px-1.5 py-0.5 rounded bg-yellow-500/15 text-yellow-500/80">${item.tag}</span>`)
                : '';
            if (item.disabled) {
                return `
                    <div id="${btnId}" class="w-full px-3 py-2 text-left text-sm text-gray-500 flex items-center gap-2 cursor-not-allowed"
                        title="敬请期待"
                        data-action="${item.label}">
                        <span class="opacity-50">${item.icon}</span>
                        <span>${item.label}</span>
                        ${tagHtml}
                    </div>
                `;
            }
            return `
                <button id="${btnId}" class="w-full px-3 py-2 text-left text-sm text-gray-200 hover:bg-white/10 flex items-center gap-2 transition-colors"
                    data-action="${item.label}">
                    <span>${item.icon}</span>
                    <span>${item.label}</span>
                    ${tagHtml}
                </button>
            `;
        }).join('');

        document.body.appendChild(menu);

        // 绑定点击事件 - 使用简单的索引匹配
        let btnIdx = 0;
        menuItems.forEach((item) => {
            if (item.divider) return;
            const btn = document.getElementById(`ctx-menu-btn-${btnIdx++}`);
            if (btn && item.action && !item.disabled) {
                btn.onclick = (e) => {
                    e.stopPropagation();
                    console.log('[FileTree] 菜单点击:', item.label);
                    item.action();
                    this.hideContextMenu();
                };
            }
        });

        // 点击其他地方关闭菜单
        setTimeout(() => {
            document.addEventListener('click', this.hideContextMenu, { once: true });
        }, 10);
    },

    /**
     * 隐藏右键菜单
     */
    hideContextMenu() {
        const menu = document.getElementById('file-tree-context-menu');
        if (menu) {
            menu.remove();
        }
    },

    /**
     * 复制路径到剪贴板
     */
    async copyPath(path) {
        try {
            await navigator.clipboard.writeText(path);
            // 显示提示
            this.showToast('已复制路径');
        } catch (e) {
            console.error('复制失败:', e);
        }
    },

    /**
     * 将路径插入到对话框并添加提示
     */
    insertPathToChat(path, prompt) {
        const chatInput = document.getElementById('messageInput');
        if (chatInput) {
            chatInput.value = `${prompt}\n路径: ${path}`;
            chatInput.focus();
            // 触发 input 事件以更新状态
            chatInput.dispatchEvent(new Event('input', { bubbles: true }));
            // 自动发送
            if (window.ChatInput?.handleSend) {
                window.ChatInput.handleSend();
            }
        }
    },

    /**
     * ⭐ 从本地文件夹启动流水线（预审/财审/税审）
     * 
     * 完整流程：
     * 1. 调用 /api/import-local-folder 扫描+复制+分类
     * 2. 设置 ChatState（taskId, uploadedFiles, serviceMode）
     * 3. 显示文件卡片确认UI（同Web端流程）
     * 4. 用户确认后启动 run-hybrid-pipeline
     * 
     * @param {string} folderPath - 本地文件夹路径
     * @param {'preaudit'|'audit'|'tax'|'rd'|'report_layout'} serviceMode - 服务模式
     */
    async startPipelineFromFolder(folderPath, serviceMode) {
        const modeLabels = {
            preaudit: '🔍 预审检查',
            audit: '📋 财审底稿',
            tax: '💰 税审底稿',
            audit_and_tax: '📋💰 财税联审',
            rd: '🔬 研发费辅助台账',
            report_layout: '📐 报告排版',
            consolidation: '🏢 总分合并财审',
        };
        const label = modeLabels[serviceMode] || modeLabels.audit;
        const folderName = folderPath.split(/[\\/]/).pop();

        // 切换到聊天模式
        if (window.ChatInput?.showChatMode) {
            window.ChatInput.showChatMode();
        }

        // 设置服务模式（同步输入栏药丸按钮状态）
        if (window.ChatInput?.setServiceMode) {
            window.ChatInput.setServiceMode(serviceMode);
        }

        // 切换侧边栏到历史记录面板（避免遮挡聊天区）
        if (window.SidebarPanels?.switchTo) {
            window.SidebarPanels.switchTo('history');
        }

        // 添加用户消息
        if (window.ChatMessages?.addMessage) {
            window.ChatMessages.addMessage(
                `${label}\n📂 项目文件夹: ${folderName}`,
                'user'
            );
        }

        // 显示加载提示
        if (window.ChatMessages?.addMessage) {
            window.ChatMessages.addMessage('📂 正在扫描文件夹并识别文件类型...', 'assistant');
        }

        try {
            let data;

            // 桌面端局域网/云端模式：通过 pywebview 桥接在客户端侧读取文件再上传
            // 本地模式或非桌面端：直接调用 import-local-folder（服务器本地读取）
            const useBridge = window.pywebview?.api?.import_folder_via_upload;
            if (useBridge) {
                console.log('[FileTree] 使用 pywebview 桥接上传文件夹');
                const result = await window.pywebview.api.import_folder_via_upload({ folder_path: folderPath });
                if (!result.success) {
                    throw new Error(result.error || '文件夹导入失败');
                }
                data = result.data;
            } else {
                // 非桌面端或本地模式：直接调用后端 API
                const response = await window.utils.fetchWithAuth('/api/import-local-folder', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ folder_path: folderPath }),
                });

                if (!response.ok) {
                    const err = await response.json().catch(() => ({}));
                    throw new Error(err.detail || window.utils.friendlyHttpError(response.status));
                }

                data = await response.json();
            }

            console.log('[FileTree] 本地文件夹导入结果:', data);

            // 设置 ChatState
            const state = window.ChatState?.state || window.ChatPage?.state;
            if (state) {
                state.taskId = data.task_id;
                state.serviceMode = serviceMode;
                state.uploadedFiles = (data.files || []).map(f => ({
                    name: f.filename,
                    filename: f.filename,
                    category: f.category,
                    category_cn: f.category_cn,
                    path: f.path,
                }));
                // 使用文件夹名或后端推断的公司名
                if (data.company_hint) {
                    state.companyName = data.company_hint;
                }
            }

            // 更新输入栏文件列表UI
            if (window.ChatInput?.updateUploadedFilesUI) {
                window.ChatInput.updateUploadedFilesUI();
            }

            // 构建分类文件结构 → 显示文件卡片确认UI
            const classifiedFiles = window.ChatInput?._buildClassifiedFiles?.(state.uploadedFiles) || {
                balance: null, journal: null, statement: [], prior_report: null
            };

            // 检查是否有科目余额表（仅财审类流程需要，rd/report_layout 跳过）
            const needsBalance = !['rd', 'report_layout'].includes(serviceMode);
            if (needsBalance && !classifiedFiles.balance) {
                if (window.ChatMessages?.addMessage) {
                    window.ChatMessages.addMessage(
                        `⚠️ 文件夹中未找到科目余额表（必填）\n\n` +
                        `已识别 ${data.files?.length || 0} 个文件：\n` +
                        (data.files || []).map(f => `• ${f.category_cn}: ${f.filename}`).join('\n') +
                        `\n\n请确保文件夹中包含科目余额表后重试。`,
                        'assistant'
                    );
                }
                return;
            }

            // 显示文件卡片确认UI（标准流程，与Web端一致）
            if (window.ChatPage?.showFileCardsUI) {
                window.ChatPage.showFileCardsUI(classifiedFiles, { pipelineType: serviceMode });
            }

        } catch (error) {
            console.error('[FileTree] 本地文件夹导入失败:', error);
            if (window.ChatMessages?.addMessage) {
                window.ChatMessages.addMessage(
                    `❌ 文件夹扫描失败：${error.message}`,
                    'assistant'
                );
            }
        }
    },

    /**
     * 识别文件类型（显示在聊天区域）
     */
    async classifyFile(path) {
        const fileName = path.split(/[\\/]/).pop();

        // 显示识别中的消息
        if (window.ChatMessages) {
            window.ChatMessages.addMessage(`正在识别文件: ${fileName}...`, 'user');
        }

        try {
            const response = await window.utils.fetchWithAuth('/api/classify-file', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ file_path: path })
            });

            if (!response.ok) {
                throw new Error('识别失败');
            }

            const result = await response.json();

            // 显示识别结果
            if (window.ChatMessages) {
                const resultHTML = `
                    <div class="space-y-2">
                        <div class="flex items-center gap-2">
                            <span class="text-2xl">${this.getCategoryIcon(result.category)}</span>
                            <span class="font-medium">${result.category_cn}</span>
                        </div>
                        <div class="text-sm text-gray-400">
                            <div>文件名: ${fileName}</div>
                            <div>识别类型: ${result.category}</div>
                            ${result.confidence ? `<div>置信度: ${result.confidence}</div>` : ''}
                        </div>
                    </div>
                `;
                window.ChatMessages.addMessageHTML(resultHTML, 'assistant');
            }

        } catch (error) {
            console.error('[FileTree] 识别失败:', error);
            if (window.ChatMessages) {
                window.ChatMessages.addMessage(`识别失败: ${error.message}`, 'assistant');
            }
        }
    },

    /**
     * 清洗文件（显示任务卡片）
     */
    async cleanFile(path) {
        const fileName = path.split(/[\\/]/).pop();

        console.log('[FileTree] cleanFile called:', { path, fileName });

        // 等待 FileCleaner 模块加载（最多等待 3 秒）
        const maxWait = 3000; // 3秒
        const checkInterval = 100; // 每100ms检查一次
        let waited = 0;

        while (typeof window.FileCleaner === 'undefined' && waited < maxWait) {
            console.log(`[FileTree] Waiting for FileCleaner... (${waited}ms)`);
            await new Promise(resolve => setTimeout(resolve, checkInterval));
            waited += checkInterval;
        }

        // 检查是否成功加载
        if (typeof window.FileCleaner === 'undefined') {
            console.error('[FileTree] FileCleaner still undefined after waiting');
            console.log('[FileTree] Available:', Object.keys(window).filter(k => k.includes('File') || k.includes('Clean')));
            alert('清洗功能模块加载超时，请刷新页面后重试');
            return;
        }

        if (typeof window.FileCleaner.startClean !== 'function') {
            console.error('[FileTree] FileCleaner.startClean is not a function');
            alert('清洗功能模块异常，请刷新页面重试');
            return;
        }

        console.log('[FileTree] FileCleaner loaded successfully, starting clean...');

        try {
            await window.FileCleaner.startClean(path, fileName);
        } catch (error) {
            console.error('[FileTree] cleanFile error:', error);
            alert(`清洗失败: ${error.message}`);
        }
    },

    /**
     * 指定类型清洗文件（跳过自动识别步骤）
     * @param {string} path - 文件路径
     * @param {string} category - balance | journal | statement | ledger_to_tb
     */
    async cleanFileAs(path, category) {
        const fileName = path.split(/[\\/]/).pop();
        const categoryNames = {
            balance: '科目余额表', journal: '序时账',
            statement: '财务报表', ledger_to_tb: '明细账转余额表',
        };
        const categoryCn = categoryNames[category] || '文件';

        // 明细账转余额表走独立模块
        if (category === 'ledger_to_tb') {
            if (window.LedgerToTBModule?.showTaskCard) {
                window.LedgerToTBModule.showTaskCard(path);
            } else {
                alert('明细账转余额表模块尚未加载，请刷新页面后重试');
            }
            return;
        }

        // 等待 FileCleaner 模块加载
        const maxWait = 3000;
        let waited = 0;
        while (typeof window.FileCleaner === 'undefined' && waited < maxWait) {
            await new Promise(resolve => setTimeout(resolve, 100));
            waited += 100;
        }
        if (typeof window.FileCleaner === 'undefined') {
            alert('清洗功能模块加载超时，请刷新页面后重试');
            return;
        }

        // 构造 fileType 对象，跳过识别步骤，直接走 FileCleaner 的清洗+结果卡片流程
        const fakeFileType = { category, category_cn: categoryCn, confidence: 'manual' };
        const taskId = FileCleaner.generateTaskId();
        FileCleaner.createTaskCard(taskId, fileName, path);

        try {
            await FileCleaner.updateTaskStatus(taskId, 'cleaning', `正在清洗 ${categoryCn}...`, 60);
            const result = await FileCleaner.executeClean(path, fakeFileType);
            if (result.success) {
                FileCleaner.showSuccessCard(taskId, result, fakeFileType);
            } else {
                FileCleaner.showErrorCard(taskId, result.message || '清洗失败');
            }
        } catch (error) {
            console.error('[FileTree] cleanFileAs error:', error);
            FileCleaner.showErrorCard(taskId, error.message);
        }
    },

    /**
     * 获取文件类型图标
     */
    getCategoryIcon(category) {
        const icons = {
            'balance': '📊',
            'journal': '📝',
            'statement': '📈',
            'report': '📄',
            'other': '📁'
        };
        return icons[category] || '📄';
    },

    /**
     * 显示提示消息
     */
    showToast(message) {
        const toast = document.createElement('div');
        toast.className = 'fixed bottom-20 left-1/2 transform -translate-x-1/2 bg-gray-800 text-white px-4 py-2 rounded-lg shadow-lg z-50 text-sm';
        toast.textContent = message;
        document.body.appendChild(toast);
        setTimeout(() => toast.remove(), 2000);
    },

    /**
     * 显示工作区右键菜单
     */
    showWorkspaceMenu(event, path) {
        event.preventDefault();
        event.stopPropagation();

        // 复用 showContextMenu，类型为 folder
        this.showContextMenu(event, path, 'folder');
    },

    // ========== 工具方法 ==========

    /**
     * 路径转ID（去除特殊字符）
     */
    pathToId(path) {
        return path.replace(/[^a-zA-Z0-9]/g, '_');
    },

    /**
     * 获取路径层级
     */
    getLevel(path) {
        if (!this.currentWorkspace) return 0;
        const rootParts = this.currentWorkspace.root_path.split(/[/\\]/).length;
        const pathParts = path.split(/[/\\]/).length;
        return pathParts - rootParts;
    },

    /**
     * 格式化文件大小
     */
    formatSize(bytes) {
        if (bytes < 1024) return bytes + ' B';
        if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
        if (bytes < 1024 * 1024 * 1024) return (bytes / 1024 / 1024).toFixed(1) + ' MB';
        return (bytes / 1024 / 1024 / 1024).toFixed(1) + ' GB';
    },

    // ========== 初始化 ==========

    /**
     * 初始化文件树（仅桌面端）
     */
    async init() {
        if (!Platform.isDesktop()) {
            console.log('[FileTree] Web 模式，跳过初始化');
            return;
        }

        console.log('[FileTree] 桌面模式，初始化文件树');

        // 渲染工作区内容（不直接显示，由 SidebarPanels Tab 控制可见性）
        const workspacePanel = document.getElementById('workspace-panel');
        if (workspacePanel) {
            await this.renderWorkspacePanel('workspace-panel');
        }
    }
};

// 暴露到全局
window.FileTree = FileTree;

// 监听平台就绪事件
window.addEventListener('platform:desktop-ready', () => {
    FileTree.init();
});

// 🔧 修复时序问题：监听 pywebviewready 事件（PyWebView 注入完成后触发）
window.addEventListener('pywebviewready', () => {
    console.log('[FileTree] pywebviewready 事件触发，初始化文件树');
    FileTree.init();
});

// 🔧 备用：如果 pywebview 已经就绪，主动初始化
if (window.pywebview && window.pywebview.api) {
    console.log('[FileTree] pywebview.api 已就绪，主动初始化');
    FileTree.init();
}
