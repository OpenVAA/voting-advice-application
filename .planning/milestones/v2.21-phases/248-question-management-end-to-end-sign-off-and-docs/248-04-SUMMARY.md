---
phase: 248-question-management-end-to-end-sign-off-and-docs
plan: 04
subsystem: admin-question-import
tags: [import, i18n, close-02, review-sheets, human-uat]
requires:
  - phase: 248-03
    provides: "the two catalogue keys of the tool banners and the admin-questions / admin-a11y-scan counts (93, 20)"
provides:
  - "checkImport answers { type: 'checked', stored, counts, answersFit }; the planner input has no refusals"
  - "IMPORT_PLAN_ISSUE_CODES without refused_invalid and refused_category; their seven-locale catalogue keys removed"
  - "review/fi and review/sv native-review sheets (673 Admin drafts in section 3)"
  - "248-HUMAN-UAT.md with the phase's six pending human items"
affects: [248-07]
tech-stack:
  added: []
  patterns:
    - "A type-level test with // @ts-expect-error on an input field that must not exist, paired with a runtime assertion"
key-files:
  created:
    - .planning/workstreams/admin-content/phases/248-question-management-end-to-end-sign-off-and-docs/review/fi/fi.csv
    - .planning/workstreams/admin-content/phases/248-question-management-end-to-end-sign-off-and-docs/review/fi/fi.json
    - .planning/workstreams/admin-content/phases/248-question-management-end-to-end-sign-off-and-docs/review/sv/sv.csv
    - .planning/workstreams/admin-content/phases/248-question-management-end-to-end-sign-off-and-docs/review/sv/sv.json
    - .planning/workstreams/admin-content/phases/248-question-management-end-to-end-sign-off-and-docs/248-HUMAN-UAT.md
    - .planning/workstreams/admin-content/phases/248-question-management-end-to-end-sign-off-and-docs/evidence/248-04-e2e.md
  modified:
    - apps/frontend/src/routes/admin/(protected)/questions/importActions.server.ts
    - apps/frontend/src/routes/admin/(protected)/questions/importActions.server.test.ts
    - apps/frontend/src/lib/admin/questions/import/importPlan.type.ts
    - apps/frontend/src/lib/admin/questions/import/planPolicy.ts
    - apps/frontend/src/lib/admin/questions/import/planPolicy.test.ts
    - apps/frontend/src/lib/admin/questions/import/importMessages.ts
    - apps/frontend/src/lib/admin/questions/import/importMessages.test.ts
    - apps/frontend/src/lib/admin/questions/import/importSession.svelte.ts
    - apps/frontend/src/lib/admin/questions/import/fixtures/importFiles.ts
    - apps/frontend/messages/{en,fi,sv,da,et,fr,lb}/adminApp.import.json
    - apps/frontend/src/lib/types/generated/translationKey.ts
decisions:
  - "The removed codes are asserted absent without naming them: the issue-code list and the catalogue's issues each hold exactly one refused_* entry, refused_answers"
  - "The review sheets are committed as the export tool wrote them; section 3 already carries the two 248-03 keys"
metrics:
  duration: "about 50 min (targeted run 39.6 min)"
  completed: 2026-12-16
  tasks: 2
  files: 27
---

# Phase 248 Plan 04: Import check contract and review sheets Summary

`checkImport` now answers only what the server fills (`type`, `stored`, `counts`, `answersFit`), the planner has no input that could never be filled, and the two issue codes only that input could produce are gone with their strings in all seven locales; the fi and sv native-review sheets for the milestone's 673 Admin strings and the phase's list of six human items are in the phase directory.

## What was built

- **Contract** (`b8c060694`): the always-empty `refusals` reply field, its module-doc clause and `@returns` wording, `ImportRefusal`, the planner input field and its doc bullet, the `refusals` branch of `serverVerdicts` (its TSDoc now names only `refused_answers`), `refused_invalid` and `refused_category` from `IMPORT_PLAN_ISSUE_CODES` and from `importMessages.ts`'s table, the session's pass-through and default, and the fixture field are removed. `issues.refused_invalid` / `issues.refused_category` are removed from the seven `adminApp.import.json` files and `translationKey.ts` regenerated. The commit-time `refusedInvalid` reply and its banner `adminApp.import.commit.refusedInvalid` are untouched (the existing `commitRefusalKey` test still maps it).
- **Tests (TDD)**, each seen failing on the old sources first (`npx vitest run src/lib/admin/questions/import "src/routes/admin/(protected)/questions"`: `Tests 3 failed | 631 passed (634)`), then green:
  - `importActions.server.test.ts`: the check reply's keys are exactly `answersFit, counts, stored, type` (red: `expected [ 'answersFit', 'counts', …(3) ] to deeply equal [ 'answersFit', 'counts', …(2) ]`).
  - `planPolicy.test.ts` `takes no row refusals: the server reports only the answer fit`: passing `refusals` is a type error (`// @ts-expect-error`, enforced by `yarn workspace @openvaa/frontend check`) and adds no issue at runtime (red: `expected [ { code: 'refused_row', …(1) } ] to deeply equal []`). The existing `refuses a question whose answers would not fit…` test still yields `refused_answers`.
  - `importMessages.test.ts` `has one server refusal among the issues, the answer fit` (red: `expected [ 'refused_answers', …(2) ] to deeply equal [ 'refused_answers' ]`); the exhaustiveness tests over every remaining code still pass; the `refused_category` parameter test is removed with its code.
- **Gates**: import, questions-route and `translations.test.ts` run 29 files / 1275 tests green; `svelte-check` 0 errors, 0 warnings; eslint 0; prettier clean; `assert:comment-hygiene` 0 violations; the plan's grep for `refused_invalid|refused_category|ImportRefusal` over the Admin question code, Admin routes and messages prints nothing; staged-path guard printed nothing before both commits.
- **Review sheets** (`13b401f03`): `translation-review:export --locale <fi|sv> --out <abs>/review/<l> --since 146c14b1d`, both exit 0, committed as written. fi: 1414 rows (659 Contestant App, 37 mails, 673 Admin App drafts, 0 Voter, 45 elsewhere); sv: 1417 (3 Voter App strings). Section 3 holds both 248-03 keys (`adminApp.questionInfo.errorLoadingQuestions`, `adminApp.argumentCondensation.generate.loadingQuestionsFailed`) and none of the removed ones.
- **248-HUMAN-UAT.md** in the 246 format, six items, each `pending`: fi/sv sheet review and apply; da/et/fr/lb drafts of `adminApp.questions`, `adminApp.import`, `adminApp.kit` and the two 248 keys; the answered-question editor walk-through (246); the long import preview in light/dark, desktop/mobile (247); the body above 512 KB on a production build, ending with `docker builder prune -af` (247); one control look and theme colours under v2.20 branding, after v2.20 merges (241).

## E2E

| Run | HEAD | Exit | Counts | Wall clock |
| --- | --- | --- | --- | --- |
| `tests/e2e-runs/248-04-green` (`--project perm-question-drafts`, 33 projects) | `b8c060694` | 0 | 510/510, 0 failed/flaky/skipped/did-not-run | 39.6 min |

No red run: the plan adds and rewrites no E2E test. Not void. Applied versions 00001..00039, verdict OK. `project-pins.mjs`: 28 projects vs `247-full` exit 0 (all +0); `admin-questions` 93 and `admin-a11y-scan` 20 vs `248-03-green` exit 0 (+0); the three `perm-question-drafts` projects (1/7/1) vs `248-01-green` exit 0 (+0). No title added or removed.

Delta: none. Full-suite expectation for 248-07 stays 1152.

## Commits

- `b8c060694` refactor(248-04): drop the import check's unused refusals contract
- `13b401f03` docs(248-04): review sheets, human items, targeted E2E

## Deviations from Plan

1. **Test wording avoids the removed literals.** The plan's automated verify greps the Admin question code (tests included) for `refused_invalid|refused_category|ImportRefusal`, while its behavior bullets ask for tests of their absence. The absence test therefore asserts that exactly one `refused_*` entry remains (in the code list and in the catalogue), and the type-level planner test passes a `refused_row` value. The red run was repeated with this wording against the old sources (3 failed, same three tests).
2. The plan's execution rules say not to edit STATE.md, ROADMAP.md or REQUIREMENTS.md; the orchestrator's instruction for this run asked for them to be updated, which was followed (as in 248-03).

## Needs native review

No new strings. The two 248-03 keys and every other Admin draft are in `review/fi` and `review/sv` section 3 and in 248-HUMAN-UAT.md items 1 and 2.

## Requirements

CLOSE-02 complete: the plan's frontmatter carries it, and this is its last carrier (catalogue parity gated by `translations.test.ts`, literals by `assert:admin-literals`, rendered fi/sv English by the 248-03 scans; native review is human item 1 and 2).

## Known Stubs

None.

## Threat Flags

None. T-248-07 mitigated: only an always-empty reply field went; the server still re-parses with `QuestionImportPatchSchema`, re-plans, re-checks answer fit, and `admin_import_questions` refuses invalid values behind the kept `refusedInvalid` banner; the import unit tests and the 93 `admin-questions` tests pass.

## Self-Check: PASSED

- `review/fi/fi.{csv,json}`, `review/sv/sv.{csv,json}`, `248-HUMAN-UAT.md` and `evidence/248-04-e2e.md` exist; commits `b8c060694` and `13b401f03` are on `origin/feat/admin-content-editing`.
