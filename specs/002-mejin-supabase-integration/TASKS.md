# Execution Tasks — PlavSky & Mejin AI Tutor Integration
> **Architecture/status superseded (2026-12-28):** The original standalone tutor-service proxy proposal and task statuses below are preserved as historical chronology, not the current release checklist. PlavSky now uses the centrally managed Gemini backend and Phase 1–5 contracts. See `AI_TUTOR_BACKEND_CONTRACT.md`, `backend/README.md`, and `docs/audits/PLAVSKY_DEFAULT_AI_AUDIT.md` for current behavior and staging acceptance.

**Status: IMPLEMENTED LOCALLY — Convergence audit pending external production prerequisites**

> The project owner explicitly approved both gates. Implementation may proceed against the approved plan; do not represent the browser-local demo identity as production authentication.

## Execution rules

- **Current status:** `IMPLEMENTED LOCALLY`; production release is blocked on verified server identity, production proxy, and real service credential/contract validation.
- After both approvals, every task must have a unique ID, exact file paths, a concrete result, dependencies, acceptance-criterion references, and verification commands.
- Do not start a task while its dependency or required approval is incomplete.
- Keep tasks small enough to review independently. Record actual results; never mark a task complete based on intention.
- When scope or architecture changes, stop and obtain the required renewed approval before continuing.
- Gap tasks are append-only. Never delete, renumber, or rewrite a prior convergence-gap entry; mark its resolution in a later audit entry.

## Ordered implementation tasks

| ID | Task | Files | Dependencies | Acceptance criteria | Verification |
|---|---|---|---|---|---|
| T-01 | Configure same-origin development proxy and document production proxy security contract | `vite.config.js`, `.env.example`, `specs/002-mejin-supabase-integration/AI_TUTOR_BACKEND_CONTRACT.md` | Both approvals | AC-01, AC-06, AC-08 | **DONE** — proxy header unit tests; no client secret references |
| T-02 | Add stable opaque account IDs to demo account records and preserve them through snapshots/sign-in | `src/context/demo/authDomain.js`, `src/pages/PublicPages.jsx`, `src/context/DemoContext.jsx` | T-01 | AC-06, AC-07, AC-10 | **DONE** — 3 identity tests pass |
| T-03 | Implement Mejin same-origin service client, scoped conversation pointers, timeout, validation, and labeled offline fallback | `src/context/MejinContext.jsx`, `src/data/mejinResponses.js`, `src/components/MejinChat.jsx` | T-01, T-02 | AC-01, AC-05, AC-06, AC-07, AC-08, AC-10, AC-11, AC-12 | **DONE LOCALLY** — request/continuation, scope isolation, fallback, and retry browser tests pass; live service behavior remains unverified |
| T-04 | Add role-aware Mejin route and Student lesson entry with allowlisted context | `src/App.jsx`, `src/layouts/Layouts.jsx`, `src/pages/MejinPage.jsx`, `src/pages/LearningPages.jsx` | T-02, T-03 | AC-02, AC-03, AC-04, AC-09 | **DONE LOCALLY** — role and lesson browser tests pass |
| T-05 | Add required automated test infrastructure and regression suites | `package.json`, `package-lock.json`, `vitest.config.js`, `playwright.config.js`, `tests/` | T-01–T-04 | AC-01–AC-12; Constitution Article III | **DONE FOR FEATURE SCOPE** — 14 Vitest and 14 Playwright tests pass on the latest full candidate run; full repository regression and live server behavior remain open |
| T-06 | Complete requirement audit and convergence loop | `CONVERGENCE_REPORT.md`, `TASKS.md`, `CHECKLIST.md` | T-01–T-05 | AC-01–AC-12 | **IN PROGRESS** — see convergence report |

## Convergence Gap Tasks — Append Only

| ID | Gap | Required resolution | Owner / dependency | Status |
|---|---|---|---|---|
| T-GAP-01 | Legacy standalone tutor integration has been retired. | Direct Gemini integration is implemented in the AWS Lambda backend; configure `GEMINI_API_KEY` in the protected server environment to enable live calls. | Project owner | IMPLEMENTED |
| T-GAP-02 | Authenticated backend integration | Cognito-authenticated `/api/v1/mejin/chat` is implemented in Lambda with role checks, context allowlisting, and atomic rate limiting. | Backend/auth owner | IMPLEMENTED |
| T-GAP-03 | Server-side Socratic behavior and coding-only scope are not verified against the Gemini model. | Add adversarial Gemini prompt/response evaluations for direct quiz answers, protected solution extraction, and out-of-scope prompts. | Project owner | OPEN |
| T-GAP-04 | Account-switch/logout cleanup and the full production authentication flow have code coverage gaps. | Add E2E logout/account-switch tests against the real authentication lifecycle and verify old conversation pointers cannot be reused. | Frontend/auth owner | OPEN |
| T-GAP-05 | Full repository regression, accessibility audit, and visual review have not been completed. | Run the project-wide authentication, role, lesson, quiz, modal, popover, keyboard, reduced-motion, and responsive review required by the Constitution. | QA / project owner | OPEN |

## Audit evidence supplements — append only

These notes add evidence and precise remaining work to the original gap entries. The original gap rows above remain unchanged.

| Gap ID | Requirement / AC | Observed evidence | Exact files | Required correction | Verification |
|---|---|---|---|---|---|
| T-GAP-01 | Legacy standalone tutor integration has been retired. | Direct Gemini integration is implemented in the AWS Lambda backend; configure `GEMINI_API_KEY` in the protected server environment to enable live calls. | Project owner | IMPLEMENTED |
| T-GAP-02 | Production identity and authorization | Cognito JWT, canonical account lookup, role enforcement, and per-user quota are enforced in Lambda; verify with staging Cognito identities. | `backend/src/domains/mejin.js`, `backend/src/lib/auth.js` | Staging authorization tests |
| T-GAP-03 | Gemini tutor policy | The server-side system instruction and answer/rubric exclusion are implemented; continue adversarial response-quality review before production launch. | `backend/src/domains/mejin.js` | Adversarial staging evaluation |
| T-GAP-04 | AC-06, AC-10; SPEC US-04 | Demo logout/account switching is now covered by Playwright; production authentication/session lifecycle remains absent. | `tests/e2e/mejin.spec.js`; production auth provider; `src/context/MejinContext.jsx` | Retain the demo regression and add the equivalent test against the production session provider once available. | `npm run test:e2e`; production auth E2E |
| T-GAP-05 | AC-11; SPEC lines 89–96; Constitution visual gate | Desktop/mobile standalone and embedded lesson screenshots have been captured; a full manual screen-reader, focus, contrast, zoom, and full-repository regression review remains incomplete. | `src/components/MejinChat.jsx`, `src/styles/studio-dark.css`, affected shared layouts and dialogs | Complete the manual accessibility/visual review and the repository-wide authentication, lesson, quiz, modal, popover, and responsive regression. | Manual review at 1440x900 and 390x844; `npm run test:e2e`; `npm run build`; `git diff --check` |
| T-GAP-06 | AC-08; SPEC journey line 57 | The 20-second `AbortController` timeout is implemented but has no deterministic automated timeout test. | `src/context/MejinContext.jsx`, `tests/e2e/mejin.spec.js` | Add a deterministic fake-clock Playwright test proving timeout state, retained draft, retry availability, and continued lesson access. | `npm run test:e2e` |
