# Tasks: 腾讯云 OCR 替换为 PaddleOCR

**Input**: Design documents from `/specs/004-paddleocr-migration/`
**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/

**Tests**: Not explicitly requested in spec. No test tasks generated.

**Organization**: Tasks are grouped by user story to enable independent implementation and testing of each story.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (e.g., US1, US2, US3)
- Include exact file paths in descriptions

---

## Phase 1: Setup

**Purpose**: Create new files and install dependencies needed by all user stories

- [x] T001 Create PaddleOCR Python bridge script in scripts/ocr_bridge.py — accepts PDF file path as CLI arg, uses PP-Structure KIE to extract invoiceContent and invoiceAmount, outputs JSON to stdout. Use pdf2image to convert PDF first page to image. Handle errors with non-zero exit codes per contracts/ipc-contracts.md
- [x] T002 Remove `tencentcloud-sdk-nodejs-ocr` dependency from package.json

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Core backend changes that MUST be complete before ANY user story UI work can begin

**⚠️ CRITICAL**: No user story work can begin until this phase is complete

- [x] T003 Rewrite utils/ocrHandler.js — replace Tencent Cloud API call with `child_process.execFile()` calling the PaddleOCR bridge executable. Use `app.isPackaged` to resolve executable path (dev: `scripts/ocr_bridge.py` via `python`; prod: `process.resourcesPath/ocr_bridge`). Add `.exe` suffix on Windows. Set 30s timeout. Parse stdout JSON. Return `{ invoiceContent, invoiceAmount }` on success, `{ invoiceContent: null, invoiceAmount: null }` on failure. Log stderr to console
- [x] T004 Modify utils/configHandler.js — remove `provider`, `secretId`, `secretKey`, `autoOcr` from `DEFAULT_CONFIG`. Keep only `name` and `reimbursementTypes`. Existing config files with old fields will be naturally ignored via spread merge

**Checkpoint**: Backend OCR engine replaced. `ocrHandler.recognize(filePath)` now calls local PaddleOCR. Config no longer contains OCR fields.

---

## Phase 3: User Story 1 — 文件导入时自动 OCR 识别 (Priority: P1) 🎯 MVP

**Goal**: 文件导入后系统自动逐张识别发票，提取内容和金额，无需手动触发

**Independent Test**: 选择若干张标准增值税发票 PDF 导入，验证发票内容和金额在导入完成后自动提取填入

### Implementation for User Story 1

- [x] T005 [US1] Modify main/main.js — simplify `ocr-recognize` IPC handler: remove config check (`isConfigured`), directly call `recognize(filePath)` from ocrHandler.js, return result per IPC contract. Remove `ocr-config-load` and `ocr-config-save` handlers that reference OCR-specific fields (keep config load/save but they now return simplified config)
- [x] T006 [US1] Modify main/preload.js — remove `loadOcrConfig` and `saveOcrConfig` from `contextBridge.exposeInMainWorld()`. Keep `ocrRecognize`. Add new `loadConfig` and `saveConfig` methods if renaming is desired, or keep existing names with simplified payloads
- [x] T007 [US1] Modify src/app/page.js — remove `OcrButton` import and `<OcrButton>` JSX from render. Remove `ocrButtonRef`. In `handleSelectFiles`, after adding new invoices to state, implement inline auto-OCR logic: filter invoices where `invoiceContent === '' && invoiceAmount === null`, loop through them calling `window.electronAPI.ocrRecognize(filePath)` sequentially, update each invoice's `invoiceContent` and `invoiceAmount` in state as results arrive. Show progress (第 N/M 张) via message or inline indicator. Handle errors gracefully (set null for failed invoices, continue batch). For append imports (FR-012), only OCR new invoices that lack results
- [x] T008 [US1] Delete src/components/OcrButton.jsx — this component is no longer needed since OCR triggers automatically on file import

**Checkpoint**: User Story 1 complete. File import triggers auto-OCR. No manual OCR button. Progress displayed. Failures don't block batch.

---

## Phase 4: User Story 2 — 简化设置页面与主页 (Priority: P2)

**Goal**: 设置页面移除所有 OCR 相关配置项，主页移除 OCR 按钮（已在 US1 完成）

**Independent Test**: 打开设置页面确认无任何 OCR 配置项；打开主页确认无 OCR 按钮；导入文件后确认 OCR 自动执行

### Implementation for User Story 2

- [x] T009 [US2] Modify src/components/SettingsPage.jsx — remove OCR provider select, SecretId input, SecretKey input, and autoOcr toggle switch. Keep only name input and reimbursementTypes configuration. Update `loadOcrConfig`/`saveOcrConfig` calls to match simplified config (no OCR fields). Remove any OCR-related state variables and validation logic

**Checkpoint**: User Story 2 complete. Settings page shows only name and reimbursement types. No OCR config UI anywhere.

---

## Phase 5: User Story 3 — 内嵌 PaddleOCR 可执行文件 (Priority: P3)

**Goal**: PaddleOCR Python 脚本通过 PyInstaller 打包为独立可执行文件，随 Electron 应用分发

**Independent Test**: 在全新机器（无 Python 环境）上安装应用，导入发票文件，验证 OCR 自动识别正常工作

### Implementation for User Story 3

- [x] T010 [US3] Create pyinstaller/build_ocr_bridge.py — PyInstaller spec file for `--onefile` build of scripts/ocr_bridge.py. Include PaddleOCR model files and poppler binaries as data files. Configure for cross-platform (separate builds on macOS and Windows)
- [x] T011 [US3] Modify package.json — add electron-builder `extraResources` configuration to include the PyInstaller-built `ocr_bridge` executable (platform-specific: `ocr_bridge` for macOS, `ocr_bridge.exe` for Windows) in the packaged app's resources directory
- [x] T012 [US3] Verify utils/ocrHandler.js production path resolution — ensure `app.isPackaged` branch correctly resolves to `path.join(process.resourcesPath, 'ocr_bridge')` with platform-specific `.exe` suffix. Test that error message "OCR 引擎不可用：可执行文件缺失" is shown when executable is missing

**Checkpoint**: User Story 3 complete. PyInstaller config ready. Electron packaging includes OCR executable. Users on fresh machines can use OCR without Python.

---

## Phase 6: Polish & Cross-Cutting Concerns

**Purpose**: Cleanup and improvements that affect multiple user stories

- [x] T013 [P] Remove all Tencent Cloud OCR references from codebase — search for `tencentcloud`, `VatInvoiceOCR`, `SecretId`, `SecretKey` across all files and remove any remaining references
- [x] T014 [P] Update README.md — document PaddleOCR migration, new development prerequisites (Python 3.9+, PaddleOCR, poppler), and updated build/package instructions
- [x] T015 Run quickstart.md validation — follow quickstart.md steps end-to-end on macOS to verify complete workflow works

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: No dependencies — can start immediately
- **Foundational (Phase 2)**: Depends on T001 (bridge script must exist before ocrHandler can call it)
- **User Story 1 (Phase 3)**: Depends on Phase 2 completion (ocrHandler and configHandler must be updated)
- **User Story 2 (Phase 4)**: Depends on Phase 2 (configHandler updated). Can run in parallel with US1
- **User Story 3 (Phase 5)**: Depends on T001 (bridge script) and T003 (ocrHandler path resolution). Can run in parallel with US1/US2
- **Polish (Phase 6)**: Depends on all user stories being complete

### User Story Dependencies

- **User Story 1 (P1)**: Depends on Phase 2. Core MVP — delivers auto-OCR on import
- **User Story 2 (P2)**: Depends on Phase 2. Independent of US1 (UI cleanup only). Can run in parallel with US1
- **User Story 3 (P3)**: Depends on T001 + T003. Independent of US1/US2 (packaging only). Can run in parallel

### Within Each User Story

- Backend changes before frontend changes
- IPC handler (main.js) before preload bridge before page.js
- Core implementation before cleanup/deletion

### Parallel Opportunities

- T001 and T002 can run in parallel (different files)
- T003 and T004 can run in parallel (different files)
- US1 (Phase 3) and US2 (Phase 4) can run in parallel after Phase 2
- US3 (Phase 5) can run in parallel with US1/US2 after T001+T003
- T013 and T014 can run in parallel (different files)

---

## Parallel Example: After Phase 2

```text
# These can all start simultaneously after Phase 2:
Stream A (US1): T005 → T006 → T007 → T008
Stream B (US2): T009
Stream C (US3): T010 → T011 → T012
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Complete Phase 1: Setup (T001, T002)
2. Complete Phase 2: Foundational (T003, T004)
3. Complete Phase 3: User Story 1 (T005–T008)
4. **STOP and VALIDATE**: Import PDF invoices, verify auto-OCR works
5. Demo/test if ready

### Incremental Delivery

1. Setup + Foundational → Backend ready
2. Add User Story 1 → Auto-OCR on import works → **MVP!**
3. Add User Story 2 → Settings page cleaned up
4. Add User Story 3 → PyInstaller packaging for distribution
5. Polish → Cleanup and documentation

---

## Notes

- [P] tasks = different files, no dependencies
- [Story] label maps task to specific user story for traceability
- Each user story is independently completable and testable
- Commit after each task or logical group
- Stop at any checkpoint to validate story independently
- Development mode uses `python scripts/ocr_bridge.py` directly; production uses PyInstaller executable
- US3 (PyInstaller packaging) can be deferred if only developing/testing locally
