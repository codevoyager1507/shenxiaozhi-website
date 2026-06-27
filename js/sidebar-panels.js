/**
 * OpenCPAi 侧边栏面板切换
 * sidebar-panels.js
 * ================================
 * 管理侧边栏中"历史记录"和"工作区"两个面板的切换
 * - Web端: 隐藏工作区Tab，仅显示历史
 * - 桌面端: 两个Tab左右等分，支持切换
 * ================================
 */

const SidebarPanels = {
    currentPanel: 'history',  // 'history' | 'workspace'

    /**
     * 初始化面板切换器
     * 可被多次调用（桌面端检测到后会覆盖Web端的初始状态）
     */
    init(forceDesktop = false) {
        const tabsWrapper = document.getElementById('sidebar-panel-tabs-wrapper');
        const wsTab = document.getElementById('panel-tab-workspace');
        if (!tabsWrapper || !wsTab) return;

        const isDesktop = forceDesktop || Platform.isDesktop();

        if (isDesktop) {
            // 桌面端：显示两个Tab
            tabsWrapper.classList.remove('hidden');
            wsTab.style.display = '';
            console.log('[SidebarPanels] 桌面模式，显示工作区Tab');
        } else {
            // Web端：隐藏整个Tab切换栏（只有历史，不需要切换器）
            tabsWrapper.classList.add('hidden');
            console.log('[SidebarPanels] Web模式，隐藏Tab栏');
        }

        // 确保显示历史面板
        this.switchTo('history');
    },

    /**
     * 切换面板
     * @param {'history'|'workspace'} panel
     */
    switchTo(panel) {
        this.currentPanel = panel;

        const historyPanel = document.getElementById('sidebar-history-panel');
        const workspacePanel = document.getElementById('workspace-panel');
        const historyTab = document.getElementById('panel-tab-history');
        const workspaceTab = document.getElementById('panel-tab-workspace');

        if (panel === 'history') {
            if (historyPanel) {
                historyPanel.classList.remove('hidden');
                historyPanel.classList.add('flex');
            }
            if (workspacePanel) workspacePanel.classList.add('hidden');
            this._setTabActive(historyTab, true);
            this._setTabActive(workspaceTab, false);
        } else if (panel === 'workspace') {
            if (historyPanel) {
                historyPanel.classList.add('hidden');
                historyPanel.classList.remove('flex');
            }
            if (workspacePanel) workspacePanel.classList.remove('hidden');
            this._setTabActive(historyTab, false);
            this._setTabActive(workspaceTab, true);
        }
    },

    /**
     * 设置Tab激活/非激活样式（左右等分风格）
     */
    _setTabActive(tab, active) {
        if (!tab) return;
        if (active) {
            tab.classList.add('border-accent-blue', 'text-white');
            tab.classList.remove('border-transparent', 'text-gray-500', 'hover:text-gray-300');
        } else {
            tab.classList.remove('border-accent-blue', 'text-white');
            tab.classList.add('border-transparent', 'text-gray-500', 'hover:text-gray-300');
        }
    }
};

// 暴露到全局
window.SidebarPanels = SidebarPanels;

// ========== 初始化策略 ==========
// Web 端在 DOMContentLoaded 时初始化（隐藏Tab栏）
// 桌面端在 pywebviewready 时重新初始化（覆盖Web端状态，显示Tab栏）

document.addEventListener('DOMContentLoaded', () => {
    // 短暂延迟确保 platform.js 已加载
    setTimeout(() => SidebarPanels.init(), 50);
});

// 桌面端：pywebviewready 才是 pywebview.api 真正可用的时机
window.addEventListener('pywebviewready', () => {
    console.log('[SidebarPanels] pywebviewready → 重新初始化为桌面模式');
    SidebarPanels.init(true);
});

// 桌面端备用：如果 pywebview.api 已就绪
if (window.pywebview && window.pywebview.api) {
    SidebarPanels.init(true);
}
