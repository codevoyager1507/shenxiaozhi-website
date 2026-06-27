/**
 * Command Palette — Ctrl+K / Cmd+K 全局命令面板
 * ============================================
 * 职责: 跨服务搜索功能并启动 (复用 /api/v2/features/catalog)
 *  - 触发: Ctrl+K / Cmd+K
 *  - 上下方向键导航，Enter 启动
 *  - Esc 关闭
 *  - 启动逻辑同 ToolsPanel._launchFeature
 */
'use strict';

const CommandPalette = {
    _catalog: [],
    _filtered: [],
    _activeIdx: 0,
    _open: false,

    async init() {
        document.addEventListener('keydown', e => this._onKey(e));
        await this._loadCatalog();
        console.log('[CommandPalette] 初始化完成，已加载', this._catalog.length, '项');
    },

    async _loadCatalog() {
        try {
            const base = window.AppConfig?.getApiBaseUrl?.() || '';
            const res = await fetch(`${base}/api/v2/features/catalog`);
            if (!res.ok) throw new Error(window.utils.friendlyHttpError(res.status));
            const data = await res.json();
            this._catalog = data.items || [];
        } catch (err) {
            console.warn('[CommandPalette] catalog 加载失败:', err);
            this._catalog = [];
        }
    },

    _onKey(e) {
        const isCmdK = (e.ctrlKey || e.metaKey) && (e.key === 'k' || e.key === 'K');
        if (isCmdK) {
            e.preventDefault();
            this._open ? this.close() : this.open();
            return;
        }
        if (!this._open) return;
        if (e.key === 'Escape') { e.preventDefault(); this.close(); return; }
        if (e.key === 'ArrowDown') { e.preventDefault(); this._move(1); return; }
        if (e.key === 'ArrowUp') { e.preventDefault(); this._move(-1); return; }
        if (e.key === 'Enter') { e.preventDefault(); this._activate(); return; }
    },

    open() {
        this._open = true;
        if (!document.getElementById('cmdk-modal')) {
            this._render();
        }
        document.getElementById('cmdk-modal').classList.remove('hidden');
        const $input = document.getElementById('cmdk-input');
        $input.value = '';
        this._filtered = this._catalog;
        this._activeIdx = 0;
        this._renderList();
        setTimeout(() => $input.focus(), 50);
    },

    close() {
        this._open = false;
        const m = document.getElementById('cmdk-modal');
        if (m) m.classList.add('hidden');
    },

    _render() {
        // 注入样式
        if (!document.getElementById('cmdk-style')) {
            const style = document.createElement('style');
            style.id = 'cmdk-style';
            style.textContent = `
                #cmdk-modal{position:fixed;inset:0;z-index:9999;background:rgba(0,0,0,0.6);
                    display:flex;align-items:flex-start;justify-content:center;padding-top:15vh;}
                #cmdk-panel{width:min(640px,90vw);background:#1f2937;border:1px solid rgba(75,85,99,0.5);
                    border-radius:12px;box-shadow:0 25px 50px rgba(0,0,0,0.5);overflow:hidden;}
                #cmdk-input{width:100%;padding:14px 16px;background:transparent;color:#fff;
                    border:none;outline:none;font-size:15px;border-bottom:1px solid rgba(75,85,99,0.4);}
                #cmdk-list{max-height:50vh;overflow-y:auto;}
                .cmdk-item{display:flex;align-items:center;gap:10px;padding:10px 16px;cursor:pointer;color:#d1d5db;font-size:13px;}
                .cmdk-item:hover,.cmdk-item.active{background:rgba(59,130,246,0.15);color:#fff;}
                .cmdk-item .icn{font-size:18px;width:24px;text-align:center;}
                .cmdk-item .meta{margin-left:auto;font-size:10px;color:#6b7280;}
                .cmdk-item.blocked{opacity:0.4;cursor:not-allowed;}
            `;
            document.head.appendChild(style);
        }
        const html = `
            <div id="cmdk-modal" class="hidden" onclick="if(event.target.id==='cmdk-modal') CommandPalette.close()">
                <div id="cmdk-panel">
                    <input id="cmdk-input" type="text" placeholder="🔎 搜索功能：余额表 / 银行流水 / 函证..." autocomplete="off" />
                    <div id="cmdk-list"></div>
                    <div style="padding:6px 12px;font-size:10px;color:#6b7280;border-top:1px solid rgba(75,85,99,0.3)">
                        ↑↓ 导航 · Enter 启动 · Esc 关闭
                    </div>
                </div>
            </div>
        `;
        document.body.insertAdjacentHTML('beforeend', html);
        document.getElementById('cmdk-input').addEventListener('input', e => {
            const kw = e.target.value.trim().toLowerCase();
            this._filtered = !kw ? this._catalog : this._catalog.filter(f => {
                const hay = [f.name, f.description, ...(f.tags || []), ...(f.search_keywords || [])].join(' ').toLowerCase();
                return hay.includes(kw);
            });
            this._activeIdx = 0;
            this._renderList();
        });
    },

    _renderList() {
        const $list = document.getElementById('cmdk-list');
        if (!$list) return;
        if (this._filtered.length === 0) {
            $list.innerHTML = `<div style="padding:20px;text-align:center;color:#6b7280;font-size:12px">无匹配结果</div>`;
            return;
        }
        $list.innerHTML = this._filtered.slice(0, 30).map((f, i) => {
            const blocked = f.is_blocked ? 'blocked' : '';
            const active = i === this._activeIdx ? 'active' : '';
            const cost = f.credit_cost > 0 ? `${f.credit_cost}点` : '免费';
            return `
                <div class="cmdk-item ${active} ${blocked}" data-idx="${i}">
                    <span class="icn">${f.icon || '🧰'}</span>
                    <div style="flex:1;min-width:0">
                        <div style="font-weight:500">${f.name}</div>
                        <div style="font-size:11px;color:#9ca3af;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${f.description || ''}</div>
                    </div>
                    <span class="meta">${cost} · ${f.placement?.service || ''}</span>
                </div>
            `;
        }).join('');
        $list.querySelectorAll('.cmdk-item').forEach(el => {
            el.addEventListener('click', () => {
                this._activeIdx = parseInt(el.dataset.idx, 10);
                this._activate();
            });
        });
    },

    _move(delta) {
        if (this._filtered.length === 0) return;
        this._activeIdx = (this._activeIdx + delta + this._filtered.length) % this._filtered.length;
        this._renderList();
        const el = document.querySelector('.cmdk-item.active');
        if (el) el.scrollIntoView({ block: 'nearest' });
    },

    _activate() {
        const f = this._filtered[this._activeIdx];
        if (!f) return;
        if (f.is_blocked) {
            console.log('[CommandPalette] 该功能未就绪:', f.id);
            return;
        }
        this.close();
        // 优先复用 ToolsPanel 的 launcher
        if (window.ToolsPanel?._launchFeature) {
            window.ToolsPanel._launchFeature(f.id);
        } else {
            console.log('[CommandPalette] 启动 feature:', f.id);
        }
    },
};

window.CommandPalette = CommandPalette;
document.addEventListener('DOMContentLoaded', () => CommandPalette.init());
