# Spike 351: what Supabase Auth counts a sign-in by

Measured 2027-01-01 on the local stack (Auth v2.198.0). The hosted half is one script for the operator, `probe/hosted-rate-limit-probe.sh` (copy at `/mnt/project-files/sign-in-protection/`); its results are not in yet.

## Findings

1. **Password sign-ins and token refreshes share one limit.** `POST /token` has one limiter for both grants: `rate_limit_token_refresh` (150 per 5 minutes by default, 600 on the SaaS root), with a bucket of 30. `sign_in_sign_ups` (`rate_limit_otp`) is for sign-ups, one-time codes and links, which this application does not let the public reach.
2. **Today the bucket is the frontend server's.** `passwordLogin` runs on the server with the cookie client, so every password sign-in of a deployment is counted against the server's address, and so is every code sign-in against the `account-access` function's. Thirty wrong passwords in a burst stop every sign-in of the deployment until the bucket refills.
3. **With forwarding on, the Auth server keys the bucket on `Sb-Forwarded-For`** (`probe/local-probe.forwarding-on.txt`): two visitor addresses behind one server address get a bucket each, the same visitor address behind two servers shares one, and a value that is no address falls back to the caller's. With forwarding off the header does nothing (`probe/local-probe.forwarding-off.txt`).
4. **The Auth server itself trusts the header from anyone** (`internal/sbff/sbff.go`: no key check). That a publishable key cannot use it is enforced by the hosted gateway, which the local stack does not have. Supabase's page says a secret key is required; the hosted script measures it.
5. **The local stack applies no address limit at all**: its Auth has no `GOTRUE_RATE_LIMIT_HEADER`. The probe runs a second Auth container with it set. So no E2E test can show the limit, and none is affected by the change.
6. **A session made with the secret key is an ordinary session.** Tokens from a secret-key password sign-in work with the publishable key afterwards (`/user` 200, REST 200, refresh), carry the access-token hook's claims and `aal1`. `setSession` on the cookie client is already how the code sign-in lands (`supabaseDataWriter._signInWithInvitationCode`).
7. The Terraform provider's API client knows `security_sb_forwarded_for_enabled`, so the setting goes into `hosted-settings.json` like the others.

## Shape

**B, as assumed: the sign-in goes through an Edge Function that holds the secret key; the frontend server still holds none.** What the measurements add:

- The function must take the visitor's address **only from the frontend server**, proven by the credential derived from `IDENTITY_CALLBACK_SERVER_SECRET` (as `voter-session`). A public function that forwards an address its caller names would let anyone pick a fresh bucket per request. The address is `event.getClientAddress()`, already configured by `ADDRESS_HEADER` and `XFF_DEPTH`.
- The password sign-in becomes: server action, function (`Sb-Forwarded-For`), tokens, `setSession` on the cookie client, then `admitSession` as today. The code sign-in moves behind the same server route, so that it has a visitor address to forward.
- Shape A (the frontend server calls Auth with a secret key and the header, as Supabase's page shows) is one hop shorter and puts the project's secret key into the frontend task. Rejected for that.
- Token refreshes stay on the server's bucket. They are not a guessing surface; the limit on the root (600) is for them.
- The CAPTCHA token of Phase 355 passes through the same function.

## Only the hosted run can settle

- That the gateway ignores the header with a publishable key and honours it with a secret key.
- How long the setting takes to reach the service.
- From inside an Edge Function, that a call to the project's own Auth URL with the secret key and the header is counted by the header. Checked at the first deploy of Phase 352 on a staging project, by the function's own 429s.
