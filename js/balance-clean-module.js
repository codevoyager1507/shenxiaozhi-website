/**
 * balance-clean-module.js — 科目余额表独立清洗模块 v1.0
 *
 * 职责:
 *   - 欢迎页"帮我清洗科目余额表"药丸入口
 *   - 文件上传卡片 (拖拽+点击)
 *   - 调用后端 /api/balance-clean/execute
 *   - 显示清洗结果卡片 (场景+行数+下载)
 *
 * 设计原则:
 *   1. 所有关键函数带 console.log 日志（[BalanceClean] 前缀）
 *   2. 不依赖 chat-input.js 内部状态，仅通过 window.ChatInput 调用公共方法
 *   3. 暴露 window.BalanceCleanModule 供外部使用
 *   4. HTML 内的 onclick 统一调用 BalanceCleanModule.xxx
 *
 * 版本: 1.0  日期: 2026-03-11
 */

'use strict';

const BalanceCleanModule = {

    // ──────────────────────────────────────────────────────────
    // ① 主入口 — 显示上传卡片
    // ──────────────────────────────────────────────────────────

    /**
     * 显示清洗上传卡片
     * 欢迎页药丸和 ChatInput 代理均调用此方法
     */
    showTaskCard() {
        console.log('[BalanceClean] showTaskCard');

        const chatInput = window.ChatInput;

        // 切换到聊天模式
        const welcomeScreen = document.getElementById('welcome-screen');
        const isWelcomeVisible = welcomeScreen && !welcomeScreen.classList.contains('hidden');
        chatInput?.showChatMode?.();
        welcomeScreen?.classList.add('hidden');
        document.getElementById('messages-container')?.classList.remove('hidden');

        // 用户气泡
        if (isWelcomeVisible) {
            window.ChatMessages?.addMessage?.('🧹 帮我清洗科目余额表', 'user');
        }

        const cardId = 'bc-upload-' + Date.now();

        const cardHtml = `
        <div id="${cardId}" class="bc-upload-card space-y-4 p-5 rounded-2xl border border-white/20 bg-gradient-to-br from-white/10 to-white/5 oc-upload-card" style="width:600px;max-width:min(600px,92vw)">
            <!-- 标题栏 -->
            <div class="flex items-center justify-between pb-3 border-b border-white/10">
                <div class="flex items-center gap-2">
                    <span class="text-xl">🧹</span>
                    <span class="font-semibold text-lg">清洗科目余额表</span>
                </div>
                <div class="flex items-center gap-1.5">
                    <div class="flex items-center rounded-lg overflow-hidden border border-white/15" style="height:26px">
                        <button type="button" onclick="AuditSampleHelper.downloadSample('balance_clean')"
                            class="flex items-center gap-1 px-2.5 text-xs text-sky-300 hover:bg-sky-500/15 transition-colors h-full"
                            style="background:rgba(56,189,248,0.08);border:none;cursor:pointer" title="下载测试样本文件">
                            <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"/></svg>
                            <span>测试样本</span>
                        </button>
                        <div class="w-px h-full bg-white/15"></div>
                        <button type="button" onclick="AuditSampleHelper.runDemo('balance_clean', this)"
                            class="flex items-center gap-1 px-2.5 text-xs text-sky-300 hover:bg-sky-500/15 transition-colors h-full"
                            style="background:rgba(56,189,248,0.08);border:none;cursor:pointer" title="使用测试样本直接运行演示">
                            <svg class="w-3.5 h-3.5" fill="currentColor" viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>
                            <span>样本演示</span>
                        </button>
                    </div>
                    <span class="bc-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 oc-badge-emerald">待上传</span>
                </div>
            </div>

            <!-- 模式切换 Tab -->
            <div class="flex gap-1 p-1 rounded-lg bg-white/5">
                <button onclick="BalanceCleanModule._switchTab('${cardId}', 'standard')"
                    class="bc-tab bc-tab-standard flex-1 px-3 py-2 rounded-md text-sm font-medium transition-all oc-tab-active-emerald"
                    data-tab="standard">
                    📄 标准清洗
                </button>
                <button onclick="BalanceCleanModule._switchTab('${cardId}', 'auxiliary')"
                    class="bc-tab bc-tab-auxiliary flex-1 px-3 py-2 rounded-md text-sm font-medium transition-all text-gray-400 hover:text-gray-200"
                    data-tab="auxiliary">
                    📑 主表+辅助
                </button>
                <button onclick="BalanceCleanModule._switchTab('${cardId}', 'segmented')"
                    class="bc-tab bc-tab-segmented flex-1 px-3 py-2 rounded-md text-sm font-medium transition-all text-gray-400 hover:text-gray-200"
                    data-tab="segmented">
                    🔗 组合分段
                </button>
                <button onclick="BalanceCleanModule._switchTab('${cardId}', 'sap')"
                    class="bc-tab bc-tab-sap flex-1 px-3 py-2 rounded-md text-sm font-medium transition-all text-gray-400 hover:text-gray-200"
                    data-tab="sap">
                    🔩 SAP模式
                </button>
            </div>

            <!-- Tab 1: 标准清洗 -->
            <div class="bc-panel bc-panel-standard" data-panel="standard">
                <!-- 说明 -->
                <div class="text-xs text-gray-300 space-y-1 leading-relaxed mb-3">
                    <p>支持以下场景（自动识别）：</p>
                    <ul class="list-disc list-inside space-y-0.5 text-gray-300">
                        <li><span class="text-white font-medium">单文件</span> — 清洗为标准8列格式</li>
                        <li><span class="text-white font-medium">多家公司</span> — 合并清洗，输出单一工作簿（叶子汇总版 / 叶子科目版 / 全科目版 / OC标准编码版，共 4 个Sheet）</li>
                        <li><span class="text-emerald-400 font-medium">📦 ZIP 压缩包</span> — 自动解压，定位余额表 Excel，批量清洗</li>
                    </ul>
                    <p class="text-gray-400 mt-1">💡 ZIP 结构：压缩包 → 子文件夹（公司名）→ 科目余额表.xlsx</p>
                </div>

                <!-- 拖拽上传区 -->
                <div class="bc-drop-zone relative flex flex-col items-center justify-center gap-2 p-6 rounded-xl border-2 border-dashed border-white/20 hover:border-emerald-400/40 transition-all cursor-pointer"
                     ondragover="event.preventDefault(); this.classList.add('border-emerald-400/60','bg-emerald-500/5')"
                     ondragleave="this.classList.remove('border-emerald-400/60','bg-emerald-500/5')"
                     ondrop="BalanceCleanModule._onDrop(event, this)"
                     onclick="this.querySelector('input[type=file]').click()">
                    <input type="file" multiple class="hidden"
                           onchange="BalanceCleanModule._onFileSelect(event, this.closest('.bc-drop-zone'))">
                    <div class="w-10 h-10 rounded-full bg-emerald-500/20 flex items-center justify-center">
                        <svg class="w-5 h-5 text-emerald-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12"/>
                        </svg>
                    </div>
                    <span class="text-sm text-gray-200">拖拽文件到此处，或点击选择</span>
                    <span class="text-xs text-gray-400">推荐 .xls / .xlsx — 或上传含多家余额表的 .zip 压缩包</span>
                </div>

                <!-- 已选文件列表 -->
                <div class="bc-file-list hidden space-y-1.5 max-h-40 overflow-y-auto"></div>
            </div>

            <!-- Tab 2: 主表+辅助合并 -->
            <div class="bc-panel bc-panel-auxiliary hidden" data-panel="auxiliary">
                <div class="text-xs text-gray-400 mb-3">
                    上传 <span class="text-white font-medium">1~5 个文件</span>，系统自动识别格式。共支持以下 4 种组合：
                </div>


                <!-- 折叠式格式图示 -->
                <div class="bc-aux-format-guide mb-3 rounded-lg border border-white/10 overflow-hidden text-xs">
                    <button type="button"
                            class="w-full flex items-center justify-between px-3 py-2 bg-white/5 hover:bg-white/8 transition-colors text-gray-300"
                            onclick="(function(btn){var body=btn.nextElementSibling;var arrow=btn.querySelector('.bc-fmt-arrow');var hidden=body.classList.toggle('hidden');arrow.style.transform=hidden?'':'rotate(180deg)'})(this)">
                        <span class="flex items-center gap-1.5">
                            <svg class="w-3.5 h-3.5 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 6h16M4 10h16M4 14h8"/></svg>
                查看 4 种上传格式
                        </span>
                        <svg class="bc-fmt-arrow w-3.5 h-3.5 text-gray-400 transition-transform duration-200" style="transform:rotate(0deg)" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7"/>
                        </svg>
                    </button>
                                        <div class="bc-fmt-body hidden grid grid-cols-2 gap-px bg-white/5">
                        <!-- 模式① 主表 + 1辅助（行内明细） -->
                        <div class="bg-gray-900/80 p-3 space-y-2">
                            <div class="flex items-center gap-1.5">
                                <span class="w-5 h-5 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center font-bold text-xs shrink-0">①</span>
                                <span class="text-gray-200 font-medium">主表 + 1辅助（含往来列）</span>
                                <span class="ml-auto text-gray-500 bg-white/5 px-1.5 py-px rounded shrink-0">2个文件</span>
                            </div>
                            <div class="space-y-1.5 pl-1">
                                <div class="flex items-start gap-1.5">
                                    <span class="text-yellow-400 shrink-0">📄</span>
                                    <div>
                                        <div class="text-gray-300">主表.xlsx</div>
                                        <div class="text-gray-600 font-mono text-xs">编码 | 名称 | 期末余额</div>
                                    </div>
                                </div>
                                <div class="flex items-start gap-1.5">
                                    <span class="text-yellow-400 shrink-0">📄</span>
                                    <div>
                                        <div class="text-gray-300">辅助.xlsx</div>
                                        <div class="text-gray-600 font-mono text-xs">编码 | <span class="text-orange-400">往来单位</span> | 金额</div>
                                    </div>
                                </div>
                            </div>
                        </div>
                        <!-- 模式② 主表 + 多辅助（各1Sheet） -->
                        <div class="bg-gray-900/80 p-3 space-y-2">
                            <div class="flex items-center gap-1.5">
                                <span class="w-5 h-5 rounded-full bg-blue-500/20 text-blue-400 flex items-center justify-center font-bold text-xs shrink-0">②</span>
                                <span class="text-gray-200 font-medium">主表 + 多辅助（各1Sheet）</span>
                                <span class="ml-auto text-gray-500 bg-white/5 px-1.5 py-px rounded shrink-0">3~5个文件</span>
                            </div>
                            <div class="space-y-1.5 pl-1">
                                <div class="flex items-center gap-1.5">
                                    <span class="text-yellow-400">📄</span>
                                    <span class="text-gray-300">主表.xlsx</span>
                                </div>
                                <div class="flex items-center gap-1.5">
                                    <span class="text-yellow-400">📄</span>
                                    <span class="text-gray-300">往来_应收.xlsx</span>
                                </div>
                                <div class="flex items-center gap-1.5">
                                    <span class="text-yellow-400">📄</span>
                                    <span class="text-gray-300">往来_应付.xlsx</span>
                                    <span class="text-gray-600">…</span>
                                </div>
                            </div>
                        </div>
                        <!-- 模式③ 主表 + 1辅助（辅助多Sheet） -->
                        <div class="bg-gray-900/80 p-3 space-y-2 border-t border-white/5">
                            <div class="flex items-center gap-1.5">
                                <span class="w-5 h-5 rounded-full bg-amber-500/20 text-amber-400 flex items-center justify-center font-bold text-xs shrink-0">③</span>
                                <span class="text-gray-200 font-medium">主表 + 1辅助（辅助多Sheet）</span>
                                <span class="ml-auto text-gray-500 bg-white/5 px-1.5 py-px rounded shrink-0">2个文件</span>
                            </div>
                            <div class="space-y-1.5 pl-1">
                                <div class="flex items-center gap-1.5">
                                    <span class="text-yellow-400">📄</span>
                                    <span class="text-gray-300">主表.xlsx</span>
                                </div>
                                <div class="flex items-start gap-1.5">
                                    <span class="text-yellow-400 shrink-0">📄</span>
                                    <div>
                                        <div class="text-gray-300">辅助账.xlsx</div>
                                        <div class="mt-0.5 space-y-px">
                                            <div class="flex items-center gap-1"><span class="text-gray-600 font-mono">├─</span><span class="bg-amber-900/30 text-amber-300 px-1 rounded text-xs">1122 应收账款</span></div>
                                            <div class="flex items-center gap-1"><span class="text-gray-600 font-mono">└─</span><span class="bg-amber-900/30 text-amber-300 px-1 rounded text-xs">2201 应付账款</span></div>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>
                        <!-- 模式④ 单文件多Sheet（主+辅同一工作簿） -->
                        <div class="bg-gray-900/80 p-3 space-y-2 border-t border-white/5">
                            <div class="flex items-center gap-1.5">
                                <span class="w-5 h-5 rounded-full bg-violet-500/20 text-violet-400 flex items-center justify-center font-bold text-xs shrink-0">④</span>
                                <span class="text-gray-200 font-medium">单文件（主+辅同一工作簿）</span>
                                <span class="ml-auto text-gray-500 bg-white/5 px-1.5 py-px rounded shrink-0">1个文件</span>
                            </div>
                            <div class="space-y-1.5 pl-1">
                                <div class="flex items-start gap-1.5">
                                    <span class="text-yellow-400 shrink-0">📄</span>
                                    <div>
                                        <div class="text-gray-300">余额表.xlsx</div>
                                        <div class="mt-0.5 space-y-px">
                                            <div class="flex items-center gap-1"><span class="text-gray-600 font-mono">├─</span><span class="bg-blue-900/30 text-blue-300 px-1 rounded text-xs">科目余额表 ← 主</span></div>
                                            <div class="flex items-center gap-1"><span class="text-gray-600 font-mono">├─</span><span class="bg-violet-900/30 text-violet-300 px-1 rounded text-xs">1122 应收账款 ← 辅</span></div>
                                            <div class="flex items-center gap-1"><span class="text-gray-600 font-mono">└─</span><span class="bg-violet-900/30 text-violet-300 px-1 rounded text-xs">2201 应付账款 ← 辅</span></div>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>

                <!-- 智能单上传区 (支持1~2个文件) -->
                <div class="bc-aux-smart-drop relative flex flex-col items-center justify-center gap-2 p-5 rounded-xl border-2 border-dashed border-white/20 hover:border-emerald-400/40 transition-all cursor-pointer"
                     ondragover="event.preventDefault(); this.classList.add('border-emerald-400/60','bg-emerald-500/5')"
                     ondragleave="this.classList.remove('border-emerald-400/60','bg-emerald-500/5')"
                     ondrop="BalanceCleanModule._onAuxSmartDrop(event, this)"
                     onclick="this.querySelector('input[type=file]').click()">
                    <input type="file" class="hidden" accept=".xlsx,.xls,.xlsm" multiple
                           onchange="BalanceCleanModule._onAuxSmartSelect(event, this.closest('.bc-aux-smart-drop'))">
                    <div class="w-10 h-10 rounded-full bg-emerald-500/20 flex items-center justify-center">
                        <span class="text-xl">🔍</span>
                    </div>
                    <span class="text-sm text-gray-200 font-medium">拖入或点击，选择 1~5 个 Excel 文件</span>
                    <!-- 文件列表 & 检测结果 -->
                    <div class="bc-aux-smart-file-list text-xs text-gray-500 text-center space-y-0.5 w-full">
                        <span>系统自动识别主表/辅助表及格式</span>
                    </div>
                </div>
                <!-- 检测结果徽章 -->
                <div class="bc-aux-detect-badge hidden mt-2 px-3 py-2 rounded-lg bg-white/5 text-xs text-gray-300 space-y-0.5"></div>
            </div>

            <!-- Tab 3: 组合分段模式 -->
            <div class="bc-panel bc-panel-segmented hidden" data-panel="segmented">
                <div class="text-xs text-gray-300 space-y-1 leading-relaxed mb-3">
                    <p>支持两种分段场景：</p>
                    <ul class="list-none space-y-2 text-gray-300">
                        <li class="space-y-1">
                            <div class="flex items-start gap-1.5">
                                <span class="text-violet-400 shrink-0">🗂️</span>
                                <span><span class="text-white font-medium">按科目分段</span>（选 <b class="text-violet-300">1 个文件</b>）— 单 Excel 含多 Sheet，分别按资产/负债/损益等类别拆分，自动合并为完整标准余额表</span>
                            </div>
                            <details class="ml-5">
                                <summary class="cursor-pointer text-violet-400 hover:text-violet-300 select-none">查看示例场景 ▸</summary>
                                <div class="mt-1.5 pl-2 border-l border-white/10 space-y-0.5 text-gray-400">
                                    <p>📄 <span class="text-gray-300">科目明细余额表.xlsx</span>（1个文件，6个Sheet）</p>
                                    <p class="pl-3">├ Sheet1：损益类科目</p>
                                    <p class="pl-3">├ Sheet2：存货类科目</p>
                                    <p class="pl-3">├ Sheet3：应收（预收）科目</p>
                                    <p class="pl-3">├ Sheet4：应付（预付）科目</p>
                                    <p class="pl-3">├ Sheet5：固定资产科目</p>
                                    <p class="pl-3">└ Sheet6：其他余额表</p>
                                    <p class="mt-1 text-violet-400">→ 自动检测分段格式，合并为完整8列余额表</p>
                                </div>
                            </details>
                        </li>
                        <li class="space-y-1">
                            <div class="flex items-start gap-1.5">
                                <span class="text-violet-400 shrink-0">🔗</span>
                                <span><span class="text-white font-medium">按时间分段</span>（选 <b class="text-violet-300">2 个文件</b>）— 新旧账套切换导致数据断开，两个文件分别为旧账套期间和新账套期间，自动衔接期初/累计/期末</span>
                            </div>
                            <details class="ml-5">
                                <summary class="cursor-pointer text-violet-400 hover:text-violet-300 select-none">查看示例场景 ▸</summary>
                                <div class="mt-1.5 pl-2 border-l border-white/10 space-y-0.5 text-gray-400">
                                    <p>📄 <span class="text-gray-300">余额表_旧账套_1月至6月.xlsx</span>（旧系统导出）</p>
                                    <p>📄 <span class="text-gray-300">余额表_新账套_7月至12月.xlsx</span>（新系统导出）</p>
                                    <p class="mt-0.5">适用场景：年中更换财务软件、公司合并迁移账套等</p>
                                    <p class="mt-1 text-violet-400">→ 以旧账套期初为起点，拼接新账套累计发生额，生成全年余额表</p>
                                </div>
                            </details>
                        </li>
                    </ul>
                </div>
                <!-- 单上传区，支持1-2个文件 (violet theme) -->
                <div class="bc-seg-drop relative flex flex-col items-center justify-center gap-2 p-5 rounded-xl border-2 border-dashed border-white/20 hover:border-violet-400/40 transition-all cursor-pointer"
                     ondragover="event.preventDefault(); this.classList.add('border-violet-400/60','bg-violet-500/5')"
                     ondragleave="this.classList.remove('border-violet-400/60','bg-violet-500/5')"
                     ondrop="BalanceCleanModule._onSegDrop(event, this)"
                     onclick="this.querySelector('input[type=file]').click()">
                    <input type="file" class="hidden" accept=".xlsx,.xls,.xlsm,.et" multiple
                           onchange="BalanceCleanModule._onSegSelect(event, this.closest('.bc-seg-drop'))">
                    <div class="w-10 h-10 rounded-full bg-violet-500/20 flex items-center justify-center">
                        <span class="text-xl">🗂️</span>
                    </div>
                    <span class="text-sm text-gray-200 font-medium">拖入或点击，选择 1 个（科目分段）或 2 个（时间分段）账套文件</span>
                    <div class="bc-seg-file-list text-xs text-gray-500 text-center space-y-0.5">
                        <span>支持 .xls / .xlsx</span>
                    </div>
                </div>
            </div>

            <!-- Tab 4: SAP 模式 -->
            <div class="bc-panel bc-panel-sap hidden" data-panel="sap">
                <!-- 说明 -->
                <div class="text-xs text-gray-400 mb-2 space-y-1 leading-relaxed">
                    <p class="flex items-start gap-1.5">
                        <span class="text-orange-400 shrink-0 mt-0.5">①</span>
                        <span><span class="text-white font-medium">SAP 科目余额表</span>（必须）— 从 SAP 系统导出的科目余额明细</span>
                    </p>
                    <p class="flex items-start gap-1.5">
                        <span class="text-amber-400 shrink-0 mt-0.5">②</span>
                        <span><span class="text-white font-medium">科目对照表</span>（可选）— SAP 编码与会计准则的对应关系</span>
                    </p>
                    <p class="text-gray-500 pt-0.5">支持：<span class="text-gray-300">仅上传余额表</span> / <span class="text-gray-300">1 个含两个 Sheet 的文件</span> / <span class="text-gray-300">分别上传两个文件</span></p>
                </div>
                <!-- 上传区 -->
                <div class="bc-sap-drop relative flex flex-col items-center justify-center gap-2 p-5 rounded-xl border-2 border-dashed border-white/20 hover:border-orange-400/40 transition-all cursor-pointer"
                     ondragover="event.preventDefault(); this.classList.add('border-orange-400/60','bg-orange-500/5')"
                     ondragleave="this.classList.remove('border-orange-400/60','bg-orange-500/5')"
                     ondrop="BalanceCleanModule._onSapDrop(event, this)"
                     onclick="this.querySelector('input[type=file]').click()">
                    <input type="file" class="hidden bc-sap-file-input" accept=".xlsx,.xls,.xlsm,.et"
                           multiple
                           onchange="BalanceCleanModule._onSapSelect(event, this.closest('.bc-sap-drop'))">
                    <div class="w-10 h-10 rounded-full bg-orange-500/20 flex items-center justify-center">
                        <span class="text-xl">🔩</span>
                    </div>
                    <span class="bc-sap-drop-hint text-sm text-gray-200">拖拽文件到此处，或点击选择</span>
                    <span class="bc-sap-drop-hint text-xs text-gray-400">推荐 .xls / .xlsx — 支持余额表单文件或同时上传对照表</span>
                    <!-- 已选文件列表 -->
                    <div class="bc-sap-file-slots w-full space-y-1 hidden">
                        <div class="bc-sap-slot-tb flex items-center gap-2 px-2 py-1 rounded-lg bg-orange-500/10 border border-orange-500/20 text-xs">
                            <span class="text-orange-400 shrink-0">余额表</span>
                            <span class="bc-sap-slot-tb-name text-gray-300 truncate"></span>
                            <span class="bc-sap-slot-tb-status ml-auto shrink-0"></span>
                        </div>
                        <div class="bc-sap-slot-mapping flex items-center gap-2 px-2 py-1 rounded-lg bg-amber-500/10 border border-amber-500/20 text-xs">
                            <span class="text-amber-400 shrink-0">对照表</span>
                            <span class="bc-sap-slot-mapping-name text-gray-300 truncate"></span>
                            <span class="bc-sap-slot-mapping-status ml-auto shrink-0"></span>
                        </div>
                    </div>
                </div>
                <!-- 反馈提示 -->
                <p class="text-xs text-gray-600 mt-2 text-center">格式特殊或清洗失败？<span class="text-orange-400/70 cursor-pointer hover:text-orange-300 underline underline-offset-2" onclick="event.stopPropagation(); const cfg=(window.SOP_OVERRIDES||{}); window.QRModal?.open({title:'售后支持',description:'扫码加入售后支持群，反馈 SAP 格式问题',imageUrl:cfg.sop3||'/www-assets/sop/sop3-support.png'})">反馈给我们</span>，帮助我们支持更多 SAP 导出格式</p>
            </div>

            <!-- 提交按钮 + 开始新任务 -->
            <div class="oc-action-row">
                <div class="bc-submit-area">
                    <button onclick="BalanceCleanModule.submit(this)" disabled
                        class="bc-submit-btn w-full px-4 py-3 bg-gradient-to-r from-emerald-600 to-teal-600 rounded-xl text-white font-semibold text-sm hover:opacity-90 transition-all flex items-center justify-center gap-2 shadow-lg shadow-emerald-500/20 disabled:opacity-40 disabled:cursor-not-allowed"
                        style="border:none;cursor:pointer">
                        <span>🚀</span><span>开始清洗</span>
                    </button>
                </div>
                <button type="button" onclick="BalanceCleanModule._startNewTask(this)" class="oc-new-task-btn">
                    <span>＋</span><span>开始新任务</span>
                </button>
            </div>
        </div>`;

        window.ChatMessages?.addMessageHTML?.(cardHtml, 'assistant');
        console.log('[BalanceClean] 上传卡片已渲染:', cardId);

    },

    /**
     * 「开始新任务」：清空已上传文件 + 重置卡片，停留在本功能。
     * 不回到欢迎页（与 ChatInput.resetChat 区别）。
     */
    _startNewTask(btn) {
        console.log('[BalanceClean] _startNewTask');
        const card = btn?.closest('.bc-upload-card');
        if (card) card.remove();
        // 重置上传相关状态
        this._pendingFiles = [];
        this._uploadedFilePaths = [];
        this._uploadState = 'idle';
        this._auxUploadState = 'idle';
        this._auxSmartUploadedPaths = [];
        this._sapUploadState = 'idle';
        this._sapUploadedPaths = { tb: '', mapping: '', single: '' };
        this._sapMode = null;
        this._rawDirPath = null;
        this._rawFileCount = 0;
        this.showTaskCard();
    },

    // ──────────────────────────────────────────────────────────
    // ② 文件选择事件 — 选中即上传
    // ──────────────────────────────────────────────────────────

    /** 存放当前待上传的 File 对象 */
    _pendingFiles: [],
    /** 上传完成后的服务器文件路径 */
    _uploadedFilePaths: [],
    /** 上传状态 */
    _uploadState: 'idle', // idle | uploading | uploaded | cleaning
    /** 批量下载路径缓存 */
    _pendingDownloadPaths: {},
    /** 原始文件目录路径（下载原始包用） */
    _rawDirPath: '',
    _rawFileCount: 0,
    _rawPeriod: '',

    /** 当前Tab模式 */
    _activeTab: 'standard', // 'standard' | 'auxiliary' | 'segmented'
    /** 辅助合并模式 — 智能单上传区文件列表（最多5个） */
    _auxSmartFiles: [],
    /** 辅助合并模式上传状态 */
    _auxUploadState: 'idle', // idle | uploading | uploaded
    /** 辅助合并模式上传后的路径列表 */
    _auxSmartUploadedPaths: [],
    /** 智能识别结果（从后端返回的warnings中解析，或前端嗅探） */
    _auxDetectResult: null,
    /** 分段账套模式的文件 */
    _segFileA: null,
    _segFileB: null,
    /** 分段账套模式子类型: 'sheet'（按科目,1个文件）| 'time'（按时间,2个文件） */
    _segMode: 'time',
    /** 分段账套模式上传状态 */
    _segUploadState: 'idle', // idle | uploading | uploaded
    /** 分段账套模式上传后的路径 */
    _segUploadedPaths: { a: '', b: '' },

    // SAP 模式状态
    /** 上传状态: idle | uploading | uploaded */
    _sapUploadState: 'idle',
    /** SAP 上传模式: 'dual'（两个文件）| 'single'（一个含双 Sheet 的文件） */
    _sapMode: 'dual',
    /** 已上传的服务器路径 { tb: 余额表路径, mapping: 映射表路径, single: 单文件路径 } */
    _sapUploadedPaths: { tb: '', mapping: '', single: '' },

    // ──────────────────────────────────────────────────────────
    // Tab 切换
    // ──────────────────────────────────────────────────────────

    _switchTab(cardId, mode) {
        const card = document.getElementById(cardId);
        if (!card) return;
        this._activeTab = mode;
        console.log('[BalanceClean] 切换Tab:', mode);

        const activeColor = mode === 'auxiliary'
            ? 'oc-tab-active-amber'
            : mode === 'segmented'
                ? 'oc-tab-active-violet'
                : mode === 'sap'
                    ? 'oc-tab-active-orange'
                    : 'oc-tab-active-emerald';

        card.querySelectorAll('.bc-tab').forEach(t => {
            t.className = t.dataset.tab === mode
                ? `bc-tab bc-tab-${mode} flex-1 px-3 py-2 rounded-md text-sm font-medium transition-all ${activeColor}`
                : `bc-tab bc-tab-${t.dataset.tab} flex-1 px-3 py-2 rounded-md text-sm font-medium transition-all text-gray-400 hover:text-gray-200`;
        });

        card.querySelectorAll('.bc-panel').forEach(p => {
            p.classList.toggle('hidden', p.dataset.panel !== mode);
        });

        this._updateSubmitButton(card);
    },

    _updateSubmitButton(card) {
        const btn = card.querySelector('.bc-submit-btn');
        if (!btn) return;

        if (this._activeTab === 'standard') {
            const ready = this._uploadState === 'uploaded' && this._uploadedFilePaths.length > 0;
            btn.disabled = !ready;
            if (ready) {
                btn.innerHTML = `<span>🚀</span><span>开始清洗（${this._uploadedFilePaths.length} 个文件）</span>`;
            } else {
                btn.innerHTML = '<span>🚀</span><span>开始清洗</span>';
            }
        } else if (this._activeTab === 'segmented') {
            const ready = this._segUploadState === 'uploaded';
            btn.disabled = !ready;
            if (this._segMode === 'sheet') {
                btn.innerHTML = ready
                    ? '<span>🗂️</span><span>合并分段科目</span>'
                    : '<span>🗂️</span><span>合并分段科目（需上传文件）</span>';
            } else {
                btn.innerHTML = ready
                    ? '<span>🔗</span><span>合并分段账套</span>'
                    : '<span>🔗</span><span>合并分段账套（需上传文件）</span>';
            }
        } else if (this._activeTab === 'sap') {
            const ready = this._sapUploadState === 'uploaded' && (
                (this._sapMode === 'dual' && !!this._sapUploadedPaths.tb && !!this._sapUploadedPaths.mapping) ||
                (this._sapMode === 'single' && !!this._sapUploadedPaths.single)
            );
            btn.disabled = !ready;
            btn.innerHTML = ready
                ? '<span>🔩</span><span>SAP清洗</span>'
                : '<span>🔩</span><span>SAP清洗（需上传文件）</span>';
        } else {
            const ready = this._auxUploadState === 'uploaded';
            btn.disabled = !ready;
            btn.innerHTML = ready
                ? '<span>🔄</span><span>合并并清洗</span>'
                : '<span>🔄</span><span>合并并清洗</span>';
        }
    },

    // ──────────────────────────────────────────────────────────
    // 分段账套模式 — 文件选择 / 上传 / 提交
    // ──────────────────────────────────────────────────────────

    _onSegDrop(event, dropZone) {
        event.preventDefault();
        dropZone.classList.remove('border-violet-400/60', 'bg-violet-500/5');
        const files = Array.from(event.dataTransfer?.files || []);
        this._setSegFiles(files, dropZone);
    },

    _onSegSelect(event, dropZone) {
        const files = Array.from(event.target.files || []);
        this._setSegFiles(files, dropZone);
        event.target.value = '';
    },

    _setSegFiles(files, dropZone) {
        const valid = files.filter(f => {
            const ext = '.' + f.name.split('.').pop().toLowerCase();
            return ['.xls', '.xlsx', '.xlsm', '.et'].includes(ext);
        });
        if (valid.length < 1) {
            window.ChatMessages?.addMessage?.('⚠️ 请选择 1 个（按科目分段）或 2 个（按时间分段）Excel 文件', 'assistant');
            return;
        }
        if (valid.length > 2) {
            window.ChatMessages?.addMessage?.('⚠️ 最多选择 2 个文件，已取前两个', 'assistant');
        }
        const card = dropZone.closest('.bc-upload-card');
        if (!card) return;

        this._segFileA = valid[0];
        this._segFileB = valid[1] || null;
        this._segMode = this._segFileB ? 'time' : 'sheet';
        console.log('[BalanceClean] 分段模式:', this._segMode, this._segFileA.name, this._segFileB ? '+' + this._segFileB.name : '');

        const listEl = dropZone.querySelector('.bc-seg-file-list');
        if (listEl) {
            if (this._segMode === 'sheet') {
                listEl.innerHTML = `<span class="text-violet-300">🗂️ ${this._segFileA.name}</span><br><span class="text-gray-500">按科目分段 · 单文件多Sheet</span>`;
            } else {
                listEl.innerHTML =
                    `<span class="text-violet-300">📄 ${this._segFileA.name}</span>` +
                    `<br><span class="text-violet-300">📄 ${this._segFileB.name}</span>`;
            }
        }

        this._doSegUpload(card);
    },

    async _doSegUpload(card) {
        if (this._segUploadState === 'uploading') return;
        this._segUploadState = 'uploading';
        const label = this._segMode === 'sheet' ? '按科目分段' : '按时间分段';
        console.log('[BalanceClean] 分段上传(' + label + '):', this._segFileA.name, this._segFileB ? '+' + this._segFileB.name : '');

        const badge = card.querySelector('.bc-status-badge');
        if (badge) {
            badge.textContent = '上传中';
            badge.className = 'bc-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium bg-sky-500/20 text-sky-300 border border-sky-500/30 oc-badge-sky';
        }

        const backendUrl = window.ChatInput?.backendUrl || '';
        try {
            const formData = new FormData();
            formData.append('files', this._segFileA);
            if (this._segFileB) formData.append('files', this._segFileB);

            const resp = await window.utils.fetchWithAuth(`${backendUrl}/api/balance-clean/upload`, {
                method: 'POST',
                body: formData,
            });
            if (!resp.ok) {
                const errBody = await resp.json().catch(() => ({}));
                throw new Error(errBody.detail || window.utils.friendlyHttpError(resp.status, '上传'));
            }
            const uploadData = await resp.json();
            console.log('[BalanceClean] 分段上传完成:', uploadData);

            const files = uploadData.balance_files || [];

            if (this._segMode === 'sheet') {
                // 单文件模式
                const infoA = files.find(f => f.name === this._segFileA.name);
                if (!infoA?.path) throw new Error('文件路径匹配失败');
                this._segUploadedPaths = { a: infoA.path, b: '' };
            } else {
                // 双文件模式
                if (files.length < 2) throw new Error('需要上传 2 个文件（账套A + 账套B）');
                const infoA = files.find(f => f.name === this._segFileA.name);
                const infoB = files.find(f => f.name === this._segFileB.name);
                if (!infoA?.path || !infoB?.path) throw new Error('文件路径匹配失败，文件名需唯一');
                this._segUploadedPaths = { a: infoA.path, b: infoB.path };
            }

            this._segUploadState = 'uploaded';

            if (badge) {
                badge.textContent = '待合并';
                badge.className = 'bc-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium bg-violet-500/20 text-violet-300 border border-violet-500/30 oc-badge-violet';
            }
            this._updateSubmitButton(card);

        } catch (e) {
            console.error('[BalanceClean] 分段上传失败:', e);
            this._segUploadState = 'idle';
            if (badge) {
                badge.textContent = '上传失败';
                badge.className = 'bc-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium bg-red-500/20 text-red-300 border border-red-500/30 oc-badge-red';
            }
            window.ChatMessages?.addMessage?.(`⚠️ 上传失败: ${e.message}`, 'assistant');
        }
    },

    async _submitSegmented(btn, card) {
        if (this._segUploadState !== 'uploaded') return;
        if (!this._segUploadedPaths.a) return;

        const isSheet = this._segMode === 'sheet';
        console.log('[BalanceClean] 分段提交, 模式:', this._segMode, this._segUploadedPaths);
        this._segUploadState = 'cleaning';

        btn.disabled = true;
        btn.innerHTML = isSheet
            ? '<span>⏳</span><span>按科目分段合并中...</span>'
            : '<span>⏳</span><span>按时间分段合并中...</span>';
        btn.style.opacity = '0.6';

        const badge = card.querySelector('.bc-status-badge');
        if (badge) {
            badge.textContent = '合并中';
            badge.className = 'bc-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium bg-sky-500/20 text-sky-300 border border-sky-500/30 oc-badge-sky';
        }

        const backendUrl = window.ChatInput?.backendUrl || '';
        const retryLabel = isSheet ? '<span>🗂️</span><span>重新合并</span>' : '<span>🔗</span><span>重新合并</span>';
        try {
            const progress = this._startProgress(card, isSheet ? 15 : 12);

            let resp;
            if (isSheet) {
                // 按科目分段 — 单文件多Sheet
                resp = await window.utils.fetchWithAuth(`${backendUrl}/api/balance-clean/clean-segmented-sheets`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ file_path: this._segUploadedPaths.a }),
                });
            } else {
                // 按时间分段 — 双文件
                resp = await window.utils.fetchWithAuth(`${backendUrl}/api/balance-clean/merge-segmented`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        file_path_a: this._segUploadedPaths.a,
                        file_path_b: this._segUploadedPaths.b,
                    }),
                });
            }

            if (resp.status === 429) {
                progress.stop(false);
                const quota = await resp.json();
                window.ChatMessages?.addMessage?.(`⚠️ ${quota.message || '配额不足'}`, 'assistant');
                this._segUploadState = 'uploaded';
                btn.disabled = false;
                btn.innerHTML = retryLabel;
                btn.style.opacity = '1';
                return;
            }

            if (!resp.ok) throw new Error(window.utils.friendlyHttpError(resp.status, '合并'));

            const result = await resp.json();
            console.log('[BalanceClean] 分段合并结果:', result);
            progress.stop(result.success);

            if (result.success) {
                if (badge) {
                    badge.textContent = '已完成';
                    badge.className = 'bc-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium bg-green-500/20 text-green-300 border border-green-500/30 oc-badge-green';
                }
                this._showResultCard(result);
                window.ChatMessages?.addMessage?.('分段合并清洗完成', 'system', {
                    type: 'balance_clean_result',
                    scenario: result.scenario,
                    scenario_label: result.scenario_label,
                    total_rows: result.total_rows,
                    processing_time: result.processing_time,
                    output_files: result.output_files || {},
                    file_details: result.file_details || [],
                    warnings: result.warnings || [],
                });
                if (!this._isDemoMode) HistoryCardRegistry.bindAndSave(result, 'balance_clean');
                this._isDemoMode = false;
            } else {
                if (badge) {
                    badge.textContent = '失败';
                    badge.className = 'bc-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium bg-red-500/20 text-red-300 border border-red-500/30 oc-badge-red';
                }
                window.ChatMessages?.addMessage?.(`⚠️ 分段合并失败: ${result.error || '未知错误'}`, 'assistant');
                this._segUploadState = 'uploaded';
                btn.disabled = false;
                btn.innerHTML = retryLabel;
                btn.style.opacity = '1';
            }
        } catch (e) {
            console.error('[BalanceClean] 分段合并失败:', e);
            window.ChatMessages?.addMessage?.(`⚠️ 操作失败: ${e.message}`, 'assistant');
            if (badge) {
                badge.textContent = '失败';
                badge.className = 'bc-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium bg-red-500/20 text-red-300 border border-red-500/30 oc-badge-red';
            }
            this._segUploadState = 'uploaded';
            btn.disabled = false;
            btn.innerHTML = retryLabel;
            btn.style.opacity = '1';
        }
    },

    // ──────────────────────────────────────────────────────────
    // SAP 模式 — 文件选择 / 上传 / 提交
    // ──────────────────────────────────────────────────────────

    _onSapDrop(event, dropZone) {
        event.preventDefault();
        dropZone.classList.remove('border-orange-400/60', 'bg-orange-500/5');
        const files = Array.from(event.dataTransfer?.files || []).filter(f =>
            /\.(xlsx|xls|xlsm|et)$/i.test(f.name)
        );
        if (files.length) this._handleSapFiles(files, dropZone);
    },

    _onSapSelect(event, dropZone) {
        const files = Array.from(event.target.files || []);
        if (files.length) this._handleSapFiles(files, dropZone);
    },

    /** 处理拖入/选择的文件；支持双文件模式（余额表+对照表）和单文件双Sheet模式 */
    _handleSapFiles(files, dropZone) {
        const picked = files.slice(0, 2);  // 最多取2个

        const slotsEl = dropZone.querySelector('.bc-sap-file-slots');
        const hintEl = dropZone.querySelector('.bc-sap-drop-hint');
        const tbSlot = slotsEl?.querySelector('.bc-sap-slot-tb');
        const mappingSlot = slotsEl?.querySelector('.bc-sap-slot-mapping');

        // 重置状态
        this._sapUploadState = 'uploading';
        this._sapUploadedPaths = { tb: '', mapping: '', single: '' };
        if (hintEl) hintEl.classList.add('hidden');
        if (slotsEl) slotsEl.classList.remove('hidden');

        const backendUrl = window.ChatInput?.backendUrl || '';
        const card = dropZone.closest('[id^="bc-card-"]');

        const _upload = async (file) => {
            const fd = new FormData();
            fd.append('files', file);
            const resp = await window.utils.fetchWithAuth(`${backendUrl}/api/balance-clean/upload`, {
                method: 'POST', body: fd,
            });
            if (!resp.ok) throw new Error(window.utils.friendlyHttpError(resp.status));
            const data = await resp.json();
            return data.balance_files?.[0]?.path || data.file_paths?.[0] || data.file_path || '';
        };

        if (picked.length === 1) {
            // ── 单文件双Sheet模式 ──────────────────────────────────────
            this._sapMode = 'single';
            if (tbSlot) {
                tbSlot.querySelector('.bc-sap-slot-tb-name').textContent = picked[0].name;
                tbSlot.querySelector('.bc-sap-slot-tb-status').textContent = '⏳';
            }
            if (mappingSlot) {
                mappingSlot.classList.remove('hidden');
                mappingSlot.querySelector('.bc-sap-slot-mapping-name').textContent = '将从相同文件自动识别 Sheet';
                mappingSlot.querySelector('.bc-sap-slot-mapping-status').textContent = '🔍';
            }
            _upload(picked[0]).then(path => {
                if (path) {
                    this._sapUploadedPaths.single = path;
                    if (tbSlot) tbSlot.querySelector('.bc-sap-slot-tb-status').textContent = '✅';
                    if (mappingSlot) {
                        mappingSlot.querySelector('.bc-sap-slot-mapping-name').textContent = '由后端自动识别 Sheet';
                        mappingSlot.querySelector('.bc-sap-slot-mapping-status').textContent = '✅';
                    }
                    this._sapUploadState = 'uploaded';
                } else {
                    if (tbSlot) tbSlot.querySelector('.bc-sap-slot-tb-status').textContent = '❌';
                    this._sapUploadState = 'idle';
                }
                if (card) this._updateSubmitButton(card);
            }).catch(err => {
                console.error('[SAP] 单文件上传失败:', err);
                if (tbSlot) tbSlot.querySelector('.bc-sap-slot-tb-status').textContent = '❌';
                this._sapUploadState = 'idle';
                if (card) this._updateSubmitButton(card);
            });

        } else {
            // ── 双文件模式 ──────────────────────────────────────────────
            this._sapMode = 'dual';
            if (tbSlot) {
                tbSlot.querySelector('.bc-sap-slot-tb-name').textContent = picked[0]?.name || '';
                tbSlot.querySelector('.bc-sap-slot-tb-status').textContent = picked[0] ? '⏳' : '—';
            }
            if (mappingSlot) {
                mappingSlot.classList.remove('hidden');
                if (picked.length >= 2) {
                    mappingSlot.querySelector('.bc-sap-slot-mapping-name').textContent = picked[1].name;
                    mappingSlot.querySelector('.bc-sap-slot-mapping-status').textContent = '⏳';
                } else {
                    mappingSlot.querySelector('.bc-sap-slot-mapping-name').textContent = '未选择（请同时选择2个文件）';
                    mappingSlot.querySelector('.bc-sap-slot-mapping-status').textContent = '⚠️';
                }
            }

            Promise.allSettled(picked.map(f => _upload(f))).then(results => {
                const tbRes = results[0];
                const mapRes = results[1];

                if (tbRes?.status === 'fulfilled' && tbRes.value) {
                    this._sapUploadedPaths.tb = tbRes.value;
                    if (tbSlot) tbSlot.querySelector('.bc-sap-slot-tb-status').textContent = '✅';
                } else {
                    if (tbSlot) tbSlot.querySelector('.bc-sap-slot-tb-status').textContent = '❌';
                    console.error('[SAP] 余额表上传失败:', tbRes?.reason);
                }

                if (mapRes) {
                    if (mapRes.status === 'fulfilled' && mapRes.value) {
                        this._sapUploadedPaths.mapping = mapRes.value;
                        if (mappingSlot) mappingSlot.querySelector('.bc-sap-slot-mapping-status').textContent = '✅';
                    } else if (picked.length >= 2) {
                        if (mappingSlot) mappingSlot.querySelector('.bc-sap-slot-mapping-status').textContent = '❌';
                        console.error('[SAP] 科目对照表上传失败:', mapRes?.reason);
                    }
                }

                this._sapUploadState = (this._sapUploadedPaths.tb && this._sapUploadedPaths.mapping)
                    ? 'uploaded' : 'idle';
                if (card) this._updateSubmitButton(card);
            });
        }
    },

    async _submitSap(btn, card) {
        // 守卫
        const isSingle = this._sapMode === 'single';
        const isDual = this._sapMode === 'dual';
        if (isSingle && !this._sapUploadedPaths.single) return;
        if (isDual && (!this._sapUploadedPaths.tb || !this._sapUploadedPaths.mapping)) return;

        console.log('[BalanceClean/SAP] 提交: mode=%s, single=%s, tb=%s, mapping=%s',
            this._sapMode, this._sapUploadedPaths.single,
            this._sapUploadedPaths.tb, this._sapUploadedPaths.mapping);

        btn.disabled = true;
        btn.innerHTML = '<span>⏳</span><span>SAP清洗中...</span>';
        btn.style.opacity = '0.6';

        const badge = card.querySelector('.bc-status-badge');
        if (badge) {
            badge.textContent = '清洗中';
            badge.className = 'bc-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium bg-orange-500/20 text-orange-300 border border-orange-500/30 oc-badge-orange';
        }

        const backendUrl = window.ChatInput?.backendUrl || '';
        try {
            const progress = this._startProgress(card, 12);
            const payload = isSingle
                ? { sap_file_path: this._sapUploadedPaths.single, auto_detect_sheets: true }
                : { sap_file_path: this._sapUploadedPaths.tb, mapping_file_path: this._sapUploadedPaths.mapping };

            const resp = await window.utils.fetchWithAuth(
                `${backendUrl}/api/balance-clean/execute-sap`,
                {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(payload),
                }
            );

            if (resp.status === 429) {
                progress.stop(false);
                const quota = await resp.json();
                window.ChatMessages?.addMessage?.(`⚠️ ${quota.message || '配额不足'}`, 'assistant');
                btn.disabled = false;
                btn.innerHTML = '<span>🔩</span><span>SAP清洗</span>';
                btn.style.opacity = '1';
                return;
            }
            if (!resp.ok) throw new Error(window.utils.friendlyHttpError(resp.status, 'SAP清洗'));

            const result = await resp.json();
            console.log('[BalanceClean/SAP] 结果:', result);
            progress.stop(result.success);

            if (result.success) {
                if (badge) {
                    badge.textContent = '已完成';
                    badge.className = 'bc-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium bg-green-500/20 text-green-300 border border-green-500/30 oc-badge-green';
                }
                this._showResultCard(result);
                window.ChatMessages?.addMessage?.('SAP余额表清洗完成', 'system', {
                    type: 'balance_clean_result',
                    scenario: result.scenario,
                    scenario_label: result.scenario_label,
                    total_rows: result.total_rows,
                    processing_time: result.processing_time,
                    output_files: result.output_files || {},
                    file_details: result.file_details || [],
                    warnings: result.warnings || [],
                });
                if (!this._isDemoMode) HistoryCardRegistry.bindAndSave(result, 'balance_clean');
                this._isDemoMode = false;
            } else {
                if (badge) {
                    badge.textContent = '失败';
                    badge.className = 'bc-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium bg-red-500/20 text-red-300 border border-red-500/30 oc-badge-red';
                }
                window.ChatMessages?.addMessage?.(`⚠️ SAP清洗失败: ${result.error || '未知错误'}`, 'assistant');
                btn.disabled = false;
                btn.innerHTML = '<span>🔩</span><span>重新SAP清洗</span>';
                btn.style.opacity = '1';
            }
        } catch (e) {
            console.error('[BalanceClean/SAP] 异常:', e);
            window.ChatMessages?.addMessage?.(`⚠️ 操作失败: ${e.message}`, 'assistant');
            if (badge) {
                badge.textContent = '失败';
                badge.className = 'bc-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium bg-red-500/20 text-red-300 border border-red-500/30 oc-badge-red';
            }
            btn.disabled = false;
            btn.innerHTML = '<span>🔩</span><span>重新SAP清洗</span>';
            btn.style.opacity = '1';
        }
    },

    // ──────────────────────────────────────────────────────────
    // 辅助合并模式 — 智能单上传区（1~5个文件）
    // ──────────────────────────────────────────────────────────

    _onAuxSmartDrop(event, dropZone) {
        event.preventDefault();
        dropZone.classList.remove('border-emerald-400/60', 'bg-emerald-500/5');
        const files = Array.from(event.dataTransfer?.files || []);
        if (files.length > 0) this._setAuxSmartFiles(files, dropZone);
    },

    _onAuxSmartSelect(event, dropZone) {
        const files = Array.from(event.target.files || []);
        if (files.length > 0) this._setAuxSmartFiles(files, dropZone);
        event.target.value = '';
    },

    _setAuxSmartFiles(newFiles, dropZone) {
        const ALLOWED_EXT = ['.xls', '.xlsx', '.xlsm'];
        const valid = newFiles.filter(f => {
            const ext = '.' + f.name.split('.').pop().toLowerCase();
            return ALLOWED_EXT.includes(ext);
        });

        if (valid.length === 0) {
            window.ChatMessages?.addMessage?.('⚠️ 仅支持 Excel 文件（.xls/.xlsx/.xlsm）', 'assistant');
            return;
        }

        // 追加（去重）后限制最多5个
        for (const f of valid) {
            const exists = this._auxSmartFiles.some(e => e.name === f.name && e.size === f.size);
            if (!exists) this._auxSmartFiles.push(f);
        }
        if (this._auxSmartFiles.length > 5) {
            this._auxSmartFiles = this._auxSmartFiles.slice(-5); // 保留最新5个
            window.ChatMessages?.addMessage?.('💡 最多支持5个文件，已保留最新5个', 'assistant');
        }

        // 重置上传状态（追加时重新上传）
        this._auxUploadState = 'idle';
        this._auxSmartUploadedPaths = [];
        this._auxDetectResult = null;

        const card = dropZone.closest('.bc-upload-card');
        this._renderAuxSmartFileList(dropZone);
        this._hideAuxDetectBadge(card);
        console.log('[BalanceClean] 辅助智能模式文件:', this._auxSmartFiles.map(f => f.name));

        // 立即上传
        this._doAuxSmartUpload(card);
    },

    _renderAuxSmartFileList(dropZone) {
        const listEl = dropZone.querySelector('.bc-aux-smart-file-list');
        if (!listEl) return;
        if (this._auxSmartFiles.length === 0) {
            listEl.innerHTML = '<span>系统自动识别主表/辅助表及格式</span>';
            return;
        }
        listEl.innerHTML = this._auxSmartFiles.map(f => {
            const sizeMB = (f.size / 1048576).toFixed(1);
            return `<div class="flex items-center gap-1.5 px-2 py-1 rounded bg-white/5">
                <span class="text-emerald-400">📄</span>
                <span class="text-gray-300 truncate max-w-xs">${this._esc(f.name)}</span>
                <span class="text-gray-500 ml-auto">${sizeMB}MB</span>
            </div>`;
        }).join('');
    },

    _showAuxDetectBadge(card, html) {
        const badge = card.querySelector('.bc-aux-detect-badge');
        if (!badge) return;
        badge.innerHTML = html;
        badge.classList.remove('hidden');
    },

    _hideAuxDetectBadge(card) {
        const badge = card.querySelector('.bc-aux-detect-badge');
        if (badge) badge.classList.add('hidden');
    },

    async _doAuxSmartUpload(card) {
        if (this._auxUploadState === 'uploading') return;
        if (this._auxSmartFiles.length === 0) return;
        this._auxUploadState = 'uploading';

        const badge = card.querySelector('.bc-status-badge');
        if (badge) {
            badge.textContent = '上传中';
            badge.className = 'bc-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium bg-sky-500/20 text-sky-300 border border-sky-500/30 oc-badge-sky';
        }

        const backendUrl = window.ChatInput?.backendUrl || '';

        try {
            const formData = new FormData();
            for (const f of this._auxSmartFiles) {
                formData.append('files', f);
            }

            const resp = await window.utils.fetchWithAuth(`${backendUrl}/api/balance-clean/upload`, {
                method: 'POST',
                body: formData,
            });

            if (!resp.ok) {
                const errBody = await resp.json().catch(() => ({}));
                throw new Error(errBody.detail || window.utils.friendlyHttpError(resp.status, '上传'));
            }

            const uploadData = await resp.json();
            console.log('[BalanceClean] 辅助智能模式上传完成:', uploadData);

            // 提取返回的文件路径（按原始文件名匹配）
            const files = uploadData.balance_files || [];
            this._auxSmartUploadedPaths = [];
            for (const f of this._auxSmartFiles) {
                const info = files.find(u => u.name === f.name);
                if (info?.path) {
                    this._auxSmartUploadedPaths.push(info.path);
                }
            }

            if (this._auxSmartUploadedPaths.length === 0) {
                throw new Error('上传成功但未返回有效路径');
            }

            this._auxUploadState = 'uploaded';

            if (badge) {
                badge.textContent = '待合并';
                badge.className = 'bc-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium bg-amber-500/20 text-amber-300 border border-amber-500/30 oc-badge-amber';
            }

            // 显示上传完成的检测提示
            const detectHtml = `<div class="text-gray-400">✅ 已上传 ${this._auxSmartUploadedPaths.length} 个文件，点击「合并并清洗」自动识别主辅关系</div>`;
            this._showAuxDetectBadge(card, detectHtml);

            this._updateSubmitButton(card);

        } catch (e) {
            console.error('[BalanceClean] 辅助智能模式上传失败:', e);
            this._auxUploadState = 'idle';
            if (badge) {
                badge.textContent = '上传失败';
                badge.className = 'bc-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium bg-red-500/20 text-red-300 border border-red-500/30 oc-badge-red';
            }
            window.ChatMessages?.addMessage?.(`⚠️ 上传失败: ${e.message}`, 'assistant');
        }
    },

    async _onDrop(event, dropZone) {
        event.preventDefault();
        dropZone.classList.remove('border-emerald-400/60', 'bg-emerald-500/5');
        const files = window.DropZoneHelper
            ? await window.DropZoneHelper.extractFiles(event.dataTransfer)
            : Array.from(event.dataTransfer?.files || []);
        console.log('[BalanceClean] 拖拽文件:', files.length);
        this._addFiles(files, dropZone);
    },

    _onFileSelect(event, dropZone) {
        const files = Array.from(event.target.files || []);
        console.log('[BalanceClean] 选择文件:', files.length);
        this._addFiles(files, dropZone);
        event.target.value = ''; // 允许重复选择同一文件
    },

    _addFiles(files, dropZone) {
        const card = dropZone.closest('.bc-upload-card');
        if (!card) return;

        // Excel 直接清洗；ZIP 由后端解压后快速定位余额表；其他跳过
        const ALLOWED = ['.xls', '.xlsx', '.xlsm', '.et', '.csv', '.zip', '.rar', '.7z'];
        const valid = files.filter(f => {
            const ext = '.' + f.name.split('.').pop().toLowerCase();
            return ALLOWED.includes(ext);
        });

        if (valid.length < files.length) {
            const skipped = files.length - valid.length;
            window.ChatMessages?.addMessage?.(`⚠️ 已跳过 ${skipped} 个不支持的文件（支持 Excel / ZIP）`, 'assistant');
        }

        // 追加（去重按文件名+大小）
        for (const f of valid) {
            const exists = this._pendingFiles.some(p => p.name === f.name && p.size === f.size);
            if (!exists) this._pendingFiles.push(f);
        }

        this._renderFileList(card);

        // 选中后立即上传（仅在未上传/已完成状态触发，上传中不重复触发）
        if (valid.length > 0 && this._uploadState !== 'uploading') {
            // 如果之前已上传完成，重置状态以支持追加文件重新上传
            if (this._uploadState === 'uploaded') {
                this._uploadedFilePaths = [];
                this._rawDirPath = '';
                this._rawFileCount = 0;
                this._uploadState = 'idle';
                console.log('[BalanceClean] 追加文件，重置上传状态');
            }
            this._doUpload(card);
        }
    },

    _renderFileList(card) {
        const listEl = card.querySelector('.bc-file-list');
        if (!listEl) return;

        if (this._pendingFiles.length === 0) {
            listEl.classList.add('hidden');
            listEl.innerHTML = '';
            return;
        }

        listEl.classList.remove('hidden');
        const canRemove = this._uploadState === 'idle' || this._uploadState === 'uploaded';
        listEl.innerHTML = this._pendingFiles.map((f, i) => {
            const sizeMB = (f.size / 1048576).toFixed(1);
            const ext = f.name.split('.').pop().toLowerCase();
            const isZip = ['zip', 'rar', '7z'].includes(ext);
            const icon = isZip ? '📦' : '📄';
            const hint = isZip ? '<span class="text-xs text-emerald-500/70 ml-1">自动提取余额表</span>' : '';
            const removeBtn = canRemove
                ? `<button class="text-gray-600 hover:text-red-400 transition-colors text-xs" onclick="BalanceCleanModule._removeFile(${i}, this)">&times;</button>`
                : '';
            return `
            <div class="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white/5 text-sm">
                <span class="text-emerald-400">${icon}</span>
                <span class="flex-1 text-gray-300 truncate">${this._esc(f.name)}${hint}</span>
                <span class="text-xs text-gray-600">${sizeMB}MB</span>
                ${removeBtn}
            </div>`;
        }).join('');
    },

    _removeFile(index, el) {
        if (this._uploadState !== 'idle') return;
        this._pendingFiles.splice(index, 1);
        const card = el.closest('.bc-upload-card');
        if (card) {
            this._renderFileList(card);
        }
        console.log('[BalanceClean] 移除文件, 剩余:', this._pendingFiles.length);
    },

    // ──────────────────────────────────────────────────────────
    // ③ 上传流程（选中文件后立即触发）
    // ──────────────────────────────────────────────────────────

    async _doUpload(card) {
        if (this._pendingFiles.length === 0) return;
        this._uploadState = 'uploading';
        console.log('[BalanceClean] 开始上传, 文件数:', this._pendingFiles.length);

        const badge = card.querySelector('.bc-status-badge');
        const btn = card.querySelector('.bc-submit-btn');
        const dropZone = card.querySelector('.bc-drop-zone');

        // 更新 UI
        if (badge) {
            badge.textContent = '上传中';
            badge.className = 'bc-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium bg-sky-500/20 text-sky-300 border border-sky-500/30 oc-badge-sky';
        }
        if (btn) {
            btn.disabled = true;
            btn.innerHTML = '<span>⏳</span><span>上传中...</span>';
            btn.style.opacity = '0.6';
        }
        if (dropZone) {
            dropZone.style.pointerEvents = 'none';
            dropZone.style.opacity = '0.5';
        }

        // 显示上传进度条
        const uploadProgress = this._showUploadProgress(card);

        const backendUrl = window.ChatInput?.backendUrl || '';

        try {
            // 🛡️ 前置文件大小检查（OSS 和 FormData 两条路径统一拦截）
            if (window.OSSUpload?.checkFileSizeLimit) {
                await window.OSSUpload.checkFileSizeLimit(this._pendingFiles);
            }

            // 🆕 OSS 直传：公网或大文件时绕过 CF Tunnel
            let uploadData;
            const ossEnabled = window.OSSUpload && await window.OSSUpload.isEnabled();
            const useOSS = ossEnabled && this._pendingFiles.some(f => window.OSSUpload.shouldUseOSS(f));

            if (useOSS) {
                uploadData = await window.OSSUpload.uploadToModule(
                    this._pendingFiles,
                    '/api/balance-clean/upload-oss',
                    (pct, text) => uploadProgress.update?.(pct, text),
                );
            } else {
                const formData = new FormData();
                for (const f of this._pendingFiles) {
                    formData.append('files', f);
                }

                const uploadResp = await window.utils.fetchWithAuth(`${backendUrl}/api/balance-clean/upload`, {
                    method: 'POST',
                    body: formData,
                });

                if (!uploadResp.ok) {
                    const errBody = await uploadResp.json().catch(() => ({}));
                    if (uploadResp.status === 413) {
                        const sizeErr = new Error(errBody.detail || '文件过大，请升级套餐');
                        sizeErr.isUploadSizeLimit = true;
                        throw sizeErr;
                    }
                    throw new Error(errBody.detail || window.utils.friendlyHttpError(uploadResp.status, '上传'));
                }
                uploadData = await uploadResp.json();
            }
            console.log('[BalanceClean] 上传完成:', uploadData);

            if (!uploadData.balance_files || uploadData.balance_files.length === 0) {
                throw new Error('服务器未找到科目余额表文件');
            }

            this._uploadedFilePaths = uploadData.balance_files.map(f => f.path).filter(Boolean);
            if (this._uploadedFilePaths.length === 0) throw new Error('无有效文件路径');

            // 保存原始目录信息（下载原始包用）
            this._rawDirPath = uploadData.raw_dir_path || '';
            this._rawFileCount = uploadData.balance_files.length;
            this._rawPeriod = ''; // 清洗完成后实际写入

            // 上传成功
            this._uploadState = 'uploaded';
            uploadProgress.stop(true);

            // 若来自ZIP，显示提取摘要
            if (uploadData.zip_extracted) {
                const found = uploadData.balance_files.length;
                const skipped = uploadData.skipped_count || 0;
                const zipList = (uploadData.zip_names || []).join('、') || 'ZIP';
                window.ChatMessages?.addMessage?.(
                    `📦 已从 ${zipList} 中提取 ${found} 个科目余额表（跳过 ${skipped} 个其他文件），请点击「开始清洗」继续。`,
                    'assistant'
                );
            }

            if (badge) {
                badge.textContent = '待清洗';
                badge.className = 'bc-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 oc-badge-emerald';
            }
            if (btn) {
                btn.disabled = false;
                btn.innerHTML = `<span>🚀</span><span>开始清洗（${uploadData.balance_files.length} 个文件）</span>`;
                btn.style.opacity = '1';
            }
            // 保持拖拽区可交互，允许追加更多文件
            if (dropZone) {
                dropZone.style.pointerEvents = '';
                dropZone.style.opacity = '';
            }

            // 持久化任务卡数据
            const uploadedFileNames = uploadData.balance_files.map(f => f.name);
            window.ChatMessages?.addMessage?.('清洗任务已提交', 'system', {
                type: 'balance_clean_task',
                fileNames: uploadedFileNames,
            });

        } catch (e) {
            console.error('[BalanceClean] 上传失败:', e);
            this._uploadState = 'idle';
            uploadProgress.stop(false);

            if (badge) {
                badge.textContent = '上传失败';
                badge.className = 'bc-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium bg-red-500/20 text-red-300 border border-red-500/30 oc-badge-red';
            }
            if (btn) {
                btn.disabled = false;
                btn.innerHTML = '<span>🚀</span><span>重新上传</span>';
                btn.style.opacity = '1';
                btn.onclick = () => this._doUpload(card);
            }
            if (dropZone) {
                dropZone.style.pointerEvents = '';
                dropZone.style.opacity = '';
            }

            // 🛡️ 文件大小超限 → 友好提示（含升级链接）
            if (e.isUploadSizeLimit) {
                if (window.OSSUpload?.showSizeLimitMessage) {
                    window.OSSUpload.showSizeLimitMessage(e.message);
                } else {
                    window.ChatMessages?.addMessage?.(`⚠️ ${e.message}`, 'assistant');
                }
            } else {
                window.ChatMessages?.addMessage?.(`⚠️ 上传失败: ${e.message}`, 'assistant');
            }
        }
    },

    _showUploadProgress(card) {
        const area = card.querySelector('.bc-submit-area');
        if (!area) return { stop: () => { } };

        const existing = area.querySelector('.bc-upload-progress');
        if (existing) existing.remove();

        const div = document.createElement('div');
        div.className = 'bc-upload-progress mb-2 w-full space-y-1.5 py-0.5';
        div.innerHTML = `
            <div class="flex items-center justify-between text-xs mb-1">
                <span class="bc-up-step text-gray-300">📤 正在上传文件...</span>
                <span class="bc-up-right font-mono tabular-nums text-sky-400">0%&nbsp;&nbsp;0.0s</span>
            </div>
            <div class="w-full rounded-full h-2 overflow-hidden" style="background:rgba(255,255,255,0.1)">
                <div class="bc-up-bar h-full rounded-full"
                     style="width:0%;background:linear-gradient(90deg,#0ea5e9,#38bdf8);transition:width 0.35s ease"></div>
            </div>`;
        area.insertBefore(div, area.firstChild);

        const bar = div.querySelector('.bc-up-bar');
        const right = div.querySelector('.bc-up-right');
        const step = div.querySelector('.bc-up-step');

        let pct = 0;
        const startTs = Date.now();
        const timer = setInterval(() => {
            const elapsed = ((Date.now() - startTs) / 1000).toFixed(1);
            // 非线性：越接近88%越慢
            const inc = pct < 50 ? 2.5 : pct < 75 ? 1.0 : 0.3;
            pct = Math.min(pct + inc + Math.random() * 0.4, 88);
            if (bar) bar.style.width = pct.toFixed(1) + '%';
            if (right) right.textContent = Math.round(pct) + '%\u00a0\u00a0' + elapsed + 's';
        }, 200);

        return {
            stop(success = true) {
                clearInterval(timer);
                const elapsed = ((Date.now() - startTs) / 1000).toFixed(1);
                if (bar) {
                    bar.style.width = '100%';
                    bar.style.background = success
                        ? 'linear-gradient(90deg,#10b981,#14b8a6)'
                        : 'linear-gradient(90deg,#ef4444,#f97316)';
                }
                if (right) right.textContent = '100%\u00a0\u00a0' + elapsed + 's';
                if (step) step.textContent = success ? '✅ 上传完成！' : '❌ 上传失败';
                // 600ms 后淡出移除
                setTimeout(() => { div.remove(); }, 600);
            },
        };
    },

    _hideUploadProgress(card) {
        // 兼容旧调用（运行时不再使用，保留清除 DOM）
        const prog = card?.querySelector('.bc-upload-progress');
        if (prog) prog.remove();
    },

    // ──────────────────────────────────────────────────────────
    // ④ 清洗流程（点击"开始清洗"后触发）
    // ──────────────────────────────────────────────────────────

    async submit(btn) {
        const card = btn.closest('.bc-upload-card');
        if (!card) return;

        // 辅助合并模式 → 走专用流程
        if (this._activeTab === 'auxiliary') {
            return this._submitAuxiliary(btn, card);
        }

        // 分段账套模式 → 走专用流程
        if (this._activeTab === 'segmented') {
            return this._submitSegmented(btn, card);
        }

        // SAP 模式 → 走专用流程
        if (this._activeTab === 'sap') {
            return this._submitSap(btn, card);
        }

        // 标准模式 — 如果还没上传完成，重试上传
        if (this._uploadState === 'idle' && this._pendingFiles.length > 0) {
            return this._doUpload(card);
        }
        if (this._uploadState !== 'uploaded' || this._uploadedFilePaths.length === 0) return;

        console.log('[BalanceClean] 开始清洗, 文件数:', this._uploadedFilePaths.length);
        this._uploadState = 'cleaning';

        btn.disabled = true;
        btn.innerHTML = '<span>⏳</span><span>清洗中...</span>';
        btn.style.opacity = '0.6';

        const badge = card.querySelector('.bc-status-badge');
        if (badge) {
            badge.textContent = '清洗中';
            badge.className = 'bc-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium bg-sky-500/20 text-sky-300 border border-sky-500/30 oc-badge-sky';
        }

        const backendUrl = window.ChatInput?.backendUrl || '';

        try {
            const _estSecs = 10;
            const progress = this._startProgress(card, _estSecs);

            const cleanResp = await window.utils.fetchWithAuth(`${backendUrl}/api/balance-clean/execute`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ file_paths: this._uploadedFilePaths }),
            });

            if (cleanResp.status === 429) {
                progress.stop(false);
                const quota = await cleanResp.json();
                window.ChatMessages?.addMessage?.(`⚠️ ${quota.message || '清洗配额不足，请明天再试'}`, 'assistant');
                this._uploadState = 'uploaded';
                btn.disabled = false;
                btn.innerHTML = '<span>🚀</span><span>开始清洗</span>';
                btn.style.opacity = '1';
                return;
            }

            if (!cleanResp.ok) throw new Error(window.utils.friendlyHttpError(cleanResp.status, '清洗'));

            const result = await cleanResp.json();
            console.log('[BalanceClean] 清洗结果:', result);

            progress.stop(result.success);

            if (result.success) {
                // 更新卡片状态
                if (badge) {
                    badge.textContent = '已完成';
                    badge.className = 'bc-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium bg-green-500/20 text-green-300 border border-green-500/30 oc-badge-green';
                }
                this._showResultCard(result);

                // ⭐ 持久化结果 metadata（供历史恢复重建下载卡片）
                window.ChatMessages?.addMessage?.('清洗完成', 'system', {
                    type: 'balance_clean_result',
                    scenario: result.scenario,
                    scenario_label: result.scenario_label,
                    total_rows: result.total_rows,
                    processing_time: result.processing_time,
                    output_files: result.output_files || {},
                    file_details: result.file_details || [],
                    warnings: result.warnings || [],
                });
                // ⭐ 共享方法：绑定 task_id + pipelineType + autoSave
                if (!this._isDemoMode) HistoryCardRegistry.bindAndSave(result, 'balance_clean');
                this._isDemoMode = false;
            } else {
                if (badge) {
                    badge.textContent = '失败';
                    badge.className = 'bc-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium bg-red-500/20 text-red-300 border border-red-500/30 oc-badge-red';
                }
                window.ChatMessages?.addMessage?.(`⚠️ 清洗失败: ${result.error || '未知错误'}`, 'assistant');
                this._uploadState = 'uploaded';
                btn.disabled = false;
                btn.innerHTML = '<span>🚀</span><span>重新清洗</span>';
                btn.style.opacity = '1';
            }

        } catch (e) {
            console.error('[BalanceClean] 清洗失败:', e);
            window.ChatMessages?.addMessage?.(`⚠️ 操作失败: ${e.message}`, 'assistant');
            if (badge) {
                badge.textContent = '失败';
                badge.className = 'bc-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium bg-red-500/20 text-red-300 border border-red-500/30 oc-badge-red';
            }
            this._uploadState = 'uploaded';
            btn.disabled = false;
            btn.innerHTML = '<span>🚀</span><span>重新清洗</span>';
            btn.style.opacity = '1';
        } finally {
            this._pendingFiles = [];
            this._uploadedFilePaths = [];
            this._uploadState = 'idle';
        }
    },

    // ──────────────────────────────────────────────────────────
    // ④-B 辅助合并模式提交
    // ──────────────────────────────────────────────────────────

    async _submitAuxiliary(btn, card) {
        if (this._auxUploadState !== 'uploaded') return;
        if (!this._auxSmartUploadedPaths || this._auxSmartUploadedPaths.length === 0) return;

        console.log('[BalanceClean] 辅助智能合并提交:', this._auxSmartUploadedPaths);
        this._auxUploadState = 'cleaning';

        btn.disabled = true;
        btn.innerHTML = '<span>⏳</span><span>识别并合并中...</span>';
        btn.style.opacity = '0.6';

        const badge = card.querySelector('.bc-status-badge');
        if (badge) {
            badge.textContent = '识别中';
            badge.className = 'bc-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium bg-sky-500/20 text-sky-300 border border-sky-500/30 oc-badge-sky';
        }

        const backendUrl = window.ChatInput?.backendUrl || '';

        try {
            const progress = this._startProgress(card, 15);

            const resp = await window.utils.fetchWithAuth(`${backendUrl}/api/balance-clean/merge-auxiliary`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    file_paths: this._auxSmartUploadedPaths,
                    mode: 'auto',
                }),
            });

            if (resp.status === 429) {
                progress.stop(false);
                const quota = await resp.json();
                window.ChatMessages?.addMessage?.(`⚠️ ${quota.message || '配额不足'}`, 'assistant');
                this._auxUploadState = 'uploaded';
                btn.disabled = false;
                btn.innerHTML = '<span>🔄</span><span>合并并清洗</span>';
                btn.style.opacity = '1';
                return;
            }

            if (!resp.ok) throw new Error(window.utils.friendlyHttpError(resp.status, '合并清洗'));

            const result = await resp.json();
            console.log('[BalanceClean] 辅助智能合并结果:', result);
            progress.stop(result.success);

            if (result.success) {
                if (badge) {
                    badge.textContent = '已完成';
                    badge.className = 'bc-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium bg-green-500/20 text-green-300 border border-green-500/30 oc-badge-green';
                }
                // 显示识别结果徽章
                const warnings = result.warnings || [];
                const detectInfo = warnings.find(w => w.includes('主表') || w.includes('识别'));
                if (detectInfo) {
                    this._showAuxDetectBadge(card,
                        `<div class="text-emerald-400">✅ ${this._esc(detectInfo)}</div>`);
                }
                this._showResultCard(result);
                window.ChatMessages?.addMessage?.('辅助合并清洗完成', 'system', {
                    type: 'balance_clean_result',
                    scenario: result.scenario,
                    scenario_label: result.scenario_label,
                    total_rows: result.total_rows,
                    processing_time: result.processing_time,
                    output_files: result.output_files || {},
                    file_details: result.file_details || [],
                    warnings: result.warnings || [],
                });
                if (!this._isDemoMode) HistoryCardRegistry.bindAndSave(result, 'balance_clean');
                this._isDemoMode = false;
            } else {
                if (badge) {
                    badge.textContent = '失败';
                    badge.className = 'bc-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium bg-red-500/20 text-red-300 border border-red-500/30 oc-badge-red';
                }
                window.ChatMessages?.addMessage?.(`⚠️ 合并清洗失败: ${result.error || '未知错误'}`, 'assistant');
                this._auxUploadState = 'uploaded';
                btn.disabled = false;
                btn.innerHTML = '<span>🔄</span><span>重新合并</span>';
                btn.style.opacity = '1';
            }
        } catch (e) {
            console.error('[BalanceClean] 辅助合并失败:', e);
            window.ChatMessages?.addMessage?.(`⚠️ 操作失败: ${e.message}`, 'assistant');
            if (badge) {
                badge.textContent = '失败';
                badge.className = 'bc-status-badge px-2.5 py-0.5 rounded-full text-xs font-medium bg-red-500/20 text-red-300 border border-red-500/30 oc-badge-red';
            }
            this._auxUploadState = 'uploaded';
            btn.disabled = false;
            btn.innerHTML = '<span>🔄</span><span>重新合并</span>';
            btn.style.opacity = '1';
        }
    },

    // ──────────────────────────────────────────────────────────
    // ⑤ 进度条
    // ──────────────────────────────────────────────────────────

    _startProgress(card, estSecs = 10) {
        const area = card.querySelector('.bc-submit-area');
        if (!area) return { stop: () => { } };

        const steps = [
            '📄 检测文件类型...',
            '🔍 识别清洗场景...',
            '🧹 清洗数据列...',
            '📊 输出标准格式...',
        ];

        area.innerHTML = `
        <div class="bc-progress w-full space-y-2 py-0.5">
            <div class="flex items-center justify-between text-xs mb-1">
                <span class="bc-progress-step text-gray-400">${steps[0]}</span>
                <span class="bc-progress-pct text-emerald-400 font-mono tabular-nums">0%&nbsp;&nbsp;0.0s</span>
            </div>
            <div class="w-full rounded-full h-2 overflow-hidden" style="background:rgba(255,255,255,0.1)">
                <div class="bc-progress-bar h-full rounded-full"
                     style="width:0%;background:linear-gradient(90deg,#10b981,#14b8a6);transition:width 0.4s ease"></div>
            </div>
            <div class="bc-progress-hint text-xs text-gray-500 text-center tracking-wide">⏱ 清洗约需 ${estSecs} 秒，请稍候</div>
        </div>`;

        const bar = area.querySelector('.bc-progress-bar');
        const pctEl = area.querySelector('.bc-progress-pct');
        const stepEl = area.querySelector('.bc-progress-step');
        const hintEl = area.querySelector('.bc-progress-hint');

        let val = 0, stepIdx = 0;
        const TARGET = 88, TICK = 200, INC = (TARGET / 12000) * TICK;
        const startTs = Date.now();

        const timer = setInterval(() => {
            val = Math.min(val + INC + Math.random() * 0.3, TARGET);
            const elapsed = ((Date.now() - startTs) / 1000).toFixed(1);
            if (bar) bar.style.width = val.toFixed(1) + '%';
            if (pctEl) pctEl.textContent = Math.round(val) + '%\u00a0\u00a0' + elapsed + 's';
            // 超过预估时间后更新提示
            if (hintEl && parseFloat(elapsed) > estSecs) {
                hintEl.textContent = '⏳ 文件较大，仍在处理中...';
            }
            const idx = Math.min(Math.floor((val / TARGET) * steps.length), steps.length - 1);
            if (idx !== stepIdx) { stepIdx = idx; if (stepEl) stepEl.textContent = steps[idx]; }
        }, TICK);

        return {
            stop(success = true) {
                clearInterval(timer);
                const elapsed = ((Date.now() - startTs) / 1000).toFixed(1);
                if (bar) { bar.style.width = '100%'; bar.style.transition = 'width 0.3s ease'; }
                if (pctEl) pctEl.textContent = '100%\u00a0\u00a0' + elapsed + 's';
                if (stepEl) stepEl.textContent = success ? '✅ 清洗完成！' : '❌ 清洗失败';
                if (hintEl) hintEl.textContent = success ? '' : '❌ 处理失败，请重试';
                if (!success && bar) bar.style.background = 'linear-gradient(90deg,#ef4444,#f97316)';
            },
        };
    },

    // ──────────────────────────────────────────────────────────
    // ⑥ 结果卡片
    // ──────────────────────────────────────────────────────────

    _showResultCard(result) {
        console.log('[BalanceClean] 显示结果卡片, 场景:', result.scenario_label);

        const backendUrl = window.ChatInput?.backendUrl || '';
        const token = window.utils?.getToken?.();
        const authSuffix = token ? `&token=${token}` : '';

        // 构建输出文件卡片
        const _FILE_LABELS = {
            'cleaned': '📄 科目余额表（已清洗）',
            'segmented_merged': '🔗 合并科目余额表（分段账套）',
            'sheet_segmented_cleaned': '🗂️ 合并科目余额表（按科目分段）',
            'merged_cleaned': '📄 科目余额表（含辅助核算）',
            'merged_raw': '📋 辅助核算合并原始文件',
            // 多公司聚合 — 三版合一工作簿
            'aggregated_combined': '📊 合并科目余额表（叶子汇总版·叶子科目版·全科目版·OC标准编码版 共4个Sheet）',
            // 旧版 key（历史会话兼容）
            'aggregated': '📊 合并科目余额表（全科目版）',
            'aggregated_leaf': '🌿 合并科目余额表（叶子科目版）',
            'aggregated_leaf_by_code': '📈 合并科目余额表（叶子汇总版）',
        };
        // 使用 inline style 颜色，避免 Tailwind purge 动态拼接类名
        const _FILE_COLORS = {
            'cleaned': { icon: '#10b981', btn: '#059669' },
            'segmented_merged': { icon: '#8b5cf6', btn: '#7c3aed' },
            'sheet_segmented_cleaned': { icon: '#8b5cf6', btn: '#7c3aed' },
            'merged_cleaned': { icon: '#10b981', btn: '#059669' },
            'merged_raw': { icon: '#f59e0b', btn: '#d97706' },
            'aggregated_combined': { icon: '#6366f1', btn: '#4f46e5' },
            'aggregated': { icon: '#10b981', btn: '#059669' },
            'aggregated_leaf': { icon: '#14b8a6', btn: '#0d9488' },
            'aggregated_leaf_by_code': { icon: '#6366f1', btn: '#4f46e5' },
        };

        const outputEntries = Object.entries(result.output_files || {});
        let fileCardsHtml = '';
        const downloadUrls = [];
        const filePaths = [];

        // ⭐ 2026-06-01: 多主体拆分场景，从 file_details 取每家主体的实体名
        // 后端将 output_files key 设为 'split_01' / 'split_02' / ...，
        // file_details 中对应项含 output_key + entity_name + rows_cleaned。
        const _splitDetailByKey = {};
        (result.file_details || []).forEach(d => {
            if (d && d.output_key && d.output_key.startsWith('split_')) {
                _splitDetailByKey[d.output_key] = d;
            }
        });

        // 如果是多家合并场景，提取期间信息（从输出文件名中拮）
        const firstOutput = Object.values(result.output_files || {})[0] || '';
        const periodMatch = firstOutput.match(/_(\d{6})\./);
        const period = periodMatch ? periodMatch[1] : '';
        if (period && this._rawPeriod === '') this._rawPeriod = period;

        for (const [key, filePath] of outputEntries) {
            let label = _FILE_LABELS[key] || key;
            // ⭐ 多主体拆分: split_NN → 「📄 科目余额表（已清洗）— <主体>」
            if (key.startsWith('split_')) {
                const detail = _splitDetailByKey[key];
                let ent = detail && detail.entity_name ? detail.entity_name : '';
                if (!ent) {
                    // 兜底：从文件名解析 (NN_<entity>__cleaned.xlsx 或 NN_<entity>__input.xlsx)
                    const fn = (filePath || '').split(/[/\\]/).pop() || '';
                    const m = fn.match(/^\d+_(.+?)__(cleaned|input)/);
                    ent = m ? m[1] : '主体';
                }
                label = `📄 科目余额表（已清洗）— ${ent}`;
            }
            const filename = filePath.split(/[/\\]/).pop();
            const downloadUrl = `${backendUrl}/api/balance-clean/download?path=${encodeURIComponent(filePath)}${authSuffix}`;
            downloadUrls.push(downloadUrl);
            filePaths.push(filePath);
            let colors = _FILE_COLORS[key] || { icon: '#10b981', btn: '#059669' };
            if (key.startsWith('split_')) {
                colors = { icon: '#10b981', btn: '#059669' };
            }
            fileCardsHtml += ChatUI.downloadFileCard({
                label, filename: this._esc(filename), url: downloadUrl,
                iconColor: colors.icon, btnColor: colors.btn
            });
        }

        if (!fileCardsHtml) {
            fileCardsHtml = '<p class="text-sm text-gray-500 text-center py-2">无输出文件</p>';
        }

        // 警告信息
        const warningsHtml = (result.warnings || []).length > 0
            ? `<div class="space-y-1 mt-3">${result.warnings.map(w =>
                `<p class="text-xs text-amber-400/80">⚠️ ${this._esc(w)}</p>`
            ).join('')}</div>`
            : '';

        // 处理耗时
        const elapsed = result.processing_time || 0;
        const mins = Math.floor(elapsed / 60);
        const secs = Math.round(elapsed % 60).toString().padStart(2, '0');
        const timeStr = mins > 0 ? `${mins}:${secs}` : `${elapsed}s`;

        // 批量下载 key
        const dlKey = 'bc_' + Date.now();
        BalanceCleanModule._pendingDownloadPaths[dlKey] = filePaths;

        // 下载有效期
        const expiryDate = (() => {
            const d = new Date();
            d.setDate(d.getDate() + 30);
            return d.toLocaleDateString('zh-CN', { year: 'numeric', month: 'long', day: 'numeric' });
        })();

        const html = `
        <div class="flex-1 max-w-4xl bg-gradient-to-b from-gray-800/50 to-gray-900/50 rounded-2xl rounded-tl-sm p-6 border border-white/10">
            <!-- 成功图标 -->
            <div class="text-center mb-5">
                <div class="w-16 h-16 mx-auto bg-emerald-500 rounded-full flex items-center justify-center mb-4 shadow-lg shadow-emerald-500/30">
                    <svg class="w-8 h-8 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="3" d="M5 13l4 4L19 7"></path>
                    </svg>
                </div>
                <h3 class="text-xl font-bold mb-2">🎉 清洗完成！</h3>
                <p class="text-sm text-gray-400 flex items-center justify-center gap-2">
                    <span class="inline-block w-2 h-2 bg-emerald-500 rounded-full"></span>
                    ${result.scenario_label || result.scenario} · ${(result.total_rows || 0).toLocaleString()} 行 · 耗时 ${timeStr}
                </p>
            </div>

            <!-- 下载卡片 -->
            <div class="flex flex-col gap-3 mb-4">
                ${this._rawDirPath && result.scenario === 'multi_merge' ? `
                <button onclick="BalanceCleanModule._downloadRawZip()"
                   class="group flex items-center gap-4 p-4 bg-zinc-800/80 hover:bg-zinc-700/80 rounded-xl border border-amber-500/30 transition-all" style="background:none;cursor:pointer;text-align:left;width:100%;">
                    <div class="w-12 h-12 flex-shrink-0 bg-amber-500 rounded-xl flex items-center justify-center shadow-lg">
                        <svg class="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 8h14M5 8a2 2 0 110-4h14a2 2 0 110 4M5 8l1 12a2 2 0 002 2h8a2 2 0 002-2L19 8M10 12v4M14 12v4"/></svg>
                    </div>
                    <div class="flex-1 min-w-0">
                        <p class="font-bold text-sm text-white mb-1">📦 原始科目余额表合集</p>
                        <p class="text-xs text-gray-400">《原始科目余额表合集》${this._rawFileCount}家(${this._rawPeriod || period}).zip</p>
                    </div>
                    <div class="flex-shrink-0 w-10 h-10 flex items-center justify-center bg-amber-500 hover:bg-amber-600 rounded-lg transition-all">
                        <svg class="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"></path></svg>
                    </div>
                </button>` : ''}
                ${fileCardsHtml}
            </div>
            ${warningsHtml}

            <!-- 底部按钮 -->
            <div class="grid grid-cols-2 gap-3 mt-5 max-w-lg mx-auto">
                <button onclick="BalanceCleanModule._downloadAll('${dlKey}')"
                   class="flex items-center justify-center gap-2 px-4 py-3 bg-emerald-600 hover:bg-emerald-500 rounded-xl text-sm font-medium text-white transition-all shadow-lg shadow-emerald-600/20" style="border:none;cursor:pointer">
                    <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"></path></svg>
                    📦 下载全部
                </button>
                <button onclick="ChatInput.resetChat()" class="flex items-center justify-center px-4 py-3 bg-white/5 hover:bg-white/10 rounded-xl border border-white/10 text-sm text-gray-400 transition-all">
                    + 处理新文件
                </button>
            </div>

            <!-- 下载有效期 -->
            <div class="text-xs text-gray-500 text-center mt-4 flex items-center justify-center gap-1.5">
                <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" stroke-width="1.5"><path stroke-linecap="round" stroke-linejoin="round" d="M12 6v6h4.5m4.5 0a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                下载有效期至 ${expiryDate}
            </div>
        </div>`;

        window.ChatMessages?.addBotCard?.(html);
        console.log('[BalanceClean] 结果卡片已渲染');
    },

    // ──────────────────────────────────────────────────────────
    // ⑦ 历史恢复 — 只读卡片
    // ──────────────────────────────────────────────────────────

    /**
     * 恢复只读上传卡片（历史记录回放时由 chat-sidebar 调用）
     * @param {Object} meta - balance_clean_task metadata
     */
    _showUploadCardReadOnly(meta) {
        const names = meta.fileNames || [];
        console.log('[BalanceClean] 恢复只读上传卡:', names.length);

        const COLLAPSE_THRESHOLD = 3;
        const collapsed = names.length > COLLAPSE_THRESHOLD;
        const cardId = 'bc-ro-' + Date.now();

        const filesHtml = names.map((name, i) => {
            const hidden = collapsed && i >= COLLAPSE_THRESHOLD ? ' hidden' : '';
            return `
            <div class="bc-ro-file flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white/5 text-sm${hidden}">
                <span class="text-emerald-400">📄</span>
                <span class="flex-1 text-gray-300 truncate">${this._esc(name)}</span>
            </div>`;
        }).join('');

        const toggleHtml = collapsed ? `
            <button class="bc-ro-toggle w-full text-xs text-gray-500 hover:text-emerald-400 transition-colors py-1"
                    onclick="BalanceCleanModule._toggleReadOnlyFiles('${cardId}')">
                展开全部 ${names.length} 个文件 ▼
            </button>` : '';

        const html = `
        <div id="${cardId}" class="bc-upload-card space-y-3 p-5 rounded-2xl border border-white/20 bg-gradient-to-br from-white/10 to-white/5 oc-upload-card" style="width:520px;max-width:min(520px,90vw)">
            <div class="flex items-center justify-between pb-3 border-b border-white/10">
                <div class="flex items-center gap-2">
                    <span class="text-xl">🧹</span>
                    <span class="font-semibold text-lg">清洗科目余额表</span>
                </div>
                <div class="flex items-center gap-2">
                    <span class="text-xs text-gray-500">${names.length} 个文件</span>
                    <span class="px-2.5 py-0.5 rounded-full text-xs font-medium bg-green-500/20 text-green-300 border border-green-500/30 oc-badge-green">已完成</span>
                </div>
            </div>
            <!-- 说明 -->
            <div class="text-xs text-gray-400 leading-relaxed">
                <p>支持以下场景（自动识别）：</p>
                <ul class="list-disc list-inside space-y-0.5 text-gray-500 mt-1">
                    <li><span class="text-gray-300">单文件</span> — 清洗为标准8列格式</li>
                    <li><span class="text-gray-300">主表+辅助核算表</span> — 自动合并后清洗</li>
                    <li><span class="text-gray-300">多家公司</span> — 合并清洗，输出单一工作簿（叶子汇总版 / 叶子科目版 / 全科目版 / OC标准编码版，共 4 个Sheet）</li>
                </ul>
            </div>
            <div class="space-y-1.5">${filesHtml}</div>
            ${toggleHtml}
        </div>`;

        window.ChatMessages?.addMessageHTML?.(html, 'assistant');
    },

    /** 展开/折叠只读卡的文件列表 */
    _toggleReadOnlyFiles(cardId) {
        const card = document.getElementById(cardId);
        if (!card) return;
        const files = card.querySelectorAll('.bc-ro-file.hidden');
        const btn = card.querySelector('.bc-ro-toggle');
        if (files.length > 0) {
            files.forEach(f => f.classList.remove('hidden'));
            if (btn) btn.innerHTML = '收起 ▲';
        } else {
            const allFiles = card.querySelectorAll('.bc-ro-file');
            allFiles.forEach((f, i) => { if (i >= 3) f.classList.add('hidden'); });
            if (btn) btn.innerHTML = `展开全部 ${allFiles.length} 个文件 ▼`;
        }
    },

    // ──────────────────────────────────────────────────────────
    // ⑧ 工具函数
    // ──────────────────────────────────────────────────────────

    async _downloadRawZip() {
        if (!this._rawDirPath) { console.warn('[BalanceClean] _downloadRawZip: 无原始目录'); return; }

        const backendUrl = window.ChatInput?.backendUrl || '';
        try {
            const resp = await window.utils.fetchWithAuth(`${backendUrl}/api/balance-clean/download-raw-zip`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    raw_dir_path: this._rawDirPath,
                    n_companies: this._rawFileCount,
                    period: this._rawPeriod,
                }),
            });
            if (!resp.ok) throw new Error(window.utils.friendlyHttpError(resp.status));
            const blob = await resp.blob();
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `【原始科目余额表合集】${this._rawFileCount}家(${this._rawPeriod}).zip`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            setTimeout(() => URL.revokeObjectURL(url), 10000);
        } catch (e) {
            console.error('[BalanceClean] 原始包下载失败:', e);
            window.ChatMessages?.addMessage?.(`⚠️ 原始包下载失败: ${e.message}`, 'assistant');
        }
    },

    async _downloadAll(dlKey) {
        const paths = this._pendingDownloadPaths[dlKey] || [];
        if (!paths.length) { console.warn('[BalanceClean] _downloadAll: 无路径'); return; }

        const backendUrl = window.ChatInput?.backendUrl || '';
        try {
            const resp = await window.utils.fetchWithAuth(`${backendUrl}/api/balance-clean/batch-download`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ paths }),
            });
            if (!resp.ok) throw new Error(window.utils.friendlyHttpError(resp.status));
            const blob = await resp.blob();
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = '科目余额表清洗结果.zip';
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            setTimeout(() => URL.revokeObjectURL(url), 10000);
        } catch (e) {
            console.error('[BalanceClean] 批量下载失败:', e);
            window.ChatMessages?.addMessage?.(`⚠️ 下载全部失败: ${e.message}`, 'assistant');
        }
    },

    _esc(s) {
        if (!s) return '';
        const d = document.createElement('div');
        d.textContent = s;
        return d.innerHTML;
    },
};

// 挂载到 window
window.BalanceCleanModule = BalanceCleanModule;

// ⭐ 兼容 ChatInput 代理
if (window.ChatInput) {
    window.ChatInput.showBalanceCleanTaskCard = () => BalanceCleanModule.showTaskCard();
}
// 延迟兼容（ChatInput 可能后加载）
document.addEventListener('DOMContentLoaded', () => {
    if (window.ChatInput && !window.ChatInput.showBalanceCleanTaskCard) {
        window.ChatInput.showBalanceCleanTaskCard = () => BalanceCleanModule.showTaskCard();
    }
});
