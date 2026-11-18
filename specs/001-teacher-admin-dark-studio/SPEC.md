# Feature Specification — Teacher & Admin Graphite Studio Dark Migration

## 1. Problem and purpose

- **Problem:** Teacher and Admin workspaces do not yet present a consistently polished experience across all their pages. Their visual hierarchy, controls, spacing, and responsive behavior need to align with the established authenticated workspace.
- **Why now:** Teachers and administrators need a predictable, readable environment for managing classrooms, learning content, assignments, submissions, accounts, relationships, feedback, and activity.
- **Desired outcome:** Every in-scope Teacher and Admin route feels like one coherent Graphite Studio Dark workspace, remains usable on desktop and mobile, and loads without an unnecessarily large initial application download.

## 2. Target users and roles

| Role | Need / responsibility | In-scope access |
|---|---|---|
| Teacher | Manage classrooms, question banks, assignments, submissions, and teaching analytics | Own Teacher workflows and records permitted by existing product rules |
| Admin | Oversee accounts, classrooms, connections, questions, assignments, feedback, registration codes, and activity | Existing administrative workflows and authorized oversight |
| Student | Use learning and assigned work | No change to Student experience or permissions in this feature |
| Parent | View approved connected Student information | No change to Parent experience or permissions in this feature |

## 3. User stories

- **US-01 — Consistent workspace:** As a Teacher, I want all Teacher pages to share a clear, consistent dark workspace so that I can move between teaching tasks without relearning the interface.
- **US-02 — Administrative consistency:** As an Admin, I want all administrative pages to use the same visual language and control behavior so that oversight tasks remain clear and predictable.
- **US-03 — Responsive work:** As a Teacher or Admin, I want pages and controls to remain readable and usable on desktop and mobile screens.
- **US-04 — Reliable navigation:** As a Teacher or Admin, I want a route to load directly, after refresh, and through in-app navigation with a clear loading state when needed.
- **US-05 — Protected access:** As a user, I want role restrictions to remain effective when I navigate directly to a restricted page.

## 4. Scope

### In scope

- Align every existing Teacher and Admin route and its page-level components with Graphite Studio Dark. The complete Teacher inventory is `TeacherDashboard` (in `LearningPages.jsx`), `ClassroomPage`, `QuestionBankPage`, `TeacherAssignments`, `TeacherAssignmentReview`, and `TeacherAnalytics`.
- The complete Admin inventory is `AdminDashboard`, `AdminOverview`, `AdminAccounts`, `AdminClassrooms`, `AdminConnections`, `AdminQuestions`, `AdminAssignments`, `AdminFeedback`, `AdminRegistrationCodes`, and `AdminActivity`.
- Apply consistent typography, surfaces, borders, spacing, controls, focus states, status treatments, and responsive layouts.
- Preserve the current information architecture, workflows, business rules, and role access.
- Make route transitions and direct route loads reliable when page content is loaded on demand.
- Keep the initial JavaScript download below the product's 500 kB target.

### Out of scope

- Redesigning Student or Parent pages.
- Adding or changing business capabilities, account roles, permissions, or data ownership rules.
- Replacing browser-based demo persistence with a production backend.
- Changing learning curriculum or content scope.
- Deploying or publishing the application.

## 5. User journey and behavior

1. A signed-in Teacher or Admin opens a workspace page from navigation or a saved direct URL.
2. The requested page appears with a clear, non-disruptive loading state when it has not yet been loaded.
3. The page presents its existing information and actions using the shared dark workspace visual language.
4. The user can complete existing tasks with pointer or keyboard input at desktop and mobile sizes.
5. Refreshing the route or navigating between pages preserves the correct route and role restrictions.
6. A user without the required role is redirected or denied access according to the existing product behavior.

Include empty, loading, error, disabled, success, and permission-denied states wherever the workflow supports them.

## 6. Business rules and constraints

- Teacher pages remain limited to Teacher workflows and records owned or accessible by that Teacher.
- Admin pages remain restricted to Admin accounts and existing administrative permissions.
- Student and Parent access rules remain unchanged; Parent access continues to be limited to approved connected Students.
- Existing classroom, question, assignment, submission, feedback, registration-code, and activity behavior must be preserved.
- The product remains an interactive coding and computer science learning platform.

## 7. Measurable acceptance criteria

- **AC-01:** Given a Teacher account, when each of the six Teacher pages is opened, then its page uses the documented Graphite Studio Dark visual language and all existing page actions remain available.
- **AC-02:** Given an Admin account, when each of the ten Admin pages is opened, then its page uses the documented Graphite Studio Dark visual language and all existing administrative actions remain available.
- **AC-03:** Given any in-scope page, when it is viewed at desktop `1440x900` and mobile `390x844`, then no primary content, labels, or actions are clipped, overlapped, or made unreachable by horizontal overflow.
- **AC-04:** Given an interactive control on an in-scope page, when operated by keyboard, then it has a visible focus state and performs the same supported action as pointer interaction.
- **AC-05:** Given a Student or Parent account, when the user opens a Teacher-only or Admin-only route directly or through navigation, then access is denied according to the existing role rules.
- **AC-06:** Given a valid Teacher or Admin account, when an in-scope route is loaded directly, refreshed, or reached through navigation, then the correct page renders and its loading state does not become stuck.
- **AC-07:** Given the production application build, when its emitted JavaScript chunks are inspected, then the initial JavaScript bundle is below 500 kB and in-scope route pages are loaded on demand where appropriate.
- **AC-08:** Given any existing Teacher or Admin workflow, when its actions are exercised, then current business rules and persisted outcomes remain unchanged.
- **AC-09:** Given the full in-scope route set, when the required automated regression checks run, then authentication/role denial, keyboard-first lesson and quiz flows, modal dismissal, and mutually exclusive header popovers pass.

## 8. Accessibility and responsive expectations

- Keyboard operation, logical focus order, and a clearly visible focus indicator are required.
- Text, controls, borders, and status states must remain legible against their actual surfaces.
- Dialogs, popovers, menus, forms, and action controls must retain accessible names and usable dismissal behavior.
- Desktop `1440x900` and mobile `390x844` are required review sizes; additional narrow and tablet widths may be added where layouts need them.
- Respect browser zoom and reduced-motion preferences. Do not rely on color alone to communicate status.

## 9. Open questions and assumptions

| ID | Question / assumption | Owner | Resolution needed by |
|---|---|---|---|
| Q-01 | Confirm whether any Teacher/Admin route is intentionally excluded from the visual migration. Resolution: all six Teacher pages and all ten Admin pages listed in Scope are included. | Product owner | Resolved 2026-11-19 |
| Q-02 | Confirm the repository's current automated test infrastructure and identify any missing Vitest or Playwright setup as a release-blocking task. | Engineering owner | During plan approval |

## 10. Specification sign-off

- **Author:** [Human / agent preparing draft]
- **Created:** 2026-11-19
- **Approval record:** `APPROVAL.md`
- **Specification status:** `APPROVED` by Ha Nguyen Quoc Trung on 2026-11-19; see `APPROVAL.md`.
