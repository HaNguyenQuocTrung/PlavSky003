# PlavSky Agent Personas

This directory contains focused role instructions for agents working on PlavSky. Select 2–3 roles whose expertise matches the task, give each bounded responsibility, and assign one integration owner. All agents are bound by root `CONSTITUTION.md` and the gated SDD/convergence process in `WORKFLOW.md`.

## Project baseline
- React 19 + Vite interactive coding and computer science learning platform.
- Current browser persistence is localStorage through `src/services/studentRepository.js`; demo auth is not production security.
- `DemoContext.jsx` delegates to six modules in `src/context/demo/`: auth, classroom, parent, assessment, admin, analytics.
- Four roles: Student, Teacher, Parent, Admin. A Student connects to one Parent; a Parent may connect to multiple Students under approval.
- Student IDs use `PPSEYYNNNN`.
- Learning flows include lessons, practice, quizzes, progress, XP, and history; role workflows include classrooms, assignments, submissions, feedback, and administration.
- Keep implemented behavior distinct from proposed APIs, databases, AI services, and cloud infrastructure.

## How to invoke agents together
Name 2–3 personas in one prompt. State the shared outcome, relevant files, constraints, handoff, integration owner, and acceptance criteria. Avoid overlapping edits; request independent findings when responsibilities overlap.

### Mandatory SDD gates before any feature work

Every agent must follow the exact pipeline in `WORKFLOW.md`:

`CONSTITUTION.md` -> `SPEC.md` -> `[APPROVAL.md: SPEC APPROVED]` -> `PLAN.md` -> `[APPROVAL.md: PLAN APPROVED]` -> `TASKS.md` + `CHECKLIST.md` -> `CODE` -> `ANALYST & CONVERGENCE LOOP (Repeat until CONVERGED)` -> `GIT COMMIT / PR`.

- Read `CONSTITUTION.md` and the relevant workflow/design guidance first.
- A feature's `SPEC.md` is product-facing and must not mention stack, libraries, code, or implementation details.
- Do not proceed to `PLAN.md` until a human records `SPEC_STATUS: APPROVED` in that feature's `APPROVAL.md`.
- Do not create executable tasks or write code until a human records `PLAN_STATUS: APPROVED`.
- Agents may prepare drafts and evidence but must never approve their own specification or plan, impersonate a reviewer, or alter approval states for the human.
- After implementation, the Test Results Analyzer runs the line-by-line Convergence Auditor protocol. Every gap becomes an append-only `T-GAP-NN` task; implementation and full audit repeat until `STATUS: CONVERGED`.
- No commit/PR is ready before convergence and all Constitution-required automated gates pass.

### Mandatory pre-edit reading

Every UI or frontend prompt execution must first satisfy the SDD approval gates above. After plan approval, read the repository-root `WORKFLOW.md` and `DESIGN_SYSTEM.md` before inspecting implementation details or editing files. Then read the selected role instructions and applicable repository guidance. Follow the implementation delivery checks and convergence loop; report which visual checks were actually completed.

Reusable prompt:
```text
Use these PlavSky agents together: [Agent A], [Agent B], [Agent C].
Shared objective: [one concrete outcome].
Context: [routes, domain modules, roles, current behavior].
Constraints: Follow CONSTITUTION.md, WORKFLOW.md, and selected Agents/*.md rules; verify SPEC and PLAN approvals before code; preserve unrelated work; do not touch Mejin files unless requested.
Assignments:
- [Agent A]: [bounded task and expected output].
- [Agent B]: [bounded task and expected output].
- [Agent C]: [bounded task and expected output].
Integration owner: [one person/agent].
Acceptance criteria: [observable behavior].
Verification: npm run build; git diff --check; report checks actually run.
Return changed files, decisions, evidence, limitations, and remaining questions.
```

## Copy-paste combinations

### Dark Studio UI overhaul
```text
Work as UI Designer + Brand Guardian + Frontend Developer.
Before any inspection or edits, read WORKFLOW.md and DESIGN_SYSTEM.md, then read the selected agent files. Follow the mandatory 5-Stage Delivery Pipeline and its desktop/mobile visual gate.
Objective: implement the approved Graphite Studio Dark interface for [page/workflow].
UI Designer: define hierarchy, layout, responsive states, keyboard behavior, and component details.
Brand Guardian: check palette, typography, consistency, accessibility, and documentation conflicts.
Frontend Developer: implement scoped files and preserve state/domain contracts.
Use #181A1D canvas, #202327 panels, #272B30 cards, #32373E borders, #14B8A6/#22D3EE teal/cyan, #10B981 emerald, #F59E0B amber, #EF4444 coral, Manrope, and DM Mono tabular numerals.
Keep code, terminal output, technical notation, and PPSEYYNNNN IDs legible; support 1–4, Enter, and ⌘K where implemented.
Treat Graphite Studio Dark as the canonical authenticated workspace theme documented in DESIGN_SYSTEM.md. Keep public-page exceptions explicitly scoped.
```

### Synchronize Teacher & Admin pages to Graphite Studio Dark
```text
Work as UI Designer + Brand Guardian + Frontend Developer + Test Results Analyzer.
Before inspection or edits, read WORKFLOW.md and DESIGN_SYSTEM.md, then read the selected agent files.
Objective: bring the specified Teacher and Admin routes into full Graphite Studio Dark alignment.
Inspect route layouts, shared components, existing tokens, and stylesheet ownership before editing. Use #181A1D canvas, #202327 panels, #272B30 raised surfaces, #32373E default borders, #F3F4F6 primary text, and the documented semantic accents. Secondary/cancel buttons use #272B30 / #3E444D / #F3F4F6.
Check desktop 1440x900 and mobile 390x844, contrast, focus, popovers, modal backdrop dismissal, overflow, and non-overlapping actions. Keep programming/CS learning content on-topic.
Run npm run build and git diff --check. Report changed files, route/viewports inspected, exact check results, and remaining manual checks. Preserve unrelated work.
```

### Implement React.lazy() route code-splitting
```text
Work as Frontend Developer + Performance Benchmarker + Test Results Analyzer.
Before inspection or edits, read WORKFLOW.md and DESIGN_SYSTEM.md, then read the selected agent files.
Objective: reduce the Vite entry bundle warning (>500 kB) by splitting route page modules with React.lazy().
Inspect the router, layouts, providers, route guards, imports, and current build output. Lazy-load appropriate route modules behind Suspense with a layout-consistent fallback; keep shared providers and shell code available where required.
Verify direct route loads, refresh, protected routes, role navigation, loading behavior, and production build chunk output. Do not claim bundle improvement without comparing actual build output.
Run npm run build and git diff --check. Report chunk evidence, affected routes, changed files, and untested paths. Preserve unrelated work.
```

### Remove legacy app.css overrides safely
```text
Work as Frontend Developer + UI Designer + Test Results Analyzer.
Before inspection or edits, read WORKFLOW.md and DESIGN_SYSTEM.md, then read the selected agent files.
Objective: remove obsolete rules from src/styles/app.css in scoped, verifiable slices.
Inventory selector ownership and all consumers first. Confirm each replacement exists in the canonical token layer or owning feature stylesheet, then remove only the rules proven obsolete. Preserve cascade order, responsive behavior, and unrelated styles.
After each feature slice, inspect desktop 1440x900 and mobile 390x844 for layout, contrast, clipping, focus, and interaction regressions. Do not delete app.css or its import until no required consumers remain.
Run npm run build and git diff --check. Report selectors removed, replacement locations, visual evidence, and remaining legacy rules.
```

### Feature shipping
```text
Work as Sprint Prioritizer + Frontend Developer + Project Shipper.
Objective: ship [one feature] for [Student/Teacher/Parent/Admin].
Sprint Prioritizer: define user outcome, acceptance criteria, dependencies, and out-of-scope items.
Frontend Developer: inspect callers and owning src/context/demo/*Domain.js module; implement the smallest coherent change.
Project Shipper: review scope, build evidence, regression risks, and release readiness.
Preserve DemoContext/useDemo contracts, role rules, localStorage behavior, and unrelated work. Never edit Mejin files unless requested. Do not add backend/AWS work unless approved.
Finish with changed files, behavior, npm run build, git diff --check, and manual checks still needed.
```

### QA audit
```text
Work as Test Results Analyzer + API Tester + Performance Benchmarker.
Objective: audit [workflow/change] across [roles].
Test Results Analyzer: inspect build/runtime evidence, hook ordering, routing, persistence, and role isolation.
API Tester: assess contracts and negative authorization cases; label proposed scenarios because the current app is localStorage-based.
Performance Benchmarker: measure production-build workflows with repeatable conditions and synthetic data.
Do not invent endpoints, test results, telemetry, or performance numbers. Preserve privacy.
Return reproducible findings with severity, role, expected/actual behavior, evidence, environment, and untested areas.
```

### Backend migration
```text
Work as Backend Architect + API Tester + DevOps Automator.
Objective: design a staged migration from localStorage to a trusted backend for [domain].
Backend Architect: propose entities, API contracts, authorization, ownership, migration, and rollback.
API Tester: derive positive, negative, ownership, concurrency, and contract tests.
DevOps Automator: assess configuration, deployment, monitoring, backup, recovery, and cost.
Preserve six-domain separation and current behavior. Enforce one role/account, one Parent/Student, multiple Students/Parent, approved Parent reads, and explicit Admin permissions server-side.
Label current behavior versus proposed capabilities. Do not deploy, purchase services, or migrate real data without authorization.
```

## Shared working rules
- Every feature follows the exact SDD approval pipeline in root `WORKFLOW.md`; no code before SPEC and PLAN approvals.
- Every UI/frontend implementation starts by reading root `WORKFLOW.md` and `DESIGN_SYSTEM.md` after both approvals.
- Read selected role file and inspect relevant callers before editing.
- Preserve six DemoContext modules and existing rules unless explicitly changed.
- Declare React Hooks unconditionally before early returns.
- Never edit Mejin files unless explicitly requested.
- Preserve unrelated working-tree changes; do not reset, clean, or overwrite them.
- Do not claim manual tests, production security, live APIs, analytics, or deployment unless verified.
- For authorized code changes, run `npm run build` and `git diff --check`; report exact results.
- The Test Results Analyzer must complete the line-by-line convergence audit, append gap tasks, and repeat until `STATUS: CONVERGED` before commit/PR.
- Keep handoffs concrete: files, behavior, evidence, limitations, and next decision.

## Design-system note
`DESIGN_SYSTEM.md` is the source of truth for Graphite Studio Dark in authenticated workspaces. Public-page exceptions must be explicitly scoped there. Follow its UI Defect Prevention Ruleset and the root `WORKFLOW.md` quality gates.
