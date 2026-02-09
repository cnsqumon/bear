<!--
  Sync Impact Report
  ==================
  Version change: 0.0.0 (new) → 1.0.0
  Modified principles: N/A (initial creation)
  Added sections:
    - Core Principles (7 principles)
    - Technology Stack Constraints
    - Development Workflow
    - Governance
  Removed sections: N/A
  Templates requiring updates:
    - .specify/templates/plan-template.md ✅ no update needed (generic template)
    - .specify/templates/spec-template.md ✅ no update needed (generic template)
    - .specify/templates/tasks-template.md ✅ no update needed (generic template)
    - .specify/templates/checklist-template.md ✅ no update needed (generic template)
    - .specify/templates/agent-file-template.md ✅ no update needed (generic template)
  Follow-up TODOs:
    - OCR AK/SK stored in user local data dir via app.getPath('userData')/user.config.json
-->

# Bear Constitution

## Core Principles

### I. Electron + Next.js Architecture

All application code MUST follow the Electron + Next.js hybrid architecture:
- Electron main process (`main/`) handles window creation, IPC
  registration, and application lifecycle
- Next.js (`src/`) serves as the renderer process, providing both
  frontend pages and API routes
- Preload script (`main/preload.js`) MUST be the sole bridge between
  main and renderer processes; direct Node.js API access from the
  renderer is forbidden
- Next.js static export (`out/`) is the production artifact loaded by
  Electron; `next export` MUST succeed before packaging

### II. API-Route-Only Backend

All backend logic MUST be exposed exclusively through Next.js API
routes (`src/app/api/`):
- Frontend components MUST NOT import server-side modules (fs, path,
  child_process) directly
- Every data mutation or file system operation MUST go through an API
  route endpoint
- API routes MUST return JSON responses with consistent error structure
  `{ success: boolean, data?: any, error?: string }`
- File operations within API routes MUST use `fs-extra` and `path`
  modules only

### III. Minimal & Lightweight UI

The user interface MUST be simple, clean, and lightweight:
- Use Ant Design 5+ as the primary component library
- Use TailwindCSS 3+ for utility-based styling and layout
- Pages MUST avoid visual clutter; prefer whitespace, clear hierarchy,
  and progressive disclosure
- No unnecessary animations or heavy visual effects
- All interactive states (loading, empty, error) MUST be handled with
  clear user feedback

### IV. Clear Separation of Concerns

Code MUST be organized into well-defined layers with explicit
responsibilities:
- `main/` — Electron main process only (window, IPC, lifecycle)
- `src/app/` — Next.js pages and API routes
- `src/components/` — Reusable UI components
- `src/lib/` — Frontend utilities and helpers
- User data directory (`app.getPath('userData')`) — Runtime
  configuration (OCR keys, etc.), managed by Electron main process
- `utils/` — Server-side utility modules (file, OCR, rename, copy
  handlers) invoked by API routes

Cross-layer imports MUST follow the dependency direction:
`components → lib`, `api routes → utils/config`,
`main → preload`. Circular dependencies are forbidden.

### V. Cross-Platform Packaging

The application MUST build and run on both Windows and macOS:
- Electron-builder MUST be the sole packaging tool
- Build scripts MUST produce distributable artifacts for both
  platforms (`win` and `mac` targets)
- Path handling MUST use `path.join()` / `path.resolve()`; hard-coded
  path separators (`\\` or `/`) are forbidden
- File system operations MUST handle platform-specific edge cases
  (e.g., long paths on Windows, permission differences on macOS)

### VI. Security by Default

Electron security best practices MUST be enforced:
- `nodeIntegration` MUST be `false` in BrowserWindow options
- `contextIsolation` MUST be `true`
- All main-process APIs exposed to the renderer MUST go through
  `contextBridge.exposeInMainWorld()` in `preload.js`
- User-selected file paths MUST be validated before any file system
  operation
- User configuration (including OCR API keys) MUST be stored in the
  user's local data directory (`app.getPath('userData')/user.config.json`)
  and MUST NOT reside in the project source tree

### VII. Simplicity & YAGNI

Start with the simplest implementation that satisfies requirements:
- No premature abstraction; extract shared code only when duplication
  reaches three occurrences
- No additional frameworks or ORMs beyond the declared stack
- Prefer flat file structures over deeply nested directories
- Every new dependency MUST be justified against the existing stack

## Technology Stack Constraints

The following technology choices are **mandatory** and MUST NOT be
substituted without a constitution amendment:

| Layer | Technology | Version |
|-------|-----------|---------|
| Desktop shell | Electron | latest stable |
| Frontend framework | Next.js | 14+ |
| UI components | Ant Design | 5+ |
| CSS utility | TailwindCSS | 3+ |
| Packaging | electron-builder | latest stable |
| File operations | fs-extra + path | latest stable |
| Language | JavaScript (ES2020+) | — |
| Package manager | npm or yarn | — |

Additional constraints:
- Next.js MUST use the App Router (`src/app/`)
- Static export mode (`output: 'export'`) MUST be configured in
  `next.config.js` for Electron production builds
- PostCSS MUST be configured for TailwindCSS processing

## Development Workflow

### Project Structure

```text
bear/
├── main/
│   ├── main.js
│   └── preload.js
├── src/
│   ├── app/
│   │   ├── api/
│   │   ├── page.js
│   │   ├── globals.css
│   │   └── layout.js
│   ├── components/
│   │   ├── ui/
│   │   ├── FileList.jsx
│   │   ├── FolderSelect.jsx
│   │   └── OcrAction.jsx
│   └── lib/
│       └── utils.js
├── utils/
│   ├── fileHandler.js
│   ├── ocrHandler.js
│   ├── renameHandler.js
│   └── copyHandler.js
├── public/
│   └── favicon.ico
├── out/
├── package.json
├── next.config.js
├── tailwind.config.js
├── postcss.config.js
└── README.md
```

### Build & Run

- **Dev mode**: Run Next.js dev server, then launch Electron pointing
  at `localhost`
- **Production build**: `next build && next export`, then
  `electron-builder` packages `out/` with Electron
- All scripts MUST be defined in `package.json` under `scripts`

### Quality Gates

- Every feature MUST be manually verifiable on both Windows and macOS
  before release
- API route responses MUST be validated for correct JSON structure
- File operations MUST handle edge cases: missing directories,
  duplicate filenames, permission errors
- UI MUST render correctly at common desktop resolutions (1280×720+)

## Governance

This constitution is the authoritative source for project-wide
technical decisions and constraints. All implementation work MUST
comply with the principles defined above.

- **Amendments**: Any change to this constitution MUST be documented
  with version bump, rationale, and date
- **Versioning**: Follows semantic versioning — MAJOR for principle
  removal/redefinition, MINOR for new principles or sections, PATCH
  for clarifications
- **Compliance**: Every code review and implementation task MUST
  verify alignment with these principles
- **Conflict resolution**: If a task requirement conflicts with a
  principle, the principle takes precedence unless an amendment is
  ratified first

**Version**: 1.2.0 | **Ratified**: 2026-02-06 | **Last Amended**: 2026-02-09

### Amendment Log

| Version | Date | Change |
|---------|------|--------|
| 1.1.0 | 2026-02-09 | OCR config moved from project `config/ocr.config.js` to user local data dir |
| 1.2.0 | 2026-02-09 | Config file renamed `ocr.config.json` → `user.config.json` (general user config); productName renamed `Bear 发票重命名` → `报销助手` |
