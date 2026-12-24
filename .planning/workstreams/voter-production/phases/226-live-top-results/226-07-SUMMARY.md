---
phase: 226-live-top-results
plan: 07
subsystem: quality
tags: [quality, gates, hygiene, checklist, performance, matching, LIVE-02]
requires: ["226-05", "226-06"]
provides:
  - "Checklist dispositions and local gate results for the phase diff (cbeba926d..7e1932ef3)"
  - "LIVE-02 after-split measurement through matchState(...).get / .value with real $state answers, beside the RESEARCH § 1 before-numbers and a same-session re-run of the before-script"
affects: [226-08]
tech-stack:
  added: []
  patterns: []
key-files:
  created: []
  modified: []
decisions:
  - "No read deferral in this phase: on the largest E2E dataset one candidate cell costs 1.4-1.9 ms per answer (p90 under 3.3 ms), well inside one 16.7 ms frame and far below DELAY.md (350 ms). The requestAnimationFrame-then-setTimeout(0) deferral stays the named follow-up for deployments above about 1000 candidates"
metrics:
  duration: ~45 min
  completed: 2026-12-20
  tasks: 2
  files: 0
---

# Phase 226 Plan 07: Quality pass, local gates and the LIVE-02 measurement Summary

The phase diff is clean (comment hygiene, destructuring rule, checklist) and every local gate is green on the phase's last code commit with no fix needed; after the split, a question page with the preview reads one match cell per answer (1.4-1.9 ms on `e2e/base`), and a page without it computes no matches at all (0 `match` calls, 0.02 ms), where before it recomputed the whole tree (5.0 ms on `e2e/base`, 79 ms at 2000 candidates).

## Task 1: hygiene, checklist, gates

**Comment hygiene.** Every comment added or changed in `git diff cbeba926d..HEAD -- apps packages tests` was read (TSDoc, inline `//`, the component docblock and the Svelte `<!-- -->` notes): no historical narrative, no planning reference beyond one `see phase 226` (the sanctioned survivor form, in `matchState.svelte.ts` on why cells are created in `#cells` and never on first read), nothing addressed to the reviewer. `hygiene-grep-report.sh --save-baseline` at HEAD and at the phase base `cbeba926d` (temporary worktree, removed): the TSVs differ in one row only, `phase-ref 32 18 → 33 19`, and that occurrence is the `see phase 226` above; the row's `bare` count is 8 at both ends, so `--assert-clean` judges the phase as adding nothing (the 8 failing rows are tree-wide and predate the phase). `assert:comment-hygiene` green.

**Context destructuring rule.** `ResultsPreview.svelte` destructures only `t` and reads `resultsPreview`, `resultsPreviewOpen`, `currentResultsElection`, `selectedElections` and `locale` as `voterCtx.X`; `getMatches` / `getMatchAnswerCount` are stable arrow fields called inside `$derived`. The questions layout reads `voterCtx.resultsPreview` in place. `voterContext.type.ts` marks the two new accessors as reactive (never destructure) and the three functions as stable. No `dataRoot` alias added. The results-navigation invariants hold: the unrouted drawer closes in `beforeNavigate`, before any navigation's view transition, and no `(located)` load change.

**Checklist** (`.agents/code-review-checklist.md`, phase diff):

| Item | Disposition |
| ---- | ----------- |
| Solves the issue | met: LIVE-01 setting (226-01), LIVE-02 lazy cells (226-02, measured below), LIVE-03 chips and unrouted drawer (226-03..05), LIVE-04 browser proof in 226-08 |
| OWASP | met: the stored setting is parsed strictly and a bad value parses as absent; the resolver clamps `numResults` and lifts `minAnswers`; names and scores rendered as text; no new endpoint, storage beyond a session boolean, or event |
| Code style guide | met: lint, format and svelte-check clean |
| No `any` | met: none in the non-test diff |
| No repetition | met: the chip reuses `Avatar`, `MatchScore`, `compareMaybeWrappedEntities`, `unwrapEntity`, `prefersReducedMotion`; the drawer reuses `openEntityDrawer` with two options; the results entity-type resolution is one pure function, `resolveResultsEntityType` |
| New entities documented | met: TSDoc on every export (`resolveResultsPreview`, vocabulary, `MatchState` members, voter context members), the `ResultsPreview` docblock, the generated component page (226-06) |
| Repo docs updated | met (226-06): publishers' and developers' settings pages, voter-experience guide, features page, components skill |
| Tracking events | n/a by decision: no event added (analytics of the preview belong to Phase 228); opening a chip reuses the drawer, whose own events are unchanged |
| Svelte component guidelines | met: `.type.ts` + docblock + `index.ts` barrel, `concatClass`, rest props on the root |
| Errors handled and logged | met: a malformed stored setting parses as absent; a non-boolean session choice reads as no choice; no new throw path besides the existing unsupported-method guard carried into `MatchCell` |
| Failing checks | none |
| Shared dependents unaffected | met: `matchState.value` keeps its contract (the equality matrix in 226-02); `openEntityDrawer`'s defaults keep `voter-results-drawer`; the results routes read the same tree; `#currentResultsEntityType` returns the same type (test in 226-02); browser proof in 226-08 |
| WCAG A/AA | met: axe in every `ResultsPreview` state (226-04); disclosure with `aria-expanded` / `aria-controls`, a named region, no live region |
| Keyboard and screen reader | met for keyboard and names: the toggle and each chip are buttons, names hold rank, name and score (`toHaveAccessibleName`); the throwaway keyboard path runs in 226-08; listening with VoiceOver/NVDA is the 226-VALIDATION manual-only row |
| No hard-coded locale | met: no `'en'` in the non-test diff; sorting by `compareMaybeWrappedEntities(locale)`; copy in seven locales (226-03) |
| Tests assert behaviour | met: no growing counts; the split is checked by equality with a reference tree and by `match` call counts, not literals |
| Docs where necessary | met (226-06) |
| Comment hygiene | met (above) |
| Clean history / no self-fixes | met: no fix-of-itself commit in the phase |
| Formatting-only commits | n/a: none |
| `[db]` tag | n/a: no migration; `apps/supabase` untouched; `packages/supabase-types` unchanged (`git diff --exit-code cbeba926d..HEAD -- packages/supabase-types` clean) |
| E2E fixtures / Supabase / adapter / Edge Functions sections | n/a: no `tests/`, schema, adapter or function change in this plan's range |

**Gates** (on `7e1932ef3`; the last code commit is `52772ce64`, later commits are docs only):

| Gate | Result |
| ---- | ------ |
| `yarn build` | exit 0 (14 tasks) |
| `yarn lint:check` (whole chain, `DENO_CERT=/root/.ccr/ca-bundle.crt` exported) | exit 0; `@openvaa/supabase:typecheck` ran (cache miss) and passed, so the chain did not need splitting this time |
| `yarn format:check` | exit 0 |
| `yarn workspace @openvaa/frontend check` | 4385 files, 0 errors, 0 warnings |
| every root `assert:*` (26 scripts) | none printed `RED` |
| `yarn test:unit` (`DENO_CERT` set) | exit 0: 27 of 27 turbo tasks (frontend 14242 passed / 33 skipped, app-shared 757, dev-seed 1502, data 341, repo-gates 391 / 1 skipped), `test:unit:tests` 603, `test:unit:infra` 1050; run after the bench file was deleted |
| `git diff --exit-code packages/supabase-types` | clean; unchanged since the phase base |

## Task 2: LIVE-02 after split

**Method.** A temporary `apps/frontend/src/lib/contexts/voter/matchState.bench.svelte.test.ts` (deleted after the run; `git status --short apps packages tests` empty) rebuilt RESEARCH § 1's datasets with the research script's own generator and seed: a real `DataRoot` (`provideFullData`), the nominations/question tree `nominationAndQuestionState` builds, `MatchingAlgorithm` (Manhattan, RelativeMaximum) from the built `@openvaa/matching`, random Likert entity answers with 5% missing, every voter question answered. It drove the **real** `matchState` (`organizationMatching: 'impute'`, `minAnswers` 1) over the **real** `answerState` (its `$state` store; persistence off as in jsdom's `browser = false`), with one `$effect` inside `$effect.root` reading the value under test. Each run calls `setAnswer` on one question (untimed) and times the `flushSync()` that recomputes what the effect reads, after 3 warm-ups, 40 runs (15 at 2000 and 5000 candidates); median and p90. `match` was spied on the algorithm and `imputeParentAnswers` through `vi.mock`, both counted per run. The effect ran exactly once per answer in every row. Host: Node v24.21.0, 4 CPUs, vitest 5.1.1 / jsdom, after the gates, nothing else running. Two runs agreed within about 10%; run 1 is tabled.

Rows: (a) `get(e, 'candidate')`, `calcSubmatches []`; (b) the same with `['candidate']`; (c) `get(e, 'organization')` under `'impute'` with the imputation cached; (d) `entityTypes(e)` + `answerCount(e, 'candidate')`; (e) `value` (the results page's whole tree, `calcSubmatches ['candidate']`); (e′) `value` with `calcSubmatches []`. Times in ms, median (p90).

| Dataset | (a) cand cell | (b) cand cell + submatches | (c) org cell, cached imputation | (d) keys + count | `match` calls (d) | (e) whole tree | (e′) whole tree, no submatches |
|---|---|---|---|---|---|---|---|
| `e2e/base`-like upper bound (2 el × 49 cand, 10 org, 2 alliances, 24 q, 4 cats) | **1.45** (1.98) | **2.12** (3.23) | 0.21 (0.28) | 0.02 (0.04) | **0** | 4.37 (5.76) | 2.03 (2.17) |
| `default` (327 cand, 8 org, 24 q, 4 cats) | 3.45 (4.48) | 6.68 (7.99) | 0.08 (0.11) | 0.01 (0.02) | 0 | 7.02 (8.78) | 3.57 (4.03) |
| scale (2000 cand, 30 q, 5 cats) | 25.3 (27.3) | 54.3 (59.1) | 0.14 (0.19) | 0.01 (0.04) | 0 | 57.4 (70.7) | 27.4 (30.0) |
| `load` (5000 cand, 20 q, 1 cat) | 52.6 (56.6) | 62.6 (63.6) | 0.07 (0.08) | 0.01 (0.03) | 0 | 63.4 (70.9) | 49.5 (54.3) |
| `load` with 5 cats | 52.4 (55.0) | 99.5 (105.3) | 0.06 (0.09) | 0.01 (0.01) | 0 | 107.9 (113.8) | 53.0 (54.3) |

`match` calls per answer: 1 in (a)-(c), 0 in (d), one per section in (e) (6 on `e2e/base`: 2 elections × 3 types; 2 elsewhere). `imputeParentAnswers` calls per answer: **0** in every row, so the imputation is computed once per tree and never on an answer.

**Before** (RESEARCH § 1, plain Node over the research script's copy of the old whole-tree body; same host, Node 24.21), with a same-session re-run of that script for comparison:

| Dataset | Whole tree today (cand submatches + org impute) | Whole tree, no submatches | Cell: cand, global only | Cell: cand + submatches | Org imputation alone | Cell: org on cached proxies |
|---|---|---|---|---|---|---|
| `e2e/base`-like | 5.0 (6.4) · re-run 5.39 (6.50) | 3.0 · 2.92 | 0.66 (0.77) · 0.60 (0.95) | 1.70 (2.3) · 1.63 (1.96) | 0.42 · 0.43 | 0.12 · 0.12 |
| `default` | 8.9 (9.7) · 7.71 (9.67) | 6.5 · 5.37 | 3.3 · 2.70 | 6.5 · 6.46 | 2.6 · 2.67 | 0.05 · 0.05 |
| scale 2000 | 78.8 (92) · 69.7 (104.6) | 48.8 · 43.4 | 25.9 (28) · 22.5 (23.5) | 47.3 (51) · 47.8 (49.6) | 22.9 · 25.5 | 0.06 · 0.06 |
| `load` 1 cat | 95.3 (111) · 97.9 (105.2) | 78.8 · 76.3 | 44.4 · 39.3 | 55.1 · 47.2 | 39.8 · 37.4 | 0.04 · 0.04 |
| `load` 5 cats | 123.4 (146) · 137.1 (149.7) | 94.4 · 80.7 | 46.7 · 39.7 | 85.5 · 82.7 | 46.4 · 39.9 | 0.04 · 0.04 |

**Reading the two tables.**
- The before-cells were the bare `algorithm.match` call; the after-cells are the whole reactive path (the answer store's signal, `countAnswers`, `new Voter`, the derived, the effect flush). That path adds about 0.5-0.8 ms on the small sets (`e2e/base` (a) 1.45 against 0.60-0.66) and is lost in the noise from 327 candidates up ((b) at 2000: 54 against 47-48; at 5000 with 5 cats: 99 against 83-86).
- **The question page without the preview** is where the split pays most. Before, on a single-election deployment, every answer recomputed the whole tree through `#currentResultsEntityType` (RESEARCH § 2): 5.0 ms on `e2e/base`, 79 ms at 2000, 95-123 ms at 5000. After, it reads only the keys and the count, (d): **0 `match` calls and 0.01-0.02 ms** at every scale.
- **The question page with the preview open** pays one cell: (a)/(b) for candidates, (c) for organizations, which is now nearly free (0.06-0.21 ms) because the imputation (0.4 ms on `e2e/base`, 23-46 ms at scale) no longer reruns on an answer.
- **The results page's whole tree** is cheaper too, for the same reason: (e) against the before whole tree, 4.4 against 5.0-5.4 on `e2e/base`, 57-62 against 70-79 at 2000.

**Verdict (LIVE-02).** On `e2e/base`, the largest E2E dataset (upper bound: all 49 candidates in each election), one preview cell costs **1.45 ms (p90 1.98)** without submatches and **2.12 ms (p90 3.23)** with them, plus 0.02 ms for the threshold count, per answer. That fits one frame (16.7 ms) more than five times over and is about 1/150 of `DELAY.md` (350 ms), so it neither delays the paint of the chosen answer noticeably nor the move to the next question. The real `e2e/base` is lower still (a located voter sees fewer candidates per election). **No read deferral is called for in this phase** (D-01). `default` (327) stays under 7 ms. Above about 1000 candidates a cell costs a desktop 25-100 ms (estimated 3-5× that on a low-end phone): the documented follow-up for such deployments is to defer the cell read (`requestAnimationFrame`, then `setTimeout(0)`) so the answer paints first. Even there the split is a net gain for the question flow, as the page without the preview went from the whole tree to nothing and the page with it from the whole tree to one cell.

## Deviations from Plan

None - plan executed exactly as written. The bench also recorded (e′), `value` without submatches, and re-ran the research's before-script on the same host as a control; neither changes the method.

## Self-Check: PASSED

- Commits referenced exist: `cbeba926d` (phase base), `52772ce64` (last code commit), `7e1932ef3` (gated HEAD)
- `apps/frontend/src/lib/contexts/voter/matchState.bench.svelte.test.ts` does not exist; `git status --short apps packages tests` is empty
- No product file changed by this plan
