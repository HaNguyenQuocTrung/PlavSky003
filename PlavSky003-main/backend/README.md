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
- `src/notificationOutboxWorker.js`: bounded SQS-triggered notification outbox processor; it delegates idempotent fan-out/retry state to `domains/notificationRecords.js` and emits structured batch summaries.

## Local development and tests

Install dependencies from this directory with `npm install`. Run the shared test suite from the repository root with `npm test`; `vitest.config.js` includes `tests/unit/**/*.test.js`, including `tests/unit/backend-core.test.js`, `tests/unit/backend-phase2a.test.js`, and `tests/unit/backend-phase2b.test.js`.

The frontend remains in demo mode by default. Do not change `VITE_APP_DATA_MODE=demo` until the Cognito/API adapter, domain endpoints, migration strategy, and production acceptance tests are complete.

## SAM deployment prerequisites

1. Install and configure AWS SAM CLI and AWS credentials for the intended account and `ap-southeast-2` region. The repository-root `samconfig.toml` stores the stack name, region, managed S3 artifact upload, and change-set confirmation defaults; run `sam deploy` (not `sam deploy --guided`) to reuse them.
2. Create a Google OAuth Web application and configure its Cognito hosted-UI callback/authorized domains. Supply `GoogleClientId` and `GoogleClientSecret` as deployment parameters; do not commit them.
3. Use the globally unique `CognitoDomainPrefix` value `plavsky003-2026-unique` (change it if Cognito reports that another account already owns it). The template creates a private S3 bucket and a CloudFront distribution with the default `*.cloudfront.net` hostname without requiring a domain or certificate. For the first stack creation, leave `FrontendBaseUrl` and `AllowedOrigin` empty; Cognito callback/logout URLs use the newly created CloudFront hostname automatically. After creation, read `FrontendDistributionDomain`, then update the same stack with `FrontendBaseUrl=https://<FrontendDistributionDomain>`. `AllowedOrigin` is optional and defaults operationally to `FrontendBaseUrl`; set it only when API CORS must use a different exact HTTPS origin. Both values must be origins only (no path or trailing slash). Cognito callback/logout URLs become `${FrontendBaseUrl}/login`, matching `cognitoAuth.js`'s hosted-UI authorization and token-exchange redirect URI.
4. For a custom hostname, supply both `FrontendDomainName` and `FrontendCertificateArn`; the certificate must be in `us-east-1`. Configure DNS to the CloudFront distribution after stack creation. Leave both parameters empty for the default CloudFront hostname.
5. Run `sam validate --lint --template-file backend/template.yaml`, then `sam build --template-file backend/template.yaml` and review the change set before any deployment. This task does not deploy or mutate AWS resources.
6. Configure the frontend `VITE_APP_DATA_MODE=aws`, `VITE_API_BASE_URL` as the API base URL plus `/api/v1`, and copy the deployed User Pool ID/client ID and region into the Vite Cognito variables. `npm run build` remains demo mode; `npm run build:aws` emits the separately scanned `dist-aws/` production bundle.

## Notification outbox worker and Admin GSI backfill

The SAM template provisions an encrypted SQS work queue (one-day retention, 180-second visibility timeout), a 14-day DLQ, a DLQ depth alarm, and an SQS-triggered `NotificationOutboxWorkerFunction`. An EventBridge `rate(1 minute)` rule enqueues a poll request; it is **disabled by default** through `EnableNotificationOutboxSchedule=false`. Enable it only in an isolated staging stack after validating notification delivery and the destination table. Each SQS invocation processes one trigger record and at most 10 pending outbox events; each event's classroom roster page is capped at 100 recipients and recipient writes use bounded concurrency. SQS retries failed invocations and moves poison messages to the DLQ after five receives. Inspect the worker's structured `notification_outbox_batch_complete` / `notification_outbox_batch_failed` logs and the DLQ alarm before any manual redrive. The worker's IAM grants only `Query` on the records table and classroom-members GSI plus `PutItem`/`UpdateItem` on the records table.

Legacy records need sparse Admin GSI keys before Admin indexed reads can see them. First run a read-only inventory (no writes):

```bash
node scripts/backfill-admin-gsis.mjs --dry-run --page-size 100 --max-pages 1000
```

Review the printed counts and ensure the AWS profile/region and `RECORDS_TABLE` identify the intended isolated staging table. Then explicitly apply conditional updates:

```bash
RECORDS_TABLE=PlavSkyRecords node scripts/backfill-admin-gsis.mjs --apply --page-size 100 --max-pages 1000
```

The script scans bounded pages for `CLASSROOM`, `ASSIGNMENT`, and `PARENT_CONNECTION`, adds only absent GSI key attributes, and uses `attribute_not_exists` conditions so concurrent/repeated runs do not overwrite existing keys. `--apply` is the only write mode; default behavior is `--dry-run`. The page ceiling stops safely with an error rather than silently declaring a partial backfill complete. Rerun after review to continue scanning from the beginning; already-populated records are skipped. After applying in staging, wait for all three GSIs to become `ACTIVE` and compare indexed results/counts with the source entity records. No script or local test automatically deploys or contacts a cloud resource unless the operator explicitly runs the script with configured AWS credentials; dry-run performs scans only.

## Staging frontend hosting (S3 + CloudFront)

`PlavSkyFrontendBucket` is private (all four S3 Block Public Access settings enabled, bucket-owner-enforced ownership, SSE-S3, versioning enabled) and retained on stack deletion/replacement. CloudFront uses SigV4 Origin Access Control (OAC); the bucket policy grants `s3:GetObject` only to that distribution. The distribution redirects HTTP to HTTPS, serves `index.html` as its root, uses the managed CachingDisabled policy for default/index responses and CachingOptimized for `/assets/*`, and maps S3 403/404 responses to `/index.html` with status 200 for client-side routes. Keep Vite's hashed assets under `assets/` so long-lived immutable caching is safe. Because the error mapping is distribution-wide, a genuinely missing asset can also receive the SPA document; verify asset URLs in the smoke test and redeploy the matching build if one is missing.

### Two-pass staging bootstrap

1. Build and validate locally. `npm run build` must remain the normal demo build; use `npm run build:aws` for `dist-aws/`. Deploy the SAM stack to the isolated staging account/region only after reviewing its change set. During initial creation leave `FrontendBaseUrl` and `AllowedOrigin` blank. Keep OAuth/provider secrets in a protected deployment parameter mechanism; do not put them in source control or shell history.
2. Read stack outputs `FrontendBucketName`, `FrontendDistributionId`, and `FrontendDistributionDomain`. Set `FrontendBaseUrl` to `https://<FrontendDistributionDomain>` and leave `AllowedOrigin` blank (it falls back to `FrontendBaseUrl`), then update the same stack with the same existing parameter values. If a custom domain is configured, use `https://<FrontendDomainName>` for both origins instead. This second update registers the exact Cognito callback/logout origin and API CORS origin.
3. Upload the AWS-only bundle. The first sync keeps non-hashed files short-lived and excludes `/assets` from deletion; the explicit asset copy refreshes cache metadata while retaining old hashed files for already-open clients. `index.html` is explicitly non-cacheable:

   ```bash
   npm run build:aws
   BUCKET='<FrontendBucketName>'
   DISTRIBUTION_ID='<FrontendDistributionId>'
   aws s3 sync dist-aws/ "s3://${BUCKET}/" --delete \
     --exclude 'assets/*' \
     --cache-control 'public,max-age=300,s-maxage=300'
   aws s3 cp dist-aws/assets/ "s3://${BUCKET}/assets/" --recursive \
     --cache-control 'public,max-age=31536000,immutable'
   aws s3 cp dist-aws/index.html "s3://${BUCKET}/index.html" \
     --cache-control 'no-cache,no-store,must-revalidate'
   aws cloudfront create-invalidation --distribution-id "${DISTRIBUTION_ID}" \
     --paths '/' '/index.html'
   ```

   Hashed assets are immutable and do not need invalidation. The sync deliberately does not delete old `/assets/*` objects, avoiding breakage for tabs still using an earlier HTML document; add a separately reviewed retention policy only after confirming the desired rollback window.
4. Confirm the stack outputs and frontend build correspond to the same staging stack. Do not point the demo build or a production domain at this staging distribution.

### Staging smoke-test checklist

- **Static hosting / SPA:** `curl -I https://<origin>/` and direct-load/refresh `/login` plus representative nested routes. Confirm HTTPS redirect, successful HTML response, correct MIME types, compressed JS/CSS, and that hashed `/assets/*` responses carry `max-age=31536000, immutable` while `/index.html` is not cached. Confirm an unknown extensionless route resolves to the SPA; check every referenced asset exists because the configured 403/404 fallback can otherwise mask a missing object.
- **Cognito OAuth / PKCE:** confirm the deployed app client callback and logout URLs exactly equal `https://<origin>/login`. Sign in through Hosted UI and verify authorization-code flow, `state`, `code_challenge_method=S256`, and verifier-backed `/oauth2/token` exchange; test state mismatch and expired/reused code failures. Test Google only when both Google credentials are configured.
- **Public feedback:** send `POST /api/v1/feedback` without an Authorization header and confirm valid feedback is accepted; invalid/empty payloads are rejected. Verify caller-supplied identity/role is not trusted and feedback read/moderation endpoints remain Admin-JWT protected.
- **JWT routes:** call `/api/v1/users/me` and representative role-protected endpoints with a valid Cognito JWT. Confirm missing, malformed, expired, wrong-issuer/audience tokens are rejected and role/ownership violations return forbidden responses.
- **CORS:** from the exact deployed origin, test OPTIONS preflight for GET/POST/PATCH/DELETE with `Authorization`, `Content-Type`, and `X-Request-Id`. Confirm only the configured `AllowedOrigin` (or fallback `FrontendBaseUrl`) is allowed; repeat from an unrelated origin and confirm the browser cannot read the response.
- **Private origin:** confirm S3 public access is blocked, anonymous S3 object reads fail, CloudFront can read via OAC, and no public bucket policy or public ACL exists. For custom domains, verify DNS and the `us-east-1` ACM certificate.

Google federation is optional: both `GoogleClientId` and `GoogleClientSecret` must be supplied to create the Google identity provider; otherwise the User Pool client advertises Cognito-only sign-in. Keep the secret out of source control and pass it through a protected deployment parameter mechanism. `GeminiApiKey` is a NoEcho parameter exposed to the Lambda backend as `GEMINI_API_KEY`.

API Gateway explicitly exempts only `POST /api/v1/feedback` (public feedback submission) and `GET /api/v1/health` from the default Cognito JWT authorizer. All other routes, including feedback reads/moderation, use the JWT authorizer; backend role and ownership checks remain authoritative.

The SAM stack creates named DynamoDB tables with `DeletionPolicy: Retain` and `UpdateReplacePolicy: Retain`. Review existing AWS resources and naming conflicts before deployment. No AWS resources are created by local tests or `npm run build`.

## Current production boundary

Phase 1, Phase 2A, Phase 2B, Phase 4, and the requested AWS frontend mutation paths are implemented against the two-table DynamoDB design. Curriculum quizzes are graded from trusted Lambda-packaged definitions; question-bank/assignment snapshots are persisted in DynamoDB. Parent activation and connection requests use authoritative Cognito-subject identity and server-side eligibility/relationship checks. Configure `GeminiApiKey` only for a live provider integration; leaving it empty enables the deterministic local/CI mock response. The frontend remains `VITE_APP_DATA_MODE=demo` by default; data migration/reconciliation, API rate limiting, alarms, production security review, and live AWS acceptance testing remain follow-up work. Unimplemented routes return `501 NOT_IMPLEMENTED`; they do not silently fall back to demo data. Local tests and builds do not create AWS resources.
