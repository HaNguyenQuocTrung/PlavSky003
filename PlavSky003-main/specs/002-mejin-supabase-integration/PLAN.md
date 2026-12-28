# Technical Plan — PlavSky & Mejin AI Tutor Integration

> **APPROVED TECHNICAL PLAN.** Human approval recorded in `APPROVAL.md` on 2026-11-19T02:32:00+07:00. The shared proxy secret authenticates PlavSky to Mejin; it does not authenticate an end user. Production release still requires a verified PlavSky session and server-issued stable account identity.

## 1. Approved specification reference

- **Feature folder:** `specs/002-mejin-supabase-integration/`
- **Specification revision / commit:** Approved working-tree revision recorded in `APPROVAL.md`.
- **Approved acceptance criteria:** `AC-01` through `AC-12` in `SPEC.md`.
- **Known constraints and open questions:** Production service URL/deployment, verified user identity, response contract, lesson-context allowlist, and fallback copy require confirmation with the Mejin service owner before production release. Local development uses the Vite proxy contract.
- **Gate:** `SPEC_STATUS: APPROVED`; see `APPROVAL.md`.

## 2. Architecture and design

- **Current behavior and ownership:** `src/pages/MejinPage.jsx` renders the full-page tutor. `src/components/MejinChat.jsx` renders the full-page, Student compact widget, and Student lesson chat. `src/context/MejinContext.jsx` sends requests to the same-origin proxy, keeps the visible transcript in React state, stores only opaque user/scope conversation pointers in `sessionStorage`, and falls back to explicitly labeled local guidance. `MejinProvider` wraps the app in `src/main.jsx`. The Student-only compact widget is rendered by `src/layouts/Layouts.jsx`; Teachers and Parents have a standalone navigation entry. The lesson route `/learning-paths/:id/lessons/:lessonId` renders a Student-only embedded chat with allowlisted lesson context. `/mejin` supports Student, Teacher, and Parent; Admin is redirected.
- **Approved design:** Keep PlavSky responsible for the user interface and allowlisted lesson context. The browser sends chat requests to same-origin `POST /api/mejin/chat`. In development, Vite proxies `/api/mejin/*` to `process.env.MEJIN_API_URL || 'http://localhost:4000'` and injects `x-mejin-secret` from `process.env.MEJIN_API_SECRET` on the server. Neither value is exposed through `import.meta.env`, a `VITE_*` variable, or the browser bundle. Production must implement the equivalent same-origin backend proxy contract documented in `MEJIN_PROXY_CONTRACT.md`. The service remains responsible for AI response generation and conversation persistence. The request body is:

  ```json
  {
    "ownerId": "currentUser.id",
    "mode": "plavsky_tutor",
    "message": "<user message>",
    "conversationId": "<active conversation id or null>",
    "lessonContext": "<sanitized lesson context or null>"
  }
  ```

  The literal `currentUser.id` above denotes the authenticated PlavSky identity resolved from the current account state; it is not a fixed string. The request body must use the exact property names and mode specified above. The response contract must be confirmed with the Mejin service owner before implementation; at minimum it needs a response message and the stable conversation identifier.
- **Authentication and trust boundary:** `ownerId` is a routing/ownership hint, not proof of identity. `MEJIN_API_SECRET` authenticates the PlavSky server proxy to Mejin only. The production backend proxy must validate the PlavSky session, derive the trusted account ID server-side, and overwrite or validate `ownerId` before forwarding. Current demo authentication and browser-stored role state are not production identity. No privileged service secret may enter browser code or browser storage.
- **Role behavior:** Student can use the standalone page, Student-only compact widget, and lesson-embedded chat. Teacher and Parent can use the standalone page for their own general coding learning; they cannot access Student conversations or learner records. Admin is denied access to the user-facing tutor. Current UI role checks use PlavSky's local demo account state and are not production authorization; the production service proxy must enforce identity and conversation ownership independently.
- **Lesson context:** Construct a small allowlisted context from the current lesson, such as path/lesson identifiers, title, topic, and explanatory learning text. Do not send answer indices, correct choices, hidden solutions, submitted answers, another user's data, or unrelated profile information. The service must still follow the Socratic tutor rule if a prompt asks for an assessment answer.
- **Alternatives considered:** (1) Keep all conversation content in PlavSky persistence — rejected because Mejin owns its conversation history and PlavSky's learning schemas should not absorb tutor transcripts. (2) Persist only an opaque active `conversationId` in tab-scoped browser session state — proposed because it survives refresh within a tab session without changing PlavSky's localStorage or future DynamoDB data schemas. (3) Persist the active identifier in PlavSky's localStorage/DynamoDB — excluded from this feature.
- **Failure and recovery behavior:** Detect missing base URL before sending. Apply a bounded request timeout. Treat network errors, timeout, non-success status, malformed JSON, missing response text, and missing/invalid conversation identifiers as recoverable failures. Keep the user's unsent draft and existing transcript visible, show a retry action, and use the existing local preview response path only as an explicitly labeled offline fallback if product approval confirms that behavior. Do not silently present a local preview as a service-generated response. Normal PlavSky learning routes and actions remain available.

## 3. Component and route impact

| Area | Current owner | Planned change | User-visible effect |
|---|---|---|---|
| Route | `src/App.jsx` `/mejin` | Preserve route; enforce supported roles through existing route/layout policy | Student, Teacher, and Parent can open their personal tutor; Admin is denied |
| Full-page component | `src/pages/MejinPage.jsx` | Supply current user identity and active conversation scope to the tutor context | Personal conversation resumes for the signed-in account |
| Chat component | `src/components/MejinChat.jsx` | Submit to the service, display connection/error/fallback states, and accept lesson scope | Consistent chat behavior in full-page and embedded views |
| Context/service boundary | `src/context/MejinContext.jsx` | Replace local-preview-first sending with a service request and explicit offline fallback; stop persisting transcripts in PlavSky localStorage | Responses come from Mejin when connected; clear recovery when unavailable |
| Lesson route | `src/pages/LearningPages.jsx` `Lesson` | Add Student-only lesson-embedded chat and provide allowlisted current lesson context | Student can ask questions about the lesson in place |
| Compact widget and role navigation | `src/layouts/Layouts.jsx` | Preserve Student-only compact availability; add standalone navigation for Teacher and Parent | Each supported role can open only its permitted Mejin surface |
| Environment example | `.env.example` | Add server-only `MEJIN_API_URL` and `MEJIN_API_SECRET` values | Developers can configure the local service endpoint without exposing credentials |
| Automated tests | `vitest.config.js`, `playwright.config.js`, `tests/` | Add Vitest and Playwright coverage | Proxy, role policy, request contract, offline fallback, lesson context, and key UI regressions can be verified automatically |

Exact route paths: `/mejin` and `/learning-paths/:id/lessons/:lessonId`. Page modules are loaded through `React.lazy()` and a shared `Suspense` boundary in `src/App.jsx`. Verify direct load and refresh for both routes.

## 4. Data schema and persistence

| Entity / payload | Current shape | Proposed shape | Schema version | Validation / migration |
|---|---|---|---|---|
| PlavSky tutor transcript | `plavsky-mejin` localStorage array of message objects | No PlavSky transcript persistence; Mejin service owns transcript history | None added to PlavSky | Stop writing new transcript data to this key. Define a safe one-time legacy-key retirement policy; do not import old demo transcripts into a different account's service conversation. |
| Active conversation pointer | No user/lesson-scoped pointer; one global transcript | Opaque `conversationId` scoped by demo account ID and `standalone` or lesson identifier in `sessionStorage` | Session-only key format, not a PlavSky domain schema | Validate identifier type/length before use. Ignore malformed values. Clear previous account pointers on logout/account switch. Never trust the key as authorization. |
| Chat request | Local function arguments `(raw, context)` | `{ ownerId, mode, message, conversationId, lessonContext }` | Service contract version to be confirmed | Validate message length/content and allowlisted lesson context before sending; server validates identity, ownership, and payload. |
| Chat response | Local preview string generated in browser | Service response containing assistant message and stable `conversationId` | Service contract version to be confirmed | Validate response shape, text bounds, and conversation identifier; malformed responses enter recoverable error state. |

**Conversation pointer key proposal:** `mejin:conversation:<userId>:standalone` for the full-page personal chat and `mejin:conversation:<userId>:lesson:<lessonId>` for each lesson. Use tab-scoped `sessionStorage` so pointers survive reloads but do not alter PlavSky's `localStorage` or future DynamoDB schemas. Include a path identifier if lesson IDs are not globally unique. Keep the pointer opaque; do not store transcript text, prompts, profile details, or credentials in it. Clear all keys for the departing user on logout/account switch. A new browser tab may begin a separate active pointer unless the service's conversation-list contract is approved later.

**Identity source:** Demo accounts now receive an opaque `profile.id`, retained in account snapshots and migrated for legacy records. The frontend sends that ID as `ownerId` for local development. It is still browser-held demo state and is not a trusted production identity. Production must derive the owner ID from a verified server session and ignore/overwrite a client-supplied ID.

**Future DynamoDB compatibility:** Do not add conversation IDs, transcript fields, or Mejin payloads to `studentRepository`, `DemoContext`, learning progress, or any future PlavSky DynamoDB entity. Mejin service remains the source of truth for transcript data. The session pointer is ephemeral UI state only.

## 5. Domain boundaries and authorization

- **Owning modules:** Proposed ownership is the existing Mejin context/component boundary and the lesson page integration. Do not add Mejin transcript fields to `src/context/demo/*Domain.js`.
- **`DemoContext.jsx` / `useDemo()` contract impact:** The public `useDemo()` return shape is unchanged. Demo profile records now include an opaque ID, including legacy account migration.
- **Role and ownership checks:** Student, Teacher, and Parent may access only their own standalone tutoring conversations. Student may additionally use the embedded tutor for the current lesson. Admin has no user-facing tutor access. The service must verify identity and owner of every conversation operation.
- **Parent approval and connected-Student restrictions:** Parent connection status grants no access to Student Mejin conversations. Existing one-Parent-per-Student and multi-Student-per-Parent rules remain unchanged.
- **Trust boundary:** Browser role state, `ownerId`, sessionStorage, and all `VITE_*` values are user-controlled/public. They cannot authorize access. The Mejin service must enforce authentication, ownership, rate limits, input bounds, and safe response handling. No privileged secret may be exposed in a Vite client bundle.

## 6. UI/UX constraints

- Follow `DESIGN_SYSTEM.md` and Graphite Studio Dark tokens/components.
- Affected viewports: desktop `1440x900`; mobile `390x844`.
- Provide distinct idle, connecting, responding, offline, service-error, retry, and fallback states. Preserve draft text after a failed request. Prevent duplicate sends while a request is active, with a bounded timeout and a usable retry path.
- Keep the composer reachable in the compact widget and lesson layout. Ensure chat scrolling is contained and the composer does not scroll out of reach in the full-page workspace.
- Keep lesson reading and practice usable when the tutor is unavailable. The embedded panel must not obscure the knowledge check or trap keyboard focus.
- Keyboard and accessibility: meaningful labels, visible focus, logical tab order, `aria-live` for concise status/response announcements, Escape behavior for dismissible compact UI, and reduced-motion support.
- Legacy `app.css` selectors/imports affected: none planned. Reuse existing Mejin styling and the design system; record any required stylesheet change only after inspection during the approved implementation phase.
- Accessibility and responsive behavior must be verified at both required viewports and with keyboard-only interaction.

## 7. Performance and security

- **Route-level `React.lazy()` / `Suspense`:** Route page modules are lazy-loaded through the shared boundary in `src/App.jsx`.
- **Initial bundle target:** Latest production build entry chunk is 241.86 kB minified (75.69 kB gzip), below the 500 kB Constitution threshold. Page modules are emitted as separate chunks.
- **Input validation/sanitization:** Bound message length, reject empty input, constrain lesson context to an explicit allowlist and reasonable size, and render returned text as text rather than trusted markup. Server validates all inputs independently.
- **Sensitive data and logging:** Do not log message contents, authentication credentials, service secrets, or private conversation identifiers with user details. Do not put credentials in URLs or browser storage. Treat all `VITE_*` values as public.
- **Threats, mitigations, and residual risks:** Forged `ownerId` or conversation ID (production proxy derives identity from a verified session and service validates ownership); leaked service secret (server environment only, never `VITE_*`); cross-account session leakage (user-scoped session keys and clear on account switch); prompt injection/answer extraction (service-side Socratic policy and no protected assessment answer context); service outage (timeout, explicit fallback, preserve draft); oversized/malformed responses (bounds and runtime shape validation); cross-origin misuse (same-origin proxy and service-side request controls). Production release remains blocked until authenticated account identity and the Mejin service contract are connected.

## 8. Automated test design

| Test ID | Layer | Scenario | Expected result | Acceptance criteria |
|---|---|---|---|---|
| UT-01 | Vitest unit | Opaque account ID creation and snapshot stability | IDs are unique and preserved through snapshots/migration | AC-06, AC-07, AC-10 |
| UT-02 | Vitest unit | Mejin role policy | Student/Teacher/Parent standalone access; Student-only embedded/compact access; Admin denied | AC-01, AC-02, AC-03, AC-04 |
| UT-03 | Vitest unit | Vite proxy configuration | Default upstream is localhost:4000 and server proxy injects `x-mejin-secret` from server environment | AC-01, AC-08 |
| E2E-01 | Playwright | Student standalone request and follow-up | Exact request fields are sent; service response renders; conversation ID is reused | AC-01, AC-07 |
| E2E-02 | Playwright | Student lesson chat | Request includes allowlisted path/lesson context and excludes answer fields | AC-02, AC-09 |
| E2E-03 | Playwright | Teacher, Parent, and Admin role behavior | Teacher/Parent can open personal page; Admin is redirected | AC-03, AC-04 |
| E2E-04 | Playwright | Offline fallback and retry | Draft is restored, fallback is labeled, and retry can recover to a service response | AC-08 |
| E2E-05 | Playwright | Standalone/lesson transcript separation | Each chat surface renders only its own scope | AC-06, AC-07 |
| E2E-06 | Playwright | Keyboard-first lesson check | Numeric selection and Enter submission continue to work | AC-09, regression |
| E2E-07 | Playwright | Popover exclusivity and dismissal | Mejin and Feedback do not remain open together; Escape dismisses Feedback | Regression |
| E2E-08 | Playwright | Modal dismissal | Goal modal remains open for inside clicks and closes on backdrop/Escape | Regression |
| E2E-09 | Playwright | Responsive composer | Composer stays within viewport at desktop 1440x900 and mobile 390x844 | AC-11 |
| E2E-10 | Playwright | Logout and account switch | Previous account conversation pointer is cleared; next account sends its own owner ID and starts without the prior conversation | AC-06, AC-10 |
| E2E-11 | Playwright | Keyboard-first quiz flow | Numeric answer selection and Enter submission continue through the quiz result | Regression |
| E2E-12 | Playwright | Invalid response and composer keyboard behavior | Malformed service response restores the draft; Shift+Enter inserts a newline and Enter sends | AC-08, AC-11 |
| E2E-13 | Playwright | Lesson during service outage | Lesson knowledge check remains operable while embedded Mejin shows local fallback | AC-09 |
| E2E-14 | Playwright | Lesson responsive composer | Embedded tutor composer remains reachable at mobile 390x844 | AC-11 |

**Commands:** `npm test` runs Vitest; `npm run test:e2e` runs Playwright. The feature suites cover account ID snapshots, role policy, Vite proxy target/header behavior, standalone service request and conversation reuse, offline fallback/retry, malformed response, lesson-context filtering and resume, role access, transcript scope isolation, logout/account switch, lesson/quiz keyboard operation, lesson availability during outage, modal dismissal, popover exclusivity, composer keyboard behavior, and desktop/mobile composer layout. Production service authentication and Socratic behavior require tests against the real Mejin service; full repository regression coverage remains a release requirement.

## 9. Implementation sequence and rollback

1. **Prerequisites and contract:** Confirm production service URL, verified PlavSky session identity, service response shape, CORS policy, and lesson-context allowlist with the service owner. Do not substitute email, display name, or role for an authenticated account ID.
2. **Service client and configuration:** Add same-origin `/api/mejin/*` calls and server-only `.env.example` entries `MEJIN_API_URL=http://localhost:4000` and `MEJIN_API_SECRET=`. Configure Vite development proxy header injection. Production must implement `MEJIN_PROXY_CONTRACT.md`. Add bounded request/response validation and explicit failure handling.
3. **Conversation state and standalone page:** Integrate the Mejin page and context with service-owned conversations. Store only the active opaque conversation identifier in user/lesson-scoped `sessionStorage`; retire local transcript writes safely.
4. **Lesson and role integration:** Add Student-only embedded chat with sanitized lesson context; enforce the specified Student, Teacher, Parent, and Admin experience and service-side ownership checks.
5. **Verification and recovery:** Add Vitest and Playwright infrastructure/cases as needed, run all feature and Constitution regression checks, and verify desktop/mobile behavior. Rollback by reverting the integration slice, restoring the local preview path if approved, and removing the service request configuration while retaining PlavSky learning data unchanged.

## 10. Risks and decisions

| ID | Risk / decision | Likelihood / impact | Mitigation / owner |
|---|---|---|---|
| R-01 | A shared proxy secret cannot authenticate an end user | High / Critical | Keep secret server-only; production proxy validates PlavSky session and derives identity; never ship privileged secret to browser |
| R-02 | Current PlavSky demo account ID is browser-held and not a trusted authenticated identity | High / Critical | Production release requires a server-issued stable account ID derived from a verified session |
| R-03 | Service response and conversation-ID contract is not yet confirmed | Medium / High | Agree request/response examples and error semantics with Mejin service owner |
| R-04 | Lesson IDs may not be globally unique | Medium / Medium | Include path ID in the lesson session key and verify key scope |
| R-05 | Existing `plavsky-mejin` transcript may be confused with service-owned history | High / Medium | Define legacy key retirement and explicit offline-preview behavior; prevent cross-account migration |
| R-06 | AI may reveal answers despite client-side instructions | Medium / Critical | Enforce tutor policy in Mejin service; do not send protected answer keys; add adversarial tests |
| R-07 | Repository-wide Playwright regression suite does not yet cover every Constitution workflow | Medium / High | Add and run full authentication, lesson/quiz, modal, and popover regression coverage before merge |

## 11. Plan sign-off

- **Author:** PlavSky project team
- **Created:** 2026-11-19
- **Approval record:** `APPROVAL.md`
- **Plan status:** `APPROVED`; approval is recorded in `APPROVAL.md`.
