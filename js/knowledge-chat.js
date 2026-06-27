/**
 * knowledge-chat.js — 知识库聊天面板 + 拖拽调整 + QA搜索
 * =========================================================
 * 职责: 右侧聊天面板交互 / 分割条拖拽 / 12366&会计实务搜索
 * 依赖: knowledge-app.js (KnowledgeApp 全局对象)
 */

(function () {
    'use strict';

    let chatPanelOpen = true;
    let chatMsgCounter = 0;

    // ── 初始化 ───────────────────────────────
    function initChat() {
        initResize();
        initChatInput();
        checkAuth();
    }

    // ── 拖拽分割条 ──────────────────────────
    function initResize() {
        const handle = document.getElementById('kb-resize-handle');
        const panel = document.getElementById('kb-chat-panel');
        if (!handle || !panel) return;

        let dragging = false;
        let startX = 0;
        let startW = 0;

        handle.addEventListener('mousedown', (e) => {
            dragging = true;
            startX = e.clientX;
            startW = panel.offsetWidth;
            handle.classList.add('dragging');
            document.body.style.cursor = 'col-resize';
            document.body.style.userSelect = 'none';
            e.preventDefault();
        });

        document.addEventListener('mousemove', (e) => {
            if (!dragging) return;
            const dx = startX - e.clientX;
            const newW = Math.max(260, Math.min(window.innerWidth * 0.5, startW + dx));
            panel.style.width = newW + 'px';
        });

        document.addEventListener('mouseup', () => {
            if (!dragging) return;
            dragging = false;
            handle.classList.remove('dragging');
            document.body.style.cursor = '';
            document.body.style.userSelect = '';
        });
    }

    // ── 聊天面板开关 ─────────────────────────
    function toggleChat() {
        const panel = document.getElementById('kb-chat-panel');
        const handle = document.getElementById('kb-resize-handle');
        chatPanelOpen = !chatPanelOpen;
        panel.style.display = chatPanelOpen ? 'flex' : 'none';
        handle.style.display = chatPanelOpen ? '' : 'none';
    }

    // ── 登录检查 ─────────────────────────────
    function checkAuth() {
        const token = localStorage.getItem('access_token');
        const loginPrompt = document.getElementById('kb-chat-login-prompt');
        const inputWrap = document.getElementById('kb-chat-input-wrap');
        const welcome = document.querySelector('.kb-chat-welcome');
        if (!token) {
            if (loginPrompt) loginPrompt.style.display = '';
            if (inputWrap) inputWrap.style.display = 'none';
            // 显示登录提示
            if (welcome) {
                const tip = welcome.querySelector('.kb-chat-login-tip');
                if (!tip) {
                    const p = document.createElement('p');
                    p.className = 'kb-chat-login-tip';
                    p.style.cssText = 'color:#4b5563;font-size:12px;margin-top:8px';
                    p.textContent = '需要登录后才能使用问答功能';
                    welcome.appendChild(p);
                }
            }
        } else {
            if (loginPrompt) loginPrompt.style.display = 'none';
            if (inputWrap) inputWrap.style.display = '';
            // 隐藏登录提示
            if (welcome) {
                const tip = welcome.querySelector('.kb-chat-login-tip');
                if (tip) tip.remove();
            }
        }
    }

    // ── 聊天输入 ─────────────────────────────
    function initChatInput() {
        const input = document.getElementById('kb-chat-input');
        if (!input) return;
        input.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                sendChatMessage();
            }
        });
    }

    async function sendChatMessage() {
        const input = document.getElementById('kb-chat-input');
        const message = (input?.value || '').trim();
        if (!message) return;

        const token = localStorage.getItem('access_token');
        if (!token) {
            checkAuth();
            return;
        }

        appendMsg('user', message);
        input.value = '';
        const assistantId = appendMsg('assistant', '');
        setMsgLoading(assistantId, true);

        try {
            const res = await fetch('/api/chat/intent', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': 'Bearer ' + token,
                },
                body: JSON.stringify({
                    message: message,
                    context: { source: 'knowledge_chat' },
                }),
            });

            if (res.status === 401) {
                localStorage.removeItem('access_token');
                checkAuth();
                setMsgContent(assistantId, '登录已过期，请重新登录。');
                return;
            }

            if (!res.ok) {
                const errData = await res.json().catch(() => null);
                if (res.status === 429) {
                    setMsgContent(assistantId, errData?.message || '今日对话次数已用完，明天再来吧。');
                } else {
                    setMsgContent(assistantId, '请求失败，请稍后重试。');
                }
                setMsgLoading(assistantId, false);
                return;
            }

            // JSON response
            const contentType = res.headers.get('content-type') || '';
            if (contentType.includes('application/json')) {
                const data = await res.json();
                setMsgContent(assistantId, data.response || data.content || data.text || '暂无回复');
                setMsgLoading(assistantId, false);
                return;
            }

            // Handle streaming SSE response
            const reader = res.body.getReader();
            const decoder = new TextDecoder();
            let buffer = '';
            let fullText = '';

            while (true) {
                const { done, value } = await reader.read();
                if (done) break;
                buffer += decoder.decode(value, { stream: true });
                const lines = buffer.split('\n');
                buffer = lines.pop();

                for (const line of lines) {
                    if (line.startsWith('data: ')) {
                        const data = line.slice(6);
                        if (data === '[DONE]') continue;
                        try {
                            const parsed = JSON.parse(data);
                            if (parsed.content) {
                                fullText += parsed.content;
                                setMsgContent(assistantId, fullText);
                            } else if (parsed.text) {
                                fullText += parsed.text;
                                setMsgContent(assistantId, fullText);
                            }
                        } catch (_) {
                            // Plain text fallback
                            if (data.trim()) {
                                fullText += data;
                                setMsgContent(assistantId, fullText);
                            }
                        }
                    }
                }
            }

            setMsgLoading(assistantId, false);
            if (!fullText) {
                setMsgContent(assistantId, '暂时无法回答，请稍后重试。');
            }

        } catch (err) {
            setMsgLoading(assistantId, false);
            setMsgContent(assistantId, '网络错误，请检查连接。');
        }
    }

    function appendMsg(role, content) {
        const container = document.getElementById('kb-chat-messages');
        const id = 'chat-msg-' + (++chatMsgCounter);
        const div = document.createElement('div');
        div.id = id;
        div.className = 'kb-chat-msg kb-chat-msg-' + role;
        div.innerHTML = `<div class="kb-chat-msg-avatar">${role === 'user' ? '👤' : '🤖'}</div>` +
            `<div class="kb-chat-msg-body">${escapeHtml(content)}</div>`;
        container.appendChild(div);
        container.scrollTop = container.scrollHeight;
        return id;
    }

    function setMsgContent(id, text) {
        const el = document.getElementById(id);
        if (!el) return;
        const body = el.querySelector('.kb-chat-msg-body');
        if (body) body.innerHTML = simpleMarkdown(text);
        const container = document.getElementById('kb-chat-messages');
        if (container) container.scrollTop = container.scrollHeight;
    }

    function setMsgLoading(id, loading) {
        const el = document.getElementById(id);
        if (!el) return;
        if (loading) {
            el.classList.add('loading');
            const body = el.querySelector('.kb-chat-msg-body');
            if (body && !body.textContent.trim()) {
                body.innerHTML = '<span class="kb-chat-typing">思考中...</span>';
            }
        } else {
            el.classList.remove('loading');
        }
    }

    function simpleMarkdown(text) {
        if (!text) return '';
        return escapeHtml(text)
            .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
            .replace(/\n/g, '<br>');
    }

    function escapeHtml(str) {
        const div = document.createElement('div');
        div.textContent = str;
        return div.innerHTML;
    }

    // ── QA 搜索 ─────────────────────────────
    let qaDebounceTimer = null;
    let currentQASource = '';

    function showQAView(source, title) {
        currentQASource = source;
        document.getElementById('kb-home').style.display = 'none';
        document.getElementById('kb-article-wrap').style.display = 'none';
        document.getElementById('kb-qa-view').style.display = '';
        document.getElementById('kb-qa-title').textContent = title;
        document.getElementById('kb-qa-input').value = '';
        document.getElementById('kb-qa-results').innerHTML =
            '<div style="text-align:center;padding:30px;color:#4b5563"><div class="kb-loading-spinner" style="margin:0 auto 8px"></div>加载热门问答...</div>';
        // 隐藏 TOC sidebar
        const tocSidebar = document.getElementById('kb-toc-sidebar');
        if (tocSidebar) tocSidebar.style.display = 'none';

        // Bind search
        const input = document.getElementById('kb-qa-input');
        input.oninput = () => {
            clearTimeout(qaDebounceTimer);
            qaDebounceTimer = setTimeout(() => searchQA(input.value.trim()), 300);
        };
        input.onkeydown = (e) => {
            if (e.key === 'Enter') {
                e.preventDefault();
                clearTimeout(qaDebounceTimer);
                searchQA(input.value.trim());
            }
        };
        input.focus();

        // Update breadcrumb
        const bc = document.getElementById('kb-breadcrumb');
        if (bc) {
            bc.innerHTML = `<a href="/knowledge/" onclick="event.preventDefault();location.hash=''">首页</a><span class="kb-bc-sep">›</span><span class="kb-bc-current">${escapeHtml(title)}</span>`;
        }

        // 加载默认热门问答
        loadDefaultQA(source);
    }

    async function loadDefaultQA(source) {
        const defaultQueries = {
            '12366': '增值税',
            'cas_case': '收入',
            'cyw': '收入确认',
        };
        const query = defaultQueries[source] || '会计';
        try {
            const res = await fetch(`/api/knowledge/qa/search?q=${encodeURIComponent(query)}&source=${source}&size=20`);
            if (!res.ok) throw new Error('加载失败');
            const data = await res.json();
            const input = document.getElementById('kb-qa-input');
            // 仅在输入框为空时渲染（用户可能已开始搜索）
            if (input && input.value.trim()) return;
            renderQAResults(data, source);
        } catch (_) {
            const results = document.getElementById('kb-qa-results');
            if (results) {
                results.innerHTML = '<div style="text-align:center;padding:40px;color:#4b5563;font-size:13px">输入关键词开始搜索</div>';
            }
        }
    }

    function formatQAText(text) {
        return escapeHtml(text).replace(/\n/g, '<br>');
    }

    function renderQAResults(data, source) {
        const results = document.getElementById('kb-qa-results');
        if (!data.items || data.items.length === 0) {
            results.innerHTML = '<div style="text-align:center;padding:40px;color:#4b5563;font-size:13px">未找到相关结果</div>';
            return;
        }

        let html = `<div style="padding:8px 0;color:#6b7280;font-size:12px">共 ${data.total.toLocaleString()} 条记录</div>`;
        for (const item of data.items) {
            if (source === '12366') {
                html += `<div class="kb-qa-item">
                    <div class="kb-qa-item-q">
                        <svg style="width:14px;height:14px;color:#60a5fa;flex-shrink:0;margin-top:2px" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8.228 9c.549-1.165 2.03-2 3.772-2 2.21 0 4 1.343 4 3 0 1.4-1.278 2.575-3.006 2.907-.542.104-.994.54-.994 1.093m0 3h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>
                        <span>${escapeHtml(item.question)}</span>
                    </div>
                    <div class="kb-qa-item-a">${formatQAText(item.answer)}</div>
                    <div class="kb-qa-item-meta">${escapeHtml(item.region || '')} · ${escapeHtml(item.time || '')}</div>
                </div>`;
            } else if (source === 'cyw') {
                html += `<div class="kb-qa-item">
                    <div class="kb-qa-item-q">
                        <svg style="width:14px;height:14px;color:#a78bfa;flex-shrink:0;margin-top:2px" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8.228 9c.549-1.165 2.03-2 3.772-2 2.21 0 4 1.343 4 3 0 1.4-1.278 2.575-3.006 2.907-.542.104-.994.54-.994 1.093m0 3h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>
                        <span>${escapeHtml(item.question)}</span>
                    </div>
                    <div class="kb-qa-item-a">${formatQAText(item.answer)}</div>
                    <div class="kb-qa-item-meta">${escapeHtml(item.topic || '')}${item.year ? ' · ' + item.year : ''}</div>
                </div>`;
            } else {
                const pid = item.page_id;
                html += `<div class="kb-qa-item" style="cursor:pointer" onclick="KnowledgeApp.navigateTo('${pid}')">
                    <div class="kb-qa-item-q">${escapeHtml(item.title)}</div>
                    <div class="kb-qa-item-a">${formatQAText(item.text)}</div>
                </div>`;
            }
        }
        results.innerHTML = html;
    }

    async function searchQA(query) {
        const results = document.getElementById('kb-qa-results');
        if (!query || query.length < 1) {
            // 空搜索 → 加载默认
            loadDefaultQA(currentQASource);
            return;
        }

        results.innerHTML = '<div style="text-align:center;padding:30px;color:#4b5563"><div class="kb-loading-spinner" style="margin:0 auto 8px"></div>搜索中...</div>';

        try {
            const res = await fetch(`/api/knowledge/qa/search?q=${encodeURIComponent(query)}&source=${currentQASource}&size=30`);
            if (!res.ok) throw new Error('搜索失败');
            const data = await res.json();
            renderQAResults(data, currentQASource);
        } catch (err) {
            results.innerHTML = `<div style="text-align:center;padding:40px;color:#ef4444;font-size:13px">搜索出错: ${escapeHtml(err.message)}</div>`;
        }
    }

    // ── 公开 API ─────────────────────────────
    window.KnowledgeChat = {
        init: initChat,
        toggleChat,
        sendChatMessage,
        showQAView,
        checkAuth,
    };

    // 延迟初始化（等 DOM 就绪）
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initChat);
    } else {
        setTimeout(initChat, 100);
    }

})();
