# Supported locales

Three lists decide which locales the app has, and they are easy to confuse:

- **The compiled locales** are `locales` in [`apps/frontend/project.inlang/settings.json`](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/project.inlang/settings.json). Paraglide compiles a message catalogue for each of them, so each needs a complete directory in `apps/frontend/messages/`. The same file sets `baseLocale`, which is `en`: the catalogue the other locales are checked against.
- **The supported locales** are `supportedLocales` in [`StaticSettings`](https://github.com/OpenVAA/voting-advice-application/blob/main/packages/app-shared/src/settings/staticSettings.ts), meant to be edited per instance. They are the pool every project's locales are drawn from. Each entry has a `code`, and one may be marked `isDefault`; without one, the first entry is the static default. When the static default, whether set in `staticSettings.ts` or in `instance/staticSettings.json`, is not `en`, the build compiles the messages with it as Paraglide's base locale. The base locale is the messages' fallback and the locale outside a request; it does not decide which locale a project serves at `/`. The catalogues are still checked against `en`. Every `code` must be a compiled locale, or the app stops with an error when `#lib/i18n/index.ts` is loaded.
- **A project's offered locales** are `projects.locales` in the database, a subset of the supported locales. `NULL`, the value a project gets unless one is set, offers every supported locale. A stored list must hold the project's default.

A compiled locale that is not supported still needs a complete catalogue, but no project offers it: a request for its prefix is redirected to the unprefixed address, as for any locale the project does not offer (see [Locale resolution](/developers-guide/localization/locale-resolution)).

## A project's default and offered locales

**The project's default locale** is `projects.default_locale`, one of its offered locales. It is the locale served without a prefix, at `/`. It is also the fallback for text that has no entry in the visitor's locale, the data adapters' fallback for localized columns, and the locale a party's or candidate's name is required in. Every other offered locale is served under its own prefix, such as `/sv/`. Both are read at run time, so a project's default can be any locale it offers, and changing it needs no rebuild.

The app narrows what is stored to what it can serve, with `effectiveProjectLocales` in `#lib/i18n/projectLocales.ts`:

- A stored entry that is not a supported locale is dropped, and the server logs an error once for it. The database refuses a code outside its own copy of the supported locales, `private.deployment_settings.supported_locales`, which the bootstrap stores from `BOOTSTRAP_SUPPORTED_LOCALES`. While no copy is stored, it checks only that a code has the shape of a locale code.
- The offered locales are in the order of `supportedLocales`, whatever the stored order.
- When the stored default is not offered, the default is the static default if the project offers it, otherwise the first offered locale. The same static default and the whole pool are served while the server has not yet read the project.

The `locales` member of the contexts, the language menu, the multilingual inputs, the Admin App's question, category and entity forms and the question readiness checks use the project's offered locales only. The admin question and category forms and the readiness reasons list the project's default first. Account mails are sent in a locale the project offers: a requested or stored locale outside the subset is replaced by the project's default.

In code, `getProjectLocales()` and `isProjectLocale()` from `#lib/i18n/index.ts` read the current project's offered locales, and `getDefaultLocale()` its default. On a server they read the request's i18n scope, and in the browser the tab's, which the root layout fills from the root data. Read them through the functions every time.

### Changing a project's locales

The one writer of `projects.locales` after a project is created is the SQL function `set_project_locales(project, locales, default)`, which sets both columns together. It is callable by a signed-in user who holds `project.edit_project_settings` on the project: the project's admins, its account's admins and a global admin. Each change of either column leaves a `project.locales` row in the audit log. `default_locale` alone can also be updated through the table by the same holders, and is audited the same way. Anyone, a visitor included, can read a project's two values through `project_locale_settings(project)`.

In the frontend, `setProjectLocales(projectId, locales, defaultLocale)` of the Supabase admin writer calls it (see [Data API and adapters](/developers-guide/frontend/data-api-and-adapters)). It answers `invalid` without a request for a locale outside `supportedLocales`, an empty list, a repeat, or a default outside the list. A `null` list offers every supported locale.

Each server process keeps the values in a memo, `#lib/server/i18n/projectLocales.ts`, and reads them again in the background, at most every 10 seconds per project. A server that changes them through `setProjectLocalesAndRefresh` in `#lib/server/i18n/setProjectLocales.ts` drops its own entry, so it serves the change from its next request of that project. Another process picks the change up on the project's first request at least 10 seconds after its last read, and serves it from the requests after that read has finished ([Locale resolution](/developers-guide/localization/locale-resolution#one-address-per-locale)). In the Admin App, the [Settings](/developers-guide/admin-app#settings) page's Languages form changes both values, through `admin_save_project_settings`, which calls `set_project_locales`.

The bootstrap writes both columns of the project it creates, from `BOOTSTRAP_DEFAULT_LOCALE` and `BOOTSTRAP_PROJECT_LOCALES` (see [Bootstrap](/developers-guide/configuration/environmental-variables#bootstrap)).

### Withdrawing a locale

Removing a locale from a project hides its stored translations without deleting them, and adding it back shows them again. See [Multi-locale data](/developers-guide/localization/storing-multi-locale-data#a-locale-the-project-does-not-offer).

The display name of each locale, such as "suomi" for `fi`, comes from the `lang` messages in `messages/<locale>/lang.json`, not from the `name` in `supportedLocales`.

## Adding a locale

1. Add the locale code to `locales` in `apps/frontend/project.inlang/settings.json`.
2. Create `apps/frontend/messages/<locale>/` with every file that `plugin.inlang.messageFormat.pathPattern` in the same settings file lists, each with the same keys as the base locale.
3. Add the locale's display name to `lang.json` in every locale directory.
4. Add the locale to `supportedLocales` in `StaticSettings` if the deployment's projects may offer it. A deployment can set `supportedLocales` in `instance/staticSettings.json` instead, without editing `staticSettings.ts`; the array there replaces the shipped one whole. The build fails when a supported locale has no compiled catalogue. A project that stores a subset offers the new locale only once it is added to that subset.
5. When the database holds a copy of the supported locales, store the new list there too: run the bootstrap's deployment step with `BOOTSTRAP_SUPPORTED_LOCALES` (see [Bootstrap](/developers-guide/configuration/environmental-variables#bootstrap)). Otherwise the database refuses the new locale.
6. Run `yarn workspace @openvaa/frontend test:unit`. The translation tests check the set of locale directories and the files and keys in each, so update the expected list of locales in `src/lib/i18n/tests/translations.test.ts` as well.

A deployment changes the wording of single messages for its own instance with `instance/messages/<locale>.json`, without editing the catalogues; see [Static settings](/developers-guide/configuration/static-settings#instance-overlay).

The same files hold a downstream's own texts under the reserved prefix `ext.`. A top-level key beginning `ext.` starts a new namespace, `ext.<namespace>`, rather than overriding a message: it must not shadow an upstream namespace, it must be in the static default locale's file, and every other locale's file that holds it must have the same keys with the same placeholders. A compiled locale without the namespace gets the default locale's texts. Upstream's own catalogue uses no namespace beginning `ext.`. See [Downstream contract](/developers-guide/configuration/downstream-contract#messages).

The rules translators follow are in the [`messages` README](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/messages/README.md). See also [Translations and overrides](/developers-guide/localization/translations-and-overrides).
