/**
 * OpenCPAi 全局确认弹窗组件
 * confirm-dialog.js
 * ================================
 * 替代浏览器原生 confirm()，提供居中、美观、主题适配的确认弹窗
 * 
 * 使用方式:
 *   const ok = await ConfirmDialog.show('确定删除这个任务记录吗？');
 *   if (!ok) return;
 * 
 * 高级用法:
 *   const ok = await ConfirmDialog.show({
 *       title: '删除确认',
 *       message: '确定删除这个任务记录吗？',
 *       confirmText: '删除',
 *       cancelText: '取消',
 *       type: 'danger'   // 'danger' | 'warning' | 'info'
 *   });
 * ================================
 */

const ConfirmDialog = {

    _overlay: null,

    /**
     * 显示确认弹窗（居中 Modal）
     * @param {string|object} options - 消息文本或配置对象
     * @returns {Promise<boolean>} 用户点击确定返回 true，取消返回 false
     */
    show(options) {
        // 标准化参数
        const config = typeof options === 'string'
            ? { message: options }
            : { ...options };

        const {
            title = '',
            message = '确定执行此操作吗？',
            confirmText = '确定',
            cancelText = '取消',
            type = 'danger',
        } = config;

        return new Promise((resolve) => {
            // 移除可能存在的旧弹窗
            this._removeExisting();

            // 创建遮罩层
            const overlay = document.createElement('div');
            overlay.className = 'confirm-dialog-overlay';
            overlay.setAttribute('role', 'dialog');
            overlay.setAttribute('aria-modal', 'true');

            // 确定按钮样式
            const confirmBtnClass = type === 'danger'
                ? 'confirm-dialog-btn-danger'
                : type === 'warning'
                    ? 'confirm-dialog-btn-warning'
                    : 'confirm-dialog-btn-primary';

            // 图标
            const iconSvg = type === 'danger'
                ? `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                     <path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/>
                     <path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/>
                     <line x1="10" y1="11" x2="10" y2="17"/><line x1="14" y1="11" x2="14" y2="17"/>
                   </svg>`
                : type === 'warning'
                    ? `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                         <path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"/>
                         <line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/>
                       </svg>`
                    : `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                         <circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/>
                       </svg>`;

            const iconColorClass = type === 'danger' ? 'confirm-dialog-icon-danger'
                : type === 'warning' ? 'confirm-dialog-icon-warning'
                    : 'confirm-dialog-icon-info';

            overlay.innerHTML = `
                <div class="confirm-dialog-card">
                    <div class="confirm-dialog-body">
                        <div class="confirm-dialog-icon ${iconColorClass}">
                            ${iconSvg}
                        </div>
                        <div class="confirm-dialog-text">
                            ${title ? `<div class="confirm-dialog-title">${title}</div>` : ''}
                            <div class="confirm-dialog-message">${message}</div>
                        </div>
                    </div>
                    <div class="confirm-dialog-actions">
                        <button class="confirm-dialog-btn confirm-dialog-btn-cancel" data-action="cancel">
                            ${cancelText}
                        </button>
                        <button class="confirm-dialog-btn ${confirmBtnClass}" data-action="confirm">
                            ${confirmText}
                        </button>
                    </div>
                </div>
            `;

            document.body.appendChild(overlay);
            this._overlay = overlay;

            // 入场动画
            requestAnimationFrame(() => {
                overlay.classList.add('confirm-dialog-visible');
            });

            // 事件绑定
            const close = (result) => {
                overlay.classList.remove('confirm-dialog-visible');
                overlay.addEventListener('transitionend', () => {
                    overlay.remove();
                    this._overlay = null;
                }, { once: true });
                // 兜底移除
                setTimeout(() => {
                    if (overlay.parentNode) {
                        overlay.remove();
                        this._overlay = null;
                    }
                }, 300);
                resolve(result);
            };

            // 点击按钮
            overlay.querySelectorAll('[data-action]').forEach(btn => {
                btn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    close(btn.dataset.action === 'confirm');
                });
            });

            // 点击遮罩层关闭（等同取消）
            overlay.addEventListener('click', (e) => {
                if (e.target === overlay) {
                    close(false);
                }
            });

            // ESC 键关闭
            const onKeydown = (e) => {
                if (e.key === 'Escape') {
                    document.removeEventListener('keydown', onKeydown);
                    close(false);
                }
                if (e.key === 'Enter') {
                    document.removeEventListener('keydown', onKeydown);
                    close(true);
                }
            };
            document.addEventListener('keydown', onKeydown);

            // 自动聚焦取消按钮（安全默认）
            const cancelBtn = overlay.querySelector('[data-action="cancel"]');
            if (cancelBtn) cancelBtn.focus();
        });
    },

    /**
     * 危险操作简写 (删除)
     */
    danger(message, confirmText = '删除') {
        return this.show({ message, confirmText, type: 'danger' });
    },

    /**
     * 警告操作简写
     */
    warning(message, confirmText = '确定') {
        return this.show({ message, confirmText, type: 'warning' });
    },

    _removeExisting() {
        if (this._overlay) {
            this._overlay.remove();
            this._overlay = null;
        }
        document.querySelectorAll('.confirm-dialog-overlay').forEach(el => el.remove());
    },
};

// 挂载到全局
window.ConfirmDialog = ConfirmDialog;
