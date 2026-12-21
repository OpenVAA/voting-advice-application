---
phase: 228-analytics-and-research-hooks
plan: 12
subsystem: E2E (analytics, research hooks)
tags: [e2e, throwaway, analytics, test-conditions, tracking-id, results-preview, ANLT-01, ANLT-02, ANLT-03]
requires: ["228-11"]
provides:
  - "parked throwaway: throwaway/228-research-hooks.throwaway.spec.ts (gated mode, analytics-default-standalone, 8 tests)"
  - "parked throwaway: throwaway/228-research-hooks-free.throwaway.spec.ts (consent-free mode, analytics-consent-free, 4 tests)"
  - "browser proof of ANLT-01..03 and of the approved consent-free trackingId exception (D-08)"
affects: [228-13, 229]
tech-stack:
  added: []
  patterns: []
key-files:
  created:
    - .planning/workstreams/voter-production/phases/228-analytics-and-research-hooks/throwaway/228-research-hooks.throwaway.spec.ts
    - .planning/workstreams/voter-production/phases/228-analytics-and-research-hooks/throwaway/228-research-hooks-free.throwaway.spec.ts
  modified: []
decisions:
  - "The test condition's mark in the server-rendered HTML is `frontPage.skipIntro` (the start link's href), not `frontPage.showSteps`: `IntroSteps` renders only once the data root holds the elections, which happens only in the browser, so the steps cannot be in any SSR document. The steps stay the mark after hydration"
  - "The auto-open half of test 8 reloads the question page after the answer: with the dataset's single question, a reload is the only way for a question to appear with the threshold already met"
  - "Throwaway B reads the log provider's record of the answer from E2E_DEVSERVER_LOG and asserts `openvaa.trackingId` present and `session.id` absent (added: it was cheap)"
metrics:
  duration: ~75 min
  completed: 2026-12-21
  tasks: 2
  files: 2
---

# Phase 228 Plan 12: Research-hooks throwaways Summary

Two throwaway specs prove the phase in a real browser: test conditions, the research tracking id and the results preview's events in gated mode, and the consent-free trackingId exception. Both were red against the phase base's root layout and `ResultsPreview.svelte`, failing exactly their designed tests at their designed assertions. Both were green on `5c145b5ef` at their 227-close baselines plus the new tests, and both are now parked under `throwaway/`. No product change was needed.

## Run table

Every run used `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/<dir> --no-db-reset --no-watch --project <p>` under the `flock`, with `PLAYWRIGHT_ANALYTICS_STANDALONE=1`. The B runs also set `ANALYTICS_PROVIDER=log ANALYTICS_CONSENT_MODE=free`. No run was void, and no database reset was needed. "Passed" counts the setup and teardown projects.

| Dir | Tree | Exit | Void | Passed | Failed | Did not run | Verdict |
| --- | ---- | ---- | ---- | ------ | ------ | ----------- | ------- |
| 228-throwaway-red | 5c145b5ef + widening + red edits | 1 | no | 29 | 7 | 0 | The designed seven failed (`e2e_check.py red` exits 0), but test 2 failed at the SSR check instead of its designed storage assertion: a spec defect (deviation 1). Not of record |
| 228-debug-ssr | same, `--grep "2\. a test condition"`, temporary HTML dump | 1 | no | 2 | 1 | 0 | Diagnostic only. The SSR document had no `voter-home-steps` because `IntroSteps` renders nothing without elections in the data root |
| 228-throwaway-red-2 | same, SSR mark changed to the start link | 1 | no | 29 | 7 | 0 | Test 2 passed SSR but failed at `waitForNavigationFocusReset` after the consent prompt, which had moved focus: a spec defect (deviation 2). Not of record |
| 228-throwaway-free-red | 5c145b5ef + widening + red edits | 1 | no | 8 | 3 | 0 | **B red of record.** Exactly tests 1, 2 and 4, each at its designed assertion |
| 228-throwaway-red-3 | same as red-2, focus wait removed | 1 | no | 29 | 7 | 0 | **A red of record.** Exactly tests 2-8, each at its designed assertion |
| 228-throwaway | 5c145b5ef + widening (red edits undone) | 0 | no | 36 | 0 | 0 | **A green of record.** `e2e_check.py green … 227-close-analytics-default-standalone '{"analytics-default-standalone": 34}'` exits 0 |
| 228-throwaway-free | 5c145b5ef + widening | 0 | no | 11 | 0 | 0 | **B green of record.** `e2e_check.py green … 227-close-analytics-consent-free '{"analytics-consent-free": 9}'` exits 0 |

**Per-project counts against the 227-close baselines:**

| Project | 227-close | Green | Delta |
| ------- | --------- | ----- | ----- |
| analytics-default-standalone | 26 | 34 | +8 (throwaway A, uncommitted widening) |
| analytics-consent-free | 5 | 9 | +4 (throwaway B, uncommitted widening) |
| data-setup-analytics-standalone | 1 | 1 | 0 |
| data-teardown-analytics-standalone | 1 | 1 | 0 |

The red runs also kept every canonical test of both projects passing: 26 + control + 2 = 29, and 5 + control + 2 = 8. After parking, the committed suite is unchanged, so this plan's delta to the canonical counts is 0.

## Red lines of record

The red edits were `git restore --source=08d7ec66d --worktree -- apps/frontend/src/routes/+layout.svelte apps/frontend/src/lib/dynamic-components/resultsPreview/ResultsPreview.svelte`, with nothing staged. They were undone with `git restore --worktree -- apps`. Afterwards `git diff --quiet -- apps` and `git diff --cached --quiet` both held.

A (`228-throwaway-red-3`):

| Test | Line | Failing assertion |
| ---- | ---- | ----------------- |
| 2 | 96 (`expectStored`) | `sessionStorage appContext-testCondition is not "B"`. The SSR start link and the hydrated steps both passed before it, because the app context's URL initializer is not among the red files |
| 3 | 282 | event batches' `trackingId` is `[undefined]`, expected `["r_1"]` |
| 4 | 96 | `appContext-testCondition is not "B"` |
| 5 | 96 | `appContext-testCondition is not "B"` |
| 6 | 359 | survey `href` `https://survey.example/?s=01a29a8c-…&t=`: the trackingId is empty |
| 7 | 376 | `voter-privacy-tracking-id` not found. The condition line was found, from the URL initializer |
| 8 | 94 (`flushUntil`) | `resultsPreview_shown was not sent`. The closed-strip check (no preview events) passed before it |

B (`228-throwaway-free-red`):

| Test | Line | Failing assertion |
| ---- | ---- | ----------------- |
| 1 | 107 | the answer batch's `trackingId` is `[undefined]`, expected the run's token |
| 2 | 129 | the menu_open batch's `trackingId` is `[undefined]` |
| 4 | 94 (`flushUntil`) | `resultsPreview_entity was not sent` |

The controls (A 1, B 3) passed in every run.

## Observed in the green runs

- **Preview events, voter path (A test 8):** `open {"trigger":"voter"}`, `shown {"answerCount":1}`, `close {}`, `open {"trigger":"voter"}`, `entity {"entityType":"candidate","score":50}`, in that order. Nothing was sent while the strip was closed at the threshold, and `shown` was sent once.
- **Preview events, auto path (A test 8, fresh context, reload):** `open {"trigger":"auto"}`, `shown {"answerCount":1}`, nothing more after a further menu flush.
- **Envelope with the fields** (B test 4, consent-free): `{"routeId":"/(voters)/(located)/questions/[questionId]","locale":"en","trackingId":"r_free_1797889740996","events":[pageview, answer (no visitId), resultsPreview_open {voter} (visitId), resultsPreview_shown {1} (visitId), resultsPreview_entity {candidate, 50} (no visitId)]}`. This shows D-08 directly: the tracking id is on the batch, and the visit id is absent from the sensitive `answer` and `resultsPreview_entity`.
- **Envelope without the fields** (B test 3): `{"routeId":"/(voters)","locale":"en","events":[{"name":"pageview","ago":0,"attributes":{"params":{},"duration":790}}]}`. The tab held a tracking id.
- **Log provider record** (B test 1): `{"level":30,"severityText":"INFO","msg":"answer","attributes":{"questionId":"…","value":"1","openvaa.app":"voter","openvaa.trackingId":"r_free_1797889740996"}}`, with no `session.id`.
- **Survey link** (A test 6): it was asserted, not logged, as origin and path `https://survey.example/`, `t=r_1` and `s` a UUIDv7. The red run's href, `https://survey.example/?s=<UUIDv7>&t=`, shows the same template with the tracking id empty.
- Gated envelopes (A tests 2-5) are asserted per batch. Every event batch carried `testCondition: 'B'` and/or `trackingId: 'r_1'` as the test set. Every pageview-only batch, including the pre-consent one in test 3, carried neither.

## Lint

The full `DENO_CERT=/root/.ccr/ca-bundle.crt yarn lint:check` ran with both specs in `tests/tests/specs/voter/` (`git add -N`, unstaged afterwards) and exited 0. 25/25 turbo tasks passed and every repository guard reported 0 findings. The only warnings are the known ones: dev-seed 15, frontend 1, and tests 1 (`headerLogout.fixture.ts`). None is in the specs.

## Parking

`git checkout tests/playwright.config.ts` reverted the widening, which added `|228-research-hooks\.throwaway` to `analytics-default-standalone`'s `testMatch`, `(voter-tracking-consent-free|228-research-hooks-free\.throwaway)` to `analytics-consent-free`'s, and `workers: 1` to both. Both specs moved to `throwaway/`. `git status --short apps packages tests` is empty, and `tests/tests/specs/voter/228-*` does not exist. Commit `0de1255ac` holds only the parked copies.

## Deviations from Plan

1. **[Rule 1 - Bug, spec] The SSR mark.** The plan asked for the `frontPage.showSteps` flip to be in the landing page's server-rendered HTML. It cannot be there on either tree: `IntroSteps` renders its list only when `voterCtx.dataRoot.elections.length > 0`, and the data root is filled in the browser. The diagnostic run `228-debug-ssr` dumped the SSR document to confirm this: `voter-home-start` and other content were present, and the list was not. The variant now also sets `frontPage.skipIntro: true`. Test 2 asserts that the server-rendered start link leads to `/intro` without the condition and past it with `?testCondition=B`, and that the steps are visible after hydration. This still proves the URL initializer in SSR, as the plan intends. No product change.
2. **[Rule 1 - Bug, spec] Focus wait after the consent prompt.** `waitForNavigationFocusReset` requires that nothing has moved focus since the navigation, but the consent prompt does move it. Test 2 now relies on the prompt itself, queued in `onMount`, as the proof of hydration. The red was repeated (`-3`) after each spec fix, before the green.
3. The phase base used for the red edits is `08d7ec66d`, as the orchestrator named it (see 228-11 deviation 1, where the trees are shown identical).
4. STATE.md, ROADMAP.md and REQUIREMENTS.md were not edited, and no gsd-sdk helper was run.

No product defect was found, so there is no `fix(228-12)` commit.

## Notes for plan 13

- **Stack: left UP.** The last wrapper run restored it (`yarn db:stop` / `db:start`, edge runtime healthy), and dockerd from `openvaa-stack-up` is still running. No dev server, Playwright or wrapper process is left (`pgrep` is empty).
- The canonical suite is unchanged by this plan (delta 0). The plan-13 targeted runs compare against the 227-close baselines as before. `analytics-default-standalone` 26 and `analytics-consent-free` 5 are back to their committed specs.
- The run dirs under `tests/e2e-runs/228-*` (gitignored) hold the evidence. `228-debug-ssr` is diagnostic only, not a run of record.
- Plan 13 still owns the ANLT-01 / criterion 1 (D-02) and ANLT-03 / criterion 3 (D-09) wording edits and the T-228-15 browser check (`voter-results-redraw`, `cold-entry-dataroot`). The full suite is Phase 229's.
- For Phase 229 adopting the throwaways: in this dataset (one question) the auto-open needs a reload or a second question, and the SSR variant mark must not depend on the data root.

## Self-Check: PASSED

- FOUND: `throwaway/228-research-hooks.throwaway.spec.ts` and `throwaway/228-research-hooks-free.throwaway.spec.ts`
- FOUND: commit `0de1255ac`
- FOUND: run dirs `228-throwaway-red-3`, `228-throwaway-free-red`, `228-throwaway`, `228-throwaway-free`, each with `results.json`, `wrapper-exit` and no `VOID-host-suspend.txt`
