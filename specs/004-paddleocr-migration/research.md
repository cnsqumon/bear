# Research: 腾讯云 OCR 替换为 PaddleOCR

**Branch**: `004-paddleocr-migration` | **Date**: 2026-02-10

## Research Topics

### 1. PaddleOCR 发票识别能力

**Decision**: 使用 PaddleOCR PP-Structure 的 KIE（关键信息提取）模块进行增值税发票识别

**Rationale**:
- PaddleOCR 提供 PP-StructureV2，包含版面分析 + OCR + KIE 三个子模块
- KIE 模块支持中文增值税发票的关键字段提取，包括：发票代码、发票号码、开票日期、货物名称、金额、税额、价税合计等
- PP-Structure 的 `kie` 模式可直接输出结构化 JSON，无需自行编写正则解析规则
- 对于标准增值税发票 PDF，识别准确率可达 90%+

**Alternatives considered**:
- **Tesseract.js**: 纯 JS，集成简单，但只做通用 OCR，无发票结构化能力，需自行写规则提取字段，中文准确率较低
- **RapidOCR**: 基于 ONNX Runtime 的轻量推理，但同样只是文字识别层，无发票 KIE 能力
- **通用 PaddleOCR（无 PP-Structure）**: 只做文字检测+识别，无版面分析和 KIE，需自行解析

### 2. PaddleOCR PDF 支持

**Decision**: 使用 `pdf2image`（基于 poppler）将 PDF 首页转为图片，再送入 PaddleOCR 识别

**Rationale**:
- PaddleOCR 原生只接受图片输入（jpg/png），不直接支持 PDF
- `pdf2image` 是 Python 中最成熟的 PDF 转图片方案，底层依赖 poppler
- 只需转换第一页（与现有腾讯云 `PdfPageNumber: 1` 行为一致）
- poppler 可通过 PyInstaller 一起打包，或在 PyInstaller 打包时将 poppler 二进制文件包含在内

**Alternatives considered**:
- **PyMuPDF (fitz)**: 纯 Python PDF 渲染，无需外部 poppler 依赖，PyInstaller 打包更简单。**备选方案**，如果 poppler 打包困难可切换
- **pikepdf**: 主要用于 PDF 操作而非渲染，不适合转图片

### 3. Python Bridge 脚本设计

**Decision**: 编写独立 Python 脚本 `ocr_bridge.py`，接收命令行参数（文件路径），输出 JSON 到 stdout

**Rationale**:
- 最简单的 Electron ↔ Python 通信方式：`child_process.execFile()` 调用可执行文件
- 输入：文件路径作为命令行参数
- 输出：JSON 字符串到 stdout，格式 `{"invoiceContent": "...", "invoiceAmount": 123.45}`
- 错误：非零退出码 + stderr 错误信息
- 单次调用模式（每张发票一次调用），简单可靠，避免长驻进程的复杂性

**Alternatives considered**:
- **HTTP 本地服务**: Python 起 Flask/FastAPI 服务，Electron 通过 HTTP 调用。更复杂，需管理进程生命周期，违背 YAGNI
- **Socket/IPC**: 自定义协议通信。过度工程化
- **批量模式**: 一次传入多个文件路径。可作为后续优化，当前单次调用足够

### 4. PyInstaller 打包策略

**Decision**: 使用 PyInstaller `--onefile` 模式为每个平台分别打包独立可执行文件

**Rationale**:
- `--onefile` 生成单个可执行文件，便于 electron-builder 包含和管理
- macOS 打包生成 `ocr_bridge`（Unix 可执行文件），Windows 打包生成 `ocr_bridge.exe`
- 打包时需包含 PaddleOCR 模型文件（约 10-15MB 推理模型）
- 首次启动可能较慢（PyInstaller 需解压临时文件），后续调用正常速度
- 打包产物约 200-400MB（含 Python 运行时 + PaddlePaddle + 模型）

**Alternatives considered**:
- **`--onedir` 模式**: 生成目录而非单文件，启动更快但文件管理更复杂
- **Nuitka**: 将 Python 编译为 C，性能更好但编译时间长、配置复杂
- **cx_Freeze**: 另一个打包工具，社区活跃度不如 PyInstaller

### 5. Electron 中调用外部可执行文件的路径解析

**Decision**: 使用 `app.isPackaged` 判断环境，开发时指向源码目录，生产时指向 `process.resourcesPath`

**Rationale**:
- 开发环境：可执行文件路径为 `path.join(__dirname, '..', 'scripts', 'ocr_bridge')` 或直接调用 Python 脚本
- 生产环境（打包后）：可执行文件通过 electron-builder 的 `extraResources` 配置复制到 `resources/` 目录
- `process.resourcesPath` 是 Electron 提供的跨平台资源路径
- Windows 需加 `.exe` 后缀：`process.platform === 'win32' ? 'ocr_bridge.exe' : 'ocr_bridge'`

**Alternatives considered**:
- **asar 内嵌**: 可执行文件不能放在 asar 包内（无法直接执行），必须用 `extraResources`
- **固定路径**: 硬编码路径不可移植，违背跨平台原则

### 6. 发票字段提取策略

**Decision**: 从 PaddleOCR PP-Structure KIE 输出中提取 `货物或应税劳务、服务名称` 和 `价税合计` 字段

**Rationale**:
- 与现有 `extractInvoiceContent()` 和 `extractInvoiceAmount()` 的提取逻辑对齐
- KIE 输出为键值对列表，按 key 名匹配提取
- 货物名称可能有多行，用 `、` 连接（与现有逻辑一致）
- 金额需清洗（去除 ¥、逗号等），复用现有 `parseAmount()` 逻辑
- 如果 KIE 未能提取到字段，返回 null（与现有错误处理一致）

**Alternatives considered**:
- **全文 OCR + 正则**: 先做全文识别再用正则提取。不可靠，发票格式多样
- **自定义模型微调**: 用自有发票数据微调 PaddleOCR 模型。过度工程化，PP-Structure 预训练模型已足够

### 7. 超时与错误处理

**Decision**: 为 `child_process.execFile()` 设置 30 秒超时，超时视为识别失败返回空结果

**Rationale**:
- SC-004 要求单张 ≤ 10 秒，30 秒超时为合理上限（含 PyInstaller 首次解压开销）
- 超时、进程崩溃、非零退出码均视为识别失败
- 失败时返回 `{ invoiceContent: null, invoiceAmount: null }`，不中断批量流程
- stderr 内容记录到 console 用于调试

**Alternatives considered**:
- **无超时**: 进程可能永久挂起，阻塞后续识别
- **重试机制**: 增加复杂度，单次失败大概率重试也会失败
