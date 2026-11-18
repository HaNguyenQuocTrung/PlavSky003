# PlavSky Agent Personas

This directory contains focused role instructions for agents working on PlavSky. Select 2–3 roles whose expertise matches the task, give each bounded responsibility, and assign one integration owner.

## Project baseline
- React 19 + Vite platform for Vietnamese Mathematics, Grades 1–9.
- Current browser persistence is localStorage through `src/services/studentRepository.js`; demo auth is not production security.
- `DemoContext.jsx` delegates to six modules in `src/context/demo/`: auth, classroom, parent, assessment, admin, analytics.
- Four roles: Student, Teacher, Parent, Admin. A Student connects to one Parent; a Parent may connect to multiple Students under approval.
- Student IDs use `PPSEYYNNNN`.
- Learning flows include lessons, practice, quizzes, progress, XP, and history; role workflows include classrooms, assignments, submissions, feedback, and administration.
- Keep implemented behavior distinct from proposed APIs, databases, AI services, and cloud infrastructure.

## How to invoke agents together
Name 2–3 personas in one prompt. State the shared outcome, relevant files, constraints, handoff, integration owner, and acceptance criteria. Avoid overlapping edits; request independent findings when responsibilities overlap.

Reusable prompt:
```text
Use these PlavSky agents together: [Agent A], [Agent B], [Agent C].
Shared objective: [one concrete outcome].
Context: [routes, domain modules, roles, current behavior].
Constraints: Follow selected Agents/*.md rules; preserve unrelated work; do not touch Mejin files unless requested.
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
Objective: implement the approved Graphite Studio Dark interface for [page/workflow].
UI Designer: define hierarchy, layout, responsive states, keyboard behavior, and component details.
Brand Guardian: check palette, typography, consistency, accessibility, and documentation conflicts.
Frontend Developer: implement scoped files and preserve state/domain contracts.
Use #181A1D canvas, #202327 panels, #272B30 cards, #32373E borders, #14B8A6/#22D3EE teal/cyan, #10B981 emerald, #F59E0B amber, #EF4444 coral, Manrope, and DM Mono tabular numerals.
Keep math and PPSEYYNNNN IDs legible; support 1–4, Enter, and ⌘K where implemented.
Current DESIGN_SYSTEM.md specifies light-first warm paper. Surface this conflict; do not claim it already defines Graphite Dark. Confirm target before broad token migration.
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
- Read selected role file and inspect relevant callers before editing.
- Preserve six DemoContext modules and existing rules unless explicitly changed.
- Declare React Hooks unconditionally before early returns.
- Never edit Mejin files unless explicitly requested.
- Preserve unrelated working-tree changes; do not reset, clean, or overwrite them.
- Do not claim manual tests, production security, live APIs, analytics, or deployment unless verified.
- For authorized code changes, run `npm run build` and `git diff --check`; report exact results.
- Keep handoffs concrete: files, behavior, evidence, limitations, and next decision.

## Design-system note
The requested Graphite Studio Dark direction is recorded in relevant design personas and the UI-overhaul prompt. The repository's current `DESIGN_SYSTEM.md` describes a light-first warm paper palette. Treat this as an unresolved source-of-truth conflict and approve an update to the design constitution before broad visual-token migration.
