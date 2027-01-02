<!--@component
The answer input of the shown question. It stays mounted between two questions of one type, and is mounted anew for another type and whenever the stored answer changes other than through the input.
-->

<script lang="ts">
  import { OpinionQuestionInput } from '#lib/components/questions/index.ts';
  import { getVoterContext } from '#lib/contexts/voter/index.ts';

  const q = getVoterContext().flow.question;
  q.watchInput();

  // What the input reports of its selection, handed on to the question state: for each question, whenever it changes, and before an answer is stored, because the input reports just before it gives the answer.
  let valid = $state(true);
  $effect(() => {
    void q.question?.id;
    q.inputValid = valid;
  });
</script>

{#if q.question}
  {#key `${q.question.type}-${q.inputEpoch}`}
    <OpinionQuestionInput
      question={q.question}
      answer={q.answer}
      bind:valid
      onChange={({ value }) => {
        q.inputValid = valid;
        q.setAnswer(value);
      }}
      onConfirm={q.confirm}
      data-testid="voter-questions-input" />
  {/key}
{/if}
