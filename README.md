# 报销助手

跨平台轻量桌面程序，用于发票批量重命名和实报金额分配。

## 功能

- **批量导入**：选择多个 PDF 发票文件，在表格中展示
- **自动 OCR 识别**：导入文件时自动使用本地 PaddleOCR 识别发票内容和金额，无需网络、无需 API 密钥
- **手动填写**：填写每张发票的开票内容和发票金额，点击文件名可打开原文件确认
- **智能分配**：输入目标实报金额，系统自动分配（贪心 + 动态规划算法）
- **ZIP 导出**：将符合条件的发票重命名后打包为 ZIP 文件

## 技术栈

- **桌面框架**：Tauri 2
- **后端语言**：Rust
- **前端框架**：Next.js 14+ (App Router, 静态导出)
- **UI 组件**：Ant Design 5+
- **样式**：TailwindCSS 3+
- **PDF 文本提取**：pdfplumber（Python，通过子进程调用）

## 开发

### 前置依赖

- Node.js 18+
- Rust (stable)（通过 [rustup](https://rustup.rs/) 安装）
- Python 3.9+（开发时 PDF 文本提取需要）

```bash
# 创建 Python 虚拟环境并安装依赖
python3 -m venv .venv
.venv/bin/pip install pdfplumber
```

### 启动开发环境

```bash
# 安装 Node.js 依赖
npm install

# 启动 Tauri 开发模式（自动启动 Next.js + Tauri 窗口）
npm run tauri:dev
```

## 构建

### 本地构建

```bash
# 打包 OCR 可执行文件（需在目标平台上执行）
.venv/bin/pip install pyinstaller
.venv/bin/python pyinstaller/build_ocr_bridge.py

# 复制 OCR bridge 到 Tauri 资源目录
mkdir -p src-tauri/resources
cp extraResources/ocr_bridge src-tauri/resources/

# 构建桌面应用（自动完成 Next.js 构建 + Rust 编译 + 打包）
npm run tauri:build
```

### 自动化构建（GitHub Actions）

项目配置了 GitHub Actions 自动化构建，支持 macOS 和 Windows 双平台：

#### 手动触发构建
1. 进入 GitHub 项目的 **Actions** 页面
2. 选择 **Build Bear App** 工作流
3. 点击 **Run workflow**
4. 选择构建平台：
   - `all`: 同时构建 macOS 和 Windows 版本
   - `mac`: 仅构建 macOS 版本
   - `win`: 仅构建 Windows 版本

#### 自动发布构建
推送版本标签时自动构建并发布：
```bash
git tag v2.0.0
git push origin v2.0.0
```

#### 构建产物
- **macOS**: `.dmg` 安装包
- **Windows**: `.exe` 安装包

构建完成后会自动创建 GitHub Release 并上传安装包。

## 项目结构

```
bear/
├── src-tauri/                 # Tauri 后端（Rust）
│   ├── src/
│   │   ├── main.rs            # 入口
│   │   ├── lib.rs             # Tauri 命令注册
│   │   ├── allocate.rs        # 实报金额分配算法
│   │   ├── config.rs          # 用户配置管理
│   │   ├── ocr.rs             # OCR/PDF 文本提取（调用 Python）
│   │   └── zip_export.rs      # ZIP 打包导出
│   ├── Cargo.toml
│   └── tauri.conf.json
├── src/
│   ├── app/                   # Next.js 页面
│   │   └── page.js            # 主页面
│   ├── components/            # UI 组件
│   │   ├── InvoiceTable.jsx
│   │   ├── AllocationPanel.jsx
│   │   ├── SettingsPage.jsx
│   │   └── SummaryBar.jsx
│   └── lib/
│       ├── api.js             # Tauri invoke 桥接
│       └── utils.js           # 前端工具函数
├── scripts/
│   └── ocr_bridge.py          # PDF 文本提取 Python bridge 脚本
├── pyinstaller/               # PyInstaller 打包配置
├── extraResources/            # 打包后的 OCR 可执行文件
└── package.json
```
