# MultilingualTextPart

The per-locale field stack `Input` renders for its multilingual text kinds. One field per offered locale, in the order displayed locale, required locale, the rest: the displayed locale and the `requiredLocale` are always shown, the others appear when translations are revealed. A language label is visible whenever more than one field is, also on the field that has focus.

Each field and its language label carry `lang` set to their locale. Every field names `describedBy` in its `aria-describedby`, the displayed locale's field also `translationInfoId` when it is given, and every field is marked `aria-invalid` while `invalid`; the `requiredLocale`'s field is marked `aria-required`.

Internal to the `input` package — not exported from its barrel. See `./README.md`.

### Properties

See `MultilingualTextPart.type.ts`.

### Callbacks

- `onChange`: triggered when a locale's field changes, with the originating event and that locale.
- `onInput`: triggered on every edit of a locale's field, with the originating event and that locale.

### Bindable functions

- `focus`: Moves focus to the first field, which is the displayed locale's.

## Source

- Component: [apps/frontend/src/lib/components/input/parts/MultilingualTextPart.svelte](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/components/input/parts/MultilingualTextPart.svelte)
- Types: [apps/frontend/src/lib/components/input/parts/MultilingualTextPart.type.ts](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/components/input/parts/MultilingualTextPart.type.ts)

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
