# Environment variables

OpenVAA reads its per-deployment configuration from environment variables. Locally they live in two files: the repo-root `.env` for the frontend and the tooling, and `apps/supabase/supabase/functions/.env` for the Edge Functions. In a deployment they are set in the frontend task's environment and as secrets of the Supabase project (see [Deployment](/developers-guide/deployment)).

Both files are copied from a committed template, and both are ignored by Git. Never commit a `.env` file, and never put a real key into a template.

The variables are grouped below by role. A unit test, `apps/frontend/src/lib/server/startup/environmentReference.test.ts`, fails when a variable of the frontend task's environment list, of the start-up check, of the analytics configuration, of either `constants` module or of the bootstrap script is missing from this page, and when a table or list on this page names a variable that neither that code, an Edge Function nor one of the two `.env.example` templates declares.

## The repo-root `.env`

Create it from the template:

```bash
cp .env.example .env
```

This one file is read by:

- **The frontend.** `apps/frontend/kit.config.js` points SvelteKit's env loader (`env.dir`) at the repository root, so both `$app/env/public` and `$app/env/private` read this file. SvelteKit exposes only `PUBLIC_`-prefixed variables to the browser, so a private key in the same file does not reach the client.
- **The Vite config**, which reads `FRONTEND_PORT` from it. A value set in the shell overrides the file.
- **The seed tool** (`yarn db:seed`) and **the Playwright config**, which both load it.

There is no `apps/frontend/.env`. Its template, `apps/frontend/.env.example`, holds no variables and explains that such a file would not be read; delete one if you have it left over.

The dev server restarts by itself when you edit the root `.env`.

## The Edge Function `.env`

The local Edge runtime does not read the repo-root `.env`. The Edge Functions read `apps/supabase/supabase/functions/.env`:

```bash
cp apps/supabase/supabase/functions/.env.example apps/supabase/supabase/functions/.env
yarn db:stop && yarn db:start
```

A running Edge runtime keeps the environment it started with, so restart the stack after every change. The template lists the variables the functions read: `FUNCTIONS_SECRET_KEY_NAME` and `FUNCTIONS_PUBLISHABLE_KEY_NAME`, both `default` locally, the identity-provider settings, `IDENTITY_CALLBACK_SERVER_SECRET`, `PROJECT_RESOLUTION` and `ADMIN_ORIGIN` (both empty: the local stack runs in single mode), `PUBLIC_PROJECT_ID`, `SITE_URL`, `ASSETS_URL`, the SMTP settings with `MAIL_REPLY_TO`, and the optional `IDENTITY_MATCH_MASK`. The runtime sets `SUPABASE_URL` and the project's API keys itself; see [The Supabase keys](#the-supabase-keys). [Edge Functions](/developers-guide/backend/edge-functions#configuration) shows which function reads which variable.

## Variables that exist twice

Three values are needed by both runtimes. The frontend reads a `PUBLIC_`-prefixed name and the Edge Functions read the same name without the prefix, and the two must hold the same value:

| Frontend                             | Edge Functions                |
| ------------------------------------ | ----------------------------- |
| `PUBLIC_SUPABASE_URL`                | `SUPABASE_URL`                |
| `PUBLIC_IDENTITY_PROVIDER_CLIENT_ID` | `IDENTITY_PROVIDER_CLIENT_ID` |
| `PUBLIC_IDENTITY_PROVIDER_TYPE`      | `IDENTITY_PROVIDER_TYPE`      |

With both files in place, check them:

```bash
yarn check:env-local
```

It compares each pair between the root `.env` and the functions' `.env`, and checks that the functions' `.env` declares every variable the functions require. It prints variable names only, never values. `yarn lint:check` also runs `yarn assert:env-pair-registry`, which fails if a new twin appears in the source without an entry in the pair block of `.env.example`.

No Supabase key is among them.

## The Supabase keys

A Supabase project has two kinds of API key, and no key is a pair between the two runtimes:

- **The publishable key**, `sb_publishable_` followed by its token, acts as the `anon` role. It is public by design: the frontend server and every browser send it, and row-level security decides what it reaches. The root `.env` assigns it once, as `PUBLIC_SUPABASE_PUBLISHABLE_KEY`. Because every page publishes that value, the frontend server refuses to start, and a client refuses to be created, when it holds a secret key or a JWT whose role is `service_role`.
- **The secret key**, `sb_secret_` followed by its token, acts as the `service_role` role and bypasses row-level security. Nothing in the frontend reads it. The root `.env` assigns it once, as `SUPABASE_SECRET_KEY`, for the seed tool, the E2E wrapper and the E2E specs; it has no `PUBLIC_` twin.

Where a stack or a deployment still issues the legacy JWTs, the anon JWT works as `PUBLIC_SUPABASE_PUBLISHABLE_KEY`. In the root `.env`, the service-role JWT does not work as `SUPABASE_SECRET_KEY`, and `scripts/assert-env-names-current.mjs` refuses it: the Edge Functions accept it only when the platform gives them no secret key, so `account-access` would ignore the requests the E2E suite signs with it. The [Bootstrap](#bootstrap) run still accepts a service-role JWT as `SUPABASE_SECRET_KEY`, where a deployment still uses one.

The Edge Functions take their keys from the platform, not from either `.env`; [Edge Functions § Configuration](/developers-guide/backend/edge-functions#configuration) describes how they pick one.

A root `.env` that still assigns `PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` or `SUPABASE_ANON_KEY`, or whose `SUPABASE_SECRET_KEY` holds a JWT, is refused by `scripts/assert-env-names-current.mjs`; [Troubleshooting](/developers-guide/troubleshooting#a-env-line-is-no-longer-read) shows how to fix it.

## Reading variables in the frontend

SvelteKit sees only the variables that [`src/env.ts`](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/env.ts) declares, each read at run time. Two modules hand them to the rest of the app, and every other module imports a `constants` object from one of them:

- [`#lib/utils/constants.ts`](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/utils/constants.ts) reads `$app/env/public`, through `#lib/utils/publicEnv.ts`: the `PUBLIC_` variables, usable anywhere.
- [`#lib/server/constants.ts`](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/server/constants.ts) reads `$app/env/private`, through `#lib/server/privateEnv.ts`: the private variables, usable only on the server.

```ts
import { constants } from '#lib/utils/constants.ts';
const supabaseUrl = constants.PUBLIC_SUPABASE_URL;
```

The project is not read from `constants`. Apart from `src/env.ts`, only `#lib/server/project/resolution.ts` reads `PUBLIC_PROJECT_ID`; other code takes the request's project from `event.locals.projectId` on the server and `page.data.projectId` in the browser.

Both modules turn an unset variable into an empty string and never throw, because they are imported everywhere. The one default is `PUBLIC_IDENTITY_PROVIDER_TYPE`, which falls back to `idura-ftn`. A required value is checked where it is used: the project id by the project resolution, the identity-provider values when bank authentication runs. To add a variable, declare it in `src/env.ts`, add it to the right `constants` module and to `.env.example`.

Because `src/env.ts` declares every variable as dynamic, the values are read when the server starts, not when the app is built. A production container therefore takes its configuration from its task's environment.

The [`.env.example`](https://github.com/OpenVAA/voting-advice-application/blob/main/.env.example) file explains each variable in more detail.

## Where a deployment sets them

The tables below say, for each variable, what it does, who reads it, what happens when it is unset, and where a deployment sets it. On the AWS path described in [Deployment](/developers-guide/deployment), the frontend task receives exactly the variables of [`infra/modules/frontend-service/task-environment.json`](https://github.com/OpenVAA/voting-advice-application/blob/main/infra/modules/frontend-service/task-environment.json), those of bank authentication only when the root sets `identity_provider_type`. An entry whose source is `value` is set in `environment_values` of the root's `terraform.tfvars`; an entry whose source is `parameter` is a SecureString in the AWS parameter store, which the task's execution role reads. `PROJECT_RESOLUTION`, `DEPLOYMENT_HOSTS` and `HOST_HEADER` are the exception: the module sets them when the root sets `tenant_zone`, and the plan fails if `environment_values` names one. With `tenant_zone` set the task receives neither `ORIGIN` nor `PUBLIC_PROJECT_ID`. The Edge Functions read secrets of the Supabase project, which the Supabase Terraform module writes. The bootstrap script reads the operator's shell.

## Required at start

A production server checks these once, before it answers its first request, and refuses to start while one is unset; its error names each unset variable and prints no value. A dev server skips the check. `PUBLIC_PROJECT_ID` and `ORIGIN` are required in `single` mode only; see [Project resolution](#project-resolution).

| Variable                          | What it does                                                                                                                                                                                                                                                                     | Read by                       | When unset                          | Set in a deployment                                             |
| --------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------- | ----------------------------------- | --------------------------------------------------------------- |
| `PUBLIC_SUPABASE_URL`             | The Supabase API URL, the project's API URL as the Supabase dashboard shows it (`http://127.0.0.1:54321` locally).                                                                                                                                                               | The frontend server, browsers | The server refuses                  | Task environment, `value`                                       |
| `PUBLIC_SUPABASE_PUBLISHABLE_KEY` | The project's publishable key, `sb_publishable_` followed by its token, or a legacy anon JWT where a stack still issues one. It is public by design and reaches every browser; a deployment keeps it in the parameter store so an operator sets and rotates it without a commit. | The frontend server, browsers | The server refuses                  | Task environment, `parameter`                                   |
| `PUBLIC_PROJECT_ID`               | The project this deployment serves in `single` mode; see the next section. Unread in `host` mode.                                                                                                                                                                                | See the next section          | The server refuses in `single` mode | Task environment, `value`; a function secret; the bootstrap run |
| `ORIGIN`                          | The public origin of the deployment as a browser sees it, scheme and host with no trailing slash. Without it the server would take each request's origin from headers the client sets; see [Proxy](#proxy). Required in `single` mode; must be unset in `host` mode.             | The frontend server           | The server refuses in `single` mode | Task environment, `value`                                       |

## Project resolution

The frontend server chooses each request's project in one of two modes, set by `PROJECT_RESOLUTION`:

- **`single`**, the default when `PROJECT_RESOLUTION` is unset: every request is served for the one project `PUBLIC_PROJECT_ID` names, and the public origin is `ORIGIN`. A deployment that sets none of the variables below behaves exactly as before.
- **`host`**: each request's project is looked up from its host in `project_domains`. An unknown or unverified host, or the host of an archived project, answers 404. The public origin is the request's own, so `ORIGIN` must be unset and `HOST_HEADER` names the header the deployment's proxy writes the host into. `PUBLIC_PROJECT_ID` is not read.

These pages name the hosts of a `host`-mode deployment as the code does:

- A **deployment host** is any host `DEPLOYMENT_HOSTS` lists. It belongs to no project and serves the Admin App.
- The **central host** is the first of them. It receives the identity provider's callback for every project ([Bank authentication § Host mode](/developers-guide/contestant-app/bank-authentication#host-mode)).
- A **tenant host** is a verified host of one project. It serves that project's Voter App and Contestant App.

`PROTOCOL_HEADER` is left unset in both modes: every request reaches the frontend task over HTTPS, and with no protocol header the server takes `https`. Set it only if a deployment terminates HTTP in front of the server.

| Variable             | What it does                                                                                                                                                                                                                                      | Read by             | When unset                                                                        | Set in a deployment                                    |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------- | --------------------------------------------------------------------------------- | ------------------------------------------------------ |
| `PROJECT_RESOLUTION` | `single` or `host`. Any other value makes the production server refuse to start.                                                                                                                                                                  | The frontend server | `single`                                                                          | Task environment, set by the module from `tenant_zone` |
| `DEPLOYMENT_HOSTS`   | The comma-separated hosts that belong to no project and serve the Admin App, each a bare host name with no scheme, path, wildcard or IPv6 literal. Read in `host` mode only.                                                                      | The frontend server | The server refuses in `host` mode                                                 | Task environment, set by the module from `tenant_zone` |
| `HOST_HEADER`        | The request header the server takes each request's host from, `x-forwarded-host` behind the deployment's CloudFront function. Set it only behind a proxy that overwrites the header: a header a viewer can set lets the viewer choose the origin. | The frontend server | The server refuses in `host` mode; in `single` mode the host is the `Host` header | Task environment, set by the module from `tenant_zone` |

## `PUBLIC_PROJECT_ID`

In `single` mode every query the frontend makes on a project-scoped table is limited to the project named by `PUBLIC_PROJECT_ID`. The variable is mandatory and has no fallback: in this mode, if it is empty, or is not a canonical UUID, a production server refuses to start and names the variable, and a dev server fails every request but the health check and logs a message with the variable and the local default. The local value in `.env.example` is `00000000-0000-0000-0000-000000000001`, the default project that `seed.sql` creates.

Three readers take the same name:

- **The frontend server**, which hands the id of the request's project to the browser with the page. A deployment sets it in the task environment as a `value`.
- **The `account-access`, `contestant-admin`, `limit-notify`, `support-notify` and `mass-mail` Edge Functions**, in single mode. Each serves this project alone: the first two refuse a request for another project, `support-notify` sends no notice for another project's support request, and `mass-mail` gives another project's batch back unsent. A deployment sets it as a secret of the Supabase project; locally the functions' `.env` carries it. `identity-callback` reads no project from its environment: it takes the project the request names.
- **The bootstrap script**, which creates the project and its settings row under this id. See [Bootstrap](#bootstrap).

## Proxy

The production server is SvelteKit's Node adapter. Behind a reverse proxy it must be told the public origin and where to find the client address, or it trusts what the client sends.

| Variable         | What it does                                                                                                                                                | Read by             | When unset                                                                               | Set in a deployment                                    |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------- | ---------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| `ORIGIN`         | The public origin, as in [Required at start](#required-at-start). Must be unset in `host` mode.                                                             | The frontend server | The server refuses to start in `single` mode                                             | Task environment, `value`                              |
| `HOST_HEADER`    | The header the request host is read from in `host` mode; see [Project resolution](#project-resolution).                                                     | The frontend server | The server refuses in `host` mode; in `single` mode the host is the `Host` header        | Task environment, set by the module from `tenant_zone` |
| `ADDRESS_HEADER` | The request header in which the nearest trusted proxy sets the client address, usually `x-forwarded-for` behind a load balancer.                            | The frontend server | The client address is the address of the connection, which behind a proxy is the proxy's | Task environment, `value`                              |
| `XFF_DEPTH`      | The number of trusted proxies in front of the server, counted from the right of the address header. It must equal the number of proxies the deployment has. | The frontend server | `1`                                                                                      | Task environment, `value`                              |

Each proxy appends the address it received the request from to `x-forwarded-for`, so the client's own address is the entry `XFF_DEPTH` places from the right, and every entry to its left is whatever the client chose to send. A depth that is too small resolves a proxy's address as every client's; one that is too large lets a client choose its own address by sending the header itself. On the AWS path two proxies stand in front of the server, CloudFront and then the load balancer, so the root sets `XFF_DEPTH` to `2` and `ADDRESS_HEADER` to `x-forwarded-for`.

Measure the depth on the running deployment rather than counting proxies on paper: switch on `DEPLOYMENT_DIAGNOSTICS`, request `/api/diagnostics` once plainly and once with a client-sent `X-Forwarded-For`, and read the position of your own address counted from the right of the header the server received. The depth is right when it resolves your address in both requests. [Step 9 of the staging AWS runbook](https://github.com/OpenVAA/voting-advice-application/blob/main/infra/envs/staging/aws/README.md#step-9-the-forwarded-headers-the-proxy-depth-and-the-origin-locks) gives the commands and the record of that measurement; switch diagnostics off again afterwards.

## Timeouts

All three are in seconds and are read by the frontend server when it starts.

| Variable             | What it does                                                                                                                                                                                                                                                                                                 | When unset                 | Set in a deployment                     |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------- | --------------------------------------- |
| `KEEP_ALIVE_TIMEOUT` | How long the server keeps an idle connection open. Set it above the load balancer's idle timeout, so the load balancer, not the server, closes idle connections.                                                                                                                                             | Node's default, 5 seconds  | Task environment, `value` (`65` on AWS) |
| `HEADERS_TIMEOUT`    | How long the server waits for a request's headers. Set it above `KEEP_ALIVE_TIMEOUT`, so a reused connection is never cut while its next request is arriving.                                                                                                                                                | Node's default, 60 seconds | Task environment, `value` (`66` on AWS) |
| `SHUTDOWN_TIMEOUT`   | How long the server waits for requests in flight after a stop signal before it exits. Set it at least 15 seconds below the container's stop timeout: after the drain the server forwards its queued analytics in one call, with a 10-second timeout, and exits by itself at most 11 seconds after the drain. | `30`                       | Task environment, `value` (`25` on AWS) |

## Request size

The frontend server reads this when it starts.

| Variable          | What it does                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | When unset                                                  | Set in a deployment                      |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------- | ---------------------------------------- |
| `BODY_SIZE_LIMIT` | The largest request body the server accepts, in bytes or with a `K`, `M` or `G` suffix. The Admin App's imports post what they read of a file as JSON, at most just under 16 MiB, and its branding editor posts forms of up to about 10.25 MiB without language images, which the default refuses; `16M` covers both. A branding save with many large language images can exceed the limit and is then refused. It is a ceiling for the Commands marked `large`: the Admin App's imports and uploads of images and fonts, and the Contestant App's saves of answers and properties, which may carry an image. A server hook holds every other POST, PUT or PATCH to 512K, and refuses one sent without a `Content-Length`, with 413. | `16M` in the frontend image; elsewhere 512K, adapter-node's | Task environment, `value` (`16M` on AWS) |

## Analytics

The frontend server reads these when it starts; none is `PUBLIC_`, so none reaches the browser. [Analytics](/developers-guide/configuration/analytics) describes the relay, the events, the privacy mechanism and the checklist a deployer works through before turning analytics on.

| Variable                           | What it does                                                                                                                                                                                                                                                                                        | When unset                                       | Set in a deployment           |
| ---------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------ | ----------------------------- |
| `ANALYTICS_PROVIDER`               | Where events go: `none` keeps nothing, `log` writes one line per event, `posthog` forwards to PostHog.                                                                                                                                                                                              | `none`                                           | Task environment, `value`     |
| `ANALYTICS_CONSENT_MODE`           | Whether events wait for the voter's consent, `gated` or `free`. Whether consent is needed is for the deployer to determine.                                                                                                                                                                         | `gated`                                          | Task environment, `value`     |
| `ANALYTICS_VISIT_ID_MODE`          | How a visit is identified across events, `memory` or `none`.                                                                                                                                                                                                                                        | `memory`                                         | Task environment, `value`     |
| `ANALYTICS_POSTHOG_KEY`            | The PostHog project key events are forwarded with. It is a secret, read only when `ANALYTICS_PROVIDER` is `posthog`.                                                                                                                                                                                | With `posthog` the server refuses to start       | Task environment, `parameter` |
| `ANALYTICS_POSTHOG_HOST`           | The PostHog host events are forwarded to, an `https` origin.                                                                                                                                                                                                                                        | The PostHog EU cloud, `https://eu.i.posthog.com` | Task environment, `value`     |
| `ANALYTICS_FLUSH_INTERVAL_MS`      | How often queued events are handed to the provider, in milliseconds, an integer from 500 to 600000. An invalid value refuses start and names the variable.                                                                                                                                          | `2000`                                           | Task environment, `value`     |
| `ANALYTICS_RESEARCH_PRIOR_CONSENT` | `true` takes a research `trackingId` as a consent given beforehand: its holder is not asked and the identifier goes with their events. Only for a research prototype whose participants gave explicit, recorded consent; see [Analytics](/developers-guide/configuration/analytics#research-hooks). | `false`                                          | Task environment, `value`     |

`ANALYTICS_CONSENT_MODE` and `ANALYTICS_VISIT_ID_MODE` are the deployment's defaults. A project that stores `analytics.consentMode` or `analytics.visitIdMode` in its [app settings](/developers-guide/configuration/app-settings) uses its own value instead, and a project that stores `analytics.enabled` as `false` sends nothing to the provider, whatever the provider is. A project cannot turn analytics on where `ANALYTICS_PROVIDER` is `none`. See [Per-project settings](/developers-guide/configuration/analytics#per-project-settings).

## Logging and diagnostics

| Variable                 | What it does                                                                                                                                                                                                                            | Read by                              | When unset                                               | Set in a deployment                        |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------ | -------------------------------------------------------- | ------------------------------------------ |
| `PUBLIC_LOG_LEVEL`       | The minimum log level, one of `debug`, `info`, `warn` and `error`. Any other value, `silent` included, logs one error and falls back.                                                                                                   | The frontend server, browsers        | `warn`, or `debug` in a dev build or with `PUBLIC_DEBUG` | Task environment, `value`                  |
| `PUBLIC_DEBUG`           | When `true`, makes `debug` the default log level.                                                                                                                                                                                       | The frontend server, browsers        | Off                                                      | Not set                                    |
| `DEPLOYMENT_DIAGNOSTICS` | When `true`, switches on `/api/diagnostics`, which reports the resolved origin, the resolved client address and the forwarding headers of the caller's own request, and logs nothing. Set it only while a proxy setup is being checked. | The frontend server, at each request | The route answers 404                                    | Task environment, `value` (`false` on AWS) |

## Connected programs

| Variable                    | What it does                                                                                                                                                                                                                                                                                                 | Read by                                           | When unset                                                                                     | Set in a deployment                                                                       |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------- | ---------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| `CONNECTED_PROGRAMS`        | When `true`, serves the Admin App's [connected programs](/developers-guide/admin-app#connected-programs) page, on which an administrator allows another program to act for them, serves the documents that tell a program where to sign in, and lets the `/api/ext` endpoints accept such a program's token. | The frontend server, at each request              | The page answers 404, the menu does not link to it, and the endpoints refuse a program's token | Task environment, `value`, only with Supabase Auth's OAuth server on                      |
| `CONNECTED_PROGRAMS_SECRET` | Proves to the database that a connected program's request comes through this server. The database holds its SHA-256, which the [bootstrap](#bootstrap) writes from the same variable. At least 32 characters: generate one random value per deployment, for example with `openssl rand -hex 32`.             | The frontend server, at each request of a program | With `CONNECTED_PROGRAMS` on, a production server refuses to start; otherwise nothing needs it | Task environment, `parameter`, part of the task only while `CONNECTED_PROGRAMS` is `true` |

## Identity provider

[Bank authentication](/developers-guide/contestant-app/bank-authentication) describes the flow, and [`docs/key-generation.md`](https://github.com/OpenVAA/voting-advice-application/blob/main/docs/key-generation.md) explains how to make the keys. The `PUBLIC_` and private variables are read by the frontend server, the `PUBLIC_` ones by browsers too, and the un-prefixed twins by `identity-callback` from its secrets.

- `PUBLIC_IDENTITY_PROVIDER_TYPE`, `IDENTITY_PROVIDER_TYPE`: `idura-ftn`, the one provider implemented. Unset, the frontend falls back to `idura-ftn`; any other value is refused. Signicat must be configured separately (see [Bank authentication](/developers-guide/contestant-app/bank-authentication)).
- `PUBLIC_IDENTITY_PROVIDER_CLIENT_ID`, `IDENTITY_PROVIDER_CLIENT_ID`: the client id at the provider. `identity-callback` checks it as the token's audience.
- `IDENTITY_PROVIDER_DECRYPTION_JWKS`, `IDENTITY_PROVIDER_JWKS_URI`, `IDENTITY_PROVIDER_ISSUER`: the private decryption keys, the provider's key-set URL and its issuer.
- For Idura: `IDURA_DOMAIN`, `IDURA_SIGNING_JWKS`, `IDURA_SIGNING_KEY_KID`.
- `IDENTITY_CALLBACK_SERVER_SECRET`: the secret the frontend server sends to `identity-callback` in the `x-identity-callback-secret` header. The function refuses every request without it. Generate one random value of at least 32 bytes per deployment (for example `openssl rand -hex 32`) and set the same value for the frontend server and as a secret of the function; locally, in the root `.env` and in the functions' `.env`. It is not a `PUBLIC_` variable and never reaches a browser. Without it, bank authentication ends on the error screen with `configuration_error`, and the visits to the Voter App are not counted against a project's plan: `voter-session` takes the same header. The E2E wrapper generates its own for each run.

On the AWS path these are off until the AWS root sets `identity_provider_type` and the Supabase root sets `identity_provider`; [Deployment § Identity provider settings](/developers-guide/deployment#identity-provider-settings) gives the steps. The task then receives the selected provider's variables: the private keys, `IDENTITY_CALLBACK_SERVER_SECRET` and the client secret as `parameter` entries, the rest as `value` entries, and `PUBLIC_IDENTITY_PROVIDER_TYPE` from `identity_provider_type`. The Supabase module sends `identity-callback` its six: `IDENTITY_PROVIDER_TYPE`, `IDENTITY_PROVIDER_CLIENT_ID`, `IDENTITY_PROVIDER_JWKS_URI`, `IDENTITY_PROVIDER_ISSUER`, `IDENTITY_PROVIDER_DECRYPTION_JWKS` and `IDENTITY_CALLBACK_SERVER_SECRET`.

## Edge Functions

The functions read these from the secrets of the Supabase project, which the Supabase Terraform module writes, and locally from their own `.env`. The root `.env` carries some of them too, for serving a function directly against the root file, as the comments in `.env.example` describe.

- `PROJECT_RESOLUTION`: the functions' mode, read by `account-access`, `contestant-admin`, `limit-notify`, `support-notify` and `mass-mail`. Unset, empty or `single`, they serve the one project `PUBLIC_PROJECT_ID` names; `host`, every project with a verified primary host, each on its own origin. Any other value answers every request of the four that reaches the decision with HTTP 500. The Supabase module sends `host` exactly when the root sets `tenant_zone`, the rule the frontend task follows. See [Edge Functions § The served project](/developers-guide/backend/edge-functions#the-served-project).
- `PUBLIC_PROJECT_ID`: the one project the five serve in single mode; unread in host mode. See [`PUBLIC_PROJECT_ID`](#public_project_id).
- `ADMIN_ORIGIN`: in host mode, the origin of the central host the Admin App is served on, where an Admin App link, the link of a support notice included, starts; required in host mode, unread in single mode. The module sends `https://<central_host_label>.<tenant_zone>` with `PROJECT_RESOLUTION=host`; locally it would be `http://admin.localhost:5173`.
- `SITE_URL`: the deployment's public origin, required in both modes by every operation but the Admin App recovery that names no project and, in host mode, the mail of an invitation to the Admin App. In single mode every link starts with it; in host mode it gives a tenant host's origin its scheme and port. There is no fallback. The module sets it to the deployment's public origin.
- `ASSETS_URL`: the browser-facing origin of the Supabase API, on which `account-access` and `contestant-admin` build the public URL of the project's logo in the sign-in and recovery mails; see [Email § Branded mail](/developers-guide/backend/email#branded-mail). It must be a bare `http` or `https` origin. There is no fallback: without a valid value the mails go out without the logo. Locally it is `http://127.0.0.1:54321`, the same value as the frontend's `PUBLIC_SUPABASE_URL`, and the E2E wrapper takes that value from the root `.env`; it is not `SUPABASE_URL`, which inside the Edge runtime names an internal gateway. It is one for the whole deployment, because every project's files are in the same Storage. The module sets it to the Supabase project's own API origin, `https://<ref>.supabase.co`, or to the root's `assets_url` when that is set.
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_FROM`: the mail server and sender that the five use (the local email testing server in the template). Each is required; a function without one refuses to send. `SMTP_FROM` is the one sender address of every project. A project's display name for it is not an environment variable: it is stored in the project's settings as `mail.senderName` (see [App settings](/developers-guide/configuration/app-settings)), answered by `account_access_mail_settings` with the project's other mail settings, and set on every mail of the project; see [Email § Sender and reply-to](/developers-guide/backend/email#sender-and-reply-to).
- `MAIL_REPLY_TO`, optional: the deployment's default contact, the Reply-To of a mail of a project that has no explicit contact (never of a support notice); set it to the static `admin.email`. Unset, such a mail has no Reply-To. The module sends it from the Supabase root's input `mail_reply_to`.
- `SMTP_USER`, `SMTP_PASS`: the mail server's user name and password, sent when set.
- `FUNCTIONS_SECRET_KEY_NAME`, `FUNCTIONS_PUBLISHABLE_KEY_NAME`: the names of the secret key and the publishable key the functions read, `default` unless a key rotation sets another. Every function reads the first; `account-access` and `contestant-admin` also read the second. See [Edge Functions § Configuration](/developers-guide/backend/edge-functions#configuration).
- `DAILY_MAIL_ALLOWANCE`, optional: the most mails one project can send to many people within 24 hours, a whole number, 10000 when unset. `contestant-admin` reads it. A project's plan can lower it for that project (`daily_mails`), and an account's `max_daily_mails` limits all its projects together beside it. Keep it under the mail provider's daily quota, which every project and the sign-in mails share. The module sends it from the Supabase root's input `daily_mail_allowance`. See [Email § Mass mail](/developers-guide/backend/email#mass-mail).
- `IDENTITY_MATCH_MASK`, optional: the mask under which `contestant-admin` shows a matched identifier. Unset, it uses its default mask. See [Edge Functions § Configuration](/developers-guide/backend/edge-functions#configuration).

## Bootstrap

`infra/scripts/bootstrap.sql` writes the rows a deployment needs that no migration can write: the account, the project and its settings row, the storage configuration and the deployment settings. The operator runs it with `psql` from a shell that exports these variables; it connects through the libpq variables `PGHOST`, `PGPORT`, `PGUSER`, `PGDATABASE` and `PGPASSWORD`, and no value is given on the command line. A value that is empty or holds only whitespace counts as not set, and a required one that is not set ends the run with status 3 before anything is written.

The script runs two steps in one transaction, and each is a script of its own that can be run the same way: `infra/scripts/bootstrap-deployment.sql` writes the account, the storage configuration and the deployment settings, and `infra/scripts/bootstrap-project.sql` creates the project. The project step reads `PUBLIC_PROJECT_ID`, `BOOTSTRAP_PROJECT_NAME`, `BOOTSTRAP_DEFAULT_LOCALE`, `BOOTSTRAP_OPEN_FOR_VOTERS`, `BOOTSTRAP_PROJECT_LOCALES`, `BOOTSTRAP_PROJECT_SUBDOMAIN` and `BOOTSTRAP_PROJECT_DOMAIN`; the deployment step reads the others.

| Variable                                 | Required | When unset        | What it does                                                                                                                                                                                                                                                                                                                                                                                                          |
| ---------------------------------------- | -------- | ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `PUBLIC_PROJECT_ID`                      | yes      | The run stops     | The project's id, the same value the frontend is scoped to.                                                                                                                                                                                                                                                                                                                                                           |
| `BOOTSTRAP_STORAGE_URL`                  | yes      | The run stops     | The address the database uses to reach the Storage API: on a hosted project the project's own URL, on a local stack the gateway's address inside Docker.                                                                                                                                                                                                                                                              |
| `SUPABASE_SECRET_KEY`                    | yes      | The run stops     | The project's secret key, or a legacy service-role JWT where a deployment still uses one, which the storage cleanup triggers send to the Storage API. A shell that sets only `SUPABASE_SERVICE_ROLE_KEY` is refused.                                                                                                                                                                                                  |
| `BOOTSTRAP_BEHIND_CLOUDFLARE`            | yes      | The run stops     | `true` when every request reaches the API through Cloudflare, otherwise `false`. A hosted Supabase project sets `true`.                                                                                                                                                                                                                                                                                               |
| `BOOTSTRAP_ACCOUNT_NAME`                 | no       | `Default Account` | The account's name.                                                                                                                                                                                                                                                                                                                                                                                                   |
| `BOOTSTRAP_PROJECT_NAME`                 | no       | `Default Project` | The project's name.                                                                                                                                                                                                                                                                                                                                                                                                   |
| `BOOTSTRAP_DEFAULT_LOCALE`               | no       | `en`              | The project's default locale, served without a URL prefix: any locale of `supportedLocales` the project offers. It is written only when the project is created and can be changed at run time.                                                                                                                                                                                                                        |
| `BOOTSTRAP_OPEN_FOR_VOTERS`              | no       | `false`           | Whether the project opens for voters when it is created. A project that exists already keeps its value.                                                                                                                                                                                                                                                                                                               |
| `BOOTSTRAP_CANDIDATE_REGISTRATION_MODES` | no       | The current value | A comma-separated list of the modes by which a candidate may claim an invitation in a project created from now on: any of `identity_provider`, `email` and `code`; none on a new database. It sets the deployment's default for new projects, and a project that exists keeps its own settings.                                                                                                                       |
| `BOOTSTRAP_ACCESS_CALLER_MAX`            | no       | The current value | The requests one caller may make per project per ten minutes to `check-code`, `request-link` and `request-recovery` together, a whole number from 1 to 999999999; 30 on a new database. A malformed value ends the run with status 3. See [The per-caller limit of account-access](/developers-guide/deployment#the-per-caller-limit-of-account-access).                                                              |
| `BOOTSTRAP_ADMIN_SECOND_FACTOR`          | no       | The current value | Whose administrative access needs a second factor at sign-in: `all`, every administrator, or `global`, the holders of a global grant alone; `all` on a new database. An administrator who has set up a second factor is asked for it under either.                                                                                                                                                                    |
| `BOOTSTRAP_TENANT_ZONE`                  | no       | The current value | The host under which each project of a multi-project deployment gets a subdomain, in lower case; none on a new database. A deployment with one project sets none.                                                                                                                                                                                                                                                     |
| `BOOTSTRAP_RESERVED_SUBDOMAINS`          | no       | The current value | A comma-separated list of the labels under the tenant zone that no project may take; empty on a new database. It must name the label of every deployment host inside the zone unless that label is one of `www`, `admin`, `auth`, `api`, `origin` and `mail`, which are reserved in every deployment.                                                                                                                 |
| `BOOTSTRAP_SUPPORTED_LOCALES`            | no       | The current value | A comma-separated list of the `code`s in the deployment's `supportedLocales`, such as `en,fi,sv`. The database then refuses any other locale for a project, and a question or category published in a project that offers every supported locale must be complete in each of them. While no list is stored, neither is checked.                                                                                       |
| `CONNECTED_PROGRAMS_SECRET`              | no       | The current value | The secret of [connected programs](#connected-programs), at least 32 characters, of which `private.deployment_settings.program_secret_hash` holds the SHA-256; none on a new database, so every program is refused. A shorter one ends the run with status 3. A new secret holds at once, so programs are refused until the frontend server runs with it too.                                                         |
| `BOOTSTRAP_PROJECT_LOCALES`              | no       | No subset         | A comma-separated list of the locale codes the project offers, which must hold its default locale. Without it the project offers every supported locale. A project that exists already keeps its value.                                                                                                                                                                                                               |
| `BOOTSTRAP_PROJECT_SUBDOMAIN`            | no       | No subdomain      | One DNS label under the tenant zone. An existing project's own row and settings are left as they are. With `BOOTSTRAP_PROJECT_SUBDOMAIN` set, a project that has no subdomain yet is given that host as its primary one, in place of an earlier primary; a project that has one keeps its hosts. A reserved label, a label another project holds and a deployment with no tenant zone each end the run with status 3. |
| `BOOTSTRAP_PROJECT_DOMAIN`               | no       | No domain         | One lower-case host outside the tenant zone that the project is served at, such as the deployment's own `domain`, which host mode answers with 404 until it is registered. It is written as a verified host, and is the primary one only when the project has no other. A malformed host, a host under the tenant zone and a host another project holds each end the run with status 3.                               |

`SUPABASE_SECRET_KEY` bypasses row-level security, as the legacy service-role key does. It belongs to the bootstrap run and the Supabase project only: never set it on the frontend service or in its task environment, where `taskEnvironment.test.ts` refuses any name containing `SUPABASE_SECRET_KEY` or `SERVICE_ROLE`. Nothing in the frontend reads it, and it has no `PUBLIC_` twin. Locally the seed tool, the E2E wrapper script and the bank-auth E2E specs read it from the root `.env`.

## Admin app

The [Admin app](/developers-guide/admin-app)'s LLM features read these on the frontend server. None is in the AWS task environment.

- `LLM_PROVIDER`: `bedrock` (the default) or `openai`. Any other value makes a job fail, naming the variable.
- `LLM_MODEL`: the model, as the provider names it. Unset, `eu.anthropic.claude-haiku-5-5` on Amazon Bedrock, an EU inference profile, and `gpt-4o-mini` on OpenAI.
- `LLM_BEDROCK_REGION`: the AWS Region Bedrock requests are sent to, `eu-north-1` when unset. The server signs them with its own AWS credentials (a task role, a profile or the standard AWS variables); there is no key to set.
- `LLM_JOB_TOKEN_BUDGET`: the most tokens, input and output together, one job may use, 2,000,000 when unset. A job that reaches it stops with an error and keeps what it has saved. Any value but a positive whole number makes a job fail, naming the variable.
- `LLM_OPENAI_API_KEY`: the API key for OpenAI, read only when `LLM_PROVIDER` is `openai`. A job fails without it.

## Local only

These are read by the development tooling and set in the root `.env`; no deployment sets them.

- `FRONTEND_PORT`: the dev server port (5173 in the template).
- `SUPABASE_URL`: the un-prefixed twin of `PUBLIC_SUPABASE_URL`, which the local Edge runtime sets for the functions itself. The seed tool uses `SUPABASE_URL`, falling back to `PUBLIC_SUPABASE_URL`.
- `SUPABASE_SECRET_KEY`: the local stack's secret key, which `supabase status -o env` prints, read by the seed tool, the E2E wrapper script and the E2E specs. It bypasses row-level security; see [Bootstrap](#bootstrap).
- `E2E_PROJECT_ID`: commented out in the template. The E2E harness reads it to override the project its suite owns, `00000000-0000-0000-0000-0000000000e2`. Keep it commented out, as the template says.

For the local stack, `yarn workspace @openvaa/supabase supabase status -o env` prints the keys (see [Quick start](/developers-guide/quick-start)).

## Settings that are not environment variables

The feedback rate limit's Cloudflare trust, `private.deployment_settings.behind_cloudflare`, is a database setting, which the bootstrap script writes from `BOOTSTRAP_BEHIND_CLOUDFLARE`. See [Feedback rate limit and Cloudflare](/developers-guide/deployment#feedback-rate-limit-and-cloudflare). The per-caller limit of `account-access`, `private.deployment_settings.access_caller_max`, is one too, which the bootstrap script writes from `BOOTSTRAP_ACCESS_CALLER_MAX` when it is set.

The tenant zone, the reserved subdomain labels and the default registration modes of a new project are `private.deployment_settings` values too (`tenant_zone`, `reserved_subdomains`, `default_served_entity_types`), which the bootstrap's deployment step writes, each when its variable is set; see [Bootstrap](#bootstrap).
