# NumberScaleInput

Display a `NumberQuestion`'s answering input as a native range slider (DaisyUI `range range-primary`) with a live numeric value label. In `display` mode it is a thin line with a dot at each end, on which the voter's value is drawn as `QuestionChoices` draws the choice they picked.

In either mode `compare` puts an `AnswerMarker` on the line at each value others gave, those that would cover each other one below another and the voter's own in front. The values are listed below in ascending order with whose each is.

**Contract:** the component assumes the question has a valid range
(`question.min` and `question.max` both defined, non-equal). The caller (`OpinionQuestionInput`) gates on `question.isMatchable`, so a rangeless number question never reaches this component and cannot render a broken 0-width range.

Native `<input type="range">` is chosen deliberately so keyboard-arrow exact-value stepping works for free: ArrowUp/ArrowRight step +1, ArrowDown/ArrowLeft −1, Home→min, End→max. Values at exactly `min`/`max` are reachable and clamp.

### Properties

- `question`: The `NumberQuestion`. Not reactive.
- `mode`: `'answer'` (default) or `'display'`.
- `value`: The voter's current numeric answer, or `null` when unanswered.
- `compare`: The values of others to mark on the scale, each an `Answerer` with its value.
- `background`: The colour of the background the component stands on: `'base-100'`, `'base-200'` or `'base-300'`. @default `'base-100'`
- `size`: `'compact'` draws the slider's track as the thin line of the display mode. A comparison does so in either size. @default `'default'`
- Any valid attributes of a `<div>` element, applied to the wrapper; in answer mode an `aria-describedby` describes the slider instead.

### Callbacks

- `onChange`: Triggered when the voter releases the slider or steps it with the keyboard, never per drag pixel.

### Usage

```tsx
<NumberScaleInput {question} {value} onChange={answerQuestion} />

<NumberScaleInput
  {question}
  mode="display"
  {value}
  compare={[{ entity: candidate, value: 35 }]} />
```

## Source

- Component: [apps/frontend/src/lib/components/questions/NumberScaleInput.svelte](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/components/questions/NumberScaleInput.svelte)
- Types: [apps/frontend/src/lib/components/questions/NumberScaleInput.type.ts](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/components/questions/NumberScaleInput.type.ts)
