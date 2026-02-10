# Feature Specification: 腾讯云 OCR 替换为 PaddleOCR

**Feature Branch**: `004-paddleocr-migration`  
**Created**: 2026-02-10  
**Status**: Clarified  
**Input**: User description: "腾讯云OCR替换为PaddleOCR"

## Background

当前系统使用腾讯云增值税发票识别（VatInvoiceOCR）API 进行发票 OCR 识别，需要用户配置 SecretId / SecretKey，且受限于云服务的调用次数和网络依赖。本特性将 OCR 引擎从腾讯云替换为开源的 PaddleOCR（PP-Structure），实现完全本地化、免费、离线可用的发票识别能力。

### Assumptions

- PaddleOCR 的 PP-Structure 模块具备中文增值税发票的版面分析和关键信息提取能力，可提取发票内容（货物/服务名称）和价税合计金额
- PaddleOCR 通过 PyInstaller 打包为独立可执行文件，随 Electron 应用一起分发，用户无需自行安装 Python
- Electron 主进程通过 child_process 调用内嵌的 PaddleOCR 可执行文件并获取 JSON 结果
- 迁移后将完全移除腾讯云 OCR 依赖，不保留双引擎切换能力（简化维护）

## User Scenarios & Testing *(mandatory)*

### User Story 1 - 文件导入时自动 OCR 识别（Priority: P1）

用户选择一批 PDF 发票文件导入后，系统自动使用本地 PaddleOCR 引擎逐张识别发票，提取发票内容（货物/服务名称）和价税合计金额，填入发票列表中。整个过程无需手动触发、无需网络连接、无需配置任何 API 密钥。主页不再显示独立的"OCR 识别"按钮。

**Why this priority**: 这是核心功能的直接替换，是整个迁移的基础。自动触发比手动触发更简化用户操作流程。

**Independent Test**: 选择若干张标准增值税发票 PDF 导入，验证发票内容和金额是否在导入完成后自动提取填入。

**Acceptance Scenarios**:

1. **Given** 用户选择若干张 PDF 发票文件，**When** 文件导入完成，**Then** 系统自动使用本地 PaddleOCR 逐张识别，正确提取发票内容和价税合计金额并填入列表
2. **Given** 用户处于离线（无网络）环境，**When** 文件导入完成，**Then** OCR 识别仍然自动执行且正常工作
3. **Given** 某张发票图像质量较差或格式异常，**When** PaddleOCR 无法识别，**Then** 系统将该张标记为识别失败，不影响其他发票的识别流程
4. **Given** 用户追加导入新的发票文件，**When** 新文件导入完成，**Then** 系统仅对新导入的（尚未识别的）发票执行 OCR，不重复识别已有结果的发票

---

### User Story 2 - 简化设置页面与主页（Priority: P2）

设置页面移除所有 OCR 相关配置项：OCR 服务商选择、SecretId、SecretKey、以及自动 OCR 开关。仅保留通用设置（姓名、报销类型）。主页移除独立的"OCR 识别"按钮，因为 OCR 已在文件导入时自动触发。

**Why this priority**: 移除不再需要的 UI 元素可以降低用户使用门槛，简化界面，但不影响核心识别功能。

**Independent Test**: 打开设置页面确认无任何 OCR 配置项；打开主页确认无 OCR 按钮；导入文件后确认 OCR 自动执行。

**Acceptance Scenarios**:

1. **Given** 用户打开设置页面，**When** 页面加载完成，**Then** 不显示 OCR 服务商选择、SecretId、SecretKey、自动 OCR 开关等字段
2. **Given** 用户打开主页，**When** 页面加载完成，**Then** 不显示独立的"OCR 识别"按钮
3. **Given** 用户之前已配置过腾讯云密钥，**When** 升级到新版本，**Then** 旧的密钥配置被忽略，不影响新功能使用

---

### User Story 3 - 内嵌 PaddleOCR 可执行文件（Priority: P3）

PaddleOCR Python 脚本通过 PyInstaller 打包为独立可执行文件，随 Electron 应用一起分发。用户安装应用后即可直接使用 OCR 功能，无需自行安装 Python 或任何额外依赖。如果内嵌的可执行文件损坏或缺失，系统给出明确的错误提示。

**Why this priority**: 打包分发是良好用户体验的保障，确保开箱即用，但不影响核心识别逻辑的开发。

**Independent Test**: 在全新机器（无 Python 环境）上安装应用，导入发票文件，验证 OCR 自动识别正常工作。

**Acceptance Scenarios**:

1. **Given** 用户在全新机器上安装了应用，**When** 用户导入发票文件，**Then** OCR 自动识别正常执行，无需额外安装步骤
2. **Given** 内嵌的 PaddleOCR 可执行文件损坏或缺失，**When** 用户导入发票文件触发 OCR，**Then** 系统显示明确的错误提示信息

---

### Edge Cases

- 发票 PDF 为扫描件且图像模糊时，PaddleOCR 识别准确率可能下降，系统应优雅处理并返回空结果而非崩溃
- 发票 PDF 包含多页时，系统应只识别第一页（与当前腾讯云行为一致）
- 发票为非增值税发票类型（如火车票、出租车票）时，系统应返回空结果而非报错
- PaddleOCR Python 进程异常退出或超时时，系统应捕获错误并给出友好提示
- 大批量发票（50+ 张）识别时，系统应保持进度反馈的流畅性，不阻塞 UI

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: 系统 MUST 使用本地 PaddleOCR 引擎替代腾讯云 VatInvoiceOCR API 进行发票识别
- **FR-002**: 系统 MUST 从发票中提取货物/服务名称（invoiceContent）和价税合计金额（invoiceAmount），输出格式与现有接口一致
- **FR-003**: 系统 MUST 通过 Electron 主进程调用内嵌的 PaddleOCR 可执行文件执行推理，并以 JSON 格式返回结构化结果
- **FR-004**: 系统 MUST 在 OCR 识别失败时返回空结果（invoiceContent: null, invoiceAmount: null），不中断批量识别流程
- **FR-005**: 系统 MUST 移除设置页面中的 OCR 服务商选择、SecretId、SecretKey 配置项以及自动 OCR 开关
- **FR-006**: 系统 MUST 移除对 `tencentcloud-sdk-nodejs-ocr` 包的依赖
- **FR-007**: 系统 MUST 在内嵌的 PaddleOCR 可执行文件不可用时，向用户显示明确的错误提示信息
- **FR-013**: 系统 MUST 将 PaddleOCR Python 脚本通过 PyInstaller 打包为独立可执行文件，随 Electron 应用分发，用户无需自行安装 Python
- **FR-008**: 系统 MUST 支持 PDF 格式发票文件的识别（与现有能力一致）
- **FR-009**: 系统 MUST 保持 OCR 识别进度展示（第 N/M 张），在文件导入时自动显示
- **FR-010**: 系统 MUST 在 macOS 和 Windows 上均可正常运行 PaddleOCR
- **FR-011**: 系统 MUST 移除主页的独立"OCR 识别"按钮，OCR 在文件导入时自动触发
- **FR-012**: 系统 MUST 在追加导入文件时，仅对新导入的（尚未识别的）发票执行 OCR，不重复识别已有结果的发票

### Key Entities

- **OCR Engine**: 本地 PaddleOCR 推理引擎，负责接收发票图像/PDF 并返回结构化识别结果
- **OCR Result**: 识别结果数据，包含 invoiceContent（发票内容/货物服务名称）和 invoiceAmount（价税合计金额），与现有数据模型一致
- **OCR Bridge Executable**: 由 PyInstaller 打包的独立可执行文件，内嵌 Python 运行时 + PaddleOCR，接收文件路径参数，输出 JSON 结果

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 用户无需配置任何 API 密钥即可使用 OCR 识别功能
- **SC-002**: 在离线环境下，OCR 识别功能正常可用
- **SC-003**: 对标准增值税发票 PDF 的发票内容和金额识别准确率不低于 85%
- **SC-004**: 单张发票识别耗时不超过 10 秒（普通配置机器）
- **SC-005**: 移除腾讯云 OCR 依赖后，应用打包体积中不再包含 `tencentcloud-sdk-nodejs-ocr`
- **SC-006**: 设置页面不再展示任何云服务凭证配置项和自动 OCR 开关
- **SC-008**: 主页不再显示独立的 OCR 识别按钮
- **SC-009**: 文件导入后 OCR 自动触发，用户无需任何手动操作即可获得识别结果
- **SC-007**: macOS 和 Windows 平台均可正常完成发票 OCR 识别

## Clarifications

### Session 2026-02-10

- Q: 是否完全移除腾讯云 OCR？ → A: 是，完全移除，不保留双引擎切换
- Q: 设置页面的自动 OCR 开关是否保留？ → A: 移除。OCR 在文件导入时始终自动触发，无需开关控制
- Q: 主页的 OCR 识别按钮是否保留？ → A: 移除。文件导入时直接自动调用 OCR，无需手动触发
- Q: OCR 触发时机？ → A: 文件导入时自动触发，不再需要用户手动点击
- Q: PaddleOCR 分发方式？ → A: 用 PyInstaller 打包为独立可执行文件，内嵌在 Electron 应用中分发，用户无需安装 Python
