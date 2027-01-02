# SelectMultiplePart

The options combobox and the selected rows `Input` renders for its `select-multiple` kind. The combobox (`Select` with autocomplete) offers only the not-yet-selected options; each selected one gets a row as in the ranking, with a Remove button and, while the selection is ordered, its number and, with two or more selected, a handle to drag it by and a Move up and a Move down button. The combobox stands below the rows, as their last one, while something can be added.

The combobox is named by the input's label, which `Input` shows above the field together with the required and locked badges, names the current selection and `describedBy` in its `aria-describedby`, is marked `aria-required` when `required` and is marked `aria-invalid` while `invalid`.

Internal to the `input` package — not exported from its barrel. See `./README.md`.

### Properties

See `SelectMultiplePart.type.ts`.

### Accessibility

- The combobox behaves as `Select`'s: its list opens on focus, a click or an arrow key; the arrow keys move the highlighted option, which is the combobox's `aria-activedescendant`, and nothing is added until Enter, Tab or a click selects an option. Typing filters the options.
- After a selection the combobox is emptied for the next one, and its placeholder says whether to select the first or another. Focus stays on it after Enter, and goes to the added option's Remove button when nothing more can be added.
- The combobox is described by the current selection, numbered when `ordered` ("Selected: 1. Finnish, 2. English", or "None selected"), so that a screen reader reads it whenever focus enters the combobox.
- Once every option is selected or `limitText` is set, a sentence saying so takes the combobox's place, and is announced after the option that brought it.
- The part is a group named by the input's label, which carries `describedBy` while there is no combobox. The selected rows are a list named by the label, an ordered one when `ordered`.
- The selected rows are rendered by their position, so a move or a removal changes the rows' text rather than moving a row, and focus never falls to the page.
- Each selected option's buttons are named after the option, its position of the count and the input's label. Each move button is disabled at its end of the list.
- After a move, focus goes to the moved option's button of the same direction, or to its other button when that one is now disabled; after a drop, to its Move up in the same way.
- After a removal, focus goes to the Remove button of the previous selected option, else to that of the next, else to the combobox.
- An assertive live region, rendered from the start, announces the result of each action: an added or a removed option with the selection that results ("English added. Selected: 1. Finnish, 2. English"), a moved option's new position of the count. It is written `ANNOUNCEMENT_DELAY_MS` after the action, once the screen reader has begun to read the control that then has focus, which would otherwise drop it.

### Bindable functions

- `focus`: Moves focus to the combobox, which opens its list, or to the last selected option's Remove button when nothing more can be added.

## Source

- Component: [apps/frontend/src/lib/components/input/parts/SelectMultiplePart.svelte](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/components/input/parts/SelectMultiplePart.svelte)
- Types: [apps/frontend/src/lib/components/input/parts/SelectMultiplePart.type.ts](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/components/input/parts/SelectMultiplePart.type.ts)

## Directory README

From the README in [apps/frontend/src/lib/components/input/parts](https://github.com/OpenVAA/voting-advice-application/tree/main/apps/frontend/src/lib/components/input/parts):

## `Input` parts

The four components here are the extracted complex markup branches of `Input.svelte`, one per branch:
`MultilingualTextPart` (per-locale text fields and textareas), `SelectMultiplePart` (the options
combobox plus the selected rows), `ImagePart` (the file input with its preview and the picture's tools)
and `MultipleTextPart` (the row list). `../imageEditor/` holds the editor dialog and the drawing functions
`ImagePart` uses, internal like the parts, with only the `ImageTools` type exported from the barrel.
`Input` keeps the single-language textarea, the switch, the `select` combobox and the single-line
fields inline: extracting them would add indirection without removing size.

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
decides itself, as only it knows its rows. A part finds those controls by a `data-` attribute
(`data-move`, `data-remove`, `data-row-field`), never by a test id. No element reference is passed to a part as a prop: a part that writes into a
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

**The list parts are rows of the ranking.** `SelectMultiplePart` and `MultipleTextPart` render their
rows with `RowButtons`, `RowHandle` and `RankNumber` of `#lib/components/ranking`, and find and focus
the rows' buttons with its `rowButton` and `focusMoveButton`. A `MultiSelection` holds and reorders the
options of `select-multiple`; the texts, which have no ids, are reordered with `moveItem`
(`#lib/utils/moveItem.ts`). Both name an item's position through `itemPosition` (`./reorder.ts`).
