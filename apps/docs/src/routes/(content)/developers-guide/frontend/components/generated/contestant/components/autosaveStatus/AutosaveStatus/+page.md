# AutosaveStatus

The status line of a field whose text is saved as it is typed: whether the text is being saved, is saved, could not be saved yet, was not saved because the data changed elsewhere meanwhile, or was not saved because the answer is outside a limit of its question. When it could not be saved yet or the data changed elsewhere, a button that saves the text again follows the line; an answer outside a limit has to be corrected first, and the line names its question.

The line is always rendered, empty while nothing has been staged, so that what is put into it is announced. A saved text is marked with a check icon.

"Saving…" stays for at least `MIN_SAVING_MS` (500 ms), so that a quick save, and each of several in a row, is seen: a state that arrives sooner is shown once that time is up, and a save that starts while the line still says "Saving…" starts the time again.

### Properties

- `status`: Where the autosave of the field stands: `'idle'`, `'saving'`, `'saved'`, `'failed'`, `'changed'` or `'answerOutsideLimit'`.
- `questionName`: The name of the question the field answers, which the line gives while `status` is `'answerOutsideLimit'`.
- `onSaveAgain`: Store the field's text again. The button that calls it is shown while `status` is `'failed'` or `'changed'`.
- `floating`: Whether the line takes no room while it says that the text is being saved or is saved: it is aligned to the end and hangs below the place it is rendered in, over the space that follows, so that nothing around it moves when it appears, changes or disappears. A sentence that the text was not saved takes its room. Use it only where the space below holds no content. Default: `false`
- Any valid attributes of a `<p>` element.

### Accessibility

- The line has `role="status"`, a polite live region. The save-again button is outside it, so that the region's text is all that is announced. The check icon is hidden from assistive technology.

### Usage

```tsx
<AutosaveStatus
  status={autosave.status(question.id)}
  questionName={question.name}
  onSaveAgain={() => autosave.saveAgain(question.id)} />
<AutosaveStatus status={autosave.status(question.id)} questionName={question.name} floating />
```

## Source

- Component: [apps/frontend/src/lib/contestant/components/autosaveStatus/AutosaveStatus.svelte](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/contestant/components/autosaveStatus/AutosaveStatus.svelte)
- Types: [apps/frontend/src/lib/contestant/components/autosaveStatus/AutosaveStatus.type.ts](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/contestant/components/autosaveStatus/AutosaveStatus.type.ts)
