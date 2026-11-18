# Technical Plan — Teacher & Admin Graphite Studio Dark Migration

> Approved implementation plan. Human approval is recorded in `APPROVAL.md`.

## 1. Approved specification reference

- **Feature folder:** `specs/001-teacher-admin-dark-studio/`
- **Specification revision / commit:** Complete Teacher/Admin page inventory and acceptance criteria; human approval recorded 2026-11-19 in `APPROVAL.md`.
- **Acceptance criteria:** AC-01 through AC-09.
- **Open questions:** Q-01 resolved: all six Teacher and ten Admin page components are in scope; Q-02 resolved: Vitest and Playwright are configured and the route matrix has been added.

## 2. Architecture and design

- Keep the existing React Router route tree and `AppLayout` role-aware shell as the navigation boundary.
- Apply Graphite Studio Dark using tokens and component rules already documented in `DESIGN_SYSTEM.md` and `src/styles/studio-dark.css`.
- Reuse existing shared UI primitives and page structures where they already satisfy the design system. Extract narrowly scoped shared patterns only when multiple in-scope pages need the same behavior.
- Load appropriate page modules at route boundaries with `React.lazy()` and a consistent `Suspense` fallback. Keep layouts, providers, and route guards available before protected page content resolves.
- Preserve all existing domain operations and page behavior. This feature does not authorize data-model or permission changes.

## 3. Component and route impact

| Area | Current owner | Planned change | User-visible effect |
|---|---|---|---|
| Route definitions | `src/App.jsx` | Introduce lazy page imports and route loading boundaries for appropriate Teacher/Admin pages; preserve paths and route elements | Direct loads and navigation show a stable loading state |
| Shared role shell | `src/layouts/Layouts.jsx` | Review shell, navigation, role guards, and loading presentation; change only where needed | Consistent role navigation and protected route behavior |
| Teacher dashboard | `src/pages/LearningPages.jsx` (`TeacherDashboard`) | Verify and align dashboard overview | Consistent Teacher landing page |
| Teacher classrooms | `src/pages/ClassroomPage.jsx` | Align Teacher classroom states, forms, lists, and actions | Consistent dark workspace |
| Teacher analytics | `src/pages/TeacherAnalytics.jsx` | Align analytics hierarchy, tables, and responsive data views | Readable analytics |
| Teacher question bank | `src/pages/QuestionBankPage.jsx` | Align question list, editing, filters, and admin manager section | Consistent question workflows |
| Teacher assignments | `src/pages/AssignmentPages.jsx` | Align Teacher assignment and review views; preserve Student exports/behavior used by shared module | Consistent Teacher workflow |
| Admin dashboard and overview | `src/pages/LearningPages.jsx` (`AdminDashboard`) and `src/pages/AdminManagement.jsx` (`AdminOverview`) | Verify both dashboard surfaces and shared overview | Consistent Admin landing and overview |
| Admin account/content pages | `src/pages/AdminManagement.jsx` | Align accounts, questions, and feedback pages | Consistent Admin pages |
| Admin oversight pages | `src/pages/AdminSystemManagement.jsx` | Align classrooms, connections, assignments, and activity pages | Consistent Admin pages |
| Admin registration codes | `src/pages/AdminRegistrationCodes.jsx` | Align code creation and management states | Consistent Admin page |
| Styles | `src/styles/studio-dark.css`, `src/styles/app.css`, `src/styles/pages.css`, `src/styles/components.css` | Trace ownership, add scoped replacements, remove only verified obsolete overrides | Consistent surfaces and responsive behavior |

Complete route/page inventory verified against `src/App.jsx`, `src/layouts/Layouts.jsx`, and named exports:

- Teacher pages: `TeacherDashboard` (`/dashboard`), `ClassroomPage` (`/classrooms`), `QuestionBankPage` (`/question-bank`), `TeacherAssignments` (`/assignments`), `TeacherAssignmentReview` (`/assignments/:assignmentId/submissions`), `TeacherAnalytics` (`/teacher-analytics`).
- Admin pages: `AdminDashboard` (`/dashboard`), `AdminOverview` (rendered within `AdminDashboard`), `AdminAccounts` (`/admin/accounts`), `AdminClassrooms` (`/admin/classrooms`), `AdminConnections` (`/admin/connections`), `AdminQuestions` (`/admin/questions`), `AdminAssignments` (`/admin/assignments`), `AdminFeedback` (`/admin/feedback`), `AdminRegistrationCodes` (`/admin/registration-codes`), `AdminActivity` (`/admin/activity`).
- Shared route `/assignments` renders role-dependent content and must be handled without changing Student behavior.

## 4. Data schema and persistence

No schema or persistence change is planned. Existing data contracts and `DemoContext` actions must remain stable. If inspection reveals a necessary schema change, stop and obtain an updated approved plan before proceeding.

## 5. Domain boundaries and authorization

- No changes planned to `src/context/demo/*Domain.js`, `src/context/DemoContext.jsx`, or `useDemo()` signatures.
- Preserve route guards in `src/layouts/Layouts.jsx` and page-level restrictions already present.
- Verify Teacher ownership and Admin-only route access, including direct URL navigation.
- Preserve Parent approved-connection rules and Student restrictions; these roles are regression-tested because shared routing/layout code is involved.
- Current browser demo state is not production server authorization; do not describe it as such.

## 6. UI/UX constraints

- `DESIGN_SYSTEM.md` is authoritative. Use its Graphite Studio Dark tokens, typography, component variants, focus rules, and accessibility requirements.
- Required viewports: desktop `1440x900`, mobile `390x844`.
- Verify contrast, visible focus, keyboard interaction, modal backdrop and keyboard dismissal, mutually exclusive header popovers, dark overscroll canvas, pinned workspace composers where applicable, and non-overlapping actions.
- Identify each legacy `app.css` selector and its consumers before replacing or removing it. Do not add `!important` overrides.
- Preserve clear loading, empty, error, disabled, and success states.

## 7. Performance and security

- Lazy-load suitable page modules at the route boundary with `React.lazy()` and `Suspense`.
- Keep `AppLayout`, route guards, providers, and essential shared shell code eager where required for correct access and initial rendering.
- Measure emitted build chunks and confirm the initial JavaScript bundle is below 500 kB. Record Vite's actual output and clarify whether values are raw or gzip when reporting.
- Preserve all existing role and ownership checks. Do not put sensitive data or credentials into browser storage or logs.

## 8. Automated test design

| Test ID | Layer | Scenario | Expected result | Acceptance criteria |
|---|---|---|---|---|
| UT-01 | Vitest | Existing shared route/role helper behavior | Role outcomes remain unchanged | AC-05, AC-08 |
| RT-01 | Vitest repository/domain | Existing classroom, assignment, question, and admin operations | Existing business rules and persistence remain unchanged | AC-08 |
| E2E-01 | Playwright | Login and direct navigation as Student, Teacher, Parent, Admin | Allowed routes render; restricted role routes deny access | AC-05, AC-06, AC-09 |
| E2E-02 | Playwright | Keyboard-first lesson and quiz flows | Selection, submission, and progression work by keyboard | AC-09 |
| E2E-03 | Playwright | Modal keyboard and backdrop dismissal | Modal closes through supported dismissal; inside clicks do not close it | AC-09 |
| E2E-04 | Playwright | Open one header popover then another; dismiss with Escape/outside click | Only one is open; dismissal works | AC-09 |
| E2E-05 | Playwright | Visit each Teacher/Admin route at desktop and mobile | Layout is usable, actions are reachable, and route loading completes | AC-01–AC-04, AC-06 |
| E2E-06 | Playwright | Exercise representative existing Teacher/Admin workflows | Existing outcomes are preserved | AC-08 |

Confirm test runner availability and existing scripts before finalizing commands. If Vitest or Playwright is absent, add a task for the approved test-infrastructure work; required merge gates remain blocked until implemented and passing.

## 9. Implementation sequence and rollback

1. Inventory all role routes, page ownership, CSS selectors, current build chunks, and test infrastructure; resolve Q-01/Q-02.
2. Establish/adjust shared dark components and scoped styles in small route groups, verifying desktop and mobile after each group.
3. Introduce route-level lazy loading and a consistent fallback while preserving layouts, providers, direct route loads, and role guards.
4. Run automated tests, visual review, and production bundle measurement; resolve all regressions.
5. Roll back a failing slice by reverting only its scoped page/style/route change, then rerun the full affected regression set.

## 10. Risks and decisions

| ID | Risk / decision | Likelihood / impact | Mitigation / owner |
|---|---|---|---|
| R-01 | Shared CSS selectors may affect Student or Parent pages | Medium / High | Trace selector consumers and inspect non-target role regressions; Frontend owner |
| R-02 | Shared `AssignmentPages.jsx` includes Student components | High / High | Preserve Student rendering and test role-specific route behavior; Frontend owner |
| R-03 | Lazy imports may move code required by route guards or shared shell | Medium / High | Keep guards/layout eager and test direct route refresh; Frontend owner |
| R-04 | Existing test infrastructure may not cover required automated gates | Medium / High | Inventory scripts and add explicit infrastructure tasks; QA owner |

## 11. Plan sign-off

- **Author:** [Human / agent preparing draft]
- **Created:** 2026-11-19
- **Approval record:** `APPROVAL.md`
- **Plan status:** `APPROVED` by Ha Nguyen Quoc Trung on 2026-11-19; see `APPROVAL.md`.
