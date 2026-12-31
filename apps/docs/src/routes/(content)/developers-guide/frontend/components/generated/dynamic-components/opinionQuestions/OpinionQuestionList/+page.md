# OpinionQuestionList

Opinion questions one after the other, with the user's answers, those of entities or both, and the user's controls for them.

The pinned questions stand first, before the first category. When at least half of the questions use the same side-by-side scale, the names of its choices stand once, below the first question in view that uses it, and stick to the top while the list is scrolled.

### Dynamic component

This is a dynamic component, because its questions read the settings and send tracking events via `AppContext`. The user's own answers, weights and pins are given as properties, so it can be used in any app.

### Properties

- `questions`: The opinion questions, in the order to show them.
- `entities`: The entities whose answers to show with the user's. Default: `[]`
- `answers`: The user's own answers. Default: `undefined`
- `questionWeights`: The user's question weights. Default: `undefined`
- `pinnedQuestions`: The user's pinned questions. Default: `undefined`
- `variant`: `'default'` opens one question at a time for editing, `'compact'` has all of them open. Default: `'default'`
- `editable`: Whether the user can edit their answers and weights here. Default: `false`
- `categories`: How the questions show their categories. `'none'` leaves them out. With `'headings'` the questions stand under the names of their categories, which fold them, and the pinned ones, which stand before them, have the tags of theirs. With `'tags'` each question has the tag of its category, for an order that goes across them. Default: `'none'`
- Any valid attributes of a `<div>` element
- The CSS variable `--table-top`: How far from the top of the scrolled view the shared names stick. Default: `0px`
- The CSS variable `--table-pad`: The room at the sides of the content, inside lines and backgrounds as wide as the list. Default: `0.75rem`

### Accessibility

- Pinning or unpinning a question moves it, and the focus stays on its pin button. The questions in view stay in place.

### Usage

```tsx
<OpinionQuestionList {questions} entities={[candidate]} answers={voterCtx.answers} editable />
```

## Source

- Component: [apps/frontend/src/lib/dynamic-components/opinionQuestions/OpinionQuestionList.svelte](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/dynamic-components/opinionQuestions/OpinionQuestionList.svelte)
- Types: [apps/frontend/src/lib/dynamic-components/opinionQuestions/OpinionQuestionList.type.ts](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/dynamic-components/opinionQuestions/OpinionQuestionList.type.ts)
