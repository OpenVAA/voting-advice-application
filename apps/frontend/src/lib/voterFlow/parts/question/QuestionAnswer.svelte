<!--@component
The answer input of the shown question. It stays mounted between two questions of one type, and is mounted anew for another type and whenever the stored answer changed behind it.
-->

<script lang="ts">
  import { OpinionQuestionInput } from '#lib/components/questions/index.ts';
  import { getVoterFlow } from '../../voterFlow.svelte';

  const q = getVoterFlow().question;
</script>

{#if q.question}
  {#key `${q.question.type}-${q.inputEpoch}`}
    <OpinionQuestionInput
      question={q.question}
      answer={q.answer}
      bind:valid={() => q.inputValid, (valid) => (q.inputValid = valid)}
      onChange={({ value }) => q.setAnswer(value)}
      onConfirm={q.confirm}
      data-testid="voter-questions-input" />
  {/key}
{/if}
