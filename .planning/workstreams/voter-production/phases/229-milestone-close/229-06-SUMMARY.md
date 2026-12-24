---
phase: 229-milestone-close
plan: 06
subsystem: E2E tests of the small ports and the research hooks
tags: [e2e, dev-seed, distance-metric, few-nominations, test-conditions, analytics, D-02, CLOSE-01]
requires: [229-05]
provides:
  - "perm-small-ports: dataset, project and spec"
  - "voter-research-hooks: a project at the end of the serial chain, also in analytics-default-standalone"
  - "voter-research-hooks-free.spec.ts in analytics-consent-free"
  - "test ids of the small ports, the research lines of the privacy page and the survey link"
affects: [229-07, 229-10, 229-11]
key-files:
  created:
    - packages/dev-seed/src/templates/e2e/perm/perm-small-ports.ts
    - tests/tests/specs/perm/perm-small-ports.spec.ts
    - tests/tests/specs/voter/voter-research-hooks.spec.ts
    - tests/tests/specs/voter/voter-research-hooks-free.spec.ts
  modified:
    - tests/playwright.config.ts
    - tests/tests/utils/testIds.ts
    - tests/README.md
    - tests/IDURA-TEST-RUNBOOK.md
decisions: []
metrics:
  completed: 2026-12-22
  tasks: 3
---

# Phase 229 Plan 06: Small Ports and Research Hooks Summary

The last 20 parked browser tests, eight of phase 227 and twelve of phase 228, are part of the suite, and no parked spec is left: all 46 rows of the table in 229-VALIDATION have a commit and runs. The chain run is green with 1179 tests, and the suite lists 1314. No product code changed.

The chain run is also:

- the first run of the 50 identity-provider tests since the merge, all green;
- the run of record of the question weight fix 357198e415: `perm-question-weights` passed in it, 7 of 7.

## Commits

| Commit | What |
| --- | --- |
| bf2aa20f8 | The `perm-small-ports` template, its contract test, setup and teardown |
| 377d68900 | The small-ports spec, its chain entry, the test ids and README rows; the parked file removed |
| f4ae2fd6d | The two research-hooks specs, the project `voter-research-hooks`, the moved dependencies, README and runbook; both parked files removed |

## The two scores

The voter's walk answers `5` on the Likert question and ranks a above b. `[CA1A]` answers `4` and ranks b above a.

| Question | Difference |
| --- | --- |
| Likert, one dimension | `5` and `4` are a quarter of the scale apart: 1/4 |
| Ranking of four choices, six pairs, each weighing 1/6 | Opposite on the pair a-b, equal on the other five |

- **Manhattan:** (1/4 + 1/6) / 2 = 0.2083, so 79 %.
- **Euclidean:** the ranking's pair counts 1/√6. √((1/4)² + 1/6) / √2 = 0.3385, so 66 %.
- **Directional**, which the app does not offer: (1/4 + 1/4) / 2 = 0.25, so 75 %.

A script on `packages/matching` gave the same three values before the assertions were written. The browser showed 79 % and 66 %, and 75 % in red run 7.

## Titles

`perm-small-ports` (8): S1 nothing changes by default; S2 the euclidean metric changes an intermediate score; S3 a stored directional metric falls back to manhattan; S4 the results warn of few candidates on the candidate tab only; S5 the constituency picker announces few candidates; S6 the question number follows the category tag; S7 the basic info shows the arguments, pros before cons; S8 range labels frame the ranking list and the comparison.

`voter-research-hooks` (8): R1 without parameters nothing is stored and no batch carries a research field; R2 a test condition applies its variant and goes on the event batches; R3 a tracking id goes on the event batches and never on a pageview-only batch; R4 the condition and the tracking id survive a reload in the tab; R5 an unknown condition keeps the stored one and a malformed tracking id is ignored; R6 the survey link carries the tracking id and the visit id; R7 the privacy page names the condition and the tracking id; R8 the results preview sends shown, open, close and entity events.

`voter-research-hooks-free` (4): F1 a sensitive event carries the tracking id and no visit id; F2 a non-sensitive event carries the visit id and the tracking id; F3 a pageview-only batch carries neither research field; F4 the preview entity event carries the tracking id and no visit id.

## Red: `229-06-red-small-ports-<n>`

Run 1 is the plan's; its failing set is the plan's six. The others are additions, some with `--grep`. Every line is in the committed spec.

| Run | Product edit | Failed at |
| --- | --- | --- |
| 1 | `toDistanceMetric` always gives Manhattan | S2, line 127: score, expected 66%, received 79% |
| 1 | Results warning not rendered | S4: `voter-results-few-nominations-warning` count 1, received 0 |
| 1 | Picker's status region not rendered | S5: `voter-constituencies-few-nominations` count 1, received 0 |
| 1 | Number beside the tag not rendered | S6: `question-heading-number`, element not found |
| 1 | Arguments not rendered in the basic info | S7: `question-basic-info-arguments` visible, not found |
| 1 | Range labels of the ranking input not rendered | S8: `ranking-range-top`, not found |
| 2 | Results warning always shown | S1, line 193: count 0, received 1. S4, line 257, on the organization tab: count 0, received 1. S5, line 277, with the picker alone: count 0, received 1 |
| 2 | The tag keeps its suffix | S6, line 308: "[QC-OPIN] Opinion questions 1/2" |
| 2 | Cons before pros | S7, line 331: pros precede cons, received false |
| 2 | Top label not rendered in the comparison | S8, line 344: `ranking-compare-range-top`, not found |
| 3 (S1, S5, S6) | Number always shown | S1, line 203: count 0, received 1 |
| 3 | Picker's region always rendered | S5, line 284, with no place listed: count 0, received 1 |
| 4 (S1, S5, S6) | Arguments always shown | S1, line 207: count 0, received 1 |
| 4 | Number before the tag | S6, line 309: tag precedes number, received false |
| 4 | Picker's region without `role="status"` | S5, line 270: role, received "" |
| 5 (S1) | Ranking input always has a top label | S1, line 211: `ranking-range-top` count 0, received 1 |
| 6 (S1) | Comparison always has a top label | S1, line 195: `ranking-compare-range-top` count 0, received 1 |
| 7 (S2, S3) | The stored-settings schema accepts `'directional'`, and `toDistanceMetric` maps it | S3, line 127: score, expected 79%, received 75% |

In run 2 `toDistanceMetric` mapped `'directional'` too, and **S3 stayed green**: the stored-settings schema drops the unknown name before the mapping sees it. The fallback therefore has two layers, and run 7 removed both, with `app-shared` rebuilt and Vite's cache dropped.

S1 and S3 are the plan's controls, green in run 1. Both now have a red of their own.

## Red: the research hooks

The plan's edits, in both stand-alone projects through the wrapper: no `applyResearchParams` call and no preview `track` call. The failing sets are the plan's: seven gated, three consent-free, and the canonical files green.

| Test | Failed at |
| --- | --- |
| R2, R4, R5 | line 107: `sessionStorage appContext-testCondition is not "B"`, received null |
| R3 | line 293: `trackingId` of the event batches, expected "r_1", received undefined |
| R6 | line 373: the link's `href` ends in `&t=` |
| R7 | line 390: `voter-privacy-tracking-id`, not found |
| R8 | "resultsPreview_shown was not sent" |
| F1, F2 | lines 111, 132: `trackingId` of the batch, received undefined |
| F4 | "resultsPreview_entity was not sent" |

Runs: `229-06-red-analytics-default-standalone` (7 failed, 29 passed) and `229-06-red-analytics-consent-free` (3 failed, 8 passed).

Additions, isolated, `229-06-red-research-<n>`:

| Run | Product edit | Failed at |
| --- | --- | --- |
| 1 (R1, R3) | Every tab gets condition `B` | R1, line 205: steps count 0, received 1. R3, line 294: `testCondition`, expected undefined, received "B" |
| 2 (R2, R5 to R8) | The variant is not applied on the server | R2, line 238: the server-rendered start link still leads to the intro |
| 2 | An unknown condition is stored | R5, line 349: expected "B", received "Z" |
| 2 | The survey link gets no visit id | R6, line 378: not a UUIDv7 |
| 2 | The privacy page never names the condition | R7, line 389: not found |
| 2 | A closed preview sends `shown` | R8, line 409: expected [], received one `resultsPreview_shown` |
| 3 (R3, R4, R8) | Every batch carries the research fields, before consent too | R3, line 277: a pre-consent pageview batch carried "r_1" |
| 3 | A URL without the parameter clears the condition | R4, line 317: steps after the reload, not found |
| 3 | `shown` is sent at each opening | R8, line 429: expected 5 events, received 6 |
| 5 (free) | Every batch carries the research fields | F3, line 145: a pageview-only batch carried the tracking id |
| 5 | No event gets a visit id | F2, line 133: UUIDv7 expected, received false |
| 5 | The log record drops the tracking id | F1, line 115: no log record with the id |
| 6 (free) | Sensitive events get the visit id | F1, line 112, and F4, line 170: visit id, expected false, received true |
| 7 (F1) | The log record always has `session.id` | F1, line 120: expected [], received one record |
| 8 (R1, R5) | The tracking id has a stored default | R1, line 216: a batch carried "none" |
| 8 | Any string is a valid tracking id | R5, line 350: expected "r_1", received 65 times x |
| 9 (R1) | An unusable default is stored | R1, line 218: the stored tracking id, expected null |

**Not evidence:** run 4 made the edits of run 8 and both tests stayed green, because the served module did not hold the edit; it followed another edit of the same file within milliseconds. With a fresh server the served module held it, and run 8 failed.

R1 and F3 are the plan's controls, green under its edits, and both have a red of their own. Assertions no edit turned red: the texts of the two warnings, the single `open {auto}`, the exact keys of the entity event, and the device-state check at the end of R1.

## Green

| Run | Passed |
| --- | --- |
| `229-06-iso-perm-small-ports`, isolated, the final spec | 8 |
| `229-06-analytics-default-standalone`, of record | 36 (34 and 2 of the seed) |
| `229-06-analytics-consent-free`, of record | 11 (9 and 2 of the seed) |
| `229-06-contestant-identity-provider-matrix`, of record | 1179; every project at its expected count |

The three runs of record are on f4ae2fd6d with a clean tree, not void, nothing skipped or flaky. In the chain run `voter-research-hooks` started after the last test of `voter-prefs-tracking` had ended, and the identity-provider setup started after `voter-research-hooks`. `229-06-debug-small-ports-1` is a first trial run, green, and not evidence.

Count: +18, 1296 to 1314 listed.

## Parked against adopted

| Test | Difference | Reason |
| --- | --- | --- |
| S1 | The question has stored arguments while their absence is asserted | The dataset has none, so the setting's default would not have been tested |
| S2, S3 | Exact 79 % and 66 % instead of "between 0 and 100", "differs" and "equal" | Plan; the exact scores imply all three |
| S5 | The picker has exactly one combobox, instead of at least one | The dataset has one group |
| other small ports | none | |
| R1 to R8 | none | |
| F1 to F4 | none | |

Changed without touching an assertion: test ids are constants; no console output; the scores are no longer attached; S1 to S8 name the dataset's own rows; the detour over a second election is gone; the picker walk no longer handles a consent prompt, which this dataset never shows; a question's custom data is restored as it was read, `null` included.

## Gates

Run and green: Prettier and ESLint on the changed files, `yarn typecheck:tests`, `yarn assert:comment-hygiene`, dev-seed unit tests (1562), `yarn test:unit:tests` (620), `assert:a11y-scan-wiring`, `assert:e2e-coverage-tags`. ESLint ignores `tests/playwright.config.ts` by its own configuration.

Not run: the frontend check, as no frontend file changed, and the complete set, which is plan 10's.

## Deviations from Plan

- Extra red edits beyond the plan's, so that the controls and the "does not" claims have a red of their own.
- The extra red runs of the research hooks are isolated runs against a server of mine with the same mode variables, not R3 runs. The plan's own red runs went through the wrapper.
- 229-VALIDATION's 20 rows are filled in this summary's commit, because they name the code commits and the run of record.
- The config's docblock said that `perm-organization-editing` follows `perm-org-matching`; it now names `perm-small-ports`.

## Self-Check: PASSED
