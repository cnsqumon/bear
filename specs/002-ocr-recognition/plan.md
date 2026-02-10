# Implementation Plan: OCR 发票识别

**Branch**: `002-ocr-recognition` | **Date**: 2026-02-09 | **Spec**: [spec.md](./spec.md)
**Input**: Feature specification from `/specs/002-ocr-recognition/spec.md`

## Summary

为发票批量重命名桌面应用增加 OCR 识别功能。通过腾讯云 VatInvoiceOCR 接口识别 PDF 发票文件，自动提取开票内容和发票金额并回填到表格中。新增设置页面供用户配置 OCR 密钥和自动识别开关。OCR 识别过程中显示全屏 loading 浮层阻止用户操作。技术方案采用 `tencentcloud-sdk-nodejs-ocr` SDK，通过 Electron IPC 通道调用（因 Next.js 静态导出模式下 API routes 不可用）。

## Technical Context

**Language/Version**: JavaScript (ES2020+)
**Primary Dependencies**: Electron 28+, Next.js 14+ (App Router, static export), Ant Design 5+, TailwindCSS 3+, tencentcloud-sdk-nodejs-ocr
**Storage**: Local JSON file (`app.getPath('userData')/user.config.json`) for OCR configuration persistence
**Testing**: Manual verification on Windows and macOS
**Target Platform**: Windows (x64) + macOS desktop via Electron
**Project Type**: Desktop (Electron + Next.js hybrid)
**Performance Goals**: 单张发票 OCR ≤10s, loading 浮层关闭 ≤1s, 自动触发延迟 ≤1s
**Constraints**: Sequential OCR processing (腾讯云限频 10次/秒), 全屏 loading 浮层阻止交互, 密钥不入版本控制
**Scale/Scope**: 单用户桌面应用, 单次处理 50+ 张发票

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Status | Notes |
|-----------|--------|-------|
| I. Electron + Next.js Architecture | ✅ PASS | OCR 逻辑通过 IPC 在 main process 执行，UI 在 renderer (Next.js) |
| II. API-Route-Only Backend | ⚠️ N/A | 静态导出模式下 API routes 不可用，使用 IPC 替代（与现有代码一致） |
| III. Minimal & Lightweight UI | ✅ PASS | 使用 Ant Design 组件，loading 浮层简洁清晰 |
| IV. Clear Separation of Concerns | ✅ PASS | `utils/ocrHandler.js` + `utils/configHandler.js` 服务端逻辑，`src/components/` UI 组件 |
| V. Cross-Platform Packaging | ✅ PASS | 使用 `path.join()` 处理路径，config 文件路径兼容双平台 |
| VI. Security by Default | ✅ PASS | 密钥存储在用户本地数据目录 `app.getPath('userData')/user.config.json`，不在项目源码中，通过 preload.js 暴露 API |
| VII. Simplicity & YAGNI | ✅ PASS | 仅新增 1 个依赖 (tencentcloud-sdk-nodejs-ocr)，无多余抽象 |

**Re-check after Phase 1**: All gates still pass. IPC approach is consistent with existing codebase and required by static export constraint.

## Project Structure

### Documentation (this feature)

```text
specs/002-ocr-recognition/
├── plan.md              # This file
├── research.md          # Phase 0: SDK research, API response mapping, config persistence
├── data-model.md        # Phase 1: OCR Configuration, Invoice Record, OCR Result entities
├── quickstart.md        # Phase 1: Setup and development guide
├── contracts/
│   └── ipc-contracts.md # Phase 1: IPC channel contracts (ocr-recognize, ocr-config-load, ocr-config-save)
├── checklists/
│   └── requirements.md  # Spec quality checklist
└── tasks.md             # Phase 2 output (/speckit.tasks command)
```

### Source Code (repository root)

```text
bear/
├── main/
│   ├── main.js              # [MODIFY] 新增 3 个 IPC handler
│   └── preload.js           # [MODIFY] 新增 3 个 electronAPI 方法
├── src/
│   ├── app/
│   │   ├── page.js          # [MODIFY] 新增 OCR 按钮、loading 浮层、页面导航、自动 OCR
│   │   ├── globals.css
│   │   └── layout.js
│   ├── components/
│   │   ├── InvoiceTable.jsx
│   │   ├── AllocationPanel.jsx
│   │   ├── SummaryBar.jsx
│   │   ├── OcrButton.jsx    # [NEW] OCR 识别按钮 + loading 浮层组件
│   │   └── SettingsPage.jsx # [NEW] 设置页面组件
│   └── lib/
│       └── utils.js
├── utils/
│   ├── ocrHandler.js        # [NEW] 腾讯云 OCR SDK 调用和结果解析
│   ├── configHandler.js     # [NEW] OCR 配置读写（存储于 app.getPath('userData')/user.config.json）
│   ├── fileHandler.js
│   ├── allocationHandler.js
│   ├── sanitizeHandler.js
│   └── zipHandler.js
├── package.json             # [MODIFY] 新增 tencentcloud-sdk-nodejs-ocr 依赖
└── next.config.js
```

**Structure Decision**: 沿用现有 Electron + Next.js 混合架构。新增文件遵循 constitution 定义的分层：`utils/` 放服务端逻辑，`src/components/` 放 UI 组件，`main/` 放 IPC 注册。使用 React 状态切换页面（主页面 ↔ 设置页面），不引入 Next.js 路由，以保持发票列表内存状态。

## Complexity Tracking

> No constitution violations. No complexity justification needed.
