/**
 * confirmation-gen-module.js — 函证生成模块 v1.0
 *
 * 职责:
 *   - 入口: "函证生成" 药丸按钮
 *   - 两个 Tab 卡片:
 *       Tab1: 往来询证函（免费）— 上传函证基础信息表 → 生成 Word/PDF
 *       Tab2: 银行余额询证函（免费）— 上传银行询证汇总表 → 生成 Word/PDF
 *   - 上传卡片 → 执行 → 结果卡片（带下载链接）
 *   - 后端 API: /api/confirmation-gen/upload + /api/confirmation-gen/execute
 *     (后端尚未实现时展示友好的"开发中"提示)
 *
 * 版本: 1.0  日期: 2026-05-13
 */

'use strict';

const ConfirmationGenModule = {

    // ──────────────────────────────────────────────────────────
    // 状态
    // ──────────────────────────────────────────────────────────
    _files: {},     // cardId → { trade: File|null, bank: File|null }
    _activeTab: {}, // cardId → 'trade' | 'bank'

    // ──────────────────────────────────────────────────────────
    // ① 主入口 — 显示上传卡片
    // ──────────────────────────────────────────────────────────
    showTaskCard() {
        console.log('[ConfirmationGen] showTaskCard');

        const welcomeScreen = document.getElementById('welcome-screen');
        const isWelcomeVisible = welcomeScreen && !welcomeScreen.classList.contains('hidden');
        window.ChatInput?.showChatMode?.();
        welcomeScreen?.classList.add('hidden');
        document.getElementById('messages-container')?.classList.remove('hidden');

        if (isWelcomeVisible) {
            window.ChatMessages?.addMessage?.('📨 生成询证函', 'user');
        }

        const cardId = 'cgen-upload-' + Date.now();
        this._files[cardId] = { trade: null, bank: null };
        this._activeTab[cardId] = 'trade';

        const cardHtml = this._buildUploadCardHtml(cardId);
        window.ChatMessages?.addMessageHTML?.(cardHtml);

        // 保存到 session history
        window.ChatMessages?.saveMessageMeta?.({
            type: 'confirmation_gen_task',
            cardId,
            activeTab: 'trade',
        });

        setTimeout(() => this._bindCardEvents(cardId), 80);
    },

    // ──────────────────────────────────────────────────────────
    // ② 构建上传卡片 HTML
    // ──────────────────────────────────────────────────────────
    _buildUploadCardHtml(cardId) {
        return `
<div id="${cardId}" class="cgen-card space-y-4 p-5 rounded-2xl border border-white/20 bg-gradient-to-br from-white/10 to-white/5 oc-upload-card" style="width:640px;max-width:min(640px,92vw)">
    <!-- 标题栏 -->
    <div class="flex items-center justify-between pb-3 border-b border-white/10">
        <div class="flex items-center gap-2">
            <span class="text-xl">📨</span>
            <span class="font-semibold text-lg">函证生成</span>
            <span class="px-2 py-0.5 rounded-full text-[10px] bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 oc-badge-emerald">免费</span>
        </div>
        <span id="${cardId}-status" class="px-2.5 py-0.5 rounded-full text-xs font-medium bg-teal-500/20 text-teal-300 border border-teal-500/30 oc-badge-teal">待上传</span>
    </div>

    <!-- Tab 切换 -->
    <div class="flex gap-1 p-1 rounded-lg bg-white/5">
        <button onclick="ConfirmationGenModule._switchTab('${cardId}', 'trade')"
            id="${cardId}-tab-trade"
            class="cgen-tab flex-1 px-3 py-2 rounded-md text-sm font-medium transition-all bg-teal-500/20 text-teal-300 border border-teal-500/30 oc-tab-active-teal"
            data-tab="trade">📋 往来询证函</button>
        <button onclick="ConfirmationGenModule._switchTab('${cardId}', 'bank')"
            id="${cardId}-tab-bank"
            class="cgen-tab flex-1 px-3 py-2 rounded-md text-sm font-medium transition-all text-gray-400 hover:text-gray-300"
            data-tab="bank">🏦 银行余额询证函</button>
    </div>

    <!-- Panel: 往来询证函 -->
    <div id="${cardId}-panel-trade" class="cgen-panel space-y-3">
        <div class="text-xs text-gray-300 space-y-1 leading-relaxed">
            <p>上传 <span class="text-white font-medium">函证基础信息表.xlsx</span>，系统自动按被询证单位合并，批量生成往来询证函。</p>
            <ul class="list-disc list-inside space-y-0.5 text-gray-400">
                <li>同一被询证方多类往来（应收/应付等）合并为一封函证</li>
                <li>输出：单份 Word + 全部合并 Word + 合并 PDF + 顺丰寄件单</li>
            </ul>
            <p class="text-teal-400/80 text-[11px]">💡 模板下载：请先下载函证基础信息表填写后上传</p>
        </div>

        <!-- 拖拽上传区 -->
        <div id="${cardId}-drop-trade"
             class="cgen-drop relative flex flex-col items-center justify-center gap-2 p-6 rounded-xl border-2 border-dashed border-white/20 hover:border-teal-400/40 transition-all cursor-pointer"
             ondragover="event.preventDefault();this.classList.add('border-teal-400/60','bg-teal-500/5')"
             ondragleave="this.classList.remove('border-teal-400/60','bg-teal-500/5')"
             ondrop="ConfirmationGenModule._onDrop(event, this, '${cardId}', 'trade')"
             onclick="this.querySelector('input').click()">
            <input type="file" class="hidden" accept=".xlsx,.xls"
                   onchange="ConfirmationGenModule._onFileSelect(event, '${cardId}', 'trade')">
            <svg class="w-8 h-8 text-teal-400/60" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5"
                    d="M9 13h6m-3-3v6m5 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"/>
            </svg>
            <p id="${cardId}-filename-trade" class="text-sm text-gray-400">点击或拖拽上传 <span class="text-teal-300 font-medium">函证基础信息表.xlsx</span></p>
            <p class="text-xs text-gray-500">支持 .xlsx / .xls</p>
        </div>

        <!-- 下载模板 -->
        <div class="flex items-center justify-between text-xs">
            <button onclick="ConfirmationGenModule._downloadTemplate('trade')"
                class="flex items-center gap-1 text-teal-400/80 hover:text-teal-300 transition-colors">
                <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"/>
                </svg>
                下载函证基础信息表模板
            </button>
            <span class="text-gray-500">格式参考 PRD §4.1</span>
        </div>

        <!-- 执行按钮 -->
        <button id="${cardId}-exec-trade" disabled
            onclick="ConfirmationGenModule._execute('${cardId}', 'trade')"
            class="w-full py-2.5 rounded-xl text-sm font-medium transition-all bg-teal-500/10 text-teal-500/50 border border-teal-500/20 cursor-not-allowed">
            生成往来询证函
        </button>
    </div>

    <!-- Panel: 银行余额询证函 -->
    <div id="${cardId}-panel-bank" class="cgen-panel hidden space-y-3">
        <div class="text-xs text-gray-300 space-y-1 leading-relaxed">
            <p>上传 <span class="text-white font-medium">银行询证汇总表.xlsx</span>，按银行分组生成银行余额询证函。</p>
            <ul class="list-disc list-inside space-y-0.5 text-gray-400">
                <li>同一文件可包含格式一（存款）和格式二（贷款）两个 Sheet</li>
                <li>输出：单份 Word + 合并 Word + 合并 PDF</li>
            </ul>
        </div>

        <!-- 拖拽上传区 -->
        <div id="${cardId}-drop-bank"
             class="cgen-drop relative flex flex-col items-center justify-center gap-2 p-6 rounded-xl border-2 border-dashed border-white/20 hover:border-sky-400/40 transition-all cursor-pointer"
             ondragover="event.preventDefault();this.classList.add('border-sky-400/60','bg-sky-500/5')"
             ondragleave="this.classList.remove('border-sky-400/60','bg-sky-500/5')"
             ondrop="ConfirmationGenModule._onDrop(event, this, '${cardId}', 'bank')"
             onclick="this.querySelector('input').click()">
            <input type="file" class="hidden" accept=".xlsx,.xls"
                   onchange="ConfirmationGenModule._onFileSelect(event, '${cardId}', 'bank')">
            <svg class="w-8 h-8 text-sky-400/60" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5"
                    d="M9 13h6m-3-3v6m5 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"/>
            </svg>
            <p id="${cardId}-filename-bank" class="text-sm text-gray-400">点击或拖拽上传 <span class="text-sky-300 font-medium">银行询证汇总表.xlsx</span></p>
            <p class="text-xs text-gray-500">支持 .xlsx / .xls</p>
        </div>

        <!-- 下载模板 -->
        <div class="flex items-center justify-between text-xs">
            <button onclick="ConfirmationGenModule._downloadTemplate('bank')"
                class="flex items-center gap-1 text-sky-400/80 hover:text-sky-300 transition-colors">
                <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"/>
                </svg>
                下载银行询证汇总表模板
            </button>
            <span class="text-gray-500">含格式一/格式二两个 Sheet</span>
        </div>

        <!-- 执行按钮 -->
        <button id="${cardId}-exec-bank" disabled
            onclick="ConfirmationGenModule._execute('${cardId}', 'bank')"
            class="w-full py-2.5 rounded-xl text-sm font-medium transition-all bg-sky-500/10 text-sky-500/50 border border-sky-500/20 cursor-not-allowed">
            生成银行余额询证函
        </button>
    </div>
</div>`;
    },

    // ──────────────────────────────────────────────────────────
    // ③ Tab 切换
    // ──────────────────────────────────────────────────────────
    _switchTab(cardId, tab) {
        this._activeTab[cardId] = tab;

        // 更新 Tab 按钮样式
        const tabs = document.querySelectorAll(`#${cardId} .cgen-tab`);
        tabs.forEach(btn => {
            const isActive = btn.dataset.tab === tab;
            btn.className = `cgen-tab flex-1 px-3 py-2 rounded-md text-sm font-medium transition-all ` +
                (isActive
                    ? (tab === 'trade'
                        ? 'bg-teal-500/20 text-teal-300 border border-teal-500/30 oc-badge-teal'
                        : 'bg-sky-500/20 text-sky-300 border border-sky-500/30 oc-badge-sky')
                    : 'text-gray-400 hover:text-gray-300');
        });

        // 切换 Panel 可见性
        const panels = document.querySelectorAll(`#${cardId} .cgen-panel`);
        panels.forEach(panel => panel.classList.add('hidden'));
        document.getElementById(`${cardId}-panel-${tab}`)?.classList.remove('hidden');
    },

    // ──────────────────────────────────────────────────────────
    // ④ 文件选择 / 拖拽
    // ──────────────────────────────────────────────────────────
    _onFileSelect(event, cardId, tab) {
        const file = event.target.files?.[0];
        if (!file) return;
        this._setFile(cardId, tab, file);
    },

    async _onDrop(event, dropZone, cardId, tab) {
        event.preventDefault();
        dropZone.classList.remove('border-teal-400/60', 'bg-teal-500/5', 'border-sky-400/60', 'bg-sky-500/5');
        const files = window.DropZoneHelper
            ? await window.DropZoneHelper.extractFiles(event.dataTransfer)
            : Array.from(event.dataTransfer.files || []);
        const file = files[0];
        if (!file) return;
        this._setFile(cardId, tab, file);
    },

    _setFile(cardId, tab, file) {
        if (!this._files[cardId]) this._files[cardId] = {};
        this._files[cardId][tab] = file;

        // 更新文件名显示
        const nameEl = document.getElementById(`${cardId}-filename-${tab}`);
        if (nameEl) {
            const colorClass = tab === 'trade' ? 'text-teal-300' : 'text-sky-300';
            nameEl.innerHTML = `<span class="${colorClass} font-medium">✅ ${file.name}</span>`;
        }

        // 激活执行按钮
        const execBtn = document.getElementById(`${cardId}-exec-${tab}`);
        if (execBtn) {
            const activeColor = tab === 'trade'
                ? 'bg-teal-500/20 text-teal-300 border-teal-500/40 hover:bg-teal-500/30 cursor-pointer'
                : 'bg-sky-500/20 text-sky-300 border-sky-500/40 hover:bg-sky-500/30 cursor-pointer';
            execBtn.disabled = false;
            execBtn.className = `w-full py-2.5 rounded-xl text-sm font-medium transition-all border ${activeColor}`;
        }

        console.log(`[ConfirmationGen] 已选文件 tab=${tab} name=${file.name}`);
    },

    // ──────────────────────────────────────────────────────────
    // ⑤ 执行 — 上传 + 生成
    // ──────────────────────────────────────────────────────────
    async _execute(cardId, tab) {
        const file = this._files[cardId]?.[tab];
        if (!file) return;

        // 1. 禁用按钮，显示处理中
        const execBtn = document.getElementById(`${cardId}-exec-${tab}`);
        if (execBtn) {
            execBtn.disabled = true;
            execBtn.innerHTML = '<span class="animate-pulse">⏳ 处理中...</span>';
        }

        const statusEl = document.getElementById(`${cardId}-status`);
        if (statusEl) statusEl.textContent = '处理中';

        console.log(`[ConfirmationGen] 开始执行 tab=${tab} file=${file.name}`);

        try {
            // 2. 上传文件
            const base = window.AppConfig?.getApiBaseUrl?.() || '';
            const formData = new FormData();
            formData.append('file', file);
            formData.append('letter_type', tab === 'trade' ? 'trade' : 'bank');

            const uploadRes = await fetch(`${base}/api/confirmation-gen/upload`, {
                method: 'POST',
                headers: this._authHeaders(),
                body: formData,
            });

            if (!uploadRes.ok) {
                const errData = await uploadRes.json().catch(() => ({}));
                throw new Error(errData.detail || window.utils.friendlyHttpError(uploadRes.status, '上传'));
            }

            const uploadData = await uploadRes.json();
            const filePath = uploadData.file_path;
            const preview = uploadData.preview || {};

            // 3. 显示预览信息 + 确认执行
            this._showPreviewAndExecute(cardId, tab, filePath, preview, file.name);

        } catch (err) {
            console.error('[ConfirmationGen] 执行失败:', err);
            this._showError(cardId, tab, err.message);
        }
    },

    // ──────────────────────────────────────────────────────────
    // ⑥ 显示预览 & 二次确认生成
    // ──────────────────────────────────────────────────────────
    _showPreviewAndExecute(cardId, tab, filePath, preview, fileName) {
        const panelEl = document.getElementById(`${cardId}-panel-${tab}`);
        if (!panelEl) return;

        const units = preview.units || [];
        const count = units.length;
        const typeLabel = tab === 'trade' ? '往来询证函' : '银行余额询证函';
        const colorClass = tab === 'trade' ? 'teal' : 'sky';

        const previewHtml = `
<div class="mt-3 p-3 rounded-xl bg-${colorClass}-500/10 border border-${colorClass}-500/20 space-y-2">
    <div class="flex items-center justify-between">
        <span class="text-sm font-medium text-${colorClass}-300">📋 解析预览</span>
        <span class="text-xs text-gray-400">共 ${count} 份${typeLabel}</span>
    </div>
    ${count > 0 ? `
    <div class="flex flex-wrap gap-1.5 max-h-20 overflow-y-auto">
        ${units.slice(0, 12).map(u => `<span class="px-2 py-0.5 rounded-full text-xs bg-white/5 text-gray-300 border border-white/10">${u}</span>`).join('')}
        ${count > 12 ? `<span class="px-2 py-0.5 rounded-full text-xs text-gray-400">+${count - 12} 更多</span>` : ''}
    </div>` : '<p class="text-xs text-gray-400">未识别到有效数据，请检查文件格式</p>'}
    ${count > 0 ? `
    <div class="flex gap-2 pt-1">
        <button onclick="ConfirmationGenModule._confirmExecute('${cardId}', '${tab}', '${filePath}')"
            class="flex-1 py-2 rounded-lg text-sm font-medium bg-${colorClass}-500/20 text-${colorClass}-300 border border-${colorClass}-500/30 hover:bg-${colorClass}-500/30 transition-all">
            ✅ 确认生成 ${count} 份${typeLabel}
        </button>
        <button onclick="ConfirmationGenModule._cancelExec('${cardId}', '${tab}')"
            class="px-4 py-2 rounded-lg text-sm text-gray-400 hover:text-gray-300 border border-white/10 hover:border-white/20 transition-all">
            取消
        </button>
    </div>` : ''}
</div>`;

        panelEl.insertAdjacentHTML('beforeend', previewHtml);
        document.getElementById(`${cardId}-status`)?.replaceWith(
            Object.assign(document.createElement('span'), {
                id: `${cardId}-status`,
                className: `px-2.5 py-0.5 rounded-full text-xs font-medium bg-${colorClass}-500/20 text-${colorClass}-300 border border-${colorClass}-500/30 oc-badge-${colorClass}`,
                textContent: '待确认',
            })
        );
    },

    async _confirmExecute(cardId, tab, filePath) {
        console.log(`[ConfirmationGen] 确认生成 tab=${tab} filePath=${filePath}`);

        // 显示进度状态
        const statusEl = document.getElementById(`${cardId}-status`);
        if (statusEl) { statusEl.textContent = '生成中'; }

        try {
            const base = window.AppConfig?.getApiBaseUrl?.() || '';
            const res = await fetch(`${base}/api/confirmation-gen/execute`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', ...this._authHeaders() },
                body: JSON.stringify({
                    file_path: filePath,
                    letter_type: tab === 'trade' ? 'trade' : 'bank',
                    output_mode: 'zip',
                }),
            });

            if (!res.ok) {
                const errData = await res.json().catch(() => ({}));
                throw new Error(errData.detail || window.utils.friendlyHttpError(res.status, '生成'));
            }

            const data = await res.json();
            this._showResultCard(data, tab);

        } catch (err) {
            console.error('[ConfirmationGen] 生成失败:', err);
            this._showError(cardId, tab, err.message);
        }
    },

    _cancelExec(cardId, tab) {
        // 重置执行按钮状态
        const execBtn = document.getElementById(`${cardId}-exec-${tab}`);
        if (execBtn) {
            const colorClass = tab === 'trade' ? 'teal' : 'sky';
            execBtn.disabled = false;
            execBtn.innerHTML = tab === 'trade' ? '生成往来询证函' : '生成银行余额询证函';
            execBtn.className = `w-full py-2.5 rounded-xl text-sm font-medium transition-all border bg-${colorClass}-500/20 text-${colorClass}-300 border-${colorClass}-500/40 hover:bg-${colorClass}-500/30 cursor-pointer`;
        }
        // 移除预览区
        document.querySelector(`#${cardId}-panel-${tab} .mt-3.p-3.rounded-xl`)?.remove();
    },

    // ──────────────────────────────────────────────────────────
    // ⑦ 结果卡片
    // ──────────────────────────────────────────────────────────
    _showResultCard(data, tab) {
        const typeLabel = tab === 'trade' ? '往来询证函' : '银行余额询证函';
        const colorClass = tab === 'trade' ? 'teal' : 'sky';
        const count = data.letter_count || 0;
        const files = data.output_files || {};
        const base = window.AppConfig?.getApiBaseUrl?.() || '';
        const token = localStorage.getItem('access_token') || '';

        const makeDownloadBtn = (url, label, icon) => url
            ? `<a href="${base}${url}?token=${token}" target="_blank"
                    class="flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm border border-${colorClass}-500/30 bg-${colorClass}-500/10 text-${colorClass}-300 hover:bg-${colorClass}-500/20 transition-all">
                    <span>${icon}</span><span>${label}</span>
                </a>`
            : '';

        const resultHtml = `
<div class="cgen-result p-5 rounded-2xl border border-white/20 bg-gradient-to-br from-white/10 to-white/5 space-y-3" style="width:640px;max-width:min(640px,92vw)">
    <div class="flex items-center justify-between pb-3 border-b border-white/10">
        <div class="flex items-center gap-2">
            <span class="text-xl">✅</span>
            <span class="font-semibold">${typeLabel}生成完成</span>
        </div>
        <span class="px-2.5 py-0.5 rounded-full text-xs bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 oc-badge-emerald">共 ${count} 份</span>
    </div>
    <div class="flex flex-wrap gap-2">
        ${makeDownloadBtn(files.zip, '全部打包 ZIP', '📦')}
        ${makeDownloadBtn(files.merged_docx, '合并 Word', '📄')}
        ${makeDownloadBtn(files.merged_pdf, '合并 PDF', '📋')}
        ${makeDownloadBtn(files.sfexpress_excel, '顺丰寄件单', '📮')}
    </div>
    ${(data.preview?.address_warnings?.length)
                ? `<div class="text-xs text-amber-400/80 space-y-0.5">
            <p class="font-medium">⚠️ 地址警告：</p>
            ${data.preview.address_warnings.map(w => `<p>${w}</p>`).join('')}
          </div>`
                : ''}
    <p class="text-xs text-gray-500">生成耗时 ${(data.processing_time || 0).toFixed(1)} 秒</p>
</div>`;

        window.ChatMessages?.addMessageHTML?.(resultHtml);
        window.ChatMessages?.saveMessageMeta?.({ type: 'confirmation_gen_result', tab, data });
        console.log(`[ConfirmationGen] 结果卡片已显示 count=${count}`);
    },

    // ──────────────────────────────────────────────────────────
    // ⑧ 错误显示
    // ──────────────────────────────────────────────────────────
    _showError(cardId, tab, message) {
        const execBtn = document.getElementById(`${cardId}-exec-${tab}`);
        if (execBtn) {
            execBtn.disabled = false;
            execBtn.innerHTML = tab === 'trade' ? '生成往来询证函' : '生成银行余额询证函';
            const colorClass = tab === 'trade' ? 'teal' : 'sky';
            execBtn.className = `w-full py-2.5 rounded-xl text-sm font-medium transition-all border bg-${colorClass}-500/20 text-${colorClass}-300 border-${colorClass}-500/40 hover:bg-${colorClass}-500/30 cursor-pointer`;
        }

        const statusEl = document.getElementById(`${cardId}-status`);
        if (statusEl) {
            statusEl.className = 'px-2.5 py-0.5 rounded-full text-xs font-medium bg-red-500/20 text-red-300 border border-red-500/30 oc-badge-red';
            statusEl.textContent = '失败';
        }

        window.ChatMessages?.addMessageHTML?.(`
<div class="p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-sm text-red-300">
    ❌ 生成失败：${message}
    <p class="text-xs text-gray-400 mt-1">提示：函证生成后端功能正在开发中，敬请期待。</p>
</div>`);
    },

    // ──────────────────────────────────────────────────────────
    // ⑨ 模板下载
    // ──────────────────────────────────────────────────────────
    _downloadTemplate(type) {
        const base = window.AppConfig?.getApiBaseUrl?.() || '';
        const url = `${base}/api/confirmation-gen/template?type=${type}`;
        window.open(url, '_blank');
    },

    // ──────────────────────────────────────────────────────────
    // ⑩ 历史恢复 — 只读任务卡
    // ──────────────────────────────────────────────────────────
    _showTaskCardReadOnly(meta) {
        const tab = meta?.activeTab || 'trade';
        const typeLabel = tab === 'trade' ? '往来询证函' : '银行余额询证函';
        const html = `
<div class="p-4 rounded-xl border border-white/10 bg-white/5 text-sm text-gray-400">
    📨 函证生成任务（${typeLabel}）— 历史记录（只读）
</div>`;
        window.ChatMessages?.addMessageHTML?.(html);
    },

    _showResultCardReadOnly(meta) {
        if (meta?.data) {
            this._showResultCard(meta.data, meta.tab || 'trade');
        }
    },

    // ──────────────────────────────────────────────────────────
    // 工具函数
    // ──────────────────────────────────────────────────────────
    _authHeaders() {
        const token = localStorage.getItem('access_token');
        return token ? { Authorization: `Bearer ${token}` } : {};
    },

    _bindCardEvents(cardId) {
        // Tab 已通过 onclick 绑定，无需额外操作
        console.log(`[ConfirmationGen] 卡片事件绑定完成 cardId=${cardId}`);
    },
};

window.ConfirmationGenModule = ConfirmationGenModule;
