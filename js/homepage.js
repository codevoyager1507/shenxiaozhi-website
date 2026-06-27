/**
 * homepage.js — 官网首页交互模块
 * 职责：滚动动画、数字递增动画、导航高亮、信任栏可见性
 * 依赖：无外部库
 * 版本：1.0.0
 * 
 * 模块列表：
 *   - ScrollAnimator   : IntersectionObserver 驱动的滚动渐入
 *   - CounterAnimator  : 数字递增动画（用于 ROI 等统计数字）
 *   - NavHighlighter   : 滚动时自动高亮导航项
 *   - HomepageApp      : 主控初始化
 */

'use strict';

/* ========== ScrollAnimator — 滚动渐入动画 ========== */
const ScrollAnimator = {
    _observer: null,

    /**
     * 初始化滚动动画，观察所有 .fade-in-up 元素
     */
    init() {
        console.log('[ScrollAnimator] 初始化滚动动画');
        const targets = document.querySelectorAll('.fade-in-up');
        if (!targets.length) {
            console.log('[ScrollAnimator] 未找到 .fade-in-up 元素，跳过');
            return;
        }

        this._observer = new IntersectionObserver(
            (entries) => {
                entries.forEach(entry => {
                    if (entry.isIntersecting) {
                        entry.target.classList.add('visible');
                        console.log('[ScrollAnimator] 元素进入视口:', entry.target.id || entry.target.className);
                        this._observer.unobserve(entry.target);
                    }
                });
            },
            { threshold: 0.1, rootMargin: '0px 0px -50px 0px' }
        );

        targets.forEach(el => this._observer.observe(el));
        console.log('[ScrollAnimator] 已注册', targets.length, '个动画元素');
    },

    /**
     * 销毁观察器，释放资源
     */
    destroy() {
        if (this._observer) {
            this._observer.disconnect();
            this._observer = null;
            console.log('[ScrollAnimator] 已销毁');
        }
    }
};

/* ========== CounterAnimator — 数字递增动画 ========== */
const CounterAnimator = {
    _animated: new Set(),

    /**
     * 初始化计数器动画，观察所有 [data-count-target] 元素
     */
    init() {
        console.log('[CounterAnimator] 初始化计数器动画');
        const counters = document.querySelectorAll('[data-count-target]');
        if (!counters.length) {
            console.log('[CounterAnimator] 未找到计数器元素，跳过');
            return;
        }

        const observer = new IntersectionObserver(
            (entries) => {
                entries.forEach(entry => {
                    if (entry.isIntersecting && !this._animated.has(entry.target)) {
                        this._animated.add(entry.target);
                        this.animateCounter(entry.target);
                        observer.unobserve(entry.target);
                    }
                });
            },
            { threshold: 0.3 }
        );

        counters.forEach(el => observer.observe(el));
        console.log('[CounterAnimator] 已注册', counters.length, '个计数器');
    },

    /**
     * 对单个元素执行递增动画
     * @param {HTMLElement} el - 目标元素，需有 data-count-target 属性
     */
    animateCounter(el) {
        const target = parseInt(el.dataset.countTarget, 10);
        const suffix = el.dataset.countSuffix || '';
        const prefix = el.dataset.countPrefix || '';
        const duration = 1500;
        const startTime = performance.now();

        console.log('[CounterAnimator] 开始动画:', prefix + target + suffix);

        const update = (currentTime) => {
            const elapsed = currentTime - startTime;
            const progress = Math.min(elapsed / duration, 1);
            // easeOutCubic
            const eased = 1 - Math.pow(1 - progress, 3);
            const current = Math.round(target * eased);

            el.textContent = prefix + current + suffix;

            if (progress < 1) {
                requestAnimationFrame(update);
            } else {
                el.textContent = prefix + target + suffix;
                console.log('[CounterAnimator] 动画完成:', prefix + target + suffix);
            }
        };

        requestAnimationFrame(update);
    }
};

/* ========== NavHighlighter — 导航自动高亮 ========== */
const NavHighlighter = {
    _sections: [],
    _navLinks: [],

    /**
     * 初始化导航高亮，跟踪各板块滚动位置
     */
    init() {
        console.log('[NavHighlighter] 初始化导航高亮');
        this._navLinks = document.querySelectorAll('nav a[href^="#"]');
        if (!this._navLinks.length) {
            console.log('[NavHighlighter] 未找到导航锚点链接，跳过');
            return;
        }

        // 收集对应的 section
        this._navLinks.forEach(link => {
            const id = link.getAttribute('href').slice(1);
            const section = document.getElementById(id);
            if (section) {
                this._sections.push({ id, el: section, link });
            }
        });

        window.addEventListener('scroll', this._onScroll.bind(this), { passive: true });
        console.log('[NavHighlighter] 已监听', this._sections.length, '个板块');
    },

    /**
     * 滚动事件处理：查找当前可见板块并高亮对应导航
     */
    _onScroll() {
        const scrollY = window.scrollY + 120;
        let currentSection = null;

        for (const s of this._sections) {
            if (s.el.offsetTop <= scrollY) {
                currentSection = s;
            }
        }

        this._navLinks.forEach(link => {
            link.classList.remove('text-white');
            link.classList.add('text-gray-400');
        });

        if (currentSection) {
            currentSection.link.classList.remove('text-gray-400');
            currentSection.link.classList.add('text-white');
        }
    }
};

/* ========== SmoothScroll — 平滑滚动 ========== */
const SmoothScroll = {
    /**
     * 初始化：所有 a[href^="#"] 使用平滑滚动
     */
    init() {
        console.log('[SmoothScroll] 初始化平滑滚动');
        document.querySelectorAll('a[href^="#"]').forEach(anchor => {
            anchor.addEventListener('click', (e) => {
                const targetId = anchor.getAttribute('href').slice(1);
                const target = document.getElementById(targetId);
                if (target) {
                    e.preventDefault();
                    const offset = target.offsetTop - 80;
                    window.scrollTo({ top: offset, behavior: 'smooth' });
                    console.log('[SmoothScroll] 滚动到:', targetId);
                }
            });
        });
    }
};

/* ========== HomepageApp — 主控初始化 ========== */
const HomepageApp = {
    /**
     * 初始化所有首页模块
     */
    init() {
        console.log('[HomepageApp] ====== 首页初始化开始 ======');

        try {
            ScrollAnimator.init();
        } catch (err) {
            console.error('[HomepageApp] ScrollAnimator 初始化失败:', err);
        }

        try {
            CounterAnimator.init();
        } catch (err) {
            console.error('[HomepageApp] CounterAnimator 初始化失败:', err);
        }

        try {
            NavHighlighter.init();
        } catch (err) {
            console.error('[HomepageApp] NavHighlighter 初始化失败:', err);
        }

        try {
            SmoothScroll.init();
        } catch (err) {
            console.error('[HomepageApp] SmoothScroll 初始化失败:', err);
        }

        console.log('[HomepageApp] ====== 首页初始化完成 ======');
    }
};

/* ========== 启动 ========== */
document.addEventListener('DOMContentLoaded', () => {
    console.log('[Homepage] DOMContentLoaded 触发');
    HomepageApp.init();
});
