/**
 * bank-flow-suite.js — 银行流水核查套件 (3 子 Tab 合并卡片)
 *
 * 用一个卡片 + 三 Tab 整合：
 *   Tab 1: 🏦 清洗银行流水  → BankFlowModule
 *   Tab 2: 🔗 银行余额核对  → BankFlowReconcileModule
 *   Tab 3: 🔍 大额双向测试  → BankGlMatchModule
 *
 * 仅在 window.__DEV_FEATURES__ 包含任一对应 key 时启用。
 */

'use strict';

const BankFlowSuiteModule = {

    _tabs: [
        { idx: 1, icon: '🏦', label: '清洗银行流水', mod: () => window.BankFlowModule, mountCls: 'bfs-mount-1', sampleId: 'clean_bank_flow' },
        { idx: 2, icon: '🔗', label: '银行余额核对', mod: () => window.BankFlowReconcileModule, mountCls: 'bfs-mount-2', sampleId: 'reconcile_bank_balance' },
        { idx: 3, icon: '🔍', label: '大额双向测试', mod: () => window.BankGlMatchModule, mountCls: 'bfs-mount-3', sampleId: 'bank_gl_match_large' },
    ],

    showTaskCard() {
        console.log('[BankFlowSuite] showTaskCard');

        const chatInput = window.ChatInput;
        const welcomeScreen = document.getElementById('welcome-screen');
        const isWelcomeVisible = welcomeScreen && !welcomeScreen.classList.contains('hidden');
        chatInput?.showChatMode?.();
        welcomeScreen?.classList.add('hidden');
        document.getElementById('messages-container')?.classList.remove('hidden');
        if (isWelcomeVisible) {
            window.ChatMessages?.addMessage?.('🏦 银行流水核查', 'user');
        }

        const cardId = 'bfs-card-' + Date.now();
        const tabsHtml = this._tabs.map(t => {
            const active = t.idx === 1;
            const cls = active
                ? 'bfs-tab flex-1 px-3 py-2 rounded-lg text-sm font-medium transition-all bg-sky-500/20 text-sky-300 border border-sky-500/30 oc-tab-active-sky'
                : 'bfs-tab flex-1 px-3 py-2 rounded-lg text-sm font-medium transition-all text-gray-400 hover:text-gray-200 hover:bg-white/5';
            const styl = active ? 'cursor:pointer' : 'cursor:pointer;background:transparent;border:1px solid transparent';
            return `<button type="button" data-tab="${t.idx}" onclick="BankFlowSuiteModule._switchTab(this, ${t.idx})"
                        class="${cls}" style="${styl}">${t.icon} ${t.label}</button>`;
        }).join('');

        const panelsHtml = this._tabs.map(t => `
            <div class="bfs-panel bfs-panel-${t.idx} ${t.idx === 1 ? '' : 'hidden'}">
                <div class="${t.mountCls}"></div>
            </div>`).join('');

        const cardHtml = `
        <div id="${cardId}" class="bfs-suite-card space-y-4 p-5 rounded-2xl border border-white/20 bg-gradient-to-br from-white/10 to-white/5 oc-upload-card" style="width:600px;max-width:min(600px,92vw)">
            <div class="flex items-center justify-between pb-3 border-b border-white/10">
                <div class="flex items-center gap-2">
                    <span class="text-xl">🏦</span>
                    <span class="font-semibold text-lg">银行流水核查</span>
                    <span class="px-2 py-0.5 rounded text-[10px] font-medium bg-amber-500/20 text-amber-300 border border-amber-500/30 oc-badge-amber">DEV</span>
                </div>
                <div class="flex items-center gap-2">
                    <div class="flex items-center rounded-lg overflow-hidden border border-white/15" style="height:26px">
                        <button type="button" data-module-id="clean_bank_flow"
                            onclick="AuditSampleHelper.downloadSample(this.dataset.moduleId)"
                            class="bfs-sample-download flex items-center gap-1 px-2.5 text-xs text-sky-300 hover:bg-sky-500/15 transition-colors h-full"
                            style="background:rgba(56,189,248,0.08);border:none;cursor:pointer" title="下载测试样本文件">
                            <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"/></svg>
                            <span>测试样本</span>
                        </button>
                        <div class="w-px h-full bg-white/15"></div>
                        <button type="button" data-module-id="clean_bank_flow"
                            onclick="AuditSampleHelper.runDemo(this.dataset.moduleId, this)"
                            class="bfs-sample-demo flex items-center gap-1 px-2.5 text-xs text-sky-300 hover:bg-sky-500/15 transition-colors h-full"
                            style="background:rgba(56,189,248,0.08);border:none;cursor:pointer" title="使用测试样本直接运行演示">
                            <svg class="w-3.5 h-3.5" fill="currentColor" viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>
                            <span>样本演示</span>
                        </button>
                    </div>
                    <span class="bfs-active-badge px-2.5 py-0.5 rounded-full text-xs font-medium bg-sky-500/20 text-sky-300 border border-sky-500/30 oc-badge-sky">待上传</span>
                </div>
            </div>

            <div class="bfs-tabs flex gap-1 p-1 rounded-xl bg-white/5 border border-white/10">
                ${tabsHtml}
            </div>

            ${panelsHtml}
        </div>`;

        window.ChatMessages?.addMessageHTML?.(cardHtml, 'assistant');

        // 渲染后挂载 3 个子模块，然后建立 badge 观察器
        setTimeout(() => {
            this._mountAll(cardId);
            this._observeBadges(cardId);
        }, 0);
    },

    _mountAll(cardId) {
        const card = document.getElementById(cardId);
        if (!card) return;
        for (const t of this._tabs) {
            const mountEl = card.querySelector('.' + t.mountCls);
            const mod = t.mod();
            if (!mountEl) continue;
            if (!mod || typeof mod.showTaskCard !== 'function') {
                mountEl.innerHTML = `<div class="text-xs text-rose-400/80 p-3">⚠️ ${t.label} 模块未加载</div>`;
                continue;
            }
            try {
                mod.showTaskCard({ embedded: true, mount: mountEl });
            } catch (err) {
                console.error('[BankFlowSuite] 挂载失败', t.label, err);
                mountEl.innerHTML = `<div class="text-xs text-rose-400/80 p-3">⚠️ ${t.label} 加载失败：${String(err?.message || err)}</div>`;
            }
        }
    },

    _switchTab(btn, idx) {
        const card = btn.closest('.bfs-suite-card');
        if (!card) return;
        card.querySelectorAll('.bfs-tab').forEach(b => {
            const i = Number(b.dataset.tab);
            if (i === idx) {
                b.className = 'bfs-tab flex-1 px-3 py-2 rounded-lg text-sm font-medium transition-all bg-sky-500/20 text-sky-300 border border-sky-500/30 oc-tab-active-sky';
                b.style.background = '';
                b.style.border = '';
                b.style.cursor = 'pointer';
            } else {
                b.className = 'bfs-tab flex-1 px-3 py-2 rounded-lg text-sm font-medium transition-all text-gray-400 hover:text-gray-200 hover:bg-white/5';
                b.style.background = 'transparent';
                b.style.border = '1px solid transparent';
                b.style.cursor = 'pointer';
            }
        });
        for (const t of this._tabs) {
            const p = card.querySelector(`.bfs-panel-${t.idx}`);
            if (!p) continue;
            if (t.idx === idx) p.classList.remove('hidden');
            else p.classList.add('hidden');
        }

        // 同步“测试样本/样本演示”按钮的 moduleId
        const tab = this._tabs.find(t => t.idx === idx);
        if (tab) {
            const dlBtn = card.querySelector('.bfs-sample-download');
            const demoBtn = card.querySelector('.bfs-sample-demo');
            if (dlBtn) dlBtn.dataset.moduleId = tab.sampleId;
            if (demoBtn) demoBtn.dataset.moduleId = tab.sampleId;
        }        // 切换时同步 suite badge 到新激活 Tab 的状态
        this._syncSuiteBadge(card, idx);
    },

    _syncSuiteBadge(card, idx) {
        const suiteBadge = card.querySelector('.bfs-active-badge');
        if (!suiteBadge) return;
        const badgeSels = { 1: '.bf-status-badge', 2: '.bfr-status-badge', 3: '.bgm-status-badge' };
        const panelEl = card.querySelector(`.bfs-panel-${idx}`);
        const badgeEl = panelEl?.querySelector(badgeSels[idx]);
        if (!badgeEl) return;
        suiteBadge.textContent = badgeEl.textContent;
        const m = badgeEl.className.match(/bg-(\w+)-500\/20/);
        const c = m ? m[1] : 'sky';
        suiteBadge.className = `bfs-active-badge px-2.5 py-0.5 rounded-full text-xs font-medium bg-${c}-500/20 text-${c}-300 border border-${c}-500/30 oc-badge-${c}`;
    },

    _observeBadges(cardId) {
        const card = document.getElementById(cardId);
        if (!card) return;
        const configs = [
            { idx: 1, panel: '.bfs-panel-1', badge: '.bf-status-badge' },
            { idx: 2, panel: '.bfs-panel-2', badge: '.bfr-status-badge' },
            { idx: 3, panel: '.bfs-panel-3', badge: '.bgm-status-badge' },
        ];
        for (const { idx, panel, badge } of configs) {
            const panelEl = card.querySelector(panel);
            if (!panelEl) continue;
            const badgeEl = panelEl.querySelector(badge);
            if (!badgeEl) continue;
            new MutationObserver(() => {
                if (!panelEl.classList.contains('hidden')) {
                    this._syncSuiteBadge(card, idx);
                }
            }).observe(badgeEl, { childList: true, subtree: true, attributes: true, characterData: true });
        }
    },
};

window.BankFlowSuiteModule = BankFlowSuiteModule;
console.log('[BankFlowSuite] module loaded');
