# Execution Tasks — Teacher & Admin Graphite Studio Dark Migration

> Approved execution task breakdown. Both human approval gates are recorded in `APPROVAL.md`.

## Execution rules

- Execute in order and keep each task reviewable.
- Use exact paths and commands; record actual results and evidence.
- Preserve unrelated working-tree changes and the existing Student/Parent experience.
- Both approval gates were approved by Ha Nguyen Quoc Trung on 2026-11-19.

## Ordered implementation tasks

### T01 — Complete route, stylesheet, and test inventory

- **Status:** `COMPLETED`
- **Depends on:** SPEC and PLAN approval
- **Acceptance criteria:** AC-01, AC-02, AC-05, AC-07
- **Exact files to inspect:** `src/App.jsx`, `src/layouts/Layouts.jsx`, `src/main.jsx`, `src/styles/studio-dark.css`, `src/styles/app.css`, `src/styles/pages.css`, `src/styles/components.css`, `package.json`
- **Work:** Confirm all Teacher/Admin routes, role guards, selector consumers, test scripts, and baseline build chunk sizes. Record the final route matrix in the plan.
- **Verification:** `npm run build`; inspect `package.json` scripts and Vite build output.
- **Evidence / result:** Route inventory confirmed in `src/App.jsx` and `src/layouts/Layouts.jsx`; all six Teacher page components and ten Admin page components are listed in `PLAN.md`. Vitest and Playwright scripts are configured. Production build confirms lazy page chunks and a 241.86 kB initial JavaScript bundle.

### T02 — Align Teacher classroom and analytics pages

- **Status:** `COMPLETED`
- **Depends on:** T01
- **Acceptance criteria:** AC-01, AC-03, AC-04, AC-08
- **Exact files:** `src/pages/ClassroomPage.jsx`, `src/pages/TeacherAnalytics.jsx`, `src/styles/studio-dark.css`, `src/styles/app.css`
- **Work:** Apply documented shared surfaces, typography, controls, responsive data presentation, and interaction states while preserving Teacher ownership and classroom/analytics behavior.
- **Verification:** Relevant Vitest tests; Playwright Teacher route and workflow checks; inspect `1440x900` and `390x844`.
- **Evidence / result:** `ClassroomPage.jsx` Browse classes now uses a padded studio panel and responsive filter grid; `studio-dark.css` adds responsive analytics/Teacher dashboard surfaces. Playwright route matrix passed at 1440x900 and 390x844; Student Browse classes padding assertions passed at both sizes.

### T03 — Align Teacher question bank and assignment pages

- **Status:** `COMPLETED`
- **Depends on:** T01
- **Acceptance criteria:** AC-01, AC-03, AC-04, AC-08
- **Exact files:** `src/pages/QuestionBankPage.jsx`, `src/pages/AssignmentPages.jsx`, `src/styles/studio-dark.css`, `src/styles/app.css`
- **Work:** Align Teacher question bank, assignment, and submission review interfaces. Preserve Student components and role-dependent behavior in shared files.
- **Verification:** Relevant Vitest tests; Playwright Teacher and Student regression checks; inspect `1440x900` and `390x844`.
- **Evidence / result:** Added page-scoped dark rules for question bank, assignment editor/review, and analytics surfaces. Fixed `AssignmentCard` to receive its existing `submissions` prop, resolving a runtime `ReferenceError` when Teacher assignments rendered. Desktop/mobile route and refresh checks pass.

### T04 — Align Admin account, question, and feedback pages

- **Status:** `COMPLETED`
- **Depends on:** T01
- **Acceptance criteria:** AC-02, AC-03, AC-04, AC-05, AC-08
- **Exact files:** `src/pages/AdminManagement.jsx`, `src/pages/QuestionBankPage.jsx`, `src/styles/studio-dark.css`, `src/styles/app.css`
- **Work:** Align Admin accounts, questions, feedback, and shared question-bank administration surfaces. Preserve Admin-only access and existing operations.
- **Verification:** Relevant Vitest tests; Playwright Admin and denied-role checks; inspect `1440x900` and `390x844`.
- **Evidence / result:** Added responsive dark rules for Admin filters, records, details, overview metrics, and action groups. Admin route matrix and denied-role checks pass at desktop/mobile sizes; account suspend/reactivate persistence workflow passes.

### T05 — Align Admin oversight and registration-code pages

- **Status:** `COMPLETED`
- **Depends on:** T01
- **Acceptance criteria:** AC-02, AC-03, AC-04, AC-05, AC-08
- **Exact files:** `src/pages/AdminSystemManagement.jsx`, `src/pages/AdminRegistrationCodes.jsx`, `src/styles/studio-dark.css`, `src/styles/app.css`
- **Work:** Align classroom, connection, assignment, activity, and registration-code management surfaces. Preserve existing confirmation, status, and audit behavior.
- **Verification:** Relevant Vitest tests; Playwright Admin workflows and denied-role checks; inspect `1440x900` and `390x844`.
- **Evidence / result:** Added responsive shared record and registration-code surface rules; all Admin oversight and registration routes render and refresh at desktop/mobile sizes.

### T06 — Add route-level lazy loading and fallback

- **Status:** `COMPLETED`
- **Depends on:** T01, T02, T03, T04, T05
- **Acceptance criteria:** AC-05, AC-06, AC-07
- **Exact files:** `src/App.jsx`, `src/layouts/Layouts.jsx`, and any narrowly scoped loading component/style file approved in PLAN.md
- **Work:** Preserve and verify the existing route-level `React.lazy()` named-export imports and the router-level `Suspense` fallback; keep shared shell, providers, and route guards available. Preserve every route path and role behavior.
- **Verification:** `npm run build`; Playwright direct URL, refresh, navigation, and role guard checks; inspect emitted chunks and initial bundle size.
- **Evidence / result:** Existing `React.lazy()` named-export page imports and route-level `Suspense` fallback remain intact. Production build emits separate Teacher/Admin page chunks; initial JavaScript is 241.86 kB, below the 500 kB target. Direct route loads and refreshes pass.

### T07 — Complete automated regression and visual gates

- **Status:** `COMPLETED`
- **Depends on:** T02, T03, T04, T05, T06
- **Acceptance criteria:** AC-01 through AC-09
- **Exact files:** Test files under the repository's approved test locations; `specs/001-teacher-admin-dark-studio/CHECKLIST.md`
- **Work:** Complete required Vitest and Playwright coverage, run the full route matrix, and record visual/accessibility and bundle evidence. If test infrastructure is missing, append infrastructure tasks before implementation.
- **Verification:** `npm run build`; `npm test`; `npm run test:e2e`. `git diff --check` was not run under the active no-Git-command workspace preference.
- **Evidence / result:** `npm run build` passes; `npm test` passes (14 tests); `npm run test:e2e` passes (23 tests after final rerun). Playwright covers all Teacher/Admin route components at 1440x900 and 390x844, direct loads/refresh, Student/Parent denials, keyboard focus/filter input, Admin account status persistence, and Student Browse classes padding. Existing Mejin keyboard lesson/quiz, modal dismissal, and popover regression checks pass. Visual screenshots are captured under `test-results/visual-*.png`.

## Convergence Gap Tasks — Append Only

> The Convergence Auditor appends one uniquely numbered task for every uncovered requirement, failed check, or missing evidence item. Never delete or rewrite earlier entries.

### T-GAP-01 — Manual visual and accessibility sign-off

- **Status:** `OPEN — HUMAN REVIEW`
- **Gap:** Automated screenshots, viewport overflow assertions, and representative keyboard-focus checks pass. Full manual contrast, browser zoom, reduced-motion, and all-control accessibility review has not been signed off.
- **Evidence:** `specs/001-teacher-admin-dark-studio/CHECKLIST.md`; screenshots in `test-results/visual-*.png`.
- **Owner:** Human reviewer / product owner.
- **Disposition:** Does not block the automated AC-01 through AC-09 convergence result; complete before treating the visual/accessibility review as fully signed off.

