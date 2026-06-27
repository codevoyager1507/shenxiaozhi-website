/**
 * upload-progress.js — 通用上传进度条（读秒）组件
 * ─────────────────────────────────────────────────
 * 所有模块共享的上传进度条工厂函数。
 * 特性：
 *   - 非线性进度曲线（0→50% 快速，50→75% 中速，75→88% 缓行）
 *   - 200ms 刷新频率，实时显示百分比 + 耗时秒数
 *   - 成功/失败自动切换颜色（绿/红），600ms 淡出移除
 *
 * 用法：
 *   const prog = window.UploadProgress.show(card, {
 *       containerSelector: '.bc-submit-area',   // 进度条插入的父容器选择器
 *       text: '📤 正在上传文件...',              // 左侧提示文案（可选，默认如左）
 *       successText: '✅ 上传完成！',            // 成功文案（可选）
 *       failText: '❌ 上传失败',                 // 失败文案（可选）
 *       fadeOutMs: 600,                          // 完成后移除延迟（可选，默认600）
 *   });
 *
 *   // 上传成功
 *   prog.stop(true);
 *
 *   // 上传失败
 *   prog.stop(false);
 *
 *   // 手动移除（通常不需要）
 *   prog.remove();
 *
 * 谁在用：
 *   - balance-clean-module.js   （余额表清洗）
 *   - journal-merge-module.js   （序时账合并）
 *   - fs-consolidation-module.js（报表汇总）
 *   - report-parse-module.js    （报表解析）
 *   - report-review-module.js   （报表复核）
 *   - rd-pipeline.js            （研发费 ×4 卡片）
 *
 * @version 1.0.0  2026-04-20
 */
; (function () {
    'use strict';

    /* ── 默认配置 ─────────────────────────────── */
    const DEFAULTS = {
        containerSelector: null,        // 必填：进度条插入位置的 CSS 选择器
        text: '📤 正在上传文件...',
        successText: '✅ 上传完成！',
        failText: '❌ 上传失败',
        fadeOutMs: 600,               // 完成后多久移除 DOM
        intervalMs: 200,               // 刷新频率
        maxPct: 88,                // 假进度最大值（真正完成时由 stop 推到 100%）
    };

    /* ── 渐变色 ───────────────────────────────── */
    const GRADIENT = {
        running: 'linear-gradient(90deg,#0ea5e9,#38bdf8)',
        success: 'linear-gradient(90deg,#10b981,#14b8a6)',
        fail: 'linear-gradient(90deg,#ef4444,#f97316)',
    };

    /**
     * 在卡片内显示上传进度条
     *
     * @param {HTMLElement} card   - 上传卡片根元素
     * @param {Object}      opts   - 配置项（见 DEFAULTS）
     * @returns {{ stop: (success?: boolean) => void, remove: () => void }}
     */
    function show(card, opts = {}) {
        const cfg = Object.assign({}, DEFAULTS, opts);

        /* 1. 定位容器 */
        const area = cfg.containerSelector
            ? card.querySelector(cfg.containerSelector)
            : card;
        if (!area) return { stop() { }, remove() { } };

        /* 2. 移除旧进度条（防重复） */
        const existing = area.querySelector('.up-progress');
        if (existing) existing.remove();

        /* 3. 构建 DOM */
        const div = document.createElement('div');
        div.className = 'up-progress mb-2 w-full space-y-1.5 py-0.5';
        div.innerHTML = `
            <div class="flex items-center justify-between text-xs mb-1">
                <span class="up-step text-gray-300">${cfg.text}</span>
                <span class="up-right font-mono tabular-nums text-sky-400">0%&nbsp;&nbsp;0.0s</span>
            </div>
            <div class="w-full rounded-full h-2 overflow-hidden" style="background:rgba(255,255,255,0.1)">
                <div class="up-bar h-full rounded-full"
                     style="width:0%;background:${GRADIENT.running};transition:width 0.35s ease"></div>
            </div>`;
        area.insertBefore(div, area.firstChild);

        const bar = div.querySelector('.up-bar');
        const right = div.querySelector('.up-right');
        const step = div.querySelector('.up-step');

        /* 4. 启动计时器 — 非线性假进度 + 实时读秒 */
        let pct = 0;
        const startTs = Date.now();
        const timer = setInterval(() => {
            const elapsed = ((Date.now() - startTs) / 1000).toFixed(1);
            //  0 → 50%  每 tick +2.5  （快速爬升）
            // 50 → 75%  每 tick +1.0  （中速）
            // 75 → 88%  每 tick +0.3  （缓行，防假卡 99%）
            const inc = pct < 50 ? 2.5 : pct < 75 ? 1.0 : 0.3;
            pct = Math.min(pct + inc + Math.random() * 0.4, cfg.maxPct);
            if (bar) bar.style.width = pct.toFixed(1) + '%';
            if (right) right.textContent = Math.round(pct) + '%\u00a0\u00a0' + elapsed + 's';
        }, cfg.intervalMs);

        /* 5. 返回控制句柄 */
        return {
            /**
             * 结束进度条
             * @param {boolean} success - true 变绿，false 变红
             */
            stop(success = true) {
                clearInterval(timer);
                const elapsed = ((Date.now() - startTs) / 1000).toFixed(1);
                if (bar) {
                    bar.style.width = '100%';
                    bar.style.background = success ? GRADIENT.success : GRADIENT.fail;
                }
                if (right) right.textContent = '100%\u00a0\u00a0' + elapsed + 's';
                if (step) step.textContent = success ? cfg.successText : cfg.failText;
                setTimeout(() => { div.remove(); }, cfg.fadeOutMs);
            },
            /** 立即移除（不等淡出） */
            remove() {
                clearInterval(timer);
                div.remove();
            },
        };
    }

    /* ── 挂载到全局 ──────────────────────────── */
    window.UploadProgress = { show };

})();
