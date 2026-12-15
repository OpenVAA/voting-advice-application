# `@openvaa/app-shared`: Common settings and utilities shared by the frontend and backend

A module shared between `@openvaa/frontend` and (potentially) backend consumers, which contains:

- The [application settings](./src/settings/)
- Definitions for data types extending those defined in the `@openvaa/core` and `@openvaa/data` modules, such as [`CustomData`](./src/data/customData.type.ts) and [`Localized`](./src/data/localized.type.ts) types, with [`getLocalized`](./src/data/getLocalized.ts) for reading a `LocalizedString` in a locale
- A utility for [deep merge of settings](./src/utils/mergeSettings.ts)
- The [question interchange format](./src/data/interchange/) and the [CSV reader and writer](./src/utils/csv.ts) it shares with other spreadsheet exchanges

## Question interchange format

One versioned format describes question categories and questions for import, export and dev-seed. `parseQuestionInterchange` reads a document and answers either the canonical document or a list of issues.

- **Envelope.** A document is `{ format: 'openvaa-questions', version: 1, question_categories: [...], questions: [...] }`. The version is checked first, before the body.
- **References by external id.** A question's `category`, and the `elections` and `constituencies` of any item, name rows by their external id, never by uuid. A uuid-shaped reference is refused, so a file is portable between projects.
- **Forbidden keys.** `id`, `project_id`, `created_at`, `updated_at`, `category_id`, `election_ids`, `constituency_ids` and `image` are refused (`INTERCHANGE_FORBIDDEN_KEYS`), and so is any key the format does not know.
- **Error codes.** An issue carries a `code` from `INTERCHANGE_ERROR_CODES`, a `path` into the document, and `params`; issues from the table form also carry the `row` and `column`. No issue carries an English message: the caller words each code in its user's language.
- **Canonical form.** Empty translations, and localized keys they leave empty, are dropped.
- **`custom_data` is carried whole.** The format does not inspect it, apart from the `minSelections` / `maxSelections` bounds a multiple-choice or ranking question's preflight reads. A question's `arguments`, `terms` and `infoSections` therefore travel as stored: each a record of lists keyed by locale, such as `"infoSections": { "fi": [{ "title": "…", "content": "…" }], "sv": [...] }`.

### Table form

`flattenQuestionTable(doc, { locales? })` writes one header row, then one row per category, then one per question; `unflattenQuestionTable(rows, { locales? })` reads it back through the same parse. CSV, and later XLSX, use this layout.

- **Columns:** `format_version, kind, external_id, category, type, category_type, draft, sort_order`, then one `<field>.<locale>` column for each of `name`, `short_name` and `info` and each locale, then `choices, custom_data, settings, color, elections, constituencies, election_rounds, entity_type, allow_open, required, subtype`. The locales are the `locales` option (a project passes its own), else the document's own in the order of `staticSettings.supportedLocales`.
- **Cells:** an empty cell is an absent key; every value that is not a scalar is one JSON cell; booleans are `true` or `false` in any letter case; integers are digits only; ids and external ids stay text. `kind` is `category` or `question`, and a cell that does not apply to the row's kind is refused. Only the non-empty `format_version` cells carry the version, and they must agree.
- **Lossless** on canonical documents: unflattening a flattened document gives it back. JSON stays the only lossless form of a document that is not canonical.

### CSV

`readCsv(bytes)` reads UTF-8 with or without a byte order mark, CRLF, LF or CR line ends, quoted multiline fields, and a `,` or `;` delimiter decided from the header row. It answers `{ success: true, rows, delimiter }`, or `{ success: false, code: 'not_utf8' | 'unclosed_quote' }`. `writeCsv(rows)` writes UTF-8 with a byte order mark, CRLF line ends and RFC 4180 quoting, which spreadsheet programs open with the right encoding.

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

Every non-test source module is a `tsup` entry and `splitting: true` moves shared code into `chunk-*.js` files, so `dist/` mirrors `src/` module by module, with `dist/index.js` as the barrel and `dist/index.d.ts` its types. With `"sideEffects": false` in `package.json`, a bundler such as the frontend's Vite build leaves out every module a consumer does not import: Admin App code such as `orderKeys` stays out of the chunks voter pages load. A new module needs no build change, since the entry glob picks it up; it must keep the package free of import-time effects, or `sideEffects` must name its emitted file.

A consumer that requires CommonJS needs `format: ['esm', 'cjs']` in `tsup.config.ts` and the matching `main` / `exports.require` entries in `package.json`.
