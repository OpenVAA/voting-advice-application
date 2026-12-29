# Bank authentication (OIDC)

Candidates and parties can register by identifying themselves with a bank identity. The Contestant App talks to an OpenID Connect (OIDC) identity provider, and the `identity-callback` Edge Function turns the verified identity into an account and the entity it registers: a candidate or a party. The account then gives the email address it will sign in with, and the address becomes the account's when the link mailed to it is opened. An account the identity provider made can also sign in with the identity provider again, from the login screen (see [Signing in](#signing-in)).

One provider is implemented, for the Finnish Trust Network:

| Provider type | Provider | Authorization request                              | Token exchange                     | Callback proof                     |
| ------------- | -------- | -------------------------------------------------- | ---------------------------------- | ---------------------------------- |
| `idura-ftn`   | Idura    | a signed request object (JAR), built on the server | `private_key_jwt` client assertion | a signed `state`, kept in a cookie |

The frontend picks the provider from `PUBLIC_IDENTITY_PROVIDER_TYPE`, and the Edge Function from `IDENTITY_PROVIDER_TYPE`. The two must name the same provider; any other value is refused with an "Unknown identity provider type" error. The provider modules live in [`lib/api/utils/auth/providers`](https://github.com/OpenVAA/voting-advice-application/tree/main/apps/frontend/src/lib/api/utils/auth/providers).

Signicat is another option, but it must be configured separately: it needs a provider module of its own in that directory, registered in `IDENTITY_PROVIDERS`, its claim mapping in the Edge Function's `PROVIDER_CONFIGS`, and its settings. An earlier Signicat implementation was removed because it was tested against a version of Signicat's API that has since changed.

## When it is offered

Registration with the identity provider is offered for each entity type the project serves whose `registrationModes` in the `contestantApp.servedEntityTypes` app setting contain `identity_provider`. `identityProviderEntityTypes(settings)` in [`registrationOffer.ts`](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/contestant/utils/registrationOffer.ts) lists those types, candidate first, and `listedRegistrationModes` lists the provider's mode exactly when that list is not empty. While `access.contestantEditing` is `'locked'`, nothing is listed. See [Registration](/developers-guide/contestant-app/registration#what-lists-a-registration-mode).

The setting alone decides what is offered: when it allows the mode and the identity provider is not configured, the flow fails closed at `/api/oidc/authorize`.

### Per project

Bank authentication is enabled per project, by that project's stored `registrationModes`: there is no separate switch. The server enforces it as well as the screens. `/api/oidc/authorize` answers `mode_not_allowed` before anyone is sent to the provider, and `identity-callback` asks the database's `identity_provider_entity_types` for the project named in the request before it touches any account, registering only a type in its answer. One identity provider, configured for the deployment (see [Configuration](#configuration)), serves every project that enables the mode. Two things follow from this:

- Removing `identity_provider` from a project's `registrationModes` stops new registrations through the provider, not sign-ins. A sign-in creates nothing and only signs in an account the identity already has, so an account the provider made keeps its way back in.
- Nothing ties the setting to whether the deployment has an identity provider configured. A project that enables the mode on a deployment without one offers a flow that fails.

## Signing in

The login screen, `/contestant/login`, offers "Sign in with Bank ID" after "Sign in with email" while the identity provider's mode is in the `registrationModes` of at least one served entity type, as `identityProviderSignInOffered(settings)` in `registrationOffer.ts` answers. It is offered while `access.contestantEditing` is `'locked'` too, and when no type allows the mode, because a sign-in creates nothing: a user who registered with the identity provider, and has no confirmed address yet, always has a way back in.

The button posts `{ "intent": "sign_in" }` to `/api/oidc/authorize`. The route then reads no settings and decides no type: it stores `sign_in` in the `httpOnly` `oidc_intent` cookie, removes any `oidc_entity_type` cookie, and starts the flow as for a registration. A registration removes any `oidc_intent` cookie. Any other value of `intent` answers `400`. On the callback the route reads and deletes `oidc_intent`, skips the matrix check of step 6 below and invokes `identity-callback` with `intent: "sign_in"` and no type. The function signs in only an account that already holds the identity's subject identifier: it invites no account, finds or creates no entity, writes no identity metadata and confirms nothing. An identity with no such account is answered `no_account`, which the error screen shows as its own class. A successful sign-in sets no arrival marker, so the success view shows only what the account still lacks. The cookie only selects: a forged `sign_in` creates nothing, and a forged registration meets the matrix.

## The registration screen

The identity provider is one option of the registration screen, `/contestant/register`, and its panel is a form:

- **One type allowed.** The panel's sentence names the type, and nothing is asked.
- **Several types allowed.** The panel asks "What would you like to register?" with one radio button for each type: "Myself, as a candidate" and "A party or constituency association". No type is chosen on arrival, so nobody registers a party by leaving a default. Continue with none chosen sends nothing and says, under the options, that a choice is needed.

Continue posts the chosen type, and nothing else, to the server route `/api/oidc/authorize`, and keeps its loading form until the browser has left for the provider. When the user comes back to the page with the browser's Back, Continue is available again. The error screen's Try again leads back to this screen with the provider's option open, and the type is chosen again.

## The flow

Every step that handles a token runs on the server: in a SvelteKit server route or in the Edge Function. The browser only starts the flow and follows redirects.

1. **Start.** The route `/api/oidc/authorize` reads the app settings and refuses (`403`, `mode_not_allowed`) a type the registration matrix does not allow for the identity provider; an absent type is taken only when exactly one served type allows it, and a failed settings read is a `503`. The registration screen sends a refusal of the type to the error screen with `mode_not_allowed`, and any other failure with `registration_failed`. The route then signs the `state` for its own origin and project (see [The signed state](#the-signed-state)), takes the callback URL from its configuration, whatever the browser sends (its own origin's `/api/oidc/callback` in `single` mode, the central callback in `host` mode, see [Host mode](#host-mode)), and asks the active provider for an authorization URL:
   - Idura: the server signs the request object with the signing key, and stores the request's `state` and `nonce` in `httpOnly` cookies for ten minutes. The request object also carries a PKCE challenge (`S256`), whose verifier the server derives from the state with a key of `IDENTITY_CALLBACK_SERVER_SECRET` and stores nowhere. The signing key never reaches the browser.

   An unset `IDENTITY_CALLBACK_SERVER_SECRET` or an unusable project-resolution configuration answers 500 and sets no cookie.

   The chosen type is stored in the `httpOnly` `oidc_entity_type` cookie with the same attributes. It only selects which type is registered: every reader checks the matrix again, and the callback deletes it on every path. Beside it, the request's locale is stored in the `httpOnly` `oidc_locale` cookie with the same attributes. The browser then goes to the provider.

2. **Callback.** The provider redirects to the server route `/api/oidc/callback` with an authorization code, or with an error. A request that names no project answers 404 before anything else. The route first reads the `oidc_locale` cookie once and deletes it, on every path; every address it sends the browser to, the error screen's and the Contestant App's root, is in that locale when the project offers it, and otherwise in the request's own. The route then:
   1. maps an error the provider reports to a code first: its cancel to `cancelled`, every other value to `provider_error`. A callback with neither a code nor an error is `missing_code`;
   2. checks the browser-bound proof: the returned `state` must equal the `oidc_state` cookie. Without it, the code is not redeemed (`invalid_state`);
   3. checks the state itself: with `IDENTITY_CALLBACK_SERVER_SECRET` unset it stops with `configuration_error`; otherwise the state must verify under that secret, unexpired, and name this request's own origin and project, or the code is not redeemed (`invalid_state`);
   4. exchanges the code for an ID token at the provider, naming the same callback URL the start named and sending the PKCE verifier (`token_exchange_failed` when that fails);
   5. decrypts and verifies the ID token (below; `invalid_token` when it is rejected), which must be signed with RS256 and carry the `nonce` of the `oidc_nonce` cookie, which the route then deletes;
   6. reads and deletes the `oidc_entity_type` and `oidc_intent` cookies and, for a registration, checks the type against the registration matrix again, over the app settings read as the authorize route reads them and with the same function, `identityProviderEntityType`, so every type is refused while answers are locked: a refused type is `mode_not_allowed`, and a failed settings read `registration_failed`;
   7. invokes the `identity-callback` Edge Function with the ID token, the project the request is served for (`PUBLIC_PROJECT_ID` in `single` mode, the project of the request's host in `host` mode) and the type, or for a sign-in `intent: "sign_in"` and no type, and with the server's secret `IDENTITY_CALLBACK_SERVER_SECRET` in the `x-identity-callback-secret` header. A malformed project is `configuration_error`, and nothing is invoked. The ID token never reaches the browser;
   8. establishes the Supabase session with `verifyOtp` over the sign-in token the function answers with, which stores the session in cookies;
   9. for a registration, sets the `httpOnly` `identity_provider_arrival` cookie for ten minutes, `created` when the function made the account's entity and `existing` when it found one; a sign-in sets none. It then redirects to the Contestant App's root.

   Each failure redirects to the error screen with one closed code (see [The error screen](#the-error-screen)); a failed answer of the function is mapped to one of the same codes.

3. **The address.** At the app root, the protected layout shows the identity provider's success view in place of any page while the account needs it (see [The success view](#the-success-view)). The user gives the address they will sign in with, and the address's confirmation link is mailed. The user goes straight on to the terms of use and the entity's home, with no wait for the link and no password. Until the link is opened, the user signs in with the identity provider.
4. **Confirmation.** The mailed link opens the confirm page, `/<locale>/auth/confirm`, and pressing Continue verifies it: the address becomes the account's sign-in address. An account with a proved address and no password is then asked to set one before any protected page, also when its first sign-in after that is by an emailed sign-in link. Two accounts may wait for the same address; the first to open its link takes it. The other's link then fails, and the login page says that the address is now used by another account: Continue signs out any session the browser holds before the link is verified. When that account signs in again, it is back on the success view asking for an address, told the same. See [The confirm page](/developers-guide/contestant-app/login-and-password-reset#the-confirm-page).

### The signed state

The `state` is signed in both modes. It is a compact JWS, HS256, of the tenant's bare origin, the project's id and a random flow id, with an expiry ten minutes after it is issued, the lifetime of the flow cookies ([`oidcState.ts`](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/server/auth/oidcState.ts)). Its key is derived from `IDENTITY_CALLBACK_SERVER_SECRET` with HKDF-SHA256 (salt `openvaa`, info `oidc-state/v1`), so the secret itself never signs it, and no new secret or variable is needed. The `oidc_state` cookie holds the same string, so the browser binding stays one comparison. An empty secret signs nothing and verifies nothing.

### Host mode

In `host` mode every [tenant host](/developers-guide/configuration/environmental-variables#project-resolution) names one `redirect_uri` to the provider, the central callback on the deployment's [central host](/developers-guide/configuration/environmental-variables#project-resolution), the first entry of `DEPLOYMENT_HOSTS`, with the request's own scheme and port: `https://<central host>/api/oidc/central-callback`. The provider therefore needs one registration for every project ([Deployment § Bank authentication in host mode](/developers-guide/deployment#bank-authentication-in-host-mode)). The code is still exchanged on the tenant host:

1. The tenant's `/api/oidc/authorize` signs the state for its own origin and project and keeps it in its own host-only cookie.
2. The provider sends the browser to the central callback. The central host holds no flow cookie and exchanges nothing: it decides from the state alone, in this order ([`centralRelay.ts`](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/server/auth/centralRelay.ts)):
   - the state must verify under the server's secret; an expired but authentic state passes here, so that the tenant can show its own error screen for it;
   - the state's origin must be a bare origin with the request's own scheme and port, and no credentials, path, query or fragment;
   - its host must not be one of the deployment's own hosts;
   - its host must be a verified host of the state's project, by the same lookup that resolves each request's project. A lookup that cannot be read answers 503.

   It then answers 303 to the tenant's `/api/oidc/callback`, rebuilt from the checked origin and carrying only `code`, `state` and `error`; a provider's `error_description` is never passed on. Every refusal is a bare 400 (or that 503) with no body, and neither answer is cached. Each relay and refusal writes one log line naming the hosts and, once the state verified, its project. The central callback answers 404 in `single` mode, on any host that is not a deployment host, and while `IDENTITY_CALLBACK_SERVER_SECRET` is unset.

3. The tenant's callback runs the steps of [The flow](#the-flow) as in `single` mode: the cookie binding first, then the state's signature, expiry, origin and project, and the exchange with the central callback as the `redirect_uri`, the one the start named.

**What a refused user sees.** A state that was changed, signed with another key or names a host no project holds stops on the central host with the bare 400: there is no error screen there, because the central host has nothing to localise it with. A state that passed the relay but fails the tenant's checks (expired, another origin or project, or a code opened in another browser, which has no matching cookie) lands on the tenant's localized error screen as `invalid_state`.

### Verifying the ID token in the frontend

[`decryptAndVerifyIdToken.ts`](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/api/utils/auth/decryptAndVerifyIdToken.ts) is the one decrypt and verify path in the frontend; the provider's `getIdTokenClaims` calls it.

1. It decrypts the token (a JWE) with the private key from `IDENTITY_PROVIDER_DECRYPTION_JWKS` whose `kid` matches the token's header.
2. It verifies the inner token's signature against the provider's public keys at `IDENTITY_PROVIDER_JWKS_URI`.
3. It requires the audience `PUBLIC_IDENTITY_PROVIDER_CLIENT_ID` and the issuer `IDENTITY_PROVIDER_ISSUER`. A missing audience, issuer, key set or key-set URI is an error, not a skipped check.

The Idura provider module also extracts the token's birth date, and keeps it in memory only. The `identity-callback` Edge Function stores it at every sign-in, in `private.identity_identifiers`, for matching the [official nomination list](/developers-guide/admin-app#the-official-nomination-list). The personal identity code is never read from the token and never stored: the provider's configuration does not name it, the storing function drops one it is given, and the table refuses the kind. A Finnish Trust Network token carries the code all the same, so ask the provider whether your application can be set not to receive it. The birth date is stored readable. No API role can read the table, an administrator's look-up of one account's identifiers is recorded in the audit log, no log line or export holds them, and they are deleted with the account. Which claims are kept is the provider's `identifierProps` in the function's `claimConfig.ts`: a birth date or another identifier. An account that has not signed in since the table was added has none there until it signs in again.

## What `identity-callback` does

[`identity-callback/index.ts`](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/supabase/supabase/functions/identity-callback/index.ts) runs with the secret key, as the `service_role` role. It answers the frontend server alone, and otherwise trusts only the token it verifies.

The function verifies the ID token, then asks the database which entity types the identity provider may register in the project and takes the requested type from that answer, so the matrix described under [What lists a registration mode](/developers-guide/contestant-app/registration#what-lists-a-registration-mode) decides here too. It finds the contestant's account by the token's subject identifier, or creates one on a placeholder address, and finds or creates the contestant's own candidate or party with its editor grant in one transaction, so a failed write leaves nothing behind. It then answers with a sign-in token, and the session the callback establishes already carries the grant. The steps, in order, are under [`identity-callback`](/developers-guide/backend/edge-functions#identity-callback).

Every answer is one closed `result`: `created`, `found`, `no_entity` and, for a sign-in, `signed_in` (`200`) carry the sign-in token, and `refused`, `mode_not_allowed`, `no_account` (`404`, a sign-in with no account), `project_full` (`409`, the project holds as many contestants as it may), `invalid_token`, `bad_request`, `configuration` and `unavailable` (`503`, an outage) carry nothing else. No answer carries a message the function caught.

### What the account's `app_metadata` holds

| Key                    | Value                                        |
| ---------------------- | -------------------------------------------- |
| `identity_provider`    | the provider type, for example `idura-ftn`   |
| `identity_match_prop`  | the claim the account is matched on, `sub`   |
| `identity_match_value` | the provider's persistent subject identifier |

`app_metadata` rides in every access token, and the auth cookies that hold the token can be read by script on the page, so it holds no identity claim beyond the identifier the account is matched on: no personal identity code, no birth date and no name. The entities the identity registered are not in it: each is a row of `private.identity_registrations`, which only the database's own functions read, and the Contestant App learns the registered party from the `organization` key of `get_user_entities`. Every write sends `hetu` and `birthdate` as null, which removes them from an older account that still holds them. An account the identity provider created claims no invitation: `claim_invitations` reads no address for it.

## The success view

The success view, [`IdentityProviderGate.svelte`](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/contestant/gates/IdentityProviderGate.svelte), is the gate `identityProvider` of the protected layout, between the set-password gate and the terms of use (see [The set-password gate](/developers-guide/contestant-app/registration#the-set-password-gate)). It has no address of its own: the layout renders it in place of whatever page was asked for. Its predicate reads the user-level data and two facts of the request, never an entity.

**The address states.** `getBasicUserData` tells each account's address state from the verified user alone, in `addressStateOf` ([`identityProviderAccount.ts`](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/contestant/utils/identityProviderAccount.ts)):

| State     | The account                                                                                           |
| --------- | ----------------------------------------------------------------------------------------------------- |
| `none`    | an identity-provider account that holds only its placeholder and has no address awaiting confirmation |
| `pending` | an identity-provider account that holds only its placeholder, with an address awaiting confirmation   |
| `proved`  | any other account, whose address is its holder's own                                                  |

A pending address that another account has meanwhile taken reads as `none`, so its holder is asked for an address again. The placeholder address is never shown, never sent to a password manager and never handed on as the account's `email`.

**When the view is shown**, any one of three reasons is enough: the address state is `none`; the identity's own party has no name and answers are not locked; or the arrival cookie says `existing` and the account has given an address, which shows the view once.

| Variant                | When                                                      | The view shows                                                                                                      |
| ---------------------- | --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| new                    | `none`, no `existing` arrival                             | "Complete your registration" and the address form; for a party with no name, its name and abbreviation fields first |
| returning, no address  | `none`, arrival `existing`                                | "You have already registered" and the address form                                                                  |
| returning, pending     | `pending`, arrival `existing`                             | the address under "Awaiting confirmation", Send again, Use another email address, and Continue                      |
| returning, proved      | `proved`, arrival `existing`                              | the address under "Your sign-in email address", the advice to sign in with it next time, and Continue               |
| the party's name alone | an address given, the own party unnamed, answers unlocked | the party's name and abbreviation fields                                                                            |

Continue saves through one server endpoint, `/api/contestant/identity-provider` ([`identityProviderRegistration.ts`](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/server/contestant/identityProviderRegistration.ts)). Its intents are `save` (the party's names, the address, or both; the names first, so a later failure leaves them saved), `resend` (the pending address's link again) and `acknowledge` (the arrival cookie cleared). The names are written only to the party the identity registered, as `get_user_entities` names it in its `organization` key, and only while it is unconfirmed. An address another account holds is answered at the address field: "This email address is already used by another account." Any other failure, a placeholder address or a spent limit among them, says only that the details could not be saved. A save that succeeds clears the arrival cookie and reruns the loads, so the terms of use, the entity's home or the requested page replaces the view.

**After the view.** While the address is pending, the first row of the entity's task list on its home is the task of confirming it: a link, with a mail icon and a label that names the address, to the settings page. It is not one of the entity's tasks and closes nothing. The settings page shows the pending address with Send again and "Use another email address", which asks for a new one. Send again is available on arrival; once pressed, it is available again 65 seconds later, as on the "email sent" screen.

## The confirmation mail

The endpoint hands the address to the `confirm-address` operation of the [`account-access`](/developers-guide/backend/edge-functions#account-access) Edge Function, with the user's own access token.

It refuses an account the identity provider did not create, one that already holds its own address, and a project the account registered no entity in, and it limits how often an account and an address may ask. An address that an open invitation of the project holds, or that another account holds, gets no mail. Otherwise the operation leaves the typed address awaiting confirmation on the account and mails it a link to `<origin>/<locale>/auth/confirm?token_hash=…&type=email_change`, on the project's origin ([Edge Functions § The served project](/developers-guide/backend/edge-functions#the-served-project)). The steps, in order, are under [The address confirmation](/developers-guide/backend/edge-functions#the-address-confirmation).

The mail says what opening the link does and tells anyone who did not register to ignore it; it states no name, no duration and no account. Only the newest link works. The typed address becomes the account's only when the link is opened: nothing writes it to the account directly. The recipe relies on the auth service's "Secure email change" setting; without it, confirming the placeholder's side completes the change at once, and the operation puts the placeholder back, mails nothing and answers `refused` (see [Auth settings of a hosted project](/developers-guide/deployment#auth-settings-of-a-hosted-project)).

The auth service itself answers a signed-in account's own address-change request for an address another account holds with `email_exists`, outside these slots, so any signed-in account can learn whether an address has an account; this is accepted as a residual risk, because an account is needed first, nothing can be taken over, and a hosted project limits `/auth/v1/user` requests by address of origin.

## The error screen

Every failure of the flow lands on the error screen, `/contestant/register/identity-provider/error`, with one code in its `error` search parameter. The codes are a closed set in [`oidcError.ts`](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/contestant/utils/oidcError.ts): no value the provider or the function sends passes through. The page's server load maps the code to one of four classes and hands the page the class alone, so the page never shows the code; it is for the operator, on the address bar.

| Code                    | Class       | What failed                                                                                    |
| ----------------------- | ----------- | ---------------------------------------------------------------------------------------------- |
| `cancelled`             | `cancelled` | the user cancelled at the provider                                                             |
| `provider_error`        | `retry`     | the provider answered any other error                                                          |
| `missing_code`          | `retry`     | the callback arrived with neither a code nor an error                                          |
| `invalid_state`         | `retry`     | the browser-bound proof was missing or did not match, or the state was not this host's         |
| `token_exchange_failed` | `retry`     | the code could not be exchanged for a token                                                    |
| `registration_failed`   | `retry`     | `identity-callback` was unavailable or gave no usable answer, or the session could not be made |
| `invalid_token`         | `noRetry`   | the ID token was rejected                                                                      |
| `mode_not_allowed`      | `noRetry`   | the project does not allow registration with the identity provider for the type                |
| `configuration_error`   | `noRetry`   | the server or `identity-callback` is not configured, or the function refused the server        |
| `no_account`            | `noAccount` | a sign-in found no account the identity provider made for this identity                        |
| `project_full`          | `noRetry`   | the project holds as many contestants as it may, so the registration made none                 |

A value that is not a code is shown as `retry`. Each class has its own title and sentence: "Identification cancelled", "Identification did not succeed", "Registration is not possible right now" and "No account found". The first two lead with Try again, and the third with Contact support, because trying again will not help. `noAccount` is "No account found", says that an address the user registered with signs them in instead, and leads with Register, which goes where Try again does; it offers no support. Each class offers support once: in the first two the words "contact support" in the sentence below Try again open the support form with the `identity-provider` code (`ContactSupport` with `sentence` and `action="form"`), and the third has a Contact support button that opens the form with the same code, with no icon (`icon={null}`) and no such sentence. A signed-in visitor is sent to the app root.

## Configuration

Set the variable names below; the values come from the identity provider and from the keys you generate. [`docs/key-generation.md`](https://github.com/OpenVAA/voting-advice-application/blob/main/docs/key-generation.md) describes how to generate the key pairs, how to format them as JWK sets for these variables and which public keys to register with the provider. Never commit the values.

The frontend reads these from the repo-root `.env` (see [Environment variables](/developers-guide/configuration/environmental-variables)):

| Variable                             | Used for                                                                      |
| ------------------------------------ | ----------------------------------------------------------------------------- |
| `PUBLIC_IDENTITY_PROVIDER_TYPE`      | the provider: `idura-ftn`                                                     |
| `PUBLIC_IDENTITY_PROVIDER_CLIENT_ID` | the client id, and the audience of the ID token                               |
| `IDENTITY_PROVIDER_DECRYPTION_JWKS`  | the private keys that decrypt the ID token                                    |
| `IDENTITY_PROVIDER_JWKS_URI`         | the provider's public signing keys                                            |
| `IDENTITY_PROVIDER_ISSUER`           | the expected issuer of the ID token                                           |
| `IDENTITY_CALLBACK_SERVER_SECRET`    | the secret the callback sends to `identity-callback`                          |
| `IDURA_DOMAIN`                       | Idura: the tenant domain                                                      |
| `IDURA_SIGNING_JWKS`                 | Idura: the private key that signs the request object and the client assertion |
| `IDURA_SIGNING_KEY_KID`              | Idura: which key in `IDURA_SIGNING_JWKS` to use                               |

Only the `PUBLIC_` variables reach the browser; the others are read by the server routes only.

The `identity-callback` Edge Function reads its own environment: `IDENTITY_CALLBACK_SERVER_SECRET`, `IDENTITY_PROVIDER_TYPE`, `IDENTITY_PROVIDER_DECRYPTION_JWKS`, `IDENTITY_PROVIDER_JWKS_URI`, `IDENTITY_PROVIDER_CLIENT_ID` and `IDENTITY_PROVIDER_ISSUER`, each required. Locally, its template is [`apps/supabase/supabase/functions/.env.example`](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/supabase/supabase/functions/.env.example); see [Edge Functions](/developers-guide/backend/edge-functions) for how the local runtime reads it. `IDENTITY_PROVIDER_TYPE` and `IDENTITY_PROVIDER_CLIENT_ID` must have the same values as their `PUBLIC_` twins in the root `.env`. To compare the two files by name, run:

```bash
yarn check:env-local
```

`IDENTITY_CALLBACK_SERVER_SECRET` is one random value of at least 32 bytes, for example from `openssl rand -hex 32`, and the frontend server and the function must hold the same value: in a hosted deployment, a private environment variable of the frontend service and a secret of the function. Without it on the frontend server every identification ends on `configuration_error`, and without it on the function the function answers `configuration`. The confirmation mail is sent by `account-access`, which needs its own `SITE_URL` and `SMTP_*` variables.

## Testing

- The identity-provider E2E projects run in every E2E run. `bank-auth` calls `identity-callback` directly with tokens built from committed test keys, and `contestant-identity-provider` walks a browser through the registration screen, a mock OIDC issuer, the callback, the success view, the confirmation mail and the error screen. `tests/scripts/e2e-run.sh` serves the function with a test environment and a secret generated for the run, points the dev server at the mock issuer, and restores the local stack afterwards. The opt-in `PLAYWRIGHT_FRONTEND_HOST_MODE` run serves the frontend in host mode on `*.localhost:5173` and drives the central callback through the mock issuer, which then accepts the central callback alone (the opt-in project `central-bank-id`); see [`tests/README.md`](https://github.com/OpenVAA/voting-advice-application/blob/main/tests/README.md#the-frontend-in-host-mode--an-opt-in-run).
- [`tests/IDURA-TEST-RUNBOOK.md`](https://github.com/OpenVAA/voting-advice-application/blob/main/tests/IDURA-TEST-RUNBOOK.md) walks through a manual end-to-end test against an Idura test tenant. The bank to choose and its credentials are in the table below.

### Test users of the Finnish Trust Network

An Idura test tenant takes test users only. These are the ones Idura publishes for each bank; some banks also show theirs on their sign-in page. The list is Idura's and can change: its source is [Test users](https://docs.idura.app/verify/e-ids/finnish-trust-network/#test-users) in Idura's documentation (read in December 2026).

| Bank or service                   | User name (_Käyttäjätunnus_)    | Password (_Salasana_) | PIN or key code                |
| --------------------------------- | ------------------------------- | --------------------- | ------------------------------ |
| Aktia                             | `12345678`                      | `123456`              | `1234` (_Turvaluku_)           |
| Ålandsbanken                      | `12345678`                      | any digits            | any four digits (_Tunnusluku_) |
| Nordea                            | `DEMOUSER1` to `DEMOUSER11`     | not needed            | not needed                     |
| Oma Säästöpankki                  | `11111111` or `22222222`        | not needed            | not needed                     |
| OP                                | `123456`                        | `1234`                | any four digits (_Avainluku_)  |
| POP Pankki                        | `11111111`                      | not needed            | not needed                     |
| Säästöpankki                      | `11111111`                      | not needed            | not needed                     |
| S-Pankki                          | `12345678`                      | any digits            | any four digits (_Tunnusluku_) |
| Mobiilivarmenne (mobile emulator) | phone number `0401234567`       | not needed            | not needed                     |
| Danske Bank                       | none: your own customer account | your own              | your own                       |
| Hightrust                         | none known                      |                       |                                |

Nordea and Oma Säästöpankki have several users, so use them for a test that needs more than one person. Avoid Danske Bank: it signs in a real customer, whose birth date the application then stores.
