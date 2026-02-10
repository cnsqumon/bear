# Quickstart: 腾讯云 OCR 替换为 PaddleOCR

**Branch**: `004-paddleocr-migration` | **Date**: 2026-02-10

## Prerequisites

### 开发环境

- Node.js 18+
- Python 3.9+
- pip (Python 包管理器)

### Python 依赖安装

```bash
# 安装 PaddleOCR 及其依赖
pip install paddlepaddle paddleocr pdf2image

# 安装 PyInstaller（仅打包时需要）
pip install pyinstaller
```

### 系统依赖

**macOS**:
```bash
# pdf2image 依赖 poppler
brew install poppler
```

**Windows**:
- 下载 poppler for Windows: https://github.com/oschwartz10612/poppler-windows/releases
- 将 `bin/` 目录加入 PATH

## 开发流程

### 1. 验证 Python bridge 脚本

```bash
# 直接运行 Python 脚本测试（开发时无需 PyInstaller）
python scripts/ocr_bridge.py /path/to/test-invoice.pdf
```

预期输出：
```json
{"invoiceContent": "办公用品", "invoiceAmount": 1234.56}
```

### 2. 启动开发环境

```bash
# 终端 1: 启动 Next.js 开发服务器
npm run dev

# 终端 2: 启动 Electron（开发模式直接调用 Python 脚本）
npm run electron:dev
```

### 3. 测试 OCR 功能

1. 在应用中点击"选择文件"，选择若干张 PDF 发票
2. 文件导入后，OCR 应自动触发，显示进度遮罩
3. 识别完成后，发票列表应自动填入内容和金额

### 4. 验证 UI 变更

- 主页：确认无"OCR 识别"按钮
- 设置页：确认无 OCR 服务商、SecretId、SecretKey、自动 OCR 开关

## 打包流程

### 1. 打包 Python bridge 为可执行文件

**macOS**:
```bash
pyinstaller --onefile --name ocr_bridge scripts/ocr_bridge.py
# 产物: dist/ocr_bridge
```

**Windows**:
```bash
pyinstaller --onefile --name ocr_bridge scripts/ocr_bridge.py
# 产物: dist/ocr_bridge.exe
```

### 2. 将可执行文件放入 extraResources

```bash
# macOS
cp dist/ocr_bridge extraResources/ocr_bridge

# Windows
copy dist\ocr_bridge.exe extraResources\ocr_bridge.exe
```

### 3. 打包 Electron 应用

```bash
# macOS
npm run package:mac

# Windows
npm run package:win
```

## 关键文件变更清单

| File | Action | Description |
|------|--------|-------------|
| `scripts/ocr_bridge.py` | NEW | PaddleOCR Python bridge 脚本 |
| `pyinstaller/ocr_bridge.spec` | NEW | PyInstaller 打包配置 |
| `utils/ocrHandler.js` | REWRITE | 替换为 child_process 调用本地可执行文件 |
| `utils/configHandler.js` | MODIFY | 移除 OCR 相关配置字段 |
| `main/main.js` | MODIFY | 简化 OCR IPC handler |
| `main/preload.js` | MODIFY | 移除 OCR config 相关 bridge 方法 |
| `src/app/page.js` | MODIFY | 移除 OcrButton，文件导入后自动触发 OCR |
| `src/components/OcrButton.jsx` | DELETE | 不再需要 |
| `src/components/SettingsPage.jsx` | MODIFY | 移除 OCR 配置项 |
| `package.json` | MODIFY | 移除 tencentcloud-sdk-nodejs-ocr；添加 extraResources 配置 |

## 验证检查清单

- [ ] `python scripts/ocr_bridge.py <invoice.pdf>` 输出正确 JSON
- [ ] 开发模式下文件导入自动触发 OCR
- [ ] 主页无 OCR 按钮
- [ ] 设置页无 OCR 配置项
- [ ] 识别失败不阻塞批量流程
- [ ] 追加导入不重复识别已有结果
- [ ] macOS 打包后 OCR 正常工作
- [ ] Windows 打包后 OCR 正常工作
