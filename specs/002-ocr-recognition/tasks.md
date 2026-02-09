# Tasks: OCR 发票识别

**Input**: Design documents from `/specs/002-ocr-recognition/`
**Prerequisites**: plan.md (required), spec.md (required), research.md, data-model.md, contracts/ipc-contracts.md, quickstart.md

**Tests**: No test tasks generated (not requested in feature specification).

**Organization**: Tasks are grouped by user story to enable independent implementation and testing of each story.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (e.g., US1, US2, US3)
- Include exact file paths in descriptions

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Install dependencies and create shared utility modules

- [ ] T001 Add `tencentcloud-sdk-nodejs-ocr` dependency in `package.json`
- [ ] T002 [P] Create config handler module in `utils/configHandler.js` — read/write `user.config.json` from `app.getPath('userData')` via `fs-extra` (`readJson`/`writeJson`), return defaults if file missing
- [ ] T003 [P] Create OCR handler module in `utils/ocrHandler.js` — initialize `tencentcloud-sdk-nodejs-ocr` client, call `VatInvoiceOCR` with PDF Base64, extract `invoiceContent` (from `Items[*].Name` joined by `、`, fallback `VatInvoiceInfos` `"货物或应税劳务、服务名称"`) and `invoiceAmount` (from `VatInvoiceInfos` `"小写金额"` stripped `¥`, fallback `"合计金额"`)

**Checkpoint**: Utility modules ready — IPC handlers can now be built on top of them

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Register IPC channels and expose preload APIs — MUST complete before ANY user story UI work

**⚠️ CRITICAL**: No user story work can begin until this phase is complete

- [ ] T004 Register `ocr-config-load` IPC handler in `main/main.js` — invoke `configHandler.loadConfig()`, return `{ success, data }` per IPC contract
- [ ] T005 Register `ocr-config-save` IPC handler in `main/main.js` — validate `secretId`/`secretKey` non-empty, invoke `configHandler.saveConfig()`, return `{ success }` or `{ success: false, error }` per IPC contract
- [ ] T006 Register `ocr-recognize` IPC handler in `main/main.js` — read config, read PDF as Base64 via `fs.readFileSync`, invoke `ocrHandler.recognize()`, return `{ success, data: { invoiceContent, invoiceAmount } }` or `{ success: false, error }` per IPC contract
- [ ] T007 Expose 3 new methods in `main/preload.js` — add `ocrRecognize`, `loadOcrConfig`, `saveOcrConfig` to `contextBridge.exposeInMainWorld('electronAPI', ...)`

**Checkpoint**: Foundation ready — all 3 IPC channels functional, preload API exposed. User story UI implementation can now begin.

---

## Phase 3: User Story 2 — OCR 服务设置页面 (Priority: P2) 🎯 MVP prerequisite

**Goal**: 用户可在设置页面配置 OCR 服务商、密钥和自动 OCR 开关，配置持久化保存

**Independent Test**: 进入设置页面 → 填写 SecretId/SecretKey → 开启自动 OCR → 保存 → 重新进入设置页面验证回显

> **Note**: Although P2 in spec, this story is implemented first because it is a functional prerequisite for US1 (OCR recognition requires configured credentials).

### Implementation for User Story 2

- [ ] T008 [US2] Create settings page component in `src/components/SettingsPage.jsx` — Ant Design Form with: OCR 服务商 Select (仅腾讯云), SecretId Input, SecretKey Input.Password, 自动 OCR 识别 Switch (default off), 保存 Button; on mount call `window.electronAPI.loadOcrConfig()` to populate form; on save validate non-empty keys then call `window.electronAPI.saveOcrConfig(values)`, show success/error message via `antd.message`
- [ ] T009 [US2] Add page navigation state and settings entry in `src/app/page.js` — add `currentPage` state (`'main'` | `'settings'`), render `SettingsPage` when `currentPage === 'settings'`, add settings icon/button in header to switch to settings page, pass `onBack` callback to return to main page preserving invoice list state

**Checkpoint**: Settings page fully functional — config persists across app restarts, auto-OCR toggle saved

---

## Phase 4: User Story 1 — OCR 识别自动填写发票信息 (Priority: P1) 🎯 MVP

**Goal**: 用户可手动或自动触发 OCR 识别，系统逐一识别缺少信息的发票并回填，全屏 loading 浮层显示进度

**Independent Test**: 选择若干 PDF 发票文件 → 留空部分字段 → 点击"OCR 识别" → 验证 loading 浮层显示进度 → 验证结果回填 → 开启自动 OCR 后再次选择文件验证自动触发

### Implementation for User Story 1

- [ ] T010 [US1] Create OCR button and loading overlay component in `src/components/OcrButton.jsx` — "OCR 识别" Button (Ant Design); full-screen loading overlay (`position: fixed`, `z-index: 9999`, semi-transparent backdrop) with `Spin` and progress text "正在识别第 X/N 张..."; overlay blocks all user interaction; props: `invoices`, `onOcrComplete(updatedInvoices)`, `onError(message)`
- [ ] T011 [US1] Implement OCR recognition logic in `src/components/OcrButton.jsx` — on click: (1) call `loadOcrConfig` to check config, show message if unconfigured; (2) filter invoices where `invoiceContent === ''` or `invoiceAmount` is null; (3) if none, show "所有发票信息已完整，无需识别"; (4) show overlay, sequentially call `window.electronAPI.ocrRecognize(filePath)` for each, update progress counter; (5) respect existing non-empty fields (only fill empty ones); (6) on complete, close overlay, show summary "识别完成：成功 X 张，失败 Y 张"; (7) call `onOcrComplete` with updated invoices
- [ ] T012 [US1] Integrate OcrButton into main page in `src/app/page.js` — add `<OcrButton>` next to "选择文件" button, pass `invoices` and `onOcrComplete` handler that updates invoice state via `setInvoices`
- [ ] T013 [US1] Implement auto-OCR trigger in `src/app/page.js` — after `handleSelectFiles` completes and invoices are loaded: check config via `loadOcrConfig()`, if `autoOcr === true` and OCR configured, automatically trigger the same OCR flow as manual button (reuse OcrButton logic via ref or shared function); if `autoOcr === true` but unconfigured, show message "请先前往设置页面配置 OCR 服务"

**Checkpoint**: Core OCR feature fully functional — both manual and auto modes work, loading overlay displays progress, results fill in correctly

---

## Phase 5: User Story 3 — 主页面与设置页面之间的导航 (Priority: P3)

**Goal**: 用户可在主页面和设置页面之间自由切换，页面状态保持不变

**Independent Test**: 在主页面选择文件 → 切换到设置页面 → 返回主页面 → 验证发票列表数据保持不变

### Implementation for User Story 3

- [ ] T014 [US3] Polish navigation UX in `src/app/page.js` — ensure settings icon/button is visually clear (e.g., Ant Design `SettingOutlined` icon), add page transition (optional subtle animation), verify invoice list state preservation on round-trip navigation
- [ ] T015 [US3] Add back navigation in `src/components/SettingsPage.jsx` — add "返回" button or breadcrumb at top of settings page, call `onBack` prop to return to main page

**Checkpoint**: All user stories independently functional — navigation smooth, state preserved

---

## Phase 6: Polish & Cross-Cutting Concerns

**Purpose**: Edge case handling, error resilience, and UX improvements

- [ ] T016 [P] Handle edge case: invalid PDF files in `utils/ocrHandler.js` — catch SDK errors for non-invoice PDFs, return `{ invoiceContent: null, invoiceAmount: null }` with descriptive error
- [ ] T017 [P] Handle edge case: expired/invalid API keys in `utils/ocrHandler.js` — detect `AuthFailure` error code from SDK, return specific error message "OCR 服务认证失败，请检查密钥配置"
- [ ] T018 [P] Handle edge case: app close during OCR in `src/components/OcrButton.jsx` — use cleanup ref to abort loop if component unmounts, preserve already-filled results
- [ ] T019 Validate amount parsing robustness in `utils/ocrHandler.js` — handle `¥` prefix, comma separators, whitespace in amount strings; return `null` if parse fails (don't fill invalid data)
- [ ] T020 Run quickstart.md validation — follow quickstart steps end-to-end on dev environment, verify all flows work

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: No dependencies — can start immediately
- **Foundational (Phase 2)**: Depends on Setup completion — BLOCKS all user stories
- **User Story 2 (Phase 3)**: Depends on Foundational — settings page needed before OCR can be configured
- **User Story 1 (Phase 4)**: Depends on Foundational + User Story 2 (needs configured credentials)
- **User Story 3 (Phase 5)**: Depends on Foundational — can run in parallel with US1/US2 but navigation is already partially built in US2 (T009)
- **Polish (Phase 6)**: Depends on all user stories being complete

### User Story Dependencies

- **User Story 2 (P2)**: Can start after Foundational (Phase 2) — No dependencies on other stories. Implemented first as functional prerequisite.
- **User Story 1 (P1)**: Depends on US2 being complete (needs settings page to configure OCR credentials). Core value delivery.
- **User Story 3 (P3)**: Navigation scaffolding created in US2 (T009). Phase 5 polishes it. Can be done after US2.

### Within Each User Story

- IPC handlers (Phase 2) before UI components
- Config/settings (US2) before OCR recognition (US1)
- Core implementation before edge case handling (Phase 6)

### Parallel Opportunities

- T002 and T003 can run in parallel (different files: `configHandler.js` and `ocrHandler.js`)
- T016, T017, T018 can run in parallel (different concerns in different files)
- US3 (Phase 5) can run in parallel with US1 (Phase 4) after US2 is complete

---

## Parallel Example: Phase 1 Setup

```text
# These two tasks can run in parallel (different files):
T002: Create config handler in utils/configHandler.js
T003: Create OCR handler in utils/ocrHandler.js
```

## Parallel Example: Phase 6 Polish

```text
# These three tasks can run in parallel (different concerns):
T016: Handle invalid PDF edge case in utils/ocrHandler.js
T017: Handle expired API keys in utils/ocrHandler.js
T018: Handle app close during OCR in src/components/OcrButton.jsx
```

---

## Implementation Strategy

### MVP First (US2 → US1)

1. Complete Phase 1: Setup (T001–T003)
2. Complete Phase 2: Foundational IPC (T004–T007)
3. Complete Phase 3: User Story 2 — Settings page (T008–T009)
4. Complete Phase 4: User Story 1 — OCR recognition (T010–T013)
5. **STOP and VALIDATE**: Test both manual and auto OCR flows end-to-end
6. Deploy/demo if ready

### Incremental Delivery

1. Setup + Foundational → IPC channels ready
2. Add US2 (Settings) → Test config persistence → Functional settings page
3. Add US1 (OCR Recognition) → Test manual + auto modes → **MVP complete!**
4. Add US3 (Navigation polish) → Test round-trip navigation
5. Add Polish → Edge cases handled, production-ready

---

## Notes

- [P] tasks = different files, no dependencies
- [Story] label maps task to specific user story for traceability
- US2 is implemented before US1 despite lower priority because it is a functional prerequisite (OCR needs configured credentials)
- Each user story should be independently completable and testable
- Commit after each task or logical group
- Stop at any checkpoint to validate story independently
