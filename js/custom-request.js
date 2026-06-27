/**
 * custom-request.js — 定制服务页面交互逻辑
 * 
 * 职责: 场景标签选择、文件上传管理、表单提交(复用 /api/feedback)
 */

(function () {
    'use strict';

    // ========== 场景标签多选 ==========
    const sceneTags = document.querySelectorAll('.scene-tag');
    const selectedScenes = new Set();

    sceneTags.forEach(tag => {
        tag.addEventListener('click', () => {
            const val = tag.dataset.value;
            if (selectedScenes.has(val)) {
                selectedScenes.delete(val);
                tag.classList.remove('active');
            } else {
                selectedScenes.add(val);
                tag.classList.add('active');
            }
        });
    });

    // ========== 字数统计 ==========
    const descArea = document.getElementById('custom-desc');
    const descCount = document.getElementById('desc-count');
    descArea.addEventListener('input', () => {
        descCount.textContent = descArea.value.length;
    });

    // ========== 文件上传 ==========
    const MAX_FILES = 3;
    const MAX_SIZE = 50 * 1024 * 1024; // 50MB
    const ALLOWED_EXTS = ['.xlsx', '.xls', '.xlsm', '.docx', '.doc', '.pdf'];
    const uploadZone = document.getElementById('upload-zone');
    const fileInput = document.getElementById('file-input');
    const fileList = document.getElementById('file-list');
    const uploadedFiles = [];

    uploadZone.addEventListener('click', () => fileInput.click());

    uploadZone.addEventListener('dragover', (e) => {
        e.preventDefault();
        uploadZone.classList.add('dragover');
    });

    uploadZone.addEventListener('dragleave', () => {
        uploadZone.classList.remove('dragover');
    });

    uploadZone.addEventListener('drop', (e) => {
        e.preventDefault();
        uploadZone.classList.remove('dragover');
        handleFiles(e.dataTransfer.files);
    });

    fileInput.addEventListener('change', () => {
        handleFiles(fileInput.files);
        fileInput.value = '';
    });

    function handleFiles(files) {
        for (const file of files) {
            if (uploadedFiles.length >= MAX_FILES) {
                alert('最多上传 ' + MAX_FILES + ' 个文件');
                break;
            }
            const ext = '.' + file.name.split('.').pop().toLowerCase();
            if (!ALLOWED_EXTS.includes(ext)) {
                alert('不支持的文件格式: ' + file.name + '\n支持: Excel、Word、PDF');
                continue;
            }
            if (file.size > MAX_SIZE) {
                alert('文件过大: ' + file.name + '（单个最大 50MB）');
                continue;
            }
            uploadedFiles.push(file);
            renderFileList();
        }
    }

    function renderFileList() {
        fileList.innerHTML = '';
        uploadedFiles.forEach((file, idx) => {
            const item = document.createElement('div');
            item.className = 'upload-file-item flex items-center justify-between px-4 py-2.5 bg-white/5 rounded-lg border border-white/5';
            const sizeStr = file.size < 1024 ? file.size + ' B'
                : file.size < 1048576 ? (file.size / 1024).toFixed(1) + ' KB'
                    : (file.size / 1048576).toFixed(1) + ' MB';
            item.innerHTML = `
                <div class="flex items-center gap-3 min-w-0">
                    <svg class="w-4 h-4 text-gray-400 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2"
                            d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z"/>
                    </svg>
                    <span class="text-sm text-gray-300 truncate">${escapeHtml(file.name)}</span>
                    <span class="text-xs text-gray-500 shrink-0">${sizeStr}</span>
                </div>
                <button type="button" class="text-gray-500 hover:text-red-400 transition-colors p-1" data-idx="${idx}" title="移除">
                    <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/>
                    </svg>
                </button>
            `;
            item.querySelector('button').addEventListener('click', () => {
                uploadedFiles.splice(idx, 1);
                renderFileList();
            });
            fileList.appendChild(item);
        });
    }

    function escapeHtml(str) {
        const div = document.createElement('div');
        div.textContent = str;
        return div.innerHTML;
    }

    // ========== 表单提交 ==========
    const form = document.getElementById('custom-form');
    const submitBtn = document.getElementById('submit-btn');

    form.addEventListener('submit', async (e) => {
        e.preventDefault();

        const desc = descArea.value.trim();
        const contactName = document.getElementById('contact-name').value.trim();
        const contactPhone = document.getElementById('contact-phone').value.trim();
        const contactEmail = document.getElementById('contact-email').value.trim();
        const contactFirm = document.getElementById('contact-firm').value.trim();

        if (!desc) {
            alert('请填写需求描述');
            return;
        }
        if (!contactName) {
            alert('请填写联系人姓名');
            return;
        }
        if (!contactPhone) {
            alert('请填写手机号');
            return;
        }

        // 组装内容
        const scenes = selectedScenes.size > 0
            ? '【定制场景】' + Array.from(selectedScenes).join('、')
            : '';
        const contact = [
            '【联系人】' + contactName,
            '【手机】' + contactPhone,
            contactEmail ? '【邮箱】' + contactEmail : '',
            contactFirm ? '【事务所】' + contactFirm : '',
        ].filter(Boolean).join('\n');

        const fileInfo = uploadedFiles.length > 0
            ? '【附件】' + uploadedFiles.map(f => f.name).join('、')
            : '';

        const fullContent = [scenes, desc, '', contact, fileInfo].filter(Boolean).join('\n');
        const titlePrefix = selectedScenes.size > 0
            ? '[定制-' + Array.from(selectedScenes)[0] + '] '
            : '[定制需求] ';
        const title = titlePrefix + (desc.length > 50 ? desc.substring(0, 50) + '…' : desc);

        submitBtn.disabled = true;
        submitBtn.textContent = '提交中...';

        try {
            const formData = new FormData();
            formData.append('category', 'feature');
            formData.append('title', title);
            formData.append('content', fullContent);
            if (contactEmail) formData.append('contact_email', contactEmail);
            formData.append('page_url', window.location.href);
            uploadedFiles.forEach(f => formData.append('files', f));

            const resp = await fetch('/api/feedback/custom', {
                method: 'POST',
                body: formData,
            });

            const data = await resp.json();
            if (resp.ok && data.success) {
                submitBtn.textContent = '✓ 提交成功';
                submitBtn.classList.remove('from-accent-blue', 'to-accent-purple');
                submitBtn.classList.add('bg-green-600');
                form.reset();
                descCount.textContent = '0';
                selectedScenes.clear();
                sceneTags.forEach(t => t.classList.remove('active'));
                uploadedFiles.length = 0;
                renderFileList();

                setTimeout(() => {
                    submitBtn.disabled = false;
                    submitBtn.textContent = '提交定制需求';
                    submitBtn.classList.add('from-accent-blue', 'to-accent-purple');
                    submitBtn.classList.remove('bg-green-600');
                }, 4000);
            } else {
                throw new Error(data.detail || '提交失败');
            }
        } catch (err) {
            alert('提交失败: ' + err.message);
            submitBtn.disabled = false;
            submitBtn.textContent = '提交定制需求';
        }
    });

    // ========== details 箭头旋转 ==========
    document.querySelectorAll('details').forEach(d => {
        d.addEventListener('toggle', () => {
            const arrow = d.querySelector('summary svg');
            if (arrow) {
                arrow.style.transform = d.open ? 'rotate(180deg)' : '';
            }
        });
    });

})();
