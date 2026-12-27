# Translations and overrides

Every message the app shows comes through `t()` in [`#lib/i18n/index.ts`](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/i18n/index.ts). It looks a key up in two places, in this order:

1. **Runtime overrides** for the current locale, loaded from the deployment's app customization.
2. **The compiled message** from the Paraglide catalogue.

If neither has the key, `t()` returns the key itself, so a missing message shows up as a raw key such as `questions.intro.start`.

## Message files

The catalogue is in `apps/frontend/messages/<locale>/`, one JSON file per namespace. Each file holds a single top-level key equal to its file name without `.json`, so `questions.json` starts with a `questions` key and its messages have keys like `questions.intro.start`. Every file must also be listed in `plugin.inlang.messageFormat.pathPattern` in `apps/frontend/project.inlang/settings.json`, or Paraglide does not compile it.

The files are organised as follows:

- One file for each Voter App page or [dynamic component](/developers-guide/frontend/components), named `<pageOrComponentName>.json`.
- One file for each Contestant App page, named `contestantApp.<pageName>.json`. The Admin App's files are prefixed `adminApp.` in the same way.
- `components.json` for the base components, with a subkey per component.
- `common.json` for terms used across the app.
- `dynamic.json` for the defaults of the texts a deployment usually overrides, such as the app name.
- `lang.json` for the display names of the locales.

Whenever you add or change a message, do it in every locale.

### Message format

Messages use the [inlang message format](https://inlang.com/m/reootnfj/plugin-inlang-messageFormat): plain strings, variables such as `{numQuestions}`, and, for plurals and other variants, an object with `declarations`, `selectors` and `match` instead of ICU inline syntax. A variable is an input the calling code passes, so its name is the same in every locale. The [`messages` README](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/messages/README.md) has the full rules for translators.

## Using messages

Read `t` from a context and call it with a key and, optionally, the values to interpolate:

```ts
const { t } = getAppContext();
t('results.candidate.numShown', { numShown: 5 });
```

`t` accepts only members of the generated `TranslationKey` union, so a misspelt key is a type error. For a key built at run time, such as `` `lang.${loc}` ``, wrap it in `assertTranslationKey` from `#lib/i18n/utils/assertTranslationKey.ts`. It only widens the type; a wrong key still renders as the raw key.

The locale does not change while a page is shown, because switching it reloads the page (see [Locale resolution](/developers-guide/localization/locale-resolution)). A value computed with `t()` when a component is initialised therefore stays correct. Data read through the Data API is already in the current locale.

## Keeping the catalogues consistent

- **The `TranslationKey` type** in `src/lib/types/generated/translationKey.ts` is generated from the base-locale messages. Run `yarn workspace @openvaa/frontend generate:translation-key-type` after you add, rename or remove a key.
- **The translation tests** in `src/lib/i18n/tests/translations.test.ts` run with `yarn workspace @openvaa/frontend test:unit`. They fail when the committed `TranslationKey` type is stale, when a locale lacks a file or a key that the base locale has, when a file is not wrapped in its namespace key, when `lang.json` lacks a display name, or when a plural uses ICU inline syntax.
- **The compiled-message test** in `src/lib/i18n/tests/compiledMessages.test.ts` calls every compiled message in every locale, a number that chooses a variant taking values that reach every plural category, 0 and 1 included, and fails when one returns its own key, which is what a message whose variants match nothing answers with. It reads the compiled output, so it needs the frontend build or `yarn workspace @openvaa/frontend paraglide:compile` first.
- **`yarn assert:i18n-catalog-namespaces`**, part of `yarn lint:check`, fails when the `contestantApp`, `adminApp` or voter and shared namespaces of the base-locale catalogue lose most of their keys.

The [`editTranslations`](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/tools/editTranslations/editTranslations.ts) tool can export, import and replace translation keys in bulk.

## Upgrading the inlang plugins

The Paraglide compiler loads two inlang plugins, `@inlang/plugin-message-format` and `@inlang/plugin-m-function-matcher`, from the `modules` of `apps/frontend/project.inlang/settings.json`. They are not dependencies: each is the verbatim `dist/index.js` of its npm package, committed in [`apps/frontend/i18n-plugins/`](https://github.com/OpenVAA/voting-advice-application/tree/main/apps/frontend/i18n-plugins) beside the package's MIT licence. `PROVENANCE.json` there records the version, size and SHA-256 of each bundle. Dependabot does not see them, so check them for a new release whenever `@inlang/paraglide-js` is upgraded.

To move a plugin to a new version:

1. Download the package and extract it:

   ```bash
   npm pack @inlang/<plugin>@<version>   # byte source only, do not `yarn add` it
   tar -xzf inlang-<plugin>-<version>.tgz
   ```

2. Copy `package/dist/index.js` over `apps/frontend/i18n-plugins/<plugin>.js`, and `package/LICENSE` over `apps/frontend/i18n-plugins/<plugin>.LICENSE`, without changing a byte.
3. In the plugin's record in `PROVENANCE.json`, update `version`, `jsdelivr`, `tarball`, `bytes` and `sha256` (`sha256sum apps/frontend/i18n-plugins/<plugin>.js`). Check that the same file on jsDelivr has the same hash and keep both sources in `verified_against`.
4. Run `yarn workspace @openvaa/frontend paraglide:compile` and `yarn workspace @openvaa/frontend test:unit`. `scripts/i18n/inlangModules.test.ts` fails when a bundle does not match its record or its licence is missing.

`yarn audit:deps` reads the same records and reports an advisory against either plugin at its recorded version.

## Runtime overrides

A deployment can change any message without a rebuild:

1. The overrides are stored in `translationOverrides` in the project's app customization, the `customization` column of `app_settings`. Each value is a localized string keyed by locale, stored like other [multi-locale data](/developers-guide/localization/storing-multi-locale-data), for example `{ "common.next": { "en": "Onwards", "fi": "Eteenpäin" } }`.
2. The data provider's `getAppCustomization` reads them and takes each value in the request's locale. What a key with no value in that locale shows depends on the key:

   - A key that starts with `dynamic.` holds the project's own content, such as the app's name or its privacy statement, so the project's text in another language is shown: the one in the default locale, else the first of the offered locales, in the order of their codes, that has one. The built-in text is shown only when the project has none. `overrideLang` in `overrides.ts` gives the language of such a text, for the `lang` of the element that shows it.
   - Any other key is an interface text and is not overridden there: a text reworded in one language keeps the built-in text in the others.

   A text equal to the built-in one is not stored, so for a `dynamic.` key it does not count as the project's own.

3. The root `routes/+layout.ts` loads the app customization first, clears the overrides and passes the new ones to `setOverrides` for the current locale, with the language of each text that is written in another one. On the server they are held in the request's own i18n scope, so one request never sees another's, and an override deleted in the database is gone from the next page load.
4. `t()` asks `getOverride` before it looks at the compiled messages. An override is an ICU message, always formatted with `intl-messageformat`: ICU quoting is resolved (`It''s` renders as `It's`), HTML tags are kept as text, and a plain or select argument `t()` is not given renders as an empty string. An override that cannot be parsed, or that needs a missing number, date, time or plural argument in the branches the given values select, is skipped and the compiled message is used. A compiled message, too, renders a parameter `t()` is not given as an empty string.

The defaults of the texts that deployments usually override are in `dynamic.json`, but an override can replace any key. An admin edits them on the Admin App's [Texts](/developers-guide/admin-app#texts) page. See [App customization](/developers-guide/configuration/app-customization) for how the customization is stored.

### The catalogue of texts

The Texts page needs every built-in text in every language, which the compiled messages do not offer. The Vite plugin [`vite.textCatalog.ts`](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/vite.textCatalog.ts) serves it as the module `virtual:openvaa/text-catalog`, read at build time from the inlang project that Paraglide compiles, a deployment's rewordings and `ext.` messages included, and from the sentences of the account mails. `scripts/i18n/icuTemplate.ts` turns an inlang message with variants into the ICU message an override is written in. The module is server-only: a client module that imports it fails the build.
