# Convergence Report — PlavSky & Mejin AI Tutor Integration
> **Architecture/status superseded (2026-12-28):** The original standalone tutor-service proxy proposal and convergence status below are preserved as historical chronology, not the current release checklist. PlavSky now uses the centrally managed Gemini backend and Phase 1–5 contracts. See `AI_TUTOR_BACKEND_CONTRACT.md`, `backend/README.md`, and `docs/audits/PLAVSKY_DEFAULT_AI_AUDIT.md` for current behavior and staging acceptance.

## Audit metadata

- **Feature:** PlavSky & Mejin AI Tutor Integration
- **Specification revision:** `SPEC.md` in the current working tree; no commit created
- **Plan revision:** `PLAN.md` in the current working tree; no commit created
- **Candidate revision:** Base commit `a538c46` plus the current uncommitted working-tree changes on `feat/coddy-dark-studio`
- **Audit iteration:** 1
- **Auditor:** QA & Test Results Analyzer protocol applied by ChatGPT; independent read-only audit worker requested
- **Date:** 2026-11-19
- **Approval states:** `SPEC_STATUS: APPROVED`; `PLAN_STATUS: APPROVED`
- **Human approval:** Trung, project owner; 2026-11-19T02:32:00+07:00; decisions and proxy-security resolution in `APPROVAL.md`

## Overall status

```text
STATUS: NOT CONVERGED
```

The local frontend integration and mocked-service regression suite are implemented. Production identity enforcement, production proxy implementation, live Mejin credential/response verification, and server-enforced Socratic policy remain unverified or outside this frontend repository.

## Line-by-line specification trace

| SPEC.md line(s) / ID | Requirement | Implemented code and evidence | Test evidence | Result / gap |
|---|---|---|---|---|
| 5–9 | Replace preview-only tutor with consistent service-backed personal and lesson tutoring; service outage must not block learning | `src/context/MejinContext.jsx`, `src/pages/MejinPage.jsx`, `src/pages/LearningPages.jsx`; browser calls `/api/mejin/chat` and falls back locally | E2E standalone, lesson, and outage flows | PARTIAL — mocked API only; live service credential/response remains unverified (`T-GAP-01`) |
| 11–18 | Preserve Student, Teacher, Parent, Admin boundaries | `src/services/mejinPolicy.js`, `src/pages/MejinPage.jsx`, `src/layouts/Layouts.jsx`; standalone access for Student/Teacher/Parent, compact/lesson Student-only, Admin redirected | `tests/unit/mejinPolicy.test.js`; E2E Teacher/Parent allowed and Admin denied | PARTIAL — browser demo roles are not server authorization (`T-GAP-02`) |
| 20–23 / US-01 | Student, Teacher, Parent can use a personal standalone tutor | `src/pages/MejinPage.jsx`, `src/components/MejinChat.jsx`, `src/context/MejinContext.jsx` | E2E standalone request/response; role E2E | PARTIAL — live Gemini provider call not exercised with a protected key (`T-GAP-01`) |
| 23 / US-02 | Student lesson tutor receives current lesson context | `src/pages/LearningPages.jsx` passes path/lesson IDs, title, topic, and lesson text; `lessonContextFrom()` allowlists supported fields in `src/context/MejinContext.jsx` | E2E checks path/lesson fields and absence of answer/choices; lesson conversation resumes after reload | PASS for client context contract; service-side filtering remains open (`T-GAP-03`) |
| 24 / US-03 | Tutor uses guiding questions, graduated hints, explanations, and examples; never gives active assessment answers | `mode: "plavsky_tutor"` is sent in `src/context/MejinContext.jsx`; client excludes answer fields | No live adversarial service test | GAP — server behavior is external and unverified (`T-GAP-03`) |
| 25 / US-04 | Conversation remains private to account and lesson | `src/context/MejinContext.jsx` scopes UI messages and `sessionStorage` conversation pointers by demo account ID and lesson; stale in-flight requests are aborted/ignored on account change | E2E scope separation, reload continuation, and demo logout/account switch | PARTIAL — client isolation is verified; server ownership must derive from a verified session (`T-GAP-02`, `T-GAP-04`) |
| 26 / US-05 | Clear unavailable state and useful fallback while learning continues | `src/context/MejinContext.jsx`, `src/data/mejinResponses.js`, `src/components/MejinChat.jsx` provide timeout, error, offline guidance, draft restore, and retry | E2E network failure, malformed response, retry, and lesson assessment during outage | PARTIAL — live service failure modes and deterministic timeout test remain (`T-GAP-01`, `T-GAP-06`) |
| 27 / US-06 | Existing role boundaries remain safe | `src/services/mejinPolicy.js`, `src/layouts/Layouts.jsx`, `src/pages/MejinPage.jsx` | Unit role matrix; E2E Teacher/Parent/Admin and account switch | PARTIAL — server role/ownership enforcement remains (`T-GAP-02`) |
| 29–38 | In-scope standalone tutor, Student lesson tutor, Socratic behavior, privacy, service states, and continued learning | Implemented standalone/lesson UI, allowlisted lesson context, service status, fallback, retry, scoped session pointers | E2E standalone, lesson, role, offline, malformed response, and scope tests | PARTIAL — Socratic/privacy server requirements and live Gemini staging verification remains (`T-GAP-01`–`03`) |
| 40–47 | Out-of-scope role/auth changes, Student record access, Admin tutoring, answer-key behavior, non-CS topics, and core learning-data changes are excluded | No new role or learning-data schema; no transcript persistence in PlavSky localStorage; Admin denied; lesson payload excludes answers | Static inspection, unit role policy, E2E Admin denial and lesson payload assertions | PARTIAL — service-side refusal and cross-account authorization need backend tests (`T-GAP-02`, `T-GAP-03`) |
| 49–52 / journey 1 | Authenticated Student/Teacher/Parent opens standalone page; Student may open lesson tutor | `/mejin` route and Teacher/Parent navigation in `src/layouts/Layouts.jsx`; lesson entry in `src/pages/LearningPages.jsx` | E2E standalone, role, lesson routes | PASS for local demo navigation |
| 52–53 / journey 2 | Tutor identifies own session and current lesson context | `ownerId` comes from `state.profile.id`; lesson context allowlist in `MejinContext.jsx` | E2E asserts owner ID and lesson payload | PARTIAL — ID is browser-held demo state, not production identity (`T-GAP-02`) |
| 53 / journey 3 | User can send a question or prompt; response preparation is indicated | `MejinChat.jsx` shows Thinking state, `role="status"` typing announcement, message log, and send state | E2E send/response and keyboard composer tests | PASS for client behavior; live service pending (`T-GAP-01`) |
| 54–55 / journey 4–5 | Guiding hints and refusal to reveal active assessment answers | Client sends `plavsky_tutor` mode and omits protected assessment fields | No live model/service response test | GAP — external service behavior not verified (`T-GAP-03`) |
| 56 / journey 6 | Continue, clear, and return to same user/lesson conversation | Conversation pointer stored in `sessionStorage`; clear action removes only current scope; pointer reused after reload | E2E standalone and lesson follow-up after reload | PASS for local pointer behavior; service transcript persistence pending (`T-GAP-01`) |
| 57 / journey 7 | Unconfigured, offline, timeout, and invalid responses show recovery and preserve learning | 20-second `AbortController`, validated response shape, local fallback, preserved draft, retry | E2E network failure, malformed response, retry, and lesson assessment while offline | PARTIAL — timeout code exists but lacks deterministic test; live unconfigured/service contract pending (`T-GAP-01`, `T-GAP-06`) |
| 58 / journey 8 | Signed-out/unsupported roles/other account receive safe denial | Existing AppLayout authentication guard, Mejin role policy, account-scoped pointer cleanup | E2E Admin denial and demo logout/account switch | PARTIAL — production identity and signed-out/ownership server enforcement pending (`T-GAP-02`) |
| 60 | Empty, loading, error, offline, retry, success, permission-denied states; failures do not block normal learning | Empty state, Thinking/status, error status, offline fallback, retry, connected label, role redirect; lesson page remains usable | E2E offline lesson assessment and role denial | PASS for tested local states; live service and timeout proof remain (`T-GAP-01`, `T-GAP-06`) |
| 62–66 | Keep four existing roles; Student/Teacher/Parent standalone; Student-only lesson; Teacher/Parent never receive Student data | Role policy and navigation enforce UI access; separate conversation scope by account | Unit role matrix; E2E role and account-switch tests | PARTIAL — production server must enforce roles and data boundaries (`T-GAP-02`) |
| 67 | Conversation belongs to authenticated owner; client ID is not proof | `AI_TUTOR_BACKEND_CONTRACT.md` requires production proxy to validate session and derive owner server-side; development sends opaque demo ID | Static contract review; demo account E2E | GAP — production backend proxy/authentication is not implemented (`T-GAP-02`) |
| 68 | Lesson context limited to relevant coding content and protected answers excluded | `lessonContextFrom()` allows `pathId`, `lessonId`, `lessonTitle`, `topic`, `lessonText`; no choices/answer fields | E2E checks absence of `answer` and `choices` | PARTIAL — server-side Gemini system instruction and backend context validation must be adversarially evaluated (`T-GAP-03`) |
| 69–70 | Socratic `plavsky_tutor` behavior; attempted solutions get hints without completing work | Client sets mode; tutoring policy is enforced through the server-side Gemini system instruction | No live adversarial tests | GAP — Gemini tutor policy requires adversarial staging evaluation (`T-GAP-03`) |
| 71 | Service errors, missing config, invalid response, and network loss fail safely without granting access or erasing conversation | timeout, response validation, catch/fallback, scope pointers; no browser secret | E2E offline, malformed response, retry; unit proxy missing-secret behavior | PARTIAL — deterministic timeout/live auth behavior pending (`T-GAP-01`, `T-GAP-06`) |
| 72 | Subject remains programming/software/CS | Existing local fallback and suggested prompts are coding-oriented; lesson context comes from coding catalogue | Static inspection of current prompts and lesson fixture | PARTIAL — external model topic policy unverified (`T-GAP-03`) |
| AC-01 | Student/Teacher/Parent can start and continue a private personal tutor conversation | `MejinPage.jsx`, `MejinContext.jsx`, `vite.config.js` | E2E standalone request, response, follow-up after reload | PARTIAL — real secret/service not configured (`T-GAP-01`) |
| AC-02 | Student lesson chat receives relevant context and responds in active lesson conversation | `LearningPages.jsx`, `MejinChat.jsx`, `MejinContext.jsx` | E2E allowlisted lesson request and resume | PASS for client contract |
| AC-03 | Teacher/Parent cannot use lesson entry or access Student data | `mejinPolicy.js`, Student-only route guard, Teacher/Parent standalone nav | Unit role matrix; E2E Teacher/Parent standalone access | PARTIAL — no production server enforcement (`T-GAP-02`) |
| AC-04 | Admin denied user-facing tutor | `MejinPage.jsx` redirects Admin to dashboard | E2E Admin denial | PASS for local route; server denial remains part of production proxy (`T-GAP-02`) |
| AC-05 | Direct active assessment answer is withheld and replaced by hint/explanation | Service mode requested; no client-side answer policy can guarantee model output | No live adversarial test | GAP (`T-GAP-03`) |
| AC-06 | Two authenticated accounts cannot retrieve each other's conversations | account IDs and scope-specific `sessionStorage`; account change clears old pointers and stale responses | E2E scope isolation and logout/account switch | PARTIAL — server owner validation required (`T-GAP-02`) |
| AC-07 | Same account/lesson resumes correct conversation | scope-specific conversation ID pointer in `sessionStorage` | E2E standalone and lesson follow-up after reload | PASS for local pointer behavior; actual service history support pending (`T-GAP-01`) |
| AC-08 | Unconfigured/offline/timeout/invalid response shows recoverable state and fallback | timeout, shape validation, fallback, draft restore, retry | E2E offline, malformed, retry; no deterministic timeout test | PARTIAL (`T-GAP-01`, `T-GAP-06`) |
| AC-09 | Lesson/navigation/practice/assessment remain usable during service failure | embedded chat handles errors independently of lesson state | E2E lesson offline fallback followed by assessment submission | PASS for tested lesson flow |
| AC-10 | Sign-out/account switch prevents prior conversation in next account | account-change effect clears old session pointers and aborts pending request | E2E demo logout, second account login, pointer check, new owner ID | PASS for demo auth; production lifecycle pending (`T-GAP-02`, `T-GAP-04`) |
| AC-11 | Messages distinguishable; loading/errors announced; keyboard/mobile composer usable | `MejinChat.jsx` has named region, `role=log`, status/error announcements, Enter/Shift+Enter hint; reduced-motion rule in `studio-dark.css` | E2E keyboard composer, desktop/mobile bounds, lesson mobile screenshot | PARTIAL — manual screen-reader, focus, contrast, zoom audit pending (`T-GAP-05`) |
| AC-12 | Coding-only prompts/context and no protected assessment answers | lesson allowlist excludes answer/choices; service mode set | E2E payload filter only | GAP — live service topic and answer policy unverified (`T-GAP-03`) |
| 89–91 | Keyboard reaches composer, send, prompts, retry; Enter behavior is communicated; Shift+Enter newline | visible hint; textarea key handler; retry button | E2E Shift+Enter/Enter; keyboard lesson and quiz flows | PASS for tested keyboard behavior |
| 92 | Visible focus and no color-only state | Mejin textarea and retry button have focus styles; shared UI supplies other focus treatment | Static CSS inspection only | PARTIAL — full focus-order/contrast audit pending (`T-GAP-05`) |
| 93 | Descriptive chat name; loading/errors announced without replaying full transcript | `MejinChat.jsx` uses labeled region, `role=log` with additions, status and error live regions | E2E status/error assertions | PARTIAL — screen-reader behavior not manually verified (`T-GAP-05`) |
| 94 | Standalone and embedded tutor work at 1440x900 and 390x844; no horizontal overflow | Graphite Dark styles; responsive composer and embedded layout | Playwright bounds at both viewports; standalone and lesson screenshots | PARTIAL — no full horizontal-overflow audit on every route (`T-GAP-05`) |
| 95 | Contrast, zoom, and focus remain legible | `studio-dark.css` theme overrides for lesson chat and standalone; mobile/desktop screenshots visually inspected | Screenshot review only | PARTIAL — zoom/contrast audit pending (`T-GAP-05`) |
| 96 | Reduced motion respected | `@media (prefers-reduced-motion: reduce)` disables typing animation | Static CSS inspection | PASS for typing animation |
| 98–106 / Q-01 | Confirm production service URL/deployment/origins | Legacy external tutor target retired; the AWS Lambda backend calls Google Gemini directly | Gemini Lambda integration contract | Requires staging provider verification (`T-GAP-01`, `T-GAP-02`) |
| 103 / Q-02 | Authenticate/authorize PlavSky account without browser secret | Vite server injects server-only secret; production contract requires verified session and derived owner | Unit proxy header injection/no-secret tests; contract review | PARTIAL — production backend/session is missing (`T-GAP-02`) |
| 104 / Q-03 | Confirm stable conversation ID and null/new conversation behavior | Client validates and stores returned conversation ID; mocked service contract exercises follow-up | E2E mocked service continuation after reload | GAP — real Mejin response contract unverified (`T-GAP-01`) |
| 105 / Q-04 | Confirm lesson fields and assessment filtering | Client allowlist defined and tested | E2E excludes answer/choices | PARTIAL — Gemini tutor-policy evaluation needed (`T-GAP-03`) |
| 106 / Q-05 | Confirm local fallback scope/copy | Existing `createMejinResponse()` retained and clearly labeled; user explicitly requested resilient offline fallback | E2E offline, malformed-response, and retry flows | PASS for the approved local fallback behavior |
| 108–113 | Approval record and status reflect human decisions | `APPROVAL.md` records Trung, timestamp, decisions, and proxy resolution; SPEC footer updated to APPROVED | Read-only approval artifact check | PASS |

## Additional Constitution and plan checks

- [x] Approval gates are recorded before implementation; `APPROVAL.md` now states the current approved gate state consistently.
- [x] `useDemo()` public contract and six domain module boundaries are preserved; demo profile gets an opaque ID.
- [x] No Mejin transcript is written into PlavSky localStorage or learning-data schema.
- [x] Route pages are lazy-loaded under a shared `Suspense` boundary in `src/App.jsx`.
- [x] Vite secret is server-only; no `GEMINI_API_KEY` or browser secret reference exists.
- [x] Desktop/mobile standalone and embedded tutor screenshots captured; standalone desktop/mobile and lesson desktop screenshots visually inspected. Lesson mobile screenshot captured for final review.
- [x] Graphite Studio Dark lesson chat styles, prompt-chip contrast, keyboard hint, reduced-motion typing, and focus treatments added.
- [x] Feature-scoped auth/account switch, role denial, keyboard lesson/quiz, modal, and popover Playwright checks are present.
- [ ] Production backend identity, conversation ownership, role authorization, and live Gemini provider behavior requires staging verification.
- [ ] Full manual screen-reader, zoom, contrast, focus-order, and repository-wide regression review remains.

## Gaps and convergence tasks

| Gap | New appended task ID | Evidence | Resolution report / iteration |
|---|---|---|---|
| Live service secret and response/conversation contract unavailable | T-GAP-01 | `GEMINI_API_KEY` absent from shell; no `.env.local`; browser tests use mocked service | Pending |
| Production same-origin backend proxy and trusted session identity absent | T-GAP-02 | This repo is Vite frontend; production contract is documented only | Pending |
| Server-enforced Socratic and coding-only policy unverified | T-GAP-03 | No live adversarial service tests | Pending |
| Production auth lifecycle remains unverified | T-GAP-04 | Demo logout/account switch now passes E2E; real auth provider absent | Partially addressed; production pending |
| Full visual/accessibility and repository regression incomplete | T-GAP-05 | Screenshot review and feature E2E exist; manual assistive-tech/zoom/contrast review remains | Pending |
| Timeout branch lacks deterministic automated coverage | T-GAP-06 | 20-second AbortController implemented; no fake-clock test | Pending |

## Verification evidence

| Gate | Exact command / procedure | Candidate | Result | Evidence |
|---|---|---|---|---|
| Production build | `npm run build` | `a538c46` + current worktree | PASS | Vite 8.3.5; latest entry chunk 241.86 kB minified / 75.69 kB gzip |
| Whitespace | `git diff --check` | `a538c46` + current worktree | PASS | No whitespace errors |
| Vitest | `npm test` | `a538c46` + current worktree | PASS | 3 files / 14 tests |
| Playwright | `npm run test:e2e` | `a538c46` + current worktree | PASS | 14 Chromium tests passed |
| Visual / accessibility | Screenshots at 1440x900 and 390x844; lesson tutor desktop/mobile | `a538c46` + current worktree | PARTIAL | `test-results/mejin-1440.png`, `mejin-390.png`, `mejin-lesson-desktop.png`, `mejin-lesson-mobile.png` captured and visually inspected; manual assistive-tech/zoom/contrast review pending |

## Final decision

`STATUS: NOT CONVERGED` because live Mejin authentication/response behavior, production proxy/session ownership, server-side Socratic rules, deterministic timeout coverage, and full accessibility/repository regression evidence remain incomplete. The local feature implementation is ready for those gap tasks to continue; it is not ready to be called production-converged.

- **Final auditor:** QA & Test Results Analyzer protocol; independent read-only review pending
- **Final candidate revision:** Base `a538c46` plus uncommitted worktree changes
- **Outstanding gaps:** `T-GAP-01` through `T-GAP-06`
- **Final evidence:** `CHECKLIST.md`, `TASKS.md`, Vitest/Playwright reports, and screenshots in ignored `test-results/`
