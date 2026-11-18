# Execution Tasks — PlavSky & Mejin AI Tutor Integration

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
| T-01 | Configure same-origin development proxy and document production proxy security contract | `vite.config.js`, `.env.example`, `specs/002-mejin-supabase-integration/MEJIN_PROXY_CONTRACT.md` | Both approvals | AC-01, AC-06, AC-08 | **DONE** — proxy header unit tests; no client secret references |
| T-02 | Add stable opaque account IDs to demo account records and preserve them through snapshots/sign-in | `src/context/demo/authDomain.js`, `src/pages/PublicPages.jsx`, `src/context/DemoContext.jsx` | T-01 | AC-06, AC-07, AC-10 | **DONE** — 3 identity tests pass |
| T-03 | Implement Mejin same-origin service client, scoped conversation pointers, timeout, validation, and labeled offline fallback | `src/context/MejinContext.jsx`, `src/data/mejinResponses.js`, `src/components/MejinChat.jsx` | T-01, T-02 | AC-01, AC-05, AC-06, AC-07, AC-08, AC-10, AC-11, AC-12 | **DONE LOCALLY** — request/continuation, scope isolation, fallback, and retry browser tests pass; live service behavior remains unverified |
| T-04 | Add role-aware Mejin route and Student lesson entry with allowlisted context | `src/App.jsx`, `src/layouts/Layouts.jsx`, `src/pages/MejinPage.jsx`, `src/pages/LearningPages.jsx` | T-02, T-03 | AC-02, AC-03, AC-04, AC-09 | **DONE LOCALLY** — role and lesson browser tests pass |
| T-05 | Add required automated test infrastructure and regression suites | `package.json`, `package-lock.json`, `vitest.config.js`, `playwright.config.js`, `tests/` | T-01–T-04 | AC-01–AC-12; Constitution Article III | **DONE FOR FEATURE SCOPE** — 14 Vitest and 14 Playwright tests pass on the latest full candidate run; full repository regression and live server behavior remain open |
| T-06 | Complete requirement audit and convergence loop | `CONVERGENCE_REPORT.md`, `TASKS.md`, `CHECKLIST.md` | T-01–T-05 | AC-01–AC-12 | **IN PROGRESS** — see convergence report |

## Convergence Gap Tasks — Append Only

| ID | Gap | Required resolution | Owner / dependency | Status |
|---|---|---|---|---|
| T-GAP-01 | Real Mejin service credential and response contract not validated. The local service responds on port 4000, but `MEJIN_API_SECRET` is absent from the shell and no `.env.local` exists. | Configure the secret in local server-only `.env.local`, exercise the Vite proxy against the live service, and confirm the actual response/error schema and conversation ID behavior. | Project owner / Mejin service owner | BLOCKED |
| T-GAP-02 | Production backend proxy is documented but not implemented in this Vite frontend repository. | Implement same-origin `/api/mejin/*` in the production backend, validate the real PlavSky session, derive account ID/role server-side, enforce ownership and role policy, and inject the secret from server secret storage. | Backend/auth owner | BLOCKED |
| T-GAP-03 | Server-side Socratic behavior and coding-only scope are not verified against the real model/service. | Add adversarial service tests for direct quiz answers, protected solution extraction, and out-of-scope prompts; verify service policy and responses. | Mejin service owner | BLOCKED |
| T-GAP-04 | Account-switch/logout cleanup and the full production authentication flow have code coverage gaps. | Add E2E logout/account-switch tests against the real authentication lifecycle and verify old conversation pointers cannot be reused. | Frontend/auth owner | OPEN |
| T-GAP-05 | Full repository regression, accessibility audit, and visual review have not been completed. | Run the project-wide authentication, role, lesson, quiz, modal, popover, keyboard, reduced-motion, and responsive review required by the Constitution. | QA / project owner | OPEN |

## Audit evidence supplements — append only

These notes add evidence and precise remaining work to the original gap entries. The original gap rows above remain unchanged.

| Gap ID | Requirement / AC | Observed evidence | Exact files | Required correction | Verification |
|---|---|---|---|---|---|
| T-GAP-01 | AC-01, AC-07, AC-08; SPEC Q-01 and Q-03 | Local service port 4000 responds, but no `MEJIN_API_SECRET` is configured and no `.env.local` exists. The live service response and conversation contract have not been exercised. | `vite.config.js`, `.env.example`, `src/context/MejinContext.jsx`, `specs/002-mejin-supabase-integration/MEJIN_PROXY_CONTRACT.md` | Configure the credential in ignored server-only `.env.local`; verify actual status, JSON response, conversation ID, invalid-response, and timeout behavior through `/api/mejin/chat`. | `npm run dev`; `npm run test:e2e`; authenticated request through the local proxy with real service credential |
| T-GAP-02 | AC-03, AC-04, AC-06, AC-10; SPEC Q-02 | Demo role checks and account IDs are browser-held. Production session verification and server-derived account ownership are absent from this Vite frontend. | Production backend `/api/mejin/*` route; `specs/002-mejin-supabase-integration/MEJIN_PROXY_CONTRACT.md`; `src/context/MejinContext.jsx` | Implement the production same-origin proxy; verify session, derive account ID/role server-side, enforce role and conversation ownership, and inject the shared secret from server secret storage. | Production backend auth/authorization integration tests; Playwright cross-account access-denial tests |
| T-GAP-03 | AC-05, AC-12; SPEC US-03 and business rules 68–72 | Client filters lesson context, but direct-answer refusal and coding-only subject policy are controlled by the external Mejin service and were not tested against it. | Mejin service tutor policy and API; `src/context/MejinContext.jsx`; `specs/002-mejin-supabase-integration/PLAN.md` | Add service-side adversarial tests for active quiz answers, completed solutions, answer-choice extraction, attempted-solution feedback, and out-of-domain prompts. | Mejin service unit/integration suite with adversarial prompt fixtures |
| T-GAP-04 | AC-06, AC-10; SPEC US-04 | Demo logout/account switching is now covered by Playwright; production authentication/session lifecycle remains absent. | `tests/e2e/mejin.spec.js`; production auth provider; `src/context/MejinContext.jsx` | Retain the demo regression and add the equivalent test against the production session provider once available. | `npm run test:e2e`; production auth E2E |
| T-GAP-05 | AC-11; SPEC lines 89–96; Constitution visual gate | Desktop/mobile standalone and embedded lesson screenshots have been captured; a full manual screen-reader, focus, contrast, zoom, and full-repository regression review remains incomplete. | `src/components/MejinChat.jsx`, `src/styles/studio-dark.css`, affected shared layouts and dialogs | Complete the manual accessibility/visual review and the repository-wide authentication, lesson, quiz, modal, popover, and responsive regression. | Manual review at 1440x900 and 390x844; `npm run test:e2e`; `npm run build`; `git diff --check` |
| T-GAP-06 | AC-08; SPEC journey line 57 | The 20-second `AbortController` timeout is implemented but has no deterministic automated timeout test. | `src/context/MejinContext.jsx`, `tests/e2e/mejin.spec.js` | Add a deterministic fake-clock Playwright test proving timeout state, retained draft, retry availability, and continued lesson access. | `npm run test:e2e` |
