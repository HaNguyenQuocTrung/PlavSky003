# Feature Specification — Global Account, Theme & Language Settings

> This document describes user outcomes. Technical implementation decisions belong in the approved technical plan.

## 1. Problem and purpose

- **Problem:** Users across Student, Teacher, Parent, and Admin workspaces cannot manage their interface preferences and account options from one consistent place.
- **Why now:** A shared settings experience makes the workspace easier to use, supports Vietnamese and English, and gives users a clear place to review their account and demo-session controls.
- **Desired outcome:** Every signed-in role can open global settings from the profile area or top bar, change language and appearance, review account details, and access clearly explained account-management actions.

## 2. Target users and roles

| Role | Need / responsibility | In-scope access |
|---|---|---|
| Student | Personalize the learning workspace and review their account | Own settings and account overview |
| Teacher | Personalize the teaching workspace and review their account | Own settings and account overview |
| Parent | Personalize the family workspace and review their account | Own settings and account overview |
| Admin | Personalize the administration workspace and review their account | Own settings and account overview |

## 3. User stories

- **US-01 — Language:** As a signed-in user, I want to switch between Vietnamese and English so that I can use the interface in my preferred language.
- **US-02 — Appearance:** As a signed-in user, I want Dark, Light, and Auto appearance options so that the workspace follows my preference and device setting.
- **US-03 — Account overview:** As a signed-in user, I want to review my name, role, email, and workspace identity so that I can confirm which account is active.
- **US-04 — Account security:** As a signed-in user, I want clear password and two-step verification controls so that I understand which account protections are available and their current state.
- **US-05 — Session management:** As a signed-in user, I want to review the current demo session, sign out, and reset demo workspace data after confirmation.

## 4. Scope

### In scope

- A global settings modal or page available from the bottom-left profile card and top bar for all four roles.
- Vietnamese (`VI`) and English (`EN`) interface language selection with persistence across reloads.
- Dark, Light, and Auto theme selection with persistence; Auto follows the device appearance preference.
- A Light theme with readable surfaces, text, borders, controls, focus states, and status colors.
- Account overview showing display name, role, email, and the available workspace/account ID.
- A password-change form with current password, new password, confirmation, and clear validation. It is explicitly labelled **Demo Preview (client-side simulation)** and never changes an authenticated credential.
- A two-step verification setup experience with simulated authenticator setup information, one-time backup-code preview, and an enabled-state indicator. It is explicitly labelled **Demo Preview (client-side simulation)** and never protects an account.
- Current demo-session information, sign-out action, and a confirmed reset of local demo workspace data (all local demo accounts, learning records, classroom/assignment/admin demo records, and goals). The user's language and appearance preferences remain intact.
- Explicit **Demo Preview (client-side simulation)** disclosure beside Password Change, 2-Step Verification, and Active Session controls until trusted server-side authentication is integrated.

### Out of scope

- Production identity provider, server-side authentication, remote session revocation, or recovery workflows.
- Claiming that browser-only settings provide production-grade password protection or multi-factor authentication.
- Changing role assignment, account ownership, or Student/Parent connection permissions.
- Translating learning content authored as curriculum data unless it is part of the interface chrome.

## 5. User journey and behavior

1. A signed-in user opens Settings from the profile card or top bar.
2. The user changes language or appearance and sees the interface update; the selection remains after reload.
3. The user reviews their account identity and the current session details.
4. The user opens password or two-step verification controls, completes the supported flow, and receives a clear status message that accurately describes demo limitations.
5. The user may sign out or request a workspace reset; reset requires an explicit confirmation that explains which demo data will be cleared.
6. Invalid input, unavailable security operations, storage errors, and cancelled destructive actions are communicated accessibly without losing unrelated data.

## 6. Business rules and constraints

- Settings are available to authenticated Student, Teacher, Parent, and Admin accounts and apply only to the current browser profile.
- The account role, email, and Student ID are identity fields and cannot be edited through settings.
- Theme and language preferences are user-level interface preferences and must not change learning records or role permissions.
- Password Change, 2-Step Verification, and Active Session controls must each remain visibly labelled **Demo Preview (client-side simulation)** until trusted server-side authentication is integrated.
- Passwords, authenticator secrets, and backup codes must not be stored in browser storage or logs. Demo-only values exist only in the current in-memory interaction.
- Reset must require confirmation, clear all local PlavSky demo workspace records and goals, preserve interface preferences, and return to the signed-out entry flow.
- Vietnamese IME composition must be respected in text inputs; intermediate composition text must not be prematurely processed.

## 7. Measurable acceptance criteria

- **AC-01:** Given any authenticated role, when Settings is opened from either supported entry point, then the same settings sections are available and show that account's details.
- **AC-02:** Given either language option, when selected, then supported interface labels update immediately and the choice survives reload.
- **AC-03:** Given Dark, Light, or Auto, when selected, then all authenticated workspace surfaces remain readable and the preference survives reload; Auto responds to device preference changes.
- **AC-04:** Given an account overview, when displayed, then name, role, email, and available account/workspace ID match the current authenticated profile.
- **AC-05:** Given password-change input, when values are invalid or do not match, then the form reports the specific validation error; valid input produces only a demo preview confirmation and never changes a credential.
- **AC-06:** Given the demo authentication boundary, when Password Change, 2-Step Verification, or Active Session controls are shown, then each is visibly labelled **Demo Preview (client-side simulation)** and never claims production protection. The 2FA preview can be enabled/disabled and shows simulated setup and backup codes only in memory.
- **AC-07:** Given a user requests a workspace reset, when confirmation is cancelled, then data remains unchanged; when confirmed, then all local demo workspace data and goals are cleared, interface preferences remain, and the user is returned to the signed-out entry state.
- **AC-08:** Given a user signs out, when the action completes, then the session is unauthenticated and the login entry is shown.
- **AC-09:** Given Vietnamese IME composition in a settings text field, when composition is active, then intermediate input is preserved and committed text is processed after composition completes.
- **AC-10:** Given desktop `1440x900` and mobile `390x844`, when Settings is used by each role, then all controls remain visible, keyboard-operable, labelled, and free from horizontal overflow.

## 8. Accessibility and responsive expectations

- All controls have visible labels, accessible names, keyboard operation, and visible focus.
- Dialogs expose dialog semantics, manage focus, and support Escape and explicit close actions where appropriate.
- Status and validation messages are announced to assistive technology.
- Desktop and mobile layouts keep settings sections readable and actions reachable without horizontal scrolling.
- Light and dark themes maintain readable contrast; Auto follows `prefers-color-scheme` and responds to changes.
- Reduced-motion preferences are respected.

## 9. Open questions and assumptions

| ID | Question / assumption | Owner | Resolution needed by |
|---|---|---|---|
| Q-01 | Password Change, 2-Step Verification, and Active Session controls remain explicitly labelled Demo Preview (client-side simulation) until trusted server-side authentication is integrated. | Product owner | Resolved 2026-11-19 |
| Q-02 | Simulated 2FA setup and backup codes are ephemeral in-memory preview values and do not provide account protection. | Product owner | Resolved 2026-11-19 |
| Q-03 | Reset clears all local demo accounts, learning records, shared demo workspace records, and goals while preserving interface preferences. | Product owner | Resolved 2026-11-19 |

## 10. Specification sign-off

- **Author:** Product/engineering draft
- **Created:** 2026-11-19
- **Approval record:** `APPROVAL.md`
- **Specification status:** `APPROVED` — Ha Nguyen Quoc Trung, 2026-11-19.
