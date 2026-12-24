# Phase 229: Milestone Close - Research

**Researched:** 2026-12-22
**Tree:** `feat/voter-production-readiness` at 03730ee5c (after the merge 005ac56b7 of base 1fe3f8ec2)
**Domain:** E2E adoption, accessibility sign-off, CI evidence, two small product changes, docs
**Confidence:** HIGH for the code, counts and strings; MEDIUM for run times; see the Assumptions Log

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

#### D-01 Merge the base first (Kalle)
`origin/akita-ship-wip` is **merged** into `feat/voter-production-readiness` before anything else in the phase. No rebase and no force-push. This replaces the handoff's `rebase --onto` plan.
- At 1fe3f8ec2 the base is 8 commits ahead (v2.21: Admin kit, question drafts, import and export) and a trial `git merge-tree` reports 26 conflicting files. Fetch again at execution: the base may have moved.
- Both sides added migrations 00033-00035. The base keeps its numbers (up to 00037); ours (`public_branding`, `account_mail_branding`, `public_posters`) take the next free ones, with `migrations.manifest.json`, the declarative schema, pgTAP and every reference to the old numbers following. `deploy/staging` is at 00025, so it has applied none of them. Other hosted databases were not checked.
- A file that merges without a conflict can still be wrong: both sides changed the Admin App, `AdminNav`, routes, events, the seed writer and app-shared exports. The merge closes only on the full local gates and targeted runs of the affected projects.

#### D-02 Adopt all seven parked throwaways, tidied (Kalle)
All 46 tests of 224 (6), 225 (7), 226 (11), 227 (8 + 2) and 228 (8 + 4) become canonical: test ids registered in `testIds.ts`, tests that write shared rows given a dataset of their own or `workers: 1`, overlaps merged. A test may be merged into another only when every assertion survives; record where each of the 46 went. The parked copies are then removed. Notes for adoption are in 225-VERIFICATION, 227-11-SUMMARY and 228-12/228-13-SUMMARY.

#### D-03 One full run, on the final code (CLOSE-01)
Made after the merge, the adoption and every fix. Judged against the last full run with the summed per-phase deltas, plus the base's own delta from v2.21 and the adopted tests. The E2E Hard Rule holds. Any later change to product or test code voids it as the closing evidence.

#### D-04 Accessibility sign-off: automated, then Kalle's walk (CLOSE-02)
- Automated: axe in both colour schemes, keyboard, 320 px reflow and overflow, and screenshots, over the front page, top bar, content pages, video, weights and live results. Findings are fixed in the phase.
- Then **one** consolidated checklist for Kalle covering screen reader and device checks, folding in every open human item of 219 and 222-228. CLOSE-02 is complete only when Kalle has walked it; until then it is recorded as awaiting the walk, never as passed.

#### D-05 CI evidence and visual baselines through an evidence branch (Kalle authorizes the push)
Pushing one-commit `ci-evidence/229-*` branches is authorized, as in 221/222 (a single commit on `origin/main` without `.planning/`; 221-15-SUMMARY records why). The `Voter Results - Desktop` and `- Mobile` baselines are re-captured from CI's Linux actuals only after the diff is seen to show nothing but intended changes. If the artifacts cannot be downloaded here, ask Kalle to fetch them. No other branch may be pushed.

#### D-06 Results page with one election to show (Kalle)
When the project has several elections but exactly one of the voter's selected elections has nominations, the page shows that election's **name as plain text** where the picker was, with its **info text** below when it has one. No one-option picker. It applies both when the voter selected one election and when they selected several of which one has nominations. Unchanged: a project with a single election shows neither, and two or more elections with nominations show the picker.

#### D-07 Share event (Kalle's privacy approval, 2026-12-22; replaces 223's A8)
`share {method: 'sheet' | 'clipboard', outcome: 'completed' | 'cancelled'}`
- `sheet` + `completed` when the share sheet resolves; `sheet` + `cancelled` on its `AbortError`; `clipboard` + `completed` when the link is copied, also as the fallback after a failed sheet. A failed copy sends nothing. `clipboard` + `cancelled` cannot occur, and the schema should refuse it.
- Not sensitive; the consent rules of every other event. No address, page, app or recipient.
- A schema member, fixtures, catalogue row, the ShareAction docblock ("no analytics event is sent" becomes untrue), tests, and a dated addendum to 228-PRIVACY-REVIEW.md.

#### D-08 Investigate the slow second tab (Kalle)
Find why the second Contestant App tab spent 9.5 s between the document's answer and its first data request (fc6925984, 227-08-SUMMARY). If the app causes it, fix the app and return the wait to its former budget. If it is this 4-CPU host, keep `CONTESTANT_HOME_SHOWN_TIMEOUT` and record the evidence. If the cause cannot be established, say so rather than choosing one.

#### D-09 Phase 223 assumptions (Kalle)
A1-A7 and A9-A12 are confirmed. A8 is replaced by D-07.

#### D-10 Translations: a review sheet, not a blocker (Kalle)
One sheet of every new da, et, fr and lb string of the milestone beside its English, for native reviewers, including the strings of this phase. The milestone may close with the review listed as open.

#### D-11 Docs and skills (CLOSE-03)
Check, do not assume, that the docs site and skills describe branding, the video player, weights, live results and the new settings after the merge. Known item: a test condition's `contestantApp.servedEntityTypes` adds to the stored map rather than replacing it (228-VERIFICATION, info 2).

### Claude's Discretion
- Plan split and the order after the merge; which new datasets the adopted tests need; the form of the checklist and the review sheet.
- Whether the closing full run is made here (3 workers) or read from the evidence branch as well.

### Deferred Ideas (OUT OF SCOPE)
- Cutting the branch into a review stack, after the milestone closes.
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| CLOSE-01 | One full E2E run is green and judged against the last full run with the summed per-phase deltas. Screenshot baselines are regenerated only in the visual container. | § D-02, § D-03, § D-05 |
| CLOSE-02 | The Voter App's changed flows pass an accessibility sign-off in both colour schemes and at 320 px: front page, top bar, content pages, video, weights and live results. | § D-04 |
| CLOSE-03 | The docs site and the project skills describe branding, the video player, weights, live results and the new settings. | § D-11 |
</phase_requirements>

## Summary

The merge is in and its targeted runs are green. What remains is mostly assembly: 46 tested but parked specs to host, two small product changes, some accessibility tests, one full run, one evidence branch and three documents (checklist, translation sheet, docs fixes).

Five findings shape the plan:

1. **The CI `e2e-tests` job will probably time out as it stands.** It is limited to 70 minutes and took 62 at 1110 tests (todo `2026-12-18-ci-e2e-job-near-timeout.md`). The default suite is now 1265 tests and becomes about 1330. Raise the limit or shard before the evidence push.
2. **The comparison base is `223-close-perm-closed-project` (1127/1127 at 93191c052), not 220 or 221.** Its run data is not on this machine, but its per-project counts are reproduced exactly by `playwright test --list` at that commit. From there to HEAD is +138, fully explained.
3. **The 227 small-ports tests must not go on `e2e/base`.** They change a shared settings row that some 40 parallel projects read. They need their own dataset.
4. **Accessibility gaps are real.** About, Info and Intro have no axe test at all, weights and live results have only parked ones, and the only voter page tested at 320 px is the question page with a video.
5. **The docs have one real gap.** Seven new settings are missing from the developers' settings table, though the publishers' guide describes them. Also missing are the `servedEntityTypes` note, a section in the `components` skill and what D-06 and D-07 change.

**Primary recommendation:** do the product changes (D-06, D-07, any D-08 fix) first, then adopt the specs and add accessibility tests in the same new datasets, then docs, the string sheet and the checklist, then the evidence branch and baselines, and make the full run last.

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Single-election name and info (D-06) | Browser / SSR (results layout) | - | Presentation of values the voter context already has |
| Share event (D-07) | Browser (`ShareAction`, tracking service) | API (relay re-parses with the same schema) | The outcome is known only in the browser; the relay enforces the vocabulary |
| Adopted tests | Test harness (`tests/`) | `packages/dev-seed` (datasets) | No product code |
| Accessibility findings | Browser | - | Fixes belong to the component that fails |
| Baselines, evidence | CI (Linux container) | - | Font rasterisation differs elsewhere |

## Project Constraints (from CLAUDE.md)

- E2E Hard Rule: no failing, flaky or "did not run" test; targeted runs inside the phase, each new or rewritten test red first and then green; one complete full run at the end.
- One `tests/scripts/e2e-run.sh ... --project <p>` run per project: the wrapper keeps only the last `--project`. Exit 8 with `VOID-host-suspend.txt` is not evidence.
- A document View Transition never runs with names while a modal is open. The `(located)` load never reads the URL tracked.
- Never destructure a reactive accessor; never alias `dataRoot`.
- Comment hygiene: no history, no plan or decision ids. The parked headers say "throwaway" and "Phase 229"; those words go.
- WCAG 2.1 AA; strict TypeScript; all user-facing strings in every locale; `.agents/code-review-checklist.md`.
- After a schema change `yarn db:types`. None is expected here.
- No secrets in commits. Only `ci-evidence/229-*` may be pushed (D-05).

## D-02: the 46 parked tests

All 46 restore what they change in `finally`. 45 still hold after the merge as written. One, the first of 227-elections, asserts that a results page with one election shows no picker; that stays true, but it must also assert D-06's name. [VERIFIED: codebase read; none was re-run after the merge]

### Where each goes

| Parked spec | Tests | Host project | Spec file | Dataset | Notes |
|---|---|---|---|---|---|
| 224 content pages | 6 | **new** `perm-content-pages` | `perm/perm-content-pages.spec.ts` | new triad; customization with `poster` (light and dark) and `adminPoster` | Not `perm-front-page`: its `afterAll` empties the customization the tests rely on, so sharing would depend on file order |
| 225 weights | 7 | **new** `perm-question-weights` | `perm/perm-question-weights.spec.ts` | new triad; `buildMinimal`, 2 Likert-5 questions in one category, 2 candidates answering 3 | Expected scores 75/67/83 % depend on exactly this shape |
| 226 live results | 11 | `perm-org-matching` with `workers: 1` and a `specMatch` for two files | `perm/perm-results-preview.spec.ts` | existing (4 Likert-5; CA1A 5,1,5,5; CA2A 3,3,3,3) | Ran green there. The existing spec's `afterAll` restores only `organizationMatching`, so the two files are compatible |
| 227 elections | 2 | `perm-missing-nominations` (`workers: 1` if a second file is used) | the existing spec | existing, plus info text on one election (see D-06) | Merge into the existing file; keep every assertion |
| 227 small ports | 8 | **new** `perm-small-ports` | `perm/perm-small-ports.spec.ts` | new triad, below | Took 256 s on `e2e/base`; a small dataset should cut most of that |
| 228 research hooks | 8 | **new** `voter-research-hooks`, after `voter-prefs-tracking` | `voter/voter-research-hooks.spec.ts` | existing `perm-analytics-tracking` | Details below |
| 228 consent-free | 4 | `analytics-consent-free` with `workers: 1` | `voter/voter-research-hooks-free.spec.ts` | existing | Opt-in; not in the default run |

**`perm-small-ports` dataset:** one election; a constituency group with at least two constituencies, so the picker shows; category tags on; one Likert question with info text and pros and cons; one `preferenceOrder` question with range labels; two organizations; a candidate with intermediate Likert answers and a ranking. No perm dataset has a ranking question today; the `buildMinimal` helper has answer defaults for one. The Euclidean test's scores (51 to 41 on `e2e/base`) must be worked out again for the new dataset. [VERIFIED: codebase]

**`voter-research-hooks`:** `dependencies: ['voter-prefs-tracking']`. Then move the edge of `data-setup-identity-provider` (`playwright.config.ts:549`) and `data-setup-admin-auth` (`:1042`) from `voter-prefs-tracking` to the new project, because both replace the same settings row. Putting the file inside `voter-prefs-tracking` instead would force `workers: 1` on that project's 184 s of tests. Also add the file to `analytics-default-standalone` (`:1209`), with `workers: 1`.

**A new perm triad needs:** a template under `packages/dev-seed/src/templates/e2e/perm/`; registration in `templates/index.ts` and `src/index.ts`; `<name>.setup.ts` and `<name>.teardown.ts`; a unique external-id prefix that is no prefix of another; an entry in `PERM_CHAIN` (`playwright.config.ts:325`); a row in `tests/README.md` and its chain diagram. Setup and teardown take under 1 s each for datasets of this size. [VERIFIED: `229-01-admin-access-4/results.json`]

### Test ids to register in `tests/tests/utils/testIds.ts`

Not registered today [VERIFIED: grep of every id]:

- Content pages: `voter-about-hero`, `voter-about-source-link`, `voter-info-hero`, `voter-intro-hero`, `voter-results-hero`
- Weights: `voter-questions-weight`, `entity-opinion-weight`
- Preview: `voter-questions-preview`, and with the suffixes `-toggle`, `-item`, `-chip`, `-drawer`, `-list`, `-placeholder`
- Elections and constituencies: `election-selector-option-row`, `election-selector-option-few-warning`, `voter-constituencies-few-nominations`, `voter-constituencies-few-nominations-warning`, `voter-results-few-nominations-warning`
- Questions: `question-heading-number`, `question-basic-info-arguments`, `ranking-range-top`, `ranking-range-bottom`, `ranking-compare-range-top`, `ranking-compare-range-bottom`
- Research: `voter-privacy-test-condition`, `voter-privacy-tracking-id`, `survey-button`
- New with D-06: `voter-results-election-name`, `voter-results-election-info`

Already registered; use the constant: `voter-results-ingress`, `question-delete`, `voter-questions-heading`, `match-score`, `category-tag`, `voter-home-steps`, `header-share`, `header-share-status`.

### Overlaps

- 227-elections and the two canonical tests of `perm-missing-nominations.spec.ts` share the picker walk. The axe scan of the picker with the few-candidates note is a different state, so keep both scans.
- 228 test 7 (privacy page with research lines) differs from the `a11y-smoke` privacy scan in content. Keep it.
- 226 test 11 already scans light and dark; it becomes two `declareLightAndDarkScans`-style tests or stays one. The count changes with the choice; record it.
- No other parked assertion was found in a canonical spec. The safe default is no merging beyond the picker walk.

## D-03: the closing full run

### Comparison base

| Run | Commit | Tests | On disk here |
|---|---|---|---|
| **`223-close-perm-closed-project`** (use this) | 93191c052 | 1127/1127 | no |
| `220-12-perm-closed-project` | - | 1085/1085 | yes |
| `220-09-full-1` | - | 1059 | yes |
| `221-full-2` | - | 1041 | yes |

It is the last complete green run of the whole default suite. `playwright test --list --grep-invert @probe` at 93191c052 gives 1127, so its per-project counts can be regenerated at any time. [VERIFIED: listed at five commits]

### Expected counts

Without the 3 `@probe` tests, which the default run excludes (229-01-SUMMARY's figures include them):

| Step | Change | Total |
|---|---|---|
| 223 close | | 1127 |
| Phases 224, 225, 226, 228 | 0 | 1127 |
| Phase 227: `perm-missing-nominations` 1 to 2 | +1 | 1128 |
| Base v2.21: `admin-questions` +101; `admin-a11y-scan` +22; `perm-question-drafts` +7, with setup and teardown +2; `admin-access` 17 to 19; `admin-contestants` 46 to 48; `admin-nomination-review` 47 to 48 | +137 | **1265 (now)** |
| Adoption: `perm-content-pages` 6+2, `perm-question-weights` 7+2, `perm-small-ports` 8+2, `perm-org-matching` 3 to 14, `perm-missing-nominations` 2 to 4, `voter-research-hooks` 8 | +48 | **1313** |
| Accessibility tests of D-04 | about +14 to +20 | about 1330 |

Every other project is unchanged. Outside the default run: `analytics-consent-free` 5 to 9 and `analytics-default-standalone` +8. The phase must run `analytics-consent-free` on its own.

### Projects nobody has run since the merge

126 tests: `auth-service-contract` 2, `bank-auth` 14, `cold-entry-dataroot-contestant` 1, `contestant-identity-provider` 34, `contestant-identity-provider-matrix` 14, identity-provider setup and teardown 2, `perm-closed-project` 24 with setup and teardown 2, `invitation-contract` 16, `invitation-landing` 11, `performance` 1, `storage-cleanup` 3, `voter-alliance` 1, `voter-dark-mode` 1. All but `voter-alliance` and `performance` have not run since 223. **Run these before the closing run**, so that a surprise there does not cost a second one.

### Run time here

`229-01-admin-access-4` ran 1101 tests in 89.9 min with 3 workers. The untouched projects add about 8 min of worker time and the adopted tests a few serial minutes. Expect **about 100-115 min**. The figures of 18 and 42 min in the instructions are out of date for this host.

## D-04: accessibility

### Automated coverage today

"Parked" becomes covered with D-02.

| Flow | Axe light | Axe dark | 320 px | Keyboard |
|---|---|---|---|---|
| Front page | yes (`a11y-smoke`, `perm-front-page`, `perm-branding`) | yes | **gap** | tabs only; **share action gap** |
| Top bar | as part of the pages | yes | only with a video question | **gap** |
| About, Info, Intro | **gap** | **gap** | **gap** | **gap** |
| Results with hero and ingress | plain results only | plain results only | **gap** | partly |
| Video | yes, captions and settings (`perm-question-video:1389, 1397`) | **gap** | yes (`:1651`) | yes |
| Weights | **gap** | **gap** | **gap** | parked |
| Live results | parked | parked | **gap** | parked |
| Few-candidates notes, range labels | parked | **gap** | **gap** | - |

### Cheapest way to fill it

Add these to the adopted specs, whose datasets already put the page in the right state:

1. `perm-content-pages`: About, Info, Intro and results with a hero, in light and dark (8 tests), and one 320 px test over the four pages.
2. `perm-question-weights`: light and dark scan of a question with the weight control (2), and one 320 px test that includes the entity page's weight line.
3. `perm-results-preview`: 320 px with the preview open and with its drawer open (1).
4. `perm-front-page`: 320 px with steps, partner logos and a wide logo, and a keyboard press of the share action whose status is read (1-2).
5. `perm-question-video`: a dark scan (1), and 200 % captions staying clear of the controls (1; this automates item I2 of 222).
6. `perm-small-ports`: range labels at 320 px in both schemes (1), which automates a 227 item.

Use `assertAxeScan`, `declareLightAndDarkScans` (`utils/themedAxeScans.ts`), `NARROW_PHONE` and `phoneUse` (`utils/phoneViewports.ts`). The 320 px assertion used today is `scrollWidth <= 320` on the document. Take a screenshot in each scheme and at 320 px, attach it to the run and look at it.

Related open todo: `2026-10-07-174.1-nominations-page-overflows-by-5px-at-320.md`. The all-nominations page is not one of the six flows, but the cause is in `EntityCard`, which results and the preview's drawer also use. Measure it in this phase.

### Human items, consolidated

**Still valid, for the one checklist**

| # | From | Check |
|---|---|---|
| H1 | 223 | Real share sheet and clipboard on iOS Safari, Android Chrome and a desktop browser |
| H2 | 223, 224 | Look of the front page (steps, partners) and of the page heroes at 320, 390 and desktop, light and dark |
| H3 | 224 | A page video: captions, transcript, and how it feels when it stays while results tabs change |
| H4 | 224 | Usability of the Admin App's Content pages group |
| H5 | 222 | iPhone: icons centred (I1), 200 % captions under the controls (I2), settings sliders by touch and with VoiceOver (I4); fill in row 14 of 222-WALK (model and iOS version) |
| H6 | 225 | Screen reader: answer choices and Importance on one question. Look at the control, its tooltips and the entity line |
| H7 | 226 | Screen reader: the live results. Look with reduced motion on |
| H8 | 227 | Screen reader: a disabled election, and the constituency page's status note |
| H9 | 228 | Screen reader: the two research lines of the privacy page. Look at the one-time switch from default to condition settings |
| H10 | base, UAT 6 | Admin kit under this milestone's branding: one control look, kit colours, "Needs confirmation" headings |
| H11 | D-06 | Screen reader: the election name on the results page |

**After deployment, not this phase**

| From | Check |
|---|---|
| 219 | `curl` for CORS on the hosted Storage |
| 223 | Link previews as the crawlers of social networks draw them |

**Moved to the translation sheet (D-10):** 226 `questions.resultsPreview.*`, 227 eight keys, 228 two privacy lines.

**Automatable now, so off the list once the tests exist:** 222 I2 (part), 223 320 px header with a wide logo, 227 range labels at 320 px.

**Obsolete:** 223 A1-A12 (settled by D-09 and D-07); 226 auto-open latch (accepted 2026-12-21); 227 accordion rule (settled by D-06). 228's visit-id mode `none` log check is optional.

217, 218, 220 and 221 have no open human item.

## D-05: evidence branch and baselines

- `main.yaml` runs on pushes to `ci-evidence/**` and ignores only `.planning/**/*.md` (lines 4-29).
- Branches whose history differs from `main` by thousands of files started **no run**. One commit made with `git commit-tree` on `origin/main`, whose tree is the head tree without `.planning/`, does. [CITED: 221-15-SUMMARY:163] `origin/main` is still 340a20070. [VERIFIED: `git ls-remote`]
- **Timeout:** `e2e-tests` has `timeout-minutes: 70` and a comment naming a slowest run of 43 min 57 s, which is stale. The file's own rule is 1.5 times the slowest observed run, rounded up to a multiple of 5. From 62 min that is **95**; scaled to about 1330 tests (74 min) it is **115**. The guard `scripts/tests/ciJobTimeoutsGate.test.ts` allows up to 180. Set 115 with an updated comment. Sharding is the better long-term answer and stays in the todo.
- **Baselines:** four, under `tests/tests/specs/visual/__screenshots__/`.

| Baseline | Changed since it was captured? |
|---|---|
| Voter results, desktop and mobile | **Yes, expected.** The share icon in the header (4e6edeb14); seen in CI run 50329487313. Also possible: the header logo shrink (93191c052) and the Markdown ingress and hero (cd605eca0) |
| Contestant preview, desktop and mobile | Passed in run 50329487313. Since then 38acb928c, b662c4f06 and the base merge touched shared entity details; no change is expected |

  D-06 cannot change them: the results baselines are taken on `e2e/base` with an election picked, where both elections have nominations.
- **Artifacts:** in Phase 223 the artifact host could not be reached through the proxy here [CITED: 223-15-SUMMARY:111]; not tried again. The alternative is `tests/scripts/visual-container.sh`, which is CLOSE-01's "visual container". The image the script pins by digest is present locally. Render there, look at the diff, commit, and let CI confirm.

**Order:** settle all code, render the baselines in the container, push the evidence, then make the closing run. A baseline commit after the full run counts as a change to test files and would void it under D-03.

## D-06: one election on the results page

File: `apps/frontend/src/routes/(voters)/(located)/results/[[electionTab]]/+layout.svelte:171-188`. Add an exclusive branch to the picker's condition; see Code Examples.

- **Which election:** use `activeElection`. It is the tab's election when the address names one, otherwise the only one with nominations (`:76-81`, the same rule as `currentResultsElectionOf`). If a hand-written address names a selected election without nominations, the page then names the election it really shows. `electionsWithNominations[0]` would name another one.
- **No `+layout.ts` change.** Its guards count selected elections, not nominated ones; both cases already reach this branch.
- **Semantics:** a `<p>`, not a heading: Kalle asked for plain text, and the heading outline stays as it is. No live region either, since the text is there from the first render. A screen reader reads it after the ingress and before the entity tabs.
- **View transition:** give it no `view-transition-name`. The text does not change while it is shown, and a new name would be one more group painted above `root`. Do not reuse `results-election-select`: the browser would then morph the picker into the text when the selection changes.
- **Info text:** reuse the picker's info paragraph. Drop the `slide` for the single election, as it never changes.
- **No new string** is needed for the bare name.

**Unit tests** (`layout.svelte.test.ts`, § `the election picker`; the fake context already has every member needed): several selected with one nominated; one selected of several; info present and absent; single-election project shows neither; two nominated shows the picker and no name; zero nominated shows neither. Two existing tests ("makes the only selected election..." and "is not shown when the voter selected only one...") gain the name assertion.

**E2E:** `perm-missing-nominations` has both cases: naming el-1 alone, and the deep link el-1 + el-2 (el-2 has no nominations). `buildMinimal` writes no `info` for elections (`buildMinimal.ts:216-229`), so give el-1 one in the template and assert the info text in one case. No new test is needed.

## D-07: share event

**Schema.** Two members with the same `name` are impossible: zod throws `Duplicate discriminator value "share"`. Put the union in `attributes`. Verified in Node with the repository's zod: the three valid pairs pass, `clipboard` + `cancelled` fails at `attributes.outcome`, an unknown method fails at `attributes.method`, an extra key such as `url` fails, and `EVENT_NAMES`' reader (`events.schema.ts:355`) still works.

**What each press sends**

| What happens | Event |
|---|---|
| Sheet resolves | `sheet`, `completed` |
| Sheet rejects with `AbortError` | `sheet`, `cancelled` |
| Sheet rejects otherwise, copy succeeds | `clipboard`, `completed` only |
| No Web Share API, copy succeeds | `clipboard`, `completed` |
| Copy fails, with or without a sheet before it | nothing |

Send **after** the copy resolves and outside its `try`, so that an error in tracking can never announce "copy failed".

**Consent and tracking.** `getAppContext()` already gives `track`, a stable function that is safe to destructure. The gates (`sendPolicy.ts`) apply when a batch is sent, so nothing else is needed. `ShareAction` is rendered only by `VoterTopBarActions`.

**Every place to change**

| Place | Change |
|---|---|
| `lib/analytics/events.schema.ts` | the member; `share` in the not-sensitive explanation above `SENSITIVE_EVENTS` |
| `lib/analytics/events.fixtures.ts` | one sample; a missing one does not compile |
| `lib/analytics/events.schema.test.ts` | refusals (`clipboard` + `cancelled`, unknown method, extra `url`), the three accepted pairs, not sensitive |
| `ShareAction.svelte` | the calls and the docblock |
| `ShareAction.svelte.test.ts` | `expectNoTracking()` stays only for a failed copy; the others assert exactly one call |
| `developers-guide/configuration/analytics/+page.md` | a catalogue row; `eventCatalogue.test.ts` fails without it |
| generated `ShareAction/+page.md` | regenerate |
| `228-PRIVACY-REVIEW.md` | dated addendum |

No change needed: `infra/scripts/posthog-read.sh` and its test follow `SENSITIVE_EVENTS` only; the relay, `toLogRecord`, `load-check` and batch tests go over the schema.

**E2E:** one test of the `clipboard` event in `voter-prefs-tracking` is optional. The unit tests cover every branch, and headless Chromium has no share sheet to test. If added, count it.

## D-10: translation sheet

Compared by key: merge base 77965c408, base tip 1fe3f8ec2 and HEAD, over `apps/frontend/messages/<locale>/*.json`. A string is ours when its HEAD value differs from **both** older trees.

| Locale | New | Changed | Total | Equal to the English |
|---|---|---|---|---|
| da | 252 | 3 | 255 | 11 |
| et | 252 | 3 | 255 | 8 |
| fr | 252 | 3 | 255 | 10 |
| lb | 252 | 3 | 255 | 9 |

**255 keys, 1020 strings.** The key set is the same in all seven locales, and no string was changed by both sides. The changed ones are `about.content`, `about.organizationMatching.content` and `components.video.progressValue`. [VERIFIED: script]

- 206 of the 255 are Admin App branding strings (`adminApp.branding.*`), which only administrators see. **Put the 49 public strings first**: `components.video.*`, `components.share.*`, `questions.resultsPreview.*`, `questions.weights.*`, the `fewNominations` and `noNominations` groups, `dynamic.*`, `privacy.analytics.*`, `about.*`.
- Mail templates gained markup but no new wording, so nothing outside `messages/` belongs on the sheet.
- Generate the sheet with a script after the last string change, one table per locale: key, English, translation, column for the reviewer. D-06 and D-07 add no strings.
- v2.21's own Admin strings also await native review (PROJECT.md). They are not on this sheet.

## D-11: docs and skills

Settings taken from the diff of `dynamicSettings.type.ts`, `dynamicSettings.ts` and `staticSettings*` against the base tip.

| Topic | Developers' guide | Publishers' guide | Skills | Verdict |
|---|---|---|---|---|
| Branding, theme, fonts, images, page heroes | app-customization, styling, static-settings, admin-app, email | app-settings | `database`; `openvaa-review` design lens | fine |
| `header.background` | app-settings | app-settings | - | fine |
| `header.showShare`, `frontPage.showSteps`, `frontPage.skipIntro`, `about.showOrganizationMatching`, `about.showSource`, `info.showElectionDate`, `intro.showSteps` | **missing from the settings table** of app-settings (`showShare` is mentioned in app-customization) | app-settings | - | **missing**: seven rows |
| `video.waitingLoop`, `video.startMode`, captions, transcript | app-settings, video-content | app-settings, additional-data | **missing** | skill gap |
| `matching.questionWeights`, `distanceMetric` | app-settings | app-settings, matching | `matching` | fine |
| `questions.autoAdvance`, `showQuestionNumber`, `showArgumentsInBasicInfo` | app-settings | app-settings | - | fine |
| `questions.resultsPreview.*` | app-settings, analytics | app-settings, the-voter-see-when-using | `components` (reactivity only) | skill gap |
| `elections.fewNominationsWarning` | app-settings | app-settings | - | fine |
| `testConditions`, `trackingId` | app-settings, analytics | app-settings, what-data | analytics lens | **missing note**, below |
| `rangeLabels` | data-import-and-deletion | the-statements-or-questions-posed | - | fine |
| Removed `headerStyle` | no mention left | none | none | fine |
| Features page | - | states live results and weights as available | - | fine |

This was a check by name in every page plus a reading of the test-condition and features text, not a full proofreading.

**To do**

1. `testConditions`, in both guides (developers `:169`, publishers `:297`): a map such as `contestantApp.servedEntityTypes` is merged key by key, so a variant can add a type or change one, but leaving a type out does not remove it.
2. `components` skill: a short section on the video player, `PageHero`, the weight control and `ResultsPreview`: where each lives, the setting that turns it on, and the rule it must keep.
3. The rows and pages of D-06 and D-07, then regenerate.
4. Developers' app-settings table: add the seven missing rows, with the defaults of `dynamicSettings.ts` (`true`, `false`, `false`, `true`, `true`, `true`, `true` in the order above). No test holds this table equal to the settings type, which is why the gap went unseen.

**Generated docs:** last written by the merge commit 005ac56b7. Later commits changed branding components under `lib/admin` and `AdminTopBarActions.svelte`, and 229-01 reports that the generators left no diff. Run `yarn workspace @openvaa/docs generate:docs` once at the end regardless.

## Leftovers

| Item | Judgement |
|---|---|
| Question import does not validate `custom_data.video` | File as a todo. An invalid video is ignored by the voter app, and the import is v2.21's feature |
| Range labels' languages are not reported as unserved locales | Same todo: harmless, only unreported |
| Browser test of a branding upload over 512 KB | **Worth one test** in `perm-branding-editor`: upload a poster of 1-2 MB (limit 5 MB). The exemption in `bodySizeHandle.ts` was broken by the merge once and only unit tests hold it. Count +1 |
| Unused admin-context mock in `Layout.svelte.test.ts` | Remove |
| Todo `2026-10-02-voter-statement-weights-and-live-top-results-not-implemented.md` | Close: done by 225 and 226 |
| Todo `2026-11-28-video-playlist-and-custom-captions.md` | Captions done; reduce to the playlist |
| Todo `2026-11-28-localized-publisher-logo.md` | **Not done.** `publisherLogo` is still one `StoredImageSchema` (`storedCustomization.schema.ts:44`) with no `byLocale`, although heroes and partner logos have it. No requirement asks for it; keep open |
| Todo `2026-05-10-incorporate-luxembourg-and-danish-vaa-changes.md` | Update with what 227 ported |
| ROADMAP | The 229 row still says not started and "Plans: TBD" |
| `multi-tenant-foundations` | PROJECT.md warns that it uses migrations 00038, 00039 and pgTAP 84. Ours now take 00038-00040. Whichever merges second renumbers |

REQUIREMENTS: only CLOSE-01 to CLOSE-03 are open; the other 51 are ticked.

## Standard Stack

No new library. Everything needed is in the repository.

| Tool | Purpose |
|------|---------|
| `@playwright/test`, `@axe-core/playwright` (through `utils/axeScan.ts` only) | E2E and axe |
| `@openvaa/dev-seed` `buildMinimal` | datasets |
| `zod` | event schema |
| `tests/scripts/e2e-run.sh`, `tests/scripts/visual-container.sh` | runs and baselines |

**Installation:** none.

## Package Legitimacy Audit

This phase installs no package. slopcheck was not needed.

**Packages removed due to slopcheck [SLOP] verdict:** none
**Packages flagged as suspicious [SUS]:** none

## Architecture Patterns

### System Architecture Diagram

```
voter-journey, contestant-journey, ... (e2e/base, parallel)
        |
        v
PERM_CHAIN, one dataset at a time (one shared settings row)
  ... perm-front-page -> [perm-content-pages] -> ... perm-missing-nominations (+2)
  ... perm-org-matching (+11, workers 1) -> [perm-question-weights] -> [perm-small-ports] -> ...
        |
        v
data-setup-perm-analytics-tracking -> voter-prefs-tracking -> [voter-research-hooks]
        |                                                         |
        |                         +-------------------------------+
        |                         v                               v
        |              identity-provider projects          Admin App projects
        v                         |                               |
   (teardown last)                +--------------> perm-closed-project (last)

separate process, ANALYTICS_CONSENT_MODE=free: analytics-consent-free (+4)
```

Brackets mark new projects. The exact place of a new entry inside `PERM_CHAIN` does not matter, but it must not be last: `PERM_CHAIN_TAIL` is what the analytics setup waits for, and it is derived from the last entry.

### Recommended Project Structure

```
packages/dev-seed/src/templates/e2e/perm/   # three new templates
tests/tests/setup/                          # their setup and teardown files, beside the existing ones
tests/tests/specs/perm/                     # adopted perm specs
tests/tests/specs/voter/                    # adopted research-hook specs
```

### Pattern 1: a spec that writes the shared settings row
**What:** its own dataset in `PERM_CHAIN`, or `workers: 1` when two files share one.
**When to use:** always, when a test calls `updateAppSettings` or writes the customization.

### Anti-Patterns to Avoid
- **Writing settings on `e2e/base`:** some 40 parallel projects read that row.
- **`AxeBuilder` in a spec:** `scripts/assert-a11y-scan-wiring.mjs` fails it. The 226 and 227-elections specs do this today and must use `assertAxeScan`.
- **Two `--project` flags in one wrapper run:** only the last counts.

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Light and dark scans | a scan loop | `declareLightAndDarkScans` | proves the dark theme was applied |
| 320 px context | a hand-set viewport | `phoneUse(NARROW_PHONE)` | same settings everywhere |
| Refusing a bad share pair | a check in `ShareAction` | the schema's union | the relay enforces it too |
| Per-project comparison | counting by hand | `playwright test --list` and the run's `results.json` | 160 projects |

**Key insight:** nearly everything here exists; the risk is in ordering and bookkeeping.

## Common Pitfalls

### Pitfall 1: a late change voids the closing run
**What goes wrong:** a baseline, docblock or fix lands after the 100-minute run.
**How to avoid:** make the run the last plan; before it, run the 126 untouched tests and the CI evidence. Documentation outside product and test code may follow it.

### Pitfall 2: CI cancels the e2e job at 70 minutes
**Warning signs:** the job ends as cancelled, not failed, and its artifact may be incomplete.
**How to avoid:** raise `timeout-minutes` in the evidence tree and on the branch.

### Pitfall 3: scores that depend on the dataset
**What goes wrong:** 225's and 227's expected percentages were measured on particular answers.
**How to avoid:** work the numbers out from the new dataset first, then write the assertion.

### Pitfall 4: an evidence push that starts no run
**Why it happens:** a branch with full history, or a commit that touches only planning Markdown.
**How to avoid:** one `git commit-tree` commit on `origin/main` without `.planning/`; then confirm that the run exists.

### Pitfall 5: adopted tests that are never seen red
**How to avoid:** break the product line each adopted spec depends on, or invert its expected value, once per behaviour, and record it.

### Pitfall 6: tracking inside the copy's `try`
**What goes wrong:** an exception from `track` would announce a failed copy.
**How to avoid:** track after the `try`.

## Code Examples

### D-06, the exclusive branch

```svelte
{#if voterCtx.dataRoot.elections.length > 1}
  {#if electionsWithNominations.length > 1}
    <!-- the picker and its info text, unchanged -->
  {:else if electionsWithNominations.length === 1 && activeElection}
    <p class="mb-sm text-center font-bold" data-testid="voter-results-election-name">{activeElection.name}</p>
    {#if activeElection.info}
      <p class="text-secondary text-center text-sm" data-testid="voter-results-election-info">{activeElection.info}</p>
    {/if}
  {/if}
{/if}
```

The classes are a proposal; judge them on a screenshot.

### D-07, the schema member

```typescript
/** The voter shared the front page's link: by which means, and whether the share went through. It carries no address, page or recipient. */
z.strictObject({
  name: z.literal('share'),
  ...COMMON,
  attributes: z.discriminatedUnion('method', [
    z.strictObject({ method: z.literal('sheet'), outcome: z.enum(['completed', 'cancelled']) }),
    z.strictObject({ method: z.literal('clipboard'), outcome: z.literal('completed') })
  ])
})
```

## State of the Art

| Old | Current | Impact |
|-----|---------|--------|
| Full run "18 min" or "42 min" | about 90 min for 1101 tests here | plan the last wave around it |
| CI slowest e2e run "43 min 57 s" | 62 min observed at 1110 tests | the limit needs raising |
| `AxeBuilder` in specs | `assertAxeScan` only | two parked specs need changing |

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | The CI e2e job would exceed or come close to 70 min at about 1330 tests (scaled from one run) | D-05 | None if the limit is raised anyway |
| A2 | The full run takes 100-115 min here | D-03 | Scheduling only |
| A3 | The 46 parked tests still pass after the merge; they were read, not run | D-02 | Some adoption tasks become fixes |
| A4 | The artifact host is still unreachable from here | D-05 | None; the container is the fallback |
| A5 | The contestant preview baselines are unchanged | D-05 | Two more baselines to look at |
| A6 | Moving the two setup edges to `voter-research-hooks` keeps the teardown order | D-02 | Settings collisions; `--list` cannot show it, a targeted run can |

## Open Questions

**For the planner**

1. Does `perm-org-matching` with 14 tests stay clear, or is a dataset of its own better for live results? Start with sharing: it is proven.
2. Does the 5 px overflow in `EntityCard` appear on the results page at 320 px? Measure early; if it does, the fix belongs to this phase.
3. D-08's result may change contestant budgets or product code, so it must land before the closing run.

**Only the operator can answer**

1. **CI artifacts:** if they cannot be downloaded here, will Kalle fetch `e2e-run-visual`, or is a render in the local visual container enough, with CI confirming it? Recommendation: the container.
2. **CI time limit:** is raising `e2e-tests` from 70 to 115 minutes acceptable for now, with sharding left as a todo?
3. **Migration numbers:** who tells `feat/multi-tenant-foundations` that 00038-00040 are taken, or do ours move if that branch merges first?
4. **The walk:** which devices and screen readers are available, and when? CLOSE-02 stays open until then.
5. **Native reviewers:** who reviews da, et, fr and lb, and may the Admin App's strings wait?
6. **Localized publisher logo:** may the todo stay open past this milestone?

## Environment Availability

| Dependency | Required By | Available | Notes |
|------------|------------|-----------|-------|
| Supabase stack, dev server port | all runs | in use by the D-08 debugger during this research | one run at a time |
| Playwright container image | baselines | yes | the digest `visual-container.sh:79` pins |
| Disk | runs | 40 GB free | - |
| GitHub remote | evidence push | yes, read verified | push not tried |
| CI artifact host | baselines | not reachable in Phase 223 | fallback: the container |
| iOS and Android devices, screen readers | the walk | no | operator |

**Missing with no fallback:** devices and screen readers; the walk is Kalle's.

## Validation Architecture

### Test Framework

| Property | Value |
|----------|-------|
| Framework | vitest (unit), Playwright (E2E), pgTAP (unchanged here) |
| Config files | per-workspace vitest configs; `tests/playwright.config.ts` |
| Quick run | `yarn workspace @openvaa/frontend vitest run <file>` |
| Targeted E2E | `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/<name> --no-db-reset --project <p>` |
| Full suite | the same without `--project` |

### Phase Requirements → Test Map

| Req | Behaviour | Type | Command or project | Exists? |
|-----|----------|------|--------------------|---------|
| CLOSE-01 | whole suite green, counts equal to the table | E2E | full run, compared per project | yes |
| CLOSE-01 | baselines | visual | `PLAYWRIGHT_VISUAL=1 ... --project visual-regression` | yes |
| CLOSE-02 | content pages | E2E axe, 320 px | `perm-content-pages` | Wave 0 |
| CLOSE-02 | weights | E2E axe, 320 px, keyboard | `perm-question-weights` | Wave 0 |
| CLOSE-02 | live results | E2E axe, 320 px, keyboard | `perm-org-matching` | Wave 0 |
| CLOSE-02 | front page, top bar, video | E2E | `perm-front-page`, `perm-question-video` | extend |
| CLOSE-02 | screen readers, devices | manual | the checklist | operator only |
| CLOSE-03 | event catalogue | unit | `eventCatalogue.test.ts` | yes |
| CLOSE-03 | links and generated docs | script | `yarn workspace @openvaa/docs generate:docs` leaves no diff | yes |
| D-06 | name and info | unit, E2E | `layout.svelte.test.ts`; `perm-missing-nominations` | extend |
| D-07 | five outcomes, refusals | unit | `ShareAction.svelte.test.ts`, `events.schema.test.ts` | extend |

### Sampling Rate
- **Per commit:** the unit tests of the touched files, typecheck and lint.
- **Per plan:** one green targeted run per project whose spec, fixture or route the plan changed.
- **Phase gate:** `yarn build`, `yarn test:unit`, lint and format, the assert scripts, `analytics-consent-free` on its own, the 126 untouched tests, then the full run.

### Wave 0 Gaps
- [ ] Three dev-seed templates with setup and teardown files
- [ ] Test ids of § D-02
- [ ] Election info text in the `perm-missing-nominations` template

## Security Domain

| ASVS Category | Applies | Control |
|---------------|---------|---------|
| V2, V3, V4 | no | nothing changes |
| V5 Input Validation | yes | `share` is a strict zod member, parsed again by the relay |
| V6 Cryptography | no | - |

| Threat | STRIDE | Mitigation |
|--------|--------|------------|
| A share event that reveals an address or recipient | Information disclosure | strict attributes with two closed enums; a test that refuses `url` |
| Election info text as markup | Tampering | rendered as text, never with `{@html}` |
| A public evidence branch that exposes planning files | Information disclosure | leave out `.planning/`; check with `git ls-tree` before the push |
| Large uploads on the exempted branding actions | Denial of service | unchanged limits; one browser test over 512 KB |

## Sources

### Primary (HIGH confidence)
- The files cited above at 03730ee5c, and `playwright test --list` at 93191c052, a64708f34, 77965c408, 1fe3f8ec2 and 03730ee5c
- `tests/e2e-runs/*/results.json` on this machine
- The seven parked specs; the VERIFICATION files of 217-228; 229-01-SUMMARY; 228-PRIVACY-REVIEW
- A scratch run of the proposed schema with the repository's zod

### Secondary (MEDIUM confidence)
- 221-15, 222-16 and 223-15 summaries, for CI behaviour not observed again

### Tertiary (LOW confidence)
- None. No web source was needed.

## Metadata

**Not done in this research:** no E2E run, dev server, database command or build.

**Confidence breakdown:**
- Counts, strings, test ids: HIGH, measured
- D-06 and D-07: HIGH, code read and the schema tried
- Hosting plan: MEDIUM, as the adopted tests have not run in their new places
- CI timing: MEDIUM

**Research date:** 2026-12-22
**Valid until:** the next merge of the base, or 7 days
