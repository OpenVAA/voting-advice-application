# StepSlider

A slider over a short list of discrete steps, such as sizes or speeds: a native range input over the steps' indices, so the arrow, Page, Home and End keys and a screen reader's adjust gestures work as on any slider. The chosen step's label is shown beside the slider's label and is the slider's `aria-valuetext`; the first and last steps' labels sit under the track's ends, with a tick for each step.

### Properties

- `label`: The visible label of the slider, which is also its accessible name.
- `options`: The steps in order, each `{ value, label }`. At least two.
- `selected`: The value of the chosen step.
- `name`: The `name` of the range input.
- `id`: The `id` of the range input. Generated when absent.
- Any valid attributes of a `<div>` element.

### Callbacks

- `onchoose`: Called with a step's value as soon as the slider is moved onto it.

### Usage

```tsx
<StepSlider label="Caption size" options={sizes} selected={size} onchoose={(value) => (size = value)} />
```

## Source

- Component: [apps/frontend/src/lib/components/input/StepSlider.svelte](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/components/input/StepSlider.svelte)
- Types: [apps/frontend/src/lib/components/input/StepSlider.type.ts](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/components/input/StepSlider.type.ts)
