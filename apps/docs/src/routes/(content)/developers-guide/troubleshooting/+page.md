# Troubleshooting

If you can't find an answer to your problem below, ask in the project's GitHub [Discussions](https://github.com/OpenVAA/voting-advice-application/discussions).

## `yarn dev` fails because the port is in use

The frontend dev server uses `strictPort`, so it exits with an error instead of moving to another port when its port is taken. Stop the other process on the port, or run on another one for this session:

```bash
FRONTEND_PORT=5273 yarn dev
```

To change the port permanently, set `FRONTEND_PORT` in the root `.env`. See [Ports](/developers-guide/development/running-the-development-environment#ports).

## The local Supabase stack does not start

- **The container runtime is not running.** The Supabase CLI runs its services as containers, so start your container runtime (see [Requirements](/developers-guide/development/requirements)) and run `yarn db:start` again.
- **A port is taken.** The local ports are fixed in `apps/supabase/supabase/config.toml` (see [Local services](/developers-guide/backend/intro#local-services)). If another checkout of this repository holds them with its own stack, stop that stack with `yarn db:stop` in that checkout, or give one of the two checkouts a stack slot (`yarn stack:slot set <1-9>`), which moves its ports. If something unrelated holds a port, give your checkout a slot, or change the number in `config.toml`. See [Two checkouts at once](/developers-guide/development/running-the-development-environment#two-checkouts-at-once).
- `yarn db:status` shows which services are running.

## `PUBLIC_PROJECT_ID is required but not set`

In `single` mode the dev server fails every request but the health check, and logs this error, when `PUBLIC_PROJECT_ID` is empty. It logs a similar one when the value is not a canonical UUID. Set it in the repo-root `.env`. For the local stack the value is `00000000-0000-0000-0000-000000000001`, the default project that `seed.sql` creates. The frontend reads only the root `.env`; an `apps/frontend/.env` is ignored. See [Environment variables](/developers-guide/configuration/environmental-variables#public_project_id).

## The app is empty

A fresh or reset database holds the default project but no elections or questions. Load the demo data with `yarn db:seed:default`. If the app is still empty, check that `PUBLIC_PROJECT_ID` names the project you seeded: `yarn db:seed` writes into the default project.

## A `.env` line is no longer read

`yarn dev`, `yarn db:seed`, `yarn db:seed:teardown`, `yarn check:env-local` and the E2E wrapper `tests/scripts/e2e-run.sh` stop at once, with a line such as:

```text
.env:12: PUBLIC_SUPABASE_ANON_KEY is no longer read: rename it to PUBLIC_SUPABASE_PUBLISHABLE_KEY (the value may stay)
```

Your root `.env` predates the move to publishable and secret keys. The guard `scripts/assert-env-names-current.mjs`, which runs first in each of these commands, prints one line for each finding and never a value. Change each line it names:

- `PUBLIC_SUPABASE_ANON_KEY`: rename it to `PUBLIC_SUPABASE_PUBLISHABLE_KEY`. The value may stay.
- `SUPABASE_SERVICE_ROLE_KEY`: rename it to `SUPABASE_SECRET_KEY` and set it to the `SECRET_KEY` line of `yarn workspace @openvaa/supabase supabase status -o env`. The old value is the legacy service-role JWT, which the next item refuses.
- `SUPABASE_ANON_KEY`: delete it. The frontend and the E2E tests read `PUBLIC_SUPABASE_PUBLISHABLE_KEY`; the integration tests take `SUPABASE_PUBLISHABLE_KEY` from the shell.
- `SUPABASE_SECRET_KEY holds a legacy JWT`: replace the value with the `SECRET_KEY` line of the same command. The Edge Functions accept the service-role JWT only when the stack has no secret key, so with it `account-access` sends no completion witness and the E2E specs that wait for one fail.

The E2E wrapper exits with status 10 in this case, and writes the same lines to `env-names.log` in its run directory.

The Edge Functions' own `apps/supabase/supabase/functions/.env` takes the same renames, and `yarn check:env-local` refuses it on the same lines. No function reads a key from that file, because the runtime injects the keys, so there you may delete any of the three lines instead. That file also needs the two lines that name which key entry the functions read, with the values `apps/supabase/supabase/functions/.env.example` gives them:

```bash
FUNCTIONS_SECRET_KEY_NAME=default
FUNCTIONS_PUBLISHABLE_KEY_NAME=default
```

Restart the stack after changing it (`yarn db:stop && yarn db:start`): a running Edge runtime keeps the environment it started with. Without the two lines, the Edge Functions answer with an error: every one of them without `FUNCTIONS_SECRET_KEY_NAME`, and `account-access`, `contestant-admin` and `send-email` without `FUNCTIONS_PUBLISHABLE_KEY_NAME`.

## `PUBLIC_SUPABASE_PUBLISHABLE_KEY is required but not set`

The frontend throws this when it creates a Supabase client and the root `.env` has no publishable key. Set `PUBLIC_SUPABASE_PUBLISHABLE_KEY` to the `PUBLISHABLE_KEY` line of `yarn workspace @openvaa/supabase supabase status -o env`, as in the [Quick start](/developers-guide/quick-start). A `.env` that still names the key `PUBLIC_SUPABASE_ANON_KEY` is stopped earlier, by the guard above.

## `SUPABASE_SECRET_KEY is required but not set`

`yarn db:seed`, `yarn db:seed:teardown` and the E2E suite (and the dev-seed unit tests' live tier) need the local stack's secret key in the root `.env`. Print the keys with `yarn workspace @openvaa/supabase supabase status -o env` and copy the `SECRET_KEY` line's value into `SUPABASE_SECRET_KEY`, as in the [Quick start](/developers-guide/quick-start). The message also says that `SUPABASE_SERVICE_ROLE_KEY` is no longer read: rename that line if you have it.

## An Edge Function answers `{"error":"Internal server error"}`

An Edge Function returns this fixed message when a variable it requires is missing, and names the variable only in its log. The local functions read `apps/supabase/supabase/functions/.env`, not the root `.env`. Create it from its template, run `yarn check:env-local`, and restart the stack with `yarn db:stop && yarn db:start`. See [Edge Functions](/developers-guide/backend/edge-functions#configuration).

## The frontend shows stale code

Vite's dependency cache or the generated `.svelte-kit` directory can go stale after a branch switch or a dependency update. Clear them with:

```bash
yarn dev:clean
```

`yarn dev` also runs it on every start. If a shared package seems stale, run `yarn build`.

## Starting over with a clean database

`yarn db:reset` deletes all data and rebuilds the database from the migrations and `seed.sql`. `yarn db:reset-with-data` also loads the demo data. `yarn dev:reset` and `yarn dev:reset-with-data` do the same and then start `yarn dev`. Do not reset while the E2E suite is running.

## Commit error: Husky hooks do not run or `husky` is not found

The Git hooks in `.husky/` are installed by the root `prepare` script, which runs `husky`. To install them again, run:

```bash
yarn prepare
```

If the hooks cannot find Node or Yarn, for example because Node comes from a version manager such as nvm that your Git client does not load, see the [Husky documentation](https://typicode.github.io/husky/) on configuring the hooks' environment.

## Playwright: the run stops with `E2E PREFLIGHT FAILED`

Before the first spec, the E2E suite checks that the server on the target port is this checkout's dev server and that it serves the project the suite seeds. The message names the cause and the fix. Usually another server holds the port, or the dev server was started without the suite's `PUBLIC_PROJECT_ID`. See [E2E tests](/developers-guide/development/testing#e2e-tests).

## Playwright: tests fail after changing the locales

Most E2E locators use test ids, but some specs assume the locales that `supportedLocales` in [staticSettings.ts](https://github.com/OpenVAA/voting-advice-application/blob/main/packages/app-shared/src/settings/staticSettings.ts) ships with: `en`, `fi` and `sv`. For example, the localisation permutation spec expects exactly these three. If you change the supported locales, expect those specs to fail.
