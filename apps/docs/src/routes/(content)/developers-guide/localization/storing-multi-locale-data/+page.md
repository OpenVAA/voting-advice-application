# Multi-locale data

Data in the database is stored with all its translations. Most components, and the `@openvaa/data` model, work with single-locale data, so the translations are picked when the data is read.

## Storage

A translatable column, such as the `name` of an election, is a `jsonb` column holding an object keyed by locale:

```json
{ "en": "Municipal elections", "fi": "Kuntavaalit", "sv": "Kommunalval" }
```

The frontend's type for such a value is `LocalizedString` from [`@openvaa/app-shared`](https://github.com/OpenVAA/voting-advice-application/blob/main/packages/app-shared/src/data/localized.type.ts). The types prefixed with `Localized` in the same file are the multi-locale versions of other data types, such as `LocalizedAnswer` or `LocalizedQuestionArguments`.

## Reading

The data adapters pick the translation. The Supabase data provider reads the localized columns and resolves each one with `getLocalized` from `@openvaa/app-shared`, in the adapter's `locale`. `getLocalized` resolves with `pickLocalized` from `@openvaa/core`, in this order:

1. the requested locale;
2. a soft match of the requested locale, so `fi` finds `fi-FI`;
3. the default locale: the project's `projects.default_locale`, which the adapter reads from `getDefaultLocale()` in `#lib/i18n` unless it is given another `defaultLocale` (see [Supported locales](/developers-guide/localization/supported-locales));
4. the first key that holds a string;
5. `null`.

An empty string counts as no translation in every tier. The adapters and `translate` pass the project's offered locales, `getProjectLocales()`, as `locales`, so a key that is neither one of them nor of the same language family as one of them (`fi-FI` for an offered `fi`, `es` for an offered `es-CO`) is never picked in any tier, the last one included. `getLocalized` requires `locales`; `pickLocalized` called without them considers every key.

The root `routes/+layout.ts` builds its data provider with the current locale, so the voter-facing data arrives in the language of the page. See [Data API and adapters](/developers-guide/frontend/data-api-and-adapters).

The database has a similar SQL function, `get_localized`. It does no soft matching and it tests only whether a locale key is present, so an empty or `null` translation wins. It considers every stored key, whatever the project offers. Only the Admin App's contestant list uses it, to sort organizations by name; API responses return all locales and the frontend picks one. A mail's names are not resolved with it: the database answers them by locale, only in the language families of the project's offered locales, and `send-email` writes the whole mail in one language.

## A locale the project does not offer

Removing a locale from a project's offered locales hides its translations; it deletes nothing:

- Reads pick only among the offered locales, so a text stored only in the removed locale renders empty.
- The Admin App's question, category and entity forms show and read only the offered locales. A posted field of another locale is ignored.
- When such a form saves a localized column, the stored translations of the hidden locales are kept in it.

Adding the locale back shows its stored translations again. Only `get_localized` in SQL still sees them while they are hidden.

## Editing

The Contestant App works with multi-locale data directly. The data writer's methods that write translations keep the raw locale objects instead of localizing them, and the `Input` component's multilingual text fields show one field per locale the project offers.

In components, `translate` from the contexts picks a translation from a `LocalizedString` that has not been localized yet, with the same `pickLocalized` tiers, among the project's offered locales. It uses the current locale by default.

## The `@openvaa/data` model

The `@openvaa/data` model holds single-locale data only: its texts are plain strings, so data is localized before it is provided to a `DataRoot`. The localized types, such as `LocalizedString`, and `getLocalized` are in `@openvaa/app-shared`, and the `pickLocalized` and `matchLocale` it uses are in `@openvaa/core`.
