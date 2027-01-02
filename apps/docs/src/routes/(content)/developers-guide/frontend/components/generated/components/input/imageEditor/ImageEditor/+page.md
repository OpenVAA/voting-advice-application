# ImageEditor

The dialog in which the image of an `image` input is cropped, turned and, for a logo, freed of its background colour. Nothing is changed before "Use the image" is pressed.

Internal to the `input` package — not exported from its barrel.

### Properties

See `ImageEditor.type.ts`.

### Bindable functions

- `open`: loads the image and opens the dialog with the edits so far.

### Accessibility

- The part kept is moved and sized with the pointer, and each corner is a button that the arrow keys move, by a tenth with Shift.
- A polite live region tells the size of the part kept after a corner is moved with the keys, and that the image was turned.
- The colour to take away is found along the edges, and is shown in a colour field, where another is typed or picked with the platform's colour picker. Pressing a colour in the image chooses it too, with a pointer only: the layer that takes the press is not in the tab order and ignores a key press.
- "Choose another colour" is a toggle button whose text stays the same; what to do while it is pressed is told in a sentence below it.

## Source

- Component: [apps/frontend/src/lib/components/input/imageEditor/ImageEditor.svelte](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/components/input/imageEditor/ImageEditor.svelte)
- Types: [apps/frontend/src/lib/components/input/imageEditor/ImageEditor.type.ts](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/components/input/imageEditor/ImageEditor.type.ts)
