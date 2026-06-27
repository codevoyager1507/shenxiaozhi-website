/**
 * knowledge-app.js — 知识库 SPA 主模块
 * =============================================
 * 职责: hash路由 / 导航树渲染 / 文章加载 / 面包屑 / TOC
 * 依赖: knowledge-search.js (搜索模块)
 */

(function () {
    'use strict';

    // ── 状态 ─────────────────────────────────
    let tocData = null;       // toc.json 完整导航树
    let articlesIndex = null; // articles.json 文章索引
    let contentCache = {};    // 已加载的 HTML 片段缓存
    let currentPageId = null;

    // ── 分类图标 ─────────────────────────────
    const CATEGORY_ICONS = {
        '会计': '📖',
        '审计': '🛡️',
        '证券与监管': '🏛️',
        '内控': '🔒',
        '法律法规': '⚖️',
        '实务': '💼',
        '其他': '📄',
        '12366税务问答': '📞',
        '会计实务问答': '💬',
        '资料下载': '📥',
    };

    const CATEGORY_COLORS = {
        '会计': 'rgba(59,130,246,0.15)',
        '审计': 'rgba(16,185,129,0.15)',
        '证券与监管': 'rgba(168,85,247,0.15)',
        '内控': 'rgba(245,158,11,0.15)',
        '法律法规': 'rgba(244,63,94,0.15)',
        '实务': 'rgba(6,182,212,0.15)',
        '12366税务问答': 'rgba(234,88,12,0.15)',
        '会计实务问答': 'rgba(147,51,234,0.15)',
        '资料下载': 'rgba(100,116,139,0.15)',
    };

    // ── 初始化 ───────────────────────────────
    async function init() {
        try {
            // 并行加载数据
            const [tocRes, articlesRes] = await Promise.all([
                fetch('/knowledge/data/toc.json'),
                fetch('/knowledge/data/articles.json'),
            ]);

            if (!tocRes.ok || !articlesRes.ok) {
                throw new Error('数据加载失败');
            }

            tocData = await tocRes.json();
            articlesIndex = await articlesRes.json();

            // 渲染导航树
            renderNavTree();

            // 渲染首页卡片
            renderHomeCards();

            // 渲染分类标签栏
            renderCategoryTabs();

            // 监听 hash 变化
            window.addEventListener('hashchange', handleRoute);

            // 初始路由
            handleRoute();

            // 监听滚动 → TOC 高亮
            const contentBody = document.getElementById('kb-content-body');
            if (contentBody) {
                contentBody.addEventListener('scroll', debounce(updateTocHighlight, 80));
            }

        } catch (err) {
            console.error('[KnowledgeApp] 初始化失败:', err);
            document.getElementById('kb-nav-tree').innerHTML =
                '<div class="kb-empty"><div class="kb-empty-icon">❌</div><div class="kb-empty-text">加载失败，请刷新重试</div></div>';
        }
    }

    // ── 路由处理 ─────────────────────────────
    function handleRoute() {
        const hash = location.hash.replace('#/', '').replace('#', '');

        if (!hash) {
            showHome();
            return;
        }

        // 忽略非 page_id 的 hash（如 heading anchor s0/s1/s2）
        if (/^s\d+$/.test(hash) || hash.length < 4) {
            return;
        }

        // hash = page_id (如 page_10_html)
        loadArticle(hash);
    }

    function showHome() {
        currentPageId = null;
        document.getElementById('kb-home').style.display = '';
        document.getElementById('kb-article-wrap').style.display = 'none';
        const qaView = document.getElementById('kb-qa-view');
        if (qaView) qaView.style.display = 'none';
        const tocSidebar = document.getElementById('kb-toc-sidebar');
        if (tocSidebar) tocSidebar.style.display = 'none';

        // 首页时隐藏面包屑，显示分类标签栏
        document.getElementById('kb-breadcrumb').style.display = 'none';
        const tabsEl = document.getElementById('kb-category-tabs');
        if (tabsEl) tabsEl.style.display = '';

        // 清除导航激活
        clearNavActive();

        document.title = '知识库 — 审小智 OpenCPAi';
    }

    async function loadArticle(pageId) {
        const articleWrap = document.getElementById('kb-article-wrap');
        const articleEl = document.getElementById('kb-article');
        const home = document.getElementById('kb-home');
        const qaView = document.getElementById('kb-qa-view');

        // 切换显示
        home.style.display = 'none';
        articleWrap.style.display = '';
        if (qaView) qaView.style.display = 'none';

        // 查找文章元数据
        const meta = articlesIndex?.find(a => a.page_id === pageId);
        const title = meta?.title || pageId;

        // 加载 HTML 片段
        let htmlContent = contentCache[pageId];
        if (!htmlContent) {
            articleEl.innerHTML = '<div class="kb-loading"><div class="kb-loading-spinner"></div><div>加载中...</div></div>';

            try {
                const res = await fetch(`/knowledge/content/${pageId}.html`);
                if (!res.ok) throw new Error(window.utils.friendlyHttpError(res.status));
                htmlContent = await res.text();
                contentCache[pageId] = htmlContent;
            } catch (err) {
                articleEl.innerHTML =
                    '<div class="kb-empty"><div class="kb-empty-icon">📄</div>' +
                    '<div class="kb-empty-text">文档未找到</div>' +
                    '<div style="margin-top:12px;font-size:13px;color:#9ca3af">' + pageId + '</div></div>';
                const tocSidebar = document.getElementById('kb-toc-sidebar');
                if (tocSidebar) tocSidebar.style.display = 'none';
                return;
            }
        }

        // 渲染文章
        const docTypeLabel = meta?.doc_type ? getDocTypeLabel(meta.doc_type) : '';
        const textLen = meta?.text_length || 0;
        const readMin = Math.max(1, Math.ceil(textLen / 300));

        let metaHtml = '';
        if (docTypeLabel || textLen) {
            metaHtml = '<div class="kb-article-stats">';
            if (docTypeLabel) {
                metaHtml += `<span class="kb-meta-tag">${docTypeLabel}</span>`;
            }
            if (textLen) {
                metaHtml += `<span class="kb-stat"><svg fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"/></svg>约 ${textLen.toLocaleString()} 字</span>`;
                metaHtml += `<span class="kb-stat"><svg fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>约 ${readMin} 分钟</span>`;
            }
            metaHtml += '</div>';
        }

        articleEl.innerHTML =
            `<h1>${escapeHtml(title)}</h1>` +
            metaHtml +
            htmlContent;

        currentPageId = pageId;

        // 文章页显示面包屑，隐藏分类标签栏
        document.getElementById('kb-breadcrumb').style.display = '';
        const tabsEl = document.getElementById('kb-category-tabs');
        if (tabsEl) tabsEl.style.display = 'none';

        renderBreadcrumb(pageId, title, meta);

        // 右侧 TOC
        renderArticleToc(articleEl);

        // 高亮导航
        highlightNav(pageId);

        // 滚动到顶部
        document.getElementById('kb-content-body').scrollTop = 0;

        document.title = `${title} — 知识库`;
    }

    // ── 导航树渲染 ───────────────────────────
    function renderNavTree() {
        const container = document.getElementById('kb-nav-tree');
        if (!tocData) return;

        let html = '';
        for (const cat of tocData) {
            html += renderCategory(cat);
        }
        container.innerHTML = html;
    }

    function renderCategory(cat) {
        const icon = CATEGORY_ICONS[cat.name] || '📂';
        const childrenHtml = (cat.children || []).map(c => renderNavNode(c, 0)).join('');

        return `
            <div class="kb-nav-category" data-cat="${cat.id}">
                <button class="kb-nav-category-btn" onclick="KnowledgeApp.toggleCategory(this)">
                    <svg class="kb-chevron" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7"/>
                    </svg>
                    <span>${icon}</span>
                    <span>${cat.name}</span>
                </button>
                <div class="kb-nav-children">${childrenHtml}</div>
            </div>`;
    }

    function renderNavNode(node, depth) {
        const hasChildren = node.children && node.children.length > 0;
        const hasPage = !!node.page_id;

        if (hasChildren) {
            // 目录节点
            const childrenHtml = node.children.map(c => renderNavNode(c, depth + 1)).join('');
            const selfLink = hasPage
                ? ` onclick="KnowledgeApp.navigateTo('${node.page_id}')" style="cursor:pointer"`
                : '';

            return `
                <div class="kb-nav-group" data-name="${escapeAttr(node.name)}">
                    <button class="kb-nav-group-btn" onclick="KnowledgeApp.toggleGroup(this)">
                        <svg class="kb-chevron" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7"/>
                        </svg>
                        <span${selfLink}>${escapeHtml(node.name)}</span>
                    </button>
                    <div class="kb-nav-children">${childrenHtml}</div>
                </div>`;
        }

        if (hasPage) {
            // 叶子节点（文章链接）
            return `<button class="kb-nav-leaf" data-page="${node.page_id}" data-name="${escapeAttr(node.name)}"
                        onclick="KnowledgeApp.navigateTo('${node.page_id}')">
                        ${escapeHtml(node.name)}</button>`;
        }

        // 无页面无子节点，跳过
        return '';
    }

    // ── 首页卡片 ─────────────────────────────

    function renderHomeCards() {
        const grid = document.getElementById('kb-home-grid');
        if (!tocData) return;

        let html = '';

        // — 主分类卡片 (3列网格) —
        for (const cat of tocData) {
            const icon = CATEGORY_ICONS[cat.name] || '📂';
            const color = CATEGORY_COLORS[cat.name] || 'rgba(255,255,255,0.08)';
            const leafCount = countLeaves(cat);
            const childCount = (cat.children || []).length;
            const desc = childCount > 0
                ? `${leafCount} 篇文档 · ${childCount} 个子分类`
                : `${leafCount} 篇文档`;
            html += `<div class="kb-home-card" onclick="KnowledgeApp.expandCategory('${cat.id}')" data-cat="${cat.id}">
                <div class="kb-home-card-icon" style="background:${color}">${icon}</div>
                <div class="kb-home-card-title">${cat.name}</div>
                <div class="kb-home-card-desc">${desc}</div>
            </div>`;
        }

        // — 特殊入口: 资料下载 (紧跟实务) —
        html += `<div class="kb-home-card" style="opacity:0.5;cursor:default" title="即将上线">
            <div class="kb-home-card-icon" style="background:${CATEGORY_COLORS['资料下载']}">📥</div>
            <div class="kb-home-card-title">资料下载</div>
            <div class="kb-home-card-desc">准则汇编 · 审计底稿 · 即将上线</div>
        </div>`;

        // — QA 入口卡片 —
        html += `<div class="kb-home-card" onclick="KnowledgeApp.openQASearch('12366', '12366税务问答')">
            <div class="kb-home-card-icon" style="background:${CATEGORY_COLORS['12366税务问答']}">📞</div>
            <div class="kb-home-card-title">12366税务问答</div>
            <div class="kb-home-card-desc">全国纳税服务热线问答</div>
        </div>`;
        html += `<div class="kb-home-card" onclick="KnowledgeApp.openQASearch('cyw', '陈版答疑')">
            <div class="kb-home-card-icon" style="background:${CATEGORY_COLORS['会计实务问答']}">💬</div>
            <div class="kb-home-card-title">陈版答疑</div>
            <div class="kb-home-card-desc">会计视野论坛·陈版主问答 ~40,000 对</div>
        </div>`;

        grid.innerHTML = html;

        // 更新副标题
        const totalDocs = articlesIndex ? articlesIndex.length : 0;
        const subtitle = document.getElementById('kb-home-subtitle');
        if (subtitle && totalDocs) {
            subtitle.textContent = `准则 · 法规 · 审计标准 · 税务问答 · 共收录 ${totalDocs.toLocaleString()} 篇文档`;
        }
    }

    function countLeaves(node) {
        let count = 0;
        if (node.page_id) count++;
        for (const child of (node.children || [])) {
            count += countLeaves(child);
        }
        return count;
    }

    // ── 面包屑 ───────────────────────────────
    function renderBreadcrumb(pageId, title, meta) {
        const bc = document.getElementById('kb-breadcrumb');
        const parts = ['<a href="/knowledge/" onclick="event.preventDefault();location.hash=\'\'">首页</a>'];

        if (meta?.category_path) {
            const segments = meta.category_path.split('/');
            for (let i = 0; i < segments.length - 1; i++) {
                const seg = segments[i];
                // 尝试找到对应分类的导航节点并展开
                parts.push(`<span class="kb-bc-sep">›</span>`);
                parts.push(`<a href="#" class="kb-bc-link" onclick="event.preventDefault();KnowledgeApp.expandBreadcrumb('${escapeAttr(seg)}')">${escapeHtml(seg)}</a>`);
            }
        }

        parts.push(`<span class="kb-bc-sep">›</span>`);
        parts.push(`<span class="kb-bc-current">${escapeHtml(truncate(title, 40))}</span>`);

        bc.innerHTML = parts.join('');
    }

    function expandBreadcrumb(name) {
        // 找到侧边栏中匹配 name 的节点并展开
        const allNodes = document.querySelectorAll('.kb-nav-group, .kb-nav-category');
        for (const node of allNodes) {
            const nameAttr = node.dataset.name || node.dataset.cat;
            const btn = node.querySelector('.kb-nav-group-btn span, .kb-nav-category-btn span:last-child');
            const btnText = btn?.textContent?.trim();
            if (nameAttr === name || btnText === name) {
                // 如果有 page_id，导航到它
                const pageLeaf = node.querySelector('.kb-nav-leaf');
                if (pageLeaf?.dataset.page) {
                    navigateTo(pageLeaf.dataset.page);
                    return;
                }
                // 否则只展开
                node.classList.add('expanded');
                let parent = node.parentElement;
                while (parent) {
                    if (parent.classList.contains('kb-nav-group') || parent.classList.contains('kb-nav-category')) {
                        parent.classList.add('expanded');
                    }
                    parent = parent.parentElement;
                }
                node.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                return;
            }
        }
    }

    // ── 右侧文章 TOC ─────────────────────────
    function renderArticleToc(articleEl) {
        const tocSidebar = document.getElementById('kb-toc-sidebar');
        const tocList = document.getElementById('kb-toc-list');

        // 提取标题
        const headings = articleEl.querySelectorAll('h2[id], h3[id], .kb-article-clause[id]');
        if (headings.length < 2) {
            tocSidebar.style.display = 'none';
            return;
        }

        tocSidebar.style.display = '';
        let html = '';
        // 限制 TOC 条目数量
        const maxItems = 50;
        let count = 0;
        for (const h of headings) {
            if (count >= maxItems) break;
            const isClause = h.classList.contains('kb-article-clause');
            const level = isClause ? 3 : (h.tagName === 'H3' ? 3 : 2);
            const text = h.textContent.trim();
            if (!text) continue;
            html += `<li><a href="javascript:void(0)" class="level-${level}" onclick="KnowledgeApp.scrollToHeading('${h.id}')">${escapeHtml(truncate(text, 30))}</a></li>`;
            count++;
        }
        tocList.innerHTML = html;
    }

    // ── 导航交互 ─────────────────────────────
    function toggleCategory(btn) {
        const cat = btn.closest('.kb-nav-category');
        cat.classList.toggle('expanded');
    }

    function toggleGroup(btn) {
        const group = btn.closest('.kb-nav-group');
        group.classList.toggle('expanded');
    }

    function expandCategory(catId) {
        // 卡片点击 → 与顶部标签行为一致：切换筛选 + 展开分类
        filterCategory(catId);
    }

    function highlightNav(pageId) {
        clearNavActive();
        const leaf = document.querySelector(`.kb-nav-leaf[data-page="${pageId}"]`);
        if (leaf) {
            leaf.classList.add('active');
            // 展开所有父节点
            let parent = leaf.parentElement;
            while (parent) {
                if (parent.classList.contains('kb-nav-group') || parent.classList.contains('kb-nav-category')) {
                    parent.classList.add('expanded');
                }
                parent = parent.parentElement;
            }
            // 滚动导航到可视区域
            leaf.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }
    }

    function clearNavActive() {
        document.querySelectorAll('.kb-nav-leaf.active').forEach(el => el.classList.remove('active'));
    }

    function navigateTo(pageId) {
        location.hash = '#/' + pageId;
    }

    function scrollToHeading(id) {
        const el = document.getElementById(id);
        if (el) {
            const container = document.getElementById('kb-content-body');
            if (container) {
                const top = el.offsetTop - container.offsetTop - 20;
                container.scrollTo({ top, behavior: 'smooth' });
            } else {
                el.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }
        }
    }

    // ── 移动端侧边栏 ────────────────────────
    function toggleSidebar() {
        document.getElementById('kb-sidebar').classList.toggle('open');
    }

    function closeSidebar() {
        document.getElementById('kb-sidebar').classList.remove('open');
    }

    // ── 工具函数 ─────────────────────────────
    function escapeHtml(str) {
        const div = document.createElement('div');
        div.textContent = str;
        return div.innerHTML;
    }

    function escapeAttr(str) {
        return str.replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    }

    function truncate(str, len) {
        return str.length > len ? str.slice(0, len) + '...' : str;
    }

    function debounce(fn, ms) {
        let t;
        return function (...args) { clearTimeout(t); t = setTimeout(() => fn.apply(this, args), ms); };
    }

    function getDocTypeLabel(dt) {
        const map = {
            'CAS_STANDARD': '企业会计准则',
            'CAS_GUIDE': '应用指南',
            'CAS_INTERPRETATION': '准则解释',
            'CAS_CASE': '应用案例',
            'GOV_ACCOUNTING': '政府会计',
            'AUDIT_STANDARD': '审计准则',
            'REGULATION': '监管法规',
            'INTERNAL_CONTROL': '内部控制',
            'LAW': '法律法规',
            'PRACTICE': '实务',
            'MAODOCS': '审计文库',
            'OTHER': '其他',
        };
        return map[dt] || dt;
    }

    // ── 分类标签栏 (MaoDocs风格) ──────────────
    function renderCategoryTabs() {
        const tabsEl = document.getElementById('kb-category-tabs');
        if (!tabsEl || !tocData) return;
        let html = `<a class="kb-category-tab" href="/knowledge/" onclick="event.preventDefault();location.hash='';">首页</a>`;
        html += `<button class="kb-category-tab active" onclick="KnowledgeApp.filterCategory('')">全部</button>`;
        for (const cat of tocData) {
            const icon = CATEGORY_ICONS[cat.name] || '';
            html += `<button class="kb-category-tab" data-cat-tab="${cat.id}" onclick="KnowledgeApp.filterCategory('${cat.id}')">${icon ? icon + ' ' : ''}${cat.name}</button>`;
        }
        tabsEl.innerHTML = html;
    }

    function filterCategory(catId) {
        // 激活标签
        document.querySelectorAll('.kb-category-tab').forEach(t => t.classList.remove('active'));
        if (catId) {
            const tab = document.querySelector(`.kb-category-tab[data-cat-tab="${catId}"]`);
            if (tab) tab.classList.add('active');
        } else {
            const allTab = document.querySelector('.kb-category-tab:first-child');
            if (allTab) allTab.classList.add('active');
        }

        // 筛选导航树
        const cats = document.querySelectorAll('.kb-nav-category');
        for (const cat of cats) {
            if (!catId) {
                cat.style.display = '';
                cat.classList.remove('expanded');
            } else if (cat.dataset.cat === catId) {
                cat.style.display = '';
                cat.classList.add('expanded');
            } else {
                cat.style.display = 'none';
            }
        }

        // 如果在首页，展示对应分类
        if (!currentPageId) {
            showHome();
            if (catId) {
                const catEl = document.querySelector(`.kb-nav-category[data-cat="${catId}"]`);
                if (catEl) catEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
            }
        }
    }

    // ── TOC 滚动高亮 ────────────────────────
    function updateTocHighlight() {
        const contentBody = document.getElementById('kb-content-body');
        const tocLinks = document.querySelectorAll('#kb-toc-list a');
        if (!tocLinks.length || !contentBody) return;

        const scrollTop = contentBody.scrollTop;
        let activeId = '';

        // 找到当前滚动位置对应的标题
        for (const link of tocLinks) {
            const id = link.getAttribute('onclick')?.match(/'([^']+)'/)?.[1];
            if (!id) continue;
            const heading = document.getElementById(id);
            if (!heading) continue;
            if (heading.offsetTop - contentBody.offsetTop - 60 <= scrollTop) {
                activeId = id;
            }
        }

        // 更新高亮
        for (const link of tocLinks) {
            const id = link.getAttribute('onclick')?.match(/'([^']+)'/)?.[1];
            if (id === activeId) {
                link.classList.add('active');
            } else {
                link.classList.remove('active');
            }
        }
    }

    // ── 公开 API ─────────────────────────────
    window.KnowledgeApp = {
        init,
        toggleCategory,
        toggleGroup,
        expandCategory,
        expandBreadcrumb,
        navigateTo,
        scrollToHeading,
        toggleSidebar,
        closeSidebar,
        filterCategory,
        toggleChat: () => window.KnowledgeChat?.toggleChat(),
        sendChatMessage: () => window.KnowledgeChat?.sendChatMessage(),
        // QA 搜索
        openQASearch: (source, title) => {
            if (window.KnowledgeChat?.showQAView) {
                window.KnowledgeChat.showQAView(source, title);
            }
        },        // 给搜索模块用
        getTocData: () => tocData,
        getArticlesIndex: () => articlesIndex,
    };

    // 启动
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }

})();
