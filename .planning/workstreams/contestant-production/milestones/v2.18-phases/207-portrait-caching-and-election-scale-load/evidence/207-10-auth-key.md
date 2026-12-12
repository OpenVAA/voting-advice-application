# 207-10 — the hosted key that limits the password sign-in

Read 2026-12-09. No hosted system was touched: the source and the documentation were fetched into the session's
scratchpad, and the value is written to the tracked staging tfvars, which session 2 (plan 207-12) applies.

**Result.** The password sign-in, `POST /auth/v1/token?grant_type=password`, is limited by the auth service's token
limiter, whose hosted key is `rate_limit_token_refresh` (150 requests per 5 minutes, bursts of 30, per IP address). It is
not `rate_limit_otp`, the research's assumption A1. Session 1's measurement matches the token limiter and contradicts
the OTP limiter. Staging's value is set to 600.

## The auth service's source

Repository `github.com/supabase/auth`, tag `v2.199.0`, which the GitHub API resolves to commit
`0725a1d90cd9fbbb2a26f3baf18afd400a436f66` (`GET /repos/supabase/auth/git/ref/tags/v2.199.0`, object type `commit`).
Raw files fetched: `internal/api/token.go`, `internal/api/apilimiter/apilimiter.go`, `internal/api/api.go`.

**`internal/api/token.go`, the `Token` handler.** The limiter is the token limiter for every grant except `web3`, and
it is applied before the grant's handler runs:

```go
	handler := a.ResourceOwnerPasswordGrant
	limiter := a.limiterOpts.Token

	switch grantType {
	case "password":
		// set above
	case "refresh_token":
		handler = a.RefreshTokenGrant
	case "id_token":
		handler = a.IdTokenGrant
	case "pkce":
		handler = a.PKCE
	case "web3":
		handler = a.Web3Grant
		limiter = a.limiterOpts.Web3
	default:
		return apierrors.NewBadRequestError(apierrors.ErrorCodeInvalidCredentials, "unsupported_grant_type")
	}

	if err := a.performRateLimiting(limiter, r); err != nil {
		return err
	}
```

**`internal/api/apilimiter/apilimiter.go`.** The token limiter is built from `RateLimitTokenRefresh` (the environment
variable `GOTRUE_RATE_LIMIT_TOKEN_REFRESH`, the hosted key `rate_limit_token_refresh`) as a per-second rate over a
5-minute window, with a burst fixed at 30; the verify limiter is the same shape over `RateLimitVerify`:

```go
	o.Token = tollbooth.NewLimiter(gc.RateLimitTokenRefresh/(60*5),
		&limiter.ExpirableOptions{
			DefaultExpirationTTL: time.Hour,
		}).SetBurst(30)

	o.Verify = tollbooth.NewLimiter(gc.RateLimitVerify/(60*5),
		&limiter.ExpirableOptions{
			DefaultExpirationTTL: time.Hour,
		}).SetBurst(30)
```

The same file maps the field `Token` to `GOTRUE_RATE_LIMIT_TOKEN_REFRESH`, and the fields `MagicLink`, `Otp`,
`Recover`, `Resend`, `Signups` and `User` to `GOTRUE_RATE_LIMIT_OTP`: no token grant reaches the OTP limiter.

**`internal/api/api.go`, the routes.** `/token` carries no limiter middleware (the handler applies it), and `/verify`
carries the verify limiter:

```go
		// rate limiting applied in handler
		r.With(api.verifyCaptcha).Post("/token", api.Token)

		r.With(api.limitHandler(api.limiterOpts.Verify)).Route("/verify", func(r *router) {
```

## The platform's documentation

`https://supabase.com/docs/guides/auth/rate-limits` (its markdown copy at the same path with `.md`), the table of
endpoints:

| Operation | Path | Limited by | Customizable | Limit |
|---|---|---|---|---|
| Verification requests | `/auth/v1/verify` | IP Address | Yes | Defaults to 30 requests per 5 minutes, with bursts up to 30 requests. |
| Token endpoint requests | `/auth/v1/token` | IP Address | Yes | Defaults to 150 requests per 5 minutes, with bursts up to 30 requests. This covers password, refresh token, ID token, and PKCE grants. |

The "Sign-ups and sign-ins" row (30 per 5 minutes, the OTP limit) names `/auth/v1/signup`, `/recover`, `/resend`,
`/magiclink`, `/otp` and `/user`, and not `/auth/v1/token`.

## Where the sign-ins come from

- The candidate's sign-in is the frontend server's form action: `passwordLogin`
  (`apps/frontend/src/lib/auth/passwordLogin.ts`) calls `signInWithPassword` on the request's server client
  (`apps/frontend/src/lib/supabase/server.ts`), which forwards no client address. Every password grant reaches Auth
  from the frontend task's address.
- After a sign-in, `admitSession` (`apps/frontend/src/lib/auth/sessionAdmission.ts`) claims the user's invitations and
  refreshes the session only when the claim wrote a grant: a first sign-in through an invitation spends one password
  grant and one refresh grant on the token limiter.
- The load accounts (`packages/dev-seed/src/loadAccounts.ts`) get their editor grant written directly and have no
  invitation, so the claim writes nothing and a load sign-in spends one password grant only.

## The session-1 match

From `evidence/207-09-session-1.md` (the run of step 7 and its per-step table):

- Steps 2 and 3 signed in 51 and 126 sessions in five minutes, 10 and 25 a minute, with no refusal. `rate_limit_otp=30`
  allows 6 a minute (with bursts of 30), so the OTP limiter did not bind the password sign-in.
- Steps 4 and 5 held 149 and 133 sign-ins in five minutes, 29.8 and 26.6 a minute, against the token limiter's
  150 / 5 = 30 a minute. Step 5 began with the budget step 4 had spent.
- The refusal Auth logged is its own `Request rate limit reached`.

The source, the documentation and the measurement agree: the key is `rate_limit_token_refresh`.

## The value

- The first hour's sessions: 5,000 candidates × 0.20 = 1,000 (D-83).
- Each refreshes its access token about once an hour (`jwt_exp` 3600 in `infra/modules/supabase/hosted-settings.json`),
  so up to 1,000 / 60, about 17 refreshes a minute, counted here as all reaching Auth from the frontend's address.
- The D-83 peak is 50 sign-ins a minute. Each is a password grant, plus, on a first sign-in through an invitation, one
  refresh after the claim: at most 2 token requests per sign-in.
- Per 5-minute window: 5 × (50 × 2 + 17) = 585, rounded up to **600**, that is 120 a minute.
- The load test's top step, 75 a minute, spends one grant per sign-in (load accounts claim nothing) and stays under
  120 a minute.
- The burst stays 30: it is fixed in the source and is not a hosted setting.

The value is written as `auth_rate_limits = { rate_limit_token_refresh = 600 }` in
`infra/envs/staging/supabase/terraform.tfvars`. The module's default stays 150, and every other limit keeps its default
(207-10-A, 207-10-B). `rate_limit_verify` is not raised in this round (207-10-C).

## Record

GOVERNING_KEY=rate_limit_token_refresh
GOTRUE_REF=v2.199.0
GOTRUE_COMMIT=0725a1d90cd9fbbb2a26f3baf18afd400a436f66
TOKEN_LIMITER_GRANTS=password,refresh_token,id_token,pkce
TOKEN_LIMITER_BURST=30
VERIFY_LIMITER_KEY=rate_limit_verify
OTP_KEY_BINDS_PASSWORD_SIGN_IN=no
SESSION1_MATCH=yes
VALUE_FORMULA=5x(50x2+17)=585
CHOSEN_VALUE=600
STAGING_TFVARS_VALUE=600
