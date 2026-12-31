# AddBookmarks

A dialog from which the voter bookmarks more entities of one type and election: a list with a search, without those already bookmarked. A press on an entity bookmarks it, and the dialog stays open for the next one.

### Dynamic component

This is a dynamic component, because it accesses the `VoterContext` and renders the dynamic `EntityList`.

### Properties

- `entities`: All entities of the type and election in the order to list them, each wrapped in its nomination or match.
- `entityType`: Their type.
- `numCompared`: How many entities are compared, while a comparison is in view.
- `onAdd`: Callback for when the user has bookmarked an entity, with the id of its nomination.
- `onClose`: Callback for when the dialog has closed.

### Bindable functions

- `open`: Opens the dialog.

### Accessibility

- The focus starts on the sentence below the title and not in the search field, which would open a phone's keyboard over the list. It then tells who was added.
- An added entity leaves the list, and the focus moves to the next one. A status tells who was added once that one is being read. When no one is left, the focus moves to the sentence instead.

### Usage

```tsx
<Button onclick={() => addBookmarks?.open()} text="Add more" />
<AddBookmarks bind:this={addBookmarks} entities={matches} entityType="candidate" />
```

## Source

- Component: [apps/frontend/src/lib/dynamic-components/addBookmarks/AddBookmarks.svelte](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/dynamic-components/addBookmarks/AddBookmarks.svelte)
- Types: [apps/frontend/src/lib/dynamic-components/addBookmarks/AddBookmarks.type.ts](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/dynamic-components/addBookmarks/AddBookmarks.type.ts)
