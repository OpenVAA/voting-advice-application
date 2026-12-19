# `@openvaa/app-shared`: Common settings and utilities shared by the frontend and backend

A module shared between `@openvaa/frontend` and (potentially) backend consumers, which contains:

- The [application settings](./src/settings/)
- Definitions for data types extending those defined in the `@openvaa/core` and `@openvaa/data` modules, such as [`CustomData`](./src/data/customData.type.ts) and [`Localized`](./src/data/localized.type.ts) types, with [`getLocalized`](./src/data/getLocalized.ts) for reading a `LocalizedString` in a locale
- A utility for [deep merge of settings](./src/utils/mergeSettings.ts)

## Development

To build the package in its directory run:

```bash
yarn build
```

...or from the project's root directory:

```bash
yarn workspace @openvaa/app-shared build
```

## Build target

ESM-only via `tsup`. All in-repo consumers (`@openvaa/frontend`, `@openvaa/docs`, `@openvaa/dev-seed`, `@openvaa/argument-condensation`, `@openvaa/llm`) declare `"type": "module"`. No `require()` consumers exist in the workspace, and Supabase Edge Functions do not import from this package.

A consumer that requires CommonJS needs `format: ['esm', 'cjs']` in `tsup.config.ts` and the matching `main` / `exports.require` entries in `package.json`.

## The Node-only `fonts` subpath

`@openvaa/app-shared/fonts` exports `readWoff2Metrics`, the bounds-checked reader of a woff2 (or plain sfnt) face's metrics, weight class and `wght` range, with its 2 MiB size cap `WOFF2_MAX_BYTES`. It decompresses with `node:zlib`, so it is a separate entry that the main barrel does not re-export: import it only from Node code (the frontend server, dev-seed), never from code that reaches a browser bundle.
