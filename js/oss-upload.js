/**
 * OpenCPAi OSS 直传模块
 * oss-upload.js
 * =======================================
 * 当文件 >= OSS_THRESHOLD 时，绕过 Cloudflare Tunnel 直传阿里云 OSS。
 * 小文件 (<= threshold) 仍走 CF Tunnel（延迟更低）。
 *
 * 对外暴露 window.OSSUpload：
 *   - isEnabled()           → Promise<bool>
 *   - shouldUseOSS(file)    → bool
 *   - uploadFiles(files, taskId, onProgress) → Promise<result>
 *     result 格式与 /api/upload-and-unpack 完全兼容
 * =======================================
 */

(function () {
    'use strict';

    // OSS 可用性缓存（1分钟内不重复请求）
    let _ossEnabledCache = null;
    let _ossEnabledCacheTime = 0;

    function getBackendUrl() {
        return (window.CONFIG?.backendUrl) || (window.OpenCPAiConfig?.backendUrl) || '';
    }

    function getToken() {
        return window.utils?.getToken?.() || localStorage.getItem('access_token') || '';
    }

    async function authFetch(url, opts = {}) {
        const token = getToken();
        const headers = Object.assign({}, opts.headers || {});
        if (token) headers['Authorization'] = `Bearer ${token}`;
        return fetch(url, Object.assign({}, opts, { headers }));
    }

    /**
     * 检查后端 OSS 是否已配置
     */
    async function isEnabled() {
        const now = Date.now();
        if (_ossEnabledCache !== null && now - _ossEnabledCacheTime < 60000) {
            return _ossEnabledCache;
        }
        try {
            const resp = await authFetch(`${getBackendUrl()}/api/oss/status`);
            if (!resp.ok) { _ossEnabledCache = false; _ossEnabledCacheTime = now; return false; }
            const data = await resp.json();
            _ossEnabledCache = !!data.enabled;
            _ossEnabledCacheTime = now;
            return _ossEnabledCache;
        } catch {
            _ossEnabledCache = false;
            _ossEnabledCacheTime = now;
            return false;
        }
    }

    /**
     * 判断此文件是否应走 OSS
     * OSS 已配置时所有文件一律走 OSS 直传（减轻 T4 服务器带宽压力）
     * 仅当 OSS 未配置（isEnabled=false）时回退本地上传
     */
    function shouldUseOSS(file) {
        return true;
    }

    /**
     * 前置检查：文件大小是否超过当前套餐限制
     * 超限时抛出友好错误（含升级提示），避免文件先传到 OSS 再失败
     */
    async function _checkFileSizeLimit(files) {
        const B = window.BillingV8;
        if (!B || !B.PLAN_UPLOAD_MB) return; // billing 模块未加载时跳过前端检查，由后端兜底

        // ⭐ 获取套餐：优先页面缓存；取不到再请求；仍取不到时跳过预检，
        //    绝不默认按 FREE 拦截（bugfix 2026-06-10）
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
        if (!plan || !B.PLAN_UPLOAD_MB[plan]) return; // 套餐未知 → 不拦截，后端兜底

        const limitMB = B.PLAN_UPLOAD_MB[plan] || B.PLAN_UPLOAD_MB.FREE || 10;
        const limitBytes = limitMB * 1024 * 1024;
        const planNames = B.PLAN_NAMES || {};
        const planName = planNames[plan] || '免费版';
        const tiers = B.PLAN_TIERS || ['FREE', 'BASIC', 'PRO', 'PREMIUM', 'TEAM'];

        // 检查每个文件（单文件不能超限）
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
                const msg = `文件「${file.name}」大小 ${actualMB}MB，超过当前套餐（${planName}）单文件上限 ${limitMB}MB。${upgradeHint}`;
                const err = new Error(msg);
                err.isUploadSizeLimit = true;
                err.upgradeHint = upgradeHint;
                throw err;
            }
        }

        // 检查总批次大小（所有文件加起来不能超限）
        const totalBytes = files.reduce((sum, f) => sum + f.size, 0);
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
            const msg = `本次上传共 ${files.length} 个文件，总大小 ${totalMB}MB，超过当前套餐（${planName}）单次上传上限 ${limitMB}MB。${upgradeHint}`;
            const err = new Error(msg);
            err.isUploadSizeLimit = true;
            err.upgradeHint = upgradeHint;
            throw err;
        }
    }

    /**
     * 上传单个文件到 OSS（预签名 PUT）
     * 返回 object_key
     */
    async function _putToOSS(file, onBytesProgress) {
        // Step1: 获取预签名 URL（同时传 file_size 供后端校验套餐限制）
        const presignResp = await authFetch(`${getBackendUrl()}/api/oss/presign`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ filename: file.name, expires: 600, file_size: file.size }),
        });
        if (!presignResp.ok) {
            const err = await presignResp.json().catch(() => ({}));
            // 413 = 文件大小超限，标记为 size limit 错误
            if (presignResp.status === 413) {
                const sizeErr = new Error(err.detail || '文件过大，请升级套餐');
                sizeErr.isUploadSizeLimit = true;
                throw sizeErr;
            }
            throw new Error(err.detail || window.utils.friendlyHttpError(presignResp.status, '预签名'));
        }
        const { upload_url, object_key } = await presignResp.json();

        // Step2: 直接 PUT 到 OSS（带进度）
        await new Promise((resolve, reject) => {
            const xhr = new XMLHttpRequest();
            xhr.upload.onprogress = (e) => {
                if (e.lengthComputable && onBytesProgress) {
                    onBytesProgress(e.loaded, e.total);
                }
            };
            xhr.onload = () => {
                if (xhr.status >= 200 && xhr.status < 300) resolve();
                else reject(new Error(window.utils.friendlyHttpError(xhr.status, '文件上传')));
            };
            xhr.onerror = () => reject(new Error('OSS 网络错误'));
            xhr.open('PUT', upload_url);
            // 必须与后端签名时的 Content-Type 一致，否则 403
            xhr.setRequestHeader('Content-Type', 'application/octet-stream');
            xhr.send(file);
        });

        return object_key;
    }

    /**
     * 主入口：上传多个文件（OSS 直传），返回兼容 /api/upload-and-unpack 的结果
     *
     * @param {File[]} files
     * @param {string|null} taskId   追加到已有 task
     * @param {function} onProgress  (percent: 0-100, statusText: string) => void
     */
    async function uploadFiles(files, taskId, onProgress) {
        const report = (pct, text) => onProgress && onProgress(pct, text);
        const allFiles = Array.from(files);

        // 前置文件大小检查
        await _checkFileSizeLimit(allFiles);

        const totalBytes = allFiles.reduce((s, f) => s + f.size, 0);
        let uploadedBytes = 0;
        const objectKeys = [];

        for (let i = 0; i < allFiles.length; i++) {
            const file = allFiles[i];
            report(Math.round(uploadedBytes / totalBytes * 90), `上传 ${file.name}...`);

            const fileStartBytes = uploadedBytes;
            const objectKey = await _putToOSS(file, (loaded, total) => {
                const bytesNow = fileStartBytes + loaded;
                const pct = Math.round(bytesNow / totalBytes * 90);
                report(pct, `上传 ${file.name} ${Math.round(loaded / total * 100)}%`);
            });

            uploadedBytes += file.size;
            objectKeys.push({ objectKey, originalFilename: file.name });
        }

        report(92, '识别文件类型中...');

        // Step3: 逐个通知后端 confirm（后端下载 + 分类）
        let mergedResult = null;
        for (let i = 0; i < objectKeys.length; i++) {
            const { objectKey, originalFilename } = objectKeys[i];
            const confirmResp = await authFetch(`${getBackendUrl()}/api/oss/confirm`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    object_key: objectKey,
                    original_filename: originalFilename,
                    task_id: mergedResult?.task_id || taskId || null,
                }),
            });
            if (!confirmResp.ok) {
                const err = await confirmResp.json().catch(() => ({}));
                throw new Error(err.detail || window.utils.friendlyHttpError(confirmResp.status, '上传确认'));
            }
            const data = await confirmResp.json();
            if (!mergedResult) {
                mergedResult = data;
            } else {
                // 合并多文件结果
                mergedResult.files = (mergedResult.files || []).concat(data.files || []);
                mergedResult.message = `[OK] 上传成功，识别出 ${mergedResult.files.length} 个文件（OSS直传）`;
            }
            report(92 + Math.round((i + 1) / objectKeys.length * 8), '');
        }

        report(100, '');
        return mergedResult;
    }

    /**
     * 兼容旧调用：OSSUpload.upload(file, taskId, onPct)
     * onPct 收到 0-100 整数
     */
    async function upload(file, taskId, onPct) {
        return uploadFiles([file], taskId, (pct) => onPct && onPct(pct));
    }

    /**
     * 🆕 模块专用 OSS 上传：将文件先 PUT 到 OSS，再调用业务端点 /upload-oss 通知后端
     *
     * 与 uploadFiles() 的区别：
     *   - uploadFiles() → 用通用 /api/oss/confirm 做分类识别
     *   - uploadToModule() → 用业务端点的 /upload-oss 做模块专有处理
     *
     * @param {File[]} files         要上传的文件列表
     * @param {string} moduleOssUrl  业务端点 OSS URL，如 "/api/balance-clean/upload-oss"
     * @param {function} onProgress  (percent: 0-100, statusText: string) => void
     * @param {object} extraBody     额外 JSON 字段（合并到 POST body，可选）
     * @returns {Promise<object>}    业务端点返回的 JSON（格式与 /upload FormData 完全一致）
     */
    async function uploadToModule(files, moduleOssUrl, onProgress, extraBody) {
        const report = (pct, text) => onProgress && onProgress(pct, text);
        const allFiles = Array.from(files);

        // 前置文件大小检查
        await _checkFileSizeLimit(allFiles);

        const totalBytes = allFiles.reduce((s, f) => s + f.size, 0);
        let uploadedBytes = 0;
        const ossItems = [];

        // Step 1 & 2: 逐个 presign + PUT 到 OSS
        for (let i = 0; i < allFiles.length; i++) {
            const file = allFiles[i];
            report(Math.round(uploadedBytes / totalBytes * 90), `上传 ${file.name}...`);

            const fileStartBytes = uploadedBytes;
            const objectKey = await _putToOSS(file, (loaded, total) => {
                const bytesNow = fileStartBytes + loaded;
                const pct = Math.round(bytesNow / totalBytes * 90);
                report(pct, `上传 ${file.name} ${Math.round(loaded / total * 100)}%`);
            });

            uploadedBytes += file.size;
            ossItems.push({ object_key: objectKey, filename: file.name });
        }

        report(92, '处理文件中...');

        // Step 3: 通知业务端点（一次性传递所有 oss_items）
        const body = Object.assign({ oss_items: ossItems }, extraBody || {});
        const backendUrl = getBackendUrl();
        const fullUrl = moduleOssUrl.startsWith('http')
            ? moduleOssUrl
            : `${backendUrl}${moduleOssUrl}`;

        const resp = await authFetch(fullUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
        });

        if (!resp.ok) {
            const err = await resp.json().catch(() => ({}));
            if (resp.status === 413) {
                const sizeErr = new Error(err.detail || '文件过大，请升级套餐');
                sizeErr.isUploadSizeLimit = true;
                throw sizeErr;
            }
            throw new Error(err.detail || window.utils.friendlyHttpError(resp.status, '上传确认'));
        }

        report(100, '');
        return resp.json();
    }

    /**
     * 显示文件大小超限的友好消息（含蓝色升级链接）
     * 供各模块的 catch 块调用，避免弹窗打断用户
     */
    function _showSizeLimitMessage(errMessage) {
        const html = `<div class="text-gray-200 text-sm leading-relaxed">
            <p>⚠️ ${errMessage}</p>
            <p class="mt-2"><a href="javascript:void(0)" onclick="window.UpgradeModal?.open?.()" class="text-blue-400 hover:text-blue-300 underline font-medium">👉 查看套餐升级方案</a></p>
        </div>`;
        if (window.ChatMessages?.addMessageHTML) {
            window.ChatMessages.addMessageHTML(html, 'assistant');
        } else if (window.ChatMessages?.addMessage) {
            window.ChatMessages.addMessage(`⚠️ ${errMessage}`, 'assistant');
        }
    }

    // 暴露到全局
    window.OSSUpload = { isEnabled, shouldUseOSS, uploadFiles, upload, uploadToModule, checkFileSizeLimit: _checkFileSizeLimit, showSizeLimitMessage: _showSizeLimitMessage };
})();
