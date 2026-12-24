# `@openvaa/core`: Core types and utilities shared by the `@openvaa` modules

The module contains types and constants that all the `@openvaa` modules (`@openvaa/data`, `@openvaa/filters` and `@openvaa/matching`) handling abstract logic use and which must be aligned for module interoperation.

It contains:

- Typing for [`Entity`s, `WrappedEntity`s etc.](./src/entity/entity.type.ts)
- Typing for [`Id`s](./src/id) and related utilities
- Typing for JSON [`Serializable`](./src/serializable/serializable.type.ts) objects
- Typing for distances, answers and missing values related to [matching](./src/matching/), and the encodings of categorical ([`normalizeCategorical`, `categoricalDimensions`](./src/matching/categorical.ts)) and preference-order ([`normalizePreferenceOrder`, `preferenceOrderDimensions`](./src/matching/preferenceOrder.ts)) answers as matching coordinates
- Locale resolution: [`pickLocalized`](./src/i18n/pickLocalized.ts), which picks a localized record's value for a locale, falling back to a soft match, the default locale and the first value, [`pickLocalizedKey`](./src/i18n/pickLocalized.ts), which answers the key of that value instead, and [`matchLocale`](./src/i18n/matchLocale.ts), the soft match they use
- Typing and base implementation for [Controller](src/controller/controller.ts)
- Typing for [`LLMPipelineMetrics`](src/pipelines/metrics.type.ts)

## Developing

The module uses [`tsup`](https://tsup.egoist.dev/) for building ESM output with automatic import resolution.
