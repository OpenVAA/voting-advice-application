# AnswerEditor

# Answer editor

The voter's answers to all opinion questions of an election and an entity type, open for editing below the best matches, which follow each change. It is the content of the drawer that `resultsAnswerEditor` opens over the results. On a wide screen the results are beside it, and the best matches are left out.

The questions can be searched by their text and narrowed to those without an answer, and all answers cleared, after a question. While a search is on, they stand under no headings, so that none it finds is hidden in a folded category.

On a phone the grip drags the drawer down to one question at a time, so that the results show behind it, and from there down to close it. Pressing the grip switches between one question and all.

### Dynamic component

Accesses `VoterContext`.

### Properties

- `electionId`: The election whose questions and best matches to show.
- `entityType`: The entity type whose questions and best matches to show.
- `shape`: The shape of the drawer the editor is in.
- `onShape`: Called with the shape the user asks for.
- `onClose`: Called when the user drags the smallest shape down.

### Settings

- `answerEditing.showResultsPreview`: Whether the best matches are shown where the results are not beside the editor.
- `matching.minimumAnswers`: The number of answers from which they are.

### Tracking events

- `results_ranked_entity`: Dispatched when one of the best matches is opened.

### Accessibility

- The grip is a button, so nothing depends on dragging.
- The position among the questions is announced, and so is the message of an empty list or the number of questions a search finds. The changes in the ranking are not.
- When `Previous` or `Next` becomes disabled by its own press, the focus moves to the other.

### Usage

```svelte
const editor = resultsAnswerEditor(); if (editor.isAvailable) editor.open();
```

## Source

- Component: [apps/frontend/src/lib/dynamic-components/answerEditor/AnswerEditor.svelte](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/dynamic-components/answerEditor/AnswerEditor.svelte)
- Types: [apps/frontend/src/lib/dynamic-components/answerEditor/AnswerEditor.type.ts](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/dynamic-components/answerEditor/AnswerEditor.type.ts)
