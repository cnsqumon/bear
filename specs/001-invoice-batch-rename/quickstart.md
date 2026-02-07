# Quickstart: 发票批量重命名桌面程序

**Feature Branch**: `001-invoice-batch-rename`
**Date**: 2026-02-07

## Prerequisites

- Node.js 18+ installed
- npm or yarn installed
- Git (for branch management)

## Setup

```bash
# 切换到功能分支
git checkout 001-invoice-batch-rename

# 安装依赖
npm install

# 新增依赖（如尚未安装）
npm install archiver
```

## Development

```bash
# 启动 Next.js 开发服务器
npm run dev

# 在另一个终端启动 Electron（指向 localhost）
npm run electron:dev
```

## Build & Package

```bash
# 构建 Next.js 静态导出
npm run build

# 打包 Electron 应用
npm run package        # 当前平台
npm run package:win    # Windows
npm run package:mac    # macOS
```

## Key Files for This Feature

| File | Purpose |
|------|---------|
| `src/app/page.js` | 主页面：发票表格 + 控制面板 |
| `src/components/InvoiceTable.jsx` | 可编辑发票表格（Ant Design Table） |
| `src/components/AllocationPanel.jsx` | 目标金额输入 + 计算/确认按钮 |
| `src/components/SummaryBar.jsx` | 合计金额显示 |
| `src/app/api/allocate/route.js` | 分配算法 API |
| `src/app/api/export-zip/route.js` | ZIP 导出 API |
| `src/app/api/open-file/route.js` | 打开文件 API |
| `utils/allocationHandler.js` | 动态规划分配算法核心 |
| `utils/zipHandler.js` | ZIP 打包逻辑 |
| `utils/sanitizeHandler.js` | 文件名清理 |
| `utils/fileHandler.js` | 文件操作工具 |
| `main/main.js` | Electron 主进程（IPC、对话框） |
| `main/preload.js` | IPC 桥接（selectFiles, selectDirectory, openFile） |

## Testing

```bash
# 运行单元测试
npm test

# 重点测试分配算法
npm test -- --testPathPattern=allocationHandler
```

## Manual Verification Checklist

1. [ ] 点击"选择文件"可打开文件对话框，仅显示 .pdf 文件
2. [ ] 选择多个 PDF 后表格正确显示文件名
3. [ ] 可在表格中编辑开票内容和发票金额
4. [ ] 点击文件名可用系统默认程序打开 PDF
5. [ ] 表格下方合计金额随编辑实时更新
6. [ ] 输入目标金额并点击"计算"后，实报列正确填充
7. [ ] 分配结果满足所有约束（不超额、合计相等、至多一张部分使用）
8. [ ] 点击"确认"弹出目录选择框
9. [ ] ZIP 文件正确生成，文件名格式正确
10. [ ] ZIP 内部文件命名格式正确，内容与原文件一致
11. [ ] 同名 ZIP 自动添加序号后缀
12. [ ] Windows 和 macOS 上均可正常运行
