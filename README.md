# 报销助手

跨平台轻量桌面程序，用于发票批量重命名和实报金额分配。

## 功能

- **批量导入**：选择多个 PDF 发票文件，在表格中展示
- **自动 OCR 识别**：导入文件时自动使用本地 PaddleOCR 识别发票内容和金额，无需网络、无需 API 密钥
- **手动填写**：填写每张发票的开票内容和发票金额，点击文件名可打开原文件确认
- **智能分配**：输入目标实报金额，系统自动分配（贪心 + 动态规划算法）
- **ZIP 导出**：将符合条件的发票重命名后打包为 ZIP 文件

## 技术栈

- **桌面框架**：Electron
- **前端框架**：Next.js 14+ (App Router, 静态导出)
- **UI 组件**：Ant Design 5+
- **样式**：TailwindCSS 3+
- **ZIP 打包**：archiver
- **文件操作**：fs-extra
- **PDF 文本提取**：pdfplumber（直接提取电子发票 PDF 内嵌文本，无需 OCR）

## 开发

### 前置依赖

- Node.js 18+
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

# 启动 Next.js 开发服务器
npm run dev

# 在另一个终端启动 Electron
npm run electron:dev
```

## 构建

### 本地构建

```bash
# 构建静态导出
npm run build

# 打包 OCR 可执行文件（需在目标平台上执行）
.venv/bin/pip install pyinstaller
.venv/bin/python pyinstaller/build_ocr_bridge.py

# 打包桌面应用
npm run package        # 当前平台
npm run package:win    # Windows
npm run package:mac    # macOS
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
git tag v1.3.0
git push origin v1.3.0
```

#### 构建产物
- **macOS**: `报销助手-{version}-arm64.dmg`
- **Windows**: `报销助手-Setup-{version}.exe`

构建完成后会自动创建 GitHub Release 并上传安装包。

## 项目结构

```
bear/
├── main/                  # Electron 主进程
│   ├── main.js            # 窗口创建、IPC 注册
│   └── preload.js         # IPC 桥接
├── src/
│   ├── app/               # Next.js 页面
│   │   └── page.js        # 主页面
│   ├── components/        # UI 组件
│   │   ├── InvoiceTable.jsx
│   │   ├── AllocationPanel.jsx
│   │   └── SummaryBar.jsx
│   └── lib/
│       └── utils.js       # 前端工具函数
├── utils/                 # 后端工具模块
│   ├── ocrHandler.js          # OCR 识别（调用 PaddleOCR）
│   ├── configHandler.js       # 用户配置
│   ├── allocationHandler.js   # 分配算法
│   ├── zipHandler.js          # ZIP 打包
│   ├── sanitizeHandler.js     # 文件名清理
│   └── fileHandler.js         # 文件验证
├── scripts/
│   └── ocr_bridge.py          # PaddleOCR Python bridge 脚本
├── pyinstaller/               # PyInstaller 打包配置
├── extraResources/            # 打包后的 OCR 可执行文件
└── package.json
```
