# Tasks: 发票批量重命名桌面程序

**Input**: Design documents from `/specs/001-invoice-batch-rename/`
**Prerequisites**: plan.md (required), spec.md (required), research.md, data-model.md, contracts/

**Tests**: Not explicitly requested in spec — test tasks omitted.

**Organization**: Tasks are grouped by user story to enable independent implementation and testing of each story.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (e.g., US1, US2, US3)
- Include exact file paths in descriptions

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Project initialization, Electron + Next.js scaffold, shared config

- [x] T001 Initialize project with `package.json`, install dependencies: next@14+, react, react-dom, antd@5+, tailwindcss@3+, fs-extra, archiver, electron, electron-builder in `package.json`
- [x] T002 Configure Next.js with App Router and static export mode in `next.config.js`
- [x] T003 [P] Configure TailwindCSS and PostCSS in `tailwind.config.js` and `postcss.config.js`
- [x] T004 [P] Create global styles with Ant Design and TailwindCSS integration in `src/app/globals.css`
- [x] T005 [P] Create root layout with Ant Design ConfigProvider in `src/app/layout.js`

**Checkpoint**: Project scaffolding complete — `npm run dev` starts Next.js successfully

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Electron main process, preload bridge, and shared utilities that ALL user stories depend on

**⚠️ CRITICAL**: No user story work can begin until this phase is complete

- [x] T006 Implement Electron main process (expanded to include allocate and export-zip IPC handlers since static export doesn't support API routes) with BrowserWindow (nodeIntegration=false, contextIsolation=true), IPC handlers for `select-files` (PDF filter), `select-directory`, and `open-file` (shell.openPath) in `main/main.js`
- [x] T007 Implement preload script (expanded to include allocate and exportZip IPC methods) exposing `electronAPI.selectFiles()`, `electronAPI.selectDirectory()`, `electronAPI.openFile(filePath)` via contextBridge in `main/preload.js`
- [x] T008 [P] Implement file name sanitization utility (replace `/\:*?"<>|` with `_`, merge consecutive underscores, trim spaces/dots) in `utils/sanitizeHandler.js`
- [x] T009 [P] Implement file validation utility (check file exists, is .pdf, path validation) in `utils/fileHandler.js`
- [x] T010 [P] Implement frontend utility functions (amount formatting to 2 decimal places, amount validation, UUID generation) in `src/lib/utils.js`
- [x] T011 Add npm scripts for dev mode (`dev`, `electron:dev`), build (`build`), and packaging (`package`, `package:win`, `package:mac`) in `package.json`

**Checkpoint**: Foundation ready — Electron launches, loads Next.js page, IPC bridge functional

---

## Phase 3: User Story 1 - 导入发票文件并手动填写信息 (Priority: P1) 🎯 MVP

**Goal**: 用户可以批量选择 PDF 发票文件，在可编辑表格中填写开票内容和发票金额，点击文件名打开文件，表格下方实时显示合计金额。

**Independent Test**: 选择多个 PDF 文件 → 表格显示文件名 → 手动填写开票内容和金额 → 点击文件名打开 PDF → 合计金额实时更新

### Implementation for User Story 1

- [x] T012 [P] [US1] Create InvoiceTable component with Ant Design Table: columns for fileName (clickable link), invoiceContent (editable Input), invoiceAmount (editable InputNumber), reimbursementAmount (read-only); support batch data via props; emit onChange for edits in `src/components/InvoiceTable.jsx`
- [x] T013 [P] [US1] Create SummaryBar component displaying total invoice amount (computed from invoice list prop), auto-updating on data change in `src/components/SummaryBar.jsx`
- [x] T014 [US1] Implement open-file (via IPC in main.js instead of API route, since static export): validate filePath exists and is .pdf, call shell.openPath via IPC, return `{ success, error }` in `src/app/api/open-file/route.js`
- [x] T015 [US1] Implement main page with state management: "选择文件" button calling electronAPI.selectFiles(), invoice list state (id, filePath, fileName, invoiceContent, invoiceAmount, reimbursementAmount), wire InvoiceTable and SummaryBar components, handle file name click to call /api/open-file in `src/app/page.js`
- [x] T016 [US1] Add input validation for invoiceAmount (must be positive number, max 2 decimal places) and invoiceContent (non-empty string) with Ant Design form validation feedback in `src/components/InvoiceTable.jsx`

**Checkpoint**: User Story 1 fully functional — select PDFs, fill info, open files, see totals

---

## Phase 4: User Story 2 - 自动分配实报金额 (Priority: P2)

**Goal**: 用户输入目标实报金额，系统通过贪心+DP混合算法自动分配每张发票的实报金额，满足所有约束条件。

**Independent Test**: 填写多张发票金额 → 输入目标实报金额 → 点击"计算" → 验证分配结果满足约束（不超额、合计相等、至多一张部分使用、尽量用满）

### Implementation for User Story 2

- [x] T017 [US2] Implement allocation algorithm in `utils/allocationHandler.js`: (1) convert amounts to integer cents; (2) greedy-first: sort invoices descending, select full invoices until remaining target < next invoice; (3) if greedy exact match, return; (4) if gap remains, find one invoice to partially use; (5) if greedy suboptimal (waste > 0 and not covered by partial), fallback to DP at yuan-level precision to find optimal subset; (6) DP backtrack to identify selected invoices; (7) assign partial amount to one invoice to cover exact remainder in cents; (8) return AllocationResult per data-model.md
- [x] T018 [US2] Implement allocate (via IPC in main.js instead of API route, since static export): parse request body (targetAmount, invoices[]), validate targetAmount >= 0 and <= sum of invoiceAmounts, validate all invoiceAmounts > 0, call allocationHandler, return `{ success, data: AllocationResult }` or `{ success: false, error }` in `src/app/api/allocate/route.js`
- [x] T019 [US2] Create AllocationPanel component with Ant Design: InputNumber for target amount, "计算" Button, "确认" Button (disabled until allocation done); on "计算" click validate all invoices have content+amount filled, call /api/allocate, update parent state with results; show error messages via Ant Design message in `src/components/AllocationPanel.jsx`
- [x] T020 [US2] Integrate AllocationPanel into main page: pass invoice list and setter to AllocationPanel, update reimbursementAmount in invoice state from allocation response, display updated values in InvoiceTable reimbursementAmount column in `src/app/page.js`

**Checkpoint**: User Story 2 fully functional — allocation computes correctly, table updates with results

---

## Phase 5: User Story 3 - 确认并导出 ZIP 压缩包 (Priority: P3)

**Goal**: 用户确认分配后导出 ZIP，ZIP 内文件按规则重命名，ZIP 文件名含合计金额，文件名冲突自动添加序号。

**Independent Test**: 完成分配 → 点击"确认" → 选择输出目录 → 验证 ZIP 文件名格式 `xx-xx-${合计发票金额}（实报${合计实报金额}）.zip`，ZIP 内部文件名格式 `${开票内容}-${发票金额}（实报${实报金额}）.pdf`，内容与原文件一致，同名 ZIP 自动添加 `(1)` 后缀

### Implementation for User Story 3

- [x] T021 [US3] Implement ZIP handler in `utils/zipHandler.js`: (1) generate ZIP file name `xx-xx-${totalInvoiceAmount}（实报${totalReimbursement}）.zip`; (2) check outputDir for name conflict, auto-append `(N)` suffix if exists; (3) use archiver to create ZIP stream; (4) for each invoice: read original PDF via fs-extra, add to ZIP with sanitized name `${invoiceContent}-${invoiceAmount}（实报${reimbursementAmount}）.pdf` using sanitizeHandler; (5) finalize ZIP and return ExportResult per data-model.md
- [x] T022 [US3] Implement export-zip (via IPC in main.js instead of API route, since static export): parse request body (outputDir, invoices[], totalInvoiceAmount, totalReimbursement), validate outputDir exists and writable, validate all invoices have filePath/content/amounts and reimbursementAmount > 0, call zipHandler, return `{ success, data: ExportResult }` or `{ success: false, error }` in `src/app/api/export-zip/route.js`
- [x] T023 [US3] Wire "确认" button in AllocationPanel: on click, check allocation is done (else show warning), call electronAPI.selectDirectory(), if cancelled do nothing, else call /api/export-zip with filtered invoices (reimbursementAmount > 0) and totals, show success message with ZIP file path or error message via Ant Design message in `src/components/AllocationPanel.jsx`

**Checkpoint**: All user stories functional — full flow from import → fill → allocate → export ZIP

---

## Phase 6: Polish & Cross-Cutting Concerns

**Purpose**: Edge cases, UX improvements, cross-platform validation

- [x] T024 [P] Add edge case handling: invoiceAmount <= 0 or non-numeric input validation with clear error messages in `src/components/InvoiceTable.jsx`
- [x] T025 [P] Add loading states: spinner during allocation calculation and ZIP export in `src/components/AllocationPanel.jsx`
- [x] T026 [P] Add empty state UI: show placeholder when no files selected in `src/app/page.js`
- [x] T027 Handle large file sets (100+ invoices): ensure table renders performantly with Ant Design virtual scroll if needed in `src/components/InvoiceTable.jsx`
- [x] T028 Create README.md with project description, setup instructions, build commands, and feature overview in `README.md`
- [ ] T029 Run quickstart.md manual verification checklist on both macOS and Windows

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: No dependencies — can start immediately
- **Foundational (Phase 2)**: Depends on Setup completion — BLOCKS all user stories
- **User Story 1 (Phase 3)**: Depends on Foundational (Phase 2)
- **User Story 2 (Phase 4)**: Depends on User Story 1 (needs invoice table and state management)
- **User Story 3 (Phase 5)**: Depends on User Story 2 (needs allocation results)
- **Polish (Phase 6)**: Depends on all user stories being complete

### User Story Dependencies

- **User Story 1 (P1)**: Can start after Foundational (Phase 2) — No dependencies on other stories
- **User Story 2 (P2)**: Depends on US1 (needs invoice data in state and table UI to display results)
- **User Story 3 (P3)**: Depends on US2 (needs allocation results to determine which invoices to export)

### Within Each User Story

- Models/utilities before API routes
- API routes before UI components that call them
- UI components before page integration
- Core implementation before validation/edge cases

### Parallel Opportunities

- T003, T004, T005 can run in parallel (different config files)
- T008, T009, T010 can run in parallel (different utility files)
- T012, T013 can run in parallel (different components)
- T024, T025, T026 can run in parallel (different files, independent improvements)

---

## Parallel Example: User Story 1

```text
# Launch parallel component creation:
Task T012: "Create InvoiceTable component in src/components/InvoiceTable.jsx"
Task T013: "Create SummaryBar component in src/components/SummaryBar.jsx"

# Then sequential integration:
Task T014: "Implement open-file API route" (needs IPC from Phase 2)
Task T015: "Implement main page" (needs T012, T013, T014)
Task T016: "Add input validation" (needs T012)
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Complete Phase 1: Setup
2. Complete Phase 2: Foundational (CRITICAL — blocks all stories)
3. Complete Phase 3: User Story 1
4. **STOP and VALIDATE**: Test file selection, table editing, file opening, total display
5. Demo if ready

### Incremental Delivery

1. Complete Setup + Foundational → Foundation ready
2. Add User Story 1 → Test independently → Demo (MVP!)
3. Add User Story 2 → Test allocation algorithm → Demo
4. Add User Story 3 → Test ZIP export → Demo (Feature complete!)
5. Polish phase → Edge cases, performance, README

### Key Technical Risks

1. **Allocation algorithm performance**: DP at yuan-level for large amounts — mitigated by greedy-first strategy
2. **Electron + Next.js static export**: Ensure API routes work in Electron context — validate in Phase 2
3. **Cross-platform file naming**: Chinese characters in ZIP file names — validate with archiver on both OS

---

## Notes

- [P] tasks = different files, no dependencies
- [Story] label maps task to specific user story for traceability
- Each user story should be independently completable and testable
- Commit after each task or logical group
- Stop at any checkpoint to validate story independently
- Total tasks: 29
