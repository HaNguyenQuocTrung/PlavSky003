# Execution Tasks — Global Account, Theme & Language Settings

> Approved by Ha Nguyen Quoc Trung on 2026-11-19. Execute in order and record actual evidence.

## Execution rules

- Every task is atomic and traceable to `SPEC.md` acceptance criteria.
- Keep Password Change, 2-Step Verification, and Active Session labelled **Demo Preview (client-side simulation)**.
- Never persist password, authenticator secret, or backup-code values.
- Preserve unrelated working-tree changes and do not modify Mejin files.

## Ordered implementation tasks

### T01 — Add validated global preferences

- **Status:** `COMPLETED`
- **Depends on:** Approved SPEC and PLAN
- **Acceptance criteria:** AC-02, AC-03
- **Exact files:** `src/context/SettingsContext.jsx`, `src/main.jsx`, `tests/unit/settings-preferences.test.js`
- **Work:** Implement versioned VI/EN and dark/light/auto preference persistence, runtime validation, cross-tab sync, Auto media-query sync, and translation helper.
- **Verification:** `npm test`
- **Evidence / result:** `npm test` — 4 test files, 17 tests passed; production build passed. Preferences persist and Auto resolves from the emulated device scheme in Playwright E2E.

### T02 — Build the responsive settings experience

- **Status:** `COMPLETED`
- **Depends on:** T01
- **Acceptance criteria:** AC-04, AC-05, AC-06, AC-09, AC-10
- **Exact files:** `src/components/SettingsDrawer.jsx`, `src/styles/settings.css`
- **Work:** Add language/theme controls, profile summary, password validation preview, simulated 2FA toggle/setup/backup-code preview, session card, IME-safe inputs, accessible dialog, and responsive styling. Keep every security disclosure explicit.
- **Verification:** `npm run build`; `npm test`
- **Evidence / result:** Responsive dialog inspected at 1440x900 and 390x844. All three security disclosures appear in the UI; password, simulated secret and backup codes are verified absent from browser storage. IME composition and keyboard behavior pass E2E.

### T03 — Integrate global entry points and confirmed workspace reset

- **Status:** `COMPLETED`
- **Depends on:** T01, T02
- **Acceptance criteria:** AC-01, AC-04, AC-07, AC-08
- **Exact files:** `src/layouts/Layouts.jsx`, `src/context/DemoContext.jsx`, `src/context/GoalsContext.jsx`
- **Work:** Open the shared drawer from the sidebar profile card and topbar for all roles. Add confirmed reset of `plavsky-demo` and `plavsky-goals`, preserve interface preferences, and return to signed-out login state.
- **Verification:** `npm run build`; `npm run test:e2e`
- **Evidence / result:** Student, Teacher, Parent, and Admin entry-point tests pass. Confirmed reset removes `plavsky-demo` records and `plavsky-goals`, retains `plavsky-ui-preferences`, and routes to `/login`.

### T04 — Verify feature and regressions

- **Status:** `COMPLETED`
- **Depends on:** T03
- **Acceptance criteria:** AC-01 through AC-10
- **Exact files:** `tests/unit/settings-preferences.test.js`, `tests/e2e/account-theme-language-settings.spec.js`, `specs/003-account-theme-language-settings/CHECKLIST.md`
- **Work:** Add and run feature E2E coverage for all roles, persistence, theme emulation, demo security disclosures, reset behavior, IME handling, keyboard use, and responsive layout. Run the existing regression suite.
- **Verification:** `npm run build`; `npm test`; `npm run test:e2e`; `git diff --check`
- **Evidence / result:** `npm run build` passed (265.79 kB initial JS); `npm test` passed (17/17); `npm run test:e2e` passed (34/34); `git diff --check` passed. Feature E2E includes role access, preference persistence, Auto theme, security previews, reset, IME, keyboard focus, and desktop/mobile overflow checks.

## Convergence Gap Tasks — Append Only

> The Convergence Auditor appends a uniquely numbered task for every requirement gap, failed check, or missing evidence item. Never delete or renumber an entry.
