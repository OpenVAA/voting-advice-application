# SelectMultiplePart

The options dropdown and selected-chips region `Input` renders for its `select-multiple` kind. The dropdown offers only the not-yet-selected options; each selected one gets a row with a delete button and, while `ordered` with two or more chosen, a Move up and a Move down button.

The dropdown names `describedBy` and its keyboard hint in its `aria-describedby`, is marked `aria-required` when `required` and is marked `aria-invalid` while `invalid`.

Internal to the `input` package — not exported from its barrel. See `./README.md`.

### Properties
See `SelectMultiplePart.type.ts`.

### Callbacks
- `onChange`: triggered when an option chosen in the dropdown is to be added, with the dropdown as `currentTarget`.
- `onDeleteOption`: triggered when a selected option's delete button is pressed.
- `onMoveOption`: triggered when a chosen option's Move up or Move down button is pressed.

### Accessibility
- An option chosen with the pointer, or in the platform's menu, is added at once. A browser that changes a closed dropdown's option with the arrow keys or by typing, as some browsers do, only shows the option, so that a screen reader reads each one: Enter in the dropdown, or the Add button shown beside it, adds the option shown. The dropdown's description says so.
- The chosen rows are rendered by their position, so a move or a deletion changes the rows' text rather than moving a row, and focus never falls to the page.
- Each chosen option's buttons are named after the option, its position of the count and the input's label. Each move button is disabled at its end of the list.
- After a move, focus goes to the moved option's button of the same direction, or to its other button when that one is now disabled.
- After a deletion, focus goes to the delete button of the previous chosen option, else to that of the next, else to the dropdown.
- A polite live region, rendered from the start, announces an added and a removed option and a moved option's new position of the count. It is written shortly after focus has moved, so that the newly focused control is read first and the announcement is not dropped.

### Bindable functions
- `focus`: Moves focus to the dropdown.

## Source

- Component: [apps/frontend/src/lib/components/input/parts/SelectMultiplePart.svelte](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/components/input/parts/SelectMultiplePart.svelte)
- Types: [apps/frontend/src/lib/components/input/parts/SelectMultiplePart.type.ts](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/components/input/parts/SelectMultiplePart.type.ts)

## Directory README

From the README in [apps/frontend/src/lib/components/input/parts](https://github.com/OpenVAA/voting-advice-application/tree/main/apps/frontend/src/lib/components/input/parts):

## `Input` parts

The four components here are the extracted complex markup branches of `Input.svelte`, one per branch:
`MultilingualTextPart` (per-locale text fields and textareas), `SelectMultiplePart` (the options
dropdown plus the selected-chips region), `ImagePart` (the file input with its preview) and
`MultipleTextPart` (the row list, absorbed from the former standalone `MultipleTextInput` component).
`Input`'s two single-element branches — the single-language textarea and the row of simple inputs —
stay inline: extracting them would add indirection without removing size.

**These parts are implementation detail and are deliberately NOT re-exported from the package barrel**
(`../index.ts`). The asymmetry with the sibling `questions/` package, whose barrel exports every
component, is intentional: those components are all public API, these are not. A consumer wanting a
multi-text row list asks for `<Input type="multiple-text">`, never for `MultipleTextPart`. Adding
these to the barrel would recreate the split that criterion 2 exists to close.

Each part has a co-located `<Part>.type.ts` prop contract in the house style — a documentation block
on every member, with a default marker on every optional one. The parts are imported by relative path
from `Input.svelte`, matching `questions/OpinionQuestionInput.svelte`'s treatment of its own extracted
siblings.

**A part owns its element references.** `Input` returns focus to its first field after the
translations toggle is pressed and after a selected option is deleted. The three parts that render
such a field — `MultilingualTextPart`, `SelectMultiplePart` and `MultipleTextPart` — each keep their
own `bind:this` references and export `focus()`; `Input` holds the rendered part through `bind:this`
and calls that method. No element reference is passed to a part as a prop: a part that writes into a
`$state` object its parent owns is reported by a dev build of Svelte as `ownership_invalid_mutation`.
`Input.focusReturn.svelte.test.ts` holds both the focus return and the absence of that warning.

**A part describes its controls.** `Input` renders the info line and the inline error under every
kind, and hands each part their ids — after any `aria-describedby` its caller passed — as the
`describedBy` prop. A part sets it as the `aria-describedby` of each control it renders.
`Input.described.svelte.test.ts` holds that for every kind.

