<!--
Sync Impact Report
- Version change: 1.0.0 → 1.1.0
- Modified principles: 无（仅新增项目目录结构章节与标题补充中文项目名）
- Added sections: 项目目录结构与模块边界
- Removed sections: 无
- Templates requiring updates:
  - ✅ .specify/templates/plan-template.md（Project Structure 小节更新为 bear 统一目录结构）
  - ✅ .specify/templates/spec-template.md（与目录结构无强绑定，保持不变）
  - ✅ .specify/templates/tasks-template.md（Path Conventions 补充 Electron 目录结构说明）
  - ✅ .specify/templates/agent-file-template.md（自动从 plan 提取目录结构）
  - ✅ .specify/templates/checklist-template.md（与目录结构无强绑定）
  - ⚠ .specify/templates/commands/*.md（当前不存在命令模板文件，如后续增加需遵守本宪法）
- Follow-up TODOs:
  - TODO(COMMAND_TEMPLATES): 当新增 /speckit.* 命令模板时，补充与本宪法及项目目录结构一致的约束
-->

# bear 宪法（轻量发票PDF批量处理工具）

## Core Principles

### I. Electron 桌面应用优先

**规则（MUST）**

1. 所有面向用户的桌面客户端必须基于 Electron 实现，不得引入其他桌面 UI 框架
   （如 Qt、JavaFX、原生 Cocoa/Win32 等）作为主要交互层。
2. Electron 主进程与渲染进程的职责必须清晰分离：主进程负责应用生命周期与
   原生能力桥接，渲染进程仅负责 UI 与前端逻辑。
3. 新增桌面功能时，必须优先考虑跨平台（至少 macOS 与 Windows），如无法满足，
   需在设计文档中给出明确约束与后续扩展计划。

**理由**

- 统一的 Electron 桌面框架可以降低多端维护成本。
- 明确的主/渲染进程边界，有助于安全性、稳定性与调试体验。

### II. 统一前端栈：React + TypeScript + Ant Design + Tailwind CSS

**规则（MUST/SHOULD）**

1. 所有前端 UI 必须使用 React + TypeScript 实现，不得混用其他前端框架
   （如 Vue、Angular、Svelte 等）。
2. 组件层优先使用 Ant Design 作为通用 UI 组件库；仅在 Ant Design 无合适组件时，
   才可编写自定义组件，并在设计中说明原因。
3. 样式方案统一使用 Tailwind CSS；禁止再引入全局性的 CSS 框架（如 Bootstrap、MUI），
   可在 Tailwind 基础上抽象复用样式。
4. 所有新代码必须启用 TypeScript 严格模式（或等价配置），避免新增 `any` 洞。

**理由**

- 统一的技术栈可以显著降低心智负担与协作成本。
- Ant Design + Tailwind 组合能够在保证设计一致性的同时，提高开发效率。
- TypeScript 严格模式提升类型安全性，减少运行时错误。

### III. 统一后端栈：Node.js + fs-extra 文件操作

**规则（MUST）**

1. 所有后端逻辑（包括 Electron 主进程中的业务逻辑）必须基于 Node.js 实现，
   禁止在同一项目内引入其他后端运行时（如 Python、Go、Java）承担核心业务。
2. 一切文件系统读写操作必须通过 `fs-extra`（或基于 `fs-extra` 封装的内部模块）
   实现，不得直接使用 Node 内置 `fs` API。
3. 文件操作必须具备错误处理与日志记录，关键路径（如配置、用户数据读写）必须
   有明确的失败回滚或降级策略。

**理由**

- 统一 Node.js 运行时简化部署与调试。
- `fs-extra` 在 `fs` 之上提供了更安全、易用的高级 API，降低实现复杂度与踩坑概率。

### IV. 类型安全、测试与质量（NON-NEGOTIABLE）

**规则（MUST）**

1. 新增或修改的核心逻辑（包括前端关键状态管理、后端业务流程、重要文件操作）
   必须具备可自动化测试的最小覆盖（单元测试或集成测试），并在 `spec.md` /
   `tasks.md` 中显式体现。
2. 不得为规避类型错误而引入无必要的 `any`，如确需使用，必须在代码注释中解释原因。
3. 所有对用户数据有破坏性影响的操作（写入、删除、迁移）必须具备至少一种
   安全网机制（如备份、回滚脚本或双写方案）。

**理由**

- 类型安全与自动化测试是长期可维护性的基础。
- 对文件和数据的保护是桌面应用最核心的责任之一。

### V. 简单、可维护与可观测

**规则（SHOULD/MUST）**

1. 设计和实现必须优先选择最简单可行的方案；如引入复杂模式（例如 CQRS、
   事件总线、大量抽象层），必须在设计文档中给出理由并在评审中通过。
2. 关键路径（启动流程、主功能入口、文件操作）必须具备结构化日志与错误记录，
   便于快速定位问题。
3. 所有跨进程通信（Electron 主进程 ↔ 渲染进程、渲染进程 ↔ Node.js 后端）
   必须通过明确的、可测试的接口（如 IPC 通道或 HTTP/IPC 契约），避免隐式耦合。

**理由**

- 简单的架构更易于演进和交接。
- 可观测性是线上/线下调试和用户支持的前提。

## 技术栈与架构约束

本节对 bear 项目的技术栈与架构约束做出具体、可验证的约定。

1. **桌面端框架**
   - 唯一允许的桌面端框架为 Electron。
   - 新增桌面应用或子应用时，必须复用现有 Electron 基础设施（构建、打包、
     自动更新等），避免重复造轮子。

2. **前端**
   - 前端统一使用 React + TypeScript。
   - UI 组件库统一为 Ant Design，样式方案统一为 Tailwind CSS。
   - 不得同时引入多个通用 UI 组件库；如确需引入第三方组件，应封装为内部组件，
     对外暴露一致风格的 API。

3. **后端与文件操作**
   - 后端统一使用 Node.js（建议 LTS 版本），包含：
     - Electron 主进程业务逻辑；
     - 可能存在的独立 Node 服务。
   - 文件操作统一通过 `fs-extra` 或其内部封装模块完成，禁止直接使用裸 `fs`。

4. **依赖与引入新技术**
   - 引入与上述栈不兼容或重复的框架/库（例如另一套 UI 框架、另一种后端语言）
     属于“架构性变更”，必须通过宪法修订流程，并通常伴随 MAJOR 或 MINOR 版本变更。
   - 新依赖必须在相关 `plan.md` / `spec.md` 中说明用途与替代方案比较。

## 项目目录结构与模块边界

为确保 Electron 主/渲染进程、独立 Node.js 服务与测试/脚本等模块的职责边界清晰，bear
项目采用如下**推荐目录结构**。新特性在 `plan.md` 中如无特别说明，应在此结构基础上扩展：

```text
bear/
├── src/                               # 项目核心源码目录
│   ├── main/                          # Electron 主进程（原则 I：主进程职责边界）
│   │   ├── index.ts                   # 主进程入口（应用生命周期、窗口创建）
│   │   ├── ipc/                       # IPC 通信封装（原则 V：明确跨进程接口）
│   │   ├── native/                    # 原生能力桥接（系统对话框、自动更新等）
│   │   ├── business/                  # 主进程业务逻辑（原则 III：Node.js 后端逻辑）
│   │   └── utils/                     # 主进程工具函数（日志、fs-extra 封装等）
│   ├── renderer/                      # 渲染进程（React UI，对应原则 I/II）
│   ├── common/                        # 主/渲染进程公共模块（类型与常量）
│   └── backend/                       # 独立 Node.js 服务（如存在，对应原则 III）
├── test/                              # 自动化测试（原则 IV：类型安全、测试）
│   ├── unit/                          # 单元测试（main/renderer/common/backend 对应子目录）
│   └── integration/                   # 集成测试（IPC 通信、文件操作等关键路径）
├── config/                            # tsconfig、Tailwind、Electron 打包等配置
├── build/                             # 打包资源（图标、构建脚本）
├── scripts/                           # 备份/回滚等脚本（原则 IV：数据安全）
├── logs/                              # 日志目录（原则 V：可观测性）
├── dist/                              # 构建产物
└── ...                                # 其他根级文件（package.json、README.md 等）
```

**约束（MUST/SHOULD）**

1. 新增源码目录时，必须在 `plan.md` 的 “Project Structure” 小节中说明其与上述结构、
   以及与核心原则（I–V）的关系；如是一次性脚本或实验代码，应放在明确标记的目录下
   （如 `scripts/experimental/`），避免长期污染主结构。
2. 涉及 Electron 主/渲染进程或独立后端的改动，必须在对应目录中落地，不得在无关目录
   中“就近”实现，避免职责混淆。
3. 任何跨模块调用（例如 `renderer` 访问 `backend`、`main` 访问 `common`）必须通过
   明确的契约与类型（如 `src/common/types` 或 IPC/HTTP 契约文件）进行。

**理由**

- 统一、明确的目录结构可以降低认知成本，使新成员能够快速理解系统划分。
- 将结构与核心原则（Electron 边界、统一技术栈、可测试性、可观测性）绑定，有助于在
  评审与重构时快速发现违背架构意图的实现。

## 开发流程与质量门禁

1. **Constitution Check（宪法检查）**
   - 每个特性的 `plan.md` 必须填写 “Constitution Check” 小节，明确回答：
     - 是否完全遵守本宪法中规定的技术栈（Electron、React + TypeScript +
       Ant Design + Tailwind CSS、Node.js + fs-extra）？
     - 是否存在对现有架构或数据的破坏性变更？如有，迁移方案是什么？
   - 在 Phase 0 研究前与 Phase 1 设计完成后，必须各进行一次宪法合规检查。

2. **Spec / Plan / Tasks 一致性**
   - `spec.md` 中的用户故事与需求必须可在上述技术栈下实现；如存在实现不确定性，
     必须在 `plan.md` 中给出技术验证或 PoC 任务。
   - `tasks.md` 中的任务应围绕用户故事组织，并显式包含必要的测试与质量任务，
     尤其是与文件操作和跨进程通信相关的部分。

3. **评审与合规**
   - 所有 PR 在合并前必须由至少一名评审者确认：
     - 未违反本宪法规定的技术栈与架构约束；
     - 已按设计文档落实核心测试与日志。
   - 对宪法的任何例外情况必须在 PR 描述中说明，并指明后续修正计划。

## Governance

1. **优先级**
   - 本宪法对项目的技术栈与开发流程具有最高约束力。
   - 当团队习惯或历史实现与本宪法冲突时，以本宪法为准，除非通过正式修订流程。

2. **修订流程**
   - 任何对核心原则、技术栈约束或治理规则的修改，必须通过 Pull Request 提出，
     并在 PR 中：
     - 说明修改动机与预期收益；
     - 评估对现有代码与用户的影响；
     - 提供迁移或兼容方案（如适用）。
   - 修订必须获得项目主要维护者的一致同意后方可合并。

3. **版本管理（SemVer）**
   - 宪法版本采用语义化版本号 `MAJOR.MINOR.PATCH`：
     - **MAJOR**：对核心原则或技术栈的破坏性变更（例如允许新的后端语言、
       更换桌面框架等）。
     - **MINOR**：新增原则、扩展治理规则或增加新的强制性门禁。
     - **PATCH**：文字澄清、纠错或不改变含义的表述优化。

4. **合规审查**
   - 在重大版本（MAJOR/MINOR）修订后，应对现有主要功能进行一次合规审查，
     评估是否需要重构或迁移以符合最新原则。
   - 可以通过自动化检查（如 lint 规则、CI 任务）逐步将本宪法落地为可执行规则。

**Version**: 1.1.0 | **Ratified**: 2026-02-05 | **Last Amended**: 2026-02-05
