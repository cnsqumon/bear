# Implementation Plan: 腾讯云 OCR 替换为 PaddleOCR

**Branch**: `004-paddleocr-migration` | **Date**: 2026-02-10 | **Spec**: [spec.md](./spec.md)
**Input**: Feature specification from `/specs/004-paddleocr-migration/spec.md`

## Summary

将发票 OCR 引擎从腾讯云 VatInvoiceOCR API 替换为本地 PaddleOCR（PP-Structure）。核心变更：

1. **OCR 引擎替换**：用 PaddleOCR Python 脚本（通过 PyInstaller 打包为独立可执行文件）替代 `tencentcloud-sdk-nodejs-ocr`，Electron 主进程通过 `child_process` 调用
2. **自动触发**：文件导入时自动执行 OCR，移除手动 OCR 按钮和自动 OCR 开关
3. **UI 简化**：设置页面移除所有 OCR 相关配置项（provider、secretId、secretKey、autoOcr）
4. **依赖清理**：移除腾讯云 SDK 依赖

## Technical Context

**Language/Version**: JavaScript (ES2020+) for Electron/Next.js; Python 3.9+ for PaddleOCR bridge script  
**Primary Dependencies**: Electron 28+, Next.js 14+, Ant Design 5+, TailwindCSS 3+, PaddleOCR (Python), PyInstaller  
**Storage**: User config via `app.getPath('userData')/user.config.json` (fs-extra)  
**Testing**: Manual verification on macOS and Windows  
**Target Platform**: macOS (dmg), Windows (nsis) — desktop Electron app  
**Project Type**: Electron + Next.js hybrid desktop application  
**Performance Goals**: 单张发票 OCR ≤ 10 秒；识别准确率 ≥ 85%  
**Constraints**: 完全离线可用；用户无需安装 Python；跨平台 (Win + Mac)  
**Scale/Scope**: 单用户桌面应用，单次批量处理 50+ 张发票

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Status | Notes |
|-----------|--------|-------|
| I. Electron + Next.js Architecture | ✅ PASS | OCR 调用在 Electron 主进程 (`main/main.js`) 通过 IPC；前端通过 preload bridge 调用 |
| II. API-Route-Only Backend | ⚠️ JUSTIFIED | OCR 调用通过 IPC handler 而非 API route（现有模式，非本次引入）。`child_process` 调用在主进程中执行，符合现有架构 |
| III. Minimal & Lightweight UI | ✅ PASS | 移除 OCR 按钮和配置项，UI 更简洁 |
| IV. Clear Separation of Concerns | ✅ PASS | `utils/ocrHandler.js` 替换内部实现；Python bridge 脚本独立于 JS 代码 |
| V. Cross-Platform Packaging | ✅ PASS | PyInstaller 需为 macOS 和 Windows 分别打包可执行文件；electron-builder 配置需包含这些文件 |
| VI. Security by Default | ✅ PASS | 移除 API 密钥存储需求；`child_process` 调用内嵌可执行文件，不执行用户输入 |
| VII. Simplicity & YAGNI | ✅ PASS | 完全移除腾讯云，不保留双引擎；PyInstaller 是最简单的 Python 分发方案 |

**新依赖合理性**：
- **PaddleOCR (Python)** — 替代腾讯云 SDK，是核心功能需求，非额外框架
- **PyInstaller** — 构建工具，用于打包 Python 脚本为独立可执行文件，仅在构建时使用

## Project Structure

### Documentation (this feature)

```text
specs/004-paddleocr-migration/
├── plan.md              # This file
├── research.md          # Phase 0 output
├── data-model.md        # Phase 1 output
├── quickstart.md        # Phase 1 output
├── contracts/           # Phase 1 output (IPC contracts)
└── tasks.md             # Phase 2 output (/speckit.tasks)
```

### Source Code (repository root)

```text
bear/
├── main/
│   ├── main.js              # [MODIFY] 替换 OCR IPC handler，移除 config 检查
│   └── preload.js           # [MODIFY] 简化 IPC bridge，移除 OCR config 相关方法
├── src/
│   ├── app/
│   │   └── page.js          # [MODIFY] 移除 OcrButton，文件导入后自动触发 OCR
│   ├── components/
│   │   ├── OcrButton.jsx    # [DELETE] 不再需要独立 OCR 按钮组件
│   │   └── SettingsPage.jsx # [MODIFY] 移除 OCR 配置项和自动 OCR 开关
│   └── lib/
│       └── utils.js         # [NO CHANGE]
├── utils/
│   ├── ocrHandler.js        # [REWRITE] 替换为调用内嵌 PaddleOCR 可执行文件
│   └── configHandler.js     # [MODIFY] 移除 OCR 相关配置字段
├── scripts/
│   └── ocr_bridge.py        # [NEW] PaddleOCR Python bridge 脚本
├── package.json             # [MODIFY] 移除 tencentcloud-sdk-nodejs-ocr 依赖
└── pyinstaller/             # [NEW] PyInstaller 打包配置（构建时使用）
    └── ocr_bridge.spec      # PyInstaller spec 文件
```

**Structure Decision**: 遵循现有 Electron + Next.js 分层架构。新增 `scripts/ocr_bridge.py` 作为 Python bridge 脚本，`pyinstaller/` 目录存放构建配置。核心变更集中在 `utils/ocrHandler.js`（引擎替换）和 UI 层（移除 OCR 相关控件）。

## Complexity Tracking

| Violation | Why Needed | Simpler Alternative Rejected Because |
|-----------|------------|-------------------------------------|
| Python 依赖 (PaddleOCR) | PaddleOCR 仅有 Python SDK，无原生 JS 实现 | Tesseract.js 无发票结构化识别能力 |
| PyInstaller 构建步骤 | 用户不应自行安装 Python 环境 | 要求用户装 Python 违背"开箱即用"原则 |

## Post-Design Constitution Re-check

*Re-evaluated after Phase 1 design artifacts completed.*

| Principle | Status | Notes |
|-----------|--------|-------|
| I. Electron + Next.js Architecture | ✅ PASS | OCR 保持在主进程 IPC handler 中，Python bridge 为外部进程 |
| II. API-Route-Only Backend | ⚠️ JUSTIFIED | OCR via IPC 是既有模式，非本次引入 |
| III. Minimal & Lightweight UI | ✅ PASS | 移除 OcrButton + 设置项，UI 更简洁 |
| IV. Clear Separation of Concerns | ✅ PASS | ocrHandler 封装 bridge 调用；ocr_bridge.py 独立隔离 |
| V. Cross-Platform Packaging | ✅ PASS | PyInstaller 按平台打包 + extraResources 分发 |
| VI. Security by Default | ✅ PASS | 无 API 密钥；execFile 仅调用内嵌二进制 |
| VII. Simplicity & YAGNI | ✅ PASS | 单次调用模式，无 HTTP 服务，无双引擎 |

**Result**: All gates pass. No new violations introduced by Phase 1 design.
