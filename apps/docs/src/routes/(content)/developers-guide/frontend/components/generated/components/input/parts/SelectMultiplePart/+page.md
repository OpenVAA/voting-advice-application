# SelectMultiplePart

The options combobox and selected-chips region `Input` renders for its `select-multiple` kind. The combobox (`Select` with autocomplete) offers only the not-yet-selected options; each selected one gets a row with a Remove button and, while `ordered` with two or more selected, a Move up and a Move down button.

The combobox is named by the input's label, which `Input` shows above the field together with the required and locked badges, names the current selection and `describedBy` in its `aria-describedby`, is marked `aria-required` when `required` and is marked `aria-invalid` while `invalid`.

Internal to the `input` package — not exported from its barrel. See `./README.md`.

### Properties

See `SelectMultiplePart.type.ts`.

### Callbacks

- `onAddOption`: triggered when an option is selected in the combobox, with its id.
- `onRemoveOption`: triggered when a selected option's Remove button is pressed.
- `onMoveOption`: triggered when a selected option's Move up or Move down button is pressed.

### Accessibility

- The combobox behaves as `Select`'s: its list opens on focus, a click or an arrow key; the arrow keys move the highlighted option, which is the combobox's `aria-activedescendant`, and nothing is added until Enter, Tab or a click selects an option. Typing filters the options.
- After a selection the combobox is emptied for the next one, and its placeholder says whether to select the first, another or that all are selected, and is empty while no more can be selected. Focus stays on it after Enter.
- The combobox is described by the current selection, numbered when `ordered` ("Selected: 1. Finnish, 2. English", or "None selected"), so that a screen reader reads it whenever focus enters the combobox.
- While `limitText` is set, it is shown below the selected rows and describes the combobox. It is not a live region: the announcement below repeats it for each option refused.
- The selected rows are rendered by their position, so a move or a removal changes the rows' text rather than moving a row, and focus never falls to the page.
- Each selected option's buttons are named after the option, its position of the count and the input's label. Each move button is disabled at its end of the list.
- After a move, focus goes to the moved option's button of the same direction, or to its other button when that one is now disabled.
- After a removal, focus goes to the Remove button of the previous selected option, else to that of the next, else to the combobox.
- An assertive live region, rendered from the start, announces the result of each action: an added or a removed option with the selection that results ("English added. Selected: 1. Finnish, 2. English"), a moved option's new position of the count, or `limitText` for an option refused. It is written `ANNOUNCEMENT_DELAY_MS` after the action, once the screen reader has begun to read the control that then has focus, which would otherwise drop it.

### Bindable functions

- `focus`: Moves focus to the combobox, which opens its list.

## Source

- Component: [apps/frontend/src/lib/components/input/parts/SelectMultiplePart.svelte](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/components/input/parts/SelectMultiplePart.svelte)
- Types: [apps/frontend/src/lib/components/input/parts/SelectMultiplePart.type.ts](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/components/input/parts/SelectMultiplePart.type.ts)

## Directory README

From the README in [apps/frontend/src/lib/components/input/parts](https://github.com/OpenVAA/voting-advice-application/tree/main/apps/frontend/src/lib/components/input/parts):

## `Input` parts

The four components here are the extracted complex markup branches of `Input.svelte`, one per branch:
`MultilingualTextPart` (per-locale text fields and textareas), `SelectMultiplePart` (the options
combobox plus the selected-chips region), `ImagePart` (the file input with its preview) and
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
translations toggle reveals the translations. The three parts that render such a field —
`MultilingualTextPart`, `SelectMultiplePart` and `MultipleTextPart` — each keep their own element
references and export `focus()`; `Input` holds the rendered part through `bind:this` and calls that
method. Where focus goes after an action inside a part — a move or a removal — the part
decides itself, as only it knows its rows. A part finds those controls by a `data-` attribute of its own
(`data-option-action`, `data-row-part`), never by a test id. No element reference is passed to a part as a prop: a part that writes into a
`$state` object its parent owns is reported by a dev build of Svelte as `ownership_invalid_mutation`.
`Input.focusReturn.svelte.test.ts` holds both the focus return and the absence of that warning.

**A part describes its controls.** `Input` renders the info line and the inline error under every
kind, and hands each part their ids — after any `aria-describedby` its caller passed — as the
`describedBy` prop. A part sets it as the `aria-describedby` of each control it renders.
`Input.described.svelte.test.ts` holds that for every kind.

**A part announces what its own actions did.** A part whose controls add, move or remove a row
renders an assertive live region from the start and writes the result of each action into it, in full,
through `createLiveAnnouncer` (`../liveAnnouncer.svelte.ts`). The announcer writes it
`ANNOUNCEMENT_DELAY_MS` after the action, once the screen reader has begun to read the newly focused
control: VoiceOver drops an announcement written while focus is still moving. Rows are rendered by
position, so that a move or a removal moves no focused element out of the document.

**The reorderable parts share their reordering.** `SelectMultiplePart` and `MultipleTextPart` (with
`Input`'s `handleMoveOption`) swap an item with its neighbour through `swapAdjacent`, return focus after
a move through `focusMoveButton` and name an item's position through `itemPosition`, all in
`./reorder.ts`.
