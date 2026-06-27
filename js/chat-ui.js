/**
 * chat-ui.js — 全局 UI 组件工具库
 * ================================
 * 唯一维护点，所有 Bot Avatar、消息包装等 UI 片段
 * 由此模块输出，禁止在其他模块硬编码 HTML。
 *
 * 加载顺序：必须在所有 chat-*.js / consolidation-*.js 之前加载
 * 版本: 2.0.0  日期: 2026-03-24
 */

'use strict';

const ChatUI = {

    // ────────────────────────────────────────────────────────────────────
    // Bot Avatar —— 审小智头像片段
    //
    // 用法（JS 模板字符串中）：
    //   `... ${ChatUI.avatar()} ...`
    //   `... ${ChatUI.avatar({ size: 'md' })} ...`             // 大图标版
    //   `... ${ChatUI.avatar({ variant: 'error' })} ...`      // 红色警告版
    //   `... ${ChatUI.avatar({ variant: 'warning' })} ...`    // 黄色警告版
    //   `... ${ChatUI.avatar({ innerClass: 'thinking-avatar' })} ...` // 带动画类
    // ────────────────────────────────────────────────────────────────────
    avatar(opts) {
        const o = opts || {};
        const size = o.size || 'sm';        // 'sm' | 'md'
        const variant = o.variant || 'default';   // 'default' | 'error' | 'warning'
        const innerClass = o.innerClass ? (' ' + o.innerClass) : '';  // 附加 CSS 类（如 thinking-avatar）

        // 尺寸
        const imgSize = size === 'md' ? 'w-8 h-8' : 'w-7 h-7';

        let iconHtml;
        if (variant === 'error' || variant === 'warning') {
            const outerWH = size === 'md' ? 'w-10 h-10' : 'w-8 h-8';
            const bgClass = variant === 'error'
                ? 'bg-gradient-to-br from-red-500 to-orange-500'
                : 'bg-gradient-to-br from-yellow-500 to-orange-500';
            iconHtml = `<div class="${outerWH} rounded-full ${bgClass} flex items-center justify-center overflow-hidden flex-shrink-0${innerClass}"><span class="text-sm">\u26a0\ufe0f</span></div>`;
        } else {
            const outerWH = size === 'md' ? 'w-10 h-10' : 'w-8 h-8';
            const px = size === 'md' ? '40px' : '32px';
            iconHtml = `<img src="/assets/favicon-256.png" width="${px}" height="${px}" class="${outerWH} rounded-xl flex-shrink-0${innerClass}" style="object-fit:cover" alt="审小智">`;
        }

        return (
            `<div class="flex flex-col items-center gap-1 self-start flex-shrink-0">` +
            iconHtml +
            `<span class="text-xs text-gray-500 whitespace-nowrap">\u5ba1\u5c0f\u5320</span>` +
            `</div>`
        );
    },

    // ────────────────────────────────────────────────────────────────────
    // P0: Bot Card —— 消息卡片外框脚手架
    //
    // 统一 message-fade-in flex gap-3 外层 + avatar + 内容区，
    // 所有字符串模板卡片（pipeline / result / progress / quality / consolidation）
    // 均通过此函数生成外框，确保结构一致。
    //
    // 用法：
    //   ChatUI.botCard(innerHtml)
    //   ChatUI.botCard(innerHtml, { id: 'result-card', innerClass: '...' })
    //   ChatUI.botCard(innerHtml, { avatar: { variant: 'warning' } })
    // ────────────────────────────────────────────────────────────────────
    botCard(innerHtml, opts) {
        const o = opts || {};
        const id = o.id ? ` id="${o.id}"` : '';
        // 默认内容区样式（进度卡、普通消息卡）
        const innerCls = o.innerClass !== undefined
            ? o.innerClass
            : 'flex-1 max-w-4xl bg-white/5 rounded-2xl rounded-tl-sm p-4';
        return (
            `<div${id} class="message-fade-in flex gap-3">` +
            ChatUI.avatar(o.avatar || {}) +
            `<div class="${innerCls}">${innerHtml}</div>` +
            `</div>`
        );
    },

    // ────────────────────────────────────────────────────────────────────
    // P1: Steps —— 步骤圆圈进度组件
    //
    // steps: Array<string | { label, state }>
    //   state: 'done' | 'running' | 'pending'（默认 pending）
    // opts.id: 容器 id（如 'steps-list'）
    //
    // 用法：
    //   ChatUI.steps(['上传', '解析', '质检', '生成', '输出'])
    //   ChatUI.steps([{ label: '汇总', state: 'running' }, { label: '计算', state: 'pending' }])
    // ────────────────────────────────────────────────────────────────────
    steps(steps, opts) {
        const o = opts || {};
        const gridId = o.id ? ` id="${o.id}"` : '';
        const count = steps.length || 5;

        const stepsHtml = steps.map((step, i) => {
            const n = i + 1;
            const s = typeof step === 'string'
                ? { label: step, state: 'pending' }
                : step;

            const bgClass =
                s.state === 'done' ? 'bg-green-500' :
                    s.state === 'running' ? 'bg-blue-500 step-running' :
                /* pending */           'bg-gray-600';
            const textClass = s.state === 'pending' ? ' class="text-gray-500"' : '';

            return (
                `<div class="step-item" data-step="${n}">` +
                `<div class="w-6 h-6 mx-auto mb-1 rounded-full ${bgClass} flex items-center justify-center">${n}</div>` +
                `<span${textClass}>${s.label}</span>` +
                `</div>`
            );
        }).join('');

        return `<div${gridId} class="grid grid-cols-${count} gap-2 text-xs text-center mb-4">${stepsHtml}</div>`;
    },

    // ────────────────────────────────────────────────────────────────────
    // P4: Download File Card —— 下载文件行卡片
    //
    // 用于 balance-clean / journal-merge / fs-consolidation 结果卡中
    // 每个可下载文件的统一渲染。
    //
    // file: { label, filename, url, iconColor, btnColor }
    // ────────────────────────────────────────────────────────────────────
    downloadFileCard(file) {
        const f = file || {};
        const iconColor = f.iconColor || '#3b82f6';
        const btnColor = f.btnColor || '#2563eb';
        const fileIcon = `<svg class="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"/></svg>`;
        const dlIcon = `<svg class="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"/></svg>`;
        return (
            `<a href="${f.url || '#'}" target="_blank" download="${f.filename || ''}"` +
            ` class="group flex items-center gap-4 p-4 bg-zinc-800/80 hover:bg-zinc-700/80 rounded-xl border border-white/10 transition-all no-underline">` +
            `<div class="w-12 h-12 flex-shrink-0 rounded-xl flex items-center justify-center shadow-lg keep-white" style="background:${iconColor}">${fileIcon}</div>` +
            `<div class="flex-1 min-w-0">` +
            `<p class="font-bold text-sm text-white mb-1">${f.label || ''}</p>` +
            `<p class="text-xs text-gray-400 truncate">${f.filename || ''}</p>` +
            `</div>` +
            `<div class="flex-shrink-0 w-10 h-10 flex items-center justify-center rounded-lg transition-all keep-white" style="background:${btnColor}">${dlIcon}</div>` +
            `</a>`
        );
    },

};

// ─────────────────────────────────────────────────────────────────────────────
// CSS Inline 版 Bot Avatar（无需任何文件，纯 SVG 字符串 → DOM 元素）
// 用法：el.replaceWith(_ChatUI_cssAvatar('w-8 h-8', ''))
// 也作为 /assets/bot-avatar.svg 加载失败时的 onerror fallback
// ─────────────────────────────────────────────────────────────────────────────
function _ChatUI_cssAvatar(outerWH, innerClass) {
    const wrap = document.createElement('div');
    wrap.className = `${outerWH} rounded-xl flex-shrink-0 overflow-hidden${innerClass}`;
    wrap.style.cssText = 'background:radial-gradient(circle at 35% 30%,#818cf8,#6d28d9)';
    // 内联 SVG 卡通脸（64x64 viewport，小尺寸清晰）
    wrap.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="100%" height="100%">
  <!-- 天线 -->
  <rect x="30.5" y="3" width="3" height="13" rx="1.5" fill="#c4b5fd"/>
  <circle cx="32" cy="3" r="4" fill="#67e8f9"/>
  <circle cx="32" cy="3" r="2" fill="white" fill-opacity="0.9"/>
  <!-- 脸 -->
  <ellipse cx="32" cy="38" rx="20" ry="19" fill="#fefce8"/>
  <!-- 耳朵腮红 -->
  <ellipse cx="12" cy="38" rx="4" ry="5" fill="#fde68a"/>
  <ellipse cx="52" cy="38" rx="4" ry="5" fill="#fde68a"/>
  <ellipse cx="12" cy="38" rx="2" ry="3" fill="#fca5a5" fill-opacity="0.6"/>
  <ellipse cx="52" cy="38" rx="2" ry="3" fill="#fca5a5" fill-opacity="0.6"/>
  <!-- 眼白 -->
  <ellipse cx="24" cy="36" rx="6.5" ry="7" fill="white"/>
  <ellipse cx="40" cy="36" rx="6.5" ry="7" fill="white"/>
  <!-- 虹膜 -->
  <circle cx="25" cy="37" r="4.5" fill="#4f46e5"/>
  <circle cx="39" cy="37" r="4.5" fill="#4f46e5"/>
  <!-- 瞳孔 -->
  <circle cx="25.5" cy="37.5" r="2.5" fill="#1e1b4b"/>
  <circle cx="39.5" cy="37.5" r="2.5" fill="#1e1b4b"/>
  <!-- 高光 -->
  <circle cx="27" cy="35.5" r="1.4" fill="white"/>
  <circle cx="41" cy="35.5" r="1.4" fill="white"/>
  <!-- 嘴 -->
  <path d="M24 46 Q32 53 40 46" stroke="#92400e" stroke-width="1.8"
        stroke-linecap="round" fill="none"/>
  <!-- 腮红 -->
  <ellipse cx="17" cy="43" rx="5" ry="3.5" fill="#fca5a5" fill-opacity="0.45"/>
  <ellipse cx="47" cy="43" rx="5" ry="3.5" fill="#fca5a5" fill-opacity="0.45"/>
  <!-- 放大镜 右上 -->
  <circle cx="52" cy="13" r="6" stroke="#fbbf24" stroke-width="1.8" fill="none"/>
  <line x1="56.5" y1="17.5" x2="61" y2="22" stroke="#fbbf24" stroke-width="2"
        stroke-linecap="round"/>
  <!-- 四角星 左上 -->
  <path d="M9 11 L10 14 L13 11 L10 8 Z" fill="#fde68a" fill-opacity="0.95"/>
  <path d="M6 11 L9 10 L13 11 L9 12 Z"  fill="#fde68a" fill-opacity="0.95"/>
</svg>`;
    return wrap;
}

// 挂载到全局，所有模块均可直接调用
window.ChatUI = ChatUI;
window._ChatUI_cssAvatar = _ChatUI_cssAvatar;
