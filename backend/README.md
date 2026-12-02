# PlavSky Serverless Backend

Node.js 20+ ESM modules designed for AWS Lambda and the repository's Vitest runner. The backend deliberately has no HTTP framework dependency; API Gateway HTTP API events are handled directly.

## Current scope

- `template.yaml`: Cognito email sign-in and Google federation, a JWT-authorized API Gateway HTTP API, one Lambda entry point, and two on-demand DynamoDB tables with point-in-time recovery and access-pattern GSIs.
- `src/lib/auth.js`: extracts API Gateway-validated Cognito JWT claims, loads the canonical `ACCOUNT#<sub>` / `PROFILE` item with a strongly consistent read, and enforces server-side role, ownership, and Student relationship checks. Client metadata is never an authority for role assignment.
- `src/lib/dynamo.js`: AWS SDK v3 DocumentClient factory, single-table repository helpers, transactions, conditional writes, and cursor pagination.
- `src/lib/validation.js`: role, Student ID, ISO date/deadline and pagination validation; bounded JSON payload sanitization; recursive answer-key/explanation redaction.
- `src/lib/response.js`: stable `{ data, meta }` and `{ error: { code, message } }` HTTP response contracts.
- `src/domains/users.js`: first-auth Student profile provisioning with transactional `PPSE######` reservation, safe self-profile updates, and Admin account directory/role/status governance.
- `src/domains/registration.js`: Admin-managed registration codes and atomic usage/redemption/account-role transactions. Raw codes are returned only at creation and are stored as SHA-256 digests.
- `src/domains/classrooms.js`: Teacher/Admin-owned classrooms, unique invite-code reservations, conditional Student enrollments, roster access, member removal, and classroom lifecycle operations.
- `src/domains/learning.js`: curriculum/path/lesson reads, role-aware answer-key/explanation redaction, and transactional idempotent lesson completion/XP/activity writes.
- `src/data/learningData.js`: backend-packaged curriculum snapshot copied from `src/data/learningData.js`; keep these two curriculum files synchronized when lessons change.
- `src/handler.js`: API Gateway route dispatch, first-auth account provisioning, shared error mapping, and `501 NOT_IMPLEMENTED` for Phase 2B routes that are not implemented.

## Local development and tests

Install dependencies from this directory with `npm install`. Run the shared test suite from the repository root with `npm test`; `vitest.config.js` includes `tests/unit/**/*.test.js`, including `tests/unit/backend-core.test.js` and `tests/unit/backend-phase2a.test.js`.

The frontend remains in demo mode by default. Do not change `VITE_APP_DATA_MODE=demo` until the Cognito/API adapter, domain endpoints, migration strategy, and production acceptance tests are complete.

## SAM deployment prerequisites

1. Install and configure AWS SAM CLI and AWS credentials for the intended account and `ap-southeast-1` region.
2. Create a Google OAuth Web application and configure its Cognito hosted-UI callback/authorized domains. Supply `GoogleClientId` and `GoogleClientSecret` as deployment parameters; do not commit them.
3. Supply a globally unique `CognitoDomainPrefix`, `FrontendBaseUrl`, and matching `AllowedOrigin` for the deployed frontend.
4. Run `sam validate --lint --template-file backend/template.yaml`, then `sam build --template-file backend/template.yaml` and review the change set before any deployment.
5. Configure the frontend `VITE_API_BASE_URL` as the API base URL plus `/api/v1`, and copy the deployed User Pool ID/client ID and region into the Vite Cognito variables.

The SAM stack creates named DynamoDB tables with `DeletionPolicy: Retain` and `UpdateReplacePolicy: Retain`. Review existing AWS resources and naming conflicts before deployment. No AWS resources are created by local tests or `npm run build`.

## Current production boundary

Phase 1 and Phase 2A server-side domains are implemented, but this is not yet a complete production backend. Phase 2B domains, Mejin secret retrieval, broader audit events, API rate limiting, alarms, migration/reconciliation, and frontend HTTP repositories remain follow-up work. Unimplemented routes return `501 NOT_IMPLEMENTED`; they do not silently fall back to demo data. The frontend remains `VITE_APP_DATA_MODE=demo` until the Cognito/API adapter, migration strategy, and production acceptance tests are complete. Local tests and builds do not create AWS resources.
