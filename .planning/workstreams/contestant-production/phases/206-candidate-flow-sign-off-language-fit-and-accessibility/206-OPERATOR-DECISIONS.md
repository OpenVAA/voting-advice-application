# Phase 206: decisions deferred to the operator

Each entry: what was decided, the alternatives, why, and how to reverse it. Nothing here blocked a plan.

## OD-206-03-1: an input row's label may break a word wider than itself (plan 03)

**Decided:** `inputLabelClass` (`apps/frontend/src/lib/components/input/shared.ts`) carries `wrap-anywhere` (`overflow-wrap: anywhere`), and `Input.labelWrap.svelte.test.ts` now requires it and forbids `break-all`, `wrap-break-word` and `break-words`. Commits `299fa12e5` (first attempt, `wrap-break-word`, which does not work inside the flex `.label`) and `f61fae984`.

**Why:** the profile at 320 px in Finnish clipped the label of the multiple-choice info question: the label, squeezed to its `min-w-[4rem]` floor beside its `<select>`, held a word wider than its box (the seed's `[qu-info-multipleChoiceCategorical]`; a long Finnish compound in a real question name does the same), and the text ran out of the label over the control. The phase requires nothing clipped at 320 px (I18N-11, D-74: fix the layout first). Before this plan the label test forbade every word-breaking utility, so that a label a few pixels narrower than its one word would not lose its last letter to a second line. With `anywhere` a word that fits on a line of its own still never breaks (line breaking uses a mid-word break only when a word cannot fit the line); only a word wider than the whole label breaks, where it used to overflow. The label's own minimum width is fixed at 4rem, so the utility does not let the label shrink further; it lowers only the minimum width of the text inside the flex `.label`.

**Alternatives:**
- keep the old rule and let an overlong word overflow the label (the Finnish profile stays clipped; the 320 px tests would need an exception);
- give the label its longest word as minimum width (`min-w-min`): the control is then pushed out of the `overflow-hidden` row and clipped instead;
- change the seed's question name (test data only; a real long compound would still clip).

**How to reverse:** remove `wrap-anywhere` from `inputLabelClass`, restore the previous `WORD_BREAKING_CLASSES` list and the `expectWrapsBetweenWords` body in `Input.labelWrap.svelte.test.ts` (`git show 9a158726e:apps/frontend/src/lib/components/input/Input.labelWrap.svelte.test.ts`), and accept the two Finnish profile tests of `contestant-entry-phone` as failing or re-scope them.
