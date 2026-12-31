<!--@component
The voter's top matches so far, above the shown question. A match opens its details in a drawer without leaving the question.
-->

<script lang="ts">
  import { ResultsPreview } from '#lib/dynamic-components/resultsPreview/index.ts';
  import { getVoterFlow } from '../../voterFlow.svelte';

  const q = getVoterFlow().question;
</script>

{#if q.question}
  <ResultsPreview questionId={q.question.id} onOpenEntity={q.openPreview} />
{/if}
