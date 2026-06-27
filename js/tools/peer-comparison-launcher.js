/**
 * tools/peer-comparison-launcher.js — 同行业数据对比 launcher
 * 依赖: tools-panel.js (ToolsPanel 对象) 已先加载
 * 挂载: Object.assign(ToolsPanel, { ... })
 */
'use strict';

Object.assign(ToolsPanel, {
    // ══════════════════════════════════════════════════════════════
    // F074_peer_comparison — 同行业数据对比
    // ══════════════════════════════════════════════════════════════
    _pcTasks: {},   // taskId → { pollTimer, t0 }

    _launchPeerComparison() {
        const cardId = 'tool-pc-' + Date.now();
        const cardHtml = `
        <div id="${cardId}" class="space-y-4 p-5 rounded-2xl border border-white/10 bg-slate-800" style="width:600px;max-width:min(600px,92vw)">
            <!-- 标题栏 -->
            <div class="flex items-center justify-between pb-3 border-b border-white/10">
                <div class="flex items-center gap-2.5">
                    <span class="text-xl">📊</span>
                    <div>
                        <span class="font-semibold text-base text-white">同行业数据对比</span>
                        <span class="ml-2 text-[10px] text-gray-300">年报 · 三表 · 多公司横向对标</span>
                    </div>
                </div>
                <span id="${cardId}-badge"
                      class="oc-badge-indigo text-[10px] font-medium px-2.5 py-0.5 rounded-full border">
                    PRO
                </span>
            </div>

            <!-- 功能简介 -->
            <div class="oc-badge-indigo rounded-xl border px-4 py-3 text-xs leading-relaxed">
                <div class="font-semibold mb-1.5">📌 可输出的内容</div>
                <div class="grid grid-cols-2 gap-x-4 gap-y-1">
                    <div>✦ <span class="font-medium">财务数据对比 Excel</span>（含公式）</div>
                    <div>✦ <span class="font-medium">年报财务报表截图</span>（PNG）</div>
                    <div>✦ <span class="font-medium">原始年报 PDF</span>（自巨潮网）</div>
                    <div>✦ <span class="font-medium">13项计算指标</span>（ROE/研发费用率等）</div>
                </div>
            </div>

            <!-- 输入区 -->
            <div class="space-y-3">
                <!-- 公司名输入 -->
                <div>
                    <label class="block text-xs text-gray-100 font-medium mb-1.5">
                        对比公司列表
                        <span class="text-gray-400 font-normal ml-1">（逗号 / 换行 / 空格 分隔均可）</span>
                    </label>
                    <textarea id="${cardId}-companies"
                              rows="3"
                              placeholder="示例：&#10;科大讯飞, 用友网络, 致远互联, 博彦科技&#10;&#10;或留空使用预设7家AI/数字化可比公司"
                              class="w-full bg-white/5 border border-white/15 rounded-xl px-3 py-2.5 text-sm text-gray-200
                                     placeholder-gray-600 focus:outline-none focus:border-indigo-400/60 resize-none"></textarea>
                    <div class="flex items-center gap-2 mt-1.5">
                        <span class="text-[10px] text-gray-500">快速选择：</span>
                        <button onclick="ToolsPanel._pcPreset('${cardId}', 'all')"
                                class="text-[10px] text-indigo-400 hover:text-indigo-200 transition-colors">全部7家</button>
                        <span class="text-gray-700">·</span>
                        <button onclick="ToolsPanel._pcPreset('${cardId}', 'top3')"
                                class="text-[10px] text-indigo-400 hover:text-indigo-200 transition-colors">前3家</button>
                    </div>
                </div>

                <!-- AI 智能发现同行业 -->
                <div class="rounded-xl overflow-hidden" style="border:1px dashed rgba(99,102,241,.35);background:rgba(99,102,241,.04)">
                    <button onclick="ToolsPanel._pcToggleDiscover('${cardId}')"
                            class="w-full flex items-center justify-between px-3.5 py-2.5 text-xs font-medium select-none"
                            style="color:var(--text-secondary)">
                        <span>🔍 AI 智能发现同行业上市公司</span>
                        <span id="${cardId}-discover-chevron" class="text-[10px]">▸</span>
                    </button>
                    <div id="${cardId}-discover-body" class="hidden px-3.5 pb-3.5 space-y-2.5">
                        <div class="text-[10px]" style="color:var(--text-secondary)">
                            输入任意公司名，AI 推荐同行 → 本地A股库验证去幻觉 → 勾选添加
                        </div>
                        <div class="flex gap-2">
                            <input id="${cardId}-discover-input"
                                   type="text"
                                   placeholder="输入公司名（上市/非上市均可）"
                                   class="flex-1 rounded-lg px-3 py-1.5 text-sm focus:outline-none"
                                   style="background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.15);color:var(--text-primary)"
                                   onkeydown="if(event.key==='Enter') ToolsPanel._pcDiscoverPeers('${cardId}')">
                            <button id="${cardId}-discover-btn"
                                    onclick="ToolsPanel._pcDiscoverPeers('${cardId}')"
                                    class="px-3 py-1.5 rounded-lg text-xs font-medium flex-shrink-0 transition-colors flex items-center gap-1"
                                    style="background:rgba(99,102,241,.22);border:1px solid rgba(99,102,241,.45);color:var(--text-primary)">
                                <span id="${cardId}-discover-btn-text">查找同行</span>
                                <span id="${cardId}-discover-elapsed" class="font-mono hidden"></span>
                            </button>
                        </div>
                        <div class="hidden" id="${cardId}-discover-ctx-row">
                            <textarea id="${cardId}-discover-ctx" rows="3"
                                      placeholder="粘贴工商经营范围 / 官网业务介绍 / 主要产品描述（选填，提供越详细，同行推荐越精准）"
                                      class="w-full rounded-lg px-3 py-1.5 text-xs resize-none focus:outline-none"
                                      style="background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.15);color:var(--text-primary)"></textarea>
                        </div>
                        <button onclick="ToolsPanel._pcToggleDiscoverCtx('${cardId}')"
                                class="text-[10px]" style="color:var(--text-secondary)">+ 补充业务描述（跳过网络搜索，精度最高）</button>
                        <div id="${cardId}-discover-result" class="hidden space-y-1.5"></div>
                    </div>
                </div>

                <!-- 年份范围 -->
                <div class="flex items-center gap-3">
                    <div class="flex-1">
                        <label class="block text-xs text-gray-100 font-medium mb-1.5">起始年份</label>
                        <select id="${cardId}-year-start"
                                class="w-full bg-white/5 border border-white/15 rounded-xl px-3 py-2 text-sm text-gray-200
                                       focus:outline-none focus:border-indigo-400/60">
                            ${[2018, 2019, 2020, 2021, 2022, 2023, 2024].map(y =>
            `<option value="${y}" ${y === 2022 ? 'selected' : ''}>${y}年</option>`
        ).join('')}
                        </select>
                    </div>
                    <div class="text-gray-500 pt-5">—</div>
                    <div class="flex-1">
                        <label class="block text-xs text-gray-100 font-medium mb-1.5">截止年份</label>
                        <select id="${cardId}-year-end"
                                class="w-full bg-white/5 border border-white/15 rounded-xl px-3 py-2 text-sm text-gray-200
                                       focus:outline-none focus:border-indigo-400/60">
                            ${[2020, 2021, 2022, 2023, 2024, 2025].map(y =>
            `<option value="${y}" ${y === 2025 ? 'selected' : ''}>${y}年</option>`
        ).join('')}
                        </select>
                    </div>
                </div>

                <!-- 选项 -->
                <div class="flex flex-wrap gap-3">
                    <label class="flex items-center gap-1.5 cursor-pointer select-none">
                        <input type="checkbox" id="${cardId}-use-llm" checked
                               class="accent-indigo-400 w-3.5 h-3.5">
                        <span class="text-xs text-gray-300">LLM提取员工人数</span>
                    </label>
                    <label class="flex items-center gap-1.5 cursor-pointer select-none">
                        <input type="checkbox" id="${cardId}-skip-shot"
                               class="accent-indigo-400 w-3.5 h-3.5">
                        <span class="text-xs text-gray-300">跳过截图（加快速度）</span>
                    </label>
                </div>
            </div>

            <!-- 进度区（任务运行时显示） -->
            <div id="${cardId}-progress" class="hidden space-y-3">
                <div class="flex items-center justify-between">
                    <span class="text-xs text-gray-400 font-medium">执行进度</span>
                    <div class="flex items-center gap-3">
                        <span class="text-[10px] text-gray-500" id="${cardId}-eta"></span>
                        <span id="${cardId}-elapsed" class="text-xs font-mono text-gray-400 tabular-nums">0.0 s</span>
                    </div>
                </div>
                <div class="bg-white/5 rounded-xl p-3 space-y-2.5">
                    ${['下载年报PDF', '获取财务数据', '提取员工人数', '生成报表截图', '生成Excel报告'].map((s, i) => `
                    <div class="flex items-center gap-2.5">
                        <div id="${cardId}-step-dot-${i}" class="w-4 h-4 rounded-full flex-shrink-0 bg-slate-700 border border-slate-500"></div>
                        <span id="${cardId}-step-label-${i}" class="text-xs text-slate-400">${s}</span>
                    </div>`).join('')}
                </div>
                <div class="text-xs text-slate-300 font-semibold text-center">
                    预计耗时 3~8 分钟，请勿关闭页面
                </div>
            </div>

            <!-- 结果区（完成后显示） -->
            <div id="${cardId}-result" class="hidden"></div>

            <!-- 操作按钮 -->
            <button id="${cardId}-btn" onclick="ToolsPanel._submitPeerComparison('${cardId}')"
                class="w-full px-4 py-3 bg-gradient-to-r from-indigo-600 to-purple-600 rounded-xl text-white font-semibold text-sm keep-white
                       hover:opacity-90 transition-all flex items-center justify-center gap-2 shadow-lg shadow-indigo-500/20
                       disabled:opacity-40 disabled:cursor-not-allowed"
                style="border:none;cursor:pointer">
                <span>📊</span><span>开始对比分析</span>
            </button>
        </div>`;

        this._injectCard('📊', '同行业数据对比', cardHtml);
    },

    _pcPreset(cardId, preset) {
        const $ta = document.getElementById(`${cardId}-companies`);
        if (!$ta) return;
        const all = ['科大讯飞', '用友网络', '致远互联', '汉得信息', '金财互联', '博彦科技', '云从科技'];
        $ta.value = (preset === 'all' ? all : all.slice(0, 3)).join(', ');
    },

    async _submitPeerComparison(cardId) {
        const $card = document.getElementById(cardId);
        if (!$card) return;

        const companyText = (document.getElementById(`${cardId}-companies`)?.value || '').trim();
        const yearStart = parseInt(document.getElementById(`${cardId}-year-start`)?.value || '2022', 10);
        const yearEnd = parseInt(document.getElementById(`${cardId}-year-end`)?.value || '2025', 10);
        const useLlm = document.getElementById(`${cardId}-use-llm`)?.checked !== false;
        const skipShot = document.getElementById(`${cardId}-skip-shot`)?.checked === true;

        if (yearEnd < yearStart) {
            this._toast('⚠️ 截止年份不能早于起始年份');
            return;
        }

        // 解析公司名（支持中英文逗号、换行、顿号、空格分隔）
        const companyNames = companyText
            ? companyText.split(/[，,、\n\s]+/).map(s => s.trim()).filter(Boolean)
            : [];

        if (companyNames.length > 10) {
            this._toast(`⚠️ 最多支持10家公司同时对比，当前已输入 ${companyNames.length} 家`);
            return;
        }

        const $btn = document.getElementById(`${cardId}-btn`);
        const $badge = document.getElementById(`${cardId}-badge`);
        const $prog = document.getElementById(`${cardId}-progress`);
        const $result = document.getElementById(`${cardId}-result`);
        const $elapsed = document.getElementById(`${cardId}-elapsed`);
        const $eta = document.getElementById(`${cardId}-eta`);

        $btn.disabled = true;
        $btn.innerHTML = '<svg class="animate-spin w-4 h-4 text-white" fill="none" viewBox="0 0 24 24"><circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"/><path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z"/></svg><span>提交中…</span>';
        $badge.textContent = '处理中';
        $badge.className = 'text-[10px] font-medium px-2.5 py-0.5 rounded-full border border-sky-400/30 bg-sky-400/10 text-sky-500';
        $result.classList.add('hidden');
        $result.innerHTML = '';
        $prog.classList.remove('hidden');

        const t0 = Date.now();
        const TICK_MS = 100;

        const tickTimer = setInterval(() => {
            const ms = Date.now() - t0;
            if ($elapsed) $elapsed.textContent = `${(ms / 1000).toFixed(1)} s`;
        }, TICK_MS);

        try {
            const resp = await fetch(`${this._cfaiBase()}/api/tools/peer_comparison/run`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    prompt: companyText,
                    company_names: companyNames,
                    year_start: yearStart,
                    year_end: yearEnd,
                    skip_screenshot: skipShot,
                    use_llm: useLlm,
                }),
            });
            if (!resp.ok) {
                const errBody = await resp.json().catch(() => ({}));
                // 公司名称未精确匹配：返回候选列表让用户选择
                if (errBody.error_code === 'COMPANY_NOT_FOUND' && errBody.unresolved) {
                    clearInterval(tickTimer);
                    this._showPcCandidates(cardId, errBody.unresolved, $btn, $prog, $badge, $result);
                    return;
                }
                throw new Error(errBody.detail || resp.statusText);
            }
            const { task_id } = await resp.json();
            $btn.innerHTML = '<svg class="animate-spin w-4 h-4 text-white" fill="none" viewBox="0 0 24 24"><circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"/><path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z"/></svg><span>运行中…</span>';

            // 保存任务信息（用于历史恢复）
            this._pcTasks[cardId] = { task_id, t0 };

            // 开始轮询
            this._pcPoll(cardId, task_id, t0, tickTimer, yearStart, yearEnd, companyNames);

        } catch (err) {
            clearInterval(tickTimer);
            $prog.classList.add('hidden');
            $badge.textContent = '失败';
            $badge.className = 'text-[10px] font-medium px-2.5 py-0.5 rounded-full border border-red-400/30 bg-red-400/10 text-red-300';
            $btn.disabled = false;
            $btn.innerHTML = '<span>📊</span><span>重新分析</span>';
            $result.classList.remove('hidden');
            $result.innerHTML = `<div class="rounded-xl bg-red-500/10 border border-red-400/20 px-4 py-3 text-sm text-red-300">❌ 提交失败：${err.message}</div>`;
        }
    },

    _pcUpdateStep(cardId, currentStep, totalSteps, stepName) {
        const STEP_NAMES = ['下载年报PDF', '获取财务数据', '提取员工人数', '生成报表截图', '生成Excel报告'];
        STEP_NAMES.forEach((name, i) => {
            const dot = document.getElementById(`${cardId}-step-dot-${i}`);
            const label = document.getElementById(`${cardId}-step-label-${i}`);
            if (!dot || !label) return;
            if (i < currentStep - 1) {
                // 已完成步骤：实色绿色打勾
                dot.className = 'w-4 h-4 rounded-full flex-shrink-0 bg-emerald-500 border-0';
                dot.innerHTML = '<svg class="w-2.5 h-2.5 text-white m-auto mt-[3px]" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="3" d="M5 13l4 4L19 7"/></svg>';
                label.className = 'text-xs text-emerald-400';
                label.textContent = name;
            } else if (i === currentStep - 1) {
                // 当前步骤：实色天蓝闪烁
                dot.className = 'w-4 h-4 rounded-full flex-shrink-0 animate-pulse bg-sky-500 border-0';
                dot.innerHTML = '';
                label.className = 'text-xs text-sky-300 font-semibold';
                label.textContent = stepName || name;
            } else {
                // 待执行步骤：深灰
                dot.className = 'w-4 h-4 rounded-full flex-shrink-0 bg-slate-700 border border-slate-500';
                dot.innerHTML = '';
                label.className = 'text-xs text-slate-400';
                label.textContent = name;
            }
        });
    },

    _pcMarkAllDone(cardId) {
        for (let i = 0; i < 5; i++) {
            const dot = document.getElementById(`${cardId}-step-dot-${i}`);
            const label = document.getElementById(`${cardId}-step-label-${i}`);
            if (dot) { dot.className = 'w-4 h-4 rounded-full flex-shrink-0 bg-emerald-500 border-0'; dot.innerHTML = '<svg class="w-2.5 h-2.5 text-white m-auto mt-[3px]" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="3" d="M5 13l4 4L19 7"/></svg>'; }
            if (label) label.className = 'text-xs text-emerald-400';
        }
    },

    _pcPoll(cardId, taskId, t0, tickTimer, yearStart, yearEnd, companyNames) {
        const POLL_INTERVAL = 3000;  // 每3s轮询一次
        const MAX_POLL = 300;        // 最多轮询300次（15分钟）

        let pollCount = 0;
        let errorCount = 0;        // 连续错误计数
        const MAX_ERRORS = 5;      // 连续5次非200停止轮询
        const base = this._cfaiBase();
        const $badge = document.getElementById(`${cardId}-badge`);
        const $btn = document.getElementById(`${cardId}-btn`);
        const $prog = document.getElementById(`${cardId}-progress`);
        const $result = document.getElementById(`${cardId}-result`);
        const $elapsed = document.getElementById(`${cardId}-elapsed`);
        const $eta = document.getElementById(`${cardId}-eta`);

        const pollTimer = setInterval(async () => {
            pollCount++;
            if (pollCount > MAX_POLL) {
                clearInterval(pollTimer);
                clearInterval(tickTimer);
                this._pcOnError(cardId, '任务超时（>15分钟），请重试');
                return;
            }

            try {
                const resp = await fetch(`${base}/api/tools/peer_comparison/status/${taskId}`);
                if (!resp.ok) {
                    errorCount++;
                    if (errorCount >= MAX_ERRORS) {
                        clearInterval(pollTimer);
                        clearInterval(tickTimer);
                        this._pcOnError(cardId, `查询任务状态失败（HTTP ${resp.status}），请重新运行`);
                    }
                    return;
                }
                errorCount = 0; // 成功则重置
                const data = await resp.json();

                // 更新步骤显示
                if (data.current_step > 0) {
                    this._pcUpdateStep(cardId, data.current_step, data.total_steps, data.step_name);
                }

                // 预计剩余时间提示
                if (data.current_step > 0 && data.elapsed_ms > 0) {
                    const secPerStep = data.elapsed_ms / data.current_step / 1000;
                    const remaining = Math.round((data.total_steps - data.current_step) * secPerStep);
                    if ($eta && remaining > 0) {
                        $eta.textContent = `预计还需 ~${remaining}s`;
                    }
                }

                if (data.status === 'done') {
                    clearInterval(pollTimer);
                    clearInterval(tickTimer);
                    const elapsed = Date.now() - t0;
                    if ($elapsed) $elapsed.textContent = `${(elapsed / 1000).toFixed(1)} s`;
                    if ($eta) $eta.textContent = '';
                    this._pcMarkAllDone(cardId);
                    this._pcShowResult(cardId, taskId, data.stats || {}, elapsed, yearStart, yearEnd, companyNames);
                    if ($badge) { $badge.textContent = '✅ 完成'; $badge.className = 'oc-badge-emerald text-[10px] font-medium px-2.5 py-0.5 rounded-full border'; }
                    if ($btn) { $btn.disabled = false; $btn.innerHTML = '<span>📊</span><span>重新分析</span>'; }

                    // 保存历史
                    this._savePcHistory(cardId, taskId, data.stats || {}, companyNames, yearStart, yearEnd);

                } else if (data.status === 'error') {
                    clearInterval(pollTimer);
                    clearInterval(tickTimer);
                    this._pcOnError(cardId, data.error || '未知错误');
                }

            } catch (err) {
                // 网络错误不停止轮询，继续重试
                console.warn('[peer_comparison] 轮询失败:', err.message);
            }
        }, POLL_INTERVAL);

        // 存储 pollTimer 以便清理
        if (this._pcTasks[cardId]) {
            this._pcTasks[cardId].pollTimer = pollTimer;
            this._pcTasks[cardId].tickTimer = tickTimer;
        }
    },

    _pcShowResult(cardId, taskId, stats, elapsedMs, yearStart, yearEnd, companyNames) {
        const $prog = document.getElementById(`${cardId}-progress`);
        const $result = document.getElementById(`${cardId}-result`);
        if (!$result) return;

        const base = this._cfaiBase();
        const yearsText = `${yearStart}–${yearEnd}年`;
        const companiesText = companyNames.length ? companyNames.join('、') : '预设公司';
        const elapsedText = elapsedMs < 60000
            ? `${(elapsedMs / 1000).toFixed(1)} 秒`
            : `${(elapsedMs / 60000).toFixed(1)} 分钟`;

        const resultHtml = `
        <div class="space-y-3">
            <div class="rounded-xl border px-4 py-3"
                 style="background-color:var(--pc-result-bg);border-color:var(--pc-result-border)">
                <div class="text-sm font-semibold mb-2" style="color:var(--pc-result-title)">✅ 分析完成（耗时 ${elapsedText}）</div>
                <div class="text-xs space-y-1" style="color:var(--pc-result-desc)">
                    <div>📋 对比公司：<span style="color:var(--pc-result-value);font-weight:500">${companiesText}</span></div>
                    <div>📅 年度范围：<span style="color:var(--pc-result-value);font-weight:500">${yearsText}</span></div>
                    ${stats.fields_valid ? `<div>📊 有效数据字段：<span style="color:var(--pc-result-value);font-weight:500">${stats.fields_valid} 个</span></div>` : ''}
                </div>
            </div>
            <div class="grid grid-cols-2 gap-2.5">
                <a href="${base}/api/tools/peer_comparison/download/${taskId}"
                   download
                   class="bg-gradient-to-r from-emerald-600 to-teal-600 text-white oc-btn-shadow-emerald
                          flex items-center justify-center gap-2 px-4 py-2.5
                          rounded-xl text-sm font-medium hover:opacity-90 transition-opacity"
                   style="text-decoration:none">
                    <span>📥</span><span>下载 Excel 报告</span>
                </a>
                <a href="${base}/api/tools/peer_comparison/screenshots/${taskId}"
                   download
                   class="bg-gradient-to-r from-violet-600 to-purple-600 text-white oc-btn-shadow-violet
                          flex items-center justify-center gap-2 px-4 py-2.5
                          rounded-xl text-sm font-medium hover:opacity-90 transition-opacity"
                   style="text-decoration:none">
                    <span>🖼️</span><span>下载截图 ZIP</span>
                </a>
            </div>
            <a href="${base}/api/tools/peer_comparison/pdfs/${taskId}"
               download
               class="bg-gradient-to-r from-amber-500 to-orange-500 text-white oc-btn-shadow-amber
                      flex items-center justify-center gap-2 px-4 py-2.5
                      rounded-xl text-sm font-medium hover:opacity-90 transition-opacity w-full"
               style="text-decoration:none">
                <span>📄</span><span>下载原始年报 PDF 打包（ZIP）</span>
            </a>
            <div class="text-[10px] text-center" style="color:var(--text-secondary)">
                Excel 含13项计算指标（公式）· 截图 ZIP 含三表图片 · 年报 PDF 来自巨潮资讯网
            </div>
        </div>`;

        $result.innerHTML = resultHtml;
        $result.classList.remove('hidden');
        if ($prog) $prog.classList.add('hidden');
    },

    _pcOnError(cardId, errMsg) {
        const $badge = document.getElementById(`${cardId}-badge`);
        const $btn = document.getElementById(`${cardId}-btn`);
        const $result = document.getElementById(`${cardId}-result`);
        const $prog = document.getElementById(`${cardId}-progress`);

        if ($badge) { $badge.textContent = '失败'; $badge.className = 'text-[10px] font-medium px-2.5 py-0.5 rounded-full border border-red-400/30 bg-red-400/10 text-red-300'; }
        if ($btn) { $btn.disabled = false; $btn.innerHTML = '<span>📊</span><span>重新分析</span>'; }
        if ($prog) $prog.classList.add('hidden');
        if ($result) {
            $result.innerHTML = `<div class="rounded-xl bg-red-500/10 border border-red-400/20 px-4 py-3 text-sm text-red-300">❌ 任务失败：${errMsg}</div>`;
            $result.classList.remove('hidden');
        }
    },

    _savePcHistory(cardId, taskId, stats, companyNames, yearStart, yearEnd) {
        try {
            const meta = {
                task_id: taskId,
                companies: companyNames,
                year_start: yearStart,
                year_end: yearEnd,
                stats,
                completed_at: Date.now(),
            };
            // 1. 持久化到 session messages（供 HistoryCardRegistry.restoreAllCards 恢复）
            window.ChatMessages?.addMessage?.('同行业对比完成', 'system', {
                type: 'peer_comparison_result',
                ...meta,
            });
            // 2. 触发自动保存到侧边栏历史
            // 注意：task_id 属于 OpenCFAi 跨服务 ID，不可写入本库 task_history 外键
            // 因此只传 pipelineType，不传 task_id，session 以 chat-only 形式保存
            window.HistoryCardRegistry?.bindAndSave?.({}, 'peer_comparison');
        } catch (e) { /* 非关键路径，忽略 */ }
    },

    _showPeerComparisonResultReadOnly(meta) {
        if (!meta) return;
        const cardId = 'tool-pc-ro-' + Date.now();
        const taskId = meta.task_id || '';
        const stats = meta.stats || {};
        const companyNames = meta.companies || [];
        const yearStart = meta.year_start || '';
        const yearEnd = meta.year_end || '';

        const cardHtml = `
        <div id="${cardId}" class="space-y-3 p-5 rounded-2xl border border-white/10 bg-slate-800" style="width:600px;max-width:min(600px,92vw)">
            <div class="flex items-center gap-2.5 pb-3 border-b border-white/10">
                <span class="text-xl">📊</span>
                <span class="font-semibold text-base text-white">同行业数据对比</span>
                <span class="ml-auto oc-badge-emerald border text-[10px] font-medium px-2.5 py-0.5 rounded-full">已完成</span>
            </div>
            <div class="oc-badge-indigo rounded-xl border px-4 py-3 text-xs">
                对比：${(companyNames || []).join('、') || '—'} ·
                ${yearStart}–${yearEnd}年
            </div>
            <div id="${cardId}-result"></div>
        </div>`;

        this._injectCard('📊', '同行业数据对比（历史）', cardHtml);
        // 延迟填充下载链接区域
        setTimeout(() => {
            this._pcShowResult(cardId, taskId, stats, 0, yearStart, yearEnd, companyNames);
        }, 100);
    },

    // ── 公司候选选择 UI ────────────────────────────────────────────
    /**
     * 当后端返回 COMPANY_NOT_FOUND 时，渲染候选列表供用户点击确认
     * @param {string} cardId
     * @param {Array}  unresolved  [{input, candidates:[{code,name}]}]
     */
    _showPcCandidates(cardId, unresolved, $btn, $prog, $badge, $result) {
        $prog.classList.add('hidden');
        $badge.textContent = '待确认';
        $badge.className = 'text-[10px] font-medium px-2.5 py-0.5 rounded-full border border-amber-400/30 bg-amber-400/10 text-amber-300';
        $btn.disabled = false;
        $btn.innerHTML = '<span>📊</span><span>重新分析</span>';

        let html = `<div class="rounded-xl border border-amber-400/40 px-4 py-3 text-sm space-y-3"
                         style="background:rgba(251,191,36,.08);border-color:rgba(251,191,36,.4)">
            <div class="font-medium" style="color:var(--color-warning)">⚠️ 以下公司名称未精确匹配，请点击正确的股票名称后重新提交</div>`;

        for (const item of unresolved) {
            html += `<div>
                <div class="mb-1.5" style="color:var(--text-secondary)">输入「<span class="font-medium" style="color:var(--text-primary)">${item.input}</span>」的候选：</div>`;
            if (!item.candidates || item.candidates.length === 0) {
                html += `<div class="text-xs" style="color:var(--color-error)">未找到任何A股公司，请检查名称是否正确</div>`;
            } else {
                html += `<div class="flex flex-wrap gap-2">`;
                for (const c of item.candidates) {
                    html += `<button class="pc-candidate-btn px-3 py-1 rounded-lg text-xs transition-colors cursor-pointer"
                        style="border:1px solid rgba(14,165,233,.45);background:rgba(14,165,233,.1);color:var(--text-primary)"
                        onmouseover="this.style.background='rgba(14,165,233,.2)'"
                        onmouseout="this.style.background='rgba(14,165,233,.1)'"
                        data-cardid="${cardId}" data-old="${item.input}" data-new="${c.name}">
                        ${c.name}（${c.code}）
                    </button>`;
                }
                html += `</div>`;
            }
            html += `</div>`;
        }
        html += `</div>`;

        $result.classList.remove('hidden');
        $result.innerHTML = html;

        // 事件绑定（避免 inline onclick）
        $result.querySelectorAll('.pc-candidate-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                const old = btn.dataset.old;
                const next = btn.dataset.new;
                this._selectPcCompany(cardId, old, next);
                // 同组高亮选中态
                $result.querySelectorAll(`.pc-candidate-btn[data-old="${old}"]`).forEach(b => {
                    b.style.border = '1px solid rgba(16,185,129,.5)';
                    b.style.background = 'rgba(16,185,129,.15)';
                    b.onmouseover = () => b.style.background = 'rgba(16,185,129,.25)';
                    b.onmouseout = () => b.style.background = 'rgba(16,185,129,.15)';
                });
            });
        });
    },

    /** 将输入框中 oldName 替换为 newName（精确逐词替换） */
    _selectPcCompany(cardId, oldName, newName) {
        const $input = document.getElementById(`${cardId}-companies`);
        if (!$input) return;
        $input.value = $input.value
            .split(/[，,、\n\s]+/)
            .map(s => s.trim() === oldName ? newName : s)
            .filter(Boolean)
            .join('，');
    },

    // ── AI 发现同行业：展开/折叠 ──────────────────────────────────
    _pcToggleDiscover(cardId) {
        const $body = document.getElementById(`${cardId}-discover-body`);
        const $chevron = document.getElementById(`${cardId}-discover-chevron`);
        if (!$body) return;
        const nowHidden = $body.classList.toggle('hidden');
        $chevron.textContent = nowHidden ? '▸' : '▾';
    },

    _pcToggleDiscoverCtx(cardId) {
        const $row = document.getElementById(`${cardId}-discover-ctx-row`);
        if ($row) $row.classList.toggle('hidden');
    },

    // ── AI 发现同行业：发起查询 ─────────────────────────────────
    async _pcDiscoverPeers(cardId) {
        const $input = document.getElementById(`${cardId}-discover-input`);
        const $ctx = document.getElementById(`${cardId}-discover-ctx`);
        const $btn = document.getElementById(`${cardId}-discover-btn`);
        const $btnText = document.getElementById(`${cardId}-discover-btn-text`);
        const $elapsed = document.getElementById(`${cardId}-discover-elapsed`);
        const $result = document.getElementById(`${cardId}-discover-result`);
        const name = ($input?.value || '').trim();
        if (!name) { this._toast('请输入公司名称'); return; }

        $btn.disabled = true;
        $result.classList.add('hidden');
        $result.innerHTML = '';

        // 使用 ElapsedTimer 共享模块计时
        if ($btnText) $btnText.textContent = '查询中…';
        if ($elapsed) $elapsed.classList.remove('hidden');
        if (window.ElapsedTimer) window.ElapsedTimer.start(`${cardId}-discover-elapsed`);

        try {
            const resp = await fetch(`${this._cfaiBase()}/api/tools/peer_comparison/discover`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ company_name: name, context: $ctx?.value || '' }),
            });
            if (!resp.ok) {
                const err = await resp.json().catch(() => ({}));
                throw new Error(err.detail || resp.statusText);
            }
            const data = await resp.json();
            this._pcRenderDiscoveryResult(cardId, name, data);
        } catch (e) {
            $result.classList.remove('hidden');
            $result.innerHTML = `<div class="text-xs rounded-lg px-3 py-2"
                style="color:var(--color-error);background:rgba(239,68,68,.1)">❌ 查询失败：${e.message}</div>`;
        } finally {
            if (window.ElapsedTimer) window.ElapsedTimer.stop(`${cardId}-discover-elapsed`);
            $btn.disabled = false;
            if ($btnText) $btnText.textContent = '查找同行';
            if ($elapsed) $elapsed.classList.add('hidden');
        }
    },

    // ── AI 发现同行业：渲染结果 ─────────────────────────────────
    _pcRenderDiscoveryResult(cardId, sourceCompany, data) {
        const $res = document.getElementById(`${cardId}-discover-result`);
        if (!$res) return;
        const {
            is_listed, source_code, candidates = [],
            llm_raw_count, validated_count, dropped_count,
            research_source, db_candidates_cnt,
        } = data;

        // 业务描述来源标签
        const sourceLabels = {
            user: { icon: '📝', text: '用户提供', color: '#10b981' },
            akshare_db: { icon: '📊', text: 'A股官方披露', color: '#10b981' },
            web_search: { icon: '🔍', text: '搜索引擎摘要', color: '#6366f1' },
            web_crawl: { icon: '🌐', text: '官网爬取', color: '#6366f1' },
            llm_infer: { icon: '🤖', text: 'LLM推断', color: '#f59e0b' },
            unknown: { icon: '❓', text: '未知来源', color: '#9ca3af' },
        };
        const srcInfo = sourceLabels[research_source] || sourceLabels.unknown;

        let html = `<div class="text-[10px] mb-1 flex flex-wrap gap-x-2 gap-y-0.5 items-center" style="color:var(--text-secondary)">
            <span>${srcInfo.icon} 业务来源：<span style="color:${srcInfo.color}">${srcInfo.text}</span></span>
            ${db_candidates_cnt > 0 ? `<span>· DB粗筛 ${db_candidates_cnt} 家</span>` : ''}
            <span>· LLM推荐 ${llm_raw_count} 家 · 验证通过 ${validated_count} 家</span>
            ${dropped_count > 0 ? `<span>· <span style="color:var(--color-warning)">过滤幻觉 ${dropped_count} 家</span></span>` : ''}
            ${is_listed ? `<span>· <span style="color:#10b981">「${sourceCompany}」已是A股（${source_code}）</span></span>` : ''}
        </div>`;

        if (!candidates.length) {
            html += `<div class="text-xs px-3 py-2 rounded-lg" style="color:var(--text-secondary);background:rgba(255,255,255,.05)">
                未找到验证通过的同行业公司，请补充业务描述后重试
            </div>`;
            $res.innerHTML = html;
            $res.classList.remove('hidden');
            return;
        }

        html += `<div class="space-y-0.5 max-h-52 overflow-y-auto pr-0.5 rounded-lg"
                      style="background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.08)">`;
        for (const c of candidates) {
            html += `<label class="flex items-start gap-2.5 cursor-pointer px-2.5 py-2 rounded-lg"
                           style="transition:background .15s"
                           onmouseover="this.style.background='rgba(255,255,255,.06)'"
                           onmouseout="this.style.background=''"  >
                <input type="checkbox" class="pc-discover-check mt-0.5 flex-shrink-0 accent-indigo-400"
                       data-name="${c.name}" data-code="${c.code}" data-reason="${(c.reason || '').replace(/"/g, '&quot;')}" checked>
                <div class="min-w-0">
                    <span class="text-xs font-medium" style="color:var(--text-primary)">${c.name}</span>
                    <span class="text-[10px] ml-1.5" style="color:var(--text-secondary)">${c.code}</span>
                    ${c.reason ? `<div class="text-[10px] mt-0.5" style="color:var(--text-secondary)">${c.reason}</div>` : ''}
                </div>
            </label>`;
        }
        html += `</div>
        <!-- 操作按钮行 -->
        <div id="${cardId}-discover-actions" class="flex gap-2 mt-1.5">
            <button onclick="ToolsPanel._pcAddDiscovered('${cardId}')"
                    class="flex-1 py-2 rounded-lg text-xs font-medium text-center"
                    style="background:rgba(99,102,241,.22);border:1px solid rgba(99,102,241,.45);color:var(--text-primary)">
                ✅ 添加到对比列表
            </button>
            <button id="${cardId}-profile-btn"
                    onclick="ToolsPanel._pcGenerateProfileReport('${cardId}')"
                    class="flex-1 py-2 rounded-lg text-xs font-medium text-center"
                    style="background:rgba(16,185,129,.12);border:1px solid rgba(16,185,129,.35);color:var(--text-primary)">
                📄 生成概况报告 PDF
            </button>
        </div>
        <div id="${cardId}-profile-status" class="hidden mt-1.5 text-[10px] text-center rounded-lg px-3 py-2"
             style="background:rgba(255,255,255,.04);color:var(--text-secondary)"></div>`;

        $res.dataset.sourceCompany = sourceCompany;
        $res.innerHTML = html;
        $res.classList.remove('hidden');
    },

    // ── AI 发现同行业：生成概况报告 PDF ─────────────────────────
    async _pcGenerateProfileReport(cardId) {
        const $res = document.getElementById(`${cardId}-discover-result`);
        const $btn = document.getElementById(`${cardId}-profile-btn`);
        const $status = document.getElementById(`${cardId}-profile-status`);
        if (!$res || !$btn || !$status) return;

        const checked = [...$res.querySelectorAll('.pc-discover-check:checked')];
        if (!checked.length) { this._toast('请至少勾选一家公司'); return; }

        const companies = checked.map(cb => ({
            code: cb.dataset.code,
            name: cb.dataset.name,
            reason: cb.dataset.reason || '',
        }));
        const sourceCompany = $res.dataset.sourceCompany || '';

        $btn.disabled = true;
        $btn.textContent = '生成中…';
        $status.classList.remove('hidden');
        $status.textContent = `⏳ 正在拉取 ${companies.length} 家公司概况（约 ${Math.ceil(companies.length * 1.2)} 秒）…`;

        try {
            const resp = await fetch(`${this._cfaiBase()}/api/tools/peer_comparison/profiles`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ source_company: sourceCompany, companies }),
            });
            if (!resp.ok) {
                const err = await resp.json().catch(() => ({}));
                throw new Error(err.detail || resp.statusText);
            }
            const blob = await resp.blob();
            const elapsed = resp.headers.get('X-Elapsed-Ms') || '';
            const url = URL.createObjectURL(blob);
            const filename = `${sourceCompany}_同行业概况报告.pdf`;

            const elapsed_s = elapsed ? `（${(+elapsed / 1000).toFixed(1)}s）` : '';
            $status.innerHTML = `
                ✅ 概况报告已生成${elapsed_s}，共 ${companies.length} 家公司
                <br>
                <a href="${url}" download="${filename}"
                   class="inline-block mt-1.5 px-3 py-1.5 rounded-lg text-xs font-medium"
                   style="background:rgba(16,185,129,.18);border:1px solid rgba(16,185,129,.45);color:#10b981">
                    ⬇️ 下载 PDF
                </a>
                <span class="ml-2 text-[9px]" style="color:var(--text-secondary)">
                    确认公司名单后，点击"开始分析"获取完整财务数据
                </span>`;
        } catch (e) {
            $status.innerHTML = `<span style="color:var(--color-error)">❌ 生成失败：${e.message}</span>`;
        } finally {
            $btn.disabled = false;
            $btn.textContent = '📄 生成概况报告 PDF';
        }
    },

    // ── AI 发现同行业：添加到主列表 ────────────────────────────
    _pcAddDiscovered(cardId) {
        const $res = document.getElementById(`${cardId}-discover-result`);
        const $input = document.getElementById(`${cardId}-companies`);
        if (!$res || !$input) return;

        const checked = [...$res.querySelectorAll('.pc-discover-check:checked')];
        const toAdd = checked.map(cb => cb.dataset.name).filter(Boolean);
        if (!toAdd.length) { this._toast('请至少勾选一家公司'); return; }

        const existing = ($input.value || '')
            .split(/[，,、\n\s]+/).map(s => s.trim()).filter(Boolean);
        const newNames = toAdd.filter(n => !existing.includes(n));
        if (newNames.length) {
            $input.value = [...existing, ...newNames].join('，');
        }

        this._toast(`✅ 已添加 ${newNames.length} 家，重复跳过 ${toAdd.length - newNames.length} 家`);
        // 折叠发现区
        document.getElementById(`${cardId}-discover-body`)?.classList.add('hidden');
        const $ch = document.getElementById(`${cardId}-discover-chevron`);
        if ($ch) $ch.textContent = '▸';
    },

    // sfFiles 占位（securities-launcher已定义，peer_comparison另用独立结构）
    _sfFiles: window.ToolsPanel?._sfFiles || {},
});
