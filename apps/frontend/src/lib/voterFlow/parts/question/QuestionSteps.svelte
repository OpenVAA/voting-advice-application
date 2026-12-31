<!--@component
The steps from the shown question: previous, delete the answer, and next or skip. The view controller says where each leads and how the first and the last are named.
-->

<script lang="ts">
  import { QuestionActions } from '#lib/components/questions/index.ts';
  import { getVoterContext } from '#lib/contexts/voter/index.ts';
  import { getVoterFlow } from '../../voterFlow.svelte';

  const { t } = getVoterContext();
  const flow = getVoterFlow();
  const q = flow.question;
</script>

{#if q.question}
  <QuestionActions
    answered={q.answered}
    disabled={q.disabled}
    nextLabel={flow.steps.next?.label === 'results' && q.inputValid ? t('results.title.results') : undefined}
    previousLabel={flow.steps.previous?.label === 'back' ? t('common.back') : undefined}
    separateSkip={true}
    data-testid="voter-questions-actions"
    onPrevious={q.previous}
    onDelete={q.deleteAnswer}
    onNext={q.next}
    onSkip={q.skip} />
{/if}
