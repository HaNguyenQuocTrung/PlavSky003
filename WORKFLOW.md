# PlavSky Development Workflow

## Purpose and scope

This workflow is the required delivery standard for every development task. It applies to UI, frontend, content, and shared application changes. Read it together with `DESIGN_SYSTEM.md` before editing. Coding curriculum content must stay strictly within programming, software development, and computer science; do not introduce unrelated school subjects or off-topic lessons.

## Mandatory 5-Stage Delivery Pipeline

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

### 5. Atomic Git Checkpoint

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
