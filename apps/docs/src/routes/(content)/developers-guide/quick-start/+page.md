# Quick start

This page takes a fresh clone to a running app with demo data. The sequence is `yarn install`, a root `.env`, `yarn dev` and one seed command.

Before you start, install what [Requirements](/developers-guide/development/requirements) lists: Node, Yarn and a container runtime for the local Supabase stack.

## 1. Install the dependencies

```bash
yarn install
```

This installs every workspace. The Supabase CLI comes with it, as a dependency of `@openvaa/supabase`, so there is nothing to install globally.

## 2. Create the root `.env`

Copy the template at the repository root:

```bash
cp .env.example .env
```

The frontend, the seed tool and the test harness all read this one file. Never commit it. [Environment variables](/developers-guide/configuration/environmental-variables) describes every variable in it.

Two groups of values matter for a first run:

- **`PUBLIC_PROJECT_ID`** is already set to `00000000-0000-0000-0000-000000000001`, the default project that `apps/supabase/supabase/seed.sql` creates. Keep it. There is no fallback: if the value is empty or is not a UUID, the Supabase adapter throws when it is constructed, and the error message names the variable and this value.
- **The Supabase keys** are placeholders. Start the local stack and print its settings:

  ```bash
  yarn db:start
  yarn workspace @openvaa/supabase supabase status -o env
  ```

  Copy the `PUBLISHABLE_KEY` line's value into `PUBLIC_SUPABASE_PUBLISHABLE_KEY`, and the `SECRET_KEY` line's value into `SUPABASE_SECRET_KEY`. Don't use the legacy `SERVICE_ROLE_KEY` JWT as `SUPABASE_SECRET_KEY`: the Edge Functions ignore it while the stack has a secret key, and the commands below refuse it. The secret key bypasses row-level security. Only local tooling such as the seed command reads it; the frontend never does.

The identity-provider and Edge Function variables can keep their template values for now. They matter only for bank authentication and email.

### A `.env` from before the key rename

The root `.env` once held three other Supabase key lines. If yours still has any of them, change it as follows:

| Line in your `.env`         | What to do                                                                             |
| --------------------------- | -------------------------------------------------------------------------------------- |
| `PUBLIC_SUPABASE_ANON_KEY`  | Rename it to `PUBLIC_SUPABASE_PUBLISHABLE_KEY`. The value may stay.                    |
| `SUPABASE_SERVICE_ROLE_KEY` | Rename it to `SUPABASE_SECRET_KEY` and set it to the `SECRET_KEY` value printed above. |
| `SUPABASE_ANON_KEY`         | Delete it. Nothing reads it any more.                                                  |

The Edge Functions' own `apps/supabase/supabase/functions/.env` takes the same renames. No function reads a key from that file, because the runtime injects the keys, so there you may delete any of the three lines instead. That file also needs the two lines that name which key entry the functions read, with the values `apps/supabase/supabase/functions/.env.example` gives them:

```bash
FUNCTIONS_SECRET_KEY_NAME=default
FUNCTIONS_PUBLISHABLE_KEY_NAME=default
```

Restart the stack after changing it (`yarn db:stop && yarn db:start`): a running Edge runtime keeps the environment it started with. Without the two lines, the Edge Functions answer with an error: all three without `FUNCTIONS_SECRET_KEY_NAME`, and `account-access` and `send-email` without `FUNCTIONS_PUBLISHABLE_KEY_NAME`.

Until you do, `yarn dev`, `yarn db:seed` (with its variants and `yarn db:seed:teardown`), `yarn check:env-local` and the E2E wrapper `tests/scripts/e2e-run.sh` stop before they start anything. Their first step, `scripts/assert-env-names-current.mjs`, prints one line for each retired name, and for a `SUPABASE_SECRET_KEY` that still holds the legacy JWT, with the file, the line number and what to do, and never a value. [Troubleshooting](/developers-guide/troubleshooting#a-env-line-is-no-longer-read) shows the message. `yarn check:env-local` checks both files: it names each line still retired, in either file, and each variable the functions need that the functions' `.env` does not set.

## 3. Start the app

```bash
yarn dev
```

`yarn dev` first checks the root `.env` for a retired key name, then runs `yarn db:start`. It then clears the frontend's build caches (`.svelte-kit` and the Vite cache) and starts two processes side by side: a watcher that rebuilds the shared packages, and the frontend dev server.

The app is at <http://localhost:5173>. The port comes from `FRONTEND_PORT` in `.env`. The dev server uses `strictPort`, so if the port is taken, `yarn dev` fails instead of moving to another port.

## 4. Load demo data

The default project exists and is open for voters, but it has no elections or questions yet. Load the `default` demo template into it:

```bash
yarn db:seed:default
```

To start from a clean database instead, `yarn db:reset-with-data` resets the database (which runs `seed.sql` again) and then loads the same template. Both commands need `SUPABASE_SECRET_KEY`. [Seed data](/developers-guide/development/seed-data) covers the templates, the other options and the two test users.

## 5. Where to look next

- Supabase Studio, the database admin UI, is at <http://127.0.0.1:54323>.
- The local email testing server, which catches every email the stack sends, is at <http://127.0.0.1:54324>.
- [Running the development environment](/developers-guide/development/running-the-development-environment) explains the other `dev:*` and `db:*` scripts.
- [Architecture](/developers-guide/architecture) shows how the packages and the backend fit together.
- [Invitation](/developers-guide/contestant-app/invitation) is the first page on the Contestant app.

If something fails, see [Troubleshooting](/developers-guide/troubleshooting).
