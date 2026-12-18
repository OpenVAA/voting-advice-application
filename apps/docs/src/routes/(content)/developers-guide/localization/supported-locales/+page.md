# Supported locales

Two lists decide which locales the app has, and they are easy to confuse; a third value, the project's default locale, decides which of them the running app falls back to:

- **The compiled locales** are `locales` in [`apps/frontend/project.inlang/settings.json`](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/project.inlang/settings.json). Paraglide compiles a message catalogue for each of them, so each needs a complete directory in `apps/frontend/messages/`. The same file sets `baseLocale`, which is `en`: the locale served without a prefix, at `/`, and the catalogue the other locales are checked against.
- **The offered locales** are `supportedLocales` in [`StaticSettings`](https://github.com/OpenVAA/voting-advice-application/blob/main/packages/app-shared/src/settings/staticSettings.ts). They are the locales a deployment offers its users, and they are meant to be edited per instance. Each entry has a `code`, and one may be marked `isDefault`; without one, the first entry is the default. When the default of `supportedLocales`, whether set in `staticSettings.ts` or in `instance/staticSettings.json`, is not `en`, the build compiles the messages with that default as the base locale, so `/` serves it and `en` gets the `/en/` prefix. The catalogues are still checked against `en`. Every `code` must be a compiled locale, or the app stops with an error when `#lib/i18n/index.ts` is loaded.
- **The project's default locale** is `projects.default_locale` in the database. The running app uses it for text that has no entry in the visitor's locale, as the data adapters' fallback for localized columns, and as the locale a party's or candidate's name is required in. The static default (`isDefault`, else the first offered locale) decides only which locale is served at `/`, which is a build setting, and is the fallback until the server has read the column or while the column holds a locale the deployment does not offer. The two must name the same locale. A production server whose project names another locale refuses to start, with an error naming both and the remedy; a change of the column to another locale while the server runs is not applied, and is logged as the same error. To change the default locale, change the default of `supportedLocales` in `instance/staticSettings.json`, rebuild, and set `projects.default_locale` to match.

The `locales` member of the contexts and the language menu list the offered locales only. A compiled locale that is not offered still needs a complete catalogue.

The display name of each locale, such as "suomi" for `fi`, comes from the `lang` messages in `messages/<locale>/lang.json`, not from the `name` in `supportedLocales`.

## Adding a locale

1. Add the locale code to `locales` in `apps/frontend/project.inlang/settings.json`.
2. Create `apps/frontend/messages/<locale>/` with every file that `plugin.inlang.messageFormat.pathPattern` in the same settings file lists, each with the same keys as the base locale.
3. Add the locale's display name to `lang.json` in every locale directory.
4. Add the locale to `supportedLocales` in `StaticSettings` if the deployment should offer it. A deployment can set `supportedLocales` in `instance/staticSettings.json` instead, without editing `staticSettings.ts`; the array there replaces the shipped one whole. The build fails when an offered locale has no compiled catalogue.
5. Run `yarn workspace @openvaa/frontend test:unit`. The translation tests check the set of locale directories and the files and keys in each, so update the expected list of locales in `src/lib/i18n/tests/translations.test.ts` as well.

A deployment changes the wording of single messages for its own instance with `instance/messages/<locale>.json`, without editing the catalogues; see [Static settings](/developers-guide/configuration/static-settings#instance-overlay).

The rules translators follow are in the [`messages` README](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/messages/README.md). See also [Translations and overrides](/developers-guide/localization/translations-and-overrides).
