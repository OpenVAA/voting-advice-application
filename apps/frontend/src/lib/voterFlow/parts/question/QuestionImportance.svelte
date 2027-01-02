<!--@component
The importance the voter gives to the shown question.
-->

<script lang="ts">
  import { QuestionWeightInput } from '#lib/components/questions/index.ts';
  import { getVoterContext } from '#lib/contexts/voter/index.ts';

  const voterCtx = getVoterContext();
  const q = voterCtx.flow.question;
</script>

{#if q.question}
  {@const id = q.question.id}
  <QuestionWeightInput
    options={voterCtx.questionWeights.options}
    selected={voterCtx.questionWeights.getWeight(id)}
    onChange={(weight) => voterCtx.questionWeights.setWeight(id, weight)}
    data-testid="voter-questions-weight"
    class="mb-md" />
{/if}
