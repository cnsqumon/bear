# IPC Contracts: 功能优化

**Branch**: `003-feature-optimization` | **Date**: 2026-02-10

本项目使用 Electron IPC（而非 REST API）作为前后端通信机制。以下为本次功能优化涉及的 IPC 合约变更。

## 现有 IPC 合约变更

### `export-zip` (修改)

**Channel**: `export-zip`  
**Direction**: Renderer → Main  
**触发**: 用户确认导出时调用

**Request 参数** (扩展):

```typescript
{
  outputDir: string;           // 输出目录路径
  invoices: Array<{
    filePath: string;          // 发票文件绝对路径
    invoiceContent: string;    // 开票内容
    invoiceAmount: number;     // 发票金额
    reimbursementAmount: number; // 实报金额
  }>;
  totalInvoiceAmount: number;  // 合计发票金额
  totalReimbursement: number;  // 合计实报金额
  name: string;                // [新增] 用户姓名
  reimbursementType: string;   // [新增] 报销类型
}
```

**Response** (不变):

```typescript
{
  success: boolean;
  data?: {
    zipFilePath: string;
    zipFileName: string;
    fileCount: number;
  };
  error?: string;
}
```

**变更说明**:
- 新增 `name` 和 `reimbursementType` 参数
- ZIP 文件名格式从 `xx-xx-${金额}（实报${实报}）.zip` 改为 `${name}-${reimbursementType}-${金额}（实报${实报}）.zip`
- 当 `totalInvoiceAmount === totalReimbursement` 时，ZIP 文件名省略括号部分
- ZIP 内部文件名：当 `invoiceAmount === reimbursementAmount` 时省略括号部分

---

### `ocr-config-load` / `ocr-config-save` (修改)

**Channel**: `ocr-config-load` / `ocr-config-save`  
**Direction**: Renderer → Main

**Config 数据结构** (扩展):

```typescript
{
  provider: string;            // OCR 服务商 ("tencent")
  secretId: string;            // 腾讯云 SecretId
  secretKey: string;           // 腾讯云 SecretKey
  autoOcr: boolean;            // 自动 OCR 识别开关
  name: string;                // [新增] 用户姓名
  reimbursementTypes: string[]; // [新增] 勾选的常用报销类型
}
```

**变更说明**:
- `ocr-config-load` 返回的 `data` 中新增 `name` 和 `reimbursementTypes` 字段
- `ocr-config-save` 接收的 `config` 中新增 `name` 和 `reimbursementTypes` 字段
- 向后兼容：旧配置文件缺少新字段时，`loadConfig` 自动填充默认值

---

## 新增 IPC 合约

无新增 IPC channel。所有新功能通过扩展现有合约实现：
- **重置**: 纯前端状态操作，无需 IPC
- **批量修改开票内容**: 纯前端状态操作，无需 IPC
- **图标替换**: 构建配置变更，无需 IPC

## Preload Bridge 变更

`main/preload.js` 中 `electronAPI` 暴露的方法**无需新增**，现有方法签名兼容扩展后的参数：

| Method | Channel | 变更 |
|--------|---------|------|
| `exportZip(params)` | `export-zip` | params 结构扩展（新增 name, reimbursementType） |
| `loadOcrConfig()` | `ocr-config-load` | 返回数据扩展（新增 name, reimbursementTypes） |
| `saveOcrConfig(config)` | `ocr-config-save` | config 结构扩展（新增 name, reimbursementTypes） |
