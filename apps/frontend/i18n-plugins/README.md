# Vendored inlang plugins

The two inlang plugins that `project.inlang/settings.json` loads as its `modules`, committed so that a Paraglide compile downloads nothing:

| Bundle                         | Package                             | Licence                                                                         |
| ------------------------------ | ----------------------------------- | ------------------------------------------------------------------------------- |
| `plugin-message-format.js`     | `@inlang/plugin-message-format`     | MIT, [`plugin-message-format.LICENSE`](./plugin-message-format.LICENSE)         |
| `plugin-m-function-matcher.js` | `@inlang/plugin-m-function-matcher` | MIT, [`plugin-m-function-matcher.LICENSE`](./plugin-m-function-matcher.LICENSE) |

Each `.js` file is the package's `dist/index.js`, byte for byte. [`PROVENANCE.json`](./PROVENANCE.json) records its version, source URLs, size and SHA-256, and `scripts/i18n/inlangModules.test.ts` fails when a bundle no longer matches its record or its licence file is missing. Do not edit the bundles.

## Licence

Both packages are licensed under the MIT License, `Copyright (c) 2026 General Translation, Inc.`. Each `.LICENSE` file is the `package/LICENSE` of the npm tarball its bundle comes from, reproduced verbatim beside the bytes it covers, as the licence requires of any copy.

## Upgrading

See [Upgrading the inlang plugins](https://openvaa.org/developers-guide/localization/translations-and-overrides#upgrading-the-inlang-plugins) in the developers' guide (or [locally](</apps/docs/src/routes/(content)/developers-guide/localization/translations-and-overrides/+page.md>)).
