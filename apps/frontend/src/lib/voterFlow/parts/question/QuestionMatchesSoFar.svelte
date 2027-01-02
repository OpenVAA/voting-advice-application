<!--@component
The voter's top matches so far, above the shown question. A match opens its details in the preview drawer without leaving the question.
-->

<script lang="ts">
  import { getVoterContext } from '#lib/contexts/voter/index.ts';
  import { ResultsPreview } from '#lib/dynamic-components/resultsPreview/index.ts';

  const q = getVoterContext().flow.question;
</script>

{#if q.question}
  <ResultsPreview questionId={q.question.id} onOpenEntity={q.openPreview} />
{/if}
