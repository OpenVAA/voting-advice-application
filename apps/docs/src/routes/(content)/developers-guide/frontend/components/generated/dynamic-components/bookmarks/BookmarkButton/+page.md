# BookmarkButton

# Bookmark button

A toggle that adds an entity, as nominated in one election and constituency, to the voter's bookmarks or removes it. It is named after the entity and tells its state by `aria-pressed`.

### Dynamic component

Accesses `VoterContext`.

### Properties

- `nomination`: The nomination to bookmark.
- Any valid properties of a `<Button>` component.

### Tracking events

- `entity_bookmark`: Dispatched by the bookmarks when the voter adds or removes one.

### Usage

```tsx
<BookmarkButton {nomination} />
```

## Source

- Component: [apps/frontend/src/lib/dynamic-components/bookmarks/BookmarkButton.svelte](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/dynamic-components/bookmarks/BookmarkButton.svelte)
- Types: [apps/frontend/src/lib/dynamic-components/bookmarks/BookmarkButton.type.ts](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/dynamic-components/bookmarks/BookmarkButton.type.ts)
