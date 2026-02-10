# Research: 功能优化（重置、导出命名、批量编辑、图标替换）

**Branch**: `003-feature-optimization` | **Date**: 2026-02-10

## R1: Ant Design Table 行选择（复选框）

**Decision**: 使用 Ant Design Table 内置的 `rowSelection` 属性实现多行选择

**Rationale**: Ant Design Table 原生支持 `rowSelection` 配置，提供 checkbox 类型的行选择功能，无需引入额外依赖。通过 `selectedRowKeys` 和 `onChange` 回调即可管理选中状态。

**Alternatives considered**:
- 自定义 checkbox 列：增加代码复杂度，且需手动管理全选/反选逻辑
- 第三方表格库：违反 YAGNI 原则和技术栈约束

## R2: Ant Design Modal 用于报销类型选择和批量修改

**Decision**: 使用 Ant Design `Modal` + `Radio.Group` 实现报销类型选择对话框；使用 `Modal` + `Input` 实现批量修改开票内容对话框

**Rationale**: Modal 是 Ant Design 标准对话框组件，支持确认/取消操作。Radio.Group 适合单选场景（报销类型选择）。两者均为现有依赖，无需新增包。

**Alternatives considered**:
- Popover/Dropdown：不适合需要确认操作的场景
- 原生 dialog：不符合 Ant Design UI 一致性

## R3: electron-builder 图标配置

**Decision**: 在 `package.json` 的 `build` 字段中配置 `icon` 路径，分别为 `win.icon` 和 `mac.icon` 指定 `.ico` 和 `.icns` 文件

**Rationale**: electron-builder 支持在 `build` 配置中通过 `win.icon` 和 `mac.icon` 分别指定平台图标。也可使用顶层 `icon` 字段指向一个目录或 PNG 文件，electron-builder 会自动查找对应格式。项目已有 `asserts/icons/bear-icon.icns` 和 `asserts/icons/bear-icon.ico`，直接引用即可。

**Alternatives considered**:
- 仅使用顶层 `icon` 字段指向 PNG：需要 electron-builder 自动转换，可能在 CI 环境缺少依赖
- 手动复制图标到 build 目录：增加构建步骤复杂度

## R4: Electron BrowserWindow 窗口图标

**Decision**: 在 `BrowserWindow` 构造函数中添加 `icon` 参数，指向 `asserts/icons/bear-icon.ico`（Windows）或 `bear-icon.icns`（macOS）

**Rationale**: Electron 的 `BrowserWindow` 支持 `icon` 选项设置窗口图标。macOS 上窗口图标通常由 app bundle 的 Info.plist 控制（electron-builder 自动处理），但 Windows 上需要显式设置。使用 `path.join(__dirname, '..', 'asserts', 'icons', 'bear-icon.ico')` 即可。打包后路径需考虑 asar 打包的影响。

**Alternatives considered**:
- 仅依赖 electron-builder 的 icon 配置：Windows 开发模式下窗口图标不会生效
- 使用 nativeImage：增加代码复杂度，对于静态图标不必要

## R5: 配置持久化扩展（姓名 + 报销类型勾选）

**Decision**: 扩展现有 `utils/configHandler.js` 的 `DEFAULT_CONFIG`，新增 `name`（字符串）和 `reimbursementTypes`（数组，默认包含全部 10 种类型）字段

**Rationale**: 现有配置系统已使用 `fs-extra` 读写 `user.config.json`，结构为扁平 JSON 对象。新增字段直接追加到 `DEFAULT_CONFIG` 即可，`loadConfig` 使用 `{ ...DEFAULT_CONFIG, ...config }` 合并，天然支持向后兼容（旧配置文件缺少新字段时自动使用默认值）。

**Alternatives considered**:
- 创建独立配置文件：违反 YAGNI，增加文件管理复杂度
- 使用 electron-store：引入新依赖，违反技术栈约束

## R6: ZIP 文件名和内部文件名的条件命名逻辑

**Decision**: 修改 `utils/zipHandler.js` 中的 `createZipExport` 函数，接收额外参数 `name`（姓名）和 `reimbursementType`（报销类型）。ZIP 文件名和内部文件名均根据金额是否相等动态生成。

**Rationale**: 金额比较使用 `parseFloat` 后数值比较，避免字符串精度问题。`formatAmount` 函数已存在于 zipHandler.js 中，可复用。条件逻辑简单：`invoiceAmount === reimbursementAmount` 时省略括号部分。

**Alternatives considered**:
- 在前端生成文件名传给后端：违反关注点分离，文件名生成属于导出逻辑
- 创建独立命名策略模块：过度抽象，违反 YAGNI

## R7: 重置功能实现

**Decision**: 在 `page.js` 中新增重置按钮，使用 Ant Design `Popconfirm` 组件实现二次确认，确认后调用 `setInvoices([])`

**Rationale**: 重置是纯前端状态操作，无需 IPC 调用。`Popconfirm` 已在 `InvoiceTable.jsx` 中使用（删除单行），保持 UI 一致性。重置需同时清空 `AllocationPanel` 的分配状态，通过 props 或状态提升实现。

**Alternatives considered**:
- Modal 确认：对于简单的确认操作过重
- 无确认直接重置：误操作风险高，不符合 UX 最佳实践
