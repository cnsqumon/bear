# Data Model: 发票批量重命名桌面程序

**Feature Branch**: `001-invoice-batch-rename`
**Date**: 2026-02-07

## Entities

### InvoiceFile（发票文件）

代表用户选择的一个本地 PDF 发票文件及其关联信息。

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| id | string (uuid) | Yes | 唯一标识符，前端生成 |
| filePath | string | Yes | 文件绝对路径 |
| fileName | string | Yes | 文件名（含扩展名），从 filePath 提取 |
| extension | string | Yes | 文件扩展名（始终为 `.pdf`） |
| invoiceContent | string | No | 开票内容，用户手动填写 |
| invoiceAmount | number | No | 发票金额（元），用户手动填写，正数，精度到分 |
| reimbursementAmount | number | No | 实报金额（元），系统计算分配，0 表示不使用 |

**Validation Rules**:
- `filePath` 必须指向存在的 .pdf 文件
- `invoiceAmount` 必须为正数（> 0），最多两位小数
- `reimbursementAmount` 必须 >= 0 且 <= `invoiceAmount`
- `invoiceContent` 不能为空字符串（填写时）

**State Transitions**:
```
[已导入] → 用户填写 → [信息完整] → 系统分配 → [已分配] → 导出 → [已导出]
```

- **已导入**: filePath/fileName 已填充，invoiceContent/invoiceAmount 为空
- **信息完整**: invoiceContent 和 invoiceAmount 均已填写
- **已分配**: reimbursementAmount 已由系统计算
- **已导出**: 文件已打包到 ZIP 中（仅 reimbursementAmount > 0 的发票）

---

### AllocationRequest（分配请求）

代表一次实报金额分配操作的输入。

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| targetAmount | number | Yes | 目标实报金额（元），正数，精度到分 |
| invoices | InvoiceFile[] | Yes | 参与分配的发票列表（必须全部信息完整） |

**Validation Rules**:
- `targetAmount` 必须 >= 0
- `targetAmount` 必须 <= 所有 `invoices` 的 `invoiceAmount` 之和
- 所有 `invoices` 的 `invoiceContent` 和 `invoiceAmount` 必须已填写

---

### AllocationResult（分配结果）

代表分配算法的输出。

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| allocations | AllocationItem[] | Yes | 每张发票的分配结果 |
| totalInvoiceAmount | number | Yes | 合计发票金额 |
| totalReimbursement | number | Yes | 合计实报金额（应等于 targetAmount） |

---

### AllocationItem（单张发票分配项）

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| invoiceId | string | Yes | 关联的 InvoiceFile.id |
| invoiceAmount | number | Yes | 发票金额 |
| reimbursementAmount | number | Yes | 分配的实报金额（0 表示不使用） |

---

### ExportRequest（导出请求）

代表一次 ZIP 导出操作的输入。

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| outputDir | string | Yes | 用户选择的输出目录路径 |
| invoices | InvoiceFile[] | Yes | 待导出的发票列表（仅 reimbursementAmount > 0） |
| totalInvoiceAmount | number | Yes | 合计发票金额（用于 ZIP 文件名） |
| totalReimbursement | number | Yes | 合计实报金额（用于 ZIP 文件名） |

**Validation Rules**:
- `outputDir` 必须是有效的可写目录
- `invoices` 中所有项的 `reimbursementAmount` 必须 > 0
- 所有项的 `invoiceContent` 和 `invoiceAmount` 必须已填写

---

### ExportResult（导出结果）

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| zipFilePath | string | Yes | 生成的 ZIP 文件完整路径 |
| zipFileName | string | Yes | ZIP 文件名 |
| fileCount | number | Yes | ZIP 内包含的文件数量 |
| success | boolean | Yes | 是否成功 |

## Relationships

```
InvoiceFile 1──* AllocationItem (通过 invoiceId 关联)
AllocationRequest 1──1 AllocationResult
ExportRequest *──* InvoiceFile (仅 reimbursementAmount > 0 的子集)
```

## Notes

- 所有数据仅存在于前端运行时状态（React state），无持久化存储
- 金额在前端以 `number` 类型（元）存储和展示，在算法内部转为整数（分）计算以避免浮点精度问题
- API 请求/响应均使用 JSON 格式，金额字段以元为单位
