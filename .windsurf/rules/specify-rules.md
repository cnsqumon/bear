# bear Development Guidelines

Auto-generated from all feature plans. Last updated: 2026-02-07

## Active Technologies
- JavaScript (ES2020+) + Electron 28+, Next.js 14+ (App Router, static export), Ant Design 5+, TailwindCSS 3+, tencentcloud-sdk-nodejs-ocr (002-ocr-recognition)
- Local file (`config/ocr.config.js`) for OCR configuration persistence (002-ocr-recognition)
- Local JSON file (`app.getPath('userData')/ocr.config.json`) for OCR configuration persistence (002-ocr-recognition)
- Local JSON file (`app.getPath('userData')/user.config.json`) for OCR configuration persistence (002-ocr-recognition)
- JavaScript (ES2020+) + Electron 28+, Next.js 14+ (App Router), Ant Design 5+, TailwindCSS 3+, archiver 7+, fs-extra 11+ (003-feature-optimization)
- 本地文件系统 — `app.getPath('userData')/user.config.json` 存储用户配置 (003-feature-optimization)
- JavaScript (ES2020+) for Electron/Next.js; Python 3.9+ for PaddleOCR bridge scrip + Electron 28+, Next.js 14+, Ant Design 5+, TailwindCSS 3+, PaddleOCR (Python), PyInstaller (004-paddleocr-migration)
- User config via `app.getPath('userData')/user.config.json` (fs-extra) (004-paddleocr-migration)

- JavaScript (ES2020+) + Electron (latest stable), Next.js 14+, Ant Design 5+, TailwindCSS 3+, archiver (ZIP 生成), fs-extra (001-invoice-batch-rename)

## Project Structure

```text
src/
tests/
```

## Commands

npm test && npm run lint

## Code Style

JavaScript (ES2020+): Follow standard conventions

## Recent Changes
- 004-paddleocr-migration: Added JavaScript (ES2020+) for Electron/Next.js; Python 3.9+ for PaddleOCR bridge scrip + Electron 28+, Next.js 14+, Ant Design 5+, TailwindCSS 3+, PaddleOCR (Python), PyInstaller
- 003-feature-optimization: Added JavaScript (ES2020+) + Electron 28+, Next.js 14+ (App Router), Ant Design 5+, TailwindCSS 3+, archiver 7+, fs-extra 11+
- 002-ocr-recognition: Added JavaScript (ES2020+) + Electron 28+, Next.js 14+ (App Router, static export), Ant Design 5+, TailwindCSS 3+, tencentcloud-sdk-nodejs-ocr


<!-- MANUAL ADDITIONS START -->
<!-- MANUAL ADDITIONS END -->
