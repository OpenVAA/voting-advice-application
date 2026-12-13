# Phase 205: Candidate Editing Experience - Research

**Researched:** 2026-11-30
**Domain:** Contestant App editing surfaces (SvelteKit 2 / Svelte 5 runes): the profile page, the question pages, the shared `Input` component and the candidate's answer store; Playwright perm datasets and the axe scan family
**Confidence:** HIGH for the codebase findings (read from the tree at `94df882d2`). The interpretations of UX-02 ("saved") and UX-04 ("by pointer") are decisions, recorded below with their alternatives, not facts.

Researched without running anything: the shared stack, an E2E run and a 4-CPU box were in use, so no build, typecheck, vitest or browser run was made. Every claim below is from reading the source.

<user_constraints>
## User Constraints

No CONTEXT.md and no UI-SPEC: the operator's wave A precedent (plan without discuss-phase, no UI-SPEC even for UI-hint phases). The binding constraints are the ROADMAP's Phase 205 success criteria and its standing rules.

### Locked (ROADMAP § Phase 205)
1. A candidate sees the info questions of their profile grouped under their categories (UX-01).
2. A candidate's long text answer is saved as they type; navigating away mid-sentence and returning shows the text, with no extra save step (UX-02).
3. A candidate can answer every opinion question in one view and the answers are saved (UX-03).
4. A candidate can reorder the chosen values of an ordered multiple-choice answer by pointer and by keyboard, and the order is saved (UX-04).
- **Depends on:** Phase 199 (FIX-06 fixed the ordered-choice `Input`), Phase 200 (Expander, Tabs). Both complete.
- **Operator:** none.
- Phase 207 (LOAD-05/06) waits for this phase because "autosave sets how often a candidate saves"; Phase 206 reviews the strings this phase adds.

### Standing rules (ROADMAP, inherited)
- Cardinal E2E rule; targeted per-project runs inside the phase (each new or rewritten test red first, then green, plus one targeted green run after a plan's last code commit); one complete full-suite run at the phase's end, judged against the last full run on record with the summed test-count deltas.
- Every user-facing string ships in all seven locales (`da, en, et, fi, fr, lb, sv`).
- Every new or changed surface passes the WCAG 2.1 AA axe gate of the authenticated scan family.
- A guard or test counts once it has been seen failing.
- Comment hygiene and the Svelte 5 context destructuring rule on every touched file.
- STATE conventions: the E2E lock `flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c '...'`, the tree-state rule, test-count deltas that include sibling plans already in HEAD, the planning-id diff grep.

### Claude's Discretion
Everything else: the shape of the grouped profile, what "saved as they type" writes and when, where the one-view lives, the reorder controls, the dataset the new E2E tests use. Each choice is recorded under § Decisions, and repeated in the plan that carries it.

### Deferred (OUT OF SCOPE)
- `DateQuestion` formats in `QuestionInput` (the second half of todo `2026-11-28-input-textarea-autosave-and-date-formats.md`): no UX requirement names it. The todo stays open with that half; the plan that closes UX-02 records the split.
- Drag-and-drop reordering, and the preference-order question type (GitHub #98).
- An app setting for how info categories are shown (`hidden` / `on-same-page` / `on-own-pages`, the todo's proposal).
- Autosave of short text, number, date, choice and image answers.
- The manual keyboard and screen-reader walk of these surfaces (Phase 206).
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| UX-01 | Info questions grouped by category | `contestantCtx.infoQuestionCategories` and `question.category` exist (contestantContext.svelte.ts:172, 601); the profile renders one flat `{#each}` (profile/+page.svelte:498). § UX-01 |
| UX-02 | Long text saved as typed, nothing lost on navigation | `Input.svelte` has a commented-out periodic-commit TODO (lines ~55, ~530); textareas commit on `change` only; drafts live in `localStorage` per user and entity (entityUserDataState.svelte.ts); `upsert_answers` merges by key (503-entity-rpcs.sql:593). § UX-02 |
| UX-03 | All opinion questions answerable in one view | The overview (questions/+page.svelte) shows answers in `display` mode inside category Expanders with a link per question; `OpinionQuestionInput` names its radios per question (`questionChoices-{question.id}`), so many can share a page. § UX-03 |
| UX-04 | Reorder chosen values of an ordered multiple choice | `SelectMultiplePart.svelte` renders selected options with a delete button only; `QuestionInput` sets `ordered: true` for every multiple-choice info question; `MultipleTextPart.svelte` has a move-up/move-down precedent. § UX-04 |
</phase_requirements>

## Summary

All four requirements are frontend-only. No schema change is needed: `upsert_answers` already merges a partial answers map over the stored one key by key (`p_overwrite = false`), so a save of one answer cannot clobber another. **No migration.**

The profile page and the question page share one answer store, `userData` (`EntityUserDataStateImpl`). Edits are drafts: answers in `localStorage` under a key naming the signed-in user and the entity, properties in memory. `save()` writes every drafted answer and every staged property; `resetUnsaved()` (called by Cancel and by a confirmed leave) drops them all. `PreventNavigation` asks before leaving while `userData.hasUnsaved`.

The e2e/base dataset has **one** info category (`test-e2e-base-qg-info`) holding all twelve info questions, so it cannot show grouping. Its opinion questions all allow an open answer; its one long-text info question (`[qu-info-text-longText]`) is multilingual. Changing e2e/base would ripple through the voter and candidate journeys, so this phase adds one perm dataset of its own, `perm-candidate-editing`, appended to the perm chain, with two info categories, a long-text question, an ordered multiple-choice info question, two opinion categories and an open-answer opinion question.

**Primary recommendation:** six plans. 01 builds the dataset and groups the profile (UX-01, wave 1); 02 adds move controls to the ordered select (UX-04) and 03 the one-view answering page (UX-03), in parallel (wave 2); 04 lays the autosave foundations, the textarea commit mode of `Input` and the serialised answer-scoped store (wave 3, after 02 because both edit `Input.svelte`); 05 wires the autosave into the profile and the question page and proves UX-02 (wave 4); 06 updates the docs and the todos and makes the closing full run (wave 5).

*Revised after the plan check (2026-11-30):* seven plans, one per wave. 02 and 03 are serialised (one working tree); the autosave wiring is split into 05 (helper, status line, profile) and 06 (the question page's open answer, with the fixes for a choice change after an autosave and for a report flushed after the page moved to another question); the docs and the closing run become 07. The plans, not this paragraph, are authoritative.

## Codebase Findings

### The answer store (`apps/frontend/src/lib/contexts/contestant/entityUserDataState.svelte.ts`)

- `current` = saved data with the draft answers and staged properties over it, JSON-cloned.
- `setAnswer(id, answer)` writes the draft into `localStorage` at once (`localStorageState`). A draft survives navigation and reload until `resetUnsaved()`, `save()` or the answers-locked effect clears it.
- `save()` sends **all** drafted answers through `dataWriter.updateAnswers({ target, answers })`, then the staged properties in two writes (names apart), then `resetAnswers()` and clears the staged properties. An unverified read-back (`UNVERIFIED_ANSWERS`) returns `failure` and keeps the draft. `AnswersLockedError` is thrown by the writer on SQLSTATE OV002.
- There is **no write queue**. Two overlapping `save()` calls (or a save and any later partial save) can resolve out of order; `#mergeEntityAnswers` merges the returned whole-blob answers over the saved ones, so a stale response arriving last would show an older value for a key a later write changed. Any feature that adds a second writer (autosave) must serialise the store's writes.
- `resetUnsaved()` drops every draft answer and staged property; there is no way to keep some.

### The profile page (`.../(nominated)/profile/+page.svelte`, 557 lines)

- Identity section: names and the **locked** info questions (`getCustomData(q).locked`), in one `InputGroup`.
- Editable section: image, colour, then `{#each contestantCtx.infoQuestions.filter((q) => !getCustomData(q).locked) as question (question.id)}` wrapped in `data-testid="contestant-profile-info-item"`. Flat, no categories.
- One Save (`profile-submit`) and Cancel (`profile-cancel`); `PreventNavigation active={() => !bypass && userData.hasUnsaved && !answersLocked}`; Cancel and a confirmed leave call `userData.resetUnsaved()`.
- `handleQuestionInputChange` → `userData.setAnswer(question.id, { value })`.
- Component tests: `profile/page.svelte.test.ts`.

### The question page (`.../questions/[questionId]/+page.svelte`, 419 lines)

- Open answer: `<Input type={disableMultilingual ? 'textarea' : 'textarea-multilingual'} … onChange={handleInfoChange} data-testid="contestant-questions-comment" />`, shown when `customData.allowOpen`.
- `setAnswer({ value, info })` merges into the draft; an open answer written while the question has **no answer value** is held page-locally (`heldOpenAnswer`) and never staged, because the draft must never hold an open answer with no answer.
- Save target is decided from `unanswered` (the saved state) read at submit time: a save that answers a previously unanswered question leads to the next unanswered one. **Any write that stores this question's value before Save is pressed changes where Save leads**, which the journey's step 16 relies on.
- `PreventNavigation` active on `userData.hasUnsaved || heldInfo != null`.

### The questions overview (`.../questions/+page.svelte`, 211 lines) and layout

- Category `Expander`s (`contestant-questions-category-expander`), cards (`contestant-questions-card`) with `OpinionQuestionInput mode="display"` and one button per card (`contestant-questions-card-action`) to the question page.
- The layout (`questions/+layout.svelte`) shows a loading view, a "nothing to answer" view, or the child page, and the progress bar in the top bar. A new child route under `questions/` inherits all three.

### `Input.svelte` (837 lines) and its parts

- `commitOn: 'change' | 'input'` exists for the single-line text kinds only (`text`, `url`, `email`): with `'input'` every keystroke sets `value` and calls `onChange`. Textareas ignore it.
- Single textarea: `onchange={handleChange} oninput={handleInput}`; `handleInput` only clears the error.
- `MultilingualTextPart.svelte`: per-locale `<textarea>` with `onchange={(e) => onChange?.(e, locale)}`, **no input hook**.
- A dead block remains: `// const SAVE_INTERVAL_MS = 1000;` and the commented "Periodical onChange firing with textarea" TODO near the end of the script.
- `select-multiple`: `handleChange` appends the chosen id (ordered keeps pick order), `handleDeleteOption` removes one. The `$effect` that derives `selectedOptions` / `unselectedOptions` was made safe by FIX-06 (local `ids`, type-guard filter).
- `SelectMultiplePart.svelte`: the dropdown and one row per selected option with a delete `<button>` (`title` + sr-only text `components.input.deleteOption`). No move controls, no live region.
- `MultipleTextPart.svelte` precedent: `Button variant="icon"` with icons `collapse` (up) and `expand` (down), `t('components.multipleTextInput.moveUp'|'moveDown')`, disabled at the ends. It has no live announcement and no focus management after a move, so the button that becomes disabled at an end drops focus to `<body>`; UX-04 should not copy that gap.

### `QuestionInput.svelte`

- Maps `Text` → `text`; `customData.longText` → `textarea`; unless `disableMultilingual`, `text` → `text-multilingual`, `textarea` → `textarea-multilingual`.
- `isMultipleChoiceQuestion(question)` → `ordered: true`: every multiple-choice info question is ordered.
- Spreads `restProps` into `Input`, so a page can pass `commitOn`.

### Routes (`apps/frontend/src/lib/routes/`)

- `ROUTE.ContestantAppQuestion = ${CONTESTANT_NOMINATED}/questions/[questionId]`, `ContestantAppQuestions = …/questions`.
- `entityPageOf` (contestantEntityPage.ts) maps entity-less sub-paths (`profile`, `questions`, `questions/<plain id>`, …) for the resolver route and for the test helper `buildEntityLessRoute`. `questions/all` currently matches `questions/<plain id>` and would resolve to `ContestantAppQuestion` with `questionId: 'all'`; the built path is the same, and SvelteKit serves a static segment before a dynamic one, so it would work, but an explicit entry is clearer and testable.
- `routeConsistency.test.ts` C1/C2: every protected route on disk has a ROUTE entry and vice versa.

### The database write (`apps/supabase/supabase/schema/503-entity-rpcs.sql`, `upsert_answers`)

Merges `p_answers` over the stored answers (`p_overwrite = false`), drops JSON-null keys, refuses with OV002 while contestant editing is locked, returns the whole stored blob. A one-key write is safe and atomic; nothing in the schema needs to change.

### E2E surfaces that a change here touches

- `contestant-journey` step 13 fills `[qu-info-text-longText]` and saves; step 16 selects a choice and writes an open answer on an **unanswered** question, then Save must lead to the next question; step 18 changes the choice **and** the open answer of an answered question; the "open answer before the question is answered" test.
- `contestant-a11y-scan` entry `cand-question-unsaved-logout` (`specs/a11y/contestant-a11y.spec.ts` ~255-277) makes the unsaved state by `commitInfo(UNSAVED_OPEN_ANSWER)` on question 0 of the base candidate, who has answered every question. An autosaved open answer would **store** that text into the shared base candidate and remove the unsaved state the scan needs. The UX-02 plan must move this reach to a choice change (a draft autosave never writes), which keeps the scan's purpose.
- `cand-profile-unsaved-logout` uses the link question (single-line): unaffected.
- Every other unsaved-state test (`contestant-entity-selection`, `perm-organization-editing`, `perm-contestant-nominations`) makes its draft by a choice change or a short field: unaffected (grep of `commitInfo|enterInfo|fillQuestion|commitQuestion` in specs).
- Perm triad shape to copy: `perm-unnominated-entities` (template, `templates/index.ts` entry, data module `tests/tests/utils/perm…Data.ts`, composition-root fixture, setup with `storeEditorSessions`, teardown with `removeEditorSessions` + `runTeardownAsserted`, a `PERM_CHAIN` entry). A multi-spec entry uses `specMatch` and `workers: 1` like `perm-contestant-nominations`.
- Scans: `declareScans` (`tests/tests/utils/contestantAxeScan.ts`) declares the light scan and its dark twin through the one gate; it opens `buildEntityLessRoute({ route, locale: 'en' })`.

## Decisions (Claude's discretion, each carried into its plan)

**D-01 (UX-01) — category headings on the one profile page, no setting, no Expander.** The editable info questions are grouped by `question.category`, in the order of `contestantCtx.infoQuestionCategories`, each group a `<section aria-labelledby>` with an `<h3>` of the category's name, questions in their existing order, empty groups skipped. Headings render only when the editable info questions span two or more categories; with one category the page stays as it is (the e2e/base profile is unchanged). **Confirmed by the operator 2026-11-30.** Locked info questions stay in the identity section. *Rejected:* Expander groups (Phase 200's Expander removes its content while collapsed, which hides required fields and unmounts `Input`s with uncommitted text); one page per category (the todo's preference) — a new sub-route family, a stepper and a split Save for a 2027 instance whose import has few info categories; an app setting — a new stored-settings key, schema and admin surface for a choice no deployment has asked to make. The todo's setting idea stays open as a follow-up note in the plan's SUMMARY.

**D-02 (UX-02) — "saved" means stored in the database, per answer, as the candidate types.** The ROADMAP ties Phase 207's load model to "how often a candidate saves", so a local draft alone does not meet it. Scope: the long-text info answers of the profile (`customData.longText`, the `textarea` / `textarea-multilingual` kinds) and the open answer of an opinion question whose answer value is already stored and is not changed in the draft. Mechanism, in three layers:
1. `Input`: `commitOn: 'input'` extends to the two textarea kinds. While typing, `value` follows the text and `onChange` is called once the typing has paused for `TEXTAREA_COMMIT_DELAY_MS = 1000`; the native `change` (leaving the field) calls it at once and cancels the timer; a pending call is made when the input is destroyed. The dead `SAVE_INTERVAL_MS` comment and TODO block go.
2. The store: one write queue for `save()` and a new `saveAnswers(questionIds)`, so writes reach the backend one at a time and resolve in order. `saveAnswers` writes only the named drafted answers and, after it is stored, removes each one from the draft only if the draft still holds exactly what was sent (typing during the write keeps the newer text drafted). `resetUnsaved({ keep })` keeps named draft answers.
3. A small helper, `createAnswerAutosave` (`apps/frontend/src/lib/contestant/utils/answerAutosave.svelte.ts`): `stage(questionId, answer)` drafts the answer and starts (or, while one runs, schedules one more) `saveAnswers([questionId])`; it exposes a per-question status (`idle | saving | saved | failed`) and `handles(questionId)`. The pages leave autosaved ids out of their `PreventNavigation` condition and keep them through Cancel and a confirmed leave. A failed autosave keeps the draft in `localStorage`, so the text is still there when the candidate returns, says "not saved" in the field's status line, and is retried by the next keystroke or by Save.
*Why the open-answer limit:* an open answer is never stored without, or ahead of, its answer (the page's own invariant), and storing a changed choice early would change where the question page's Save leads (journey step 16, 18). The held open answer of an unanswered question keeps today's behaviour (asked before leaving). *Rejected:* draft-only "autosave" (already exists in `localStorage`; not "saved"; a confirmed leave discards it); autosaving every field (short fields and choices commit on change already, and every keystroke of every field would be a write); a periodic interval (the TODO's idea) — a debounce writes less and never mid-word.

**D-03 (UX-03) — a one-view page at `questions/all`.** New route `ContestantAppQuestionsAll` (`${CONTESTANT_NOMINATED}/questions/all`), reached by a button on the overview (`contestant-questions-answer-all`) in the empty and the answered states while answers are not locked. The page lists every opinion question, grouped under `<h2>` category headings in the order of `contestantCtx.questionBlocks`, each with `OpinionQuestionInput mode="answer"` bound to the draft; one Save stores every drafted answer and returns to the overview; Cancel discards; `PreventNavigation` asks before leaving with unsaved answers; Save is disabled while any multi-choice selection is out of range. While answers are locked it shows the answers in `display` mode with the locked note and a Return button. Open answers stay on each question's page (the card shows no comment field). *Rejected:* turning the overview's display cards into inputs (rewrites the overview every existing test reads and loses its "see your answers" role); Expanders or Tabs per category (a view where questions are hidden behind a control is not "every question in one view").

**D-04 (UX-04) — move-up and move-down buttons, no drag.** In `SelectMultiplePart`, while `ordered`, not locked and more than one value is chosen, each chosen row gets two icon buttons (`collapse` / `expand`, as in `MultipleTextPart`) named `Move {option} up` / `Move {option} down`, disabled at the ends. A move calls `Input`'s new `handleMoveOption(id, direction)`, which reorders `value` and calls `onChange`. Focus stays on the moved option's button of the same direction, or its other button when that one is now disabled. A polite live region announces `{option} moved to position {position} of {count}`. The buttons are the pointer path (a click) and the keyboard path (Tab, Enter or Space), which is what WCAG 2.5.7 asks of any drag interaction anyway. *Rejected for now:* drag-and-drop (a dependency or a hand-rolled pointer state machine, plus its own keyboard model, for a list of a few languages; the todo calls it optional). **Operator decision 2026-11-30:** Move up / Move down buttons now, "by pointer" means clicking them; drag-and-drop may come later on the same reorder code.

**D-05 — one perm dataset for the phase, `perm-candidate-editing`, with one spec file per requirement** under `tests/tests/specs/perm/perm-candidate-editing/`, appended as the last `PERM_CHAIN` entry with `specMatch: /perm-candidate-editing\/.+\.spec\.ts/` and `workers: 1`. One candidate editor. Rows (bare ids, prefix `e2e-perm-candidate-editing-`): election `el-1`, `cg-1`, `co-1`, candidate `ca-1` nominated in `el-1`/`co-1` under no parent (no organization row is needed); info categories `qc-info-bg` "[QC-BG] Background" (sort 0) and `qc-info-ct` "[QC-CT] Contact" (sort 1); info questions `qu-info-req` (text, required, BG, sort 0), `qu-info-bio` (text, `longText: true`, BG, sort 1), `qu-info-lang` (multipleChoiceCategorical, four choices, CT, sort 2), `qu-info-site` (text, CT, sort 3); opinion categories `qc-opin-a` "[QC-A] Economy" and `qc-opin-b` "[QC-B] Environment"; opinion questions `qu-opin-a-1` (Likert-5, `allow_open: true`), `qu-opin-a-2` (Likert-5), `qu-opin-b-1` (Likert-5), `qu-opin-b-2` (multipleChoiceCategorical, three choices, `minSelections: 1`, `maxSelections: 2`). No answers seeded; tests write the state they read with service-role state steps first.

## Shared files with sibling phases (wave B)

| File / area | 205 change | Sibling | Handling |
|-------------|-----------|---------|----------|
| `tests/playwright.config.ts` `PERM_CHAIN` | appends `perm-candidate-editing` | 201 may add or change perm entries | Additive. At merge keep every entry; 205's goes last unless a sibling's must follow it; `PERM_CHAIN_TAIL` follows automatically |
| `packages/dev-seed/src/templates/index.ts`, `packages/dev-seed/tests/templates/built-in-templates-contestant-app.test.ts` | one template entry | 201 if it adds a template | Additive lines |
| `tests/tests/utils/testIds.ts` | new ids under `contestant.profile`, `contestant.questions`, `shared`/input | 201 (nomination editor ids), 204 maybe | Additive keys in different subtrees |
| `apps/frontend/messages/<locale>/components.json`, `contestantApp.questions.json`, `contestantApp.common.json` | new keys | 202 (locale defaults), 203 (mail strings, other files), 201 (`contestantApp.nominations.json`) | Different keys; JSON merge by key; run `src/lib/i18n/tests/translations.test.ts` after merge |
| `apps/frontend/src/lib/routes/route.ts`, `contestantEntityPage.ts` | one ROUTE key, one entity-page entry | 202 may touch route building (locale), not these keys | Additive |
| `apps/frontend/src/lib/contexts/contestant/entityUserDataState.svelte.ts` + `.type.ts` | write queue, `saveAnswers`, `resetUnsaved({ keep })` | 201 edits the nomination editor and its store, not this file (verify at merge); 199's FIX-05 refresh calls `init` | If 201 touches it, merge by hand: 205's change is confined to `save`, the new methods and `resetUnsaved` |
| `apps/frontend/src/lib/components/input/Input.svelte` | select-multiple move (02), textarea commit (04) | none in wave B | Intra-phase only: 04 after 02 |
| Contestant App routes | profile, questions | 201-02 adds `nominationEntryOffered: contestantCtx.nominationEntryOffered` to the `taskStateOf({...})` call of the profile and the question page, a getter to both page tests' mock contexts and to `contestantContext.testUtils.svelte.ts`, and a required member to the context type | Different line ranges in the pages (merge textually); the page tests' mock blocks may conflict: keep both sides; a new 205 test mock typed as the full context gains the getter at merge (205-01, -03, -05, -06 name it) |
| `hooks.server.ts`, `hooks.client.ts`, `lib/i18n`, `account-access`, `send-email` | not touched | 202, 203, 204 | — |

E2E locale: every new test opens pages with the explicit `en` locale (`buildEntityLessRoute({ locale: 'en' })`, as the existing fixtures do), so Phase 202's Finnish default does not change what they read.

## Common Pitfalls

1. **The autosave and Save race** (D-02): without the store's queue, a late autosave response can show an older text after Save. Test: queue order in `entityUserDataState.svelte.test.ts` with a writer whose first call resolves last.
2. **Autosave storing a choice early**: changes the question page's Save target (journey step 16). Guard: the open answer autosaves only when the draft's value equals the stored value (D-02).
3. **The base candidate polluted by the a11y scan**: `cand-question-unsaved-logout` would store its "never saved" text. Fix in plan 05: make the draft by a choice change.
4. **`PreventNavigation` asking about text that is being stored**: a click on a link blurs the textarea first (native `change` → stage → write starts), then `beforeNavigate` runs; the guard must ignore autosaved ids or it asks, and a confirmed leave would `resetUnsaved()` the text. Handled by `handles(id)` and `resetUnsaved({ keep })`.
5. **Focus lost after a move to an end** (D-04): move focus explicitly after `tick()`.
6. **Expander content absent while collapsed** (Phase 200): do not wrap profile fields or one-view questions in an Expander.
7. **Svelte 5 context rule**: read `contestantCtx.infoQuestionCategories`, `.infoQuestions`, `.questionBlocks`, `.opinionQuestions`, `.answersLocked` in place; never destructure them, never alias `dataRoot`.
8. **A fresh worktree needs `npx svelte-kit sync` in `apps/frontend` before vitest** (STATE, Phase 198); `yarn lint:check` with `TURBO_ENV_MODE=loose`.
9. **A shared component's DOM change runs the whole frontend unit suite** (STATE, lesson of 200-02): plans 02 and 04 change `Input`.
10. **A perm `--project` run pulls the journeys and every earlier perm entry** as dependencies; read the projects that ran from the run's report instead of assuming.

## Validation Architecture

**Framework:** vitest (jsdom) for unit and component tests in `apps/frontend` and `packages/dev-seed`; Playwright for E2E through `tests/scripts/e2e-run.sh`.

**Quick run:** `cd apps/frontend && yarn vitest run <paths>`; `yarn workspace @openvaa/frontend check` for `.svelte` edits; `cd packages/dev-seed && yarn vitest run tests/templates/` for the template.

**Per requirement:**

| Req | Component / unit proof | E2E proof (perm-candidate-editing) | Negative control |
|-----|------------------------|------------------------------------|------------------|
| UX-01 | profile `page.svelte.test.ts`: two categories → two labelled sections in category order with their questions; one category → no heading | `profile-categories.spec.ts`: headings and membership; a save from the grouped page stores the answers; scans light/dark | E2E red with the plan's own diff reverse-applied under a trap (flat list) |
| UX-02 | 04: `Input` textarea commit tests (pause, change, destroy, multilingual); store queue order, `saveAnswers` keep-newer, `resetUnsaved({ keep })`. 05: helper status transitions and coalescing; page routing | `autosave.spec.ts`: text stored after a pause with no Save; text typed and left mid-sentence through the menu stored with no prompt and shown on return; open answer of an answered question stored as typed; a refused write keeps the text and says so; scan of the status line | E2E red against the plan's start source (prompt raised, text lost) |
| UX-03 | one-view page component test: every question rendered with inputs, Save gated by validity, Save writes all drafts | `answer-all.spec.ts`: answer every question in one view and Save stores them; out-of-range multi-choice blocks Save; leave asks, Cancel discards; locked shows answers only; scans | E2E red against the start source (route 404) |
| UX-04 | `Input.reorder.svelte.test.ts`: buttons present only when ordered, moves reorder and call `onChange`, end buttons disabled, focus kept, announcement text | `ordered-choices.spec.ts`: reorder by click and by keyboard, order saved and shown after reload and stored; scan | E2E red against the start source (no buttons) |

**Phase gate:** one complete full-suite run (`flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/205-full --no-db-reset --no-watch'`) judged against the last full run on record at execution time with the summed deltas (new projects `data-setup-perm-candidate-editing`, `perm-candidate-editing`, `data-teardown-perm-candidate-editing`; `contestant-a11y-scan` +0 with one rewritten reach), plus `yarn test:unit`.

## Sources

- Tree at `94df882d2`: the files named above, read in full or in the cited ranges.
- `.planning/todos/pending/`: `2026-11-28-contestant-info-question-categories.md`, `2026-11-28-input-textarea-autosave-and-date-formats.md`, `contestant-questions-bulk-opinion-editing.md`, `2026-11-28-reorder-ordered-select-multiple-values.md`.
- `.planning/workstreams/contestant-production/STATE.md` (conventions, lessons of 198-200), wave A plans 197-200 (shape).
- WCAG 2.1 SC 2.1.1, 4.1.3 (status messages, the live region and the autosave status), 2.5.7 is WCAG 2.2 (cited as the reason a single-pointer alternative is the base path); from training knowledge, no network check made.
