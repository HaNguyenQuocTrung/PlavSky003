# Execution Tasks — Teacher & Admin Graphite Studio Dark Migration

> Draft task breakdown for review. These tasks are not authorized to execute until both approval gates in `APPROVAL.md` are `APPROVED`.

## Execution rules

- Execute in order and keep each task reviewable.
- Use exact paths and commands; record actual results and evidence.
- Preserve unrelated working-tree changes and the existing Student/Parent experience.
- Do not start code changes while either approval status is pending or rejected.

## Ordered implementation tasks

### T01 — Complete route, stylesheet, and test inventory

- **Status:** `BLOCKED — APPROVAL PENDING`
- **Depends on:** SPEC and PLAN approval
- **Acceptance criteria:** AC-01, AC-02, AC-05, AC-07
- **Exact files to inspect:** `src/App.jsx`, `src/layouts/Layouts.jsx`, `src/main.jsx`, `src/styles/studio-dark.css`, `src/styles/app.css`, `src/styles/pages.css`, `src/styles/components.css`, `package.json`
- **Work:** Confirm all Teacher/Admin routes, role guards, selector consumers, test scripts, and baseline build chunk sizes. Record the final route matrix in the plan.
- **Verification:** `npm run build`; inspect `package.json` scripts and Vite build output.
- **Evidence / result:** Pending approval.

### T02 — Align Teacher classroom and analytics pages

- **Status:** `BLOCKED — APPROVAL PENDING`
- **Depends on:** T01
- **Acceptance criteria:** AC-01, AC-03, AC-04, AC-08
- **Exact files:** `src/pages/ClassroomPage.jsx`, `src/pages/TeacherAnalytics.jsx`, `src/styles/studio-dark.css`, `src/styles/app.css`
- **Work:** Apply documented shared surfaces, typography, controls, responsive data presentation, and interaction states while preserving Teacher ownership and classroom/analytics behavior.
- **Verification:** Relevant Vitest tests; Playwright Teacher route and workflow checks; inspect `1440x900` and `390x844`.
- **Evidence / result:** Pending approval.

### T03 — Align Teacher question bank and assignment pages

- **Status:** `BLOCKED — APPROVAL PENDING`
- **Depends on:** T01
- **Acceptance criteria:** AC-01, AC-03, AC-04, AC-08
- **Exact files:** `src/pages/QuestionBankPage.jsx`, `src/pages/AssignmentPages.jsx`, `src/styles/studio-dark.css`, `src/styles/app.css`
- **Work:** Align Teacher question bank, assignment, and submission review interfaces. Preserve Student components and role-dependent behavior in shared files.
- **Verification:** Relevant Vitest tests; Playwright Teacher and Student regression checks; inspect `1440x900` and `390x844`.
- **Evidence / result:** Pending approval.

### T04 — Align Admin account, question, and feedback pages

- **Status:** `BLOCKED — APPROVAL PENDING`
- **Depends on:** T01
- **Acceptance criteria:** AC-02, AC-03, AC-04, AC-05, AC-08
- **Exact files:** `src/pages/AdminManagement.jsx`, `src/pages/QuestionBankPage.jsx`, `src/styles/studio-dark.css`, `src/styles/app.css`
- **Work:** Align Admin accounts, questions, feedback, and shared question-bank administration surfaces. Preserve Admin-only access and existing operations.
- **Verification:** Relevant Vitest tests; Playwright Admin and denied-role checks; inspect `1440x900` and `390x844`.
- **Evidence / result:** Pending approval.

### T05 — Align Admin oversight and registration-code pages

- **Status:** `BLOCKED — APPROVAL PENDING`
- **Depends on:** T01
- **Acceptance criteria:** AC-02, AC-03, AC-04, AC-05, AC-08
- **Exact files:** `src/pages/AdminSystemManagement.jsx`, `src/pages/AdminRegistrationCodes.jsx`, `src/styles/studio-dark.css`, `src/styles/app.css`
- **Work:** Align classroom, connection, assignment, activity, and registration-code management surfaces. Preserve existing confirmation, status, and audit behavior.
- **Verification:** Relevant Vitest tests; Playwright Admin workflows and denied-role checks; inspect `1440x900` and `390x844`.
- **Evidence / result:** Pending approval.

### T06 — Add route-level lazy loading and fallback

- **Status:** `BLOCKED — APPROVAL PENDING`
- **Depends on:** T01, T02, T03, T04, T05
- **Acceptance criteria:** AC-05, AC-06, AC-07
- **Exact files:** `src/App.jsx`, `src/layouts/Layouts.jsx`, and any narrowly scoped loading component/style file approved in PLAN.md
- **Work:** Lazy-load appropriate page modules using `React.lazy()` and `Suspense`; keep shared shell, providers, and route guards available as required. Preserve every route path and role behavior.
- **Verification:** `npm run build`; Playwright direct URL, refresh, navigation, and role guard checks; inspect emitted chunks and initial bundle size.
- **Evidence / result:** Pending approval.

### T07 — Complete automated regression and visual gates

- **Status:** `BLOCKED — APPROVAL PENDING`
- **Depends on:** T02, T03, T04, T05, T06
- **Acceptance criteria:** AC-01 through AC-09
- **Exact files:** Test files under the repository's approved test locations; `specs/001-teacher-admin-dark-studio/CHECKLIST.md`
- **Work:** Complete required Vitest and Playwright coverage, run the full route matrix, and record visual/accessibility and bundle evidence. If test infrastructure is missing, append infrastructure tasks before implementation.
- **Verification:** `npm run build`; `git diff --check`; exact Vitest command; exact Playwright command.
- **Evidence / result:** Pending approval.

## Convergence Gap Tasks — Append Only

> The Convergence Auditor appends one uniquely numbered task for every uncovered requirement, failed check, or missing evidence item. Never delete or rewrite earlier entries.

### No gap tasks recorded yet

The first convergence audit has not been run. Any gap found during audit must be appended below using IDs `T-GAP-01`, `T-GAP-02`, and so on.

