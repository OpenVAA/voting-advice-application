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

## OD-206-08-1: the walk registers four of the suite's reserved candidates (plan 08)

**Decided:** `tests/scripts/manual-walk-setup.ts` prepares the walk on four `e2e/base` candidates that are seeded unconfirmed with no nomination, answer or editor and that belong to suite specs: `test-e2e-base-ca-registration` (fi code), `test-e2e-base-ca-recovery` (en code), `test-e2e-base-ca-invitation` (email invitation) and `test-e2e-base-ca-scan-used` (the editor who sets a password through the reset path). `--teardown` gives them back in the dataset's state (no editor, invitation, nomination or contestant request; unconfirmed; empty answers, image, info and short name), and `--check` exits 1 while anything remains. The walk seeds with `yarn db:seed --template e2e/base --project-id <suite project>`, not a `data-setup-base` run, whose paired teardown deletes the dataset at the end of the run.

**Why:** the walk never runs beside the suite, these four rows start from exactly the state a first-time candidate meets, and adding walk-only rows to `e2e/base` would change the dataset every E2E project reads (counts, sort orders) for a manual sitting.

**Alternatives:**
- four walk-only candidates in `e2e/base` (a dataset change for every project; a test-count and layout risk);
- a separate `e2e/walk` template seeded into its own project (more to maintain; the walk would no longer see the suite's elections and questions);
- the walk run on staging (needs hosted accounts and a hosted teardown, which the agent may not touch).

**How to reverse:** change the `CANDIDATE` map in `tests/scripts/manual-walk-setup.ts` to other external ids (and, for walk-only rows, add them to `packages/dev-seed/src/templates/e2e/base.ts`), then update the table in `206-WALK.md` § Before the sitting. A walk left untorn-down makes the suite's specs on these rows fail ("a candidate admits one editor"): run `--teardown`, then `--check`.

## OD-206-06-1: the 24 rows no screen shows stay in the sheets, marked as probably unused (plan 06)

**Decided:** the 24 rows whose `where shown` reads "not found by the map" (5 `contestantApp.questions.*` in section 1, 12 Admin App drafts in section 3, 7 shared keys in section 5) stay in `206-review/fi.csv` and `sv.csv` as exported. The sheets are not edited by hand, so the JSON twins still match them; instead `206-review/README.md` lists the 24 keys and tells the reviewers they may skip them. No key is removed from the catalogues.

**Why:** a text search of `apps/frontend/src` and `packages` finds none of the 24 outside comments and the generated `TranslationKey` union, so they are very probably dead. Removing catalogue keys is a code change outside a translation review (the apply step never removes a key), and hand-editing a `where shown` cell would make the sheet differ from its twin.

**Alternatives:**
- drop the rows from the sheets (the export would need a filter; a key used through a dynamic template the map misses would then go unreviewed);
- delete the dead keys from every locale's catalogue now (a code change across seven locales, with `translations.test.ts` and the generated union to update);
- hand-fill `where shown` with "unused" (the sheet and its twin would disagree).

**How to reverse:** to remove the keys, delete them from `apps/frontend/messages/*/` and regenerate the `TranslationKey` union, then export again; to drop the README's advice, delete its "The 24 rows not found on any screen" section and the paragraph above "The rules".
