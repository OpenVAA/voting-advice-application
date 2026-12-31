# Phase 335: plan

BACK-01 to BACK-03, one plan.

## Decisions

- **D-01** What is stored is the ids of the categories the voter has _deselected_, where the answers are kept (`VoterContext-deselectedCategories`). The selection is derived: the applicable categories without those. A category that becomes applicable is then selected unless the voter deselected it, and an id that no longer applies does nothing, without an effect that reconciles the two.
- **D-02** Changing the selection keeps the deselected ids that do not apply now, so returning to an earlier constituency brings its choice back.
- **D-03** When every applicable category is deselected, the questions are those of all categories, as before, and the page where categories are chosen starts again with all of them selected.
- **D-04** The stored choice is not read while `questions.questionsIntro.allowCategorySelection` is off.
- **D-05** The checkboxes are bound with a function pair on the context's accessor, not `bind:group`.
- **D-06** The returning voter's notice stands on the front page under the Start button whenever there are answers, not as a popup: it needs no dismissing and gets in nobody's way. It says how many answers are in use, and offers the results (when there are enough answers), the questions, and clearing the answers, which asks first when there are bookmarks.
- **D-07** No new setting: the notice is about the voter's own data on a possibly shared device.

## Proof

Unit tests of the state, the context and the notice, a browser walk of the front page and the selection (reload, change of constituency), axe, and the targeted browser tests of the voter journey.
