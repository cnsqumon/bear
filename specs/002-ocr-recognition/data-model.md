# Data Model: OCR 发票识别

**Feature**: `002-ocr-recognition`
**Date**: 2026-02-09

## Entities

### OCR Configuration

Singleton configuration persisted in `app.getPath('userData')/user.config.json`.

| Field | Type | Default | Description |
|-------|------|---------|-------------|
| provider | string | `'tencent'` | OCR 服务商标识，本期仅支持 `'tencent'` |
| secretId | string | `''` | 腾讯云 SecretId |
| secretKey | string | `''` | 腾讯云 SecretKey |
| autoOcr | boolean | `false` | 自动 OCR 识别开关 |

**Validation rules**:
- `secretId` and `secretKey` must both be non-empty strings to consider OCR "configured"
- `provider` must be one of the supported providers (currently only `'tencent'`)
- `autoOcr` is independent of key validation — can be toggled even without keys

**Persistence**: Read/write via `fs-extra` (`readJson`/`writeJson`) in main process. File stored in Electron user data directory (`app.getPath('userData')/user.config.json`), not in project source tree.

---

### Invoice Record (existing, extended)

In-memory state managed by React `useState` in `page.js`. No persistence beyond session.

| Field | Type | Default | Description |
|-------|------|---------|-------------|
| id | string | UUID | 唯一标识 |
| filePath | string | — | 文件绝对路径 |
| fileName | string | — | 文件名 |
| extension | string | `'.pdf'` | 文件扩展名 |
| invoiceContent | string | `''` | 开票内容（手动输入或 OCR 回填） |
| invoiceAmount | number \| null | `null` | 发票金额（手动输入或 OCR 回填） |
| reimbursementAmount | number \| null | `null` | 实报金额（分配计算结果） |

**OCR interaction rules**:
- OCR only targets records where `invoiceContent === ''` OR `invoiceAmount` is `null`/`undefined`
- OCR result fills only the empty fields; non-empty fields are preserved
- No new fields added to Invoice Record — OCR results map directly to existing fields

---

### OCR Result (transient)

Returned from `utils/ocrHandler.js`, consumed immediately to update Invoice Records. Not persisted.

| Field | Type | Description |
|-------|------|-------------|
| invoiceContent | string \| null | 从 VatInvoiceOCR 响应中提取的开票内容 |
| invoiceAmount | number \| null | 从 VatInvoiceOCR 响应中提取的发票金额 |

**Extraction logic from VatInvoiceOCR response**:
1. **invoiceContent**: Collect all `Items[*].Name` values, strip `*...*` tax category prefix (e.g. `*日用杂品*日用品` → `日用品`), join with `、`; fallback to `VatInvoiceInfos` entry where `Name === "货物或应税劳务、服务名称"` (also strip prefix)
2. **invoiceAmount**: Find `VatInvoiceInfos` entry where `Name === "价税合计(小写)"`, strip `¥` prefix, parse as float

## Relationships

```
OCR Configuration (1) ──── used by ────> OCR Handler (1)
Invoice Record (N) ──── processed by ──> OCR Handler ──── produces ──> OCR Result (N)
OCR Result (1) ──── fills ────> Invoice Record (1)
```

## State Transitions

### OCR Recognition Flow

```
[Idle] ──(trigger: manual click or auto after file select)──> [Filtering]
[Filtering] ──(find incomplete invoices)──> [Recognizing]
[Filtering] ──(all complete)──> [Idle] + "无需识别" message
[Filtering] ──(OCR not configured)──> [Idle] + "请先配置" message
[Recognizing] ──(per invoice: success)──> update fields, advance counter
[Recognizing] ──(per invoice: failure)──> skip, record error, advance counter
[Recognizing] ──(all done)──> [Idle] + summary message
```

### Loading Overlay State

```
[Hidden] ──(OCR starts)──> [Visible: "正在识别第 1/N 张"]
[Visible] ──(each invoice done)──> [Visible: "正在识别第 i/N 张"]
[Visible] ──(all done)──> [Hidden] + result summary
```
