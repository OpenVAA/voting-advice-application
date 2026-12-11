---
phase: 214-ranking-answers-in-the-contestant-app
verified: 2026-12-11T02:30:00Z
status: passed
score: 3/3 roadmap success criteria verified (plan must-haves 14/14)
overrides_applied: 0
---

# Phase 214: Ranking Answers in the Contestant App Verification Report

**Phase Goal:** A candidate can give, keep and change their ranking on every question that asks for one, as they do for any other question.
**Verified:** 2026-12-11
**Status:** passed
**Re-verification:** No. This is the first verification. It ran at `cad55a3f2`, after the code-review fixes (`94a4d07c2`, `5025cf974`).

## Goal-backward reading

For the goal to hold, a candidate must be able to do three things:
- **Give a ranking:** the input stores it on every page that answers questions: the question page, the overview and the profile.
- **Keep it:** what was stored comes back on return and after a reload, and counts as answered only while it is valid.
- **Change it:** re-ranking stores the new order, and clearing it deletes the stored answer and leaves the question unanswered.

On top of that, an opinion ranking takes an open answer like any other opinion question. Each link below is traced to the code that makes it true and to a test that fails without it.

## Success criteria

### SC1: Rank, re-rank and clear an opinion ranking on its page and in the overview; the saved ranking returns after a reload; a cleared question shows unanswered (CAND-01): VERIFIED

**Ranking and re-ranking:**
- The question page stores a ranking through Save. The overview stores it through the autosave.
- The browser proof is contestant-journey step 18.7: pool and move buttons by keyboard, Save gated by the bounds, the order shown on the card, on the page and after a reload. It is green in `tests/e2e-runs/214-full`.

**Clearing:**
- **The store.** `entityUserDataState.svelte.ts` `deletedQuestionIds` / `#mergeEntityAnswers` / `#recordWritten` / `init`: an answer sent as `null` and absent from the reply is removed from the saved data, and stays removed over an older re-read. Unit: "a stored deletion", 3 cases that were red at the plan base.
- **The overview.** `questions/+page.svelte` `handleValueChange`: `[]` stages `null` when an answer is stored or staged, and otherwise drops the draft. Unit: "a ranking", 7 cases.
- **The browser.** contestant-journey step 18.8 removes both ranked rows on the overview. The status reads `saved` and the progress drops by one, and both still hold after a reload. Ranking again restores both. The step was seen red with the overview branch mutated away (`214-02-journey-red`) and green in `214-02-journey-green` and `214-full`.
- **The question page.** `[questionId]/+page.svelte`: `deletesStoredAnswer` enables Save, labelled "Save and Return", which stores the deletion and leads to the questions list. Unit: "question page — clearing a ranking", 8 cases. The page has no E2E step of its own. Its write goes through the same `save()` → `upsert_answers` path the overview's deletion proves in the browser, and its unit tests use the store contract that the store tests pin.

**Unanswered after a clear:** `unansweredQuestionsOf` judges a ranking with `PreferenceOrderQuestion.isAnswered`. It is pinned by mutation (A–C in `214-02-SUMMARY.md`), and in the browser by step 18.8's progress count.

### SC2: The same for an info ranking; progress and the preview gate count a ranking answered only while it is valid (CAND-01): VERIFIED

- **The profile.** `profile/+page.svelte` `handleQuestionInputChange` drafts `null` for an emptied stored info ranking, and otherwise drops the draft.
- **Its Save gate.** `holdsRefusedRanking` adds a drafted out-of-bounds ranking to `invalidField`: Save is marked unavailable, the sentence names the question, and a press of Save focuses the first enabled button of `[data-question-id]`. Leaving asks first.
- **Profile unit tests.** "profile page — an info ranking" has 4 cases that drive the real `RankingInput` with real `PreferenceOrderQuestion`s, all red at the plan base.
- **Progress and preview.** `unanswered.test.ts` covers a ranking below min, `[]`, a removed choice and a partial "complete" ranking as unanswered, and a valid partial and a complete unbounded ranking as answered. `previewOpen.test.ts` keeps the preview closed until the ranking is valid. `contestantContext.svelte.test.ts` checks the context's two unanswered lists. Each was seen red under a recorded mutation.

### SC3: Add, change and remove an open answer on a ranking opinion question, saved with the ranking (CAND-02): VERIFIED

- **Question page.** An open answer written before a ranking is held and drafted with the first valid ranking. On a stored, unchanged ranking it autosaves as typed: added, changed and emptied. After a clear it is held, shown, and stored with the next ranking. Save of the deletion removes it with the answer and leads on without the leave prompt (WR-02, fixed).
- **Overview.** The open answer is held before a ranking and stored with the first valid one. It is stored as reported on a stored ranking. After a clear it is held only where the question takes an open answer (WR-01, fixed).
- **Proof.** Mutations D–G each turned these cases red.

## Plan must-haves

| Plan | Must-haves | Verified | Evidence |
|---|---|---|---|
| 214-01 | 8 | 8 | Unit cases named above; acceptance greps in `214-01-SUMMARY.md`; `tests/e2e-runs/214-01-perm-candidate-editing` 820/820; forbidden-path diff empty |
| 214-02 | 6 | 6 | Profile cases; mutations A–G; step 18.8 red/green; `214-02-perm-candidate-editing` 820/820 +0 with titles pinned; `214-full` 1018/1018 = 1018 + 0 = listed 1018, skipped 0; no new message key; `testIds.ts` unchanged |

## Constraints checked

- `git diff 06cb43487..HEAD` is empty for:
  - `OpinionQuestionInput.svelte`;
  - `lib/components/input` (`QuestionInput`, `Input`);
  - `lib/components/ranking`;
  - `packages/dev-seed/src/templates/e2e/base.ts`;
  - `tests/tests/utils/testIds.ts`;
  - `apps/frontend/messages`.
  No locale needed changes, because no user-facing string was added.
- Comment hygiene: no added line under `apps/` or `tests/` cites `.planning`, a decision id, or a phase in other than the bare form. `yarn lint:check` (which runs `assert:comment-hygiene`) exits 0 at `5025cf974`.
- Context reactivity: the new reads go through `userData.current`, `userData.savedEntityData` and `contestantCtx.dataRoot.getQuestion` inside handlers and `$derived`. No reactive accessor is destructured.
- WCAG 2.1 AA:
  - The refused-ranking Save keeps the existing pattern: focusable, `aria-disabled`, a described-by reason, and focus moved into the input on press.
  - `contestant-a11y-scan` is green in `214-full`.

## Test runs at the final code commit (`5025cf974`)

| Gate | Result |
|---|---|
| `yarn build` | exit 0 |
| `yarn test:unit` | exit 0 (frontend 12208 passed, 33 skipped) |
| `yarn lint:check` (with typecheck) | exit 0 |
| `yarn format:check` | exit 0 |
| `tests/e2e-runs/214-full` | wrapper exit 0, not void, total 1018, passed 1018, failed 0, flaky 0, skipped 0, didNotRun 0 |

## Gaps

None.

## Human verification

None required for this phase's criteria. The VoiceOver walk of the ranking input belongs to Phase 216 (INPUT-05).
