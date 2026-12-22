<!--
@component The voter's control for how much a question matters to them, or a line showing the weight they chose.

In answer mode the options are a row of segments, one native radio each, under the visible legend "Importance". Picking an option calls `onChange` at once with its weight; the control does not store anything itself and shows as chosen the option whose weight is `selected`.

In display mode the chosen weight is one line, "Your importance: 2×", with the same explanation.

Each option's label is its configured `label` or the weight formatted for the locale followed by `×`. Each option has an explanation naming its numeric weight, shown as a tooltip.

### Properties

- `options`: The weight options, one of which has the default weight 1.
- `selected`: The weight currently chosen.
- `mode`: `'answer'` to pick a weight, `'display'` to show the chosen one. Default: `'answer'`
- `name`: The name the radios share, unique on the page.
- Any valid attributes of the root element, a `<fieldset>` in answer mode and a `<div>` in display mode.

### Callbacks

- `onChange`: Called with the weight of the option the voter picks.

### Accessibility

- Answer mode: a `<fieldset>` named by its visible `<legend>`, holding native radios that are visually hidden but focusable. The group is one tab stop; the arrow keys, Home and End move to an option and pick it, and Space or Enter picks the focused one.
- Each radio is described (`aria-describedby`) by its option's explanation, which is also its tooltip. The tooltip shows on hover and keyboard focus, stays while the pointer is over it, and hides on Escape until focus or the pointer leaves the option (WCAG 2.1 SC 1.4.13).
- Display mode: the line is focusable so that keyboard users reach its tooltip, and is described by the same explanation.

### Usage

```tsx
<QuestionWeightInput
  name="questionWeight-{question.id}"
  options={voterCtx.questionWeights.options}
  selected={voterCtx.questionWeights.getWeight(question.id)}
  onChange={(weight) => voterCtx.questionWeights.setWeight(question.id, weight)} />
```
-->

<script lang="ts">
  import { handleRadioGroupKeydown } from '#lib/components/input/radioGroupKeys.ts';
  import { getComponentContext } from '#lib/contexts/component/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import { questionWeightDescription, questionWeightLabel } from '#lib/utils/questionWeights.ts';
  import type { QuestionWeightInputProps } from './QuestionWeightInput.type';

  let { options, selected, mode = 'answer', name, onChange, ...restProps }: QuestionWeightInputProps = $props();

  const ctx = getComponentContext();
  const uid = $props.id();

  /** The options with their labels and explanations. */
  const items = $derived(
    options.map((option, index) => ({
      weight: option.weight,
      label: questionWeightLabel(option, ctx),
      description: questionWeightDescription(option.weight, ctx),
      descriptionId: `${uid}-description-${index}`
    }))
  );

  /** The chosen option, or the weight alone when no option has it. */
  const chosen = $derived(
    items.find((item) => item.weight === selected) ?? {
      label: questionWeightLabel({ weight: selected }, ctx),
      description: questionWeightDescription(selected, ctx)
    }
  );

  /** Whether the voter has hidden the tooltips with Escape. Cleared when focus or the pointer leaves an option. */
  let dismissed = $state(false);

  /**
   * Pick an option from the keyboard, and hide the tooltips on Escape.
   */
  function handleKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      dismissed = true;
      return;
    }
    handleRadioGroupKeydown(event, name, (radio) => {
      radio.checked = true;
      onChange?.(Number(radio.value));
    });
  }
</script>

{#snippet tooltip(description: string)}
  <!-- The tooltip is centred on its option, so on a phone it may take only the width that keeps the outermost option's tooltip on screen. -->
  <span aria-hidden="true" class="tooltip-content pointer-events-auto max-w-[min(20rem,60vw)]" class:hidden={dismissed}
    >{description}</span>
{/snippet}

{#if mode === 'answer'}
  <fieldset onkeydown={handleKeydown} {...concatClass(restProps, 'flex flex-col items-center')}>
    <legend class="small-label mb-sm text-center">{ctx.t('questions.weights.legend')}</legend>
    <div class="join">
      {#each items as { weight, label, description, descriptionId } (weight)}
        <!-- svelte-warning: accepted — the focus and pointer handlers only clear the Escape dismissal of the tooltip; the radio inside is the interactive element. -->
        <!-- svelte-ignore a11y_no_static_element_interactions -->
        <div
          class={['tooltip tooltip-top', dismissed && 'after:hidden']}
          onfocusout={() => (dismissed = false)}
          onpointerleave={() => (dismissed = false)}>
          <label
            class="join-item btn btn-sm min-h-touch min-w-touch border-base-300 not-has-[:checked]:btn-ghost has-[:checked]:btn-primary has-[:checked]:border-primary has-[:focus-visible]:outline-primary border has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2">
            <input
              type="radio"
              class="sr-only"
              {name}
              value={String(weight)}
              checked={weight === selected}
              aria-describedby={descriptionId}
              data-testid="question-weight-option"
              onchange={() => onChange?.(weight)} />
            {label}
          </label>
          {@render tooltip(description)}
          <span id={descriptionId} class="sr-only">{description}</span>
        </div>
      {/each}
    </div>
  </fieldset>
{:else}
  <div {...concatClass(restProps, 'flex justify-center')}>
    <!-- svelte-warning: accepted — the handlers only manage the Escape dismissal of the tooltip; the focusable line inside is what the keyboard reaches. -->
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <span
      class={['tooltip tooltip-top', dismissed && 'after:hidden']}
      onkeydown={(event) => {
        if (event.key === 'Escape') dismissed = true;
      }}
      onfocusout={() => (dismissed = false)}
      onpointerleave={() => (dismissed = false)}>
      <!-- svelte-warning: accepted — the line is focusable so that keyboard users reach its tooltip, which shows while it has focus. -->
      <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
      <span class="small-label text-secondary" tabindex="0" aria-describedby="{uid}-description"
        >{ctx.t('questions.weights.yourWeight', { weight: chosen.label })}</span>
      {@render tooltip(chosen.description)}
    </span>
    <span id="{uid}-description" class="sr-only">{chosen.description}</span>
  </div>
{/if}
