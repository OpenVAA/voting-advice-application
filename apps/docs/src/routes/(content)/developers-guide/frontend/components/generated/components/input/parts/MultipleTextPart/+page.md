# MultipleTextPart

The row list `Input` renders for its multi-text kinds: one text input per value, with add / remove / reorder controls. Absorbed from the former standalone `MultipleTextInput` component, which had no multilingual mode; each row now behaves much the same as a normal multilingual text item.

Internal to the `input` package — not exported from its barrel. See `./README.md`.

### Behaviour
- Empty rows are dropped on save (`onChange`); duplicates are preserved; array
  order equals on-screen row order.
- When `multilingual`, a row carries one text per locale and is dropped only when
  EVERY locale is empty, so a row written in a language the user is not currently viewing is never silently discarded. Emptiness is the same trim rule, applied per locale. Only the locales actually written are emitted.
- `minItems > 1` renders that many rows initially and disables per-row removal
  below the floor (`max(minItems ?? 1, 1)`). Reorder is allowed even at the floor.
- `maxItems` reached → the Add button is disabled.
- Values are opaque strings: no numeric coercion, no dedup, no sorting, no case
  folding, no Unicode normalization.

- When `multilingual`, each field and its language label carry `lang` set to their locale. Every field names `describedBy` in its `aria-describedby`, and is marked `aria-invalid` while `invalid`. The first row's field of the displayed locale also names `translationInfoId` when it is given.

### Accessibility
- Each field is named by the input's label and its row's position of the count ("item 2 of 3"), and in multilingual mode by its language too. Each row's Move up, Move down and Remove button is named by its action and the row's position.
- Rows are rendered by their position, so a move changes the rows' text rather than moving a row. After a move, focus goes to the moved row's button of the same direction, or to its other button when that one is now disabled.
- After a removal, focus goes to the previous row's first field, or to the new first row's when the first row was removed.
- A polite live region, rendered from the start, announces a moved row's new position and a removed row. It is written shortly after focus has moved, so that the newly focused control is read first and the announcement is not dropped.

### Properties
See `MultipleTextPart.type.ts`.

### Callbacks
- `onChange`: triggered on every edit / add / remove / reorder with the filtered,
  order-preserving value array.

### Bindable functions
- `focus`: Moves focus to the first row's first field.

## Source

- Component: [apps/frontend/src/lib/components/input/parts/MultipleTextPart.svelte](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/components/input/parts/MultipleTextPart.svelte)
- Types: [apps/frontend/src/lib/components/input/parts/MultipleTextPart.type.ts](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/components/input/parts/MultipleTextPart.type.ts)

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

