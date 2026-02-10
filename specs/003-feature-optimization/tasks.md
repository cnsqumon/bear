# Tasks: 功能优化（重置、导出命名、批量编辑、图标替换）

**Input**: Design documents from `/specs/003-feature-optimization/`
**Prerequisites**: plan.md, spec.md, data-model.md, contracts/ipc-contracts.md, research.md, quickstart.md

**Tests**: 手动验证（无自动化测试要求）

**Organization**: Tasks are grouped by user story to enable independent implementation and testing of each story.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (e.g., US1, US2, US3)
- Include exact file paths in descriptions

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: 扩展配置系统以支持新增字段（姓名、报销类型），为所有 User Story 提供基础

- [ ] T001 扩展 `DEFAULT_CONFIG` 新增 `name`（空字符串）和 `reimbursementTypes`（全部 10 种类型数组）字段，在 `utils/configHandler.js` 中修改
- [ ] T002 在 `utils/configHandler.js` 中导出 `ALL_REIMBURSEMENT_TYPES` 常量数组：`["采购费", "通讯费", "团建费", "交通费", "差旅费", "招待费", "快递费", "服务费", "推广费", "其他"]`

**Checkpoint**: 配置系统就绪，`loadConfig` 向后兼容旧配置文件（缺少新字段时自动使用默认值）

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: 无额外基础设施需求。现有 IPC channel 和 preload bridge 签名兼容扩展参数，无需修改 `main/preload.js`。

**⚠️ 本功能无 Phase 2 阻塞任务**，Phase 1 完成后即可开始各 User Story。

---

## Phase 3: User Story 1 - 一键重置发票表格 (Priority: P1) 🎯 MVP

**Goal**: 用户可通过"重置"按钮一键清空发票表格所有行，恢复初始状态

**Independent Test**: 导入若干发票文件 → 点击"重置" → 确认 → 验证表格清空、合计金额归零、分配状态重置

### Implementation for User Story 1

- [ ] T003 [US1] 在 `src/app/page.js` 中新增 `handleReset` 函数：调用 `setInvoices([])`，同时通过回调或状态重置 `AllocationPanel` 的 `allocated` 状态和 `targetAmount`
- [ ] T004 [US1] 在 `src/app/page.js` 的按钮区域新增"重置"按钮，使用 Ant Design `Popconfirm` 组件包裹，确认文案为"确定清空所有发票数据？"，确认后调用 `handleReset`；当 `invoices.length === 0` 时按钮 `disabled`
- [ ] T005 [US1] 修改 `src/components/AllocationPanel.jsx`，新增 `onReset` prop 或将 `allocated` 和 `targetAmount` 状态提升到 `page.js`，使重置时能同步清空分配状态

**Checkpoint**: 重置功能完整可用。有发票时点击重置弹出确认→确认后清空；无发票时按钮禁用；OCR loading 时被浮层遮挡不可点击（已有机制，无需额外处理）

---

## Phase 4: User Story 2 - 配置姓名与导出时选择报销类型 (Priority: P2)

**Goal**: 设置页面支持配置姓名和勾选常用报销类型；导出时弹出报销类型选择对话框，ZIP 文件按新规则命名

**Independent Test**: 设置页面配置姓名"张三"并勾选报销类型 → 主页面导入发票并分配 → 点击确认导出 → 选择报销类型 → 验证 ZIP 文件名格式

### Implementation for User Story 2

- [ ] T006 [P] [US2] 在 `src/components/SettingsPage.jsx` 中新增"姓名"输入框（Form.Item，name="name"，rules required），放在 OCR 服务配置之前，作为"基本信息"区域
- [ ] T007 [P] [US2] 在 `src/components/SettingsPage.jsx` 中新增"常用报销类型"勾选区域，使用 Ant Design `Checkbox.Group`，选项为 `ALL_REIMBURSEMENT_TYPES` 常量，Form.Item name="reimbursementTypes"
- [ ] T008 [US2] 修改 `src/components/SettingsPage.jsx` 的 `handleSave` 逻辑，移除 secretId/secretKey 必填校验（改为仅在 OCR 相关字段有值时校验），确保仅配置姓名和报销类型时也能保存成功
- [ ] T009 [US2] 修改 `main/main.js` 中 `ocr-config-save` handler，移除 secretId/secretKey 必填校验，允许仅保存 name 和 reimbursementTypes 字段
- [ ] T010 [US2] 修改 `utils/zipHandler.js` 中 `createZipExport` 函数签名，新增 `name` 和 `reimbursementType` 参数；修改 ZIP 文件名生成逻辑：使用 `${name}-${reimbursementType}-${formatAmount(totalInvoiceAmount)}` 替代 `xx-xx-${formatAmount(totalInvoiceAmount)}`；当 `totalInvoiceAmount === totalReimbursement` 时省略括号部分
- [ ] T011 [US2] 修改 `main/main.js` 中 `export-zip` handler，从参数中解构 `name` 和 `reimbursementType` 并传递给 `createZipExport`
- [ ] T012 [US2] 修改 `src/components/AllocationPanel.jsx` 中 `handleExport` 函数：在导出前调用 `window.electronAPI.loadOcrConfig()` 加载配置，检查 `name` 是否已配置（非空），未配置则提示"请先前往设置页面配置姓名"
- [ ] T013 [US2] 在 `src/components/AllocationPanel.jsx` 中新增报销类型选择 Modal：检查配置中 `reimbursementTypes` 是否非空数组，为空则提示"请先前往设置页面勾选常用报销类型"；非空则弹出 Modal，内含 `Radio.Group` 展示已勾选的报销类型供用户单选
- [ ] T014 [US2] 修改 `src/components/AllocationPanel.jsx` 中 `handleExport` 的 `exportZip` 调用，新增传递 `name` 和 `reimbursementType` 参数

**Checkpoint**: 设置页面姓名和报销类型勾选可保存/回显；导出时弹出报销类型选择；ZIP 文件名符合 `${姓名}-${报销类型}-${金额}` 格式；未配置姓名或未勾选类型时有提示

---

## Phase 5: User Story 3 - 发票文件智能命名（条件省略括号） (Priority: P3)

**Goal**: ZIP 内部发票文件名在金额一致时省略括号部分

**Independent Test**: 导出包含金额一致（500/500）和不一致（300/200）的发票 → 检查 ZIP 内部文件名分别为 `办公用品-500.pdf` 和 `交通费-300（实报200）.pdf`

### Implementation for User Story 3

- [ ] T015 [US3] 修改 `utils/zipHandler.js` 中 `createZipExport` 函数内的发票文件命名逻辑：将固定格式 `${sanitizedContent}-${formatAmount(inv.invoiceAmount)}（实报${formatAmount(inv.reimbursementAmount)}）.pdf` 改为条件判断——当 `parseFloat(inv.invoiceAmount) === parseFloat(inv.reimbursementAmount)` 时使用 `${sanitizedContent}-${formatAmount(inv.invoiceAmount)}.pdf`，否则保留原格式

**Checkpoint**: ZIP 内部文件名根据金额是否一致正确应用不同格式；金额精度差异（500.00 vs 500）视为相等

---

## Phase 6: User Story 4 - 批量修改开票内容 (Priority: P4)

**Goal**: 用户可在表格中多选发票行，一键批量修改选中行的开票内容

**Independent Test**: 导入 5 张发票 → 勾选 3 行 → 点击"批量修改开票内容" → 输入"办公用品" → 确认 → 验证 3 行更新、2 行不变

### Implementation for User Story 4

- [ ] T016 [US4] 在 `src/app/page.js` 中新增 `selectedRowKeys` 状态（`useState([])`）和 `setSelectedRowKeys` setter
- [ ] T017 [US4] 修改 `src/components/InvoiceTable.jsx`，新增 `selectedRowKeys` 和 `onSelectionChange` props；配置 Ant Design Table 的 `rowSelection` 属性：`{ type: 'checkbox', selectedRowKeys, onChange: onSelectionChange }`
- [ ] T018 [US4] 在 `src/app/page.js` 中将 `selectedRowKeys` 和 `setSelectedRowKeys` 作为 props 传递给 `InvoiceTable` 组件
- [ ] T019 [US4] 在 `src/app/page.js` 的按钮区域新增"批量修改开票内容"按钮（Ant Design `Button`），当 `selectedRowKeys.length === 0` 时 `disabled`
- [ ] T020 [US4] 在 `src/app/page.js` 中新增批量修改 Modal 状态和逻辑：点击按钮弹出 `Modal` 含 `Input` 输入框；确认时校验非空，然后遍历 `invoices` 将 `selectedRowKeys` 中匹配的行的 `invoiceContent` 更新为输入值；更新后清空 `selectedRowKeys`
- [ ] T021 [US4] 确保重置操作（T003）同时清空 `selectedRowKeys` 状态

**Checkpoint**: 表格显示复选框支持多选；选中行后批量修改按钮可用；修改后选中行内容更新、未选中行不变；重置时选中状态也被清空

---

## Phase 7: User Story 5 - 替换应用图标 (Priority: P5)

**Goal**: 应用使用自定义 bear 图标替代默认图标

**Independent Test**: 启动应用观察窗口图标；构建安装包检查图标

### Implementation for User Story 5

- [ ] T022 [P] [US5] 修改 `main/main.js` 中 `createWindow` 函数，在 `BrowserWindow` 构造参数中添加 `icon: path.join(__dirname, '..', 'asserts', 'icons', 'bear-icon.ico')`（Windows 开发模式窗口图标）
- [ ] T023 [P] [US5] 修改 `package.json` 中 `build` 配置，添加 `"win": { "target": "nsis", "icon": "asserts/icons/bear-icon.ico" }` 和 `"mac": { "target": "dmg", "icon": "asserts/icons/bear-icon.icns" }`
- [ ] T024 [US5] 确保 `package.json` 的 `build.files` 数组包含 `"asserts/**/*"` 以将图标文件打包进 asar

**Checkpoint**: 开发模式窗口图标显示 bear 图标；macOS DMG 和 Windows NSIS 安装包使用正确图标

---

## Phase 8: Polish & Cross-Cutting Concerns

**Purpose**: 跨 User Story 的收尾工作

- [ ] T025 验证所有 Edge Case：姓名含特殊字符时过滤/提示、批量修改内容含特殊字符时提示、金额精度比较（500.00 vs 500）正确处理
- [ ] T026 运行 quickstart.md 中的完整验证清单，确认所有功能点通过
- [ ] T027 回归测试：验证现有功能（文件选择、手动填写、OCR 识别、金额分配、原有导出流程）不受影响

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: 无依赖，立即开始
- **Foundational (Phase 2)**: 无阻塞任务
- **User Stories (Phase 3-7)**: 均依赖 Phase 1 完成
  - US1 (Phase 3): 无跨 Story 依赖
  - US2 (Phase 4): 无跨 Story 依赖（依赖 Phase 1 的配置扩展）
  - US3 (Phase 5): 依赖 US2 的 T010（zipHandler 修改），建议在 US2 之后执行
  - US4 (Phase 6): 无跨 Story 依赖
  - US5 (Phase 7): 无跨 Story 依赖
- **Polish (Phase 8)**: 依赖所有 User Story 完成

### User Story Dependencies

- **US1 (P1)**: Phase 1 → US1（独立）
- **US2 (P2)**: Phase 1 → US2（独立）
- **US3 (P3)**: Phase 1 → US2 (T010) → US3（依赖 US2 的 zipHandler 修改）
- **US4 (P4)**: Phase 1 → US4（独立）
- **US5 (P5)**: 无依赖（独立，仅涉及配置文件和主进程）

### Within Each User Story

- 后端/配置修改优先于前端 UI 修改
- 同一文件的任务顺序执行
- 不同文件的任务可并行（标记 [P]）

### Parallel Opportunities

- T006 和 T007 可并行（SettingsPage 不同区域，但同一文件，建议顺序）
- T010 和 T012 可并行（不同文件：zipHandler vs AllocationPanel）
- T016 和 T017 可并行（不同文件：page.js vs InvoiceTable.jsx，但 T18 依赖两者）
- T022 和 T023 可并行（不同文件：main.js vs package.json）
- US1、US2、US4、US5 可并行执行（无跨 Story 依赖）

---

## Parallel Example: User Story 4

```text
# 并行启动不同文件的任务：
Task T016: 在 src/app/page.js 中新增 selectedRowKeys 状态
Task T017: 在 src/components/InvoiceTable.jsx 中添加 rowSelection 配置

# 两者完成后顺序执行：
Task T018: 在 page.js 中传递 props 给 InvoiceTable
Task T019: 在 page.js 中新增批量修改按钮
Task T020: 在 page.js 中新增批量修改 Modal 逻辑
Task T021: 确保重置操作清空 selectedRowKeys
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Complete Phase 1: Setup（T001-T002）
2. Complete Phase 3: User Story 1（T003-T005）
3. **STOP and VALIDATE**: 重置功能独立可用
4. 继续下一个 Story

### Incremental Delivery

1. Phase 1 → Setup 完成
2. US1 → 重置功能可用 → 验证
3. US2 → 配置姓名 + 报销类型选择 + ZIP 新命名 → 验证
4. US3 → 发票文件智能命名 → 验证
5. US4 → 批量修改开票内容 → 验证
6. US5 → 图标替换 → 验证
7. Phase 8 → 收尾验证

### Recommended Execution Order

```text
Phase 1 (T001-T002)
  → US1 (T003-T005)        # 最简单，快速交付
  → US5 (T022-T024)        # 独立，配置修改
  → US2 (T006-T014)        # 核心导出增强
  → US3 (T015)             # 依赖 US2 的 zipHandler
  → US4 (T016-T021)        # 批量编辑
  → Polish (T025-T027)     # 收尾
```

---

## Notes

- [P] tasks = different files, no dependencies
- [Story] label maps task to specific user story for traceability
- Each user story should be independently completable and testable
- Commit after each task or logical group
- Stop at any checkpoint to validate story independently
- US3 (T015) 修改的是 US2 (T010) 同一个函数，建议在 US2 完成后再执行
- `main/preload.js` 无需修改——现有 API 签名兼容扩展参数
