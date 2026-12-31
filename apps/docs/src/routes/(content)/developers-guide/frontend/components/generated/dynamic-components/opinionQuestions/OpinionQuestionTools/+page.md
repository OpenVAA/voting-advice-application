# OpinionQuestionTools

The user's controls for an opinion question they are answering: its importance, reading more and deleting the answer, and closing an open question. For use in `OpinionQuestion` only.

### Properties

- `question`: The question the controls are for.
- `variant`: `'compact'` is a row of small buttons. `'open'` has the importance of an open question above its three buttons.
- `weight`: The question's weight.
- `weightOptions`: The weights the user can give the question.
- `hasWeight`: Whether the user can choose the weight.
- `canDelete`: Whether there is something to delete.

### Callbacks

- `onInfo`: Called when the user wants to read more. Without it there is no button for that. Default: `undefined`
- `onWeight`: Called with the weight the user picks.
- `onDelete`: Called when the user deletes their answer.
- `onDone`: Called when the user is done with editing, in the `'open'` variant.

### Accessibility

- The compact buttons name the question. The name of the importance button begins with the weight it shows.

### Usage

```tsx
<OpinionQuestionTools {question} variant="open" {weight} {weightOptions} hasWeight canDelete {onDelete} {onDone} />
```

## Source

- Component: [apps/frontend/src/lib/dynamic-components/opinionQuestions/OpinionQuestionTools.svelte](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/dynamic-components/opinionQuestions/OpinionQuestionTools.svelte)
- Types: [apps/frontend/src/lib/dynamic-components/opinionQuestions/OpinionQuestionTools.type.ts](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/dynamic-components/opinionQuestions/OpinionQuestionTools.type.ts)
