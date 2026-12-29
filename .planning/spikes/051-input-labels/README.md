---
spike: 051
name: input-labels
type: comparison
validates: "Given every screen that uses the shared Input, when the label stands above the field, is hidden where asked, and a language label is inside a short multilingual field, then the operator can pick the details"
verdict: PENDING
related: [050]
tags: [components, input, contestant, admin, i18n, accessibility]
---

# Spike 051: labels of Input

A test bed of the real Candidate App and Admin App components with invented data. Each screen is drawn with today's `Input` and with the changed one, side by side. "Copy my choices" gives the picks as text; the verdict waits for them. Starting values are suggestions, not decisions.

- `./run.sh` starts it on port 5199; `./build.sh` writes `dist/index.html`, one file; `node checks.cjs [folder]` drives it at 1280 and 360 px: script errors, sideways overflow, axe on the new fields, screenshots.
- `node interact.cjs [folder]` uses it: dragging, the buttons while a text is edited, Tab, an emptied ranking, focus outlines.
- `src/next/` is a copy of `lib/components/input` with the change and the options in it, and `src/next/ranking/` of `RankingInput`; `diff -r` against the original is the change. `src/switch/` stands in for `#lib/components/input`, so the app's own components use either.

## Second round, asked by the operator

- Every single field draws its own edge, so the focus outline follows it. Buttons stand inside the field at its end, with nothing after them. The marks (required, locked) follow the label, because they can concern several fields at once, and the label of an empty required field takes the warning colour. Where the label is hidden the marks are inside the field.
- Pictures and the yes or no switch have no box: icon buttons after the picture (add, or change and remove), Yes or No after the switch.
- An empty picture has a dotted outline without a fill, and its button says "Add an image". The picture opens larger when pressed, also in a locked field.
- While the translations are shown, the sentence about them is hidden and the button says "Hide translations". The field's own info stays.
- The numbers of every ordered list stand beside the fields, as in the ranking; one empty field has its 1 too. The combobox of an ordered `select-multiple` has the number the next choice takes.
- The combobox is there only while something can be added. With everything chosen, "All selected" takes its place, in the style of the ranking's guidance; at `maxItems` the sentence about the limit does. Focus then goes to the added row.
- The registration code hides its label too; its format stays below it.
- The password and its confirmation are joined (`joined` on `Input`). While the first has an error, its message stands between them and they are two fields.
- On a white page a field is filled with `base-200` (`base-300` today).
- "Add item" has a plus before its text; the icon `add` is already in the app's icon set on this branch.
- Joined fields share one line and only the outer corners are round: languages, chosen options with their combobox, the languages of one text item.
- The ranking has no Start over, and its buttons are flush with the row's end. Rows of `select-multiple` and `multiple-text` take its number, handle, dragging and buttons.
- A text item's buttons are hidden while its text is edited, and all of them while the translations are shown. While editing they are only visually hidden: with `display: none`, Tab could never reach them from their own field.

## For the build

- Without Start over, a ranking that needs every choice cannot be emptied unless its rows get the remove button. The bed gives it to them (option "Ranking where every choice is needed"). The other way is a delete button on the page, which the candidate's question page lacks and the voter's shows only for a finished ranking.
- Start over is also used by `RankingInput`'s focus fallback, `contestant-journey.spec.ts`, `contestant-ranking.voiceover.spec.ts`, `testIds.ts` and the message `components.ranking.startOver` in every language.
- `RankingCompare`, `RankingDisplay` and `rankingClasses` stay as they are; another branch uses them.
- The larger picture is a `ModalContainer`. Its own backdrop button has no `type`, so it would submit a form around the field; fix that there. The picture's button needs a new message in every language ("open larger").
- `select-multiple` needs a move to a position (`MultiSelection.move`) for dragging. `multiple-text` rows have no ids, so the bed drags them by position.

- `hideLabel` is the caller's prop. The bed decides it from the field's type and place instead, so that the options can move it. Callers to pass it: `EmailField` on sign-in, registration and forgot password, `PasswordSignIn`, `PasswordSetter`, `RegistrationCodeField`, `admin/login`. Not the locked address of settings or the support form.
- A hidden label is still a `<label>` for screen readers. As a placeholder it takes the secondary text colour, because the default placeholder is too light to be the only visible label.
- The `base-200` fill on white also goes to the list `Select` opens and to `OpenAnswerField`, which sets the fill itself. A test of `PasswordSetter` expects `base-300`.
- `EntityProfileFields` always asks for the white fill of a shaded page. The Admin App uses it on white, so it needs `onShadedBg` as a prop there. The Admin App's own text fields are white on white and are not this component.
- `InputGroup` joins rows into one block. With labels above there is nothing to join, so it only spaces them. `EntityProfileFields` is its one user.
- Every single-line kind can be named by `for`, so `aria-labelledby` is left to the kinds with several controls.
- Tests that hold today's layout: `Input.labelWrap.svelte.test.ts` (in-row labels per kind) and `Input.textAlign.svelte.test.ts`.
- Spike 050 reuses `MultilingualTextPart` for the Admin App: the language label moves inside there too.

## Found on the way

- Today the off state of the yes or no switch shows its knob but hardly its track: both themes set `--border` to 0. The new one has the edge of the other fields.
- In the Admin App the shared `Input` is filled with `base-300`, while the app's own `FormField` beside it is not. The label change makes the difference easier to see.
