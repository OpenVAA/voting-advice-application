<!--
@component The voter's control for how much a question matters to them, or a line showing the weight they chose.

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
  onChange={(weight) => voterCtx.questionWeights.setWeight(question.id, weight)} />
```
-->

<script lang="ts">
  import { handleRadioGroupKeydown } from '#lib/components/input/radioGroupKeys.ts';
  import { getComponentContext } from '#lib/contexts/component/index.ts';
  import { cn, concatClass } from '#lib/utils/components.ts';
  import { questionWeightDescription, questionWeightLabel } from '#lib/utils/questionWeights.ts';
  import type { QuestionWeightInputProps } from './QuestionWeightInput.type';

  let {
    options,
    selected,
    mode = 'answer',
    onShadedBg = false,
    onChange,
    ...restProps
  }: QuestionWeightInputProps = $props();

  const ctx = getComponentContext();
  const uid = $props.id();
  /** The radios' shared name, which `handleRadioGroupKeydown` finds them by. */
  const name = `${uid}-weight`;

  /**
   * The wrapper of an option and its tooltip. It is not positioned, so the tooltip and its tail stand above the container around it, whichever row the option is in, while the flex alignment centres the tail on the option.
   */
  const tooltipWrapperClass =
    'tooltip group/weight static flex items-start justify-center [--tt-trans:0px] after:left-auto';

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

  // Whether a tooltip is showing: DaisyUI shows it while its wrapper is hovered or holds the keyboard focus.
  let hovered = $state(false);
  let focused = $state(false);
  /** Whether the voter has hidden the tooltips with Escape. Cleared when focus or the pointer leaves an option. */
  let dismissed = $state(false);

  /**
   * Hide the tooltip on Escape wherever the focus is, as the pointer alone may have opened it. The key is taken in the capture phase and its default prevented, so that `DrawerHost`, which skips a prevented event, does not also close.
   */
  function handleEscape(event: KeyboardEvent): void {
    if (event.key !== 'Escape' || !(hovered || focused) || dismissed) return;
    dismissed = true;
    event.preventDefault();
  }

  function handleFocusIn({ target }: FocusEvent): void {
    focused = target instanceof Element && target.matches(':focus-visible');
  }

  function handleFocusOut(): void {
    focused = false;
    dismissed = false;
  }

  function handlePointerLeave(): void {
    hovered = false;
    dismissed = false;
  }

  /**
   * Pick an option from the keyboard.
   */
  function handleKeydown(event: KeyboardEvent): void {
    handleRadioGroupKeydown(event, name, (radio) => {
      radio.checked = true;
      onChange?.(Number(radio.value));
    });
  }
</script>

<svelte:document onkeydowncapture={handleEscape} />

{#snippet tooltip(description: string)}
  <!-- The tooltip spans the width of the nearest positioned ancestor, the options' container or the line's, and stands above it, so whichever option it belongs to it stays on the screen and covers no option. It takes the pointer only while its option is hovered, so a hidden one covers nothing; its `after` bridges the gap to the container. -->
  <span
    aria-hidden="true"
    class="tooltip-content inset-x-0 bottom-[calc(100%+0.5rem)] w-full max-w-none group-hover/weight:pointer-events-auto after:absolute after:inset-x-0 after:top-full after:h-[0.5rem]"
    class:hidden={dismissed}>{description}</span>
{/snippet}

{#if mode === 'answer'}
  <fieldset onkeydown={handleKeydown} {...concatClass(restProps, 'flex w-full flex-col items-center')}>
    <legend class="small-label mb-sm text-center">{ctx.t('questions.weights.legend')}</legend>
    <div class="relative my-6 flex w-full flex-wrap justify-center gap-y-12">
      {#each items as { weight, label, description, descriptionId } (weight)}
        <!-- svelte-warning: accepted — the focus and pointer handlers only track whether the tooltip is showing; the radio inside is the interactive element. -->
        <!-- svelte-ignore a11y_no_static_element_interactions -->
        <div
          class={[tooltipWrapperClass, dismissed && 'after:hidden']}
          onfocusin={handleFocusIn}
          onfocusout={handleFocusOut}
          onpointerenter={() => (hovered = true)}
          onpointerleave={handlePointerLeave}>
          <label
            class={cn(
              'small-label min-w-touch px-md hover:not-has-[:checked]:bg-base-200 has-[:checked]:border-primary has-[:checked]:bg-primary has-[:checked]:text-primary-content has-[:focus-visible]:outline-primary border-base-300 relative -me-px flex min-h-32 max-w-full cursor-pointer items-center justify-center border text-center group-first/weight:rounded-s-full group-last/weight:rounded-e-full before:absolute before:inset-x-0 before:-inset-y-6 has-[:checked]:z-1 has-[:focus-visible]:z-1 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2',
              onShadedBg && 'bg-base-100'
            )}>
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
  <div {...concatClass(restProps, 'relative flex w-full justify-center')}>
    <!-- svelte-warning: accepted — the focus and pointer handlers only track whether the tooltip is showing; the focusable line inside is what the keyboard reaches. -->
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <span
      class={[tooltipWrapperClass, dismissed && 'after:hidden']}
      onfocusin={handleFocusIn}
      onfocusout={handleFocusOut}
      onpointerenter={() => (hovered = true)}
      onpointerleave={handlePointerLeave}>
      <!-- svelte-warning: accepted — the line is focusable so that keyboard users reach its tooltip, which shows while it has focus. -->
      <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
      <span class="small-label text-secondary" tabindex="0" aria-describedby="{uid}-description"
        >{ctx.t('questions.weights.yourWeight', { weight: chosen.label })}</span>
      {@render tooltip(chosen.description)}
    </span>
    <span id="{uid}-description" class="sr-only">{chosen.description}</span>
  </div>
{/if}
