# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Overview

OpenVAA is a framework for building Voting Advice Applications (VAAs). It's a monorepo containing frontend (SvelteKit), backend (Supabase), and shared packages for matching algorithms, filters, and data management.

## Development Commands

### Setup

```bash
yarn install                    # Install all workspace dependencies
yarn dev                        # Full stack: start local Supabase + package watcher + Vite dev server
yarn db:stop                    # Stop local Supabase
yarn db:reset                   # Reset the database only (drops + recreates from migrations + seed.sql)
yarn db:status                  # Show Supabase service status
```

### Building

```bash
yarn build                     # Build all packages (Turborepo - cached, parallel)
yarn build --filter=@openvaa/core  # Build a specific package and its dependencies
```

Turborepo handles dependency ordering and caching automatically. Second builds with no changes complete in under 5 seconds.

### Testing

```bash
yarn test:unit                 # Run all unit tests (vitest)
yarn test:unit:watch          # Run unit tests in watch mode
yarn playwright install       # Install Playwright browsers

# One preflight-confirmed E2E run. The wrapper starts Supabase, serves `identity-callback` with the
# identity provider's test environment, starts the dev server itself on the project the suite seeds
# with that environment, restores the shared stack at its end (exit 9 if it cannot), and writes every
# artifact of the run into --run-dir.
tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/<name> --no-db-reset

# The same specs against a server you started yourself. That server MUST be scoped to the
# project the suite seeds, or the preflight aborts the run and names both ids. Without the identity
# provider's test environment, which only the wrapper prepares, the `bank-auth` and
# `contestant-identity-provider` projects fail, and without the wrapper's E2E_DEVSERVER_LOG (the
# dev server log's path) the `client-error-reporting` project fails.
yarn test:e2e                 # Run Playwright E2E tests; EXCLUDES the @probe specs
yarn test:e2e:deployed        # Read-mostly smoke of a deployed URL; needs SMOKE_EXPECTED_SHA. See tests/README.md § Deployed smoke run
```

`PLAYWRIGHT_FRONTEND_HOST_MODE=1` (with `FRONTEND_PORT=5173` and a named `--project`) makes the wrapper serve the frontend in host mode on `*.localhost:5173` — the suite project on `e2e.localhost`, the central host `admin.localhost`, under a run-local `tenant_zone = 'localhost'` it restores — for the opt-in projects `central-bank-id`, `central-recovery` (with `PLAYWRIGHT_EDGE_HOST_MODE=1` too), `admin-across-hosts` (both flags), `two-project-isolation` (both flags, its own two projects on `two-project-a.localhost` and `two-project-b.localhost`) and `downstream-e2e` (both flags, only where `instance/e2e/` exists); `env-posture.txt` records `frontend_mode=`. See `tests/README.md` § The frontend in host mode.

#### E2E Hard Rule (cardinal failure)

> **Failing E2E tests are a CARDINAL FAILURE. No task may proceed, complete, or be marked done while any E2E test is failing — the tests must pass first, full stop.**

- **No "known-flaky" exemptions.** There is no such thing as an acceptable flaky test in this project. A test that fails intermittently is a real defect (in the test or the code) and MUST be ironed out — not skipped, retried-until-green, or annotated as flaky. Diagnose the root cause and fix it.
- **Prefer E2E for interim verification.** When checking work-in-progress results, prefer running the E2E suite over ad-hoc manual checks.
- **Within a phase, targeted runs; the full suite at the phase's end (operator ruling, 2026-11-09).** A full run takes about 18 minutes, so plans inside a phase make no full run, neither a held full control nor a per-plan close. A plan's browser proof is its one-project runs (each new or rewritten test red first, then green) plus one targeted green run after its last code commit (one `tests/scripts/e2e-run.sh ... --project <p>` run per project: the wrapper keeps only its last `--project`). That run covers every project whose spec or fixture the plan adds, renames or changes, and every project whose tests drive a route or helper the plan's source change serves. Each plan records its project test-count deltas and title pins against the last full run. The phase's final plan, or its verification when no plan does, makes one complete full-suite run and judges it against that last full run with the summed deltas. A planner writes plans this way; plan rules written before this ruling are read through it. Nothing else is relaxed: a red or "did not run" test in a targeted run blocks the plan exactly as in a full run.
- A "did not run" E2E test counts as a failure (e.g. cascade failures from an upstream dependency), not a pass.
- **A void run is neither a pass nor a failure — it is not evidence.** `tests/scripts/e2e-run.sh` runs a wall-clock heartbeat and, when the host was suspended during the run, exits with status **8** and writes `VOID-host-suspend.txt` into the run directory. The timeouts and "did not run" tests inside such a run say nothing about the tree, so they are not diagnosed and not counted. Keep the directory and make the run again under a new `--run-dir`; the criterion is met only by a complete run that is green. Void is decided by the wrapper's marker alone, never by judgment: a red run with no marker is a failure under every rule above, and "the host was probably busy" is not a void. Sleeps shorter than the heartbeat's 3-second threshold go undetected, so `pmset -g log` is still the check when a red run has no marker and no other cause.

#### E2E preflight (served-application gate)

Every E2E run begins with a preflight in Playwright's global setup. It aborts the run with exit 1 before any spec body executes, and there is no flag and no environment variable that skips it.

- **What it asserts:** that the served application's own HTTP response proves the page under test came from **this** checkout — the server must serve, and echo back, this working tree's absolute path via Vite's `/@fs` endpoint — not merely that something answered on the port.
- **What it asserts second:** that the served application queries the same project the harness seeds. The server publishes its configured project id on the HTML root, and global setup compares it with the id the suite owns; a disagreement, an absent attribute or an unsubstituted placeholder each abort the run naming both ids. Without it, a server on the wrong project produces a wall of assertion failures about missing content and no line naming the cause.
- **In a frontend host-mode run** (`PLAYWRIGHT_FRONTEND_HOST_MODE`), it also proves that the host decides the project: the database maps the run's tenant host to the suite project (read before the checkout clause, since a correct host-mode server answers 404 on an unmapped host), the server serves that project there, and a host no project holds and the central host's `/` each answer 404; any failure aborts naming the observed id, the expected id and the database's answer.
- **Alternate port:** `FRONTEND_PORT` is the escape hatch, in two working forms. Put `FRONTEND_PORT=<port>` in the root `.env` for a persistent alternate port used by both the dev server and the suite, or prefix a single command (`FRONTEND_PORT=5273 yarn dev`) for a one-off override, which wins over the file.
- **`strictPort`:** `yarn dev` now fails loudly (`Error: Port <port> is already in use`) instead of quietly moving to the next port. That closes same-address drift — the mechanism behind the original incident. It does **not** close a wildcard shadow-bind, where another process holds `*:<port>` and our server still binds `[::1]:<port>` without a bind error (measured); that case is what the preflight catches.

See [`tests/README.md`](/tests/README.md) § Run for the fuller treatment, including how to read a preflight failure message field by field.

### Linting & Formatting

```bash
yarn lint:check               # Check linting without fixing
yarn lint:fix                 # Fix linting issues
yarn format:check             # Check formatting without fixing
yarn format                   # Format all files with Prettier
```

### Running Individual Workspaces

```bash
yarn workspace @openvaa/frontend dev
```

### Database & Stack Commands

**Harmonised naming:** `db:*` scripts touch **only the database/Supabase**; `dev:*` scripts drive the **full stack** (DB + shared-package watcher + frontend). There are no `supabase:*` scripts and no deprecated `dev:*` aliases — those were removed at v2.10 close.

```bash
# --- Database only (Supabase + dev-seed; never touches the vite cache or frontend) ---
yarn db:start                 # Start local Supabase (Postgres, Auth, Storage, Edge Functions, Mailpit)
yarn db:stop                  # Stop local Supabase
yarn db:status                # Show Supabase service status
yarn db:reset                 # Reset the DB only: ensure Supabase is up, then `supabase db reset` (migrations + seed.sql)
yarn db:reset-with-data       # db:reset, then db:seed --template default
yarn db:seed                  # Run @openvaa/dev-seed (accepts --template <name>, --seed <int>, --external-id-prefix <str>)
yarn db:seed:default          # db:seed --template default
yarn db:seed:teardown         # Remove all seed_-prefixed rows + portraits
yarn db:types                 # Regenerate TypeScript types from schema
yarn db:lint:sql              # Lint the APPLIED database, not the migration files: `supabase db lint --schema public --fail-on warning` (plpgsql_check) + the two Splinter-derived advisors in apps/supabase/scripts/lint-schema.mjs. Both halves need a running local Postgres (lint-schema.mjs connects to DATABASE_URL, default 127.0.0.1:54322), so `yarn db:start` first — in CI too

# --- Full stack (DB + watcher + frontend) ---
yarn dev                      # Start Supabase + package watcher + Vite dev server
yarn dev:clean                # Wipe apps/frontend/.svelte-kit + apps/frontend/node_modules/.vite (vite-cache reset)
yarn dev:reset                # db:reset, then launch the full stack (yarn dev)
yarn dev:reset-with-data      # db:reset-with-data, then launch the full stack (yarn dev)

# --- A stack of this checkout's own ---
yarn stack:slot set <1-9>     # this checkout gets stack openvaa-local-s<N> on ports 54320+100N…; stop its current stack first
yarn stack:slot show          # the slot's stack name (Supabase project_id), ports and addresses
yarn stack:slot clear         # back to the shared stack
```

**Stack slots.** Without a slot, every checkout on the host (the main repository and each worktree) drives one shared stack, `openvaa-local`, and a stack command in one of them — an E2E run's closing restart included — interrupts the others. A slot is per checkout, kept in the gitignored `.stack-slot`; the scripts above and `tests/scripts/e2e-run.sh` honour it by themselves, and it also moves the dev server's and the E2E wrapper's ports by 10 per slot. A bare `supabase` or `psql` command does not: prefix it with `scripts/stack-slot.sh exec`. See `apps/supabase/README.md` § _Local ports_.

### Single Test Development

For packages (packages/\*\*):

```bash
cd packages/matching
yarn test:unit                # Run tests for this package only
```

For frontend:

```bash
cd apps/frontend
yarn test:unit                # Run frontend tests only
```

## Architecture

### Monorepo Structure

The project uses Yarn 4 workspaces with these modules:

**Core Logic Packages** (`packages/`):

- `@openvaa/core` - Shared types, interfaces, and utilities for all modules (Entity, Id, Serializable, matching types)
- `@openvaa/data` - Universal data model for VAAs (elections, candidates, questions, answers). Provides hierarchical object model with single source of truth
- `@openvaa/matching` - Generic matching algorithms supporting multiple distance metrics (Manhattan, Euclidean, directional). Maps entities/voters to positions in multidimensional space
- `@openvaa/filters` - Entity filtering by properties/answers (candidates, parties, etc.)
- `@openvaa/app-shared` - Shared between frontend and backend (application settings, extended data types, utilities). **ESM-only** — `packages/app-shared/tsup.config.ts` declares `format: ['esm']` and the `exports` map carries only an `import` condition; every consumer is `type: module`, so nothing requires a second module format

**Experimental** (`packages/`):

- `@openvaa/llm` - LLM integrations
- `@openvaa/argument-condensation` - Argument processing
- `@openvaa/question-info` - Question metadata

**Applications** (`apps/`):

- `@openvaa/supabase` - Supabase backend at `apps/supabase/`. Schema, migrations, Edge Functions, pgTAP tests. Local dev via `supabase start`
- `@openvaa/frontend` - SvelteKit 2 frontend at `apps/frontend/`. Uses Tailwind + DaisyUI for styling
- `@openvaa/docs` - Documentation site (SvelteKit) at `apps/docs/`

**Development**:

- `@openvaa/shared-config` - Shared ESLint, TypeScript, and build configs

**Infrastructure**:

- `infra/` - Terraform of a deployment's AWS account, staging zone and mail, and Supabase project (not a workspace). `infra/README.md` is its map

### Module Resolution & Dependencies

**IDE Resolution**: Uses TypeScript project references in `tsconfig.json` files. You don't need to build dependencies for IDE to resolve imports.

**Runtime Resolution**: NPM/Node requires built `.js` files. Always build dependee packages before running dependent packages. The `yarn dev` script builds packages before starting the dev server.

**Dependency Flow**: `core` -> `data`/`matching`/`filters` -> `app-shared` -> `frontend`/`supabase`

When adding interdependencies:

1. Add to `package.json`: `"@openvaa/core": "workspace:^"`
2. Add TypeScript reference: `"references": [{ "path": "../core/tsconfig.json" }]`

**Canonical package paradigm:** New `packages/<name>/` workspaces follow the shape of `@openvaa/core` (lowest in the dep graph; tiebreaker per the canonical-paradigm doc). Same `package.json` scripts + `exports`, a `tsconfig.json` extending `@openvaa/shared-config/ts`, a `tsup.config.ts`, a flat top-level barrel (as in `packages/core/src/index.ts`), no `.js` extensions on TS-internal relative imports. See `packages/README.md` for the full reference.

### Build System

[Turborepo](https://turbo.build) orchestrates builds from `turbo.json` at the repo root: topological ordering, local caching, parallel execution. The `.turbo/` cache directory must not be committed. `apps/frontend/turbo.json` and `apps/docs/turbo.json` extend the root configuration so that each Vite app's build hashes every git-tracked file of the app (`$TURBO_DEFAULT$`), and the frontend declares its generated `src/lib/paraglide/**` as a build output while excluding it from the inputs. `packages/dev-seed/tests/turboBuildInputsGate.test.ts` asserts both through a turbo dry run.

### Key Architectural Patterns

**Data model** (`@openvaa/data`): a hierarchical object model with a single source of truth — every object is accessed by reference and never copied, missing values become empty literals, and every object carries a `root` getter. Entity variants, question types, the nomination system and the smart-default rules are in `.claude/skills/data/object-model.md` — `Skill("data")`.

**Matching** (`@openvaa/matching`): voters and entities are positions in a multidimensional space; each question contributes one or more dimensions, and distance is normalised to 0-100% of the maximum possible. Distance metrics, subdimension handling for categorical questions, missing-value imputation and the `Match`/`SubMatch` result shape are in `.claude/skills/matching/algorithm-reference.md` — `Skill("matching")`.

**Instance Checks**: When using `instanceof` with custom classes (especially in `@openvaa/data`, `@openvaa/matching`, `@openvaa/filters`), be aware this was problematic in the past (see commit 87efe19a). Ensure classes are properly exported and imported.

**Frontend Data Flow**:

- Supabase adapter in `apps/frontend/src/lib/api/adapters/supabase/` provides all client-side data access
- One data adapter -- `apps/frontend/src/lib/api/adapters/` holds only `supabase`, and `apps/frontend/src/lib/api/dataProvider.ts` reaches for it unconditionally. There is no local or static-file adapter on either side; the page size is `SUPABASE_PAGE_SIZE` in `apps/frontend/src/lib/api/adapters/supabase/pageSize.ts`, held equal to `max_rows`
- Universal adapter pattern in `apps/frontend/src/lib/api/base/universalAdapter.ts`

**Settings Architecture**:

- `StaticSettings` - hardcoded in `packages/app-shared/src/settings/staticSettings.ts`, five keys: `admin.email` (a default a project's own contact replaces), `colors` and `font` (defaults a project's stored Branding replaces) and the deployment-wide `appVersion` and `supportedLocales` (the pool every project's locales are drawn from): the upstream defaults. A deployment overrides them without editing upstream files through `instance/staticSettings.json` at the repository root, which the `@openvaa/app-shared` build merges over them and validates with `resolveStaticSettings` (see `instance/README.md`)
- `DynamicSettings` - loaded from the backend (election data, feature flags)
- **Downstream additions** - a deployment's own repository adds Admin App pages (`instance/admin/pages/<page>/`, with modules the pages share under `instance/admin/lib/`), API endpoints (`instance/api/<endpoint>/server.ts`, with shared modules under `instance/api/lib/`), navigation entries (`instance/admin/nav.json`), `ext.` message namespaces (`instance/messages/<locale>.json`), the `ext` member of the stored settings (public, never a secret), static assets under `instance/static/ext/` (served at `/ext/`), the Admin App's project selection (`instance/admin/ProjectSelection.svelte`) and Playwright specs (`instance/e2e/`) by adding files under `instance/` only, never by editing an upstream file. The rules are the downstream contract page, `apps/docs/src/routes/(content)/developers-guide/configuration/downstream-contract/+page.md`, held to the code by `yarn assert:downstream-contract` (in `lint:check`); `tests/downstream-fixture/instance/` uses every one of them except the `ext` member of the stored settings and the Playwright specs

## Development Environment

The development stack uses Supabase CLI for backend services:

1. `supabase start` - Launches local Supabase (Postgres, Auth, Storage, Edge Functions, Mailpit email)
2. `yarn dev` - Starts Vite dev server for the frontend (port 5173)

**Supabase Dashboard**: http://127.0.0.1:54323 (local admin UI)
**Mailpit**: http://127.0.0.1:54324 (email testing; the `[local_smtp]` section of `config.toml`)
**Supabase API**: http://127.0.0.1:54321

**Docker Compose** (`docker-compose.dev.yml`) is only used for production build testing, not development.

**Claude Code cloud sessions** (claude.ai/code): the environment's settings and its setup script are in `.claude/cloud-environment/README.md` and `.claude/cloud-environment/setup.sh`. In such a session Docker is not started at boot; run `openvaa-stack-up` from the repo root before any `yarn db:*`, `yarn dev` or E2E run.

**Environment variables**: Edit the root `.env` file (copied from `.env.example`).

**Project scoping (`PUBLIC_PROJECT_ID`)**: names the one project a deployment serves in `single` mode, the default; with `PROJECT_RESOLUTION=host` the frontend server looks each request's project up from its host and does not read the variable. For a normal local stack the value is the project `apps/supabase/supabase/seed.sql` creates, `00000000-0000-0000-0000-000000000001`. There is deliberately **no fallback**: in `single` mode an unset, empty or non-canonical value makes a production server refuse to start and a dev server fail every request but the health check, naming the variable. Only `apps/frontend/src/lib/server/project/resolution.ts` reads it; every adapter is built for the request's project (`yarn assert:project-id-reads`). The six mailing Edge Functions (`account-access`, `user-notice`, `contestant-admin`, `limit-notify`, `support-notify`, `mass-mail`) read the same variable under the same name in single mode, the local default; with `PROJECT_RESOLUTION=host` in their environment they serve every project with a verified primary host instead, each on its own origin, with Admin App links on `ADMIN_ORIGIN`. The local edge runtime resolves `PUBLIC_PROJECT_ID` from the **process environment** rather than from the root `.env`, so export it in the shell that starts the stack when you need those functions locally. `identity-callback` reads no project from its environment: the request names it.

**Seed data**: The database is seeded automatically on `supabase start` via `apps/supabase/supabase/seed.sql`.

## Frontend (SvelteKit)

**Framework**: SvelteKit 3 with adapter-node for production. SvelteKit's options are the `sveltekit()` Vite plugin's, kept in `apps/frontend/kit.config.js`; there is no `svelte.config.js`. Svelte 5 runes are forced on for every file outside `node_modules` there. The environment variables the app reads are declared in `apps/frontend/src/env.ts` and read through `#lib/server/privateEnv.ts` and `#lib/utils/publicEnv.ts`.

**Routing**:

- No locale route param, so no `ROUTE` constant carries a locale segment: the locale is decided per project at run time by Paraglide's `custom-project` strategy (`strategy: ['custom-project', 'baseLocale']`, `apps/frontend/src/lib/i18n/strategy.ts`). The project's default locale is served without a prefix, every other locale the project offers under its own, and a prefix the project does not serve (its default's, or a locale it does not offer) redirects (307) to the unprefixed URL. Build same-origin hrefs with `localizeHref` from `#lib/i18n/routing.ts` (or `buildRoute`), never with Paraglide's URL functions; read the offered list with `getProjectLocales()`
- Voters app: `apps/frontend/src/routes/(voters)/`, whose pages are empty: `VoterViewHost.svelte` draws the view from the `SCREENS` table in `apps/frontend/src/lib/voterFlow/screens.ts`
- Contestant app: `apps/frontend/src/routes/contestant/`, protected routes under `apps/frontend/src/routes/contestant/(protected)/`
- Downstream Admin pages: one dispatcher route, `apps/frontend/src/routes/admin/[[project=uuid]]/(protected)/ext/[extPage=extPage]/[...extRest]/` (`ROUTE.AdminAppExtension`), serves every page of the overlay's `admin/pages/`; the Admin route segment `ext` is reserved for it. Its API endpoints are served by the dispatcher `apps/frontend/src/routes/api/ext/[extEndpoint=extPage]/[...extRest]/`
- Two-step sign-in: `/admin/second-factor` (`ROUTE.AdminAppSecondFactor`), where an administrator sets up or turns off the second factor; the gate that asks for it is `SECOND_FACTOR_GATE` in `apps/frontend/src/lib/admin/gates/adminGates.ts`, asked after the set-password gate, or before it when the account has a factor and no password (`SECOND_FACTOR_BEFORE_PASSWORD_GATE` in `apps/frontend/src/lib/auth/gates/gates.ts`, which the Contestant App asks too)
- Connected programs: `/admin/programs` (`ROUTE.AdminAppPrograms`), where an administrator allows another program to act for them, in chosen projects, through Supabase Auth's OAuth server; 404 unless `CONNECTED_PROGRAMS` is `true`. A program's token has no rights of its own: the database admits only the requests `private.program_request_kind` lists, and only from this server
- **View controllers**: what a user of the Voter App or the Contestant App is shown is decided by one pure function per app, `resolve` in `apps/frontend/src/lib/voterFlow/controller.ts` and `apps/frontend/src/lib/contestantFlow/controller.ts`, from facts that hold no data object and no address. A view's condition lives there, never in a load, a page or a menu: a load asks through `follow.ts` and calls no `redirect`, and a page moves the user with a Command or `flow`, not `goto`. A condition not met shows another view at the same address (the steps of the selection, the gates) or forwards. Guard: `apps/frontend/src/lib/_guards/view-controllers-guard.test.ts`. Guide: `apps/docs/src/routes/(content)/developers-guide/frontend/view-controllers/+page.md`
- **Short ids**: an address of the Voter App names a row by its `short_id`; code and route params hold ids. `buildRoute` writes them and `reroute` in `apps/frontend/src/hooks.ts` puts the ids back (`apps/frontend/src/lib/routes/addressIds.ts`). Never read an id off an address; in a browser test use `tests/tests/utils/addressId.ts`
- Route constants, the route builder and the app gates live in `apps/frontend/src/lib/routes/` and are imported as `#lib/routes/index.ts`; the param matchers are declared in `apps/frontend/src/params.ts`

**Styling**: Tailwind CSS + DaisyUI components. Theme colors defined in `packages/app-shared/src/settings/staticSettings.ts`; a deployment sets its own colours in `instance/staticSettings.json`, and a project's stored Branding replaces them per request.

**Path aliases** — subpath imports declared in the `imports` field of `apps/frontend/package.json`, four in all, each written with the file's extension (`#lib/utils/constants.ts`, `#layouts/main/index.ts`); `#lib` reaches everything under `apps/frontend/src/lib/`, and the other three are:

- `#types/*` -> `apps/frontend/src/lib/types`
- `#contestant/*` -> `apps/frontend/src/lib/contestant`
- `#layouts/*` -> `apps/frontend/src/lib/layouts`

**Downstream import surface** — two further names, `$extension` (`apps/frontend/src/lib/extension/index.ts`, client-safe) and `$extension-server` (`apps/frontend/src/lib/server/extension/index.ts`, server-only), are Vite aliases defined in `apps/frontend/vite.extensionAliases.ts`. They are the only upstream modules a downstream's overlay files import, and both only re-export; upstream code does not import them, and uses the `#` aliases above. Changing what they export is a contract change: see the [downstream contract](</apps/docs/src/routes/(content)/developers-guide/configuration/downstream-contract/+page.md>).

**Key directories**:

- `apps/frontend/src/lib/api/` - The data adapters: the Supabase adapter and the universal adapter base
- `apps/frontend/src/lib/components/` - Base, presentational components
- `apps/frontend/src/lib/dynamic-components/` - Data-aware components, reading `@openvaa/data` objects and the contexts
- `apps/frontend/src/lib/admin/` - Admin-app code: its component kit (`components/`), question management, editor and import (`questions/`), and the contestant and pending-task views
- `apps/frontend/src/lib/commands/` - Commands: what a person can do in an app, each with one payload schema shared by its callers and the server. Every write of an Admin App page is one, called as `getAdminContext().commands.<name>(payload)`, and so is all that the Contestant App stores for its user, called by the methods of its context, except the preferred locale; handlers are in `apps/frontend/src/lib/server/commands/`, and the rules they rely on in the database. Signing in and out, links, codes, passwords and the second factor of the Contestant App are Commands carried out in the browser (`apps/frontend/src/lib/contestantFlow/accountHandlers.ts`). What a voter does is a Command too, carried out in the browser (`apps/frontend/src/lib/voterFlow/commandHandlers.ts`), and alone changes the voter's data; a program reads and drives an app through its port (`voterCtx.port`, `contestantCtx.flow.port`)
- `apps/frontend/src/lib/contestant/` - Contestant-app code, including its own component library
- `apps/frontend/src/lib/contexts/` - Svelte context providers (app, voter, contestant, data, filter, layout, i18n)
- `apps/frontend/src/lib/flow/` - What the two view controllers share; `apps/frontend/src/lib/voterFlow/` and `apps/frontend/src/lib/contestantFlow/` hold the controllers, the Voter App's screens included
- `apps/frontend/src/lib/layouts/` - Route-root layout components, imported as `#layouts`
- `apps/frontend/src/lib/privacy/` - What the Voter App keeps about its user in the browser and what clears it (`voterData.ts`, the one list of both), where the answers are saved, and the facts the privacy pages show
- `apps/frontend/src/lib/routes/` - Route constants, route building and app gates, imported as `#lib/routes/index.ts`
- `apps/frontend/src/lib/server/` - Server-only code (admin, LLM)
- `apps/frontend/src/lib/i18n/` - The `t()` wrapper over Paraglide messages, plus runtime translation overrides
- `apps/frontend/src/lib/utils/` - Helper functions
- `apps/frontend/src/hooks.server.ts` - SvelteKit hooks (Supabase session, locale, route gating)

**Build**: `yarn workspace @openvaa/frontend build`

**Results-navigation invariants**: two prohibitions govern View Transitions and the `(located)` load — a document View Transition must never run with names while a modal is open, and the `(located)` load must not read the URL tracked. Stated in full, with their mechanisms and the two files that implement and guard them, in § _Results Navigation Invariants (View Transitions + the `(located)` load)_ below, beside the other two Svelte invariant subsections.

## Backend (Supabase)

- **Database**: PostgreSQL managed by Supabase — local via `yarn db:start`, production via Supabase Cloud. Migrations in `apps/supabase/supabase/migrations/`, pgTAP tests in `apps/supabase/supabase/tests/`
- **Edge Functions**: `apps/supabase/supabase/functions/` — `account-access`, `contestant-admin`, `identity-callback`, `limit-notify`, `mass-mail`, `password-sign-in`, `support-notify`, `user-notice`, `voter-session`; every line the six mailing functions write is one JSON object, except the plain-text `[api-keys]` line that names the key in use, and every JSON line of a served request carries its `project` (the two exceptions, served as the deployment, carry `scope: "deployment"` instead: an Admin App recovery that names no project, in host mode, and `mail-admin-invitation`, in both modes) (one `call` line per served request, one `mail` line per mail; never an address or a token). `support-notify` is called by the database alone (the `support_ticket_notify` trigger queues one `pg_net` request carrying only the ticket id), authenticated by a platform service-role key it compares in constant time (`verify_jwt = false`), and mails each opted-in project admin and the explicit contact one message of their own, with the reporter's address as Reply-To only when it is verified. `mass-mail` is called and authenticated the same way (`private.mailing_run`, the mailing id alone) and sends one batch of a mass mail or of an announcement of invitations, never a second copy to anyone; `DAILY_MAIL_ALLOWANCE` is the most mails a project can send to many in a day. `limit-notify` is called and authenticated the same way (the daily job `openvaa-ask-for-limit-notices`, the project id alone) and warns the admins of a project and of its account when 80, 95 and 100 percent of a limit of its plan is used, each once `limit-notify` is called and authenticated the same way (the daily job `openvaa-ask-for-limit-notices`, the project id alone) and warns the admins of a project and of its account when 80, 95 and 100 percent of a plan's limit is used, each once. `user-notice` is called and authenticated the same way (the Send Email hook `public.send_email_hook` and the job `openvaa-ask-for-user-notices`, the notice id alone) and tells an account's owner by one mail with no link that its password, address or second factor changed, as the account's one served project or as the deployment; Auth reports only a signed-in user's own change, so a writer that changes an account with the secret key or in SQL calls `private.user_notice_enqueue` itself. `password-sign-in` signs a visitor in with an address and a password for the frontend server alone (a credential derived from `IDENTITY_CALLBACK_SERVER_SECRET`), with the visitor's network address in `Sb-Forwarded-For`, so that the auth service limits sign-in attempts per visitor. `voter-session` counts one visit to a project held to a plan, for the frontend server alone (`IDENTITY_CALLBACK_SERVER_SECRET`)
- **Auth**: cookie-based sessions; candidates authenticate via Supabase Auth, which sends no mail of its own (the Send Email hook sends none, and queues the notices of a changed password, address or second factor for `user-notice`); an invitation is a row of `public.invitations` that promises a grant — `create_invitations` creates it and sends nothing, the `account-access` Edge Function mails a sign-in link, or a recovery link to a holder of a grant in the project or of any global grant or an account grant on the project's account, when one is asked for, and in `host` mode a recovery asked on the central host's Admin App names no project and is mailed, as the deployment, to an address holding an Admin App grant anywhere (a recovery link) or only invited to administer a project (a sign-in link), its link on the central origin, where a sign-in claims through `claim_admin_invitations`, and `claim_invitations` writes the promised grants for the signed-in user's own confirmed address, for a candidate or organization invitation only under a registration mode the project allows for that type; every mailed link opens the confirm page at `/auth/confirm`, which verifies it only when Continue is pressed and lands it in the app it was asked from, the Contestant App's or the Admin App's; a signed-in user with no password meets the set-password gate of the app they are in, the Contestant App's or the Admin App's, before any protected page, and the gate asks only an account whose address is confirmed; an administrator whose session owes a second factor then meets the Admin App's second-factor gate, which asks for an authenticator app's code and sets the app up first when the account has none (`get_caller_second_factor` answers `enrolled`, `owed` and `required`; until the code is given the database counts none of the account's global, account and project grants); a contestant's entity grant is bound by its project's own rule instead, the app setting `access.contestantSecondFactor` (`off`, `optional` or `required`, never less than the deployment's `contestant_second_factor`), whose debt `get_caller_second_factor(<project>)` answers as `contestant_owed`; an account an identity provider made is asked for an address first; bank authentication via OpenID Connect (Idura), IdP settings in `.env`, its `state` signed in both modes with a key derived from `IDENTITY_CALLBACK_SERVER_SECRET`, with a PKCE `S256` challenge derived from the same secret and a nonce the callback checks, and in `host` mode returning through one central callback on the central host (`/api/oidc/central-callback`), which relays the signed state to the tenant host, where the code is exchanged; completed by the `identity-callback` Edge Function, which answers the frontend server alone, proven by the shared `IDENTITY_CALLBACK_SERVER_SECRET`
- **After a schema change**: `yarn db:types` regenerates `packages/supabase-types/`, and `yarn db:lint:sql` lints the applied database

The schema itself — tables, RLS policies, JWT claims, the bulk import/delete RPCs and the storage buckets — is documented in `.claude/skills/database/schema-reference.md` and `.claude/skills/database/rls-policy-map.md` — `Skill("database")`.

## Common Workflows

**Starting a feature**: `yarn build` first (cached, fast if already built), then read the relevant package README. Frontend components live in the three directories listed under § _Frontend_; backend schema in `apps/supabase/supabase/schema/` (a change also needs a new appended migration; see `apps/supabase/README.md`).

**Running tests**: `yarn test:unit` for the quick check, `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/<name> --no-db-reset` for the full E2E run. The wrapper starts Supabase, serves `identity-callback` with the identity provider's test environment, and starts one fresh dev server with `PUBLIC_PROJECT_ID` set to the project the suite seeds and that environment; at its end it restarts the checkout's stack (`yarn db:stop`, `yarn db:start`, about 30 s) to put the default edge runtime back, so a run also interrupts anything else using that stack — every checkout without a stack slot; a plain `yarn dev` serves the **default** project instead, so the specs would drive an application with no elections, no questions and no nominations. The suite creates and owns its own project, so clearing the database is **not** a precondition of a run — and doing it while a run is in flight destroys the state that run depends on.

**Debugging the matching algorithm**: `cd packages/matching && tsx examples/example.ts` — see `packages/matching/examples/example.ts`.

**Fixing "module not found" errors**: `yarn build`.

**Seeding local data**:

```bash
yarn db:reset-with-data                        # db:reset + default template (Finnish demo, 4 locales); DB only
yarn db:seed --template e2e/base               # E2E test data for manual Playwright runs (canonical base dataset)
yarn db:seed --template ./my-template.ts       # custom templates from filesystem
yarn db:seed:teardown                          # remove all seed_-prefixed rows + portraits
```

See `packages/dev-seed/README.md` for authoring custom templates (mixing `fixed[]` hand-authored rows with synthetic `count`, 4-locale expansion, latent-factor answer model overrides).

## Important Implementation Notes

- **Never** commit sensitive data (API keys, tokens, .env files)
- **Test accessibility** - app must be WCAG 2.1 AA compliant
- **Use TypeScript strictly** - avoid `any`, prefer explicit types
- **Matching algorithms** - questions creating subdimensions (like categorical) need special handling
- **Missing values** - use `MISSING_VALUE` from `@openvaa/core` in matching contexts, `undefined` or empty literals elsewhere
- **Localization** - all user-facing strings must support multiple locales (see `packages/app-shared/src/settings/staticSettings.ts` for `supportedLocales`)
- **Always** check your code against the [Code review checklist](/.agents/code-review-checklist.md)

### Comment Hygiene

**A comment describes the code as it is now, to someone reading it cold.** Git history records how it got that way; the planning record records why that route was taken. Every comment added or changed under `apps/`, `packages/`, `tests/` and `infra/` obeys four rules:

- **No historical narrative.** Don't describe what the code used to do, what was removed or replaced, how a defect was found, or which run, spike or phase diagnosed it. "Previously…", "was changed to…", "after the X refactor…", "this used to race" belong in the commit message.
- **No planning references beyond the bare form.** When a reference is truly needed, write `see phase N` or `see spike N`. Don't cite `.planning/` paths, section anchors, plan numbers, `D-NN` decision ids or milestone tags.
- **Nothing addressed to the reviewer.** Comments explaining a change to the person reviewing the PR don't belong in code. If one is unavoidable, tag it `[PR review]` so it can be removed in bulk before merge.
- **Concise, and only where the code cannot explain itself.** Make the code self-explanatory first (naming, extraction); add an explanatory comment only when that isn't enough. This does not relax the code style guide's requirement to document exported symbols with TSDoc.

`CLAUDE.md`, `.agents/`, `.claude/` and `.planning/` are agent-facing planning infrastructure and exempt. The deterministic part of the rule (the reference forms) is gated by `hygiene-grep-report.sh --assert-clean` in `Skill("ship-review-stack")`; historical narrative can only be caught by reading, so review every touched comment.

### Context Destructuring Rule (Svelte 5)

**Two property classes, two prohibitions.** OpenVAA's Svelte 5 contexts (`getVoterContext()`, `getContestantContext()`, `getAppContext()`) expose _stable references_ — `t`, `getRoute`, `answers`, `userData`, the lifecycle functions — which are safe to destructure, and _reactive accessors_ — `appSettings`, `dataRoot`, `locale`, `selectedElections`, `opinionQuestions`, `matches` and some twenty more — which are not.

- **NEVER destructure a reactive accessor.** Destructuring invokes the getter once at component-init and binds the captured value — usually the initial empty array — as a static local that never updates again. Read `ctx.X` instead, so the getter is re-invoked inside the tracking scope on every read.
- **NEVER bind `dataRoot` to an intermediate read alias.** It is identity-stable behind a private `#version` counter, so `const dataRoot = $derived(ctx.dataRoot)` recomputes but yields the same reference, Svelte 5 skips downstream notification, and the consumer keeps its pre-mount snapshot on cold / direct-URL entry. Read `ctx.dataRoot.<prop>` directly inside the consuming tracking scope.

Both defects have shipped and been diagnosed in this codebase — the destructure trap in v2.6 Phase 61, the alias-indirection hole in v2.13 Phase 117 — and the source comments across `apps/frontend/src` that cite this rule by name land here. See `.claude/skills/components/context-reactivity.md` for the full reference: the mechanism, the canonical pattern, the complete accessor list and the spike and debug references behind it.

### Svelte Warning-Accepted Format

When a Svelte / vite-plugin-svelte / SvelteKit warning is intentionally accepted (rather than fixed at the source), use this inline format:

```
// svelte-warning: accepted — <one-sentence-rationale>
```

Place the comment IMMEDIATELY ABOVE the warning-triggering line. The rationale should explain WHY the warning is accepted (e.g., "framework-emitted false positive for prop reassignment in init phase"; "intentional non-reactive read at mount per design"). Per v2.8 Phase 70 Cat A `// reason:` block convention; the `svelte-warning: accepted` prefix scopes the comment to vite-plugin-svelte / SvelteKit / Svelte-compiler-emitted warnings specifically (vs. ESLint `// reason:` which scopes to lint-rule acceptances).

Use sparingly — preferred outcome is to FIX the warning at the source. Acceptance is the fallback when the warning is a framework false-positive OR a design tradeoff that can't be cleanly fixed.

### Results Navigation Invariants (View Transitions + the `(located)` load)

**Two prohibitions, both learned by measurement, both easy to reintroduce from somewhere else in the app.** They are stated here because a doc-comment is only found by someone already editing the right file — which is not the person about to add a `view-transition-name` to an unrelated component, or to reach for `url.pathname` in a voter-side `load`.

- **NEVER let a document View Transition run with names while a modal is open.** _A document View Transition must never run with names while a modal is open._ A modal `<dialog>` lives in the top layer, and every element carrying a `view-transition-name` becomes its own group painted **above** the `root` snapshot — so the page is drawn on top of the dialog for the duration of the transition. The names are stripped by a class on `<html>` whose `!important` is load-bearing: the named elements carry their names as inline `style` attributes, which beat a class selector. Overlay open/close navigations get **no** document transition at all rather than a nameless one.
- **NEVER read the URL tracked in the `(located)` load.** _The `(located)` load must not read the URL tracked._ SvelteKit reruns a universal `load` when a `url` property it read tracked changes, so a single tracked read defeats the surrounding `untrack`: the load reran on every results tab / drawer navigation, re-streamed the question and nomination data, flipped the layout's `ready` flag and replaced the whole subtree with `<Loading/>` — remount, scroll clamped to 0, intro redraw. Every read of the address there is inside `untrack`, and a changed selection reruns the load through `depends(SELECTION_DEPENDENCY)`.

Both invariants were diagnosed in this codebase (spikes 031–034) and landed in v2.15 Phase 165.1. The two files that implement and guard them are `apps/frontend/src/lib/utils/viewTransition.ts` (the `shouldAnimate` gate, the overlay exemption and the name-strip class) and `apps/frontend/src/routes/(voters)/(located)/layout.tracking.test.ts` (the read-recording `url` Proxy that fails on any tracked read, with its own control case). See `.claude/skills/spike-findings-voting-advice-application-gsd/references/results-redraw.md` for the full reference: the mechanisms, the drawer-host rules that go with them, and the residue the phase accepted.

## Deployment

The frontend ships as a Docker container to AWS: an ECS service behind CloudFront, written in Terraform under `infra/` and deployed by the gated pipeline on a push to `deploy/staging` (`.github/workflows/deploy.yml`). The backend is Supabase Cloud, its hosted API and auth settings written by one writer only, the Terraform module under `infra/modules/supabase`, from its `hosted-settings.json`; never set them in the dashboard or with `supabase config push`. The deployment guide, `apps/docs/src/routes/(content)/developers-guide/deployment/+page.md`, is the entry point, and `infra/README.md` describes the roots and the pipeline. `docker-compose.dev.yml` is for production build testing only, not development.

## Troubleshooting

- **Database issues**: `yarn db:reset` resets the database only; `yarn dev:reset` resets it and relaunches the full stack.
- **Port conflicts**: 54321 (Supabase API), 54323 (Supabase Studio) and the frontend port (5173 by default) must be free. Another checkout's stack on them is the usual cause: stop it, or give one checkout a stack slot (`yarn stack:slot set <N>`). `yarn dev` uses `strictPort` and fails loudly rather than silently moving to the next port.
- **TypeScript errors in the IDE**: `yarn build` to rebuild all packages.
- **Frontend can't reach the backend**: verify `PUBLIC_SUPABASE_URL`, `PUBLIC_SUPABASE_PUBLISHABLE_KEY` and `PUBLIC_PROJECT_ID` in `.env`.

## Code Review

When performing code review or developing new features, make sure to check all the items in the [Code Review Checklist](/.agents/code-review-checklist.md).

## Skill Routing

Every entry here is one hop: it reaches either this file's own content or a skill that exists. There is no second index — an entry that sends you onward sends you to the file that holds the answer.

- **Application architecture — no skill; the answer is in this file.** Cross-cutting architectural questions — how the monorepo fits together, the cross-package dependency flow, frontend routing and the context system, the data adapter pattern, the server/client boundary, settings architecture, how the packages connect — are answered above by § _Architecture_ (the package list, the `core` -> `data`/`matching`/`filters` -> `app-shared` -> `frontend`/`supabase` dependency flow, the adapter map, the `StaticSettings`/`DynamicSettings` split) and § _Frontend (SvelteKit)_ (routing, path aliases, key directories). For one subsystem rather than the whole, use that subsystem's skill below: `components`, `data`, `matching`, `filters` or `database`. There is deliberately no architecture skill: a stub whose entire body is a pointer back to this file routes nothing, so this entry carries its content directly instead.
- **Svelte components and context reactivity** — creating, modifying or reviewing a `.svelte` component under `apps/frontend/src/lib/components`, `apps/frontend/src/lib/dynamic-components` or `apps/frontend/src/lib/contestant/components`; the runes-era prop and snippet API, `concatClass` styling, the WCAG 2.1 AA axe gate; and above all the context destructure trap and the `dataRoot` carve-out — a context value that renders empty, or that goes stale on cold / direct-URL entry. This is the second route to the rule stated in § _Context Destructuring Rule_ above.
  → `Skill("components")`
- **The package domains** — one skill each, chosen by which package the file is in:
  - `packages/data` — the `DataRoot`/`DataObject` hierarchy, entity variants, question types and their matching interfaces, the nomination system, smart defaults, `MISSING_VALUE`.
    → `Skill("data")`
  - `packages/matching` — `MatchingAlgorithm` and `MatchingSpace`, the distance metrics, subdimensions for categorical questions, missing-value imputation, `Match`/`SubMatch` results.
    → `Skill("matching")`
  - `packages/filters` — the `Filter` hierarchy and its `filterType` discriminant, `FilterGroup` AND/OR composition, the exclude/include/min/max rules, `MISSING_FILTER_VALUE`.
    → `Skill("filters")`
  - `apps/supabase` and `packages/supabase-types` — schema and migrations, RLS policies, JWT claims via the access-token hook, Edge Functions, the bulk import/delete RPCs, pgTAP tests, storage buckets.
    → `Skill("database")`
- **Restructuring a long-lived branch into a reviewable stack of PRs** — index-level tree surgery, pure-rename commit reconstruction, path-partition dry runs, byte-identity and commit-taxonomy proofs. Not for ordinary feature branches, which need none of it.
  → `Skill("ship-review-stack")`
- **Taking an ordinary feature branch to a review-ready PR** — rebase on its base, the checklist and comment-hygiene passes, the build/typecheck/unit/assert gates and targeted E2E, the fixup workflow and `[db]`/`[package]` commit tags, docs and skills, push, draft PR, mobile and desktop screenshots. Stops and routes a branch too large for one PR to `ship-review-stack`.
  → `Skill("openvaa-pr")`
- **The human-review brief of a PR, and applying it** — one thematic PR comment from a team of design lenses (reuse, domain packages, conciseness, authority and project scope, settings, analytics sensitivity, accessibility, localization, docs, …), each finding peer-verified and posted with tick-box fix options; `fix` applies the ticked options (on a review-stack slice, on the source branch with a re-cut); `--plan` reviews unexecuted GSD plans; `learn` promotes recurring findings into `.agents/code-review-checklist.md` and the project skills. Not bug-hunting review.
  → `Skill("openvaa-review")`
- **Recommended external agent skill sets** — installing or setting up an agent skill set that is not in this repository (today the Supabase skills), at a pinned commit and for your user only, never into the project; and what to do when such a skill's advice disagrees with a project skill, which then wins. Schema, migration and RLS work itself stays with `database`.
  → `Skill("recommended-skills")`
- **Why the skill corpus is shaped the way it is** — `.claude/skills/README.md` records the corpus measurement and the below-threshold verdict it produced, the judgements behind the current shape, the one-level routing rule every entry in this section obeys, and the conventions for adding a skill. Read it before writing a new skill — not to find an existing one, which is what the entries above are for.
- **Spike findings for voting-advice-application-gsd** — four domains:
  - Svelte 5 rune migration (spikes 001–012): reactive context shapes, `runeLocalStorage` helper, `untrack()` write-after-read invariant, token-keyed overlay registry, SSR-aware synchronous-init for appSettings, voterContext/contestantContext orchestration, destructure-trap reproduction, consumer-migration codemod, 4-wave migration order, HMR DX, `$derived.by` over per-field `page` reads for getRoute.
  - Page navigation + View Transitions + a11y (spikes 013–016): SvelteKit already reuses `+page.svelte` across param-only URL changes (production: 9/25 ≈ 36% element survival); the user-perceived "redraw" is reactive content-node regeneration, fixed via `onNavigate(navigation => Promise(startViewTransition))` with per-element `view-transition-name`; unified-layout-with-empty-leaf shape (matches results pattern) + `{#key question.type}` for variant remount; WCAG 2.1 AA gate via `afterNavigate(focus({preventScroll: true}))` + `aria-live="polite"` route announcer + reduced-motion belt-and-braces.
  - Results redraw (spikes 031–034, landed by Phase 165.1): the voter results section was a genuine full-subtree remount, not content-node regeneration — one tracked `url.pathname` read defeated the `(located)` load's own `untrack`. Carries the two durable invariants with the mechanism behind each — a document View Transition must never run with names while a modal is open, and the `(located)` load must not read the URL tracked; overlay navigations get no document View Transition at all; one `DrawerHost` per side of the page, mounted by the `Layout` of an app that sets `drawers`, below the app's contexts: a modal `<dialog>` where there is no room, a column beside the page where there is (from 900 px, spike 052); the teardown-safe last-defined-value payload; the list on a single innermost page node with every param optional; "did not remount" asserted by DOM node identity.
  - Deno Edge Function typecheck (spikes 037–040): a scoped, import-map-free `apps/supabase/supabase/functions/deno.json` with `deno check .` run from that directory; Deno pinned as an npm devDependency of `@openvaa/supabase`; `deno.enablePaths`, never `deno.enable` or a root `deno.json`, so Deno tooling never reaches the vanilla TypeScript; `functions/_shared/` for a module more than one function uses. Measured on a four-function tree, with this branch's counts and the steps void here in the reference's own section for `feat/entity-signup-multi-grant`.
    → `Skill("spike-findings-voting-advice-application-gsd")`
