/**
 * 模块加载检查器
 * 用于调试模块加载问题
 */

(function () {
    console.log('[ModuleCheck] Checking loaded modules...');

    const requiredModules = {
        'Platform': window.Platform,
        'FileTree': window.FileTree,
        'FileCleaner': window.FileCleaner,
        'ChatMessages': window.ChatMessages,
        'ChatPage': window.ChatPage
    };

    const loadedModules = [];
    const missingModules = [];

    for (const [name, module] of Object.entries(requiredModules)) {
        if (typeof module !== 'undefined') {
            loadedModules.push(name);
        } else {
            missingModules.push(name);
        }
    }

    console.log('[ModuleCheck] Loaded:', loadedModules);

    if (missingModules.length > 0) {
        console.warn('[ModuleCheck] Missing:', missingModules);
    } else {
        console.log('[ModuleCheck] ✅ All modules loaded successfully');
    }
})();
