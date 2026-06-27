/**
 * unified-dropzone.js — 统一文件拖放上传组件 v1.0
 *
 * 设计目标:
 *   - 解决"双文件上传"场景下各模块各写一套 _onDrop/_onFileSelect/_addFiles 的重复
 *   - 单一拖放区 + N 槽自动分类（基于文件名启发式）
 *   - 内部复用 UploadProgress + OSSUpload，外部只关心上传完成回调
 *
 * 用法:
 *   const ctrl = UnifiedDropzone.create(mountEl, {
 *       slots: [
 *           { key: 'balance', label: '科目余额表', icon: '📊',
 *             classify: name => /余额|科目|试算/i.test(name) },
 *           { key: 'journal', label: '序时账', icon: '📋',
 *             classify: name => /序时|凭证|明细账/i.test(name) },
 *       ],
 *       accept: '.xls,.xlsx,.xlsm,.et',
 *       uploadEndpoint: '/api/journal-merge/upload',         // 直连
 *       ossEndpoint:    '/api/journal-merge/upload-oss',     // OSS（可选）
 *       onChange: (slotsState) => {},   // 文件变化（选中/移除）回调
 *   });
 *   // 取已选文件: ctrl.getFile('balance')
 *   // 上传所有: const paths = await ctrl.uploadAll();  // {balance: '/xx', journal: '/yy'}
 *   // 重置: ctrl.reset()
 *
 * 设计原则:
 *   - 自包含，不污染全局状态
 *   - 失败优雅降级（无 OSS / 无 UploadProgress 都能跑）
 *   - 每个公开方法带 [UnifiedDropzone] 日志
 *
 * 版本: 1.0  日期: 2026-05-01
 */

'use strict';

(function () {

    // ──────────────────────────────────────────────────────────
    // 工具：文件名分类（纯函数，可单测）
    // ──────────────────────────────────────────────────────────

    /**
     * 根据文件名将文件归入某个 slot
     * @param {string} filename - 文件名
     * @param {Array} slots - [{key, classify(name)=>bool}, ...]
     * @returns {string|null} 命中的 slot.key，或 null（无匹配）
     */
    function classifyByFilename(filename, slots) {
        if (!filename || !Array.isArray(slots)) return null;
        for (const slot of slots) {
            if (typeof slot.classify === 'function' && slot.classify(filename)) {
                return slot.key;
            }
        }
        return null;
    }

    /**
     * 把多个文件分配到 N 个槽
     * 规则：
     *   1. 优先用 classify() 命中
     *   2. 命中失败的文件，依次填充未占用的槽
     *   3. 同一槽已有文件时，新文件覆盖（用户重选）
     *
     * @returns {Object} { assigned: {key: File}, rejected: [File] }
     */
    function assignFilesToSlots(files, slots, currentState) {
        const assigned = { ...(currentState || {}) };
        const rejected = [];

        // Pass 1: 文件名命中
        const unmatched = [];
        for (const f of files) {
            const key = classifyByFilename(f.name, slots);
            if (key) {
                assigned[key] = f;
            } else {
                unmatched.push(f);
            }
        }

        // Pass 2: 未命中文件填充空槽
        for (const f of unmatched) {
            const emptySlot = slots.find(s => !assigned[s.key]);
            if (emptySlot) {
                assigned[emptySlot.key] = f;
            } else {
                rejected.push(f);
            }
        }

        return { assigned, rejected };
    }

    // ──────────────────────────────────────────────────────────
    // HTML 模板
    // ──────────────────────────────────────────────────────────

    function escapeHtml(s) {
        return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;')
            .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }

    function renderTemplate(opts) {
        // 槽位行：默认 hidden，文件分配后才显示（对齐现金流卡片视觉）
        const slotRows = opts.slots.map(s => `
            <div class="ud-slot-row hidden items-center gap-2 px-3 py-2 rounded-lg bg-white/5 border border-white/10"
                 data-slot="${s.key}">
                <span class="text-base">${s.icon || '📄'}</span>
                <span class="text-xs text-gray-400 min-w-[6em]">${escapeHtml(s.label)}</span>
                <span class="ud-slot-filename flex-1 text-xs text-sky-300 truncate">—</span>
                <button class="ud-slot-remove text-xs text-gray-500 hover:text-red-400"
                        data-slot="${s.key}" type="button">&times;</button>
            </div>`).join('');

        const acceptAttr = opts.accept || '.xls,.xlsx,.xlsm,.et,.csv';
        const n = opts.slots.length;
        const mainText = opts.mainText
            || (n === 1 ? '拖拽文件到此处，或点击选择' : `拖拽 ${n} 个文件到此处，或点击选择`);
        const labelChain = opts.slots.map(s => s.label).join(' + ');
        const helpHint = opts.helpHint || `${labelChain} · 支持 .xlsx/.xls/.xlsm`;

        return `
        <div class="ud-zone relative flex flex-col items-center justify-center gap-1.5 p-5 rounded-xl
                    border-2 border-dashed border-white/20 hover:border-sky-400/40
                    transition-all cursor-pointer">
            <input type="file" multiple class="hidden" accept="${acceptAttr}">
            <div class="w-9 h-9 rounded-full bg-sky-500/20 flex items-center justify-center">
                <svg class="w-4 h-4 text-sky-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2"
                          d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12"/>
                </svg>
            </div>
            <span class="text-sm text-gray-400">${escapeHtml(mainText)}</span>
            <span class="text-xs text-gray-600">${escapeHtml(helpHint)}</span>
        </div>
        <div class="ud-slots space-y-1.5 mt-2">${slotRows}</div>
        <div class="ud-progress-mount mt-2"></div>`;
    }

    // ──────────────────────────────────────────────────────────
    // 控制器
    // ──────────────────────────────────────────────────────────

    function create(mountEl, opts) {
        if (!mountEl) throw new Error('[UnifiedDropzone] mountEl 必传');
        if (!opts || !Array.isArray(opts.slots) || opts.slots.length === 0) {
            throw new Error('[UnifiedDropzone] opts.slots 必传且非空');
        }
        console.log('[UnifiedDropzone] create slots=', opts.slots.map(s => s.key));

        mountEl.innerHTML = renderTemplate(opts);
        const zone = mountEl.querySelector('.ud-zone');
        const input = mountEl.querySelector('input[type=file]');

        const state = {
            files: {},          // {slotKey: File}
            serverPaths: {},    // {slotKey: '/uploads/...'} — 样本演示/预上传场景跳过上传
            uploading: false,
        };

        function _renderSlots() {
            // 有文件/服务器路径 -> 显示+高亮；否则整行隐藏
            mountEl.querySelectorAll('.ud-slot-row').forEach(row => {
                const key = row.dataset.slot;
                const file = state.files[key];
                const serverPath = state.serverPaths[key];
                const lbl = row.querySelector('.ud-slot-filename');
                if (file || serverPath) {
                    if (lbl) {
                        lbl.textContent = file?.name
                            || (serverPath ? serverPath.split(/[\\/]/).pop() : '—');
                    }
                    row.classList.remove('hidden');
                    row.classList.add('flex', 'border-sky-500/30');
                } else {
                    if (lbl) lbl.textContent = '—';
                    row.classList.add('hidden');
                    row.classList.remove('flex', 'border-sky-500/30');
                }
            });
            if (typeof opts.onChange === 'function') {
                try { opts.onChange({ ...state.files }); } catch (e) { console.warn('[UnifiedDropzone] onChange 抛错', e); }
            }
        }

        function _addFiles(files) {
            if (state.uploading) {
                console.warn('[UnifiedDropzone] 上传中，禁止修改文件');
                return;
            }
            const arr = Array.from(files || []);
            if (arr.length === 0) return;
            console.log('[UnifiedDropzone] _addFiles count=', arr.length);

            const { assigned, rejected } = assignFilesToSlots(arr, opts.slots, state.files);
            state.files = assigned;
            _renderSlots();

            if (rejected.length > 0 && window.ChatMessages?.addMessage) {
                window.ChatMessages.addMessage(
                    `⚠️ 已忽略 ${rejected.length} 个无法归类的文件（槽位已满）`,
                    'assistant',
                );
            }
        }

        // 事件绑定
        zone.addEventListener('click', () => input.click());
        zone.addEventListener('dragover', e => {
            e.preventDefault();
            zone.classList.add('border-sky-400/60', 'bg-sky-500/5');
        });
        zone.addEventListener('dragleave', () => {
            zone.classList.remove('border-sky-400/60', 'bg-sky-500/5');
        });
        zone.addEventListener('drop', e => {
            e.preventDefault();
            zone.classList.remove('border-sky-400/60', 'bg-sky-500/5');
            _addFiles(e.dataTransfer?.files);
        });
        input.addEventListener('change', e => {
            _addFiles(e.target.files);
            e.target.value = '';
        });

        // 槽位移除
        mountEl.addEventListener('click', e => {
            const btn = e.target.closest('.ud-slot-remove');
            if (!btn || state.uploading) return;
            const key = btn.dataset.slot;
            delete state.files[key];
            _renderSlots();
        });

        // ──────────────────────────────────────
        // 上传单个文件 (内部)
        // ──────────────────────────────────────
        async function _uploadOne(file) {
            const backendUrl = window.ChatInput?.backendUrl || '';
            const ossEnabled = window.OSSUpload && opts.ossEndpoint
                && await window.OSSUpload.isEnabled?.();
            const useOSS = ossEnabled && window.OSSUpload.shouldUseOSS?.(file);

            // 🛡️ 前置文件大小检查
            if (window.OSSUpload?.checkFileSizeLimit) {
                await window.OSSUpload.checkFileSizeLimit([file]);
            }

            if (useOSS) {
                console.log('[UnifiedDropzone] _uploadOne via OSS:', file.name);
                const data = await window.OSSUpload.uploadToModule(
                    [file], opts.ossEndpoint,
                );
                const path = data.journal_files?.[0]?.path
                    || data.files?.[0]?.path
                    || data.path;
                if (!path) throw new Error('OSS 上传后未返回有效路径');
                return path;
            }

            console.log('[UnifiedDropzone] _uploadOne via direct:', file.name);
            const fd = new FormData();
            fd.append('files', file);
            const resp = await window.utils.fetchWithAuth(
                `${backendUrl}${opts.uploadEndpoint}`,
                { method: 'POST', body: fd },
            );
            if (!resp.ok) {
                const err = await resp.json().catch(() => ({}));
                if (resp.status === 413) {
                    const sizeErr = new Error(err.detail || '文件过大，请升级套餐');
                    sizeErr.isUploadSizeLimit = true;
                    throw sizeErr;
                }
                throw new Error(err.detail || `上传失败 HTTP ${resp.status}`);
            }
            const data = await resp.json();
            const path = data.journal_files?.[0]?.path
                || data.files?.[0]?.path
                || data.path;
            if (!path) throw new Error('上传后未返回有效路径');
            return path;
        }

        // ──────────────────────────────────────
        // 上传所有槽（公开方法）
        // ──────────────────────────────────────
        async function uploadAll() {
            console.log('[UnifiedDropzone] uploadAll start');
            if (state.uploading) throw new Error('上传中，请勿重复提交');
            const missing = opts.slots.filter(s => !state.files[s.key] && !state.serverPaths[s.key]);
            if (missing.length > 0) {
                throw new Error(`请先选择: ${missing.map(s => s.label).join('、')}`);
            }

            state.uploading = true;
            zone.style.pointerEvents = 'none';
            zone.style.opacity = '0.5';

            const progMount = mountEl.querySelector('.ud-progress-mount');
            let progress = null;
            if (window.UploadProgress?.show && progMount) {
                // UploadProgress.show 自带假进度曲线，无需手动 update
                progress = window.UploadProgress.show(progMount, {
                    text: `📤 正在上传 ${opts.slots.length} 个文件...`,
                });
            }

            try {
                const paths = {};
                for (const s of opts.slots) {
                    // 样本演示/预上传跳过上传
                    if (state.serverPaths[s.key]) {
                        paths[s.key] = state.serverPaths[s.key];
                        continue;
                    }
                    const file = state.files[s.key];
                    paths[s.key] = await _uploadOne(file);
                }
                progress?.stop?.(true);
                console.log('[UnifiedDropzone] uploadAll done paths=', paths);
                return paths;
            } catch (e) {
                progress?.stop?.(false);
                throw e;
            } finally {
                state.uploading = false;
                zone.style.pointerEvents = '';
                zone.style.opacity = '';
            }
        }

        /**
         * 设置某个槽为“已在服务器上”状态。
         * 样本演示/预上传场景使用：uploadAll() 会跳过上传直接返回该路径。
         */
        function setServerPath(slotKey, serverPath) {
            if (!opts.slots.some(s => s.key === slotKey)) {
                console.warn('[UnifiedDropzone] setServerPath: 未知槽', slotKey);
                return;
            }
            state.serverPaths[slotKey] = serverPath;
            _renderSlots();
            if (typeof opts.onChange === 'function') {
                try {
                    opts.onChange({
                        ...state.files,
                        ...Object.fromEntries(
                            Object.entries(state.serverPaths).map(([k, v]) => [k, { name: v.split(/[\\/]/).pop(), serverPath: v }]),
                        ),
                    });
                } catch (e) { /* noop */ }
            }
        }

        function reset() {
            console.log('[UnifiedDropzone] reset');
            state.files = {};
            state.serverPaths = {};
            state.uploading = false;
            _renderSlots();
            zone.style.pointerEvents = '';
            zone.style.opacity = '';
            const pm = mountEl.querySelector('.ud-progress-mount');
            if (pm) pm.innerHTML = '';
        }

        function getFile(slotKey) { return state.files[slotKey] || null; }
        function getAllReady() {
            return opts.slots.every(s => state.files[s.key] || state.serverPaths[s.key]);
        }
        function getFiles() { return { ...state.files }; }

        _renderSlots();

        return { uploadAll, reset, getFile, getFiles, getAllReady, setServerPath };
    }

    // ──────────────────────────────────────────────────────────
    // 导出（浏览器 + Node）
    // ──────────────────────────────────────────────────────────

    const api = {
        create,
        // 暴露内部纯函数供单元测试
        _classifyByFilename: classifyByFilename,
        _assignFilesToSlots: assignFilesToSlots,
    };

    if (typeof window !== 'undefined') {
        window.UnifiedDropzone = api;
    }
    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    }
})();
