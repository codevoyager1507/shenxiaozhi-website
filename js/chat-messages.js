/**
 * OpenCPAi Chat 消息模块
 * chat-messages.js
 * ================================
 * 处理消息的渲染、Markdown解析、滚动等功能
 * ================================
 */

const ChatMessages = {
    // ========== DOM 元素 ==========
    $container: null,
    $chatMessages: null,
    $scrollBtn: null,

    // ========== 自动滚动状态 ==========
    _isNearBottom: true,      // 用户当前是否在底部附近
    _hasNewContent: false,    // 底部是否有未看到的新内容

    // ========== 滚动动画锁 ==========
    _isScrollingToBottom: false,  // 正在执行 scrollToBottom 动画，防止 handleScroll 干扰

    // ========== 初始化 ==========
    init() {
        this.$container = document.getElementById('messages-container');
        this.$chatMessages = document.getElementById('chat-messages');
        this.$scrollBtn = document.getElementById('scroll-to-bottom-btn');

        if (!this.$container) {
            console.warn('[ChatMessages] Container not found');
            return;
        }

        // 监听滚动事件，控制"滚动到底部"按钮显示
        if (this.$chatMessages) {
            this.$chatMessages.addEventListener('scroll', () => this.handleScroll());
            // scrollend 事件：smooth scroll 结束后清理状态
            this.$chatMessages.addEventListener('scrollend', () => {
                this._isScrollingToBottom = false;
                this.handleScroll();
            });
        }

        // 按钮点击事件（比 inline onclick 更可靠）
        if (this.$scrollBtn) {
            this.$scrollBtn.addEventListener('click', (e) => {
                e.preventDefault();
                e.stopPropagation();
                this.scrollToBottom(true);
            });
            // 移动端 touch 支持（确保触摸响应灵敏）
            this.$scrollBtn.addEventListener('touchend', (e) => {
                e.preventDefault();
                e.stopPropagation();
                this.scrollToBottom(true);
            }, { passive: false });
        }

        // MutationObserver：监听消息容器内容变化，自动检测是否需要显示按钮
        if (this.$container) {
            const observer = new MutationObserver(() => {
                this.autoScrollIfNeeded(false);
            });
            observer.observe(this.$container, { childList: true, subtree: true });
        }

        console.log('[ChatMessages] Initialized with scroll-to-bottom enhancement');
    },

    // ========== 处理滚动事件 ==========
    handleScroll() {
        if (!this.$chatMessages || !this.$scrollBtn) return;
        // 正在执行 scrollToBottom 动画时，不处理滚动事件（防止中间位置误判）
        if (this._isScrollingToBottom) return;

        const { scrollTop, scrollHeight, clientHeight } = this.$chatMessages;
        const distanceFromBottom = scrollHeight - scrollTop - clientHeight;

        this._isNearBottom = distanceFromBottom <= 150;

        if (this._isNearBottom) {
            // 回到底部 → 隐藏按钮，清除新内容标记
            this._hasNewContent = false;
            this.$scrollBtn.classList.remove('visible');
            this.$scrollBtn.classList.remove('has-new');
        } else {
            // 用户往上翻 → 显示回底部按钮
            this.$scrollBtn.classList.add('visible');
            if (this._hasNewContent) {
                this.$scrollBtn.classList.add('has-new');
            }
        }
    },

    // ========== 智能自动滚动（大厂标准交互） ==========
    // 如果用户在底部附近 → 自动滚动跟随新内容
    // 如果用户往上翻看 → 不打断，但显示"新消息"指示器
    autoScrollIfNeeded(smooth = false) {
        if (this._isNearBottom) {
            this.scrollToBottom(smooth);
        } else {
            // 用户在上方浏览，标记有新内容
            this._hasNewContent = true;
            if (this.$scrollBtn) {
                this.$scrollBtn.classList.add('visible', 'has-new');
            }
        }
    },

    // ========== 消息操作按钮 SVG 图标 ==========
    _icons: {
        copy: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1"/></svg>',
        copied: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6L9 17l-5-5"/></svg>',
        thumbsUp: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 9V5a3 3 0 00-3-3l-4 9v11h11.28a2 2 0 002-1.7l1.38-9a2 2 0 00-2-2.3H14z"/><path d="M7 22H4a2 2 0 01-2-2v-7a2 2 0 012-2h3"/></svg>',
        thumbsDown: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 15v4a3 3 0 003 3l4-9V2H5.72a2 2 0 00-2 1.7l-1.38 9a2 2 0 002 2.3H10z"/><path d="M17 2h2.67A2.31 2.31 0 0122 4v7a2.31 2.31 0 01-2.33 2H17"/></svg>',
        edit: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>',
        regenerate: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M23 4v6h-6"/><path d="M1 20v-6h6"/><path d="M3.51 9a9 9 0 0114.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0020.49 15"/></svg>',
    },

    // ========== 生成消息操作按钮 HTML ==========
    _getActionButtons(role, content) {
        const msgId = 'msg-' + Date.now() + '-' + Math.random().toString(36).substr(2, 6);

        if (role === 'user') {
            return `<div class="message-actions user-actions" data-msg-id="${msgId}">
                <button class="msg-action-btn" data-action="copy" title="复制">${this._icons.copy}<span class="copy-tooltip">已复制</span></button>
                <button class="msg-action-btn" data-action="edit" title="编辑">${this._icons.edit}</button>
            </div>`;
        } else {
            return `<div class="message-actions" data-msg-id="${msgId}">
                <button class="msg-action-btn" data-action="copy" title="复制">${this._icons.copy}<span class="copy-tooltip">已复制</span></button>
                <button class="msg-action-btn" data-action="thumbsup" title="有帮助">${this._icons.thumbsUp}</button>
                <button class="msg-action-btn" data-action="thumbsdown" title="没帮助">${this._icons.thumbsDown}</button>
                <button class="msg-action-btn" data-action="regenerate" title="重新生成">${this._icons.regenerate}</button>
            </div>`;
        }
    },

    // ========== 处理消息操作按钮点击 ==========
    _handleActionClick(e) {
        const btn = e.target.closest('.msg-action-btn');
        if (!btn) return;

        const action = btn.dataset.action;
        const wrapper = btn.closest('.message-wrapper');
        if (!wrapper) return;

        const bubble = wrapper.querySelector('.msg-bubble');
        const textContent = bubble ? bubble.textContent.trim() : '';

        switch (action) {
            case 'copy':
                this._copyToClipboard(textContent, btn);
                break;
            case 'edit':
                this._editMessage(textContent);
                break;
            case 'thumbsup':
                this._toggleFeedback(btn, 'thumbsup', wrapper);
                break;
            case 'thumbsdown':
                this._toggleFeedback(btn, 'thumbsdown', wrapper);
                break;
            case 'regenerate':
                this._regenerateMessage(wrapper);
                break;
        }
    },

    // ========== 复制到剪贴板 ==========
    async _copyToClipboard(text, btn) {
        try {
            await navigator.clipboard.writeText(text);
            // 切换为 ✓ 图标
            const originalIcon = btn.innerHTML;
            const tooltip = btn.querySelector('.copy-tooltip');
            btn.innerHTML = this._icons.copied + (tooltip ? '<span class="copy-tooltip show">已复制</span>' : '');
            btn.classList.add('active');

            setTimeout(() => {
                btn.innerHTML = originalIcon;
                btn.classList.remove('active');
            }, 2000);
        } catch (err) {
            // 降级方案
            const textarea = document.createElement('textarea');
            textarea.value = text;
            textarea.style.cssText = 'position:fixed;opacity:0';
            document.body.appendChild(textarea);
            textarea.select();
            document.execCommand('copy');
            document.body.removeChild(textarea);

            const tooltip = btn.querySelector('.copy-tooltip');
            if (tooltip) tooltip.classList.add('show');
            setTimeout(() => { if (tooltip) tooltip.classList.remove('show'); }, 2000);
        }
    },

    // ========== 编辑消息（填入输入框） ==========
    _editMessage(text) {
        const input = document.getElementById('chat-input');
        if (input) {
            input.value = text;
            input.focus();
            // 触发 input 事件以更新发送按钮状态
            input.dispatchEvent(new Event('input', { bubbles: true }));
            // 自动调整高度
            input.style.height = 'auto';
            input.style.height = Math.min(input.scrollHeight, 160) + 'px';
        }
    },

    // ========== 点赞/踩 反馈 ==========
    _toggleFeedback(btn, type, wrapper) {
        const actions = wrapper.querySelector('.message-actions');
        const upBtn = actions?.querySelector('[data-action="thumbsup"]');
        const downBtn = actions?.querySelector('[data-action="thumbsdown"]');

        if (btn.classList.contains('active')) {
            btn.classList.remove('active');
        } else {
            // 互斥：点赞时取消踩，反之亦然
            if (type === 'thumbsup') {
                downBtn?.classList.remove('active');
            } else {
                upBtn?.classList.remove('active');
            }
            btn.classList.add('active');
        }

        // TODO: 发送反馈到后端
        console.log(`[ChatMessages] 反馈: ${type}, 激活: ${btn.classList.contains('active')}`);
    },

    // ========== 重新生成（重发最后一条用户消息） ==========
    _regenerateMessage(wrapper) {
        // 找到最后一条用户消息
        const messages = window.ChatState?.state?.messages || [];
        let lastUserMsg = null;
        for (let i = messages.length - 1; i >= 0; i--) {
            if (messages[i].role === 'user') {
                lastUserMsg = messages[i].content;
                break;
            }
        }

        if (lastUserMsg && window.ChatInput?.sendMessage) {
            // 移除当前AI回复
            if (wrapper?.parentNode) {
                wrapper.parentNode.removeChild(wrapper);
            }
            // 从 state 中移除最后一条 assistant 消息
            if (messages.length > 0 && messages[messages.length - 1].role === 'assistant') {
                messages.pop();
            }
            // 重新发送
            window.ChatInput.sendMessage(lastUserMsg);
        } else {
            console.warn('[ChatMessages] 无法重新生成：找不到用户消息或发送方法');
        }
    },

    // ========== 添加普通消息 ==========
    addMessage(content, role, metadata = null) {
        if (!this.$container) return;

        const state = window.ChatPage?.state || {};

        // ⭐ 存入 state.messages 数组，用于持久化
        if (window.ChatState?.state?.messages) {
            window.ChatState.state.messages.push({
                role: role,
                content: content,
                metadata: metadata,  // ⭐ 保存 metadata
                timestamp: new Date().toISOString()
            });
        }

        // ⭐ 如果是 system 消息且有 metadata，不显示消息气泡（只用于数据存储）
        if (role === 'system' && metadata) {
            console.log('[ChatMessages] System 消息已保存，不显示:', metadata.type);
            return;
        }

        const messageDiv = document.createElement('div');
        messageDiv.className = `message-fade-in message-wrapper flex gap-3 ${role === 'user' ? 'flex-row-reverse' : ''}`;

        // 用户头像：显示名字首字（转义防 XSS）
        const rawName = state.userName || '我';
        const userInitial = this._escapeHtml(rawName.charAt(0));
        const safeUserName = this._escapeHtml(rawName);
        const avatar = role === 'user'
            ? `<div class="flex flex-col items-center gap-1">
                 <div class="w-8 h-8 rounded-full bg-accent-blue flex items-center justify-center text-sm font-medium">${userInitial}</div>
                 <span class="text-xs text-gray-500">${safeUserName}</span>
               </div>`
            : ChatUI.avatar();

        const bubbleClass = role === 'user'
            ? 'bg-accent-blue/20 rounded-2xl rounded-tr-sm'
            : 'bg-white/5 rounded-2xl rounded-tl-sm';

        // 简单 Markdown 转换
        const html = this.parseMarkdown(content);

        // 操作按钮
        const actionButtons = this._getActionButtons(role, content);

        // ⭐ 思考耗时标签 (Gemini 风格)
        let durationBadge = '';
        if (role === 'assistant' && metadata?.thinkingDuration && metadata.thinkingDuration > 0) {
            const dur = metadata.thinkingDuration;
            const formatted = dur < 10 ? `${dur.toFixed(1)}s` : `${dur.toFixed(0)}s`;
            durationBadge = `<div class="thinking-duration-badge" title="思考耗时 ${formatted}">⚡ ${formatted}</div>`;
        }

        messageDiv.innerHTML = `
            ${avatar}
            <div class="flex flex-col ${role === 'user' ? 'items-end' : 'items-start'}">
                ${durationBadge}
                <div class="msg-bubble max-w-3xl ${bubbleClass} px-4 py-3 text-sm leading-relaxed">
                    ${html}
                </div>
                ${actionButtons}
            </div>
        `;

        // 绑定操作按钮事件
        messageDiv.addEventListener('click', (e) => this._handleActionClick(e));

        this.$container.appendChild(messageDiv);
        this.scrollToBottom();
    },

    // ========== 添加 HTML 消息 ==========
    addMessageHTML(html, role) {
        if (!this.$container) return;

        // ⭐ 存入 state.messages 数组，用于持久化（简化存储HTML内容）
        if (window.ChatState?.state?.messages) {
            window.ChatState.state.messages.push({
                role: role,
                content: '[HTML消息]',  // HTML 消息简化存储
                html: html,
                timestamp: new Date().toISOString()
            });
        }

        const messageDiv = document.createElement('div');
        messageDiv.className = `message-fade-in message-wrapper flex gap-3 ${role === 'user' ? 'flex-row-reverse' : ''}`;

        // 操作按钮
        const actionButtons = this._getActionButtons(role, html);

        messageDiv.innerHTML = `
            ${ChatUI.avatar()}
            <div class="flex flex-col items-start">
                <div class="msg-bubble max-w-4xl bg-white/5 rounded-2xl rounded-tl-sm px-4 py-3 text-sm leading-relaxed">
                    ${html}
                </div>
                ${actionButtons}
            </div>
        `;

        // 绑定操作按钮事件
        messageDiv.addEventListener('click', (e) => this._handleActionClick(e));

        this.$container.appendChild(messageDiv);
        this.scrollToBottom();
    },

    // ========== HTML 实体转义（防 XSS）==========
    _escapeHtml(text) {
        return String(text)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    },

    // ========== 安全化链接 href（防 javascript: 注入）==========
    _sanitizeHref(url) {
        const trimmed = (url || '').trim();
        // 只允许 https://, http:// 或以单个 / 开头的相对路径
        if (/^https?:\/\//i.test(trimmed) || /^\/[^/]/.test(trimmed) || trimmed === '/') {
            return trimmed;
        }
        return '#';
    },

    // ========== 行内 Markdown（粗体/斜体/行内代码/链接）==========
    // 注意：传入的 text 必须已是 HTML 转义后的内容
    _parseInline(text) {
        return text
            // 粗体
            .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
            // 斜体（避免吃掉粗体残留的单星）
            .replace(/(^|[^*])\*([^*\n]+?)\*(?!\*)/g, '$1<em>$2</em>')
            // 行内代码
            .replace(/`([^`]+)`/g, '<code class="bg-white/10 px-1 rounded">$1</code>')
            // 链接（href 单独校验，防 javascript: 协议注入）
            .replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, t, href) => {
                const safeHref = this._sanitizeHref(href);
                return `<a href="${safeHref}" class="text-blue-400 hover:underline" target="_blank" rel="noopener noreferrer">${t}</a>`;
            });
    },

    // ========== Markdown 解析（支持表格/标题/列表/引用）==========
    parseMarkdown(content) {
        if (!content) return '';

        // ⚠️ 先转义 HTML 实体，防止内嵌 HTML 注入
        const escaped = this._escapeHtml(content);
        const lines = escaped.split('\n');
        const out = [];
        let i = 0;

        // 表格分隔行：|---|---| 或 :---:|:--- 等
        const isTableSep = (s) =>
            /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)+\|?\s*$/.test(s);
        // 拆分表格行 -> 单元格数组（去掉首尾空单元格）
        const splitRow = (s) => {
            let cells = s.trim().replace(/^\|/, '').replace(/\|$/, '').split('|');
            return cells.map((c) => c.trim());
        };

        while (i < lines.length) {
            const line = lines[i];
            const trimmed = line.trim();

            // —— 表格：当前行含 | 且下一行是分隔行 ——
            if (line.indexOf('|') !== -1 && i + 1 < lines.length && isTableSep(lines[i + 1])) {
                const header = splitRow(line);
                i += 2; // 跳过表头 + 分隔行
                const rows = [];
                while (i < lines.length && lines[i].indexOf('|') !== -1 && lines[i].trim() !== '') {
                    rows.push(splitRow(lines[i]));
                    i++;
                }
                const thead = '<tr>' + header.map((c) => `<th>${this._parseInline(c)}</th>`).join('') + '</tr>';
                const tbody = rows.map((r) => '<tr>' + r.map((c) => `<td>${this._parseInline(c)}</td>`).join('') + '</tr>').join('');
                out.push(`<div class="md-table-wrap"><table class="md-table"><thead>${thead}</thead><tbody>${tbody}</tbody></table></div>`);
                continue;
            }

            // —— 标题 ### / ## / # ——
            const h = trimmed.match(/^(#{1,4})\s+(.*)$/);
            if (h) {
                const level = h[1].length;
                const sizes = { 1: 'text-lg', 2: 'text-base', 3: 'text-sm', 4: 'text-sm' };
                out.push(`<div class="md-heading font-semibold mt-2 mb-1 ${sizes[level]}">${this._parseInline(h[2])}</div>`);
                i++;
                continue;
            }

            // —— 无序列表（连续 - / * / • 开头）——
            if (/^[-*•]\s+/.test(trimmed)) {
                const items = [];
                while (i < lines.length && /^[-*•]\s+/.test(lines[i].trim())) {
                    items.push(`<li>${this._parseInline(lines[i].trim().replace(/^[-*•]\s+/, ''))}</li>`);
                    i++;
                }
                out.push(`<ul class="md-ul list-disc pl-5 my-1 space-y-0.5">${items.join('')}</ul>`);
                continue;
            }

            // —— 有序列表（连续 1. 2. 开头）——
            if (/^\d+\.\s+/.test(trimmed)) {
                const items = [];
                while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
                    items.push(`<li>${this._parseInline(lines[i].trim().replace(/^\d+\.\s+/, ''))}</li>`);
                    i++;
                }
                out.push(`<ol class="md-ol list-decimal pl-5 my-1 space-y-0.5">${items.join('')}</ol>`);
                continue;
            }

            // —— 引用块（转义后 > 变成 &gt;）——
            if (/^&gt;\s?/.test(trimmed)) {
                out.push(`<div class="md-quote border-l-2 border-white/20 pl-3 my-1 text-gray-300">${this._parseInline(trimmed.replace(/^&gt;\s?/, ''))}</div>`);
                i++;
                continue;
            }

            // —— 分割线 ——
            if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
                out.push('<hr class="my-2 border-white/10">');
                i++;
                continue;
            }

            // —— 空行 ——
            if (trimmed === '') {
                out.push('<div class="md-gap" style="height:6px"></div>');
                i++;
                continue;
            }

            // —— 普通段落 ——
            out.push(`<div>${this._parseInline(line)}</div>`);
            i++;
        }

        return out.join('');
    },

    // ========== 打字机效果 ==========
    async typewriterEffect(content, role, delay = 30) {
        if (!this.$container) return;

        const state = window.ChatPage?.state || {};
        const messageDiv = document.createElement('div');
        messageDiv.className = 'message-fade-in message-wrapper flex gap-3';

        // 操作按钮（打字完成后显示）
        const twId = 'tw-' + Date.now();

        // Jenny头像
        messageDiv.innerHTML = `
            ${ChatUI.avatar()}
            <div class="flex flex-col items-start">
                <div id="typewriter-bubble" class="msg-bubble max-w-3xl bg-white/5 rounded-2xl rounded-tl-sm px-4 py-3 text-sm leading-relaxed">
                    <span id="typewriter-content"></span>
                    <span id="typewriter-cursor" class="animate-pulse">▌</span>
                </div>
                <div id="${twId}" class="message-actions" style="opacity:0;pointer-events:none;"></div>
            </div>
        `;

        // 绑定操作按钮事件
        messageDiv.addEventListener('click', (e) => this._handleActionClick(e));

        this.$container.appendChild(messageDiv);
        this.scrollToBottom();

        const contentSpan = document.getElementById('typewriter-content');
        const cursorSpan = document.getElementById('typewriter-cursor');

        // 逐字显示
        let i = 0;
        while (i < content.length) {
            contentSpan.textContent += content[i];
            i++;
            this.scrollToBottom();
            await new Promise(r => setTimeout(r, delay));
        }

        // 移除光标
        cursorSpan?.remove();

        // 最终解析 Markdown
        contentSpan.innerHTML = this.parseMarkdown(content);

        // 显示操作按钮
        const twActions = document.getElementById(twId);
        if (twActions) {
            twActions.innerHTML = this._getActionButtons('assistant', content).replace(/<div[^>]*>/, '').replace(/<\/div>$/, '');
            twActions.style.opacity = '';
            twActions.style.pointerEvents = '';
        }
    },

    // ========== 滚动到底部 ==========
    scrollToBottom(smooth = false) {
        if (this.$chatMessages) {
            // 重置状态：到底部就意味着看到了所有内容
            this._isNearBottom = true;
            this._hasNewContent = false;

            // 立即隐藏按钮（不等 handleScroll）
            if (this.$scrollBtn) {
                this.$scrollBtn.classList.remove('visible');
                this.$scrollBtn.classList.remove('has-new');
            }

            if (smooth) {
                // 标记动画锁，防止 handleScroll 在中间位置误判
                this._isScrollingToBottom = true;
                this.$chatMessages.scrollTo({
                    top: this.$chatMessages.scrollHeight,
                    behavior: 'smooth'
                });
                // 兜底：600ms 后解除动画锁（防止 scrollend 未触发）
                setTimeout(() => {
                    this._isScrollingToBottom = false;
                    this.handleScroll();
                }, 600);
            } else {
                this.$chatMessages.scrollTop = this.$chatMessages.scrollHeight;
            }
        }
    },

    // ========== 清空消息 ==========
    clear() {
        if (this.$container) {
            this.$container.innerHTML = '';
        }
    },

    // ========== 添加系统消息 ==========
    addSystemMessage(content) {
        if (!this.$container) return;

        const messageDiv = document.createElement('div');
        messageDiv.className = 'text-center text-gray-500 text-sm py-2';
        messageDiv.textContent = content;
        this.$container.appendChild(messageDiv);
        this.scrollToBottom();
    },

    // ========== 添加错误消息 ==========
    addErrorMessage(content) {
        if (!this.$container) return;

        const messageDiv = document.createElement('div');
        messageDiv.className = 'message-fade-in flex gap-3';
        const safeErrContent = this._escapeHtml(content);
        messageDiv.innerHTML = `
            <div class="flex flex-col items-center gap-1">
                <div class="w-8 h-8 rounded-full bg-red-500/20 flex items-center justify-center text-sm">❌</div>
                <span class="text-xs text-gray-500">系统</span>
            </div>
            <div class="max-w-3xl bg-red-500/10 border border-red-500/30 rounded-2xl rounded-tl-sm px-4 py-3 text-sm leading-relaxed text-red-300">
                ${safeErrContent}
            </div>
        `;
        this.$container.appendChild(messageDiv);
        this.scrollToBottom();
    },

    // ========== 添加成功消息 ==========
    addSuccessMessage(content) {
        if (!this.$container) return;

        const messageDiv = document.createElement('div');
        messageDiv.className = 'message-fade-in flex gap-3';
        messageDiv.innerHTML = `
            <div class="flex flex-col items-center gap-1">
                <div class="w-8 h-8 rounded-full bg-green-500/20 flex items-center justify-center text-sm">✅</div>
                <span class="text-xs text-gray-500">系统</span>
            </div>
            <div class="max-w-3xl bg-green-500/10 border border-green-500/30 rounded-2xl rounded-tl-sm px-4 py-3 text-sm leading-relaxed text-green-300">
                ${this._escapeHtml(content)}
            </div>
        `;
        this.$container.appendChild(messageDiv);
        this.scrollToBottom();
    },

    // ========== 移除最后一条消息 ==========
    removeLastMessage() {
        if (this.$container && this.$container.lastElementChild) {
            this.$container.removeChild(this.$container.lastElementChild);
        }
    },

    // ========== 更新最后一条消息内容 ==========
    updateLastMessage(content) {
        if (this.$container && this.$container.lastElementChild) {
            const bubble = this.$container.lastElementChild.querySelector('.msg-bubble')
                || this.$container.lastElementChild.querySelector('.max-w-3xl');
            if (bubble) {
                bubble.innerHTML = this.parseMarkdown(content);
            }
        }
    },

    // ────────────────────────────────────────────────────────────────────
    // P2: addBotCard —— 无 msg-bubble 包装的机器人卡片注入
    //
    // 与 addMessageHTML 的区别：不套 msg-bubble 外层，innerHtml 直接作为
    // avatar 的兄弟节点放入外框，适合结构化卡片（pipeline/result/clean 结果）。
    //
    // 用法：ChatMessages.addBotCard(innerHtml)
    //       ChatMessages.addBotCard(innerHtml, { id: 'my-card', avatar: { variant: 'warning' } })
    // ────────────────────────────────────────────────────────────────────
    addBotCard(innerHtml, opts) {
        if (!this.$container) return;
        const o = opts || {};

        // ⭐ 不再存 [卡片消息] 占位符到 state.messages
        // 卡片数据由 metadata (file_upload / task_completed 等) 驱动重建
        // 存占位符会导致历史恢复时显示无意义的 "[卡片消息]" 文本气泡

        const cardId = o.id ? ` id="${o.id}"` : '';
        const messageDiv = document.createElement('div');
        messageDiv.className = 'message-fade-in message-wrapper flex gap-3';
        messageDiv.innerHTML = ChatUI.avatar(o.avatar || {}) + innerHtml;

        this.$container.appendChild(messageDiv);
        this.scrollToBottom();
    },
};

// ========== 全局函数（向后兼容） ==========
window.addMessage = (content, role) => ChatMessages.addMessage(content, role);
window.addMessageHTML = (html, role) => ChatMessages.addMessageHTML(html, role);
window.addBotCard = (innerHtml, opts) => ChatMessages.addBotCard(innerHtml, opts);
window.scrollToBottom = (smooth = true) => ChatMessages.scrollToBottom(smooth);
window.autoScrollIfNeeded = (smooth = false) => ChatMessages.autoScrollIfNeeded(smooth);

// ========== 暴露到全局 ==========
if (typeof window !== 'undefined') {
    window.ChatMessages = ChatMessages;
}
