---
phase: 214-ranking-answers-in-the-contestant-app
plan: 02
subsystem: frontend
tags: [contestant-app, ranking, profile, progress, preview, open-answer, e2e]
requires:
  - "Plan 214-01: the stored deletion (store + autosave) and the opinion pages' emptied-ranking branches"
provides:
  - "Profile: an emptied info ranking drafts its deletion (or drops its draft), and a drafted out-of-bounds ranking blocks Save with invalidField and focuses its first enabled button"
  - "Unit pins: unansweredQuestionsOf, isPreviewOpen and the contestant context count a ranking answered only while its bounds accept it"
  - "Unit pins: the open answer of a ranking opinion question on both opinion pages (CAND-02)"
  - "contestant-journey step 18.8: cleared on the overview, unanswered across a reload, answered again"
  - "214-full: the last full run on record, the baseline Phase 215's closing run is judged against"
affects:
  - "Phase 215: judged against 214-full"
tech-stack:
  added: []
  patterns: ["mutation-based red proof for pins whose behaviour already held"]
key-files:
  created: []
  modified:
    - "apps/frontend/src/routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/(nominated)/profile/+page.svelte"
    - "apps/frontend/src/routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/(nominated)/profile/page.svelte.test.ts"
    - "apps/frontend/src/routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/(nominated)/questions/page.svelte.test.ts"
    - "apps/frontend/src/routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/(nominated)/questions/[questionId]/page.svelte.test.ts"
    - apps/frontend/src/lib/contestant/tasks/unanswered.test.ts
    - apps/frontend/src/lib/server/contestant/previewOpen.test.ts
    - apps/frontend/src/lib/contexts/contestant/contestantContext.svelte.test.ts
    - tests/tests/specs/contestant/contestant-journey.spec.ts
    - "apps/docs/src/routes/(content)/developers-guide/frontend/components/generated/components/ranking/RankingInput/+page.md"
decisions:
  - "214-02: the profile's focus target for a refused ranking is `[data-question-id=<id>] button:not([disabled])`; the info item carries data-question-id"
  - "214-02: the closing full run was made once, after the code-review fixes, at the phase's last code commit, so that a single run judges both the plan and the fixes (the task brief asks for a repeat after any later code change; this avoids one)"
metrics:
  completed: 2026-12-11
  tasks: 4
  files: 9
requirements-completed: [CAND-01, CAND-02]
---

# Phase 214 Plan 02: The profile, progress, the open answer and the journey — Summary

An info ranking can now be cleared on the profile, where Save stores the deletion. A drafted ranking whose bounds refuse it keeps Save from storing anything: the sentence above Save names the question, and pressing Save moves focus into its ranking. Previously the database refused the whole save. Unit tests now pin, with mutation proof, that progress, the preview gate and the contestant context count a ranking answered only while its bounds accept it. Further pins cover the open answer of a ranking opinion question on both opinion pages. contestant-journey step 18.8 proves the clear end to end in the browser.

**Plan base:** `ad4575ea43af814b996c0f28fc1cf5cf6b156937`

## E2E baseline (plan base)

| Project | `--list` Total at plan base |
|---|---|
| contestant-journey | 7 (dependency chain included) |
| perm-candidate-editing | 820 (dependency chain included) |

Listings: `tests/e2e-runs/214-02-base/{contestant-journey,perm-candidate-editing}.list`.

## Commits

| Task | Commit | Subject |
|---|---|---|
| 1 | `753d5f874` | feat(214-02): the profile clears an info ranking and blocks Save on an out-of-bounds one |
| 2 | `0eefefa62` | test(214-02): pin rankings in progress, the preview gate and the open answer |
| 3 | `1f577af12` | test(214-02): contestant-journey step 18.8 clears a ranking on the overview |
| 4 | `605508f22` | docs(214-02): regenerate the RankingInput component page from its docstring |

## Red first

**Task 1 (profile, "profile page — an info ranking").** These run against the real `RankingInput` with real `PreferenceOrderQuestion`s. All 4 cases were red at HEAD and green after the fix, with 85 tests passing in the file:
- "drafts the deletion of a stored ranking once it is emptied, and Save stores it";
- "drops the draft of an emptied ranking that has no stored answer";
- "keeps Save from storing a ranking its bounds do not accept, names it, moves focus into it when pressed, and asks before leaving";
- "keeps Save from storing a partial ranking of a question that takes a complete one, and stores it once complete".

**Task 2 (pins).** The behaviour already held, so each pin was seen red under a recorded mutation. Every mutation was reverted, and `git diff ad4575ea4 -- unanswered.ts previewOpen.ts` is empty:

| Mutation | Red |
|---|---|
| A: `unansweredQuestionsOf` judges by `isEmptyValue` instead of `isAnswered` | 7 (ranking below min, removed choice, partial "complete" ranking, the preview case, the context case, 2 existing) |
| B: `value == null` | the empty-ranking case and others |
| C: `true` (everything answered) | the 2 "answered" ranking cases |
| D: overview drops the held-info merge on staging | the overview CAND-02 "held before a ranking" case |
| E: overview always holds the open answer | the overview CAND-02 "stored ranking" case |
| F: question page drops the held text | 3 |
| G: `openAnswerAutosavesFor` returns false | 4, the ranking autosave case among them |

**Task 3 (journey step 18.8).** The red was the overview's deletion branch mutated away (`&& false` appended to its condition). The run `tests/e2e-runs/214-02-journey-red` gave exit 1: 4 passed, 1 failed, 2 skipped, 0 didNotRun. The failure was in step 18.8: `contestant-autosave-status` of `qu-opin-base-9-ranking` expected `saved`, received `idle`. The 2 skipped tests are the serial tests after the failed journey test. Green after the revert, below.

## Gates

| Gate | At `605508f22` (plan end) | At `5025cf974` (after the review fixes) |
|---|---|---|
| `yarn build` | 0 | 0 |
| `yarn test:unit` | 0 (frontend 12207 passed, 33 skipped) | 0 (frontend 12208 passed, 33 skipped) |
| `yarn lint:check` (includes `yarn typecheck`) | 0 | 0 |
| `yarn format:check` | 0 | 0 |

The 33 skipped frontend tests are the same before and after the phase, and none of them is in a file this phase touched.

## Docs

`yarn workspace @openvaa/docs generate:docs` rewrote one page, `components/ranking/RankingInput/+page.md`. Its source docstring had changed in Phase 213's review fixes after that phase last regenerated the docs. Phase 214 does not change it. `validate:links` exited 0 with 0 findings.

## E2E

| Run directory | Commit | Wrapper exit | Void | counts |
|---|---|---|---|---|
| `tests/e2e-runs/214-02-journey-red` | `1f577af12` tree with the recorded mutation | 1 | no | total 7, passed 4, failed 1, skipped 2, didNotRun 0 (the intended red) |
| `tests/e2e-runs/214-02-journey-green` | `0eefefa62` + the step (committed as `1f577af12`) | 0 | no | total 7, passed 7, failed 0, flaky 0, skipped 0, didNotRun 0 |
| `tests/e2e-runs/214-02-perm-candidate-editing` | `605508f22` | 0 | no | total 820, passed 820, failed 0, flaky 0, skipped 0, didNotRun 0 |
| `tests/e2e-runs/214-full` | `5025cf974` | 0 | no | total 1018, passed 1018, failed 0, flaky 0, skipped 0, didNotRun 0 (56.0 min, 3 workers) |

`node tests/scripts/e2e-evidence.mjs` confirms each run. In the green run the journey test took 94.3 s against its 240 s ceiling.

Title pins: the `perm-candidate-editing` `--list` at `605508f22`, with line:column stripped, equals the plan-base listing. The only difference is the dotenv banner line on stderr that the base capture included. Step 18.8 is a `test.step` inside the existing journey test, so no title changes.

| Project | Delta |
|---|---|
| contestant-journey | +0 (7 → 7) |
| perm-candidate-editing (closure) | +0 (820 → 820) |
| Full suite | 214-01 +0, 214-02 +0, review fixes +0 |

Full-run arithmetic: `213-full-r2` total 1018 + 0 + 0 = 1018 expected. The gate-suite `--list` at the run's HEAD (`tests/e2e-runs/214-02-base/full-at-run-head.list`) is 1018. Skipped is 0, against `213-full-r2`'s 0.

**`214-full` is the new last full run on record, the baseline Phase 215's closing run is judged against.**

## Deviations

- **The closing full run was moved after the code review.** The review found two warnings whose fixes change served code, which would have required a second full run. The one full run was made at `5025cf974`, the phase's last code commit, and judges the plan and the fixes together. Before it, the plan's targeted run had been made at `605508f22`.
- **A generated doc page was committed.** The RankingInput page was regenerated from drift that predates this phase, as above.

## Issues Encountered

None blocking.

## Self-Check: PASSED
