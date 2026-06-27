/**
 * invite-drawer.js — 邀请好友右侧抽屉面板
 * 
 * 功能:
 *   - 从 /invite/stats 加载邀请码、统计、记录
 *   - 复制邀请码 / 复制链接 / 复制分享文案 / 复制海报文案
 *   - 展示最近邀请记录（简要版，完整版跳转 wallet）
 */
(function () {
    'use strict';

    let _loaded = false;
    let _code = '';
    let _link = '';
    let _allRecords = [];

    // ── 加载数据 ──
    async function load() {
        if (_loaded) return;
        const loading = document.getElementById('invite-drawer-loading');
        const content = document.getElementById('invite-drawer-content');
        if (!loading || !content) return;

        loading.classList.remove('hidden');
        content.classList.add('hidden');

        try {
            const stats = await window.utils.apiRequest('/invite/stats');
            _code = stats.code || '';
            const origin = window.location.origin;
            _link = origin + '/auth/register.html?ref=' + encodeURIComponent(_code);

            // 填充数据
            const codeEl = document.getElementById('drawer-invite-code');
            const countEl = document.getElementById('drawer-invite-count');
            const linkEl = document.getElementById('drawer-invite-link');
            if (codeEl) codeEl.textContent = _code || '——';
            if (countEl) countEl.textContent = stats.total_invited ?? 0;
            if (linkEl) linkEl.textContent = _link;

            // 更新侧边栏徽章
            _updateSidebarBadge(stats.total_invited || 0);

            // 渲染记录（最近5条，可展开全部）
            _allRecords = stats.records || [];
            _renderRecords(_allRecords, false);

            loading.classList.add('hidden');
            content.classList.remove('hidden');
            _loaded = true;
        } catch (e) {
            console.error('[InviteDrawer] 加载失败:', e);
            loading.innerHTML = '<span class="text-red-400">加载失败，请关闭后重试</span>';
        }
    }

    function _updateSidebarBadge(count) {
        const badge = document.getElementById('sidebar-invite-badge');
        if (!badge) return;
        if (count > 0) {
            badge.textContent = count;
            badge.style.display = '';
        } else {
            badge.style.display = 'none';
        }
    }

    function _esc(s) {
        const d = document.createElement('div');
        d.textContent = s || '';
        return d.innerHTML;
    }

    function _renderRecordItem(r) {
        const name = _esc(r.invitee_nickname || '用户');
        const phone = _esc(r.invitee_phone_masked || '');
        const time = r.created_at ? new Date(r.created_at).toLocaleDateString('zh-CN') : '';
        const loginOk = r.login_within_7days;
        const paidOk = r.paid_usage_within_7days;
        const subPlanName = r.subscription_plan_name;
        return `
            <div class="flex items-center gap-3 py-2 px-3 rounded-lg bg-white/5">
                <div class="w-8 h-8 rounded-full bg-blue-500/20 flex items-center justify-center text-blue-400 text-xs font-bold flex-shrink-0">
                    ${_esc(name.charAt(0))}
                </div>
                <div class="flex-1 min-w-0">
                    <div class="flex items-center gap-2">
                        <span class="text-white text-sm truncate">${name}</span>
                        <span class="text-gray-500 text-xs">${_esc(phone)}</span>
                    </div>
                    <div class="flex items-center gap-2 mt-0.5 flex-wrap">
                        <span class="text-gray-500 text-xs">${_esc(time)}</span>
                        ${loginOk ? '<span class="text-[10px] px-1.5 py-0.5 rounded bg-green-500/15 text-green-400">已登录</span>' : ''}
                        ${paidOk ? '<span class="text-[10px] px-1.5 py-0.5 rounded bg-blue-500/15 text-blue-400">已使用付费功能</span>' : ''}
                        ${subPlanName ? '<span class="text-[10px] px-1.5 py-0.5 rounded bg-yellow-500/15 text-yellow-400">已订阅' + _esc(subPlanName) + '</span>' : ''}
                    </div>
                </div>
                <span class="text-xs text-yellow-400 whitespace-nowrap">+3天+50点</span>
            </div>`;
    }

    function _renderRecords(records, showAll) {
        const container = document.getElementById('drawer-invite-records');
        if (!container) return;

        if (!records.length) {
            container.innerHTML = '<p class="text-gray-500 text-center py-4">暂无邀请记录，快去邀请好友吧！</p>';
            return;
        }

        const show = showAll ? records : records.slice(0, 5);
        container.innerHTML = show.map(r => _renderRecordItem(r)).join('');

        if (!showAll && records.length > 5) {
            container.innerHTML += '<a href="/wallet/?tab=redeem" class="block w-full text-center text-xs text-blue-400 hover:text-blue-300 py-2">查看全部 ' + records.length + ' 条 →</a>';
        }
    }

    function showAllRecords() {
        _renderRecords(_allRecords, true);
    }

    // ── 复制功能 ──
    function _copy(text, msg) {
        if (!text) return;
        navigator.clipboard.writeText(text).then(() => {
            window.utils?.showToast?.(msg, 'success');
        }).catch(() => {
            // fallback
            const ta = document.createElement('textarea');
            ta.value = text;
            ta.style.cssText = 'position:fixed;left:-9999px';
            document.body.appendChild(ta);
            ta.select();
            document.execCommand('copy');
            document.body.removeChild(ta);
            window.utils?.showToast?.(msg, 'success');
        });
    }

    function copyCode() {
        _copy(_code, '邀请码已复制：' + _code);
    }

    function copyLink() {
        _copy(_link, '邀请链接已复制！发给好友即可');
    }

    function copyShareText() {
        if (!_code || !_link) return;
        const text = '🔥 我正在用【审小智】AI智能审计平台做审计报告底稿，省下了上百小时！\n'
            + '💡它不仅3分钟自动生成审计底稿，3秒完成数据清洗，还可以自动编制研发费用台账！\n'
            + '📌 我邀请你一起体验，免费获得7天专业版+200点（可生成200份审计报告）！\n'
            + '👉 点击链接立即领取试用：' + _link + '\n'
            + '（链接7天有效，名额有限，快点击领取）';
        _copy(text, '分享文案已复制，快发给好友吧！');
    }

    function copyPoster() {
        if (!_code || !_link) return;
        if (window.SharePoster) {
            window.SharePoster.showShareModal({
                scene: 'invite_share',
                inviteCode: _code,
            });
        } else {
            // SharePoster 未加载时降级为复制文案
            const text = '━━━━━━━━━━━━━━━\n'
                + '🏛️ 审小智 OpenCPAi\n'
                + '✨ 懂审计，更懂你\n'
                + '━━━━━━━━━━━━━━━\n\n'
                + '� 3分钟自动生成审计底稿+报告\n'
                + '⚡ 3秒完成数据清洗，告别手工整理\n'
                + '📊 自动编制研发费用台账\n'
                + '📚 9万+条审计知识库随时调取\n\n'
                + '🎁 专属邀请码：' + _code + '\n'
                + '📌 免费获得7天专业版 + 200功能点\n'
                + '👉 ' + _link + '\n\n'
                + '━━━━━━━━━━━━━━━';
            _copy(text, '海报文案已复制！可直接发朋友圈或群聊');
        }
    }

    // ── 重新加载（外部调用） ──
    function reload() {
        _loaded = false;
        load();
    }

    // ── 暴露 ──
    window.InviteDrawer = { load, reload, copyCode, copyLink, copyShareText, copyPoster, showAllRecords };
})();
