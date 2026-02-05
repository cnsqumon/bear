# Implementation Plan: [FEATURE]

**Branch**: `[###-feature-name]` | **Date**: [DATE] | **Spec**: [link]
**Input**: Feature specification from `/specs/[###-feature-name]/spec.md`

**Note**: This template is filled in by the `/speckit.plan` command. See `.specify/templates/commands/plan.md` for the execution workflow.

## Summary

[Extract from feature spec: primary requirement + technical approach from research]

## Technical Context

<!--
  ACTION REQUIRED: Replace the content in this section with the technical details
  for the project. The structure here is presented in advisory capacity to guide
  the iteration process.
-->

**Language/Version**: TypeScript 5.x（前端）、Node.js 20.x（Electron 主进程与后端）  
**Primary Dependencies**: Electron、React 18、Ant Design、Tailwind CSS、fs-extra（如需新增框架，必须在此说明原因并经评审同意）  
**Storage**: [如适用，说明具体方案，例如本地文件、SQLite 等；默认首选简单、可靠的本地存储方案]  
**Testing**: [例如 Vitest/Jest、Playwright 等；必须能覆盖 Electron 主/渲染进程与 Node.js 后端的关键路径]  
**Target Platform**: Electron 桌面端（macOS / Windows / Linux）  
**Project Type**: Desktop app（Electron + React 单应用，除非宪法经正式修订）  
**Performance Goals**: [domain-specific, e.g., 1000 req/s, 10k lines/sec, 60 fps or NEEDS CLARIFICATION]  
**Constraints**: [domain-specific, e.g., <200ms p95, <100MB memory, offline-capable or NEEDS CLARIFICATION]  
**Scale/Scope**: [domain-specific, e.g., 10k users, 1M LOC, 50 screens or NEEDS CLARIFICATION]

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

在开始本特性之前，计划文档必须对以下问题给出清晰、可验证的回答（引用自《bear 宪法》）：

1. **技术栈一致性（MUST）**  
   - 是否完全遵守以下约束：桌面端使用 Electron；前端使用 React + TypeScript，
     UI 组件库为 Ant Design，样式方案为 Tailwind CSS；后端与文件操作使用
     Node.js + fs-extra（或其内部封装）？  
   - 如有任何偏离，是否在本节中列出，并在 PR 中触发相应的宪法修订或例外审批？

2. **结构与职责划分（MUST）**  
   - 是否在本 plan 的 “Project Structure” 小节中清晰区分：
     - Electron 主进程；
     - 渲染进程（React 前端）；
     - 可能存在的独立 Node.js 后端服务？  
   - 是否避免了不必要的跨进程耦合，并为必要的 IPC/HTTP 契约预留设计空间？

3. **测试与可观测性（MUST）**  
   - 本特性的最小可行测试集是什么（单元 / 集成 / 端到端）？  
   - 是否在 `tasks.md` 中存在覆盖关键路径（文件操作、跨进程通信等）的测试与日志任务？

4. **破坏性影响与迁移（SHOULD）**  
   - 是否会引入破坏性 API 或数据结构变更？  
   - 如是，`spec.md` 与本 plan 是否描述了迁移/回滚策略，并在 PR 中明确标注？

任一问题回答为“否”或“未明确”时，本节必须记录原因，并在进入实现前通过评审解决。

## Project Structure

### Documentation (this feature)

```text
specs/[###-feature]/
├── plan.md              # This file (/speckit.plan command output)
├── research.md          # Phase 0 output (/speckit.plan command)
├── data-model.md        # Phase 1 output (/speckit.plan command)
├── quickstart.md        # Phase 1 output (/speckit.plan command)
├── contracts/           # Phase 1 output (/speckit.plan command)
└── tasks.md             # Phase 2 output (/speckit.tasks command - NOT created by /speckit.plan)
```

### Source Code (repository root)
<!--
  ACTION REQUIRED: Replace the placeholder tree below with the concrete layout
  for this feature。下面的结构已按 bear（轻量发票PDF批量处理工具）项目的默认目录
  预填：在为具体特性编写 plan 时，应基于此结构标注本特性实际涉及的模块/文件，并删减
  与本特性无关的部分。
-->

```text
bear/
├── src/                               # 项目核心源码目录
│   ├── main/                          # Electron 主进程
│   │   ├── index.ts                   # 主进程入口
│   │   ├── ipc/                       # IPC 通信封装
│   │   ├── native/                    # 原生能力桥接（更新、对话框等）
│   │   ├── business/                  # 主进程业务逻辑
│   │   └── utils/                     # 主进程工具函数（日志、fs-extra 封装等）
│   ├── renderer/                      # 渲染进程（React UI）
│   │   ├── index.tsx                  # 渲染进程入口
│   │   ├── App.tsx                    # 根组件
│   │   ├── components/                # 通用与业务组件
│   │   ├── hooks/                     # 自定义 Hooks（含 IPC/用户数据封装）
│   │   ├── pages/                     # 页面级组件
│   │   ├── router/                    # 前端路由
│   │   ├── store/                     # 状态管理
│   │   ├── styles/                    # 样式（Tailwind）
│   │   ├── types/                     # 渲染进程专用类型
│   │   └── utils/                     # 渲染进程工具函数
│   ├── common/                        # 主/渲染进程公共模块
│   │   ├── types/                     # 全局共享类型（如用户数据模型）
│   │   └── constants/                 # 全局常量（配置键、IPC 通道名等）
│   └── backend/                       # 独立 Node.js 服务（如存在）
│       ├── index.ts                   # 独立服务入口
│       ├── services/                  # 后端业务服务
│       └── utils/                     # 后端工具函数（含 fs-extra 封装）
├── test/                              # 自动化测试
│   ├── unit/                          # 单元测试（main/renderer/common/backend）
│   └── integration/                   # 集成测试（IPC 通信、文件操作等）
├── config/                            # 项目配置（tsconfig、Tailwind、Electron 打包等）
├── build/                             # 构建相关资源（图标、脚本）
├── scripts/                           # 备份/回滚等脚本
├── logs/                              # 日志目录
├── dist/                              # 构建输出目录
└── ...                                # 其他根级文件（package.json、README.md 等）
```

**Structure Decision**: [Document the selected structure and reference the real
directories captured above]

## Complexity Tracking

> **Fill ONLY if Constitution Check has violations that must be justified**

| Violation | Why Needed | Simpler Alternative Rejected Because |
|-----------|------------|-------------------------------------|
| [e.g., 4th project] | [current need] | [why 3 projects insufficient] |
| [e.g., Repository pattern] | [specific problem] | [why direct DB access insufficient] |
