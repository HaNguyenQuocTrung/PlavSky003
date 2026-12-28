# Technical Plan — Global Account, Theme & Language Settings

## 1. Approved specification reference

- **Feature folder:** `specs/003-account-theme-language-settings/`
- **Specification revision:** Security disclosure and reset scope decision, 2026-11-19
- **Approved acceptance criteria:** AC-01 through AC-10
- **Known constraints:** Browser-only demo authentication; no server-side credential verifier or trusted MFA provider. Password Change, 2-Step Verification, and Active Session must each display `Demo Preview (client-side simulation)`.

## 2. Architecture and design

- **Current behavior and ownership:** `AppLayout` in `src/layouts/Layouts.jsx` owns the authenticated shell for all four roles. `DemoContext` owns the active demo profile and logout operation. `studentRepository.js` persists the shared demo workspace under `plavsky-demo`; `GoalsContext` persists goals under `plavsky-goals`. `main.jsx` imports the canonical Graphite Studio Dark stylesheet last.
- **Proposed design:** Add a focused `SettingsContext` and `SettingsDrawer`. The provider owns validated, versioned interface preferences (`language`, `theme`) and synchronizes them across tabs. The drawer owns transient form/preview state. `AppLayout` opens the same drawer from the sidebar profile card and topbar profile control for every authenticated role. Existing `useDemo()` identity fields remain read-only.
- **Theme behavior:** Set `data-theme="dark|light"` on the document root. `auto` resolves to the current `prefers-color-scheme` value and follows media-query changes. Dark remains the default. Light tokens override the canonical studio tokens at the root, preserving component selectors and layout.
- **Language behavior:** `VI` and `EN` are stored in the interface-preference record. Settings labels, shared shell navigation, dashboard headings/summaries, profile labels, feedback, and global controls use a small translation dictionary; feature-owned curriculum data remains authored content.
- **Security preview:** Validate current/new/confirmation password fields in memory and show a demo-only preview result. Generate a random simulated authenticator secret and backup-code preview only in component state; clear these values when the drawer closes. Never persist credentials, secrets, or backup codes. Active Session displays current browser-session metadata and explicitly discloses that remote session controls are simulated.
- **Reset behavior:** Require an in-app confirmation dialog. Clear `plavsky-demo` and `plavsky-goals`, reset the active demo provider to its signed-out blank state, retain `plavsky-ui-preferences`, and navigate to `/login`. Keep the existing sign-out behavior for ordinary logout.
- **IME behavior:** Text fields that validate or submit on keyboard interaction track `compositionstart`/`compositionend`; defer the post-composition action with `queueMicrotask` so Enter during Vietnamese IME composition does not submit an incomplete value.

## 3. Component and route impact

| Area | Current owner | Planned change | User-visible effect |
|---|---|---|---|
| Shared shell | `src/layouts/Layouts.jsx` | Add sidebar and topbar Settings entry points and drawer mount | Same settings experience for Student, Teacher, Parent, Admin |
| Preferences | New `src/context/SettingsContext.jsx` | Versioned preference persistence, theme resolution, translation helper | Language/theme updates persist and apply live |
| Settings UI | New `src/components/SettingsDrawer.jsx` | Responsive accessible dialog with Appearance, Language, Account, Security, Session | All settings and demo preview actions in one place |
| Theme | New `src/styles/settings.css` (loaded after `studio-dark.css`) | Add light token layer and settings styles | Readable Light theme while preserving Dark theme |
| Provider setup | `src/main.jsx` | Mount SettingsProvider and import settings stylesheet | Preferences available across authenticated routes |
| Demo reset | `src/context/DemoContext.jsx`, `src/context/GoalsContext.jsx` | Expose a reset operation that clears demo workspace and goals | Confirmed reset returns to signed-out entry |
| Route | Existing `/settings` redirect | Keep route compatibility; open drawer from shared shell | Settings entry points work across roles |

No new route is required. Direct `/settings` continues to redirect to `/profile`; settings are a shared shell dialog. Existing route guards remain unchanged.

## 4. Data schema and persistence

| Entity / payload | Current shape | Proposed shape | Schema version | Validation / migration |
|---|---|---|---|---|
| `plavsky-ui-preferences` | Absent | `{ schemaVersion: 1, language: "VI"|"EN", theme: "dark"|"light"|"auto" }` | 1 | Validate record, version and enums on read/write; invalid/malformed value falls back to `{EN,dark}` without touching learning data |
| `plavsky-demo` | Existing repository-managed demo state | Unchanged | Existing repository contract | No new fields; reset uses the repository storage key |
| `plavsky-goals` | Existing repository-managed goal array | Unchanged | Existing repository contract | Reset uses the GoalsContext/repository storage key |
| Password/2FA preview state | Absent | Component memory only | N/A | Clear on drawer close/unmount; never log or persist |
| Session preview | Current browser tab metadata | Runtime-only current-session start and user-agent summary | N/A | No remote-session claim or persistent session token |

Preference writes must be guarded against unavailable storage. A failed preference write leaves the in-memory choice active and exposes a non-blocking status message. Reset must remove only the two documented demo-data keys and retain the versioned preference key.

## 5. Domain boundaries and authorization

- **Owning modules:** New `SettingsContext` owns UI preferences. Existing `DemoContext` remains the owner of active demo identity and demo reset orchestration. Existing `GoalsContext` remains the owner of goal state.
- **`useDemo()` contract:** Add only the reset operation needed by settings; preserve all existing fields and operations.
- **Role and ownership:** Settings are available only after `AppLayout` confirms an authenticated account with one of the four known roles. Account identity fields are display-only.
- **Parent restrictions:** Settings do not read or modify connected Student records, approval state, or Parent permissions.
- **Trust boundary:** All security controls are local simulations. Client state and localStorage remain user-controlled and do not establish production identity or authorization.

## 6. UI/UX constraints

- Follow `DESIGN_SYSTEM.md` and Graphite Studio Dark tokens. Dark is the default and must remain visually unchanged.
- Affected viewports: desktop `1440x900`; mobile `390x844`.
- Drawer uses dialog semantics, labelled sections, Escape/backdrop close, focus-visible controls, and responsive vertical scrolling. Destructive reset uses a second explicit confirmation.
- Language selector and theme selector are keyboard operable segmented controls/selectors. Status and validation messages use `aria-live`.
- Light theme defines canvas, panel, raised surface, hover, border, highlight, primary/secondary/muted text, and semantic accents. Inputs, buttons, badges, tables, modal, and focus states inherit these tokens.
- Keep `src/styles/app.css` ownership untouched; append a dedicated settings stylesheet after the canonical studio stylesheet.
- Respect reduced motion. Do not modify Mejin components or styles.

## 7. Performance and security

- Settings are part of the existing authenticated shell and add no route chunk boundary.
- Keep the production initial JavaScript bundle below 500 kB; record actual Vite output.
- Validate password length and confirmation in the form handler; never treat client validation as credential verification.
- Do not store password fields, simulated authenticator secrets, or backup codes in localStorage, sessionStorage, URLs, or logs.
- Reset is destructive to local demo records and therefore requires explicit confirmation. Preference storage is preserved.
- Residual risk: browser-only demo auth cannot validate a current password, protect MFA secrets, or revoke a server session. UI disclosures must remain adjacent to each corresponding control.

## 8. Automated test design

| Test ID | Layer | Scenario | Expected result | Acceptance criteria |
|---|---|---|---|---|
| UT-01 | Vitest | Validate preference schema and defaults | Valid enum values accepted; malformed/version mismatch falls back safely | AC-02, AC-03 |
| UT-02 | Vitest | Resolve Auto theme | Light/dark media preference maps correctly | AC-03 |
| RT-01 | Vitest | Preference persistence | Language/theme round-trip and invalid-data recovery | AC-02, AC-03 |
| E2E-01 | Playwright | Open settings from sidebar and topbar for all roles | Same dialog and current account identity | AC-01, AC-04 |
| E2E-02 | Playwright | Switch VI/EN and Dark/Light/Auto; reload | Labels/theme update and persist; Auto follows emulated scheme | AC-02, AC-03 |
| E2E-03 | Playwright | Password validation and simulated 2FA | Specific errors, visible demo disclosures, ephemeral setup/backup-code preview | AC-05, AC-06 |
| E2E-04 | Playwright | Session preview and reset cancel/confirm | Session disclosure visible; cancel preserves data; confirm clears demo data and retains preferences | AC-06, AC-07 |
| E2E-05 | Playwright | Vietnamese IME composition | Enter during composition does not prematurely submit | AC-09 |
| E2E-06 | Playwright | Desktop/mobile dialog operation | Keyboard operation, close behavior, no horizontal overflow | AC-10 |

Also run the existing authentication/role, lesson/quiz, modal-dismissal, and mutually-exclusive-popover E2E suite as regression coverage. Exact commands: `npm run build`, `npm test`, `npm run test:e2e`, and `git diff --check`.

## 9. Implementation sequence and rollback

1. Add validated preference storage, provider, theme resolution, and translation dictionary.
2. Add responsive settings dialog and demo-only security/account/session interactions.
3. Integrate sidebar/topbar entry points and demo workspace reset with the existing providers.
4. Add unit and Playwright coverage; run all required checks and convergence audit.
5. Rollback by reverting only the feature files; remove `plavsky-ui-preferences` only if the feature is intentionally removed. Existing learning and classroom data formats remain unchanged.

## 10. Risks and decisions

| ID | Risk / decision | Likelihood / impact | Mitigation / owner |
|---|---|---|---|
| R-01 | Users mistake simulated controls for production security | Medium / High | Persistent per-control disclosure and no credential/MFA persistence / Product |
| R-02 | Light tokens expose hard-coded dark surfaces | Medium / Medium | Scope token overrides to authenticated shell and inspect all affected component states / Frontend |
| R-03 | Reset accidentally removes preferences or leaves goal records | Low / High | Explicit two-key reset contract and E2E assertions / Frontend + QA |
| R-04 | Vietnamese IME Enter handling submits intermediate composition | Medium / Medium | Composition tracking and deferred post-composition handling / Frontend + QA |
| R-05 | Preference storage is malformed or unavailable | Medium / Low | Runtime validation, safe defaults, in-memory fallback / Frontend |

## 11. Plan sign-off

- **Author:** Product/engineering draft
- **Created:** 2026-11-19
- **Approval record:** `APPROVAL.md`
- **Plan status:** `APPROVED` — Ha Nguyen Quoc Trung, 2026-11-19.
