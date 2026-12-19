---
phase: 244-question-interchange-format
plan: 03
subsystem: app-shared / question interchange table form and CSV
tags: [csv, interchange, table, import, export, bundle, IO-01]
requires:
  - "244-01: the interchange module, its error codes and the shared fixture"
  - "244-02: applied-gate.sh and migration 00029"
provides:
  - "packages/app-shared/src/utils/csv.ts: readCsv (coded results) / writeCsv, exported from the package root"
  - "packages/app-shared/src/data/interchange/questionInterchangeTable.ts: flattenQuestionTable / unflattenQuestionTable"
  - "package-root export of ./data/interchange (the voter bundle does not carry it)"
  - "fixture custom_data in the XC-55 locale-keyed record-of-lists shape"
affects: [244-04 (dev-seed .csv loading through the table form), 247 (CSV/XLSX import and export, IO-03 formula neutralisation in csv.ts)]
tech-stack:
  added: []
  patterns:
    - "Codes-only CSV reader result ({ success, rows, delimiter } | { success: false, code }) with a thin CLI adapter that words the codes"
    - "Table issues carry row (1-based data row) and column (header text); parse issues are mapped back by path"
    - "Tree-shakeable zod: /* @__PURE__ */ on every top-level construction and its argument calls, no top-level object spreads"
key-files:
  created:
    - packages/app-shared/src/utils/csv.ts
    - packages/app-shared/src/utils/csv.test.ts
    - packages/app-shared/src/data/interchange/questionInterchangeTable.ts
    - packages/app-shared/src/data/interchange/questionInterchangeTable.test.ts
    - .planning/workstreams/admin-content/phases/244-question-interchange-format/evidence/244-03-bundle-and-e2e.md
    - .planning/workstreams/admin-content/phases/244-question-interchange-format/deferred-items.md
  modified:
    - packages/app-shared/src/data/interchange/fixtures/allQuestionTypes.v1.json
    - packages/app-shared/src/data/interchange/questionInterchange.schema.ts
    - packages/app-shared/src/data/interchange/index.ts
    - packages/app-shared/src/index.ts
    - packages/app-shared/README.md
    - apps/frontend/scripts/translation-review/csv.ts
    - apps/frontend/scripts/translation-review/csv.test.ts
    - .planning/workstreams/admin-content/phases/244-question-interchange-format/evidence/244-applied-versions.txt
decisions:
  - "One table, one row per item, a kind column (category | question), category rows first"
  - "Fixed column order format_version, kind, external_id, category, type, category_type, draft, sort_order; then name.<l>…, short_name.<l>…, info.<l>… (field-major); then choices, custom_data, settings, color, elections, constituencies, election_rounds, entity_type, allow_open, required, subtype"
  - "Locales: the locales option, else the document's own ordered by staticSettings.supportedLocales then alphabetically; on flatten, document locales outside the option are appended so nothing is dropped"
  - "Cells: empty = absent; non-scalars one JSON cell; booleans true/false any case; integers -?\\d+ only; ids never converted; only non-empty format_version cells carry the version and must agree"
  - "Required header columns: format_version, kind, external_id; a localized column outside the allowed locales answers invalid_locale at the header"
  - "Lossless on canonical documents; JSON stays the only lossless form of non-canonical input"
  - "The CSV writer moved with the reader; formula-injection neutralisation stays Phase 247's (IO-03)"
  - "The schema module is tree-shakeable (pure annotations, no top-level spreads), so the package-root export costs the voter bundle nothing measurable"
metrics:
  duration: "~35 min (11:58-12:33 UTC)"
  completed: 2026-12-13
  tasks: 4
  files: 14
---

# Phase 244 Plan 03: Table form and shared CSV reader Summary

The question interchange format now has a table form, `flattenQuestionTable` / `unflattenQuestionTable`. Every question type and category type round-trips through it losslessly via CSV bytes, and a malformed table is refused with codes that carry the row and the column. The repo's RFC 4180 reader moved to `@openvaa/app-shared` and now answers `not_utf8` / `unclosed_quote` codes; the translation-review scripts keep their behaviour through a thin adapter. The package root exports both. A first measurement showed the exports pulling the zod schemas into the voter bundle (+4,097 raw), and pure annotations removed them again.

## Decisions (as the objective records them; the operator can overrule each)

- **One table:** one row per item, with a `kind` column (`category` | `question`). Category rows come first.
- **Columns, in fixed order:**
  - leading: `format_version, kind, external_id, category, type, category_type, draft, sort_order`;
  - then `name.<locale>` for each locale, then `short_name.<locale>`, then `info.<locale>` (field-major order);
  - trailing: `choices, custom_data, settings, color, elections, constituencies, election_rounds, entity_type, allow_open, required, subtype`.
- **Locales:** the `locales` option if given. Otherwise the document's own locales, ordered by `staticSettings.supportedLocales` and then alphabetically. No locale is hard-coded. On flatten, any document locale outside a given option is appended, so no text is dropped.
- **Cells:**
  - An empty cell means the key is absent.
  - Every non-scalar value is one JSON cell, written by `JSON.stringify` without spacing.
  - A boolean is `true` or `false`, in any letter case.
  - An integer must match `-?\d+`.
  - Ids and external ids are never converted.
  - Only the non-empty `format_version` cells carry the version, and they must agree. Flatten writes the version on every row.
- **Lossless** is defined on canonical documents. JSON remains the only lossless form of input that is not canonical.
- **CSV writer:** it moved with the reader. Formula-injection neutralisation is Phase 247's (IO-03).
- **Root exports:** the translation-review scripts import from `@openvaa/app-shared`, and this plan added `export * from './data/interchange';` and `export * from './utils/csv';` to `packages/app-shared/src/index.ts`.
- **Added in execution:**
  - The required header columns are `format_version`, `kind` and `external_id`.
  - A localized header column outside the allowed locales answers `invalid_locale`, carrying the column.
  - A parse issue on `version` maps to the `format_version` column.

## Tasks

| Task | Name | Commits |
|------|------|---------|
| 0 | Fixture custom_data in the XC-55 locale-keyed shape | `b756e4239` |
| 1 | CSV reader/writer to app-shared with coded results; translation-review adapter | `a8cb2f6c0` (red), `48b7f6a6b` (green) |
| 2 | Table form, round trips, refusals, barrels, README | `7e83e7494` (red), `b67ff16d8` (green) |
| 3 | Voter-bundle measurement, mitigation, targeted `voter-journey` | `a2f315760` (perf), `fa40806be` (evidence) |

## Red / green

- **Task 0:** `fx-q-text`'s `infoSections`, `terms` and a new `arguments` (`likertPros`) are now `{ en: [...], fi: [...] }`, with plain-string items. The app-shared suite stayed green and unchanged: 21 files, 362 tests.
- **Task 1:**
  - Red: `Cannot find module './csv'` (1 file failed, no tests).
  - Green: app-shared `csv.test.ts` passes 11 tests. App-shared typecheck and lint exit 0; frontend `typecheck` (svelte-check, which includes `scripts/translation-review`) reports 0 errors; `eslint` on the adapter is clean.
- **Task 2:**
  - Red: `Cannot find module './questionInterchangeTable'`.
  - Green: `questionInterchangeTable.test.ts` passes 36 tests, and the whole app-shared suite passes 23 files and 409 tests. Typecheck, lint, prettier and `yarn assert:comment-hygiene` (0 violations) all exit 0.
- **Task 3:** after the perf commit, the app-shared suite still passes 409/409, and dev-seed passes 1288/1288.

### Translation-review test counts

`yarn workspace @openvaa/frontend vitest run scripts/translation-review` ran 36 tests before the move and 33 after, all green.

- **Moved to app-shared:** 3 cases from the frontend's `csv.test.ts`: writeCsv's BOM/CRLF/quoting, the semicolon sheet, and no BOM with no final line end.
- **Kept in the frontend's `csv.test.ts`:** 3 cases: the round trip, and the two refusals, now asserting `CannotDecideError` and the exact messages.
- **`applyReviewSheets` and `exportReviewSheets`:** their tests are unchanged, including the `/CSV UTF-8/` assertion.

### Acceptance greps

| Check | Result |
|---|---|
| `export function readCsv` in `csv.ts` | 1 |
| `CannotDecideError` in app-shared `csv.ts` | 0 |
| `from '@openvaa/app-shared'` in the adapter | 1 |
| `detectDelimiter` / `parse` in the adapter | 0 |
| code literals in `csv.test.ts` | 2 |
| `./utils/csv` root export | 1 |
| flatten/unflatten exports | 2 |
| `'en'` / `'fi'` / `'sv'` in `questionInterchangeTable.ts` | 0 |
| `Number(` in `questionInterchangeTable.ts` | 0 |
| every table code in the test | present |
| `./data/interchange` root export | 1 |
| `Question interchange format` in the README | 1 |

## Negative controls (Task 2)

- **The plan's control stayed green.** The control made unflatten decode an empty localized cell as `""` instead of leaving the key absent, and all 36 tests still passed. This is not a hole in the table code: `unflattenQuestionTable` returns the result of `parseQuestionInterchange`, whose canonical step drops empty translations and the localized objects they leave empty (244-01). An empty localized cell therefore cannot reach the output either way, and the `name.sv` columns introduce no `sv: ''`.
- **A control the output can observe, run instead:** decoding every empty *text* cell as `""` turned 20 of 36 red. All 13 per-type and per-category round trips went red, as did the 3 whole-fixture round trips, the `007` / `TRUE` case, the all-empty-row case, the partial-version case, and the parse-issue row/column case. The file was then restored (`git diff` empty), and 36/36 passed again.

## Bundle measurement (details in `evidence/244-03-bundle-and-e2e.md`)

| Build | Voter JS raw | Voter JS gzip | Voter files with `openvaa-questions` / `cell_not_allowed_for_kind` |
|---|---|---|---|
| 240 baseline (`8a68b5fa6`) | 1,916,663 | 584,551 | — |
| this tree without the root exports | 1,916,867 | 584,278 | 0 / 0 |
| root exports, Task 2 commit | 1,920,964 | 585,594 | 1 / 0 |
| after `a2f315760` | 1,916,871 | 584,445 | 0 / 0 |

- **Final cost:** +4 raw against this tree without the exports, with no format string in any client JS.
- **Against 240's baseline:** +208 raw / -106 gzip. Phases 241 to 243 moved the closure as well.

## Targeted E2E

- **Run:** `tests/e2e-runs/244-03-voter-journey` at `a2f315760`, the last code commit.
- **Hold:** one hold (reset, then gate, then wrapper), hold exit 0. Gate line: `2026-12-13T12:21:08Z a2f315760 03-e2e-voter-journey applied=[00001 … 00028 00029] PASS`.
- **Result:** wrapper exit 0, not void. Totals 5/5 (with setup and teardown), failed 0, flaky 0, didNotRun 0.
- **`voter-journey` delta:** 3/3 here against 3/3 in `/home/user/wt-243/tests/e2e-runs/243-full`, a delta of **0**. The title pins are the same three titles as in 243-full, all `expected`.
- **Other projects:** none needed a run. The plan adds no spec or fixture. The translation-review scripts and the shared fixture reach no E2E project.

## Deviations from Plan

### Auto-fixed / added

**1. [Rule 3 - Blocking] Single import line in the adapter**
- **Issue:** the acceptance grep wants exactly one `from '@openvaa/app-shared'`. A separate `import type` line made three, and an inline `type` specifier fails `import-x/consistent-type-specifier-style`.
- **Fix:** the adapter derives `CsvReadErrorCode` locally, from `ReturnType<typeof readSharedCsv>`.
- **Commit:** `48b7f6a6b`.

**2. [Rule 2] `isDelimiter` guard in `csv.ts`**
- **Issue:** `DELIMITERS` was only used as a type, which raised a lint warning.
- **Fix:** delimiter detection now goes through a small type guard over `DELIMITERS`.
- **Commit:** `48b7f6a6b`.

**3. Mitigation shape (Task 3)**
- **Issue:** pure annotations on the outer calls alone were not enough (measured: 1,918,676 raw, string still present). The bundler keeps argument calls and object spreads as possible side effects.
- **Fix:**
  - The schema module now annotates the inner calls too.
  - It replaces `SharedItemFields` / `ScopeFields` spreads with named optional-field schemas. The key sets are unchanged, and all 409 tests pass.
  - The table module builds `QUESTION_TABLE_FIXED_COLUMNS` in a pure function.
- **Commit:** `a2f315760`.

**4. Negative control replaced**
- The plan's control could not turn red, for the reason given under Negative controls. A stronger control was run and recorded in its place.

### Rebases

Every push was a clean `pull --rebase`, with no conflicts. The pulls brought commits from 241-05, 241-06 and 241-07 (frontend admin kit and `.planning`). None touched `packages/`, `apps/frontend/scripts/`, `apps/supabase/` or `packages/supabase-types/`, so nothing needed re-proving.

### Deferred (logged in `deferred-items.md`)

- `apps/frontend/src/lib/components/labelWrap.test.ts` fails on the branch. Phase 241's `FormField.svelte` and `CheckboxGroup.svelte` trip its rule; 241 owns the fix, and this plan touches neither file.
- One dev-seed unit run showed 2 failed and 9 skipped tests in one file, probably while a parallel worktree was resetting the shared stack. The next three runs were 1288/1288. The titles were not captured.

## Known Stubs

None.

## Threat Flags

None. The plan's register is covered:
- **T-244-11** (`unknown_column`, plus the strict parse): mitigated and tested.
- **T-244-12** (`not_utf8`, `unclosed_quote`): mitigated and tested.
- **T-244-13** (no id coercion, `-?\d+` integers, `007` tested): mitigated and tested.
- **T-244-14:** accepted (linear single-pass parser).
- **T-244-15:** transferred to Phase 247.

## Self-Check: PASSED

- All created files exist: `csv.ts`, `csv.test.ts`, `questionInterchangeTable.ts`, `questionInterchangeTable.test.ts`, `evidence/244-03-bundle-and-e2e.md`, `deferred-items.md`.
- Commits `b756e4239`, `a8cb2f6c0`, `48b7f6a6b`, `7e83e7494`, `b67ff16d8`, `a2f315760` and `fa40806be` are on `origin/feat/admin-content-editing`.
