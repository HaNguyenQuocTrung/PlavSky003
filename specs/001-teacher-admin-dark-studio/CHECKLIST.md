# Quality & Analyst Gate — Teacher & Admin Graphite Studio Dark Migration

> This checklist is pending implementation and evidence. Do not mark a gate complete until the final candidate has been tested.

## Approval and scope

- [ ] `SPEC_STATUS: APPROVED` by a named human reviewer in `APPROVAL.md`.
- [ ] `PLAN_STATUS: APPROVED` by a named human reviewer in `APPROVAL.md`.
- [ ] All Teacher routes and all Admin routes are included or explicitly dispositioned in the approved plan.
- [ ] No Student/Parent behavior, business rule, role, or data ownership changed outside approved scope.

## Constitution and architecture

- [ ] Product remains an interactive coding and computer science learning platform.
- [ ] React Hooks remain unconditional and precede early returns.
- [ ] Six `DemoContext` domain boundaries and `useDemo()` contract remain intact.
- [ ] No unapproved schema or persistence change was introduced.
- [ ] Role and data authorization behavior remains correct for Student, Teacher, Parent, and Admin.
- [ ] Graphite Studio Dark follows `DESIGN_SYSTEM.md`; no `!important` override workaround was added.

## Automated verification

- [ ] `npm run build` — result, date, candidate, and evidence: [Pending]
- [ ] `git diff --check` — result, date, candidate, and evidence: [Pending]
- [ ] Vitest unit tests — exact command and results: [Pending]
- [ ] Vitest repository/domain tests — exact command and results: [Pending]
- [ ] Playwright authentication and denied-role checks: [Pending]
- [ ] Playwright keyboard-first lesson and quiz flows: [Pending]
- [ ] Playwright modal dismissal checks: [Pending]
- [ ] Playwright mutually exclusive header popover checks: [Pending]
- [ ] Playwright Teacher/Admin route and workflow checks: [Pending]
- [ ] Student/Parent regression checks for shared routes/layout: [Pending]

## Visual, accessibility, and performance review

- [ ] Every in-scope Teacher route inspected at desktop `1440x900`.
- [ ] Every in-scope Admin route inspected at desktop `1440x900`.
- [ ] Every in-scope Teacher route inspected at mobile `390x844`.
- [ ] Every in-scope Admin route inspected at mobile `390x844`.
- [ ] Contrast, focus visibility, keyboard operation, labels, zoom, and reduced motion checked.
- [ ] No clipping, horizontal overflow, overlapping controls, or unreachable actions.
- [ ] Modal dismissal, mutually exclusive popovers, dark overscroll, and relevant pinned workspace controls checked.
- [ ] Direct URL load, refresh, lazy fallback, and protected route behavior checked.
- [ ] Production initial JavaScript bundle measured and below 500 kB; record actual Vite output: [Pending]

## Spec-to-code trace matrix

| Requirement / AC | Implementation file(s) and symbol(s) | Automated test ID(s) | Visual/manual evidence | Result |
|---|---|---|---|---|
| AC-01 | [Pending] | [Pending] | [Pending] | PENDING |
| AC-02 | [Pending] | [Pending] | [Pending] | PENDING |
| AC-03 | [Pending] | [Pending] | [Pending] | PENDING |
| AC-04 | [Pending] | [Pending] | [Pending] | PENDING |
| AC-05 | [Pending] | [Pending] | [Pending] | PENDING |
| AC-06 | [Pending] | [Pending] | [Pending] | PENDING |
| AC-07 | [Pending] | [Pending] | [Pending] | PENDING |
| AC-08 | [Pending] | [Pending] | [Pending] | PENDING |
| AC-09 | [Pending] | [Pending] | [Pending] | PENDING |

## Analyst decision

- **Reviewer / auditor:** [Pending]
- **Candidate revision:** [Pending]
- **Date:** [Pending]
- **Open defects / gap tasks:** [Pending]
- **Decision:** `PENDING`
- **Evidence location:** [Pending]

