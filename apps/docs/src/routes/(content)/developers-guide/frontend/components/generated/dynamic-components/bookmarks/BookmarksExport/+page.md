# BookmarksExport

# Bookmarks export

Buttons with which the voter takes the list of their bookmarks along as text: the clipboard and an email link. Where they do not fit side by side, as on a phone, they are behind one button that opens a menu. Nothing is sent by the application.

When the entities do not all fit in the email's link, it ends with how many are left out, and a sentence by the buttons says so.

### Dynamic component

Accesses `VoterContext`.

### Properties

- `groups`: The bookmarked entities to write out.
- Any valid attributes of a `<section>` element.

### Tracking events

- `bookmarks_export`: Dispatched when the list has been copied or the email link pressed.

### Usage

```tsx
<BookmarksExport {groups} />
```

## Source

- Component: [apps/frontend/src/lib/dynamic-components/bookmarks/BookmarksExport.svelte](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/dynamic-components/bookmarks/BookmarksExport.svelte)
- Types: [apps/frontend/src/lib/dynamic-components/bookmarks/BookmarksExport.type.ts](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/dynamic-components/bookmarks/BookmarksExport.type.ts)
