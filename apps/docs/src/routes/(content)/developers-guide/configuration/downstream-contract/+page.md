# Downstream contract

A downstream repository is a deployment's own repository kept on top of this one. It customises its instance and adds its own Admin App pages and API endpoints **by adding files only**. It never edits, deletes or renames an upstream file, so merging a new upstream release never conflicts with its work. This page lists every place a downstream may add to, the upstream code it may import, and the rules each place is held to. The block at the end of the page describes those surfaces as the code defines them. A guard holds the block to the code, so a change to a surface is always a documented change.

A downstream runs upstream's `yarn lint:check` unchanged. The guard's upstream-only half, the reserved names below, is skipped in a checkout that tracks `.github/upstream.conf`, which is a downstream's own marker. That half prints `downstream_contract: reservations skipped (downstream checkout)`. In such a checkout the guard instead checks what the overlay's `admin/` files import, as [The public modules](#the-public-modules) says.

## The overlay directory

Every downstream file lives under the overlay directory. By default this is `instance/` at the repository root. The environment variable `OPENVAA_INSTANCE_DIR` can name another directory, absolute or relative to the repository root, for example a test fixture.

- The directory must lie inside the repository, and it cannot be the repository root itself.
- `staticSettings.json` is read only from the repository's own `instance/`. A non-default overlay directory that holds one is refused when the Vite configuration loads.
- Turborepo hashes `instance/` and the in-repository fixture `tests/downstream-fixture/instance/`. For any other overlay directory the cache key holds only its name, not its files, so an edit inside it can be answered from the cache: build it directly (`yarn workspace @openvaa/frontend build`) or with `yarn build --force`.
- `yarn dev` scans the overlay when it starts. Restart it after adding or removing a page, an endpoint, a `lib/` module or `ProjectSelection.svelte`, or after editing `nav.json` or a messages file. Edits to an existing page or module hot-reload as usual.

The settings, static files and message overrides of the overlay are described in [Static settings](/developers-guide/configuration/static-settings#instance-overlay) and in [`instance/README.md`](https://github.com/OpenVAA/voting-advice-application/blob/main/instance/README.md). The surfaces below are the ones a downstream adds to.

## Admin App pages

Each page is one directory under `admin/pages/`:

```text
instance/admin/
├── pages/
│   └── overview/
│       ├── Page.svelte        # required: the page
│       ├── page.server.ts     # optional: load and named actions
│       └── Summary.svelte     # any further module of the page's own
├── lib/                       # modules the pages share, at any depth
├── nav.json                   # navigation entries
└── ProjectSelection.svelte    # the Admin App's project selection
```

- **The URL.** A page is served at `/admin/[<project>/]ext/<page>`. Any further segments are passed to it as `rest`, so `/admin/ext/people/a/b` renders `people` with `rest` `['a', 'b']`. The segment `ext` is reserved for downstream pages.
- **The name.** A page directory's name must match `^[a-z][a-z0-9-]{0,39}$`. `build` and `node_modules` are reserved: they are refused for a page and for any directory below a page or `lib/`, because the Docker build context drops every directory of those names.
- **What `admin/` may hold.** Only `pages/`, `lib/`, `nav.json` and `ProjectSelection.svelte`. A page directory and `lib/` hold `.svelte`, `.ts` and `.json` modules at any depth, in directories of any name but `build` and `node_modules`. `Page.svelte` and `page.server.ts` are reserved names inside a page directory. A symbolic link anywhere under `admin/` is refused. The build names the path and the rule of every refusal.
- **`Page.svelte`.** Its default export renders the page and receives `AdminExtensionPageProps`: `data` (what the page's `load` returned, or `{}`), `form` (what its last named action returned, or `null`) and `rest`.
- **`page.server.ts`.** It may export `load` and `actions`. The `load` runs only after the Admin App's protected layout has admitted the caller; for a caller it does not admit, no downstream code runs. Every action runs behind the Admin App's admin gate, before the page's action is called and before the form is read. The actions are named actions of the dispatcher route, posted as `?/<name>`. A `default` action is refused. The build's analyse step refuses it, and in `yarn dev` it shows as a 500 on the first Admin App request, because the check runs when the server module is evaluated.
- **Server-only modules.** Any overlay module whose name matches `*.server.*`, or that lies under a directory named `server/`, is refused in the client build, naming the module and its importer. Import server code only from `page.server.ts` or another server-only module.
- **The Content-Security-Policy.** A page runs under the application's [Content-Security-Policy](/developers-guide/deployment#security-headers). Its scripts come from the site itself, for example from `instance/static/ext/`; it frames no other origin; and its requests go to the site and the Supabase project only. Images, media, fonts and stylesheets may come from any `https:` address. A call to another service goes through an API endpoint of the overlay (`instance/api/<endpoint>/server.ts`), on the server. A page that needs another origin in the browser needs an upstream change to `csp` in `apps/frontend/kit.config.js`.
- **Unknown names.** An unknown page answers 404, and so does a name such as `constructor`. An action the current page lacks answers `fail(404)` in the Admin App's refusal shape.
- **Styling.** The whole `admin/` tree is a Tailwind source, so the classes of every page and shared module compile.
- **The central host.** In host mode, a signed-in request on the [central host](/developers-guide/configuration/environmental-variables#project-resolution) that names no project, such as `/admin/ext/overview?x=1`, lands on the same page of the caller's first admin project: `/admin/<project>/ext/overview?x=1`. A project that is not archived is chosen first. The rest of the path and the search string are kept only when they are plain: no `.` in a segment, and no query characters other than letters, digits, `-`, `_`, `~`, `.`, `=`, `&`, `%`, `[` and `]`. Otherwise the request lands on the project's home.

## API endpoints

Each endpoint is one directory under `api/`, for programs that call the server rather than people who open a page:

```text
instance/api/
├── preview/
│   ├── server.ts     # required: one function per HTTP method
│   └── tools.ts      # any further module of the endpoint's own
└── lib/              # modules the endpoints share, at any depth
```

- **The URL.** An endpoint is served at `/api/ext/<endpoint>`, on the [central host](/developers-guide/configuration/environmental-variables#project-resolution) alone in host mode. Any further segments are in `params.extRest`, so `/api/ext/preview/a/b` calls `preview` with `'a/b'`. The segment `ext` is reserved for downstream endpoints.
- **`server.ts`.** It exports functions named `GET`, `HEAD`, `POST`, `PUT`, `PATCH`, `DELETE` or `OPTIONS`, and nothing else. Each takes SvelteKit's `RequestEvent` and answers a `Response`. A method it does not export answers 405, except that `GET` also answers `HEAD`. An unknown endpoint answers 404.
- **The names and files.** An endpoint's name follows the same rule as a page's, and `lib` is not one. `api/` holds `.ts` and `.json` modules only, all of them server-only: one that reaches the client build is refused, naming its importer. A symbolic link is refused.
- **Access.** No upstream gate stands before an endpoint: it must decide itself who may call it. Read the caller of a request with an `Authorization: Bearer` header with `readBearerCaller` of `$extension-server`, and answer `unauthorized(event)` when there is none. It verifies the token with Supabase Auth and ignores the request's cookies. The caller's `createWriter(projectId)` and `listProjects()` act as that user, so the database applies the user's own permissions. A writer of a project the caller does not reach reads it as empty, so find the project in `listProjects()`, or for a program in `listProgramProjects()`, first.
- **Size.** A request body is limited to 512 KB, whatever `BODY_SIZE_LIMIT` allows the Admin App, and must declare its length in `Content-Length`.

A program gets its token when an administrator allows it on the [connected programs](/developers-guide/admin-app#connected-programs) page. Such a token names the program, and `readBearerCaller` answers it as `clientId`. An endpoint that serves chosen programs only must compare it: the token of any other program the user has allowed is just as valid.

For a program, `listProgramProjects()` answers the projects the user chose for it and may still read as an administrator, by id and name. A chosen project is also listed in two cases where the program cannot work in it, so that an endpoint can say why. When `programs_on` is false, the feature `connected_programs` is switched off, and the program reaches nothing more of the project. When `allow_again` is true, the user must give a [second factor](/developers-guide/admin-app#second-factor) and allowed the program without one: the user removes the program and connects it again. `can_change` is false for a program that may only read. `listProjects()` answers only those with the feature on, with the user's permissions. The writer can do what `readSettings`, `previewSettingsAdvice`, `exportProject` (without `addresses`) and `previewProjectImport` need. The database refuses every other call of the writer, `importProject` included: a program changes a project only through a preview.

`readBearerCaller` counts the calls of a program and answers 429 itself when it makes too many in a minute. It counts requests, so an endpoint whose protocol puts several calls in one request, as JSON-RPC does, refuses such a request.

**Commands as tools.** The caller's `runCommand(projectId, name, payload)` runs one of the Admin App's [Commands](/developers-guide/admin-app#commands) as the user, with the check of the payload and the answer the pages get. It runs those of them that change nothing, and answers any other as refused with 403. `listCommandsForPrograms()` names every Command a program may be given, with its description and its `effect`: those that only read and are open to programs, and the `PREVIEWED_COMMANDS` below. A server of tools should test its own tools against that list, so that a Command added upstream is not forgotten.

**Changes by a program.** A program changes a project in two steps, so that its user can see what a change does before it is made. `previewCommand(projectId, name, payload)` runs one of `PREVIEWED_COMMANDS` (`commitImport` and `saveSettings`), undoes what it did and keeps the change for an hour. Only a program has previews: a user's own token is refused with 403, as is a `commitImport` of anything but the transfer `project`. It answers a `previewId`, or why the change cannot be made. `applyPreview(projectId, previewId)` then makes that change, all of it or nothing, and answers `changed` when something it depends on was changed in between. The payload for `commitImport` is the `command` that `previewProjectImport` answers. It confirms the new wordings of answered questions, so show their warnings first. When the import's `personOnlyQuestions` names questions, a program cannot make it: a person imports the file in the Admin App instead. The import's `answeredQuestions` has the warnings of those questions, each marked `personOnly`, and of every answered question that gets a new wording, in the words of the Admin App: how many candidates and parties have answered, what changes, and that the answers are kept. Both also name a category of answered questions whose type changes, with `kind` `category`. Pass them on to the program's user. A change of a stored answer to an opinion question answers `changesOpinions`: the database lets no program alter or remove one, though a program may add an answer where there is none. Each argument, info section or term of a question (`arguments`, `infoSections` and `terms` in `custom_data`) that a program adds or rewords must stand in the list of a language and carry `ai: { model, generatedAt, approved: false }`, with the model's name and the time as ISO 8601, also when a person wrote the text. Without that mark, or with `approved: true`, the database refuses the change. An administrator approves the text in the Admin App, and voters then see it with the note that it was written with AI. `describeSettings` says which groups of settings are `changeable`. An endpoint must tell its caller what a change does before it takes the call that applies it.

A program finds out where to sign in from the endpoint itself. `unauthorized(event)` answers 401 and names `/.well-known/oauth-protected-resource/api/ext/<endpoint>`, which upstream serves for every endpoint while `CONNECTED_PROGRAMS` is `true`. Some programs ask with a `GET`, so an endpoint that programs sign in to exports a `GET` that answers `unauthorized(event)` to a request without a token.

## Navigation entries

`admin/nav.json` is an array of at most 12 entries, each an object of `page`, `label` and `icon`, with an optional `severalProjects` and no other member:

```json
[{ "page": "overview", "label": "ext.acme.nav.overview", "icon": "list" }]
```

- `page` must be a page directory, and may be listed only once.
- `label` must be a key of the overlay's `ext.` messages in the default locale's file.
- `icon` must be an `IconName`.
- `severalProjects`, which can only be `true`, draws the entry only for a caller to whom the [project selection](#project-selection) offers more than one project. Use it for a page that gathers several projects. The page itself stays open to a caller who knows its address.

The entries are drawn after the Admin App's own entries, inside the signed-in part of the menu, in the order the file lists them. Each entry links to the page in the current project.

## Project selection

`admin/ProjectSelection.svelte` is optional. Without it the Admin App draws its own project chooser for a caller with more than one project. When the component is present, the Admin App draws it in the chooser's place, at the top of the signed-in part of the menu, with `ProjectSelectionProps`:

- `projects`: the caller's projects in which they hold an Admin App grant and which the deployment serves, ordered by name then id, each a `ProjectChoice` (`id`, `name`, `status`, `current`). An archived project is offered too, marked by its status. In single mode only the pinned project is offered; in host mode every one is. When the projects cannot be read, the component is not drawn.
- `currentProjectId`: the project of the current page.
- `hrefFor(id)`: the Admin home of a project, `/admin/<id>` in host mode and `/admin` in single mode.

`hrefFor` adds no locale prefix, on purpose. This is the one exception to building hrefs with `localizeHref`: the target project's locales may differ, so the link reloads the document into that project's default locale. Every link the component draws with it must therefore carry `data-sveltekit-reload`.

## Messages

A downstream's own texts are messages under the reserved prefix `ext.` in the overlay's existing `instance/messages/<locale>.json` files:

- A message is classified by its flattened key. `{"ext": {"acme": {"title": "…"}}}`, `{"ext.acme": {"title": "…"}}` and `{"ext.acme.title": "…"}` are the same message.
- The first segment after `ext.` names the namespace, `ext.<namespace>`, and every message lies below it, as `ext.<namespace>.<key>`. A bare `ext` or `ext.<namespace>` leaf is refused, and so is a key given twice or a key that is both a message and a prefix of another.
- A namespace is a new namespace, not an override. It must not shadow an upstream namespace, and upstream's own catalogue uses none beginning `ext.`.
- Every namespace must be in the default locale's file. Every other locale's file that holds it must have the same keys with the same placeholders. A compiled locale without the namespace gets the default locale's texts.

Translate with `t` from `$extension`. It takes an upstream `TranslationKey` or a key beginning `ext.`, and it is the same function as the rest of the app's: a runtime translation override first, then the compiled message, else the key itself. Navigation labels are checked when the configuration loads; other keys are not.

## Settings

A project's stored settings carry one member a downstream owns, `ext`: an object of arbitrary JSON values. Upstream never reads or writes it and passes it through unchanged. The settings are as public as the rest of the project's settings, which voters read, so `ext` must never hold a secret.

A page reads it from SvelteKit's page data: `page.data.appSettingsData`, with `page` from `$app/state`, holds the stored settings, and `ext` is a member of it. The value can also be an `Error`, when the settings could not be read, so check for that first. Its declared type is a promise although a page receives the resolved value, so cast it: `page.data.appSettingsData as { ext?: Record<string, unknown> } | Error | undefined`.

A downstream writes it by updating `app_settings.settings` through the signed-in caller's own client under RLS. RLS allows the update to a holder of `project.edit_app_settings`, which project editors also hold. Read the row's `settings` and `updated_at`, replace only the `ext` member of the value read, and update with a filter on the `updated_at` read, so that a concurrent write of another member is never overwritten. Zero updated rows means the row changed in the meantime: read it again and retry, or report the conflict.

## Static assets

New files go under `instance/static/ext/` and are served at `/ext/…`, beside every upstream asset. Upstream ships nothing under `apps/frontend/static/ext/`. Replacing an upstream asset at its own path works as described in `instance/README.md`.

## The public modules

A downstream imports upstream code from two modules only:

- **`$extension`** (client-safe): `t`; `getLocale`, the locale the page is shown in; `pickLocalized`, which picks a text stored by locale as the rest of the app does; `contactEmail`, the deployment's contact address, from the static settings; the lists `supportedLocales`, `FEATURE_KEYWORDS`, `PROJECT_STATUSES`, `PROJECT_AUDIT_ACTIONS` (the actions `listProjectHistory` can answer), `PLAN_LIMITS` and `PLAN_FEATURES`; `pageParam` and `searchParam`, which read a list's page and search text from its address, and `pageCount`, the number of its pages; `isCanonicalUuid`, whether a value is a uuid as the database writes it; `pendingTasksHref` and `supportTicketHref`, the addresses of a project's pending tasks and of one of its support tickets; the types `AdminExtensionPageProps`, `ProjectSelectionProps`, `ProjectChoice`, `AdminNavEntry`, `ExtensionMessageKey`, `AdminColumn` and `IconName`; and the components `AdminPage`, `AdminTable`, `CollectionList` (the table with its search, filters, actions on selected rows and pages in one), `Pagination`, `StatusBanner`, `EmptyState`, `FormField`, `CheckboxGroup` (which posts one `name` with a value for each box ticked), `SubdomainField` (which suggests a subdomain and says while typing whether it is free), `AdminDialog`, `ConfirmDialog`, `Button`, `Input`, `Select`, `Icon`, `IconText` (an icon beside its text) and `Loading`, each with its `*Props` type. The title row of `AdminPage` takes `icon`, `back`, `actions` and `secondaryActions` (the page's further actions, folded into a “…” menu where the page is narrow), in place of the `heading` and `primaryActions` snippets, and `CollectionList` and `AdminTable` take their filters as `ListFilters`. `Input` passes `maxlength` and `readonly` to its control, as it does `autocomplete` and `name`. The two addresses carry no locale prefix, for the reason given of `hrefFor` above: a link drawn with one must carry `data-sveltekit-reload`.
- **`$extension-server`** (server-only, by its place under `lib/server/`): `createAdminWriter` and the `AdminWriter` it returns, `listCallerProjects`, `setProjectLocalesAndRefresh`, `exportProject`, `importProject`, `previewProjectImport` and `copyProject`, `projectContentSchema`, `PROJECT_CONTENT_HEADER`, `describeSettings`, `readSettings` and `previewSettingsAdvice`, `listCommandsForPrograms`, `PREVIEWED_COMMANDS`, `readBearerCaller`, `readProjectLocales`, `PROJECT_COPY_PARTS`, `publishProjectTemplate` and `projectTemplateSource`, `adminFormAction`, `badInput`, `forbidden` and `internalError`, `log`, `adminSignInLinkUrl` (the page where a person invited to the Admin App asks for a sign-in link, for an origin and a locale), `setupOffer` with its answer `SetupState` (whether the caller can set the project up with the setup, the first three steps of getting started), the page sizes `ACCOUNTS_PAGE_SIZE`, `PENDING_TASKS_PAGE_SIZE`, `PROJECT_HISTORY_PAGE_SIZE`, `PROJECT_NEWS_PAGE_SIZE`, `PROJECT_PEOPLE_PAGE_SIZE` and `SUPPORT_TICKETS_PAGE_SIZE`, `AdminActionFailure`, the types `ProjectExportOptions`, `ProjectExportOutcome`, `ProjectImportNotice`, `ProjectImportOptions`, `ProjectImportOutcome`, `ProjectImportPreviewOutcome`, `ProjectImportPreviewRow`, `EntityImportResult`, `AnsweredQuestionChange`, `SettingDescription`, `SettingNotice`, `SettingsAdvice`, `SettingsGroupDescription`, `SettingsReadOutcome`, `CommandForProgram`, `BearerCaller`, `PreviewOutcome`, `ApplyPreviewOutcome`, `ProjectCopyFailure`, `ProjectCopyOptions`, `ProjectCopyPart`, `ProjectCopyPartOutcome`, `ProjectCopyResult`, `ProjectCopySource`, `PublishProjectTemplateOutcome` and `ProjectTemplateSourceOutcome`, and the argument and outcome types of the writer methods named below, which the block at the end lists. `exportProject` and `importProject` move the [content of a project](/developers-guide/admin-app#project-file) as one document. They take an admin writer and act on its project, so a writer made with `createAdminWriter({ fetch, client, projectId, … })` for each of two projects copies one into the other, under the caller's own permissions in both. An export counts the images, nominations and answers it leaves out. An import that is made, or that would write nothing, answers `notices`, each with its `code` and, for a notice of one row, the row's `kind` and `external_id`, and `leftOutLinks`, the number of stored links that the file's lists leave out. They are kept unless `removeLinks` is true. `previewProjectImport` takes the same document and writes nothing: it answers what would become of each row, with the changed values, the questions whose change only a person may confirm, the warnings about answered questions, the same notices and, as `command`, the payload of the Command that makes the import, or the same refusal as the import. The locales of the project it needs come from `readProjectLocales(projectId)`. `projectContentSchema` answers the document's JSON Schema, and `PROJECT_CONTENT_HEADER` holds the `format` and `version` that name it. `describeSettings` answers the groups of the Settings pages with every setting's meaning, and `readSettings` the values of one group, with `warnings` of what they contradict and of the settings that have no effect under the project's plan, each with the `setting` it is about and its `message`. `previewSettingsAdvice` takes a writer, a group and changed values, and writes nothing. It answers `after`, the group's values as they would be in effect, `warnings`, the same warnings about them in the same shape, and `effects`, texts of what the Admin App asks a person to agree to before the save. The messages and the texts are in the request's locale. It answers `undefined` for a group that does not exist, a value a save would refuse, or a failed read. `copyProject` copies the [set-up of a project](/developers-guide/admin-app#copying-a-project) in parts, from the project of one writer into that of another, and answers what became of each part.

Besides those two, a downstream file may import only the framework: `svelte`, `svelte/*`, `$app/*` and `@sveltejs/kit`. An endpoint may also import `@modelcontextprotocol/server`, with which a server of tools for connected programs is written, and `zod`. No other upstream module is a supported import. In a downstream checkout, `yarn assert:downstream-contract` reads every tracked `.ts` and `.svelte` file under `instance/admin/` and fails, naming the file and the import, on any import but these and a relative path inside `instance/`. It does not read the overlay's unit tests and end-to-end specs, which import test tools too. A downstream cannot add a package, because it cannot edit `package.json`.

The repository's own `yarn typecheck` does not check the overlay's files. To check them, copy `tests/downstream-fixture/tsconfig.json` to `instance/tsconfig.json`, change each `../../` in it to `../`, and change the `include` entries `instance/**/*.ts` and `instance/**/*.svelte` to `**/*.ts` and `**/*.svelte`. Then run both commands from `apps/frontend`: `yarn typecheck`, which generates the types the configuration extends, and `npx svelte-check --tsconfig ../../instance/tsconfig.json`.

The guarded depth: the exported names and printed types of both modules; every member of each exported `*Props`, `*Query` and `*Options` type and of `AccountLimits`, `AdminNavEntry`, `EntityImportResult` and `ProjectChoice`, with the DOM attributes a component passes through summarised by the framework types that declare them; every arm of each exported `*Outcome` type; and these methods of the writer, described in [the Admin App page](/developers-guide/admin-app):

- **Accounts:** `listAccounts`, `createAccount` (with the account's limits, when given), `renameAccount`, `setUpAccount`, `setAccountLimits`, `suspendAccount` (which can spare an account with a protected election) and `resumeAccount`.
- **Plans:** `listPlans`, `savePlan`, `deletePlan`, `setProjectPlan`, `setProjectExtras` and `getProjectEntitlements`; `PLAN_LIMITS` and `PLAN_FEATURES` of `$extension` name what a plan can hold.
- **Projects:** `listProjectsOverview`, `listProjectHistory`, `listProjectNews`, `createProject`, `renameProject`, `deleteProject`, `setProjectStatus`, `setProjectFeatures`, `suspendProject` and `resumeProject`.
- **Templates:** `listProjectTemplates` and `withdrawProjectTemplate`.
- **Hosts:** `getSubdomainAvailability`, `addProjectSubdomain`, `setPrimaryProjectHost` and `removeProjectHost`.
- **People:** `listProjectPeople`, `inviteProjectMember`, `deleteInvitation` and `revokeGrant`, and for an account's own admins `listAccountPeople`, `inviteAccountAdmin`, `deleteAccountInvitation` and `revokeAccountAdmin`; `mailAdminInvitation` mails an invitation of either kind, and answers `limited` when a limit holds the mail back for now.
- **Queues over many projects:** `listPendingTasksAcross` and `listSupportTicketsAcross`.
- **What a project holds:** `getProjectSettings`, `listCollectionRows`, `listQuestionsAndCategories`, `getNominatedTypes` and `getQuestionAnswerCounts`, for a page that tells how far a project's setting up has come.

The writer's other methods are usable, but this version of the contract does not hold them stable.

## Unit tests

A downstream tests its pages and modules with Vitest and a configuration of its own, built from `apps/frontend/vitest.downstream.ts`. That module is the one unit-test helper a downstream may rely on. It exports `plugins`, which compile the components, `resolve`, with the aliases of the public modules, and `setupFiles`. As `instance/vitest.config.ts`:

```ts
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';
import { plugins, resolve, setupFiles } from '../apps/frontend/vitest.downstream.ts';

export default defineConfig({
  root: fileURLToPath(new URL('.', import.meta.url)),
  plugins,
  resolve,
  test: { environment: 'jsdom', setupFiles, include: ['tests/**/*.test.ts'] }
});
```

The set-up files stand in for the contexts that the Admin App's components read. Every text a component takes from a context is answered as its key, so a test looks for the key. The configuration must lie inside the repository, where its packages are found. Run it with `yarn vitest run --config instance/vitest.config.ts`. The guard below does not list the helper.

## End-to-end specs

A downstream keeps its own Playwright specs in `instance/e2e/`, as `*.spec.ts` files at any depth, and runs them with upstream's runner and configuration:

```bash
FRONTEND_PORT=5173 PLAYWRIGHT_FRONTEND_HOST_MODE=1 PLAYWRIGHT_EDGE_HOST_MODE=1 tests/scripts/e2e-run.sh \
  --run-dir tests/e2e-runs/<new run name> --no-db-reset --no-watch --project downstream-e2e
```

The run serves the app with the repository's own overlay in host mode, the Admin App on `http://admin.localhost:5173` and each project on its own `<label>.localhost:5173`. The project `downstream-e2e` exists only while the directory does, and no other run collects it. It seeds nothing: the specs run in one worker, start signed out, and create and remove the projects and users they need.

A spec imports `@playwright/test` and, by its relative path, `tests/tests/downstream/index.ts`: the clients, origins and helpers a host-mode spec needs, the mail catcher's `searchMessages`, `readMessage` and `deleteMessages` among them. That module is the one end-to-end test helper a downstream may rely on. The guard below does not read it.

## Names upstream never adds

Upstream adds none of the paths a downstream keeps for its own files:

- anything under `instance/` except `instance/README.md`;
- `.github/README.md` and `.github/upstream.conf`;
- `.github/workflows/downstream-*.yml`;
- `.claude/rules/*.md`;
- `scripts/sync-upstream.sh` and `scripts/check-downstream-paths.sh`;
- `scripts/tests/downstream*.ts`.

Nor does it use the reserved names: no route directory named `ext` other than the two dispatchers', of the Admin pages and of the endpoints, no message namespace beginning `ext.`, and no `apps/frontend/static/ext/`. In upstream, the guard fails when any of these is present. `infra/envs/<name>/**` and `.planning/workstreams/<name>/**` are also per-downstream names; upstream does not guard them, so choose a name upstream does not use.

## A worked example

[`tests/downstream-fixture/instance/`](https://github.com/OpenVAA/voting-advice-application/tree/main/tests/downstream-fixture) is a minimal downstream overlay kept in this repository. It uses every file surface above at least once. The one surface that is not a file, the `ext` member of a project's stored settings, is not used there. Its [README](https://github.com/OpenVAA/voting-advice-application/blob/main/tests/downstream-fixture/README.md) lists which file uses which:

```text
tests/downstream-fixture/instance/
├── admin/
│   ├── pages/
│   │   └── overview/
│   │       ├── Page.svelte          # the page, served at /admin/[<project>/]ext/overview
│   │       └── page.server.ts       # its load and the named action `ping`
│   ├── lib/
│   │   ├── ProjectsTable.svelte     # a shared component
│   │   └── queue.server.ts          # a shared server-only helper
│   ├── nav.json                     # one navigation entry
│   └── ProjectSelection.svelte      # the project selection
├── api/
│   ├── preview/server.ts            # served at /api/ext/preview
│   ├── tools/server.ts              # a connected program's endpoint, with one tool that reads
│   └── lib/answers.ts               # a module the endpoints share
├── messages/<locale>.json           # the namespace ext.fixture, in every compiled locale
└── static/ext/fixture-mark.svg      # served at /ext/fixture-mark.svg
```

The navigation entry names the page, a label of the page's own namespace and an icon:

```json
[{ "page": "overview", "label": "ext.fixture.nav", "icon": "list" }]
```

The page's `load` reads the caller's projects with `listCallerProjects` and the pending tasks through the request's admin writer, both from `$extension-server`. The shared helper is reached by a relative path, as every module of the overlay is:

```ts
import { createAdminWriter, listCallerProjects } from '$extension-server';
import { readQueueSummary } from '../../lib/queue.server';
import type { RequestEvent } from '@sveltejs/kit';

export async function load({ fetch, locals }: RequestEvent) {
  const writer = createAdminWriter({ fetch, locals });
  const [projects, queue] = await Promise.all([listCallerProjects({ fetch, locals }), readQueueSummary(writer)]);
  // … maps both outcomes to what Page.svelte renders
}

export const actions = {
  ping: async () => ({ pong: true })
};
```

`Page.svelte` takes `AdminExtensionPageProps`, builds the page from the admin kit and translates with `t`, all from `$extension`:

```svelte
<script lang="ts">
  import { AdminPage, AdminTable, Button, EmptyState, StatusBanner, t } from '$extension';
  import type { AdminColumn, AdminExtensionPageProps } from '$extension';

  let { data, form }: AdminExtensionPageProps<OverviewData, { pong?: boolean }> = $props();
</script>

<AdminPage title={t('ext.fixture.title')}>
  <!-- … -->
  <form method="POST" action="?/ping">
    <!-- … -->
  </form>
</AdminPage>
```

The endpoint `preview` says what an import of a project file would do, as the user of the bearer token:

```ts
export async function POST(event: RequestEvent): Promise<Response> {
  const { request, params, fetch } = event;
  const caller = await readBearerCaller({ request, fetch });
  if (!caller) return unauthorized(event);
  // … finds the project among the caller's own and reads its locales
  return json(await previewProjectImport(caller.createWriter(project.project_id), document, { locales }));
}
```

`ProjectSelection.svelte` draws each project as a link to `hrefFor(project.id)` carrying `data-sveltekit-reload`, the current one marked with `aria-current`. The message files spell their keys nested, dotted and under an `ext.fixture` key, because the three spellings are the same messages.

To check the fixture and build the frontend with it as the overlay, directly rather than through Turborepo:

```bash
(cd apps/frontend && yarn vitest run scripts/extension/fixture)
(cd apps/frontend && npx svelte-check --tsconfig ../../tests/downstream-fixture/tsconfig.json)
OPENVAA_INSTANCE_DIR="$PWD/tests/downstream-fixture/instance" yarn workspace @openvaa/frontend build
```

Rebuild without the variable before using the build output for anything else. The fixture's own E2E project is opt-in: the wrapper serves the fixture as the overlay only when `PLAYWRIGHT_DOWNSTREAM_FIXTURE` is set, and the Playwright config collects the project only then, refusing a run that does not name it:

```bash
PLAYWRIGHT_DOWNSTREAM_FIXTURE=1 tests/scripts/e2e-run.sh \
  --run-dir tests/e2e-runs/<new run name> --no-db-reset --no-watch \
  --project downstream-fixture
```

It opens the page from its navigation entry, compares the projects and pending tasks the page shows with the ones the same RPCs answer the admin, checks the Finnish texts, the project selection's links, the named action signed in and signed out, a 404 for an unknown page and the static asset, and scans the page with axe in the light and dark themes.

## How the contract changes

`yarn assert:downstream-contract` (part of `yarn lint:check`, after `yarn typecheck`) generates the lines below from the code. In a downstream checkout it also checks the imports of the overlay's `admin/` files. The lines are the reserved names of `apps/frontend/extensionContract.js` and the exports and guarded types of the two public modules, printed by the TypeScript compiler. The guard fails, naming the surface and the line, when a generated line is missing from the block or the block holds a line that is not generated. It needs the TypeScript configuration `svelte-kit sync` generates, and it names it when it is missing.

A changed surface is a documented change: run `node scripts/assert-downstream-contract.mjs --print`, replace the block with its output, and describe the change in the prose above.

<!-- downstream-contract:begin -->

```text
constant ADMIN_EXTENSION_DIR = "admin"
constant ADMIN_FILE_EXTENSIONS = [".svelte",".ts",".json"]
constant ADMIN_NAV_FILE = "nav.json"
constant ADMIN_PAGES_DIR = "pages"
constant ADMIN_PAGE_COMPONENT = "Page.svelte"
constant ADMIN_PAGE_SERVER = "page.server.ts"
constant ADMIN_PROJECT_SELECTION = "ProjectSelection.svelte"
constant ADMIN_SERVER_ONLY_PATTERNS = ["[/.]server\\.[^/]+$","/server/"]
constant ADMIN_SHARED_DIR = "lib"
constant ALLOWED_ENDPOINT_IMPORTS = ["@modelcontextprotocol/server","zod"]
constant ALLOWED_FRAMEWORK_IMPORTS = ["svelte","svelte/*","$app/*","@sveltejs/kit"]
constant API_ENDPOINT_MODULE = "server.ts"
constant API_EXTENSION_DIR = "api"
constant API_FILE_EXTENSIONS = [".ts",".json"]
constant API_METHODS = ["GET","HEAD","POST","PUT","PATCH","DELETE","OPTIONS"]
constant API_SHARED_DIR = "lib"
constant EXTENSION_NAME_PATTERN = "^[a-z][a-z0-9-]{0,39}$"
constant EXTENSION_RESERVED_NAMES = ["build","node_modules"]
constant EXTENSION_ROUTE_SEGMENT = "ext"
constant EXTENSION_SETTINGS_MEMBER = "ext"
constant EXTENSION_STATIC_DIR = "ext"
constant MESSAGE_NAMESPACE_PREFIX = "ext."
constant NAV_ENTRY_FIELDS = ["page","label","icon"]
constant NAV_ENTRY_LIMIT = 12
constant OVERLAY_DIR_VARIABLE = "OPENVAA_INSTANCE_DIR"
constant PUBLIC_MODULES = {"client":"$extension","server":"$extension-server"}
constant PUBLIC_MODULE_FILES = {"client":"src/lib/extension/index.ts","server":"src/lib/server/extension/index.ts"}
constant VIRTUAL_MODULES = {"nav":"virtual:openvaa/admin-extension-nav","pages":"virtual:openvaa/admin-extension","server":"virtual:openvaa/admin-extension-server","endpoints":"virtual:openvaa/api-extension"}
method AdminWriter.addProjectSubdomain: (projectId: string, subdomain: string) => Promise<AddProjectSubdomainOutcome>
method AdminWriter.createAccount: (name: string, limits?: AccountLimits) => Promise<CreateAccountOutcome>
method AdminWriter.createProject: (options: CreateProjectOptions) => Promise<CreateProjectOutcome>
method AdminWriter.deleteAccountInvitation: (accountId: string, invitationId: string) => Promise<DeleteAccountInvitationOutcome>
method AdminWriter.deleteInvitation: (invitationId: string) => Promise<DeleteInvitationOutcome>
method AdminWriter.deletePlan: (key: string) => Promise<OperatorWriteOutcome>
method AdminWriter.deleteProject: (projectId: string) => Promise<DeleteProjectOutcome>
method AdminWriter.getNominatedTypes: () => Promise<{ type: "success"; nominated: Record<ResultsSection, boolean>; } | { type: "failure"; }>
method AdminWriter.getProjectEntitlements: (projectId: string) => Promise<ProjectEntitlementsOutcome>
method AdminWriter.getProjectSettings: () => Promise<{ type: "success"; project: ProjectSettings; } | { type: "failure"; }>
method AdminWriter.getQuestionAnswerCounts: () => Promise<AnswerCountsOutcome>
method AdminWriter.getSubdomainAvailability: (accountId: string, subdomain: string) => Promise<SubdomainAvailabilityOutcome>
method AdminWriter.inviteAccountAdmin: (accountId: string, email: string) => Promise<InviteAccountAdminOutcome>
method AdminWriter.inviteProjectMember: (role: "editor" | "admin", email: string, expiresAt?: string) => Promise<InviteProjectMemberOutcome>
method AdminWriter.listAccountPeople: (accountId: string) => Promise<AccountPeopleOutcome>
method AdminWriter.listAccounts: (query: AccountsQuery) => Promise<AccountsOutcome>
method AdminWriter.listCollectionRows: (collection: CollectionName, fields: ReadonlyArray<string>) => Promise<CollectionRowsOutcome>
method AdminWriter.listPendingTasksAcross: (query: PendingTasksAcrossQuery) => Promise<PendingTasksAcrossOutcome>
method AdminWriter.listPlans: () => Promise<PlansOutcome>
method AdminWriter.listProjectHistory: (projectId: string, page: number) => Promise<ProjectHistoryOutcome>
method AdminWriter.listProjectNews: (page: number) => Promise<ProjectNewsOutcome>
method AdminWriter.listProjectPeople: (query: ProjectPeopleQuery) => Promise<ProjectPeopleOutcome>
method AdminWriter.listProjectTemplates: () => Promise<ProjectTemplatesOutcome>
method AdminWriter.listProjectsOverview: (query: ProjectsOverviewQuery) => Promise<ProjectsOverviewOutcome>
method AdminWriter.listQuestionsAndCategories: () => Promise<QuestionsAndCategoriesOutcome>
method AdminWriter.listSupportTicketsAcross: (query: SupportTicketsAcrossQuery) => Promise<SupportTicketsAcrossOutcome>
method AdminWriter.mailAdminInvitation: (invitationId: string, locale: string) => Promise<MailAdminInvitationOutcome>
method AdminWriter.removeProjectHost: (projectId: string, host: string) => Promise<ProjectHostOutcome>
method AdminWriter.renameAccount: (accountId: string, name: string) => Promise<RenameOutcome>
method AdminWriter.renameProject: (projectId: string, name: string) => Promise<RenameOutcome>
method AdminWriter.resumeAccount: (accountId: string, reason: string) => Promise<OperatorWriteOutcome>
method AdminWriter.resumeProject: (projectId: string, reason: string) => Promise<OperatorWriteOutcome>
method AdminWriter.revokeAccountAdmin: (accountId: string, grantId: string) => Promise<RevokeAccountAdminOutcome>
method AdminWriter.revokeGrant: (grantId: string) => Promise<RevokeGrantOutcome>
method AdminWriter.savePlan: (plan: Omit<Plan, "projects">) => Promise<OperatorWriteOutcome>
method AdminWriter.setAccountLimits: (accountId: string, limits: AccountLimits) => Promise<OperatorWriteOutcome>
method AdminWriter.setPrimaryProjectHost: (projectId: string, host: string) => Promise<ProjectHostOutcome>
method AdminWriter.setProjectExtras: (projectId: string, key: string, extras: ProjectExtras) => Promise<SetProjectExtrasOutcome>
method AdminWriter.setProjectFeatures: (projectId: string, features: ReadonlyArray<string> | null) => Promise<SetProjectFeaturesOutcome>
method AdminWriter.setProjectPlan: (projectId: string, planKey: string | null) => Promise<OperatorWriteOutcome>
method AdminWriter.setProjectStatus: (projectId: string, status: ProjectStatus) => Promise<SetProjectStatusOutcome>
method AdminWriter.setUpAccount: (options: SetUpAccountOptions) => Promise<SetUpAccountOutcome>
method AdminWriter.suspendAccount: (accountId: string, reason: string, options?: { spareProtected?: boolean; }) => Promise<SuspendAccountOutcome>
method AdminWriter.suspendProject: (projectId: string, reason: string) => Promise<OperatorWriteOutcome>
method AdminWriter.withdrawProjectTemplate: (projectId: string) => Promise<OperatorWriteOutcome>
module $extension export AdminDialog: LegacyComponentType
module $extension export AdminPage: LegacyComponentType
module $extension export AdminTable: LegacyComponentType
module $extension export Button: LegacyComponentType
module $extension export CheckboxGroup: LegacyComponentType
module $extension export CollectionList: LegacyComponentType
module $extension export ConfirmDialog: LegacyComponentType
module $extension export EmptyState: LegacyComponentType
module $extension export FEATURE_KEYWORDS: readonly ["llm", "connected_programs"]
module $extension export FormField: LegacyComponentType
module $extension export Icon: LegacyComponentType
module $extension export IconText: LegacyComponentType
module $extension export Input: LegacyComponentType
module $extension export Loading: LegacyComponentType
module $extension export PLAN_FEATURES: readonly ["branding", "hide_credit", "identity_provider", "previews", "llm", "connected_programs"]
module $extension export PLAN_LIMITS: readonly ["contestants", "voter_sessions", "voter_session_grace", "contestant_days", "voter_days", "protected_days", "daily_mails"]
module $extension export PROJECT_AUDIT_ACTIONS: readonly ["grant.claim", "grant.revoke", "grant.assign", "invitation.insert", "invitation.delete", "project.create", "project.status", "domain.insert", "domain.primary", "domain.verify", "domain.unverify", "domain.delete", "settings.write", "customization.write", "project.features", "contact.opt_in", "project.locales", "project.open", "project.delete", "support.update", "support.delete", "nominations.compare", "suspension.add", "suspension.lift", "template.publish", "template.withdraw", "project.plan", "project.extras", "program.change"]
module $extension export PROJECT_STATUSES: readonly ["active", "suspended", "archived"]
module $extension export Pagination: LegacyComponentType
module $extension export Select: LegacyComponentType
module $extension export StatusBanner: LegacyComponentType
module $extension export SubdomainField: LegacyComponentType
module $extension export contactEmail: string
module $extension export getLocale: () => Locale
module $extension export isCanonicalUuid: (value: unknown) => value is string
module $extension export pageCount: (total: number, pageSize: number) => number
module $extension export pageParam: (value: string | null) => number
module $extension export pendingTasksHref: (projectId: string, { kind, electionId, q }?: { kind?: PendingTaskKind; electionId?: string; q?: string; }) => string
module $extension export pickLocalized: <TValue>(record: Readonly<Record<string, TValue | null | undefined>>, options: PickLocalizedOptions) => TValue | undefined
module $extension export searchParam: (value: string | null) => string | undefined
module $extension export supportTicketHref: (projectId: string, ticketId: string) => string
module $extension export supportedLocales: ("da" | "en" | "et" | "fi" | "fr" | "lb" | "sv")[]
module $extension export t: (key: TranslationKey | ExtensionMessageKey, params?: Record<string, unknown>) => string
module $extension export type AdminColumn: AdminColumn<TRow>
module $extension export type AdminDialogProps: AdminDialogProps
module $extension export type AdminExtensionPageProps: AdminExtensionPageProps<TData, TForm>
module $extension export type AdminNavEntry: AdminNavEntry
module $extension export type AdminPageProps: AdminPageProps
module $extension export type AdminTableProps: AdminTableProps<TRow>
module $extension export type ButtonProps: ButtonProps
module $extension export type CheckboxGroupProps: CheckboxGroupProps
module $extension export type CollectionListProps: CollectionListProps<TRow>
module $extension export type ConfirmDialogProps: ConfirmDialogProps
module $extension export type EmptyStateProps: EmptyStateProps
module $extension export type ExtensionMessageKey: `ext.${string}`
module $extension export type FormFieldProps: FormFieldProps
module $extension export type IconName: "add" | "alliance" | "bookmark" | "bookmarked" | "bookmarks" | "calendar" | "candidate" | "candidates" | "check" | "checkAll" | "checkCircle" | "close" | "collapse" | "compare" | "constituency" | "copy" | "create" | "crop" | "download" | "dragHandle" | "editAnswers" | "election" | "expand" | "feedback" | "filter" | "fullscreen" | "fullscreenExit" | "help" | "hide" | "home" | "important" | "info" | "language" | "list" | "locked" | "login" | "logout" | "mail" | "menu" | "missingIcon" | "more" | "move" | "moveDown" | "moveUp" | "next" | "opinion" | "organization" | "pause" | "photo" | "pin" | "pinned" | "play" | "previewProfile" | "previous" | "privacy" | "profile" | "removeFromList" | "replay" | "required" | "research" | "results" | "save" | "saveOff" | "search" | "settings" | "share" | "show" | "skip" | "skipNext" | "skipPrevious" | "sort" | "soundOff" | "soundOn" | "subtitlesOff" | "subtitlesOn" | "sync" | "text" | "tip" | "trash" | "turnLeft" | "uncheckAll" | "upload" | "videoOff" | "videoOn" | "warning"
module $extension export type IconProps: IconProps
module $extension export type IconTextProps: IconTextProps
module $extension export type InputProps: InputProps
module $extension export type LoadingProps: LoadingProps
module $extension export type PaginationProps: PaginationProps
module $extension export type ProjectChoice: ProjectChoice
module $extension export type ProjectSelectionProps: ProjectSelectionProps
module $extension export type SelectProps: SelectProps
module $extension export type StatusBannerProps: StatusBannerProps
module $extension export type SubdomainFieldProps: SubdomainFieldProps
module $extension-server export ACCOUNTS_PAGE_SIZE: 50
module $extension-server export PENDING_TASKS_PAGE_SIZE: 50
module $extension-server export PREVIEWED_COMMANDS: readonly ["commitImport", "saveSettings"]
module $extension-server export PROJECT_CONTENT_HEADER: { format: string; version: 1; }
module $extension-server export PROJECT_COPY_PARTS: readonly ["structure", "questions", "settings", "organizations", "texts"]
module $extension-server export PROJECT_HISTORY_PAGE_SIZE: 25
module $extension-server export PROJECT_NEWS_PAGE_SIZE: 20
module $extension-server export PROJECT_PEOPLE_PAGE_SIZE: 50
module $extension-server export SUPPORT_TICKETS_PAGE_SIZE: 50
module $extension-server export adminFormAction: <TEvent extends RequestEvent, TResult>(handler: (event: TEvent, form: FormData, writer: ReturnType<typeof createAdminWriter>) => Promise<TResult>) => (event: TEvent) => Promise<TResult | ActionFailure<AdminActionFailure>>
module $extension-server export adminSignInLinkUrl: ({ origin, locale }: { origin: string; locale: string; }) => string
module $extension-server export badInput: () => ActionFailure<{ type: "error"; error: string; }>
module $extension-server export copyProject: ({ source, target, parts }: ProjectCopyOptions) => Promise<ProjectCopyResult>
module $extension-server export createAdminWriter: (source: AdapterSource) => AdminWriter
module $extension-server export describeSettings: () => Array<SettingsGroupDescription>
module $extension-server export exportProject: (writer: ProjectReadWriter, { locales, answers, addresses }: ProjectExportOptions) => Promise<ProjectExportOutcome>
module $extension-server export forbidden: () => ActionFailure<{ type: "error"; error: string; }>
module $extension-server export importProject: (writer: ProjectWriter, document: unknown, { locales, confirmed, removeLinks }: ProjectImportOptions) => Promise<ProjectImportOutcome>
module $extension-server export internalError: (logPrefix: string, call: string) => ActionFailure<{ type: "error"; error: string; }>
module $extension-server export listCallerProjects: (source: { fetch: Fetch; locals: { supabase: SupabaseClient<SupabaseDatabase>; }; }) => Promise<UserProjectsOutcome>
module $extension-server export listCommandsForPrograms: () => Array<CommandForProgram>
module $extension-server export log: { debug: (msg: string, fields?: Record<string, unknown> & { err?: unknown; }) => void; info: (msg: string, fields?: Record<string, unknown> & { err?: unknown; }) => void; warn: (msg: string, fields?: Record<string, unknown> & { err?: unknown; }) => void; error: (msg: string, fields?: Record<string, unknown> & { err?: unknown; }) => void; }
module $extension-server export previewProjectImport: (writer: ProjectReadWriter, document: unknown, { locales, removeLinks }: Omit<ProjectImportOptions, "confirmed">) => Promise<ProjectImportPreviewOutcome>
module $extension-server export previewSettingsAdvice: (writer: SettingsWriter, id: string, values: SettingValues) => Promise<SettingsAdvice | undefined>
module $extension-server export projectContentSchema: () => JsonSchema
module $extension-server export projectTemplateSource: (writer: Pick<AdminWriter, "getProjectTemplate">, projectId: string) => Promise<ProjectTemplateSourceOutcome>
module $extension-server export publishProjectTemplate: (writer: AdminWriter, description: string) => Promise<PublishProjectTemplateOutcome>
module $extension-server export readBearerCaller: ({ request, fetch }: { request: Request; fetch: typeof globalThis.fetch; }) => Promise<BearerCaller | undefined>
module $extension-server export readProjectLocales: (projectId: string) => Promise<Array<string> | undefined>
module $extension-server export readSettings: (writer: SettingsWriter, id: string) => Promise<SettingsReadOutcome>
module $extension-server export setProjectLocalesAndRefresh: (writer: Pick<ReturnType<typeof createAdminWriter>, "setProjectLocales">, projectId: string, locales: ReadonlyArray<string> | null, defaultLocale: string, source?: Pick<ProjectLocalesSource, "forget">) => Promise<SetProjectLocalesOutcome>
module $extension-server export setupOffer: (writer: SetupStateWriter, access: PageAccess) => Promise<SetupState>
module $extension-server export type AccountLimits: AccountLimits
module $extension-server export type AccountPeopleOutcome: AccountPeopleOutcome
module $extension-server export type AccountsOutcome: AccountsOutcome
module $extension-server export type AccountsQuery: AccountsQuery
module $extension-server export type AddProjectSubdomainOutcome: AddProjectSubdomainOutcome
module $extension-server export type AdminActionFailure: AdminActionFailure
module $extension-server export type AdminWriter: AdminWriter
module $extension-server export type AnswerCountsOutcome: AnswerCountsOutcome
module $extension-server export type AnsweredQuestionChange: AnsweredQuestionChange
module $extension-server export type ApplyPreviewOutcome: ApplyPreviewOutcome
module $extension-server export type BearerCaller: BearerCaller
module $extension-server export type CollectionRowsOutcome: CollectionRowsOutcome
module $extension-server export type CommandForProgram: CommandForProgram
module $extension-server export type CreateAccountOutcome: CreateAccountOutcome
module $extension-server export type CreateProjectOptions: CreateProjectOptions
module $extension-server export type CreateProjectOutcome: CreateProjectOutcome
module $extension-server export type DeleteAccountInvitationOutcome: DeleteAccountInvitationOutcome
module $extension-server export type DeleteInvitationOutcome: DeleteInvitationOutcome
module $extension-server export type DeleteProjectOutcome: DeleteProjectOutcome
module $extension-server export type EntityImportResult: EntityImportResult
module $extension-server export type InviteAccountAdminOutcome: InviteAccountAdminOutcome
module $extension-server export type InviteProjectMemberOutcome: InviteProjectMemberOutcome
module $extension-server export type MailAdminInvitationOutcome: MailAdminInvitationOutcome
module $extension-server export type OperatorWriteOutcome: OperatorWriteOutcome
module $extension-server export type PendingTasksAcrossOutcome: PendingTasksAcrossOutcome
module $extension-server export type PendingTasksAcrossQuery: PendingTasksAcrossQuery
module $extension-server export type PlansOutcome: PlansOutcome
module $extension-server export type PreviewOutcome: PreviewOutcome
module $extension-server export type ProjectCopyFailure: ProjectCopyFailure
module $extension-server export type ProjectCopyOptions: ProjectCopyOptions
module $extension-server export type ProjectCopyPart: "organizations" | "questions" | "settings" | "structure" | "texts"
module $extension-server export type ProjectCopyPartOutcome: ProjectCopyPartOutcome
module $extension-server export type ProjectCopyResult: ProjectCopyResult
module $extension-server export type ProjectCopySource: ProjectCopySource
module $extension-server export type ProjectEntitlementsOutcome: ProjectEntitlementsOutcome
module $extension-server export type ProjectExportOptions: ProjectExportOptions
module $extension-server export type ProjectExportOutcome: ProjectExportOutcome
module $extension-server export type ProjectExtras: ProjectExtras
module $extension-server export type ProjectHistoryOutcome: ProjectHistoryOutcome
module $extension-server export type ProjectHostOutcome: ProjectHostOutcome
module $extension-server export type ProjectImportNotice: ProjectImportNotice
module $extension-server export type ProjectImportOptions: ProjectImportOptions
module $extension-server export type ProjectImportOutcome: ProjectImportOutcome
module $extension-server export type ProjectImportPreviewOutcome: ProjectImportPreviewOutcome
module $extension-server export type ProjectImportPreviewRow: ProjectImportPreviewRow
module $extension-server export type ProjectNewsOutcome: ProjectNewsOutcome
module $extension-server export type ProjectPeopleOutcome: ProjectPeopleOutcome
module $extension-server export type ProjectPeopleQuery: ProjectPeopleQuery
module $extension-server export type ProjectTemplateSourceOutcome: ProjectTemplateSourceOutcome
module $extension-server export type ProjectTemplatesOutcome: ProjectTemplatesOutcome
module $extension-server export type ProjectsOverviewOutcome: ProjectsOverviewOutcome
module $extension-server export type ProjectsOverviewQuery: ProjectsOverviewQuery
module $extension-server export type PublishProjectTemplateOutcome: PublishProjectTemplateOutcome
module $extension-server export type QuestionsAndCategoriesOutcome: QuestionsAndCategoriesOutcome
module $extension-server export type RenameOutcome: RenameOutcome
module $extension-server export type RevokeAccountAdminOutcome: RevokeAccountAdminOutcome
module $extension-server export type RevokeGrantOutcome: RevokeGrantOutcome
module $extension-server export type SetProjectExtrasOutcome: SetProjectExtrasOutcome
module $extension-server export type SetProjectFeaturesOutcome: SetProjectFeaturesOutcome
module $extension-server export type SetProjectLocalesOutcome: SetProjectLocalesOutcome
module $extension-server export type SetProjectStatusOutcome: SetProjectStatusOutcome
module $extension-server export type SetUpAccountOptions: SetUpAccountOptions
module $extension-server export type SetUpAccountOutcome: SetUpAccountOutcome
module $extension-server export type SettingDescription: SettingDescription
module $extension-server export type SettingNotice: { setting: string; message: string; }
module $extension-server export type SettingsAdvice: SettingsAdvice
module $extension-server export type SettingsGroupDescription: SettingsGroupDescription
module $extension-server export type SettingsReadOutcome: SettingsReadOutcome
module $extension-server export type SetupState: SetupState
module $extension-server export type SubdomainAvailability: "available" | "host-taken" | "invalid-label" | "no-tenant-zone" | "reserved-label"
module $extension-server export type SubdomainAvailabilityOutcome: SubdomainAvailabilityOutcome
module $extension-server export type SupportTicketsAcrossOutcome: SupportTicketsAcrossOutcome
module $extension-server export type SupportTicketsAcrossQuery: SupportTicketsAcrossQuery
module $extension-server export type SuspendAccountOutcome: SuspendAccountOutcome
module $extension-server export type UserProjectsOutcome: UserProjectsOutcome
module $extension-server export unauthorized: ({ params, url }: Pick<RequestEvent, "params" | "url">) => Response
outcome AccountPeopleOutcome: { type: "failure"; }
outcome AccountPeopleOutcome: { type: "forbidden"; }
outcome AccountPeopleOutcome: { type: "invalid"; }
outcome AccountPeopleOutcome: { type: "success"; people: AccountPeople; }
outcome AccountsOutcome: { type: "failure"; }
outcome AccountsOutcome: { type: "success"; page: AccountsPage; }
outcome AddProjectSubdomainOutcome: { type: "failure"; }
outcome AddProjectSubdomainOutcome: { type: "forbidden"; }
outcome AddProjectSubdomainOutcome: { type: "host-taken"; }
outcome AddProjectSubdomainOutcome: { type: "invalid"; }
outcome AddProjectSubdomainOutcome: { type: "invalid-label"; }
outcome AddProjectSubdomainOutcome: { type: "no-tenant-zone"; }
outcome AddProjectSubdomainOutcome: { type: "not-found"; }
outcome AddProjectSubdomainOutcome: { type: "reserved-label"; }
outcome AddProjectSubdomainOutcome: { type: "success"; host: string; }
outcome AnswerCountsOutcome: { type: "failure"; }
outcome AnswerCountsOutcome: { type: "success"; counts: AnswerCounts; }
outcome ApplyPreviewOutcome: { type: "applied"; languages: boolean; counts: { created: number; updated: number; } | null; }
outcome ApplyPreviewOutcome: { type: "changed"; }
outcome ApplyPreviewOutcome: { type: "failure"; }
outcome ApplyPreviewOutcome: { type: "forbidden"; }
outcome ApplyPreviewOutcome: { type: "gone"; }
outcome CollectionRowsOutcome: { type: "failure"; }
outcome CollectionRowsOutcome: { type: "success"; rows: Array<CollectionRow>; }
outcome CreateAccountOutcome: { type: "failure"; }
outcome CreateAccountOutcome: { type: "forbidden"; }
outcome CreateAccountOutcome: { type: "invalid"; }
outcome CreateAccountOutcome: { type: "success"; accountId: string; }
outcome CreateProjectOutcome: { type: "failure"; }
outcome CreateProjectOutcome: { type: "forbidden"; }
outcome CreateProjectOutcome: { type: "host-taken"; }
outcome CreateProjectOutcome: { type: "invalid"; }
outcome CreateProjectOutcome: { type: "invalid-label"; }
outcome CreateProjectOutcome: { type: "invalid-locales"; }
outcome CreateProjectOutcome: { type: "no-tenant-zone"; }
outcome CreateProjectOutcome: { type: "not-found"; }
outcome CreateProjectOutcome: { type: "project-limit"; }
outcome CreateProjectOutcome: { type: "reserved-label"; }
outcome CreateProjectOutcome: { type: "success"; projectId: string; }
outcome DeleteAccountInvitationOutcome: { type: "failure"; }
outcome DeleteAccountInvitationOutcome: { type: "forbidden"; }
outcome DeleteAccountInvitationOutcome: { type: "invalid"; }
outcome DeleteAccountInvitationOutcome: { type: "not-found"; }
outcome DeleteAccountInvitationOutcome: { type: "success"; }
outcome DeleteInvitationOutcome: { type: "failure"; }
outcome DeleteInvitationOutcome: { type: "not-deleted"; }
outcome DeleteInvitationOutcome: { type: "success"; }
outcome DeleteProjectOutcome: { type: "failure"; }
outcome DeleteProjectOutcome: { type: "not-deleted"; }
outcome DeleteProjectOutcome: { type: "success"; }
outcome InviteAccountAdminOutcome: { type: "duplicate"; }
outcome InviteAccountAdminOutcome: { type: "failure"; }
outcome InviteAccountAdminOutcome: { type: "forbidden"; }
outcome InviteAccountAdminOutcome: { type: "invalid"; }
outcome InviteAccountAdminOutcome: { type: "not-found"; }
outcome InviteAccountAdminOutcome: { type: "success"; invitationId: string; }
outcome InviteProjectMemberOutcome: { type: "duplicate"; }
outcome InviteProjectMemberOutcome: { type: "failure"; }
outcome InviteProjectMemberOutcome: { type: "forbidden"; }
outcome InviteProjectMemberOutcome: { type: "invalid"; }
outcome InviteProjectMemberOutcome: { type: "success"; invitationId: string; }
outcome MailAdminInvitationOutcome: { type: "inactive"; }
outcome MailAdminInvitationOutcome: { type: "limited"; }
outcome MailAdminInvitationOutcome: { type: "not-sent"; }
outcome MailAdminInvitationOutcome: { type: "success"; }
outcome OperatorWriteOutcome: { type: "failure"; }
outcome OperatorWriteOutcome: { type: "forbidden"; }
outcome OperatorWriteOutcome: { type: "invalid"; }
outcome OperatorWriteOutcome: { type: "not-found"; }
outcome OperatorWriteOutcome: { type: "success"; }
outcome PendingTasksAcrossOutcome: { type: "failure"; }
outcome PendingTasksAcrossOutcome: { type: "invalid"; }
outcome PendingTasksAcrossOutcome: { type: "success"; page: PendingTasksAcrossPage; }
outcome PlansOutcome: { type: "failure"; }
outcome PlansOutcome: { type: "forbidden"; }
outcome PlansOutcome: { type: "success"; plans: Array<Plan>; }
outcome PreviewOutcome: { type: "changesOpinions"; }
outcome PreviewOutcome: { type: "previewed"; previewId: string; data: CommandData; }
outcome PreviewOutcome: { type: "refused"; result: PreviewRefusal; }
outcome PreviewOutcome: { type: "tooLarge"; }
outcome PreviewOutcome: { type: "unchanged"; }
outcome ProjectCopyPartOutcome: { type: "copied" | "unchanged"; drafts: number; imageCount: number; unservedLocales: Array<string>; references: number; }
outcome ProjectCopyPartOutcome: { type: "failed"; reason: "unfit"; items: Array<RefusedRow>; issues: Array<ImportIssue>; }
outcome ProjectCopyPartOutcome: { type: "failed"; reason: Exclude<ProjectCopyFailure, "unfit">; }
outcome ProjectCopyPartOutcome: { type: "skipped"; }
outcome ProjectEntitlementsOutcome: { type: "failure"; }
outcome ProjectEntitlementsOutcome: { type: "forbidden"; }
outcome ProjectEntitlementsOutcome: { type: "success"; entitlements: ProjectEntitlements; }
outcome ProjectExportOutcome: { type: "exported"; document: Record<string, unknown>; imageCount: number; unservedLocales: Array<string>; pendingParents: number; answersOmitted: number; }
outcome ProjectExportOutcome: { type: "failure"; }
outcome ProjectExportOutcome: { type: "refusedRows"; items: Array<RefusedRow>; }
outcome ProjectHistoryOutcome: { type: "failure"; }
outcome ProjectHistoryOutcome: { type: "forbidden"; }
outcome ProjectHistoryOutcome: { type: "invalid"; }
outcome ProjectHistoryOutcome: { type: "not-found"; }
outcome ProjectHistoryOutcome: { type: "success"; page: ProjectHistoryPage; }
outcome ProjectHostOutcome: { type: "failure"; }
outcome ProjectHostOutcome: { type: "not-changed"; }
outcome ProjectHostOutcome: { type: "primary-host"; }
outcome ProjectHostOutcome: { type: "success"; }
outcome ProjectImportOutcome: { type: "failure"; }
outcome ProjectImportOutcome: { type: "imported"; } & EntityImportResult & ProjectImportReport
outcome ProjectImportOutcome: { type: "invalid"; issues: Array<ImportIssue>; }
outcome ProjectImportOutcome: { type: "refused"; reason: Exclude<ImportEntitiesOutcome["type"], "imported" | "failure">; }
outcome ProjectImportOutcome: { type: "refusedRows"; items: Array<RefusedRow>; }
outcome ProjectImportOutcome: { type: "unchanged"; } & ProjectImportReport
outcome ProjectImportOutcome: { type: "unconfirmed"; questions: Array<string>; }
outcome ProjectImportPreviewOutcome: { type: "failure"; }
outcome ProjectImportPreviewOutcome: { type: "invalid"; issues: Array<ImportIssue>; }
outcome ProjectImportPreviewOutcome: { type: "preview"; rows: Array<ProjectImportPreviewRow>; personOnlyQuestions: Array<string>; answeredQuestions: Array<AnsweredQuestionChange>; command: CommandPayload<(typeof TRANSFER_COMMANDS)["commitImport"]> | null; } & ProjectImportReport
outcome ProjectImportPreviewOutcome: { type: "refusedRows"; items: Array<RefusedRow>; }
outcome ProjectNewsOutcome: { type: "failure"; }
outcome ProjectNewsOutcome: { type: "success"; page: ProjectNewsPage; }
outcome ProjectPeopleOutcome: { type: "failure"; }
outcome ProjectPeopleOutcome: { type: "forbidden"; }
outcome ProjectPeopleOutcome: { type: "invalid"; }
outcome ProjectPeopleOutcome: { type: "success"; people: ProjectPeoplePage; }
outcome ProjectTemplateSourceOutcome: { type: "failure"; }
outcome ProjectTemplateSourceOutcome: { type: "forbidden"; }
outcome ProjectTemplateSourceOutcome: { type: "not-found"; }
outcome ProjectTemplateSourceOutcome: { type: "outdated"; }
outcome ProjectTemplateSourceOutcome: { type: "success"; source: ProjectCopySource; }
outcome ProjectTemplatesOutcome: { type: "failure"; }
outcome ProjectTemplatesOutcome: { type: "forbidden"; }
outcome ProjectTemplatesOutcome: { type: "success"; templates: ProjectTemplates; }
outcome ProjectsOverviewOutcome: { type: "failure"; }
outcome ProjectsOverviewOutcome: { type: "success"; page: ProjectsOverviewPage; }
outcome PublishProjectTemplateOutcome: { type: "failure"; }
outcome PublishProjectTemplateOutcome: { type: "forbidden"; }
outcome PublishProjectTemplateOutcome: { type: "invalid"; }
outcome PublishProjectTemplateOutcome: { type: "not-found"; }
outcome PublishProjectTemplateOutcome: { type: "refusedRows"; items: Array<RefusedRow>; }
outcome PublishProjectTemplateOutcome: { type: "success"; }
outcome QuestionsAndCategoriesOutcome: { type: "failure"; }
outcome QuestionsAndCategoriesOutcome: { type: "success"; categories: Array<AdminQuestionCategoryRow>; questions: Array<AdminQuestionRow>; }
outcome RenameOutcome: { type: "failure"; }
outcome RenameOutcome: { type: "invalid"; }
outcome RenameOutcome: { type: "not-changed"; }
outcome RenameOutcome: { type: "success"; }
outcome RevokeAccountAdminOutcome: { type: "failure"; }
outcome RevokeAccountAdminOutcome: { type: "forbidden"; }
outcome RevokeAccountAdminOutcome: { type: "invalid"; }
outcome RevokeAccountAdminOutcome: { type: "not-found"; }
outcome RevokeAccountAdminOutcome: { type: "own-authority"; }
outcome RevokeAccountAdminOutcome: { type: "success"; }
outcome RevokeGrantOutcome: { type: "failure"; }
outcome RevokeGrantOutcome: { type: "forbidden"; }
outcome RevokeGrantOutcome: { type: "invalid"; }
outcome RevokeGrantOutcome: { type: "not-found"; }
outcome RevokeGrantOutcome: { type: "own-authority"; }
outcome RevokeGrantOutcome: { type: "success"; }
outcome SetProjectExtrasOutcome: { type: "failure"; }
outcome SetProjectExtrasOutcome: { type: "forbidden"; }
outcome SetProjectExtrasOutcome: { type: "invalid"; }
outcome SetProjectExtrasOutcome: { type: "no-plan"; }
outcome SetProjectExtrasOutcome: { type: "not-found"; }
outcome SetProjectExtrasOutcome: { type: "success"; }
outcome SetProjectFeaturesOutcome: { type: "failure"; }
outcome SetProjectFeaturesOutcome: { type: "feature-not-allowed"; }
outcome SetProjectFeaturesOutcome: { type: "forbidden"; }
outcome SetProjectFeaturesOutcome: { type: "invalid"; }
outcome SetProjectFeaturesOutcome: { type: "not-found"; }
outcome SetProjectFeaturesOutcome: { type: "success"; }
outcome SetProjectLocalesOutcome: { type: "failure"; }
outcome SetProjectLocalesOutcome: { type: "forbidden"; }
outcome SetProjectLocalesOutcome: { type: "invalid"; }
outcome SetProjectLocalesOutcome: { type: "not-found"; }
outcome SetProjectLocalesOutcome: { type: "success"; }
outcome SetProjectStatusOutcome: { type: "archived-limit"; }
outcome SetProjectStatusOutcome: { type: "failure"; }
outcome SetProjectStatusOutcome: { type: "forbidden"; }
outcome SetProjectStatusOutcome: { type: "invalid"; }
outcome SetProjectStatusOutcome: { type: "not-found"; }
outcome SetProjectStatusOutcome: { type: "project-limit"; }
outcome SetProjectStatusOutcome: { type: "success"; }
outcome SetUpAccountOutcome: { type: "failure"; }
outcome SetUpAccountOutcome: { type: "forbidden"; }
outcome SetUpAccountOutcome: { type: "host-taken"; }
outcome SetUpAccountOutcome: { type: "invalid"; }
outcome SetUpAccountOutcome: { type: "invalid-label"; }
outcome SetUpAccountOutcome: { type: "invalid-locales"; }
outcome SetUpAccountOutcome: { type: "key-reused"; }
outcome SetUpAccountOutcome: { type: "no-tenant-zone"; }
outcome SetUpAccountOutcome: { type: "project-limit"; }
outcome SetUpAccountOutcome: { type: "reserved-label"; }
outcome SetUpAccountOutcome: { type: "success"; accountId: string; projectId: string; invitationId: string | null; accountInvitationId: string | null; created: boolean; }
outcome SettingsReadOutcome: { type: "failure"; }
outcome SettingsReadOutcome: { type: "read"; group: string; version: string; values: SettingValues; changed: Array<string>; unusable: Array<string>; warnings: Array<{ setting: string; message: string; }>; }
outcome SettingsReadOutcome: { type: "unknownGroup"; }
outcome SubdomainAvailabilityOutcome: { type: "failure"; }
outcome SubdomainAvailabilityOutcome: { type: "forbidden"; }
outcome SubdomainAvailabilityOutcome: { type: "success"; availability: SubdomainAvailability; }
outcome SupportTicketsAcrossOutcome: { type: "failure"; }
outcome SupportTicketsAcrossOutcome: { type: "invalid"; }
outcome SupportTicketsAcrossOutcome: { type: "success"; page: SupportTicketsAcrossPage; }
outcome SuspendAccountOutcome: { type: "failure"; }
outcome SuspendAccountOutcome: { type: "forbidden"; }
outcome SuspendAccountOutcome: { type: "invalid"; }
outcome SuspendAccountOutcome: { type: "not-found"; }
outcome SuspendAccountOutcome: { type: "protected-election"; }
outcome SuspendAccountOutcome: { type: "success"; }
outcome UserProjectsOutcome: { type: "failure"; }
outcome UserProjectsOutcome: { type: "success"; projects: Array<UserProject>; }
props AdminDialogProps inherits: AriaAttributes, DOMAttributes, HTMLAttributes, HTMLDialogAttributes
props AdminDialogProps.actions?: Snippet<[]> | undefined
props AdminDialogProps.autofocusId?: false | string | undefined
props AdminDialogProps.boxClass?: string | undefined
props AdminDialogProps.cancelId?: string | undefined
props AdminDialogProps.cancelTestId?: string | undefined
props AdminDialogProps.children?: Snippet<[]> | undefined
props AdminDialogProps.confirmColor?: "warning" | undefined
props AdminDialogProps.confirmDisabled?: boolean | undefined
props AdminDialogProps.confirmDisabledReasonId?: string | undefined
props AdminDialogProps.confirmId?: string | undefined
props AdminDialogProps.confirmLabel?: string | undefined
props AdminDialogProps.confirmTestId?: string | undefined
props AdminDialogProps.error?: string | undefined
props AdminDialogProps.icon?: "add" | "alliance" | "bookmark" | "bookmarked" | "bookmarks" | "calendar" | "candidate" | "candidates" | "check" | "checkAll" | "checkCircle" | "close" | "collapse" | "compare" | "constituency" | "copy" | "create" | "crop" | "download" | "dragHandle" | "editAnswers" | "election" | "expand" | "feedback" | "filter" | "fullscreen" | "fullscreenExit" | "help" | "hide" | "home" | "important" | "info" | "language" | "list" | "locked" | "login" | "logout" | "mail" | "menu" | "missingIcon" | "more" | "move" | "moveDown" | "moveUp" | "next" | "opinion" | "organization" | "pause" | "photo" | "pin" | "pinned" | "play" | "previewProfile" | "previous" | "privacy" | "profile" | "removeFromList" | "replay" | "required" | "research" | "results" | "save" | "saveOff" | "search" | "settings" | "share" | "show" | "skip" | "skipNext" | "skipPrevious" | "sort" | "soundOff" | "soundOn" | "subtitlesOff" | "subtitlesOn" | "sync" | "text" | "tip" | "trash" | "turnLeft" | "uncheckAll" | "upload" | "videoOff" | "videoOn" | "warning" | undefined
props AdminDialogProps.isOpen?: boolean | undefined
props AdminDialogProps.onClose?: (() => unknown) | undefined
props AdminDialogProps.onConfirm?: (() => AdminDialogConfirmResult) | undefined
props AdminDialogProps.onOpen?: (() => unknown) | undefined
props AdminDialogProps.pending?: boolean | undefined
props AdminDialogProps.title: string
props AdminExtensionPageProps.data: TData
props AdminExtensionPageProps.form: TForm | null
props AdminExtensionPageProps.rest: readonly string[]
props AdminPageProps inherits: AriaAttributes, DOMAttributes, HTMLAttributes
props AdminPageProps.actions?: Snippet<[]> | undefined
props AdminPageProps.back?: null | undefined | { href: string; label: string; testId?: string; }
props AdminPageProps.children?: Snippet<[]> | undefined
props AdminPageProps.icon?: "add" | "alliance" | "bookmark" | "bookmarked" | "bookmarks" | "calendar" | "candidate" | "candidates" | "check" | "checkAll" | "checkCircle" | "close" | "collapse" | "compare" | "constituency" | "copy" | "create" | "crop" | "download" | "dragHandle" | "editAnswers" | "election" | "expand" | "feedback" | "filter" | "fullscreen" | "fullscreenExit" | "help" | "hide" | "home" | "important" | "info" | "language" | "list" | "locked" | "login" | "logout" | "mail" | "menu" | "missingIcon" | "more" | "move" | "moveDown" | "moveUp" | "next" | "opinion" | "organization" | "pause" | "photo" | "pin" | "pinned" | "play" | "previewProfile" | "previous" | "privacy" | "profile" | "removeFromList" | "replay" | "required" | "research" | "results" | "save" | "saveOff" | "search" | "settings" | "share" | "show" | "skip" | "skipNext" | "skipPrevious" | "sort" | "soundOff" | "soundOn" | "subtitlesOff" | "subtitlesOn" | "sync" | "text" | "tip" | "trash" | "turnLeft" | "uncheckAll" | "upload" | "videoOff" | "videoOn" | "warning" | null | undefined
props AdminPageProps.ingress?: Snippet<[]> | undefined
props AdminPageProps.secondaryActions?: readonly PageAction[] | undefined
props AdminPageProps.title: string
props AdminTableProps inherits: AriaAttributes, DOMAttributes, HTMLAttributes
props AdminTableProps.actions?: ((row: TRow) => ReadonlyArray<ActionItem>) | undefined
props AdminTableProps.caption: string
props AdminTableProps.columns: readonly AdminColumn<TRow>[]
props AdminTableProps.columnsKey?: string | undefined
props AdminTableProps.drag?: AdminTableDrag | undefined
props AdminTableProps.empty?: Snippet<[]> | undefined
props AdminTableProps.filters?: ListFilters | undefined
props AdminTableProps.groups?: AdminTableGroups<TRow> | undefined
props AdminTableProps.onShownFilters?: ((names: ReadonlyArray<string>) => void) | undefined
props AdminTableProps.pagination?: (PaginationProps) | undefined
props AdminTableProps.regionLabel: string
props AdminTableProps.regionTestId?: string | undefined
props AdminTableProps.rowId: (row: TRow) => string
props AdminTableProps.rowName?: ((row: TRow) => string) | undefined
props AdminTableProps.rowTestId?: string | undefined
props AdminTableProps.rows: readonly TRow[]
props AdminTableProps.selection?: AdminTableSelection<TRow> | undefined
props AdminTableProps.sort?: AdminTableSort | undefined
props AdminTableProps.tableTestId?: string | undefined
props ButtonProps inherits: AriaAttributes, DOMAttributes, HTMLAttributes
props ButtonProps.badge?: Snippet<[]> | undefined
props ButtonProps.color?: "accent" | "accent-content" | "base-100" | "base-200" | "base-300" | "base-content" | "current" | "error" | "error-content" | "info" | "info-content" | "neutral" | "primary" | "primary-content" | "secondary" | "secondary-content" | "success" | "success-content" | "warning" | "warning-content" | "white" | null | undefined
props ButtonProps.disabled?: boolean | null | undefined
props ButtonProps.disabledReason?: null | string | undefined
props ButtonProps.disabledReasonId?: null | string | undefined
props ButtonProps.download?: unknown
props ButtonProps.form?: null | string | undefined
props ButtonProps.formaction?: null | string | undefined
props ButtonProps.formnovalidate?: boolean | null | undefined
props ButtonProps.href?: null | string | undefined
props ButtonProps.icon?: "add" | "alliance" | "bookmark" | "bookmarked" | "bookmarks" | "calendar" | "candidate" | "candidates" | "check" | "checkAll" | "checkCircle" | "close" | "collapse" | "compare" | "constituency" | "copy" | "create" | "crop" | "download" | "dragHandle" | "editAnswers" | "election" | "expand" | "feedback" | "filter" | "fullscreen" | "fullscreenExit" | "help" | "hide" | "home" | "important" | "info" | "language" | "list" | "locked" | "login" | "logout" | "mail" | "menu" | "missingIcon" | "more" | "move" | "moveDown" | "moveUp" | "next" | "opinion" | "organization" | "pause" | "photo" | "pin" | "pinned" | "play" | "previewProfile" | "previous" | "privacy" | "profile" | "removeFromList" | "replay" | "required" | "research" | "results" | "save" | "saveOff" | "search" | "settings" | "share" | "show" | "skip" | "skipNext" | "skipPrevious" | "sort" | "soundOff" | "soundOn" | "subtitlesOff" | "subtitlesOn" | "sync" | "text" | "tip" | "trash" | "turnLeft" | "uncheckAll" | "upload" | "videoOff" | "videoOn" | "warning" | null | undefined
props ButtonProps.iconPos?: "end" | "start" | "top" | undefined
props ButtonProps.loading?: boolean | undefined
props ButtonProps.loadingText?: string | undefined
props ButtonProps.name?: null | string | undefined
props ButtonProps.onDisabledPress?: ((e: MouseEvent) => void) | null | undefined
props ButtonProps.onclick?: (MouseEventHandler<HTMLElement> & ((e: MouseEvent) => void)) | null | undefined
props ButtonProps.rel?: null | string | undefined
props ButtonProps.suffix?: string | undefined
props ButtonProps.suffixProps?: HTMLAttributes<HTMLSpanElement> | undefined
props ButtonProps.target?: null | string | undefined
props ButtonProps.text: string
props ButtonProps.tight?: boolean | undefined
props ButtonProps.tooltipAlign?: "center" | "end" | undefined
props ButtonProps.type?: null | string | undefined
props ButtonProps.value?: null | string | undefined
props ButtonProps.variant?: "floating-icon" | "icon" | "main" | "normal" | "prominent" | "responsive-icon" | "secondary" | null | undefined
props CheckboxGroupProps inherits: AriaAttributes, DOMAttributes, HTMLAttributes, HTMLFieldsetAttributes
props CheckboxGroupProps.error?: string | undefined
props CheckboxGroupProps.hint?: string | undefined
props CheckboxGroupProps.id?: string | undefined
props CheckboxGroupProps.legend: string
props CheckboxGroupProps.legendClass?: string | undefined
props CheckboxGroupProps.name?: string | undefined
props CheckboxGroupProps.onChange?: ((selected: Array<string>) => void) | undefined
props CheckboxGroupProps.options: readonly CheckboxGroupOption[]
props CheckboxGroupProps.scrollable?: boolean | undefined
props CheckboxGroupProps.selectAll?: CheckboxGroupSelectAll | undefined
props CheckboxGroupProps.selected?: string[] | undefined
props CollectionListProps inherits: AriaAttributes, DOMAttributes, HTMLAttributes
props CollectionListProps.actions?: ((row: TRow) => ReadonlyArray<ActionItem>) | undefined
props CollectionListProps.bulk?: Snippet<[]> | undefined
props CollectionListProps.caption: string
props CollectionListProps.columns: readonly AdminColumn<TRow>[]
props CollectionListProps.drag?: AdminTableDrag | undefined
props CollectionListProps.emptyAction?: Snippet<[]> | undefined
props CollectionListProps.emptyText: string
props CollectionListProps.filters?: ListFilters | undefined
props CollectionListProps.groups?: AdminTableGroups<TRow> | undefined
props CollectionListProps.loadError?: string | undefined
props CollectionListProps.noResultsText: string
props CollectionListProps.pagination?: ({ page: number; pageCount: number; href: (page: number) => string; }) | undefined
props CollectionListProps.regionLabel: string
props CollectionListProps.rowId: (row: TRow) => string
props CollectionListProps.rowName?: ((row: TRow) => string) | undefined
props CollectionListProps.rows: readonly TRow[] | undefined
props CollectionListProps.selection?: AdminTableSelection<TRow> | undefined
props CollectionListProps.sort?: AdminTableSort | undefined
props CollectionListProps.testIdPrefix: string
props CollectionListProps.total?: number | undefined
props CollectionListProps.totalText?: string | undefined
props ConfirmDialogProps inherits: AriaAttributes, DOMAttributes, HTMLAttributes, HTMLDialogAttributes
props ConfirmDialogProps.boxClass?: string | undefined
props ConfirmDialogProps.cancelTestId?: string | undefined
props ConfirmDialogProps.children?: Snippet<[]> | undefined
props ConfirmDialogProps.confirmLabel: string
props ConfirmDialogProps.confirmTestId?: string | undefined
props ConfirmDialogProps.destructive?: boolean | undefined
props ConfirmDialogProps.error?: string | undefined
props ConfirmDialogProps.icon?: "add" | "alliance" | "bookmark" | "bookmarked" | "bookmarks" | "calendar" | "candidate" | "candidates" | "check" | "checkAll" | "checkCircle" | "close" | "collapse" | "compare" | "constituency" | "copy" | "create" | "crop" | "download" | "dragHandle" | "editAnswers" | "election" | "expand" | "feedback" | "filter" | "fullscreen" | "fullscreenExit" | "help" | "hide" | "home" | "important" | "info" | "language" | "list" | "locked" | "login" | "logout" | "mail" | "menu" | "missingIcon" | "more" | "move" | "moveDown" | "moveUp" | "next" | "opinion" | "organization" | "pause" | "photo" | "pin" | "pinned" | "play" | "previewProfile" | "previous" | "privacy" | "profile" | "removeFromList" | "replay" | "required" | "research" | "results" | "save" | "saveOff" | "search" | "settings" | "share" | "show" | "skip" | "skipNext" | "skipPrevious" | "sort" | "soundOff" | "soundOn" | "subtitlesOff" | "subtitlesOn" | "sync" | "text" | "tip" | "trash" | "turnLeft" | "uncheckAll" | "upload" | "videoOff" | "videoOn" | "warning" | undefined
props ConfirmDialogProps.isOpen?: boolean | undefined
props ConfirmDialogProps.onClose?: (() => unknown) | undefined
props ConfirmDialogProps.onConfirm: () => AdminDialogConfirmResult
props ConfirmDialogProps.onOpen?: (() => unknown) | undefined
props ConfirmDialogProps.pending?: boolean | undefined
props ConfirmDialogProps.title: string
props ConfirmDialogProps.typeToConfirm?: string | undefined
props EmptyStateProps inherits: AriaAttributes, DOMAttributes, HTMLAttributes
props EmptyStateProps.action?: Snippet<[]> | undefined
props EmptyStateProps.icon?: "add" | "alliance" | "bookmark" | "bookmarked" | "bookmarks" | "calendar" | "candidate" | "candidates" | "check" | "checkAll" | "checkCircle" | "close" | "collapse" | "compare" | "constituency" | "copy" | "create" | "crop" | "download" | "dragHandle" | "editAnswers" | "election" | "expand" | "feedback" | "filter" | "fullscreen" | "fullscreenExit" | "help" | "hide" | "home" | "important" | "info" | "language" | "list" | "locked" | "login" | "logout" | "mail" | "menu" | "missingIcon" | "more" | "move" | "moveDown" | "moveUp" | "next" | "opinion" | "organization" | "pause" | "photo" | "pin" | "pinned" | "play" | "previewProfile" | "previous" | "privacy" | "profile" | "removeFromList" | "replay" | "required" | "research" | "results" | "save" | "saveOff" | "search" | "settings" | "share" | "show" | "skip" | "skipNext" | "skipPrevious" | "sort" | "soundOff" | "soundOn" | "subtitlesOff" | "subtitlesOn" | "sync" | "text" | "tip" | "trash" | "turnLeft" | "uncheckAll" | "upload" | "videoOff" | "videoOn" | "warning" | undefined
props EmptyStateProps.message: string
props FormFieldProps inherits: AriaAttributes, DOMAttributes, HTMLAttributes, HTMLInputAttributes
props FormFieldProps.aria-describedby?: null | string | undefined
props FormFieldProps.checked?: boolean | undefined
props FormFieldProps.children?: Snippet<[]> | undefined
props FormFieldProps.containerProps?: HTMLAttributes<HTMLDivElement> | undefined
props FormFieldProps.error?: string | undefined
props FormFieldProps.hint?: string | undefined
props FormFieldProps.id?: string | undefined
props FormFieldProps.invalid?: boolean | undefined
props FormFieldProps.label: string
props FormFieldProps.labelClass?: string | undefined
props FormFieldProps.required?: boolean | undefined
props FormFieldProps.rows?: number | undefined
props FormFieldProps.selectOnFocus?: boolean | undefined
props FormFieldProps.suffix?: string | undefined
props FormFieldProps.type: FormFieldType
props FormFieldProps.value?: null | number | string | undefined
props IconProps inherits: AriaAttributes, DOMAttributes, SVGAttributes
props IconProps.color?: "accent" | "accent-content" | "base-100" | "base-200" | "base-300" | "base-content" | "current" | "error" | "error-content" | "info" | "info-content" | "neutral" | "primary" | "primary-content" | "secondary" | "secondary-content" | "success" | "success-content" | "warning" | "warning-content" | "white" | null | undefined
props IconProps.customColor?: null | string | undefined
props IconProps.customColorDark?: null | string | undefined
props IconProps.name: "add" | "alliance" | "bookmark" | "bookmarked" | "bookmarks" | "calendar" | "candidate" | "candidates" | "check" | "checkAll" | "checkCircle" | "close" | "collapse" | "compare" | "constituency" | "copy" | "create" | "crop" | "download" | "dragHandle" | "editAnswers" | "election" | "expand" | "feedback" | "filter" | "fullscreen" | "fullscreenExit" | "help" | "hide" | "home" | "important" | "info" | "language" | "list" | "locked" | "login" | "logout" | "mail" | "menu" | "missingIcon" | "more" | "move" | "moveDown" | "moveUp" | "next" | "opinion" | "organization" | "pause" | "photo" | "pin" | "pinned" | "play" | "previewProfile" | "previous" | "privacy" | "profile" | "removeFromList" | "replay" | "required" | "research" | "results" | "save" | "saveOff" | "search" | "settings" | "share" | "show" | "skip" | "skipNext" | "skipPrevious" | "sort" | "soundOff" | "soundOn" | "subtitlesOff" | "subtitlesOn" | "sync" | "text" | "tip" | "trash" | "turnLeft" | "uncheckAll" | "upload" | "videoOff" | "videoOn" | "warning"
props IconProps.size?: "lg" | "md" | "sm" | null | undefined
props IconTextProps inherits: AriaAttributes, DOMAttributes, HTMLAttributes
props IconTextProps.description?: string | undefined
props IconTextProps.icon: "add" | "alliance" | "bookmark" | "bookmarked" | "bookmarks" | "calendar" | "candidate" | "candidates" | "check" | "checkAll" | "checkCircle" | "close" | "collapse" | "compare" | "constituency" | "copy" | "create" | "crop" | "download" | "dragHandle" | "editAnswers" | "election" | "expand" | "feedback" | "filter" | "fullscreen" | "fullscreenExit" | "help" | "hide" | "home" | "important" | "info" | "language" | "list" | "locked" | "login" | "logout" | "mail" | "menu" | "missingIcon" | "more" | "move" | "moveDown" | "moveUp" | "next" | "opinion" | "organization" | "pause" | "photo" | "pin" | "pinned" | "play" | "previewProfile" | "previous" | "privacy" | "profile" | "removeFromList" | "replay" | "required" | "research" | "results" | "save" | "saveOff" | "search" | "settings" | "share" | "show" | "skip" | "skipNext" | "skipPrevious" | "sort" | "soundOff" | "soundOn" | "subtitlesOff" | "subtitlesOn" | "sync" | "text" | "tip" | "trash" | "turnLeft" | "uncheckAll" | "upload" | "videoOff" | "videoOn" | "warning"
props IconTextProps.mode?: "auto" | "full" | "icon" | undefined
props IconTextProps.text: string
props IconTextProps.tone?: "primary" | "secondary" | "success" | "warning" | undefined
props InputProps inherits: AriaAttributes, DOMAttributes, HTMLAttributes
props InputProps.accept?: string | undefined
props InputProps.autocomplete?: "" | "additional-name webauthn" | "additional-name" | "address-level1 webauthn" | "address-level1" | "address-level2 webauthn" | "address-level2" | "address-level3 webauthn" | "address-level3" | "address-level4 webauthn" | "address-level4" | "address-line1 webauthn" | "address-line1" | "address-line2 webauthn" | "address-line2" | "address-line3 webauthn" | "address-line3" | "bday" | "bday-day webauthn" | "bday-day" | "bday-month webauthn" | "bday-month" | "bday-year webauthn" | "bday-year" | "billing additional-name webauthn" | "billing additional-name" | "billing address-level1 webauthn" | "billing address-level1" | "billing address-level2 webauthn" | "billing address-level2" | "billing address-level3 webauthn" | "billing address-level3" | "billing address-level4 webauthn" | "billing address-level4" | "billing address-line1 webauthn" | "billing address-line1" | "billing address-line2 webauthn" | "billing address-line2" | "billing address-line3 webauthn" | "billing address-line3" | "billing bday-day webauthn" | "billing bday-day" | "billing bday-month webauthn" | "billing bday-month" | "billing bday-year webauthn" | "billing bday-year" | "billing cc-additional-name" | "billing cc-csc webauthn" | "billing cc-csc" | "billing cc-exp webauthn" | "billing cc-exp" | "billing cc-exp-month webauthn" | "billing cc-exp-month" | "billing cc-exp-year webauthn" | "billing cc-exp-year" | "billing cc-family-name webauthn" | "billing cc-family-name" | "billing cc-given-name webauthn" | "billing cc-given-name" | "billing cc-name webauthn" | "billing cc-name" | "billing cc-number webauthn" | "billing cc-number" | "billing cc-type webauthn" | "billing cc-type" | "billing country webauthn" | "billing country" | "billing country-name webauthn" | "billing country-name" | "billing current-password webauthn" | "billing current-password" | "billing email webauthn" | "billing email" | "billing family-name webauthn" | "billing family-name" | "billing given-name webauthn" | "billing given-name" | "billing home email webauthn" | "billing home email" | "billing home tel webauthn" | "billing home tel" | "billing home tel-area-code webauthn" | "billing home tel-area-code" | "billing home tel-country-code webauthn" | "billing home tel-country-code" | "billing home tel-extension webauthn" | "billing home tel-extension" | "billing home tel-local webauthn" | "billing home tel-local" | "billing home tel-local-prefix webauthn" | "billing home tel-local-prefix" | "billing home tel-local-suffix webauthn" | "billing home tel-local-suffix" | "billing home tel-national webauthn" | "billing home tel-national" | "billing honorific-prefix webauthn" | "billing honorific-prefix" | "billing honorific-suffix webauthn" | "billing honorific-suffix" | "billing mobile email webauthn" | "billing mobile email" | "billing mobile tel webauthn" | "billing mobile tel" | "billing mobile tel-area-code webauthn" | "billing mobile tel-area-code" | "billing mobile tel-country-code webauthn" | "billing mobile tel-country-code" | "billing mobile tel-extension webauthn" | "billing mobile tel-extension" | "billing mobile tel-local webauthn" | "billing mobile tel-local" | "billing mobile tel-local-prefix webauthn" | "billing mobile tel-local-prefix" | "billing mobile tel-local-suffix webauthn" | "billing mobile tel-local-suffix" | "billing mobile tel-national webauthn" | "billing mobile tel-national" | "billing name webauthn" | "billing name" | "billing new-password webauthn" | "billing new-password" | "billing one-time-code webauthn" | "billing one-time-code" | "billing organization webauthn" | "billing organization" | "billing postal-code webauthn" | "billing postal-code" | "billing street-address webauthn" | "billing street-address" | "billing tel webauthn" | "billing tel" | "billing tel-area-code webauthn" | "billing tel-area-code" | "billing tel-country-code webauthn" | "billing tel-country-code" | "billing tel-extension webauthn" | "billing tel-extension" | "billing tel-local webauthn" | "billing tel-local" | "billing tel-local-prefix webauthn" | "billing tel-local-prefix" | "billing tel-local-suffix webauthn" | "billing tel-local-suffix" | "billing tel-national webauthn" | "billing tel-national" | "billing transaction-amount webauthn" | "billing transaction-amount" | "billing transaction-currency webauthn" | "billing transaction-currency" | "billing username webauthn" | "billing username" | "billing work email webauthn" | "billing work email" | "billing work tel webauthn" | "billing work tel" | "billing work tel-area-code webauthn" | "billing work tel-area-code" | "billing work tel-country-code webauthn" | "billing work tel-country-code" | "billing work tel-extension webauthn" | "billing work tel-extension" | "billing work tel-local webauthn" | "billing work tel-local" | "billing work tel-local-prefix webauthn" | "billing work tel-local-prefix" | "billing work tel-local-suffix webauthn" | "billing work tel-local-suffix" | "billing work tel-national webauthn" | "billing work tel-national" | "cc-additional-name" | "cc-csc webauthn" | "cc-csc" | "cc-exp webauthn" | "cc-exp" | "cc-exp-month webauthn" | "cc-exp-month" | "cc-exp-year webauthn" | "cc-exp-year" | "cc-family-name webauthn" | "cc-family-name" | "cc-given-name webauthn" | "cc-given-name" | "cc-name webauthn" | "cc-name" | "cc-number webauthn" | "cc-number" | "cc-type webauthn" | "cc-type" | "country webauthn" | "country" | "country-name webauthn" | "country-name" | "current-password webauthn" | "current-password" | "email webauthn" | "email" | "family-name webauthn" | "family-name" | "given-name webauthn" | "given-name" | "home email webauthn" | "home email" | "home tel webauthn" | "home tel" | "home tel-area-code webauthn" | "home tel-area-code" | "home tel-country-code webauthn" | "home tel-country-code" | "home tel-extension webauthn" | "home tel-extension" | "home tel-local webauthn" | "home tel-local" | "home tel-local-prefix webauthn" | "home tel-local-prefix" | "home tel-local-suffix webauthn" | "home tel-local-suffix" | "home tel-national webauthn" | "home tel-national" | "honorific-prefix webauthn" | "honorific-prefix" | "honorific-suffix webauthn" | "honorific-suffix" | "language" | "mobile email webauthn" | "mobile email" | "mobile tel webauthn" | "mobile tel" | "mobile tel-area-code webauthn" | "mobile tel-area-code" | "mobile tel-country-code webauthn" | "mobile tel-country-code" | "mobile tel-extension webauthn" | "mobile tel-extension" | "mobile tel-local webauthn" | "mobile tel-local" | "mobile tel-local-prefix webauthn" | "mobile tel-local-prefix" | "mobile tel-local-suffix webauthn" | "mobile tel-local-suffix" | "mobile tel-national webauthn" | "mobile tel-national" | "name webauthn" | "name" | "new-password webauthn" | "new-password" | "nickname" | "off" | "on" | "one-time-code webauthn" | "one-time-code" | "organization webauthn" | "organization" | "organization-title" | "photo" | "postal-code webauthn" | "postal-code" | "sex" | "shipping additional-name webauthn" | "shipping additional-name" | "shipping address-level1 webauthn" | "shipping address-level1" | "shipping address-level2 webauthn" | "shipping address-level2" | "shipping address-level3 webauthn" | "shipping address-level3" | "shipping address-level4 webauthn" | "shipping address-level4" | "shipping address-line1 webauthn" | "shipping address-line1" | "shipping address-line2 webauthn" | "shipping address-line2" | "shipping address-line3 webauthn" | "shipping address-line3" | "shipping bday-day webauthn" | "shipping bday-day" | "shipping bday-month webauthn" | "shipping bday-month" | "shipping bday-year webauthn" | "shipping bday-year" | "shipping cc-additional-name" | "shipping cc-csc webauthn" | "shipping cc-csc" | "shipping cc-exp webauthn" | "shipping cc-exp" | "shipping cc-exp-month webauthn" | "shipping cc-exp-month" | "shipping cc-exp-year webauthn" | "shipping cc-exp-year" | "shipping cc-family-name webauthn" | "shipping cc-family-name" | "shipping cc-given-name webauthn" | "shipping cc-given-name" | "shipping cc-name webauthn" | "shipping cc-name" | "shipping cc-number webauthn" | "shipping cc-number" | "shipping cc-type webauthn" | "shipping cc-type" | "shipping country webauthn" | "shipping country" | "shipping country-name webauthn" | "shipping country-name" | "shipping current-password webauthn" | "shipping current-password" | "shipping email webauthn" | "shipping email" | "shipping family-name webauthn" | "shipping family-name" | "shipping given-name webauthn" | "shipping given-name" | "shipping home email webauthn" | "shipping home email" | "shipping home tel webauthn" | "shipping home tel" | "shipping home tel-area-code webauthn" | "shipping home tel-area-code" | "shipping home tel-country-code webauthn" | "shipping home tel-country-code" | "shipping home tel-extension webauthn" | "shipping home tel-extension" | "shipping home tel-local webauthn" | "shipping home tel-local" | "shipping home tel-local-prefix webauthn" | "shipping home tel-local-prefix" | "shipping home tel-local-suffix webauthn" | "shipping home tel-local-suffix" | "shipping home tel-national webauthn" | "shipping home tel-national" | "shipping honorific-prefix webauthn" | "shipping honorific-prefix" | "shipping honorific-suffix webauthn" | "shipping honorific-suffix" | "shipping mobile email webauthn" | "shipping mobile email" | "shipping mobile tel webauthn" | "shipping mobile tel" | "shipping mobile tel-area-code webauthn" | "shipping mobile tel-area-code" | "shipping mobile tel-country-code webauthn" | "shipping mobile tel-country-code" | "shipping mobile tel-extension webauthn" | "shipping mobile tel-extension" | "shipping mobile tel-local webauthn" | "shipping mobile tel-local" | "shipping mobile tel-local-prefix webauthn" | "shipping mobile tel-local-prefix" | "shipping mobile tel-local-suffix webauthn" | "shipping mobile tel-local-suffix" | "shipping mobile tel-national webauthn" | "shipping mobile tel-national" | "shipping name webauthn" | "shipping name" | "shipping new-password webauthn" | "shipping new-password" | "shipping one-time-code webauthn" | "shipping one-time-code" | "shipping organization webauthn" | "shipping organization" | "shipping postal-code webauthn" | "shipping postal-code" | "shipping street-address webauthn" | "shipping street-address" | "shipping tel webauthn" | "shipping tel" | "shipping tel-area-code webauthn" | "shipping tel-area-code" | "shipping tel-country-code webauthn" | "shipping tel-country-code" | "shipping tel-extension webauthn" | "shipping tel-extension" | "shipping tel-local webauthn" | "shipping tel-local" | "shipping tel-local-prefix webauthn" | "shipping tel-local-prefix" | "shipping tel-local-suffix webauthn" | "shipping tel-local-suffix" | "shipping tel-national webauthn" | "shipping tel-national" | "shipping transaction-amount webauthn" | "shipping transaction-amount" | "shipping transaction-currency webauthn" | "shipping transaction-currency" | "shipping username webauthn" | "shipping username" | "shipping work email webauthn" | "shipping work email" | "shipping work tel webauthn" | "shipping work tel" | "shipping work tel-area-code webauthn" | "shipping work tel-area-code" | "shipping work tel-country-code webauthn" | "shipping work tel-country-code" | "shipping work tel-extension webauthn" | "shipping work tel-extension" | "shipping work tel-local webauthn" | "shipping work tel-local" | "shipping work tel-local-prefix webauthn" | "shipping work tel-local-prefix" | "shipping work tel-local-suffix webauthn" | "shipping work tel-local-suffix" | "shipping work tel-national webauthn" | "shipping work tel-national" | "street-address webauthn" | "street-address" | "tel webauthn" | "tel" | "tel-area-code webauthn" | "tel-area-code" | "tel-country-code webauthn" | "tel-country-code" | "tel-extension webauthn" | "tel-extension" | "tel-local webauthn" | "tel-local" | "tel-local-prefix webauthn" | "tel-local-prefix" | "tel-local-suffix webauthn" | "tel-local-suffix" | "tel-national webauthn" | "tel-national" | "transaction-amount webauthn" | "transaction-amount" | "transaction-currency webauthn" | "transaction-currency" | "url" | "username webauthn" | "username" | "work email webauthn" | "work email" | "work tel webauthn" | "work tel" | "work tel-area-code webauthn" | "work tel-area-code" | "work tel-country-code webauthn" | "work tel-country-code" | "work tel-extension webauthn" | "work tel-extension" | "work tel-local webauthn" | "work tel-local" | "work tel-local-prefix webauthn" | "work tel-local-prefix" | "work tel-local-suffix webauthn" | "work tel-local-suffix" | "work tel-national webauthn" | "work tel-national" | `section-${string} additional-name webauthn` | `section-${string} additional-name` | `section-${string} address-level1 webauthn` | `section-${string} address-level1` | `section-${string} address-level2 webauthn` | `section-${string} address-level2` | `section-${string} address-level3 webauthn` | `section-${string} address-level3` | `section-${string} address-level4 webauthn` | `section-${string} address-level4` | `section-${string} address-line1 webauthn` | `section-${string} address-line1` | `section-${string} address-line2 webauthn` | `section-${string} address-line2` | `section-${string} address-line3 webauthn` | `section-${string} address-line3` | `section-${string} bday-day webauthn` | `section-${string} bday-day` | `section-${string} bday-month webauthn` | `section-${string} bday-month` | `section-${string} bday-year webauthn` | `section-${string} bday-year` | `section-${string} billing additional-name webauthn` | `section-${string} billing additional-name` | `section-${string} billing address-level1 webauthn` | `section-${string} billing address-level1` | `section-${string} billing address-level2 webauthn` | `section-${string} billing address-level2` | `section-${string} billing address-level3 webauthn` | `section-${string} billing address-level3` | `section-${string} billing address-level4 webauthn` | `section-${string} billing address-level4` | `section-${string} billing address-line1 webauthn` | `section-${string} billing address-line1` | `section-${string} billing address-line2 webauthn` | `section-${string} billing address-line2` | `section-${string} billing address-line3 webauthn` | `section-${string} billing address-line3` | `section-${string} billing bday-day webauthn` | `section-${string} billing bday-day` | `section-${string} billing bday-month webauthn` | `section-${string} billing bday-month` | `section-${string} billing bday-year webauthn` | `section-${string} billing bday-year` | `section-${string} billing cc-csc webauthn` | `section-${string} billing cc-csc` | `section-${string} billing cc-exp webauthn` | `section-${string} billing cc-exp-month webauthn` | `section-${string} billing cc-exp-month` | `section-${string} billing cc-exp-year webauthn` | `section-${string} billing cc-exp-year` | `section-${string} billing cc-exp` | `section-${string} billing cc-family-name webauthn` | `section-${string} billing cc-family-name` | `section-${string} billing cc-given-name webauthn` | `section-${string} billing cc-given-name` | `section-${string} billing cc-name webauthn` | `section-${string} billing cc-name` | `section-${string} billing cc-number webauthn` | `section-${string} billing cc-number` | `section-${string} billing cc-type webauthn` | `section-${string} billing cc-type` | `section-${string} billing country webauthn` | `section-${string} billing country-name webauthn` | `section-${string} billing country-name` | `section-${string} billing country` | `section-${string} billing current-password webauthn` | `section-${string} billing current-password` | `section-${string} billing email webauthn` | `section-${string} billing email` | `section-${string} billing family-name webauthn` | `section-${string} billing family-name` | `section-${string} billing given-name webauthn` | `section-${string} billing given-name` | `section-${string} billing home email webauthn` | `section-${string} billing home email` | `section-${string} billing home tel webauthn` | `section-${string} billing home tel-area-code webauthn` | `section-${string} billing home tel-area-code` | `section-${string} billing home tel-country-code webauthn` | `section-${string} billing home tel-country-code` | `section-${string} billing home tel-extension webauthn` | `section-${string} billing home tel-extension` | `section-${string} billing home tel-local webauthn` | `section-${string} billing home tel-local-prefix webauthn` | `section-${string} billing home tel-local-prefix` | `section-${string} billing home tel-local-suffix webauthn` | `section-${string} billing home tel-local-suffix` | `section-${string} billing home tel-local` | `section-${string} billing home tel-national webauthn` | `section-${string} billing home tel-national` | `section-${string} billing home tel` | `section-${string} billing honorific-prefix webauthn` | `section-${string} billing honorific-prefix` | `section-${string} billing honorific-suffix webauthn` | `section-${string} billing honorific-suffix` | `section-${string} billing mobile email webauthn` | `section-${string} billing mobile email` | `section-${string} billing mobile tel webauthn` | `section-${string} billing mobile tel-area-code webauthn` | `section-${string} billing mobile tel-area-code` | `section-${string} billing mobile tel-country-code webauthn` | `section-${string} billing mobile tel-country-code` | `section-${string} billing mobile tel-extension webauthn` | `section-${string} billing mobile tel-extension` | `section-${string} billing mobile tel-local webauthn` | `section-${string} billing mobile tel-local-prefix webauthn` | `section-${string} billing mobile tel-local-prefix` | `section-${string} billing mobile tel-local-suffix webauthn` | `section-${string} billing mobile tel-local-suffix` | `section-${string} billing mobile tel-local` | `section-${string} billing mobile tel-national webauthn` | `section-${string} billing mobile tel-national` | `section-${string} billing mobile tel` | `section-${string} billing name webauthn` | `section-${string} billing name` | `section-${string} billing new-password webauthn` | `section-${string} billing new-password` | `section-${string} billing one-time-code webauthn` | `section-${string} billing one-time-code` | `section-${string} billing organization webauthn` | `section-${string} billing organization` | `section-${string} billing postal-code webauthn` | `section-${string} billing postal-code` | `section-${string} billing street-address webauthn` | `section-${string} billing street-address` | `section-${string} billing tel webauthn` | `section-${string} billing tel-area-code webauthn` | `section-${string} billing tel-area-code` | `section-${string} billing tel-country-code webauthn` | `section-${string} billing tel-country-code` | `section-${string} billing tel-extension webauthn` | `section-${string} billing tel-extension` | `section-${string} billing tel-local webauthn` | `section-${string} billing tel-local-prefix webauthn` | `section-${string} billing tel-local-prefix` | `section-${string} billing tel-local-suffix webauthn` | `section-${string} billing tel-local-suffix` | `section-${string} billing tel-local` | `section-${string} billing tel-national webauthn` | `section-${string} billing tel-national` | `section-${string} billing tel` | `section-${string} billing transaction-amount webauthn` | `section-${string} billing transaction-amount` | `section-${string} billing transaction-currency webauthn` | `section-${string} billing transaction-currency` | `section-${string} billing username webauthn` | `section-${string} billing username` | `section-${string} billing work email webauthn` | `section-${string} billing work email` | `section-${string} billing work tel webauthn` | `section-${string} billing work tel-area-code webauthn` | `section-${string} billing work tel-area-code` | `section-${string} billing work tel-country-code webauthn` | `section-${string} billing work tel-country-code` | `section-${string} billing work tel-extension webauthn` | `section-${string} billing work tel-extension` | `section-${string} billing work tel-local webauthn` | `section-${string} billing work tel-local-prefix webauthn` | `section-${string} billing work tel-local-prefix` | `section-${string} billing work tel-local-suffix webauthn` | `section-${string} billing work tel-local-suffix` | `section-${string} billing work tel-local` | `section-${string} billing work tel-national webauthn` | `section-${string} billing work tel-national` | `section-${string} billing work tel` | `section-${string} cc-csc webauthn` | `section-${string} cc-csc` | `section-${string} cc-exp webauthn` | `section-${string} cc-exp-month webauthn` | `section-${string} cc-exp-month` | `section-${string} cc-exp-year webauthn` | `section-${string} cc-exp-year` | `section-${string} cc-exp` | `section-${string} cc-family-name webauthn` | `section-${string} cc-family-name` | `section-${string} cc-given-name webauthn` | `section-${string} cc-given-name` | `section-${string} cc-name webauthn` | `section-${string} cc-name` | `section-${string} cc-number webauthn` | `section-${string} cc-number` | `section-${string} cc-type webauthn` | `section-${string} cc-type` | `section-${string} country webauthn` | `section-${string} country-name webauthn` | `section-${string} country-name` | `section-${string} country` | `section-${string} current-password webauthn` | `section-${string} current-password` | `section-${string} email webauthn` | `section-${string} email` | `section-${string} family-name webauthn` | `section-${string} family-name` | `section-${string} given-name webauthn` | `section-${string} given-name` | `section-${string} home email webauthn` | `section-${string} home email` | `section-${string} home tel webauthn` | `section-${string} home tel-area-code webauthn` | `section-${string} home tel-area-code` | `section-${string} home tel-country-code webauthn` | `section-${string} home tel-country-code` | `section-${string} home tel-extension webauthn` | `section-${string} home tel-extension` | `section-${string} home tel-local webauthn` | `section-${string} home tel-local-prefix webauthn` | `section-${string} home tel-local-prefix` | `section-${string} home tel-local-suffix webauthn` | `section-${string} home tel-local-suffix` | `section-${string} home tel-local` | `section-${string} home tel-national webauthn` | `section-${string} home tel-national` | `section-${string} home tel` | `section-${string} honorific-prefix webauthn` | `section-${string} honorific-prefix` | `section-${string} honorific-suffix webauthn` | `section-${string} honorific-suffix` | `section-${string} mobile email webauthn` | `section-${string} mobile email` | `section-${string} mobile tel webauthn` | `section-${string} mobile tel-area-code webauthn` | `section-${string} mobile tel-area-code` | `section-${string} mobile tel-country-code webauthn` | `section-${string} mobile tel-country-code` | `section-${string} mobile tel-extension webauthn` | `section-${string} mobile tel-extension` | `section-${string} mobile tel-local webauthn` | `section-${string} mobile tel-local-prefix webauthn` | `section-${string} mobile tel-local-prefix` | `section-${string} mobile tel-local-suffix webauthn` | `section-${string} mobile tel-local-suffix` | `section-${string} mobile tel-local` | `section-${string} mobile tel-national webauthn` | `section-${string} mobile tel-national` | `section-${string} mobile tel` | `section-${string} name webauthn` | `section-${string} name` | `section-${string} new-password webauthn` | `section-${string} new-password` | `section-${string} one-time-code webauthn` | `section-${string} one-time-code` | `section-${string} organization webauthn` | `section-${string} organization` | `section-${string} postal-code webauthn` | `section-${string} postal-code` | `section-${string} shipping additional-name webauthn` | `section-${string} shipping additional-name` | `section-${string} shipping address-level1 webauthn` | `section-${string} shipping address-level1` | `section-${string} shipping address-level2 webauthn` | `section-${string} shipping address-level2` | `section-${string} shipping address-level3 webauthn` | `section-${string} shipping address-level3` | `section-${string} shipping address-level4 webauthn` | `section-${string} shipping address-level4` | `section-${string} shipping address-line1 webauthn` | `section-${string} shipping address-line1` | `section-${string} shipping address-line2 webauthn` | `section-${string} shipping address-line2` | `section-${string} shipping address-line3 webauthn` | `section-${string} shipping address-line3` | `section-${string} shipping bday-day webauthn` | `section-${string} shipping bday-day` | `section-${string} shipping bday-month webauthn` | `section-${string} shipping bday-month` | `section-${string} shipping bday-year webauthn` | `section-${string} shipping bday-year` | `section-${string} shipping cc-csc webauthn` | `section-${string} shipping cc-csc` | `section-${string} shipping cc-exp webauthn` | `section-${string} shipping cc-exp-month webauthn` | `section-${string} shipping cc-exp-month` | `section-${string} shipping cc-exp-year webauthn` | `section-${string} shipping cc-exp-year` | `section-${string} shipping cc-exp` | `section-${string} shipping cc-family-name webauthn` | `section-${string} shipping cc-family-name` | `section-${string} shipping cc-given-name webauthn` | `section-${string} shipping cc-given-name` | `section-${string} shipping cc-name webauthn` | `section-${string} shipping cc-name` | `section-${string} shipping cc-number webauthn` | `section-${string} shipping cc-number` | `section-${string} shipping cc-type webauthn` | `section-${string} shipping cc-type` | `section-${string} shipping country webauthn` | `section-${string} shipping country-name webauthn` | `section-${string} shipping country-name` | `section-${string} shipping country` | `section-${string} shipping current-password webauthn` | `section-${string} shipping current-password` | `section-${string} shipping email webauthn` | `section-${string} shipping email` | `section-${string} shipping family-name webauthn` | `section-${string} shipping family-name` | `section-${string} shipping given-name webauthn` | `section-${string} shipping given-name` | `section-${string} shipping home email webauthn` | `section-${string} shipping home email` | `section-${string} shipping home tel webauthn` | `section-${string} shipping home tel-area-code webauthn` | `section-${string} shipping home tel-area-code` | `section-${string} shipping home tel-country-code webauthn` | `section-${string} shipping home tel-country-code` | `section-${string} shipping home tel-extension webauthn` | `section-${string} shipping home tel-extension` | `section-${string} shipping home tel-local webauthn` | `section-${string} shipping home tel-local-prefix webauthn` | `section-${string} shipping home tel-local-prefix` | `section-${string} shipping home tel-local-suffix webauthn` | `section-${string} shipping home tel-local-suffix` | `section-${string} shipping home tel-local` | `section-${string} shipping home tel-national webauthn` | `section-${string} shipping home tel-national` | `section-${string} shipping home tel` | `section-${string} shipping honorific-prefix webauthn` | `section-${string} shipping honorific-prefix` | `section-${string} shipping honorific-suffix webauthn` | `section-${string} shipping honorific-suffix` | `section-${string} shipping mobile email webauthn` | `section-${string} shipping mobile email` | `section-${string} shipping mobile tel webauthn` | `section-${string} shipping mobile tel-area-code webauthn` | `section-${string} shipping mobile tel-area-code` | `section-${string} shipping mobile tel-country-code webauthn` | `section-${string} shipping mobile tel-country-code` | `section-${string} shipping mobile tel-extension webauthn` | `section-${string} shipping mobile tel-extension` | `section-${string} shipping mobile tel-local webauthn` | `section-${string} shipping mobile tel-local-prefix webauthn` | `section-${string} shipping mobile tel-local-prefix` | `section-${string} shipping mobile tel-local-suffix webauthn` | `section-${string} shipping mobile tel-local-suffix` | `section-${string} shipping mobile tel-local` | `section-${string} shipping mobile tel-national webauthn` | `section-${string} shipping mobile tel-national` | `section-${string} shipping mobile tel` | `section-${string} shipping name webauthn` | `section-${string} shipping name` | `section-${string} shipping new-password webauthn` | `section-${string} shipping new-password` | `section-${string} shipping one-time-code webauthn` | `section-${string} shipping one-time-code` | `section-${string} shipping organization webauthn` | `section-${string} shipping organization` | `section-${string} shipping postal-code webauthn` | `section-${string} shipping postal-code` | `section-${string} shipping street-address webauthn` | `section-${string} shipping street-address` | `section-${string} shipping tel webauthn` | `section-${string} shipping tel-area-code webauthn` | `section-${string} shipping tel-area-code` | `section-${string} shipping tel-country-code webauthn` | `section-${string} shipping tel-country-code` | `section-${string} shipping tel-extension webauthn` | `section-${string} shipping tel-extension` | `section-${string} shipping tel-local webauthn` | `section-${string} shipping tel-local-prefix webauthn` | `section-${string} shipping tel-local-prefix` | `section-${string} shipping tel-local-suffix webauthn` | `section-${string} shipping tel-local-suffix` | `section-${string} shipping tel-local` | `section-${string} shipping tel-national webauthn` | `section-${string} shipping tel-national` | `section-${string} shipping tel` | `section-${string} shipping transaction-amount webauthn` | `section-${string} shipping transaction-amount` | `section-${string} shipping transaction-currency webauthn` | `section-${string} shipping transaction-currency` | `section-${string} shipping username webauthn` | `section-${string} shipping username` | `section-${string} shipping work email webauthn` | `section-${string} shipping work email` | `section-${string} shipping work tel webauthn` | `section-${string} shipping work tel-area-code webauthn` | `section-${string} shipping work tel-area-code` | `section-${string} shipping work tel-country-code webauthn` | `section-${string} shipping work tel-country-code` | `section-${string} shipping work tel-extension webauthn` | `section-${string} shipping work tel-extension` | `section-${string} shipping work tel-local webauthn` | `section-${string} shipping work tel-local-prefix webauthn` | `section-${string} shipping work tel-local-prefix` | `section-${string} shipping work tel-local-suffix webauthn` | `section-${string} shipping work tel-local-suffix` | `section-${string} shipping work tel-local` | `section-${string} shipping work tel-national webauthn` | `section-${string} shipping work tel-national` | `section-${string} shipping work tel` | `section-${string} street-address webauthn` | `section-${string} street-address` | `section-${string} tel webauthn` | `section-${string} tel-area-code webauthn` | `section-${string} tel-area-code` | `section-${string} tel-country-code webauthn` | `section-${string} tel-country-code` | `section-${string} tel-extension webauthn` | `section-${string} tel-extension` | `section-${string} tel-local webauthn` | `section-${string} tel-local-prefix webauthn` | `section-${string} tel-local-prefix` | `section-${string} tel-local-suffix webauthn` | `section-${string} tel-local-suffix` | `section-${string} tel-local` | `section-${string} tel-national webauthn` | `section-${string} tel-national` | `section-${string} tel` | `section-${string} transaction-amount webauthn` | `section-${string} transaction-amount` | `section-${string} transaction-currency webauthn` | `section-${string} transaction-currency` | `section-${string} username webauthn` | `section-${string} username` | `section-${string} work email webauthn` | `section-${string} work email` | `section-${string} work tel webauthn` | `section-${string} work tel-area-code webauthn` | `section-${string} work tel-area-code` | `section-${string} work tel-country-code webauthn` | `section-${string} work tel-country-code` | `section-${string} work tel-extension webauthn` | `section-${string} work tel-extension` | `section-${string} work tel-local webauthn` | `section-${string} work tel-local-prefix webauthn` | `section-${string} work tel-local-prefix` | `section-${string} work tel-local-suffix webauthn` | `section-${string} work tel-local-suffix` | `section-${string} work tel-local` | `section-${string} work tel-national webauthn` | `section-${string} work tel-national` | `section-${string} work tel` | null | undefined
props InputProps.autocorrect?: "" | "off" | "on" | null | undefined
props InputProps.commitOn?: "change" | "input" | undefined
props InputProps.containerProps?: HTMLAttributes<HTMLDivElement> | undefined
props InputProps.disabled?: boolean | undefined
props InputProps.error?: string | undefined
props InputProps.errorReason?: string | undefined
props InputProps.errorTestId?: string | undefined
props InputProps.form?: string | undefined
props InputProps.id?: string | undefined
props InputProps.imageAction?: Snippet<[]> | undefined
props InputProps.imageFit?: "contain" | "cover" | undefined
props InputProps.imageInfo?: string | undefined
props InputProps.imageTools?: "crop" | "crop-background" | undefined
props InputProps.info?: string | undefined
props InputProps.label: string
props InputProps.locked?: boolean | undefined
props InputProps.max?: number | undefined
props InputProps.maxFilesize?: number | undefined
props InputProps.maxItems?: number | undefined
props InputProps.maxlength?: null | number | undefined
props InputProps.min?: number | undefined
props InputProps.minItems?: number | undefined
props InputProps.multilingualInfo?: string | undefined
props InputProps.name?: null | string | undefined
props InputProps.onChange?: ((value: unknown) => void) | undefined
props InputProps.onImageEdited?: ((edits: ImageEdits) => void) | undefined
props InputProps.onShadedBg?: boolean | undefined
props InputProps.optionAction?: Snippet<[option: AnyChoice]> | undefined
props InputProps.options?: AnyChoice[] | undefined
props InputProps.ordered?: boolean | undefined
props InputProps.readonly?: boolean | null | undefined
props InputProps.required?: boolean | undefined
props InputProps.requiredLocale?: string | undefined
props InputProps.type: "boolean" | "color" | "date" | "email" | "image" | "multiple-text" | "multiple-text-multilingual" | "number" | "password" | "ranking" | "select" | "select-multiple" | "text" | "text-multilingual" | "textarea" | "textarea-multilingual" | "url"
props InputProps.value?: Image | LocalizedString | LocalizedString[] | boolean | null | number | string | string[] | string[] | string[] | undefined
props LoadingProps inherits: AriaAttributes, DOMAttributes, HTMLAttributes
props LoadingProps.inline?: boolean | undefined
props LoadingProps.label?: string | undefined
props LoadingProps.showLabel?: boolean | undefined
props LoadingProps.size?: "lg" | "md" | "sm" | "xs" | undefined
props PaginationProps inherits: AriaAttributes, DOMAttributes, HTMLAttributes
props PaginationProps.href: (page: number) => string
props PaginationProps.navTestId?: string | undefined
props PaginationProps.nextTestId?: string | undefined
props PaginationProps.page: number
props PaginationProps.pageCount: number
props PaginationProps.previousTestId?: string | undefined
props ProjectSelectionProps.currentProjectId: string
props ProjectSelectionProps.hrefFor: (projectId: string) => string
props ProjectSelectionProps.projects: readonly ProjectChoice[]
props SelectProps inherits: AriaAttributes, DOMAttributes, HTMLAttributes
props SelectProps.autoSelectSingle?: boolean | undefined
props SelectProps.autocomplete?: "off" | "on" | undefined
props SelectProps.disabled?: boolean | undefined
props SelectProps.label?: string | undefined
props SelectProps.name?: string | undefined
props SelectProps.onChange?: ((selected: string | undefined) => void) | undefined
props SelectProps.onShadedBg?: boolean | undefined
props SelectProps.options: string[] | { id: string; label: string; }[]
props SelectProps.placeholder?: string | undefined
props SelectProps.selected?: string | undefined
props StatusBannerProps inherits: AriaAttributes, DOMAttributes, HTMLAttributes
props StatusBannerProps.children?: Snippet<[]> | undefined
props StatusBannerProps.dismissKey?: unknown
props StatusBannerProps.dismissible?: boolean | undefined
props StatusBannerProps.focusAfterDismiss?: (() => HTMLElement | null | undefined) | undefined
props StatusBannerProps.message?: string | undefined
props StatusBannerProps.messageId?: string | undefined
props StatusBannerProps.mode?: "alert" | "live" | "static" | undefined
props StatusBannerProps.onDismiss?: (() => void) | undefined
props StatusBannerProps.tone?: "error" | "info" | "success" | "warning" | undefined
props SubdomainFieldProps.checkAction: string
props SubdomainFieldProps.checkFields?: Record<string, string> | undefined
props SubdomainFieldProps.data-testid?: string | undefined
props SubdomainFieldProps.error?: string | undefined
props SubdomainFieldProps.label?: string | undefined
props SubdomainFieldProps.refusedValue?: string | undefined
props SubdomainFieldProps.suggestFrom?: string | undefined
props SubdomainFieldProps.value?: string | undefined
props SubdomainFieldProps.zone: null | string
type AccountLimits.allowedFeatures: null | readonly string[]
type AccountLimits.maxArchivedProjects: null | number
type AccountLimits.maxDailyMails: null | number
type AccountLimits.maxProjects: null | number
type AccountLimits.maxStorageBytes: null | number
type AccountsQuery.accountId?: string | undefined
type AccountsQuery.page: number
type AccountsQuery.q?: string | undefined
type AdminNavEntry.icon: "add" | "alliance" | "bookmark" | "bookmarked" | "bookmarks" | "calendar" | "candidate" | "candidates" | "check" | "checkAll" | "checkCircle" | "close" | "collapse" | "compare" | "constituency" | "copy" | "create" | "crop" | "download" | "dragHandle" | "editAnswers" | "election" | "expand" | "feedback" | "filter" | "fullscreen" | "fullscreenExit" | "help" | "hide" | "home" | "important" | "info" | "language" | "list" | "locked" | "login" | "logout" | "mail" | "menu" | "missingIcon" | "more" | "move" | "moveDown" | "moveUp" | "next" | "opinion" | "organization" | "pause" | "photo" | "pin" | "pinned" | "play" | "previewProfile" | "previous" | "privacy" | "profile" | "removeFromList" | "replay" | "required" | "research" | "results" | "save" | "saveOff" | "search" | "settings" | "share" | "show" | "skip" | "skipNext" | "skipPrevious" | "sort" | "soundOff" | "soundOn" | "subtitlesOff" | "subtitlesOn" | "sync" | "text" | "tip" | "trash" | "turnLeft" | "uncheckAll" | "upload" | "videoOff" | "videoOn" | "warning"
type AdminNavEntry.label: `ext.${string}`
type AdminNavEntry.page: string
type AdminNavEntry.severalProjects?: true | undefined
type CreateProjectOptions.accountId: string
type CreateProjectOptions.defaultLocale: string
type CreateProjectOptions.locales?: string[] | undefined
type CreateProjectOptions.name: string
type CreateProjectOptions.subdomain?: string | undefined
type EntityImportResult.codes: { type: ServedEntityType; external_id: string; code: string; }[]
type EntityImportResult.created: number
type EntityImportResult.invited: number
type EntityImportResult.nominations: number
type EntityImportResult.updated: number
type PendingTasksAcrossQuery.kind?: "name-change" | "provisional" | "requested-alliance" | "requested-party" | "unconfirmed" | undefined
type PendingTasksAcrossQuery.page: number
type PendingTasksAcrossQuery.projectIds?: string[] | undefined
type PendingTasksAcrossQuery.q?: string | undefined
type ProjectChoice.current: boolean
type ProjectChoice.id: string
type ProjectChoice.name: string
type ProjectChoice.status: "active" | "archived" | "suspended"
type ProjectCopyOptions.parts: readonly ("organizations" | "questions" | "settings" | "structure" | "texts")[]
type ProjectCopyOptions.source: ProjectCopySource
type ProjectCopyOptions.target: AdminWriter
type ProjectExportOptions.addresses?: boolean | undefined
type ProjectExportOptions.answers?: boolean | undefined
type ProjectExportOptions.locales: readonly string[]
type ProjectImportOptions.confirmed?: boolean | undefined
type ProjectImportOptions.locales: readonly string[]
type ProjectImportOptions.removeLinks?: boolean | undefined
type ProjectPeopleQuery.page: number
type ProjectPeopleQuery.scope?: "entity" | "project" | undefined
type ProjectsOverviewQuery.accountId?: string | undefined
type ProjectsOverviewQuery.page: number
type ProjectsOverviewQuery.projectId?: string | undefined
type ProjectsOverviewQuery.q?: string | undefined
type ProjectsOverviewQuery.status?: "active" | "archived" | "suspended" | undefined
type SetUpAccountOptions.accountAdminEmail?: string | undefined
type SetUpAccountOptions.accountName: string
type SetUpAccountOptions.adminEmail?: string | undefined
type SetUpAccountOptions.defaultLocale: string
type SetUpAccountOptions.key: string
type SetUpAccountOptions.limits?: AccountLimits | undefined
type SetUpAccountOptions.locales?: string[] | undefined
type SetUpAccountOptions.projectName: string
type SetUpAccountOptions.subdomain?: string | undefined
type SupportTicketsAcrossQuery.category?: "accessibility" | "nominations" | "other" | "profile" | "registration" | "results" | "sign-in" | "technical-error" | undefined
type SupportTicketsAcrossQuery.page: number
type SupportTicketsAcrossQuery.projectIds?: string[] | undefined
type SupportTicketsAcrossQuery.q?: string | undefined
type SupportTicketsAcrossQuery.status?: "all" | "open" | "resolved" | "spam" | undefined
```

<!-- downstream-contract:end -->
