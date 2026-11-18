# PlavSky Development Workflow

## Purpose and scope

This workflow is the required delivery standard for every development task. It applies to UI, frontend, content, and shared application changes. `CONSTITUTION.md` is binding. Read it together with `DESIGN_SYSTEM.md` before starting a feature. Coding curriculum content must stay strictly within programming, software development, and computer science; do not introduce unrelated school subjects or off-topic lessons.

## Mandatory Spec-Driven Development & Convergence Pipeline

Every feature, bug fix, refactor, design change, and documentation change that changes product behavior or engineering architecture must follow this exact sequence:

```text
CONSTITUTION.md
  -> SPEC.md
  -> [APPROVAL.md: SPEC APPROVED]
  -> PLAN.md
  -> [APPROVAL.md: PLAN APPROVED]
  -> TASKS.md + CHECKLIST.md
  -> CODE
  -> ANALYST & CONVERGENCE LOOP (repeat until CONVERGED)
  -> GIT COMMIT / PR
```

The canonical reusable artifacts are in `specs/TEMPLATE_*.md`. Each feature gets its own folder containing `SPEC.md`, `PLAN.md`, `APPROVAL.md`, `TASKS.md`, `CHECKLIST.md`, and its convergence report(s).

### Gate 1 — Specification

- Read `CONSTITUTION.md`, `WORKFLOW.md`, and relevant product/design documentation.
- Create `SPEC.md` describing only what users need and why: target roles, user stories, scope, business rules, and measurable acceptance criteria.
- `SPEC.md` must not mention technology stacks, programming languages, frameworks, libraries, databases, APIs, file paths, or code-level implementation choices.
- Stop and request human review. Do not create an executable technical plan or write feature code while `SPEC_STATUS` is `PENDING` or `REJECTED`.
- Only a human reviewer may set `SPEC_STATUS: APPROVED` in the feature's `APPROVAL.md`. The record must include reviewer, timestamp with timezone, reviewed revision, and notes.

### Gate 2 — Technical plan

- After and only after `SPEC_STATUS: APPROVED`, create `PLAN.md` covering architecture, component/route impact, domain boundaries, data schemas and migrations, authorization, UI/UX constraints from `DESIGN_SYSTEM.md`, performance/security, risks, and automated test cases.
- Stop and request human review. Do not create executable `TASKS.md` entries or write feature code while `PLAN_STATUS` is `PENDING` or `REJECTED`.
- Only a human reviewer may set `PLAN_STATUS: APPROVED` in `APPROVAL.md`, with reviewer, timestamp with timezone, reviewed revision, and notes.
- Material scope changes require renewed specification approval. Material architecture, schema, route, security, or test-strategy changes require renewed plan approval.

### Gate 3 — Tasks and quality checklist

- After both approvals, prepare ordered, atomic tasks with exact file paths, dependencies, acceptance-criterion IDs, verification commands, and evidence fields.
- Prepare `CHECKLIST.md`, including Constitution compliance, Hook ordering, schema/runtime validation, role/security boundaries, build and automated test evidence, visual/contrast review, bundle measurement, and a complete Spec-to-Code trace matrix.
- Missing Vitest or Playwright infrastructure is a release-blocking task. Never silently waive a required automated gate.

### Gate 4 — Implementation

- Execute approved tasks in order. Do not expand scope or silently change architecture.
- Preserve unrelated working-tree changes and follow all repository and role-agent instructions.
- Record task evidence as work completes. An agent cannot change human approval states.

### Gate 5 — Analyst and Convergence Auditor loop

- The Test Results Analyzer acts as the **Convergence Auditor**. Compare every requirement-bearing line, user story, business rule, and acceptance criterion in `SPEC.md` against the implemented behavior, exact code locations, and automated/manual evidence.
- Create a `CONVERGENCE_REPORT.md` for each audit iteration. Include a line-by-line Spec-to-Code trace matrix and required-gate evidence.
- For every gap, failed test, incomplete behavior, or missing evidence, append a uniquely numbered `T-GAP-01`, `T-GAP-02`, ... task to the append-only **Convergence Gap Tasks** section in `TASKS.md`.
- Set `STATUS: NOT CONVERGED`, return to implementation, resolve the gap tasks, rerun affected checks, and repeat the complete audit. Never delete or rewrite earlier gap tasks or claim convergence from a partial audit.
- Set `STATUS: CONVERGED` only when every in-scope requirement is implemented and verified, every required build/Vitest/Playwright gate passes on the candidate, all tasks are resolved, and the trace matrix contains no gaps. Otherwise the status remains `NOT CONVERGED`.
- A converged report makes the change ready for the repository's human review and commit/merge policy; it does not authorize deployment or publishing.

### Gate 6 — Git commit / PR

- Commit or open a PR only after `STATUS: CONVERGED` and all required checks pass. Stage only the feature's approved files; preserve unrelated work. Follow the atomic Git checkpoint below.

**No agent may skip, reorder, self-approve, or mark a gate complete without its required human decision or verification evidence.**

## Implementation Delivery Checks (performed only after both approvals)

### 1. Scope & Context Inspection

- Read `WORKFLOW.md`, `DESIGN_SYSTEM.md`, and every target file before editing.
- Read applicable `AGENTS.md` files and selected role instructions in `Agents/`.
- Inspect component callers, route ownership, state/context boundaries, stylesheet imports, and existing working-tree changes.
- State the user-visible outcome, affected files, acceptance criteria, and explicit exclusions. Preserve unrelated changes.
- Confirm that lesson, example, exercise, and assessment content is about programming or computer science.

### 2. Modular Implementation

- Keep every React Hook unconditional and at the top level of its component, before any early return.
- Preserve domain ownership and boundaries in `src/context/` and `src/services/`. Route UI state through the established context/service contracts.
- Keep components focused; reuse existing tokens and shared UI patterns before adding new variants.
- Keep coding curriculum strictly focused on programming and computer science. Validate examples, terminology, and difficulty against the intended learner level.
- Make responsive, keyboard, focus, empty, loading, error, disabled, and selected states part of the implementation where relevant.
- Avoid unrelated refactors and do not overwrite existing user changes.

### 3. Static & Build Verification

Run these checks after implementation:

```bash
npm run build
git diff --check
```

- Resolve new build errors and whitespace errors before handoff.
- Inspect build output and changed code for new React/runtime warnings. The target is zero new console warnings; record any existing baseline warning separately.
- Report the exact commands run and their results. A successful build does not prove visual or interaction correctness.

### 4. Visual & Interaction Gate

Visual changes are not complete until the relevant screens have been checked at both reference viewports:

- Desktop: `1440x900`.
- Mobile: `390x844`.

Use this checklist on affected routes and shared components:

- [ ] No horizontal overflow, clipped content, hidden labels, truncated controls, or unintended nested scrolling.
- [ ] Root `html`, `body`, and `#root` retain the dark canvas `#181A1D`, `color-scheme: dark`, and `overscroll-behavior-y: none`; macOS rubber-band scrolling never reveals a white gap.
- [ ] Header popovers are mutually exclusive: opening one closes the others; `Escape` and outside click dismiss the active popover.
- [ ] Modal backdrops dismiss on outside click; clicks inside the dialog do not dismiss it; keyboard dismissal and focus behavior remain usable.
- [ ] Full-viewport chat and split-screen workspaces use a contained flex layout: header stays fixed, body scrolls within `min-height: 0`, and footer/composer stays pinned and reachable.
- [ ] Primary and secondary/cancel actions have clear contrast, visible focus, and adequate hit areas.
- [ ] Adjacent action buttons do not overlap, collide, or become unreachable at either viewport.
- [ ] Text, controls, borders, selected states, and disabled states remain legible against their actual surfaces.
- [ ] Navigation, forms, menus, dialogs, and task actions work with pointer and keyboard input.
- [ ] Content remains on-topic for programming and computer science.

Record which routes and viewports were actually inspected. If browser inspection was unavailable, state that the visual gate remains pending instead of claiming it passed.

### 5. Atomic Git Checkpoint (after convergence)

- Review `git status` and `git diff` before staging. Stage only files belonging to the completed task.
- Keep each commit focused on one coherent change; do not include unrelated user work.
- Use this commit message convention:

```text
<type>(<scope>): <imperative summary>
```

Allowed types: `feat`, `fix`, `refactor`, `style`, `docs`, `test`, `chore`.

Examples:

```text
fix(header): make workspace popovers mutually exclusive
docs(workflow): define frontend delivery quality gates
```

- Make one atomic commit after the relevant verification gates pass. Report the commit hash and included files. Do not commit unrelated or unverified work.

## Migration plan

### Phase A — Inventory and ownership

Map the remaining `app.css` selectors to their owning routes/components. Identify duplicate declarations, overrides, global leakage, and rules already represented by `DESIGN_SYSTEM.md` tokens. Record selector ownership before moving rules.

### Phase B — Tokenize and extract by feature

Move shared colors, typography, spacing, borders, radii, and focus treatments into the canonical token layer. Extract feature and role-page rules into focused stylesheets imported by their owning page or component. Keep selector behavior and responsive breakpoints stable during each extraction.

### Phase C — Replace legacy overrides

For each migrated feature, remove the corresponding obsolete `app.css` rules in the same scoped change. Search for remaining selector consumers before deletion. Compare desktop and mobile states after each slice, and retain a short-lived compatibility rule only when a verified consumer still needs it.

### Phase D — Route-level lazy loading

Introduce `React.lazy()` for route page modules and render them beneath the existing router-level `Suspense` boundary with a layout-consistent loading fallback. Keep shared layouts, providers, and critical shell code eager where needed. Verify direct URL loads, refreshes, role-protected routes, error behavior, and navigation between lazy routes.

### Phase E — Bundle and regression acceptance

Run the production build and inspect Vite chunk output. Confirm the oversized entry chunk is split into route chunks, shared dependencies are not duplicated unnecessarily, and no route fails on direct load. Re-run the visual gate at `1440x900` and `390x844`; remove `app.css` only when its remaining owned rules and imports have been eliminated and verified.

Treat each phase as a separate reviewable change. Do not combine a broad stylesheet migration with route splitting unless the affected routes and regressions can still be verified independently.
