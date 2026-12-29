# Technical Plan — PlavSky & Mejin AI Tutor Integration
> **Architecture/status superseded (2026-12-28):** The original standalone tutor-service proxy proposal and gate statuses below are preserved as historical chronology, not the current release checklist. PlavSky now uses the centrally managed Gemini backend and Phase 1–5 contracts. See `AI_TUTOR_BACKEND_CONTRACT.md`, `backend/README.md`, and `docs/audits/PLAVSKY_DEFAULT_AI_AUDIT.md` for current behavior and staging acceptance.

> **APPROVED TECHNICAL PLAN.** Human approval recorded in `APPROVAL.md` on 2026-11-19T02:32:00+07:00. The original proxy approval is historical; the current architecture is documented in `AI_TUTOR_BACKEND_CONTRACT.md`.

## 1. Approved specification reference

- **Feature folder:** `specs/002-mejin-supabase-integration/`
- **Specification revision / commit:** Approved working-tree revision recorded in `APPROVAL.md`.
- **Approved acceptance criteria:** `AC-01` through `AC-12` in `SPEC.md`.
- **Known constraints and open questions:** The current backend authenticates through Cognito and calls Google Gemini directly. See the superseding contract for the current key, model, validation, and rate-limit behavior.
- **Gate:** `SPEC_STATUS: APPROVED`; see `APPROVAL.md`.

## 2. Architecture and design

- **Current behavior and ownership:** `src/pages/MejinPage.jsx` renders the full-page tutor. `src/components/MejinChat.jsx` renders the full-page, Student compact widget, and Student lesson chat. `src/context/MejinContext.jsx` sends AWS-mode requests to the authenticated Lambda API, keeps the visible transcript in React state, stores opaque user/scope conversation pointers in `sessionStorage`, and falls back to explicitly labeled local guidance when demo mode is active or the service is unavailable. `MejinProvider` wraps the app in `src/main.jsx`. The Student-only compact widget is rendered by `src/layouts/Layouts.jsx`; Teachers and Parents have a standalone navigation entry. The lesson route `/learning-paths/:id/lessons/:lessonId` renders a Student-only embedded chat with allowlisted lesson context. `/mejin` supports Student, Teacher, and Parent; Admin is redirected.
- **Current design:** The browser retains the existing tutor UI and sends authenticated AWS-mode requests to `POST /api/v1/mejin/chat`. API Gateway validates Cognito identity; Lambda applies role/context/input/rate controls and calls Google's Gemini `generateContent` API using server-only `GEMINI_API_KEY` and optional `GEMINI_MODEL`. The key is never exposed through `import.meta.env`, a `VITE_*` variable, or the browser bundle. Demo mode retains local fallback behavior. The request body is:

  ```json
  {
    "ownerId": "currentUser.id",
    "mode": "plavsky_tutor",
    "message": "<user message>",
    "conversationId": "<active conversation id or null>",
    "lessonContext": "<sanitized lesson context or null>"
  }
  ```

  The literal `currentUser.id` above denotes the authenticated PlavSky identity resolved from the current account state; it is not a fixed string. The request body must use the exact property names and mode specified above. The current Lambda response contract returns a tutor reply and the opaque conversation identifier.
- **Authentication and trust boundary:** The Cognito JWT and canonical account lookup establish identity. Gemini is called only from the Lambda backend using `GEMINI_API_KEY`; the browser never receives a provider credential. Current demo authentication and browser-stored role state are not production identity.
- **Role behavior:** Student can use the standalone page, Student-only compact widget, and lesson-embedded chat. Teacher and Parent can use the standalone page for their own general coding learning; they cannot access Student conversations or learner records. Admin is denied access to the user-facing tutor. Current UI role checks use PlavSky's local demo account state and are not production authorization; the production service proxy must enforce identity and conversation ownership independently.
- **Lesson context:** Construct a small allowlisted context from the current lesson, such as path/lesson identifiers, title, topic, and explanatory learning text. Do not send answer indices, correct choices, hidden solutions, submitted answers, another user's data, or unrelated profile information. The server-side Gemini system instruction reinforces the Socratic tutor rule; no answer keys or rubrics are forwarded in context.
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
| Environment example | `.env.example` | Add server-only `GEMINI_API_KEY` and `GEMINI_MODEL` values | Developers can configure direct Gemini API access without exposing credentials |
| Automated tests | `vitest.config.js`, `playwright.config.js`, `tests/` | Add Vitest and Playwright coverage | Proxy, role policy, request contract, offline fallback, lesson context, and key UI regressions can be verified automatically |

Exact route paths: `/mejin` and `/learning-paths/:id/lessons/:lessonId`. Page modules are loaded through `React.lazy()` and a shared `Suspense` boundary in `src/App.jsx`. Verify direct load and refresh for both routes.

## 4. Data schema and persistence

| Entity / payload | Current shape | Proposed shape | Schema version | Validation / migration |
|---|---|---|---|---|
| PlavSky tutor transcript | `plavsky-mejin` localStorage array of message objects | No PlavSky transcript persistence; No remote tutor service stores transcript history | None added to PlavSky | Stop writing new transcript data to this key. Define a safe one-time legacy-key retirement policy; do not import old demo transcripts into a different account's service conversation. |
| Active conversation pointer | No user/lesson-scoped pointer; one global transcript | Opaque `conversationId` scoped by demo account ID and `standalone` or lesson identifier in `sessionStorage` | Session-only key format, not a PlavSky domain schema | Validate identifier type/length before use. Ignore malformed values. Clear previous account pointers on logout/account switch. Never trust the key as authorization. |
| Chat request | Local function arguments `(raw, context)` | `{ ownerId, mode, message, conversationId, lessonContext }` | Service contract version to be confirmed | Validate message length/content and allowlisted lesson context before sending; server validates identity, ownership, and payload. |
| Chat response | Local preview string generated in browser | Service response containing assistant message and stable `conversationId` | Service contract version to be confirmed | Validate response shape, text bounds, and conversation identifier; malformed responses enter recoverable error state. |

**Conversation pointer key proposal:** `mejin:conversation:<userId>:standalone` for the full-page personal chat and `mejin:conversation:<userId>:lesson:<lessonId>` for each lesson. Use tab-scoped `sessionStorage` so pointers survive reloads but do not alter PlavSky's `localStorage` or future DynamoDB schemas. Include a path identifier if lesson IDs are not globally unique. Keep the pointer opaque; do not store transcript text, prompts, profile details, or credentials in it. Clear all keys for the departing user on logout/account switch. A new browser tab may begin a separate active pointer unless the service's conversation-list contract is approved later.

**Identity source:** Demo accounts now receive an opaque `profile.id`, retained in account snapshots and migrated for legacy records. The frontend sends that ID as `ownerId` for local development. It is still browser-held demo state and is not a trusted production identity. Production must derive the owner ID from a verified server session and ignore/overwrite a client-supplied ID.

**Future DynamoDB compatibility:** Do not add conversation IDs, transcript fields, or Mejin payloads to `studentRepository`, `DemoContext`, learning progress, or any future PlavSky DynamoDB entity. The bounded transcript is held in the active frontend session and sent with each request; no remote transcript store is configured. The session pointer is ephemeral UI state only.

## 5. Domain boundaries and authorization

- **Owning modules:** Proposed ownership is the existing Mejin context/component boundary and the lesson page integration. Do not add Mejin transcript fields to `src/context/demo/*Domain.js`.
- **`DemoContext.jsx` / `useDemo()` contract impact:** The public `useDemo()` return shape is unchanged. Demo profile records now include an opaque ID, including legacy account migration.
- **Role and ownership checks:** Student, Teacher, and Parent may access only their own standalone tutoring conversations. Student may additionally use the embedded tutor for the current lesson. Admin has no user-facing tutor access. The authenticated Lambda route verifies identity and applies role/placement policy before any provider request.
- **Parent approval and connected-Student restrictions:** Parent connection status grants no access to Student Mejin conversations. Existing one-Parent-per-Student and multi-Student-per-Parent rules remain unchanged.
- **Trust boundary:** Browser role state, `ownerId`, sessionStorage, and all `VITE_*` values are user-controlled/public. They cannot authorize access. The authenticated Lambda backend enforces identity, role, rate limits, input bounds, context allowlisting, and safe response handling before calling Gemini. No privileged secret may be exposed in a Vite client bundle.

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
- **Threats, mitigations, and residual risks:** Forged client identity (Lambda derives identity from Cognito); leaked provider key (server environment only, never `VITE_*`); cross-account session leakage (user-scoped session keys and clear on account switch); prompt injection/answer extraction (server-side Gemini system instruction and no protected assessment context); provider outage (timeout, explicit fallback, preserve draft); oversized/malformed responses (bounds and runtime shape validation); cross-origin misuse (API Gateway CORS and JWT authorization). Production release still requires protected-key staging verification.

## 8. Automated test design

| Test ID | Layer | Scenario | Expected result | Acceptance criteria |
|---|---|---|---|---|
| UT-01 | Vitest unit | Opaque account ID creation and snapshot stability | IDs are unique and preserved through snapshots/migration | AC-06, AC-07, AC-10 |
| UT-02 | Vitest unit | Mejin role policy | Student/Teacher/Parent standalone access; Student-only embedded/compact access; Admin denied | AC-01, AC-02, AC-03, AC-04 |
| UT-03 | Vitest unit | Vite proxy configuration | Backend invokes Gemini directly with the server-side API key; no standalone service proxy exists | AC-01, AC-08 |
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

**Commands:** `npm test` runs Vitest; `npm run test:e2e` runs Playwright. The feature suites cover account ID snapshots, role policy, absence of the retired standalone-service Vite proxy, tutor request and conversation-pointer reuse, offline fallback/retry, malformed response, lesson-context filtering and resume, role access, transcript scope isolation, logout/account switch, lesson/quiz keyboard operation, lesson availability during outage, modal dismissal, popover exclusivity, composer keyboard behavior, and desktop/mobile composer layout. Gemini provider authentication and Socratic behavior require a protected-key staging smoke test; full repository regression coverage remains a release requirement.

## 9. Implementation sequence and rollback

1. **Prerequisites and contract:** Configure protected Gemini credentials, verify the Cognito-authenticated Lambda route and response shape in staging, and review CORS policy and lesson-context allowlisting. Do not substitute email, display name, or role for an authenticated account ID.
2. **Service client and configuration:** Use the authenticated Lambda tutor route and server-only `.env.example` entries `GEMINI_API_KEY=` and `GEMINI_MODEL=gemini-2.5-flash`. Do not add a Vite upstream proxy or browser key. See `AI_TUTOR_BACKEND_CONTRACT.md`. Add bounded request/response validation and explicit failure handling.
3. **Conversation state and standalone page:** Integrate the Mejin page and context with service-owned conversations. Store only the active opaque conversation identifier in user/lesson-scoped `sessionStorage`; retire local transcript writes safely.
4. **Lesson and role integration:** Add Student-only embedded chat with sanitized lesson context; enforce the specified Student, Teacher, Parent, and Admin experience and service-side ownership checks.
5. **Verification and recovery:** Add Vitest and Playwright infrastructure/cases as needed, run all feature and Constitution regression checks, and verify desktop/mobile behavior. Rollback by reverting the integration slice, restoring the local preview path if approved, and removing the service request configuration while retaining PlavSky learning data unchanged.

## 10. Risks and decisions

| ID | Risk / decision | Likelihood / impact | Mitigation / owner |
|---|---|---|---|
| R-01 | A provider API key cannot authenticate an end user | High / Critical | Keep `GEMINI_API_KEY` server-only; Lambda validates Cognito identity and derives the account; never ship provider credentials to the browser |
| R-02 | Current PlavSky demo account ID is browser-held and not a trusted authenticated identity | High / Critical | Production release requires a server-issued stable account ID derived from a verified session |
| R-03 | Gemini response and conversation-ID behavior require staging verification | Medium / High | Verify Gemini response parsing and safe error semantics using a protected staging key |
| R-04 | Lesson IDs may not be globally unique | Medium / Medium | Include path ID in the lesson session key and verify key scope |
| R-05 | Existing `plavsky-mejin` transcript may be confused with service-owned history | High / Medium | Define legacy key retirement and explicit offline-preview behavior; prevent cross-account migration |
| R-06 | AI may reveal answers despite client-side instructions | Medium / Critical | Enforce tutor policy in the Lambda Gemini system instruction; do not send protected answer keys; add adversarial tests |
| R-07 | Repository-wide Playwright regression suite does not yet cover every Constitution workflow | Medium / High | Add and run full authentication, lesson/quiz, modal, and popover regression coverage before merge |

## 11. Plan sign-off

- **Author:** PlavSky project team
- **Created:** 2026-11-19
- **Approval record:** `APPROVAL.md`
- **Plan status:** `APPROVED`; approval is recorded in `APPROVAL.md`.
