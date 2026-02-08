# API Routes Contract: 发票批量重命名桌面程序

**Feature Branch**: `001-invoice-batch-rename`
**Date**: 2026-02-07

All API routes follow Constitution Principle II: JSON responses with `{ success: boolean, data?: any, error?: string }`.

---

## POST /api/open-file

打开指定文件，使用操作系统默认程序。

**Request Body**:
```json
{
  "filePath": "/Users/user/invoices/invoice1.pdf"
}
```

**Response (200)**:
```json
{
  "success": true
}
```

**Response (400 - 文件路径无效)**:
```json
{
  "success": false,
  "error": "文件路径无效或文件不存在"
}
```

**Implementation Notes**:
- 调用 `shell.openPath(filePath)` 通过 IPC
- 验证 filePath 存在且为 .pdf 文件

---

## POST /api/allocate

根据目标实报金额，使用动态规划算法分配每张发票的实报金额。

**Request Body**:
```json
{
  "targetAmount": 450.00,
  "invoices": [
    {
      "id": "uuid-1",
      "invoiceAmount": 200.00
    },
    {
      "id": "uuid-2",
      "invoiceAmount": 300.00
    },
    {
      "id": "uuid-3",
      "invoiceAmount": 500.00
    }
  ]
}
```

**Response (200)**:
```json
{
  "success": true,
  "data": {
    "allocations": [
      { "invoiceId": "uuid-1", "invoiceAmount": 200.00, "reimbursementAmount": 200.00 },
      { "invoiceId": "uuid-2", "invoiceAmount": 300.00, "reimbursementAmount": 250.00 },
      { "invoiceId": "uuid-3", "invoiceAmount": 500.00, "reimbursementAmount": 0 }
    ],
    "totalInvoiceAmount": 1000.00,
    "totalReimbursement": 450.00
  }
}
```

**Response (400 - 目标金额超过合计)**:
```json
{
  "success": false,
  "error": "目标实报金额不能超过合计发票金额"
}
```

**Response (400 - 信息不完整)**:
```json
{
  "success": false,
  "error": "所有发票的金额必须已填写"
}
```

**Validation Rules**:
- `targetAmount` >= 0
- `targetAmount` <= sum of all `invoiceAmount`
- All `invoiceAmount` > 0
- All `invoices` must have valid `id` and `invoiceAmount`

**Algorithm Constraints** (enforced in response):
- Each `reimbursementAmount` <= corresponding `invoiceAmount`
- Sum of all `reimbursementAmount` == `targetAmount`
- At most one invoice has `0 < reimbursementAmount < invoiceAmount`
- Invoices with `reimbursementAmount > 0` should use full amount where possible

---

## POST /api/export-zip

将指定发票文件重命名后打包为 ZIP 文件，保存到指定输出目录。

**Request Body**:
```json
{
  "outputDir": "/Users/user/Desktop/output",
  "invoices": [
    {
      "filePath": "/Users/user/invoices/invoice1.pdf",
      "invoiceContent": "办公用品",
      "invoiceAmount": 500.00,
      "reimbursementAmount": 500.00
    },
    {
      "filePath": "/Users/user/invoices/invoice2.pdf",
      "invoiceContent": "交通费",
      "invoiceAmount": 200.00,
      "reimbursementAmount": 150.00
    }
  ],
  "totalInvoiceAmount": 700.00,
  "totalReimbursement": 650.00
}
```

**Response (200)**:
```json
{
  "success": true,
  "data": {
    "zipFilePath": "/Users/user/Desktop/output/xx-xx-700（实报650）.zip",
    "zipFileName": "xx-xx-700（实报650）.zip",
    "fileCount": 2
  }
}
```

**Response (200 - 文件名冲突自动处理)**:
```json
{
  "success": true,
  "data": {
    "zipFilePath": "/Users/user/Desktop/output/xx-xx-700（实报650）(1).zip",
    "zipFileName": "xx-xx-700（实报650）(1).zip",
    "fileCount": 2
  }
}
```

**Response (400 - 输出目录无效)**:
```json
{
  "success": false,
  "error": "输出目录不存在或不可写"
}
```

**Response (500 - ZIP 打包失败)**:
```json
{
  "success": false,
  "error": "ZIP 文件创建失败: [具体错误信息]"
}
```

**ZIP Internal File Naming**:
- Format: `${invoiceContent}-${invoiceAmount}（实报${reimbursementAmount}）.pdf`
- Example: `办公用品-500（实报500）.pdf`
- Special characters in `invoiceContent` are sanitized (replaced with `_`)

**ZIP File Naming**:
- Format: `xx-xx-${totalInvoiceAmount}（实报${totalReimbursement}）.zip`
- Conflict resolution: append `(1)`, `(2)`, ... until unique

**Validation Rules**:
- `outputDir` must exist and be writable
- All `invoices` must have valid `filePath`, `invoiceContent`, `invoiceAmount`, `reimbursementAmount`
- All `reimbursementAmount` must be > 0
- All `filePath` must point to existing .pdf files

---

## IPC Contracts (Electron main ↔ renderer)

These are exposed via `preload.js` → `window.electronAPI`.

### electronAPI.selectFiles()

Opens native file dialog filtered to .pdf files.

**Returns**: `Promise<string[]>` — array of selected file absolute paths, empty if cancelled.

### electronAPI.selectDirectory()

Opens native directory selection dialog.

**Returns**: `Promise<string | null>` — selected directory path, null if cancelled.

### electronAPI.openFile(filePath)

Opens file with system default application.

**Parameters**: `filePath: string`
**Returns**: `Promise<void>`
