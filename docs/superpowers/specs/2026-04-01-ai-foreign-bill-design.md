# AI 境外账单报销功能设计

**日期：** 2026-04-01  
**状态：** 已确认

## 背景

Bear 现有流程仅支持国内电子发票（识别"价税合计"，执行金额分配后打包 ZIP）。本功能新增对境外 AI 服务账单（如 Windsurf、Claude API 等）的报销支持，流程更简单：无需分配，用户手动填写人民币金额，自动 OCR 识别美元金额。

---

## 数据模型

境外账单条目：

```ts
{
  id: string,
  filePath: string,
  fileName: string,
  usdAmount: number | null,  // OCR 自动识别，支持手动编辑
  cnyAmount: number | null,  // 用户必填，手动输入
}
```

---

## OCR 扩展

### ocr_bridge.py

在 `process_single_file` 的返回结果中新增 `usdAmount` 字段（其他字段保持不变）。

提取逻辑（优先级从高到低）：

1. 中文模式：匹配 `应付金额\s+US\$(\d+\.?\d*)` 或 `应付金额\s+US\$(\d+\.?\d*)`
2. 英文模式：匹配 `Amount due\s+\$(\d+\.?\d*)` 或末尾 `\$(\d+\.?\d*)\s+USD`

提取失败时 `usdAmount` 返回 `null`。普通发票 OCR 调用时该字段同样为 `null`，不影响现有逻辑。

### Rust OcrResult

`src-tauri/src/ocr.rs` 中 `OcrResult` 新增字段：

```rust
#[serde(rename = "usdAmount")]
pub usd_amount: Option<f64>,
```

---

## 前端 UI

### 主页 Tab 化（page.js）

将主页顶部改为 Ant Design `<Tabs>`，两个 Tab：

| Tab 标签 | 内容 |
|---|---|
| 普通发票 | 现有完整流程（不做任何改动） |
| AI境外账单 | 新组件 `ForeignBillTab.jsx` |

### ForeignBillTab.jsx

**顶部工具栏：**
- 「选择文件」按钮（复用 `api.selectFiles`，自动触发 OCR）
- 「重置」按钮（带 Popconfirm 确认）

**账单表格（列）：**

| 列 | 说明 |
|---|---|
| 文件名 | 可点击打开原文件 |
| 美元金额（$） | OCR 自动填入；识别失败时红色边框提示；可手动编辑 |
| 人民币金额（¥） | 用户必填，手动输入，无默认值 |
| 操作 | 删除 |

**底部操作栏：**
- 左侧：`合计人民币：xxx 元`（实时汇总所有 cnyAmount）
- 右侧：「确认导出」按钮

**导出校验：**
- 账单数量 > 0
- 所有条目的 `usdAmount` 和 `cnyAmount` 均已填写且 > 0

**OCR 进度遮罩：** 复用主页现有的遮罩样式（"正在识别第 x/n 张..."）。

---

## 后端新命令

### ForeignExportParams（zip_export.rs）

```rust
pub struct ForeignExportParams {
    pub output_dir: String,
    pub invoices: Vec<ForeignExportInvoice>,
    pub total_cny: f64,
    pub name: String,
}

pub struct ForeignExportInvoice {
    pub file_path: String,
    pub usd_amount: f64,
    pub cny_amount: f64,
}
```

### export_foreign_zip 逻辑

1. 校验目录存在且可写
2. 校验所有文件存在、金额 > 0
3. ZIP 内每个文件重命名为：`AI服务费-{cny}（{usd}美元）.pdf`
   - 金额使用现有 `format_amount` 格式化（去掉末尾零）
4. ZIP 文件名：`{name}-其他-{total_cny}.zip`
   - 使用现有 `resolve_conflict` 处理文件名冲突

### cmd_export_foreign_zip（lib.rs）

新增 Tauri 命令，注册到 `invoke_handler`。

### api.js

```js
exportForeignZip: (params) => invoke('cmd_export_foreign_zip', { params })
```

---

## 文件变更清单

| 文件 | 变更类型 |
|---|---|
| `scripts/ocr_bridge.py` | 修改：新增 `usdAmount` 提取逻辑 |
| `src-tauri/src/ocr.rs` | 修改：`OcrResult` 新增 `usd_amount` 字段 |
| `src-tauri/src/zip_export.rs` | 修改：新增 `ForeignExportParams`、`ForeignExportInvoice`、`export_foreign_zip` |
| `src-tauri/src/lib.rs` | 修改：新增 `cmd_export_foreign_zip`，注册命令 |
| `src/lib/api.js` | 修改：新增 `exportForeignZip` |
| `src/components/ForeignBillTab.jsx` | 新建 |
| `src/app/page.js` | 修改：改为 Tabs 布局，普通发票内容不变 |

---

## 不在范围内

- 汇率自动换算（人民币金额始终手动填写）
- 支持非美元货币
- 对境外账单执行金额分配算法
