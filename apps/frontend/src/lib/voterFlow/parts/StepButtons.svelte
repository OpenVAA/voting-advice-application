<!--@component
The steps the view controller offers from the shown view: the next one as the main button, and a way to skip when there is one.

### Properties

- `testIds`: Optional test ids of the two buttons.
-->

<script lang="ts">
  import { Button } from '#lib/components/button/index.ts';
  import { getVoterContext } from '#lib/contexts/voter/index.ts';
  import { getVoterFlow } from '../voterFlow.svelte';
  import type { TranslationKey } from '#types/index.ts';
  import type { StepLabel } from '../controller';

  let { testIds = {} }: { testIds?: { next?: string; skip?: string } } = $props();

  const { t } = getVoterContext();
  const flow = getVoterFlow();

  const TEXT: Partial<Record<StepLabel, TranslationKey>> = {
    results: 'results.title.results',
    skipCategory: 'questions.category.skip',
    skipToResults: 'questions.skipToResults'
  };

  function text(label: StepLabel): string {
    return t(TEXT[label] ?? 'common.continue');
  }
</script>

{#if flow.steps.next}
  {@const { intent, label } = flow.steps.next}
  <Button variant="main" href={flow.href(intent)} text={text(label)} data-testid={testIds.next} />
{/if}
{#if flow.steps.skip}
  {@const { intent, label } = flow.steps.skip}
  <Button
    icon="skip"
    color="secondary"
    href={flow.href(intent)}
    text={text(label)}
    class="justify-center"
    data-testid={testIds.skip} />
{/if}
