# Settings

> See also the online docs:
>
> - [Static settings](https://openvaa.org/developers-guide/configuration/static-settings) (or [locally](</apps/docs/src/routes/(content)/developers-guide/configuration/static-settings/+page.md>))
> - [App Settings](https://openvaa.org/developers-guide/configuration/app-settings) (or [locally](</apps/docs/src/routes/(content)/developers-guide/configuration/app-settings/+page.md>))

This directory contains the configuration system for OpenVAA, including both static and dynamic settings.

## Files

- `staticSettings.ts` - Hardcoded values like the brand colour inputs of the theme, fonts, supported locales, etc.
- `theme/` - `deriveTheme`, which derives the full light and dark palette from the brand colour inputs and checks its contrast against `THEME_CONTRAST_PAIRS`; `reportThemeContrastFailures`, which makes a schema refuse colours that fail that check; `fontFallbackFace` and `fontFamilyStack`, the fallback of a project font; and `THEME_VARIABLES`, the map from palette key to CSS variable
- `dynamicSettings.ts` - Runtime-configurable values like election data and feature flags
- `staticSettings.schema.ts` - The strict schema of the static settings: the source of the `StaticSettings` type and its documentation, and what the build validates an instance overlay with
- `staticSettings.type.ts` - The `StaticSettings` type and its parts, inferred from the schema
- `resolveStaticSettings.ts` - The merge of an instance overlay over the static settings and its validation, run by the build
- `defaultLocaleCode.ts` - The code of the default locale of `supportedLocales`: the one marked `isDefault`, otherwise the first. Read the default locale through it rather than from `isDefault` directly
- `analyticsSettings.ts` - The analytics consent and visit-id modes
- `features.ts` - The feature keywords a project's feature list may hold, and the schema of the list
- `mailSettings.ts` - The rule a mail sender display name must satisfy

A deployment overlays the static settings without editing `staticSettings.ts`, with `instance/staticSettings.json` at the repository root. The package build merges it over `staticSettings.ts` with `resolveStaticSettings` and fails when the result does not satisfy `StaticSettingsSchema`. See [`instance/README.md`](/instance/README.md).

## Per-project keys of the stored settings

A project stores these in its `app_settings.settings`, checked by `StoredSettingsSchema` (`../data/schemas/storedSettings.schema.ts`). Each is optional; a project that stores none of them behaves as the defaults say.

- `analytics.enabled` - `false` switches the project's analytics off entirely. Default: `true` (shipped in `dynamicSettings.ts`).
- `analytics.consentMode` - `gated` or `free`. Default: the deployment's environment value.
- `analytics.visitIdMode` - `memory` or `none`. Default: the deployment's environment value.
- `mail.senderName` - The display name the project's mail is to be sent under, stored and answered to the mail functions but not yet set on outgoing messages: 1 to 64 characters, no control character, none of `<`, `>`, `"` and backslash, and not blank. The address stays the deployment's sender. Default: none, so the sender is the address alone.
- `admin.email` - The project's public contact, which replaces the static `admin.email` for the project. Anyone who reads the project's settings can read it. Default: none, so the static `admin.email` applies. A project admin's opt-in to support notifications is recorded elsewhere and never publishes their address.

See the documentation links above for detailed information on how to use and customize these settings.

When editing the settings, make sure to update the documentation.
