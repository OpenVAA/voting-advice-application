---
phase: 246-question-editor
plan: 08
subsystem: admin-frontend
tags: [admin, questions, editor, choices, settings, svelte5, a11y]
requires:
  - phase: 246-05
    provides: "FormChoice, QuestionFormError, TYPE_SETTING_KEYS, the field-name contract, newChoiceId"
  - phase: 246-01
    provides: "editor.choices.* and editor.settings.* catalogue keys"
provides:
  - "ChoiceEditor component (cards, add/remove/move, announcer, hidden choices.order, scale warning)"
  - "TypeSettings component (P1-P6 panels and the ranking note)"
  - "questionFormErrorMessage helper (form error code to catalogue text)"
  - "adminApp.questions.editor.errors.notNumber in all seven locales"
affects: [246-10, 246-11]
tech-stack:
  added: []
  patterns:
    - "Editor-owned $state list keyed by form-local key; focus re-set after tick() and onstructurechange"
    - "A programmatic value change dispatches a bubbling input event so the parent form re-reads FormData"
key-files:
  created:
    - apps/frontend/src/lib/admin/questions/components/ChoiceEditor.svelte
    - apps/frontend/src/lib/admin/questions/components/ChoiceEditor.type.ts
    - apps/frontend/src/lib/admin/questions/components/ChoiceEditor.svelte.test.ts
    - apps/frontend/src/lib/admin/questions/components/TypeSettings.svelte
    - apps/frontend/src/lib/admin/questions/components/TypeSettings.type.ts
    - apps/frontend/src/lib/admin/questions/components/TypeSettings.svelte.test.ts
    - apps/frontend/src/lib/admin/questions/questionFormMessages.ts
    - apps/frontend/src/lib/admin/questions/questionFormMessages.test.ts
  modified:
    - apps/frontend/messages/{en,fi,sv,da,et,fr,lb}/adminApp.questions.json
    - apps/frontend/src/lib/types/generated/translationKey.ts
key-decisions:
  - "Choice cards are keyed, and their DOM ids built, by the form-local key rather than the choice id: a stored id may repeat or hold characters an id reference cannot carry"
  - "Form error text comes from one shared helper, questionFormErrorMessage, which 246-10 should reuse for the error summary"
  - "The notNumber message is added here, since TypeSettings renders settings errors"
requirements-completed: [EDIT-01, EDIT-02]
duration: 9min
completed: 2026-12-14
---

# Phase 246 Plan 08: Choice editor and type settings Summary

**Two keyboard-only editor sections. `ChoiceEditor` adds, removes and moves choices, keeping each id and value, announcing every change and posting the order with each id in its JSON type. `TypeSettings` shows each type's own `custom_data` settings, plus the ranking note with Set Most ranked.**

## Performance

- **Duration:** about 9 min
- **Started:** 2026-12-14T22:29Z
- **Completed:** 2026-12-14T22:38Z
- **Tasks:** 2 of 2, plus one deviation commit
- **Files:** 8 created, 8 modified

## Props

- `ChoiceEditorProps = SvelteHTMLElements['fieldset'] & { type; choices: Array<FormChoice>; locales; localeNames; defaultLocale; errors?; missingLines?; onstructurechange? }`. This matches the contract exactly.
- `TypeSettingsProps = SvelteHTMLElements['div'] & { type: QuestionType; settings: Record<string, string | boolean>; errors?; choiceCount: number; rankingNote?: { storedChoiceCount: number } | null }`. This matches the contract exactly.
- `questionFormErrorMessage(error, t, localeNames): string` is new. It maps `QuestionFormError` to `adminApp.questions.editor.errors.<code>` and shows a `language` parameter by its language name.

## Behaviour notes for 246-10

- Input names follow 246-05: hidden `choices.order` (`[{key,id}]`), `choices.<key>.label.<locale>`, `choices.<key>.value`, `settings.<key>`. The preference-order limits post as `settings.minSelections` / `settings.maxSelections` (TYPE_SETTING_KEYS) under the labels `minRanked` / `maxRanked`.
- Added cards get keys `n0`, `n1`, … (skipping any key that is taken). Stored cards keep the keys they arrive with.
- `ChoiceEditor` reads `choices` once (untracked). `TypeSettings` reads `settings` once. The parent remounts `TypeSettings` with `{#key type}`. `ChoiceEditor` follows `type` live, so the value fields appear and disappear without a remount.
- The ordinal value fields and the settings number fields are bound, so typing fires normal `input` events. Set Most ranked dispatches one bubbling `input` event on the field.
- A `choices`-level error (`choicesTooFew`, `scaleFlat`) shows under the legend and is linked to the fieldset by `aria-describedby`. The DOM ids are `{uid}-choice-{key}` (h3), `{uid}-choice-{key}-label-{locale}` (label inputs), `{uid}-choice-{key}-value` and `{uid}-setting-{key}`. `ErrorSummary` links cannot use these directly, because the `uid` belongs to the child. 246-10 can pass its own `id` through rest props for the fieldset only, or link to `[data-testid]`-located controls; decide there.

## Task Commits

1. **Deviation:** `notNumber` message and shared error text: `174d5cda0`
2. **Task 1 RED:** failing choice editor tests: `e39452916`
3. **Task 1 GREEN:** choice editor: `2014a6ecb`
4. **Task 2 RED:** failing type settings tests: `672baa171`
5. **Task 2 GREEN:** per-type question settings: `7f368242e`

## Test counts and gate exits

- `ChoiceEditor.svelte.test.ts`: 16 tests, 5 axe checks (initial render; after moves at both edges, twice; two choices with Remove disabled; five ordinal choices with a scale warning). The cases include ids and values unchanged after a move, and a numeric id posted as a JSON number.
- `TypeSettings.svelte.test.ts`: 13 tests, 7 axe call sites covering text, number, multipleText, multipleChoiceCategorical, preferenceOrder, boolean/image/date and the ranking note.
- `questionFormMessages.test.ts`: 4 tests.
- `src/lib/admin/questions/`: 22 files, 290 tests passed. `src/lib/i18n`: 3646 passed, after `yarn paraglide:compile`; the compiled output is gitignored and was stale for the new key.
- `yarn assert:admin-kit-markup` 0 (run with the new files staged, because the guard scans tracked files only). `yarn assert:comment-hygiene` 0. `yarn assert:i18n-catalog-namespaces` 0. `yarn workspace @openvaa/frontend check` 0 errors and 0 warnings. eslint 0. Prettier clean.
- Acceptance greps: ChoiceEditor `choices.order` / `name="choices.{"` 3, `newChoiceId` 2, raw `<button|<input type="text"|<dialog` 0, 307 lines. TypeSettings settings-key grep 15, `admin-question-editor-ranking-note` 1, 205 lines. `expectNoAxeViolations` 6 and 8 lines in the tests (call sites plus the import).

## E2E

None. No page mounts these components until 246-11, and no route, spec or fixture changed. `QuestionForm` (246-10) mounts them, and 246-11 is the first plan with a browser-observable change.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 2 - Missing functionality] `notNumber` catalogue message (owed by 246-05)**
- **Found during:** Task 2. TypeSettings renders setting errors, and `number` bounds produce `notNumber`.
- **Fix:** added `adminApp.questions.editor.errors.notNumber` after `wholeNumber` in all seven locales (en "Use a number.", fi "Käytä lukua.", sv "Använd ett tal.", da "Brug et tal.", et "Kasuta arvu.", fr "Utilisez un nombre.", lb "Benotzt eng Zuel."), then regenerated `translationKey.ts`. With every code now present in the catalogue, the template-literal key in the helper type-checks.
- **Commit:** `174d5cda0`

**2. [Rule 2 - Reuse] Shared `questionFormErrorMessage` helper (new file outside `files_modified`)**
- **Issue:** both components, and 246-10's error summary, need the same code-to-text mapping, including the language-name parameter.
- **Fix:** `questionFormMessages.ts` with a unit test, used by both components.
- **Commit:** `174d5cda0`

**3. [Rule 1 - Robustness] Cards are keyed by form-local key, not by choice id**
- **Issue:** the plan and UI-SPEC key the `{#each}` by id and build `h3` ids as `{uid}-choice-{id}`. Svelte throws on a duplicate key, and the server validation reports duplicate stored ids, so they must still render. Ids may also contain spaces or dots, which break `aria-describedby` id lists.
- **Fix:** the form-local key, which is unique and stable for the card's lifetime, keys the `{#each}` and every DOM id. `data-choice-id` still carries the real id. Input names already used the key, per the plan's design block.
- **Commit:** `2014a6ecb`

---

**Total deviations:** 3 auto-fixed. **Impact:** contract props unchanged. One new helper file, which 246-10 should reuse.

## Known Stubs

None. Neither component is mounted until 246-10/246-11 (by design), and the barrel line is 246-10's.

## Threat Flags

None. T-246-31: ids travel as JSON with their type in `choices.order`, and inputs are named by key. T-246-32: Most ranked `max` equals the live choice count, plus the ranking note. Both are applied as planned.

## Self-Check: PASSED

- All 8 created files exist. Commits `174d5cda0`, `e39452916`, `2014a6ecb`, `672baa171` and `7f368242e` are on `origin/feat/admin-content-editing`.
