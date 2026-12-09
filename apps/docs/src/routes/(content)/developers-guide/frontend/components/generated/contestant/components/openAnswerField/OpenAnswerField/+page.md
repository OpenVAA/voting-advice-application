# OpenAnswerField

The field of a question's open answer that starts compact. While the answer holds no text it is a single row whose placeholder is the field's label, with no translations shown. The first character typed into it turns it, in place, into the full field of the question's own page, `Input` of the `textarea-multilingual` kind (or `textarea` where the field is not multilingual), which reports the text once typing pauses and when it is left. Focus and the caret move into the full field with the typed text, and the field's height grows smoothly unless the user asks for reduced motion. An answer that holds text shows the full field from the start.

### Properties

- `id`: The id of the full field, as `Input` takes it. The compact field carries `{id}-compact`.
- `label`: The label of the field, which the compact field shows as its placeholder.
- `value`: The open answer, a `LocalizedString` or, where the field is not multilingual, a string.
- `multilingual`: Whether the full field holds a text for each locale. @default `true`
- `disabled`: Whether the field is disabled. @default `false`
- `onShadedBg`: Set to `true` if using the component on a dark (`base-300`) background. @default `false`
- `onChange`: Called with the whole open answer: once with the first text typed into the compact field, then as the full field reports it.
- `testId`: The test id of the full field; the compact field's is this followed by `-compact`. @default `'open-answer-field'`
- Any valid attributes of a `<div>` element

### Accessibility

- The compact field is named by the label, as the full field is.
- The full field takes focus with the caret where it was in the compact one, so typing goes on without a break.

### Usage

```tsx
<OpenAnswerField
  id="open-answer-{question.id}"
  label={t('contestantApp.questions.openAnswerPrompt')}
  value={answer?.info}
  onChange={(info) => saveInfo(question.id, info)}
/>
```

## Source

- Component: [apps/frontend/src/lib/contestant/components/openAnswerField/OpenAnswerField.svelte](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/contestant/components/openAnswerField/OpenAnswerField.svelte)
- Types: [apps/frontend/src/lib/contestant/components/openAnswerField/OpenAnswerField.type.ts](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/contestant/components/openAnswerField/OpenAnswerField.type.ts)
