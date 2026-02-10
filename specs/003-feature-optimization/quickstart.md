# Quickstart: 功能优化（重置、导出命名、批量编辑、图标替换）

**Branch**: `003-feature-optimization` | **Date**: 2026-02-10

## 开发环境准备

```bash
# 切换到功能分支
git checkout 003-feature-optimization

# 安装依赖（如有新增）
npm install

# 启动 Next.js 开发服务器
npm run dev

# 另一终端启动 Electron
npm run electron:dev
```

## 修改文件清单

### 后端 / 主进程

| 文件 | 改动类型 | 说明 |
|------|----------|------|
| `utils/configHandler.js` | 修改 | `DEFAULT_CONFIG` 新增 `name` 和 `reimbursementTypes` 字段 |
| `utils/zipHandler.js` | 修改 | `createZipExport` 接收 `name`/`reimbursementType` 参数；ZIP 文件名和内部文件名条件省略括号 |
| `main/main.js` | 修改 | `export-zip` handler 传递新参数；BrowserWindow 添加 `icon` 选项 |
| `package.json` | 修改 | `build.win.icon` 和 `build.mac.icon` 指向 `asserts/icons/` |

### 前端 / 渲染进程

| 文件 | 改动类型 | 说明 |
|------|----------|------|
| `src/app/page.js` | 修改 | 新增重置按钮、批量修改按钮、selectedRowKeys 状态管理 |
| `src/components/InvoiceTable.jsx` | 修改 | 添加 `rowSelection` 配置（复选框多选） |
| `src/components/AllocationPanel.jsx` | 修改 | 导出流程：加载配置检查姓名、弹出报销类型选择 Modal |
| `src/components/SettingsPage.jsx` | 修改 | 新增姓名输入框、报销类型 Checkbox.Group 勾选区域 |

### 无需修改

| 文件 | 原因 |
|------|------|
| `main/preload.js` | 现有 API 签名兼容扩展参数 |
| `src/components/OcrButton.jsx` | 功能不变 |
| `src/components/SummaryBar.jsx` | 功能不变 |
| `src/lib/utils.js` | 现有工具函数可复用 |

## 实现顺序建议

1. **配置扩展** — `utils/configHandler.js` + `SettingsPage.jsx`（姓名 + 报销类型勾选）
2. **重置按钮** — `page.js`（最简单，可快速验证）
3. **批量修改** — `InvoiceTable.jsx`（rowSelection）+ `page.js`（批量修改按钮和 Modal）
4. **导出命名** — `utils/zipHandler.js` + `AllocationPanel.jsx`（报销类型选择 + 新命名规则）
5. **图标替换** — `main/main.js`（窗口图标）+ `package.json`（构建图标）

## 验证要点

### 重置功能
- [ ] 有发票时点击重置 → 弹出确认 → 确认后表格清空、金额归零
- [ ] 无发票时重置按钮禁用
- [ ] OCR loading 时重置按钮被遮挡不可点击

### 配置 + 导出命名
- [ ] 设置页面姓名输入、保存、回显
- [ ] 设置页面报销类型勾选（默认全选）、保存、回显
- [ ] 未配置姓名时导出提示
- [ ] 未勾选报销类型时导出提示
- [ ] 导出时弹出报销类型选择（仅显示已勾选的）
- [ ] ZIP 文件名格式正确（金额相等时省略括号）
- [ ] ZIP 内部文件名格式正确（金额相等时省略括号）

### 批量修改
- [ ] 表格显示复选框，支持多选
- [ ] 选中行后批量修改按钮可用
- [ ] 批量修改对话框输入内容后确认 → 选中行更新
- [ ] 未选中行不受影响

### 图标
- [ ] 开发模式窗口图标显示 bear 图标
- [ ] macOS 构建后 DMG 图标正确
- [ ] Windows 构建后 NSIS 安装包图标正确

## 构建验证

```bash
# macOS 构建
npm run package:mac

# Windows 构建（需在 Windows 或 CI 环境）
npm run package:win
```
