# Data Model: 功能优化（重置、导出命名、批量编辑、图标替换）

**Branch**: `003-feature-optimization` | **Date**: 2026-02-10

## Entity Changes

### User Configuration (扩展现有实体)

**存储位置**: `app.getPath('userData')/user.config.json`

**现有字段** (不变):

| Field | Type | Default | Description |
|-------|------|---------|-------------|
| provider | string | `"tencent"` | OCR 服务商 |
| secretId | string | `""` | 腾讯云 SecretId |
| secretKey | string | `""` | 腾讯云 SecretKey |
| autoOcr | boolean | `false` | 自动 OCR 识别开关 |

**新增字段**:

| Field | Type | Default | Description |
|-------|------|---------|-------------|
| name | string | `""` | 用户姓名，用于 ZIP 文件命名 |
| reimbursementTypes | string[] | `["采购费","通讯费","团建费","交通费","差旅费","招待费","快递费","服务费","推广费","其他"]` | 用户勾选的常用报销类型，默认全部勾选 |

**完整 DEFAULT_CONFIG**:

```json
{
  "provider": "tencent",
  "secretId": "",
  "secretKey": "",
  "autoOcr": false,
  "name": "",
  "reimbursementTypes": ["采购费", "通讯费", "团建费", "交通费", "差旅费", "招待费", "快递费", "服务费", "推广费", "其他"]
}
```

**验证规则**:
- `name`: 非空字符串（导出时必填），需过滤文件系统非法字符 (`/`, `\`, `:`, `*`, `?`, `"`, `<`, `>`, `|`)
- `reimbursementTypes`: 数组元素必须是预置 10 种类型的子集，至少包含 1 项（导出时必填）

**向后兼容**: `loadConfig` 使用 `{ ...DEFAULT_CONFIG, ...config }` 合并，旧配置文件缺少 `name` 和 `reimbursementTypes` 字段时自动使用默认值。

---

### Reimbursement Type (新增常量)

**类型**: 应用内常量，不持久化

| Constant | Value |
|----------|-------|
| ALL_REIMBURSEMENT_TYPES | `["采购费", "通讯费", "团建费", "交通费", "差旅费", "招待费", "快递费", "服务费", "推广费", "其他"]` |

---

### Invoice Record (前端状态扩展)

**现有字段** (不变):

| Field | Type | Description |
|-------|------|-------------|
| id | string (UUID) | 唯一标识 |
| filePath | string | 文件绝对路径 |
| fileName | string | 文件名 |
| extension | string | 文件扩展名 |
| invoiceContent | string | 开票内容 |
| invoiceAmount | number \| null | 发票金额 |
| reimbursementAmount | number \| null | 实报金额 |

**无新增字段**。行选择状态通过 Ant Design Table 的 `selectedRowKeys` 外部管理，不存储在 Invoice Record 中。

---

### Export Task (扩展参数)

**现有参数**:

| Param | Type | Description |
|-------|------|-------------|
| outputDir | string | 输出目录路径 |
| invoices | array | 待导出发票列表 |
| totalInvoiceAmount | number | 合计发票金额 |
| totalReimbursement | number | 合计实报金额 |

**新增参数**:

| Param | Type | Description |
|-------|------|-------------|
| name | string | 用户姓名 |
| reimbursementType | string | 用户选择的报销类型 |

## Naming Rules

### ZIP 文件名

```
条件: totalInvoiceAmount === totalReimbursement (parseFloat 比较)
  true  → ${name}-${reimbursementType}-${formatAmount(totalInvoiceAmount)}.zip
  false → ${name}-${reimbursementType}-${formatAmount(totalInvoiceAmount)}（实报${formatAmount(totalReimbursement)}）.zip
```

### ZIP 内部发票文件名

```
条件: invoiceAmount === reimbursementAmount (parseFloat 比较)
  true  → ${sanitizedContent}-${formatAmount(invoiceAmount)}.pdf
  false → ${sanitizedContent}-${formatAmount(invoiceAmount)}（实报${formatAmount(reimbursementAmount)}）.pdf
```

`formatAmount` 和 `sanitizeFileName` 为现有函数，无需修改。
