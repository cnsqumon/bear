# Quickstart: OCR 发票识别

**Feature**: `002-ocr-recognition`
**Date**: 2026-02-09

## Prerequisites

- Node.js 18+
- yarn (already configured in project)
- 腾讯云账号，已开通 OCR 服务，获取 SecretId 和 SecretKey

## Setup

### 1. Install OCR SDK dependency

```bash
yarn add tencentcloud-sdk-nodejs-ocr
```

### 2. OCR 配置文件说明

OCR 配置文件自动存储在 Electron 用户数据目录（`app.getPath('userData')/user.config.json`）：
- macOS: `~/Library/Application Support/报销助手/user.config.json`
- Windows: `%APPDATA%/报销助手/user.config.json`

无需手动创建，应用首次保存配置时自动生成。文件格式：

```json
{
  "provider": "tencent",
  "secretId": "",
  "secretKey": "",
  "autoOcr": false
}
```

## New Files to Create

| File | Layer | Purpose |
|------|-------|---------|
| `utils/ocrHandler.js` | Server-side utility | OCR SDK 调用和结果解析 |
| `utils/configHandler.js` | Server-side utility | OCR 配置读写（userData 目录） |
| `src/components/OcrButton.jsx` | UI component | OCR 识别按钮 + loading 浮层 |
| `src/components/SettingsPage.jsx` | UI component | 设置页面（OCR 配置 + 自动 OCR 开关） |

## Existing Files to Modify

| File | Change |
|------|--------|
| `main/main.js` | 新增 3 个 IPC handler: `ocr-recognize`, `ocr-config-load`, `ocr-config-save` |
| `main/preload.js` | 新增 3 个 API: `ocrRecognize`, `loadOcrConfig`, `saveOcrConfig` |
| `src/app/page.js` | 新增 OCR 按钮、loading 浮层、设置页面导航、自动 OCR 逻辑 |
| `package.json` | 新增 `tencentcloud-sdk-nodejs-ocr` 依赖 |

## Development Workflow

```bash
# 1. Start Next.js dev server
yarn dev

# 2. In another terminal, start Electron
yarn electron:dev

# 3. Test flow:
#    a. Go to Settings page, fill in SecretId/SecretKey, save
#    b. Return to main page, select PDF invoice files
#    c. Click "OCR 识别" button
#    d. Verify loading overlay shows progress
#    e. Verify invoice content and amount are filled in
```

## Key Implementation Notes

1. **IPC-only backend**: Since `next.config.js` uses `output: 'export'`, API routes are NOT available in production. All server-side logic MUST go through IPC handlers in `main/main.js`.

2. **PDF Base64**: Read PDF files with `fs.readFileSync(filePath)` and convert to Base64 string. Pass to VatInvoiceOCR with `IsPdf: true`.

3. **Config file path**: Use `path.join(app.getPath('userData'), 'user.config.json')` in both dev and production. This path is consistent across environments and managed by Electron.

4. **Loading overlay**: Use Ant Design `Spin` or custom modal overlay with `position: fixed` covering the entire viewport. Display progress text like "正在识别第 2/10 张...".

5. **Page navigation**: Use React state to toggle between main page and settings page (single-page approach), preserving invoice list state. Avoid Next.js routing to keep state in memory.
