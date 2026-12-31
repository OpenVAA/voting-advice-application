<!--@component
The heading of the shown question: its category, its place among the questions and its text.
-->

<script lang="ts">
  import { getVoterContext } from '#lib/contexts/voter/index.ts';
  import { QuestionHeading } from '#lib/dynamic-components/questionHeading/index.ts';
  import { getVoterFlow } from '../../voterFlow.svelte';

  const voterCtx = getVoterContext();
  const q = getVoterFlow().question;
</script>

{#if q.question}
  <QuestionHeading
    question={q.question}
    questionBlocks={voterCtx.selectedQuestionBlocks}
    style="view-transition-name: question-heading"
    data-testid="voter-questions-heading" />
{/if}
