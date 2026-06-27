/**
 * OpenCPAi 文件上传模块
 * file-upload.js
 * ================================
 * 职责：
 *   - handleFileSelect: 文件上传核心流程
 *     上传卡片渲染 → XHR/OSS进度 → 智能识别动画 → 分类结果 → 路径A/B路由
 *
 * 调用方式：
 *   FileUpload.handleFileSelect.call(ChatInput, e)
 *   （通过 .call(ChatInput) 绑定 this，所有 this.xxx 引用指向 ChatInput）
 *
 * 依赖：
 *   - window.ChatInput（this 上下文）
 *   - window.ChatMessages（消息渲染）
 *   - window.ChatPage / ChatState（全局状态）
 *   - window.OSSUpload（可选，OSS直传）
 *   - window.ChatResult / ChatPage.showFileCardsUI（确认卡片）
 * ================================
 */

'use strict';

const FileUpload = {

    _uploading: false,   // 上传锁，防止并行上传冲突
    _retryFiles: null,   // 失败后重试用的文件缓存

    async handleFileSelect(e) {
        const files = e.target.files;
        if (!files || files.length === 0) return;
        const fileCount = files.length;  // ⭐ 立即捕获，防止 fileInput.value='' 后 FileList 清零

        // ⭐ 防止并行上传冲突
        if (FileUpload._uploading) {
            if (window.ChatMessages?.addMessage) {
                window.ChatMessages.addMessage('⏳ 文件正在上传中，请等待当前上传完成', 'assistant');
            }
            if (this.$fileInput) this.$fileInput.value = '';
            return;
        }

        // ⭐ 上传前强制登录检测
        if (!this._requireLogin()) {
            if (this.$fileInput) this.$fileInput.value = '';
            return;
        }

        // ⭐ 2026-02-03: 如果已有任务，自动开始新对话
        let state = window.ChatPage?.state || {};
        if (state.taskId) {
            console.log('[ChatInput] 检测到已有任务，自动重置开始新对话');
            this.resetChat();
            // 重新获取 state（resetChat 后 state 已被清空）
            state = window.ChatPage?.state || {};
        }

        // ⭐ 排版模式 → 走简化的转换器流程（不切换到聊天模式）
        const currentMode = state.pendingPipelineType || state.serviceMode || 'audit';
        if (currentMode === 'report_layout') {
            return window.ChatLayout?.handleUpload(files);
        }

        this.showChatMode();

        // ⭐ 上传前预检：文件大小是否超过当前套餐限制（在渲染上传卡片之前拦截）
        const _precheckFailed = await FileUpload._preCheckUploadSize(files);
        if (_precheckFailed) {
            if (this.$fileInput) this.$fileInput.value = '';
            return;
        }

        // ⭐ 设置上传锁 + 保存文件用于失败重试
        FileUpload._uploading = true;
        FileUpload._retryFiles = Array.from(files);

        // ⭐ 上传卡片：每行含左色条 + 文件类型图标 + 阶段文字 + 分类标签
        const totalSizeMB = Array.from(files).reduce((sum, f) => sum + f.size, 0) / 1024 / 1024;

        // ⭐ 预计算累积大小百分比（精确映射上传进度到文件索引，大小文件混合时更准确）
        const totalSizeBytes = totalSizeMB * 1024 * 1024 || 1;
        const _cumSizePct = [];
        let _cumSize = 0;
        for (const f of files) { _cumSize += f.size; _cumSizePct.push(_cumSize / totalSizeBytes); }

        // 扩展名 → 小徽章颜色
        const extStyle = (name) => {
            const e = (name.split('.').pop() || 'file').toLowerCase().slice(0, 4);
            const clr = { pdf: ['#7f1d1d', '#fca5a5'], xlsx: ['#064e3b', '#6ee7b7'], xls: ['#064e3b', '#6ee7b7'], xlsm: ['#064e3b', '#6ee7b7'], docx: ['#1e3a8a', '#93c5fd'], doc: ['#1e3a8a', '#93c5fd'], png: ['#78350f', '#fcd34d'], jpg: ['#78350f', '#fcd34d'], jpeg: ['#78350f', '#fcd34d'], zip: ['#4c1d95', '#c4b5fd'], rar: ['#4c1d95', '#c4b5fd'] };
            const [bg, fg] = clr[e] || ['#1c1c2e', '#4b5563'];
            return { ext: e, bg, fg };
        };

        // 切换展开/折叠
        const toggleFn = `(function(){var l=document.getElementById('upload-file-list'),t=document.getElementById('upload-toggle');if(!l)return;var col=l.dataset.collapsed==='1';if(col){l.style.transition='max-height 0.4s ease-out,opacity 0.3s';l.style.maxHeight=(l.dataset.fullHeight||'600px');l.style.opacity='1';l.dataset.collapsed='0';t.innerHTML='<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="18 15 12 9 6 15"/></svg>';}else{l.dataset.fullHeight=l.scrollHeight+'px';l.style.transition='max-height 0.4s ease-out,opacity 0.3s';l.style.maxHeight='0';l.style.opacity='0';l.dataset.collapsed='1';t.innerHTML='<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="6 9 12 15 18 9"/></svg>';}})()`;

        const fileListItems = Array.from(files).map((f, i) => {
            const sizeMB = (f.size / 1024 / 1024).toFixed(1);
            const shortName = f.name.length > 40 ? f.name.substring(0, 37) + '…' : f.name;
            const es = extStyle(f.name);
            return `<div id="urow-${i}" class="flex items-center gap-3 px-4 opacity-0" style="height:36px;transition:opacity 0.2s,background 0.25s;border-bottom:1px solid rgba(255,255,255,0.03)">
                <span id="uext-${i}" style="flex-shrink:0;min-width:30px;padding:0 5px;height:16px;border-radius:3px;font-size:9px;font-weight:700;text-transform:uppercase;text-align:center;line-height:16px;letter-spacing:0.05em;background:rgba(255,255,255,0.06);color:#6b7280;transition:background 0.25s,color 0.25s">${es.ext}</span>
                <div id="uname-${i}" class="flex-1 text-xs truncate" style="color:#9ca3af;transition:color 0.25s">${shortName}</div>
                <span id="ucat-${i}" class="hidden text-xs shrink-0" style="color:#6b7280;font-size:10px;letter-spacing:0.03em"></span>
                <span id="usz-${i}" class="text-xs tabular-nums shrink-0" style="color:#6b7280;min-width:40px;text-align:right;transition:color 0.25s">${sizeMB}MB</span>
            </div>`;
        }).join('');

        const uploadCardHtml = `
            <div id="unified-file-card" class="w-full max-w-lg overflow-hidden" style="background:#0a0c10;border:1px solid #1a1f2e;border-radius:10px">
                <div id="upload-header" class="flex items-center gap-3 px-4 cursor-pointer select-none" style="height:44px" onclick="${toggleFn.replace(/"/g, '&quot;').replace(/\n/g, '')}">
                    <span id="upload-spinner" class="inline-block w-3 h-3 border-2 border-violet-600 border-t-transparent rounded-full animate-spin shrink-0"></span>
                    <span id="ufc-upload-title" class="text-xs flex-1 truncate" style="color:#6b7280">正在上传 <span style="color:#9ca3af;font-weight:500">${files.length} 个文件</span> · ${totalSizeMB.toFixed(1)} MB</span>
                    <span id="upload-percent" class="text-xs shrink-0 tabular-nums" style="color:#6ee7b7;font-variant-numeric:tabular-nums">0%</span>
                    <span id="upload-toggle" class="shrink-0" style="color:#374151;display:flex;align-items:center"><svg xmlns="http://www.w3.org/2000/svg" width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="18 15 12 9 6 15"/></svg></span>
                </div>
                <div style="height:1px;background:#111520;position:relative;overflow:hidden">
                    <div id="upload-progress-bar" style="position:absolute;left:0;top:0;height:1px;width:0%;transition:width 0.4s ease,background 0.5s;background:#4f46e5"></div>
                </div>
                <div id="upload-file-list" class="overflow-hidden" style="max-height:520px;transition:max-height 0.4s cubic-bezier(0.4,0,0.2,1),opacity 0.3s" data-collapsed="0">
                    ${fileListItems}
                </div>
            </div>
        `;

        if (window.ChatMessages?.addMessageHTML) {
            window.ChatMessages.addMessageHTML(uploadCardHtml, 'assistant');
        }

        // ⭐ 计算 pipelineType（在XHR之前）— 复用上面已声明的 currentMode
        const pipelineType = (currentMode === 'audit') ? 'audit'
            : (currentMode === 'preaudit') ? 'preaudit'
                : (currentMode === 'clean') ? 'clean'
                    : (currentMode === 'tax') ? 'tax'
                        : (currentMode === 'rd') ? 'rd'
                            : 'audit';

        // ⭐ 判断是否走 OSS 直传（公网 opencpai.com 绕过 CF Tunnel）
        const _ossEnabled = window.OSSUpload &&
            window.OSSUpload.shouldUseOSS(files[0]) &&
            await window.OSSUpload.isEnabled().catch(() => false);

        try {
            const formData = new FormData();
            for (let i = 0; i < files.length; i++) {
                formData.append('files', files[i]);
            }

            let scanTimer = null;
            let scanIdx = 0;
            let bytesDone = false;

            // ─── 单行状态切换（新 DOM 结构）───
            const setFileState = (i, mode, catLabel) => {
                const $row = document.getElementById(`urow-${i}`);
                const $ext = document.getElementById(`uext-${i}`);
                const $name = document.getElementById(`uname-${i}`);
                const $cat = document.getElementById(`ucat-${i}`);
                const $sz = document.getElementById(`usz-${i}`);
                if (!$row) return;
                $row.style.opacity = '1';
                if (mode === 'uploading') {
                    if ($ext) { $ext.style.background = 'rgba(109,40,217,0.3)'; $ext.style.color = '#a78bfa'; }
                    if ($name) { $name.style.color = '#9ca3af'; }
                } else if (mode === 'uploaded') {
                    if ($ext) { $ext.style.background = 'rgba(79,70,229,0.2)'; $ext.style.color = '#818cf8'; }
                } else if (mode === 'scanning') {
                    if ($ext) { $ext.style.background = 'rgba(14,165,233,0.25)'; $ext.style.color = '#38bdf8'; }
                    if ($name) { $name.style.color = '#bae6fd'; }
                    if ($row) { $row.style.background = 'rgba(14,165,233,0.05)'; }
                } else if (mode === 'done') {
                    if ($ext) { $ext.style.background = 'rgba(16,185,129,0.15)'; $ext.style.color = '#34d399'; }
                    if ($name) { $name.style.color = '#e5e7eb'; }
                    if ($row) { $row.style.background = ''; }
                    if ($sz) { $sz.style.color = '#9ca3af'; }
                    if ($cat && catLabel) {
                        $cat.textContent = catLabel;
                        $cat.style.color = '#6b7280';
                        $cat.classList.remove('hidden');
                    }
                } else if (mode === 'idle') {
                    if ($ext) { $ext.style.background = 'rgba(255,255,255,0.06)'; $ext.style.color = '#6b7280'; }
                }
            };

            // 页面一渲染就把所有行淡入（idle 灰色）
            requestAnimationFrame(() => {
                for (let fi = 0; fi < files.length; fi++) setFileState(fi, 'idle');
            });

            const result = await new Promise((resolve, reject) => {
                // ─── 普通上传函数（CF Tunnel / 直连后端）───
                const doNormalUpload = () => {
                    const xhr = new XMLHttpRequest();

                    // ⭐ 逐文件状态：按字节百分比推进
                    let lastFileIdx = -1;
                    xhr.upload.onprogress = (e) => {
                        if (!e.lengthComputable) return;
                        const percent = Math.round((e.loaded / e.total) * 100);
                        const $percent = document.getElementById('upload-percent');
                        const $globalBar = document.getElementById('upload-progress-bar');
                        if ($percent) $percent.textContent = `${percent}%`;
                        if ($globalBar) $globalBar.style.width = `${percent}%`;

                        // ⭐ 按累积文件大小映射进度（大小文件混合时精确到文件粒度）
                        const _fi = _cumSizePct.findIndex(p => percent / 100 <= p);
                        const fileIdx = _fi >= 0 ? _fi : files.length - 1;
                        while (lastFileIdx < fileIdx - 1) { lastFileIdx++; setFileState(lastFileIdx, 'uploaded'); }
                        if (fileIdx > lastFileIdx) { lastFileIdx = fileIdx; setFileState(lastFileIdx, 'uploading'); }

                        if (percent >= 100 && !bytesDone) {
                            bytesDone = true;
                            for (let fi = 0; fi < files.length; fi++) setFileState(fi, 'uploaded');
                            if ($globalBar) { $globalBar.style.background = '#4f46e5'; $globalBar.style.width = '100%'; }
                            if ($percent) $percent.textContent = '';
                            // Header: 蓝色 spinner + 计时器
                            const $spinner = document.getElementById('upload-spinner');
                            const $title = document.getElementById('ufc-upload-title');
                            if ($spinner) $spinner.className = 'inline-block w-3 h-3 border-2 border-sky-500 border-t-transparent rounded-full animate-spin shrink-0';
                            if ($title) $title.innerHTML = `<span style="color:#6b7280">已上传 </span><span style="color:#9ca3af;font-weight:500">${fileCount} 个文件</span><span style="color:#6b7280"> · </span><span style="color:#7dd3fc">智能识别中</span><span style="color:#374151">&thinsp;</span><span id="upload-identify-timer" style="color:#475569;font-variant-numeric:tabular-nums;font-size:0.7rem">00.00</span>`;
                            window._identifyStartTime = performance.now();
                            if (window._identifyTimer) clearInterval(window._identifyTimer);
                            window._identifyTimer = setInterval(() => {
                                const ms = performance.now() - window._identifyStartTime;
                                const el = document.getElementById('upload-identify-timer');
                                if (el) el.textContent = `${String(Math.floor(ms / 1000)).padStart(2, '0')}.${String(Math.floor((ms % 1000) / 10)).padStart(2, '0')}`;
                            }, 30);
                            // 扫描动画：循环扫描（持续运行直到服务器响应）
                            // perMs: 每个文件停留时长。多文件时较快产生波浪感，单文件慢脉冲
                            const perMs = Math.min(800, Math.max(350, Math.floor(4000 / Math.max(files.length, 2))));
                            let lastScanIdx = -1;
                            const startScan = () => {
                                if (lastScanIdx >= 0) setFileState(lastScanIdx, 'uploaded');
                                setFileState(scanIdx, 'scanning');
                                lastScanIdx = scanIdx;
                                scanIdx = (scanIdx + 1) % files.length; // 循环
                                scanTimer = setTimeout(startScan, perMs);
                            };
                            setTimeout(startScan, 150);
                        }
                    };

                    xhr.onload = () => {
                        if (xhr.status >= 200 && xhr.status < 300) {
                            try { resolve(JSON.parse(xhr.responseText)); }
                            catch (e) { reject(new Error('解析响应失败')); }
                        } else {
                            let errMsg = window.utils.friendlyHttpError(xhr.status);
                            try {
                                const errBody = JSON.parse(xhr.responseText || '{}');
                                if (errBody && errBody.detail) errMsg = errBody.detail;
                            } catch (_) { /* 忽略JSON解析失败，保留HTTP状态 */ }
                            if (xhr.status === 413) {
                                if (errMsg.startsWith('HTTP')) {
                                    errMsg = '本次上传文件总大小超过限制，请减少文件数量/大小或升级套餐';
                                }
                                const sizeErr = new Error(errMsg);
                                sizeErr.isUploadSizeLimit = true;
                                reject(sizeErr);
                            } else {
                                reject(new Error(errMsg));
                            }
                        }
                    };
                    xhr.onerror = () => reject(new Error('网络错误'));
                    xhr.open('POST', `${this.backendUrl}/api/upload-and-unpack`);
                    // ⭐ JWT授权头
                    const uploadToken = window.utils?.getToken?.();
                    if (uploadToken) xhr.setRequestHeader('Authorization', `Bearer ${uploadToken}`);
                    xhr.onreadystatechange = () => {
                        if (xhr.readyState === 4 && xhr.status === 401) {
                            window.utils?.refreshAccessToken?.().then(ok => {
                                if (!ok) {
                                    if (typeof window.openAuthModal === 'function') window.openAuthModal('login');
                                    else window.location.href = '/auth/login.html?redirect=' + encodeURIComponent(window.location.pathname);
                                }
                            });
                        }
                    };
                    xhr.send(formData);
                }; // end doNormalUpload

                // ─── 分流：OSS 直传（失败自动回退普通上传）or 普通上传 ───
                if (_ossEnabled) {
                    window.OSSUpload.uploadFiles(files, null, (pct, text) => {
                        const $percent = document.getElementById('upload-percent');
                        const $globalBar = document.getElementById('upload-progress-bar');
                        const $title = document.getElementById('ufc-upload-title');
                        if ($percent) $percent.textContent = pct < 100 ? `${pct}%` : '';
                        if ($globalBar) $globalBar.style.width = `${pct}%`;
                        if (text && $title) $title.innerHTML =
                            `<span style="color:#6b7280">上传中 </span><span style="color:#9ca3af;font-weight:500">${text}</span>`;
                        if (pct >= 92 && !bytesDone) {
                            bytesDone = true;
                            for (let fi = 0; fi < files.length; fi++) setFileState(fi, 'uploaded');
                            if ($globalBar) { $globalBar.style.background = '#4f46e5'; }
                            if ($title) $title.innerHTML =
                                `<span style="color:#6b7280">已上传 </span><span style="color:#9ca3af;font-weight:500">${fileCount} 个文件</span><span style="color:#6b7280"> · </span><span style="color:#7dd3fc">智能识别中</span><span style="color:#374151">&thinsp;</span><span id="upload-identify-timer" style="color:#475569;font-variant-numeric:tabular-nums;font-size:0.7rem">00.00</span>`;
                            window._identifyStartTime = performance.now();
                            if (window._identifyTimer) clearInterval(window._identifyTimer);
                            window._identifyTimer = setInterval(() => {
                                const ms = performance.now() - window._identifyStartTime;
                                const el = document.getElementById('upload-identify-timer');
                                if (el) el.textContent = `${String(Math.floor(ms / 1000)).padStart(2, '0')}.${String(Math.floor((ms % 1000) / 10)).padStart(2, '0')}`;
                            }, 30);
                            const perMs = Math.min(800, Math.max(350, Math.floor(4000 / Math.max(files.length, 2))));
                            let lastScanIdx = -1;
                            const startScan = () => {
                                if (lastScanIdx >= 0) setFileState(lastScanIdx, 'uploaded');
                                setFileState(scanIdx, 'scanning');
                                lastScanIdx = scanIdx;
                                scanIdx = (scanIdx + 1) % files.length;
                                scanTimer = setTimeout(startScan, perMs);
                            };
                            setTimeout(startScan, 150);
                        }
                    }).then(resolve).catch((ossErr) => {
                        // ⭐ 文件大小超限：不降级，直接拒绝
                        if (ossErr.isUploadSizeLimit) {
                            reject(ossErr);
                            return;
                        }
                        // ⭐ OSS 失败 → 自动回退普通上传
                        console.warn('[Upload] OSS 失败，自动回退普通上传:', ossErr.message);
                        bytesDone = false;
                        const $globalBar = document.getElementById('upload-progress-bar');
                        const $title = document.getElementById('ufc-upload-title');
                        if ($globalBar) { $globalBar.style.width = '0%'; }
                        if ($title) $title.innerHTML = `<span style="color:#6b7280">切换上传通道...</span>`;
                        for (let fi = 0; fi < files.length; fi++) setFileState(fi, 'idle');
                        doNormalUpload();
                    });
                } else {
                    doNormalUpload();
                } // end 分流
            });

            // ⭐ 服务器响应 ─ 停计时 → 交错变绿 → 自动折叠 → 任务卡片
            if (window._identifyTimer) { clearInterval(window._identifyTimer); window._identifyTimer = null; }
            if (scanTimer) { clearTimeout(scanTimer); scanTimer = null; }
            const idElapsedMs = window._identifyStartTime ? (performance.now() - window._identifyStartTime) : 0;
            const idElapsed = `${String(Math.floor(idElapsedMs / 1000)).padStart(2, '0')}.${String(Math.floor((idElapsedMs % 1000) / 10)).padStart(2, '0')}`;

            // ⭐ 保存 task_id
            if (result.task_id && state) state.taskId = result.task_id;

            // ⭐ 保存后端返回的元数据（公司名称、审计日期）
            if (state) {
                if (result.company_name) state.companyName = result.company_name;
                if (result.audit_date) state.auditDate = result.audit_date;
            }

            // ⭐ 收集分类结果
            const classifiedFiles = {
                balance: null, journal: null, statement: [],
                prior_report: null, income_tax_annual: null, income_tax_quarterly: null,
                vat_return: null,
            };
            const catLabelMap = {};
            const catLabels = {
                balance: '余额表', journal: '序时账',
                statement: '报表', statement_bs: '资产负债表', statement_is: '利润表', statement_cf: '现金流',
                prior_report: '审计报告', audit_report: '审计报告', audit: '审计报告',
                income_tax_annual: '所得税年报', income_tax_quarterly: '所得税预缴',
                pdf: '附件', excel: '表格', other: '其他',
            };
            if (result.files && result.files.length > 0) {
                if (!state.uploadedFiles) state.uploadedFiles = [];
                result.files.forEach(f => {
                    catLabelMap[f.filename] = f.category_cn || catLabels[f.category] || f.category;
                    state.uploadedFiles.push({ name: f.filename, category: f.category, category_cn: f.category_cn || f.category });
                    if (f.category === 'balance') classifiedFiles.balance = f.filename;
                    else if (f.category === 'journal') classifiedFiles.journal = f.filename;
                    else if (['financial', 'statement', 'balance_sheet', 'profit_statement', 'cash_flow', 'statement_bs', 'statement_is', 'statement_cf', 'excel'].includes(f.category)) {
                        if (f.category !== 'excel' || f.filename.includes('报表') || f.filename.includes('利润') || f.filename.includes('资产负债'))
                            classifiedFiles.statement.push(f.filename);
                    } else if (['audit_report', 'prior_report', 'audit', 'pdf'].includes(f.category)) {
                        if (f.filename.includes('审计') || f.filename.includes('报告') || f.category !== 'pdf')
                            classifiedFiles.prior_report = f.filename;
                    } else if (f.category === 'income_tax_annual') classifiedFiles.income_tax_annual = f.filename;
                    else if (f.category === 'income_tax_quarterly') classifiedFiles.income_tax_quarterly = f.filename;
                    else if (['vat_return', 'vat_return_general', 'vat_return_small_scale', 'schedule_vat'].includes(f.category)) classifiedFiles.vat_return = f.filename;
                });
            }

            // ⭐ 交错点亮（20ms/文件，11文件≈220ms）
            const staggerMs = Math.min(20, Math.floor(150 / Math.max(files.length, 1)));
            for (let fi = 0; fi < files.length; fi++) {
                // ⭐ 多Sheet文件: 服务器返回 "文件名 - Sheet名"，原始名是 "文件名.xlsx"
                const baseName = files[fi].name.replace(/\.[^.]+$/, '');
                const catLabel = catLabelMap[files[fi].name] ||
                    Object.keys(catLabelMap).filter(k => k.startsWith(baseName)).map(k => catLabelMap[k])[0] || '';
                setTimeout(() => setFileState(fi, 'done', catLabel), fi * staggerMs);
            }
            const allDoneMs = files.length * staggerMs;

            // Header→"识别完成"（与最后一个文件同步）
            setTimeout(() => {
                const $uspinner = document.getElementById('upload-spinner');
                const $utitle = document.getElementById('ufc-upload-title');
                if ($uspinner) { $uspinner.className = ''; Object.assign($uspinner.style, { color: '#10b981', fontWeight: '700', fontSize: '0.875rem', flexShrink: '0', lineHeight: '1' }); $uspinner.textContent = '✓'; }
                if ($utitle) $utitle.innerHTML = `<span style="color:#10b981;font-weight:600">识别完成</span><span style="color:#4b5563"> · ${fileCount} 个文件 · ${idElapsed}s</span>`;
            }, allDoneMs);

            // ⭐ 判断用户是否已显式选择了任务模式
            const isExplicitMode = !!state.pendingPipelineType ||
                (state.serviceMode && state.serviceMode !== 'consult');
            console.log(`[ChatInput] handleFileSelect 模式判断: isExplicit=${isExplicitMode}, pending=${state.pendingPipelineType}, service=${state.serviceMode}, final=${pipelineType}`);

            const showFn = window.ChatResult?.showFileCardsUI?.bind?.(window.ChatResult)
                || window.ChatPage?.showFileCardsUI?.bind?.(window.ChatPage);
            setTimeout(() => {
                delete state.pendingPipelineType;
                if (isExplicitMode) {
                    // 路径A: 用户已选模式 → 直接展示确认卡
                    if (showFn) showFn(classifiedFiles, { pipelineType });
                    console.log(`[ChatInput] 路径A: 显式模式 → showFileCardsUI(${pipelineType})`);
                } else {
                    // 路径B: 咨询模式 → 在识别卡片底部嵌入操作按钮
                    this._showFileCardActions(classifiedFiles);
                    console.log('[ChatInput] 路径B: 咨询模式 → 卡片内嵌操作按钮');
                }
            }, allDoneMs + 80);

            // ⭐ 任务卡片出现后再折叠上传列表（作为背景收尾动画）
            setTimeout(() => {
                const $fl = document.getElementById('upload-file-list');
                const $tog = document.getElementById('upload-toggle');
                if ($fl) {
                    $fl.dataset.fullHeight = $fl.scrollHeight + 'px';
                    $fl.style.maxHeight = $fl.scrollHeight + 'px';
                    requestAnimationFrame(() => requestAnimationFrame(() => {
                        $fl.style.transition = 'max-height 0.35s cubic-bezier(0.4,0,0.2,1),opacity 0.25s';
                        $fl.style.maxHeight = '0';
                        $fl.style.opacity = '0';
                        $fl.dataset.collapsed = '1';
                    }));
                }
                if ($tog) $tog.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="6 9 12 15 18 9"/></svg>';
            }, allDoneMs + 300);

            // ⭐ 上传成功后立即保存初始会话到历史记录
            // 这样即使任务还在处理，用户也能在侧边栏找到这个会话
            if (state.uploadedFiles?.length > 0 && window.ChatSidebar?.saveCurrentSession) {
                // 生成标题：优先使用公司名称，否则用"审计任务 + 时间"
                const title = state.companyName || `审计任务 ${new Date().toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })}`;

                // ⭐ 添加一条系统消息，包含文件上传信息（metadata）
                // 这样切换对话后可以恢复下载卡片
                window.ChatMessages?.addMessage(
                    `已上传 ${state.uploadedFiles.length} 个文件`,
                    'system',
                    {
                        type: 'file_upload',
                        pipelineType: pipelineType,  // ⭐ 保存流水线类型，用于历史恢复时区分卡片风格
                        files: state.uploadedFiles.map(f => ({
                            name: f.name,
                            type: f.type,
                            size: f.size
                        })),
                        classifiedFiles: classifiedFiles
                    }
                );

                // ✅ classify-files 已在 task_history 表创建记录，可以安全传递 taskId
                window.ChatSidebar.saveCurrentSession(title);
                console.log('[ChatInput] 文件上传成功，已创建历史记录:', title);
            }

            FileUpload._retryFiles = null;  // 上传成功，清除重试缓存

        } catch (error) {
            console.error('Upload error:', error);
            // ⭐ 停止所有计时器
            if (window._identifyTimer) { clearInterval(window._identifyTimer); window._identifyTimer = null; }
            if (scanTimer) { clearTimeout(scanTimer); scanTimer = null; }
            // ⭐ 更新上传卡片 header 为错误状态
            const $errSpinner = document.getElementById('upload-spinner');
            const $errTitle = document.getElementById('ufc-upload-title');
            const $errBar = document.getElementById('upload-progress-bar');
            if ($errSpinner) { $errSpinner.className = ''; Object.assign($errSpinner.style, { color: '#ef4444', fontWeight: '700', fontSize: '0.875rem', flexShrink: '0', lineHeight: '1' }); $errSpinner.textContent = '✗'; }
            if ($errTitle) $errTitle.innerHTML = `<span style="color:#ef4444;font-weight:600">上传失败</span>`;
            if ($errBar) { $errBar.style.background = '#ef4444'; $errBar.style.width = '100%'; }

            // ⭐ 文件大小超限：友好提示 + 内嵌升级链接（不自动弹窗）
            if (error.isUploadSizeLimit) {
                const upgradeHtml = `<div class="w-full max-w-lg flex items-center gap-3 px-4 py-3 rounded-xl border border-amber-500/20" style="background:rgba(245,158,11,0.08)">
                    <span class="text-sm text-amber-200 flex-1">⚠️ ${error.message}</span>
                    <a href="javascript:void(0)" onclick="window.UpgradeModal&&window.UpgradeModal.open()" class="shrink-0 px-3 py-1.5 rounded-lg text-xs text-blue-400 hover:text-blue-300 underline font-medium">查看升级方案 →</a>
                </div>`;
                if (window.ChatMessages?.addMessageHTML) {
                    window.ChatMessages.addMessageHTML(upgradeHtml, 'assistant');
                } else if (window.ChatMessages?.addMessage) {
                    window.ChatMessages.addMessage(`⚠️ ${error.message}`, 'assistant');
                }
            } else {
                // ⭐ 用户友好提示 + 重试按钮
                const userMsg = (error.message || '').includes('OSS') || (error.message || '').includes('PUT')
                    ? '文件上传失败，请检查网络后重试'
                    : `上传失败：${error.message}`;
                const retryHtml = `<div class="w-full max-w-lg flex items-center gap-3 px-4 py-3 rounded-xl border border-red-500/20" style="background:rgba(239,68,68,0.06)">
                    <span class="text-sm text-red-300 flex-1">❌ ${userMsg}</span>
                    <button onclick="FileUpload._retryUpload()" class="shrink-0 px-3 py-1.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.1] text-xs text-gray-300 hover:text-white transition-all border border-white/[0.08]">🔄 重试</button>
                </div>`;
                if (window.ChatMessages?.addMessageHTML) {
                    window.ChatMessages.addMessageHTML(retryHtml, 'assistant');
                } else if (window.ChatMessages?.addMessage) {
                    window.ChatMessages.addMessage(`❌ ${userMsg}`, 'assistant');
                }
            }
        }

        FileUpload._uploading = false;  // ⭐ 释放上传锁
        this.updateUploadedFilesUI();
        if (this.$fileInput) this.$fileInput.value = '';
    },

    /**
     * ⭐ 上传前预检：检查文件大小是否超过当前套餐限制
     * 在渲染上传卡片之前调用，避免卡片一直转圈
     * @returns {boolean} true = 超限已拦截, false = 可以继续
     */
    async _preCheckUploadSize(files) {
        const B = window.BillingV8;
        if (!B || !B.PLAN_UPLOAD_MB) return false; // billing 未加载，由后端兜底

        // ⭐ 获取套餐：优先页面加载时的缓存；取不到再请求；
        //    仍取不到时跳过前端预检由后端兜底，绝不默认按 FREE 拦截
        //    （bugfix 2026-06-10: 体验期专业版被误按免费版 10MB 拦截）
        let plan = null;
        const cached = window._membershipCache?.subscription_plan;
        if (cached) {
            plan = String(cached).toUpperCase();
        } else {
            try {
                if (window.membership?.getMembershipInfo) {
                    // 加超时保护：最多等 3 秒，超时跳过预检
                    const infoPromise = window.membership.getMembershipInfo();
                    const timeoutPromise = new Promise(resolve => setTimeout(() => resolve(null), 3000));
                    const info = await Promise.race([infoPromise, timeoutPromise]);
                    if (info?.subscription_plan) plan = String(info.subscription_plan).toUpperCase();
                }
            } catch { /* 获取失败 → 跳过预检 */ }
        }
        if (!plan || !B.PLAN_UPLOAD_MB[plan]) return false; // 套餐未知 → 不拦截，后端兜底

        const limitMB = B.PLAN_UPLOAD_MB[plan] || B.PLAN_UPLOAD_MB.FREE || 10;
        const limitBytes = limitMB * 1024 * 1024;
        const planNames = B.PLAN_NAMES || {};
        const planName = planNames[plan] || '免费版';
        const tiers = B.PLAN_TIERS || ['FREE', 'BASIC', 'PRO', 'PREMIUM', 'TEAM'];

        // 检查1: 单文件大小
        for (const file of files) {
            if (file.size > limitBytes) {
                const actualMB = (file.size / 1024 / 1024).toFixed(1);
                const currentIdx = tiers.indexOf(plan);
                let upgradeHint = '';
                if (currentIdx < tiers.length - 1) {
                    const nextPlan = tiers[currentIdx + 1];
                    const nextLimit = B.PLAN_UPLOAD_MB[nextPlan] || 50;
                    const nextName = planNames[nextPlan] || nextPlan;
                    upgradeHint = `升级到${nextName}可上传最大 ${nextLimit}MB 文件`;
                }
                FileUpload._showUploadLimitMessage(
                    `文件「${file.name}」大小 ${actualMB}MB，超过当前套餐（${planName}）单文件上限 ${limitMB}MB。${upgradeHint}`
                );
                return true;
            }
        }

        // 检查2: 总批次大小
        const totalBytes = Array.from(files).reduce((sum, f) => sum + f.size, 0);
        if (totalBytes > limitBytes) {
            const totalMB = (totalBytes / 1024 / 1024).toFixed(1);
            const currentIdx = tiers.indexOf(plan);
            let upgradeHint = '';
            if (currentIdx < tiers.length - 1) {
                const nextPlan = tiers[currentIdx + 1];
                const nextLimit = B.PLAN_UPLOAD_MB[nextPlan] || 50;
                const nextName = planNames[nextPlan] || nextPlan;
                upgradeHint = `升级到${nextName}可上传最大 ${nextLimit}MB`;
            }
            FileUpload._showUploadLimitMessage(
                `本次上传共 ${files.length} 个文件，总大小 ${totalMB}MB，超过当前套餐（${planName}）单次上传上限 ${limitMB}MB。${upgradeHint}`
            );
            return true;
        }

        return false;
    },

    /** ⭐ 显示上传超限提示（含升级链接） */
    _showUploadLimitMessage(message) {
        const html = `<div class="w-full max-w-lg flex items-center gap-3 px-4 py-3 rounded-xl border border-amber-500/20" style="background:rgba(245,158,11,0.08)">
            <span class="text-sm text-amber-200 flex-1">⚠️ ${message}</span>
            <a href="javascript:void(0)" onclick="window.UpgradeModal&&window.UpgradeModal.open()" class="shrink-0 px-3 py-1.5 rounded-lg text-xs text-blue-400 hover:text-blue-300 underline font-medium">查看升级方案 →</a>
        </div>`;
        if (window.ChatMessages?.addMessageHTML) {
            window.ChatMessages.addMessageHTML(html, 'assistant');
        } else if (window.ChatMessages?.addMessage) {
            window.ChatMessages.addMessage(`⚠️ ${message}`, 'assistant');
        }
    },

    /** ⭐ 重试上传：使用上次失败时缓存的文件 */
    _retryUpload() {
        const files = FileUpload._retryFiles;
        if (!files || files.length === 0) {
            if (window.ChatMessages?.addMessage) {
                window.ChatMessages.addMessage('⚠️ 无可重试的文件，请重新选择', 'assistant');
            }
            return;
        }
        // 移除旧的上传卡片（清理失败状态的 UI）
        document.getElementById('unified-file-card')?.closest('.message-wrapper')?.remove();
        // 构造合成 FileList 并触发上传
        const dt = new DataTransfer();
        for (const f of files) dt.items.add(f);
        const $input = window.ChatInput?.$fileInput;
        if ($input) {
            $input.files = dt.files;
            $input.dispatchEvent(new Event('change', { bubbles: true }));
        }
    },

};

// ========== 暴露到全局 ==========
window.FileUpload = FileUpload;
