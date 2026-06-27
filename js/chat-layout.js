/**
 * OpenCPAi Chat 排版转换器模块
 * chat-layout.js
 * ================================
 * 独立的报告排版文件转换器（不依赖聊天流程）
 * 从 chat-input.js 提取，减少主模块复杂度
 * ================================
 */

const ChatLayout = {
    _taskId: null,
    _timerInterval: null,
    _maxProgress: 0,

    get backendUrl() {
        return window.CONFIG?.backendUrl || '';
    },

    // ========== 初始化 ==========
    init() {
        const dropzone = document.getElementById('layout-dropzone');
        const fileInput = document.getElementById('layout-file-input');
        const convertBtn = document.getElementById('layout-convert-btn');
        const changeBtn = document.getElementById('layout-change-file');
        const resetBtn = document.getElementById('layout-reset-btn');
        if (!dropzone) return;

        // 点击拖拽区 → 选择文件
        dropzone.addEventListener('click', (e) => {
            if (e.target.closest('#layout-change-file')) return;
            if (!window.ChatInput?._requireLogin()) return;
            fileInput?.click();
        });
        // 更换文件
        changeBtn?.addEventListener('click', (e) => {
            e.stopPropagation();
            if (!window.ChatInput?._requireLogin()) return;
            fileInput?.click();
        });
        // 文件选择
        fileInput?.addEventListener('change', (e) => {
            if (e.target.files?.length > 0) {
                window.ChatInput?.setServiceMode('report_layout');
                this.handleUpload(e.target.files);
                e.target.value = '';
            }
        });

        // ── 拖拽支持（独立鉴权，不依赖 ChatInput）────────────────
        dropzone.addEventListener('dragenter', (e) => {
            e.preventDefault();
            dropzone.classList.add('border-rose-400/60', 'bg-white/[0.04]', 'scale-[1.01]');
        });
        dropzone.addEventListener('dragover', (e) => {
            e.preventDefault();
            dropzone.classList.add('border-rose-400/60', 'bg-white/[0.04]', 'scale-[1.01]');
        });
        dropzone.addEventListener('dragleave', (e) => {
            // 仅在真正离开 dropzone（而非进入子元素）时移除高亮
            if (!dropzone.contains(e.relatedTarget)) {
                dropzone.classList.remove('border-rose-400/60', 'bg-white/[0.04]', 'scale-[1.01]');
            }
        });
        dropzone.addEventListener('drop', (e) => {
            e.preventDefault();
            dropzone.classList.remove('border-rose-400/60', 'bg-white/[0.04]', 'scale-[1.01]');

            // 独立鉴权：优先 ChatInput，否则直接检查 token
            const isLoggedIn = window.ChatInput?._requireLogin?.()
                ?? !!(window.utils?.getToken?.());
            if (!isLoggedIn) {
                if (window.membership?.showLoginModal) window.membership.showLoginModal();
                return;
            }

            const files = e.dataTransfer?.files;
            if (files?.length > 0) {
                window.ChatInput?.setServiceMode?.('report_layout');
                this.handleUpload(files);
            }
        });

        // 转换按钮
        convertBtn?.addEventListener('click', () => this.startConversion());
        // 重置
        resetBtn?.addEventListener('click', () => this.resetConverter());

        console.log('[ChatLayout] Initialized');
    },

    // ========== 文件上传（XHR 带进度）==========
    async handleUpload(files) {
        const file = files[0];
        if (!file) return;

        // 验证格式
        const ext = file.name.split('.').pop()?.toLowerCase();
        if (ext !== 'xlsx') {
            if (window.utils?.showToast) window.utils.showToast('请上传 .xlsx 格式的财审报告', 'warning');
            return;
        }

        // 切换 UI 状态：上传中
        document.getElementById('layout-dropzone-empty')?.classList.add('hidden');
        document.getElementById('layout-dropzone-done')?.classList.add('hidden');
        document.getElementById('layout-dropzone-uploading')?.classList.remove('hidden');
        document.getElementById('layout-convert-btn')?.setAttribute('disabled', '');
        document.getElementById('layout-result-area')?.classList.add('hidden');
        document.getElementById('layout-progress-area')?.classList.add('hidden');

        // 重置进度条
        const _setUploadPct = (pct) => {
            const bar = document.getElementById('layout-upload-progress-bar');
            const txt = document.getElementById('layout-upload-progress-text');
            if (bar) bar.style.width = pct + '%';
            if (txt) txt.textContent = pct + '%';
        };
        _setUploadPct(0);

        const formData = new FormData();
        formData.append('files', file);

        const token = window.utils?.getToken?.();
        const uploadUrl = `${this.backendUrl}/api/upload-and-unpack`;

        try {
            const result = await new Promise((resolve, reject) => {
                const xhr = new XMLHttpRequest();
                xhr.open('POST', uploadUrl);
                if (token) xhr.setRequestHeader('Authorization', `Bearer ${token}`);

                // ── 上传进度 ──
                xhr.upload.addEventListener('progress', (e) => {
                    if (e.lengthComputable) {
                        const pct = Math.round((e.loaded / e.total) * 100);
                        _setUploadPct(pct);
                    }
                });

                xhr.addEventListener('load', () => {
                    if (xhr.status === 401) {
                        // token过期，尝试刷新后重试
                        window.utils?.refreshAccessToken?.().then(ok => {
                            if (ok) {
                                reject(new Error('TOKEN_REFRESHED'));
                            } else {
                                reject(new Error('登录已过期，请重新登录'));
                            }
                        });
                        return;
                    }
                    if (xhr.status >= 200 && xhr.status < 300) {
                        try { resolve(JSON.parse(xhr.responseText)); }
                        catch { reject(new Error('响应解析失败')); }
                    } else {
                        reject(new Error(window.utils.friendlyHttpError(xhr.status)));
                    }
                });
                xhr.addEventListener('error', () => reject(new Error('网络错误')));
                xhr.addEventListener('abort', () => reject(new Error('上传已取消')));

                xhr.send(formData);
            });

            // 保存 task_id
            const state = window.ChatPage?.state || {};
            if (result.task_id) {
                state.taskId = result.task_id;
                this._taskId = result.task_id;
            }

            // 切换 UI 状态：已上传
            document.getElementById('layout-dropzone-uploading')?.classList.add('hidden');
            document.getElementById('layout-dropzone-done')?.classList.remove('hidden');
            const sizeKB = (file.size / 1024).toFixed(0);
            const sizeMB = (file.size / 1024 / 1024).toFixed(1);
            document.getElementById('layout-filename').textContent = file.name;
            document.getElementById('layout-filesize').textContent = file.size > 1024 * 1024 ? `${sizeMB} MB` : `${sizeKB} KB`;

            // 启用转换按钮
            document.getElementById('layout-convert-btn')?.removeAttribute('disabled');

            console.log('[ChatLayout] 文件上传成功, task_id:', result.task_id);

        } catch (err) {
            console.error('[ChatLayout] 上传失败:', err);
            document.getElementById('layout-dropzone-uploading')?.classList.add('hidden');
            document.getElementById('layout-dropzone-empty')?.classList.remove('hidden');
            if (window.utils?.showToast) window.utils.showToast(`上传失败: ${err.message}`, 'error');
        }
    },

    // ========== 开始转换 ==========
    async startConversion() {
        const taskId = this._taskId;
        if (!taskId) {
            if (window.utils?.showToast) window.utils.showToast('请先上传文件', 'warning');
            return;
        }

        // 禁用按钮 → 显示进度
        const btn = document.getElementById('layout-convert-btn');
        if (btn) {
            btn.disabled = true;
            btn.innerHTML = '<span class="inline-block animate-spin mr-2">⏳</span><span>排版中...</span>';
        }
        document.getElementById('layout-footer-hint')?.classList.add('hidden');
        document.getElementById('layout-progress-area')?.classList.remove('hidden');

        // ⭐ 真实读秒计时器
        this._maxProgress = 0;
        const startTime = Date.now();
        this._startTimer(startTime);

        // ⭐ 基于时间的平滑进度模拟（只递增，不回退）
        // 总预估90秒，前80秒走到88%，后面等后端返回completed
        const progressSteps = [
            { t: 0, pct: 2, text: '启动排版引擎...' },
            { t: 3, pct: 8, text: '打开Excel报告文件...' },
            { t: 8, pct: 15, text: '初始化COM自动化...' },
            { t: 15, pct: 25, text: '扫描报告工作表分页位置...' },
            { t: 25, pct: 35, text: '检测到分页冲突区域...' },
            { t: 35, pct: 48, text: '执行分页修复...' },
            { t: 50, pct: 60, text: '优化页面布局...' },
            { t: 60, pct: 72, text: '保存排版后 Excel 文件...' },
            { t: 72, pct: 82, text: '导出 PDF...' },
            { t: 82, pct: 88, text: '生成高质量 PDF...' },
        ];

        // 用 _setProgress 保证只递增
        const simTimers = progressSteps.map(s => setTimeout(() => {
            this._setProgress(s.pct, s.text);
        }, s.t * 1000));

        try {
            const response = await window.utils.fetchWithAuth(`${this.backendUrl}/api/run-report-layout`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ task_id: taskId, source: 'upload' }),
            });

            // 401 = 未登录，尝试刷新token
            if (response.status === 401) {
                const refreshed = await window.utils?.refreshAccessToken?.();
                if (refreshed) {
                    return this.runReportLayout(taskId);
                }
                simTimers.forEach(t => clearTimeout(t));
                this._stopTimer();
                this._resetProgress();
                if (window.utils?.showToast) window.utils.showToast('请先登录后使用排版功能', 'warning');
                if (window.membership?.showLoginModal) {
                    window.membership.showLoginModal();
                } else if (window.showLoginModal) {
                    window.showLoginModal();
                }
                return;
            }

            // 429 = 配额用尽
            if (response.status === 429) {
                simTimers.forEach(t => clearTimeout(t));
                this._stopTimer();
                const error = await response.json().catch(() => ({}));
                this._resetProgress();
                const msg = error.message || '今日排版点数已用完，请明日再试或升级套餐';
                if (window.membership?.showQuotaExhaustedModal) {
                    window.membership.showQuotaExhaustedModal('report_layout', msg);
                } else if (window.utils?.showToast) {
                    window.utils.showToast(msg, 'warning');
                }
                return;
            }

            if (!response.ok) throw new Error(window.utils.friendlyHttpError(response.status));
            const data = await response.json();
            if (!data.success && !data.task_id) throw new Error(data.message || '启动失败');

            // 开始轮询
            this._pollStatus(taskId, startTime, simTimers);

        } catch (err) {
            simTimers.forEach(t => clearTimeout(t));
            this._stopTimer();
            console.error('[ChatLayout] 启动失败:', err);
            this._resetProgress();
            if (window.utils?.showToast) window.utils.showToast(`排版启动失败: ${err.message}`, 'error');
        }
    },

    // ========== 读秒计时器（百分秒精度）==========
    _startTimer(startTime) {
        this._stopTimer();
        const timerEl = document.getElementById('layout-progress-timer');
        if (!timerEl) return;
        // 高频更新：~60fps 显示百分秒跳动
        const update = () => {
            const elapsed = (Date.now() - startTime) / 1000; // 秒
            const mins = Math.floor(elapsed / 60);
            const secs = Math.floor(elapsed % 60);
            const cs = Math.floor((elapsed % 1) * 100).toString().padStart(2, '0');
            timerEl.textContent = `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}.${cs}`;
            this._timerRAF = requestAnimationFrame(update);
        };
        this._timerRAF = requestAnimationFrame(update);
    },

    _stopTimer() {
        if (this._timerRAF) {
            cancelAnimationFrame(this._timerRAF);
            this._timerRAF = null;
        }
        if (this._timerInterval) {
            clearInterval(this._timerInterval);
            this._timerInterval = null;
        }
    },

    // ========== 单调递增进度 ==========
    _setProgress(pct, text) {
        if (pct <= this._maxProgress) return; // 只递增
        this._maxProgress = pct;
        const bar = document.getElementById('layout-progress-bar');
        const label = document.getElementById('layout-progress-label');
        if (bar) bar.style.width = pct + '%';
        if (label && text) label.textContent = text;
    },

    // ========== 轮询状态 ==========
    async _pollStatus(taskId, startTime, simTimers) {
        const maxAttempts = 120;
        let attempt = 0;

        const poll = async () => {
            attempt++;
            if (attempt > maxAttempts) {
                simTimers.forEach(t => clearTimeout(t));
                this._stopTimer();
                this._resetProgress();
                if (window.utils?.showToast) window.utils.showToast('排版超时，请重试', 'error');
                return;
            }

            try {
                const response = await window.utils.fetchWithAuth(`${this.backendUrl}/api/task-status/${taskId}`);
                if (!response.ok) { setTimeout(poll, 1000); return; }
                const data = await response.json();

                if (data.status === 'completed') {
                    simTimers.forEach(t => clearTimeout(t));
                    this._stopTimer();
                    this._setProgress(100, '排版完成 ✓');

                    // ⭐ 优先使用后端返回的精确耗时
                    const elapsed = data.elapsed_seconds || Math.round((Date.now() - startTime) / 1000);
                    setTimeout(() => this._showResult(data, elapsed), 300);
                    return;
                }

                if (data.status === 'failed' || data.status === 'error') {
                    simTimers.forEach(t => clearTimeout(t));
                    this._stopTimer();
                    this._resetProgress();
                    if (window.utils?.showToast) window.utils.showToast(`排版失败: ${data.error || '未知错误'}`, 'error');
                    return;
                }

                // 后端进度也走单调递增
                if (data.progress) {
                    this._setProgress(data.progress, data.current_step);
                } else if (data.current_step) {
                    document.getElementById('layout-progress-log').textContent = data.current_step;
                }

                setTimeout(poll, 1000);
            } catch {
                setTimeout(poll, 1500);
            }
        };

        setTimeout(poll, 1500);
    },

    // ========== 显示结果 ==========
    _showResult(data, elapsed) {
        const taskId = this._taskId;
        const backendUrl = this.backendUrl;
        const outputFiles = data.output_files || [];
        const token = window.utils?.getToken?.();
        const authParam = token ? `?token=${token}` : '';
        const getAuthUrl = window.getAuthUrl || ((url) => `${url}${authParam}`);

        // 隐藏进度区
        document.getElementById('layout-progress-area')?.classList.add('hidden');
        // 隐藏转换按钮
        document.getElementById('layout-convert-btn')?.classList.add('hidden');
        // 显示结果区
        document.getElementById('layout-result-area')?.classList.remove('hidden');

        // 🎆 烟火动画
        this._fireConfetti();

        // 时间 + 冲突数（精确到毫秒）
        const mins = Math.floor(elapsed / 60);
        const secs = (elapsed % 60);
        const secsStr = secs < 10 ? `0${secs.toFixed(1)}` : secs.toFixed(1);
        let timeText = `· 总用时 ${mins}:${secsStr}`;
        const conflictsBefore = data.conflicts_before || 0;
        if (conflictsBefore > 0) timeText += ` · 修复 ${conflictsBefore} 处冲突`;
        document.getElementById('layout-result-time').textContent = timeText;

        // 下载过期提示
        const expiryHint = document.getElementById('layout-expiry-hint');
        if (expiryHint) expiryHint.classList.remove('hidden');

        // Excel 卡片
        const xlsxFile = outputFiles.find(f => f.type === 'layout_report_xlsx');
        const xlsxCard = document.getElementById('layout-dl-xlsx');
        if (xlsxFile && xlsxCard) {
            const xlsxName = xlsxFile.name || '排版后报告.xlsx';
            document.getElementById('layout-dl-xlsx-name').textContent = xlsxName;
            document.getElementById('layout-download-xlsx-link').href =
                getAuthUrl(`${backendUrl}/api/download-pipeline-file/${taskId}/layout_report_xlsx`);
            // 预览按钮
            const previewXlsxBtn = document.getElementById('layout-preview-xlsx-btn');
            if (previewXlsxBtn) {
                previewXlsxBtn.onclick = () => {
                    if (window.ChatResult?.openExcelPreview) {
                        window.ChatResult.openExcelPreview(taskId, 'layout_report_xlsx', xlsxName);
                    } else {
                        window.open(getAuthUrl(`${backendUrl}/api/preview-file/${taskId}/layout_report_xlsx`), '_blank');
                    }
                };
            }
            xlsxCard.classList.remove('hidden');
        } else if (xlsxCard) {
            xlsxCard.classList.add('hidden');
        }

        // PDF 卡片
        const pdfFile = outputFiles.find(f => f.type === 'layout_report_pdf');
        const pdfCard = document.getElementById('layout-dl-pdf');
        if (pdfFile && pdfCard) {
            const pdfName = pdfFile.name || '排版后报告.pdf';
            document.getElementById('layout-dl-pdf-name').textContent = pdfName;
            document.getElementById('layout-download-pdf-link').href =
                getAuthUrl(`${backendUrl}/api/download-pipeline-file/${taskId}/layout_report_pdf`);
            // 预览按钮
            const previewPdfBtn = document.getElementById('layout-preview-pdf-btn');
            if (previewPdfBtn) {
                previewPdfBtn.onclick = () => {
                    if (window.ChatResult?.openPdfPreview) {
                        window.ChatResult.openPdfPreview(taskId, 'layout_report_pdf', pdfName);
                    } else {
                        window.open(getAuthUrl(`${backendUrl}/api/preview-file/${taskId}/layout_report_pdf`), '_blank');
                    }
                };
            }
            pdfCard.classList.remove('hidden');
        } else if (pdfCard) {
            pdfCard.classList.add('hidden');
        }

        // 财务报表 PDF 卡片
        const fsPdfFile = outputFiles.find(f => f.type === 'layout_fs_pdf');
        const fsPdfCard = document.getElementById('layout-dl-fs-pdf');
        if (fsPdfFile && fsPdfCard) {
            const fsPdfName = fsPdfFile.name || '财务报表.pdf';
            document.getElementById('layout-dl-fs-pdf-name').textContent = fsPdfName;
            document.getElementById('layout-download-fs-pdf-link').href =
                getAuthUrl(`${backendUrl}/api/download-pipeline-file/${taskId}/layout_fs_pdf`);
            // 预览按钮
            const previewFsPdfBtn = document.getElementById('layout-preview-fs-pdf-btn');
            if (previewFsPdfBtn) {
                previewFsPdfBtn.onclick = () => {
                    if (window.ChatResult?.openPdfPreview) {
                        window.ChatResult.openPdfPreview(taskId, 'layout_fs_pdf', fsPdfName);
                    } else {
                        window.open(getAuthUrl(`${backendUrl}/api/preview-file/${taskId}/layout_fs_pdf`), '_blank');
                    }
                };
            }
            fsPdfCard.classList.remove('hidden');
        } else if (fsPdfCard) {
            fsPdfCard.classList.add('hidden');
        }

        // 下载全部 ZIP 按钮
        const downloadAllBtn = document.getElementById('layout-download-all-btn');
        if (downloadAllBtn) {
            downloadAllBtn.onclick = () => {
                window.open(getAuthUrl(`${backendUrl}/api/download-pipeline-zip/${taskId}`), '_blank');
            };
        }
    },

    // ========== 🎆 烟火庆祝动画 ==========
    _fireConfetti() {
        // 纯CSS+JS实现，无需外部库
        const container = document.createElement('div');
        container.style.cssText = 'position:fixed;top:0;left:0;width:100%;height:100%;pointer-events:none;z-index:99999;overflow:hidden';
        document.body.appendChild(container);

        const colors = ['#f43f5e', '#ec4899', '#a855f7', '#6366f1', '#3b82f6', '#06b6d4', '#10b981', '#f59e0b', '#ef4444'];
        const particleCount = 80;

        for (let i = 0; i < particleCount; i++) {
            const particle = document.createElement('div');
            const color = colors[Math.floor(Math.random() * colors.length)];
            const size = Math.random() * 8 + 4;
            const startX = 50 + (Math.random() - 0.5) * 30; // 从中间偏移
            const endX = startX + (Math.random() - 0.5) * 80;
            const duration = Math.random() * 1.5 + 1;
            const delay = Math.random() * 0.3;
            const shape = Math.random() > 0.5 ? '50%' : '0'; // 圆形或方形

            particle.style.cssText = `
                position:absolute;
                left:${startX}%;
                top:40%;
                width:${size}px;
                height:${size}px;
                background:${color};
                border-radius:${shape};
                opacity:1;
                animation: layout-confetti-fall ${duration}s ease-out ${delay}s forwards;
            `;
            container.appendChild(particle);
        }

        // 注入动画关键帧（如果不存在）
        if (!document.getElementById('layout-confetti-style')) {
            const style = document.createElement('style');
            style.id = 'layout-confetti-style';
            style.textContent = `
                @keyframes layout-confetti-fall {
                    0% { transform: translateY(0) rotate(0deg) scale(1); opacity: 1; }
                    20% { transform: translateY(-120px) rotate(180deg) scale(1.2); opacity: 1; }
                    100% { transform: translateY(calc(60vh)) rotate(720deg) scale(0.3); opacity: 0; }
                }
            `;
            document.head.appendChild(style);
        }

        // 清理
        setTimeout(() => container.remove(), 3000);
    },

    // ========== 重置进度 ==========
    _resetProgress() {
        this._stopTimer();
        this._maxProgress = 0;
        const btn = document.getElementById('layout-convert-btn');
        if (btn) {
            btn.disabled = false;
            btn.classList.remove('hidden');
            btn.innerHTML = '<span>📐</span><span>开始排版</span>';
        }
        document.getElementById('layout-progress-area')?.classList.add('hidden');
        document.getElementById('layout-footer-hint')?.classList.remove('hidden');
    },

    // ========== 重置转换器 ==========
    resetConverter() {
        this._taskId = null;
        this._stopTimer();
        this._maxProgress = 0;
        document.getElementById('layout-dropzone-empty')?.classList.remove('hidden');
        document.getElementById('layout-dropzone-done')?.classList.add('hidden');
        document.getElementById('layout-dropzone-uploading')?.classList.add('hidden');
        const btn = document.getElementById('layout-convert-btn');
        if (btn) {
            btn.disabled = true;
            btn.classList.remove('hidden');
            btn.innerHTML = '<span>📐</span><span>开始排版</span>';
        }
        document.getElementById('layout-result-area')?.classList.add('hidden');
        document.getElementById('layout-progress-area')?.classList.add('hidden');
        document.getElementById('layout-footer-hint')?.classList.remove('hidden');
        const expiryHint = document.getElementById('layout-expiry-hint');
        if (expiryHint) expiryHint.classList.add('hidden');
        // 重置后收起注意事项
        const notesDetails = document.getElementById('layout-notes-details');
        if (notesDetails) notesDetails.removeAttribute('open');
    },
};

// ========== 暴露到全局 ==========
if (typeof window !== 'undefined') {
    window.ChatLayout = ChatLayout;
}
