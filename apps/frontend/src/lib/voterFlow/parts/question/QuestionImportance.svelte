<!--@component
The importance the voter gives to the shown question. Shown when `matching.questionWeights` offers options.
-->

<script lang="ts">
  import { QuestionWeightInput } from '#lib/components/questions/index.ts';
  import { getVoterContext } from '#lib/contexts/voter/index.ts';
  import { getVoterFlow } from '../../voterFlow.svelte';

  const voterCtx = getVoterContext();
  const q = getVoterFlow().question;
</script>

{#if q.question && voterCtx.questionWeights.enabled}
  {@const id = q.question.id}
  <QuestionWeightInput
    options={voterCtx.questionWeights.options}
    selected={voterCtx.questionWeights.getWeight(id)}
    onChange={(weight) => voterCtx.questionWeights.setWeight(id, weight)}
    data-testid="voter-questions-weight"
    class="mb-md" />
{/if}
