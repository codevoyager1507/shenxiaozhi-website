/**
 * OpenCPAi Chat 进度UI模块
 * chat-progress.js
 * ================================
 * 职责：进度卡片、计时器、日志动画、步骤更新
 * ================================
 */

const ChatProgress = {
    // ========== 配置 ==========
    totalEstimateSeconds: 180,

    // ========== 当前流水线类型 ==========
    currentPipelineType: 'audit',

    // ========== 流水线配置 (步骤标签 + 日志动画) ==========
    pipelineConfigs: {
        audit: {
            title: '生成底稿',
            steps: ['文件解析', '智能清洗', '生成底稿', '报告生成', '完成'],
            logs: [
                { time: 500, log: '文件上传完成' },
                { time: 1500, log: '检测文件格式...' },
                { time: 3000, log: '启动智能清洗引擎...' },
                { time: 5000, log: '加载高速读取模块...' },
                { time: 7000, log: '正在识别表头结构...' },
                { time: 9000, log: '检测到表头行' },
                { time: 11000, log: '识别到标准格式 ✓' },
                { time: 13000, log: '智能识别列结构...' },
                { time: 15000, log: '科目编码 → 识别成功' },
                { time: 17000, log: '科目名称 → 识别成功' },
                { time: 19000, log: '金额字段识别完成 ✓' },
                { time: 21000, log: '数据标准化处理中...' },
                { time: 24000, log: '格式规范化处理...' },
                { time: 27000, log: '金额数据精度处理...' },
                { time: 30000, log: '会计恒等式验证...' },
                { time: 33000, log: '借贷平衡检查通过 ✓' },
                { time: 35000, log: '数据清洗完成 ✓' },
                { time: 38000, log: '初始化底稿引擎...' },
                { time: 41000, log: '准备审计底稿模板...' },
                { time: 44000, log: '写入公司名称...' },
                { time: 46000, log: '写入审计截止日...' },
                { time: 48000, log: '导入科目余额数据...' },
                { time: 50000, log: '科目数据导入完成 ✓' },
                { time: 53000, log: '查询工商信息...' },
                { time: 56000, log: '获取企业基本信息...' },
                { time: 59000, log: '写入工商基本信息 ✓' },
                { time: 62000, log: '生成科目明细表...' },
                { time: 66000, log: '处理科目余额数据...' },
                { time: 70000, log: '科目明细表完成 ✓' },
                { time: 73000, log: '底稿工作表分配中...' },
                { time: 77000, log: '分配审计程序表...' },
                { time: 81000, log: '生成资产类底稿...' },
                { time: 85000, log: '生成负债类底稿...' },
                { time: 88000, log: '生成权益类底稿...' },
                { time: 91000, log: '生成损益类底稿...' },
                { time: 94000, log: '底稿分配完成 ✓' },
                { time: 97000, log: '科目名称智能匹配...' },
                { time: 101000, log: '科目映射完成 ✓' },
                { time: 104000, log: '生成财审报告...' },
                { time: 108000, log: '报告数据汇总中...' },
                { time: 112000, log: '财审报告完成 ✓' },
                { time: 120000, log: '执行数据质检...' },
                { time: 130000, log: '勾稽检查完成 ✓' },
                { time: 140000, log: '生成检查报告...' },
                { time: 150000, log: '检查报告完成 ✓' },
                { time: 155000, log: '导出PDF文件...' },
                { time: 160000, log: '生成审计报告PDF...' },
                { time: 168000, log: 'PDF导出完成 ✓' },
                { time: 175000, log: '保存所有文件...' },
            ],
        },
        preaudit: {
            title: '生成预审检查报告',
            steps: ['文件解析', '智能清洗', '数据校验', '生成报告', '完成'],
            logs: [
                { time: 500, log: '文件上传完成' },
                { time: 1500, log: '检测文件格式...' },
                { time: 3000, log: '启动智能清洗引擎...' },
                { time: 5000, log: '加载高速读取模块...' },
                { time: 7000, log: '正在识别表头结构...' },
                { time: 9000, log: '检测到表头行' },
                { time: 11000, log: '识别到标准格式 ✓' },
                { time: 13000, log: '智能识别列结构...' },
                { time: 15000, log: '科目编码 → 识别成功' },
                { time: 17000, log: '金额字段识别完成 ✓' },
                { time: 19000, log: '数据标准化处理中...' },
                { time: 22000, log: '会计恒等式验证...' },
                { time: 25000, log: '借贷平衡检查通过 ✓' },
                { time: 28000, log: '数据清洗完成 ✓' },
                { time: 31000, log: '启动预审校验引擎...' },
                { time: 34000, log: '科目余额交叉校验...' },
                { time: 37000, log: '异常科目余额检测...' },
                { time: 40000, log: '关联交易筛查...' },
                { time: 43000, log: '重要性水平计算...' },
                { time: 46000, log: '风险点评估完成 ✓' },
                { time: 49000, log: '生成预审检查报告...' },
                { time: 53000, log: '报告数据汇总中...' },
                { time: 57000, log: '预审报告完成 ✓' },
                { time: 60000, log: '保存文件...' },
            ],
        },
        tax: {
            title: '生成税审鉴证底稿',
            steps: ['文件解析', '智能清洗', '税审计算', '底稿生成', '完成'],
            logs: [
                { time: 500, log: '文件上传完成' },
                { time: 1500, log: '检测文件格式...' },
                { time: 3000, log: '启动智能清洗引擎...' },
                { time: 5000, log: '加载高速读取模块...' },
                { time: 7000, log: '正在识别表头结构...' },
                { time: 9000, log: '识别到标准格式 ✓' },
                { time: 11000, log: '智能识别列结构...' },
                { time: 13000, log: '科目编码 → 识别成功' },
                { time: 15000, log: '金额字段识别完成 ✓' },
                { time: 17000, log: '数据标准化处理中...' },
                { time: 20000, log: '会计恒等式验证...' },
                { time: 23000, log: '借贷平衡检查通过 ✓' },
                { time: 26000, log: '数据清洗完成 ✓' },
                { time: 29000, log: '初始化税审计算引擎...' },
                { time: 32000, log: '加载纳税调整规则...' },
                { time: 35000, log: '科目→申报表映射中...' },
                { time: 38000, log: '生成税审KM表...' },
                { time: 41000, log: '计算纳税调整项目...' },
                { time: 44000, log: '纳税调增项目匹配 ✓' },
                { time: 47000, log: '纳税调减项目匹配 ✓' },
                { time: 50000, log: '税审KM表完成 ✓' },
                { time: 53000, log: '准备税审底稿模板...' },
                { time: 56000, log: '写入审计截止日...' },
                { time: 59000, log: '导入科目余额数据...' },
                { time: 62000, log: '科目数据导入完成 ✓' },
                { time: 66000, log: '查询工商信息...' },
                { time: 70000, log: '写入工商基本信息 ✓' },
                { time: 73000, log: '底稿工作表分配中...' },
                { time: 77000, log: '分配 A/B/C/D 系列审定表...' },
                { time: 81000, log: '审定表分配完成 ✓' },
                { time: 85000, log: '填报G50主表...' },
                { time: 89000, log: '填报G101收入明细表...' },
                { time: 93000, log: '填报G103成本支出明细表...' },
                { time: 97000, log: '填报G105期间费用明细表...' },
                { time: 101000, log: '填报G107纳税调整明细表...' },
                { time: 105000, log: 'G系列申报表填报完成 ✓' },
                { time: 110000, log: '生成税审鉴证报告...' },
                { time: 116000, log: '报告数据汇总中...' },
                { time: 122000, log: '鉴证报告完成 ✓' },
                { time: 130000, log: '导出PDF文件...' },
                { time: 138000, log: '生成鉴证报告PDF...' },
                { time: 146000, log: 'PDF导出完成 ✓' },
                { time: 155000, log: '保存所有文件...' },
            ],
        },
        rd: {
            title: '生成研发资料',
            steps: ['资料解析', '费用归集', '分配计算', '文件生成', '完成'],
            logs: [
                { time: 500, log: '文件上传完成' },
                { time: 1500, log: '检测文件格式...' },
                { time: 3000, log: '扫描上传文件目录...' },
                { time: 4500, log: '生成研发场景配置...' },
                { time: 6000, log: '启动研发资料引擎...' },
                { time: 8000, log: '读取资料清单...' },
                { time: 10000, log: '解析研发项目列表...' },
                { time: 12000, log: '识别研发人员与月份...' },
                { time: 14000, log: '识别设备与资产资料...' },
                { time: 16000, log: '资料清单读取完成 ✓' },
                { time: 18000, log: '读取个税与社保资料...' },
                { time: 22000, log: '工资与社保数据匹配中...' },
                { time: 26000, log: '人员来源数据读取完成 ✓' },
                { time: 28000, log: '读取研发凭证与序时账...' },
                { time: 32000, log: '凭证分类与费用识别中...' },
                { time: 36000, log: '凭证资料读取完成 ✓' },
                { time: 40000, log: '计算项目活跃月份...' },
                { time: 44000, log: '执行费用归集与分配...' },
                { time: 52000, log: '费用分类校验中...' },
                { time: 62000, log: '生成辅助账/台账/归集表...' },
                { time: 76000, log: '生成人员与工时分配表...' },
                { time: 90000, log: '生成设备与无形资产分配表...' },
                { time: 104000, log: '整理输出文件...' },
                { time: 112000, log: '输出文件导出完成 ✓' },
                { time: 113000, log: '整理输出文件...' },
                { time: 115000, log: '保存所有文件...' },
            ],
        },
        report_layout: {
            title: '排版财审报告',
            steps: ['读取文件', '扫描分页', '修复排版', '导出PDF', '完成'],
            logs: [
                { time: 500, log: '打开Excel报告文件...' },
                { time: 2000, log: '初始化COM自动化...' },
                { time: 4000, log: '扫描报告工作表分页位置...' },
                { time: 7000, log: '检测到分页冲突区域...' },
                { time: 10000, log: '执行分页修复 (Method A)...' },
                { time: 13000, log: '执行分页修复 (Method B)...' },
                { time: 16000, log: '执行分页修复 (Method C)...' },
                { time: 19000, log: '保存排版后 Excel 文件...' },
                { time: 22000, log: '导出 PDF...' },
                { time: 25000, log: '生成高质量 PDF...' },
                { time: 28000, log: '排版完成 ✓' },
            ],
        },
        report_review: {
            title: '复核审计报告',
            steps: ['PDF解析', '数据提取', '交叉核对', '生成报告', '完成'],
            logs: [
                { time: 500, log: '接收审计报告文件...' },
                { time: 1500, log: '检测PDF文件类型...' },
                { time: 3000, log: '解析本年审计报告...' },
                { time: 5000, log: '提取纯文本内容...' },
                { time: 7000, log: '识别报告结构 ✓' },
                { time: 9000, log: '解析上年审计报告...' },
                { time: 11000, log: '检测扫描件页面...' },
                { time: 13000, log: 'OCR识别扫描页面...' },
                { time: 15000, log: '上年报告解析完成 ✓' },
                { time: 17000, log: '提取资产负债表数据...' },
                { time: 19000, log: '提取利润表数据...' },
                { time: 21000, log: '提取现金流量表数据...' },
                { time: 23000, log: '财务报表提取完成 ✓' },
                { time: 25000, log: '核对期初数与上年期末数...' },
                { time: 27000, log: '核对资产负债表勾稽关系...' },
                { time: 29000, log: '核对利润表计算逻辑...' },
                { time: 31000, log: '核对现金流量表钩稽...' },
                { time: 33000, log: '交叉核对完成 ✓' },
                { time: 35000, log: '汇总差异项目...' },
                { time: 37000, log: '生成复核报告PDF...' },
                { time: 39000, log: '生成复核明细XLSX...' },
                { time: 41000, log: '复核报告生成完成 ✓' },
                { time: 43000, log: '保存所有文件...' },
            ],
        },
        audit_and_tax: {
            title: '生成财审税审底稿',
            steps: ['文件解析', '智能清洗', '生成财审底稿', '生成税审底稿', '完成'],
            logs: [
                { time: 500, log: '文件上传完成' },
                { time: 1500, log: '检测文件格式...' },
                { time: 3000, log: '启动智能清洗引擎...' },
                { time: 5000, log: '加载高速读取模块...' },
                { time: 7000, log: '正在识别表头结构...' },
                { time: 9000, log: '检测到表头行' },
                { time: 11000, log: '识别到标准格式 ✓' },
                { time: 13000, log: '智能识别列结构...' },
                { time: 15000, log: '科目编码 → 识别成功' },
                { time: 17000, log: '金额字段识别完成 ✓' },
                { time: 19000, log: '数据标准化处理中...' },
                { time: 22000, log: '会计恒等式验证...' },
                { time: 25000, log: '借贷平衡检查通过 ✓' },
                { time: 28000, log: '数据清洗完成 ✓' },
                { time: 31000, log: '── Phase 2: 财审底稿 ──' },
                { time: 33000, log: '初始化财审底稿引擎...' },
                { time: 36000, log: '准备审计底稿模板...' },
                { time: 39000, log: '写入公司名称...' },
                { time: 41000, log: '导入科目余额数据...' },
                { time: 44000, log: '科目数据导入完成 ✓' },
                { time: 47000, log: '查询工商信息...' },
                { time: 50000, log: '写入工商基本信息 ✓' },
                { time: 53000, log: '生成科目明细表...' },
                { time: 57000, log: '科目明细表完成 ✓' },
                { time: 60000, log: '底稿工作表分配中...' },
                { time: 64000, log: '生成资产类底稿...' },
                { time: 68000, log: '生成负债类底稿...' },
                { time: 72000, log: '生成权益类底稿...' },
                { time: 75000, log: '生成损益类底稿...' },
                { time: 78000, log: '底稿分配完成 ✓' },
                { time: 81000, log: '科目映射完成 ✓' },
                { time: 84000, log: '生成财审报告...' },
                { time: 88000, log: '财审报告完成 ✓' },
                { time: 92000, log: '导出PDF文件...' },
                { time: 96000, log: 'PDF导出完成 ✓' },
                { time: 100000, log: '── Phase 2b: 税审底稿 ──' },
                { time: 103000, log: '门控检查: 财审成功 ✓ → 继续税审' },
                { time: 106000, log: '初始化税审计算引擎...' },
                { time: 109000, log: '加载纳税调整规则...' },
                { time: 112000, log: '科目→申报表映射中...' },
                { time: 116000, log: '生成税审KM表...' },
                { time: 120000, log: '计算纳税调整项目...' },
                { time: 124000, log: '纳税调增项目匹配 ✓' },
                { time: 128000, log: '纳税调减项目匹配 ✓' },
                { time: 132000, log: '准备税审底稿模板...' },
                { time: 136000, log: '分配 A/B/C/D 系列审定表...' },
                { time: 140000, log: '填报G50主表...' },
                { time: 144000, log: '填报G101收入明细表...' },
                { time: 148000, log: '填报G107纳税调整明细表...' },
                { time: 152000, log: 'G系列申报表填报完成 ✓' },
                { time: 156000, log: '生成税审鉴证报告...' },
                { time: 160000, log: '鉴证报告完成 ✓' },
                { time: 165000, log: '保存所有文件...' },
            ],
        },
        multi_year_audit: {
            title: '生成三年财审底稿',
            steps: ['文件归组', '逐年预审', '门控校验', '逐年财审', '完成'],
            logs: [
                { time: 500, log: '启动三年财审引擎...' },
                { time: 2000, log: '扫描上传文件...' },
                { time: 4000, log: '按年份归组文件...' },
                { time: 6000, log: '年度结构识别完成 ✓' },
                { time: 8000, log: '── 第1年 预审+财审 ──' },
                { time: 10000, log: '第1年 预审检查启动...' },
                { time: 16000, log: '科目余额清洗中...' },
                { time: 24000, log: '序时账清洗中...' },
                { time: 32000, log: '财务报表解析中...' },
                { time: 40000, log: '第1年 预审完成 ✓' },
                { time: 44000, log: '第1年 门控校验通过 ✓' },
                { time: 48000, log: '第1年 审计底稿生成中...' },
                { time: 80000, log: '第1年 底稿完成 ✓' },
                { time: 84000, log: '第1年 审计报告PDF产出 → 回传第2年' },
                { time: 88000, log: '── 第2年 预审+财审 ──' },
                { time: 90000, log: '第2年 注入上年审计报告...' },
                { time: 92000, log: '第2年 预审检查启动...' },
                { time: 120000, log: '第2年 预审完成 ✓' },
                { time: 124000, log: '第2年 审计底稿生成中...' },
                { time: 156000, log: '第2年 底稿完成 ✓' },
                { time: 160000, log: '第2年 审计报告PDF产出 → 回传第3年' },
                { time: 164000, log: '── 第3年 预审+财审 ──' },
                { time: 166000, log: '第3年 注入上年审计报告...' },
                { time: 168000, log: '第3年 预审检查启动...' },
                { time: 196000, log: '第3年 预审完成 ✓' },
                { time: 200000, log: '第3年 审计底稿生成中...' },
                { time: 232000, log: '第3年 底稿完成 ✓' },
                { time: 240000, log: '整理输出文件...' },
                { time: 248000, log: '保存所有文件...' },
            ],
        },
        hightech_audit: {
            title: '生成高新专项检查数据',
            steps: ['资料扫描', '财审解析', '研发台账归集', '高新指标计算', '底稿生成', '完成'],
            logs: [
                { time: 500, log: '文件上传完成' },
                { time: 1500, log: '检测文件格式...' },
                { time: 3000, log: '解压上传压缩包...' },
                { time: 5000, log: '── 资料扫描 + 智能路由 ──' },
                { time: 7000, log: '扫描财审报告 PDF...' },
                { time: 9000, log: '扫描研发支出辅助账 / 高新台账...' },
                { time: 11000, log: '扫描人员结构 / 知识产权 / 项目列表...' },
                { time: 13000, log: '过滤噪音文件（证书/合同/发票）...' },
                { time: 15000, log: '资料分类完成 ✓' },
                { time: 18000, log: '── 财审报告解析（近3年）──' },
                { time: 21000, log: '解析第1年财审报告 PDF...' },
                { time: 25000, log: 'OCR 识别利润表 / 现金流量表...' },
                { time: 30000, log: '提取报告文号 + 事务所名称...' },
                { time: 34000, log: '解析第2年财审报告 PDF...' },
                { time: 42000, log: '解析第3年财审报告 PDF...' },
                { time: 52000, log: '财审 3 年 IS 数据汇总完成 ✓' },
                { time: 56000, log: '── 所得税申报表解析 ──' },
                { time: 60000, log: '解析 A100000 主表 + A104000 期间费用...' },
                { time: 68000, log: 'A106000 弥补亏损明细解析完成 ✓' },
                { time: 74000, log: '── 研发台账归集 ──' },
                { time: 78000, log: '读取 3 年研发支出辅助账...' },
                { time: 84000, log: '识别人员人工 / 折旧 / 直接投入 / 其他费用...' },
                { time: 90000, log: '凭证级明细汇总中...' },
                { time: 96000, log: '研发台账明细表 + 明细汇总（6 sheet）生成 ✓' },
                { time: 102000, log: '── 高新指标计算 ──' },
                { time: 106000, log: '统计高新技术产品收入...' },
                { time: 110000, log: '计算研发费用占收入比例（3 年）...' },
                { time: 114000, log: '计算研发人员占比 / 高新收入占比...' },
                { time: 118000, log: '研发项目 + 知识产权汇总...' },
                { time: 124000, log: '高新指标三项硬性条件校验 ✓' },
                { time: 130000, log: '── 底稿生成 ──' },
                { time: 134000, log: '生成 3 年财审数据汇总 sheet...' },
                { time: 140000, log: '合并所有 section 到检查数据工作簿...' },
                { time: 146000, log: '生成专项底稿（WPS 兼容行高）...' },
                { time: 152000, log: '校验输出文件...' },
                { time: 158000, log: '保存所有文件...' },
            ],
        },
        consolidation: {
            title: '总分合并财审底稿生成',
            steps: ['文件识别', '主体预审', '内部往来检测', '合并抵消', '底稿生成', '完成'],
            logs: [
                { time: 500, log: '启动总分合并财审引擎...' },
                { time: 2000, log: '解压并识别主体文件...' },
                { time: 5000, log: '主体清单识别完成 ✓' },
                { time: 8000, log: '── 各主体预审 ──' },
                { time: 10000, log: '主体1 科目余额清洗中...' },
                { time: 18000, log: '主体1 序时账清洗中...' },
                { time: 26000, log: '主体1 财务报表解析中...' },
                { time: 34000, log: '主体1 预审完成 ✓' },
                { time: 38000, log: '主体2 科目余额清洗中...' },
                { time: 46000, log: '主体2 序时账清洗中...' },
                { time: 54000, log: '主体2 财务报表解析中...' },
                { time: 62000, log: '主体2 预审完成 ✓' },
                { time: 68000, log: '── 内部往来检测 ──' },
                { time: 72000, log: '扫描内部应收应付...' },
                { time: 80000, log: '内部交易匹配中...' },
                { time: 88000, log: '内部往来差异检测完成 ✓' },
                { time: 92000, log: '── 合并抵消分录 ──' },
                { time: 96000, log: '生成内部交易抵消分录...' },
                { time: 104000, log: '生成投资与权益抵消分录...' },
                { time: 112000, log: '合并抵消完成 ✓' },
                { time: 116000, log: '── 合并底稿生成 ──' },
                { time: 120000, log: '合并资产负债表编制中...' },
                { time: 128000, log: '合并利润表编制中...' },
                { time: 136000, log: '合并现金流量表编制中...' },
                { time: 144000, log: '生成合并审计报告...' },
                { time: 152000, log: '整理输出文件...' },
                { time: 160000, log: '保存所有文件...' },
            ],
        },
    },
    logAnimationTimeouts: [],

    // ========== 进度卡片 ==========
    show(pipelineType) {
        const state = window.ChatState?.state || window.ChatPage?.state;
        const $messagesContainer = document.getElementById('messages-container');
        if (!$messagesContainer) return;

        // 确定流水线类型并缓存
        this.currentPipelineType = pipelineType || state?.pipelineType || 'audit';
        const config = this.pipelineConfigs[this.currentPipelineType] || this.pipelineConfigs.audit;

        // 获取公司名称（优先从 state 获取，确保同步）
        const companyName = state?.companyName || '...';

        // 动态生成步骤列表（首步 running，其余 pending）
        const stepsConfig = config.steps.map((label, i) =>
            ({ label, state: i === 0 ? 'running' : 'pending' })
        );

        const cardHtml = ChatUI.botCard(`
                <!-- 标题和计时器 -->
                <div class="flex items-center justify-between mb-3">
                    <div class="flex items-center gap-2 min-w-0 flex-1">
                        <span id="progress-title" class="text-base font-medium truncate">🚀 OpenCPAi 引擎正在为「<span id="progress-company">${companyName}</span>」${config.title}</span>
                    </div>
                    <div class="flex items-center gap-2 bg-black/30 px-3 py-1.5 rounded-lg flex-shrink-0 ml-3">
                        <div id="timer-dot" class="w-2 h-2 bg-green-500 rounded-full timer-pulse"></div>
                        <span id="timer-display" class="font-mono text-sm text-green-400">00:00.00</span>
                    </div>
                </div>

                <!-- 进度条和百分比 -->
                <div class="mb-4">
                    <div class="flex justify-between items-center text-xs mb-1">
                        <span id="progress-percent" class="text-blue-400 font-medium">5%</span>
                        <div class="flex items-center gap-2">
                            <span id="progress-eta" class="text-gray-400">预计约 3 分钟</span>
                            <span class="text-gray-600">·</span>
                            <button id="cancel-task-btn" onclick="ChatPipeline.cancelCurrentTask()" class="text-gray-500 hover:text-red-400 transition-colors cursor-pointer" title="取消当前任务">取消</button>
                        </div>
                    </div>
                    <div class="w-full bg-gray-700 rounded-full h-2.5">
                        <div id="progress-bar" class="progress-bar h-2.5 rounded-full" style="width: 5%"></div>
                    </div>
                </div>

                <!-- 步骤列表 -->
                ${ChatUI.steps(stepsConfig, { id: 'steps-list' })}

                <!-- 终端日志 -->
                <div class="log-window">
                    <div class="flex items-center gap-2 px-3 py-2 border-b border-gray-700">
                        <div class="w-2.5 h-2.5 rounded-full bg-red-500"></div>
                        <div class="w-2.5 h-2.5 rounded-full bg-yellow-500"></div>
                        <div class="w-2.5 h-2.5 rounded-full bg-green-500"></div>
                        <span class="text-gray-400 text-xs ml-2">OpenCPAi Engine Console</span>
                    </div>
                    <div id="log-content" class="p-3 h-40 overflow-y-auto space-y-1">
                    </div>
                </div>
        `, { id: 'progress-card' });

        $messagesContainer.insertAdjacentHTML('beforeend', cardHtml);

        // 立即滚动到底部（确保进度卡片可见）
        if (window.ChatMessages?.scrollToBottom) {
            window.ChatMessages.scrollToBottom();
        }

        // 多次延迟滚动，确保进度卡片底部始终紧贴输入框
        setTimeout(() => {
            if (window.ChatMessages?.scrollToBottom) {
                window.ChatMessages.scrollToBottom();
            }
        }, 300);
        setTimeout(() => {
            if (window.ChatMessages?.scrollToBottom) {
                window.ChatMessages.scrollToBottom();
            }
        }, 600);

        // 延迟再次同步公司名称（确保 state 已更新）
        setTimeout(() => {
            this.syncCompanyName();
        }, 100);
    },

    // ========== 同步公司名称到进度卡片 ==========
    syncCompanyName() {
        const state = window.ChatState?.state || window.ChatPage?.state;
        const $companySpan = document.getElementById('progress-company');
        if ($companySpan && state?.companyName) {
            $companySpan.textContent = state.companyName;
        }
    },

    hide() {
        document.getElementById('progress-card')?.remove();
        this.stopLogsAnimation();
        this.stopTimer();
    },

    // ========== 计时器 ==========
    startTimer() {
        const state = window.ChatState?.state || window.ChatPage?.state;
        if (!state) return;

        // 防止重复启动导致计时闪烁
        if (state.timerInterval) {
            clearInterval(state.timerInterval);
            state.timerInterval = null;
        }

        const timerStartMs = Date.now();
        state.timerInterval = setInterval(() => {
            const elapsedMs = Date.now() - timerStartMs;
            const totalSeconds = Math.floor(elapsedMs / 1000);
            const mins = Math.floor(totalSeconds / 60).toString().padStart(2, '0');
            const secs = (totalSeconds % 60).toString().padStart(2, '0');
            const centisecs = Math.floor((elapsedMs % 1000) / 10).toString().padStart(2, '0');

            const display = document.getElementById('timer-display');
            if (display) display.textContent = `${mins}:${secs}.${centisecs}`;

            this.updateETA(totalSeconds);
        }, 50);
    },

    stopTimer() {
        const state = window.ChatState?.state || window.ChatPage?.state;
        if (state?.timerInterval) {
            clearInterval(state.timerInterval);
            state.timerInterval = null;
        }
    },

    updateETA(elapsed) {
        const eta = document.getElementById('progress-eta');
        if (!eta) return;

        const remaining = Math.max(0, this.totalEstimateSeconds - elapsed);
        if (remaining > 60) {
            eta.textContent = `预计剩余 ${Math.ceil(remaining / 60)} 分钟`;
        } else if (remaining > 0) {
            eta.textContent = `预计剩余 ${remaining} 秒`;
        } else {
            eta.textContent = `即将完成...`;
        }
    },

    // ========== 进度更新 ==========
    updateProgress(step, progress, logMessage) {
        const bar = document.getElementById('progress-bar');
        if (bar) bar.style.width = `${progress}%`;

        const percent = document.getElementById('progress-percent');
        if (percent) percent.textContent = `${progress}%`;

        const stepMapping = { 'upload': 1, 'clean': 2, 'km': 3, 'allocate': 4, 'complete': 5 };
        const currentStep = stepMapping[step] || 1;

        document.querySelectorAll('.step-item').forEach((item, i) => {
            const stepNum = i + 1;
            const circle = item.querySelector('div');
            const text = item.querySelector('span');

            if (stepNum < currentStep) {
                circle.className = 'w-6 h-6 mx-auto mb-1 rounded-full bg-green-500 flex items-center justify-center';
                circle.innerHTML = '✓';
                text.className = 'text-green-400';
            } else if (stepNum === currentStep) {
                circle.className = 'w-6 h-6 mx-auto mb-1 rounded-full bg-blue-500 flex items-center justify-center step-running';
                text.className = 'text-blue-400';
            } else {
                circle.className = 'w-6 h-6 mx-auto mb-1 rounded-full bg-gray-600 flex items-center justify-center';
                text.className = 'text-gray-500';
            }
        });

        if (logMessage) {
            this.addLogLine(logMessage);
        }
    },

    simulateProgress() {
        const state = window.ChatState?.state || window.ChatPage?.state;
        const elapsed = (Date.now() - state.startTime) / 1000;
        const progressPercent = Math.min(95, Math.round((elapsed / this.totalEstimateSeconds) * 100));

        const bar = document.getElementById('progress-bar');
        const percent = document.getElementById('progress-percent');
        if (bar) bar.style.width = `${progressPercent}%`;
        if (percent) percent.textContent = `${progressPercent}%`;
    },

    // ========== 日志动画 ==========
    startLogsAnimation() {
        this.logAnimationTimeouts.forEach(t => clearTimeout(t));
        this.logAnimationTimeouts = [];

        const config = this.pipelineConfigs[this.currentPipelineType] || this.pipelineConfigs.audit;
        config.logs.forEach(item => {
            const timeout = setTimeout(() => {
                this.addLogLine(item.log);
            }, item.time);
            this.logAnimationTimeouts.push(timeout);
        });
    },

    stopLogsAnimation() {
        this.logAnimationTimeouts.forEach(t => clearTimeout(t));
        this.logAnimationTimeouts = [];
    },

    addLogLine(message, type = 'info') {
        const logContent = document.getElementById('log-content');
        if (!logContent) return;

        const line = document.createElement('div');
        line.className = `log-line ${type} flex items-start gap-2`;
        line.innerHTML = `
            <span class="text-blue-400 flex-shrink-0">➜</span>
            <span>${message}</span>
        `;
        logContent.appendChild(line);

        requestAnimationFrame(() => {
            // Console内部滚动
            logContent.scrollTo({ top: logContent.scrollHeight, behavior: 'smooth' });
            // 智能滚动：用户在底部就跟随，不在底部就显示新内容提示
            if (window.ChatMessages?.autoScrollIfNeeded) {
                window.ChatMessages.autoScrollIfNeeded();
            }
        });
    }
};

// ========== 暴露到全局 ==========
if (typeof window !== 'undefined') {
    window.ChatProgress = ChatProgress;
}
