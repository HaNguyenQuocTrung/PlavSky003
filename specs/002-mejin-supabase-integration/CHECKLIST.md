# Quality & Analyst Gate — PlavSky & Mejin AI Tutor Integration
> **Architecture/status superseded (2026-12-28):** The original standalone tutor-service proxy proposal and gate statuses below are preserved as historical chronology, not the current release checklist. PlavSky now uses the centrally managed Gemini backend and Phase 1–5 contracts. See `AI_TUTOR_BACKEND_CONTRACT.md`, `backend/README.md`, and `docs/audits/PLAVSKY_DEFAULT_AI_AUDIT.md` for current behavior and staging acceptance.

**Status: NOT CONVERGED — Local implementation and automated checks pass; production service/authentication gates remain open.**

## Approval and scope

- [x] `SPEC_STATUS: APPROVED` in `APPROVAL.md` by Trung, project owner.
- [x] `PLAN_STATUS: APPROVED` in `APPROVAL.md` by Trung, project owner.
- [x] Implementation scope follows the approved server-side proxy resolution.
- [x] No `GEMINI_API_KEY` or browser-side service secret is present.

## Constitution and architecture

- [x] Mejin context is supplied from coding lesson content only; lesson payload is allowlisted.
- [x] React Hooks remain unconditional in the touched Mejin page/provider flows.
- [x] Public `useDemo()` contract is preserved; demo profile records gain an opaque `id`.
- [x] No Mejin transcript/conversation content is written to PlavSky localStorage or learning-data schemas.
- [x] Conversation pointers are scoped by demo account ID and standalone/lesson scope; standalone and lesson transcripts are isolated in UI state.
- [ ] Production session authentication and server-side conversation ownership are implemented and verified.
- [x] No service secret is exposed to browser code or browser storage.
- [x] Lesson context excludes answer keys, answer indices, and choices.
- [x] Chat keyboard behavior is communicated and tested (Enter sends; Shift+Enter adds a line); reduced-motion typing animation is disabled.
- [ ] Full contrast and assistive-technology audit completed.

## Automated verification

- [x] `npm run build` — PASS, 2026-11-19; Vite 8.3.5 production build succeeded.
- [x] `git diff --check` — PASS, 2026-11-19.
- [x] `npm test` — PASS, 3 files / 14 tests.
- [x] `npm run test:e2e` — PASS, 14 Chromium tests.
- [x] Student standalone request and conversation ID continuation — mocked-service E2E.
- [x] Student lesson chat, allowlisted context, and lesson conversation resume after reload — mocked-service E2E.
- [x] Teacher/Parent standalone access and Admin denial — demo-role E2E.
- [x] Offline fallback, preserved draft, successful retry, and malformed-response recovery — mocked-service E2E.
- [x] Standalone and lesson conversation scope separation — E2E.
- [x] Demo logout/account-switch flow clears prior conversation pointers and uses the next account ID — E2E.
- [x] Lesson content and assessment remain usable while embedded Mejin is offline — E2E.
- [x] Chat Enter/Shift+Enter behavior and keyboard-first lesson/quiz flows — E2E.
- [ ] Live Gemini request/response, timeout, and malformed-response behavior — pending protected-key staging verification.
- [ ] Socratic answer-protection and coding-only scope against the live service — pending.
- [x] Keyboard-first lesson knowledge check — E2E numeric selection + Enter.
- [x] Modal backdrop/Escape dismissal and mutually exclusive header popovers — E2E.

## Visual, accessibility, and performance review

- [x] Mejin composer viewport bounds checked at desktop `1440x900` and mobile `390x844` in Playwright.
- [x] Standalone and embedded lesson tutor inspected at desktop `1440x900` and mobile `390x844` screenshots.
- [ ] Composer, chat scrolling, lesson assessment, zoom, contrast, focus, and reduced-motion manual review.
- [x] Loading, service-connected, offline fallback, retry, and Admin-denied states are represented in the implementation/tests.
- [ ] Direct reload and account switching verified against production authentication; demo account switching is covered by E2E.
- [x] Production initial JavaScript entry chunk measured at 241.86 kB minified (75.69 kB gzip), below the 500 kB target.

## Spec-to-code trace matrix

| Requirement / AC | Implementation | Automated evidence | Result |
|---|---|---|---|
| AC-01 | `MejinPage.jsx`, `MejinContext.jsx`, `vite.config.js` | E2E standalone request/response; proxy unit test | PARTIAL — real secret/service call pending |
| AC-02 | `LearningPages.jsx`, `MejinChat.jsx`, `MejinContext.jsx` | E2E lesson request allowlist | PASS for client integration |
| AC-03 | `mejinPolicy.js`, `MejinPage.jsx`, `Layouts.jsx` | E2E Teacher/Parent allowed | PARTIAL — server role enforcement pending |
| AC-04 | `MejinPage.jsx`, `mejinPolicy.js` | E2E Admin redirect | PARTIAL — server denial pending |
| AC-05 | Gemini tutor policy is defined by the Lambda system instruction | Adversarial staging evaluation remains pending | BLOCKED |
| AC-06 | `MejinContext.jsx`, `authDomain.js` | E2E standalone/lesson isolation and demo account switch; Vitest identity | PARTIAL — production server ownership enforcement pending |
| AC-07 | `MejinContext.jsx` sessionStorage pointer | E2E standalone and lesson follow-up reuses conversation ID after reload | PASS for local session behavior; live service history remains unverified |
| AC-08 | `MejinContext.jsx`, `MejinChat.jsx` | E2E offline fallback, draft restore, retry, malformed response | PARTIAL — real service timeout/response cases pending |
| AC-09 | `LearningPages.jsx` lesson embedding | E2E lesson chat, offline assessment, and keyboard check | PASS for local lesson behavior |
| AC-10 | `MejinContext.jsx` account-change cleanup | E2E logout/account switch clears old pointer and uses new owner ID | PASS for demo auth; production session lifecycle pending |
| AC-11 | `MejinChat.jsx`, `studio-dark.css` | E2E composer bounds, Enter/Shift+Enter, loading/error roles, reduced-motion rule | PARTIAL — complete screen-reader/contrast/focus audit pending |
| AC-12 | `MejinContext.jsx` lesson allowlist | E2E verifies no answer/choices in context | BLOCKED — live service policy/out-of-scope prompts not verified |

## Analyst decision

- **Reviewer / auditor:** Automated implementation audit; human production sign-off remains pending.
- **Candidate revision:** Current working tree, 2026-11-19.
- **Open defects / gap tasks:** `T-GAP-01` through `T-GAP-05` in `TASKS.md`.
- **Decision:** `NOT CONVERGED`.
- **Reason:** The legacy standalone tutor service has been retired. Direct Gemini integration is implemented in the authenticated AWS Lambda backend; configure `GEMINI_API_KEY` and verify live provider behavior in staging. Server-enforced Socratic behavior and full authentication/accessibility regression remain unverified.
- **Evidence:** `CONVERGENCE_REPORT.md`, `npm run build`, `npm test`, `npm run test:e2e`, and `git diff --check`.
