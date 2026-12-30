# QuestionInput

A convenience wrapper for `Input` which fills in the necessary properties based on the info `Question` and possible `Answer` passed.

NB. To show opinion `Question`s, use the `OpinionQuestionInput` component in `#lib/components/questions/index.ts`.

### Properties

- `question`: The `Question` for which to show the input. Not reactive. A preference-order question renders the `ranking` kind with its choices, its effective bounds and its range labels. An image question's `maxUploadBytes` is the input's `maxFilesize`.
- `answer`: The `Answer` object to the question. Not reactive.
- `disableMultilingual`: If `true`, text inputs will not be multilingual. @default `false`
- `error`: Bindable: the input's inline error, as in `Input`. It is set when the input refuses an entry, such as a web address that is not one, whose value is then not passed to `onChange`, so a caller binds it to know that the field holds an entry that will not be saved.
- Any properties of `Input`, except `choices`, `ordered` and `type`. Note that `label`, `id` and `info` are prefilled but may be overridden.

### Bindable functions

- `focus`: Moves focus to the input's control, as `Input`'s own `focus` does.

### Callbacks

- `onChange`: Event handler triggered when the value changes with the new `value`.

### Usage

```tsx
<QuestionInput {question} onChange={(v) => console.info(v)} />
```

## Source

- Component: [apps/frontend/src/lib/components/input/QuestionInput.svelte](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/components/input/QuestionInput.svelte)
- Types: [apps/frontend/src/lib/components/input/QuestionInput.type.ts](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/components/input/QuestionInput.type.ts)
