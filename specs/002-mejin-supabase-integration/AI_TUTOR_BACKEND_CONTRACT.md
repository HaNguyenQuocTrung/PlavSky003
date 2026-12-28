# AI Tutor Backend Contract (Supersedes the Original Proxy Proposal)

## Current architecture

- `/api/v1/ai/chat` is the canonical route. `/api/v1/mejin/chat` remains a compatibility alias to the same handler; `/ai` is the canonical UI route and `/mejin` redirects to it.
- AWS API Gateway authenticates the Cognito JWT; the Lambda handler derives the canonical account and role before calling the tutor domain.
- `backend/src/domains/mejin.js` calls Google's Gemini `generateContent` API directly using server-only `GEMINI_API_KEY` and optional `GEMINI_MODEL` (default `gemini-2.5-flash`). There is no standalone Mejin-AI server, upstream service URL, or shared proxy secret.
- The browser never receives the Gemini key. Do not define it with a `VITE_` prefix or include it in frontend build artifacts.
- The operator supplies one centrally managed Gemini key; end users do not configure keys or use BYOK. The key is sent in the `x-goog-api-key` header, never a URL query string.
- AWS/production mode returns HTTP 503 when the key is missing, the service is disabled, or config/governance storage is unavailable. Exhausted daily/monthly budgets return HTTP 429. Local demo hints are separate from the provider and never make a live Gemini call.

## Security and request limits

- Only authenticated Student, Teacher, and Parent roles are permitted under the existing placement policy; Admin is denied.
- Lesson/exercise context is allowlisted. Unknown fields, answer keys, and grading rubrics are rejected rather than forwarded.
- History is limited to 20 messages, each message and context field has a strict size cap, and aggregate input is limited to 18,000 characters / approximately 5,000 tokens.
- API Gateway applies default HTTP API throttling plus the stricter tutor route throttle. DynamoDB enforces an atomic per-user quota of 12 requests per 60 seconds.
- A single DynamoDB transaction reserves user/global daily/monthly request and estimated-token budgets. Defaults are documented in `backend/README.md`; Admin controls are in `/admin/ai` and `SYSTEM#AI / CONFIG`.
- Payload-free operational audit events use allowlisted action/reason/changed-field values and 400-day TTL. Lambda log groups retain 30 days. CloudWatch rejection metrics/alarms are provisioned, but alert notification actions are not configured by this template and remain a staging task.
- Provider timeout, non-success responses, and malformed/empty responses fail with a safe 503 response. Provider credentials and upstream details are never returned to clients.

## Environment

```dotenv
GEMINI_API_KEY=
GEMINI_MODEL=gemini-2.5-flash
```

SAM parameters are `GeminiApiKey` (NoEcho) and `GeminiModel`. Configure the key only in a protected server-side environment/deployment parameter mechanism. See `backend/README.md` and `docs/audits/PLAVSKY_DEFAULT_AI_AUDIT.md` for the current runbook and staging acceptance boundary.
