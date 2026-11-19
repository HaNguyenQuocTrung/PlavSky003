# PlavSky Authentication

PlavSky supports a local demo workflow and Supabase Auth. The app selects live mode only when both `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` are present.

## Local demo mode

Leave the Supabase and CAPTCHA environment values empty. Registration displays a six-digit verification code in the Demo Verification Inbox. Codes expire after ten minutes and can be resent after thirty seconds. Google sign-in opens sample Student, Teacher, and Parent accounts.

Demo passwords are never written to localStorage. The current browser session stores a salted PBKDF2 verifier in sessionStorage; a new browser session requires one-time demo email verification and setting a fresh session password. Remember my email stores only a normalized email address in `plavsky_remembered_email`.

## Supabase Auth

Set these values in the local environment and hosting environment:

```dotenv
VITE_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
VITE_SUPABASE_ANON_KEY=YOUR_SUPABASE_ANON_KEY
```

In Supabase Auth, enable Google as an OAuth provider, configure its client credentials, and add the application `/login` URL to the allowed redirect URLs. Enable email confirmation and configure the email template for a six-digit OTP. The app uses Supabase Auth for password sign-in, registration, OAuth, OTP verification, and session refresh.

## Optional Cloudflare Turnstile

Create a Turnstile widget and set its public site key:

```dotenv
VITE_CAPTCHA_SITE_KEY=YOUR_TURNSTILE_SITE_KEY
```

Deploy `supabase/functions/verify-captcha` and set the function secrets:

```sh
supabase secrets set TURNSTILE_SECRET_KEY=YOUR_TURNSTILE_SECRET_KEY APP_ORIGIN=https://YOUR_APP_DOMAIN
supabase functions deploy verify-captcha
```

The secret key must stay in Supabase Function secrets. The browser sends the Turnstile token to the function, which verifies it with Cloudflare before allowing authentication form submission. If the public site key is set without a configured Supabase verification function, the form fails closed.

## Security boundary

Supabase Auth provides production identity and password handling. The local demo is for evaluation and is not a production identity system: demo account records, profile roles, and learning data remain browser-local. Production authorization must also be enforced by Supabase Row Level Security policies for every protected table and storage bucket.
