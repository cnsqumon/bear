# Bear 发票批量重命名

跨平台轻量桌面程序，用于发票批量重命名和实报金额分配。

## 功能

- **批量导入**：选择多个 PDF 发票文件，在表格中展示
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

## 开发

```bash
# 安装依赖
npm install

# 启动 Next.js 开发服务器
npm run dev

# 在另一个终端启动 Electron
npm run electron:dev
```

## 构建

```bash
# 构建静态导出
npm run build

# 打包桌面应用
npm run package        # 当前平台
npm run package:win    # Windows
npm run package:mac    # macOS
```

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
│   ├── allocationHandler.js   # 分配算法
│   ├── zipHandler.js          # ZIP 打包
│   ├── sanitizeHandler.js     # 文件名清理
│   └── fileHandler.js         # 文件验证
└── package.json
```
