---
'@openvaa/data': minor
---

Remove the package's own localization format: `translate`, `isLocalizedValue`, `TRANSLATIONS_KEY` and the `LocalizedValue`, `LocalizedObject`, `LocalizedArray` and `MaybeLocalizedProp` types. Locale maps are the `LocalizedString` of `@openvaa/app-shared`, resolved before the data reaches the model.
