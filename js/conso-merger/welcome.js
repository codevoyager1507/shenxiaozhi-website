/**
 * conso-merger/welcome.js
 * ─────────────────────────────────────────────────────────
 * 「合并」模式欢迎页 — 6 宫格 + 文件准备弹窗
 *
 * 设计哲学 (用户原话): 抛弃所有母子合并的混乱前端 → 回归简单
 *   ① 6 宫格 = 6 个步骤(每步独立全生命周期任务卡片)
 *   ② 6 宫格下方一个折叠卡片"需要准备哪些文件？"
 *   ③ 点击宫格 → 调用对应 step 模块的 showCard()
 *
 * 唯一对外: window.ConsoMergerWelcome.{ render, attachHandlers }
 */
(function (global) {
    'use strict';

    const STEPS = [
        {
            id: 'step1', icon: '📦', title: '批量单体预审财审',
            subtitle: '上传 ZIP 一键完成多主体预审 + 财审',
            tone: 'emerald', shortcut: '🟢 必做',
            module: 'ConsoMergerStep1',
        },
        {
            id: 'step2', icon: '🧭', title: '上年合并报告解析',
            subtitle: '读取上年合并报告 PDF → 提取附注结构',
            tone: 'sky', shortcut: '⚪ 可选',
            module: 'ConsoMergerStep2',
        },
        {
            id: 'step3', icon: '📚', title: '合并 Tb 与附注',
            subtitle: '聚合各主体底稿 → 生成第一版合并财审底稿',
            tone: 'indigo', shortcut: '🔵 核心',
            module: 'ConsoMergerStep3',
        },
        {
            id: 'step4', icon: '⚖️', title: '合并抵消(复杂)',
            subtitle: '处理内部交易抵消分录',
            tone: 'amber', shortcut: '⚪ 可跳过',
            module: 'ConsoMergerStep4',
        },
        {
            id: 'step5', icon: '🔁', title: 'Tb 转换',
            subtitle: '把标准合并稿转换到目标事务所模板',
            tone: 'violet', shortcut: '⚪ 规划中',
            module: 'ConsoMergerStep5',
        },
        {
            id: 'step6', icon: '🔍', title: '复核合并报告',
            subtitle: '从复核视角检查合并报告与附注一致性',
            tone: 'rose', shortcut: '⚪ 规划中',
            module: 'ConsoMergerStep6',
        },
    ];

    const TONE_MAP = {
        emerald: { from: 'from-emerald-400/30', to: 'to-teal-400/25', shadow: 'rgba(52,211,153,0.18)', text: 'text-emerald-300', hover: 'hover:border-emerald-400/40' },
        sky: { from: 'from-sky-400/30', to: 'to-cyan-400/25', shadow: 'rgba(56,189,248,0.18)', text: 'text-sky-300', hover: 'hover:border-sky-400/40' },
        indigo: { from: 'from-indigo-400/30', to: 'to-blue-400/25', shadow: 'rgba(129,140,248,0.18)', text: 'text-indigo-300', hover: 'hover:border-indigo-400/40' },
        amber: { from: 'from-amber-400/30', to: 'to-orange-400/25', shadow: 'rgba(251,191,36,0.18)', text: 'text-amber-300', hover: 'hover:border-amber-400/40' },
        violet: { from: 'from-violet-400/30', to: 'to-purple-400/25', shadow: 'rgba(167,139,250,0.18)', text: 'text-violet-300', hover: 'hover:border-violet-400/40' },
        rose: { from: 'from-rose-400/30', to: 'to-pink-400/25', shadow: 'rgba(251,113,133,0.18)', text: 'text-rose-300', hover: 'hover:border-rose-400/40' },
    };

    function _gridCell(step, idx) {
        const t = TONE_MAP[step.tone] || TONE_MAP.indigo;
        return ''
            + '<button data-cm-step="' + step.id + '" '
            + 'class="cm-grid-cell glass-card flex flex-col items-start gap-2 p-4 rounded-2xl text-left transition-all '
            + 'border border-white/10 ' + t.hover + ' bg-white/[0.02] hover:bg-white/[0.05]">'
            + '<div class="flex items-center gap-2 w-full">'
            + '<div class="icon-circle bg-gradient-to-br ' + t.from + ' ' + t.to + '" '
            + 'style="width:36px;height:36px;border-radius:12px;display:flex;align-items:center;justify-content:center;font-size:18px;box-shadow:0 0 14px ' + t.shadow + '">'
            + '<span>' + step.icon + '</span>'
            + '</div>'
            + '<span class="text-[10px] ' + t.text + ' opacity-80 ml-auto">Step ' + (idx + 1) + '</span>'
            + '</div>'
            + '<div class="text-sm font-semibold text-white leading-snug">' + step.title + '</div>'
            + '<div class="text-[11px] text-gray-300 leading-relaxed">' + step.subtitle + '</div>'
            + '<div class="text-[10px] text-gray-400 mt-auto">' + step.shortcut + '</div>'
            + '</button>';
    }

    // ─── 资料清单（按步骤）──────────────────────────────
    //   每行: [icon, 文件名称, 格式, 状态(必需/必须/推荐/可选), 说明]
    const MATERIALS = {
        step1: {
            subtitle: '批量单体预审财审 — 一个 ZIP 搞定 N 个主体',
            rows: [
                ['📦', '集团总 ZIP', 'ZIP', '必需', '根目录下每个子文件夹 = 一个主体'],
                ['📊', '科目余额表', 'Excel', '必需', '每个主体文件夹内放置'],
                ['📒', '序时账 / 明细账', 'Excel', '必需', '每个主体一份'],
                ['📈', '财务报表', 'Excel / PDF', '必需', 'BS + IS + CF'],
                ['📄', '上年审计报告', 'PDF', '推荐', '用于 Step2 附注结构参考'],
            ],
            tip: '💡 每个主体文件夹名将成为主体名称，请使用公司简称以便识别。',
        },
        step2: {
            subtitle: '上年合并报告解析 — 提取附注结构作为今年参考',
            rows: [
                ['📘', '上年合并审计报告', 'PDF', '必需', '含合并 BS / IS / CF / 附注'],
            ],
            tip: '💡 仅用于结构参考，数字会被今年数据覆盖。',
        },
        step3: {
            subtitle: '合并 Tb 与附注 — 聚合各主体底稿生成合并稿（⭐核心步骤）',
            rows: [
                ['📑', '单体财审底稿 ×N', '.xlsm', '必需', '文件名: {编号}-【财审底稿】{公司名}.xlsm'],
                ['📋', '合并底稿模板', '.xlsm / .xlsx', '必需', '文件名需包含「合并财审底稿」「标准模板」'],
            ],
            tip: '💡 文件名编号决定主体顺序（1-母公司、2-子公司…），直接影响合并列顺序。',
        },
        step4: {
            subtitle: '合并抵消（复杂） — 处理内部交易抵消分录',
            rows: [
                ['📚', 'Step3 合并稿', '.xlsx', '必需', '上一步产出'],
                ['🔁', '内部交易明细', 'Excel', '必需', '按主体列示'],
                ['📋', '内部往来对账单', 'Excel', '推荐', '提升配对准确率'],
            ],
            tip: '💡 内部交易可事后补充，不影响 Step3 产出的可用性。',
        },
        step5: {
            subtitle: 'Tb 转换 — 迁移到目标事务所模板',
            rows: [
                ['📚', 'Step3/4 合并稿', '.xlsx', '必需', '数据源'],
                ['📋', '目标事务所模板', '.xlsx / .xlsm', '必需', '要迁移到的目标模板'],
            ],
            tip: '💡 模板列结构会被自动匹配，映射失败的字段会高亮提示。',
        },
        step6: {
            subtitle: '复核合并报告 — 输出复核问题清单',
            rows: [
                ['📚', '任意版本合并稿', '.xlsx / .xlsm', '必需', '待复核对象'],
            ],
            tip: '💡 复核规则系统内置，无需额外上传。',
        },
    };

    const STATUS_STYLE = {
        '必需': 'bg-rose-500/20 text-rose-300 border-rose-400/40',
        '必须': 'bg-amber-500/20 text-amber-300 border-amber-400/40',
        '推荐': 'bg-sky-500/20 text-sky-300 border-sky-400/40',
        '可选': 'bg-white/8 text-gray-300 border-white/15',
    };

    function _materialsTrigger() {
        return ''
            + '<div class="mt-6 flex justify-center">'
            + '<button id="cm-materials-trigger" '
            + 'class="inline-flex items-center gap-2 px-5 py-2.5 rounded-full '
            + 'bg-gradient-to-r from-amber-500/20 to-orange-500/20 hover:from-amber-500/30 hover:to-orange-500/30 '
            + 'border border-amber-400/30 hover:border-amber-400/50 text-sm text-amber-200 transition-all">'
            + '<span class="text-base">📋</span>'
            + '<span>需要准备哪些文件？</span>'
            + '<span class="text-[11px] text-amber-300/70">点击查看</span>'
            + '</button>'
            + '</div>';
    }

    function render() {
        const root = document.getElementById('welcome-consolidation');
        if (!root) return;
        const html = ''
            + '<div class="max-w-3xl mx-auto animate-slide-up delay-2">'
            + '<div class="text-center mb-5">'
            + '<div class="text-base font-medium text-gray-200">🏢 母子集团合并审计 · 六步流水</div>'
            + '<div class="text-xs text-gray-400 mt-1">每个步骤独立全生命周期 · 上一步产物可作为下一步输入</div>'
            + '</div>'
            + '<div id="cm-grid" class="grid grid-cols-2 md:grid-cols-3 gap-3">'
            + STEPS.map(_gridCell).join('')
            + '</div>'
            + _materialsTrigger()
            + '</div>';
        root.innerHTML = html;
        attachHandlers();
    }

    function attachHandlers() {
        const root = document.getElementById('welcome-consolidation');
        if (!root) return;
        root.querySelectorAll('[data-cm-step]').forEach(function (btn) {
            btn.addEventListener('click', function () {
                const id = btn.getAttribute('data-cm-step');
                const step = STEPS.find(function (s) { return s.id === id; });
                if (!step) return;
                const mod = global[step.module];
                if (mod && typeof mod.showCard === 'function') {
                    mod.showCard();
                } else {
                    console.warn('[ConsoMerger] 模块未加载:', step.module);
                    if (global.utils && global.utils.toast) {
                        global.utils.toast('该步骤的卡片模块尚未加载，请刷新页面后重试', 'warning');
                    } else {
                        alert('该步骤模块未加载: ' + step.module);
                    }
                }
            });
        });
        const trig = document.getElementById('cm-materials-trigger');
        if (trig && !trig._bound) {
            trig._bound = true;
            trig.addEventListener('click', function () {
                if (window.MaterialGuideModal) {
                    MaterialGuideModal.show('conso');
                } else {
                    console.warn('[ConsoMerger] MaterialGuideModal 未加载');
                }
            });
        }
    }

    global.ConsoMergerWelcome = {
        render: render,
        attachHandlers: attachHandlers,
        STEPS: STEPS,
        openMaterials: function () { window.MaterialGuideModal && MaterialGuideModal.show('conso'); },
    };

    // 页面就绪后渲染（即使当前不是合并模式也先把 DOM 准备好；切到合并模式再显示）
    if (document.readyState === 'complete' || document.readyState === 'interactive') {
        setTimeout(render, 0);
    } else {
        document.addEventListener('DOMContentLoaded', render);
    }
})(window);
