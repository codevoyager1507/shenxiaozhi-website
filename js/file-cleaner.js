/**
 * OpenCPAi 文件清洗模块 v2.0
 * file-cleaner.js
 * ================================
 * 处理单个文件的清洗任务
 * 显示任务卡片、进度卡片、结果卡片
 * 
 * 桌面端：打开文件/打开文件夹
 * Web端：下载文件
 * ================================
 */

const FileCleaner = {
    // ========== 状态管理 ==========
    activeTasks: new Map(), // taskId -> taskInfo

    // ========== 环境检测 ==========
    isDesktop() {
        return typeof window.pywebview !== 'undefined';
    },

    // ========== 启动清洗任务 ==========
    async startClean(filePath, fileName) {
        const taskId = this.generateTaskId();

        // 创建任务卡片
        this.createTaskCard(taskId, fileName, filePath);

        try {
            // 1. 识别文件类型
            await this.updateTaskStatus(taskId, 'identifying', '正在识别文件类型...', 20);
            const fileType = await this.identifyFileType(filePath);

            // 2. 执行清洗
            await this.updateTaskStatus(taskId, 'cleaning', `正在清洗 ${fileType.category_cn}...`, 60);
            const result = await this.executeClean(filePath, fileType);

            // 3. 显示结果
            if (result.success) {
                this.showSuccessCard(taskId, result, fileType);
            } else {
                this.showErrorCard(taskId, result.message || '清洗失败');
            }

        } catch (error) {
            console.error('[FileCleaner] 清洗失败:', error);
            this.showErrorCard(taskId, error.message);
        }
    },

    // ========== 文件类型识别 ==========
    async identifyFileType(filePath) {
        const response = await window.utils.fetchWithAuth('/api/classify-file', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ file_path: filePath })
        });

        if (!response.ok) {
            throw new Error('文件类型识别失败');
        }

        return await response.json();
    },

    // ========== 执行清洗 ==========
    async executeClean(filePath, fileType) {
        // 根据文件类型选择清洗API
        const apiMap = {
            'balance': '/api/clean-balance',
            'journal': '/api/clean-journal',
            'statement': '/api/clean-statement'
        };

        const apiUrl = apiMap[fileType.category] || '/api/clean-file';

        const response = await window.utils.fetchWithAuth(apiUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                file_path: filePath,
                file_type: fileType.category
            })
        });

        if (!response.ok) {
            const error = await response.json();
            throw new Error(error.detail || '清洗失败');
        }

        return await response.json();
    },

    // ========== 创建任务卡片 ==========
    createTaskCard(taskId, fileName, filePath) {
        const card = document.createElement('div');
        card.id = `task-card-${taskId}`;
        card.className = 'message-fade-in mb-6';
        card.innerHTML = `
            <!-- Jenny 头像和任务标识 -->
            <div class="flex gap-3">
                ${ChatUI.avatar({ size: 'md' })}
                
                <!-- 任务卡片主体 -->
                <div class="flex-1 max-w-2xl">
                    <div class="text-xs text-gray-500 mb-2">清洗任务 #${taskId.slice(-8)}</div>
                    
                    <div class="bg-gradient-to-br from-gray-800/80 to-gray-900/80 rounded-2xl border border-white/10 overflow-hidden shadow-xl">
                        <!-- 文件信息头部 -->
                        <div class="p-4 border-b border-white/5">
                            <div class="flex items-center gap-3">
                                <div class="w-12 h-12 rounded-xl bg-gradient-to-br from-blue-500/20 to-cyan-500/20 flex items-center justify-center border border-blue-500/20">
                                    <svg class="w-7 h-7 text-blue-400" viewBox="0 0 24 24" fill="currentColor">
                                        <path d="M14,2H6A2,2 0 0,0 4,4V20A2,2 0 0,0 6,22H18A2,2 0 0,0 20,20V8L14,2M18,20H6V4H13V9H18V20Z"/>
                                    </svg>
                                </div>
                                <div class="flex-1 min-w-0">
                                    <div class="font-medium text-gray-100 truncate">${fileName}</div>
                                    <div class="text-xs text-gray-500 truncate">${this.shortenPath(filePath)}</div>
                                </div>
                            </div>
                        </div>
                        
                        <!-- 状态和进度区域 -->
                        <div id="task-status-${taskId}" class="p-4">
                            <div class="flex items-center gap-3">
                                <div class="w-8 h-8 rounded-full bg-blue-500/20 flex items-center justify-center">
                                    <div class="animate-spin text-blue-400">⚙️</div>
                                </div>
                                <div class="flex-1">
                                    <div class="text-sm text-gray-300">准备清洗...</div>
                                    <div class="mt-2 h-1.5 bg-white/5 rounded-full overflow-hidden">
                                        <div class="h-full bg-gradient-to-r from-blue-500 to-cyan-500 w-[5%] transition-all duration-500"></div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        `;

        const container = document.getElementById('messages-container') || document.getElementById('chat-messages');
        if (container) {
            // 确保消息容器可见（切换到聊天界面）
            const welcomeSection = document.getElementById('welcome-section');
            if (welcomeSection && !welcomeSection.classList.contains('hidden')) {
                welcomeSection.classList.add('hidden');
                console.log('[FileCleaner] 隐藏欢迎页面');
            }

            // 确保消息容器可见
            if (container.classList.contains('hidden')) {
                container.classList.remove('hidden');
                console.log('[FileCleaner] 显示消息容器');
            }

            console.log('[FileCleaner] 添加任务卡片到容器:', container.id);
            container.appendChild(card);
            this.scrollToBottom();
        } else {
            console.error('[FileCleaner] 找不到消息容器');
        }

        // 保存任务信息
        this.activeTasks.set(taskId, {
            taskId,
            fileName,
            filePath,
            status: 'pending',
            startTime: Date.now()
        });
    },

    // ========== 更新任务状态 ==========
    async updateTaskStatus(taskId, status, message, progress = 0) {
        const statusDiv = document.getElementById(`task-status-${taskId}`);
        if (!statusDiv) return;

        const task = this.activeTasks.get(taskId);
        if (task) {
            task.status = status;
        }

        const statusConfig = {
            identifying: { icon: '🔍', color: 'blue', spin: true },
            cleaning: { icon: '🧹', color: 'yellow', spin: true },
            completed: { icon: '✅', color: 'green', spin: false },
            error: { icon: '❌', color: 'red', spin: false }
        };

        const config = statusConfig[status] || { icon: '⚙️', color: 'gray', spin: false };
        const colorClasses = {
            blue: 'bg-blue-500/20 text-blue-400',
            yellow: 'bg-yellow-500/20 text-yellow-400',
            green: 'bg-green-500/20 text-green-400',
            red: 'bg-red-500/20 text-red-400',
            gray: 'bg-gray-500/20 text-gray-400'
        };

        statusDiv.innerHTML = `
            <div class="flex items-center gap-3">
                <div class="w-8 h-8 rounded-full ${colorClasses[config.color]} flex items-center justify-center">
                    <span class="${config.spin ? 'animate-spin' : ''}">${config.icon}</span>
                </div>
                <div class="flex-1">
                    <div class="text-sm text-gray-300">${message}</div>
                    <div class="mt-2 h-1.5 bg-white/5 rounded-full overflow-hidden">
                        <div class="h-full bg-gradient-to-r from-blue-500 to-cyan-500 transition-all duration-500"
                             style="width: ${progress}%"></div>
                    </div>
                </div>
            </div>
        `;
    },

    // ========== 显示成功结果卡片 ==========
    showSuccessCard(taskId, result, fileType) {
        const statusDiv = document.getElementById(`task-status-${taskId}`);
        if (!statusDiv) return;

        const task = this.activeTasks.get(taskId);
        const duration = task ? ((Date.now() - task.startTime) / 1000).toFixed(1) : 0;
        const outputFileName = result.output_file ? result.output_file.split(/[\\/]/).pop() : '';

        // 保存结果
        if (task) {
            task.result = result;
            task.status = 'completed';
        }

        // 根据环境选择操作按钮
        const isDesktop = this.isDesktop();

        const actionButtons = result.output_file ? (isDesktop ? `
            <!-- 桌面端：打开文件和文件夹 -->
            <button onclick="FileCleaner.openFile('${taskId}')"
                    class="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 bg-gradient-to-r from-green-500/20 to-emerald-500/20 hover:from-green-500/30 hover:to-emerald-500/30 border border-green-500/30 rounded-xl text-sm text-green-400 font-medium transition-all">
                <span>📄</span> 打开文件
            </button>
            <button onclick="FileCleaner.openFolder('${taskId}')"
                    class="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 bg-white/5 hover:bg-white/10 border border-white/10 rounded-xl text-sm text-gray-300 transition-all">
                <span>📂</span> 打开文件夹
            </button>
        ` : `
            <!-- Web端：下载按钮 -->
            <button onclick="FileCleaner.downloadResult('${taskId}')"
                    class="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 bg-gradient-to-r from-blue-500/20 to-cyan-500/20 hover:from-blue-500/30 hover:to-cyan-500/30 border border-blue-500/30 rounded-xl text-sm text-blue-400 font-medium transition-all">
                <span>📥</span> 下载清洗结果
            </button>
        `) : '';

        statusDiv.innerHTML = `
            <!-- 成功状态 -->
            <div class="flex items-center gap-3 mb-4">
                <div class="w-10 h-10 rounded-full bg-gradient-to-br from-green-500/30 to-emerald-500/30 flex items-center justify-center border border-green-500/30">
                    <span class="text-xl">✅</span>
                </div>
                <div>
                    <div class="text-green-400 font-medium">清洗完成</div>
                    <div class="text-xs text-gray-500">${fileType?.category_cn || '文件'}已成功处理</div>
                </div>
            </div>
            
            <!-- 统计数据 -->
            <div class="grid grid-cols-3 gap-3 mb-4">
                <div class="bg-white/5 rounded-xl p-3 text-center">
                    <div class="text-2xl font-bold text-gray-100">${result.total_rows || 0}</div>
                    <div class="text-xs text-gray-500 mt-1">总行数</div>
                </div>
                <div class="bg-white/5 rounded-xl p-3 text-center">
                    <div class="text-2xl font-bold text-green-400">${result.valid_rows || result.total_rows || 0}</div>
                    <div class="text-xs text-gray-500 mt-1">有效行</div>
                </div>
                <div class="bg-white/5 rounded-xl p-3 text-center">
                    <div class="text-2xl font-bold text-blue-400">${duration}<span class="text-sm font-normal">s</span></div>
                    <div class="text-xs text-gray-500 mt-1">处理耗时</div>
                </div>
            </div>
            
            ${result.output_file ? `
            <!-- 输出文件信息 -->
            <div class="bg-white/5 rounded-xl p-3 mb-4">
                <div class="flex items-center gap-3">
                    <div class="w-10 h-10 rounded-lg bg-blue-500/20 flex items-center justify-center flex-shrink-0">
                        <span>📊</span>
                    </div>
                    <div class="flex-1 min-w-0">
                        <div class="text-sm text-gray-200 font-medium truncate">${outputFileName}</div>
                        <div class="text-xs text-gray-500 truncate">${this.shortenPath(result.output_file)}</div>
                    </div>
                </div>
            </div>
            ` : ''}
            
            <!-- 操作按钮 -->
            <div class="flex gap-3">
                ${actionButtons}
            </div>
        `;

        this.scrollToBottom();
    },

    // ========== 显示错误卡片 ==========
    showErrorCard(taskId, errorMessage) {
        const statusDiv = document.getElementById(`task-status-${taskId}`);
        if (!statusDiv) return;

        const task = this.activeTasks.get(taskId);
        if (task) {
            task.status = 'error';
        }

        statusDiv.innerHTML = `
            <!-- 错误状态 -->
            <div class="flex items-center gap-3 mb-4">
                <div class="w-10 h-10 rounded-full bg-red-500/20 flex items-center justify-center border border-red-500/30">
                    <span class="text-xl">❌</span>
                </div>
                <div>
                    <div class="text-red-400 font-medium">清洗失败</div>
                    <div class="text-xs text-gray-500">处理过程中遇到错误</div>
                </div>
            </div>
            
            <!-- 错误信息 -->
            <div class="bg-red-500/10 border border-red-500/20 rounded-xl p-3 mb-4">
                <div class="text-sm text-red-300">${errorMessage}</div>
            </div>
            
            <!-- 重试按钮 -->
            <div class="flex gap-3">
                <button onclick="FileCleaner.retryTask('${taskId}')"
                        class="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 bg-white/5 hover:bg-white/10 border border-white/10 rounded-xl text-sm text-gray-300 transition-all">
                    <span>🔄</span> 重新尝试
                </button>
            </div>
        `;
    },

    // ========== 桌面端：打开文件 ==========
    async openFile(taskId) {
        const task = this.activeTasks.get(taskId);
        if (!task?.result?.output_file) {
            console.error('[FileCleaner] 找不到输出文件');
            return;
        }

        const filePath = task.result.output_file;
        console.log('[FileCleaner] 打开文件:', filePath);

        if (this.isDesktop() && window.pywebview?.api) {
            try {
                // 尝试调用 PyWebView API
                if (window.pywebview.api.open_file) {
                    await window.pywebview.api.open_file(filePath);
                } else if (window.pywebview.api.open_in_explorer) {
                    await window.pywebview.api.open_in_explorer(filePath);
                }
            } catch (error) {
                console.error('[FileCleaner] 打开文件失败:', error);
                // 备用方案：通过后端API打开
                await this.openFileViaApi(filePath);
            }
        } else if (typeof Platform !== 'undefined' && Platform.openFile) {
            Platform.openFile(filePath);
        } else {
            await this.openFileViaApi(filePath);
        }
    },

    // ========== 通过后端API打开文件 ==========
    async openFileViaApi(filePath) {
        try {
            const response = await window.utils.fetchWithAuth('/api/open-file', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ file_path: filePath })
            });
            if (!response.ok) {
                throw new Error('打开文件失败');
            }
        } catch (error) {
            console.error('[FileCleaner] API打开文件失败:', error);
            window.utils?.showToast('打开文件失败', 'error');
        }
    },

    // ========== 桌面端：打开文件夹 ==========
    async openFolder(taskId) {
        const task = this.activeTasks.get(taskId);
        if (!task?.result?.output_file) {
            console.error('[FileCleaner] 找不到输出文件');
            return;
        }

        const filePath = task.result.output_file;
        console.log('[FileCleaner] 打开文件夹:', filePath);

        if (this.isDesktop() && window.pywebview?.api?.open_in_explorer) {
            try {
                await window.pywebview.api.open_in_explorer(filePath);
            } catch (error) {
                console.error('[FileCleaner] 打开文件夹失败:', error);
                await this.openFolderViaApi(filePath);
            }
        } else if (typeof Platform !== 'undefined' && Platform.openInExplorer) {
            Platform.openInExplorer(filePath);
        } else {
            await this.openFolderViaApi(filePath);
        }
    },

    // ========== 通过后端API打开文件夹 ==========
    async openFolderViaApi(filePath) {
        try {
            const response = await window.utils.fetchWithAuth('/api/open-folder', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ file_path: filePath })
            });
            if (!response.ok) {
                throw new Error('打开文件夹失败');
            }
        } catch (error) {
            console.error('[FileCleaner] API打开文件夹失败:', error);
            window.utils?.showToast('打开文件夹失败', 'error');
        }
    },

    // ========== 下载结果 ==========
    async downloadResult(taskId) {
        const task = this.activeTasks.get(taskId);
        if (!task || !task.result?.output_file) {
            alert('无法找到输出文件');
            return;
        }

        window.open(`/api/download-file?path=${encodeURIComponent(task.result.output_file)}`, '_blank');
    },

    // ========== 重试任务 ==========
    async retryTask(taskId) {
        const task = this.activeTasks.get(taskId);
        if (!task) return;

        // 移除旧卡片
        const oldCard = document.getElementById(`task-card-${taskId}`);
        if (oldCard) {
            oldCard.remove();
        }

        // 从活跃任务中移除
        this.activeTasks.delete(taskId);

        // 重新启动
        await this.startClean(task.filePath, task.fileName);
    },

    // ========== 工具方法 ==========
    generateTaskId() {
        return `clean_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
    },

    shortenPath(path, maxLength = 50) {
        if (!path || path.length <= maxLength) return path;
        const parts = path.split(/[\\/]/);
        if (parts.length <= 3) return path;
        return `${parts[0]}\\...\\${parts.slice(-2).join('\\')}`;
    },

    scrollToBottom() {
        const container = document.getElementById('chat-messages') || document.getElementById('messages-container');
        if (container) {
            setTimeout(() => {
                container.scrollTop = container.scrollHeight;
            }, 100);
        }
    }
};

// ========== 全局暴露 ==========
window.FileCleaner = FileCleaner;

// ========== 模块加载日志 ==========
console.log('[FileCleaner] Module loaded v2.0', {
    isDesktop: FileCleaner.isDesktop(),
    hasStartClean: typeof FileCleaner.startClean === 'function',
    hasOpenFile: typeof FileCleaner.openFile === 'function',
    hasOpenFolder: typeof FileCleaner.openFolder === 'function'
});
