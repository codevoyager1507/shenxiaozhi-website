/**
 * Chatwoot Widget - 全局客服聊天组件
 * 
 * 使用方式：在页面底部引入此脚本即可
 * <script src="/js/chatwoot-widget.js"></script>
 * 
 * 配置步骤：
 * 1. 注册 https://app.chatwoot.com 或自建实例
 * 2. 创建 Inbox → Website Channel → 获取 websiteToken
 * 3. 替换下方 CHATWOOT_CONFIG.websiteToken
 */

(function () {
    'use strict';

    // ============ 配置区 ============
    const CHATWOOT_CONFIG = {
        // TODO: 替换为你的 Chatwoot websiteToken
        websiteToken: '',

        // Chatwoot 实例地址（云端默认 app.chatwoot.com，自建填你的域名）
        baseUrl: 'https://app.chatwoot.com',

        // 界面配置
        locale: 'zh_CN',
        position: 'right',    // 'left' | 'right'
        type: 'standard',     // 'standard' | 'expanded_bubble'
        launcherTitle: '联系客服',
    };
    // ============ 配置区结束 ============

    // 未配置 token 时不加载
    if (!CHATWOOT_CONFIG.websiteToken) {
        console.log('[Chatwoot] websiteToken 未配置，跳过加载。请编辑 /js/chatwoot-widget.js 填入 token。');
        return;
    }

    // 注入 Chatwoot SDK
    window.chatwootSettings = {
        hideMessageBubble: false,
        position: CHATWOOT_CONFIG.position,
        locale: CHATWOOT_CONFIG.locale,
        type: CHATWOOT_CONFIG.type,
        launcherTitle: CHATWOOT_CONFIG.launcherTitle,
    };

    (function (d, t) {
        var g = d.createElement(t), s = d.getElementsByTagName(t)[0];
        g.src = CHATWOOT_CONFIG.baseUrl + '/packs/js/sdk.js';
        g.defer = true;
        g.async = true;
        s.parentNode.insertBefore(g, s);
        g.onload = function () {
            window.chatwootSDK.run({
                websiteToken: CHATWOOT_CONFIG.websiteToken,
                baseUrl: CHATWOOT_CONFIG.baseUrl,
            });
            console.log('[Chatwoot] SDK 已加载');
        };
    })(document, 'script');
})();
