<!--
@component Display a `NumberQuestion`'s answering input as a native range slider (DaisyUI `range range-primary`) with a live numeric value label. In `display` mode it is a thin line with a dot at each end, on which the voter's value is drawn as `QuestionChoices` draws the choice they picked.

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
-->

<script lang="ts">
  import { untrack } from 'svelte';
  import { getComponentContext } from '#lib/contexts/component/index.ts';
  import { cn, concatClass } from '#lib/utils/components.ts';
  import AnswerMarker from './AnswerMarker.svelte';
  import type { Answerer } from './answerer';
  import type { NumberScaleInputProps } from './NumberScaleInput.type';

  let {
    question,
    mode = 'answer',
    value = undefined,
    compare = undefined,
    size = 'default',
    background = 'base-100',
    onChange = undefined,
    'aria-describedby': describedBy,
    ...restProps
  }: NumberScaleInputProps = $props();

  const { t } = getComponentContext();

  const labelId = $props.id();

  // The `touch` height gives the range thumb a touch target of at least 44px (WCAG 2.1 AA) without shrinking the track. `vaa-range-line` (app.css) draws the track as the line behind an ordinal question's choices.
  const RANGE_CLASS =
    'range range-primary vaa-range-line h-touch w-full cursor-pointer disabled:cursor-default disabled:opacity-100';

  /** How the thumb is drawn while no value is set; see `vaa-range-unset` in app.css. */
  const UNSET_THUMB_CLASS = 'vaa-range-unset';

  ////////////////////////////////////////////////////////////////////
  // Range bounds
  ////////////////////////////////////////////////////////////////////

  // The caller guarantees a valid range (isMatchable). We fall back to 0/0 only to keep TypeScript happy — this branch is never reached at runtime.
  const min = $derived(question.min ?? 0);
  const max = $derived(question.max ?? 0);
  const midpoint = $derived(Math.round((min + max) / 2));

  ////////////////////////////////////////////////////////////////////
  // Answer mode: live local value
  ////////////////////////////////////////////////////////////////////

  // Whether the voter has set a value. Starts true when a stored answer exists; becomes true on the first slider interaction. Drives the unanswered-opinion convention: no `text-primary` on the label until the value is set.
  // Init reads are intentionally non-reactive (the $effect below re-syncs on every later `value` change) — untrack() is the documented remedy for state_referenced_locally on a deliberate one-shot init read.
  let isSet = $state(untrack(() => value != null));
  // The live numeric value shown in the label. Updates on every `input` event so the label tracks the thumb during a drag; unset sliders sit at midpoint.
  let liveValue = $state<number>(untrack(() => value ?? midpoint));

  $effect(() => {
    // Re-sync when the incoming answer changes (e.g. mode switch / navigation).
    isSet = value != null;
    liveValue = value ?? midpoint;
  });

  /** Update the live label as the thumb moves (does NOT persist). */
  function handleInput(event: Event & { currentTarget: HTMLInputElement }): void {
    liveValue = event.currentTarget.valueAsNumber;
    isSet = true;
  }

  /** Persist on release / keyboard step only — never per drag pixel. */
  function handleChange(event: Event & { currentTarget: HTMLInputElement }): void {
    const raw = event.currentTarget.valueAsNumber;
    if (Number.isNaN(raw)) return;
    liveValue = raw;
    isSet = true;
    onChange?.({ question, value: question.ensureValue(raw) as number });
  }

  ////////////////////////////////////////////////////////////////////
  // Answers on the line
  ////////////////////////////////////////////////////////////////////

  /** The voter's value, which follows the thumb while it is dragged. */
  const own = $derived(mode === 'answer' ? (isSet ? liveValue : undefined) : (value ?? undefined));

  /** Position along the track as a 0–100% offset from `min`. */
  function percent(v: number): number {
    if (max === min) return 0;
    return Math.min(100, Math.max(0, ((v - min) / (max - min)) * 100));
  }

  /** The start edge of a point on the line, whose ends are half an answer's dot in from the edges. */
  function at(position: number): string {
    return `calc(var(--spacing-16) + (100% - var(--spacing-32)) * ${position / 100})`;
  }

  /** Two answers closer than this, in per cent of the scale, would cover each other. */
  const CLOSE = 10;
  /** The end of the scale is not named where the voter's value stands closer than this. */
  const CLOSE_TO_END = 16;

  /** The others' answers in ascending order, each on the line or as many levels below it as it takes not to cover another. */
  const markers = $derived.by(() => {
    const placed: Array<{ answerer: Answerer; value: number; position: number; level: number }> = [];
    for (const answerer of (compare ?? []).toSorted((a, b) => a.value - b.value)) {
      const position = percent(answerer.value);
      let level = 0;
      while (placed.some((other) => other.level === level && position - other.position < CLOSE)) level++;
      placed.push({ answerer, value: answerer.value, position, level });
    }
    return placed;
  });
  /** Whether the track is drawn as the line of the display mode, and an unset thumb as a dot on it. */
  const subtle = $derived(!!markers.length || size === 'compact');
  const levels = $derived(Math.max(0, ...markers.map(({ level }) => level)));

  /** Every answer in ascending order, the voter's first among equals. */
  const listed = $derived(
    [...(own === undefined ? [] : [{ answerer: undefined, value: own }]), ...markers].toSorted(
      (a, b) => a.value - b.value
    )
  );

  /** Whether an end of the scale is named: in a comparison always, as the answers' own values stand in the list. */
  function isEndNamed(position: number): boolean {
    return !!markers.length || own === undefined || Math.abs(percent(own) - position) > CLOSE_TO_END;
  }

  const TEXT_CLASS = 'absolute -translate-x-1/2 text-secondary text-xs font-normal whitespace-nowrap uppercase';
</script>

<!-- The voter's value, drawn as a picked choice. -->
{#snippet ownDot()}
  {#if own !== undefined}
    <span
      aria-hidden="true"
      class="border-primary bg-primary absolute top-(--line-y) h-32 w-32 -translate-1/2 rounded-full border-2 shadow-[inset_0_0_0_4px_var(--range-bg)] outline-4 outline-(--range-bg)"
      style:left={at(percent(own))}
      data-testid="number-scale-voter-marker">
    </span>
  {/if}
{/snippet}

{#snippet otherMarkers()}
  {#each markers as { answerer, position, level }, i (i)}
    <AnswerMarker
      {answerer}
      class="absolute -translate-1/2 outline-2 outline-(--range-bg)"
      style="left: {at(position)}; top: calc(var(--line-y) + {level} * var(--level))"
      data-testid="number-scale-entity-marker" />
  {/each}
{/snippet}

{#snippet list()}
  <ul
    class="gap-x-md flex flex-wrap items-center justify-center gap-y-4 pt-4 text-sm"
    data-testid="number-scale-values">
    {#each listed as { answerer, value: listedValue }, i (i)}
      <li class={['flex items-center gap-6', listedValue === own && 'text-primary font-bold']}>
        {#if answerer}
          <AnswerMarker {answerer} /><span class="sr-only">{answerer.entity.name}</span>
        {:else}
          {t('questions.answers.yourAnswer')}
        {/if}
        <span>{listedValue}</span>
      </li>
    {/each}
  </ul>
{/snippet}

<div
  {...concatClass(restProps, 'grid w-full gap-4')}
  role={mode === 'display' ? 'group' : undefined}
  aria-label={mode === 'display' ? question.text : undefined}
  aria-describedby={mode === 'display' ? describedBy : undefined}
  style:--range-bg="var(--color-{background})"
  style:--line-bg="var(--color-{background === 'base-100' ? 'base-200' : 'base-100'})"
  style:--level="2.0625rem"
  style:--levels={levels}
  data-testid="number-scale-input">
  {#if mode === 'display'}
    <div
      class={[
        'relative',
        markers.length ? 'h-[calc(3.5rem+var(--levels)*var(--level))] [--line-y:1rem]' : 'h-[4.5rem] [--line-y:2.25rem]'
      ]}
      data-testid="number-scale-display">
      <div aria-hidden="true" class="absolute inset-x-16 top-(--line-y) h-4 -translate-y-1/2 bg-(--line-bg)"></div>
      {#each [{ position: 0, text: min }, { position: 100, text: max }] as end}
        <div
          aria-hidden="true"
          class="absolute top-(--line-y) h-16 w-16 -translate-1/2 rounded-full bg-(--line-bg)"
          style:left={at(end.position)}>
        </div>
        {#if isEndNamed(end.position)}
          <span class="{TEXT_CLASS} bottom-0" style:left={at(end.position)}>{end.text}</span>
        {/if}
      {/each}
      {@render otherMarkers()}
      {@render ownDot()}
      {#if own !== undefined && !markers.length}
        <span class="{TEXT_CLASS} top-0" style:left={at(percent(own))}>{t('questions.answers.yourAnswer')}</span>
        <span class="{TEXT_CLASS} bottom-0" style:left={at(percent(own))}>{own}</span>
      {/if}
    </div>
  {:else}
    <!-- Answer mode -->
    <div class="flex items-center justify-between">
      <span id={labelId} class="sr-only">{question.text}</span>
      <span class="text-secondary text-sm">{min}</span>
      <span
        class="text-base"
        class:text-primary={isSet}
        class:font-bold={isSet}
        aria-hidden="true"
        data-testid="question-number-value">
        {liveValue}
      </span>
      <span class="text-secondary text-sm">{max}</span>
    </div>
    <div
      class={['relative [--line-y:calc(var(--spacing-touch)/2)]', levels && 'pb-[calc(var(--levels)*var(--level))]']}>
      <input
        type="range"
        class={cn(RANGE_CLASS, !isSet && UNSET_THUMB_CLASS)}
        style:--range-bg={subtle ? 'var(--line-bg)' : undefined}
        style:--range-thumb={subtle && !isSet ? 'var(--color-secondary)' : undefined}
        style:--range-thumb-size={subtle && !isSet ? '1rem' : undefined}
        {min}
        {max}
        step="1"
        value={liveValue}
        oninput={handleInput}
        onchange={handleChange}
        aria-labelledby={labelId}
        aria-describedby={describedBy}
        aria-valuenow={isSet ? liveValue : undefined}
        data-testid="question-number-slider" />
      {#if markers.length}
        <!-- Over the slider, which takes the presses -->
        <div class="pointer-events-none absolute inset-0">
          {@render otherMarkers()}
          {@render ownDot()}
        </div>
      {/if}
    </div>
  {/if}
  {#if markers.length}
    {@render list()}
  {/if}
</div>
