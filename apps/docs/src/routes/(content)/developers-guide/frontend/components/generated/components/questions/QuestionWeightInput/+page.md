# QuestionWeightInput

The voter's control for how much a question matters to them, or a line showing the weight they chose.

In answer mode the options are the joined segments of one control, one native radio each, under the visible legend "Importance". A segment is as tall as the ring of a selected answer and takes presses over a full touch target's height. Picking an option calls `onChange` at once with its weight; the control does not store anything itself and shows as chosen the option whose weight is `selected`.

In display mode the chosen weight is one line, "Your importance: 2×", with the same explanation.

Each option's label is its configured `label` or the weight formatted for the locale followed by `×`. Each option has an explanation naming its numeric weight, shown as a tooltip above all the options, so that it covers none of them when they wrap onto several rows.

### Properties

- `options`: The weight options, one of which has the default weight 1.
- `selected`: The weight currently chosen.
- `mode`: `'answer'` to pick a weight, `'display'` to show the chosen one. Default: `'answer'`
- `onShadedBg`: Set to `true` on a dark (`base-300`) background, where the segments are filled with `base-100`. @default `false`
- Any valid attributes of the root element, a `<fieldset>` in answer mode and a `<div>` in display mode.

### Callbacks

- `onChange`: Called with the weight of the option the voter picks, in answer mode only.

### Accessibility

- Answer mode: a `<fieldset>` named by its visible `<legend>`, holding native radios that are visually hidden but focusable. The group is one tab stop; the arrow keys, Home and End move to an option and pick it, and Space or Enter picks the focused one.
- Each radio is described (`aria-describedby`) by its option's explanation, which is also its tooltip. The tooltip shows on hover and keyboard focus, stays while the pointer is over it, and hides on Escape, wherever the focus is, until focus or the pointer leaves the option (WCAG 2.1 SC 1.4.13). That press of Escape is default-prevented, so a drawer around the control stays open.
- Display mode: the line is focusable so that keyboard users reach its tooltip, and is described by the same explanation.

### Usage

```tsx
<QuestionWeightInput
  options={voterCtx.questionWeights.options}
  selected={voterCtx.questionWeights.getWeight(question.id)}
  onChange={(weight) => voterCtx.questionWeights.setWeight(question.id, weight)}
/>
```

## Source

- Component: [apps/frontend/src/lib/components/questions/QuestionWeightInput.svelte](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/components/questions/QuestionWeightInput.svelte)
- Types: [apps/frontend/src/lib/components/questions/QuestionWeightInput.type.ts](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/components/questions/QuestionWeightInput.type.ts)
