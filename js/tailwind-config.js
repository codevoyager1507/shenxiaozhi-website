/**
 * OpenCPAi 集中化 Tailwind Config v1.0
 * ======================================
 * 
 * 所有页面共享的 Tailwind CDN 颜色/字体配置。
 * 与 theme.css CSS 变量配合使用，实现主题令牌 → Tailwind 类名的映射。
 * 
 * 使用方法（放在 CDN script 之后）：
 *   <script src="https://cdn.tailwindcss.com"></script>
 *   <script src="/js/tailwind-config.js"></script>
 * 
 * 这样 Tailwind CDN 就能正确生成 bg-bg-dark / text-accent-blue 等自定义类。
 * theme.css 的兼容层作为 defense-in-depth 保留。
 */
if (typeof tailwind === 'undefined') {
    console.warn('[tailwind-config] tailwind 未加载，跳过配置（请检查 tailwind.min.js 是否正常）');
} else {
    tailwind.config = {
        theme: {
            extend: {
                colors: {
                    // ── 背景语义色 ──
                    'bg-dark': 'var(--bg-base)',
                    'bg-card': 'var(--bg-secondary)',
                    'bg-sidebar': 'var(--bg-primary)',
                    'bg-chat': 'var(--bg-base)',
                    'bg-input': 'var(--bg-tertiary)',

                    // ── 品牌/强调色 ──
                    'accent-blue': 'var(--brand-primary)',
                    'accent-purple': 'var(--brand-secondary)',
                    'accent-green': 'var(--color-success)',
                    'accent-orange': 'var(--color-warning)',
                    'accent-red': 'var(--color-error)',
                    'wechat-green': 'var(--wechat-green)',
                },
                fontFamily: {
                    'inter': ['Inter', 'system-ui', 'sans-serif'],
                    'display': ['"Noto Serif SC"', 'Georgia', 'serif'],
                    'songti': ['"宋体"', 'SimSun', '"Noto Serif SC"', 'serif'],
                },
                animation: {
                    'fade-in': 'fadeIn 0.5s ease-out',
                },
                keyframes: {
                    fadeIn: {
                        '0%': { opacity: '0', transform: 'translateY(10px)' },
                        '100%': { opacity: '1', transform: 'translateY(0)' },
                    }
                },
                // 让 ring / shadow 也能用自定义色
                ringColor: {
                    'bg-dark': 'var(--bg-base)',
                },
                boxShadowColor: {
                    'accent-blue': 'var(--brand-primary)',
                    'accent-purple': 'var(--brand-secondary)',
                },
            }
        }
    };
} // end if (typeof tailwind !== 'undefined')