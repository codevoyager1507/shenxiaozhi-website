/**
 * conso-merger/step-stubs.js
 * ─────────────────────────────────────────────────────────
 * Step 1/2/4/5/6 — 占位卡片（统一渲染 "即将上线" 提示）
 *
 * 设计: 用户已要求"回归简单"，5 个未实现的步骤先给统一占位卡片，
 *       不暴露半成品交互。需要时再独立替换为真实任务卡片。
 */
(function (global) {
    'use strict';

    const STEPS = {
        step2: {
            icon: '🧭', title: '上年合并报告解析', tone: 'sky',
            summary: '读取上年合并报告 PDF，提取合并 BS/IS/CF 与附注结构作为今年参考线。',
            roadmap: [
                'Phase A · 上传上年合并审计报告 PDF',
                'Phase B · OCR / VLM 解析（合并 BS / IS / CF / 附注）',
                'Phase C · 生成结构线索 JSON（供 Step3 参考）',
            ],
            inputs: '上年合并审计报告 PDF',
            output: '上年合并结构线索 JSON',
        },
        step4: {
            icon: '⚖️', title: '合并抵消（复杂）', tone: 'amber',
            summary: '处理内部交易抵消分录（应收/应付、收入/成本、长投/权益），适合内部往来较多的集团。',
            roadmap: [
                'Phase A · 上传 Step3 产物 + 内部交易明细',
                'Phase B · 内部往来配对（按主体）',
                'Phase C · 生成抵消分录建议 + 人工确认',
                'Phase D · 应用抵消并输出复杂版合并稿',
            ],
            inputs: 'Step3 产物 + 内部交易明细 + 内部往来对账单',
            output: '复杂抵消版合并稿',
        },
        step5: {
            icon: '🔁', title: 'Tb 转换', tone: 'violet',
            summary: '把标准合并稿转换到目标事务所合并模板。',
            roadmap: [
                'Phase A · 上传 Step3/4 产物 + 目标事务所模板',
                'Phase B · 模板列结构匹配 / 字段映射',
                'Phase C · 数据迁移 + 公式重建',
            ],
            inputs: 'Step3/4 产物 + 目标事务所模板（.xlsx/.xlsm）',
            output: '事务所模板版合并底稿',
        },
        step6: {
            icon: '🔍', title: '复核合并报告', tone: 'rose',
            summary: '从复核视角检查合并报告与附注的一致性，输出复核问题清单。',
            roadmap: [
                'Phase A · 上传任意版本合并稿',
                'Phase B · 应用复核规则（合并表交叉/附注一致/数字勾稽）',
                'Phase C · 输出复核问题清单 + 建议',
            ],
            inputs: '任意版本合并底稿（.xlsx/.xlsm）',
            output: '复核问题清单 Excel',
        },
    };

    const TONE = {
        emerald: { from: 'from-emerald-500/15', text: 'text-emerald-300', border: 'border-emerald-500/30' },
        sky: { from: 'from-sky-500/15', text: 'text-sky-300', border: 'border-sky-500/30' },
        amber: { from: 'from-amber-500/15', text: 'text-amber-300', border: 'border-amber-500/30' },
        violet: { from: 'from-violet-500/15', text: 'text-violet-300', border: 'border-violet-500/30' },
        rose: { from: 'from-rose-500/15', text: 'text-rose-300', border: 'border-rose-500/30' },
    };

    function _esc(v) {
        return String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;')
            .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }

    function _showStub(stepId) {
        const cfg = STEPS[stepId];
        if (!cfg) return;
        const tone = TONE[cfg.tone] || TONE.sky;
        const cardId = 'cm-stub-' + stepId;

        if (global.ChatInput && global.ChatInput.prepareForNewTask) {
            global.ChatInput.prepareForNewTask('conso-merger-' + stepId);
        }
        const welcome = document.getElementById('welcome-screen');
        const wasWelcome = welcome && !welcome.classList.contains('hidden');
        if (global.ChatInput && global.ChatInput.showChatMode) global.ChatInput.showChatMode();
        if (wasWelcome && global.ChatMessages && global.ChatMessages.addMessage) {
            global.ChatMessages.addMessage(cfg.icon + ' 启动【' + cfg.title + '】', 'user');
        }
        const exist = document.getElementById(cardId);
        if (exist) {
            exist.scrollIntoView({ behavior: 'smooth', block: 'center' });
            return;
        }

        const html = ''
            + '<div id="' + cardId + '" class="space-y-0 rounded-2xl border ' + tone.border + ' bg-gradient-to-br from-[#1a1f2e]/95 to-[#12161f]/95 backdrop-blur-xl shadow-2xl overflow-hidden" style="width:620px;max-width:min(620px,92vw)">'
            + '<div class="px-5 py-4 border-b border-white/10 bg-gradient-to-r ' + tone.from + ' to-transparent">'
            + '<div class="flex items-center gap-3">'
            + '<span class="text-2xl">' + cfg.icon + '</span>'
            + '<div class="min-w-0">'
            + '<h3 class="text-base font-semibold ' + tone.text + '">' + _esc(cfg.title) + '</h3>'
            + '<p class="text-xs text-gray-300 mt-0.5">' + _esc(cfg.summary) + '</p>'
            + '</div>'
            + '<span class="ml-auto px-2.5 py-0.5 rounded-full text-xs font-medium border bg-white/5 ' + tone.text + ' ' + tone.border + '">即将上线</span>'
            + '</div></div>'
            + '<div class="p-5 space-y-4">'
            + '<div class="rounded-xl border border-white/10 bg-white/[0.03] p-3 text-xs text-gray-300 leading-6">'
            + '<div class="text-white font-medium mb-1.5">📥 输入</div>'
            + '<div class="text-gray-300">' + _esc(cfg.inputs) + '</div>'
            + '<div class="text-white font-medium mt-3 mb-1.5">📤 输出</div>'
            + '<div class="text-gray-300">' + _esc(cfg.output) + '</div>'
            + '</div>'
            + '<div class="rounded-xl border border-white/10 bg-white/[0.02] p-3">'
            + '<div class="text-xs font-medium text-white mb-2">🗺️ 流程蓝图</div>'
            + '<ol class="text-[11px] text-gray-300 space-y-1.5 list-decimal pl-4 leading-relaxed">'
            + cfg.roadmap.map(function (s) { return '<li>' + _esc(s) + '</li>'; }).join('')
            + '</ol>'
            + '</div>'
            + '<div class="rounded-xl border border-amber-500/25 bg-amber-500/8 p-3 text-[11px] text-amber-200/90 leading-5">'
            + '⏳ 该步骤正在开发中。当前可用：'
            + '<button class="underline text-amber-300 hover:text-amber-200 mx-1" onclick="window.ConsoMergerStep3 && window.ConsoMergerStep3.showCard()">Step 3 · 合并 Tb 与附注</button>'
            + '（这是合并的核心步骤，不依赖其他步骤即可独立运行）。'
            + '</div>'
            + '</div></div>';
        if (global.ChatMessages && global.ChatMessages.addMessageHTML) {
            global.ChatMessages.addMessageHTML(html, 'assistant');
        }
        if (global.ChatMessages && global.ChatMessages.scrollToBottom) global.ChatMessages.scrollToBottom();
    }

    // 注册 5 个占位模块
    ['step1', 'step2', 'step4', 'step5', 'step6'].forEach(function (sid) {
        const key = 'ConsoMergerStep' + sid.replace('step', '');
        global[key] = { showCard: function () { _showStub(sid); } };
    });
})(window);
