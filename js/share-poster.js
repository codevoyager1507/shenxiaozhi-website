/**
 * OpenCPAi 分享海报生成器 v2.0
 * share-poster.js
 * ================================
 * 职责：Canvas 绘制分享海报 + 10 种主题 + 二维码 + 弹窗交互
 * ================================
 */

const SharePoster = {

    WIDTH: 750,
    HEIGHT: 1000,
    SCALE: 2,
    _activeStyle: 0,

    // logo-32.png base64 内嵌，避免跨域/fetch 问题导致 canvas 污染
    LOGO_DATA_URL: 'data:image/png;base64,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',


    STYLES: [
        {
            id: 'deep_violet', name: '深渊紫', emoji: '',
            bg: ['#0a0a1a', '#16062e'],
            accent: '#7c3aed', accentLight: '#a855f7',
            glow: 'rgba(124,58,237,0.20)',
            card: 'rgba(255,255,255,0.06)', cardBorder: 'rgba(167,139,250,0.18)',
            text: '#ffffff', meta: 'rgba(255,255,255,0.65)', muted: 'rgba(255,255,255,0.40)',
            value: '#a78bfa', valueAlt: '#34d399',
            qrBg: '#ffffff', qrFg: '#16062e',
            stripe: 'rgba(124,58,237,0.08)', brandBar: 'rgba(124,58,237,0.15)',
        },
        {
            id: 'stardust_blue', name: '星尘蓝', emoji: '',
            bg: ['#030d1c', '#071a38'],
            accent: '#2563eb', accentLight: '#60a5fa',
            glow: 'rgba(37,99,235,0.22)',
            card: 'rgba(255,255,255,0.05)', cardBorder: 'rgba(96,165,250,0.20)',
            text: '#ffffff', meta: 'rgba(255,255,255,0.65)', muted: 'rgba(255,255,255,0.40)',
            value: '#93c5fd', valueAlt: '#34d399',
            qrBg: '#ffffff', qrFg: '#030d1c',
            stripe: 'rgba(37,99,235,0.08)', brandBar: 'rgba(37,99,235,0.15)',
        },
        {
            id: 'emerald_night', name: '翡翠夜', emoji: '',
            bg: ['#021510', '#032a1a'],
            accent: '#059669', accentLight: '#34d399',
            glow: 'rgba(5,150,105,0.22)',
            card: 'rgba(255,255,255,0.05)', cardBorder: 'rgba(52,211,153,0.18)',
            text: '#ffffff', meta: 'rgba(255,255,255,0.65)', muted: 'rgba(255,255,255,0.40)',
            value: '#6ee7b7', valueAlt: '#fbbf24',
            qrBg: '#ffffff', qrFg: '#021510',
            stripe: 'rgba(5,150,105,0.08)', brandBar: 'rgba(5,150,105,0.15)',
        },
        {
            id: 'rose_gold', name: '玫瑰金', emoji: '',
            bg: ['#1a0a10', '#2e0d18'],
            accent: '#e11d48', accentLight: '#fb7185',
            glow: 'rgba(225,29,72,0.22)',
            card: 'rgba(255,255,255,0.06)', cardBorder: 'rgba(251,113,133,0.20)',
            text: '#ffffff', meta: 'rgba(255,255,255,0.65)', muted: 'rgba(255,255,255,0.40)',
            value: '#fda4af', valueAlt: '#fbbf24',
            qrBg: '#ffffff', qrFg: '#1a0a10',
            stripe: 'rgba(225,29,72,0.08)', brandBar: 'rgba(225,29,72,0.15)',
        },
        {
            id: 'sunrise_amber', name: '日出橙', emoji: '',
            bg: ['#1a0f00', '#2e1c00'],
            accent: '#d97706', accentLight: '#fbbf24',
            glow: 'rgba(217,119,6,0.22)',
            card: 'rgba(255,255,255,0.06)', cardBorder: 'rgba(251,191,36,0.18)',
            text: '#ffffff', meta: 'rgba(255,255,255,0.65)', muted: 'rgba(255,255,255,0.40)',
            value: '#fcd34d', valueAlt: '#34d399',
            qrBg: '#ffffff', qrFg: '#1a0f00',
            stripe: 'rgba(217,119,6,0.08)', brandBar: 'rgba(217,119,6,0.15)',
        },
        {
            id: 'carbon_gold', name: '碳黑金', emoji: '',
            bg: ['#050505', '#0f0f0f'],
            accent: '#b45309', accentLight: '#f59e0b',
            glow: 'rgba(245,158,11,0.12)',
            card: 'rgba(255,255,255,0.04)', cardBorder: 'rgba(245,158,11,0.22)',
            text: '#ffffff', meta: 'rgba(255,255,255,0.60)', muted: 'rgba(255,255,255,0.35)',
            value: '#fbbf24', valueAlt: '#34d399',
            qrBg: '#ffffff', qrFg: '#050505',
            stripe: 'rgba(245,158,11,0.05)', brandBar: 'rgba(245,158,11,0.10)',
        },
        {
            id: 'sakura', name: '樱花粉', emoji: '',
            bg: ['#1a0a14', '#2d0f20'],
            accent: '#db2777', accentLight: '#f472b6',
            glow: 'rgba(219,39,119,0.20)',
            card: 'rgba(255,255,255,0.06)', cardBorder: 'rgba(244,114,182,0.20)',
            text: '#ffffff', meta: 'rgba(255,255,255,0.65)', muted: 'rgba(255,255,255,0.40)',
            value: '#f9a8d4', valueAlt: '#86efac',
            qrBg: '#ffffff', qrFg: '#1a0a14',
            stripe: 'rgba(219,39,119,0.08)', brandBar: 'rgba(219,39,119,0.15)',
        },
        {
            id: 'ocean_teal', name: '深海青', emoji: '',
            bg: ['#020f14', '#031e26'],
            accent: '#0891b2', accentLight: '#22d3ee',
            glow: 'rgba(8,145,178,0.22)',
            card: 'rgba(255,255,255,0.05)', cardBorder: 'rgba(34,211,238,0.18)',
            text: '#ffffff', meta: 'rgba(255,255,255,0.65)', muted: 'rgba(255,255,255,0.40)',
            value: '#67e8f9', valueAlt: '#86efac',
            qrBg: '#ffffff', qrFg: '#020f14',
            stripe: 'rgba(8,145,178,0.08)', brandBar: 'rgba(8,145,178,0.15)',
        },
        {
            id: 'aurora', name: '极光', emoji: '',
            bg: ['#080820', '#0d1a18'],
            accent: '#6366f1', accentLight: '#a5f3fc',
            glow: 'rgba(99,102,241,0.18)',
            card: 'rgba(255,255,255,0.05)', cardBorder: 'rgba(165,243,252,0.15)',
            text: '#ffffff', meta: 'rgba(255,255,255,0.65)', muted: 'rgba(255,255,255,0.40)',
            value: '#c4b5fd', valueAlt: '#86efac',
            qrBg: '#ffffff', qrFg: '#080820',
            stripe: 'rgba(99,102,241,0.06)', brandBar: 'rgba(99,102,241,0.12)',
        },
        {
            id: 'crimson_night', name: '暗红铂', emoji: '',
            bg: ['#0f0505', '#1f0808'],
            accent: '#991b1b', accentLight: '#ef4444',
            glow: 'rgba(153,27,27,0.25)',
            card: 'rgba(255,255,255,0.05)', cardBorder: 'rgba(239,68,68,0.20)',
            text: '#ffffff', meta: 'rgba(255,255,255,0.65)', muted: 'rgba(255,255,255,0.40)',
            value: '#fca5a5', valueAlt: '#fbbf24',
            qrBg: '#ffffff', qrFg: '#0f0505',
            stripe: 'rgba(153,27,27,0.08)', brandBar: 'rgba(153,27,27,0.18)',
        },
    ],

    HEADLINES: {
        audit_complete: [
            '📋 余额表丢进去\n底稿全套出来了',
            '🚀 资料齐全即出\n审定表+底稿+报告',
            '⏱️ 手工整理 3 天\n现在只要几分钟',
            '✅ 底稿生成完成\n专业判断交给你',
        ],
        knowledge_qa: [
            '📚 问准则，秒懂\n9 万条审计知识随时调取',
            '🔍 审计问题一问即达\n准则原文实时检索',
            '💡 准则怎么说，实务怎么做\n一问就知道',
        ],
        preaudit_complete: [
            '🔎 资料上传即检查\n17 大类问题秒发现',
            '🛡️ 下场前先预审\n查漏补缺不漏项',
            '📊 预审检查报告已生成\n风险点一目了然',
        ],
        tax_complete: [
            '📑 税审底稿\n已生成完成',
            '💼 汇算清缴鉴证底稿\n全套输出',
            '⚡ 企业所得税审计\n分钟级完成',
        ],
        rd_complete: [
            '🧪 研发费加计扣除\n7 份台账一次输出',
            '📂 研发费归集与分配\n省去 80% 手工整理',
        ],
        review_complete: [
            '🔍 222 项逐项核对\n差异秒级定位',
            '✅ 审计报告复核\n勾稽关系自动校验',
            '📋 报告质量复核完成\n问题清单已生成',
        ],
        cashflow_complete: [
            '💰 余额表 + 序时账\n现金流量表已编制完成',
            '📊 直接法 + 间接法\n双表自动生成',
            '🔄 序时账自动归类\n告别手工分摘',
            '✅ 现金流量表编制完成\n尾差已自动调平',
        ],
        invite_share: [
            '� 一张表进去\n一套底稿出来',
            '⚡ 8 小时的活\nAI 用 8 分钟做完',
            '💡 小事务所也能有\nAI 审计助手',
            '✨ 别让 Excel\n熬走你最好的时光',
            '🚀 上传余额表\n下载完整底稿',
        ],
    },

    SUBTITLES: {
        audit_complete: '审小智  懂审计，更懂你',
        preaudit_complete: '审小智  预审检查',
        knowledge_qa: '审小智  审计知识库',
        tax_complete: '税小匠  税审底稿',
        rd_complete: '审小智  研发费引擎',
        review_complete: '审小智  报告质量复核',
        cashflow_complete: '审小智  现金流量表',
        invite_share: '审小智 · 懂审计，更懂你',
    },

    maskCompanyName(name) {
        if (!name || name.length <= 6) return name || '***企业';
        return name.slice(0, 4) + '***' + name.slice(-2);
    },

    _isMobile() {
        return /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent) || window.innerWidth < 640;
    },

    async showShareModal(config) {
        const isMobile = this._isMobile();
        const hasNativeShare = !!(navigator.share && navigator.canShare);
        const activeIdx = this._activeStyle;

        if (!document.getElementById('sp-animations')) {
            const style = document.createElement('style');
            style.id = 'sp-animations';
            style.textContent = `
                @keyframes spFadeIn{from{opacity:0}to{opacity:1}}
                @keyframes spFadeOut{from{opacity:1}to{opacity:0}}
                @keyframes spSlideUp{from{transform:translateY(24px);opacity:0}to{transform:translateY(0);opacity:1}}
                .sp-style-dot{cursor:pointer;transition:all .15s;border:2px solid transparent;}
                .sp-style-dot:hover{transform:scale(1.12);}
                .sp-style-dot.sp-active{transform:scale(1.15);}
            `;
            document.head.appendChild(style);
        }

        const dotsHtml = this.STYLES.map((s, i) => `
            <button class="sp-style-dot flex-shrink-0 w-10 h-10 rounded-xl flex items-center justify-center text-base ${i === activeIdx ? 'sp-active' : ''}"
                    style="background:linear-gradient(135deg,${s.bg[0]},${s.bg[1]});border-color:${i === activeIdx ? s.accentLight : 'transparent'};"
                    onclick="SharePoster._switchStyle(${i})" title="${s.name}">
                <span style="font-size:16px;">${s.emoji}</span>
            </button>
        `).join('');

        const overlay = document.createElement('div');
        overlay.id = 'share-modal-overlay';
        overlay.className = 'fixed inset-0 z-[9999] flex flex-col';
        overlay.style.cssText = 'background:rgba(0,0,0,0.95);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);animation:spFadeIn .2s ease-out;';

        overlay.innerHTML = `
            <div class="flex-1 flex items-center justify-center px-5" style="min-height:0;padding-top:20px;padding-bottom:4px;">
                <div id="share-poster-preview" class="rounded-xl overflow-hidden bg-black/30 flex items-center justify-center"
                     style="max-width:380px;width:100%;aspect-ratio:750/1000;max-height:calc(100vh - 260px);animation:spSlideUp .3s ease-out;">
                    <div class="flex flex-col items-center gap-3">
                        <div class="w-6 h-6 border-2 border-violet-500 border-t-transparent rounded-full animate-spin"></div>
                        <span class="text-gray-500 text-xs">海报生成中...</span>
                    </div>
                </div>
            </div>
            <div class="flex-shrink-0 px-5 pt-3 pb-1">
                <p class="text-[10px] text-gray-600 mb-1.5">10 种主题</p>
                <div class="flex gap-2 overflow-x-auto pb-1" style="scrollbar-width:none;-ms-overflow-style:none;">
                    ${dotsHtml}
                </div>
            </div>
            <div class="flex-shrink-0 px-5 pt-2 pb-5" style="padding-bottom:max(1.25rem,env(safe-area-inset-bottom));">
                <p class="text-[11px] text-gray-500 text-center mb-2.5">
                    ${isMobile ? '长按图片保存  发朋友圈  小红书' : '复制图片后直接粘贴到微信 / 钉钉'}
                </p>
                <div class="grid ${hasNativeShare ? 'grid-cols-3' : 'grid-cols-2'} gap-2.5 max-w-md mx-auto">
                    ${isMobile ? `
                    <button onclick="SharePoster.savePoster()"
                            class="flex items-center justify-center gap-1.5 px-3 py-2.5 bg-gradient-to-r from-violet-600 to-blue-600 hover:from-violet-500 hover:to-blue-500 rounded-xl text-sm font-medium text-white transition-all active:scale-95">
                        <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"/></svg>
                        保存图片
                    </button>
                    ` : `
                    <button onclick="SharePoster.copyImage()"
                            class="flex items-center justify-center gap-1.5 px-3 py-2.5 bg-gradient-to-r from-violet-600 to-blue-600 hover:from-violet-500 hover:to-blue-500 rounded-xl text-sm font-medium text-white transition-all active:scale-95">
                        <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z"/></svg>
                        复制图片
                    </button>
                    `}
                    ${hasNativeShare ? `
                    <button onclick="SharePoster.shareNative()"
                            class="flex items-center justify-center gap-1.5 px-3 py-2.5 bg-green-600 hover:bg-green-500 rounded-xl text-sm font-medium text-white transition-all active:scale-95">
                        <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8.684 13.342C8.886 12.938 9 12.482 9 12c0-.482-.114-.938-.316-1.342m0 2.684a3 3 0 110-2.684m0 2.684l6.632 3.316m-6.632-6l6.632-3.316m0 0a3 3 0 105.367-2.684 3 3 0 00-5.367 2.684zm0 9.316a3 3 0 105.368 2.684 3 3 0 00-5.368-2.684z"/></svg>
                        分享好友
                    </button>` : ''}
                    <button onclick="SharePoster.copyLink()"
                            class="flex items-center justify-center gap-1.5 px-3 py-2.5 bg-white/5 hover:bg-white/10 border border-white/10 rounded-xl text-sm text-gray-300 transition-all active:scale-95">
                        <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1"/></svg>
                        复制链接
                    </button>
                </div>
            </div>
        `;

        document.body.appendChild(overlay);
        document.body.style.overflow = 'hidden';
        // 用 JS 将 × 按鈕精确定位到海报图片右上角
        this._positionCloseBtn();
        this._lastConfig = config;
        await this._renderPoster(config);
    },

    _positionCloseBtn() {
        // 移除旧的 × 按鈕（如果有）
        const old = document.getElementById('sp-close-btn');
        if (old) old.remove();
        requestAnimationFrame(() => {
            const preview = document.getElementById('share-poster-preview');
            if (!preview) return;
            const r = preview.getBoundingClientRect();
            const btn = document.createElement('button');
            btn.id = 'sp-close-btn';
            btn.onclick = () => SharePoster.closeModal();
            btn.innerHTML = '<svg width="14" height="14" fill="none" stroke="#fff" stroke-width="2.5" viewBox="0 0 24 24"><path d="M6 18L18 6M6 6l12 12"/></svg>';
            btn.style.cssText = `position:fixed;top:${Math.max(6, r.top - 16)}px;right:${Math.max(6, window.innerWidth - r.right - 16)}px;` +
                `z-index:10001;width:28px;height:28px;border-radius:50%;background:rgba(255,255,255,0.18);` +
                `border:none;cursor:pointer;display:flex;align-items:center;justify-content:center;` +
                `backdrop-filter:blur(4px);transition:background .15s;`;
            btn.onmouseenter = () => btn.style.background = 'rgba(255,255,255,0.35)';
            btn.onmouseleave = () => btn.style.background = 'rgba(255,255,255,0.18)';
            document.body.appendChild(btn);
        });
    },

    async _switchStyle(idx) {
        this._activeStyle = idx;
        document.querySelectorAll('.sp-style-dot').forEach((btn, i) => {
            const s = this.STYLES[i];
            if (i === idx) {
                btn.classList.add('sp-active');
                btn.style.borderColor = s.accentLight;
            } else {
                btn.classList.remove('sp-active');
                btn.style.borderColor = 'transparent';
            }
        });
        const preview = document.getElementById('share-poster-preview');
        if (preview) preview.innerHTML = '<div class="w-6 h-6 border-2 border-violet-500 border-t-transparent rounded-full animate-spin m-auto"></div>';
        this._currentCanvas = null;
        this._currentBlob = null;
        await this._renderPoster(this._lastConfig);
    },

    async _renderPoster(config) {
        try {
            const canvas = await this._generateCanvas(config);
            const preview = document.getElementById('share-poster-preview');
            if (!preview) return;

            // 直接显示 canvas 元素 — 最可靠，完全跳过 blob→URL→img 链路
            canvas.style.cssText = 'width:100%;height:100%;object-fit:contain;display:block;';
            preview.innerHTML = '';
            preview.appendChild(canvas);

            this._currentCanvas = canvas;
            this._currentBlob = null; // 按需提取
        } catch (err) {
            console.error('[SharePoster] 海报生成失败:', err);
            const preview = document.getElementById('share-poster-preview');
            if (preview) preview.innerHTML = '<div class="text-red-400 text-xs p-4 text-center">海报生成失败: ' + (err.message || '未知错误') + '</div>';
        }
    },

    closeModal() {
        const overlay = document.getElementById('share-modal-overlay');
        if (overlay) {
            overlay.style.animation = 'spFadeOut 0.15s ease-in forwards';
            setTimeout(() => overlay.remove(), 150);
        }
        const btn = document.getElementById('sp-close-btn');
        if (btn) btn.remove();
        document.body.style.overflow = '';
        this._currentCanvas = null;
        this._currentBlob = null;
    },

    // 按需从 canvas 提取 Blob（懒加载，避免 toBlob 阻塞渲染）
    async _ensureBlob() {
        if (this._currentBlob) return this._currentBlob;
        if (!this._currentCanvas) return null;
        return new Promise(resolve => {
            try {
                this._currentCanvas.toBlob(b => {
                    this._currentBlob = b;
                    resolve(b);
                }, 'image/png');
            } catch (e) {
                console.warn('[SharePoster] _ensureBlob toBlob 失败:', e);
                resolve(null);
            }
        });
    },

    async savePoster() {
        const blob = await this._ensureBlob();
        if (blob) {
            const blobUrl = URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = blobUrl;
            link.download = 'OpenCPAi_分享_' + Date.now() + '.png';
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
            this._showToast('海报已保存');
        } else if (this._currentCanvas) {
            // toBlob 失败，回退 toDataURL
            const link = document.createElement('a');
            link.href = this._currentCanvas.toDataURL('image/png');
            link.download = 'OpenCPAi_分享_' + Date.now() + '.png';
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            this._showToast('海报已保存');
        } else {
            this._showToast('海报未生成，无法保存');
        }
    },

    async copyImage() {
        const blob = await this._ensureBlob();
        if (!blob) {
            this._showToast('图片未就绪，降级保存');
            await this.savePoster();
            return;
        }
        try {
            const item = new ClipboardItem({ 'image/png': blob });
            await navigator.clipboard.write([item]);
            this._showToast(' 图片已复制  粘贴到微信/钉钉即可发送');
        } catch (e) {
            console.warn('剪贴板不支持图片，降级下载:', e);
            await this.savePoster();
        }
    },

    async copyLink() {
        const url = this._shareUrl || this._inviteUrl || (window.location.origin + '/chat');
        try {
            await navigator.clipboard.writeText(url);
            this._showToast('链接已复制');
        } catch {
            const ta = document.createElement('textarea');
            ta.value = url;
            ta.style.cssText = 'position:fixed;left:-9999px';
            document.body.appendChild(ta);
            ta.select();
            document.execCommand('copy');
            document.body.removeChild(ta);
            this._showToast('链接已复制');
        }
    },

    async shareNative() {
        const blob = await this._ensureBlob();
        if (!blob) { this.savePoster(); return; }
        this._currentBlob = blob; // cache
        try {
            const file = new File([this._currentBlob], 'OpenCPAi审计成就.png', { type: 'image/png' });
            if (navigator.canShare && navigator.canShare({ files: [file] })) {
                await navigator.share({ title: 'OpenCPAi 审小智', text: '一键出底稿，3分钟交付。', files: [file] });
                this._showToast('分享成功');
                return;
            }
        } catch (e) {
            if (e.name === 'AbortError') return;
        }
        this.savePoster();
    },

    _showToast(msg) {
        const toast = document.createElement('div');
        toast.className = 'fixed top-20 left-1/2 -translate-x-1/2 z-[10000] px-4 py-2 bg-green-600 text-white text-sm rounded-lg shadow-lg whitespace-nowrap';
        toast.style.cssText = 'animation:spFadeIn .2s ease-out;';
        toast.textContent = msg;
        document.body.appendChild(toast);
        setTimeout(() => { toast.style.animation = 'spFadeOut .3s ease-in forwards'; setTimeout(() => toast.remove(), 300); }, 2000);
    },

    // 内部：绘制并返回 canvas 元素
    async _generateCanvas(config) {
        const W = this.WIDTH, H = this.HEIGHT, S = this.SCALE;
        const canvas = document.createElement('canvas');
        canvas.width = W * S; canvas.height = H * S;
        const ctx = canvas.getContext('2d');
        ctx.scale(S, S);
        const scene = config.scene || 'audit_complete';
        if (config.inviteCode) this._inviteCode = config.inviteCode;
        const shareUrl = await this._buildShareUrl();
        this._shareUrl = shareUrl;
        const s = this.STYLES[this._activeStyle] || this.STYLES[0];
        this._drawBackground(ctx, W, H, s);
        await this._drawHeader(ctx, W, scene, s);
        const metricsEndY = this._drawMetrics(ctx, W, config, scene, s);
        await this._drawFooter(ctx, W, H, shareUrl, scene, s, metricsEndY);
        return canvas;
    },

    // 公开 API（poster-preview.html 等外部调用仍返回 Blob）
    async generatePoster(config) {
        const canvas = await this._generateCanvas(config);
        return new Promise((resolve, reject) => {
            try {
                canvas.toBlob(b => {
                    if (b && b.size > 0) resolve(b);
                    else reject(new Error('toBlob returned null'));
                }, 'image/png');
            } catch (e) { reject(e); }
        });
    },

    _drawBackground(ctx, W, H, s) {
        const grad = ctx.createLinearGradient(0, 0, W * 0.4, H);
        grad.addColorStop(0, s.bg[0]); grad.addColorStop(1, s.bg[1]);
        ctx.fillStyle = grad; ctx.fillRect(0, 0, W, H);
        const glow = ctx.createRadialGradient(W / 2, -50, 0, W / 2, -50, W * 0.85);
        glow.addColorStop(0, s.glow); glow.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = glow; ctx.fillRect(0, 0, W, H * 0.6);
        const glow2 = ctx.createRadialGradient(W, H, 0, W, H, W * 0.6);
        glow2.addColorStop(0, s.glow.replace('0.20', '0.07').replace('0.22', '0.07').replace('0.12', '0.04').replace('0.18', '0.06').replace('0.25', '0.08'));
        glow2.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = glow2; ctx.fillRect(0, 0, W, H);
        ctx.strokeStyle = s.stripe; ctx.lineWidth = 1;
        for (let x = 0; x < W; x += 48) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
        for (let y = 0; y < H; y += 48) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
    },

    async _drawHeader(ctx, W, scene, s) {
        const headlines = this.HEADLINES[scene] || this.HEADLINES.audit_complete;
        const headline = headlines[Math.floor(Math.random() * headlines.length)];
        const subtitle = this.SUBTITLES[scene] || 'OpenCPAi';
        // 加载并绘制品牌 Logo（左上角）— 优先从 /assets/favicon-256.png 加载高清版本
        let logoDrawn = false;
        const isInviteScene = scene === 'invite_share';
        const logoSize = isInviteScene ? 56 : 48;
        const logoX = isInviteScene ? 50 : 50;
        const logoY = isInviteScene ? 70 : 60;
        try {
            if (!this._logoImgCache) {
                try {
                    // 优先加载 256×256 高清头像
                    this._logoImgCache = await this._loadImage('/assets/favicon-256.png');
                } catch (_) {
                    // 降级到 32×32 base64
                    this._logoImgCache = await new Promise((resolve, reject) => {
                        const img = new Image();
                        img.onload = () => resolve(img);
                        img.onerror = () => reject(new Error('logo decode failed'));
                        img.src = this.LOGO_DATA_URL;
                    });
                }
            }
            const logoImg = this._logoImgCache;
            ctx.save();
            try {
                this._roundRect(ctx, logoX, logoY, logoSize, logoSize, isInviteScene ? 16 : 14);
                ctx.clip();
                ctx.drawImage(logoImg, logoX, logoY, logoSize, logoSize);
                logoDrawn = true;
            } finally {
                ctx.restore();  // 保证 clip 状态一定恢复
            }
        } catch (e) {
            // Logo 解码失败时回退到渐变方块
            console.warn('[SharePoster] Logo 加载失败，使用回退:', e.message);
            const grad = ctx.createLinearGradient(logoX, logoY, logoX + logoSize, logoY + logoSize);
            grad.addColorStop(0, s.accent); grad.addColorStop(1, s.accentLight);
            ctx.fillStyle = grad; this._roundRect(ctx, logoX, logoY, logoSize, logoSize, isInviteScene ? 16 : 14); ctx.fill();
            ctx.fillStyle = '#fff';
            ctx.font = 'bold 20px "Inter","PingFang SC","Microsoft YaHei",sans-serif';
            ctx.textAlign = 'center'; ctx.fillText('OC', logoX + logoSize / 2, logoY + logoSize / 2 + 7);
        }

        if (isInviteScene) {
            // ── 邀请海报：品牌区域（两行对称：左品牌名 右标语） ──
            const textX = logoX + logoSize + 14;
            const rightX = W - 50;
            // 第1行：审小智（左）  懂审计，更懂你（右）
            ctx.textAlign = 'left';
            ctx.fillStyle = s.text;
            ctx.font = 'bold 22px "宋体","SimSun","Noto Serif SC","PingFang SC",serif';
            ctx.fillText('审小智', textX, logoY + 22);
            ctx.textAlign = 'right';
            ctx.fillStyle = s.meta;
            ctx.font = '400 14px "Inter","PingFang SC","Microsoft YaHei",sans-serif';
            ctx.fillText('懂审计，更懂你', rightX, logoY + 22);
            // 第2行：OpenCPAi（左）  释放审计工作的专业价值（右）
            ctx.textAlign = 'left';
            ctx.fillStyle = s.muted;
            ctx.font = '500 14px "Inter","PingFang SC","Microsoft YaHei",sans-serif';
            ctx.fillText('OpenCPAi', textX, logoY + 46);
            ctx.textAlign = 'right';
            ctx.fillStyle = s.meta;
            ctx.font = '400 13px "Inter","PingFang SC","Microsoft YaHei",sans-serif';
            ctx.fillText('释放审计工作的专业价值', rightX, logoY + 46);
        } else {
            // ── 其他场景：原有布局 ──
            ctx.textAlign = 'left';
            ctx.fillStyle = s.muted;
            ctx.font = '400 14px "Inter","PingFang SC","Microsoft YaHei",sans-serif';
            ctx.fillText(subtitle, 112, 80);
            ctx.fillStyle = s.accent + '33';
            this._roundRect(ctx, 112, 88, 96, 22, 6); ctx.fill();
            ctx.fillStyle = s.accentLight;
            ctx.font = '500 12px "Inter","PingFang SC","Microsoft YaHei",sans-serif';
            const badgeText = scene === 'review_complete' ? '报告质量复核'
                : scene === 'cashflow_complete' ? '现金流量表编制'
                    : scene === 'preaudit_complete' ? '预审风控检查'
                        : scene === 'tax_complete' ? '税审底稿生成'
                            : scene === 'rd_complete' ? '研发费归集分配'
                                : scene === 'knowledge_qa' ? '审计知识检索'
                                    : '智能辅助审计';
            ctx.fillText(badgeText, 120, 104);
        }

        ctx.fillStyle = s.text;
        ctx.font = 'bold 44px "Inter","PingFang SC","Microsoft YaHei",sans-serif';
        ctx.textAlign = 'center';
        const titleLines = headline.split('\n');
        let titleY = isInviteScene
            ? (titleLines.length === 1 ? 230 : 208)
            : (titleLines.length === 1 ? 216 : 194);
        titleLines.forEach(line => {
            ctx.strokeStyle = 'rgba(0,0,0,0.4)'; ctx.lineWidth = 3;
            ctx.strokeText(line, W / 2, titleY);
            ctx.fillText(line, W / 2, titleY);
            titleY += 58;
        });
    },

    _drawMetrics(ctx, W, config, scene, s) {
        const startY = scene === 'invite_share' ? 340 : 320;
        if (scene === 'audit_complete' || scene === 'tax_complete' || scene === 'preaudit_complete') {
            return this._drawAuditMetrics(ctx, W, startY, config, scene, s);
        } else if (scene === 'knowledge_qa') {
            this._drawQAMetrics(ctx, W, startY, config, s);
        } else if (scene === 'rd_complete') {
            this._drawRDMetrics(ctx, W, startY, config, s);
        } else if (scene === 'review_complete') {
            return this._drawReviewMetrics(ctx, W, startY, config, s);
        } else if (scene === 'cashflow_complete') {
            return this._drawCashflowMetrics(ctx, W, startY, config, s);
        } else if (scene === 'invite_share') {
            return this._drawInviteMetrics(ctx, W, startY, config, s);
        }
        return startY + 400;
    },

    _drawAuditMetrics(ctx, W, startY, config, scene, s) {
        const cX = 50, cW = W - 100;
        const companyName = this.maskCompanyName(config.companyName);
        const auditYear = config.auditYear || new Date().getFullYear();
        const elapsed = config.elapsedSeconds || 0;
        const outputFiles = config.outputFiles || [];

        // --- 公司卡片 ---
        ctx.fillStyle = s.card;
        this._roundRect(ctx, cX, startY, cW, 80, 16); ctx.fill();
        ctx.strokeStyle = s.cardBorder; ctx.lineWidth = 1;
        this._roundRect(ctx, cX, startY, cW, 80, 16); ctx.stroke();
        const lvg = ctx.createLinearGradient(cX, startY, cX, startY + 80);
        lvg.addColorStop(0, s.accent); lvg.addColorStop(1, s.accentLight);
        ctx.fillStyle = lvg; this._roundRect(ctx, cX, startY, 4, 80, 2); ctx.fill();
        ctx.fillStyle = s.muted;
        ctx.font = '400 13px "Inter","PingFang SC","Microsoft YaHei",sans-serif';
        ctx.textAlign = 'left'; ctx.fillText('审计对象', cX + 18, startY + 26);
        ctx.fillStyle = s.text;
        ctx.font = '600 21px "Inter","PingFang SC","Microsoft YaHei",sans-serif';
        ctx.fillText(companyName + '  ' + auditYear + ' 年度', cX + 18, startY + 58);

        // --- 格式化耗时 ---
        let timeStr;
        if (elapsed <= 0) { timeStr = '⚡'; }
        else if (elapsed < 60) { timeStr = elapsed + '秒'; }
        else {
            const mm = Math.floor(elapsed / 60), sec = elapsed % 60;
            timeStr = sec > 0 ? mm + '分' + sec + '秒' : mm + '分钟';
        }
        const manualSecs = 30 * 60; // 手工约 30 分钟
        const manualStr = '~30分钟';
        let speedStr = '∞';
        if (elapsed > 0) {
            const x = Math.round(manualSecs / elapsed);
            speedStr = (x >= 999 ? '999+' : String(x)) + '×';
        }

        // --- 3 指标卡: AI耗时 / 手工预估(删除线) / 效率提升 ---
        const metY = startY + 98;
        const colW = (cW - 20) / 3;
        const metrics = elapsed > 0
            ? [
                { value: timeStr, label: 'AI 耗时', color: s.accentLight },
                { value: manualStr, label: '手工预估', color: s.muted, strike: true },
                { value: speedStr, label: '效率提升', color: s.valueAlt },
            ]
            : [
                { value: '⚡', label: 'AI 全自动', color: s.accentLight },
                { value: manualStr, label: '手工预估', color: s.muted, strike: true },
                { value: '100%', label: '自动化率', color: s.value },
            ];
        metrics.forEach((m, i) => {
            const x = cX + i * (colW + 10);
            ctx.fillStyle = s.card;
            this._roundRect(ctx, x, metY, colW, 104, 14); ctx.fill();
            ctx.strokeStyle = s.cardBorder; ctx.lineWidth = 1;
            this._roundRect(ctx, x, metY, colW, 104, 14); ctx.stroke();
            const fontSize = m.value.length <= 3 ? 32 : m.value.length <= 5 ? 26 : 22;
            ctx.fillStyle = m.color;
            ctx.font = `bold ${fontSize}px "Inter","PingFang SC","Microsoft YaHei",sans-serif`;
            ctx.textAlign = 'center'; ctx.fillText(m.value, x + colW / 2, metY + 52);
            if (m.strike) {
                const tw = ctx.measureText(m.value).width;
                ctx.strokeStyle = m.color; ctx.lineWidth = 2;
                ctx.beginPath();
                ctx.moveTo(x + colW / 2 - tw / 2 - 6, metY + 46);
                ctx.lineTo(x + colW / 2 + tw / 2 + 6, metY + 46);
                ctx.stroke();
            }
            ctx.fillStyle = s.muted;
            ctx.font = '400 13px "Inter","PingFang SC","Microsoft YaHei",sans-serif';
            ctx.fillText(m.label, x + colW / 2, metY + 78);
        });

        // --- 交付文件列表 (最多4项, 过滤非文件条目) ---
        const listY = metY + 122;
        const EXCLUDE = ['分享', '好友', '链接', '复制'];
        const defaultFiles = scene === 'preaudit_complete'
            ? ['预审检查报告 (.xlsx)']
            : scene === 'tax_complete'
                ? ['税审底稿 (.xlsm)', '税审报告 (.pdf)', '税审报告 (.xlsx)']
                : ['预审检查报告 (.xlsx)', '财审底稿 (.xlsm)', '财审报告 (.pdf)', '财审报告 (.xlsx)'];
        let fileNames = outputFiles.length > 0
            ? outputFiles.filter(n => !EXCLUDE.some(w => n.includes(w)))
            : defaultFiles;
        fileNames = fileNames.slice(0, 4);

        fileNames.forEach((name, i) => {
            const y = listY + i * 44;
            ctx.fillStyle = s.valueAlt;
            this._circle(ctx, cX + 25, y + 13, 13); ctx.fill();
            ctx.fillStyle = '#fff';
            ctx.font = 'bold 14px "Inter",sans-serif';
            ctx.textAlign = 'center'; ctx.fillText('✓', cX + 25, y + 18);
            ctx.fillStyle = s.meta;
            ctx.font = '400 17px "Inter","PingFang SC","Microsoft YaHei",sans-serif';
            ctx.textAlign = 'left'; ctx.fillText(name, cX + 46, y + 18);
            ctx.fillStyle = s.valueAlt;
            ctx.font = '600 13px "Inter",sans-serif';
            ctx.textAlign = 'right'; ctx.fillText('Done', cX + cW - 12, y + 18);
        });
        return listY + fileNames.length * 44;
    },

    _drawQAMetrics(ctx, W, startY, config, s) {
        const cX = 50, cW = W - 100;
        const question = (config.question || '').slice(0, 52) + ((config.question?.length || 0) > 52 ? '...' : '');
        const answer = (config.answerSummary || '').slice(0, 130) + ((config.answerSummary?.length || 0) > 130 ? '...' : '');
        const sourceCount = config.sourceCount || 0;
        ctx.fillStyle = s.card;
        this._roundRect(ctx, cX, startY, cW, 280, 16); ctx.fill();
        ctx.strokeStyle = s.cardBorder; ctx.lineWidth = 1;
        this._roundRect(ctx, cX, startY, cW, 280, 16); ctx.stroke();
        ctx.fillStyle = s.value;
        ctx.font = '700 16px "Inter",sans-serif';
        ctx.textAlign = 'left'; ctx.fillText('Q', cX + 22, startY + 34);
        ctx.fillStyle = s.text;
        ctx.font = '500 19px "Inter","PingFang SC","Microsoft YaHei",sans-serif';
        const qLines = this._wrapText(ctx, question, cW - 70);
        qLines.forEach((line, i) => ctx.fillText(line, cX + 46, startY + 34 + i * 28));
        const ansY = startY + 34 + qLines.length * 28 + 18;
        ctx.fillStyle = s.accentLight;
        ctx.font = '700 16px "Inter",sans-serif'; ctx.fillText('A', cX + 22, ansY);
        ctx.fillStyle = s.meta;
        ctx.font = '400 17px "Inter","PingFang SC","Microsoft YaHei",sans-serif';
        const aLines = this._wrapText(ctx, answer, cW - 70);
        aLines.slice(0, 4).forEach((line, i) => ctx.fillText(line, cX + 46, ansY + i * 26));
        ctx.fillStyle = s.muted;
        ctx.font = '400 14px "Inter","PingFang SC","Microsoft YaHei",sans-serif';
        ctx.fillText(' 引用 ' + sourceCount + ' 条审计准则  来自审计知识库', cX + 22, startY + 298);
    },

    _drawRDMetrics(ctx, W, startY, config, s) {
        const cX = 50, cW = W - 100;
        const colW = (cW - 20) / 3;
        const metrics = [
            { value: String(config.projectCount || 0), label: '研发项目' },
            { value: String(config.personnelCount || 0), label: '研发人员' },
            { value: '7', label: '输出文件' },
        ];
        metrics.forEach((m, i) => {
            const x = cX + i * (colW + 10);
            ctx.fillStyle = s.card; this._roundRect(ctx, x, startY, colW, 104, 14); ctx.fill();
            ctx.strokeStyle = s.cardBorder; ctx.lineWidth = 1; this._roundRect(ctx, x, startY, colW, 104, 14); ctx.stroke();
            ctx.fillStyle = s.value;
            ctx.font = 'bold 34px "Inter","PingFang SC","Microsoft YaHei",sans-serif';
            ctx.textAlign = 'center'; ctx.fillText(m.value, x + colW / 2, startY + 52);
            ctx.fillStyle = s.muted;
            ctx.font = '400 13px "Inter","PingFang SC","Microsoft YaHei",sans-serif';
            ctx.fillText(m.label, x + colW / 2, startY + 78);
        });
    },

    _drawCashflowMetrics(ctx, W, startY, config, s) {
        const cX = 50, cW = W - 100;
        const companyName = this.maskCompanyName(config.companyName);
        const elapsed = config.elapsedSeconds || 0;

        // --- 公司卡片 ---
        ctx.fillStyle = s.card;
        this._roundRect(ctx, cX, startY, cW, 80, 16); ctx.fill();
        ctx.strokeStyle = s.cardBorder; ctx.lineWidth = 1;
        this._roundRect(ctx, cX, startY, cW, 80, 16); ctx.stroke();
        const lvg = ctx.createLinearGradient(cX, startY, cX, startY + 80);
        lvg.addColorStop(0, s.accent); lvg.addColorStop(1, s.accentLight);
        ctx.fillStyle = lvg; this._roundRect(ctx, cX, startY, 4, 80, 2); ctx.fill();
        ctx.fillStyle = s.muted;
        ctx.font = '400 13px "Inter","PingFang SC","Microsoft YaHei",sans-serif';
        ctx.textAlign = 'left'; ctx.fillText('编制对象', cX + 18, startY + 26);
        ctx.fillStyle = s.text;
        ctx.font = '600 21px "Inter","PingFang SC","Microsoft YaHei",sans-serif';
        ctx.fillText(companyName + '  现金流量表', cX + 18, startY + 58);

        // --- 格式化耗时 ---
        let timeStr;
        if (elapsed <= 0) { timeStr = '⚡'; }
        else if (elapsed < 60) { timeStr = Math.round(elapsed) + '秒'; }
        else {
            const mm = Math.floor(elapsed / 60), sec = Math.round(elapsed % 60);
            timeStr = sec > 0 ? mm + '分' + sec + '秒' : mm + '分钟';
        }

        // --- 3 指标卡: AI耗时 / 手工预估 / 输出内容 ---
        const metY = startY + 98;
        const colW = (cW - 20) / 3;
        const metrics = elapsed > 0
            ? [
                { value: timeStr, label: 'AI 耗时', color: s.accentLight },
                { value: '~2小时', label: '手工预估', color: s.muted, strike: true },
                { value: '2 Sheet', label: '输出内容', color: s.valueAlt },
            ]
            : [
                { value: '⚡', label: 'AI 全自动', color: s.accentLight },
                { value: '~2小时', label: '手工预估', color: s.muted, strike: true },
                { value: '2 Sheet', label: '输出内容', color: s.valueAlt },
            ];
        metrics.forEach((m, i) => {
            const x = cX + i * (colW + 10);
            ctx.fillStyle = s.card;
            this._roundRect(ctx, x, metY, colW, 104, 14); ctx.fill();
            ctx.strokeStyle = s.cardBorder; ctx.lineWidth = 1;
            this._roundRect(ctx, x, metY, colW, 104, 14); ctx.stroke();
            const fontSize = m.value.length <= 3 ? 32 : m.value.length <= 5 ? 26 : 22;
            ctx.fillStyle = m.color;
            ctx.font = `bold ${fontSize}px "Inter","PingFang SC","Microsoft YaHei",sans-serif`;
            ctx.textAlign = 'center'; ctx.fillText(m.value, x + colW / 2, metY + 52);
            if (m.strike) {
                const tw = ctx.measureText(m.value).width;
                ctx.strokeStyle = m.color; ctx.lineWidth = 2;
                ctx.beginPath();
                ctx.moveTo(x + colW / 2 - tw / 2 - 6, metY + 46);
                ctx.lineTo(x + colW / 2 + tw / 2 + 6, metY + 46);
                ctx.stroke();
            }
            ctx.fillStyle = s.muted;
            ctx.font = '400 13px "Inter","PingFang SC","Microsoft YaHei",sans-serif';
            ctx.fillText(m.label, x + colW / 2, metY + 78);
        });

        // --- 亮点列表 ---
        const listY = metY + 122;
        const highlights = [
            '现金流量表（直接法 + 间接法）',
            '序时账分类明细',
            '余额表 + 序时账 → 自动归类',
            '噪声过渡科目智能消除',
        ];
        highlights.forEach((name, i) => {
            const y = listY + i * 44;
            ctx.fillStyle = s.valueAlt;
            this._circle(ctx, cX + 25, y + 13, 13); ctx.fill();
            ctx.fillStyle = '#fff';
            ctx.font = 'bold 14px "Inter",sans-serif';
            ctx.textAlign = 'center'; ctx.fillText('✓', cX + 25, y + 18);
            ctx.fillStyle = s.meta;
            ctx.font = '400 17px "Inter","PingFang SC","Microsoft YaHei",sans-serif';
            ctx.textAlign = 'left'; ctx.fillText(name, cX + 46, y + 18);
            ctx.fillStyle = s.valueAlt;
            ctx.font = '600 13px "Inter",sans-serif';
            ctx.textAlign = 'right'; ctx.fillText('Done', cX + cW - 12, y + 18);
        });
        return listY + highlights.length * 44;
    },

    _drawReviewMetrics(ctx, W, startY, config, s) {
        const cX = 50, cW = W - 100;
        const companyName = this.maskCompanyName(config.companyName);
        const auditYear = config.auditYear || new Date().getFullYear();
        const elapsed = config.elapsedSeconds || 0;
        const totalChecks = config.totalChecks || 0;
        const issuesFound = config.issuesFound || 0;
        const outputFiles = config.outputFiles || [];

        // --- 公司卡片 ---
        ctx.fillStyle = s.card;
        this._roundRect(ctx, cX, startY, cW, 80, 16); ctx.fill();
        ctx.strokeStyle = s.cardBorder; ctx.lineWidth = 1;
        this._roundRect(ctx, cX, startY, cW, 80, 16); ctx.stroke();
        const lvg = ctx.createLinearGradient(cX, startY, cX, startY + 80);
        lvg.addColorStop(0, s.accent); lvg.addColorStop(1, s.accentLight);
        ctx.fillStyle = lvg; this._roundRect(ctx, cX, startY, 4, 80, 2); ctx.fill();
        ctx.fillStyle = s.muted;
        ctx.font = '400 13px "Inter","PingFang SC","Microsoft YaHei",sans-serif';
        ctx.textAlign = 'left'; ctx.fillText('复核对象', cX + 18, startY + 26);
        ctx.fillStyle = s.text;
        ctx.font = '600 21px "Inter","PingFang SC","Microsoft YaHei",sans-serif';
        ctx.fillText(companyName + '  ' + auditYear + ' 年度', cX + 18, startY + 58);

        // --- 格式化耗时 ---
        let timeStr;
        if (elapsed <= 0) { timeStr = '⚡'; }
        else if (elapsed < 60) { timeStr = Math.round(elapsed) + '秒'; }
        else {
            const mm = Math.floor(elapsed / 60), sec = Math.round(elapsed % 60);
            timeStr = sec > 0 ? mm + '分' + sec + '秒' : mm + '分钟';
        }

        // --- 3 指标卡: 检查项数 / 差异项 / 耗时 ---
        const metY = startY + 98;
        const colW = (cW - 20) / 3;
        const passRate = totalChecks > 0 ? Math.round((totalChecks - issuesFound) / totalChecks * 100) : 100;
        const metrics = [
            { value: String(totalChecks), label: '检查项数', color: s.accentLight },
            { value: issuesFound > 0 ? String(issuesFound) : '0', label: issuesFound > 0 ? '差异项' : '零差异 ✓', color: issuesFound > 0 ? '#fbbf24' : s.valueAlt },
            { value: elapsed > 0 ? timeStr : '⚡', label: elapsed > 0 ? 'AI 耗时' : 'AI 全自动', color: s.value },
        ];
        metrics.forEach((m, i) => {
            const x = cX + i * (colW + 10);
            ctx.fillStyle = s.card;
            this._roundRect(ctx, x, metY, colW, 104, 14); ctx.fill();
            ctx.strokeStyle = s.cardBorder; ctx.lineWidth = 1;
            this._roundRect(ctx, x, metY, colW, 104, 14); ctx.stroke();
            const fontSize = m.value.length <= 3 ? 32 : m.value.length <= 5 ? 26 : 22;
            ctx.fillStyle = m.color;
            ctx.font = `bold ${fontSize}px "Inter","PingFang SC","Microsoft YaHei",sans-serif`;
            ctx.textAlign = 'center'; ctx.fillText(m.value, x + colW / 2, metY + 52);
            ctx.fillStyle = s.muted;
            ctx.font = '400 13px "Inter","PingFang SC","Microsoft YaHei",sans-serif';
            ctx.fillText(m.label, x + colW / 2, metY + 78);
        });

        // --- 通过率条 ---
        const barY = metY + 120;
        ctx.fillStyle = s.card;
        this._roundRect(ctx, cX, barY, cW, 36, 10); ctx.fill();
        ctx.strokeStyle = s.cardBorder; ctx.lineWidth = 1;
        this._roundRect(ctx, cX, barY, cW, 36, 10); ctx.stroke();
        const barInner = cW - 20;
        const barX = cX + 10;
        ctx.fillStyle = 'rgba(255,255,255,0.08)';
        this._roundRect(ctx, barX, barY + 22, barInner, 6, 3); ctx.fill();
        const fillW = barInner * (passRate / 100);
        const barGrad = ctx.createLinearGradient(barX, 0, barX + fillW, 0);
        barGrad.addColorStop(0, s.accent); barGrad.addColorStop(1, s.accentLight);
        ctx.fillStyle = barGrad;
        this._roundRect(ctx, barX, barY + 22, fillW, 6, 3); ctx.fill();
        ctx.fillStyle = s.meta;
        ctx.font = '500 13px "Inter","PingFang SC","Microsoft YaHei",sans-serif';
        ctx.textAlign = 'left'; ctx.fillText('通过率', barX, barY + 16);
        ctx.fillStyle = s.accentLight;
        ctx.textAlign = 'right'; ctx.fillText(passRate + '%', barX + barInner, barY + 16);

        // --- 交付文件列表 ---
        const listY = barY + 52;
        const defaultFiles = ['报告复核（总结报告）', '报告复核明细（逐项核对）'];
        const EXCLUDE = ['分享', '好友', '链接', '复制'];
        let fileNames = outputFiles.length > 0
            ? outputFiles.filter(n => !EXCLUDE.some(w => n.includes(w)))
            : defaultFiles;
        fileNames = fileNames.slice(0, 4);

        fileNames.forEach((name, i) => {
            const y = listY + i * 44;
            ctx.fillStyle = s.valueAlt;
            this._circle(ctx, cX + 25, y + 13, 13); ctx.fill();
            ctx.fillStyle = '#fff';
            ctx.font = 'bold 14px "Inter",sans-serif';
            ctx.textAlign = 'center'; ctx.fillText('✓', cX + 25, y + 18);
            ctx.fillStyle = s.meta;
            ctx.font = '400 17px "Inter","PingFang SC","Microsoft YaHei",sans-serif';
            ctx.textAlign = 'left'; ctx.fillText(name, cX + 46, y + 18);
            ctx.fillStyle = s.valueAlt;
            ctx.font = '600 13px "Inter",sans-serif';
            ctx.textAlign = 'right'; ctx.fillText('Done', cX + cW - 12, y + 18);
        });
        return listY + fileNames.length * 44;
    },

    _drawInviteMetrics(ctx, W, startY, config, s) {
        // 5 种邀请海报变体，随机选择
        const variants = ['efficiency', 'features', 'social', 'painSolution', 'roi'];
        const variant = variants[Math.floor(Math.random() * variants.length)];
        switch (variant) {
            case 'efficiency': return this._drawInviteEfficiency(ctx, W, startY, config, s);
            case 'features': return this._drawInviteFeatures(ctx, W, startY, config, s);
            case 'social': return this._drawInviteSocial(ctx, W, startY, config, s);
            case 'painSolution': return this._drawInvitePainSolution(ctx, W, startY, config, s);
            case 'roi': return this._drawInviteROI(ctx, W, startY, config, s);
        }
    },

    // ── 通用 CTA 渐变条 ──
    _drawInviteCTA(ctx, W, cX, cW, ctaY, s) {
        const ctaGrad = ctx.createLinearGradient(cX, ctaY, cX + cW, ctaY);
        ctaGrad.addColorStop(0, s.accent); ctaGrad.addColorStop(1, s.accentLight);
        ctx.fillStyle = ctaGrad;
        this._roundRect(ctx, cX, ctaY, cW, 48, 14); ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 18px "Inter","PingFang SC","Microsoft YaHei",sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('🎁 扫码领取 7天专业版 + 200功能点', W / 2, ctaY + 31);
        return ctaY + 48;
    },

    // ── A：效率对比（手工 vs AI，数字冲击） ──
    _drawInviteEfficiency(ctx, W, startY, config, s) {
        const cX = 50, cW = W - 100;
        const rows = [
            { task: '审计底稿编制', manual: '8 小时', ai: '3 分钟', ratio: '160×' },
            { task: '报告质量复核', manual: '2 小时', ai: '10 秒', ratio: '720×' },
            { task: '数据清洗整理', manual: '半天', ai: '3 秒', ratio: '∞' },
            { task: '现金流量表', manual: '2 小时', ai: '1 分钟', ratio: '120×' },
        ];
        // 表头
        ctx.fillStyle = s.accent + '22';
        this._roundRect(ctx, cX, startY, cW, 32, 10); ctx.fill();
        ctx.font = '600 13px "Inter","PingFang SC","Microsoft YaHei",sans-serif';
        ctx.fillStyle = s.muted;
        ctx.textAlign = 'left'; ctx.fillText('工作项', cX + 16, startY + 21);
        ctx.textAlign = 'center';
        ctx.fillText('手工', cX + cW * 0.52, startY + 21);
        ctx.fillText('AI', cX + cW * 0.72, startY + 21);
        ctx.fillStyle = s.accentLight; ctx.fillText('提升', cX + cW * 0.9, startY + 21);
        // 数据行
        rows.forEach((r, i) => {
            const y = startY + 38 + i * 50;
            ctx.fillStyle = i % 2 === 0 ? s.card : 'transparent';
            this._roundRect(ctx, cX, y, cW, 44, 8); ctx.fill();
            ctx.fillStyle = s.text;
            ctx.font = '500 15px "Inter","PingFang SC","Microsoft YaHei",sans-serif';
            ctx.textAlign = 'left'; ctx.fillText(r.task, cX + 16, y + 28);
            ctx.fillStyle = s.muted;
            ctx.font = '400 14px "Inter",sans-serif';
            ctx.textAlign = 'center'; ctx.fillText(r.manual, cX + cW * 0.52, y + 28);
            const mw = ctx.measureText(r.manual).width;
            ctx.strokeStyle = s.muted; ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(cX + cW * 0.52 - mw / 2 - 4, y + 24);
            ctx.lineTo(cX + cW * 0.52 + mw / 2 + 4, y + 24);
            ctx.stroke();
            ctx.fillStyle = s.accentLight;
            ctx.font = 'bold 15px "Inter",sans-serif';
            ctx.fillText(r.ai, cX + cW * 0.72, y + 28);
            ctx.fillStyle = s.valueAlt;
            ctx.font = 'bold 14px "Inter",sans-serif';
            ctx.fillText(r.ratio, cX + cW * 0.9, y + 28);
        });
        return this._drawInviteCTA(ctx, W, cX, cW, startY + 38 + rows.length * 50 + 12, s);
    },

    // ── B：功能展示（5 条编号卖点） ──
    _drawInviteFeatures(ctx, W, startY, config, s) {
        const cX = 50, cW = W - 100;
        const features = [
            { num: '01', text: '免费智能 AI 问答，9万+条审计知识库', hl: false },
            { num: '02', text: '秒级数据清洗，免费编制现金流量表', hl: false },
            { num: '03', text: '2 分钟智能预审，提升审计沟通效率', hl: false },
            { num: '04', text: '3 分钟完成审计底稿，10 秒报告复核', hl: true },
            { num: '05', text: '1 分钟研发台账及加计扣除备查资料', hl: false },
        ];
        features.forEach((f, i) => {
            const y = startY + i * 52;
            ctx.fillStyle = f.hl ? (s.accent + '18') : s.card;
            this._roundRect(ctx, cX, y, cW, 44, 12); ctx.fill();
            if (f.hl) {
                ctx.strokeStyle = s.accentLight + '44'; ctx.lineWidth = 1;
                this._roundRect(ctx, cX, y, cW, 44, 12); ctx.stroke();
            }
            const ng = ctx.createLinearGradient(cX + 12, y + 8, cX + 40, y + 36);
            ng.addColorStop(0, s.accent); ng.addColorStop(1, s.accentLight);
            ctx.fillStyle = ng;
            this._circle(ctx, cX + 26, y + 22, 14); ctx.fill();
            ctx.fillStyle = '#fff';
            ctx.font = 'bold 12px "Inter",sans-serif';
            ctx.textAlign = 'center'; ctx.fillText(f.num, cX + 26, y + 27);
            ctx.fillStyle = f.hl ? s.text : s.meta;
            ctx.font = (f.hl ? '600' : '400') + ' 15px "Inter","PingFang SC","Microsoft YaHei",sans-serif';
            ctx.textAlign = 'left'; ctx.fillText(f.text, cX + 50, y + 27);
        });
        return this._drawInviteCTA(ctx, W, cX, cW, startY + features.length * 52 + 10, s);
    },

    // ── C：社交邀请（邀请码 + 奖励 + 亮点列表） ──
    _drawInviteSocial(ctx, W, startY, config, s) {
        const cX = 50, cW = W - 100;
        const inviteCode = config.inviteCode || this._inviteCode || '';
        // 邀请码大卡
        const codeH = 82;
        ctx.fillStyle = s.card;
        this._roundRect(ctx, cX, startY, cW, codeH, 16); ctx.fill();
        ctx.strokeStyle = s.cardBorder; ctx.lineWidth = 1;
        this._roundRect(ctx, cX, startY, cW, codeH, 16); ctx.stroke();
        const lvg = ctx.createLinearGradient(cX, startY, cX, startY + codeH);
        lvg.addColorStop(0, s.accent); lvg.addColorStop(1, s.accentLight);
        ctx.fillStyle = lvg; this._roundRect(ctx, cX, startY, 4, codeH, 2); ctx.fill();
        ctx.fillStyle = s.muted;
        ctx.font = '400 13px "Inter","PingFang SC","Microsoft YaHei",sans-serif';
        ctx.textAlign = 'left'; ctx.fillText('🎁 专属邀请码', cX + 20, startY + 24);
        ctx.fillStyle = s.text;
        ctx.font = 'bold 32px "Inter","Menlo","Consolas",monospace';
        ctx.textAlign = 'center'; ctx.fillText(inviteCode, cX + cW / 2, startY + 62);
        // 双栏奖励
        const rY = startY + codeH + 8;
        const colW = (cW - 10) / 2, rH = 68;
        [{ emoji: '🧑', title: '你获得', desc: '3天专业版 + 50点', c: s.accentLight },
        { emoji: '👋', title: '好友获得', desc: '7天专业版试用', c: s.valueAlt }].forEach((r, i) => {
            const x = cX + i * (colW + 10);
            ctx.fillStyle = s.card;
            this._roundRect(ctx, x, rY, colW, rH, 14); ctx.fill();
            ctx.strokeStyle = s.cardBorder; ctx.lineWidth = 1;
            this._roundRect(ctx, x, rY, colW, rH, 14); ctx.stroke();
            ctx.fillStyle = r.c;
            ctx.font = 'bold 14px "Inter","PingFang SC","Microsoft YaHei",sans-serif';
            ctx.textAlign = 'center'; ctx.fillText(r.emoji + ' ' + r.title, x + colW / 2, rY + 22);
            ctx.fillStyle = s.text;
            ctx.font = '600 13px "Inter","PingFang SC","Microsoft YaHei",sans-serif';
            ctx.fillText(r.desc, x + colW / 2, rY + 48);
        });
        // 功能亮点
        const lY = rY + rH + 10;
        const feats = [
            { icon: '🚀', text: '3分钟底稿+报告，全流程自动化' },
            { icon: '⚡', text: '秒级数据清洗，免费编制现金流量表' },
            { icon: '📊', text: '自动编制研发费用台账' },
            { icon: '📚', text: '9万+条审计知识库随时调取' },
            { icon: '🛡️', text: '预审检查 · 报告复核 · 税审 一站式' },
        ];
        feats.forEach((f, i) => {
            const y = lY + i * 30;
            ctx.fillStyle = s.accent + '33';
            this._circle(ctx, cX + 16, y + 10, 12); ctx.fill();
            ctx.fillStyle = s.text;
            ctx.font = '400 13px "Inter",sans-serif';
            ctx.textAlign = 'center'; ctx.fillText(f.icon, cX + 16, y + 15);
            ctx.fillStyle = s.meta;
            ctx.font = '400 15px "Inter","PingFang SC","Microsoft YaHei",sans-serif';
            ctx.textAlign = 'left'; ctx.fillText(f.text, cX + 36, y + 15);
        });
        return lY + feats.length * 30;
    },

    // ── D：痛点→方案（审计人情感共鸣） ──
    _drawInvitePainSolution(ctx, W, startY, config, s) {
        const cX = 50, cW = W - 100;
        const pairs = [
            { pain: '😤 手工整理 3 天', solution: '⚡ AI 3 分钟出稿' },
            { pain: '😤 报告核对 3 遍', solution: '✅ 10 秒自动校验' },
            { pain: '😤 现金流手编半天', solution: '📊 一键自动编制' },
            { pain: '😤 翻准则找半天', solution: '💡 一问就知道' },
            { pain: '😤 研发台账填到崩溃', solution: '📋 1 分钟自动生成' },
        ];
        pairs.forEach((p, i) => {
            const y = startY + i * 52;
            ctx.fillStyle = s.card;
            this._roundRect(ctx, cX, y, cW, 44, 12); ctx.fill();
            // 痛点
            ctx.fillStyle = s.muted;
            ctx.font = '400 14px "Inter","PingFang SC","Microsoft YaHei",sans-serif';
            ctx.textAlign = 'left'; ctx.fillText(p.pain, cX + 14, y + 28);
            // 箭头
            ctx.fillStyle = s.accentLight;
            ctx.font = 'bold 18px "Inter",sans-serif';
            ctx.textAlign = 'center'; ctx.fillText('→', cX + cW * 0.48, y + 28);
            // 方案
            ctx.fillStyle = s.text;
            ctx.font = '600 14px "Inter","PingFang SC","Microsoft YaHei",sans-serif';
            ctx.textAlign = 'left'; ctx.fillText(p.solution, cX + cW * 0.54, y + 28);
        });
        return this._drawInviteCTA(ctx, W, cX, cW, startY + pairs.length * 52 + 10, s);
    },

    // ── E：ROI 数字冲击（大数字 + 指标 + 标签云） ──
    _drawInviteROI(ctx, W, startY, config, s) {
        const cX = 50, cW = W - 100;
        // 大数字卡
        const cardH = 100;
        ctx.fillStyle = s.card;
        this._roundRect(ctx, cX, startY, cW, cardH, 16); ctx.fill();
        ctx.strokeStyle = s.cardBorder; ctx.lineWidth = 1;
        this._roundRect(ctx, cX, startY, cW, cardH, 16); ctx.stroke();
        const bg = ctx.createLinearGradient(cX, startY, cX + cW, startY + cardH);
        bg.addColorStop(0, s.accent + '15'); bg.addColorStop(1, s.accentLight + '15');
        ctx.fillStyle = bg; this._roundRect(ctx, cX, startY, cW, cardH, 16); ctx.fill();
        ctx.fillStyle = s.accentLight;
        ctx.font = 'bold 48px "Inter",sans-serif';
        ctx.textAlign = 'center'; ctx.fillText('100×', W / 2, startY + 52);
        ctx.fillStyle = s.muted;
        ctx.font = '500 14px "Inter","PingFang SC","Microsoft YaHei",sans-serif';
        ctx.fillText('平均效率提升倍数（实测数据）', W / 2, startY + 78);
        // 3 指标
        const mY = startY + cardH + 12;
        const colW = (cW - 20) / 3;
        [{ v: '30+', l: '兼容格式' }, { v: '9万+', l: '知识库条目' }, { v: '3分钟', l: '出底稿' }].forEach((m, i) => {
            const x = cX + i * (colW + 10);
            ctx.fillStyle = s.card;
            this._roundRect(ctx, x, mY, colW, 80, 12); ctx.fill();
            ctx.fillStyle = s.value;
            ctx.font = 'bold 24px "Inter","PingFang SC","Microsoft YaHei",sans-serif';
            ctx.textAlign = 'center'; ctx.fillText(m.v, x + colW / 2, mY + 36);
            ctx.fillStyle = s.muted;
            ctx.font = '400 13px "Inter","PingFang SC","Microsoft YaHei",sans-serif';
            ctx.fillText(m.l, x + colW / 2, mY + 60);
        });
        // 功能标签云
        const tY = mY + 96;
        const tags = ['底稿编制', '报告复核', '智能预审', '数据清洗', '研发台账', '税审'];
        const tf = '400 13px "Inter","PingFang SC","Microsoft YaHei",sans-serif';
        ctx.font = tf;
        let tx = cX;
        tags.forEach(tag => {
            const tw = ctx.measureText(tag).width + 20;
            if (tx + tw > cX + cW) return;
            ctx.fillStyle = s.accent + '22';
            this._roundRect(ctx, tx, tY, tw, 28, 8); ctx.fill();
            ctx.fillStyle = s.accentLight;
            ctx.font = tf;
            ctx.textAlign = 'left'; ctx.fillText(tag, tx + 10, tY + 19);
            tx += tw + 8;
        });
        return this._drawInviteCTA(ctx, W, cX, cW, tY + 40, s);
    },

    async _drawFooter(ctx, W, H, shareUrl, scene, s, metricsEndY) {
        const cX = 50, cW = W - 100;

        // QR 锚定底部（为底部品牌栏留 60px）
        const qrS = 140;
        const qrX = W - 50 - qrS;
        const qrLabelY = H - 76;                    // "扫码免费体验" 文字底边
        const qrY = qrLabelY - 18 - qrS;           // QR 图块顶边
        const qrBlockT = qrY - 8;                   // 白色背景顶边

        // 分隔线 — 与 QR 白色背景顶部对齐
        const fY = qrBlockT - 20;
        const lineGrad = ctx.createLinearGradient(cX, fY, cX + cW, fY);
        lineGrad.addColorStop(0, 'rgba(0,0,0,0)');
        lineGrad.addColorStop(0.3, s.accent + '55');
        lineGrad.addColorStop(0.7, s.accentLight + '55');
        lineGrad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.strokeStyle = lineGrad; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(cX, fY); ctx.lineTo(cX + cW, fY); ctx.stroke();

        // QR 二维码（右侧，紧贴底部）
        ctx.fillStyle = '#ffffff';
        this._roundRect(ctx, qrX - 8, qrBlockT, qrS + 16, qrS + 16, 12); ctx.fill();
        ctx.strokeStyle = s.accentLight + '55'; ctx.lineWidth = 1.5;
        this._roundRect(ctx, qrX - 8, qrBlockT, qrS + 16, qrS + 16, 12); ctx.stroke();
        this._drawQRCode(ctx, shareUrl, qrX, qrY, qrS, s);
        ctx.fillStyle = s.muted;
        ctx.font = '400 12px "Inter","PingFang SC","Microsoft YaHei",sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(this._inviteCode ? '扫码直达注册' : '扫码免费体验', qrX + qrS / 2, qrLabelY);

        // 左侧文案（与 QR 同区域，从 fY+20 开始）
        const ltY = fY + 20;
        ctx.fillStyle = s.text;
        ctx.font = '700 19px "Inter","PingFang SC","Microsoft YaHei",sans-serif';
        ctx.textAlign = 'left';
        const isInvite = scene === 'invite_share';
        const ctaMap = {
            invite_share: '🎁 扫码立即领取  7天专业版+200点',
            review_complete: '👉 扫码体验  报告质量复核',
            cashflow_complete: '👉 扫码体验  现金流量表自动编制',
            preaudit_complete: '👉 扫码体验  资料上传即检查',
            tax_complete: '👉 扫码体验  税审底稿全套生成',
            knowledge_qa: '👉 扫码体验  9万+条审计知识库',
            rd_complete: '👉 扫码体验  研发费台账自动输出',
        };
        ctx.fillText(this._customCTA || ctaMap[scene] || '👉 扫码体验  余额表进去底稿出来', cX, ltY + 20);
        const benefitMap = {
            invite_share: [
                { icon: '✅', text: '扫码注册即可领取 7 天专业版权益' },
                { icon: '🎁', text: `邀请码 ${this._inviteCode || ''}  额外获得 200 功能点`, highlight: true },
            ],
            review_complete: [
                { icon: '⚡', text: '上传报告，222 项自动核对，问题秒定位' },
                { icon: '📌', text: '勾稽关系校验 + 报表数据一致性检查' },
            ],
            cashflow_complete: [
                { icon: '⚡', text: '余额表+序时账上传，现金流量表自动生成' },
                { icon: '📌', text: '直接法+间接法双表，序时账自动归类分摘' },
            ],
            preaudit_complete: [
                { icon: '⚡', text: '上传余额表+报表，17大类检查自动完成' },
                { icon: '🛡️', text: '下场前检查数据完整性，提前发现风险点' },
            ],
            tax_complete: [
                { icon: '⚡', text: '余额表上传，汇算清缴鉴证底稿自动生成' },
                { icon: '📌', text: '主表+附表+底稿全套输出，减少手工填报' },
            ],
            knowledge_qa: [
                { icon: '⚡', text: '准则原文+实务问答，一问即达' },
                { icon: '📚', text: '9万+条知识库，覆盖准则、实务、监管指引' },
            ],
            rd_complete: [
                { icon: '⚡', text: '分配表+台账 7 份文件一次输出' },
                { icon: '📌', text: '工时法/比例法自动分配，尾差自动修正' },
            ],
        };
        const benefits = benefitMap[scene] || [
            { icon: '⚡', text: '余额表进，底稿+报告出，资料齐全即出' },
            { icon: '🔥', text: '预审 · 勾稽 · 报告  全流程自动化' },
        ];
        if (!isInvite && this._inviteCode) {
            benefits.push({ icon: '🎁', text: `邀请码 ${this._inviteCode}  注册双方各得专业版`, highlight: true });
        } else if (!isInvite) {
            benefits.push({ icon: '💡', text: '小事务所也能用的专业工具' });
        }
        benefits.forEach((b, i) => {
            ctx.fillStyle = (i === 0 ? s.accentLight : (b.highlight ? s.valueAlt : s.muted));
            ctx.font = ((i === 0 || b.highlight) ? '500' : '400') + ' 14px "Inter","PingFang SC","Microsoft YaHei",sans-serif';
            ctx.fillText(b.icon + '  ' + b.text, cX, ltY + 54 + i * 26);
        });
        const urlY = ltY + 54 + benefits.length * 26 + 10;
        ctx.fillStyle = s.accentLight;
        ctx.font = '500 13px "Inter","PingFang SC","Microsoft YaHei",sans-serif';
        const displayHost = window.location.hostname === '127.0.0.1' || window.location.hostname === 'localhost'
            ? 'www.opencpai.com/chat' : window.location.host + '/chat';
        ctx.fillText('  ' + displayHost, cX, urlY);

        // 底部品牌栏
        const bY = H - 36;
        ctx.fillStyle = s.brandBar; ctx.fillRect(0, bY - 16, W, 52);
        const bLineGrad = ctx.createLinearGradient(0, bY - 16, W, bY - 16);
        bLineGrad.addColorStop(0, 'rgba(0,0,0,0)');
        bLineGrad.addColorStop(0.5, s.accent + '44');
        bLineGrad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.strokeStyle = bLineGrad; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(0, bY - 16); ctx.lineTo(W, bY - 16); ctx.stroke();
        ctx.fillStyle = s.meta;
        ctx.font = '500 13px "宋体","SimSun","Noto Serif SC",serif';
        ctx.textAlign = 'center';
        if (scene === 'invite_share') {
            ctx.fillText('已服务 100+ 机构  ·  数据加密  ·  等保三级认证中', W / 2, bY + 4);
        } else {
            ctx.fillText('审小智 OpenCPAi  ·  懂审计，更懂你', W / 2, bY + 4);
        }
    },

    _drawQRCode(ctx, text, x, y, size, s) {
        if (window.qrcodegen) {
            try {
                const QRC = window.qrcodegen.QrCode;
                const qr = QRC.encodeText(text, QRC.Ecc.MEDIUM);
                const cell = size / (qr.size + 2);
                const off = cell;
                ctx.fillStyle = (s && s.qrBg) || '#ffffff'; ctx.fillRect(x, y, size, size);
                ctx.fillStyle = (s && s.qrFg) || '#111111';
                for (let r = 0; r < qr.size; r++) for (let c = 0; c < qr.size; c++)
                    if (qr.getModule(c, r)) ctx.fillRect(x + off + c * cell, y + off + r * cell, cell, cell);
                return;
            } catch (e) { console.warn('QR失败:', e); }
        }
        ctx.fillStyle = '#ffffff'; ctx.fillRect(x, y, size, size);
        ctx.fillStyle = '#111111'; ctx.font = '13px "Inter",sans-serif';
        const qrFallbackHost = window.location.hostname === '127.0.0.1' || window.location.hostname === 'localhost'
            ? 'opencpai.com' : window.location.host;
        ctx.textAlign = 'center'; ctx.fillText(qrFallbackHost, x + size / 2, y + size / 2);
    },

    _roundRect(ctx, x, y, w, h, r) {
        ctx.beginPath();
        ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r);
        ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
        ctx.lineTo(x + r, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - r);
        ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y);
        ctx.closePath();
    },

    _circle(ctx, cx, cy, r) { ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.closePath(); },

    async _loadImage(src) {
        if (this._imgCache && this._imgCache[src]) return this._imgCache[src];
        // 用 fetch+blob 加载，确保 canvas 不被污染（同源 blob URL 始终可用）
        const resp = await fetch(src);
        if (!resp.ok) throw new Error('fetch failed: ' + src);
        const blob = await resp.blob();
        const blobUrl = URL.createObjectURL(blob);
        return new Promise((resolve, reject) => {
            const img = new Image();
            img.onload = () => {
                URL.revokeObjectURL(blobUrl);
                if (!this._imgCache) this._imgCache = {};
                this._imgCache[src] = img;
                resolve(img);
            };
            img.onerror = () => { URL.revokeObjectURL(blobUrl); reject(new Error('img load failed')); };
            img.src = blobUrl;
        });
    },

    _wrapText(ctx, text, maxW) {
        const lines = []; let cur = '';
        for (let i = 0; i < text.length; i++) {
            const t = cur + text[i];
            if (ctx.measureText(t).width > maxW && cur.length > 0) { lines.push(cur); cur = text[i]; }
            else cur = t;
        }
        if (cur) lines.push(cur);
        return lines;
    },

    _inviteCode: null,
    _inviteUrl: null,

    /**
     * 获取用户邀请码（缓存，只请求一次）
     */
    async _fetchInviteCode() {
        if (this._inviteCode) return this._inviteCode;
        try {
            const backendUrl = window.ChatInput?.backendUrl || '';
            const resp = await window.utils.fetchWithAuth(`${backendUrl}/api/invite/my-code`);
            if (resp.ok) {
                const json = await resp.json();
                if (json.success && json.data?.code) {
                    this._inviteCode = json.data.code;
                    return this._inviteCode;
                }
            }
        } catch (e) {
            console.warn('[SharePoster] 获取邀请码失败:', e);
        }
        return null;
    },

    async _buildShareUrl() {
        const code = await this._fetchInviteCode();
        if (code) {
            const origin = window.location.origin;
            this._inviteUrl = `${origin}/auth/register.html?ref=${code}`;
            return this._inviteUrl;
        }
        return window.location.origin + '/chat';
    },

    shareAuditResult(data) {
        const state = window.ChatState?.state || {};
        let scene = 'audit_complete';
        if (data?.task_type === 'tax_audit') scene = 'tax_complete';
        else if (data?.scene === 'preaudit_complete') scene = 'preaudit_complete';
        else if (data?.scene === 'review_complete') scene = 'review_complete';
        else if (data?.scene === 'cashflow_complete' || data?.task_type === 'cashflow_generate') scene = 'cashflow_complete';
        this.showShareModal({
            scene,
            companyName: data?.company_name || state.companyName || '未知公司',
            auditYear: data?.audit_year || new Date().getFullYear().toString(),
            elapsedSeconds: data?.elapsed_seconds || 0,
            outputFiles: data?.output_files || [],
            taskId: data?.task_id || state.taskId,
            totalChecks: data?.total_checks || 0,
            issuesFound: data?.issues_found || 0,
        });
    },

    /**
     * 报告复核完成 → 分享海报入口
     */
    shareReviewResult(data) {
        this.showShareModal({
            scene: 'review_complete',
            companyName: data?.company_name || '未知公司',
            auditYear: data?.review_year || new Date().getFullYear().toString(),
            elapsedSeconds: data?.processing_time || 0,
            outputFiles: data?.output_file_names || [],
            totalChecks: data?.total_checks || 0,
            issuesFound: data?.issues_found || 0,
        });
    },

    /**
     * 现金流量表编制完成 → 分享海报入口
     */
    shareCashflowResult(data) {
        this.showShareModal({
            scene: 'cashflow_complete',
            companyName: data?.company_name || '未知公司',
            elapsedSeconds: data?.elapsed_seconds || 0,
        });
    },

    shareFromHistory(taskId, companyName, auditYear, taskType) {
        this.showShareModal({
            scene: taskType === 'tax_audit' ? 'tax_complete' : (taskType === 'rd_ledger' ? 'rd_complete' : 'audit_complete'),
            companyName: companyName || '未知公司',
            auditYear: auditYear || new Date().getFullYear().toString(),
            elapsedSeconds: 0, outputFiles: [], taskId,
        });
    },
};

if (typeof window !== 'undefined') window.SharePoster = SharePoster;
