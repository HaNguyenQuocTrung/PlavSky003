# PlavSky Default AI Architecture & Legacy Mejin Audit

**Audit date:** 2026-12-28
**Project:** `/Users/hatrung/Desktop/PlavSky-submain03`
**Scope:** Read-only application audit plus creation of this report. No application implementation, AWS deployment, live AWS mutation, paid Gemini request, Git commit, or push was performed.

## A. Executive Summary

### Overall result

**PARTIALLY ALIGNED — backend provider foundation is in place; product standardization and production governance are not complete.**

The current AWS request path is structurally the intended centralized model:

`User → PlavSky frontend → Cognito-authenticated API Gateway HTTP API → Lambda backend → Google Gemini`

The backend reads one centrally supplied `GEMINI_API_KEY`, selects `GEMINI_MODEL` (default `gemini-2.5-flash`), and calls Google's `generateContent` API. The browser bundle does not contain the Gemini credential or make direct Gemini requests. No per-user Gemini key field, BYOK setup, or standalone Mejin service URL/shared-secret dependency was found.

The backend also has Cognito JWT authorization, authoritative account/role loading, bounded chat/context validation, a conditional DynamoDB per-user counter, route-level API Gateway throttling, safe provider error responses, and explicit fail-closed behavior in AWS mode when the provider key is absent.

It is **not yet a unified PlavSky AI product**. Runtime names, user-facing branding, route names, storage keys, tests, and historical documentation still use Mejin. The current `/api/v1/mejin/chat` route can be retained temporarily as a compatibility alias rather than broken in a broad rename. The frontend's generic error path also displays deterministic local fallback guidance even in AWS mode; this is visibly marked offline, but it is still an assistant-style fallback and does not surface the backend's structured error cleanly. Default demo mode uses local hints rather than Gemini and must remain separate from the production AI contract.

**Readiness:** good local code/test baseline; not yet production-ready for a broad user rollout until secret transport, timeout coverage, raw request limits, cost governance/observability, admin/operator configuration, and frontend error/fallback semantics are addressed and AWS staging is exercised.

## B. Legacy Mejin Inventory

The inventory distinguishes runtime identifiers from branding and historical references. Occurrences of `MEJIN_API_KEY`, `MEJIN_API_SECRET`, `MEJIN_API_URL`, `x-mejin-api-secret`, `x-mejin-secret`, and standalone Mejin service URLs were searched explicitly: **no active source/configuration matches were found**. The old Vite Mejin proxy is absent. The standalone service and its shared-secret protocol are no longer active dependencies.

| File / reference | Current purpose and classification | Recommended action |
|---|---|---|
| `backend/src/domains/mejin.js:14-17,46-73,102-143` | Active runtime domain, role policy, quota helper, provider implementation, legacy error codes/messages, mock flag, and prompt identity. | Rename to a neutral AI domain in a later compatibility-safe phase; remove obsolete Mejin-only env flag after tests are migrated. Preserve behavior while extracting provider and quota contracts. |
| `backend/src/handler.js:16,70` | Active internal import and dispatch symbol (`handleMejinRoute`). | Rename internally only after route dispatch tests are updated; do not remove route compatibility. |
| `backend/template.yaml:38-46,443-445,475-476` | Central Gemini SAM parameters/env injection (current and correct), plus old public route identifier and route throttling. | Keep `GeminiApiKey`/`GeminiModel`; migrate route to `/api/v1/ai/chat` with an old-path alias during transition. |
| `src/App.jsx:4,96` | Active lazy page import and `/mejin` browser route. | Introduce `/ai` and redirect `/mejin` to `/ai` during a transition. |
| `src/context/MejinContext.jsx:3,8,11,14,62-249` | Active frontend provider/context, session-storage namespace, demo endpoint `/api/mejin/chat`, AWS endpoint `/api/v1/mejin/chat`, offline fallback, and hook names. | Rename to `PlavSkyAIContext` / `usePlavSkyAI`; dual-read then migrate the `mejin:conversation:*` session key to avoid losing active conversation pointers. Keep demo-only fallback clearly distinct; do not show assistant fallback as live AI in AWS mode. |
| `src/components/MejinChat.jsx:3,11-144` | Active chat widget and all visible/accessible Mejin branding. | Rename component to `PlavSkyAIChat` and update EN/VI labels, accessible names, empty states, retry/error text, and role labels. |
| `src/pages/MejinPage.jsx:2-79` | Active standalone assistant page and Mejin role gate. | Rename to `PlavSkyAIPage`; preserve existing Student/Teacher/Parent access policy unless product owner changes it. |
| `src/layouts/Layouts.jsx:12,24,37,63,72,80,117,178,223-228,463-475` | Active navigation, route label, floating widget state and CSS selectors. | Rename labels/state/selectors to PlavSky AI; keep layout behavior and popover exclusivity. |
| `src/context/SettingsContext.jsx:52,108` | Active EN/VI navigation-label translations. | Change user-facing label to PlavSky AI. |
| `src/main.jsx:5,15,27,31` | Active provider and stylesheet imports/wrapping. | Rename provider import; preserve provider placement and app composition. |
| `src/components/CodeExerciseWorkspace.jsx:2,5,43,83,104,108` | Active contextual AI help integration and CSS hook. | Rename the hook/component/CSS references as part of the UI phase; retain the contextual code-help behavior. |
| `src/services/mejinPolicy.js:1-4` | Active frontend role/placement policy helper. | Rename to `plavskyAiPolicy`; keep frontend policy as UX only, with backend role enforcement authoritative. |
| `src/data/mejinResponses.js:1-50` | Active deterministic offline learning-hint generator; not a Gemini provider. | Rename to a neutral `offlineLearningHints` module and label it as demo/offline guidance. Do not use as a production AI substitute. |
| `src/styles/mejin.css:1-347`; `src/styles/studio-dark.css:230-344,491-497,554-566,707-725,742-790,1023`; `src/styles/settings.css:46` | Active style selectors and responsive layout references. | Rename selectors and stylesheet after component migration; verify desktop/mobile and light/dark appearance. |
| `tests/unit/mejin-production-hardening.test.js:2-93` | Active provider, quota, mock/fail-closed and validation fixtures. | Rename suite and assertions to Default AI; retain regression coverage and update the expected API route/error identifiers when compatibility is in place. |
| `tests/unit/mejinPolicy.test.js:2-16`; `tests/unit/mejinProxy.test.js:4-7`; `tests/unit/backend-scale-reliability.test.js:6,80-93`; `tests/unit/backend-phase2b.test.js:259-282` | Test fixtures and imports for the old domain/route; proxy test currently asserts the old proxy is absent. | Rename tests and fixtures. Keep explicit regression coverage proving there is no standalone proxy. |
| `tests/unit/aws-deployment-contract.test.js:95-101` | SAM contract fixture for the current old route and Gemini configuration. | Update route expectation only when compatibility alias is added; preserve checks for NoEcho/server-only injection and model default. |
| `tests/e2e/mejin.spec.js:43-312`; `tests/e2e/spec013-date-picker-mejin-vietnamese.spec.js:99-138`; `tests/e2e/spec008-global-role-theme-audit.spec.js:88`; `tests/e2e/ui-polish-chat-practice.spec.js:75-88`; `tests/p1-workspace-ux.spec.ts:71-90`; `tests/ui-aesthetic-audit.spec.ts:392-394,518-519`; `tests/ux-regressions.spec.ts:118-140`; `tests/unit/code-exercise.test.js:27`; `tests/unit/authDomain.test.js:9` | Historical/current UI test names, mocked `/api/mejin/chat` responses, local fallback assertions, CSS selectors, and incidental fixture strings. | Update locators and mocked paths in the branding phase; add AWS-mode assertions that no local AI-style fallback is emitted on provider failure. Keep test fixture data only where it is intentionally testing compatibility. |
| `backend/README.md:21,97,105,107-109` | Current Gemini configuration guidance is correct, but the route/UI compatibility statement and old product identity remain. Some earlier production-readiness text should be reconciled with later implementation. | Rewrite as PlavSky AI documentation; distinguish deployed code capability from unverified live AWS acceptance. |
| `DESIGN_SYSTEM.md:152` | Design documentation refers to the Mejin workspace. | Update terminology after page/component rename. |
| `PROJECT_BRAIN.md:38-65,86,92-96,140-195,255,270-276,297,315,321,354,374,385,393,412,421,437,457,460-465` | Historical project log. Some entries accurately describe old architecture; others describe earlier local-map quotas or the standalone proxy. The December 28 entry records the direct Gemini migration. | Preserve historical chronology; add a dated correction/migration note rather than rewriting past facts. Clearly mark superseded architecture and quota statements. |
| `specs/001-teacher-admin-dark-studio/CHECKLIST.md:28,58`; `specs/001-teacher-admin-dark-studio/TASKS.md:82`; `specs/003-account-theme-language-settings/PLAN.md:62`; `specs/003-account-theme-language-settings/TASKS.md:10` | Historical test/feature references. | Update only active canonical documentation; otherwise retain as historical references. |
| `specs/002-mejin-supabase-integration/AI_TUTOR_BACKEND_CONTRACT.md:5-26`; `APPROVAL.md:1-36`; `CHECKLIST.md:1-77`; `CONVERGENCE_REPORT.md:1-113`; `PLAN.md:1-134`; `SPEC.md:1-87`; `TASKS.md:1-49` | Legacy project spec/approval/checklist/convergence artifacts. Some explicitly describe the old standalone service and say production identity/proxy is pending; the new backend contract describes direct Gemini. | Mark the old spec superseded and link this audit/new contract. Do not delete history blindly. Reconcile contradictory acceptance status. |
| `specs/002-mejin-supabase-integration/MEJIN_PROXY_CONTRACT.md` | Deleted in the current working tree before this audit; not restored. | Leave deleted; do not recreate the retired proxy contract. |
| `.env.example:24-30` | Correct server-side `GEMINI_API_KEY` and `GEMINI_MODEL` documentation; no Mejin-specific provider secret variables. | Keep key unprefixed by `VITE_`; add guidance for protected local/deployment secret injection and never commit real values. |
| `vite.config.js:1-25` | No Mejin proxy remains; only `/api/auth` proxy is configured. | Keep the standalone service proxy removed. Decide whether demo mode intentionally uses only local hints or provide an explicit local demo adapter; do not reintroduce a provider secret in Vite. |

**Compatibility recommendation:** Do not rename `/api/v1/mejin/chat` in a breaking change. Add `/api/v1/ai/chat` as the canonical endpoint and dispatch both paths to the same authenticated handler for a deprecation window. Migrate the frontend, then measure old-route usage before removal. Apply the same redirect strategy to `/mejin` → `/ai`. Internal symbols, CSS classes, storage keys, and test names can be renamed separately, with dual-read for session storage where useful.

## C. Gemini Integration Audit

### Provider implementation

- `backend/src/domains/mejin.js:102-138` reads `GEMINI_API_KEY` and calls `https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent` directly.
- `GEMINI_MODEL` is backend-only and defaults to `gemini-2.5-flash` at line 111; SAM also defaults `GeminiModel` to that model (`backend/template.yaml:43-46`).
- Provider output is extracted from candidate text; empty/malformed output returns a safe 503. Non-2xx provider status is logged as status only and converted to a generic 503.
- No standalone service URL, shared-secret header, or Vite proxy dependency remains.

### Backend security

- HTTP API has `CognitoJwtAuthorizer` as its default authorizer (`backend/template.yaml:459-466`).
- `backend/src/handler.js:56-60` extracts JWT claims, provisions/loads the authoritative account, and calls `requireAccount` before dispatching the AI route.
- The domain checks the authoritative account role and placement (`backend/src/domains/mejin.js:14-17,77`). Student, Teacher, and Parent may use standalone AI; embedded/compact use is Student-only. Admin is denied. Confirm whether Admin access is intentionally excluded from the phrase “all authorized users.”
- Chat history is capped at 20 messages; each message at 6,000 characters; context fields are allowlisted and individually bounded; total input is capped at 18,000 characters / estimated 5,000 tokens (`:6-10,19-44,78-92`).
- Prompt text explicitly treats messages and course/code context as untrusted and excludes private assessment answer keys/rubrics (`:113-116`). This is useful defense-in-depth, not a substitute for deterministic output policy or moderation. Client-supplied `assistant` history is accepted as message content; it is not a server-authenticated transcript.

### Credential storage and exposure

- `.env.example:24-30` documents `GEMINI_API_KEY` as server-side and unprefixed.
- `backend/template.yaml:38-42` declares `GeminiApiKey` with `NoEcho: true`; `:475-476` injects it only into `PlavSkyApiFunction` Lambda environment variables. The model parameter is similarly injected.
- Static scan found no `GEMINI_API_KEY`, Google Gemini endpoint, `AIza...` key pattern, or `VITE_*` Gemini credential in `src/`, `dist/`, or `dist-aws/`. No frontend direct Gemini endpoint was found. The only source matches for the credential name are backend code, SAM configuration, and backend documentation.
- No real `.env` file was present in the repository root; only `.env.example` was found. No key value was printed or inspected.
- **Improvement required:** the API key is currently placed in the Gemini request URL query (`:112`). Move it to Google's supported API-key request header so secrets do not travel in URL strings, which are more likely to be captured by URL-level diagnostics, tracing, or proxy logs.
- `NoEcho` masks the CloudFormation parameter display but does not provide secret rotation or a dedicated secret lifecycle. The runtime currently uses Lambda environment configuration. Evaluate Secrets Manager or SSM SecureString, least-privilege retrieval, rotation, and deployment rollback behavior before production scale.

### Timeout and errors

- A 15-second `AbortController` is used around `fetch` (`:117-130`) and the SAM global Lambda timeout is 15 seconds (`backend/template.yaml:80-84`). The frontend timeout is 20 seconds (`src/context/MejinContext.jsx:9`).
- **Gap:** the provider abort timer is cleared as soon as `fetch()` resolves response headers, before `response.json()` is read (`:130,135`). A slow/stalled response body is therefore outside the explicit provider timeout and may hit the Lambda hard timeout instead of returning the intended structured 503. Keep the abort deadline active through body consumption and parsing.
- Provider errors are converted to generic structured errors without exposing provider response bodies or credentials. The catch logs only error name; non-2xx logs status. No key is intentionally logged.

### Environment and AWS configuration

- Vite exposes no Gemini-specific `VITE_*` values and the proxy to the old service has been removed (`vite.config.js:4-25`).
- `VITE_APP_DATA_MODE=demo` remains the example/default (`.env.example:16-18`); `npm run build` remains demo mode and `npm run build:aws` produces a separate AWS bundle.
- The SAM parameter defaults to an empty key while the backend fails closed in AWS mode. This is safe against mock fallback, but a deployment can be created with AI unavailable; deployment automation should preflight that a central secret is supplied.
- No deployed stack, Lambda environment, live secret value, API endpoint, or actual Gemini provider call was inspected. This is a repository/code audit, not proof of live AWS configuration.

## D. Default AI User Experience

| Question | Audit result |
|---|---|
| Does an end user need their own Gemini key? | **No.** No BYOK workflow or user key field was found. |
| Is one shared provider key supported? | **Yes.** One operator-supplied SAM parameter is injected into the backend Lambda. |
| Can a newly registered user access Gemini immediately? | **Conditionally.** In deployed AWS mode, after the operator supplies the shared key, deploys the backend, configures Cognito/API frontend settings, and the user's server-side account role is provisioned. This was not verified against a live environment. |
| Is provider configuration available in Admin UI? | **No.** No Gemini/AI provider configuration or budget control was found in the Admin pages. The operator configures it through deployment parameters/environment. |
| Which roles can use AI? | Student, Teacher, Parent for standalone; Student-only embedded/compact. Admin is denied by both frontend/backend policy. |
| What happens in default demo mode? | The app remains `demo`; the frontend uses the old `/api/mejin/chat` local endpoint path, but no matching local server handler or Vite proxy exists. Network failure falls back to deterministic local learning hints from `src/data/mejinResponses.js`. This preserves a demo/offline hint experience, not live Gemini. |
| What happens on AWS provider/network/quota failure? | The backend returns structured errors, but the frontend catches failures and appends deterministic local learning guidance marked “Local fallback guidance.” This is not a Gemini response, but the user sees it in the assistant transcript even in AWS mode. Disable that fallback for production and display the safe API error/retry state instead. |

## E. Security & Cost Control

| Control | Status | Evidence / gap |
|---|---|---|
| Authentication | Implemented | Cognito JWT is the API default; handler loads authoritative account before domain dispatch. |
| Role/placement authorization | Implemented | Student/Teacher/Parent standalone; Student-only embedded; Admin denied. Confirm intended Admin policy. |
| Per-user quota | Implemented | DynamoDB conditional `UpdateCommand`, key partitioned by user and fixed window (`mejin.js:52-70`). |
| Multi-Lambda consistency | Implemented in code | Counter is stored in shared DynamoDB, not a process-local Map. Conditional update prevents concurrent over-increment past the limit for one fixed window. |
| Quota amount | Implemented | 12 requests per 60 seconds; TTL expiration is configured on `PlavSkyRecords.expiresAt` (`template.yaml:345-354`). |
| Fixed-window edge | Improvement | A fixed window can permit bursts across a window boundary; consider token bucket/sliding window if a strict rolling 60-second ceiling is required. |
| API Gateway abuse throttling | Implemented | Default 10 requests/sec, burst 20; AI route 2 requests/sec, burst 5 (`template.yaml:439-445`). This is route-level throttling, not a user-specific cost budget. |
| Message/context validation | Implemented | Allowlisted context and bounded messages/history/total characters/tokens. |
| Raw request body limit | Gap | `backend/src/handler.js:22-36,62-65` parses JSON before domain-level AI validation and has no explicit byte-size check. Add an early body-size limit before `JSON.parse`; do not rely only on API Gateway's platform maximum. |
| Prompt/context safety | Partial | Context allowlist and instruction hierarchy are present. Assistant history is client-supplied and output filtering/moderation is not implemented. |
| Provider timeout | Partial | Abort timer is cleared before `response.json()`; ensure body read remains within deadline. |
| Output filtering | Missing / policy-dependent | No deterministic output moderation/filtering was found beyond checking non-empty text and truncating to 12,000 characters. Define content-safety requirements and add appropriate filtering/handling. |
| Secret storage | Partial | SAM `NoEcho` deployment parameter and Lambda-only env injection; no Secrets Manager/SSM runtime retrieval or rotation workflow found. Key currently appears in URL query. |
| Secret logging | Good code posture, needs operational verification | AI handler logs status/name only; no intentional key logging found. API access logs and redaction configuration are not declared in SAM. |
| CloudWatch observability | Partial | Lambda log groups have 30-day retention, but no AI-specific request/error/quota/provider-latency metrics or alarms were found. HTTP API access log settings are not configured. |
| Daily/monthly usage budgets | Missing | No daily/monthly per-user or global token/request/cost budget found. |
| Admin-level provider/usage controls | Missing | No Admin AI configuration, disable switch, quota override, user block, budget threshold, or usage dashboard found. |
| Cost guardrails | Partial | Request/token input bounds, output token cap (1,200), per-user quota, and API throttling constrain individual calls. No global budget/circuit breaker or budget alarm exists. |

**Quota conclusion:** the 12-per-60-second limit is consistently enforced across Lambda instances in the deployed architecture because it uses a shared DynamoDB conditional update. It is not merely a local in-memory counter. The unit tests verify the default 12 count and a separate scale test verifies the atomic conditional expression. It remains a fixed-window quota and has no daily/monthly budget.

## F. Test Results

Executed locally on 2026-12-28; no paid provider call was made.

| Command | Result | Details |
|---|---|---|
| `npm run build` | PASS | Vite production build completed; exit code 0. |
| `npm run build:aws` | PASS | AWS-mode bundle completed; exit code 0. |
| `npm test` | PASS | 26 test files, 171 tests passed; AWS bundle verification also passed. |
| AWS bundle verifier | PASS | 18 JavaScript assets in `dist-aws/` checked for demo assessment/grading modules and markers. |
| `sam validate --lint --template-file backend/template.yaml` | PASS | SAM reported the template valid; exit code 0. |
| Gemini credential static scan | PASS | No Gemini key name, key-like literal, Gemini endpoint, or `VITE_*` Gemini credential in frontend source or either build output. |
| Legacy service scan | PASS | No old Mejin service URL, `MEJIN_API_KEY`, `MEJIN_API_SECRET`, `MEJIN_API_URL`, `x-mejin-api-secret`, or `x-mejin-secret` dependency found. |
| Direct frontend Gemini request scan | PASS | Google Gemini endpoint occurs only in backend provider implementation. |

**Not run:** Playwright E2E suite, live Cognito/API Gateway smoke test, real Gemini call, AWS deployment, SAM build/package, penetration test, and CloudWatch/usage-budget acceptance. The requested verification suite did not include `npm run test:e2e`.

## G. Findings

### HIGH

1. **Product still ships as Mejin.** Active UI, navigation, routes, contexts, backend identifiers, CSS, tests, and documentation still use the retired product name. This directly conflicts with the required PlavSky AI identity.
2. **Production UI still renders local fallback guidance after AWS AI failures.** `MejinContext.jsx:127-149,198-204` calls the deterministic local response generator for any failure, including AWS mode. Although visibly labeled offline, it can be mistaken for an AI answer and obscures the backend's structured error. AWS mode should show the structured unavailable/rate-limit/auth error and retry control, not generated-looking local content.
3. **No daily/monthly/global cost budgets or administrator controls.** Existing per-user request/token bounds do not cap aggregate spend across the entire user base. Add hard global/user budgets, monitoring, alerts, and an emergency disable/circuit-breaker control before broad production use.

### MEDIUM

4. **API key is included in the provider URL query.** Use the supported API-key header to reduce URL/log/trace exposure risk.
5. **Provider timeout does not cover response-body parsing.** Abort timer is cleared before `response.json()`; maintain one deadline through the complete provider response lifecycle.
6. **No explicit raw request-body byte limit before JSON parsing.** Add a small AI-route request limit before parsing to reduce memory/CPU abuse.
7. **No AI-specific observability/access-log redaction/alarms.** Lambda log retention exists, but API access logs, AI metrics, provider failure alarms, quota alarms, and cost alerts are missing.
8. **No admin-facing central provider configuration.** The shared key is operator/deployment-managed, not end-user-managed, which meets the no-BYOK principle; however, Admin UI has no provider status, global kill switch, quota management, or usage visibility.
9. **Output filtering/moderation is not implemented.** Prompt policy is useful but not enforceable output filtering. Define content policy and handling before broad deployment.
10. **Admin role is denied AI access.** This is consistent with the existing policy tests, but may not match “all authorized PlavSky users”; confirm whether Admin should be authorized for a separate operational/test experience.
11. **Legacy documentation contains conflicting historical architecture/status.** Old specs and project log entries still describe standalone proxy or earlier process-local quota behavior. Mark them superseded and preserve history rather than mass-deleting it.

### LOW

12. **Legacy local demo endpoint and storage namespace remain.** `/api/mejin/chat` has no local server handler or Vite proxy, and session storage remains `mejin:conversation:*`. These do not leak Gemini credentials, but should be migrated/renamed carefully while preserving demo behavior and existing sessions.
13. **Fixed-window quota allows boundary bursts.** The atomic 12-per-window counter is cross-Lambda consistent, but a rolling-window/token-bucket algorithm would enforce smoother usage if required.

## H. Implementation Roadmap

The following is a proposal only. None of these implementation tasks were performed during this audit.

### Phase 1 — Remove legacy branding and obsolete dependencies

| Files affected | Required change | Dependencies | Risks | Acceptance criteria |
|---|---|---|---|---|
| `src/App.jsx`, `src/pages/MejinPage.jsx`, `src/components/MejinChat.jsx`, `src/layouts/Layouts.jsx`, `src/context/SettingsContext.jsx`, `src/main.jsx` | Rename page/component/provider and all visible EN/VI/accessibility/navigation branding to PlavSky AI. Add `/ai`; redirect `/mejin` to `/ai`. | Agree canonical UI name and route. | Broken deep links, lazy imports, navigation, mobile popover. | All user-visible AI branding says PlavSky AI; old page redirects; all roles retain existing access policy. |
| `src/context/MejinContext.jsx`, `src/services/mejinPolicy.js`, `src/components/CodeExerciseWorkspace.jsx`, `src/styles/mejin.css`, `src/styles/studio-dark.css`, `src/styles/settings.css` | Rename internal symbols/hooks/CSS selectors; migrate conversation session key with dual-read then write to new namespace. | Component/provider rename. | Lost conversation pointers, CSS regressions, contextual help breakage. | No active runtime Mejin symbols except documented compatibility aliases; desktop/mobile and dark/light checks pass. |
| `src/data/mejinResponses.js`, `vite.config.js`, demo tests | Move deterministic content to explicitly named offline/demo hints; document demo behavior. Do not add Gemini credentials or restore standalone proxy. | Decide whether demo is intentionally offline-only. | Demo regression or confusing offline status. | Demo remains default; offline hints are clearly labeled as hints and never represented as live Gemini. |
| `tests/**`, `backend/README.md`, `DESIGN_SYSTEM.md`, `specs/002-mejin-supabase-integration/**`, `PROJECT_BRAIN.md` | Rename current test terminology and update canonical docs; mark old spec superseded and preserve historical log. | Phase 1 runtime naming decisions. | Brittle selectors and loss of historical context. | Test suite uses PlavSky AI naming; historical records remain intact and clearly superseded. |

### Phase 2 — Standardize backend Gemini provider

| Files affected | Required change | Dependencies | Risks | Acceptance criteria |
|---|---|---|---|---|
| `backend/src/domains/mejin.js` (or new `backend/src/domains/ai.js`), `backend/src/handler.js` | Extract provider client from route/policy/quota; expose canonical `/api/v1/ai/chat`; temporarily dispatch old `/api/v1/mejin/chat` to the same handler. Normalize error codes to `AI_UNAVAILABLE`, `AI_RATE_LIMITED`, etc. | Phase 1 contract naming; compatibility window decision. | Breaking older frontend/API clients. | Both routes use the same auth/quota/provider logic; canonical frontend uses `/api/v1/ai/chat`; old route is tested and deprecated, not broken. |
| `backend/src/domains/ai.js` | Send key in provider header, validate/allowlist model centrally, keep timeout active through full response body parsing, normalize malformed/timeout/provider errors. | Gemini API request contract and chosen supported auth header. | Provider API compatibility or error mapping changes. | No key in URL/log/response; all provider operations respect a single deadline; errors are safe structured responses. |
| `backend/src/handler.js` | Enforce an AI-route raw body byte limit before JSON parsing; retain field/context allowlists and message/token limits. | Choose documented maximum request bytes. | Rejecting legitimate long code/context. | Oversized bodies fail early with structured 413/400; valid bounded requests still pass. |
| `backend/template.yaml`, `.env.example`, `backend/README.md` | Keep `GEMINI_API_KEY` server-only and `gemini-2.5-flash` default; require deployment preflight for non-empty central credential. Evaluate Secrets Manager/SSM SecureString and rotation. | Operator secret-management decision and deployment pipeline access. | Secret rotation outages, IAM over-permission, deployment drift. | Backend alone can retrieve credential; frontend builds remain clean; deployment warns/fails before promoting an unconfigured production AI service. |

### Phase 3 — Standardize admin-managed central configuration

| Files affected | Required change | Dependencies | Risks | Acceptance criteria |
|---|---|---|---|---|
| `src/pages/AdminSystemManagement.jsx` or dedicated `src/pages/AdminAISettings.jsx`; `src/App.jsx`; `backend/src/domains/aiAdmin.js`; `backend/src/handler.js`; `backend/template.yaml` | Add Admin-only provider status/configuration metadata, enable/disable switch, model selection from allowlist, and safe operational controls. Do not display or return the API key; secret rotation remains through protected operator workflow. | Decide which settings are runtime-editable vs deployment-only; define server-side Admin permissions. | Exposing secret metadata, privilege escalation, accidental provider disable. | Admin can see status/model/health and change permitted non-secret controls; no API key can be read or written through public browser APIs; all actions are audited. |
| `backend/src/domains/ai.js`, `backend/src/domains/aiAdmin.js`, `backend/src/domains/audit.js` | Add authoritative AI enablement/config record and immutable audit events for operator/Admin changes. | Admin settings contract and DynamoDB schema design. | Config race conditions and unsafe defaults. | Backend is source of truth; fail-closed when disabled/unconfigured; unauthorized roles receive 403. |

### Phase 4 — Strengthen quotas, security, and cost governance

| Files affected | Required change | Dependencies | Risks | Acceptance criteria |
|---|---|---|---|---|
| `backend/src/domains/ai.js`, `backend/src/domains/shared.js`, `backend/template.yaml` | Retain atomic distributed user quota; add daily/monthly user and global request/token budgets, concurrency protection, configurable limits, and global kill switch/circuit breaker. Consider rolling-window/token-bucket behavior. | Define cost model, budget periods, limits, and failure policy. | DynamoDB contention, budget bypass, false blocking. | Concurrent Lambda tests prove no budget overrun; boundary behavior is documented; quota exhaustion returns 429 with retry metadata. |
| `backend/src/domains/ai.js`, `backend/src/handler.js` | Harden message sequence/history trust, context validation, output filtering/moderation and safe truncation. | Define AI content policy and assessment-safety requirements. | False positives or excessive filtering. | Prompt injection test cases, unsafe output cases, malformed provider payloads and answer-key exclusion all pass. |
| `backend/template.yaml`, backend observability modules | Add HTTP API access logs with sensitive-field redaction, AI metrics (requests, tokens if available, latency, errors, throttles), CloudWatch alarms and budget alerts. | Metric dimensions and privacy/retention policy. | PII leakage/high-cardinality metrics/alert noise. | No prompt or secret in logs; operational dashboards/alarms detect failures, unusual usage, and budget thresholds. |

### Phase 5 — Update UI and documentation

| Files affected | Required change | Dependencies | Risks | Acceptance criteria |
|---|---|---|---|---|
| `src/context/MejinContext.jsx` (renamed), `src/components/MejinChat.jsx` (renamed), `src/data/mejinResponses.js` (renamed) | In AWS mode, display structured 401/403/429/503/network states and retry controls; never append local generated-style hints as an AI answer. Keep clearly labeled offline/demo hints only in demo mode. | Canonical API error schema and Phase 1 rename. | Demo behavior change or confusing error UX. | AWS provider failure never produces a mock assistant response; demo remains usable and explicitly identified as demo/offline. |
| `src/pages/AdminAISettings.jsx`, admin dashboard | Display provider readiness, model, quota/budget status and enablement; never display the secret. | Phase 3/4. | Misleading health indicator or excessive Admin privilege. | Admin sees operational status and safe controls; all privileged actions are server-authorized and audited. |
| `backend/README.md`, `.env.example`, `docs/**`, `specs/**`, `DESIGN_SYSTEM.md`, `PROJECT_BRAIN.md` | Publish canonical PlavSky AI architecture, operator-only key setup, no-BYOK guarantee, local demo behavior, quota/cost policy, failure semantics, and compatibility deprecation schedule. | Finalized architecture/API/admin controls. | Contradictory or stale setup instructions. | Canonical docs contain no active Mejin service instructions; historical specs are marked superseded. |

### Phase 6 — Full regression testing

| Files affected | Required change | Dependencies | Risks | Acceptance criteria |
|---|---|---|---|---|
| `tests/unit/**`, `tests/e2e/**`, `tests/**` | Add coverage for auth/role matrix, new-user first AI request without user key, shared-key absence, secret non-disclosure, route compatibility, quota concurrency across simulated Lambda instances, daily/monthly budgets, body-size limits, timeout/body-read failure, structured errors, output filtering, and demo fallback separation. | Phases 1–5. | Test mocks diverge from deployed AWS contract. | All unit/E2E tests pass; no production mock path; no user key required; role behavior matches approved policy. |
| `scripts/**`, `backend/template.yaml`, `dist-aws/**` (generated only) | Extend static bundle scanner for Gemini key names/key patterns, Gemini endpoint strings, old standalone service URLs/headers, and demo fallback module in AWS output. Run build/SAM validation and AWS staging smoke test. | Phases 2–5; staging approval. | False-positive scanner or staging misconfiguration. | `npm run build`, `npm run build:aws`, `npm test`, `npm run test:e2e`, `sam validate --lint`, static scans and staging tests pass. No live production deployment without separate approval. |

## Audit Conclusion

The repository already has the essential centralized Gemini backend foundation and no BYOK requirement. The shared key is supplied by the operator through a protected SAM parameter and is not present in the browser bundle. The 12-per-60-second quota is atomic and shared across Lambda instances; Cognito authentication, route throttling, input bounds, and AWS fail-closed behavior are implemented.

The remaining work is not a provider rewrite from scratch. It is a controlled product/API migration to PlavSky AI, plus production-grade secret transport/lifecycle, timeout/body-size hardening, cost budgets, observability, Admin controls, and strict separation between demo hints and production AI responses. Start with **Phase 1 (branding and compatibility-safe cleanup)** only after reviewing this report; follow with Phase 2 before any production rollout.

## Phase 2 implementation record — 2026-12-28

**Status: implemented locally; verification recorded in the Phase 2 handoff.** Existing user working-tree changes and deletions were preserved.

- Added `/api/v1/ai/chat` as the canonical backend path while retaining `/api/v1/mejin/chat`. Both paths dispatch through the same `handleMejinRoute` implementation after the same API Gateway Cognito JWT authorization, account provisioning, authoritative account/role checks, input validation, and provider call.
- Added the same API Gateway route throttle (burst 5 / rate 2) for both paths. The DynamoDB atomic quota remains **12 requests per 60 seconds**, and both paths intentionally continue using the existing `MEJIN_QUOTA#<userId>` partition key during the compatibility window; no parallel quota bucket is created.
- Migrated AWS-mode frontend requests to `/api/v1/ai/chat`. Deterministic offline learning hints remain demo-only. In AWS mode, provider/network/timeout/auth failures retain the failed user message, expose an unavailable/retry state, and do not append a mock assistant response. `VITE_APP_DATA_MODE=demo` and the default `npm run build` command remain unchanged.
- Added a **64 KiB UTF-8 request-body limit** before JSON parsing for either AI path in the Lambda handler, with a second serialized-body guard in the domain before quota/provider work. Oversized requests return structured HTTP 413 (`REQUEST_TOO_LARGE`).
- Kept the provider's single 15-second `AbortController` deadline active through both `fetch()` and `response.json()` body consumption. The timeout is cleared only after the response body has been read/parsed or the provider operation fails.
- Moved Gemini API-key transport from the URL query string to Google's `x-goog-api-key` request header. The URL now contains only the model endpoint; the key remains server-side and is not copied into the prompt/body, response, or logs. This uses the documented Google API-key header while preserving the existing `fetch` mock shape (URL + options) used by unit tests.
- Added unit/contract coverage for the canonical route, legacy quota partition preservation, 64 KiB rejection before provider invocation, abort during response-body read, header-based key transport, and AWS frontend no-mock-fallback behavior.
- **Local verification:** `npm test` passed **175 tests across 26 files**; the chained AWS bundle scan passed (**18 JavaScript assets**). `npm run build` passed (**141 modules**, demo default), and `npm run build:aws` passed (**139 modules**). `sam validate --lint --template-file backend/template.yaml`, `find backend/src -name '*.js' -exec node --check {} +`, and `git diff --check` all passed.
- No live AWS deployment or mutation, paid Gemini request, destructive Git operation, commit, or push was performed. Live Gemini header acceptance and deployed API Gateway behavior remain staging checks, not claims made by local mocks.

## Phase 1 implementation record — 2026-12-28

**Status: implemented locally; verification recorded in the Phase 1 handoff.** This entry supplements the read-only audit above and does not rewrite its historical findings.

- Renamed the frontend modules and public exports to `PlavSkyAIContext` / `PlavSkyAIProvider` / `usePlavSkyAI`, `PlavSkyAIChat` / `PlavSkyAIWidget`, and `PlavSkyAIPage`. Renamed the frontend role policy, offline learning-hint module, and primary AI stylesheet to neutral PlavSky AI names.
- Updated active frontend navigation, labels, accessibility names, responsive/dark-mode selectors, code-help integration, and English/Vietnamese copy to PlavSky AI.
- Added `/ai` as the canonical browser route and retained `/mejin` as a redirect to `/ai`.
- Migrated session conversation pointers to `plavsky-ai:conversation:*`. The frontend dual-reads the legacy `mejin:conversation:*` key, writes the new namespace, removes the legacy key on save/clear, and clears both namespaces on account switch.
- Kept the existing backend Gemini implementation and DynamoDB quota implementation unchanged. The backend module `backend/src/domains/mejin.js`, handler symbol, `/api/v1/mejin/chat` route, quota key namespace, and quota tests remain legacy internal/backend contracts for a later compatibility-safe phase. The demo adapter path `/api/mejin/chat` also remains unchanged; Vite does not proxy it to a standalone provider service.
- Updated active frontend unit/E2E tests and added a browser-route redirect assertion. Historical specification artifacts and backend contract tests retain Mejin identifiers where they document or exercise the still-active compatibility contract.

**Deferred backend rename plan:** in a later phase, add `/api/v1/ai/chat` as a second API Gateway route to the same authenticated handler; update backend dispatch to accept both paths; migrate frontend AWS requests; preserve the existing DynamoDB quota partition key and fail-closed 503 behavior; then rename the backend domain/handler/quota symbols only after all contract tests and deployed-client compatibility requirements are covered. Do not remove `/api/v1/mejin/chat` until usage has been measured and a deprecation window has elapsed. No quota threshold or HTTP status behavior is changed in Phase 1.

## Phase 4 implementation record — 2026-12-28

**Status: implemented locally; verification recorded in the Phase 4 handoff.** Existing working-tree edits and deletions were preserved.

- Added `backend/src/domains/aiGovernance.js` with configurable per-user and global daily/monthly request and token caps. Each AI request reserves one request plus a conservative token allowance (estimated input tokens plus the existing 1,200-token maximum output allowance) across four distinct DynamoDB buckets in one `TransactWriteItems` operation. The transaction conditions enforce all four limits atomically, so concurrent Lambda executions cannot partially consume only a subset of the user/global/day/month budgets. Counter records use the existing `PlavSkyRecords` table and `expiresAt` TTL contract; no table, GSI, or new IAM permission is required.
- Default caps are 100 requests / 100,000 tokens per user per day, 2,000 requests / 2,000,000 tokens per user per month, 10,000 requests / 10,000,000 tokens globally per day, and 200,000 requests / 200,000,000 tokens globally per month. Admin can adjust the eight integer caps through the existing Admin AI configuration API. Values are range-checked and unknown nested budget fields are rejected. The original atomic 12 requests / 60 seconds per-user burst counter and its `MEJIN_QUOTA#<userId>` partition are unchanged and run before budget reservation.
- Budget reservation failures return structured HTTP 429 `MEJIN_BUDGET_EXCEEDED`; quota-store/governance infrastructure failures return fail-closed HTTP 503. Budget counters reserve the bounded output allowance conservatively before provider invocation; they are governance reservations/estimates, not exact provider-billed token reconciliation. A rejected request does not invoke Gemini.
- Added append-only, payload-free AI operational audit events for config updates, burst rejections, and budget rejections. The event builder accepts only enumerated actions/reasons and bounded actor identifiers; it never accepts prompts, provider payloads, API keys, arbitrary metadata, or error bodies. Audit write failures log only the error name. Existing `SYSTEM#AI / CONFIG` remains the authoritative non-secret configuration record.
- Added Admin-only `GET /api/v1/admin/ai-usage` with consistent-read global daily/monthly totals and the current Admin's own usage; it does not scan user partitions or expose a user directory. The UI at `/admin/ai` now displays usage, estimated USD cost (using the configurable blended `AI_ESTIMATED_USD_PER_MILLION_TOKENS`, default 0.5), the fixed burst guard, and editable daily/monthly caps. The display labels the cost and token allowance as estimates. English/Vietnamese text uses the existing studio semantic theme tokens for Light/Dark. Demo mode performs no usage/config API request for persistence and keeps the preview local.
- Added sanitized log marker metric filters and AI budget/rate-limit CloudWatch alarms in `backend/template.yaml`. `EnableAIGovernanceAlarms` defaults to `false`; alarm actions remain disabled unless explicitly enabled. Metrics contain only aggregate rejection counts and no user identifiers, prompts, tokens, or secrets. Existing Lambda log retention and records-table TTL remain unchanged.
- Added unit/contract coverage for the four-bucket atomic transaction, budget conflicts, configurable cap validation, audit payload redaction, bounded usage reads, Admin-only usage access, config auditing, and rejection-before-provider behavior. Existing burst-limit coverage continues to assert 12 requests per 60 seconds.
- No live AWS deployment/cloud mutation, paid Gemini request, destructive Git command, commit, or push was performed. Local DynamoDB transaction semantics, CloudWatch metric delivery, and alarm behavior remain staging acceptance checks.

## Phase 5 implementation and production-readiness record — 2026-12-28

**Status: local Phase 5 verification complete; production acceptance remains STAGING BLOCKED.** This addendum supersedes the forward-looking Phase 5 checklist above where implementation has been completed. Earlier audit findings and Phase 1–4 chronology are intentionally retained as historical snapshots.

### Operational dashboard, audit hygiene, and runbook

- Verified `recordAIOperationalAudit` writes only enumerated actions (`CONFIG_UPDATED`, `BUDGET_REJECTED`, `RATE_LIMIT_REJECTED`), allowlisted reasons (`BUDGET_LIMIT`, `BURST_LIMIT`), bounded actor IDs, and allowlisted changed fields (`enabled`, `model`, `budgets`). It does not accept prompts, provider bodies, keys, arbitrary metadata, or raw error details. Operational audit rows use `AI_AUDIT#YYYY-MM` partitions and expire after **400 days** through the existing `expiresAt` TTL attribute.
- Verified the AI Lambda log group retains logs for **30 days**. The exact emitted markers `PLAVSKY_AI_BUDGET_REJECTED` and `PLAVSKY_AI_RATE_LIMIT_REJECTED` match the SAM metric-filter patterns and map to `PlavSky/AI` metrics `BudgetRejected` and `RateLimitRejected`. Alarm thresholds are 20 budget rejections/hour and 30 burst rejections/5 minutes.
- Clarified an important operational limitation: CloudWatch alarms are provisioned, but `EnableAIGovernanceAlarms=false` by default and the template declares no SNS topic or `AlarmActions`. Alarm state is inspectable in CloudWatch; notifications are not configured. The HTTP API also has no access-log destination/format in this template. Do not enable generic request-body/header logging; any future access log must explicitly omit Authorization/cookies, bodies/prompts, and secrets.
- The `/admin/ai` application panel is the current operator view for provider readiness, allowlisted model, service enablement, configured caps, global daily/monthly requests/tokens, estimated cost, and current-Admin usage. It is not an AWS CloudWatch dashboard and it does not expose a per-user usage directory. Cost is a configured blended estimate, not invoice reconciliation.
- Updated `backend/README.md` and `AI_TUTOR_BACKEND_CONTRACT.md` to describe the canonical `/api/v1/ai/chat` route, compatibility alias, centralized no-BYOK provider, `x-goog-api-key` transport, budgets, retention, metric/alarm contracts, and staging gates. The older approval/spec/plan/checklist/convergence/task records now explicitly state that their original architecture and gate statuses are historical; none were erased. The original audit inventory remains intact as a dated snapshot, while its implementation addenda provide current status.
- Removed the literal provider environment-variable name from Admin UI copy after the final frontend scan found it in the generated Admin chunk. The Admin page now refers generically to protected server-side provider credentials. A repeat scan found no Gemini credential names/key-like literals/provider URLs/key-header names in `src/`, `dist/`, or `dist-aws/`.

### Governance E2E and four-role regression

- Added Admin AI browser coverage for all four locale/theme combinations: EN/Dark, EN/Light, VI/Dark, and VI/Light. It asserts the demo-preview warning, all eight budget inputs remain non-editable in demo mode, save remains a local preview, no Admin config/usage request is sent, and no provider environment-variable name appears in the UI.
- Added Admin AI UI component coverage for editable AWS-mode budget caps, successful save payload shape, and safe UI handling of mocked HTTP 429 save rejection and HTTP 503 configuration-load failure. Backend unit tests verify the 429 budget rejection occurs before provider invocation and a governance-storage failure returns fail-closed 503 without calling Gemini. Audit tests assert 400-day expiry and redaction of unapproved fields.
- Full focused `tests/e2e/plavsky-ai.spec.js`: **16 passed / 0 failed** in the final serial run. An earlier four-worker attempt had one transient keyboard-quiz selection failure; the affected case passed on isolated retry and the complete serial suite then passed 16/16.
- Re-ran the Student, Teacher, Parent, and Admin route matrices across desktop/mobile, Light/Dark, and VI/EN. **All four matrices passed with 0 findings.** This pass caught and fixed two pre-existing audit issues: Gemini model IDs were incorrectly classified as untranslated keys, and a disabled secondary button on the Teacher analytics page failed light-theme contrast. The Admin route matrix now includes `/admin/ai`.
- HTTP 429/503 browser handling against a deployed AWS API was not exercised: all Playwright execution remained in demo mode by design. The 429/503 behavior is covered by backend/domain and Admin component tests with mocked API responses; real Cognito/API Gateway/DynamoDB behavior remains staging-only.

### Final local verification (2026-12-28)

| Command / check | Result |
|---|---|
| `npm test` | **PASS — 201 tests across 30 files**; chained AWS answer-key verifier passed, scanning **19 JavaScript assets** in `dist-aws/`. |
| `npm run build` | **PASS — 142 modules transformed**; remains the default Demo build. |
| `npm run build:aws` | **PASS — 140 modules transformed**. |
| Focused PlavSky AI Playwright suite | **PASS — 16/16**. |
| Four-role route matrices | **PASS — Student, Teacher, Parent, Admin; 0 findings per role**. |
| `sam validate --lint --template-file backend/template.yaml` | **PASS — valid SAM template**. |
| `find backend/src -name '*.js' -exec node --check {} +` | **PASS — all backend JavaScript syntax checks**. |
| `git diff --check` | **PASS**. |
| Frontend credential/provider scan | **PASS — no key name, key-like literal, provider URL, or provider-key header in frontend source or either build output**. |
| Retired service configuration scan | **PASS — no old standalone-service key/secret/URL/header in active source/config**. |

### STAGING BLOCKED — acceptance items still open

1. **Protected secret lifecycle:** verify the actual staging deployment injects the centrally managed credential without printing it; define Secrets Manager/SSM retrieval or an approved protected-parameter rotation/rollback workflow. SAM `NoEcho` plus Lambda environment injection is not proof of rotation or operational secret lifecycle.
2. **Real identity and API integration:** verify Cognito JWT issuer/audience, authoritative account/role lookup, Admin-only config/usage routes, both chat aliases, API Gateway rate/burst settings, CORS, and hosted-UI callback behavior in isolated staging.
3. **DynamoDB governance:** verify deployed table IAM, atomic four-counter transactions under concurrent Lambda invocations, `expiresAt` TTL activation, 12-per-60-second burst behavior, 429 budget responses, and 503 fail-closed behavior under injected store/config failures. Confirm operational audit retention/redaction in the deployed table.
4. **Gemini provider acceptance:** with separate explicit approval for any potentially billable request, verify the `x-goog-api-key` header, allowlisted model, provider timeout/body-read behavior, provider error mapping, and output contract. No live/paid Gemini call was made in this phase.
5. **CloudWatch operations:** verify marker filters increment the expected metrics and alarms enter expected states. Attach and test an approved SNS/notification action before enabling alarm actions. Decide whether a CloudWatch dashboard and safe API Gateway access logs are required; neither is provisioned here. Preserve the 30-day Lambda log and 400-day audit retention policy.
6. **Frontend hosting and existing platform migrations:** verify AWS frontend upload/CloudFront OAC, Cognito callbacks, exact-origin CORS, asset caching, Admin UI behavior against staging APIs, Admin GSI backfill/index activation, and the separately gated notification outbox worker/DLQ/retry flow.
7. **AI safety and cost reconciliation:** define/approve output moderation and abuse-policy acceptance, and reconcile estimated token/cost counters against provider billing/usage data before using the dashboard as a financial control. The current cost panel is explicitly an estimate, not billing truth.

No AWS deployment/resource mutation, live/paid Gemini request, destructive Git operation, commit, or push was performed. `VITE_APP_DATA_MODE=demo`, the default `npm run build` script, `/api/v1/ai/chat`, `/api/v1/mejin/chat`, `SYSTEM#AI / CONFIG`, model allowlist, atomic budgets, 429/503 semantics, and 12-per-60-second burst quota remain preserved.

## Phase 3 implementation record — 2026-12-28

**Status: implemented locally; no AWS deployment or live Gemini request performed.**

- Added Admin-only `GET /api/v1/admin/ai-config` and `PUT /api/v1/admin/ai-config`. The API Gateway's existing Cognito JWT default authorizer remains in force; the Lambda handler loads the authoritative account, and the domain independently requires the `Admin` role.
- Added non-secret configuration persistence in `PlavSkyRecords` at `PK=SYSTEM#AI`, `SK=CONFIG`. Only `enabled`, the allowlisted `model`, `updatedAt`, and `updatedBy` are written. If the item does not exist, the service uses safe defaults (`enabled=true` and the allowlisted `GEMINI_MODEL` environment value, otherwise `gemini-2.5-flash`). The existing Lambda records-table IAM policy already grants the required `GetItem` / `PutItem` actions; no table/index migration is needed.
- The server allowlist is `gemini-2.5-flash` and `gemini-2.5-flash-lite`. Both API writes and runtime config reads validate model IDs against this list; unknown Admin fields and non-boolean enable values are rejected. The frontend receives only `configured` (boolean), `enabled`, `model`, `allowlist`, and a non-secret config source/timestamp. It never receives the credential value or a secret reference.
- The Gemini chat handler reads the effective config before provider invocation. Admin disablement returns a safe HTTP 503 for both `/api/v1/ai/chat` and `/api/v1/mejin/chat`; a DynamoDB config-read failure also fails closed with 503. Existing Cognito authorization, `MEJIN_QUOTA#<userId>` atomic 12-per-60-second quota, and legacy route compatibility remain unchanged.
- Added `/admin/ai` Admin workspace controls for service enablement, readiness inspection, and allowlisted model selection. UI copy is English/Vietnamese and uses existing theme tokens for Light/Dark support. Demo mode is explicitly a non-persistent local preview and does not call the Admin API or Gemini.
- Added tests for Admin role enforcement through the authoritative API handler, direct role denial, allowlist and payload validation, DynamoDB persistence/default fallback, secret redaction, and disabled-service 503 behavior. Contract coverage verifies the authenticated API route and that the Admin UI contains no key field.
- **Verification:** `npm test` passed **186 tests across 27 files**; the chained AWS bundle scan passed (**19 JavaScript assets**). `npm run build` passed (**142 modules**, default demo mode), and `npm run build:aws` passed (**140 modules**). `sam validate --lint --template-file backend/template.yaml`, `find backend/src -name '*.js' -exec node --check {} +`, and `git diff --check` all passed. The existing `PlavSkyRecords` table and Lambda IAM policy are reused; no SAM resource expansion or migration is required.

## Pre-deployment remediation record — 2026-12-29

**Status: scoped Critical/High remediation implemented and locally verified. AWS staging remains a separate, explicitly approved step; no deployment was performed.**

- Reconciled local `main` with `origin/main` by fetching and fast-forwarding from `3706e79` to `13cdabe`. The six-file demo-mode fix remains in history. The untracked root `README.md` was neither staged nor modified.
- Corrected the `VITE_API_BASE_URL` contract: it is the API Gateway root URL, without `/api/v1`; `src/services/apiClient.js` appends route paths. Updated deployment guidance and the rollback checklist (restore the previous S3 `index.html` and matching hashed assets/cache metadata, invalidate CloudFront root/index, roll back the SAM stack to the last known-good template/parameters while preserving retained data, and rotate potentially exposed secrets through the protected secret channel).
- Added an AWS build-time gate in `scripts/build-aws.mjs` for `VITE_API_BASE_URL`, `VITE_COGNITO_USER_POOL_ID`, `VITE_COGNITO_CLIENT_ID`, and `VITE_COGNITO_DOMAIN`. The API URL must not end in `/api/v1`. `ALLOW_MISSING_AWS_ENV=1` is an explicit offline-only bypass; the `test:aws-bundle` script sets it for the static bundle contract test. A normal AWS build rejects missing configuration before invoking Vite. The ordinary `npm run build` remains the demo build.
- Increased the shared Lambda timeout to **30 seconds** while retaining the Gemini provider abort deadline at **15 seconds**. Added a unit contract for the timeout relationship.
- Added `.gitignore` exclusions for `*.pem`, `*.key`, `credentials.json`, and `.aws/`; documented optional `AI_ESTIMATED_USD_PER_MILLION_TOKENS` in `.env.example`; and updated demo-mode browser assertions to ensure neither `/api/mejin/chat` nor `/api/v1/ai/chat` is called.
- **Verification on this HEAD:** `npm test` passed **203 tests across 30 files** and the AWS bundle scanner passed (**19 JavaScript assets**). `npm run build` passed (**142 modules**, demo mode). `ALLOW_MISSING_AWS_ENV=1 npm run build:aws` passed (**140 modules**). `npm run build:aws` with the four required variables explicitly empty failed cleanly before Vite with all four missing variable names and exit code 1. `sam validate --lint --template-file backend/template.yaml` passed; `find backend/src -name '*.js' -exec node --check {} +` passed; `npx playwright test tests/e2e/plavsky-ai.spec.js --workers=1` passed **15/15**; and `git diff --check` passed.
- No live AWS deployment/resource mutation or live/paid Gemini request was made. `/api/v1/ai/chat`, `/api/v1/mejin/chat`, `SYSTEM#AI / CONFIG`, atomic budget reservations and HTTP 429 behavior, fail-closed HTTP 503 behavior, and the 12 requests / 60 seconds burst guard were preserved. Remediation changes remain uncommitted and unpushed; staging acceptance remains pending.
