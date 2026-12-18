# Phase 247: Question Import and Export - Pattern Map

**Mapped:** 2026-12-15 (tree at `2371e25b4`)
**Files analyzed:** 52 new or modified (test files counted with their subject where they share an analog)
**Analogs found:** 46 / 52

All frontend paths are relative to `apps/frontend/src/`. `R/` = `routes/admin/(protected)/`. `IC/` = `packages/app-shared/src/data/interchange/`. `IMP/` = `lib/admin/questions/import/` (new directory, UI-SPEC Q-02). Line numbers are as read on this tree.

**Correction to RESEARCH/CONTEXT carried here:** the next free migration is `00039` (HEAD has `00038_question_order_keys_finite.sql`) and the next free pgTAP number is `84` (HEAD ends at `83-admin-reorder-questions.test.sql`).

## File Classification

### Format codec (`@openvaa/app-shared`): additive v1

| New/Modified File | Role | Data Flow | Closest Analog | Match Quality |
|---|---|---|---|---|
| `IC/questionInterchangeTable.ts` (mod: dotted-path columns, `expansion` option, cell neutralise/restore, decimal comma, a header that accepts every `choices.*`/`custom_data.*`/`settings.*` column) | utility (codec) | transform | itself (`ITEM_COLUMNS` l.73-94, `headerColumn` l.324-331, `decodeRow` l.334-378, `flattenQuestionTable` l.128-157) | exact |
| `IC/questionInterchangeTable.test.ts` (mod) | test | transform | itself (`roundTrip` l.55-57, `semicolonLfCsv` l.50-52) | exact |
| `IC/questionInterchangeClear.ts` (new: `QUESTION_INTERCHANGE_CLEAR_TOKEN = '#CLEAR'`, `isClearToken`, near-token check) | utility (constant + guard) | transform | `IC/questionInterchangeErrors.ts` (`INTERCHANGE_ERROR_CODES` l.19-59 + `isInterchangeErrorCode` l.84-86) | role-match |
| `IC/parseQuestionImport.ts` (+ `.test.ts`) (new: PATCH parse) | utility (parser) | validation + transform | `IC/parseQuestionInterchange.ts` (whole file, 174 lines) | exact |
| `IC/questionInterchange.schema.ts` (mod: export the unrefined object schemas, or build patch schemas next to them) | model (zod) | validation | itself (`QuestionObjectSchema` l.141-161, `InterchangeQuestionSchema` l.164-168, `choiceIssues` l.205-230) | exact |
| `IC/questionInterchangeErrors.ts` (mod: `conflicting_value`, `unknown_choice_id`, `clear_required`, `clear_not_allowed`, `near_clear_token`, `not_ready`, `refused_*`, plus the codes the planner adds) | config (code list) | — | itself l.9-59 | exact |
| `IC/index.ts` (mod: barrel lines) | config | — | itself l.5-10 | exact |
| `IC/fixtures/*` (new: `nordicExcel.csv`, multiline info, `007` ids, formula cells, dotted, token) | test data | — | `IC/fixtures/allQuestionTypes.v1.json` + the test loader at `questionInterchangeTable.test.ts` l.14-16 | exact |
| `packages/app-shared/src/utils/csv.ts` (+ `csv.test.ts`) (mod: `\t` in `DELIMITERS`) | utility | file-I/O (bytes) | itself l.8-12, `detectDelimiter` l.59-67 | exact |
| `packages/dev-seed/src/cli/resolve-template.ts` (unchanged; its tests extended) | CLI loader | file-I/O | itself `loadQuestionTable` l.145-151 | exact (regression guard) |

### Import planner (pure, shared by browser and server)

| New/Modified File | Role | Data Flow | Closest Analog | Match Quality |
|---|---|---|---|---|
| `IMP/planQuestionImport.ts` (+ `.test.ts`) | utility (pure planner) | transform | `lib/admin/questions/semanticDiff.ts` (input interface + ordered result) and `categoryForm.ts` `changedCategoryFields` | role-match |
| `IMP/mergeItem.ts` (+ `.test.ts`) | utility (merge) | transform | `lib/admin/contestants/localizedField.ts` `mergeLocalizedField` l.18-29; `questionForm.ts` `customDataPatch`/`applyCustomDataPatch` l.368-400 | role-match |
| `IMP/fieldChanges.ts` (+ `.test.ts`) | utility (diff) | transform | `semanticDiff.ts` `choiceChanges` l.123-148, `sameId` l.166-168 | role-match |
| `IMP/closestExternalId.ts` (+ `.test.ts`) | utility | transform | `lib/admin/questions/externalId.ts` (file shape only) | partial (no edit-distance code in tree) |
| `IMP/questionSafety.ts` (+ `.test.ts`), and `questionForm.ts` (mod: call it) | utility (validation) | validation | `questionForm.ts` `choiceErrors` l.448-479, `settingErrors` l.488-500 | exact (extraction) |
| `IMP/readImportFile.ts` (+ `.test.ts`) | utility | file-I/O | `packages/dev-seed/src/cli/resolve-template.ts` `loadQuestionTable` l.145-151 + `readCsv` | role-match |
| `IMP/writeExportFile.ts` (+ `.test.ts`) | utility | file-I/O | `writeCsv` (`csv.ts` l.26-29) | partial (no Blob download in tree) |
| `IMP/importMessages.ts` (+ `.test.ts`) | utility (code → key) | transform | `questionFormMessages.ts` (whole, 22 lines) + `questionRefusals.ts` (exhaustive switch) | exact |
| `IMP/xlsx.ts` (+ `xlsx.test.ts`) (XLSX plan) | utility | file-I/O | none | no analog (RESEARCH Code Examples) |

### Components (`IMP/components/`)

| New/Modified File | Role | Data Flow | Closest Analog | Match Quality |
|---|---|---|---|---|
| `ExportDialog.svelte` (+ `.type.ts`, `.svelte.test.ts`) | component (dialog) | request-response | `R/questions/+page.svelte` `AdminDialog` usages l.1072-1106 + `CategoryForm.svelte` `RadioGroup` l.327-340 | role-match |
| `ImportDialog.svelte` (+ `.type.ts`, `.svelte.test.ts`) | component (dialog, step state) | request-response (programmatic actions) | `R/questions/+page.svelte` `postAction` l.300-309 + `confirmCategory` l.270-297 + `AdminDialog.svelte` | role-match |
| `ImportSummary.svelte` (+ `.type.ts`, test) | component (presentational) | — | `SemanticChanges.svelte` | role-match |
| `ImportRow.svelte` (+ `.type.ts`, test) | component (presentational) | — | `SemanticChanges.svelte` + `QuestionCategorySection.svelte` warning line | role-match |
| `ImportChangeTable.svelte` (+ `.type.ts`, test) | component (presentational) | — | `SemanticChanges.svelte` | role-match |
| `IMP/components/index.ts` (new barrel) | config | — | `lib/admin/questions/components/index.ts` | exact |

### Route, writer, database

| New/Modified File | Role | Data Flow | Closest Analog | Match Quality |
|---|---|---|---|---|
| `R/questions/+page.server.ts` (mod: `exportQuestions`, `checkImport`, `commitImport`; or a sibling `import.server.ts` they call) | route (actions) | request-response | its own `reorder` action l.165-189 | exact |
| `R/questions/page.server.test.ts` (mod) | test | request-response | its reorder block l.540-592 + mocks l.14-60 | exact |
| `R/questions/+page.svelte` (mod: two toolbar buttons, two dialogs, page banner text) | route page | — | toolbar l.882-906, `AdminDialog` l.1135-1150, banner l.791-807 | exact |
| `R/questions/page.svelte.test.ts` (mod) | test | — | itself | exact |
| `R/questions/scopeChoices.server.ts` (mod or a sibling read: election/constituency id ↔ external id) | service (read) | CRUD (read) | itself l.35-69 | role-match |
| `lib/api/adapters/supabase/adminWriter/supabaseAdminWriter.ts` (mod: `readQuestionInterchangeRows`, `importQuestions`, outcome types) | service (adapter) | CRUD (read) + RPC write | `readQuestionManagement` l.1045-1078, `reorderQuestions` l.1458-1482, `saveQuestion` l.1400-1416 | exact |
| `lib/api/adapters/supabase/adminWriter/supabaseAdminWriter.test.ts` (mod) | test | — | its `describe('reorderQuestions')` and `describe('question management')` | exact |
| `lib/api/adapters/supabase/utils/refusalCodes.ts` (mod only if a new SQLSTATE is raised; reuse OV007 for stale) | config | — | itself l.2-35 | exact |
| `lib/api/adminWriter.ts` (mod: re-export new outcome types) | config (barrel) | — | itself l.5-27 | exact |
| `packages/app-shared/src/data/schemas/questionAdmin.schema.ts` (mod: interchange-read row schema with every stored column + `updated_at`) | model (zod) | validation | `AdminQuestionEditorRowSchema` l.80-84, `ADMIN_QUESTION_*_COLUMNS` l.110-116 | exact |
| `apps/supabase/supabase/migrations/00039_admin_import_questions.sql` (new) | migration | CRUD (batch write, version-guarded) | `migrations/00036_admin_reorder_questions.sql` | exact |
| `apps/supabase/supabase/schema/505-question-rpcs.sql` (mod: same function text) | schema / RPC | CRUD | its `admin_reorder_questions` block l.134-358 | exact |
| `apps/supabase/supabase/migrations.manifest.json` (mod) | config | — | the 00038 entry (last object) | exact |
| `apps/supabase/supabase/tests/database/84-admin-import-questions.test.sql` (new) | test (pgTAP) | CRUD | `83-admin-reorder-questions.test.sql` (header l.1-23, `plan`, `pg_temp.n`) | exact |
| `packages/supabase-types/src/database.ts` (generated) | generated | — | `yarn db:types` | n/a |
| `scripts/assert-project-scoped-queries.mjs` (mod: `admin_import_questions: 'requires p_project_id'`) | gate | — | itself l.298-327 | exact |

### i18n, icon, E2E, phase scripts

| New/Modified File | Role | Data Flow | Closest Analog | Match Quality |
|---|---|---|---|---|
| `apps/frontend/messages/<da en et fi fr lb sv>/adminApp.import.json` (new) | config (i18n) | — | `messages/<locale>/adminApp.questions.json` (top key + plural form) | exact |
| `apps/frontend/project.inlang/settings.json` (mod: path line) | config | — | l.11-22 | exact |
| `lib/types/generated/translationKey.ts` (generated) | generated | — | `yarn workspace @openvaa/frontend generate:translation-key-type` | n/a |
| `lib/components/icon/icons.ts` (mod: `upload`) + `lib/components/icon/svg/material/upload.ts` (new) | config + asset | — | `download: ['material', 'download']` l.36 + `svg/material/download.ts` | exact |
| `tests/tests/fixtures/admin/adminQuestions.fixture.ts` (mod: import/export page object, file writers, `bumpQuestionVersion` reuse) | test fixture | CRUD (service role) | `createAdminQuestionEditorPage` l.1356, `bumpQuestionVersion` l.847, `baseAnsweredQuestion` l.618 | exact |
| `tests/tests/utils/adminQuestionsData.ts` (mod: `IMPORT_TEST_IDS`, `EXPORT_TEST_IDS`) | test data | — | `EDITOR_TEST_IDS` l.100+ | exact |
| `tests/tests/specs/admin/admin-questions.spec.ts` (mod) + import fixture files under `tests/tests/data/` or the spec's own dir | test (E2E) | — | `declareLightAndDarkScans` blocks l.1015-1052 | exact |
| `.planning/.../247-question-import-and-export/scripts/{e2e-hold.sh,applied-gate.sh,measure.mjs,project-pins.mjs,voter-grep.mjs}` | phase tooling | — | `.planning/.../246-question-editor/scripts/*` | exact (copy, retarget paths) |
| `apps/frontend/package.json` (XLSX plan: exact pins) | config | — | — | n/a |
| `.planning/workstreams/admin-content/{ROADMAP,REQUIREMENTS,STATE}.md` (D6/SC3/D5 amendments; last full run `246-full`) | planning | — | — | n/a |

## Pattern Assignments

### `IC/questionInterchangeTable.ts` (codec, mod)

**Analog:** itself (395 lines, read in full).

**Column registry to extend** (l.73-94). Every item column has a codec and the kinds it applies to; dotted-path columns should be a new `HeaderColumn` variant, not entries here:
```typescript
const ITEM_COLUMNS: Record<
  Exclude<QuestionTableFixedColumn, 'format_version' | 'kind'>,
  { codec: Codec; kinds: ReadonlyArray<QuestionTableKind> }
> = {
  external_id: { codec: 'text', kinds: BOTH },
  ...
  choices: { codec: 'json', kinds: QUESTION },
  custom_data: { codec: 'json', kinds: BOTH },
  settings: { codec: 'json', kinds: QUESTION },
```

**Header recognition to extend** (l.214-218 and l.324-331). Add a `{ kind: 'path'; root: 'choices' | 'custom_data' | 'settings' | 'color'; … }` variant. Parse choice columns from the right (RESEARCH Pitfall 6: `^choices\.(.+)\.label\.([^.]+)$`, `^choices\.(.+)\.normalizableValue$`):
```typescript
function headerColumn(text: string): HeaderColumn | undefined {
  if (text === 'format_version') return { kind: 'version' };
  if (text === 'kind') return { kind: 'kind' };
  if (isItemColumn(text)) return { kind: 'item', column: text };
  const match = LOCALIZED_COLUMN_PATTERN.exec(text);
  if (match) return { kind: 'localized', field: match[1] as LocalizedField, locale: match[2] };
  return undefined;
}
```

**Header refusals** (l.305-318). `unknown_column` is pushed for anything `headerColumn` does not know, and `invalid_locale` for a localized column of a locale outside `options.locales`. In the PATCH path, D-06 turns an unserved locale into a file-level notice (`unservedLocales`), not an error. Thread that through an option so document mode (dev-seed) keeps refusing it.

**Row decode** (l.350-376). Empty cells are skipped (`if (cell === '' …) return;`). That is the "empty = unchanged" rule, already in place. The neutralise/restore step and the clear-token check go before `decodeCell`. Restore applies to text cells only. The token check comes **before** `JSON.parse` for json-codec cells (RESEARCH Pattern 4). Record each key's column in `keyColumns` (l.362, l.374) using the same `<field>.<sub>` form. `withRowAndColumn` (l.381-395) maps a two-segment path back to it, so dotted paths with more segments need that function extended:
```typescript
    if (column.kind === 'localized') {
      const value = (item[column.field] ??= {}) as Record<string, string>;
      value[column.locale] = cell;
      keyColumns.set(`${column.field}.${column.locale}`, text);
      return;
    }
    const { codec, kinds } = ITEM_COLUMNS[column.column];
    if (!kinds.includes(kind)) {
      issues.push({ code: 'cell_not_allowed_for_kind', path: [], row, column: text, params: { kind } });
      return;
    }
    const decoded = decodeCell(cell, codec);
```

**Number codec for the decimal comma** (l.200-203). Accept `^-?\d+,\d+$` only when the caller says the delimiter was `;` (pass it as an option from `readCsv`'s `delimiter`), and report a `decimalComma` notice:
```typescript
    case 'number': {
      const value = Number(cell);
      return NUMBER_PATTERN.test(cell) && Number.isFinite(value) ? { value } : { code: 'invalid_number' };
    }
```

**Flatten** (l.128-157). Add `expansion: 'default' | 'all' | 'none'` to `QuestionTableOptions` (l.110-115, with TSDoc in the same style). `default` keeps today's localized columns and adds `choices.<id>.label.<locale>`. The header for those is the union over questions, in first-seen order. `none` folds `name`/`short_name`/`info` into JSON cells. Every text cell passes through `neutraliseCell` (RESEARCH Code Examples "Bijective cell escape"). `encodeCell` (l.184-188) is the place for it:
```typescript
function encodeCell(value: unknown, codec: Codec): string {
  if (value === undefined) return '';
  if (codec === 'json') return JSON.stringify(value);
  return String(value);
}
```
**Module doc** (l.9-13) must gain the dotted-path, token and escape rules. The format's docs are the TSDoc until Phase 248 (RESEARCH Pattern 4).

**Keep dev-seed green:** `unflattenQuestionTable(rows, options)` stays document mode by default. `resolve-template.ts` l.146-150 calls it with no options:
```typescript
  const read = readCsv(readFileSync(absPath));
  if (!read.success) {
    throw new Error(`Failed to read question table at ${absPath}: ${CSV_READ_ERRORS[read.code]} (${read.code}).`);
  }
  return templateFromParse(absPath, unflattenQuestionTable(read.rows), externalIdPrefix);
```
Since `CSV_READ_ERRORS` (l.136-139) is keyed by `CsvReadErrorCode`, a new read code would need an entry there.

**Test analog** (`questionInterchangeTable.test.ts` l.14-57): the fixture loader, `dataOf`/`issuesOf`, `doc(...)`, `rowsOf(writeCsv(...))` and `semicolonLfCsv`. Add a `roundTrip` per expansion setting × every question type of `allQuestionTypes.v1.json`.

---

### `IC/parseQuestionImport.ts` (PATCH parse, new)

**Analog:** `IC/parseQuestionInterchange.ts` (174 lines, read in full).

**Imports** (l.1-17). Copy the shape: schema constants, `issuesFromZod`, `staticSettings`, `isPlainObject`, `import type` last, relative paths with no extension.

**Result and options types** (l.23-31). Mirror them as `QuestionImportParseResult` and `ParseQuestionImportOptions`, with `locales` plus anything the table needs (the delimiter for decimal commas):
```typescript
export type QuestionInterchangeParseResult =
  { success: true; data: QuestionInterchange } | { success: false; issues: Array<InterchangeIssue> };

export type ParseQuestionInterchangeOptions = {
  /** The locales a localized value may name. @defaultValue the codes of `staticSettings.supportedLocales` */
  locales?: ReadonlyArray<string>;
};
```

**Envelope first, then the strict body, then the cross-item checks** (l.47-72). Keep this order exactly, and keep `{ reportInput: true }` so `null_value` is told apart:
```typescript
  if (!isPlainObject(input)) return { success: false, issues: [{ code: 'not_an_object', path: [] }] };
  if (input.format !== QUESTION_INTERCHANGE_FORMAT)
    return { success: false, issues: [{ code: 'unsupported_format', path: ['format'] }] };
  ...
  const parsed = QuestionInterchangeSchema.safeParse(input, { reportInput: true });
  if (!parsed.success)
    return { success: false, issues: issuesFromZod(parsed.error.issues, INTERCHANGE_FORBIDDEN_KEYS) };
  const locales = new Set(options.locales ?? staticSettings.supportedLocales.map(({ code }) => code));
  const issues = [...localeIssues(parsed.data, locales), ...crossItemIssues(parsed.data)];
```
`localeIssues` (l.91-105) and `crossItemIssues` (l.107-139) are private. Export them, or move them to a shared internal module, so the patch parse reuses them unchanged (`duplicate_external_id` with `params.external_id`, RESEARCH Pitfall 12).

**Patch schema source** (`questionInterchange.schema.ts` l.141-161). Build from `QuestionObjectSchema` (not exported today) and `InterchangeCategorySchema` with `.partial()` and `external_id` kept required. Keep the `/* @__PURE__ */` prefix on every top-level construction (module doc l.10). Allow `#CLEAR` with `z.union([..., ClearTokenSchema])` only on the keys D-05 lists. The preflight (`choiceIssues` l.205-230) runs on the **merged** item in the planner, via `InterchangeQuestionSchema.safeParse(merged)`.

**Canonical form** (l.141-174). The patch must **not** drop empty strings the way `canonicalItem` does, because an empty cell never reaches here (table decode skips it). In JSON a `""` translation is an empty value: decide whether it means unchanged (recommended, consistent with the table) and test it.

**Test analog:** `parseQuestionInterchange.test.ts` (194 lines, same directory).

### `IC/questionInterchangeClear.ts` (new) and `IC/questionInterchangeErrors.ts` (mod)

**Analog:** `questionInterchangeErrors.ts` l.9-62 and l.80-86. One `as const` export with a TSDoc block, a derived type, and a type guard:
```typescript
export function isInterchangeErrorCode(value: unknown): value is InterchangeErrorCode {
  return typeof value === 'string' && (INTERCHANGE_ERROR_CODES as ReadonlyArray<string>).includes(value);
}
```
Add every new code to `INTERCHANGE_ERROR_CODES` **and** to the grouped list in the doc comment (l.10-18), for example a new "import" group. `importMessages.test.ts` iterates this array (UI-SPEC: a code without a message fails a test).

### `packages/app-shared/src/utils/csv.ts` (mod: tab)

**Analog:** itself l.8-12 and l.59-71. Adding `'\t'` to `DELIMITERS` widens `CsvDelimiter`. The writer is unchanged (it always writes `,`). `detectDelimiter` already picks the first delimiter outside quotes on the header row. The file-line copy needs `separatorTab` (UI-SPEC I3), keyed on `read.delimiter`.
```typescript
const DELIMITERS = [',', ';'] as const;
export type CsvDelimiter = (typeof DELIMITERS)[number];
```

---

### `IMP/planQuestionImport.ts` (pure planner, new)

**Analog:** `lib/admin/questions/semanticDiff.ts` (180 lines, read in full).

**Imports** (l.1-4). Use `#lib/...` aliases with `.ts` extensions, app-shared types via `import type`:
```typescript
import { CHOICE_TYPES, TYPE_SETTING_KEYS } from '#lib/admin/questions/questionForm.ts';
import { sameIdList, withUnofferedTypes } from '#lib/admin/questions/scopeFields.ts';
import type { AdminChoice, AdminQuestionCategoryRow, AdminQuestionEditorRow } from '@openvaa/app-shared';
import type { FormChoice, QuestionFormModel, QuestionType } from '#lib/admin/questions/questionForm.ts';
```
Every import must be browser- and Node-safe: no `$app/*`, no `#lib/server/*`, no Supabase client. The server action imports this module too.

**Module doc, then an input interface with a TSDoc line per field** (l.6-8, l.46-59):
```typescript
export interface SemanticDiffInput {
  /** The question as stored. */
  stored: AdminQuestionEditorRow;
  /** The category type of the stored question's category. */
  storedCategoryType: CategoryType;
  /** The form's contents. */
  model: QuestionFormModel;
  ...
  /** The project's locales. */
  locales: ReadonlyArray<string>;
```
→ `PlanQuestionImportInput { patch; stored: { categories; questions } (interchange form + updated_at + ids); counts; locales; defaultLocale; delimiter? }`.

**Discriminated result union with codes, never text** (l.35-43). Model `ImportRowOutcome = { outcome: 'create' | 'update' | 'unchanged' | 'error'; … }` and notices as `{ code, params }`, the same shape:
```typescript
export type SemanticChange =
  | { code: 'type'; from: QuestionType; to: QuestionType }
  | { code: 'categoryType'; from: CategoryType; to: CategoryType }
  | { code: 'choiceLabel'; position: number; id: string | number; label: Record<string, string> | string }
  ...
```

**Reuse, not re-derive:**
- Semantic changes: build a `QuestionFormModel` from the merged row with `rowToFormModel(row, { locales, defaultLocale })` (`questionForm.ts` l.236-290), then call `semanticDiff({ stored, storedCategoryType, model, targetCategoryType, locales, defaultLocale })`. `needsConfirmation(changes, answerTotal)` (l.118-120) decides the acknowledgement set, so `null` counts also ask. The stored side must be an `AdminQuestionEditorRow` (uuid `category_id`, `election_ids`): map interchange external ids back through the scope maps, or adapt the stored row once.
- Readiness for D-02/D-03: `questionReadiness(question, locales)` and `categoryReadiness(category, questions, locales)` (`readiness.ts` l.45-80). `categoryReadiness` skips draft questions (l.75-77), which matches "how many questions it makes public".
- Order keys for D-04: `keyBetween(lastKey, undefined)` (`orderKeys.ts` l.22-36) gives `last + 1` and `0` in an empty list. Chain it in file order for several new rows. It returns `undefined` on a too-narrow gap, so handle that.
- Scope equality: `sameIdList` (`scopeFields.ts` l.29-33), where `null` and `[]` mean the same thing.

**Stable sort by a code order** (l.103-109), when rows or notices need a fixed order:
```typescript
  return changes
    .map((change, index) => ({ change, index }))
    .sort(
      (a, b) =>
        SEMANTIC_CHANGE_ORDER.indexOf(a.change.code) - SEMANTIC_CHANGE_ORDER.indexOf(b.change.code) || a.index - b.index
    )
    .map(({ change }) => change);
```

**Test analog:** `semanticDiff.test.ts` (316 lines). Add the property test over `allQuestionTypes.v1.json` × the three expansion settings (export → import = all `unchanged`, zero commit items).

### `IMP/mergeItem.ts` (merge, new)

**Analog for the localized merge:** `lib/admin/contestants/localizedField.ts` l.18-29:
```typescript
export function mergeLocalizedField(
  stored: LocalizedString | null,
  submitted: Readonly<Record<string, string>>,
  locales: ReadonlyArray<string>
): LocalizedString | null {
  return normalizeLocalizedName({
    ...stored,
    ...Object.fromEntries(
      locales.filter((locale) => Object.hasOwn(submitted, locale)).map((locale) => [locale, submitted[locale]])
    )
  });
}
```
Its "submitted for locale" filter is the per-locale merge. A `'#CLEAR'` locale value becomes a deletion before the merge. Check what `normalizeLocalizedName` does with `''`. Locales outside the project are kept from `stored`, which is the 245 rule.

**Analog for the key-wise `custom_data` merge:** `questionForm.ts` `customDataPatch` / `applyCustomDataPatch` (l.368-400): `{ ...stored, ...set }` minus `remove`. Import has no `remove` (D-05: no token inside `custom_data`/`settings`).

**Choice identity:** `semanticDiff.ts` `sameId` l.166-168 (`typeof a === typeof b && Object.is(a, b)`), and the schema's `JSON.stringify(id)` key (`questionInterchange.schema.ts` l.215-220). Dotted columns match by `String(id)` and take the type from the stored or cell choice (RESEARCH Pitfall 5).

### `IMP/fieldChanges.ts` (field-level before/after, new)

**Analog:** `semanticDiff.ts` `choiceChanges` l.123-148 (walk the target in order, find the stored entry by id, push only differences) and `labelChanged` l.151-163 (per-locale comparison of a label map, plain-string stored label read in the default locale):
```typescript
  const before: Record<string, string> = typeof stored === 'string' ? { [defaultLocale]: stored } : stored;
  return locales.some((locale) => {
    if (!Object.hasOwn(choice.label, locale)) return false;
```
Output one entry per changed path (`{ field, locale?, choiceId?, path?, before, after, cleared? }`). `ImportChangeTable` words it with `changes.fieldLocale`, `changes.choiceLabel`, `changes.choiceValue` and `changes.path` (UI-SPEC I5).

### `IMP/questionSafety.ts` (voter-safety rules, extracted)

**Source to extract from:** `questionForm.ts` `choiceErrors` l.448-479 and `settingErrors` l.488-500. Move only the voter-safety subset (RESEARCH Pitfall 3) into a function over plain values: `choiceValueMissing`, `scaleFlat`, `rankingIdsNotText`, `minAboveMax`, `rangeEmpty`. Make `questionForm.ts` call it so the editor and the import share one rule:
```typescript
  if (ordinal && values.length >= 2 && values.length === model.choices.length && values.every((v) => v === values[0]))
    errors.push({ field: 'choices', code: 'scaleFlat' });
  if (model.type === 'preferenceOrder' && !errors.some(({ field }) => field === 'choices')) {
    const positions = model.choices.flatMap((choice, index) => (typeof choice.id === 'string' ? [] : [index + 1]));
```
```typescript
  if (lower !== undefined && upper !== undefined) {
    if (lower > upper) errors.push({ field: `settings:${rule.lower}`, code: 'minAboveMax' });
    else if (lower === upper && type === 'number') errors.push({ field: `settings:${rule.lower}`, code: 'rangeEmpty' });
  }
```
Do **not** move `nameMissing`, `unknownScope` (`FORM_ENTITY_TYPES` is candidate/organization only, `scopeFields.ts` l.6) or `tooLong`. `questionForm.test.ts` (640 lines) must stay green unchanged.

### `IMP/closestExternalId.ts` (new)

**Shape analog:** `externalId.ts` l.1-50: a module doc, one exported constant with a TSDoc, one exported function with `@param`/`@returns`, and a private helper. The algorithm has no analog: OSA distance, case-insensitive, threshold `max(2, ⌊len/4⌋)` (RESEARCH Don't Hand-Roll). Test analog: `externalId.test.ts` (63 lines), plus the `econmy`/`economy` case.

### `IMP/readImportFile.ts` and `IMP/writeExportFile.ts` (file I/O, new)

**Read analog:** `resolve-template.ts` `loadQuestionTable` l.145-151 (`readCsv` → on failure the code → `unflattenQuestionTable`). In the browser: `new Uint8Array(await file.arrayBuffer())`, the size and row caps first (UI-SPEC Q-06: 5 MB, 5,000 rows), the extension/MIME allow-list, then `readCsv` or `JSON.parse` (a parse error maps to `not_an_object` or a file-level error). Return the delimiter for the file line and the decimal-comma rule.

**Write analog:** `writeCsv(rows)` (`csv.ts` l.26-29) returns BOM-prefixed UTF-8 bytes. Wrap it in `new Blob([bytes], { type: 'text/csv;charset=utf-8' })`. There is no Blob/`<a download>` helper in `apps/frontend/src` (grep for `createObjectURL` and `download=` finds none outside tests), so write a small helper here (create the URL, click, revoke) and unit-test it with a jsdom `URL.createObjectURL` stub.

**File name** (UI-SPEC X4): `{project}-questions-{YYYY-MM-DD}.{ext}`, a pure function with its own test.

### `IMP/importMessages.ts` (code → key + params, new)

**Analog 1:** `questionFormMessages.ts` l.13-22. A key built from the code, and a `language` param turned into the language's name:
```typescript
export function questionFormErrorMessage(
  error: QuestionFormError,
  t: (key: TranslationKey, params?: Record<string, unknown>) => string,
  localeNames: Readonly<Record<string, string>>
): string {
  const key: TranslationKey = `adminApp.questions.editor.errors.${error.code}`;
  if (!error.params) return t(key);
  const { language, ...rest } = error.params;
  return t(key, language === undefined ? rest : { ...rest, language: localeNames[language] ?? language });
}
```
→ `adminApp.import.issues.${issue.code}`, with explicit per-code param renames (`external_id` → `id`, `ragged_row`'s `actual` → `count`, RESEARCH Pitfall 12), wrapped in `issue.atColumn` / `issue.atPath`.

**Analog 2:** `questionRefusals.ts` l.19-36, an exhaustive `switch` with a `never` default, for commit refusals → `commit.refusedAnswers | refusedInvalid | refusedForbidden | failed`:
```typescript
    default: {
      const unknownRefusal: never = refusal;
      throw new Error(`Not a question refusal: ${typeof unknownRefusal}`);
    }
```
**Readiness reasons** for `not_ready`: `readinessReasonList(reasons, { t, locale, localeNames, questionName })` (`readinessMessages.ts` l.57-62).

**Test analog:** `questionFormMessages.test.ts` (37 lines; `t` returns key + JSON params). Add `it.each(INTERCHANGE_ERROR_CODES)` asserting that every code's key exists in `messages/en/adminApp.import.json` (UI-SPEC "Axe and E2E Contract").

---

### `IMP/components/*.svelte` (component quartets)

**Analog:** `lib/admin/questions/components/SemanticChanges.svelte` + `.type.ts` + `.svelte.test.ts` (read in full).

**Component doc** (l.1-22): `<!--@component`, `# Title`, behaviour bullets, `### Properties`, `### Usage`.

**Context rule** (l.36-38), copied verbatim, comment included:
```svelte
  // `t` is a stable reference; `locale` is a reactive accessor and is read as `ctx.locale`.
  const ctx = getAppContext();
  const { t } = ctx;
```
**Rest props and class merge** (l.34, l.107): `let { changes, ...restProps }: SemanticChangesProps = $props();` … `<ul {...concatClass(restProps, 'list-disc ps-lg gap-xs flex flex-col')}>`.

**Type file** (`SemanticChanges.type.ts`): `SvelteHTMLElements['<root>'] & { /** TSDoc */ prop: … }`.

**Barrel**: the same `export { default as X } from './X.svelte'; export * from './X.type';` pairs as `lib/admin/questions/components/index.ts`.

**Unit test scaffold** (`SemanticChanges.svelte.test.ts` l.1-59): a module-doc paragraph that states every behaviour asserted, the fake `t`, `vi.mock('#lib/contexts/app/index.ts')` with a `get locale()`, `vi.mock('#lib/contexts/component/index.ts')`, the `@openvaa/app-shared` partial mock for `supportedLocales`, `await import('./X.svelte')`, and `mount`/`flushSync`/`teardown`. Dialog components add `polyfillDialogs` from `#lib/components/modal/dialogPlatform.testUtils.ts` (`AdminDialog.svelte.test.ts` l.7, l.39-46). Every state calls `expectNoAxeViolations` from `#lib/testing/axe.ts`.

**Reused presentational pieces:**
- `SemanticChanges` (Needs-acknowledgement rows) and `t('adminApp.questions.editor.confirm.counts', …)` (UI-SPEC T-6).
- Warning/notice line (`QuestionCategorySection.svelte`, quoted in 246-PATTERNS):
  ```svelte
  <p id="{id}-readiness" class="small-info gap-xs flex items-start">
    <Icon name="warning" size="sm" class="text-warning" aria-hidden="true" />
  ```
  The UI-SPEC uses `text-error` for errors and `info`/`text-secondary` for notices.
- `displayName(name, ctx.locale, defaultLocale)` (`labels.ts` l.44-49) for row titles.

### `ImportDialog.svelte` and `ExportDialog.svelte` (dialogs)

**Dialog analog:** `AdminDialog.svelte` (186 lines) and its use on the list page l.1134-1150. Props to use: `title`, `confirmLabel`, `onConfirm` (returns a promise to hold open; a string is a refusal shown in the kit banner), `confirmDisabled` + `confirmDisabledReasonId`, `pending`, `error`, `autofocusId`, `confirmTestId`, `boxClass` through rest props, and the `actions` snippet for the result step's single Close:
```svelte
  <!-- bind: keep — notDeletableDialog is a $state single ref; opened from the Delete category of a category that holds questions -->
  <AdminDialog
    bind:this={notDeletableDialog}
    title={t('adminApp.questions.delete.categoryBlockedTitle', { category: pendingCategoryDelete?.name ?? '' })}
    data-testid="admin-questions-category-not-deletable">
    <p>…</p>
    {#snippet actions()}
      <div class="flex w-full flex-col items-center">
        <Button type="button" variant="main" text={t('common.close')}
          onclick={() => notDeletableDialog?.closeModal()} data-testid="admin-questions-category-not-deletable-close" />
      </div>
    {/snippet}
  </AdminDialog>
```
`onConfirm` closes the dialog on any non-string result (`AdminDialog.svelte` l.137-138). The Import dialog's Check file and Import changes steps must therefore **not** resolve to `void` while the dialog should stay open. Either drive the steps with `pending` plus the `actions` snippet, or return a step change through `onConfirm` and keep it open by design. The planner decides and tests both paths.

**Programmatic action calls** (`R/questions/+page.svelte` l.300-309):
```typescript
  async function postAction(action: string, fields: Record<string, string>): Promise<ActionResult | null> {
    const body = new FormData();
    for (const [key, value] of Object.entries(fields)) body.set(key, value);
    try {
      const response = await fetch(`?/${action}`, { method: 'POST', body, headers: { 'x-sveltekit-action': 'true' } });
      return deserialize(await response.text());
    } catch {
      return null;
    }
  }
```
Outcome handling (`confirmCategory` l.276-297): check `result.type !== 'success' || result.data?.type !== '<ok>'`, map the refusal to a key, `await invalidateAll(); await tick();` and set the page `status`. The dialog lives in `IMP/components`, so either pass `postAction` in as a prop or import `deserialize` from `$app/forms` in the component (mock it in tests, as `CategoryForm.svelte.test.ts` mocks `$app/forms`). Measure the payload before posting (RESEARCH Pitfall 2).

**Form controls (kit only):**
- `RadioGroup` (`#lib/components/input/index.ts`), as in `CategoryForm.svelte` l.327-340: `id`, `legend`, `name`, `options`, `bind:selected`, `radioProps={(value) => ({ id: … })}`, and a per-option `{#snippet option(value)}` hint.
- `FormField kind="select"`, as in `LanguageSelector.svelte` l.31-41: `label`, `hint`, `bind:value`, `<option>` children.
- `FormField kind="file"`, as in `R/contestants/[entityType=servedEntityType]/[entityId=uuid]/+page.svelte` l.274-281: `label`, `name`, `required`, `accept={…join(',')}`, `data-testid`.
- `FormField kind="checkbox"`, as in `QuestionForm.svelte` l.801-808: `id`, `label`, `name`, `checked`, `hint`, `data-testid`.

---

### `R/questions/+page.server.ts` (actions `exportQuestions`, `checkImport`, `commitImport`)

**Analog:** the `reorder` action l.165-189, plus the module doc l.1-25 (which lists every reply of every action, so add a paragraph per new action):
```typescript
  reorder: adminFormAction(async (_event, form, writer) => {
    const order = reorderPayloadOf(form.get('order'));
    if (!order) return fail(400, { type: 'invalid' as const });
    const outcome = await writer.reorderQuestions(order);
    if (outcome.type === 'saved') return { type: 'reordered' as const };
    if (outcome.type === 'stale') return fail(409, { type: 'stale' as const });
    if (outcome.type === 'forbidden') return forbidden();
    if (outcome.type === 'invalid') return fail(400, { type: 'invalid' as const });
    log.error(`${LOG_PREFIX} An action did not complete.`, { call: 'reorder' });
    return fail(500, { type: 'failed' as const });
  })
```
**JSON field parser** (l.178-189, `reorderPayloadOf`): `typeof value !== 'string'` → null, `JSON.parse` in try/catch → null, `Schema.safeParse` → data or null. Copy it as `importPayloadOf(form.get('payload'))`, where the schema is the patch schema from `parseQuestionImport` plus evidence and acknowledged ids.

**Re-read then plan.** The load's parallel read (l.74-79), `Promise.all([writer.readQuestionManagement(), writer.questionAnswerCounts(), readScopeChoices({ fetch, locals })])`, becomes `Promise.all([writer.readQuestionInterchangeRows(), writer.questionAnswerCounts(), <scope external-id maps>])`, followed by `planQuestionImport(...)`. `LOCALES` is the module constant `projectLocales()` (l.51). Fixed-text failures come from `#lib/server/admin/actionFailures.ts` (`badInput`, `forbidden`, `internalError(LOG_PREFIX, call)`).

**Test analog:** `page.server.test.ts` mocks l.14-60 (add `readQuestionInterchangeRows`, `importQuestions` to `createAdminWriter`'s fake) and the reorder block l.540-592: the gate-before-read test (`order.push('gate')`), the `it.each` malformed-input table (assert `not.toHaveBeenCalled()` on the writer), and the outcome → status `it.each` (`['stale', 409, { type: 'stale' }]`, `['forbidden', 403, {}]`, `['failure', 500, { type: 'failed' }]`).

### `R/questions/+page.svelte` (toolbar + dialogs)

**Toolbar analog** (l.882-906). Insert Import and Export after Add category and before Reorder, in the normal-mode branch only (the reorder branch l.818-880 gets nothing). Copy the disabled-with-reason pattern of Reorder for Export with no category:
```svelte
          <Button
            id={reorderButtonId}
            type="button"
            icon="sort"
            class="w-auto"
            text={t('adminApp.questions.actions.reorder')}
            disabled={filtered}
            disabledReasonId={filtered ? reorderReasonId : undefined}
            onclick={enterReorder}
            data-testid="admin-questions-reorder" />
          {#if filtered}
            <p id={reorderReasonId} class="small-info">{t('adminApp.questions.reorder.filtersActive')}</p>
          {/if}
```
Ids derive from `$props.id()` (l.152-153). The page banner is `status = { text, error: false }` into `StatusBanner mode="live"` `admin-questions-status` (l.791-795). Each dialog gets a `<!-- bind: keep — … -->` line above `bind:this` (l.1071, l.1134).

### `supabaseAdminWriter.ts` — `readQuestionInterchangeRows`, `importQuestions`

**Read analog:** `readQuestionManagement` l.1045-1078 (`fetchAllRows` × 2 in `Promise.all`, `scopedFrom`, `.order('sort_order', { nullsFirst: false }).order('id')`, `pageSize: staticSettings.dataAdapter.pageSize`, `reportRpcFailure(..., 'read')` in the catch, a strict zod `safeParse` → `reportAnswerFailure`). Its doc line on versions (l.1042) must be repeated: "`updated_at` … exactly as PostgREST delivered it, never passed through `Date`."
```typescript
        fetchAllRows<unknown>(
          (from, to) =>
            this.scopedFrom('question_categories')
              .select(ADMIN_QUESTION_CATEGORY_COLUMNS)
              .order('sort_order', { nullsFirst: false })
              .order('id')
              .range(from, to),
          { pageSize: staticSettings.dataAdapter.pageSize, label: 'readQuestionManagement' }
        ),
```
Columns: add an interchange row schema in `questionAdmin.schema.ts` beside `AdminQuestionEditorRowSchema` (l.80-84) that carries every `StoredQuestionCategoryRow`/`StoredQuestionRow` column (`fromStoredRows.ts` l.11-38: `color`, `image`, `subtype`, `custom_data`, `settings`, `election_rounds`, `entity_type`, …) plus `updated_at`, and derive the select string the same way (l.110-116):
```typescript
export const ADMIN_QUESTION_EDITOR_COLUMNS = Object.keys(AdminQuestionEditorRowSchema.shape).join(',');
```

**RPC write analog:** `reorderQuestions` l.1458-1482. Wrap `this.supabase.rpc('admin_import_questions', { p_project_id: this.projectId, p_data, p_versions })` in try/catch → `reportRpcFailure(…, 'threw')`, then map SQLSTATEs with `isRefusal`. Use `saveQuestion`'s mapping (l.1406-1412) for the question-specific codes:
```typescript
    if (error) {
      if (isRefusal(error, 'entityChanged')) return { type: 'changed' };
      reportRpcFailure('questions.update', error.code);
      if (isRefusal(error, 'answersInvalidated')) return { type: 'answers' };
      if (isRefusal(error, 'forbidden')) return { type: 'forbidden' };
      if (isInvalidQuestionWrite(error)) return { type: 'invalid' };
      return { type: 'failure' };
    }
```
`isInvalidQuestionWrite` (l.1737-1739) already covers P0001/23514/22023. Parse the returned `jsonb` counts with a strict zod schema.

**Outcome types** go beside l.265-348, each with a one-line TSDoc (`QuestionInterchangeRowsOutcome`, `ImportQuestionsOutcome`). Re-export them in `lib/api/adminWriter.ts` l.5-27 in alphabetical position, and extend the class doc bullet "Question management: …" (l.385).

**Test analog:** `supabaseAdminWriter.test.ts` `describe('reorderQuestions')` (`it.each([['OV007','changed'],['OV012','answers'],['42501','forbidden'],['22023','invalid']])` + the `withCapturedLogs` failure test) and the microsecond `VERSION` constants of `describe('question management')`.

### `apps/supabase/supabase/migrations/00039_admin_import_questions.sql` (+ schema copy, pgTAP 84)

**Analog:** `00036_admin_reorder_questions.sql` (read l.1-80) and its current schema copy `505-question-rpcs.sql` l.134-358.

**Header** (00036 l.1-7): one dashed box with `WHAT IT ADDS.` / `WHAT IT LEAVES.`. Then a per-function box (l.9-26) listing the payload shape, **every** refusal with its SQLSTATE ("every one raised before the first write"), the locking, the version rule and the invoker-rights rationale. Write the comments in the present tense only (comment hygiene; 246-PATTERNS flagged a historical sentence in this very header).

**Function skeleton** (00036 l.27-43):
```sql
CREATE OR REPLACE FUNCTION public.admin_reorder_questions (p_project_id uuid, p_order jsonb) RETURNS void LANGUAGE plpgsql VOLATILE SECURITY INVOKER
SET
  search_path = '' AS $$
DECLARE
  ...
BEGIN
  IF NOT COALESCE(public.user_can('project', p_project_id, 'project.edit_questions'), false) THEN
    RAISE EXCEPTION 'admin_reorder_questions: not allowed' USING ERRCODE = '42501';
  END IF;

  IF p_order IS NULL OR jsonb_typeof(p_order) <> 'array' THEN
    RAISE EXCEPTION 'admin_reorder_questions: the order must be a JSON array' USING ERRCODE = '22023';
  END IF;
```
**Shape checks with `EXISTS (SELECT 1 FROM jsonb_array_elements(...) WHERE jsonb_typeof(...) …)`** (l.44-60). Use them for the collection whitelist (`jsonb_object_keys(p_data)` ⊆ `{question_categories, questions}`), for refusing `project_id`/`id`/`image`/`updated_at` keys, and for `category`/scope refs that are not `{"external_id": text}`.

**uuid cast guard** (l.62-75): `BEGIN … EXCEPTION WHEN invalid_text_representation THEN RAISE … '22023'; END;`.

**Locks** (l.77-78), verbatim:
```sql
  PERFORM 1 FROM public.question_categories WHERE project_id = p_project_id ORDER BY id FOR UPDATE;
  PERFORM 1 FROM public.questions WHERE project_id = p_project_id ORDER BY id FOR UPDATE;
```
**Version compare:** `updated_at` as `timestamptz` from the exact PostgREST string, raise `OV007` (the writer already maps it to `changed`; `refusalCodes.ts` l.9 documents OV007 for `enforce_row_version`. Add a clause naming `admin_import_questions`). Then stamp `project_id` and `RETURN public.bulk_import(v_stamped)`. `bulk_import` (`501-bulk-operations.sql` l.233) is `SECURITY INVOKER` and processes `question_categories` before `questions` (l.264-269), so auto-created categories resolve in the same call.

**Grants** (505 l.352-358, the formatter's layout):
```sql
REVOKE ALL ON FUNCTION public.admin_reorder_questions (uuid, jsonb, jsonb)
FROM
  PUBLIC,
  anon;

GRANT
EXECUTE ON FUNCTION public.admin_reorder_questions (uuid, jsonb, jsonb) TO authenticated;
```
**Schema copy:** append the byte-identical function text to `505-question-rpcs.sql` and add its index line (`check:schema-equivalence`). **Manifest:** append `{ "file": "00039_admin_import_questions.sql", "sha256": "…" }` after the 00038 object. **Gate:** add `admin_import_questions: 'requires p_project_id'` to `scripts/assert-project-scoped-queries.mjs` beside l.326-327, with the doc paragraph in the style of l.298-305. If the optional `admin_question_answers_fit` (RESEARCH Open Question 1) is built, give it the same treatment and model it on `admin_question_answer_counts` (505 l.87-132: `LANGUAGE sql STABLE SECURITY INVOKER`, returns no row, never raises, to a caller without the permission).

**pgTAP 84 analog** (`83-admin-reorder-questions.test.sql` l.1-40): a behaviour paragraph, a "Depends on:" list, `BEGIN; SET search_path = public, extensions; DROP TABLE IF EXISTS __tcache__; SELECT plan (N); SELECT create_test_data ();`, the `pg_temp.n` fixture-name function that raises on unknown names, `to_regprocedure` guards so assertions fail individually before the function exists, `pg_temp.sqlstate_as`, and one description prefix (`IMPORT: `). Cases: 42501, 22023 shapes, the collection whitelist, `project_id`/uuid refusal, OV007 on a changed version and on a create whose external id now exists, a later failing row leaving no auto-created category (all-or-nothing), and the project stamp.

---

### `apps/frontend/messages/<locale>/adminApp.import.json` (7 files)

**Analog:** `messages/en/adminApp.questions.json`. One top-level key holding nested objects, and plurals in the inlang array form:
```json
{
  "adminApp.questions": {
    "title": "Questions",
    "list": {
      "total": [
        {
          "declarations": ["input count", "input categories"],
          "selectors": ["count", "categories"],
          "match": {
            "count=1, categories=1": "1 question in 1 category",
            "count=*, categories=1": "{count} questions in 1 category",
```
Single-selector form (`publish.categoryBody`): `"declarations": ["input count"], "selectors": ["count"], "match": { "count=0": …, "count=1": …, "count=*": … }`. Register the file in `apps/frontend/project.inlang/settings.json` beside l.21-22 (`"./messages/{locale}/adminApp.import.json"`, alphabetical: before `adminApp.jobs`). Then regenerate `translationKey.ts` and run `yarn assert:i18n-catalog-namespaces`.

### `lib/components/icon/icons.ts` + `svg/material/upload.ts`

**Analog:** `download: ['material', 'download']` (l.36) and `svg/material/download.ts`. Source the file as the header l.1-20 describes (marella round set, `export default '<path…>';`). Add `upload: ['material', 'upload']` in alphabetical position.

### E2E: fixture, data, spec

- **Page object:** `createAdminQuestionEditorPage` (fixture l.1356-1562) shows the shape: `goto…`, `expectLoaded` with `TIMEOUTS.slowPage`, locators by test id. Write `createAdminQuestionImportDialog(page)` with `chooseFile(path | {name, mimeType, buffer})` (Playwright `setInputFiles`), `summary(key)`, `section(key)`, `row(externalId)`, `commit()`, and register it in `test.extend` beside `adminQuestionEditor` (l.204-205). Document every new step in the fixture surface doc (l.1-46).
- **Behind-the-preview write (D-12):** reuse `bumpQuestionVersion(id)` (l.847) and `bumpCategoryVersion(id)` (l.769).
- **Answered base question (D-07):** `baseAnsweredQuestion()` (l.618) and `baseAnsweredQuestionOfType(type)` (l.647). Preview only, never commit (RESEARCH Pitfall 11).
- **Owned rows:** every fixture external id starts with `OWNED_PREFIX = 'test-e2e-admin-questions-'` (`adminQuestionsData.ts` l.15), so `removeOwnedRows` (fixture l.466-470, `bulkDelete({ questions: { prefix: OWNED_PREFIX } })`) clears them. Check that the category pre-clear covers auto-created categories, through `markedCategoryIds`/`deleteCategoriesWithQuestions` (l.247-283).
- **Test ids:** `IMPORT_TEST_IDS` / `EXPORT_TEST_IDS` as `Object.freeze({...})` copies of the UI-SPEC Locator Contract, in the style of `EDITOR_TEST_IDS` (l.100+).
- **Scans:** `declareLightAndDarkScans({ name, routeId: 'AdminAppQuestions', contentTestId, open, reach, proveReach }, test)` (spec l.1015-1052), five states per the UI-SPEC.

### Phase scripts (`247-question-import-and-export/scripts/`)

Copy `246-question-editor/scripts/{e2e-hold.sh,applied-gate.sh,measure.mjs,project-pins.mjs,voter-grep.mjs}`. In `e2e-hold.sh`, retarget the evidence file (`../evidence/246-applied-versions.txt` → `247-…`) and nothing else. Its guards (worktree check, plain run name, fresh run dir, exit codes 2/3) stay as they are.

## Shared Patterns

### Admin gate on every action
**Source:** `lib/server/admin/requireAdminAction.ts` `adminFormAction`. Usage: `R/questions/+page.server.ts` l.165.
**Apply to:** `exportQuestions`, `checkImport`, `commitImport`.
```typescript
  reorder: adminFormAction(async (_event, form, writer) => {
```
The gate runs before the form is read and supplies the writer on the admin's own session. Never build a service-role client.

### Fixed-text failures, never DB text
**Source:** `lib/server/admin/actionFailures.ts` (`badInput`, `forbidden`, `internalError(LOG_PREFIX, call)`), `LOG_PREFIX = '[Admin App questions]'` (`+page.server.ts` l.48). On the writer side, `reportRpcFailure(call, code)` (`supabaseAdminWriter.ts` l.1666-1668) logs the SQLSTATE only.
**Apply to:** all three actions and both writer methods. A refusal reaches the page as a code; `importMessages.ts` picks the key.

### Refusal by SQLSTATE
**Source:** `refusalCodes.ts` `isRefusal(error, reason)` l.43-45; `REFUSAL_CODES` l.19-35 (`entityChanged: 'OV007'`, `answersInvalidated: 'OV012'`, `forbidden: '42501'`, `invalid: '22023'`).
**Apply to:** `importQuestions`, mapped as in `saveQuestion` l.1406-1412.

### Version string discipline
**Source:** `supabaseAdminWriter.ts` doc l.1042 ("exactly as PostgREST delivered it, never passed through `Date`").
**Apply to:** the evidence `{ kind, external_id, updated_at | null }`, the RPC compare (cast the text to `timestamptz` in SQL), and test constants with microseconds.

### Project scoping
**Source:** `this.scopedFrom('<table>')` for every table read; `p_project_id: this.projectId` for RPCs (`questionAnswerCounts` l.1085, `reorderQuestions` l.1464-1465). `assert:project-scoped-queries` checks both.
**Apply to:** `readQuestionInterchangeRows`, `importQuestions`, and any scope external-id read.

### One rule, two sides
**Source:** `semanticDiff.ts` module doc l.6-8 ("The browser runs the diff … and the server runs it again against the question it re-reads").
**Apply to:** `planQuestionImport`, `mergeItem`, `questionSafety`, readiness and semantic checks. These are pure modules imported by both the dialog and the actions, with no second implementation (RESEARCH Anti-Patterns).

### Codes, not text, in pure modules
**Source:** `readiness.ts` module doc l.5-9 ("Reasons are codes, never text: the page maps them to its messages"); `InterchangeIssue` (`questionInterchangeErrors.ts` l.72-78).
**Apply to:** every planner output (issues, notices, changes). Words come from `importMessages.ts` in the component only.

### Svelte context + bind comments
**Source:** `SemanticChanges.svelte` l.36-38; `R/questions/+page.svelte` `<!-- bind: keep — … -->` above every `bind:this` (l.1071, l.1108, l.1120, l.1134).
**Apply to:** all five new components and the page.

### Kit-only markup
**Source:** `scripts/assert-admin-kit-markup.mjs` (no raw `<button>`, `<select>`, `<textarea>`, non-hidden `<input>`, `<dialog>`, `btn` classes or non-semantic colours under `routes/admin/**`, `lib/admin/**`). `<details>`, `<table>` and `<dl>` are allowed (UI-SPEC T-2).
**Apply to:** `IMP/components/**` and the page changes.

### Bundle isolation
**Source:** `@openvaa/app-shared` per-module build with `/* @__PURE__ */` top-level schema constructions (`questionInterchange.schema.ts` l.10). `measure.mjs` (246 scripts) checks the voter and admin chunks.
**Apply to:** every new interchange module (pure-marked top-level values) and the XLSX libraries (`await import('read-excel-file/browser')` inside the branch only). Record `measure.mjs` before and after.

### Comment hygiene
No `D-NN`, plan or `.planning` references and no history in comments under `apps/ packages/ tests/`. The new migration header and the format's TSDoc describe present behaviour only.

## No Analog Found

| File / concern | Role | Data Flow | Reason |
|---|---|---|---|
| `IMP/closestExternalId.ts` edit distance | utility | transform | No string-distance code in the tree. Use RESEARCH Don't Hand-Roll (OSA, threshold `max(2, ⌊len/4⌋)`); only the file shape comes from `externalId.ts` |
| Blob download helper in `IMP/writeExportFile.ts` | utility | file-I/O | No `createObjectURL`/`<a download>` code in `apps/frontend/src`. Write a small helper and stub `URL.createObjectURL` in jsdom |
| `IMP/xlsx.ts` (XLSX plan) | utility | file-I/O | No spreadsheet library in the repo. Use RESEARCH Code Examples (`read-excel-file/browser` `readSheet(file, { trim: false })`, `write-excel-file/browser` with `type: String`); tests need `worker: false` or the single-thread entry |
| Dotted-path column parse (`choices.<id>.label.<loc>`, `custom_data.*`) | codec | transform | The table form only knows `<field>.<locale>`. Use RESEARCH Pitfall 6 (parse from the right; never expand arrays; keep `.`-bearing keys in the JSON cell) |
| Version check over a batch of rows in one RPC | RPC | CRUD | `admin_reorder_questions` locks and compares a **set**, not per-row versions, and `enforce_row_version` guards single-row UPDATEs only. Use RESEARCH Pattern 6 |
| Payload-size guard against the 512 KB body limit | utility | request-response | No action posts large bodies today. Use RESEARCH Pitfall 2 (measure `JSON.stringify(payload).length` in the browser; one new key) |

## Metadata

**Analog search scope:** `packages/app-shared/src/{data/interchange,data/schemas,utils}/**`, `packages/dev-seed/src/cli/resolve-template.ts`, `apps/frontend/src/lib/admin/{questions,components/dialog,contestants}/**`, `apps/frontend/src/routes/admin/(protected)/{questions,contestants}/**`, `apps/frontend/src/lib/api/{adminWriter.ts,adapters/supabase/{adminWriter,utils}}/**`, `apps/frontend/src/lib/components/icon/**`, `apps/frontend/messages/en/`, `apps/frontend/project.inlang/settings.json`, `apps/supabase/supabase/{migrations,schema/501-bulk-operations.sql,schema/505-question-rpcs.sql,tests/database,migrations.manifest.json}`, `scripts/assert-project-scoped-queries.mjs`, `tests/tests/{fixtures/admin,utils,specs/admin}/admin*`, `.planning/.../246-question-editor/scripts/`
**Files read or grepped:** 41
**Pattern extraction date:** 2026-12-15
