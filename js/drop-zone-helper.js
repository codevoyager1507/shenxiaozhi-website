/**
 * drop-zone-helper.js — 共享拖拽上传工具函数
 *
 * 职责：
 *   1. extractFiles(dataTransfer) → Promise<File[]>  (文件夹递归 + fallback)
 *   2. bindDropZone(el, config)  一行绑定标准拖拽交互
 *
 * 设计原则：
 *   - 纯工具，无全局状态（文件数组由调用方持有）
 *   - 各卡片通过 config 传入差异化配置（颜色、accept 等）
 *   - 从 FileStaging._extractFilesFromDrop 提取核心逻辑复用
 *   - 向后兼容：若本文件未加载，各模块原有 Array.from(e.dataTransfer.files) 仍可正常工作
 *
 * @version 1.0.0 | 2026-06-04
 */

'use strict';

const DropZoneHelper = {

    /**
     * 从 DataTransfer 提取所有文件（支持文件夹递归、webkitGetAsEntry、fallback）
     * @param {DataTransfer} dataTransfer
     * @returns {Promise<File[]>}
     */
    async extractFiles(dataTransfer) {
        if (!dataTransfer) return [];

        const items = dataTransfer.items;
        if (!items || items.length === 0) {
            return Array.from(dataTransfer.files || []);
        }

        // 尝试 webkitGetAsEntry（支持文件夹递归）
        const promises = [];
        for (const item of items) {
            const entry = item.webkitGetAsEntry?.();
            if (entry) {
                promises.push(this._readEntry(entry));
            } else if (item.kind === 'file') {
                const f = item.getAsFile();
                if (f) promises.push(Promise.resolve([f]));
            }
        }

        const results = (await Promise.all(promises)).flat().filter(Boolean);

        // 若 entry 方式为空但 dataTransfer.files 有内容，回退
        if (results.length === 0 && dataTransfer.files?.length > 0) {
            console.log('[DropZoneHelper] webkitGetAsEntry 为空，回退到 dataTransfer.files');
            return Array.from(dataTransfer.files);
        }
        return results;
    },

    /**
     * 递归读取 FileSystemEntry
     * @param {FileSystemEntry} entry
     * @returns {Promise<File[]>}
     */
    async _readEntry(entry) {
        if (entry.isFile) {
            return new Promise(resolve => entry.file(f => resolve([f]), () => resolve([])));
        }
        if (entry.isDirectory) {
            const reader = entry.createReader();
            const entries = await new Promise(resolve => {
                const all = [];
                const read = () => reader.readEntries(batch => {
                    if (batch.length === 0) resolve(all);
                    else { all.push(...batch); read(); }
                }, () => resolve(all));
                read();
            });
            return (await Promise.all(entries.map(e => this._readEntry(e)))).flat();
        }
        return [];
    },

    /**
     * 为一个 drop zone 元素绑定标准拖拽交互（dragover/dragleave/drop）
     *
     * @param {HTMLElement} el - 拖拽区域元素
     * @param {object} config
     * @param {string} config.borderActive - e.g. 'border-blue-400/60'
     * @param {string} config.bgActive - e.g. 'bg-blue-500/5'
     * @param {function(File[]): void} config.onFiles - 接收文件数组的回调
     * @param {string[]} [config.accept] - 允许的扩展名列表 (含点号，如 ['.xlsx', '.zip'])
     */
    bindDropZone(el, config) {
        if (!el || el._dzBound) return;
        el._dzBound = true;

        const { borderActive, bgActive, onFiles, accept } = config;

        el.addEventListener('dragover', (e) => {
            e.preventDefault();
            e.dataTransfer.dropEffect = 'copy';
            if (borderActive) el.classList.add(borderActive);
            if (bgActive) el.classList.add(bgActive);
        });

        el.addEventListener('dragleave', (e) => {
            if (borderActive) el.classList.remove(borderActive);
            if (bgActive) el.classList.remove(bgActive);
        });

        el.addEventListener('drop', async (e) => {
            e.preventDefault();
            e.stopPropagation();
            if (borderActive) el.classList.remove(borderActive);
            if (bgActive) el.classList.remove(bgActive);

            let files = await this.extractFiles(e.dataTransfer);

            // 按扩展名过滤
            if (accept && accept.length > 0) {
                const exts = new Set(accept.map(x => x.toLowerCase()));
                files = files.filter(f => {
                    const ext = '.' + (f.name.split('.').pop() || '').toLowerCase();
                    return exts.has(ext);
                });
            }

            if (files.length > 0 && onFiles) {
                onFiles(files);
            } else if (files.length === 0) {
                // 从压缩包查看器 (7-Zip/WinRAR) 直接拖出时浏览器拿不到文件句柄
                if (window.ChatMessages?.addMessage) {
                    window.ChatMessages.addMessage(
                        '⚠️ 未检测到文件。如果是从压缩包中拖入的，请先解压到文件夹再拖入，或者直接上传整个压缩包。',
                        'assistant'
                    );
                }
            }
        });
    },

    /**
     * 同步版：从 dataTransfer.files 直接提取（不走递归，用于 inline ondrop 场景的快速 fallback）
     * @param {DataTransfer} dataTransfer
     * @returns {File[]}
     */
    getFilesSync(dataTransfer) {
        return Array.from(dataTransfer?.files || []);
    },
};

// 暴露全局
window.DropZoneHelper = DropZoneHelper;
