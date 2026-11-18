# Mejin Proxy Contract

## Browser contract

- Browser code calls same-origin `POST /api/mejin/chat`.
- Browser requests never include `x-mejin-secret`, `MEJIN_API_SECRET`, or any `VITE_MEJIN_*` credential/configuration value.
- The JSON body contains `ownerId`, `mode`, `message`, `conversationId`, and `lessonContext` as specified in `PLAN.md`.

## Development proxy

`vite.config.js` proxies `/api/mejin` to `process.env.MEJIN_API_URL || 'http://localhost:4000'`, preserves the `/api/mejin/*` request path, and injects `x-mejin-secret` from `process.env.MEJIN_API_SECRET` on the server. The secret must never be prefixed with `VITE_`.

## Production backend requirement

The production deployment must expose same-origin `/api/mejin/*` routes and implement the equivalent proxy behavior:

1. Validate the authenticated PlavSky session using a server-trusted session mechanism.
2. Resolve the stable account ID and role from the verified session, not request body, local storage, or client role state.
3. Enforce the approved role policy. Students may use standalone and supported lesson chat; Teachers and Parents may use their own standalone chat; Admin is denied.
4. Validate message bounds, conversation ownership, and allowlisted lesson context. Overwrite or validate `ownerId` using the session identity.
5. Forward to the configured Mejin service URL and inject `x-mejin-secret` from the production server's secret manager/environment.
6. Return the Mejin service status and validated response without exposing upstream credentials, internal network details, or secret values.
7. Apply request timeouts, body-size limits, rate limits, same-origin/CSRF protections appropriate to the deployment, and safe error handling.

The current PlavSky demo login is browser-local and is not a production authentication mechanism. A Vite development proxy protects the shared service credential from the browser, but does not turn demo role state into trusted identity. Production Mejin access must remain disabled until the verified session and stable account ID exist.

## Environment

```dotenv
MEJIN_API_URL=http://localhost:4000
MEJIN_API_SECRET=
```

These are server-only variables. Do not expose either through `import.meta.env` or a `VITE_` prefix.
