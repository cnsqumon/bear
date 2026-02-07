# Implementation Plan: 发票批量重命名桌面程序

**Branch**: `001-invoice-batch-rename` | **Date**: 2026-02-07 | **Spec**: [spec.md](./spec.md)
**Input**: Feature specification from `/specs/001-invoice-batch-rename/spec.md`

## Summary

开发一个基于 Electron + Next.js 的跨平台轻量桌面程序，用于发票批量重命名。用户批量选择 PDF 发票文件，手动填写开票内容和发票金额，系统通过动态规划（0-1 背包变体）算法自动分配实报金额，最终将符合条件的发票重命名后打包为 ZIP 文件导出。

## Technical Context

**Language/Version**: JavaScript (ES2020+)
**Primary Dependencies**: Electron (latest stable), Next.js 14+, Ant Design 5+, TailwindCSS 3+, archiver (ZIP 生成), fs-extra
**Storage**: N/A (纯文件操作，无持久化存储)
**Testing**: Jest + React Testing Library (单元测试), Playwright (E2E 可选)
**Target Platform**: Windows + macOS 桌面端
**Project Type**: Electron + Next.js 混合架构 (按 Constitution 要求)
**Performance Goals**: 分配算法 <1s (100 张发票), ZIP 打包 <5s
**Constraints**: 启动 <3s, 内存 <200MB, 离线运行
**Scale/Scope**: 单用户本地应用, 单页面, 预计处理 1-200 张发票

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Status | Notes |
|-----------|--------|-------|
| I. Electron + Next.js Architecture | ✅ PASS | main/ + src/ 结构，preload.js 桥接 |
| II. API-Route-Only Backend | ✅ PASS | 文件操作和 ZIP 打包通过 API routes 暴露 |
| III. Minimal & Lightweight UI | ✅ PASS | 单页面，Ant Design Table + 少量输入控件 |
| IV. Clear Separation of Concerns | ✅ PASS | main/ / src/app/ / src/components/ / utils/ 分层 |
| V. Cross-Platform Packaging | ✅ PASS | electron-builder, path.join() |
| VI. Security by Default | ✅ PASS | nodeIntegration=false, contextIsolation=true, preload 桥接 |
| VII. Simplicity & YAGNI | ✅ PASS | 无额外框架，archiver 是唯一新增依赖（用于 ZIP） |

**Gate Result**: ✅ ALL PASS — 可进入 Phase 0

## Project Structure

### Documentation (this feature)

```text
specs/001-invoice-batch-rename/
├── plan.md              # This file
├── research.md          # Phase 0 output
├── data-model.md        # Phase 1 output
├── quickstart.md        # Phase 1 output
├── contracts/           # Phase 1 output
└── tasks.md             # Phase 2 output (/speckit.tasks)
```

### Source Code (repository root)

```text
bear/
├── main/
│   ├── main.js              # Electron 主进程：窗口创建、IPC 注册、文件对话框
│   └── preload.js           # contextBridge 暴露 IPC 方法给渲染进程
├── src/
│   ├── app/
│   │   ├── api/
│   │   │   ├── open-file/route.js      # POST: 用系统默认程序打开文件
│   │   │   ├── allocate/route.js       # POST: 动态规划分配实报金额
│   │   │   └── export-zip/route.js     # POST: 打包 ZIP 并保存到输出目录
│   │   ├── page.js          # 主页面（发票表格 + 控制区）
│   │   ├── globals.css
│   │   └── layout.js
│   ├── components/
│   │   ├── InvoiceTable.jsx       # 发票表格组件（Ant Design Table，可编辑列）
│   │   ├── AllocationPanel.jsx    # 目标金额输入 + 计算/确认按钮
│   │   └── SummaryBar.jsx         # 合计金额显示栏
│   └── lib/
│       └── utils.js               # 前端工具函数（金额格式化、验证等）
├── utils/
│   ├── fileHandler.js             # 文件选择、路径验证
│   ├── allocationHandler.js       # 动态规划分配算法（0-1 背包变体）
│   ├── zipHandler.js              # ZIP 打包（archiver）、文件名冲突处理
│   └── sanitizeHandler.js         # 文件名特殊字符清理
├── package.json
├── next.config.js
├── tailwind.config.js
├── postcss.config.js
└── README.md
```

**Structure Decision**: 采用 Constitution 定义的 Electron + Next.js 混合架构。新增 `utils/allocationHandler.js`（分配算法）、`utils/zipHandler.js`（ZIP 打包）、`utils/sanitizeHandler.js`（文件名清理）。新增 `archiver` 依赖用于 ZIP 生成。

## Complexity Tracking

> No constitution violations. No entries needed.
