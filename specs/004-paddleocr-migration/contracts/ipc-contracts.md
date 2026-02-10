# IPC Contracts: 腾讯云 OCR 替换为 PaddleOCR

**Branch**: `004-paddleocr-migration` | **Date**: 2026-02-10

## Overview

本项目使用 Electron IPC（而非 REST API）作为前端与后端的通信机制。以下定义所有受影响的 IPC channel 契约。

## Modified Channels

### `ocr-recognize`

OCR 识别单张发票。**实现变更**：从调用腾讯云 API 改为调用内嵌 PaddleOCR 可执行文件。

**Channel**: `ocr-recognize`  
**Direction**: Renderer → Main (invoke/handle)  
**Preload bridge**: `window.electronAPI.ocrRecognize(filePath)`

**Request**:
```typescript
// 参数
filePath: string  // PDF 文件的绝对路径
```

**Response (success)**:
```json
{
  "success": true,
  "data": {
    "invoiceContent": "办公用品、打印纸",
    "invoiceAmount": 1234.56
  }
}
```

**Response (识别失败但非错误)**:
```json
{
  "success": true,
  "data": {
    "invoiceContent": null,
    "invoiceAmount": null
  }
}
```

**Response (error)**:
```json
{
  "success": false,
  "error": "OCR 引擎不可用：可执行文件缺失"
}
```

**Error codes**:
| Scenario | error message |
|----------|--------------|
| 可执行文件缺失 | "OCR 引擎不可用：可执行文件缺失" |
| 进程超时 (>30s) | "OCR 识别超时" |
| 进程崩溃 | "OCR 识别失败: {stderr}" |
| 文件读取失败 | "文件读取失败: {filePath}" |

**Changes from current**:
- 不再检查 `isConfigured(config)`（无需 API 密钥）
- 不再有 `AuthFailure` 错误码
- 新增可执行文件缺失和超时错误

---

### `ocr-config-load`

加载用户配置。**变更**：返回的配置不再包含 OCR 相关字段。

**Channel**: `ocr-config-load`  
**Direction**: Renderer → Main (invoke/handle)  
**Preload bridge**: `window.electronAPI.loadOcrConfig()`

**Response (success)**:
```json
{
  "success": true,
  "data": {
    "name": "张三",
    "reimbursementTypes": ["采购费", "通讯费", "交通费"]
  }
}
```

**Changes from current**:
- 返回数据不再包含 `provider`, `secretId`, `secretKey`, `autoOcr` 字段
- Channel 名称保持不变以减少变更范围（可考虑后续重命名为 `config-load`）

---

### `ocr-config-save`

保存用户配置。**变更**：不再接收 OCR 相关字段。

**Channel**: `ocr-config-save`  
**Direction**: Renderer → Main (invoke/handle)  
**Preload bridge**: `window.electronAPI.saveOcrConfig(config)`

**Request**:
```json
{
  "name": "张三",
  "reimbursementTypes": ["采购费", "通讯费", "交通费"]
}
```

**Response (success)**:
```json
{
  "success": true
}
```

**Changes from current**:
- 不再接收 `provider`, `secretId`, `secretKey`, `autoOcr` 字段

## Removed Channels

无。所有现有 channel 保留，仅修改行为。

## Unchanged Channels

| Channel | Description |
|---------|-------------|
| `select-files` | 文件选择对话框 |
| `select-directory` | 目录选择对话框 |
| `open-file` | 打开文件 |
| `allocate` | 金额分配 |
| `export-zip` | 导出 ZIP |

## Python Bridge Script Contract

### `ocr_bridge` executable

**调用方式**: `child_process.execFile()`  
**输入**: 命令行参数 `<pdf_file_path>`  
**输出**: stdout JSON  
**超时**: 30 秒  

**CLI interface**:
```bash
# macOS
./ocr_bridge /path/to/invoice.pdf

# Windows
ocr_bridge.exe C:\path\to\invoice.pdf
```

**stdout (success)**:
```json
{"invoiceContent": "办公用品、打印纸", "invoiceAmount": 1234.56}
```

**stdout (识别失败)**:
```json
{"invoiceContent": null, "invoiceAmount": null}
```

**Exit codes**:
| Code | Meaning |
|------|---------|
| 0 | 成功（包括识别失败返回 null） |
| 1 | 文件不存在或无法读取 |
| 2 | PaddleOCR 模型加载失败 |
| 3 | PDF 转图片失败 |
| 非零 | 其他未预期错误 |

**stderr**: 错误详情（用于调试日志，不展示给用户）
