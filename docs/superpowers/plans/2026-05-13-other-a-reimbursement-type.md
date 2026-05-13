# 其他A 报销类型适配 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 新增“其他A”为可选报销类型，并将 AI 境外账单 ZIP 文件名中的固定“其他”改为“其他A”。

**Architecture:** 报销类型候选值目前由前端设置页和 Tauri 配置各维护一份常量，本次保持现有结构，只同步追加新候选项。普通导出继续使用用户配置/选择的报销类型；AI 境外账单导出路径有独立 ZIP 命名模板，需要把固定类型文案改为“其他A”。

**Tech Stack:** Next.js/React、Ant Design、Tauri Rust、Cargo test。

---

## File Structure

- Modify: `src/components/SettingsPage.jsx`
  - Responsibility: 设置页“常用报销类型”的前端候选项来源。
  - Change: 在 `ALL_REIMBURSEMENT_TYPES` 中追加 `'其他A'`。

- Modify: `src-tauri/src/config.rs`
  - Responsibility: Tauri 后端用户配置结构和默认报销类型。
  - Change: 在 `ALL_REIMBURSEMENT_TYPES` 中追加 `"其他A"`，让新用户/默认配置包含该类型。

- Modify: `src-tauri/src/zip_export.rs`
  - Responsibility: ZIP 导出文件名和内部文件名生成。
  - Change: 在 `export_foreign_zip` 的 `base_zip_name` 中把固定 `其他` 改为 `其他A`；不改普通导出逻辑。

---

### Task 1: Add `其他A` to selectable reimbursement types

**Files:**
- Modify: `src/components/SettingsPage.jsx:8-11`
- Modify: `src-tauri/src/config.rs:8-11`

- [ ] **Step 1: Write the failing test by adding a focused source check command**

Run this command before changing code:

```bash
grep -RIn "其他A" src/components/SettingsPage.jsx src-tauri/src/config.rs
```

Expected: command exits with status `1` and prints no matches, proving the new type is not wired yet.

- [ ] **Step 2: Update the frontend selectable list**

Change `src/components/SettingsPage.jsx:8-11` to:

```jsx
const ALL_REIMBURSEMENT_TYPES = [
  '采购费', '通讯费', '团建费', '交通费', '差旅费',
  '招待费', '快递费', '服务费', '推广费', '其他', '其他A',
];
```

- [ ] **Step 3: Update the Tauri default config list**

Change `src-tauri/src/config.rs:8-11` to:

```rust
const ALL_REIMBURSEMENT_TYPES: &[&str] = &[
    "采购费", "通讯费", "团建费", "交通费", "差旅费",
    "招待费", "快递费", "服务费", "推广费", "其他", "其他A",
];
```

- [ ] **Step 4: Verify the new selectable type appears in both lists**

Run:

```bash
grep -RIn "其他A" src/components/SettingsPage.jsx src-tauri/src/config.rs
```

Expected: output contains one match in `src/components/SettingsPage.jsx` and one match in `src-tauri/src/config.rs`.

- [ ] **Step 5: Run Rust tests for config regressions**

Run:

```bash
cargo test --manifest-path src-tauri/Cargo.toml
```

Expected: all tests pass.

- [ ] **Step 6: Commit**

```bash
git add src/components/SettingsPage.jsx src-tauri/src/config.rs
git commit -m "feat: add other-a reimbursement type"
```

---

### Task 2: Rename AI foreign bill ZIP category from `其他` to `其他A`

**Files:**
- Modify: `src-tauri/src/zip_export.rs:246-251`

- [ ] **Step 1: Write the failing test by locating the current fixed category**

Run:

```bash
grep -RIn '"{}-其他-{}"' src-tauri/src/zip_export.rs
```

Expected: output contains `src-tauri/src/zip_export.rs` with the current fixed AI foreign bill ZIP category.

- [ ] **Step 2: Update AI foreign bill ZIP base name**

Change `src-tauri/src/zip_export.rs:246-251` to:

```rust
    let sanitized_name = sanitize_file_name(&params.name);
    let base_zip_name = format!(
        "{}-其他A-{}",
        sanitized_name,
        format_amount(params.total_cny)
    );
```

- [ ] **Step 3: Verify old fixed category no longer exists in AI foreign export**

Run:

```bash
! grep -RIn '"{}-其他-{}"' src-tauri/src/zip_export.rs
```

Expected: command exits successfully with no output.

- [ ] **Step 4: Verify the new fixed category exists**

Run:

```bash
grep -RIn '"{}-其他A-{}"' src-tauri/src/zip_export.rs
```

Expected: output contains `src-tauri/src/zip_export.rs` with the new format string.

- [ ] **Step 5: Run Rust tests for export regressions**

Run:

```bash
cargo test --manifest-path src-tauri/Cargo.toml
```

Expected: all tests pass.

- [ ] **Step 6: Commit**

```bash
git add src-tauri/src/zip_export.rs
git commit -m "fix: use other-a category for foreign bill export"
```

---

### Task 3: Final verification

**Files:**
- Verify only; no expected source changes.

- [ ] **Step 1: Check changed files**

Run:

```bash
git status --short
```

Expected: clean working tree after the task commits, or only intentionally uncommitted files if the implementer has not committed.

- [ ] **Step 2: Verify all target strings**

Run:

```bash
grep -RIn "其他A" src/components/SettingsPage.jsx src-tauri/src/config.rs src-tauri/src/zip_export.rs
```

Expected: output contains matches in all three target files.

- [ ] **Step 3: Run package-level validation**

Run:

```bash
npm run lint
```

Expected: lint passes, or if the repository has no lint script, npm reports the script is missing; in that case record that no frontend lint script is configured and continue with Rust tests.

- [ ] **Step 4: Run Rust test suite**

Run:

```bash
cargo test --manifest-path src-tauri/Cargo.toml
```

Expected: all tests pass.

- [ ] **Step 5: Manual UI check for settings**

Start the app with the repository's normal development command:

```bash
npm run dev
```

Expected: the dev server starts. Open the app, go to Settings, and confirm “其他A” appears under “常用报销类型” and can be checked/unchecked. Stop the dev server after the check.

---

## Self-Review

- Spec coverage: The plan covers the approved scope: frontend settings selectable type, Tauri default config, and AI foreign bill ZIP fixed category rename. Ordinary export naming is intentionally unchanged because it already follows selected/configured reimbursement type data.
- Placeholder scan: No TBD/TODO/fill-in-later placeholders remain.
- Type consistency: Existing string-list constants stay as arrays/slices of strings; `export_foreign_zip` remains a string format change only, with no data model or API changes.
