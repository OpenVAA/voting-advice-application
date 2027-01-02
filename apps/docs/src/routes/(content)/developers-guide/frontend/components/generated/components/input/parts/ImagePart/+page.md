# ImagePart

The image file input `Input` renders for its `image` kind: a hidden file input, the current image, a button that opens the file dialog, the image's tools and after them any control the caller gives. Pressing the image shows it large in a modal.

The button is the control a user operates, so it is named by the label followed by its own text, and names `describedBy` in its `aria-describedby`, as the file input does. With no image it shows its text; with one it is an icon button. The preview has an empty `alt`, because the label already names its button. The file input is marked `aria-invalid` while `invalid`. A polite live region tells that the image was turned once the turn button's edit is drawn.

Internal to the `input` package — not exported from its barrel. See `./README.md`.

A tool draws the image anew from the file it came from, or from the stored image, so editing again does not make it worse. The drawn image is put into the file input, so that a form posts it as it would a chosen file.

### Properties

See `ImagePart.type.ts`.

### Callbacks

- `onChange`: triggered when a file is chosen, with the originating change event.
- `onEdited`: triggered when a tool drew the image anew, or its edits were undone.
- `onEditFailed`: triggered when the image could not be read or drawn.

## Source

- Component: [apps/frontend/src/lib/components/input/parts/ImagePart.svelte](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/components/input/parts/ImagePart.svelte)
- Types: [apps/frontend/src/lib/components/input/parts/ImagePart.type.ts](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/components/input/parts/ImagePart.type.ts)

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
