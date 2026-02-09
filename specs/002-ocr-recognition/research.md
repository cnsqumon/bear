# Research: OCR 发票识别

**Feature**: `002-ocr-recognition`
**Date**: 2026-02-09

## R1: Tencent Cloud OCR SDK for Node.js

**Decision**: Use `tencentcloud-sdk-nodejs-ocr` package (user-specified)

**Rationale**:
- Official Tencent Cloud SDK for Node.js, dedicated OCR sub-package
- Provides typed client for all OCR APIs including `VatInvoiceOCR`
- Handles authentication (HMAC-SHA256 signing) automatically via SecretId/SecretKey
- Supports both `ImageBase64` and `ImageUrl` input modes

**Alternatives considered**:
- `tencentcloud-sdk-nodejs` (full SDK) — too heavy, includes all services
- Direct HTTP API calls — requires manual signature generation, error-prone

**Usage pattern**:
```javascript
const tencentcloud = require('tencentcloud-sdk-nodejs-ocr');
const OcrClient = tencentcloud.ocr.v20181119.Client;

const client = new OcrClient({
  credential: { secretId, secretKey },
  region: 'ap-guangzhou',
  profile: { httpProfile: { endpoint: 'ocr.tencentcloudapi.com' } },
});

const result = await client.VatInvoiceOCR({ ImageBase64: base64Data, IsPdf: true, PdfPageNumber: 1 });
```

## R2: VatInvoiceOCR API Response Structure

**Decision**: Extract `invoiceContent` from `VatInvoiceInfos` and `Items`; extract `invoiceAmount` from `VatInvoiceInfos`

**Rationale**: The API returns two key arrays:
1. **`VatInvoiceInfos`** — Array of `{ Name, Value, Polygon }` pairs containing header-level fields:
   - `"货物或应税劳务、服务名称"` → 开票内容 (invoice content)
   - `"小写金额"` → 发票金额 (invoice amount, e.g. `"¥89.90"`)
   - `"价税合计(大写)"` → 大写金额 (backup)
   - `"合计金额"` → 合计金额 (amount without tax)
2. **`Items`** — Array of line items with `Name` (service name), `AmountWithoutTax`, `TaxAmount`, etc.

**Field mapping strategy**:
- **开票内容**: Prefer `Items[*].Name` joined by `、`; fallback to `VatInvoiceInfos` where `Name === "货物或应税劳务、服务名称"`
- **发票金额**: Extract from `VatInvoiceInfos` where `Name === "小写金额"`, strip `¥` prefix and parse as float; fallback to `"价税合计(大写)"` or `"合计金额"` + `"合计税额"`

**Alternatives considered**:
- Using only `Items` array — may be empty for some invoice types
- Using only `VatInvoiceInfos` — service name field may be truncated for multi-line items

## R3: PDF to Base64 Conversion

**Decision**: Read PDF file from local filesystem via `fs.readFileSync()` and convert to Base64

**Rationale**:
- Invoice files are local PDF files selected by user via Electron dialog
- `VatInvoiceOCR` accepts `ImageBase64` parameter with `IsPdf: true`
- No need for external image conversion; SDK handles PDF natively
- File reading happens in Electron main process (via IPC) or in Next.js API route (via `utils/`)

**Alternatives considered**:
- Converting PDF to images first — unnecessary complexity, SDK supports PDF directly
- Using `ImageUrl` — files are local, no URL available

## R4: OCR Configuration Persistence

**Decision**: Use Electron `app.getPath('userData')/user.config.json` for persistence

**Rationale**:
- OCR 密钥由用户提供，属于用户本地数据，不应存储在项目源码目录
- `app.getPath('userData')` 是 Electron 标准的用户数据目录：
  - macOS: `~/Library/Application Support/报销助手/`
  - Windows: `%APPDATA%/报销助手/`
- 使用 JSON 格式（非 JS module），通过 `fs-extra` 的 `readJson`/`writeJson` 读写
- Stores: `provider`, `secretId`, `secretKey`, `autoOcr` (boolean)
- Constitution v1.1.0 已更新此决策

**Alternatives considered**:
- `config/ocr.config.js` (project-relative) — 密钥不应存在于项目目录，且打包后路径不稳定
- `electron-store` — adds unnecessary dependency (YAGNI principle)
- `.env` file — less structured, harder to manage multiple fields
- `localStorage` — not accessible from main process / API routes

**File format** (`user.config.json`):
```json
{
  "provider": "tencent",
  "secretId": "",
  "secretKey": "",
  "autoOcr": false
}
```

## R5: IPC vs API Route for OCR Calls

**Decision**: Use IPC (Electron main process) for OCR calls, consistent with existing architecture

**Rationale**:
- Existing pattern: all backend operations (allocate, export-zip, select-files) use IPC via `preload.js` → `main.js`
- OCR handler (`utils/ocrHandler.js`) will be invoked from `main.js` IPC handler
- File system access (reading PDF) is natural in main process
- Constitution says API routes are for backend logic, but current codebase uses IPC exclusively for operations that need Node.js APIs
- Keeping consistent with existing patterns avoids architectural drift

**Alternatives considered**:
- Next.js API route — would work but breaks consistency with existing codebase pattern; also static export mode (`output: 'export'`) means API routes are NOT available in production Electron builds
- **Critical finding**: Since `next.config.js` uses `output: 'export'`, API routes are NOT available at runtime in packaged Electron app. All server-side logic MUST go through IPC. This confirms IPC is the only viable approach.

## R6: Rate Limiting

**Decision**: Sequential processing with no explicit rate limiting needed

**Rationale**:
- Tencent Cloud VatInvoiceOCR default rate limit: 10 requests/second
- Sequential processing (one invoice at a time) naturally stays well under this limit
- For 50+ invoices, sequential processing takes ~5-10 seconds total, acceptable per SC-002

**Alternatives considered**:
- Parallel batch processing — risks hitting rate limit, complicates error handling
- Explicit delay between requests — unnecessary with sequential approach
