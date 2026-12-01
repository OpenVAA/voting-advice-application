# AutosaveStatus

The status line of a field whose text is saved as it is typed: whether the text is being saved, is saved, or could not be saved yet.

The line is always rendered, empty while nothing has been staged, so that what is put into it is announced.

### Properties

- `status`: Where the autosave of the field stands: `'idle'`, `'saving'`, `'saved'` or `'failed'`.
- Any valid attributes of a `<p>` element.

### Accessibility

- The line has `role="status"`, a polite live region.

### Usage

```tsx
<AutosaveStatus status={autosave.status(question.id)} />
```

## Source

- Component: [apps/frontend/src/lib/contestant/components/autosaveStatus/AutosaveStatus.svelte](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/contestant/components/autosaveStatus/AutosaveStatus.svelte)
- Types: [apps/frontend/src/lib/contestant/components/autosaveStatus/AutosaveStatus.type.ts](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/contestant/components/autosaveStatus/AutosaveStatus.type.ts)
