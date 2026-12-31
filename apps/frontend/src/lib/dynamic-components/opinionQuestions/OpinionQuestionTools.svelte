<!--
@component The user's controls for an opinion question they are answering: its importance, reading more and deleting the answer, and closing an open question. For use in `OpinionQuestion` only.

### Properties

- `question`: The question the controls are for.
- `variant`: `'compact'` is a row of small buttons. `'open'` has the importance of an open question above its three buttons.
- `weight`: The question's weight.
- `weightOptions`: The weights the user can give the question.
- `hasWeight`: Whether the user can choose the weight.
- `canDelete`: Whether there is something to delete.

### Callbacks

- `onInfo`: Called when the user wants to read more. Without it there is no button for that. Default: `undefined`
- `onWeight`: Called with the weight the user picks.
- `onDelete`: Called when the user deletes their answer.
- `onDone`: Called when the user is done with editing, in the `'open'` variant.

### Accessibility

- The compact buttons name the question. The name of the importance button begins with the weight it shows.

### Usage

```tsx
<OpinionQuestionTools {question} variant="open" {weight} {weightOptions} hasWeight canDelete {onDelete} {onDone} />
```
-->

<script lang="ts">
  import { DEFAULT_QUESTION_WEIGHT } from '@openvaa/app-shared';
  import { Button } from '#lib/components/button/index.ts';
  import { QuestionWeightInput } from '#lib/components/questions/index.ts';
  import { getComponentContext } from '#lib/contexts/component/index.ts';
  import { formatQuestionWeight, questionWeightLabel } from '#lib/utils/questionWeights.ts';
  import type { OpinionQuestionToolsProps } from './OpinionQuestionTools.type';

  let {
    question,
    variant,
    weight,
    weightOptions,
    hasWeight,
    canDelete,
    onInfo,
    onWeight,
    onDelete,
    onDone
  }: OpinionQuestionToolsProps = $props();

  const ctx = getComponentContext();
  const { t } = ctx;

  /** The weight as the compact button shows it. */
  const shownWeight = $derived(t('questions.weights.label', { weight: formatQuestionWeight(weight, ctx.locale) }));
  /** The weight's own label, which the project may have set. */
  const weightLabel = $derived(
    questionWeightLabel(weightOptions.find((option) => option.weight === weight) ?? { weight }, ctx)
  );

  function stepWeight(): void {
    const index = weightOptions.findIndex((option) => option.weight === weight);
    onWeight?.(weightOptions[(index + 1) % weightOptions.length].weight);
  }

  function nameFor(label: string): string {
    return t('common.labelAndValue', { label, value: question.text });
  }
</script>

{#if variant === 'compact'}
  <div class="flex justify-center gap-8 empty:hidden">
    {#if onInfo}
      <Button
        variant="icon"
        tight
        color="secondary"
        icon="info"
        text={t('common.readMore')}
        aria-label={nameFor(t('common.readMore'))}
        onclick={onInfo} />
    {/if}
    {#if hasWeight}
      <button
        type="button"
        class={[
          'hover:bg-base-200 inline-flex size-48 cursor-pointer items-center justify-center rounded-lg text-lg',
          weight === DEFAULT_QUESTION_WEIGHT ? 'text-secondary' : 'text-primary'
        ]}
        aria-label={nameFor(
          t('questions.weights.yourWeight', {
            weight: weightLabel === shownWeight ? shownWeight : `${shownWeight} (${weightLabel})`
          })
        )}
        data-testid="opinion-question-weight-step"
        onclick={stepWeight}>{shownWeight}</button>
    {/if}
    {#if canDelete}
      <Button
        variant="icon"
        tight
        color="secondary"
        icon="close"
        text={t('questions.remove')}
        aria-label={nameFor(t('questions.remove'))}
        data-testid="opinion-question-delete"
        onclick={onDelete} />
    {/if}
  </div>
{:else}
  {#if hasWeight}
    <QuestionWeightInput class="mt-lg" options={weightOptions} selected={weight} onShadedBg onChange={onWeight} />
  {/if}
  <!-- Three to a row, as wide as the answering flow's buttons, whether or not there is info -->
  <div class="mt-lg gap-md flex justify-center *:w-[calc((100%-2*var(--spacing-md))/3)]">
    <Button
      onclick={onDelete}
      disabled={canDelete ? undefined : true}
      class="transition-opacity delay-500 disabled:opacity-0"
      color="secondary"
      variant="secondary"
      iconPos="top"
      icon="close"
      data-testid="opinion-question-delete"
      text={t('questions.remove')} />
    {#if onInfo}
      <Button
        onclick={onInfo}
        color="secondary"
        variant="secondary"
        iconPos="top"
        icon="info"
        data-testid="opinion-question-info"
        text={t('common.readMore')} />
    {/if}
    <Button
      onclick={onDone}
      color="secondary"
      variant="secondary"
      iconPos="top"
      icon="check"
      data-testid="opinion-question-done"
      text={t('questions.editing.done')} />
  </div>
{/if}
