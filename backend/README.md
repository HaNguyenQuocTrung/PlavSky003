# PlavSky Serverless Backend

Node.js 22 ESM modules designed for the AWS Lambda `nodejs22.x` runtime and the repository's Vitest runner. The backend deliberately has no HTTP framework dependency; API Gateway HTTP API events are handled directly.

## Current scope

- `template.yaml`: Cognito email sign-in and Google federation, a JWT-authorized API Gateway HTTP API, one Lambda entry point, and two on-demand DynamoDB tables with point-in-time recovery and access-pattern GSIs.
- `src/lib/auth.js`: extracts API Gateway-validated Cognito JWT claims, loads the canonical `ACCOUNT#<sub>` / `PROFILE` item with a strongly consistent read, and enforces server-side role, ownership, and Student relationship checks. Client metadata is never an authority for role assignment.
- `src/lib/dynamo.js`: AWS SDK v3 DocumentClient factory, single-table repository helpers, transactions, conditional writes, and cursor pagination.
- `src/lib/validation.js`: role, Student ID, ISO date/deadline and pagination validation; bounded JSON payload sanitization; recursive answer-key/explanation redaction.
- `src/lib/response.js`: stable `{ data, meta }` and `{ error: { code, message } }` HTTP response contracts.
- `src/domains/users.js`: first-auth Student profile provisioning with transactional `PPSE######` reservation, safe self-profile updates, eligibility-checked Student-to-Parent activation, and Admin account directory/role/status governance. Parent activation is idempotent and is blocked after classroom enrollment or assignment submission; enrollment/submission writes atomically record account eligibility counters.
- `src/domains/registration.js`: Admin-managed registration codes and atomic usage/redemption/account-role transactions. Raw codes are returned only at creation and are stored as SHA-256 digests.
- `src/domains/classrooms.js`: Teacher/Admin-owned classrooms, unique invite-code reservations, conditional Student enrollments, roster access, member removal, and classroom lifecycle operations.
- `src/domains/learning.js`: curriculum/path/lesson reads, role-aware answer-key/explanation redaction, and transactional idempotent lesson completion/XP/activity writes.
- `src/domains/questions.js`: Teacher/Admin question-bank lifecycle with immutable `QUESTION#<id>/VERSION#<n>` snapshots and ownership checks.
- `src/domains/assignments.js` and `src/domains/submissions.js`: classroom-bound assignment management, immutable question-version snapshots, enrolled-Student answer redaction, conditional one-time submissions, server-side objective grading, immutable manual-grade history, and immutable curriculum-backed quiz attempts.
- `src/domains/parent.js` and `src/domains/goals.js`: Parent connection requests and transactional `STUDENT#<sub>/APPROVED_PARENT` uniqueness marker, approved-parent monitoring, and consistent Student/approved-Parent goal CRUD authorization.
- `src/domains/analytics.js`: Teacher-owned classroom and Admin overview analytics with server-side ownership checks.
- `src/domains/notifications.js` and `src/domains/feedback.js`: user-partitioned notifications, read state, authenticated feedback creation, and Admin-only feedback reads.
- `src/domains/mejin.js`: authenticated role/policy-guarded Mejin proxy; provider keys are server-side only and local/CI uses a mock response when no key is configured.
- `src/domains/audit.js`: immutable Admin audit events for account role/status changes and registration-code creation/revocation.
- `src/data/learningData.js`: backend-packaged curriculum snapshot copied from `src/data/learningData.js`; keep these two curriculum files synchronized when lessons change.
- `src/handler.js`: API Gateway route dispatch, first-auth account provisioning, shared error mapping, and 501 responses only for routes not yet implemented.

## Local development and tests

Install dependencies from this directory with `npm install`. Run the shared test suite from the repository root with `npm test`; `vitest.config.js` includes `tests/unit/**/*.test.js`, including `tests/unit/backend-core.test.js`, `tests/unit/backend-phase2a.test.js`, and `tests/unit/backend-phase2b.test.js`.

The frontend remains in demo mode by default. Do not change `VITE_APP_DATA_MODE=demo` until the Cognito/API adapter, domain endpoints, migration strategy, and production acceptance tests are complete.

## SAM deployment prerequisites

1. Install and configure AWS SAM CLI and AWS credentials for the intended account and `ap-southeast-1` region.
2. Create a Google OAuth Web application and configure its Cognito hosted-UI callback/authorized domains. Supply `GoogleClientId` and `GoogleClientSecret` as deployment parameters; do not commit them.
3. Supply a globally unique `CognitoDomainPrefix` and the deployed frontend's HTTPS origin as `FrontendBaseUrl` (no path or trailing slash). The same origin is used for API CORS; Cognito callback and logout URLs are `${FrontendBaseUrl}/login`, matching `cognitoAuth.js`'s hosted-UI authorization and token-exchange redirect URI. Localhost is deliberately not a production default.
4. Run `sam validate --lint --template-file backend/template.yaml`, then `sam build --template-file backend/template.yaml` and review the change set before any deployment.
5. Configure the frontend `VITE_APP_DATA_MODE=aws`, `VITE_API_BASE_URL` as the API base URL plus `/api/v1`, and copy the deployed User Pool ID/client ID and region into the Vite Cognito variables. `npm run build` remains demo mode; `npm run build:aws` emits the separately scanned `dist-aws/` production bundle.

Google federation is optional: both `GoogleClientId` and `GoogleClientSecret` must be supplied to create the Google identity provider; otherwise the User Pool client advertises Cognito-only sign-in. Keep the secret out of source control and pass it through a protected deployment parameter mechanism. `MejinApiKey` is also a NoEcho parameter and is only consumed by the Lambda backend.

API Gateway explicitly exempts only `POST /api/v1/feedback` (public feedback submission) and `GET /api/v1/health` from the default Cognito JWT authorizer. All other routes, including feedback reads/moderation, use the JWT authorizer; backend role and ownership checks remain authoritative.

The SAM stack creates named DynamoDB tables with `DeletionPolicy: Retain` and `UpdateReplacePolicy: Retain`. Review existing AWS resources and naming conflicts before deployment. No AWS resources are created by local tests or `npm run build`.

## Current production boundary

Phase 1, Phase 2A, Phase 2B, Phase 4, and the requested AWS frontend mutation paths are implemented against the two-table DynamoDB design. Curriculum quizzes are graded from trusted Lambda-packaged definitions; question-bank/assignment snapshots are persisted in DynamoDB. Parent activation and connection requests use authoritative Cognito-subject identity and server-side eligibility/relationship checks. Configure `MejinApiKey` only for a live provider integration; leaving it empty enables the deterministic local/CI mock response. The frontend remains `VITE_APP_DATA_MODE=demo` by default; data migration/reconciliation, API rate limiting, alarms, production security review, and live AWS acceptance testing remain follow-up work. Unimplemented routes return `501 NOT_IMPLEMENTED`; they do not silently fall back to demo data. Local tests and builds do not create AWS resources.
