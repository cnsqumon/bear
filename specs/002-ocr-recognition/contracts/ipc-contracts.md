# IPC Contracts: OCR 发票识别

**Feature**: `002-ocr-recognition`
**Date**: 2026-02-09

> Since the app uses Electron with `output: 'export'` (static export), all backend logic runs through IPC handlers in `main/main.js`, exposed via `main/preload.js`. No Next.js API routes are available at runtime.

## IPC Channels

### 1. `ocr-recognize` — OCR 识别单张发票

**Direction**: Renderer → Main → Renderer

**Request** (via `ipcRenderer.invoke`):

```javascript
{
  filePath: string   // 发票 PDF 文件的绝对路径
}
```

**Response**:

```javascript
// Success
{
  success: true,
  data: {
    invoiceContent: string | null,  // 提取的开票内容，无法提取时为 null
    invoiceAmount: number | null     // 提取的发票金额，无法提取时为 null
  }
}

// Failure
{
  success: false,
  error: string  // 错误信息，如 "OCR 服务认证失败" / "文件无法读取" / "识别失败"
}
```

**Preload exposure**:
```javascript
ocrRecognize: (filePath) => ipcRenderer.invoke('ocr-recognize', filePath)
```

**Main handler logic**:
1. Read `app.getPath('userData')/user.config.json` to get credentials
2. Read PDF file as Base64
3. Call `tencentcloud-sdk-nodejs-ocr` VatInvoiceOCR
4. Extract `invoiceContent` and `invoiceAmount` from response
5. Return structured result

---

### 2. `ocr-config-load` — 加载 OCR 配置

**Direction**: Renderer → Main → Renderer

**Request**: No parameters

**Response**:

```javascript
// Success
{
  success: true,
  data: {
    provider: string,     // 'tencent'
    secretId: string,     // 可能为空
    secretKey: string,    // 可能为空
    autoOcr: boolean      // 自动 OCR 开关状态
  }
}

// Config file not found — return defaults
{
  success: true,
  data: {
    provider: 'tencent',
    secretId: '',
    secretKey: '',
    autoOcr: false
  }
}
```

**Preload exposure**:
```javascript
loadOcrConfig: () => ipcRenderer.invoke('ocr-config-load')
```

---

### 3. `ocr-config-save` — 保存 OCR 配置

**Direction**: Renderer → Main → Renderer

**Request**:

```javascript
{
  provider: string,     // 'tencent'
  secretId: string,     // 非空
  secretKey: string,    // 非空
  autoOcr: boolean      // 自动 OCR 开关状态
}
```

**Response**:

```javascript
// Success
{
  success: true
}

// Failure
{
  success: false,
  error: string  // 如 "保存配置失败"
}
```

**Preload exposure**:
```javascript
saveOcrConfig: (config) => ipcRenderer.invoke('ocr-config-save', config)
```

**Main handler logic**:
1. Validate `secretId` and `secretKey` are non-empty
2. Write config object to `app.getPath('userData')/user.config.json` via `fs-extra` (`writeJson`)
3. Return success/failure

---

## Preload API Summary

New methods added to `window.electronAPI`:

```javascript
contextBridge.exposeInMainWorld('electronAPI', {
  // ... existing methods ...
  ocrRecognize: (filePath) => ipcRenderer.invoke('ocr-recognize', filePath),
  loadOcrConfig: () => ipcRenderer.invoke('ocr-config-load'),
  saveOcrConfig: (config) => ipcRenderer.invoke('ocr-config-save', config),
});
```

## Error Codes

| Error | Source | User-facing message |
|-------|--------|-------------------|
| Config file missing (userData) | `ocr-config-load` | (silent, return defaults) |
| Config file write error (userData) | `ocr-config-save` | "保存配置失败" |
| Credentials missing | `ocr-recognize` | "OCR 服务未配置，请先前往设置页面配置" |
| File read error | `ocr-recognize` | "文件读取失败: {filePath}" |
| Auth failure (SDK) | `ocr-recognize` | "OCR 服务认证失败，请检查密钥配置" |
| API error (SDK) | `ocr-recognize` | "OCR 识别失败: {error.message}" |
| Parse error | `ocr-recognize` | (silent, return null fields) |
