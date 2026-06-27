/**
 * knowledge-search.js — 知识库搜索模块
 * =============================================
 * 职责: 导航筛选 + Ctrl+K 搜索弹窗
 * Phase 1: 本地标题过滤（前端 articles.json）
 * Phase 2: 对接 WEI hybrid_retrieve API（语义搜索）
 */

(function () {
    'use strict';

    let searchModal = null;
    let searchInput = null;
    let searchResults = null;
    let filterInput = null;

    function init() {
        searchModal = document.getElementById('kb-search-modal');
        searchInput = document.getElementById('kb-search-input');
        searchResults = document.getElementById('kb-search-results');
        filterInput = document.getElementById('kb-filter');

        // Ctrl+K 快捷键
        document.addEventListener('keydown', (e) => {
            if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
                e.preventDefault();
                openSearch();
            }
            if (e.key === 'Escape' && searchModal.style.display === 'flex') {
                closeSearch();
            }
        });

        // 搜索弹窗点击遮罩关闭
        searchModal.addEventListener('click', (e) => {
            if (e.target === searchModal) closeSearch();
        });

        // 搜索输入
        searchInput.addEventListener('input', debounce(() => {
            performSearch(searchInput.value.trim());
        }, 200));

        // 搜索回车跳转第一个结果
        searchInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                const first = searchResults.querySelector('.kb-search-result-item');
                if (first) first.click();
            }
        });

        // 导航筛选
        filterInput.addEventListener('input', debounce(() => {
            filterNav(filterInput.value.trim());
        }, 150));
    }

    // ── 搜索弹窗 ────────────────────────────
    function openSearch() {
        searchModal.style.display = 'flex';
        searchInput.value = '';
        searchInput.focus();
        searchResults.innerHTML =
            '<div style="text-align:center;padding:32px;color:#4b5563;font-size:13px">输入关键词开始搜索</div>';
    }

    function closeSearch() {
        searchModal.style.display = 'none';
        searchInput.value = '';
    }

    function performSearch(query) {
        if (!query || query.length < 1) {
            searchResults.innerHTML =
                '<div style="text-align:center;padding:32px;color:#4b5563;font-size:13px">输入关键词开始搜索</div>';
            return;
        }

        const articles = KnowledgeApp.getArticlesIndex();
        if (!articles) return;

        const lowerQuery = query.toLowerCase();
        const terms = lowerQuery.split(/\s+/).filter(Boolean);

        // 搜索匹配
        const results = [];
        for (const a of articles) {
            const titleLower = a.title.toLowerCase();
            const pathLower = (a.category_path || '').toLowerCase();
            const searchText = titleLower + ' ' + pathLower;

            // 所有词都要匹配
            const allMatch = terms.every(t => searchText.includes(t));
            if (!allMatch) continue;

            // 评分: 标题匹配权重更高
            let score = 0;
            for (const t of terms) {
                if (titleLower.includes(t)) score += 10;
                if (pathLower.includes(t)) score += 3;
                if (titleLower.startsWith(t)) score += 5;
            }

            results.push({ ...a, score });
        }

        // 按评分排序
        results.sort((a, b) => b.score - a.score);
        const top = results.slice(0, 30);

        if (top.length === 0) {
            searchResults.innerHTML =
                `<div style="text-align:center;padding:32px;color:#4b5563;font-size:13px">未找到 "${escapeHtml(query)}" 相关文档</div>`;
            return;
        }

        let html = '';
        for (const r of top) {
            const typeLabel = getDocTypeLabel(r.doc_type);
            const highlightedTitle = highlightText(r.title, terms);

            html += `
                <div class="kb-search-result-item" onclick="KnowledgeApp.navigateTo('${r.page_id}');KnowledgeSearch.closeSearch()">
                    <div class="kb-search-result-title">${highlightedTitle}</div>
                    <div class="kb-search-result-path">
                        <span style="display:inline-block;padding:1px 6px;border-radius:3px;background:rgba(59,130,246,0.1);color:#60a5fa;font-size:11px;margin-right:6px">${typeLabel}</span>
                        ${escapeHtml(r.category_path || '')}
                    </div>
                </div>`;
        }

        searchResults.innerHTML = html;
    }

    // ── 导航筛选 ─────────────────────────────
    function filterNav(query) {
        const tree = document.getElementById('kb-nav-tree');
        if (!query) {
            // 清除筛选
            tree.querySelectorAll('.kb-nav-hidden').forEach(el => el.classList.remove('kb-nav-hidden'));
            tree.querySelectorAll('.kb-nav-category').forEach(el => el.classList.remove('expanded'));
            // 恢复高亮
            tree.querySelectorAll('.kb-highlight-wrap').forEach(el => {
                el.outerHTML = el.textContent;
            });
            return;
        }

        const lowerQuery = query.toLowerCase();
        const terms = lowerQuery.split(/\s+/).filter(Boolean);

        // 叶子节点匹配
        const leaves = tree.querySelectorAll('.kb-nav-leaf');
        const matchedLeaves = new Set();

        for (const leaf of leaves) {
            const name = (leaf.getAttribute('data-name') || '').toLowerCase();
            const match = terms.every(t => name.includes(t));

            if (match) {
                leaf.classList.remove('kb-nav-hidden');
                matchedLeaves.add(leaf);
            } else {
                leaf.classList.add('kb-nav-hidden');
            }
        }

        // 目录节点: 有匹配子节点则展开显示，否则隐藏
        const groups = tree.querySelectorAll('.kb-nav-group');
        for (const group of Array.from(groups).reverse()) {
            const hasVisible = group.querySelector('.kb-nav-leaf:not(.kb-nav-hidden)') ||
                group.querySelector('.kb-nav-group:not(.kb-nav-hidden)');
            if (hasVisible) {
                group.classList.remove('kb-nav-hidden');
                group.classList.add('expanded');
            } else {
                group.classList.add('kb-nav-hidden');
                group.classList.remove('expanded');
            }
        }

        // 分类节点
        const categories = tree.querySelectorAll('.kb-nav-category');
        for (const cat of categories) {
            const hasVisible = cat.querySelector('.kb-nav-leaf:not(.kb-nav-hidden)') ||
                cat.querySelector('.kb-nav-group:not(.kb-nav-hidden)');
            if (hasVisible) {
                cat.classList.remove('kb-nav-hidden');
                cat.classList.add('expanded');
            } else {
                cat.classList.add('kb-nav-hidden');
            }
        }
    }

    // ── 工具函数 ─────────────────────────────
    function highlightText(text, terms) {
        let result = escapeHtml(text);
        for (const t of terms) {
            const regex = new RegExp('(' + escapeRegex(t) + ')', 'gi');
            result = result.replace(regex, '<mark style="background:rgba(250,204,21,0.25);color:#fbbf24;border-radius:2px;padding:0 1px">$1</mark>');
        }
        return result;
    }

    function escapeRegex(str) {
        return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    }

    function escapeHtml(str) {
        const div = document.createElement('div');
        div.textContent = str;
        return div.innerHTML;
    }

    function getDocTypeLabel(dt) {
        const map = {
            'CAS_STANDARD': '会计准则',
            'CAS_GUIDE': '应用指南',
            'CAS_INTERPRETATION': '准则解释',
            'CAS_CASE': '应用案例',
            'GOV_ACCOUNTING': '政府会计',
            'AUDIT_STANDARD': '审计准则',
            'REGULATION': '监管法规',
            'INTERNAL_CONTROL': '内部控制',
            'LAW': '法律法规',
            'PRACTICE': '实务',
            'OTHER': '其他',
        };
        return map[dt] || dt;
    }

    function debounce(fn, delay) {
        let timer;
        return function (...args) {
            clearTimeout(timer);
            timer = setTimeout(() => fn.apply(this, args), delay);
        };
    }

    // ── 公开 API ─────────────────────────────
    window.KnowledgeSearch = {
        openSearch,
        closeSearch,
    };

    // 启动
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }

})();
