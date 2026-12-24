# Seed data (dev-seed)

A local database gets its data in two layers:

1. **The baseline**, [`apps/supabase/supabase/seed.sql`](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/supabase/supabase/seed.sql): a default project, two test users and the local settings. The Supabase CLI applies it when it creates the database.
2. **Generated content** from the [`@openvaa/dev-seed`](https://github.com/OpenVAA/voting-advice-application/tree/main/packages/dev-seed) package: elections, constituencies, organizations, candidates, questions, nominations and answers, written on demand from a template.

Both are for local development and testing only. Do not apply either to a production database.

## The baseline: `seed.sql`

`config.toml` enables `[db.seed]` with `sql_paths = ["./seed.sql"]`, so the CLI runs `seed.sql` after the migration whenever it recreates the database: on every `yarn db:reset`, which drops all existing data. The file's own header says it also runs on the first `supabase start`, when the database is created.

It creates:

- the default account and the default project, id `00000000-0000-0000-0000-000000000001`, open for voters, with an empty app settings row (this is the project `PUBLIC_PROJECT_ID` names in `.env.example`; see [Backend overview](/developers-guide/backend/intro#project-scoping));
- two test users with the password `password123`, and the grants that give them their authority:

  | Email                    | Grant                                                               | Use                              |
  | ------------------------ | ------------------------------------------------------------------- | -------------------------------- |
  | `admin@openvaa.test`     | project `admin` on the default project                              | signing in to the Admin App      |
  | `candidate@openvaa.test` | entity `editor` on the seeded, confirmed candidate "Test Candidate" | signing in to the Contestant App |

- local settings: the Storage API address and, as the `secret_key` row the storage cleanup triggers send as a bearer token, the local stack's demo legacy service-role JWT, and `behind_cloudflare = true` in `private.deployment_settings`, so that the E2E suite can give each feedback request its own rate-limit bucket. The demo JWT is the same for every local Supabase stack, and so are the local Supabase CLI's default `sb_publishable_` and `sb_secret_` keys: `yarn check:seed` reports any of them it finds in a deployed database as a demo key.

The baseline holds no elections or questions; those come from dev-seed.

## Generated content: `@openvaa/dev-seed`

| Command                       | What it does                                                                             |
| ----------------------------- | ---------------------------------------------------------------------------------------- |
| `yarn db:seed`                | runs the `seed` script of `@openvaa/dev-seed`; without `--template` it applies `default` |
| `yarn db:seed:default`        | `yarn db:seed --template default`                                                        |
| `yarn db:reset-with-data`     | `yarn db:reset`, then `yarn db:seed:default`                                             |
| `yarn db:reset-with-e2e-data` | resets the database and seeds the `e2e/base` template                                    |
| `yarn dev:reset-with-data`    | `yarn db:reset-with-data`, then `yarn dev`                                               |
| `yarn db:seed:teardown`       | runs the `seed:teardown` script, which removes seeded rows (see [Teardown](#teardown))   |

For example, to reset the database and load the end-to-end test dataset instead of the demo one:

```bash
yarn db:reset
yarn db:seed --template e2e/base
```

The `seed` command takes these options:

| Option                            | Meaning                                                                                                                                                                                                                                                     |
| --------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `-t`, `--template <name-or-path>` | a built-in template name, or a path ending in `.ts`, `.js` or `.json` to a custom template, or a question interchange file (`.json` with `format` `openvaa-questions`, or `.csv`); default `default`                                                        |
| `--seed <integer>`                | overrides the template's random seed                                                                                                                                                                                                                        |
| `--external-id-prefix <str>`      | overrides the prefix of the generated records' `external_id`s                                                                                                                                                                                               |
| `--project-id <uuid>`             | seeds into this project instead of the template's; required for a Supabase URL that is not local                                                                                                                                                            |
| `--allow-remote`                  | permits a Supabase URL that is not local; without it the command refuses any host but `localhost`, `127.0.0.0/8` and the local stack's own names; requires `--project-id`                                                                                   |
| `--confirm-ref <ref>`             | required to seed the `load` or `load-served` template into a Supabase URL that is not local: the URL must be `https://<ref>.supabase.co`, and `<ref>` must equal this value and the staging `project_ref` in `infra/envs/staging/supabase/terraform.tfvars` |
| `-h`, `--help`                    | prints the usage, including the built-in templates                                                                                                                                                                                                          |

The command loads the repo-root `.env` itself. It needs `SUPABASE_URL`, or `PUBLIC_SUPABASE_URL` when that is unset, and `SUPABASE_SECRET_KEY`, and it writes with a client acting as the `service_role` role through the [`bulk_import`](/developers-guide/backend/data-import-and-deletion) database function into the template's project, or the one `--project-id` names.

### Built-in templates

The built-in templates are the keys of `BUILT_IN_TEMPLATES` in [`packages/dev-seed/src/templates/index.ts`](https://github.com/OpenVAA/voting-advice-application/blob/main/packages/dev-seed/src/templates/index.ts):

- **`default`**: a demo election for people working on the app: constituencies, organizations, candidates with portraits, and questions with answers clustered by organization, translated into every supported locale. Its records' `external_id`s start with `seed_`.
- **`e2e/base`**: the dataset the Playwright specs depend on, in one locale.
- **`smoke`**: 1001 candidates with one nomination each, no auth user, prefix `smoke_`, for seeding a hosted project once with `--allow-remote --project-id` set to the deployment's `public_project_id` ([the package README's `smoke` section](https://github.com/OpenVAA/voting-advice-application/blob/main/packages/dev-seed/README.md#smoke)).
- **`load`** and **`load-served`**: 5,000 candidates in one election, without portraits, prefix `load_`, for the load test; `load-served` writes no settings row, for the project a deployment serves ([the package README's `load` and `load-served` section](https://github.com/OpenVAA/voting-advice-application/blob/main/packages/dev-seed/README.md#load-and-load-served)).
- **`perm-*`** and **`show-feedback-survey`**: small datasets for individual E2E specs, each covering one permutation of the app settings or of the election and constituency layout (for example `perm-1e1cg1co`, `perm-access-disable` and `perm-closed-project`).

### Custom templates

Pass a path to `--template` to use a template of your own. The package README explains how to write one: [Authoring custom templates](https://github.com/OpenVAA/voting-advice-application/blob/main/packages/dev-seed/README.md#authoring-custom-templates).

A question interchange file seeds exactly its categories and questions: see [Question interchange format § Loading a file with dev-seed](/developers-guide/backend/question-interchange-format#loading-a-file-with-dev-seed).

A template's app settings are checked against `StoredSettingsSchema`, the schema the application reads them with (see [App settings](/developers-guide/configuration/app-settings)), before they are written. A setting the schema refuses, such as a misspelt key or a registration mode that does not exist, stops the command with an error naming the template and the path of the setting, and no settings row is written.

A template's `app_settings` row may also declare a `customization`, the project's branding and texts, whose images and fonts name files in [`packages/dev-seed/src/assets/branding/`](https://github.com/OpenVAA/voting-advice-application/tree/main/packages/dev-seed/src/assets/branding). The seed checks it with `validateStoredCustomization` before it writes anything, then replaces the project's branding files and its whole stored customization. See [App customization](/developers-guide/configuration/app-customization) and the package README's [Template shape reference](https://github.com/OpenVAA/voting-advice-application/blob/main/packages/dev-seed/README.md#template-shape-reference).

A video in the `custom_data` of a question or a question category needs caption files, or `noSpeech: true` with a `description`. Otherwise the command stops before it writes anything. See [Video content](/developers-guide/configuration/video-content).

### Teardown

`yarn db:seed:teardown` deletes every record whose `external_id` starts with a prefix, `seed_` by default, from the content tables, and removes the seeded candidates' portraits from the `public-assets` bucket. It keeps the accounts, projects, app settings and storage settings. Without `--project-id` it clears the default project and reopens it to voters. With `--project-id <uuid>` it clears that project and never reopens a project. A Supabase URL that is not local requires `--project-id`. Pass `--prefix <str>` (at least two characters) to remove the records of a template that uses another prefix. The prefix is the only check: anything else that shares it is deleted too.

### Election-scale datasets

A seed or teardown of at most 1,000 rows, which covers the demo and every end-to-end dataset, is one database transaction: it writes or deletes everything or nothing. A larger dataset, such as the `load` template's 5,000 candidates, is written and deleted in several calls of at most 1,000 rows, so that no call outlasts a hosted project's statement timeout. Each call is then its own transaction: a failure leaves the earlier calls' rows in place, and running the same command again completes it. The package README describes the split: [Writes at election scale](https://github.com/OpenVAA/voting-advice-application/blob/main/packages/dev-seed/README.md#writes-at-election-scale).

### Test users

dev-seed creates no users. Sign in with the two `seed.sql` users above; the E2E suite creates the users it needs through its own test harness.
