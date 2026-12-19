---
phase: 245-category-and-question-management
plan: 04
subsystem: e2e harness (admin-questions)
tags: [e2e, playwright, admin-app, questions, red-first]
requires:
  - adminApp.questions catalogue (245-01)
  - phase scripts e2e-hold.sh / applied-gate.sh (245-01)
  - draft columns on question_categories / questions, bulk_import scope link keys (242, 244)
provides:
  - admin-questions Playwright project (leaf on data-setup-base, in PERM_CHAIN_ANCHOR)
  - ADMIN_QUESTIONS_ADDRESS_PREFIX
  - tests/tests/utils/adminQuestionsData.ts (OWNED, LIST_TEST_IDS, CATEGORY_PAGE_TEST_IDS, ADMIN_QUESTIONS_PATH, localized, LOCALES)
  - tests/tests/fixtures/admin/adminQuestions.fixture.ts (service-role steps, adminQuestionsList page object, selectedMessageOf)
  - admin-questions.spec.ts with hooks and the list:/filters: tests (red until 245-07)
affects: [245-06, 245-07, 245-08 .. 245-13]
tech-stack:
  added: []
  patterns: [owned rows reseeded per test, base sort_order recorded once and restored+asserted after every test]
key-files:
  created:
    - tests/tests/utils/adminQuestionsData.ts
    - tests/tests/fixtures/admin/adminQuestions.fixture.ts
    - tests/tests/specs/admin/admin-questions.spec.ts
    - .planning/workstreams/admin-content/phases/245-category-and-question-management/evidence/245-04-e2e.md
  modified:
    - apps/frontend/src/lib/routes/routeConsistency.test.ts
    - tests/tests/utils/invitationConstants.ts
    - tests/playwright.config.ts
    - .planning/workstreams/admin-content/phases/245-category-and-question-management/evidence/245-applied-versions.txt
decisions:
  - "The readiness assertion derives the missing languages from staticSettings.supportedLocales (en, fi, sv in this tree), not from a fixed six"
  - "restoreBaseSortOrders writes only rows whose sort_order changed, then re-reads and asserts every recorded row"
  - "Multi-selector catalogue messages (list.total, list.shown) are read through selectedMessageOf in the fixture"
metrics:
  duration: ~15 min
  completed: 2026-12-14
---

# Phase 245 Plan 04: admin-questions E2E harness Summary

This plan adds the `admin-questions` E2E project, its owned-row data module, its fixture and its spec. The fixture writes ten questions in five draft categories under `test-e2e-admin-questions-`, protects the base rows' display order, and provides a page object for the list. The spec's `list:` and `filters:` tests reach `/admin/questions` by its literal path. In this plan's RED run, both tests failed on the missing page (404) and every hook passed.

## Commits

| Task | Commit | Message |
|------|--------|---------|
| 1 | 33e452f8c | test(245-04): admin-questions project and owned-row data |
| 2 | d7c55e12a | test(245-04): admin-questions fixture |
| 3 | a2cca27a0 | test(245-04): failing admin-questions list and filter tests |
| 4 | bd5e61bdd | docs(245-04): plan gates |

All four are pushed to `origin/feat/admin-content-editing`.

## Owned rows as seeded

Every category is `draft: true`. Names are `Owned <key> (<locale>)` in da, en, et, fi, fr, lb and sv, except where noted. External ids are `test-e2e-admin-questions-<key>`.

| Category (sort) | Type | Questions (stored order) |
|---|---|---|
| cat-a (10000) | opinion | q-unready (draft, text, name `{ en }` only), q-ready (draft, boolean), q-published-1 and q-published-2 (`draft: false`, boolean) |
| cat-b (10001) | opinion | q-b1, q-b2 (draft, boolean) |
| cat-empty (10002) | opinion | none |
| cat-info (10003) | info | q-info (draft, text) |
| cat-scope (10004) | opinion | q-scope-election (draft, `elections` = the 2nd election by sort order, `test-e2e-base-el-mun`), q-scope-constituency (draft, `constituencies` = the 1st constituency, `test-e2e-base-co-reg-n`), q-scope-party (draft, `entity_type: ['organization']`) |

**A11:** `bulk_import` accepted the `draft` key on both tables (it is in `permittedKeys`, and the RPC upserts columns generically), so there was no fallback. `seedOwnedRows` reads every row back and checks its `draft` value. The scope uses the 244 link keys `elections` / `constituencies`, which `bulk_import` resolves to `election_ids` / `constituency_ids`.

## RED run

`245-04-red-admin-questions` at HEAD `d7c55e12a`, with the spec in the tree (committed unchanged in a2cca27a0). The applied-versions line reads `verdict=OK` (00001..00035). Wrapper exit 1, the expected red. Not void, preflight passed, restore ok.

- `byProject['admin-questions']`: total 2, passed 0, failed 2, didNotRun 0. `data-setup-base` and `data-teardown-base` passed 1/1 each.
- Both tests fail in the test body: `expect(locator).toBeVisible() failed`, `getByTestId('admin-questions-total')`, "element(s) not found". `devserver.log` records `404 GET /admin/questions` twice. Sign-in passed, and no hook (beforeAll / beforeEach / afterEach / afterAll) reported an error.
- They turn green in 245-07.

## Project deltas (planned)

- admin-questions: +2 (`list:`, `filters:`), new project, which becomes actual in 245-07. 245-06 adds the two `admin-questions-list-states` scans (+2 more) and the `admin-a11y-scan` entry (+2 there). Both are seen red in 245-06 and green in 245-07.
- Every other project: 0. No other spec or fixture changed.

## Gates

| Gate | Exit | Result |
|------|------|--------|
| `vitest run src/lib/routes src/lib/analytics` | 0 | green |
| `yarn test:unit:tests` | 0 | 24 files, 545 tests |
| `yarn typecheck:tests` | 0 | — |
| `yarn lint:check` | 0 | includes typecheck:tests, assert:a11y-scan-wiring, comment hygiene |
| `yarn workspace @openvaa/frontend check` | 0 | 4104 files, 0 errors, 0 warnings |
| `yarn workspace @openvaa/frontend test:unit` (whole suite) | 0 | 469 files (468 passed, 1 skipped); 12699 tests (12666 passed, 33 skipped), the same as 245-03 |
| staged-path guard (every commit) | — | printed nothing |

Acceptance greps:
- `known unbuilt`: 0.
- `routeConsistency.test.ts` changed by one docblock line only.
- `ADMIN_QUESTIONS_PATH = '/admin/questions'`: 1.
- The prefix is in `INVITATION_ADDRESS_PREFIXES`.
- The data module has all seven locale codes and no Playwright import.
- The anchor contains `'admin-questions'`.
- Fixture step names: 13. `expect.soft|.catch(` in the fixture: 0. `updated_at` in the fixture: 0.
- Spec: 2 `list:`/`filters:` titles, 0 `AdminAppQuestions`, 0 hard-coded English strings.

## Deviations from Plan

1. **[Environment] Worktree.** Every command ran in `/home/user/wt-245`, not `/home/user/voting-advice-application` (as in 245-01, deviation 1).
2. **[Rule 1 - Bug] The project has three locales, not seven.** In this tree, `staticSettings.supportedLocales` is `en, fi, sv`. The catalogue has seven locales, but the readiness rules use the supported locales. "Its readiness line names the six missing languages" would therefore be false. The `list:` test now computes the expected line from `staticSettings.supportedLocales`: here, `readiness.notReady` around `readiness.nameMissing` with "Suomi and Svenska". Owned names are still written in all seven catalogue locales, a superset, so the rows are ready in any project locale.
3. **[Rule 3 - Blocking] `selectedMessageOf` in the fixture.** `pluralMessageOf` in `messages.ts` selects on `count` only. `list.total` selects on `count, categories`, and `list.shown` selects on `total`. The fixture exports a small general selector instead. This keeps the shared `messages.ts` out of the plan's file set.
4. **Interface additions, all additive:**
   - Fixture steps: `createAdmin()`, `removeAdmins()`, `adminsLeft()`, `scopeRows()`, `categoryOrder()` and `projectCounts()`.
   - `baseAnsweredQuestion()` also returns `categoryId`.
   - Page object: `sections()`, `sectionIds()`, `heading()`, `rowsNamed()`, `readinessOf(row, id)`, `filterControl()` and `expectQuery()`.
   - `apply(expected)` waits until the address carries exactly the expected filters.
   - `statusOf(row)` and `countsOf(row)` find their column by header text in the first question table. Every table has the same columns.
5. **`restoreBaseSortOrders` writes only the rows whose `sort_order` differs.** Then it re-reads and asserts every recorded value. It never names `updated_at`, and it avoids bumping the version of base rows that other projects read at the same time.
6. **Stricter `filters:` assertions** than the plan lists:
   - A second constituency hides `q-scope-constituency`.
   - The total line is asserted as `list.shown` for Information, Draft (8), Hidden (10) and Visible (all questions − 10).
7. **Two raw locators, each annotated with a `// reason:`:** the section by `data-category-id`, and the readiness line by `<questionId>-readiness`. Neither element has a test id of its own, and neither locator reads a translated string.
8. **Rigidity contract wording.** The fixture's docblock says "no soft expectation / no catch handler" so the acceptance grep `expect\.soft|\.catch\(` prints 0 for the file.
9. **Acceptance grep `AdminAppQuestion` on `route.ts` / `pageviewRoutes.ts` prints 1 for each file, not 0.** The match is the existing `AdminAppQuestionInfo` (question-info page). Neither file was touched, and no `AdminAppQuestions*` constant was added.

## Known Stubs

None. `ADMIN_QUESTIONS_PATH` is the intended temporary literal until 245-06 adds `ROUTE.AdminAppQuestions` and switches `goto` to `buildRoute`.

## Threat Flags

None. T-245-14..17 are mitigated as planned:
- Owned rows only, all in draft categories.
- Base order is restored and asserted after every test and after the last.
- The admin is under its own prefix, and `afterAll` asserts zero users and zero leftovers.
- The red run went through the phase hold, with each failure's first error line recorded.

## Notes for the operator

- **The UI-SPEC (T-12) and the research say `supportedLocales` has seven locales (`da en et fi fr lb sv`). This tree has three (`en fi sv`).** The 245-07 and 245-08 plans define "every project locale" as `staticSettings.supportedLocales`, so readiness will require en, fi and sv only. The `list:` test follows the tree. If seven was intended, it would need a change to `staticSettings` or `instance/staticSettings.json`, which is outside this phase.
- 245-06 must switch `adminQuestionsList.goto` to `buildRoute({ route: 'AdminAppQuestions', locale })` and delete `ADMIN_QUESTIONS_PATH`. `expectQuery` also compares the pathname with `ADMIN_QUESTIONS_PATH`.
- 245-07's page must carry the `LIST_TEST_IDS` ids and `data-category-id`, and render the readiness line with id `<questionId>-readiness`. The status, candidate-answer and party-answer columns are found by their `columns.*` header text.

## Self-Check: PASSED

- The created files exist: `adminQuestionsData.ts`, `adminQuestions.fixture.ts`, `admin-questions.spec.ts` and `evidence/245-04-e2e.md`. The run directory `tests/e2e-runs/245-04-red-admin-questions` with `summary.json` exists.
- Commits 33e452f8c, d7c55e12a, a2cca27a0 and bd5e61bdd are in `git log` and pushed.
