# 报销助手

跨平台轻量桌面程序，用于发票批量重命名和实报金额分配。

## 功能

- **批量导入**：选择多个 PDF 发票文件，在表格中展示
- **自动 OCR 识别**：导入文件时自动使用本地 pdfplumber 识别发票内容、金额和开票日期，无需网络、无需 API 密钥
- **手动填写**：填写每张发票的开票内容、发票金额和开票日期，点击文件名可打开原文件确认
- **餐饮发票过期预警**：月差等于 3 或到了跨年票的次年 1 月时标黄；月差大于 3 或已过次年 1 月时标红，并在导入识别到过期票时弹窗提醒。日期只预警，不限制金额分配或导出。
- **餐饮发票识别**：任一明细的税收分类含「餐饮服务」，或项目名含「餐饮服务」或为「餐饮费」「餐饮餐费」「餐费」，即识别为餐饮；表格中的开票内容统一显示为「餐饮服务」。
- **餐饮发票票种校验**：销售方名称含「杭州」的餐饮普票自动通过。销售方名称不含「杭州」或无法识别时，须核对原票并在表格中确认。明确为非普票的餐饮票不能计算或导出。
- **智能分配**：输入目标实报金额，优先使用近过期餐饮发票，再用分精度 01 背包 DP 精确分配剩余额度
- **ZIP 导出**：将符合条件的发票重命名后打包为 ZIP 文件，导出后自动清理列表；可选导出后删除磁盘源文件
- **境外账单**：AI 服务境外账单识别与 ZIP 打包导出（美元金额 + 汇率换算）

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

> **注意**：开发模式同样依赖已编译的 `src-tauri/resources/ocr_bridge` 可执行文件。
> 每次修改 `scripts/ocr_bridge.py` 后都需要重新编译并复制，否则运行的仍是旧版本。

```bash
# 安装 Node.js 依赖
npm install

# 编译 OCR bridge 并复制到资源目录（首次或修改 ocr_bridge.py 后必须执行）
.venv/bin/pip install nuitka
.venv/bin/python pyinstaller/build_ocr_bridge.py
mkdir -p src-tauri/resources
cp extraResources/ocr_bridge src-tauri/resources/

# 启动 Tauri 开发模式（自动启动 Next.js + Tauri 窗口）
npm run tauri:dev
```

## 构建

### 本地构建

```bash
# 打包 OCR 可执行文件（需在目标平台上执行，使用 Nuitka 编译）
.venv/bin/pip install nuitka
.venv/bin/python pyinstaller/build_ocr_bridge.py

# 复制 OCR bridge 到 Tauri 资源目录
mkdir -p src-tauri/resources
cp extraResources/ocr_bridge src-tauri/resources/

# 构建桌面应用（自动完成 Next.js 构建 + Rust 编译 + 打包）
npm run tauri:build
```

### 自动化构建（GitHub Actions）

项目配置了 GitHub Actions 自动化构建，支持 macOS（Apple Silicon / Intel）和 Windows：

#### 手动触发构建
1. 进入 GitHub 项目的 **Actions** 页面
2. 选择 **Build Bear App** 工作流
3. 点击 **Run workflow**
4. 选择构建平台：
   - `all`: 同时构建 macOS Apple Silicon、macOS Intel 和 Windows 版本
   - `mac`: 仅构建 macOS Apple Silicon（arm64）版本
   - `mac-intel`: 仅构建 macOS Intel（x86_64）版本
   - `win`: 仅构建 Windows 版本

#### 发布与在线更新

首次发布前，按 [Tauri 更新签名指南](https://v2.tauri.app/plugin/updater/#signing-updates)在仓库外生成并备份一对密钥：

```bash
(umask 077; npm run tauri -- signer generate --write-keys "$HOME/.tauri/bear.key")
```

在 GitHub 仓库的 **Settings → Secrets and variables → Actions** 配置：

- **Variables**：`TAURI_UPDATER_PUBLIC_KEY` 填公钥文件内容。
- **Secrets**：`TAURI_SIGNING_PRIVATE_KEY` 填私钥文件内容；若设了密码，再填 `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`。

不要提交或更换这把私钥。已安装的客户端只信任其对应的公钥。普通手动构建不需要这组配置，也不启用在线更新。

推送递增的 `vX.Y.Z` 标签后，三平台构建全部成功才发 GitHub Release。例如：

```bash
git tag v2.5.0
git push origin v2.5.0
```

Release 提供两份 macOS DMG、Windows x64 NSIS 安装包和签名更新包。`latest.json` 记录各平台的更新地址和签名，版本与标签一致。

旧客户端须先手动安装第一版支持在线更新的安装包。以后在客户端点 **设置 → 检查更新 → 下载并安装**；安装前会校验签名，安装后重启。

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
│   │   ├── InvoiceTable.jsx   # 发票列表（含日期列、行色标记）
│   │   ├── AllocationPanel.jsx# 实报金额分配 + 导出
│   │   ├── SettingsPage.jsx   # 设置页
│   │   ├── SummaryBar.jsx     # 汇总栏
│   │   └── ForeignBillTab.jsx # AI 境外账单标签页
│   └── lib/
│       ├── api.js             # Tauri invoke 桥接
│       └── utils.js           # isCatering / monthDiff / isValidDate 等工具函数
├── scripts/
│   └── ocr_bridge.py          # PDF 文本提取 Python bridge 脚本
├── pyinstaller/               # PyInstaller 打包配置
├── extraResources/            # 打包后的 OCR 可执行文件
└── package.json
```
