# Phase 351: Per-Visitor Rate Limits, Spike — Context

## What was found

- Supabase Auth counts sign-in, verification and token refresh by the caller's address. Our callers are the frontend server (password sign-in on the request's own cookie client, with the publishable key) and `account-access` (code sign-in and link minting, with the secret key), so every user shares a budget. `account-access/index.ts` says so at "THE SIGN-IN BUDGET IS DEPLOYMENT-WIDE". vaa-saas raised `rate_limit_token_refresh` to 600 and `rate_limit_verify` to 300 to cope.
- Supabase now offers IP address forwarding: the project setting `security_sb_forwarded_for_enabled`, and the header `Sb-Forwarded-For` on requests made with a secret key. Publishable keys are not accepted for it.
- The frontend already knows the visitor's address behind CloudFront (`ADDRESS_HEADER`, `XFF_DEPTH` in `task-environment.json`; `getClientAddress()`).
- Second-factor verification and token refresh run in the browser against Supabase directly, so they are already counted per visitor.

## To measure

For each caller and call (password sign-in, `verifyOtp`, code sign-in, recovery request): the key used, whether the header is honoured locally (`supabase start` may not have the setting: then say so) and on a hosted project, and what a session made through a secret-key client looks like (does the session client need the secret key afterwards? It must not).

## The two shapes to choose between

- **A. Secret key on the frontend server.** The server signs in through a secret-key client that sets the header, then hands the session to the cookie client. Small. Cost: the frontend task gains the key that passes row-level security, which it has never held (`security/KEYS.md`).
- **B. Sign-in through an Edge Function.** The frontend server asks a function (proven by `IDENTITY_CALLBACK_SERVER_SECRET`, as `identity-callback`), passing the visitor's address; the function signs in with the header and returns the session. No new key holder. Cost: one more hop on every password sign-in and a second place that builds sessions.

Default assumed until measured: **B**, because it keeps the secret key where it is.

## Output

`351-SPIKE.md` with the table, the recommendation, and one script for the operator's Mac that reads the hosted project's behaviour (operator-scripts rule), since the cloud holds no hosted keys.
