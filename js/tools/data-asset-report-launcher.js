/**
 * tools/data-asset-report-launcher.js — 数据产品会计处理指导意见生成 launcher
 * 依赖: tools-panel.js (ToolsPanel 对象) 已先加载
 * 挂载: Object.assign(ToolsPanel, { ... })
 */
'use strict';

Object.assign(ToolsPanel, {

    // ══════════════════════════════════════════════════════════════
    // F073_data_asset_report — 数据产品会计处理指导意见批量生成
    // ══════════════════════════════════════════════════════════════

    _launchDataAssetReport() {
        const cardId = 'tool-dar-' + Date.now();
        const base = this._cfaiBase();

        const cardHtml = `
        <div id="${cardId}" class="space-y-3 p-5 rounded-2xl border border-white/20 bg-gradient-to-br from-white/10 to-white/5" style="width:620px;max-width:min(620px,92vw)">
            <!-- 标题行 -->
            <div class="flex items-center justify-between pb-3 border-b border-white/10">
                <div class="flex items-center gap-2.5">
                    <span class="text-xl">📊</span>
                    <span class="font-semibold text-base text-white">数据产品会计处理指导意见生成</span>
                </div>
                <span id="${cardId}-badge" class="text-[10px] font-medium px-2.5 py-0.5 rounded-full border border-violet-400/30 bg-violet-400/10 text-violet-300">待生成</span>
            </div>

            <!-- 使用说明 -->
            <div class="text-xs text-gray-300 bg-white/5 rounded-xl px-4 py-3 border border-white/10 leading-relaxed space-y-1">
                <p>① 点击「下载输入模板」，在 Excel 填写数据产品信息（可多行批量）</p>
                <p>② 上传填好的 Excel，点击「生成报告」即可批量生成 Word 报告</p>
            </div>

            <!-- 下载模板按钮 -->
            <div class="flex gap-3">
                <a href="${base}/api/tools/data_asset_report/template/input" download
                   class="flex-1 flex items-center justify-center gap-2 py-2.5 text-sm rounded-xl border border-sky-400/40 bg-sky-400/10 text-sky-300 hover:bg-sky-400/20 transition-colors cursor-pointer"
                   style="text-decoration:none">
                    <span>⬇️</span> 下载 Excel 输入模板
                </a>
                <a href="${base}/api/tools/data_asset_report/template/word" download
                   class="flex-1 flex items-center justify-center gap-2 py-2.5 text-sm rounded-xl border border-white/15 bg-white/5 text-gray-300 hover:bg-white/10 transition-colors cursor-pointer"
                   style="text-decoration:none">
                    <span>📄</span> 下载 Word 占位符模板
                </a>
            </div>

            <!-- 上传区 -->
            <div class="space-y-2">
                <!-- Excel 上传 -->
                <label class="block text-xs text-gray-200 font-medium">上传 Excel 输入文件 *</label>
                <div id="${cardId}-xlsx-drop"
                    onclick="document.getElementById('${cardId}-xlsx-file').click()"
                    ondragover="event.preventDefault();this.classList.add('border-sky-400/60')"
                    ondragleave="this.classList.remove('border-sky-400/60')"
                    ondrop="ToolsPanel._darHandleDrop(event,'${cardId}','xlsx')"
                    class="flex items-center justify-center gap-2 py-4 rounded-xl border-2 border-dashed border-white/20 hover:border-white/30 bg-white/5 cursor-pointer transition-colors text-sm text-gray-300">
                    <span>📂</span> <span id="${cardId}-xlsx-name">点击或拖拽上传 .xlsx 文件</span>
                </div>
                <input id="${cardId}-xlsx-file" type="file" accept=".xlsx" style="display:none"
                    onchange="ToolsPanel._darPickFile(event,'${cardId}','xlsx')">

            </div>

            <!-- 提交按钮 -->
            <button id="${cardId}-btn"
                onclick="ToolsPanel._darSubmit('${cardId}','${base}')"
                class="w-full py-3 rounded-xl font-semibold text-sm bg-gradient-to-r from-violet-500/60 to-blue-500/60 hover:from-violet-500/80 hover:to-blue-500/80 border border-violet-400/30 text-white transition-all cursor-pointer"
                style="border:none">
                🚀 生成报告
            </button>

            <!-- 进度/结果区 -->
            <div id="${cardId}-result" class="hidden"></div>
        </div>`;

        this._injectCard('📊', '数据产品会计处理指导意见生成', cardHtml);
    },

    // ── 文件选择 ──────────────────────────────────────────────────
    _darFiles: {},  // cardId → { xlsx: File, word: File }

    _darPickFile(event, cardId, type) {
        const file = event.target.files[0];
        if (!file) return;
        this._darSetFile(cardId, type, file);
    },

    _darHandleDrop(event, cardId, type) {
        event.preventDefault();
        const el = event.currentTarget;
        el.classList.remove('border-sky-400/60', 'border-amber-400/60');
        const file = event.dataTransfer.files[0];
        if (!file) return;
        this._darSetFile(cardId, type, file);
    },

    _darSetFile(cardId, type, file) {
        if (!this._darFiles[cardId]) this._darFiles[cardId] = {};
        this._darFiles[cardId][type] = file;
        const nameEl = document.getElementById(`${cardId}-${type}-name`);
        if (nameEl) nameEl.textContent = file.name;
    },

    // ── 提交生成 ──────────────────────────────────────────────────
    async _darSubmit(cardId, base) {
        const files = this._darFiles[cardId] || {};
        const xlsxFile = files.xlsx;
        if (!xlsxFile) {
            this._darShowError(cardId, '请先上传 Excel 输入文件');
            return;
        }

        const btn = document.getElementById(`${cardId}-btn`);
        const badge = document.getElementById(`${cardId}-badge`);
        btn.disabled = true;
        btn.textContent = '⏳ 生成中…';
        badge.textContent = '生成中';
        badge.className = 'text-[10px] font-medium px-2.5 py-0.5 rounded-full border border-amber-400/30 bg-amber-400/10 text-amber-300';

        try {
            const formData = new FormData();
            formData.append('input_xlsx', xlsxFile);
            if (files.word) formData.append('word_template', files.word);

            // Step 1: 调用生成接口，返回 JSON
            const resp = await fetch(`${base}/api/tools/data_asset_report/generate`, {
                method: 'POST',
                body: formData,
            });

            if (!resp.ok) {
                const err = await resp.json().catch(() => ({ detail: resp.statusText }));
                throw new Error(err.detail || `HTTP ${resp.status}`);
            }

            const result = await resp.json();
            if (!result.ok || !result.download_url) {
                throw new Error(result.detail || '生成失败：服务端未返回下载链接');
            }

            // Step 2: 用下载 token 拉取实际文件
            const downloadUrl = `${base}${result.download_url}`;
            const fileResp = await fetch(downloadUrl);
            if (!fileResp.ok) {
                throw new Error(`下载失败 HTTP ${fileResp.status}`);
            }

            const cd = fileResp.headers.get('content-disposition') || '';
            const ct = fileResp.headers.get('content-type') || '';
            const blob = await fileResp.blob();
            const blobUrl = URL.createObjectURL(blob);

            // 从 Content-Disposition 取文件名，回退到 files[] 第一项
            const match = cd.match(/filename\*?=(?:UTF-8'')?([^;"\r\n]+)/i);
            const filename = match
                ? decodeURIComponent(match[1].replace(/["']/g, '').trim())
                : (result.files && result.files[0] ? result.files[0] : (ct.includes('zip') ? 'reports.zip' : 'report.docx'));

            badge.textContent = '✅ 完成';
            badge.className = 'text-[10px] font-medium px-2.5 py-0.5 rounded-full border border-green-400/30 bg-green-400/10 text-green-300';

            const resultEl = document.getElementById(`${cardId}-result`);
            resultEl.className = 'mt-1 p-4 rounded-xl bg-green-400/5 border border-green-400/20';
            resultEl.innerHTML = `
                <div class="flex items-center gap-3">
                    <span class="text-2xl">✅</span>
                    <div>
                        <p class="text-sm font-semibold text-green-300">生成成功（共 ${result.count} 份）</p>
                        <p class="text-xs text-gray-300 mt-0.5">${filename}</p>
                    </div>
                    <a href="${blobUrl}" download="${filename}"
                       class="ml-auto px-4 py-2 text-xs rounded-xl bg-green-500/20 border border-green-400/30 text-green-300 hover:bg-green-500/30 transition-colors cursor-pointer"
                       style="text-decoration:none">
                        ⬇️ 下载
                    </a>
                </div>
            `;

        } catch (err) {
            badge.textContent = '❌ 失败';
            badge.className = 'text-[10px] font-medium px-2.5 py-0.5 rounded-full border border-red-400/30 bg-red-400/10 text-red-300';
            this._darShowError(cardId, err.message || '生成失败，请重试');
        } finally {
            btn.disabled = false;
            btn.textContent = '🚀 生成报告';
        }
    },

    _darShowError(cardId, msg) {
        const resultEl = document.getElementById(`${cardId}-result`);
        if (!resultEl) return;
        resultEl.className = 'mt-1 p-3 rounded-xl bg-red-400/5 border border-red-400/20';
        resultEl.innerHTML = `<p class="text-sm text-red-300">⚠️ ${msg}</p>`;
    },
});
