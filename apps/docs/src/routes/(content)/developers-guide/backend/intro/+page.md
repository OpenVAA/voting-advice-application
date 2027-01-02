# Backend overview

The OpenVAA backend is a [Supabase](https://supabase.com/docs) project: a PostgreSQL database with its schema, row-level security (RLS) policies and database functions, together with Supabase Auth, Storage and six Edge Functions. All of it lives in the [`apps/supabase`](https://github.com/OpenVAA/voting-advice-application/tree/main/apps/supabase) workspace, `@openvaa/supabase`.

In local development the Supabase CLI runs the whole stack on your machine. `yarn db:start` starts it, and `yarn dev` starts it before it starts the frontend dev server. In production the same schema runs on a hosted Supabase project; see [Deployment](/developers-guide/deployment).

## Pages in this section

- [Authentication and authorisation](/developers-guide/backend/authentication): sessions, grants, the access-token hook, row-level security and column grants.
- [Edge Functions](/developers-guide/backend/edge-functions): `account-access`, `account-notice`, `contestant-admin`, `identity-callback`, `limit-notify`, `mass-mail`, `password-sign-in`, `support-notify` and `voter-session`.
- [Email](/developers-guide/backend/email): how the application and Supabase Auth send email, and where to read it locally.
- [Data import and deletion](/developers-guide/backend/data-import-and-deletion): the bulk import and delete functions.
- [Generated types](/developers-guide/backend/generated-types): the `@openvaa/supabase-types` package and `yarn db:types`.
- [Seed data (dev-seed)](/developers-guide/development/seed-data): the baseline `seed.sql` and the `@openvaa/dev-seed` templates.

## Schema and migrations

The SQL lives in two directories under `apps/supabase/supabase/`. `schema/` is the schema as it is now, and `migrations/` is what a database is built from.

| Directory     | What it is                                                                                                                                                                                                                                                                                                                       |
| ------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `schema/`     | The current view of the schema. Hand-edited SQL files, numbered by concern. The Supabase CLI never reads this directory, because `config.toml` sets `schema_paths = []`.                                                                                                                                                         |
| `migrations/` | What a database is built from: the frozen baseline `00001_initial_schema.sql`, then one appended migration per schema change, named by the next five-digit version, an underscore and a name, such as `00002_add_example.sql`. `supabase db reset` applies them in version order. A migration is never edited once it is listed. |

Beside them, `migrations.manifest.json` lists every migration in version order with the sha256 of its bytes. Its `baseline.commit` names the commit whose `schema/` the baseline was generated from; that commit carries the tag `schema-baseline-00001`.

The [`schema/`](https://github.com/OpenVAA/voting-advice-application/tree/main/apps/supabase/supabase/schema) files are grouped by their number:

| Files       | Contents                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `000`–`011` | enum types, role settings, utility functions and validation functions                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `100`–`115` | content tables: tenancy, elections, entities, questions, nominations, answers, app settings, feedback, admin jobs, deployment settings, the admin audit log, contestant requests, support requests, administrators' opt-ins to support notices, plans with their limits, and what users let connected programs reach                                                                                                                                                                                                                 |
| `200`       | indexes                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `300`–`310` | auth tables, auth functions, RLS policies, column grants, terms-of-use acceptances, invitations, project domains, the audit triggers, account limits and suspensions, the users left without access, and account invitations                                                                                                                                                                                                                                                                                                         |
| `400`       | storage buckets, storage policies and storage cleanup                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `500`–`535` | external ids, bulk operations, email helpers, entity functions, admin functions, question functions, invitation functions, and the functions of the contestant administration, nomination review, tenancy, access, project settings, support requests, structure, entities, texts, mailings, the official list, accounts and their people, mail counts, project templates, plans, limit notices, connected programs, content rules, changes by programs, retention and account deletion, and the drafts of AI-written question texts |
| `600`       | the database's own scheduled jobs, run by `pg_cron`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `900`       | helper functions for the pgTAP tests                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |

A schema change is one commit with three parts:

1. Edit the `schema/` file that owns the concern.
2. Write the same change as a new migration, `migrations/<version>_<name>.sql`. The version is the next five-digit number after the highest in the manifest, and the name is lower-case letters, digits and underscores. A file that `supabase migration new` names with a timestamp is renamed to the next number.
3. Add the migration's line, with its sha256 from `shasum -a 256 <file>`, to the end of `migrations.manifest.json`.

Then run `yarn check:schema-equivalence`, which builds one database from `schema/` and one from `migrations/` and fails when the two differ. It needs Docker, and runs in CI in the `sql-lint` job. Run `yarn db:reset` to recreate the local database from the migrations, and `yarn db:types` to regenerate the TypeScript types (see [Generated types](/developers-guide/backend/generated-types)); commit the types with the same change. Read the migration you wrote before you commit: nothing else shows a policy or grant that changed by accident.

`yarn assert:migrations-frozen`, which `yarn lint:check` runs, fails when a listed migration's bytes change, when a migration has no manifest line, and when versions repeat, go down or leave a gap. The check proves that the listed migrations are unchanged, not that either directory is correct.

The two storage buckets are created by the migration. A deployment's own rows, such as its project, are written by `infra/scripts/bootstrap.sql`.

## Project scoping

[`100-tenancy.sql`](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/supabase/supabase/schema/100-tenancy.sql) defines two tables, `public.accounts` and `public.projects`. Every content table references a project through its `project_id` column. A project is shown to voters only while its `open_for_voters` column is `true` and its `status` is `active`; `open_for_voters` defaults to `false`.

In `single` mode, the default, a frontend deployment serves one project, named by `PUBLIC_PROJECT_ID` in the repo-root `.env`; in `host` mode it serves the project each request's host belongs to (see [Project resolution](/developers-guide/configuration/environmental-variables#project-resolution)). The baseline [`seed.sql`](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/supabase/supabase/seed.sql) creates a default account and a default project, open for voters, whose id is the value `.env.example` gives:

```bash
PUBLIC_PROJECT_ID=00000000-0000-0000-0000-000000000001
```

The variable has no fallback. In `single` mode, when it is unset or is not a canonical UUID, a production server refuses to start and a dev server fails every request but the health check, instead of serving some other project. The Supabase adapter takes the request's project and does not read the variable. Of the Edge Functions, `account-access`, `contestant-admin`, `support-notify` and `mass-mail` read it in single mode and serve that project alone; `identity-callback` takes the project from the request.

## Tests and SQL lint

The pgTAP tests are in [`apps/supabase/supabase/tests/database/`](https://github.com/OpenVAA/voting-advice-application/tree/main/apps/supabase/supabase/tests/database). Each file runs inside one transaction that it rolls back at the end, and builds its fixtures with `create_test_data()` from `00-helpers.test.sql`. Run them against the local stack:

```bash
yarn workspace @openvaa/supabase test:db
```

The pure helpers of the Edge Functions have Vitest unit tests, which `yarn workspace @openvaa/supabase test:unit` runs and the root `yarn test:unit` includes.

`yarn db:lint:sql` needs the local stack running. It runs `supabase db lint` over the function bodies of the `public` schema, and then `apps/supabase/scripts/lint-schema.mjs`, which fails on a `public` table without RLS or on a policy whose read and write permissions are not kept separate, and warns about a foreign key without a covering index.

## Local services

`apps/supabase/supabase/config.toml` sets the local ports. The ones you use most:

| Port    | `config.toml` key   | Service                                                                                                                 |
| ------- | ------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| `54321` | `[api] port`        | the API URL (`PUBLIC_SUPABASE_URL`), through which clients reach the database API, Auth, Storage and the Edge Functions |
| `54322` | `[db] port`         | PostgreSQL                                                                                                              |
| `54323` | `[studio] port`     | Supabase Studio, the local admin UI                                                                                     |
| `54324` | `[local_smtp] port` | Mailpit, the email testing server's web interface (see [Email](/developers-guide/backend/email))                        |

`yarn db:status` prints the local URLs and keys of the running stack, and `yarn db:stop` stops it.
