<!-- A question, with an opened popup beside it. -->
<script lang="ts">
  import { getCustomData } from '@openvaa/app-shared';
  import { OpinionQuestionInput, QuestionExtendedInfoButton } from '#lib/components/questions/index.ts';
  import { openEntityDrawer } from '#lib/dynamic-components/entityDetails/openEntityDrawer.svelte.ts';
  import { ResultsPreview } from '#lib/dynamic-components/resultsPreview/index.ts';
  import { currentMatch } from '#lib/utils/matches.ts';
  import { answers, bed, questions } from './bed.svelte';

  let index = $state(0);
  const question = $derived(questions[index]);
  const hasInfo = $derived(!!getCustomData(question).infoSections || !!question.info);

  let opened = $state.raw<MaybeWrappedEntityVariant>();
  openEntityDrawer(
    () => opened && currentMatch({ e: { candidate: bed.matches } } as never, opened),
    () => (opened = undefined),
    { linkParent: false }
  );
</script>

<section class="question">
  <ResultsPreview questionId={question.id} onOpenEntity={(match) => (opened = match)} />
  <p class="category">{question.category.name} · {index + 1} of {questions.length}</p>
  <h1 tabindex="-1">{question.text}</h1>
  {#if hasInfo}<QuestionExtendedInfoButton {question} />{/if}
  <div class="answer">
    {#key question.id}
      <OpinionQuestionInput {question} answer={answers.answers[question.id] as never} onChange={({ value }) => answers.setAnswer(question.id, value as never)} />
    {/key}
  </div>
  <div class="move">
    <button class="btn btn-ghost" disabled={!index} onclick={() => index--}>Previous</button>
    <button class="btn btn-primary" disabled={index === questions.length - 1} onclick={() => index++}>Next</button>
  </div>
</section>

<style>
  .question { display: grid; justify-items: center; gap: 16px; padding: 24px 12px 32px; text-align: center; }
  .question :global([data-testid='voter-questions-preview']) { background: var(--color-base-100); border-radius: 16px; padding: 4px 8px 12px; }
  .category { color: var(--color-base-content); font-size: 14px; margin: 0; }
  .answer { width: 100%; background: var(--color-base-100); border-radius: 16px; padding: 24px 12px; }
  .move { display: flex; gap: 12px; }
</style>
