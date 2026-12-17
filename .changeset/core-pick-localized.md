---
'@openvaa/core': minor
'@openvaa/app-shared': minor
---

Add `pickLocalized` and `matchLocale` to `@openvaa/core`: one resolver of a localized value (requested locale, soft match, default locale, first value, skipping empty strings in every tier). `getLocalized` in `@openvaa/app-shared` now resolves through it, and its `defaultLocale` parameter is required.
