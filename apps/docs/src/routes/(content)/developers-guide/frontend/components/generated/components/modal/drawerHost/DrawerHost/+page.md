# DrawerHost

# The app's drawer

`Layout` mounts one at each side of the page in an app that offers drawers, below that app's context init. Hosted content is rendered here, so it resolves the contexts of the app it is mounted in; openers pass no contexts. What is open belongs to the host of its `side` alone.

Shows `drawerHost.levels` (see `drawerHostState.svelte.ts`) in ONE persistent `<dialog>`, which is a column beside the page while `drawerHost.hasRoom`, and otherwise a modal drawer over the page. A window that grows or shrinks between the two keeps the content mounted.

### Properties

- `side`: The side of the page the host is at. @default 'end'
- `isNewPage`: Whether the page beside the column has just been replaced by another. A column then closes at once and leaves the focus to the navigation. @default false

### As a drawer

- **open**: `showModal()`, then the panel slides up and the backdrop fades in (CSS transitions, one frame after `showModal`).
- **payload change while open** (entity A → entity B, or entity → question info): content swaps; the dialog is not reopened, so nothing behind it repaints and no backdrop flash.
- **a payload over another** (the info of a question in an entity's opinions): another panel slides over the first, which stays mounted, scrolled and `inert`. Dismissal closes the upper one alone and focus returns to where it was in the lower one.
- **a payload with a `shape`** (the voter's answers in the results): the panel can be dragged down, and be only as tall as its content with the page behind it unshaded.
- **close**: panel slides down and backdrop fades out, THEN `dialog.close()`, so the out-animation plays in full (under reduced motion, or when closed with `instant`, the dialog closes at once).

User dismissal (close button, backdrop click, Escape) calls the payload's `onDismiss` — routed openers navigate back, and their unmount closes the host.

### As a column

- **open** and **close**: the column slides in from its own edge of the screen and out over it. `Layout` moves the page.
- **another payload, or another entity in the open one**: the content swaps, and focus goes to the column.
- **a payload over another**: it covers the lower one, which stays mounted and `inert`, and its close button says Back.
- **a payload's `shape`** has no effect.
- **the header** has the close button, and the title once the content's own heading is out of view. A payload with `hasHeader` has only the button, over its own header.

The page beside it stays in use, so the dialog is not modal: it takes focus itself when it opens, Tab goes on to the page, and closing returns focus to what opened it. Escape closes it from anywhere, unless a modal is open.

### Accessibility

As a drawer, holds `ModalContainer`'s contract rather than the `<dialog>` defaults: Escape is intercepted by a document-level key handler (the native `cancel` → `close` path would skip the host's own cleanup and the out-animation), focus enters the dialog after the open animation via `focusFirstDescendant`, the backdrop dismissal is a labelled `<button>` rather than a bare click target on the dialog, and the dialog carries `aria-modal` plus an `aria-label` fed from the payload's title getter.

### Teardown safety

`DrawerPanel` wraps the hosted payload in `<svelte:boundary>` — the only valid attributes are `onerror`, `failed` and `pending`. The host keeps rendering the payload through the out-animation after its opener stops supplying a value, and a throw raised in that flush would abort the close and leave the dialog open with no way out. The openers' last-defined-value convention (see `openEntityDrawer.svelte.ts` in `#lib/dynamic-components/entityDetails`) prevents the throw; the boundary prevents the hang. A `try/catch` cannot do this job — it cannot intercept an error raised inside Svelte's render flush.

## Source

- Component: [apps/frontend/src/lib/components/modal/drawerHost/DrawerHost.svelte](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/components/modal/drawerHost/DrawerHost.svelte)
