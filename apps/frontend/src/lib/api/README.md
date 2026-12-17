# Data API

> See also the online doc [Data API and adapters](https://openvaa.org/developers-guide/frontend/data-api-and-adapters) (or [locally](</apps/docs/src/routes/(content)/developers-guide/frontend/data-api-and-adapters/+page.md>))

This directory contains the Data API implementation for the OpenVAA frontend, including:

- Data providers for reading public data
- Feedback writers for submitting feedback
- Data writers for authenticated data operations
- The Supabase adapter, in `adapters/supabase/`, for all data access

The four modules at the root of this directory -- `dataProvider.ts`, `dataWriter.ts`, `adminWriter.ts` and `feedbackWriter.ts` -- are the only supported way in. Each exports a FACTORY (`createDataProvider`, `createDataWriter`, `createAdminWriter`, `createFeedbackWriter`) that takes a named `AdapterSource` and returns a fresh adapter for ONE request. There is no module-scope adapter instance to reach for.

See the documentation for detailed information on how the Data API works and how to use it.

## Project administration in the admin writer

`SupabaseAdminWriter` (made by `createAdminWriter`) has eight methods for administering projects and their people. None of them decides who may do what: every authority decision is the database's, made by the function or the row-level security policy the method reaches, and the method maps the SQLSTATE it gets back to a typed outcome.

Four methods act on the project the adapter was built for (`this.projectId`):

| Method                                         | What it asks                                                                                                                | Reaches                                          |
| ---------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------ |
| `listProjectPeople({ scope?, page })`          | One page of the project's own grants, with their holders' addresses, and of its unclaimed invitations, expired ones flagged | `admin_project_people`                           |
| `inviteProjectMember(role, email, expiresAt?)` | An invitation of an address to the project as an `editor` or an `admin`; nothing is mailed                                  | `create_invitations`                             |
| `deleteInvitation(invitationId)`               | The deletion of one unclaimed invitation, expired or not                                                                    | a `DELETE` on `invitations` through `scopedFrom` |
| `revokeGrant(grantId)`                         | The removal of one grant of the project                                                                                     | `admin_revoke_grant`                             |

Four take the projects or the account they act on as arguments and never read `this.projectId`:

| Method                                                                    | What it asks                                                                                                                                       | Reaches                      |
| ------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------- |
| `listMyProjects()`                                                        | Every project the caller's grants reach, with the widest role and the permissions held there                                                       | `get_user_projects`          |
| `listPendingTasksAcross({ projectIds?, kind?, search?, page })`           | One page of the pending tasks of many projects, oldest first                                                                                       | `admin_pending_tasks_across` |
| `createProject({ accountId, name, defaultLocale, locales?, subdomain? })` | A new project in an account, closed to voters; a default or listed locale outside `supportedLocales` is answered `invalid-locales` before any call | `create_project`             |
| `setProjectStatus(projectId, status)`                                     | A project's lifecycle status                                                                                                                       | `set_project_status`         |

The outcomes and the codes they stand for (each method's TSDoc lists which of them it returns):

| Outcome                    | Code                                                                                                    |
| -------------------------- | ------------------------------------------------------------------------------------------------------- |
| `forbidden`                | `42501`                                                                                                 |
| `invalid`                  | `22023`, any other `23514`, or an address refused before any call                                       |
| `not-found`                | `P0002`                                                                                                 |
| `duplicate` / `host-taken` | `23505` (an unclaimed invitation of the address, expired or not; a taken host)                          |
| `invalid-locales`          | `23514` naming `projects_locales_check`, or a locale outside `supportedLocales` refused before any call |
| `invalid-label`            | `OV101`                                                                                                 |
| `reserved-label`           | `OV102`                                                                                                 |
| `no-tenant-zone`           | `OV103`                                                                                                 |
| `own-authority`            | `OV106`                                                                                                 |
| `not-deleted`              | no code: the delete matched no row the caller may delete                                                |
| `failure`                  | any other code, or a reply that does not match its schema                                               |

### Enabled features and the contact opt-in

Three more methods read and write a project's enabled features and a project admin's contact opt-in:

| Method                                    | What it asks                                                                                                                                           | Reaches                    |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------- |
| `getEnabledFeatures()`                    | The adapter's project's feature keywords: its own list, or the deployment's default (`{llm}`) when it has none; any holder of `project.read_structure` | `project_features`         |
| `setAdminContactOptIn(optIn)`             | Whether the caller, a direct admin of the adapter's project, receives its support-ticket notifications; the address is never published                 | `set_admin_contact_opt_in` |
| `setProjectFeatures(projectId, features)` | The feature keywords of the project named (never `this.projectId`), or `null` to reset it to the deployment's default; account and global admins only  | `set_project_features`     |

`setProjectFeatures` answers `invalid` for both `22023` and `23514` (a malformed or repeated keyword), and `not-found` for `P0002` (told only to a global admin). `getEnabledFeatures` answers `forbidden` for `42501` and `failure` for any other code or a list that does not match `FeatureListSchema`. `setAdminContactOptIn` answers `forbidden` for `42501`, a missing project included, and `invalid` for `22023`. The server gate of a feature keyword is `featureEnabled` / `requireFeatureAction` in `lib/server/admin/requireFeature.ts`.

`invitations` is a project-scoped table: `scopedFrom('invitations')` adds the adapter's project to every query on it, and `scripts/assert-project-scoped-queries.mjs` holds it to that. The writer's live proof against a local stack is `adapters/supabase/adminWriter/supabaseAdminWriter.integration.test.ts`.
