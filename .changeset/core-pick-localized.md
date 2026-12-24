---
'@openvaa/core': minor
'@openvaa/app-shared': minor
---

Add `pickLocalized`, `pickLocalizedKey` and `matchLocale` to `@openvaa/core`: one resolver of a localized value (requested locale, soft match, default locale, first value, skipping empty strings in every tier), as the value or as its key. `getLocalized` in `@openvaa/app-shared` now resolves through `pickLocalized`, `resolveVideoContent` through `pickLocalizedKey`, and the `defaultLocale` parameter of `getLocalized` is required.
