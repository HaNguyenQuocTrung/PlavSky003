# PlavSky Serverless Backend Foundation

Node.js 20+ ESM modules designed for AWS Lambda and the repository's Vitest runner. The backend deliberately has no HTTP framework dependency; API Gateway HTTP API events are handled directly.

## Current scope

- `template.yaml`: Cognito email sign-in and Google federation, a JWT-authorized API Gateway HTTP API, one Lambda entry point, and two on-demand DynamoDB tables with point-in-time recovery and access-pattern GSIs.
- `src/lib/auth.js`: extracts API Gateway-validated Cognito JWT claims, loads the canonical `ACCOUNT#<sub>` / `PROFILE` item with a strongly consistent read, and enforces server-side role, ownership, and Student relationship checks. Client metadata is never an authority for role assignment.
- `src/lib/dynamo.js`: AWS SDK v3 DocumentClient factory, single-table repository helpers, transactions, conditional writes, and cursor pagination.
- `src/lib/validation.js`: role, Student ID, ISO date/deadline and pagination validation; bounded JSON payload sanitization; Student answer-key redaction.
- `src/lib/response.js`: stable `{ data, meta }` and `{ error: { code, message } }` HTTP response contracts.
- `src/handler.js`: minimal health endpoint and authenticated placeholder until domain handlers are implemented.

## Local development and tests

Install dependencies from this directory with `npm install`. Run the shared test suite from the repository root with `npm test`; `vitest.config.js` includes `tests/unit/**/*.test.js`, including `tests/unit/backend-core.test.js`.

The frontend remains in demo mode by default. Do not change `VITE_APP_DATA_MODE=demo` until the Cognito/API adapter, domain endpoints, migration strategy, and production acceptance tests are complete.

## SAM deployment prerequisites

1. Install and configure AWS SAM CLI and AWS credentials for the intended account and `ap-southeast-1` region.
2. Create a Google OAuth Web application and configure its Cognito hosted-UI callback/authorized domains. Supply `GoogleClientId` and `GoogleClientSecret` as deployment parameters; do not commit them.
3. Supply a globally unique `CognitoDomainPrefix`, `FrontendBaseUrl`, and matching `AllowedOrigin` for the deployed frontend.
4. Run `sam validate --lint --template-file backend/template.yaml`, then `sam build --template-file backend/template.yaml` and review the change set before any deployment.
5. Configure the frontend `VITE_API_BASE_URL` as the API base URL plus `/api/v1`, and copy the deployed User Pool ID/client ID and region into the Vite Cognito variables.

The SAM stack creates named DynamoDB tables with `DeletionPolicy: Retain` and `UpdateReplacePolicy: Retain`. Review existing AWS resources and naming conflicts before deployment. No AWS resources are created by local tests or `npm run build`.

## Deliberate production boundary

This is infrastructure and shared-core scaffolding, not a completed production backend. Business routes, account provisioning/role assignment, verified email/student-ID uniqueness transactions, domain-specific item schemas, Mejin secret retrieval, audit events, rate limiting, alarms, and frontend HTTP repositories remain follow-up work. The generic API handler returns `501 NOT_IMPLEMENTED` for domain routes until those handlers are implemented; it does not silently fall back to demo data or claim persistence is available.
