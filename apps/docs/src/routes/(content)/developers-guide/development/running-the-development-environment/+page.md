# Running the development environment

This page assumes you have the [requirements](/developers-guide/development/requirements) installed, have run `yarn install` and have a root `.env`, as in the [Quick start](/developers-guide/quick-start).

## The Supabase keys in the root `.env`

The root `.env` takes two Supabase keys, both from the local stack's settings, which `yarn workspace @openvaa/supabase supabase status -o env` prints:

- `PUBLIC_SUPABASE_PUBLISHABLE_KEY`: the value of the `PUBLISHABLE_KEY` line. The frontend server and every browser send it.
- `SUPABASE_SECRET_KEY`: the value of the `SECRET_KEY` line. It bypasses row-level security, and only local tooling reads it: the seed commands, the E2E wrapper and the E2E specs.

Don't put the legacy service-role JWT (`SERVICE_ROLE_KEY`) in `SUPABASE_SECRET_KEY`: the Edge Functions accept it only when the stack has no secret key, and the guard below refuses it. [Environment variables](/developers-guide/configuration/environmental-variables) describes both keys.

### A `.env` from before the key rename

A root `.env` copied before the move to publishable and secret keys holds up to three lines that nothing reads any more:

- `PUBLIC_SUPABASE_ANON_KEY`: rename it to `PUBLIC_SUPABASE_PUBLISHABLE_KEY`. The value may stay.
- `SUPABASE_SERVICE_ROLE_KEY`: rename it to `SUPABASE_SECRET_KEY` and set it to the `SECRET_KEY` line of `yarn workspace @openvaa/supabase supabase status -o env`. The old value is the legacy service-role JWT.
- `SUPABASE_ANON_KEY`: delete it.

`scripts/assert-env-names-current.mjs` refuses such a file. It runs first in `yarn dev`, `yarn db:seed` (and so in `yarn db:seed:default` and `yarn db:reset-with-data`), `yarn db:seed:teardown`, `yarn check:env-local` and the E2E wrapper `tests/scripts/e2e-run.sh`, and stops each of them with one line for every retired name it finds, and for a `SUPABASE_SECRET_KEY` that still holds a JWT: the file, the line number and what to do. It prints no value. See [Troubleshooting](/developers-guide/troubleshooting#a-env-line-is-no-longer-read).

## Two families of scripts

The root [`package.json`](https://github.com/OpenVAA/voting-advice-application/blob/main/package.json) has two families of scripts for local development. Run them from the repository root.

- **`db:*`** scripts act on the local Supabase stack only.
- **`dev:*`** scripts, and `yarn dev` itself, run the whole environment: the database, a watcher for the shared packages and the frontend dev server.

### Database scripts

| Command                       | What it does                                                                                                                                   |
| ----------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `yarn db:start`               | Starts the local Supabase stack (`supabase start` in `@openvaa/supabase`).                                                                     |
| `yarn db:stop`                | Stops it.                                                                                                                                      |
| `yarn db:status`              | Prints the running stack's URLs and keys. Keep this output to yourself: it includes the secret key.                                            |
| `yarn db:reset`               | Starts the stack, then recreates the database from the migrations and runs `seed.sql`. **All data is lost.**                                   |
| `yarn db:seed`                | Runs the `@openvaa/dev-seed` CLI. Pass `--template <name>` to choose a template.                                                               |
| `yarn db:seed:default`        | Seeds the `default` demo template.                                                                                                             |
| `yarn db:reset-with-data`     | `yarn db:reset`, then `yarn db:seed:default`.                                                                                                  |
| `yarn db:reset-with-e2e-data` | Resets the database and seeds the `e2e/base` template into the default project. The E2E suite does not need it: it seeds a project of its own. |
| `yarn db:seed:teardown`       | Deletes seeded rows by their external-id prefix.                                                                                               |
| `yarn db:types`               | Regenerates `@openvaa/supabase-types` from the local database (see [Generated types](/developers-guide/backend/generated-types)).              |

[Seed data](/developers-guide/development/seed-data) covers the seed commands and their options.

`yarn db:status`, and `yarn db:start` or `yarn db:reset` on a stack that is already running, print a line such as `Stopped services: [supabase_pooler_openvaa-local]` on standard error. It names the services that `apps/supabase/supabase/config.toml` disables, here the connection pooler (`[db.pooler] enabled = false`). This is expected and not an error: the stack runs without them.

### Two checkouts at once

Every checkout of the repository (the main one and each worktree) drives the same local stack, on the same ports, unless it has a stack slot. To give a checkout a stack of its own, stop the stack it is using and give it a slot from 1 to 9:

```bash
yarn db:stop
yarn stack:slot set 1         # writes the gitignored .stack-slot
yarn db:start                 # starts openvaa-local-s1 on 54420 to 54429
yarn stack:slot show          # the slot's stack name, ports and addresses
```

Slot N moves every Supabase port by 100 × N and the dev server's default port by 10 × N (5183 for slot 1). The `FRONTEND_PORT=5173` that `.env.example` sets pins 5173 in a slotted checkout too; remove that line from `.env` to take the slot's port. The `db:*`, `dev:*` and test scripts, `yarn dev` and `yarn workspace @openvaa/frontend dev` follow the slot by themselves. A command run outside the yarn scripts, such as a bare `supabase` or `psql`, does not: prefix it with `scripts/stack-slot.sh exec`. For mailed sign-in links to open the slot's dev server, set `SITE_URL` in `apps/supabase/supabase/functions/.env` to the value `yarn stack:slot show` names, then run `yarn db:stop` and `yarn db:start`. `yarn stack:slot clear` returns the checkout to the shared stack. Two checkouts given the same slot share a stack again. `apps/supabase/README.md` § Local ports has the details.

### Whole-environment scripts

| Command                    | What it does                                                                     |
| -------------------------- | -------------------------------------------------------------------------------- |
| `yarn dev`                 | Starts everything; see below.                                                    |
| `yarn dev:clean`           | Deletes the frontend's `.svelte-kit` directory and its Vite cache.               |
| `yarn dev:reset`           | `yarn db:reset`, then `yarn dev`: an empty database with only `seed.sql` in it.  |
| `yarn dev:reset-with-data` | `yarn db:reset-with-data`, then `yarn dev`: a fresh database with the demo data. |

## What `yarn dev` does

1. It runs `scripts/assert-env-names-current.mjs`, which stops it if the root `.env` still assigns a retired key name (see [above](#a-env-from-before-the-key-rename)).
2. It runs `yarn db:start`, which starts the local Supabase services as containers.
3. It runs `yarn dev:clean`.
4. It starts two processes side by side with `concurrently`, labelled `watch` and `frontend`:
   - `watch` is `yarn watch:shared`, which runs `turbo watch build` over the packages in `packages/` and rebuilds them when their sources change.
   - `frontend` is `yarn workspace @openvaa/frontend dev`, the Vite dev server.

   If either process fails, `concurrently` stops the other one too (`--kill-others-on-fail`).

Stopping `yarn dev` stops the watcher and the dev server, but not the database: the stack keeps running until you run `yarn db:stop`.

## Running the parts separately

- **The database only:** `yarn db:start`, and `yarn db:stop` when you are done. This is enough for the database tests and for `yarn db:seed`.
- **The frontend only:**

  ```bash
  yarn build
  yarn workspace @openvaa/frontend dev
  ```

  The frontend imports the built output of the shared packages, so build them once first. `yarn build` runs the `build` task of every workspace through Turborepo. The frontend also needs the database running.

- **The package watcher only:** `yarn watch:shared`.

## Ports

The frontend dev server listens on `FRONTEND_PORT` from the root `.env` (5173 in `.env.example`; when the variable is unset, 5173, or 5173 + 10 × N in a checkout with stack slot N). The `FRONTEND_PORT=5173` that `.env.example` sets pins 5173 in a slotted checkout too; remove that line from `.env` to take the slot's port. It uses Vite's `strictPort`, so if the port is taken it exits with an error rather than moving to the next free port. To use another port for a single run, prefix the command:

```bash
FRONTEND_PORT=5273 yarn dev
```

A value set in the shell overrides the one in `.env`. The local Supabase ports are fixed in `apps/supabase/supabase/config.toml`; see [Local services](/developers-guide/backend/intro#local-services). A checkout with a stack slot moves them, and the dev server's default port; see [Two checkouts at once](#two-checkouts-at-once).

The dev server restarts by itself when you edit the root `.env`.

## Resetting

`yarn db:reset` deletes every row, including anything you seeded, and rebuilds the database from the migrations and `seed.sql`. `yarn dev:reset` and `yarn dev:reset-with-data` do the same and then start `yarn dev`. Use them after a schema change or when local data has drifted into a state you no longer want.

If the frontend shows stale code after a dependency or branch change, `yarn dev:clean` (which `yarn dev` already runs on start) clears its caches. See [Troubleshooting](/developers-guide/troubleshooting) for other problems.
