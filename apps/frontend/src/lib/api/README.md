# Data API

> See also the online doc [Data API and adapters](https://openvaa.org/developers-guide/frontend/data-api-and-adapters) (or [locally](</apps/docs/src/routes/(content)/developers-guide/frontend/data-api-and-adapters/+page.md>))

This directory contains the Data API implementation for the OpenVAA frontend, including:

- Data providers for reading public data
- Feedback writers for submitting feedback
- Support writers for filing support requests
- Data writers for authenticated data operations
- Session writers for signing a request in and out on the server
- The Supabase adapter, in `adapters/supabase/`, for all data access

The modules at the root of this directory -- `dataProvider.ts`, `dataWriter.ts`, `adminWriter.ts`, `sessionWriter.ts`, `feedbackWriter.ts` and `supportWriter.ts` -- are the only supported way in. Each exports a FACTORY (`createDataProvider`, `createDataWriter`, `createAdminWriter`, `createAccountAdminWriter`, `createSessionWriter`, `createFeedbackWriter`, `createSupportWriter`) that returns a fresh adapter for ONE request, typed as the interface under `base/` it implements. Every factory takes a named `AdapterSource`, except `createSessionWriter`, which takes the request's `locals` or a page load's `client`, and `createAccountAdminWriter`, which takes its `fetch` and `locals`. A caller sees the methods, never the Supabase class. What a caller needs beyond them is a new method of the interface. There is no module-scope adapter instance to reach for.

See the documentation for detailed information on how the Data API works and how to use it.

## Project administration in the admin writer

`AdminWriter`, in `base/adminWriter/`, is the interface of all that the Admin App reads and writes, one file per subject with the outcomes its methods answer. It names nothing of Supabase or Postgres, and code outside `adapters/` knows no more of the writer than this. `SupabaseAdminWriter` implements it through a chain of classes, one per subject.

The methods on accounts, plans and templates and on the projects of many accounts, creating a project included, are in `SupabaseAccountAdminWriter`, which implements `AccountAdminWriter`. Each acts on the account or project it is given and none on the adapter's project, so `createAccountAdminWriter` makes one for a request that names no project. `SupabaseProjectAdminWriter` extends it with the methods that administer one project and the support queue, and `SupabaseAdminWriter` (made by `createAdminWriter`) extends that one. The TSDoc of each method, in the interface, states whether it acts on the adapter's project and which outcomes it returns. None of them decides who may do what: every authority decision is the database's, made by the function or the row-level security policy the method reaches, and the method maps the SQLSTATE it gets back to a typed outcome.

The projects the caller's grants reach are read by `listCallerProjects` of `AccountAdminWriter`, through `get_user_projects`, with no project. `listCallerProjects` in `adminWriter.ts` reads them for one request, given its `fetch` and `locals`.

A request that another program makes for a user carries the user's token instead of cookies. `readBearerCaller` in `bearerCaller.ts` verifies it and answers the user, with their projects and a writer of any of them. The writer `createPreviewingAdminWriter` makes for a program previews what the program may change, and changes nothing. A user answers a program's request to act for them through the methods of `ProgramAdminWriter`.

The outcomes and the codes they stand for (each method's TSDoc lists which of them it returns):

| Outcome                    | Code                                                                                                                                                                                                                       |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `forbidden`                | `42501`                                                                                                                                                                                                                    |
| `invalid`                  | `22023`, any other `23514`, or a value refused before any call                                                                                                                                                             |
| `not-found`                | `P0002`                                                                                                                                                                                                                    |
| `duplicate` / `host-taken` | `23505` (an unclaimed invitation of the address, expired or not, or an account's admin; a taken host)                                                                                                                      |
| `invalid-locales`          | `23514` naming `projects_locales_check`, or a locale outside `supportedLocales` refused before any call; only `createProject` and `setUpAccount` answer it, and `setProjectLocales` answers `invalid` for the same refusal |
| `invalid-label`            | `OV101`                                                                                                                                                                                                                    |
| `reserved-label`           | `OV102`                                                                                                                                                                                                                    |
| `no-tenant-zone`           | `OV103`                                                                                                                                                                                                                    |
| `primary-host`             | `OV104`                                                                                                                                                                                                                    |
| `own-authority`            | `OV106`                                                                                                                                                                                                                    |
| `project-limit`            | `OV108`                                                                                                                                                                                                                    |
| `feature-not-allowed`      | `OV109`                                                                                                                                                                                                                    |
| `key-reused`               | `OV110`                                                                                                                                                                                                                    |
| `archived-limit`           | `OV111`                                                                                                                                                                                                                    |
| `no-plan`                  | `OV113`                                                                                                                                                                                                                    |
| `protected-election`       | `OV114`                                                                                                                                                                                                                    |
| `not-changed`              | no code: the write matched no row the caller may change                                                                                                                                                                    |
| `not-deleted`              | no code: the delete matched no row the caller may delete                                                                                                                                                                   |
| `storage-full`             | no code: `storage_has_room` answered false                                                                                                                                                                                 |
| `limited` / `not-sent`     | no code: what the `account-access` Edge Function answered to `mailAdminInvitation`; `limited` can be asked for again later                                                                                                 |
| `failure`                  | any other code, or a reply that does not match its schema                                                                                                                                                                  |

`invitations` is a project-scoped table: `scopedFrom('invitations')` adds the adapter's project to every query on it, and `scripts/assert-project-scoped-queries.mjs` holds it to that. The writer's live proof against a local stack is `adapters/supabase/adminWriter/supabaseAdminWriter.integration.test.ts`.
