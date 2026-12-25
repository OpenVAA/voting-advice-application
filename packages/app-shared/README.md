# `@openvaa/app-shared`: Common settings and utilities shared by the frontend and backend

A module shared between `@openvaa/frontend` and (potentially) backend consumers, which contains:

- The [application settings](./src/settings/)
- Definitions for data types extending those defined in the `@openvaa/core` and `@openvaa/data` modules, such as [`CustomData`](./src/data/customData.type.ts) and [`Localized`](./src/data/localized.type.ts) types, with [`getLocalized`](./src/data/getLocalized.ts) for reading a `LocalizedString` in a locale
- A utility for [deep merge of settings](./src/utils/mergeSettings.ts)
- The [interchange formats](./src/data/interchange/) of questions, of the electoral structure, of the entities, of a whole project and of the applications' texts, and the [CSV reader and writer](./src/utils/csv.ts) they share with other spreadsheet exchanges

## Question interchange format

One versioned format describes question categories and questions for import, export and dev-seed. `parseQuestionInterchange` reads a document and answers either the canonical document or a list of issues.

- **Envelope.** A document is `{ format: 'openvaa-questions', version: 1, question_categories: [...], questions: [...] }`. The version is checked first, before the body. A new row whose `draft` is absent is created as a draft.
- **References by external id.** A question's `category`, and the `elections` and `constituencies` of any item, name rows by their external id, never by uuid. A uuid-shaped reference is refused, so a file is portable between projects.
- **Forbidden keys.** `id`, `project_id`, `created_at`, `updated_at`, `category_id`, `election_ids`, `constituency_ids` and `image` are refused (`QUESTION_FORMAT.forbiddenKeys`), and so is any key the format does not know.
- **Error codes.** An issue carries a `code` from `INTERCHANGE_ERROR_CODES`, a `path` into the document, and `params`; issues from the table form also carry the `row` and `column`. No issue carries an English message: the caller words each code in its user's language.
- **Canonical form.** Empty translations, and localized keys they leave empty, are dropped.
- **`custom_data` is carried whole, apart from its locale keys.** The format does not inspect it, apart from the `minSelections` / `maxSelections` bounds a multiple-choice or ranking question's preflight reads and the locales of a question's `arguments`, `terms`, `infoSections`, `fillingInfo`, `rangeLabels.top` and `rangeLabels.bottom` (`LOCALIZED_CUSTOM_DATA_PATHS`). Each of those is a record keyed by locale, of lists such as `"infoSections": { "fi": [{ "title": "…", "content": "…" }], "sv": [...] }` or, for `fillingInfo` and the two range labels, of strings such as `"fillingInfo": { "fi": "…", "sv": "…" }` or `"rangeLabels": { "top": { "fi": "…", "sv": "…" } }`, and its locale keys follow the rule of `name`: a locale outside the given ones answers `invalid_locale`, and an export with `unservedLocales: 'drop'` or an import drops an unserved locale and lists it like a `name` key. The lists and texts themselves travel as stored, and so does a `fillingInfo` or a range label stored as a plain string.

### Table form

`flattenTable(QUESTION_FORMAT, doc, { locales?, expansion? })` writes one header row, then one row per category, then one per question; `unflattenQuestionTable(rows, { locales? })` reads it back through the same parse. CSV and XLSX files both use this layout: this package holds the table form and the CSV codec, and the frontend's Admin App reads and writes XLSX in the browser on top of the same rows.

- **Columns:** `format_version, kind, external_id, category, type, category_type, draft, sort_order`, then one `<field>.<locale>` column for each of `name`, `short_name` and `info` and each locale, then `choices, custom_data, settings, color, elections, constituencies, election_rounds, entity_type, allow_open, required, subtype`, each JSON column followed by its dotted-path columns (`choices.<id>.label.<locale>`, `choices.<id>.normalizableValue`, `custom_data.<key>…`, `settings.<key>…`, `color.<key>`). The locales are the `locales` option (a project passes its own), else the document's own in the order of `staticSettings.supportedLocales`.
- **Expansion:** `expansion` (`TableExpansion`) chooses which values get columns of their own: `default` a column per locale for the localized fields and per choice id and locale for a choice label; `all` also one per leaf key of `custom_data`, `settings` and `color` and per choice id for `normalizableValue`; `none` a JSON cell for each localized field and for `choices`. Every expansion reads back to the same document, and the reader takes any mix of JSON cells and dotted columns, refusing a value given twice differently.
- **Cells:** an empty cell is an absent key; every value that is not a scalar is one JSON cell; booleans are `true` or `false` in any letter case; a sort order is a finite decimal number, or one with a decimal comma (`2,5`) in a `;`-delimited file; the format version is a whole number only; ids and external ids stay text. `kind` is `category` or `question`, and a cell that does not apply to the row's kind is refused. Only the non-empty `format_version` cells carry the version, and they must agree.
- **Formula neutralising.** Text and localized cells are written through `neutraliseCell` and read through `restoreCell`: a text starting with `=`, `+`, `-`, `@`, a tab or a carriage return after any apostrophes, or equal to `#CLEAR` after any apostrophes, is written with one leading `'`, and the reader removes exactly one. A spreadsheet program therefore never runs a stored text as a formula, and the round trip stays exact.
- **Lossless** on canonical documents: unflattening a flattened document gives it back. JSON stays the only lossless form of a document that is not canonical.

### CSV

`readCsv(bytes)` reads UTF-8 with or without a byte order mark, CRLF, LF or CR line ends, quoted multiline fields, and a `,`, `;` or tab delimiter: the first of them outside quotes on the header row. It answers `{ success: true, rows, delimiter }`, or `{ success: false, code: 'not_utf8' | 'unclosed_quote' }`. `writeCsv(rows)` writes UTF-8 with a byte order mark, CRLF line ends and RFC 4180 quoting, which spreadsheet programs open with the right encoding.

### Stored rows

`questionInterchangeFromStoredRows({ categories, questions, electionExternalIds, constituencyExternalIds, locales?, unservedLocales? })` maps stored rows to a canonical document: uuids become external ids through the lookups, a stored null an absent key, and a stored image is left out with an `image_omitted` notice. A stored localized key of a locale outside `locales` is refused with `invalid_locale` by default; with `unservedLocales: 'drop'`, which the Admin App's export and import check use, it is left out and its locale listed in the result's `unservedLocales`.

### Import patch

An import into stored questions reads a file as a patch, not a document: `parseImportJson(QUESTION_FORMAT, input, { locales? })` and `parseImportTable(QUESTION_FORMAT, rows, { locales?, delimiter? })` answer `{ success: true, patch, issues }` or `{ success: false, issues }`. The envelope, the header and the version refuse the file; the issues of one item or row come back beside the accepted items (the table is read with `readTableRows` in `patch` mode with `rowIssues: 'report'`), so a preview can show the rest.

- **An absent key leaves the stored value unchanged.** Every key of an item but `external_id` is optional (`QUESTION_CATEGORY_COLLECTION.patchSchema`, `QUESTION_COLLECTION.patchSchema`); a choice may leave out its label, which is then kept. The merge with the stored rows, and the full document check of the merged items, belong to the caller.
- **`#CLEAR`** (`INTERCHANGE_CLEAR_TOKEN`), exact and case-sensitive, clears a stored value: an optional top-level key (`short_name`, `info`, `color`, `subtype`, the scope lists, `allow_open`, `required`) or one locale of a localized value or of a choice label. It is refused with `clear_required` on a value that cannot be empty and with `clear_not_allowed` inside `custom_data`, `settings` and the choice structure, which are merged, never cleared. A near miss (`#clear`, `#CLEAR `) is `near_clear_token`. A document read whole, such as a dev-seed template, refuses the token, and an escaped `'#CLEAR` cell is the text `#CLEAR`.
- **Unserved locales are dropped.** A value of a supported locale the project does not serve is dropped with one `unservedLocales` notice; an unknown locale is refused with `invalid_locale`. The other notices are `decimalComma` and `scientificId` (an external id a spreadsheet turned into scientific notation).
- **`QUESTION_FORMAT.importSchema`** is the shape the browser posts: `{ format_version, question_categories, questions, notices }`, each item with its `source` (row, position, columns, empty cells) and dotted values. The server parses the posted body with it, so it accepts exactly what the browser's parse produces; more than `IMPORT_MAX_ITEMS` (5000) items are refused before any item is read.

## Structure interchange format

`STRUCTURE_FORMAT` (`openvaa-structure`, version 1) describes `elections`, `constituency_groups` and `constituencies` in one document. It is built from the same fields as the question format, so its table form, external-id references, `#CLEAR` token and issues follow the rules above. A collection may add checks across fields with `issues`: an election whose first day is after its last is refused with `out_of_range`.

## Entity interchange format

`ENTITY_FORMAT` (`openvaa-entities`, version 1) describes `organizations`, `candidates`, `factions` and `alliances` in one document, built from the same fields. A faction names its organization by external id. A new candidate has a first and a last name, and a new faction an organization. Only images are left out.

- **`nominations`**, on every collection, name their election, constituency and parent by external id.
- **`answers`**, on candidates and organizations, are keyed by the question's external id, each a `value` with an optional `info`. In JSON the locales inside them are not checked, since only the question tells whether a value is text by locale.
- **`invitation`**, on candidates and organizations, is an address to invite, or `code` for a registration code.
- In a table these are the columns `nominations.<n>.<key>`, numbered from 1, `answers.<question>`, `answers.<question>.info.<locale>` and `invitation`.

## Project interchange format

`PROJECT_FORMAT` (`openvaa-project`, version 1) holds the collections of the structure, question and entity formats in one JSON document, each exactly as its own format holds it.

## Text interchange format

`TEXT_FORMAT` (`openvaa-texts`, version 1) holds the applications' texts in one collection, `texts`: a text's key is its `external_id`, and its `text` is localized, so a table has one column per locale for a translator.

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

## The Node-only `fonts` subpath

`@openvaa/app-shared/fonts` exports `readWoff2Metrics`, the bounds-checked reader of a woff2 (or plain sfnt) face's metrics, weight class and `wght` range, with its 2 MiB size cap `WOFF2_MAX_BYTES`. It decompresses with `node:zlib`, so it is a separate entry that the main barrel does not re-export: import it only from Node code (the frontend server, dev-seed), never from code that reaches a browser bundle.
