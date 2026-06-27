/**
 * qr-modal.js — 通用二维码弹窗组件
 * ====================================================
 * 职责：创建并管理可复用的二维码展示弹窗（Modal）。
 * 对外暴露 window.QRModal，被 sop-service.js 及其他模块调用。
 *
 * 使用方式：
 *   QRModal.open({ title, description, imageUrl })
 *   QRModal.close()
 *
 * 参数说明：
 *   title        弹窗标题
 *   description  二维码下方说明文字
 *   imageUrl     二维码图片地址（懒加载）
 * ====================================================
 */

const QRModal = (() => {
    const LOG = '[QRModal]';

    // -------- 私有状态 --------
    let _container = null;   // 弹窗根 DOM
    let _isOpen = false;

    // -------- 初始化 DOM --------
    function _ensureDOM() {
        if (_container) return;
        console.log(`${LOG} 创建弹窗 DOM`);

        _container = document.createElement('div');
        _container.id = 'qr-modal-overlay';
        _container.setAttribute('role', 'dialog');
        _container.setAttribute('aria-modal', 'true');
        _container.setAttribute('aria-label', '二维码弹窗');
        _container.innerHTML = `
            <div id="qr-modal-box" class="qr-modal-box">
                <!-- 标题栏 -->
                <div class="qr-modal-header">
                    <h3 id="qr-modal-title" class="qr-modal-title"></h3>
                    <button id="qr-modal-close" class="qr-modal-close" aria-label="关闭">
                        <svg width="20" height="20" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2"
                                d="M6 18L18 6M6 6l12 12"/>
                        </svg>
                    </button>
                </div>
                <!-- 二维码图片 -->
                <div class="qr-modal-img-wrap">
                    <img id="qr-modal-img" class="qr-modal-img" loading="lazy" alt="二维码" src="">
                </div>
                <!-- 说明文字 -->
                <p id="qr-modal-desc" class="qr-modal-desc"></p>
            </div>
        `;

        document.body.appendChild(_container);

        // 点击遮罩关闭
        _container.addEventListener('click', (e) => {
            if (e.target === _container) {
                console.log(`${LOG} 点击遮罩，关闭弹窗`);
                close();
            }
        });

        // 关闭按钮
        document.getElementById('qr-modal-close').addEventListener('click', () => {
            console.log(`${LOG} 点击关闭按钮`);
            close();
        });

        // 键盘 ESC 关闭
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && _isOpen) {
                console.log(`${LOG} ESC 键关闭弹窗`);
                close();
            }
        });

        console.log(`${LOG} 弹窗 DOM 挂载完成`);
    }

    // -------- 开放 API --------

    /**
     * 打开弹窗
     * @param {object} opts
     * @param {string} opts.title       弹窗标题
     * @param {string} opts.description 说明文字
     * @param {string} opts.imageUrl    二维码图片地址
     */
    function open({ title = '', description = '', imageUrl = '' } = {}) {
        console.log(`${LOG} open()`, { title, imageUrl });
        _ensureDOM();

        document.getElementById('qr-modal-title').textContent = title;
        document.getElementById('qr-modal-desc').textContent = description;
        const img = document.getElementById('qr-modal-img');
        img.src = imageUrl;
        img.alt = title;

        _container.classList.add('qr-modal-visible');
        _isOpen = true;

        // 焦点移入弹窗，便于无障碍操作
        document.getElementById('qr-modal-close').focus();
        console.log(`${LOG} 弹窗已打开: ${title}`);
    }

    /**
     * 关闭弹窗
     */
    function close() {
        if (!_container) return;
        _container.classList.remove('qr-modal-visible');
        _isOpen = false;
        console.log(`${LOG} 弹窗已关闭`);
    }

    return { open, close };
})();

window.QRModal = QRModal;
console.log('[QRModal] 模块加载完成');
