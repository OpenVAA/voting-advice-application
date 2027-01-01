# OpinionQuestionComments

What several entities have written of their answers to a question, behind a button. Each comment stands beside its writer's marker.

### Properties

- `comments`: The comments, each with whose it is.
- `question`: The question the comments are on.
- `open`: Bindable. Whether the comments are shown. Default: `false`
- Any valid attributes of a `<div>` element

### Accessibility

- The button names the question, says whether the comments are shown and controls their list. Each comment begins with its writer's name, which only assistive technology hears.
- The list unfolds at once with reduced motion.

### Usage

```tsx
<OpinionQuestionComments {question} comments={[{ answerer: { entity }, text }]} />
```

## Source

- Component: [apps/frontend/src/lib/dynamic-components/opinionQuestions/OpinionQuestionComments.svelte](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/dynamic-components/opinionQuestions/OpinionQuestionComments.svelte)
- Types: [apps/frontend/src/lib/dynamic-components/opinionQuestions/OpinionQuestionComments.type.ts](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/dynamic-components/opinionQuestions/OpinionQuestionComments.type.ts)
