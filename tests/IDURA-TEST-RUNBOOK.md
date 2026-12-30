# Bank Auth — Manual Full-Flow Testing Runbook (Idura)

This runbook covers setting up the candidate **bank authentication** (Idura
OpenID Connect) flow for **manual, full-flow testing** — i.e. actually
redirecting to the Idura broker, authenticating, and returning with a real
candidate session.

> The E2E specs never reach the real provider: `contestant-bank-auth.spec.ts` calls the
> `identity-callback` Edge Function with a _synthetic_ token, and
> `contestant-identity-provider.spec.ts` walks the browser through a _mock_ issuer (both
> described at the end of this runbook). This runbook is for exercising the **real**
> redirect flow.

## Flow overview

```
/contestant/register  →  POST /api/oidc/authorize   (entity type checked; server signs a JAR with your signing key)
   →  redirect to https://{IDURA_DOMAIN}/oauth2/authorize   (signed state, nonce + entity type stored in httpOnly cookies)
   →  (user authenticates)  →  GET /api/oidc/callback?code=…&state=…
        (server checks the state against its cookie, then its signature, origin and project, exchanges the code at https://{IDURA_DOMAIN}/oauth2/token using
         private_key_jwt, decrypts and verifies the id_token, checks the entity type again)
   →  identity-callback Edge Function, with the server's secret in x-identity-callback-secret
        (verifies the id_token again, finds or creates the account and the candidate or party,
         answers a sign-in token; the id_token never reaches the browser)
   →  session (verifyOtp)  →  /contestant  →  the identity provider's view: the sign-in address
   →  confirmation mail (account-access confirm-address)  →  terms of use  →  the entity's home
```

Every failure lands on `/contestant/register/identity-provider/error?error=<code>`
(see Troubleshooting).

**What Idura's flow needs:**

- **Two key pairs** required: a **signing** key (RS256 — used for both the JAR and
  `private_key_jwt` token-endpoint auth) and an **encryption** key
  (RSA-OAEP-256 — to decrypt the JWE id_token).
- **No client secret** — client authentication is `private_key_jwt` via your
  signing key.
- **No explicit authorize/token endpoint vars** — both are derived from
  `IDURA_DOMAIN` (`/oauth2/authorize`, `/oauth2/token`).
- `client_id` is the Idura **application URN** (e.g.
  `urn:my:application:identifier:498295`).

## Prerequisites

- An Idura broker tenant + an OIDC application (you'll get the **application URN**
  = client_id and the **broker domain**).
- Repo running locally (`yarn dev`).

## Step 1 — Generate BOTH key pairs

Follow `docs/key-generation.md` → "Step 1a (Recommended): Generate Key Pair In
Memory":

- **Signing key pair** (Idura JAR + `private_key_jwt`) → private JWK array →
  `IDURA_SIGNING_JWKS`; note its `kid` → `IDURA_SIGNING_KEY_KID`.
- **Encryption key pair** (Idura — RSA-OAEP-256) → private JWK array →
  `IDENTITY_PROVIDER_DECRYPTION_JWKS`.

Both **public** JWKs get registered with Idura (Step 4).

## Step 2 — Configure the root `.env`

```bash
PUBLIC_IDENTITY_PROVIDER_TYPE=idura-ftn
PUBLIC_IDENTITY_PROVIDER_CLIENT_ID=urn:my:application:identifier:<NNN>   # your Idura application URN

# Idura-specific
IDURA_DOMAIN=<your-subdomain>.idura.broker
IDURA_SIGNING_JWKS=<private signing JWK array from Step 1>
IDURA_SIGNING_KEY_KID=openvaa-signing-1        # must match the kid in IDURA_SIGNING_JWKS

# Shared (verification/decryption)
IDENTITY_PROVIDER_DECRYPTION_JWKS=<private encryption JWK array from Step 1>
IDENTITY_PROVIDER_JWKS_URI=https://<your-subdomain>.idura.broker/.well-known/jwks
IDENTITY_PROVIDER_ISSUER=https://<your-subdomain>.idura.broker

# The frontend server's credential towards identity-callback (generate: openssl rand -hex 32)
IDENTITY_CALLBACK_SERVER_SECRET=<a random value of at least 32 bytes>
```

> **`IDENTITY_CALLBACK_SERVER_SECRET`** is what the identity provider's callback sends to
> `identity-callback` in the `x-identity-callback-secret` header. The function answers the
> frontend server alone and refuses every call without it (`401 {"result":"refused"}`), and
> the callback refuses to call the function while it is unset (`configuration_error`). The
> function must hold the **same** value (Step 3). It is not a `PUBLIC_` variable.

> **The JWKS path is `/.well-known/jwks`, not `/.well-known/openid-configuration/jwks`.**
> A live tenant's own `.well-known/openid-configuration` names `jwks_uri` as
> `https://{IDURA_DOMAIN}/.well-known/jwks`. The wrong path costs a 404 at the signature-verify
> step, surfacing as `ERR_JWKS_URI_HTTP_STATUS` / `stage=jwks-fetch`. Still take the value from
> **your** tenant's live discovery document rather than from this line — and note that the local
> mock issuer (Step E-2 below) serves the other shape, so a green E2E run does not confirm this path.

> There are no authorize or token endpoint variables and no client secret: the
> provider derives `/oauth2/authorize` and `/oauth2/token` from `IDURA_DOMAIN`
> and authenticates with `private_key_jwt`.

## Step 3 — Make the Edge Function see its env (the main gotcha)

`identity-callback` reads **six un-prefixed** vars at runtime, and **every one of
them is required** — the function throws when any is unset:
`IDENTITY_CALLBACK_SERVER_SECRET`, `IDENTITY_PROVIDER_TYPE`,
`IDENTITY_PROVIDER_DECRYPTION_JWKS`, `IDENTITY_PROVIDER_JWKS_URI`,
`IDENTITY_PROVIDER_CLIENT_ID` and `IDENTITY_PROVIDER_ISSUER`.
There is **no `functions/.env`** in the repo, so the local edge runtime won't see
your root `.env` automatically. Choose one of the two options below.

> **The function reads no project from its environment.** The callback names the project
> in each request, and the function refuses a request that names none.

> **`IDENTITY_CALLBACK_SERVER_SECRET` must be the same value the root `.env` gives the
> frontend server** (Step 2). A call without the header is refused before the function
> reads anything; a call with the header and the variable unset answers
> `500 {"result":"configuration"}`, and the function's log names the variable.

> Nothing falls back: every one of the six throws when unset, and
> `IDENTITY_PROVIDER_CLIENT_ID` / `IDENTITY_PROVIDER_ISSUER` are bound on every
> verification — a deployment that configured neither would otherwise accept a token
> minted by any issuer for any relying party. All six are documented in
> `apps/supabase/supabase/functions/.env.example`.

> The Edge Function only needs the decryption/verify vars + type — **not** the
> signing key (signing happens in the SvelteKit server routes, not the function).

### Option A (recommended) — serve the function with the root env file

Add the un-prefixed type var to `.env`:

```bash
# in .env
IDENTITY_PROVIDER_TYPE=idura-ftn
```

Then serve the function explicitly (second terminal), pointing it at the root
`.env`:

```bash
cd apps/supabase/supabase
npx supabase functions serve identity-callback --no-verify-jwt --env-file ../../../.env
```

### Option B — dedicated `functions/.env`

Create `apps/supabase/supabase/functions/.env` so `supabase start` picks the vars
up automatically (no separate serve command needed):

```bash
# apps/supabase/supabase/functions/.env
IDENTITY_PROVIDER_TYPE=idura-ftn
IDENTITY_PROVIDER_DECRYPTION_JWKS=<private encryption JWK array from Step 1>
IDENTITY_PROVIDER_JWKS_URI=https://<your-subdomain>.idura.broker/.well-known/jwks
IDENTITY_PROVIDER_CLIENT_ID=urn:my:application:identifier:<NNN>
IDENTITY_PROVIDER_ISSUER=https://<your-subdomain>.idura.broker
IDENTITY_CALLBACK_SERVER_SECRET=<the same value as in the root .env>
```

> All six lines are required; none of them falls back. The same file serves the other
> functions too: copy the tracked template `apps/supabase/supabase/functions/.env.example`,
> which also carries `SITE_URL` and the `SMTP_*` values `account-access` reads and
> `PUBLIC_PROJECT_ID`, which the mailing functions read.

## Step 4 — Register in the Idura dashboard

Per `docs/key-generation.md` Step 3 (Idura): **Application → OpenID Connect →
Client JWKS**, register **both** public keys (signing + encryption) as a single
JWKS.

- **Redirect URI** (exact match): `http://localhost:5173/api/oidc/callback`
  (`apps/frontend/src/lib/routes/route.ts` maps
  `ContestantAppIdentityProviderCallback` here). In single mode, the local
  default, the authorize endpoint builds the redirect URI from the origin it is
  reached on and that path; nothing the browser sends changes it. ⚠️ Use one host
  consistently — `localhost` vs `127.0.0.1` must match what you browse with (state
  cookie + redirect-URI check).
- **Host mode** (`PROJECT_RESOLUTION=host`): every tenant host names the one
  central callback instead, `<scheme>://<central host><:port>/api/oidc/central-callback`
  (`ContestantAppIdentityProviderCentralCallback`), the central host being the
  first `DEPLOYMENT_HOSTS` entry: locally `http://admin.localhost:5173/api/oidc/central-callback`,
  on a hosted deployment `https://<central_host_label>.<tenant_zone>/api/oidc/central-callback`.
  Register it, exact match, beside the single-mode URI for as long as both are used. A new
  tenant then needs no change here. See the guide's Deployment § Bank authentication in host mode.
- Ensure the application URN matches `PUBLIC_IDENTITY_PROVIDER_CLIENT_ID`.

## Step 5 — Run the stack

```bash
yarn dev                       # Supabase + frontend on :5173
# Option A: run the functions-serve command from Step 3 in a second terminal.
# Option B: no extra command — supabase start serves the function with functions/.env.
```

## Step 6 — Walk the flow

1. Make sure the project allows the identity provider: its app settings'
   `contestantApp.servedEntityTypes` serves `candidate`, `organization` or both, and
   the `registrationModes` of that type hold `identity_provider`.
2. Open `http://localhost:5173/contestant/register`.
3. Choose the Bank ID option (when several are listed), choose what to register (when
   both types allow it) and press Continue → redirected to the Idura broker
   (`/oauth2/authorize` with your signed JAR).
4. Authenticate with an Idura **test identity**.
5. Land back on `/contestant`, signed in, on the identity provider's view: "Complete
   your registration" for a new identity, "You have already registered" for one the
   project already knows. A new candidate is created with the identity's name; a new
   party is created without a name, and the view asks for it.
6. Enter the address you will sign in with and press Continue → the terms of use and
   the entity's home, with no password asked. The home shows the address as awaiting
   confirmation.
7. Open the confirmation mail in Mailpit (`http://127.0.0.1:54324`) and its link → the
   address becomes the account's, and the next protected page asks for a password.
   Until then, sign in with Bank ID again.

> The confirmation mail is sent by `account-access`, so `functions/.env` must carry
> `SITE_URL` and the `SMTP_*` values of the tracked template (Step 3, Option B).

## The provider's language (`ui_locales`)

The authorize request asks the provider to show its screens in the language the person
registers in. The registration screen posts to `/api/oidc/authorize` under its own locale's
prefix (`/fi/api/oidc/authorize` on the Finnish screen, no prefix on the English one), the
endpoint reads the request's locale (`locals.currentLocale`), and the provider is sent the
locale's language subtag alone as `ui_locales`: a two-letter ISO 639-1 code such as `fi`, `sv`
or `en`.

- **Idura** gets `ui_locales` inside the signed request object (JAR), beside `redirect_uri`
  and `state`. Idura documents `ui_locales` as a parameter of the authorize request, per
  request (docs.idura.app/verify/guides/choose-language). Whether it honours the parameter
  **inside a signed request object**, rather than on the query string, is **unconfirmed**. If
  it does not, the parameter is ignored and its screens open in Idura's default language;
  nothing fails.

**Checking it against Idura's test environment.** Walk the flow of Step 6 from the Finnish
registration screen (`http://localhost:5173/fi/contestant/register`) and note the language
Idura's screens open in; then walk it from the English screen. To see what was sent, take the
`request` parameter of the `/oauth2/authorize` address the browser was sent to and decode its
middle segment (base64url JSON): it holds `"ui_locales":"fi"` for the Finnish screen. When both
walks open in the same language, Idura is not reading the parameter from the request object;
record that here.

In the E2E suite, the mock issuer reports what it received: its authorize redirect sets the
cookie `mock_oidc_ui_locales` on its own origin to the request object's `ui_locales`, or to
`none`, and the test `the identity provider receives the locale of the registration` reads it.

## Troubleshooting (Idura specifics)

- **`/contestant/register/identity-provider/error?error=…`** — every failure of the
  flow lands on the error screen, and the query param tells you the stage. The
  screen shows the user only the class; the code is for you. No value the provider
  sent appears on the address: the callback maps it first.

  | Code                    | Class       | What failed                                                                                                                                                                                                                                    |
  | ----------------------- | ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
  | `cancelled`             | `cancelled` | The user cancelled at the provider (the provider answered `access_denied`).                                                                                                                                                                    |
  | `provider_error`        | `retry`     | The provider answered any other error value.                                                                                                                                                                                                   |
  | `missing_code`          | `retry`     | The callback arrived with neither a code nor an error.                                                                                                                                                                                         |
  | `invalid_state`         | `retry`     | The state cookie was missing or did not match, or the signed state is expired or names another origin or project: don't switch host mid-flow; the flow cookies and the state live 10 minutes.                                                  |
  | `token_exchange_failed` | `retry`     | The code could not be exchanged: the `private_key_jwt` assertion was rejected (wrong `IDURA_SIGNING_JWKS` / `IDURA_SIGNING_KEY_KID`, the **signing** public key not registered in Idura, or `IDURA_DOMAIN` off), or the token endpoint failed. |
  | `registration_failed`   | `retry`     | `identity-callback` was unavailable or gave no usable answer.                                                                                                                                                                                  |
  | `invalid_token`         | `noRetry`   | The id_token was rejected: issuer, audience or JWKS mismatch (`IDENTITY_PROVIDER_ISSUER`, `client_id`, `IDENTITY_PROVIDER_JWKS_URI`), or decryption failed.                                                                                    |
  | `mode_not_allowed`      | `noRetry`   | The project does not allow registration with the identity provider for the chosen entity type.                                                                                                                                                 |
  | `configuration_error`   | `noRetry`   | `identity-callback` refused the request or is misconfigured (its environment, or the server's credential).                                                                                                                                     |
  | `project_full`          | `noRetry`   | The project holds as many contestants as it may, so the registration made none.                                                                                                                                                                |
  | `no_account`            | `noAccount` | A sign-in found no account the identity provider made for this identity.                                                                                                                                                                       |

  The server log names the stage of a rejected token without any value of it
  (`[oidc/callback] ID token claims rejected; …`).
  A failed registration is logged with the code and a fixed cause: the stage
  that failed, or the function's closed `result` with its HTTP status
  (`[oidc/callback] Registration through identity-callback failed:
configuration_error (function result refused, status 401; the secret differs
between the root .env and the function env)`). A `configuration_error` with
  `IDENTITY_CALLBACK_SERVER_SECRET unset on the frontend server` means the root
  `.env` has no secret; `status unreachable` means the function was never reached.

- **Edge Function "decryption failed"** → `IDENTITY_PROVIDER_DECRYPTION_JWKS`
  (RSA-OAEP-256) doesn't match the registered **encryption** public key, or the
  function didn't get its env (Step 3).
- **Authorize fails before redirect** → `IDURA_SIGNING_KEY_KID` not found in
  `IDURA_SIGNING_JWKS` (the provider throws `Idura signing key not found for
kid: …`).
- **Edge Function `401 {"result":"refused"}`** → the callback sent no
  `x-identity-callback-secret`, or one that differs from the function's
  `IDENTITY_CALLBACK_SERVER_SECRET`: give the root `.env` and the function's environment the
  same value (Steps 2 and 3).
- **Edge Function 401 on standalone serve** → keep `--no-verify-jwt` (the
  frontend invoke passes the publishable key, but standalone serving defaults to
  requiring a JWT).
- **Secure cookies on `http://localhost`** → fine (localhost is a secure
  context); a custom `*.local` host would not be.

## Key files (for reference)

| Concern                                                  | Path                                                                      |
| -------------------------------------------------------- | ------------------------------------------------------------------------- |
| Registration screen (entry point, the type choice)       | `apps/frontend/src/routes/contestant/register/+page.svelte`               |
| Authorize (checks the type, builds the signed JAR)       | `apps/frontend/src/routes/api/oidc/authorize/+server.ts`                  |
| Callback (code → id_token → identity-callback → session) | `apps/frontend/src/routes/api/oidc/callback/+server.ts`                   |
| Error codes and their classes                            | `apps/frontend/src/lib/contestant/utils/oidcError.ts`                     |
| Error screen                                             | `apps/frontend/src/routes/contestant/register/identity-provider/error/`   |
| The identity provider's view (the sign-in address)       | `apps/frontend/src/lib/contestant/gates/IdentityProviderGate.svelte`      |
| Its server endpoint (names, address, resend)             | `apps/frontend/src/lib/server/contestant/identityProviderRegistration.ts` |
| Idura provider implementation                            | `apps/frontend/src/lib/api/utils/auth/providers/idura.ts`                 |
| Identity-callback Edge Function                          | `apps/supabase/supabase/functions/identity-callback/index.ts`             |
| The address confirmation (the mail)                      | `apps/supabase/supabase/functions/account-access/addressConfirmation.ts`  |
| Callback route mapping                                   | `apps/frontend/src/lib/routes/route.ts`                                   |
| Key generation                                           | `docs/key-generation.md`                                                  |

---

## Deterministic E2E run (synthetic JWE → Edge Function, no live IdP)

This section is the **automated, deterministic** counterpart to the manual full-flow run
above. It drives `tests/tests/specs/contestant/contestant-bank-auth.spec.ts` (the `bank-auth`
Playwright project), which POSTs a **synthetic** Idura JWE id_token built from the **fixed
committed test key pair** (`tests/tests/utils/testKeys.ts`, kids `test-enc-1` / `test-sig-1`)
directly to the `identity-callback` Edge Function. There is **no browser and no real
provider** — only the Edge-Function decrypt → verify → match → create path runs.

The project is part of every E2E run, and the run is the wrapper's:

```bash
tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/<name> --no-db-reset                      # the whole suite
tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/<name> --no-db-reset --project bank-auth  # this project alone
```

Before it starts the dev server, `tests/scripts/e2e-run.sh` prepares the identity provider's
test environment from `testKeys.ts` and the mock issuer's constants (`MOCK_ISSUER` and
`MOCK_AUDIENCE` in `tests/tests/support/mockOidcIssuer.ts`), in a temporary directory outside
the repository that it removes on every exit:

- **the Edge file for `identity-callback`:** `IDENTITY_PROVIDER_TYPE=idura-ftn`, the test
  decryption JWK, `IDENTITY_PROVIDER_JWKS_URI=http://host.docker.internal:8777/jwks`, the mock's
  audience and issuer, the run's `IDENTITY_CALLBACK_SERVER_SECRET`, `PUBLIC_PROJECT_ID` (the one the mailing
  functions read) set to the project the suite seeds, `SITE_URL` at the run's `FRONTEND_PORT`, and the three `SMTP_*`
  values of the tracked template `apps/supabase/supabase/functions/.env.example`.

Everything else the wrapper prepares and checks — the dev server's and Playwright's environment,
the key server and its address, the mock issuer, the per-run `IDENTITY_CALLBACK_SERVER_SECRET`,
the replaced and restored edge runtime, and the rule that a run never reads
`apps/supabase/supabase/functions/.env` — is described once, in
[`tests/README.md` § The identity provider's environment](./README.md#the-identity-providers-environment--prepared-served-and-put-back-by-the-wrapper).

**Expected:** all `bank-auth` tests pass with the keys-configured create path **TAKEN**
(no skipped / did-not-run). The spec asserts `identity_provider='idura-ftn'`,
`identity_match_prop='sub'`, `identity_match_value=<sub>`, that `hetu` and `birthdate` are
**absent** from `app_metadata` (and removed from an older account that still holds them), that
the birth date alone is kept in `private.identity_identifiers`, and
that a success answers exactly `result` and `token`. It also asserts that a call without the
server's secret, and a call with another secret, answer `401 {"result":"refused"}` and create
no account. If the keys-configured path did not run, the spec FAILS loudly rather than
skipping.

> **Your own server fails these specs.** `yarn test:e2e` against a dev server and a stack you
> started yourself runs the identity-provider projects without their environment, and they
> fail rather than skip. A run that has to be green is a wrapper run.

> The full-browser journey (via the mock OIDC issuer) has its own
> section below this one — do not merge the two.

---

## Full-browser journey (mock OIDC issuer, no live IdP)

This is the **automated, deterministic** full-browser counterpart to the manual full-flow
run at the top of this runbook. It drives the `contestant-identity-provider` Playwright project and,
after it, `contestant-identity-provider-matrix`, which runs the spec's two describes that write the
settings row (`tests/tests/specs/contestant/contestant-identity-provider.spec.ts`), walking the REAL
`/contestant/register → /api/oidc/authorize → (mock IdP) 302 → /api/oidc/callback
(server-side exchange + decrypt, then identity-callback with the server's secret) → session →
the identity provider's view → terms of use → the entity's home` chain. The **only** thing faked
is the IdP at the env-pointed network seam — the real authorize→callback→exchange→decrypt→
claims chain runs **UNMODIFIED**, with no test-only branch in production auth code.

### The mock OIDC issuer

`tests/tests/support/mockOidcIssuer.ts` (+ `mockOidcIssuerEntry.ts`) is a self-contained
Node `https` server serving exactly three routes:

- `GET  /oauth2/authorize` — decodes the signed JAR `request` param (decode, NOT verify) and
  302-redirects to the request's `redirect_uri` with a code and the same `state` (so the
  callback's `returnedState === oidc_state cookie` check passes, and the state, which the
  server signed with a key derived from `IDENTITY_CALLBACK_SERVER_SECRET`, still verifies).
  With `MOCK_OIDC_REDIRECT_URIS` set, as the host-mode run sets it, it refuses a
  `redirect_uri` that is not listed, and the token endpoint one that differs from the code's. A test chooses the identity
  and the outcome — a cancel, a provider error, a refused exchange — with a cookie of its own
  browser context; see the module's docblock.
- `POST /oauth2/token` — returns `{ id_token }` built by the shared `buildTestIdToken`
  (`tests/tests/utils/buildTestIdToken.ts`) using the fixed committed test key pair
  (`tests/tests/utils/testKeys.ts`), with the issuer `MOCK_ISSUER` and the audience
  `MOCK_AUDIENCE`.
- `GET  /.well-known/openid-configuration/jwks` — returns `{ keys: [sigPubJwk] }`
  (kid `test-sig-1`) so the server's `createRemoteJWKSet` verifies the inner JWT signature.
  **This path deliberately does NOT match real Idura's `/.well-known/jwks`.**
  The mock serves whatever path the env var names, so the suite stays green either way, and a
  green E2E run says nothing about the real tenant's path. Treat this endpoint as testing the _mechanism_, never the provider's URL shape. Aligning it with
  Idura's real path would need this line, the `IDENTITY_PROVIDER_JWKS_URI` the wrapper gives
  the dev server and the wrapper's readiness probe of the issuer in `tests/scripts/e2e-run.sh`
  changed together, or the run is refused waiting on a 404.

It is started **automatically**, in every run, by `tests/scripts/e2e-run.sh` — you do **not**
start it by hand. It binds **`127.0.0.1` only**,
on **port 9443**, over **HTTPS** with a committed self-signed localhost cert
(`tests/tests/support/mock-oidc-cert.pem`, subject alternative names `127.0.0.1` and
`localhost`).

> **HTTPS is mandatory, and certificate verification is never disabled.** `idura.ts`
> hard-codes the `https://` prefix for BOTH the browser authorize leg AND the server `fetch`
> token/JWKS leg, so a plain-HTTP mock is unreachable. The SvelteKit server trusts the
> committed certificate through `NODE_EXTRA_CA_CERTS`, which the wrapper sets for the dev
> server's process alone; the browser trusts it through `ignoreHTTPSErrors` on the projects
> that navigate to the mock.

### The dev server's environment

The SvelteKit Node server reads the IdP env at **its own process startup**, in a separate
process from the Playwright worker, so the wrapper exports the following into the dev
server's process and into nothing else. A server started without it tries to reach the real
Idura domain (or throws on a missing signing key), and the journey lands on
`/contestant/register/identity-provider/error?error=token_exchange_failed|invalid_token`.

The JWK-bearing values come from `tests/tests/utils/testKeys.ts` and the issuer and audience
from the mock's constants, so nothing is hand-copied. The mock issuer at `127.0.0.1:9443` is
the host all the `https://${IDURA_DOMAIN}/...` URLs resolve to:

| Env var                              | Journey value                                                  | Read by                                               | Note                                                                                            |
| ------------------------------------ | -------------------------------------------------------------- | ----------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| `PUBLIC_IDENTITY_PROVIDER_TYPE`      | `idura-ftn`                                                    | `+page.svelte`                                        | selects the Idura provider, whose JAR the server builds                                         |
| `IDURA_DOMAIN`                       | `127.0.0.1:9443`                                               | `idura.ts`                                            | the server builds `https://127.0.0.1:9443/oauth2/authorize` and `/oauth2/token`                 |
| `IDURA_SIGNING_JWKS`                 | `<JSON array containing sigPrivJwk from testKeys.ts>`          | `idura.ts` `getSigningKey()`                          | the mock does NOT validate it, but `getSigningKey()` THROWS if the kid is absent/mismatched     |
| `IDURA_SIGNING_KEY_KID`              | `test-sig-1`                                                   | `idura.ts` `getSigningKey()`                          | must equal the `kid` in `IDURA_SIGNING_JWKS`                                                    |
| `IDENTITY_PROVIDER_DECRYPTION_JWKS`  | `<decryptionJwks ([encPrivJwk]) from testKeys.ts>`             | `decryptAndVerifyIdToken.ts`                          | the private enc JWK the server JWE-decrypts the id_token with                                   |
| `IDENTITY_PROVIDER_JWKS_URI`         | `https://127.0.0.1:9443/.well-known/openid-configuration/jwks` | `decryptAndVerifyIdToken.ts`                          | the mock's JWKS endpoint (serves `sigPubJwk`)                                                   |
| `IDENTITY_PROVIDER_ISSUER`           | `https://127.0.0.1:9443`                                       | `decryptAndVerifyIdToken.ts` `jwtVerify`              | `MOCK_ISSUER`: the `iss` every token the mock mints carries                                     |
| `PUBLIC_IDENTITY_PROVIDER_CLIENT_ID` | `test-client-id`                                               | `idura.ts` + `decryptAndVerifyIdToken.ts` `jwtVerify` | `MOCK_AUDIENCE`: the `aud` every token the mock mints carries                                   |
| `NODE_EXTRA_CA_CERTS`                | `tests/tests/support/mock-oidc-cert.pem`                       | Node, at process start                                | trusts the mock's certificate for the token and JWKS fetches                                    |
| `IDENTITY_CALLBACK_SERVER_SECRET`    | `<generated for the run>`                                      | `#lib/server/constants.ts` → `/api/oidc/callback`     | sent to `identity-callback` in `x-identity-callback-secret`; the Edge file holds the same value |

> **iss/aud alignment:** the mock issuer stamps its own constants `MOCK_ISSUER` and
> `MOCK_AUDIENCE` onto every id_token it mints; it reads no environment for them. The wrapper
> writes the same two constants into the dev server's environment and into the Edge file, so
> the minted token's `iss`/`aud` match both verifiers by construction.

> **TEST-ONLY.** This environment — the test JWKs and the `127.0.0.1:9443` domain — exists only
> in the wrapper's temporary directory and the dev server process it starts. It MUST NOT be
> placed in the root `.env`, in `functions/.env`, or in any non-test environment. The committed
> test cert/key are never installed into a trust store and are never used by production.

### Run

```bash
tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/<name> --no-db-reset --project contestant-identity-provider-matrix
```

The spec runs in two projects: `contestant-identity-provider-matrix` runs the two describes tagged
`@identity-provider-matrix`, which write the project's settings row, and depends on
`contestant-identity-provider`, which runs the rest. Naming the matrix project therefore runs
both; naming `contestant-identity-provider` alone skips the matrix describes.

The wrapper starts the mock OIDC issuer (`tsx mockOidcIssuerEntry.ts`), waits for
`https://127.0.0.1:9443/.well-known/openid-configuration/jwks` to answer 200, serves
`identity-callback` and starts the dev server with the environment above; Playwright runs the
journey, and at its end the wrapper stops the issuer with its process group and restores the
stack.

> **This project is not fast on its own.** `data-setup-identity-provider`
> depends on `voter-research-hooks`, the tail of the perm serial chain, so
> `--project=contestant-identity-provider-matrix` pulls the ENTIRE chain transitively — expect full-suite
> wall-clock, not seconds. This is deliberate:
> the setup does an authoritative `app_settings` REPLACE, the singleton needs mutual
> exclusion rather than mere ordering, and being in the serial chain is how this config
> spells that. There is no requirement that this journey be runnable quickly in isolation.
>
> Consequently many datasets (base, every perm dataset) are live in the DB while the specs
> walk. Each test mints an identity of its own and asserts the entity its own account edits,
> so another dataset cannot be mistaken for its own.

> **Cardinal rule (CLAUDE.md):** the journey must pass — a "did not run" counts as a failure.
> It is part of every full run, so a green full run is the green point for the round trip.
