# Phase 355: CAPTCHA — Context

## What was found

- No CAPTCHA anywhere in the tree. Supabase Auth supports hCaptcha and Cloudflare Turnstile; once on, sign-up, sign-in and recovery calls need `options.captchaToken`.
- Public sign-up is off, so the forms are password sign-in (both apps) and "send me a link" (recovery and returning sign-in), the second served by `account-access`, not by Auth's own endpoint.
- Content security policy is built in `lib/server/http/securityHeaders.ts` and `kit.config.js`, and again in the CloudFront policy of `frontend-service`.

## Not known, measured first in plan 355-01

- Which of our server calls Supabase exempts: `auth.admin.generateLink` and the code sign-in in `account-access`, `verifyOtp` on the confirm page, the bank sign-in's session in `identity-callback`. A call that is not exempt and has no visitor token would break with the check on.
- Whether the local stack's `[auth.captcha]` accepts Turnstile's always-pass test secret.

## Shape

1. Environment: `PUBLIC_CAPTCHA_SITE_ID` (empty = off) for the frontend, the secret as a hosted Auth setting through the Supabase module and as a function secret.
2. One `BotCheck` component in `#lib/components`, rendered by the sign-in and link-request forms only when the key is set; the token travels with the form to the server action, which passes it to `signInWithPassword` or to `account-access`.
3. `account-access` verifies the token with the provider before it mints a link, when the secret is set.
4. CSP entries and the privacy details' processor line appear only when on.

## Choices for the operator (defaults assumed)

- **Provider.** Default: Cloudflare Turnstile (free, usually no puzzle). hCaptcha is the alternative.
- **Default state.** Off upstream and on vaa-saas until the operator turns it on; it is the switch for an attack, and the fourth item by his own order.
- **Data processing.** Turnstile sends the visitor's address and browser signals to Cloudflare: a new processor for the ROPA when on.
