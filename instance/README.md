# Instance overlay

This directory holds a deployment's customisation of OpenVAA. A deployment that keeps its own
repository on top of this one customises its instance by **adding files here only**: it never edits
an upstream file, so merging a new upstream release never conflicts with its changes.

Upstream ships this README alone, and with nothing else here the build is the plain OpenVAA build.
The README is also what keeps the directory present, so the production image's `COPY instance instance`
never fails.

## Layout

```text
instance/
├── staticSettings.json      # merged over packages/app-shared/src/settings/staticSettings.ts
├── static/                  # laid over apps/frontend/static/
│   ├── favicon.png
│   ├── fonts/my-font.css
│   └── ext/                 # a downstream's new assets, served at /ext/
├── messages/
│   ├── en.json              # laid over apps/frontend/messages/en/*.json; ext. keys are new namespaces
│   └── fi.json
├── admin/                   # Admin App extensions (see below)
│   ├── pages/<page>/Page.svelte
│   ├── lib/
│   ├── nav.json
│   └── ProjectSelection.svelte
├── api/                     # API endpoints (see below)
│   ├── <endpoint>/server.ts
│   └── lib/
└── e2e/                     # a downstream's own Playwright specs, *.spec.ts
```

Every part is optional. Add only the files and keys you change.

### `staticSettings.json`

```json
{
  "admin": { "email": "admin@example.org" },
  "colors": {
    "light": { "primary": "#123456", "overrides": { "primary-content": "#ffffff" } }
  },
  "font": { "name": "My Font", "url": "/fonts/my-font.css" },
  "supportedLocales": [
    { "code": "fi", "name": "Suomi", "isDefault": true },
    { "code": "sv", "name": "Svenska" }
  ]
}
```

The file is deep-merged over the shipped `staticSettings.ts`: objects are merged key by key, arrays
(such as `supportedLocales`) replace the shipped array whole. A scheme's colours are brand inputs
(`primary`, `secondary`, `accent`, `neutral`, `base-100`, `warning` and an optional `tint`), from
which `deriveTheme` derives the full palette written into the frontend's DaisyUI light and dark
themes at build time; `success`, `info` and `error` follow `primary`, `accent` and `warning`. A
derived colour, such as `base-300` or a `*-content` text colour, can only be pinned under
`overrides`. An unset `*-content` colour is black or white, whichever contrasts more, except
`base-content`, which is `neutral`. The palette must pass the WCAG AA contrast pairs, or the build
fails naming the pair. `font.url` is the stylesheet the root layout links for a project that stores
no font of its own.

`supportedLocales` is the pool each project's locales are drawn from. Its default, the one marked
`isDefault` or else the first, is the static default: the messages' fallback, and the locale a
project is served in while the server has not read the project or when the project's stored default
is not in the pool. It is not the locale every project serves without a prefix. Each project serves
its own default locale, `projects.default_locale`, at `/` and every other locale it offers under its
prefix, such as `/sv/`; a request for the default's own prefix, or for a locale the project does not
offer, lands on the unprefixed address through a 307 redirect. A project's default and offered
locales are read at run time and changed without a rebuild; the bootstrap writes them from
`BOOTSTRAP_DEFAULT_LOCALE` and `BOOTSTRAP_PROJECT_LOCALES`. See the developer guide's Supported
locales page.

#### Which keys a project can override

The static settings hold five keys. Three are defaults a project replaces with its own value; the
others apply to every project the deployment serves.

| Key                | Scope                | Meaning                                                                                                                                                                                                   |
| ------------------ | -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `admin.email`      | default              | the contact a project uses when it sets none of its own                                                                                                                                                   |
| `appVersion`       | deployment-wide      | the build's version and the saved-data version every voter's stored answers are checked against                                                                                                           |
| `colors`           | default (compiled)   | the theme of a project that stores none of its own, and of the pages of no project                                                                                                                        |
| `font`             | default              | the font of a project that stores none of its own, and of the pages of no project                                                                                                                         |
| `supportedLocales` | deployment-wide pool | the locales any project may offer; a project's subset is drawn from it, and an entry outside it is refused by the writers (`createProject`, `setProjectLocales`) before the request and dropped when read |

A project's colours, font, favicon and logo are its app customization, edited on the Admin App's
Branding page and read on every request, so a change needs no rebuild. The project's theme and font
are written into the page head over the compiled ones; a stored theme that misses a contrast pair is
ignored and the default colours apply. The pages of no project are those of the central admin host
before a project is chosen, such as its login page. A project without a publisher logo shows the
OpenVAA logo.

### `static/`

A file at `instance/static/<path>` replaces `apps/frontend/static/<path>` and is served at
`/<path>`; a new path is added. Every base file you do not replace is kept. The example above
replaces the favicon and adds a font stylesheet, which `staticSettings.json` then points at.
Put new files of the deployment's own under `static/ext/`, served at `/ext/…`: upstream never ships
a file there.

### `messages/<locale>.json`

One file per locale, holding only the keys it changes, nested as in the frontend catalogues:

```json
{ "common": { "closeDialog": "Sulje" } }
```

See [`apps/frontend/messages/README.md`](../apps/frontend/messages/README.md) for the catalogues
themselves.

A top-level key beginning `ext.` is not an override but a namespace of the deployment's own, such
as `{ "ext.acme": { "title": "Overview" } }`. Its messages are classified by flattened key, so the
nested and the dotted spellings are the same message. Every namespace must be in the default
locale's file, and every other file that holds it must have the same keys and placeholders; a locale
without it gets the default locale's texts. The downstream contract has the full rule.

## Admin App extensions

A deployment adds its own Admin App pages under `admin/`, without editing an upstream file:

- `admin/pages/<page>/Page.svelte`, with an optional `page.server.ts` (a `load` and named actions)
  and further modules of the page's own, is served at `/admin/[<project>/]ext/<page>`;
- `admin/lib/` holds modules the pages share;
- `admin/nav.json` lists up to 12 navigation entries, each `{ "page", "label", "icon" }`, with an
  `ext.` message key as its label, and an optional `"severalProjects": true` for an entry drawn only
  when the project selection offers more than one project;
- `admin/ProjectSelection.svelte`, when present, is drawn at the top of the Admin menu.

The pages import upstream code from `$extension` and `$extension-server` only, which
`yarn assert:downstream-contract` checks in a deployment's own repository. Their unit tests build a
configuration from `apps/frontend/vitest.downstream.ts`. New static assets
go under `static/ext/`, and a project's own settings under the `ext` member of its stored
settings. The rules of each surface, the public modules and the names upstream keeps free are in the
developer guide's [Downstream contract](<https://github.com/OpenVAA/voting-advice-application/blob/main/apps/docs/src/routes/(content)/developers-guide/configuration/downstream-contract/+page.md>)
page; `yarn lint:check` holds that page to the code. Restart `yarn dev` after adding or removing a
page, a `lib/` module or `ProjectSelection.svelte`, or editing `nav.json`.

## API endpoints

`api/<endpoint>/server.ts` exports one function per HTTP method and is served at
`/api/ext/<endpoint>`; `api/lib/` holds modules the endpoints share. Every module under `api/` is
server-only, and an endpoint checks its own caller, for example with `readBearerCaller` of
`$extension-server`. Restart `yarn dev` after adding or removing one. The rules are on the
Downstream contract page.

## Precedence

| What             | Wins first                                            | Then                              | Then                   |
| ---------------- | ----------------------------------------------------- | --------------------------------- | ---------------------- |
| A message's text | the backend's `appCustomization.translationOverrides` | `instance/messages/<locale>.json` | the frontend catalogue |
| The logo         | the publisher logo of the project's app customization | the OpenVAA logo                  |                        |
| Colours and font | the theme and font of the project's app customization | `instance/staticSettings.json`    | `staticSettings.ts`    |
| The favicon      | the favicon of the project's app customization        | `instance/static/favicon.png`     | the shipped favicon    |
| Another setting  | `instance/staticSettings.json`                        | `staticSettings.ts`               |                        |
| A static file    | `instance/static/<path>`                              | `apps/frontend/static/<path>`     |                        |

The mails of the `account-access` Edge Function do not read `instance/messages`: an Edge Function is deployed on its own and sees only the database. They take the app name in their subjects, and any rewording, from the backend's stored `translationOverrides` alone, so a deployment that renames its app sets `translationOverrides['dynamic.appName']` there, and the `accountAccess.*` keys to reword a mail.

## Validation

The build checks the overlay and fails, naming the file and the offending key, when:

- `staticSettings.json` holds a key the settings do not have, at any level, or is not a JSON object;
- a colour is not a six-digit hex colour such as `#2546a8`;
- a palette, given and derived colours together, misses a WCAG 2.1 AA contrast pair; the message names
  the scheme, the pair and the ratio;
- `font.name` is not a plain family name of letters, digits, spaces, `_` and `-`;
- `staticSettings.json` sets `dataAdapter` or `publisherLogo`, which are not static settings: the build fails and the message names the replacement, `SUPABASE_PAGE_SIZE` in `apps/frontend/src/lib/api/adapters/supabase/pageSize.ts` for `dataAdapter` and the publisher logo of the project's app customization for `publisherLogo`;
- `font.url` is neither a same-origin path starting with a single `/` (without `..`) nor an `https:`
  URL, or holds whitespace, quotes, angle brackets, parentheses or backslashes;
- `supportedLocales` is empty or marks more than one locale `isDefault`;
- a locale in `supportedLocales`, the default included, has no compiled message catalogue;
- a message file is for a locale the frontend does not compile, overrides a key the frontend catalogue
  does not have (an `ext.` key excepted), or changes a message's `{placeholder}` set or HTML tag set;
- an `ext.` namespace is missing from the default locale's file, or its keys or their placeholders
  differ between the files that hold it;
- `admin/` breaks a rule of its layout: an unknown entry, a page without `Page.svelte`, an invalid
  `nav.json` entry or a symbolic link;
- `api/` breaks a rule of its layout: a file outside an endpoint, an endpoint without `server.ts`, a
  file other than `.ts` or `.json`, an export that is no HTTP method, or a symbolic link;
- `instance/static/`, anything under it, `instance/messages/` or a message file is a symbolic link.

The full rules of `admin/`, `api/` and the `ext.` namespaces are on the developer guide's
[Downstream contract](<https://github.com/OpenVAA/voting-advice-application/blob/main/apps/docs/src/routes/(content)/developers-guide/configuration/downstream-contract/+page.md>)
page.

An `https:` URL on another host passes, but it makes every voter's browser send its IP address and
user agent to that host on every page load, before any consent is asked. Prefer a file under
`instance/static/`, served from the deployment's own origin.

## What cannot be overlaid

- **The page size.** The number of rows the Supabase data provider requests per page is
  `SUPABASE_PAGE_SIZE` in `apps/frontend/src/lib/api/adapters/supabase/pageSize.ts`, held equal to
  PostgREST `max_rows` by a unit test and by the hosted-settings parity guard.
- **Dynamic settings.** These are the database's `app_settings`, edited in the Admin App, not files.
- **The texts of the mails the Edge Functions send.** They live in
  `apps/supabase/supabase/functions/_shared/mailTemplates.ts`, the support request notice's in
  `apps/supabase/supabase/functions/support-notify/ticketNotice.ts`, and are deployed with the
  functions, not with the frontend. The recovery mail names the login pages'
  `common.account.forgotPassword` label as the frontend catalogue spells it, so overriding that key, in
  `instance/messages/<locale>.json` or in the backend's `translationOverrides`, makes the mail name a
  control the pages no longer show.

## Working with the overlay

- **Development.** Restart `yarn dev` after changing `staticSettings.json` or anything under
  `static/` or `messages/`: the merged static directory and the generated message project are built
  when the Vite configuration loads. For `admin/`, see [Admin App extensions](#admin-app-extensions).
  Restart it as well after editing a frontend catalogue file (`apps/frontend/messages/<locale>/<file>.json`)
  that holds a key `instance/messages` overrides: the generated project compiles a merged copy of
  that file, written to `apps/frontend/.instance/messages/` when the configuration loads, not the
  file itself.
- **Building.** `yarn build` rebuilds `@openvaa/app-shared` and the frontend when an overlay file
  changes; Turborepo hashes `instance/staticSettings.json`, `instance/static/**`,
  `instance/messages/**`, `instance/admin/**` and `instance/api/**`. A cache hit writes its outputs over
  `apps/frontend/build/` without removing files that are no longer outputs, so after deleting an
  overlay file remove `apps/frontend/build/` before you inspect it.
- **The image.** The production image copies `instance/`. A deployment pipeline that builds from
  `git archive` of a commit sends only tracked files, so commit every overlay file.
- **Generated files.** The build writes the merged static directory and the generated message
  project into `apps/frontend/.instance/`, which is gitignored. Each set of static inputs gets its
  own `static-<fingerprint>` directory; directories for other inputs are removed once they are more
  than a day old. A running `yarn dev` refreshes the modification time of the directory it serves
  every hour, so it is never removed from under the server.

## Running the upstream suites

The upstream unit and E2E suites assert the shipped settings, assets and texts. Run them with the
overlay files removed, leaving this README, then restore the overlay for the deployment's own
checks.

To build or run against another overlay directory beside them, such as a test fixture, set
`OPENVAA_INSTANCE_DIR` to it (inside the repository, absolute or relative to its root) instead of
moving files: `OPENVAA_INSTANCE_DIR=tests/downstream-fixture/instance yarn workspace @openvaa/frontend build`.
Such a directory may not hold a `staticSettings.json`: the settings are read from
`instance/staticSettings.json` only, so one there is refused rather than ignored.
