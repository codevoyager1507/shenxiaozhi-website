/**
 * common/elapsed-timer.js
 * ─────────────────────────────────────────────────────────
 * 通用高精度计时器模块 — 客户端实时读秒
 *
 * 所有需要"执行中"倒计时/耗时显示的卡片统一调用此模块：
 *   ElapsedTimer.start('my-elapsed-el')   → 开始计时(DOM 50ms 刷新)
 *   ElapsedTimer.stop('my-elapsed-el')    → 停止计时, 冻结显示
 *   ElapsedTimer.reset('my-elapsed-el')   → 清零 + 停止
 *   ElapsedTimer.getSeconds('my-elapsed-el') → 返回当前秒数(float)
 *   ElapsedTimer.format(seconds)          → 静态格式化 "5.2s" / "1分30秒"
 *
 * 支持同时跑多个独立计时器（按 elementId 隔离）。
 */
(function (global) {
    'use strict';

    // elementId → { intervalId, startMs }
    var _timers = {};

    /**
     * 格式化秒数为可读字符串
     * <60s  → "00:12.34" (分:秒.百分秒)
     * >=60s → "02:15.07"
     */
    function _formatDisplay(ms) {
        var totalSec = Math.floor(ms / 1000);
        var mins = Math.floor(totalSec / 60).toString().padStart(2, '0');
        var secs = (totalSec % 60).toString().padStart(2, '0');
        var cs = Math.floor((ms % 1000) / 10).toString().padStart(2, '0');
        return mins + ':' + secs + '.' + cs;
    }

    /**
     * 格式化为中文友好字符串（用于完成页面等纯文字场景）
     * <60s  → "12.3s"
     * >=60s → "2分15秒"
     */
    function _formatFriendly(seconds) {
        if (!seconds) return '0s';
        if (seconds < 60) return seconds.toFixed(1) + 's';
        var m = Math.floor(seconds / 60);
        var s = Math.round(seconds % 60);
        return m + '分' + s + '秒';
    }

    function _tick(elId) {
        var t = _timers[elId];
        if (!t) return;
        var el = document.getElementById(elId);
        if (!el) return;
        var elapsedMs = Date.now() - t.startMs;
        el.textContent = _formatDisplay(elapsedMs);
    }

    /**
     * 启动计时器 — 绑定到指定 DOM 元素, 50ms 刷新
     * @param {string} elId - 显示元素的 id
     */
    function start(elId) {
        // 若已存在, 先停掉
        stop(elId);
        var now = Date.now();
        _timers[elId] = { intervalId: null, startMs: now };
        // 立即显示一次
        var el = document.getElementById(elId);
        if (el) el.textContent = _formatDisplay(0);
        _timers[elId].intervalId = setInterval(function () { _tick(elId); }, 50);
    }

    /**
     * 停止计时器 — 冻结当前显示
     * @param {string} elId
     */
    function stop(elId) {
        var t = _timers[elId];
        if (!t) return;
        if (t.intervalId) clearInterval(t.intervalId);
        // 最后刷新一次
        _tick(elId);
        delete _timers[elId];
    }

    /**
     * 清零 + 停止
     * @param {string} elId
     */
    function reset(elId) {
        stop(elId);
        var el = document.getElementById(elId);
        if (el) el.textContent = _formatDisplay(0);
    }

    /**
     * 获取当前经过秒数
     * @param {string} elId
     * @returns {number} 秒 (float), 未运行返回 0
     */
    function getSeconds(elId) {
        var t = _timers[elId];
        if (!t) return 0;
        return (Date.now() - t.startMs) / 1000;
    }

    /**
     * 停止所有活跃计时器（页面卸载/重置时调用）
     */
    function stopAll() {
        var ids = Object.keys(_timers);
        for (var i = 0; i < ids.length; i++) {
            stop(ids[i]);
        }
    }

    global.ElapsedTimer = {
        start: start,
        stop: stop,
        reset: reset,
        getSeconds: getSeconds,
        stopAll: stopAll,
        format: _formatFriendly,
        formatDisplay: _formatDisplay,
    };

})(window);
