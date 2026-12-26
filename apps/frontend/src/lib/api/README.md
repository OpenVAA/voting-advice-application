# Data API

> See also the online doc [Data API and adapters](https://openvaa.org/developers-guide/frontend/data-api-and-adapters) (or [locally](</apps/docs/src/routes/(content)/developers-guide/frontend/data-api-and-adapters/+page.md>))

This directory contains the Data API implementation for the OpenVAA frontend, including:

- Data providers for reading public data
- Feedback writers for submitting feedback
- Support writers for filing support requests
- Data writers for authenticated data operations
- The Supabase adapter, in `adapters/supabase/`, for all data access

The modules at the root of this directory -- `dataProvider.ts`, `dataWriter.ts`, `adminWriter.ts`, `feedbackWriter.ts` and `supportWriter.ts` -- are the only supported way in. Each exports a FACTORY (`createDataProvider`, `createDataWriter`, `createAdminWriter`, `createFeedbackWriter`, `createSupportWriter`) that takes a named `AdapterSource` and returns a fresh adapter for ONE request. There is no module-scope adapter instance to reach for.

See the documentation for detailed information on how the Data API works and how to use it.

## Project administration in the admin writer

The methods that administer projects and the support queue are in `SupabaseProjectAdminWriter`, which `SupabaseAdminWriter` (made by `createAdminWriter`) extends, and the TSDoc of each states whether it acts on the adapter's project and which outcomes it returns. None of them decides who may do what: every authority decision is the database's, made by the function or the row-level security policy the method reaches, and the method maps the SQLSTATE it gets back to a typed outcome.

The projects the caller's grants reach are read without a writer or a project, by `listCallerProjects` in `adminWriter.ts`, through `get_user_projects`.

A request that another program makes for a user carries the user's token instead of cookies. `readBearerCaller` in `bearerCaller.ts` verifies it and answers the user, with their projects and a writer of any of them. `connectedPrograms.ts` reads and answers a program's request to act for the signed-in user, over Supabase Auth's OAuth server.

The outcomes and the codes they stand for (each method's TSDoc lists which of them it returns):

| Outcome                    | Code                                                                                                                                                                                                     |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `forbidden`                | `42501`                                                                                                                                                                                                  |
| `invalid`                  | `22023`, any other `23514`, or an address refused before any call                                                                                                                                        |
| `not-found`                | `P0002`                                                                                                                                                                                                  |
| `duplicate` / `host-taken` | `23505` (an unclaimed invitation of the address, expired or not; a taken host)                                                                                                                           |
| `invalid-locales`          | `23514` naming `projects_locales_check`, or a locale outside `supportedLocales` refused before any call; only `createProject` answers it, and `setProjectLocales` answers `invalid` for the same refusal |
| `invalid-label`            | `OV101`                                                                                                                                                                                                  |
| `reserved-label`           | `OV102`                                                                                                                                                                                                  |
| `no-tenant-zone`           | `OV103`                                                                                                                                                                                                  |
| `own-authority`            | `OV106`                                                                                                                                                                                                  |
| `not-deleted`              | no code: the delete matched no row the caller may delete                                                                                                                                                 |
| `failure`                  | any other code, or a reply that does not match its schema                                                                                                                                                |

`invitations` is a project-scoped table: `scopedFrom('invitations')` adds the adapter's project to every query on it, and `scripts/assert-project-scoped-queries.mjs` holds it to that. The writer's live proof against a local stack is `adapters/supabase/adminWriter/supabaseAdminWriter.integration.test.ts`.
