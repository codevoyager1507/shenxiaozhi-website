/**
 * OCR 人工校正面板 v2
 * ocr-review-panel.js
 * ===================
 * 当上年审计报告 OCR 质量不足时，由流水线触发显示。
 *
 * v2 改进:
 *   - BS/IS/CF Tab 切换联动 PDF 页面
 *   - 显示报表项目名称（非 OC 编码）
 *   - 小计/合计/资产=负债+权益 勾稽校验
 *   - 校验通过✓ / 未通过✗ 视觉标识
 *   - PDF 图片放大 / 缩小 / 重置
 */

const OcrReviewPanel = {
    _taskId: null,
    _sessionData: null,
    _currentPage: 0,
    _zoomLevel: 1.0,
    _pageMapping: {},   // {balance: [5], income: [6], cashflow: [7]} (1-based)
    _fsItemNames: {},   // {BS001: "货币资金", ...}
    _validationResults: {}, // {balance: {...}, income: {...}, cashflow: {...}}
    _bboxMap: {},       // {OC编码: {page, box, y, confidence, raw_text}}
    _activeTab: 'balance',

    get backendUrl() {
        return window.CONFIG?.backendUrl || '';
    },

    // ─────────────────────────────────────────────
    // 入口：显示面板
    // ─────────────────────────────────────────────
    async show(taskId) {
        console.log('[OcrReviewPanel] 打开校正面板: taskId=', taskId);
        this._taskId = taskId;
        this._currentPage = 0;
        this._zoomLevel = 0.6;
        this._activeTab = 'balance';

        this._renderShell();
        this._setLoading(true);

        try {
            const resp = await window.utils.fetchWithAuth(
                `${this.backendUrl}/api/ocr-review/${taskId}`
            );
            if (!resp.ok) throw new Error(window.utils.friendlyHttpError(resp.status));
            const data = await resp.json();
            console.log('[OcrReviewPanel] 数据加载成功:', {
                bs_items: Object.keys(data.extracted_data?.balance || {}).length,
                is_items: Object.keys(data.extracted_data?.income || {}).length,
                cf_items: Object.keys(data.extracted_data?.cashflow || {}).length,
                page_mapping: data.page_mapping,
                has_validation: !!data.validation_results,
                has_names: Object.keys(data.fs_item_names || {}).length,
            });
            this._sessionData = data;
            this._pageMapping = data.page_mapping || {};
            this._fsItemNames = data.fs_item_names || {};
            this._validationResults = data.validation_results || {};
            this._bboxMap = data.bbox_map || {};
            this._render(data);
        } catch (err) {
            console.error('[OcrReviewPanel] 加载失败:', err);
            this._setError(`加载 OCR 校正数据失败：${err.message}`);
        } finally {
            this._setLoading(false);
        }
    },

    // ─────────────────────────────────────────────
    // 渲染外壳（遮罩 + 容器）
    // ─────────────────────────────────────────────
    _renderShell() {
        const existing = document.getElementById('ocr-review-overlay');
        if (existing) existing.remove();

        const overlay = document.createElement('div');
        overlay.id = 'ocr-review-overlay';
        overlay.className = [
            'fixed inset-0 z-50 flex items-center justify-center',
            'bg-black/70 backdrop-blur-sm',
        ].join(' ');

        overlay.innerHTML = `
          <div id="ocr-review-panel"
               class="relative w-full max-w-7xl max-h-[95vh] flex flex-col
                      bg-gray-900 text-white rounded-2xl shadow-2xl border border-white/10 overflow-hidden">

            <!-- 头部 -->
            <div class="flex items-center justify-between px-6 py-4 border-b border-white/10 shrink-0">
              <div>
                <h2 class="text-lg font-bold">📄 OCR 上年审计报告校正</h2>
                <p id="ocr-quality-hint" class="text-sm text-amber-400 mt-0.5"></p>
              </div>
              <button id="ocr-close-btn"
                      class="w-8 h-8 flex items-center justify-center rounded-lg
                             hover:bg-white/10 text-gray-400 hover:text-white transition">
                ✕
              </button>
            </div>

            <!-- 主体 -->
            <div id="ocr-panel-body" class="flex flex-1 min-h-0 overflow-hidden">
              <!-- 左：PDF 预览 -->
              <div class="w-1/2 flex flex-col border-r border-white/10 overflow-hidden">
                <div class="px-4 py-2 text-xs text-gray-400 border-b border-white/10 shrink-0
                            flex items-center justify-between">
                  <span>PDF 原文预览</span>
                  <div class="flex items-center gap-2">
                    <button id="pdf-prev" class="px-2 py-0.5 rounded bg-white/10 hover:bg-white/20 disabled:opacity-30" title="上一页">‹</button>
                    <span id="pdf-page-info" class="text-xs">— / —</span>
                    <button id="pdf-next" class="px-2 py-0.5 rounded bg-white/10 hover:bg-white/20 disabled:opacity-30" title="下一页">›</button>
                    <span class="mx-1 text-gray-600">|</span>
                    <button id="pdf-zoom-out" class="px-2 py-0.5 rounded bg-white/10 hover:bg-white/20" title="缩小">−</button>
                    <span id="pdf-zoom-info" class="text-xs min-w-[3em] text-center">100%</span>
                    <button id="pdf-zoom-in" class="px-2 py-0.5 rounded bg-white/10 hover:bg-white/20" title="放大">+</button>
                    <button id="pdf-zoom-reset" class="px-2 py-0.5 rounded bg-white/10 hover:bg-white/20 text-[10px]" title="重置缩放">1:1</button>
                  </div>
                </div>
                <div id="pdf-image-area" class="flex-1 overflow-auto p-3 flex items-start justify-center
                                                 bg-gray-950/30">
                  <p class="text-gray-500 text-sm mt-20">加载中...</p>
                </div>
              </div>

              <!-- 右：数据表格 -->
              <div class="w-1/2 flex flex-col overflow-hidden">
                <!-- Tab 切换 -->
                <div class="flex border-b border-white/10 shrink-0">
                  <button class="ocr-tab active px-4 py-2 text-sm font-medium border-b-2 border-blue-500 text-white"
                          data-tab="balance">资产负债表 BS</button>
                  <button class="ocr-tab px-4 py-2 text-sm font-medium text-gray-400 hover:text-white"
                          data-tab="income">利润表 IS</button>
                  <button class="ocr-tab px-4 py-2 text-sm font-medium text-gray-400 hover:text-white"
                          data-tab="cashflow">现金流量表 CF</button>
                </div>
                <!-- 校验摘要 -->
                <div id="ocr-validation-summary" class="px-4 py-2 text-xs border-b border-white/10 shrink-0"></div>
                <div id="ocr-table-area" class="flex-1 overflow-auto"></div>
              </div>
            </div>

            <!-- 底部操作栏 -->
            <div class="flex items-center justify-between px-6 py-4 border-t border-white/10 shrink-0
                        bg-gray-900/80">
              <button id="ocr-invalidate-btn"
                      class="px-4 py-2 rounded-lg bg-red-900/40 hover:bg-red-800/60
                             text-red-300 hover:text-white text-sm transition border border-red-700/50">
                🔄 清除缓存，重新 OCR
              </button>
              <div class="flex gap-3">
                <button id="ocr-skip-btn"
                        class="px-4 py-2 rounded-lg bg-white/5 hover:bg-white/10
                               text-gray-400 hover:text-white text-sm transition">
                  跳过校正（保留现有数据）
                </button>
                <button id="ocr-confirm-btn"
                        class="px-6 py-2 rounded-lg bg-blue-600 hover:bg-blue-500
                               text-white font-semibold text-sm transition shadow-lg">
                  ✅ 确认数据，重新运行
                </button>
              </div>
            </div>

            <!-- 加载蒙层 -->
            <div id="ocr-loading-mask" class="hidden absolute inset-0 flex items-center justify-center
                                               bg-gray-900/80 z-10 rounded-2xl">
              <div class="text-center">
                <div class="w-10 h-10 border-2 border-blue-400 border-t-transparent rounded-full
                            animate-spin mx-auto mb-3"></div>
                <p class="text-sm text-gray-400">处理中...</p>
              </div>
            </div>
          </div>
        `;

        document.body.appendChild(overlay);

        // 事件绑定
        document.getElementById('ocr-close-btn').addEventListener('click', () => this.hide());
        overlay.addEventListener('click', e => {
            if (e.target === overlay) this.hide();
        });
        document.getElementById('pdf-prev').addEventListener('click', () => this._prevPage());
        document.getElementById('pdf-next').addEventListener('click', () => this._nextPage());
        document.getElementById('pdf-zoom-in').addEventListener('click', () => this._zoom(0.2));
        document.getElementById('pdf-zoom-out').addEventListener('click', () => this._zoom(-0.2));
        document.getElementById('pdf-zoom-reset').addEventListener('click', () => this._zoomReset());
        document.getElementById('ocr-confirm-btn').addEventListener('click', () => this._confirm());
        document.getElementById('ocr-skip-btn').addEventListener('click', () => this._skip());
        document.getElementById('ocr-invalidate-btn').addEventListener('click', () => this._invalidate());

        // 鼠标滚轮缩放 (Ctrl+滚轮)
        const imageArea = document.getElementById('pdf-image-area');
        if (imageArea) {
            imageArea.addEventListener('wheel', (e) => {
                if (e.ctrlKey || e.metaKey) {
                    e.preventDefault();
                    this._zoom(e.deltaY < 0 ? 0.1 : -0.1);
                }
            }, { passive: false });
        }

        // Tab 切换
        document.querySelectorAll('.ocr-tab').forEach(btn => {
            btn.addEventListener('click', () => {
                document.querySelectorAll('.ocr-tab').forEach(b => {
                    b.classList.remove('active', 'border-b-2', 'border-blue-500', 'text-white');
                    b.classList.add('text-gray-400');
                });
                btn.classList.add('active', 'border-b-2', 'border-blue-500', 'text-white');
                btn.classList.remove('text-gray-400');

                const tab = btn.dataset.tab;
                this._activeTab = tab;
                this._renderTable(tab);
                this._renderValidationSummary(tab);
                // ⭐ Tab 切换联动 PDF 页面
                this._navigateToTabPage(tab);
            });
        });
    },

    // ─────────────────────────────────────────────
    // 填充数据
    // ─────────────────────────────────────────────
    _render(data) {
        if (data.status === 'not_found') {
            this._setError('未找到 OCR 校正会话，任务可能已完成或已跳过。');
            return;
        }

        const hint = document.getElementById('ocr-quality-hint');
        if (hint) {
            const vr = data.validation_results || {};
            const parts = [];
            for (const [key, label] of [['balance', 'BS'], ['income', 'IS'], ['cashflow', 'CF']]) {
                const checks = vr[key]?.checks || [];
                if (checks.length > 0) {
                    const passed = checks.filter(c => c.passed).length;
                    parts.push(`${label}: ${passed}/${checks.length}通过`);
                }
            }
            const summaryText = parts.length ? parts.join('，') : '暂无校验';
            if (vr.all_passed) {
                hint.textContent = `✅ 公式校验全部通过（${summaryText}）——确认无误后点击「确认数据」`;
                hint.className = 'text-sm text-green-400 mt-0.5';
            } else {
                hint.textContent = `⚠ 公式校验未全部通过（${summaryText}）——请核对未通过项后确认或修正`;
                hint.className = 'text-sm text-amber-400 mt-0.5';
            }
        }

        // 渲染 PDF 页面
        this._pages = data.pdf_pages || [];

        // 渲染默认资产负债表 Tab
        this._renderTable('balance');
        this._renderValidationSummary('balance');

        // ⭐ 联动 PDF: 先跳转到 balance 对应页面
        this._navigateToTabPage('balance');
    },

    // ─────────────────────────────────────────────
    // PDF 翻页
    // ─────────────────────────────────────────────
    _renderPdfPage(idx) {
        const area = document.getElementById('pdf-image-area');
        const info = document.getElementById('pdf-page-info');
        const prev = document.getElementById('pdf-prev');
        const next = document.getElementById('pdf-next');
        const zoomInfo = document.getElementById('pdf-zoom-info');
        if (!area) return;

        const pages = this._pages || [];
        if (!pages.length) {
            area.innerHTML = '<p class="text-gray-500 text-sm mt-20 text-center">无 PDF 预览（未安装 pymupdf）</p>';
            if (info) info.textContent = '— / —';
            return;
        }

        const page = pages[idx];
        if (!page) return;

        const zoom = this._zoomLevel;
        const actualPageNum = page.page + 1;
        area.innerHTML = `<div id="pdf-page-wrapper" style="position:relative; display:inline-block; transform:scale(${zoom}); transform-origin:top center;">
            <img src="${page.image}" alt="PDF第${actualPageNum}页"
              class="rounded shadow-lg"
              style="max-width: none;" />
          </div>`;
        if (info) info.textContent = `第${actualPageNum}页 (${idx + 1}/${pages.length})`;
        if (zoomInfo) zoomInfo.textContent = `${Math.round(zoom * 100)}%`;
        if (prev) prev.disabled = idx === 0;
        if (next) next.disabled = idx >= pages.length - 1;
        this._currentPage = idx;
    },

    _prevPage() { this._renderPdfPage(Math.max(0, this._currentPage - 1)); },
    _nextPage() { this._renderPdfPage(Math.min((this._pages?.length || 1) - 1, this._currentPage + 1)); },

    // ─────────────────────────────────────────────
    // Tab ↔ PDF 联动
    // ─────────────────────────────────────────────
    _navigateToTabPage(tabKey) {
        const mapping = this._pageMapping || {};
        const pageNums = mapping[tabKey];  // 1-based page numbers
        if (!pageNums || !pageNums.length) {
            // 无映射，保持当前页
            console.log(`[OcrReviewPanel] 无 ${tabKey} 页面映射，保持当前页`);
            if (this._currentPage === 0 && (this._pages || []).length) {
                this._renderPdfPage(0);
            }
            return;
        }
        // 找到 pages 数组中 page.page (0-based) == pageNums[0]-1 的索引
        const targetPage0 = pageNums[0] - 1;  // 转为 0-based
        const pages = this._pages || [];
        const pageIdx = pages.findIndex(p => p.page === targetPage0);
        if (pageIdx >= 0) {
            console.log(`[OcrReviewPanel] ${tabKey} → PDF 第${pageNums[0]}页 (idx=${pageIdx})`);
            this._renderPdfPage(pageIdx);
        } else {
            console.log(`[OcrReviewPanel] ${tabKey} 映射页${pageNums[0]}不在已渲染页面中`);
            this._renderPdfPage(0);
        }
    },

    // ─────────────────────────────────────────────
    // 缩放
    // ─────────────────────────────────────────────
    _zoom(delta) {
        this._zoomLevel = Math.max(0.3, Math.min(3.0, this._zoomLevel + delta));
        // 直接更新 wrapper 的 transform 而不重绘
        const wrapper = document.getElementById('pdf-page-wrapper');
        if (wrapper) {
            wrapper.style.transform = `scale(${this._zoomLevel})`;
        }
        const zoomInfo = document.getElementById('pdf-zoom-info');
        if (zoomInfo) zoomInfo.textContent = `${Math.round(this._zoomLevel * 100)}%`;
    },

    _zoomReset() {
        this._zoomLevel = 1.0;
        this._zoom(0);
    },

    // ─────────────────────────────────────────────
    // bbox 坐标高亮
    // ─────────────────────────────────────────────
    _clearHighlights() {
        document.querySelectorAll('.ocr-bbox-highlight').forEach(el => el.remove());
    },

    _highlightBbox(ocCode) {
        const bboxInfo = this._bboxMap[ocCode];
        if (!bboxInfo || !bboxInfo.box) {
            console.log(`[OcrReviewPanel] 无 bbox 数据: ${ocCode}`);
            return;
        }

        const pages = this._pages || [];
        const targetPage0 = bboxInfo.page - 1;  // 1-based → 0-based
        const pageIdx = pages.findIndex(p => p.page === targetPage0);

        if (pageIdx < 0) {
            console.log(`[OcrReviewPanel] bbox 目标页 ${bboxInfo.page} 不在已渲染页面中`);
            return;
        }

        // 跳转到对应页
        if (this._currentPage !== pageIdx) {
            this._renderPdfPage(pageIdx);
        }

        // 等待图片渲染后叠加高亮框
        requestAnimationFrame(() => {
            this._clearHighlights();
            const wrapper = document.getElementById('pdf-page-wrapper');
            const img = wrapper?.querySelector('img');
            if (!wrapper || !img) return;

            // 获取渲染后的图片自然尺寸（fitz 渲染 120 DPI 的 PNG）
            const page = pages[pageIdx];
            const imgNatW = page.width || img.naturalWidth;
            const imgNatH = page.height || img.naturalHeight;

            // ⭐ DPI 坐标转换:
            //   OCR 坐标系 = 300 DPI (ocr_table_extractor)
            //   渲染图坐标系 = 120 DPI (render_pdf_pages)
            //   CSS 显示坐标系 = img.clientWidth
            const DPI_SCALE = 120 / 300;  // OCR → 渲染坐标
            const cssScaleX = img.clientWidth / imgNatW;  // 渲染 → CSS
            const cssScaleY = img.clientHeight / imgNatH;
            const totalScaleX = DPI_SCALE * cssScaleX;
            const totalScaleY = DPI_SCALE * cssScaleY;

            // bbox 坐标来自 RapidOCR: [[x1,y1],[x2,y1],[x2,y2],[x1,y2]]
            const box = bboxInfo.box;
            const x1 = box[0][0], y1 = box[0][1];
            const x2 = box[1][0], y2 = box[2][1];

            const overlay = document.createElement('div');
            overlay.className = 'ocr-bbox-highlight';
            overlay.style.cssText = `
                position: absolute;
                left: ${x1 * totalScaleX}px;
                top: ${y1 * totalScaleY}px;
                width: ${(x2 - x1) * totalScaleX}px;
                height: ${(y2 - y1) * totalScaleY}px;
                border: 2px solid #f59e0b;
                background: rgba(245, 158, 11, 0.2);
                border-radius: 2px;
                pointer-events: none;
                transition: opacity 0.3s;
                z-index: 5;
            `;
            wrapper.appendChild(overlay);

            // 滚动到高亮区域可见
            overlay.scrollIntoView({ behavior: 'smooth', block: 'center' });

            // 3秒后淡出
            setTimeout(() => {
                overlay.style.opacity = '0';
                setTimeout(() => overlay.remove(), 300);
            }, 3000);
        });
    },

    // ─────────────────────────────────────────────
    // 可编辑数据表格
    // ─────────────────────────────────────────────
    _renderTable(tabKey) {
        const area = document.getElementById('ocr-table-area');
        if (!area) return;

        const data = this._sessionData?.extracted_data || {};
        const items = data[tabKey] || {};
        const keys = Object.keys(items);

        if (!keys.length) {
            area.innerHTML = `<p class="text-gray-500 text-sm p-6 text-center">
              未提取到数据（OCR 可能未识别此报表）</p>`;
            return;
        }

        // 收集校验失败的 OC 编码列表
        const vr = this._validationResults[tabKey] || {};
        const failedOCs = new Set();
        (vr.checks || []).forEach(chk => {
            if (!chk.passed && Array.isArray(chk.involved_codes)) {
                chk.involved_codes.forEach(c => failedOCs.add(c));
            }
        });
        // 收集校验通过的 OC 编码（是 subtotal/total 类别）
        const passedOCs = new Set();
        (vr.checks || []).forEach(chk => {
            if (chk.passed && Array.isArray(chk.involved_codes)) {
                chk.involved_codes.forEach(c => passedOCs.add(c));
            }
        });

        const rows = keys.map((oc, idx) => {
            const val = items[oc];
            const shortCode = this._toShortCode(oc);
            const itemName = this._fsItemNames[shortCode] || '';
            const isFailed = failedOCs.has(shortCode);
            const isPassed = passedOCs.has(shortCode);

            let statusIcon = '';
            let statusBg = '';
            if (isFailed) {
                statusIcon = '<span class="text-red-400 font-bold" title="校验未通过">✗</span>';
                statusBg = 'bg-red-900/20';
            } else if (isPassed) {
                statusIcon = '<span class="text-green-400" title="校验通过">✓</span>';
                statusBg = 'bg-green-900/10';
            }

            // 判断是否为小计/合计行
            const isBold = /合计|小计|总计|总额|净额|净利润|综合收益/.test(itemName);
            const fontCls = isBold ? 'font-semibold text-white' : 'text-gray-300';
            const boldBorder = isBold ? 'border-t-2 border-t-white/20' : '';
            // 交替行背景
            const altBg = idx % 2 === 0 ? '' : 'bg-white/[0.02]';
            const formatted = this._formatAmount(val);

            return `<tr class="${statusBg || altBg} ${boldBorder} hover:bg-blue-900/20 transition cursor-pointer" data-row-oc="${oc}">
              <td class="ocr-cell px-1 py-1 text-center text-[10px] text-gray-500 w-7">${idx + 1}</td>
              <td class="ocr-cell px-1 py-1 text-center w-7">${statusIcon}</td>
              <td class="ocr-cell px-2 py-1 text-xs ${fontCls} truncate" style="max-width:180px" title="${shortCode}: ${itemName}">${itemName || shortCode}</td>
              <td class="ocr-cell px-1 py-0.5">
                <input type="text"
                       data-tab="${tabKey}" data-oc="${oc}" data-raw="${val}"
                       value="${formatted}"
                       class="w-full bg-transparent border-0 text-sm text-right
                              focus:bg-gray-800 focus:outline-none focus:ring-1 focus:ring-blue-500/50
                              rounded px-1.5 py-1 ${isFailed ? 'text-red-300' : 'text-gray-200'}
                              ${fontCls} cursor-pointer hover:bg-white/[0.04] transition" />
              </td>
            </tr>`;
        }).join('');

        area.innerHTML = `
          <style>
            .ocr-cell { border: 1px solid rgba(255,255,255,0.06); }
            #ocr-table-body tr.ocr-row-active { background: rgba(59,130,246,0.12) !important; }
          </style>
          <table class="w-full text-sm" style="border-collapse:collapse">
            <thead class="sticky top-0 z-10">
              <tr class="bg-gray-700/80 text-[11px] text-gray-300">
                <th class="ocr-cell px-1 py-2 w-7 font-medium">#</th>
                <th class="ocr-cell px-1 py-2 w-7 font-medium"></th>
                <th class="ocr-cell px-2 py-2 text-left font-medium">报表项目</th>
                <th class="ocr-cell px-2 py-2 text-right font-medium min-w-[120px]">金额（元）</th>
              </tr>
            </thead>
            <tbody id="ocr-table-body">${rows}</tbody>
          </table>
          <p class="text-xs text-gray-500 px-4 py-2">共 ${keys.length} 项 · 金额可直接编辑 · ✓ 校验通过 · ✗ 需核查</p>
        `;

        // ⭐ 绑定输入框交互：focus → PDF 高亮定位 + 千分符编辑
        this._bindTableInputEvents(tabKey);
    },

    // ─────────────────────────────────────────────
    // 表格输入框事件：点击→PDF定位 + 千分符
    // ─────────────────────────────────────────────
    _bindTableInputEvents(tabKey) {
        const area = document.getElementById('ocr-table-area');
        if (!area) return;

        area.querySelectorAll('input[data-oc]').forEach(inp => {
            // Focus: 高亮 PDF 对应区域 + 切换为原始数字方便编辑
            inp.addEventListener('focus', () => {
                const oc = inp.dataset.oc;
                // 标记当前行高亮
                area.querySelectorAll('#ocr-table-body tr').forEach(tr => tr.classList.remove('ocr-row-active'));
                inp.closest('tr')?.classList.add('ocr-row-active');
                // ⭐ 核心：触发 PDF 图片定位到对应 bbox
                this._highlightBboxForInput(oc);
                // 切换为原始数字方便编辑
                const raw = inp.dataset.raw || inp.value.replace(/,/g, '');
                inp.value = raw;
                inp.select();
            });

            // Blur: 重新格式化为千分符
            inp.addEventListener('blur', () => {
                inp.closest('tr')?.classList.remove('ocr-row-active');
                const raw = parseFloat(inp.value.replace(/,/g, ''));
                if (!isNaN(raw)) {
                    inp.dataset.raw = raw;
                    inp.value = this._formatAmount(raw);
                }
            });
        });

        // 点击行（非输入框区域）也触发 PDF 定位
        area.querySelectorAll('#ocr-table-body tr[data-row-oc]').forEach(tr => {
            tr.addEventListener('click', (e) => {
                if (e.target.tagName === 'INPUT') return; // 输入框自己处理
                const oc = tr.dataset.rowOc;
                this._highlightBboxForInput(oc);
            });
        });
    },

    // ─────────────────────────────────────────────
    // 输入框→PDF定位（支持多种 OC 编码格式）
    // ─────────────────────────────────────────────
    _highlightBboxForInput(oc) {
        // 直接匹配
        if (this._bboxMap[oc]) {
            this._highlightBbox(oc);
            return;
        }
        // 尝试短编码 / 变体格式
        const short = this._toShortCode(oc);
        const variants = [short, short + 'E', oc + 'E',
            short.replace(/^(BS|IS|CF)(\d)/, '$1S$2') + 'E'];
        for (const v of variants) {
            if (this._bboxMap[v]) {
                this._highlightBbox(v);
                return;
            }
        }
        console.log(`[OcrReviewPanel] 输入框定位: ${oc} 无匹配 bbox`);
    },

    // ─────────────────────────────────────────────
    // 校验摘要栏
    // ─────────────────────────────────────────────
    _renderValidationSummary(tabKey) {
        const el = document.getElementById('ocr-validation-summary');
        if (!el) return;

        const vr = this._validationResults[tabKey];
        if (!vr || !vr.checks || !vr.checks.length) {
            el.innerHTML = '<span class="text-gray-500">暂无校验信息</span>';
            return;
        }

        const hasBbox = Object.keys(this._bboxMap).length > 0;

        const badges = vr.checks.map((chk, idx) => {
            const codes = chk.involved_codes || [];
            const clickable = hasBbox && codes.some(c => {
                // 尝试多种 OC 编码格式查找 bbox
                return this._bboxMap[c] || this._bboxMap[c + 'E']
                    || this._bboxMap[c.replace(/^(BS|IS|CF)/, '$1S') + 'E'];
            });

            if (chk.passed) {
                return `<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full
                                bg-green-900/30 text-green-400 border border-green-700/30
                                ${clickable ? 'cursor-pointer hover:bg-green-900/50' : ''}"
                              data-check-idx="${idx}">
                  ✓ ${chk.label}</span>`;
            } else {
                const diff = chk.diff != null ? ` (差额: ${this._formatAmount(chk.diff)})` : '';
                return `<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full
                                bg-red-900/30 text-red-400 border border-red-700/30
                                ${clickable ? 'cursor-pointer hover:bg-red-900/50' : ''}"
                              title="${chk.detail || ''}${diff}"
                              data-check-idx="${idx}">
                  ✗ ${chk.label}${diff}</span>`;
            }
        }).join(' ');

        const passCount = vr.checks.filter(c => c.passed).length;
        const totalCount = vr.checks.length;
        const allPassed = passCount === totalCount;
        const summaryColor = allPassed ? 'text-green-400' : 'text-amber-400';

        el.innerHTML = `
          <div class="flex items-center gap-2 flex-wrap">
            <span class="${summaryColor} font-medium">${allPassed ? '全部通过' : `${passCount}/${totalCount} 通过`}</span>
            ${badges}
          </div>
        `;

        // ⭐ 绑定校验 badge 点击事件 → 高亮 PDF 对应区域
        el.querySelectorAll('[data-check-idx]').forEach(badge => {
            badge.addEventListener('click', () => {
                const idx = parseInt(badge.dataset.checkIdx, 10);
                const chk = vr.checks[idx];
                if (!chk) return;
                const codes = chk.involved_codes || [];
                // 尝试找到有 bbox 的编码
                for (const c of codes) {
                    // 支持多种 OC 编码格式: BS014 / BSS014E / 原始 key
                    const variants = [c, c + 'E', c.replace(/^(BS|IS|CF)(\d)/, '$1S$2') + 'E'];
                    for (const v of variants) {
                        if (this._bboxMap[v]) {
                            console.log(`[OcrReviewPanel] 校验项点击: ${chk.label} → 高亮 ${v}`);
                            this._highlightBbox(v);
                            return;
                        }
                    }
                }
                console.log(`[OcrReviewPanel] 校验项 "${chk.label}" 无匹配 bbox`);
            });
        });
    },

    // ─────────────────────────────────────────────
    // OC 编码规范化: BSS001E / BS5001E → BS001
    // ─────────────────────────────────────────────
    _toShortCode(oc) {
        if (!oc) return '';
        // BSS001E → BS001, ISS001E → IS001, CFS001E → CF001
        let s = String(oc).toUpperCase();
        // 去掉末尾 E
        if (s.endsWith('E')) s = s.slice(0, -1);
        // BSS001 → BS001  (去掉第二个 S)
        s = s.replace(/^(BS|IS|CF)S/, '$1');
        // BS5001 → BS001  (去掉数字5/6等异常前缀)
        s = s.replace(/^(BS|IS|CF)\d(\d{3})$/, '$1$2');
        return s;
    },

    // ─────────────────────────────────────────────
    // 金额格式化
    // ─────────────────────────────────────────────
    _formatAmount(val) {
        if (val == null || isNaN(val)) return '—';
        return Number(val).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    },

    // ─────────────────────────────────────────────
    // 收集修正数据
    // ─────────────────────────────────────────────
    _collectCorrections() {
        const corrections = { balance: {}, income: {}, cashflow: {} };
        document.querySelectorAll('input[data-tab]').forEach(inp => {
            const tab = inp.dataset.tab;
            const oc = inp.dataset.oc;
            // 支持千分符格式：去除逗号后解析
            const rawStr = (inp.dataset.raw || inp.value).toString().replace(/,/g, '');
            const val = parseFloat(rawStr);
            if (!isNaN(val) && corrections[tab] !== undefined) {
                corrections[tab][oc] = val;
            }
        });
        return corrections;
    },

    // ─────────────────────────────────────────────
    // 操作：确认
    // ─────────────────────────────────────────────
    async _confirm() {
        this._setLoading(true);
        try {
            const corrections = this._collectCorrections();
            const resp = await window.utils.fetchWithAuth(
                `${this.backendUrl}/api/ocr-review/${this._taskId}/confirm`,
                {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ corrections }),
                }
            );
            const result = await resp.json();
            if (!resp.ok) throw new Error(result.detail || '确认失败');

            this.hide('confirmed');
            // 提示用户重新运行
            if (window.ChatMessages?.addMessage) {
                window.ChatMessages.addMessage(
                    '✅ OCR 数据已确认，缓存已更新。点击「重启引擎」重新运行以生成底稿。',
                    'assistant'
                );
            }
            // 自动触发重跑流水线
            this._restartPipeline();
        } catch (err) {
            console.error('[OcrReviewPanel] 确认失败:', err);
            if (window.ChatMessages?.addMessage) {
                window.ChatMessages.addMessage(`❌ OCR 确认失败：${err.message}`, 'assistant');
            }
        } finally {
            this._setLoading(false);
        }
    },

    // ─────────────────────────────────────────────
    // 操作：跳过（保留现有数据继续流水线）
    // ─────────────────────────────────────────────
    async _skip() {
        this.hide('confirmed');
        this._restartPipeline();
    },

    // ─────────────────────────────────────────────
    // 操作：清除缓存并重新 OCR
    // ─────────────────────────────────────────────
    async _invalidate() {
        this._setLoading(true);
        try {
            const resp = await window.utils.fetchWithAuth(
                `${this.backendUrl}/api/ocr-review/${this._taskId}/invalidate`,
                { method: 'POST' }
            );
            const result = await resp.json();
            if (!resp.ok) throw new Error(result.detail || '清除失败');

            this.hide('confirmed');
            if (window.ChatMessages?.addMessage) {
                window.ChatMessages.addMessage(
                    '🔄 OCR 缓存已清除，将重新提取 PDF 数据（可能需要约 60s）...',
                    'assistant'
                );
            }
            this._restartPipeline();
        } catch (err) {
            console.error('[OcrReviewPanel] 清除缓存失败:', err);
            if (window.ChatMessages?.addMessage) {
                window.ChatMessages.addMessage(`❌ 清除 OCR 缓存失败：${err.message}`, 'assistant');
            }
        } finally {
            this._setLoading(false);
        }
    },

    // ─────────────────────────────────────────────
    // 重启流水线
    // ─────────────────────────────────────────────
    _restartPipeline() {
        // OCR 确认/跳过后直接重跑，跳过前端文件检查（文件已在服务器磁盘）
        if (window.ChatPipeline?.restartAfterOcr) {
            setTimeout(() => window.ChatPipeline.restartAfterOcr(), 500);
        }
    },

    // ─────────────────────────────────────────────
    // 加载 / 错误 状态
    // ─────────────────────────────────────────────
    _setLoading(on) {
        const mask = document.getElementById('ocr-loading-mask');
        if (mask) mask.classList.toggle('hidden', !on);
    },

    _setError(msg) {
        const body = document.getElementById('ocr-panel-body');
        if (body) {
            body.innerHTML = `
              <div class="flex-1 flex items-center justify-center p-8 text-center">
                <div>
                  <p class="text-red-400 mb-2">⚠ ${msg}</p>
                  <button onclick="OcrReviewPanel.hide()"
                          class="px-4 py-2 mt-4 rounded bg-white/10 hover:bg-white/20 text-sm">
                    关闭
                  </button>
                </div>
              </div>
            `;
        }
    },

    // ─────────────────────────────────────────────
    // 隐藏
    // ─────────────────────────────────────────────
    hide(reason) {
        const overlay = document.getElementById('ocr-review-overlay');
        if (overlay) overlay.remove();

        // 如果不是确认/跳过/清缓存导致的关闭，显示重新打开按钮
        if (reason !== 'confirmed' && this._taskId) {
            const tid = this._taskId;
            if (window.ChatMessages?.addMessageHTML) {
                window.ChatMessages.addMessageHTML(`
                    <div class="flex items-center gap-2 py-1">
                        <span class="text-yellow-400">⚠️</span>
                        <span class="text-gray-300 text-sm">OCR 校正面板已关闭，数据尚未确认。</span>
                        <button onclick="OcrReviewPanel.show('${tid}')"
                                class="px-3 py-1 rounded bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium">
                            重新打开校正面板
                        </button>
                    </div>`, 'assistant');
            }
        }

        this._taskId = null;
        this._sessionData = null;
        this._bboxMap = {};
    },
};

window.OcrReviewPanel = OcrReviewPanel;
