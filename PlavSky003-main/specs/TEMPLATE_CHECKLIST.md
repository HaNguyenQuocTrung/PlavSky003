# Quality & Analyst Gate — [Feature name]

> Complete this checklist against the final candidate. Link evidence and record exact commands, versions, routes, viewports, and results. A checked box without evidence is not a passed gate.

## Approval and scope

- [ ] `SPEC_STATUS: APPROVED` in the feature `APPROVAL.md` by a named human reviewer.
- [ ] `PLAN_STATUS: APPROVED` in the feature `APPROVAL.md` by a named human reviewer.
- [ ] Implementation scope matches the approved specification and plan.
- [ ] No unapproved scope, architecture, schema, or permission changes remain.

## Constitution and architecture

- [ ] Product content remains within coding and computer science.
- [ ] React Hooks are unconditional and declared before early returns.
- [ ] Six `DemoContext` domain boundaries and `useDemo()` contract are preserved or changed only as approved.
- [ ] Every persisted payload has an explicit schema version and runtime validation, including migration and invalid-data handling.
- [ ] No plaintext passwords or sensitive PII are stored in `localStorage`.
- [ ] Input validation/sanitization and role/data authorization checks are verified.
- [ ] Graphite Studio Dark follows `DESIGN_SYSTEM.md`; no `!important` override workaround was added.

## Automated verification

- [ ] `npm run build` — result, date, and evidence: [Record]
- [ ] `git diff --check` — result, date, and evidence: [Record]
- [ ] Vitest unit tests — command, pass/fail counts, and evidence: [Record]
- [ ] Vitest repository/domain tests — command, pass/fail counts, and evidence: [Record]
- [ ] Playwright authentication and denied-role checks — evidence: [Record]
- [ ] Playwright keyboard-first lesson/quiz checks — evidence: [Record]
- [ ] Playwright modal dismissal checks — evidence: [Record]
- [ ] Playwright mutually exclusive header popover checks — evidence: [Record]
- [ ] Feature-specific positive, negative, persistence, migration, and regression tests — evidence: [Record]

## Visual, accessibility, and performance review

- [ ] Desktop `1440x900` inspected on affected routes.
- [ ] Mobile `390x844` inspected on affected routes.
- [ ] Contrast, focus visibility, keyboard operation, semantic labels, zoom, and reduced motion checked.
- [ ] Overflow, clipping, modal dismissal, popovers, and action overlap checked.
- [ ] Dark root canvas and macOS overscroll behavior checked.
- [ ] Route direct loads, refresh, lazy-loading fallback, and role guards checked.
- [ ] Production initial JavaScript bundle measured and remains under 500 kB; record actual output: [Record]

## Spec-to-code trace matrix

| Requirement / AC | Implementation file(s) and symbol(s) | Automated test ID(s) | Manual evidence (if applicable) | Result |
|---|---|---|---|---|
| AC-01 | [Paths / symbols] | [IDs] | [Evidence] | PENDING |
| AC-02 | [Paths / symbols] | [IDs] | [Evidence] | PENDING |

Add a row for every acceptance criterion and every additional normative requirement in `SPEC.md`. No requirement may be omitted or marked passed without evidence.

## Analyst decision

- **Reviewer / auditor:** [Name]
- **Candidate revision:** [Commit]
- **Date:** [YYYY-MM-DD]
- **Open defects / gap tasks:** [IDs or None]
- **Decision:** `PENDING` / `BLOCKED` / `READY FOR CONVERGENCE AUDIT`
- **Evidence location:** [Links / paths]

