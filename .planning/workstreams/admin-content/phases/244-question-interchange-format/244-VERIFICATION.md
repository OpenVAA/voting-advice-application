---
phase: 244-question-interchange-format
verified: 2026-12-13T15:45:00Z
status: passed
score: 4/4 roadmap success criteria supported by code, unit and full-run evidence; the live-database legs of SC2 and SC4 were not re-run by the verifier (stack held by Phase 241) (the three stack items closed by the orchestrator's re-run, 2026-12-13)
overrides_applied: 0
human_verification:
  - test: "Re-run pgTAP 80 (bulk_import scope link keys) on a reset stack with 00029 applied, from /home/user/wt-244 inside the stack flock hold: `flock -o /tmp/claude-0/openvaa-stack.lock bash -c 'cd /home/user/wt-244 && yarn db:reset && .planning/workstreams/admin-content/phases/244-question-interchange-format/scripts/applied-gate.sh verify-80 with-00029 && yarn workspace @openvaa/supabase test:db'`"
    expected: "All files ok, 80-bulk-import-question-scope-links.test.sql ok (25 assertions), Result: PASS"
    why_human: "Needs the shared Supabase stack, which the verifier was told not to touch; the executor's captured red (25/25 failed before 00029) and green (Files=88, Tests=3981, PASS) logs exist in evidence/ but were not reproduced by the verifier"
  - test: "Re-run the dev-seed interchange integration test against the live stack, same hold: `cd /home/user/wt-244/packages/dev-seed && SUPABASE_URL=http://127.0.0.1:54321 SUPABASE_SECRET_KEY=<from root .env> DEV_SEED_INTEGRATION_REQUIRED=1 npx vitest run tests/integration/interchange.integration.test.ts`"
    expected: "Test Files 1 passed, Tests 1 passed (not skipped): every category and question of allQuestionTypes.v1.json read back with draft, custom_data, choices, category_id and election_ids/constituency_ids as the file states"
    why_human: "Live-database load (SC4 'dev-seed loads a file in the format into a project'); verifier may not use the stack"
  - test: "CLI smoke of the .csv path (not covered by the integration test, which loads the .json): seed the fx- references, write the fixture's table form with flattenQuestionTable + writeCsv to packages/dev-seed/questions.csv, run `yarn db:seed --template ./questions.csv --external-id-prefix ixq_`, read back, then `yarn db:seed:teardown --prefix ixq_` and `--prefix fx-`"
    expected: "The CSV loads the same rows as the JSON; teardown removes them"
    why_human: "The .csv branch of resolve-template is unit-tested only up to the Template; no recorded live write of a CSV file"
---

# Phase 244: Question Interchange Format Verification Report

**Phase Goal:** Questions and categories have one versioned, tested interchange format keyed by external ids that the import, the export and dev-seed all share.
**Verified:** 2026-12-13T15:45:00Z
**Status:** human_needed
**Re-verification:** No — initial verification

The code side of the goal is achieved: everything checkable without the database was re-run by the verifier and is green. The verifier checked the phase's full E2E run `244-full` directly against `243-full`. Three items need a stack run, which the verifier was told not to make. Two of them repeat database runs that the executor recorded in `evidence/`. The third, a live load of a `.csv` file, has no recorded run.

## Goal Achievement

### Observable Truths (roadmap success criteria + plan must-haves)

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| SC1 | A zod schema in `@openvaa/app-shared`, with a format version, describes categories and questions of every type, references by external id; a UUID reference or unknown version is refused with a coded error | ✓ VERIFIED | `questionInterchange.schema.ts`: `QUESTION_INTERCHANGE_FORMAT='openvaa-questions'`, `SUPPORTED_QUESTION_INTERCHANGE_VERSIONS=[1]`, 10 question types, 3 category types, strict objects, `ReferenceSchema` refusing UUID-shaped `category`/`elections`/`constituencies` entries. Compile-time equality with `@openvaa/data` types (`listsEqualDataTypes`). The verifier's spot-check through the built package: version 2 gives exactly `[{code:'unsupported_version',path:['version'],params:{version:'2'}}]`. An upper-case uuid `category` gives `uuid_reference` at `['questions',0,'category']`, and one in `elections` gives `uuid_reference` at `[...,'elections',0]`. `category_id` gives `forbidden_key` with `params.key`. No issue carries an English string. |
| SC2 | `bulk_import` accepts the format's election and constituency references by external id; dev-seed's `permittedKeys` parity test updated in the same commit | ✓ VERIFIED (code) / ? live leg human | `501-bulk-operations.sql` L257-377: `scope_link_keys`/`scope_link_collections`, resolution in the item's project, refusals for a non-array, another project's row and a key beside its id column, `item - scope_key` written as `election_ids`/`constituency_ids`. The `bulk_import` body in migration `00029` is byte-identical to the schema file (diffed). Commit `2431baf6d` changes the SQL, `permittedKeys.ts` (`BULK_IMPORT_LINK_KEYS`) and `permittedKeys.test.ts` together. The parity test reads `scope_link_keys`/`scope_link_collections` from disk, and the verifier re-ran it green. pgTAP 80 red→green appears only in the executor's evidence (`244-02-red.txt` 25/25 failed with 42703, `244-02-full-pgtap.txt` Files=88 Tests=3981 PASS). |
| SC3 | Table form flattens to one row per question/category, one column per localized field and locale, choices in one JSON cell, unflattens back; per-type round trips with info sections and `custom_data` show no loss | ✓ VERIFIED | `questionInterchangeTable.ts` (`flattenQuestionTable`/`unflattenQuestionTable`, unflatten runs `parseQuestionInterchange`). `questionInterchangeTable.test.ts`: one round trip per question of the fixture (all 10 types) and per category (all 3 types) through `writeCsv`→`readCsv` bytes, plus the whole fixture with `;`/LF and with an extra empty locale, plus 15 coded table refusals. The fixture carries `infoSections`, `terms` and `arguments` in the locale-keyed record-of-lists shape, multiline info, two locales and numeric and string choice ids. The verifier's spot-check of the full fixture document→CSV→document came back equal. |
| SC4 | CSV reader (BOM, CRLF, `,`/`;`) lives in app-shared and returns codes; dev-seed loads a file in the format into a project; phase closes on a green full E2E run | ✓ VERIFIED (code + full run) / ? live load human | `packages/app-shared/src/utils/csv.ts`: `readCsv` returns `not_utf8`/`unclosed_quote` codes, strips the BOM, reads CRLF/LF/CR and takes the delimiter from the header row; the verifier's spot-check returned both codes. The translation-review `csv.ts` is an adapter over it (4 files / 33 tests green). dev-seed: `resolve-template.ts` `.json` envelope detection → `parseQuestionInterchange` → `templateFromQuestionInterchange`; `.csv` → `readCsv` → `unflattenQuestionTable`; `seed.ts` passes `externalIdPrefix`. **Full run `244-full` checked directly:** summary.json `counts` total 1028, passed 1028, failed 0, flaky 0, skipped 0, didNotRun 0, `void: null`, wrapperExit 0, no `VOID-host-suspend.txt`, restore ok, preflight failures 0. 138 projects in each run, 0 differences per project against `243-full` (1028/1028, void null). The 1028 titles are equal in both runs (0 added, 0 removed), and every test has exactly one result, `passed`, so there were no retries. HEAD of the run `bc2547025` is an ancestor of the current HEAD, and no file of 244's code changed after it (the later diffs are 241-09's). |
| P1 | Every interchange issue is codes only (`code, path, row, column, params`) | ✓ VERIFIED | `parseQuestionInterchange.ts` returns only coded issues. `issuesFromZod` maps the zod issues. The spot-check output above has no message fields. |
| P2 | `toBulkImportItems` emits `category:{external_id}`, `elections`/`constituencies` as `{external_id}` arrays, no `project_id`/`id`; `questionInterchangeFromStoredRows` maps stored rows back to a document that parses | ✓ VERIFIED | `toBulkImportItems.ts`, `fromStoredRows.ts` and their tests (app-shared suite 23 files / 409 tests green, re-run by the verifier). In the spot-check, the first question item has no `project_id`. |
| P3 | dev-seed fan-out no longer overwrites a stated scope; Pass 0 refuses sentinel+link-key and link-key+id-column conflicts | ✓ VERIFIED | `BULK_IMPORT_LINK_KEYS`/`ScopeKeyConflict` in `permittedKeys.ts`, `pipeline.test.ts` and `permittedKeys.test.ts` green. The full E2E run seeds every project through this pipeline, 1028/1028. |
| P4 | Format type lists equal the DB enums and generated rows are assignable to the stored-row types, at compile time | ✓ VERIFIED | `tests/interchange/interchangeTypeParity.type-test.ts` (included by `tsconfig.json` `tests/**/*`). `tsc --noEmit` on dev-seed exited 0 (re-run by the verifier). |
| P5 | `INTERCHANGE_FORBIDDEN_KEYS` covers every DB-owned/concurrency column after 243 | ✓ VERIFIED | `evidence/244-05-number-recheck.md` lists the columns. 243's `00028` adds triggers only, and the concurrency guard is on `updated_at`, which is forbidden. The current schema file matches. |
| P6 | Documentation: database skill states the scope link keys; data skill names the format's type list and parity; `custom_data` documented as carried whole in the record-of-lists shape | ✓ VERIFIED | `.claude/skills/database/SKILL.md:1137`, `schema-reference.md:568`, `.claude/skills/data/extension-patterns.md:73-77`, `packages/app-shared/README.md:19` |
| P7 | No commit of this phase changed an E2E spec, the Playwright config or a built-in template | ✓ VERIFIED | The re-check evidence shows an empty `git log` over those paths. In the verifier's scan, 41 product files changed in 29 commits matching `(244-0`, and none of them is a spec or a template. |

**Score:** 4/4 roadmap criteria and 7/7 plan must-haves are supported by evidence. The live-database legs of SC2 and SC4 are left to the human items listed under Human Verification Required.

### Deferred Items (operator decisions, not gaps)

| # | Item | Addressed In | Evidence |
|---|------|-------------|----------|
| 1 | Migration `00029` / pgTAP `80` renumbering, and dropping category type `default` from `INTERCHANGE_CATEGORY_TYPES`, its fixture, the round-trip tests and the dev-seed parity | Restack onto `akita-ship-wip` after Wave B | `.planning/todos/pending/2026-12-13-restack-on-akita-ship-wip.md`. The collision is recorded in `244-05-number-recheck.md`. |
| 2 | `custom_data` record-of-lists shape | Operator decision (XC-55) | The fixture and docs use this shape, as decided. |

### Required Artifacts

| Artifact | Status | Details |
|----------|--------|---------|
| `packages/app-shared/src/data/interchange/questionInterchangeErrors.ts` | ✓ VERIFIED | 157 lines, `issuesFromZod` used by the parse |
| `.../questionInterchange.schema.ts` | ✓ VERIFIED | 261 lines, described in SC1 |
| `.../parseQuestionInterchange.ts` | ✓ VERIFIED | envelope first, then the strict parse, then locale and cross-item checks, then the canonical form |
| `.../toBulkImportItems.ts`, `.../fromStoredRows.ts` | ✓ VERIFIED | used by dev-seed (`templateFromQuestionInterchange`) and tested |
| `.../questionInterchangeTable.ts` | ✓ VERIFIED | 392 lines, wired to the parse and to the dev-seed `.csv` branch |
| `.../fixtures/allQuestionTypes.v1.json` | ✓ VERIFIED | 10 question types, 3 category types. Used by the app-shared tests, the dev-seed unit tests and the integration test. |
| `packages/app-shared/src/utils/csv.ts` | ✓ VERIFIED | exported from the package root (`index.ts:21`), used by the translation-review adapter and dev-seed |
| `packages/app-shared/src/index.ts` | ✓ VERIFIED | `export * from './data/interchange'` |
| `apps/supabase/supabase/migrations/00029_bulk_import_question_scope_links.sql` + `schema/501` | ✓ VERIFIED | identical `bulk_import` body |
| `apps/supabase/supabase/tests/database/80-bulk-import-question-scope-links.test.sql` | ✓ EXISTS | not run by the verifier (human item 1) |
| `packages/dev-seed/src/template/permittedKeys.ts` (`BULK_IMPORT_LINK_KEYS`) | ✓ VERIFIED | parity test green |
| `packages/dev-seed/src/interchange/templateFromQuestionInterchange.ts` | ✓ VERIFIED | all counts 0, prefix rules as the plan states |
| `packages/dev-seed/tests/integration/interchange.integration.test.ts` | ✓ EXISTS | `skipIf(!SUPABASE_URL)` with the `DEV_SEED_INTEGRATION_REQUIRED` guard; not run by the verifier (human item 2) |
| `packages/dev-seed/tests/interchange/interchangeTypeParity.type-test.ts` | ✓ VERIFIED | typecheck exit 0 |

### Key Link Verification

| From | To | Via | Status |
|------|----|-----|--------|
| `parseQuestionInterchange.ts` | `questionInterchangeErrors.ts` | `issuesFromZod` | WIRED |
| schema | `@openvaa/data` types | `import type` + `Equals` tuple | WIRED |
| `questionInterchangeTable.ts` | `parseQuestionInterchange` | unflatten → parse | WIRED |
| translation-review `csv.ts` | app-shared `readCsv`/`writeCsv` | `from '@openvaa/app-shared'` | WIRED (33 tests green) |
| `501-bulk-operations.sql` | `permittedKeys.ts` | parity test reads the SQL from disk | WIRED |
| `resolve-template.ts` | `parseQuestionInterchange`/`unflattenQuestionTable`/`readCsv` | `.json` and `.csv` branches | WIRED |
| `seed.ts` | `resolveTemplate` | `{ externalIdPrefix }` | WIRED |
| `pipeline.ts` | `BULK_IMPORT_LINK_KEYS` | fan-out suppression | WIRED |

### Behavioral Spot-Checks (run by the verifier, no stack)

| Behavior | Command | Result | Status |
|----------|---------|--------|--------|
| app-shared unit suite | `cd packages/app-shared && npx vitest run` | 23 files, 409 tests passed | ✓ PASS |
| app-shared typecheck | `npx tsc --noEmit -p tsconfig.json` | exit 0 | ✓ PASS |
| dev-seed interchange, resolve-template, template parity and pipeline tests | `env -u SUPABASE_URL npx vitest run tests/interchange tests/cli/resolve-template.test.ts tests/template tests/pipeline.test.ts` | 14 files, 464 tests passed | ✓ PASS (after rebuilding the stale `app-shared/dist` in the main checkout, dated Dec 12; before that, 2 files failed with "parseQuestionInterchange is not a function") |
| dev-seed typecheck (includes the type-parity test) | `npx tsc --noEmit -p tsconfig.json` | exit 0 | ✓ PASS |
| translation-review adapter | `cd apps/frontend && npx vitest run scripts/translation-review` | 4 files, 33 tests passed | ✓ PASS |
| Coded refusals and CSV round trip through the built package | node script importing `@openvaa/app-shared` | `unsupported_version`, `uuid_reference` (category and elections), `forbidden_key`, `not_utf8` and `unclosed_quote` returned; fixture document→CSV→document equal | ✓ PASS |
| Full E2E evidence | read `244-full/summary.json` + `results.json` against `243-full` | 1028/1028, 0 per-project diffs, 0 title diffs, void null | ✓ PASS |

### Probe Execution

No `scripts/*/tests/probe-*.sh` is declared by the phase. The phase's `scripts/applied-gate.sh` needs the stack and was not run, as instructed.

### Requirements Coverage

| Requirement | Source Plan | Description | Status | Evidence |
|-------------|-------------|-------------|--------|----------|
| IO-01 | 244-01..05 | One versioned zod format in app-shared, references by external id; dev-seed can load a file in it | ✓ SATISFIED (live load: human item 2) | SC1-SC4 above |

No orphaned requirements: REQUIREMENTS.md maps only IO-01 to Phase 244, and IO-02..08 belong to Phase 247.

### Anti-Patterns Found

| File | Line | Pattern | Severity | Impact |
|------|------|---------|----------|--------|
| (41 product files changed by the phase) | — | TBD/FIXME/XXX/TODO, planning references | — | none found |
| `packages/dev-seed/tests/interchange/interchangeTypeParity.type-test.ts` | 23 | eslint `naming-convention` (type param `T`) | ℹ️ Info | dev-seed's `lint` script covers `src/` only, so this is not gated |
| `packages/dev-seed/tests/pipeline.test.ts` | 179 | eslint `func-style` (arrow `byId`, added in 244-04 `72132108c`) | ℹ️ Info | same: test files are outside the package lint |

### Human Verification Required

1. **pgTAP 80 on a reset stack.** The full command is in the frontmatter. Expected result: `80-bulk-import-question-scope-links.test.sql .. ok`, `Result: PASS`. The executor's logs show 25/25 red before `00029` and the full suite green after it (3981 tests).
2. **dev-seed interchange integration test** against the live stack, with `DEV_SEED_INTEGRATION_REQUIRED=1`. Expected result: 1 test passed, not skipped.
3. **CSV CLI smoke.** Run `yarn db:seed --template ./questions.csv --external-id-prefix ixq_`, then the teardown. Expected result: the same rows as the JSON load. The `.csv` branch was never written to a live database in any recorded run.

All three need the shared Supabase stack, which Phase 241's runs hold and which the verifier was told not to touch.

### Gaps Summary

No blocking gaps. The format, its coded parse, the table form, the CSV reader, the `bulk_import` scope link keys with SQL/TypeScript parity, and the dev-seed loader all exist, are substantive and are wired. Their unit and type tests pass when re-run. The phase-close full run `244-full` is green, not void, and equal to `243-full` project by project and title by title. What is left is to reproduce the three stack-bound checks above.

The main checkout's `packages/app-shared/dist` was stale, so dev-seed tests run there failed until `yarn build --filter=@openvaa/app-shared` rebuilt it. This is a local build-cache effect, not a defect in the phase.

---

_Verified: 2026-12-13T15:45:00Z_
_Verifier: Claude (gsd-verifier)_


## Re-verification (2026-12-13)

The three human-verification items were run by the orchestrator in one `flock` hold from `/home/user/wt-244` at `42719997e`. The gate passed (`verify-80`, 00001–00029 applied), and the stack was reset and re-gated afterwards (`verify-restore`). Evidence was committed in `22c8b35c8`:

1. Full pgTAP suite: `Files=88, Tests=3981`, `Result: PASS`. `80-bulk-import-question-scope-links.test.sql` ok. Output in `evidence/244-verify-pgtap-full.txt`.
2. dev-seed interchange integration test with `DEV_SEED_INTEGRATION_REQUIRED=1`: 1 of 1 passed, not skipped. Output in `evidence/244-verify-integration-json.txt`.
3. CSV path, live: a copy of the integration test writes the fixture's table form with `flattenQuestionTable` + `writeCsv` to a temporary `questions.csv`, then loads it through `resolveTemplate` (the CLI's `.csv` branch) and runs the same read-back. 1 of 1 passed, not skipped. Its teardown removes both prefixes. The test copy is kept as `evidence/244-verify-csv-smoke.test.ts.txt` and was not committed as a test. Output in `evidence/244-verify-integration-csv.txt`.

Status: **passed**.
