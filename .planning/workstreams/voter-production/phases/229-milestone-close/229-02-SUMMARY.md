---
phase: 229-milestone-close
plan: 02
subsystem: voter results page, share analytics event, adopted elections tests
tags: [results, analytics, privacy, e2e, D-06, D-07, D-11, CLOSE-01, CLOSE-03]
requires: [229-01]
provides:
  - "test ids voter-results-election-name and voter-results-election-info"
  - "the share event of the usage vocabulary"
  - "an info text on el-1 of the perm-missing-nominations dataset"
affects: [229-07, 229-08, 229-11]
key-files:
  modified:
    - apps/frontend/src/routes/(voters)/(located)/results/[[electionTab]]/+layout.svelte
    - apps/frontend/src/lib/analytics/events.schema.ts
    - apps/frontend/src/lib/dynamic-components/topBarActions/ShareAction.svelte
    - packages/dev-seed/src/templates/e2e/perm/perm-missing-nominations.ts
    - tests/tests/specs/perm/perm-missing-nominations.spec.ts
decisions: []
metrics:
  completed: 2026-12-22
  tasks: 3
---

# Phase 229 Plan 02: Single Election, Share Event and Two Adopted Tests Summary

The results page names the only election that has results, a share sends one `share` event, and the two parked elections tests are canonical. All four runs of record are green.

## What changes for a voter

- In a project with several elections, when exactly one of the voter's selected elections has nominations, the results page shows that election's name, and its info text if it has one, where the picker would be. If the address names a selected election without nominations, the name and info are that election's. Projects with one election, and voters with several nominated elections, see what they saw before.
- A second press on Share while the first share is unfinished does nothing. Before, the browser refused the second sheet and the link was copied beneath the open one.
- A share is counted in analytics under the consent rules of every other event: sheet completed, sheet cancelled, or link copied. A failed copy sends nothing.

## Commits

| Commit | What |
| --- | --- |
| 8bfae36d7 | feat: the name and info on the results page, with unit tests |
| 2e7dbb280 | test: a condition's `servedEntityTypes` replaces the stored map; an unused mock removed |
| b49f6eb58 | feat: the `share` event, component, schema, fixtures, tests, catalogue row, privacy addendum |
| 966a5d212 | test: the two elections tests adopted, test ids, el-1's info text, parked copy removed |

## Red, then green: unit tests

| Subject | Red by | Failing assertion |
| --- | --- | --- |
| Name shown (6 cases) | before the code | `layout.svelte.test.ts`: `expected undefined to be 'Election'`, `'P'` or `'Election 2'` |
| No name with one election in the project, with two nominated, or with none | mutation: name shown whenever an election is active | `expected <p> to be null`, 3 cases |
| `servedEntityTypes` of a condition | mutation: `SETTINGS_REPLACED_WHOLE` emptied, app-shared rebuilt; then restored and rebuilt | `settings.test.ts:365`: `candidate` survives in the map; the two existing cases of the rule fail too |
| Share outcomes and the press guard (9 cases) | before the code | `expected [] to deeply equal [['share', ...]]`; second press: `called 1 times, but got 2 times` |
| Accepted pairs, sample, catalogue row | fixture added before the schema member; row added last | `expected ['name'] to deeply equal []`; `eventCatalogue.test.ts:205` |
| Refusals: `clipboard` + `cancelled`, `url` | mutation: strict members loosened | `expected [] to include 'attributes.outcome'`, `'attributes.url'` |
| Not sensitive | mutation: `share` added to the set | `expected true to be false` |
| A press works again after a share | mutation: flag not cleared | `called 2 times, but got 1 times` |
| `track` that throws neither copies nor announces a failed copy | mutation: `track` inside each `try` | `called 1 times, but got 2 times`; `copyFailed` instead of `linkCopied` |
| Failed copy sends nothing | mutation: failed copy returns a result | `expected not to be called` |

The refusals of an unknown method and of a missing outcome were not seen red on their own.

## Red, then green: browser

Red run `229-02-red` (isolated), with the name branch and the few-candidates `Warning` removed: 3 of 4 failed, as planned.

| Test | Assertion that failed |
| --- | --- |
| a deep link with the empty election shows the some-variant modal and no election tabs | `expectFirstElectionNamed`, line 61: `toHaveText('[EL1] Election 1')`, element not found |
| with one election nominated the election picker is skipped and the results name that election (new) | the same line, reached after the skipped picker was asserted |
| the election picker warns of few candidates on the elections below the threshold (new) | line 198: `expect(warnings).toHaveCount(2)` |

Control: "the empty election is listed disabled ..." stayed green. After the edits were undone the isolated run passed 4 of 4 (`229-02-debug-green`).

Runs of record, all on 966a5d212, none void, nothing skipped or flaky:

| Run | Passed | Compared with |
| --- | --- | --- |
| `229-02-perm-missing-nominations` | 629 | `229-01-admin-access-4`, the project itself 2 to 4 |
| `229-02-voter-results-redraw` | 7 | `229-01-voter-results-redraw` |
| `229-02-a11y-smoke` | 28 | `229-01-a11y-smoke` |
| `229-02-analytics-default-standalone` | 28 | `229-01-analytics-default-standalone` |

Expected E2E count: +2, total 1267.

## Parked against adopted

| Parked | Difference in the adopted test |
| --- | --- |
| 227-el-1 | Gains the election's name and info text. Everything else is kept |
| 227-el-2 | `assertAxeScan` instead of `AxeBuilder`: the same tags and gates, plus its raw-translation-key check. A missing settings row throws from a helper instead of failing an `expect` |

Both lose their own `idOf`, which the spec already has.

## Screenshots

The results page with the name and info at 390 px and 1280 px, light and dark, was looked at. The name is bold and centred with the info below it in small secondary text. The classes proposed in the research were kept.

## Gates

Run: Prettier and ESLint on the changed files, `yarn typecheck:tests`, the frontend check, `yarn assert:comment-hygiene`, the vitest folders the plan names, `infra/scripts/posthog-read.test.ts` (9) and all dev-seed unit tests (1531). Not run: the complete set, which is plan 10's.

## Deviations from Plan

- 229-VALIDATION's two rows are filled in the commit of this summary, not in the code commit, because they name that commit.
- `ShareAction` is split into `openShareSheet` and `copyLink`, each answering how it ended, so `track` is called in one place outside both `try` blocks.
- The share event's catalogue row and docblocks are written; the generated page of `ShareAction` still says that no event is sent, until plan 08 regenerates it.

## Not verified

- A real share sheet. Headless Chromium has none, so its outcomes are proven in unit tests only. If a browser never settles `navigator.share`, Share stays inactive until the page is loaded again.
- The name with a screen reader: Kalle's walk.

## Self-Check: PASSED
