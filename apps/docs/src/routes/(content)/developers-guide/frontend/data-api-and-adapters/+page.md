# Data API and adapters

The Data API in [`#lib/api`](https://github.com/OpenVAA/voting-advice-application/tree/main/apps/frontend/src/lib/api) is how the frontend reads and writes data. Layouts, pages, contexts and server routes never query Supabase themselves; they ask the Data API for an adapter and call its methods.

## The six entry points

Six modules at the root of `#lib/api` are the only way in. Each exports a factory, which returns an interface that names no database:

| Module              | Factory                | Returns          | Used for                                                                                                                                                                              |
| ------------------- | ---------------------- | ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `dataProvider.ts`   | `createDataProvider`   | `DataProvider`   | Reading public data: app settings, the project's locale settings and its public analytics settings, app customization, elections, constituencies, nominations, entities and questions |
| `dataWriter.ts`     | `createDataWriter`     | `DataWriter`     | Contestant authentication, registration, address confirmation and passwords; reading and writing the signed-in user's entities; the Admin App's job endpoints                         |
| `adminWriter.ts`    | `createAdminWriter`    | `AdminWriter`    | Everything the Admin App writes                                                                                                                                                       |
| `sessionWriter.ts`  | `createSessionWriter`  | `SessionWriter`  | A request's own session on the server: signing in and out, refreshing it, the identity provider's sign-in and counting a visit                                                        |
| `feedbackWriter.ts` | `createFeedbackWriter` | `FeedbackWriter` | Feedback from the Voter App and the Contestant App                                                                                                                                    |
| `supportWriter.ts`  | `createSupportWriter`  | `SupportWriter`  | Support requests from the support form                                                                                                                                                |

Every call returns a new adapter for one request, or one Admin App job. No adapter is shared between requests: an ESLint rule bans constructing an adapter at module scope, and `src/lib/_guards/eslint-adapter-singleton-guard.test.ts` checks that the rule still fires.

## Where the client comes from

Every factory takes an `AdapterSource`, except `createSessionWriter`, which takes the request's `locals` or a page load's `client`, and `createAccountAdminWriter`, which takes its `fetch` and `locals`. An `AdapterSource` names where the adapter's Supabase client comes from. There are three arms, and each one names a client, so a caller that supplies none does not compile:

- **`{ fetch, locals }`**: a server load, form action or endpoint. The adapter uses the per-request client that `hooks.server.ts` put on `event.locals`, and the request's project, `locals.projectId`.
- **`{ fetch, client, projectId }`**: a caller that already holds a client. A universal load builds one with `createSupabaseUniversalClient` from the Supabase auth cookies that `routes/+layout.server.ts` passes down, and takes the project from the root data beside it. An Admin App job passes the client from `createSupabaseJobClient` and the project of the request that started it. A route that must run without a session passes `createSupabaseAnonClient({ fetch })`.
- **`{ fetch, browser: true, projectId }`**: browser-only code. The adapter uses the tab's single client from `#lib/supabase/browser.ts`, and the page's project, `page.data.projectId`.

Every arm also accepts `locale` and `defaultLocale`, the locales the adapter extracts localized values in. A method's own `locale` option overrides them.

The root layout's universal load, `routes/+layout.ts`, shows the `client` arm:

```ts
import { createDataProvider, createSupabaseUniversalClient } from '#lib/api/dataProvider.ts';
import { getLocale } from '#lib/paraglide/runtime.js';

export async function load({ data, fetch }) {
  const lang = getLocale();
  const supabaseClient = createSupabaseUniversalClient({ fetch, cookies: data.supabaseCookies });
  const dataProvider = createDataProvider({ fetch, client: supabaseClient, projectId: data.projectId, locale: lang });
  const appSettingsData = await dataProvider.getAppSettings().catch((e) => e);
  // …
}
```

Outside `#lib/api` and `#lib/supabase`, code may not read a Supabase client off `locals` or an adapter: an ESLint adapter-boundary rule bans it, with an annotated allowlist in `apps/frontend/eslint.config.mjs`.

## The project

Every adapter is built for one project, the project of the request it serves, except the session writer and the account writer, which have none. The project-resolution handle in `hooks.server.ts` decides it per request and puts it on `locals.projectId`; the root layout passes it to the page as `page.data.projectId`. Every `AdapterSource` arm requires it, and there is no environment fallback: an adapter never reads `PUBLIC_PROJECT_ID`. That variable is read only by `#lib/server/project/resolution.ts`, in `single` mode, to pin the one project the deployment serves.

A `locals` source whose request names no project builds no adapter. `createAccountAdminWriter`, for the operations on accounts, always builds a writer with none, from the request's `fetch` and `locals`. Of the factories that take an `AdapterSource`, only `createDataWriter` takes one without a project: its `DataWriterSource` also accepts `projectId: null` on every arm, `client` and `browser` for a projectless page such as the central host's login and password pages, and `locals` for the central host's sign-in and mailed links. The sign-out, logout and set-password methods of that writer, `claimAdminInvitations` and the Admin App's password recovery work, and every project-scoped method throws `No project for this page` before it sends a request.

### The Admin App on the central host

In `host` mode the Admin App is served on the deployment's central host, which serves no project of its own, so the project is named in the path: `/admin/<project>/…`. The named-project handle in `hooks.server.ts`, the only place a project the client names becomes `locals.projectId`, admits it only when the signed-in caller's grants on that project, read from the database, include an admin grant, and answers a signed-in caller with no such grant 404, as for a project that does not exist. A visit to a protected Admin App page with no project named lands on the caller's first admin project, by name. A caller with no admin project is sent to `/admin/start` when they administer an account or the deployment, and signed out with `userNotAuthorized` otherwise. When the caller's project list, or their grants on the named project, cannot be read, the request is answered with a bare 503 and nobody is signed out; a reload recovers. A request for a protected page with no session goes to the Admin App's login page. In `single` mode the Admin App keeps `/admin/…`, and a path naming any project but the pinned one answers 404. The protected layout's own admission and the database's policies stay the second line.

## Reading data

`SupabaseDataProvider` extends `UniversalAdapter` through the `supabaseAdapterMixin`.

- **Project scope.** The mixin takes the project id from its configuration, once, and throws when it is empty or not a UUID. There is no fallback project. Every read and write on a project-scoped table goes through `scopedFrom(table)`, which appends the project filter to reads, updates and deletes and supplies the project column on inserts. See [Project scoping](/developers-guide/backend/intro#project-scoping).
- **Row-level security.** Every client the frontend builds uses the publishable key, which acts as the `anon` role, and, when there is one, the user's session. Row-level security therefore decides what each read and write may touch. The secret key is never read under `apps/frontend/src`. See [Row-level security and column grants](/developers-guide/backend/authentication#row-level-security-and-column-grants).
- **Paging.** Large reads are fetched page by page, `SUPABASE_PAGE_SIZE` rows at a time, a constant in `apps/frontend/src/lib/api/adapters/supabase/pageSize.ts`. The page size must equal PostgREST's `max_rows`: a unit test holds it equal to `max_rows` in `apps/supabase/supabase/config.toml` and in `infra/modules/supabase/hosted-settings.json`, and the hosted-settings parity guard, run by `yarn lint:check`, compares the three as well.
- **Localization.** Localized JSONB columns are extracted in the adapter's locale with `getLocalized`, falling back to `defaultLocale`. See [Multi-locale data](/developers-guide/localization/storing-multi-locale-data).
- **Processing.** Each public `getFoo` method of `SupabaseDataProvider` processes the raw data before it reaches the `DataRoot`, for example by checking the contrast of the colors of elections, entities and question categories. The colour of each of these reaches the `DataRoot` as a hex colour or the empty string, never as the stored text.

## Writing data

- **`SupabaseDataWriter`** extends `UniversalDataWriter`. It uses Supabase Auth through `this.supabase.auth`, with the session kept in cookies. `logout` calls the app's own server route instead of Supabase. Its URL is in `UNIVERSAL_API_ROUTES`.
- **`SupabaseAdminWriter`** implements `AdminWriter`, the interface in `apps/frontend/src/lib/api/base/adminWriter/` that the Admin App's [Commands](/developers-guide/admin-app#commands) are written against and that names nothing of Supabase or Postgres. Its own part is the methods on the drafts a language model wrote (`saveQuestionAiDrafts`, `listQuestionAiDrafts` and `resolveQuestionAiDrafts`), the methods on jobs (`startJobRecord`, `updateJobRecord`, `listJobRecords`, `getJobRecord` and `stopJobs`) and `callerMayOnProject`, which checks the caller's grant. It inherits the rest from a chain of classes in the same folder, one per subject, such as `SupabaseMailingAdminWriter` for mass mail, `SupabaseProgramAdminWriter` for connected programs and `SupabaseCollectionAdminWriter`, which lists, reads, creates, saves (over the version the row was read with) and deletes the rows of a collection the Admin App describes. The long-running job features in `#lib/server/admin/features` build it with a job client, so every write runs as the admin who started the job.
  Among its project-administration methods, `setProjectLocales(projectId, locales, defaultLocale)` writes the offered locales and the default of the project it names through `set_project_locales`. A holder of `project.edit_project_settings` on that project may call it: its admins, its account's admins and a global admin. A `null` list offers every supported locale. A locale outside `supportedLocales`, an empty list, a repeat or a default outside the list is answered `invalid` before any request is made. `createProject` checks the locales of the project it creates in the same way, with the same helper, and answers `invalid-locales` before any request for a locale outside `supportedLocales`. The Admin App's own Languages form saves through `saveProjectSettings` instead; `setProjectLocales` is for downstream pages. A server that calls it through `setProjectLocalesAndRefresh` (`#lib/server/i18n/setProjectLocales.ts`) serves the change from its next request of that project, and another server process picks it up on the project's first request at least 10 seconds after its last read, and serves it from the requests after that read has finished ([Locale resolution](/developers-guide/localization/locale-resolution#one-address-per-locale)).
- **`SupabaseSessionWriter`** implements `SessionWriter`, the session of one request on the server: the login actions, the mailed links, the identity provider's callback, the logout endpoint and the request hook sign in and out through it. `createSessionWriter` takes the request's `locals` and serves a request that names no project. The load of an Admin App page passes its `client` instead, only to ask `isSignedOut`.
- **`SupabaseFeedbackWriter`** inserts into `public.feedback`, with the project id of the adapter, filling in a missing date and, in the browser, the page's route id and the user agent, which it cuts to 512 characters. The `anon_insert_feedback` policy, or `authenticated_insert_feedback` for a signed-in user, and a rate-limit trigger gate the insert. The database also refuses feedback for an archived project (`OV105`), a rating outside 1 to 5, a description over 4,000 characters, a `url` (the route id) over 256 and a user agent over 512. When the client's date is more than a day off, it stores the time of the insert instead.
- **`SupabaseSupportWriter`** files a support request in the adapter's project through `file_support_ticket`, and answers an outcome rather than throwing. `SupportForm` reaches it through `AppContext.fileSupportTicket`.

In components, the writers are reached through the contexts: `ContestantContext` stores what its user edits through the Contestant App's [Commands](#commands-of-the-contestant-app) and otherwise, as `AuthContext` does, wraps the data writer, `AdminContext` offers the Admin App's [Commands](/developers-guide/admin-app#commands), `AppContext.sendFeedback` posts feedback, and `AppContext.fileSupportTicket` files a support request. These wrappers build their writers with the `browser` arm.

### Commands of the Contestant App

What a candidate or an organization stores goes through Commands, as [the Admin App's changes](/developers-guide/admin-app#commands) do: `updateAnswers`, `updateEntityProperties`, `setEntityNominations`, `requestNameChange`, `acceptTermsOfUse` and `dismissNotice`. Each is the data writer's method of the same name with one payload schema for the browser and the server.

- **The path.** A page calls the `ContestantContext`, whose methods and `userData` add the entity the route names and call the Command. `POST /api/contestant/commands/<name>` refuses a request with no verified session, checks the payload and runs the handler with the user's own session, and the database decides what the user may store.
- **Where they are.** The definitions are in `apps/frontend/src/lib/commands/contestant/`, the handlers in `apps/frontend/src/lib/server/commands/contestant/`. `apps/frontend/src/lib/_guards/contestant-commands-guard.test.ts` fails when browser code stores something with the data writer itself or a handler goes around the writer.
- **Errors.** A refusal the page tells the user about, such as `answersLocked` when answers are locked or `storageFull` when there is no room for a file, is a member of the writer's result and passes through the Command unchanged. `dataOrThrow` answers that result, and throws for a Command that was not carried out, whose reason only the server's log has.
- **On the session and the account.** Signing in and out, setting a password, the second factor and asking for a link are Commands too, in `commands/contestant/account.ts`. They concern the browser's session or are made without one, so the browser carries them out, in `apps/frontend/src/lib/contestantFlow/accountHandlers.ts`. `saveAccountDetails`, for an account an identity provider made, posts to `/api/contestant/identity-provider`, because one request saves the names, asks for the address's link and clears the arrival cookie.
- **What is not one.** Reads, which the context makes with the data writer, and the identity provider's redirect, which is a form's own. The server stores the preferred locale while it loads a protected page.

## `UniversalAdapter`

All the adapters but `SupabaseSessionWriter` extend [`UniversalAdapter`](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/api/base/universalAdapter.ts). It keeps the request's `fetch` and provides the `fetch`, `get`, `post`, `put` and `delete` helpers for the methods that call HTTP routes. `fetch` passes the URL to the request's `fetch` unchanged, adds an `Authorization: Bearer` header when it is given an `authToken`, and throws when the response is a refusal.

## How loaded data reaches components

1. A load function calls the data provider and returns the data. The root `routes/+layout.ts` loads the app settings, the app customization, the elections and the constituencies. The Voter App's `(located)/+layout.ts` loads the questions and the nominations for the selected elections and constituencies.
2. A layout writes the data into the `DataRoot` of the `DataContext`. The root `+layout.svelte` writes the elections and constituencies through `setDataRoot`, and the `(located)` layout adds the questions, entities and nominations. The `DataRoot`, from [`@openvaa/data`](https://github.com/OpenVAA/voting-advice-application/tree/main/packages/data), turns the raw data into data objects.
3. Components read the objects from `ctx.dataRoot` or from the values that the other contexts derive from it, such as `selectedElections` or `matches`. See [Contexts](/developers-guide/frontend/contexts).

The signed-in candidate's own data is not in the `DataRoot`. It is in the `userData` member of the `ContestantContext`.

## Folder structure

- [`src/lib/api/`](https://github.com/OpenVAA/voting-advice-application/tree/main/apps/frontend/src/lib/api)
  - `dataProvider.ts`, `dataWriter.ts`, `adminWriter.ts`, `sessionWriter.ts`, `feedbackWriter.ts`, `supportWriter.ts`: the six factories. `dataProvider.ts` also defines `AdapterSource` and re-exports the client factories that routes may use.
  - `bearerCaller.ts`: `readBearerCaller`, the user that a request with a bearer token acts for, with a writer of any of their projects.
  - `base/`: the interfaces (`DataProvider`, `DataWriter`, `AdminWriter`, `SessionWriter`, `FeedbackWriter`, `SupportWriter`), `UniversalAdapter`, `UniversalDataWriter` and `UNIVERSAL_API_ROUTES`.
  - `adapters/supabase/`: the Supabase adapters and `supabaseAdapterMixin`.
  - `utils/`: helpers for parsing and translating data and for the OIDC exchange.
- `src/routes/api/`: the server routes, including `auth/logout`, `auth/callback`, `contestant/identity-provider`, `contestant/commands/*`, `oidc/*` and `admin/[[project=uuid]]/jobs/*`.

## Classes

```mermaid
---
title: Data API classes
---
classDiagram
direction TD

class UniversalAdapter:::abstract {
  <<Abstract>>
  Holds the request fetch
  +fetch(url, init, options) Promise~Response~
  +get(options)
  +post(options)
}

class UniversalDataWriter:::abstract {
  <<Abstract>>
  Validation and the methods that call app routes
  #_fooMethod(options)*
}

class DataProvider:::abstract {
  <<Interface>>
  The public data the apps read
}

class DataWriter:::abstract {
  <<Interface>>
  What the signed-in user reads and writes
}

class FeedbackWriter:::abstract {
  <<Interface>>
  What posts feedback
}

class SupportWriter:::abstract {
  <<Interface>>
  What files a support request
}

class AdminWriter:::abstract {
  <<Interface>>
  What the Admin App reads and writes
}

class SessionWriter:::abstract {
  <<Interface>>
  A request's own session on the server
}

class SupabaseAdapter:::abstract {
  <<Mixin>>
  supabase, projectId, locale, defaultLocale
  +scopedFrom(table)
}

UniversalAdapter <|-- UniversalDataWriter

UniversalAdapter <|-- SupabaseDataProvider
UniversalDataWriter <|-- SupabaseDataWriter
UniversalAdapter <|-- SupabaseFeedbackWriter
UniversalAdapter <|-- SupabaseSupportWriter
UniversalAdapter <|-- SupabaseAdminWriter
DataProvider <|.. SupabaseDataProvider
DataWriter <|.. UniversalDataWriter
FeedbackWriter <|.. SupabaseFeedbackWriter
SupportWriter <|.. SupabaseSupportWriter
AdminWriter <|.. SupabaseAdminWriter
SessionWriter <|.. SupabaseSessionWriter
SupabaseAdapter <|-- SupabaseDataProvider : mixin
SupabaseAdapter <|-- SupabaseDataWriter : mixin
SupabaseAdapter <|-- SupabaseFeedbackWriter : mixin
SupabaseAdapter <|-- SupabaseSupportWriter : mixin
SupabaseAdapter <|-- SupabaseAdminWriter : mixin

classDef abstract fill:#aaf
```
