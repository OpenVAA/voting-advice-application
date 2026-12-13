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

An empty string counts as no translation in every tier.

The root `routes/+layout.ts` builds its data provider with the current locale, so the voter-facing data arrives in the language of the page. See [Data API and adapters](/developers-guide/frontend/data-api-and-adapters).

The database has a similar SQL function, `get_localized`. It does no soft matching and it tests only whether a locale key is present, so an empty or `null` translation wins. Only the email helpers use it; API responses return all locales and the frontend picks one.

## Editing

The Contestant App works with multi-locale data directly. The data writer's methods that write translations keep the raw locale objects instead of localizing them, and the `Input` component's multilingual text fields show one field per supported locale.

In components, `translate` from the contexts picks a translation from a `LocalizedString` that has not been localized yet, with the same `pickLocalized` tiers. It uses the current locale by default.

## The `@openvaa/data` utilities

The `@openvaa/data` package has its own representation for localized values, `LocalizedValue`, and a [`translate`](https://github.com/OpenVAA/voting-advice-application/blob/main/packages/data/src/i18n/translate.ts) utility that turns data containing such values into single-locale data. The frontend does not use them; its adapters localize with `getLocalized`.
