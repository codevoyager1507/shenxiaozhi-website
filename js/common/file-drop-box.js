/**
 * common/file-drop-box.js
 * ─────────────────────────────────────────────────────────
 * 共享上传组件 — 所有上传框统一走这一个模块
 *
 * 设计目标:
 *   1. 同时支持 ZIP 压缩包 和 散装文件（拖拽/点击都行）
 *   2. 支持多次添加（追加模式）和单个删除
 *   3. 任何页面只要 FileDropBox.mount(container, options) 即可
 *
 * 用法:
 *   const box = FileDropBox.mount(document.getElementById('xxx'), {
 *       accept: '.zip,.xlsm,.xlsx',
 *       multiple: true,             // 允许多文件
 *       appendable: true,           // 允许多次追加（true=保留已选，false=每次替换）
 *       icon: '📦',
 *       color: 'indigo',            // 主题色 indigo/emerald/sky/amber/violet/rose
 *       hint: '点击或拖拽 · ZIP / 单体底稿 / 合并模板',
 *       subHint: '支持 .zip / .xlsm / .xlsx',
 *       onChange: (files) => { ... }  // 当文件列表变化时回调
 *   });
 *   box.getFiles();   // 当前文件列表 (File[])
 *   box.clear();      // 清空
 *   box.setFiles(fs); // 外部同步
 *
 * 产出挂到 window.FileDropBox
 */
(function (global) {
    'use strict';

    const COLORS = {
        indigo: { border: 'border-indigo-400/40', bgHover: 'hover:bg-indigo-500/5', text: 'text-indigo-300', from: 'from-indigo-400/30', to: 'to-blue-400/20' },
        emerald: { border: 'border-emerald-400/40', bgHover: 'hover:bg-emerald-500/5', text: 'text-emerald-300', from: 'from-emerald-400/30', to: 'to-teal-400/20' },
        sky: { border: 'border-sky-400/40', bgHover: 'hover:bg-sky-500/5', text: 'text-sky-300', from: 'from-sky-400/30', to: 'to-cyan-400/20' },
        amber: { border: 'border-amber-400/40', bgHover: 'hover:bg-amber-500/5', text: 'text-amber-300', from: 'from-amber-400/30', to: 'to-orange-400/20' },
        violet: { border: 'border-violet-400/40', bgHover: 'hover:bg-violet-500/5', text: 'text-violet-300', from: 'from-violet-400/30', to: 'to-purple-400/20' },
        rose: { border: 'border-rose-400/40', bgHover: 'hover:bg-rose-500/5', text: 'text-rose-300', from: 'from-rose-400/30', to: 'to-pink-400/20' },
    };

    let _uid = 0;
    function _nextId() { return 'fdb-' + (++_uid); }
    function _esc(v) {
        return String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;')
            .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }
    function _fmtSize(n) {
        if (!n) return '0 B';
        if (n < 1024) return n + ' B';
        if (n < 1024 * 1024) return (n / 1024).toFixed(0) + ' KB';
        return (n / 1024 / 1024).toFixed(1) + ' MB';
    }
    function _iconFor(filename) {
        const n = (filename || '').toLowerCase();
        if (n.endsWith('.zip')) return '📦';
        if (n.endsWith('.xlsx') || n.endsWith('.xlsm') || n.endsWith('.xls')) return '📊';
        if (n.endsWith('.pdf')) return '📄';
        if (n.endsWith('.csv')) return '📋';
        if (n.endsWith('.doc') || n.endsWith('.docx')) return '📝';
        return '📎';
    }
    function _match(file, accept) {
        if (!accept) return true;
        const name = file.name.toLowerCase();
        const exts = accept.split(',').map(function (s) { return s.trim().toLowerCase(); });
        return exts.some(function (e) {
            if (!e) return false;
            if (e.startsWith('.')) return name.endsWith(e);
            return file.type === e;
        });
    }

    function mount(container, options) {
        if (!container) throw new Error('[FileDropBox] container 不能为空');
        const opts = Object.assign({
            accept: '',
            multiple: true,
            appendable: true,
            icon: '📦',
            color: 'indigo',
            hint: '点击选择 或 拖拽文件',
            subHint: '',
            maxSize: 500 * 1024 * 1024,  // 单文件上限 500MB
            onChange: null,
            onReject: null,
        }, options || {});
        const c = COLORS[opts.color] || COLORS.indigo;
        const id = _nextId();
        const files = [];

        const html = ''
            + '<div id="' + id + '" class="fdb-root">'
            + '<div class="fdb-drop relative border-2 border-dashed border-white/15 rounded-xl p-5 text-center cursor-pointer ' + c.border.replace('/40', '/0') + ' hover:' + c.border + ' ' + c.bgHover + ' transition-all">'
            + '<div class="w-11 h-11 mx-auto mb-2 rounded-2xl bg-gradient-to-br ' + c.from + ' ' + c.to + ' flex items-center justify-center text-xl">' + _esc(opts.icon) + '</div>'
            + '<p class="text-sm font-medium text-white mb-0.5">' + _esc(opts.hint) + '</p>'
            + (opts.subHint ? '<p class="text-[11px] text-gray-500">' + _esc(opts.subHint) + '</p>' : '')
            + '<input type="file" class="fdb-input hidden"' + (opts.multiple ? ' multiple' : '') + (opts.accept ? ' accept="' + _esc(opts.accept) + '"' : '') + '>'
            + '</div>'
            + '<div class="fdb-list mt-2.5 space-y-1.5 hidden"></div>'
            + (opts.appendable && opts.multiple ? '<button type="button" class="fdb-add hidden mt-2 w-full py-2 rounded-lg text-xs border border-dashed border-white/15 text-gray-400 hover:text-white hover:border-white/30 transition-all">+ 继续添加文件</button>' : '')
            + '</div>';
        container.innerHTML = html;

        const root = container.querySelector('#' + id);
        const $drop = root.querySelector('.fdb-drop');
        const $input = root.querySelector('.fdb-input');
        const $list = root.querySelector('.fdb-list');
        const $add = root.querySelector('.fdb-add');

        function _renderList() {
            if (files.length === 0) {
                $list.classList.add('hidden');
                $drop.classList.remove('hidden');
                if ($add) $add.classList.add('hidden');
                return;
            }
            $drop.classList.add('hidden');
            $list.classList.remove('hidden');
            if ($add) $add.classList.remove('hidden');
            $list.innerHTML = files.map(function (f, i) {
                return ''
                    + '<div class="flex items-center gap-2.5 px-3 py-2 rounded-lg bg-white/[0.03] border border-white/8 hover:bg-white/[0.05]">'
                    + '<span class="text-base flex-shrink-0">' + _iconFor(f.name) + '</span>'
                    + '<div class="flex-1 min-w-0">'
                    + '<div class="text-xs text-white font-medium truncate">' + _esc(f.name) + '</div>'
                    + '<div class="text-[10px] text-gray-500">' + _fmtSize(f.size) + '</div>'
                    + '</div>'
                    + '<button type="button" data-fdb-rm="' + i + '" class="w-6 h-6 rounded hover:bg-red-500/15 text-gray-400 hover:text-red-300 flex items-center justify-center text-sm flex-shrink-0" title="移除">✕</button>'
                    + '</div>';
            }).join('');
            $list.querySelectorAll('[data-fdb-rm]').forEach(function (btn) {
                btn.addEventListener('click', function (e) {
                    e.stopPropagation();
                    const i = parseInt(btn.getAttribute('data-fdb-rm'), 10);
                    files.splice(i, 1);
                    _renderList();
                    _emit();
                });
            });
        }

        function _emit() { if (typeof opts.onChange === 'function') opts.onChange(files.slice()); }

        function _reject(reason, file) {
            if (typeof opts.onReject === 'function') opts.onReject(reason, file);
            else if (global.utils && global.utils.toast) global.utils.toast(reason, 'error');
            else console.warn('[FileDropBox]', reason, file);
        }

        function _addFiles(fileList) {
            const incoming = Array.from(fileList || []);
            if (!opts.appendable) files.length = 0;
            if (!opts.multiple) files.length = 0;

            const existingKey = new Set(files.map(function (f) { return f.name + ':' + f.size; }));
            let added = 0;
            for (const f of incoming) {
                if (!_match(f, opts.accept)) { _reject('文件类型不支持: ' + f.name, f); continue; }
                if (opts.maxSize && f.size > opts.maxSize) { _reject('文件超过 ' + _fmtSize(opts.maxSize) + ': ' + f.name, f); continue; }
                const k = f.name + ':' + f.size;
                if (existingKey.has(k)) continue;  // 去重
                existingKey.add(k);
                files.push(f);
                added++;
                if (!opts.multiple) break;
            }
            if (added > 0 || files.length === 0) {
                _renderList();
                _emit();
            }
        }

        // === 交互绑定 ===
        $drop.addEventListener('click', function () { $input.click(); });
        if ($add) $add.addEventListener('click', function () { $input.click(); });
        $input.addEventListener('change', function () {
            _addFiles($input.files);
            $input.value = '';  // 允许再次选同名文件
        });
        // 拖拽高亮：c.border 已是纯类名（无 hover: 前缀），直接加/移即可
        const DRAG_ACTIVE_CLS = c.border;
        ['dragenter', 'dragover'].forEach(function (ev) {
            $drop.addEventListener(ev, function (e) {
                e.preventDefault(); e.stopPropagation();
                $drop.classList.add(DRAG_ACTIVE_CLS);
            });
        });
        ['dragleave', 'drop'].forEach(function (ev) {
            $drop.addEventListener(ev, function (e) {
                e.preventDefault(); e.stopPropagation();
                $drop.classList.remove(DRAG_ACTIVE_CLS);
            });
        });
        $drop.addEventListener('drop', function (e) {
            const dt = e.dataTransfer;
            if (dt && dt.files && dt.files.length) _addFiles(dt.files);
        });

        // 外部 API
        const api = {
            getFiles: function () { return files.slice(); },
            clear: function () { files.length = 0; _renderList(); _emit(); },
            setFiles: function (fs) { files.length = 0; _addFiles(fs); },
            count: function () { return files.length; },
        };
        return api;
    }

    global.FileDropBox = { mount: mount };
})(window);
