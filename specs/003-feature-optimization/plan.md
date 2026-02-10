# Implementation Plan: 功能优化（重置、导出命名、批量编辑、图标替换）

**Branch**: `003-feature-optimization` | **Date**: 2026-02-10 | **Spec**: [spec.md](./spec.md)
**Input**: Feature specification from `/specs/003-feature-optimization/spec.md`

## Summary

对报销助手进行 5 项功能优化：(1) 增加重置按钮一键清空发票表格；(2) 设置页面新增姓名配置和报销类型勾选，导出时选择报销类型并按新规则命名 ZIP 文件；(3) 发票文件智能命名——金额一致时省略括号；(4) 表格支持多选和批量修改开票内容；(5) 替换应用图标为自定义 bear 图标。所有改动在现有 Electron + Next.js 架构内完成，涉及前端组件修改、配置持久化扩展、ZIP 导出逻辑调整和 electron-builder 图标配置。

## Technical Context

**Language/Version**: JavaScript (ES2020+)  
**Primary Dependencies**: Electron 28+, Next.js 14+ (App Router), Ant Design 5+, TailwindCSS 3+, archiver 7+, fs-extra 11+  
**Storage**: 本地文件系统 — `app.getPath('userData')/user.config.json` 存储用户配置  
**Testing**: 手动验证（Windows + macOS）  
**Target Platform**: Windows (NSIS) + macOS (DMG) 桌面应用  
**Project Type**: Electron + Next.js 混合桌面应用  
**Performance Goals**: 重置/批量修改操作 < 1 秒响应  
**Constraints**: 内存 < 200MB，启动 < 3 秒，离线可用  
**Scale/Scope**: 单用户本地应用，单页面 + 设置页面

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | Status | Notes |
|-----------|--------|-------|
| I. Electron + Next.js Architecture | ✅ PASS | 所有改动在 main/、src/、utils/ 层内完成，遵循 IPC + preload 桥接模式 |
| II. API-Route-Only Backend | ✅ PASS | 配置读写通过 IPC handler（等同 API route），ZIP 导出逻辑在 utils/ 层 |
| III. Minimal & Lightweight UI | ✅ PASS | 使用 Ant Design 组件（Modal、Checkbox、Popconfirm），无额外视觉效果 |
| IV. Clear Separation of Concerns | ✅ PASS | 配置扩展在 utils/configHandler.js，ZIP 逻辑在 utils/zipHandler.js，UI 在 src/components/ |
| V. Cross-Platform Packaging | ✅ PASS | 图标配置使用 electron-builder 标准 icon 字段，路径使用 path.join() |
| VI. Security by Default | ✅ PASS | nodeIntegration=false, contextIsolation=true 不变；配置存储在 userData 目录 |
| VII. Simplicity & YAGNI | ✅ PASS | 无新依赖引入，无新抽象层，所有改动为现有模块的扩展 |

**Gate Result**: ✅ ALL PASS — 无违规，可进入 Phase 0

## Project Structure

### Documentation (this feature)

```text
specs/003-feature-optimization/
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
│   ├── main.js              # [修改] 新增 IPC: load-user-config（扩展现有 ocr-config-load）
│   └── preload.js           # [修改] 新增 electronAPI 方法
├── src/
│   ├── app/
│   │   └── page.js          # [修改] 新增重置按钮、批量修改按钮、多选状态管理
│   ├── components/
│   │   ├── InvoiceTable.jsx  # [修改] 新增行选择（复选框）
│   │   ├── AllocationPanel.jsx # [修改] 导出流程：加载姓名配置、弹出报销类型选择
│   │   ├── SettingsPage.jsx  # [修改] 新增姓名输入框、报销类型勾选区域
│   │   ├── OcrButton.jsx     # [不变]
│   │   └── SummaryBar.jsx    # [不变]
│   └── lib/
│       └── utils.js          # [可能修改] 金额比较工具函数
├── utils/
│   ├── configHandler.js      # [修改] DEFAULT_CONFIG 扩展 name + reimbursementTypes 字段
│   ├── zipHandler.js         # [修改] 智能命名逻辑（条件省略括号）、新 ZIP 文件名格式
│   ├── allocationHandler.js  # [不变]
│   ├── fileHandler.js        # [不变]
│   ├── ocrHandler.js         # [不变]
│   └── sanitizeHandler.js    # [不变]
├── asserts/
│   └── icons/                # [已有] bear-icon.icns, bear-icon.ico, bear-icon.svg, png/
└── package.json              # [修改] electron-builder icon 配置
```

**Structure Decision**: 沿用现有 Electron + Next.js 单项目结构。所有改动为现有文件的扩展修改，不新增目录层级。图标文件已在 `asserts/icons/` 目录就绪。

## Complexity Tracking

> 无违规，无需填写。
