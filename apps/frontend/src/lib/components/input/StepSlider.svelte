<!--
@component A slider over a short list of discrete steps, such as sizes or speeds: a native range input over the steps' indices, so the arrow, Page, Home and End keys and a screen reader's adjust gestures work as on any slider. The chosen step's label is shown beside the slider's label and is the slider's `aria-valuetext`; the first and last steps' labels sit under the track's ends, with a tick for each step.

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
-->

<script lang="ts" generics="TValue extends string">
  import { concatClass } from '#lib/utils/components.ts';
  import type { StepSliderProps } from './StepSlider.type';

  let { label, options, selected, onchoose, name, id: idProp, ...restProps }: StepSliderProps<TValue> = $props();

  const fallbackId = $props.id();
  const id = $derived(idProp ?? fallbackId);

  const index = $derived(
    Math.max(
      0,
      options.findIndex((option) => option.value === selected)
    )
  );
  const current = $derived(options[index]);

  function handleInput(event: Event & { currentTarget: HTMLInputElement }): void {
    const option = options[Number(event.currentTarget.value)];
    if (option && option.value !== selected) onchoose(option.value);
  }
</script>

<div {...concatClass(restProps, 'flex w-full min-w-0 flex-col gap-xs')}>
  <div class="gap-md flex items-baseline justify-between">
    <label for={id} class="font-bold">{label}</label>
    <span class="text-primary font-bold" aria-hidden="true">{current?.label}</span>
  </div>
  <input
    {id}
    {name}
    type="range"
    class="range range-primary vaa-range-line h-[2.75rem] w-full cursor-pointer"
    min="0"
    max={options.length - 1}
    step="1"
    value={index}
    aria-valuetext={current?.label}
    oninput={handleInput} />
  <div class="-mt-sm flex justify-between px-[0.75rem]" aria-hidden="true">
    {#each options as option (option.value)}
      <span class="bg-base-content/40 h-6 w-px"></span>
    {/each}
  </div>
  <div class="text-secondary flex justify-between text-sm" aria-hidden="true">
    <span>{options[0]?.label}</span>
    <span>{options[options.length - 1]?.label}</span>
  </div>
</div>
