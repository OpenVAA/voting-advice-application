# Settings

> See also the online docs:
>
> - [Static settings](https://openvaa.org/developers-guide/configuration/static-settings) (or [locally](</apps/docs/src/routes/(content)/developers-guide/configuration/static-settings/+page.md>))
> - [App Settings](https://openvaa.org/developers-guide/configuration/app-settings) (or [locally](</apps/docs/src/routes/(content)/developers-guide/configuration/app-settings/+page.md>))

This directory contains the configuration system for OpenVAA, including both static and dynamic settings.

## Files

- `staticSettings.ts` - The five static settings: the defaults `admin` (the contact a project's own `admin.email` replaces), `colors` (the brand colour inputs of the theme) and `font` (both replaced by the theme and font a project stores in its app customization), and the deployment-wide `appVersion` and `supportedLocales` (the pool every project's locales are drawn from)
- `theme/` - `deriveTheme`, which derives the full light and dark palette from the brand colour inputs and checks its contrast against `THEME_CONTRAST_PAIRS`; `reportThemeContrastFailures`, which makes a schema refuse colours that fail that check; `fontFallbackFace` and `fontFamilyStack`, the fallback of a project font; and `THEME_VARIABLES`, the map from palette key to CSS variable
- `dynamicSettings.ts` - Runtime-configurable values like election data and feature flags
- `staticSettings.schema.ts` - The strict schema of the static settings: the source of the `StaticSettings` type and its documentation, and what the build validates an instance overlay with
- `staticSettings.type.ts` - The `StaticSettings` type and its parts, inferred from the schema
- `resolveStaticSettings.ts` - The merge of an instance overlay over the static settings and its validation, run by the build
- `defaultLocaleCode.ts` - The code of the default locale of `supportedLocales`: the one marked `isDefault`, otherwise the first. Read the default locale through it rather than from `isDefault` directly
- `supportedLocaleCodes.ts` - `supportedLocaleCodes`, the codes of `supportedLocales` in their order
- `cssSafe.schema.ts` - `AssetUrlSchema` and `FontNameSchema`, the checks of the URLs and font names that are written into CSS and HTML, used by the static settings' `font` and by the stored customization
- `contestantAppSettings.ts` - The entity types, registration modes and editing levels of the Contestant App (`contestantApp.servedEntityTypes` and `access.contestantEditing`), and the accessors that read them, such as `getServedEntityTypes` and `isRegistrationModeAllowed`
- `answerSavingSettings.ts` - `ANSWER_SAVING_PROMPT_MODES`, the values of `answerSaving.prompt`, `ANSWER_EXPIRY_STARTS`, the values of `answerSaving.expireFrom`, and the rule for when saved answers expire: `answerExpiry`, `answerExpiryTime` and `isAnswerExpired`
- `voterTools.ts` - `resolveVoterTools`, which tells from `bookmarks`, `answerEditing` and `questions.allowPinning` what the voter can do besides answering, with the settings that depend on another one off while that one is
- `headerSettings.ts` - `HEADER_BACKGROUNDS`, the values of `header.background`
- `videoSettings.ts` - `VIDEO_START_MODES`, the values of `video.startMode`, and `VIDEO_ALIGNMENTS`, the part of a cropped video that stays visible
- `questionWeights.ts` - `QuestionWeightsSettingSchema` and `getQuestionWeightOptions`, the weights `matching.questionWeights` offers the voter, and `resolveAutoAdvance`, which decides `questions.autoAdvance` when it is unset
- `resultsPreview.ts` - `resolveResultsPreview`, which turns `questions.resultsPreview` into the preview shown on the question pages
- `fewNominationsWarning.ts` - `fewNominationTypes`, the entity types `elections.fewNominationsWarning` warns about in a place
- `testConditions.ts` - `readTestConditionParam` and `testConditionVariant`, which find the variant of `testConditions` a URL selects
- `analyticsSettings.ts` - The analytics consent and visit-id modes
- `features.ts` - The feature keywords a project's feature list may hold, and the schema of the list
- `mailSettings.ts` - The rule a mail sender display name must satisfy

A deployment overlays the static settings without editing `staticSettings.ts`, with `instance/staticSettings.json` at the repository root. The package build merges it over `staticSettings.ts` with `resolveStaticSettings` and fails when the result does not satisfy `StaticSettingsSchema`. See [`instance/README.md`](/instance/README.md).

## Per-project keys of the stored settings

A project stores these in its `app_settings.settings`, checked by `StoredSettingsSchema` (`../data/schemas/storedSettings.schema.ts`). Each is optional; a project that stores none of them behaves as the defaults say.

- `analytics.enabled` - `false` switches the project's analytics off entirely. Default: `true` (shipped in `dynamicSettings.ts`).
- `analytics.consentMode` - `gated` or `free`. Default: the deployment's environment value.
- `analytics.visitIdMode` - `memory` or `none`. Default: the deployment's environment value.
- `mail.senderName` - The display name on the From header of every mail sent for the project (account mail, bulk mail and support notices): 1 to 64 characters, no control character, none of `<`, `>`, `"` and backslash, and not blank. The address stays the deployment's sender. Default: none, so the mail is sent from `SMTP_FROM` as written.
- `admin.email` - The project's public contact, which replaces the static `admin.email` for the project. Anyone who reads the project's settings can read it. Default: none, so the static `admin.email` applies. A project admin's opt-in to support notifications is recorded elsewhere and never publishes their address.
- `ext` - A downstream deployment's own JSON object, whose keys the downstream defines and upstream never reads. It is public like the rest of the row, so it never holds a secret. Default: none. See the [downstream contract](</apps/docs/src/routes/(content)/developers-guide/configuration/downstream-contract/+page.md>).

See the documentation links above for detailed information on how to use and customize these settings.

When editing the settings, make sure to update the documentation.
