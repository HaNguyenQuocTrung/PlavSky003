# Technical Plan — [Feature name]

> Create this plan only after `APPROVAL.md` records `SPEC_STATUS: APPROVED`. The plan translates the approved outcomes into an implementation and verification design. Any change to user-visible scope must return to `SPEC.md` and receive renewed specification approval.

## 1. Approved specification reference

- **Feature folder:** [Path]
- **Specification revision / commit:** [Reference]
- **Approved acceptance criteria:** [AC IDs]
- **Known constraints and open questions:** [References]

## 2. Architecture and design

- **Current behavior and ownership:** [Observed implementation and callers]
- **Proposed design:** [Responsibilities, data flow, boundaries]
- **Alternatives considered:** [Options and reason for selection]
- **Failure and recovery behavior:** [Invalid, missing, stale, or denied states]

## 3. Component and route impact

| Area | Current owner | Planned change | User-visible effect |
|---|---|---|---|
| Route | [Route/module] | [Change] | [Effect] |
| Component | [Component] | [Change] | [Effect] |
| Shared shell | [Owner or none] | [Change] | [Effect] |

List exact route paths and direct-load/refresh implications. Identify lazy-loading boundaries and fallback behavior where applicable.

## 4. Data schema and persistence

| Entity / payload | Current shape | Proposed shape | Schema version | Validation / migration |
|---|---|---|---|---|
| [Name] | [Shape] | [Shape] | [Version] | [Rules] |

Document required fields, optional fields, invariants, runtime validation, migration from existing versions, malformed-data handling, and rollback compatibility. Never persist plaintext passwords or sensitive PII in browser storage.

## 5. Domain boundaries and authorization

- Owning `src/context/demo/*Domain.js` module(s): [Names]
- `DemoContext.jsx` / `useDemo()` contract impact: [None or exact change]
- Role and ownership checks: [Student / Teacher / Parent / Admin]
- Parent approval and connected-Student restrictions: [Rules]
- Trust boundary (client versus server): [Explanation]

## 6. UI/UX constraints

- Follow `DESIGN_SYSTEM.md` and Graphite Studio Dark tokens/components.
- Affected viewports: desktop `1440x900`; mobile `390x844`; add other sizes where justified.
- Keyboard, focus, modal, popover, overflow, contrast, loading, empty, error, and disabled states: [Details]
- Legacy `app.css` selectors/imports affected and ownership evidence: [Details]
- Accessibility and reduced-motion behavior: [Details]

## 7. Performance and security

- Route-level `React.lazy()` / `Suspense` boundaries: [Details]
- Initial bundle target under 500 kB and measurement method: [Details]
- Input validation/sanitization and safe rendering: [Details]
- Sensitive data and logging review: [Details]
- Threats, mitigations, and residual risks: [Details]

## 8. Automated test design

| Test ID | Layer | Scenario | Expected result | Acceptance criteria |
|---|---|---|---|---|
| UT-01 | Vitest unit | [Scenario] | [Result] | [AC IDs] |
| RT-01 | Vitest repository/domain | [Scenario] | [Result] | [AC IDs] |
| E2E-01 | Playwright | Authentication and denied role access | [Result] | [AC IDs] |
| E2E-02 | Playwright | Keyboard-first lesson and quiz flow | [Result] | [AC IDs] |
| E2E-03 | Playwright | Modal keyboard/backdrop dismissal | [Result] | [AC IDs] |
| E2E-04 | Playwright | Mutually exclusive header popovers | [Result] | [AC IDs] |

Add feature-specific positive, negative, persistence, migration, responsive, and regression cases. State exact commands and required test data. Missing test infrastructure is a release-blocking gap and must become a task.

## 9. Implementation sequence and rollback

1. [Foundation / contract change]
2. [Implementation slice]
3. [Integration and regression checks]
4. [Rollback or recovery procedure]

## 10. Risks and decisions

| ID | Risk / decision | Likelihood / impact | Mitigation / owner |
|---|---|---|---|
| R-01 | [Risk] | [Assessment] | [Mitigation] |

## 11. Plan sign-off

- **Author:** [Name]
- **Created:** [YYYY-MM-DD]
- **Approval record:** `APPROVAL.md`
- **Plan status:** `PENDING` until the human reviewer records `APPROVED`.
