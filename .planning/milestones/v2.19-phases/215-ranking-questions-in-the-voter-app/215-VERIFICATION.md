---
phase: 215-ranking-questions-in-the-voter-app
verified: 2026-12-11T09:00:00Z
status: passed
score: 4/4 roadmap success criteria verified (plan must-haves 16/16)
overrides_applied: 0
---

# Phase 215: Ranking Questions in the Voter App Verification Report

**Phase Goal:** A voter's ranking counts in their results, and a voter can read a candidate's ranking, and how it compares with their own, on the entity's page.
**Verified:** 2026-12-11
**Status:** passed
**Re-verification:** No. This is the first verification. It ran at `18e01d355`, after the code-review fixes (`0db61e468`, `4641c76f2`). The last code commit is `4641c76f2`, and the closing full run `215-full` is at `f798cb43a`, which differs from it only by `.planning/` files.

The verifier role was carried out in the executing session (the Agent tool is unavailable here), goal-backward against the roadmap's four criteria.

## Goal-backward reading

For the goal to hold, four things must be true:

- **The answer is right.** A voter's ranking is stored when valid and deleted when cleared, so only real answers count.
- **It counts.** It moves candidate and party scores through the matching the voter app runs.
- **It can be read.** An entity's ranking reads on its page, whether as an info answer or an opinion.
- **It can be compared.** The voter can compare it with their own, in a form a screen reader can follow.

Each criterion below is traced to the code that makes it true and to a test that fails without it.

## Success criteria

### SC1: Rank, change, skip and clear a ranking in the flow; clearing deletes rather than storing `[]`, so the question counts as unanswered, also toward the answers needed before results (VOTER-01): VERIFIED

- **Rank, change, skip.** `voter-journey`'s `expectRankingQuestionAndAdvance` covers these on base-9:
  - one choice is below the minimum, so Skip shows and delete is disabled;
  - two choices are stored, so Next shows and delete is enabled;
  - Move up reorders the ranking;
  - the walk away and back keeps it.

  This was green in `215-full`.
- **Clear deletes.** The voter questions layout's `handleAnswer` (unchanged, D-08) deletes `[]` and any ranking the input reports invalid. `expectClearedRankingDeletedAndRestored` removes both rows by keyboard and asserts that the persisted `VoterContext-answerStore` holds one answer fewer, then one more after re-ranking. Under Red A (both delete branches skipped) it failed exactly there, 9 ≠ 8 (`215-02-journey-red-delete`).
- **Unanswered toward results.** `countAnswers` counts the non-null entries of the voter's answers for the questions, and a deleted answer has no entry. So the store count that drops by one is the count the results gate (`minAnswers`) reads.

### SC2: A voter's ranking moves results, for candidates and for parties without their own answers (VOTER-02): VERIFIED

`matchState.svelte.test.ts` "matchState with ranking questions" builds real questions: a Likert question and a `PreferenceOrderQuestion`. It runs the algorithm as `voterContext` builds it (Manhattan, RelativeMaximum) and the real `imputeParentAnswers`/Borda under `'impute'`.

- **Candidates.** X ranks as the voter and Y in reverse, with the same Likert answer: X scores above Y.
- **Parties.** Party P1, whose candidates rank as the voter (one of them partially), scores above P2, whose candidates rank in reverse.

Mutation A (the ranking dropped from the questions) ties both cases. Mutation B (the Borda branch empty) ties the party case. Both are recorded in `215-02-SUMMARY.md`.

In the browser the score effect is Phase 216's by design: base-9 is matching-neutral (D-10).

### SC3: On an entity's page and in the preview, an info ranking reads as an ordered list followed by its unranked choices (VOTER-03): VERIFIED

- **The component.** `RankingDisplay` is an `<ol role="list">` of the ranked labels, each with its `RankNumber` and a hidden number, then a "Not ranked: …" line when some choice is unranked. It has 6 cases, axe-clean in jsdom, red under the `<li>`→`<div>` mutation.
- **Info answers.** `InfoAnswer` renders it for a ranking, and in the card `tag` format renders one escaped tag per ranked choice. That is 5 cases, including a hostile label that leaves no `<img>`.
- **The info item.** `EntityInfo` lays the item out vertically. `EntityDetails` "shows an info ranking as an ordered list with its unranked choices in a vertical info item" was red at the plan base.
- **The preview.** The Contestant App's preview renders the same `EntityDetails`, and `EntityInfo` does not branch on the app type, so the info ranking renders there identically. The opinion-ranking preview case ("shows the candidate's own ranking in the Contestant App's preview") runs with the contestant app type.
- **Browser proof.** E2E of info rankings and of the preview is Phase 216's (D-11, DEV-01/02): the base dataset holds no info ranking yet.

### SC4: An entity's opinions show the two rankings as a captioned side-by-side table: ranks left, entity left and voter right under the Likert headings, a shared rank as one cell named by both sides (VOTER-04): VERIFIED

- **The component.** `RankingCompare` has:
  - a visually hidden `<caption>` (the question text);
  - a hidden rank `<th>`;
  - `scope="col"` headings in the Likert display's label classes, the entity's short name left and `questions.answers.yourAnswer` right;
  - `<th scope="row">` ranks with `RankNumber`;
  - a shared rank as `<td colspan="2" headers="{rank} {entity} {voter}">` with a hidden "You & {entity}: " prefix;
  - each side's unranked choices in a last row.

  It has 9 cases, one of which asserts that two tables share no id. It is axe-clean in jsdom and red under a broken `headers` id (`td-headers-attr`).
- **The opinions tab.** `EntityOpinions` routes ranking questions to the compare when both sides are arrays, and to a single display under the notice otherwise. `EntityDetails` has 5 voter-app or preview ranking cases, red at the plan base, and axe passes on the opinions tab.
- **In the browser.** On CA-AA-Special, `expectRankingComparison` asserts:
  - the table named by the question;
  - three column headers, the last reading "You";
  - two rows and two shared cells, A then B;
  - no Likert input.

  On Party AA, `expectVoterRankingWithoutEntityAnswer` asserts the notice and the voter's list. Red B (the branch disabled) failed at the table (`215-02-journey-red-compare`). Both were green in `215-full`.
- **Review fix WR-01.** A stale stored voter ranking now gets its notice. The regression case was red before the fix.

## Plan must-haves

| Plan | Must-haves | Verified | Evidence |
|---|---|---|---|
| 215-01 | 7 | 7 | The two components, types, docstrings and barrel exports. Two keys in 7 locales, parity clean. Axe helper with red mutations. Copied from the spike stash, which is unchanged. `215-01-voter-journey-r2` 4/4 and `215-01-contestant-journey-r2` 7/7 at +0, titles pinned |
| 215-02 | 9 | 9 | `EntityOpinions`, `InfoAnswer` and `EntityInfo` branches; the `EntityDetails` and `matchState` cases; the journey checks red then green; 4 test ids appended under `shared.ranking`. Six targeted runs green at +0 with titles pinned. `215-full` 1018/1018 = 1018 + 0 + 0 = listed 1018, skipped 0; `routes/` and `base.ts` unchanged |

## E2E evidence

| Run | HEAD | Exit | Result |
|---|---|---|---|
| `215-01-voter-journey` | `404e6b44e` | 0 | 4/4 |
| `215-01-contestant-journey` | `404e6b44e` | 1 | 1 failed, 2 did not run: the animated-progress read in step 18.8, root-caused and fixed in `c097c6d4a` |
| `215-01-contestant-journey-r2` | `c097c6d4a` | 0 | 7/7 |
| `215-01-voter-journey-r2` | `c097c6d4a` | 0 | 4/4 |
| `215-02-journey-red-delete` | mutation | 1 | red at the intended assertion |
| `215-02-journey-red-compare` | mutation | 1 | red at the intended assertion |
| `215-02-journey-green` | `b1d75ef4c` + spec | 0 | 4/4 |
| `215-02-voter-prefs-tracking` | `f798cb43a` | 143 | interrupted by a container restart at 720/848, no failure logged, not counted |
| `215-02-voter-prefs-tracking-r2` | `f798cb43a` | 0 | 848/848 |
| `215-02-a11y-smoke`, `-voter-journey-mobile`, `-voter-results-redraw`, `-cold-entry-dataroot`, `-voter-alliance` | `f798cb43a` | 0 | 22, 3, 7, 5 and 3, all passed |
| `215-full` | `f798cb43a` | 0 | **1018/1018** |

## Notes

- The roadmap's note that this phase removes `routes/spike/preference-order/` is void (D-01 fact 1). The route was removed in Phase 211, `apps/frontend/src/routes/spike` does not exist, and no source references the path.
- `contestant-journey.spec.ts`, Phase 214's spec, changed in this phase by one settled progress read (`c097c6d4a`). The red test it fixed was a latent race in Phase 214's step 18.8, not an effect of this phase.

## Gaps

None.

---

_Verified: 2026-12-11_
