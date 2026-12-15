---
phase: 250-test-speed-measure-then-cut
plan: 04
subsystem: e2e-fixtures
tags: [e2e, playwright, fixtures, determinism, hydration]
requires: [250-03]
provides:
  - "answerAndAdvanceToResults step 7: lands on the dataset's first listed election and asserts it"
  - "resultsPage.openEntityDetailsForCard: opens a card with or without subcards through its title"
  - "contestantProfilePage.uploadPortrait: waits for data-entity-loaded instead of 500 ms"
affects: [250-06]
tech-stack:
  added: []
  patterns: ["await the expansion of a collapsed AccordionSelect before reading its options"]
key-files:
  created: []
  modified:
    - tests/tests/fixtures/voter/voter-journey.fixture.ts
    - tests/tests/utils/selectElection.ts
    - tests/tests/fixtures/voter/resultsPage.fixture.ts
    - tests/tests/fixtures/voter/organizationDetail.fixture.ts
    - tests/tests/specs/voter/voter-results-redraw.spec.ts
    - tests/tests/specs/perm/perm-show-feedback-survey.spec.ts
    - tests/tests/fixtures/contestant/contestantProfilePage.fixture.ts
decisions:
  - "The walk pins the first listed election without naming it, so the deployed smoke and every perm dataset keep working"
  - "The landing assertion matches the collapsed option's accessible name by an anchored, case-insensitive regex, because the collapsed option appends a screen-reader suffix to the election's name"
  - "voter-journey.fixture.ts reuses apps/frontend/src/lib/utils/regexp.ts escapeRegExp, as organizationDetail.fixture.ts already does"
metrics:
  duration: "about 75 min (about 58 min of it E2E over 8 runs)"
  completed: 2026-12-13
requirements-completed: [SC-2, SC-5]
---

# Phase 250 Plan 04: Walk Landing, Results-card Step and Portrait Hydration Wait Summary

The answer walk now lands on the dataset's first listed election every run and asserts that it did. `openEntityDetailsForCard` opens any results card through the card's title, and the three workaround sites call it. `uploadPortrait` waits for the profile's `data-entity-loaded` signal instead of sleeping 500 ms. All eight targeted runs made after the last code commit were green, with zero test-count deltas and identical titles.

## Tasks

| Task | Commit | Files |
|------|--------|-------|
| 1: deterministic results landing in the walk | c400d4cbd | voter-journey.fixture.ts, selectElection.ts |
| 2: openEntityDetailsForCard through the card title; callers re-pointed | fcbf7018b | resultsPage.fixture.ts, organizationDetail.fixture.ts, voter-results-redraw.spec.ts, perm-show-feedback-survey.spec.ts |
| 3: uploadPortrait awaits hydration, then the targeted runs | 46d1e206e | contestantProfilePage.fixture.ts (the runs are in the gitignored tests/e2e-runs/) |

## Branch checks (before editing)

`git log --oneline $(git merge-base HEAD origin/<br>)..origin/<br> -- <the seven files>`:
- origin/feat/voter-production-readiness: `836744f95` only, on voter-journey.fixture.ts. It is already in this base (`git diff HEAD origin/feat/voter-production-readiness -- tests/tests/fixtures/voter/voter-journey.fixture.ts` was empty before the edit).
- origin/feat/admin-content-editing, origin/akita-ship-wip, origin/feat/v2.18-contestant-production: empty.
- After the runs had started, STATE.md recorded that `akita-ship-wip` moved to `42560169a`, and that its A11Y fix turns the election accordion's `option` roles into `button`. The walk pin in step 7 (`getByRole('option')`) must follow that change when the branch is rebased after phase 250. This plan stays on the phase's base.

## Task 1: the landing mechanism

- **The states.** On the walk's landing (`/results` with no `electionTab` and 2+ selected elections, case 3 of `[[electionTab]]/+layout.ts`), `activeIndex` is -1, so `AccordionSelect` is constructed expanded and shows every option. The accordion is collapsed to its active option only when an election is already active, that is when the URL carries an `electionTab` while the list has not rendered yet. The walk's `resultsList.isVisible()` check is a one-shot read, and the list renders only after the matching compute. Clicking the active option of a collapsed accordion goes through `activate`'s toggle branch, which expands it and changes nothing else.
- **Why the old code could land on either election.** In the collapsed state it clicked `options.first()` to expand, then clicked `options.first()` again at once, without waiting for the expansion to render. If the second locator resolved against the still-collapsed DOM, the click hit the active option a second time. That toggled the accordion closed again, and the landing stayed on whichever election the URL held. If the expansion had rendered, the click hit the first listed election and switched to it. The `count() === 1` read is itself a one-shot read against a DOM in transition. This mechanism comes from reading the code: no run here observed the two outcomes.
- **The fix.** Step 7 expands the accordion if it is collapsed. It then waits (`expect.poll` on `options.count()` > 1, `STAGE_BUDGET`) until every option is listed, reads the first option's text, and clicks it. Last, it waits for the collapse to one option and asserts that option's accessible name starts with the recorded name (`toHaveAccessibleName(/^<name>(\s|$)/i)`). The collapsed option appends a screen-reader suffix (`components.accordionSelect.collapsedAriaInfo`), so an exact match would fail. The fixture names no election, so the deployed smoke and the perm datasets are unaffected.
- **selectElection.ts.** The docblock now says the walk lands on the first listed election and that `selectElectionByName` pins any other. Item 1 of `settleNavigationFocus`'s defect list now names the helper's own two paths (an already-active election, or another one), which is the reason it still converges focus. The words "coin flip", "NOT deterministic" and "non-deterministic" are gone. The last of them was in an assertion message, which now says "unconverged focus state".

## Task 2: the card step

- EntityCard.svelte: when the card has no subcards, `cardAction` wraps the whole `cardBody` (line ~422), so the `entity-card-action` link is an ancestor of the `entity-card` article. With subcards, it wraps only the header (line ~387). The `entity-card-title` sits in the header in both shapes, so it is inside the article and inside the link. The first title in DOM order is the parent's, ahead of every subcard's.
- `openEntityDetailsForCard` clicks `card.getByTestId(testIds.voter.results.cardTitle).first()`. Its `entityDetails` visibility assertion is unchanged.
- voter-results-redraw.spec.ts: both inline title clicks now call the shared step, giving 5 calls. The scroll-survival case keeps its explicit `scrollIntoViewIfNeeded` on the same card's title before it reads the baseline offset, because that read must come from the position the click acts on. The same `midList` indexer selects the same card for the step. Both of its `TIMEOUTS.slowPage` visibility assertions are kept. The two "descendant lookup finds nothing" comments are gone. A third title click, on a member card inside the open drawer (~line 300), is not a results-list card: the shared step addresses the active results section, so that click was left as it is.
- perm-show-feedback-survey.spec.ts: the local `openCandidateDetails` helper and its workaround docblock are gone. Both of its callers now call `resultsPage.openEntityDetailsForCard(() => 0)` after `selectEntityTab('cands')`, and both tests already had the `resultsPage` fixture. The unused `Page` import went with it.
- organizationDetail.fixture.ts `openListed` calls `resultsPage.openEntityDetailsForCard(name)` (the orgs tab is the active section after `openList`/`reloadList`) and keeps its own `expect(detail).toBeVisible()`.
- The voter-alliance run proves that the subcard shape still opens the parent alliance.

## Task 3: uploadPortrait

- Every caller of the fixture's `uploadPortrait` (and of `uploadLogo`, which delegates to it) reaches it on the profile page that sets `data-entity-loaded` (`profile/+page.svelte:473`): contestant-journey, admin-contestants (act-as), act-as-locks and perm-organization-editing (`uploadLogo`). storage-cleanup.spec.ts calls `client.uploadPortrait` on the admin client, not this fixture. Its run below is still green, but it does not exercise this change.

## Targeted runs (all after the last code commit 46d1e206e; each `head` is 31457a652, the orchestrator's STATE.md commit on top of it, which changes no code)

| Run dir | Project | Window (UTC) | Wrapper | Verdict |
|---|---|---|---|---|
| 250-04-redraw | voter-results-redraw | 14:48:12-14:50:07 (1.9 min) | 0 | 7 passed; spec verdict voter-results-redraw.spec.ts OK |
| 250-04-alliance | voter-alliance | 14:50:18-14:51:29 (1.2 min) | 0 | 3 passed; spec verdict voter-alliance.spec.ts OK |
| 250-04-mobile | voter-journey-mobile | 14:51:35-14:52:45 (1.2 min) | 0 | 3 passed |
| 250-04-storage | storage-cleanup | 14:52:45-14:53:25 (0.7 min) | 0 | 3 passed |
| 250-04-a11y | a11y-smoke | 14:53:30-14:57:03 (3.6 min) | 0 | 28 passed |
| 250-04-perf | performance | 14:57:03-14:58:06 (1.1 min) | 0 | 3 passed |
| 250-04-consent-free | analytics-consent-free (CI env) | 14:58:12-14:59:30 (1.3 min) | 0 | 7 passed |
| 250-04-chain | voter-prefs-tracking (115-project closure) | 14:59:36-15:42:37 (43.0 min) | 0 | 854 passed, 0 failed/flaky/skipped/did-not-run; spec verdict voter-journey, perm-show-feedback-survey, perm-organization-editing, act-as-locks OK |

No run was void, and none was repeated. The runs took about 54 min of wrapper wall time in total, against the plan's estimate of about 80 min. Run 1 (the chain) is the cheapest proof the wrapper allows, because it has no `--no-deps` passthrough. The chain run's env-posture shows `expected_workers=3`, `observed_workers=3`.

### Per-project counts against tests/e2e-runs/250-baseline (run/baseline)

Every title in every run exists in the baseline under the same project and file, and every baseline title of those projects ran. The titles are identical.

- 250-04-redraw: voter-results-redraw 5/5, data-setup-base 1/1, data-teardown-base 1/1.
- 250-04-alliance: voter-alliance 1/1, data-setup-base 1/1, data-teardown-base 1/1.
- 250-04-mobile: voter-journey-mobile 1/1, data-setup-base 1/1, data-teardown-base 1/1.
- 250-04-storage: storage-cleanup 3/3.
- 250-04-a11y: a11y-smoke 26/26, data-setup-base 1/1, data-teardown-base 1/1.
- 250-04-perf: performance 1/1, data-setup-base 1/1, data-teardown-base 1/1.
- 250-04-consent-free: there is no baseline here (it is a standalone run). analytics-consent-free 5, data-setup-analytics-standalone 1, data-teardown-analytics-standalone 1.
- 250-04-chain, 115 projects, all deltas 0. The 66 data-setup/teardown projects are 1/1 each. The rest: admin-account-flows 25/25, admin-contestants 46/46, admin-nomination-review 47/47, auth-setup 2/2, candidate-mail 3/3, client-error-reporting 5/5, contestant-a11y-scan 46/46, contestant-code-registration 6/6, contestant-email-registration 17/17, contestant-entity-selection 48/48, contestant-entry-phone 67/67, contestant-entry-scan 45/45, contestant-journey 3/3, contestant-password-recovery 6/6, contestant-terms-gate-phone 2/2, eperm07-term-trigger 1/1, perm-1e1cg1co 1/1, perm-2e-asymmetric 1/1, perm-2e-shared 2/2, perm-access-disable 3/3, perm-answers-locked 6/6, perm-candidate-editing 37/37, perm-contestant-nominations 164/164, perm-disable-allow-open 3/3, perm-disable-election-1co 1/1, perm-disable-election-2co 1/1, perm-disjoint-1co 2/2, perm-header-show-help 1/1, perm-hide-all-nominations 1/1, perm-hide-category-tags 1/1, perm-hide-election-tags 1/1, perm-hide-hero 1/1, perm-hide-if-missing-answers 1/1, perm-interactive-info 4/4, perm-localisation-positive 2/2, perm-missing-nominations 1/1, perm-not-located-2e2cg 5/5, perm-org-matching 3/3, perm-organization-editing 47/47, perm-per-app-notifications 2/2, perm-question-video 4/4, perm-show-feedback-survey 6/6, perm-startfromcg 6/6, perm-unnominated-entities 76/76, voter-journey 3/3, voter-locale-prefix 3/3, voter-pageview-only 1/1, voter-portrait-cache 1/1, voter-prefs-tracking 26/26.

### Coverage of the changed code

| Changed code | Users | Proven by |
|---|---|---|
| step 7 (walk) | voter-journey, voter-portrait-cache, voter-prefs-tracking (with analytics-privacy and analytics-gpc), perm-org-matching (setup and spec), perm-show-feedback-survey, perm-localisation-positive | 250-04-chain |
| step 7 (walk) | voter-results-redraw, voter-alliance, voter-journey-mobile, a11y-smoke, performance, voter-tracking-consent-free | their own runs |
| step 7 via `minimalVoterResultsPage` | perm-disable-allow-open, perm-hide-if-missing-answers | 250-04-chain (perm closure) |
| `selectElection.ts` (docblock and assertion message only) | the perm-2e-* and perm-disjoint-1co datasets, visual-regression | 250-04-chain; visual-regression is not run here |
| step 7 (walk) | `_probes/defaultTemplateResults.probe.spec.ts` | excluded from every run (@probe) |
| step 7 (walk) | visual-regression (opt-in; its baselines reproduce only on the CI runner image), deployed/voter.smoke.ts (needs a deployed URL) | not runnable here; both use the same step-7 path as the runs above |
| openEntityDetailsForCard | voter-results-redraw, voter-alliance, voter-prefs-tracking, perm-show-feedback-survey, perm-organization-editing (via organizationDetail) | 250-04-redraw, 250-04-alliance, 250-04-chain |
| uploadPortrait / uploadLogo | contestant-journey, admin-contestants, act-as-locks (perm-candidate-editing), perm-organization-editing | 250-04-chain |

## Verification

- `grep -n "coin flip\|NOT deterministic\|non-deterministic" tests/tests/utils/selectElection.ts` prints nothing.
- `grep -c "waitForTimeout" tests/tests/fixtures/contestant/contestantProfilePage.fixture.ts` returns 0, and `expectEntityLoaded()` is called inside uploadPortrait.
- `grep -n "entity-card-action').first().click()"` on resultsPage.fixture.ts and perm-show-feedback-survey.spec.ts prints nothing. voter-results-redraw.spec.ts has 5 `openEntityDetailsForCard` calls.
- `git diff -U0 -- tests/tests/specs | grep -E "^[-+]\s*(test|it)\("` printed nothing: no test was added, removed or retitled.
- `yarn eslint` on the seven files, `yarn typecheck:tests`, `yarn format:check` and `yarn assert:comment-hygiene` (0 violations) all exit 0.

## Deviations from Plan

1. **[Rule 2 - Reuse] escapeRegExp reused.** The landing assertion needs the recorded name escaped. The first draft defined a local helper. It now imports `apps/frontend/src/lib/utils/regexp.ts`, as organizationDetail.fixture.ts already does. The change was folded into the Task 1 commit before anything was pushed.
2. **Accessible-name match is anchored, not exact.** The plan said to assert that "the remaining option's name equals the recorded name". The collapsed option's accessible name is the election's name followed by the screen-reader suffix, so the assertion anchors the recorded name at the start, followed by whitespace or the end, case-insensitively. The recorded name is the expanded option's text content with whitespace collapsed.
3. **The redraw scroll case keeps its scroll-into-view.** The plan re-points the inline click. The explicit `scrollIntoViewIfNeeded` on the same title stays before the baseline read, because the test measures scroll from the click's own position. Only the click itself moved into the shared step.
4. **The storage-cleanup run does not exercise uploadPortrait.** The plan lists storage-cleanup among the fixture's callers, but it uses the admin client's `uploadPortrait`. The run was made as listed and is green.
5. **The runs' `head` is 31457a652, not the last code commit.** The orchestrator committed a STATE.md note on top of 46d1e206e while the first run was going. It changes no code, so every run tested the plan's final code.

## Known Stubs

None.

## Self-Check: PASSED

- FOUND commits: c400d4cbd, fcbf7018b, 46d1e206e
- FOUND: all eight run directories with wrapper-exit 0 and no VOID marker
- FOUND: the seven modified files contain the changes listed above
