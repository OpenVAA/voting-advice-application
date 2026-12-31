<!--
A question of any view: its text and pin, its answers, and the voter's buttons for it.
For the build this is one component of the app, over its question heading, `OpinionQuestionInput`, `QuestionWeightInput` and `QuestionActions`.
-->
<script lang="ts">
  import { getCustomData } from '@openvaa/app-shared';
  import { Button } from '#lib/components/button/index.ts';
  import { QuestionWeightInput } from '#lib/components/questions/index.ts';
  import { hasExtendedInfo } from '#lib/utils/questions/index.ts';
  import Answer from './Answer.svelte';
  import AnswerTools from './AnswerTools.svelte';
  import { bed, WEIGHTS } from './bed.svelte';
  import Comments from './Comments.svelte';
  import QuestionText from './QuestionText.svelte';
  import { answerText, candidateAnswer, displayOf } from './questions';
  import { showInfo } from './showInfo';
  import { t } from './stubs/t';
  import type { AnyEntityVariant, AnyQuestionVariant } from '@openvaa/data';

  let {
    question,
    entities = [],
    variant = 'compact',
    names = true,
    signed = false,
    after = false,
    foldable = false,
    editable = true,
    pinnable = false,
    open = $bindable(false),
    onEdit,
    onDone
  }: {
    question: AnyQuestionVariant;
    /** The entities whose answers are shown with the voter's. */
    entities?: Array<AnyEntityVariant>;
    /** The compact form has the small buttons. The default one has those of the answering flow, and a shade while it is open. */
    variant?: 'default' | 'compact';
    /** Whether the choices of a side-by-side scale are named here and not by the shared names. */
    names?: boolean;
    /** Whether the entities' comments have their pictures, and their answers a dot for them. */
    signed?: boolean;
    /** Whether the comments and the small buttons stand after the shared names, which are below this question. */
    after?: boolean;
    foldable?: boolean;
    editable?: boolean;
    pinnable?: boolean;
    /** Whether the question is opened, for its buttons and, where the answers are only shown until then, its input. */
    open?: boolean;
    /** Called when the voter starts and stops editing in the default form. */
    onEdit?: () => void;
    onDone?: () => void;
  } = $props();

  let valid = $state(true);
  const compact = $derived(variant === 'compact');
  const compared = $derived(entities.length > 0);
  const answer = $derived(bed.answers[question.id]);
  const weight = $derived(bed.weight(question.id));
  const pinned = $derived(bed.pins.includes(question.id));
  const inColumns = $derived(compared && displayOf(question, bed.knobs.layout) === 'columns');
  /** Whether the columns share the page's row of candidates. */
  const shared = $derived(compared && bed.knobs.layout === 'columns');
  const folded = $derived(compact && foldable && bed.knobs.others === 'folded' && !open);
  const answering = $derived(editable && !folded && (open || compact));
  const toolsBelow = $derived(bed.knobs.tools === 'below');
  const said = $derived(entities.map((entity) => ({ entity, answer: candidateAnswer(entity, question) })));
  const unsaid = $derived(!compact && !answering && said.length === 1 && !said[0].answer);
  const hasTerms = $derived(bed.knobs.terms === 'on' && !!getCustomData(question).terms?.length);
  const start = $derived(bed.knobs.start);
  const pencil = $derived(!compact && editable && !open && start === 'tap' && bed.knobs.pencil === 'on');
</script>

<li class="question {variant}" class:open={open && !compact} class:grid-row={shared} class:in-columns={shared} class:roomy={bed.knobs.density === 'roomy'} data-question={question.id} data-type={question.type}>
  <div class="head" class:pinnable class:center={bed.knobs.text === 'center'}>
    <h4>
      <span class="text"><QuestionText {question} terms={hasTerms} /></span>
    </h4>
    {#if pinnable}
      <button class="tool pin" class:lit={pinned} aria-pressed={pinned} aria-label="Keep first: {question.text}" onclick={() => bed.toggle('pins', question.id)}>
        <svg viewBox="0 0 24 24" width="18" aria-hidden="true"><path d="M8 3h8l-1 7 3 3v2h-5v6l-1 1-1-1v-6H6v-2l3-3z" fill={pinned ? 'currentColor' : 'none'} stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" /></svg>
      </button>
    {/if}
    {#if compact && !toolsBelow}<span class="beside"><AnswerTools {question} /></span>{/if}
  </div>

  <div class="body">
    {#if folded}
      <button class="fold" onclick={() => (open = true)}>{answer ? answerText(question, answer) : 'Answer this question'}</button>
    {:else}
      {#if !compact && !open}
        {#if answer && bed.knobs.cweights !== 'off' && weight !== 1}<div class:under={shared}><QuestionWeightInput mode="display" options={WEIGHTS} selected={weight} class="mb-md" /></div>{/if}
        {#if !answer || unsaid}
          <div class="small-label mb-16 text-center" class:under={shared} class:pencil-notice={pencil && !answer && !unsaid}>
            {t(!answer && unsaid ? 'questions.answers.bothHaventAnswered' : !answer ? 'questions.answers.youHaventAnswered' : 'questions.answers.entityHasntAnswered', { entity: entities[0].shortName })}
          </div>
        {/if}
      {/if}
      {#if open || compact || answer || !unsaid}
        <div class="answer" class:pencil={pencil && answer}>
          <!-- An opened question has its choice names, wherever the shared ones are -->
          <Answer
            variant={compact || entities.length > 1 ? 'compact' : 'default'}
            {question}
            mode={answering ? 'answer' : 'display'}
            {answer}
            compare={!compact && open && bed.knobs.their === 'off' ? [] : said}
            header={!shared}
            names={names || (compared && (open || (!editable && inColumns)))}
            dots={signed && bed.knobs.comments !== 'off'}
            onShadedBg={!compact && open}
            bind:valid
            onChange={({ value }) => bed.take(question, value, valid)} />
          {#if !compact && editable && !open && start === 'tap'}
            <button
              class="tap tooltip"
              data-tip={answer ? 'Click to edit your answer' : 'Click to answer'}
              data-edit
              aria-label="{answer ? 'Edit your answer' : 'Answer'}: {question.text}"
              onclick={onEdit}></button>
          {/if}
        </div>
      {/if}
      {#if !compact && editable && !open && (start === 'button' || (!answer && unsaid))}
        <button class="btn btn-ghost link" data-edit onclick={onEdit}>{answer ? 'Change your answer' : 'Answer this question'}</button>
      {/if}
    {/if}
    {#if compared && !after && !(open && bed.knobs.their === 'off')}<div class:under={shared}><Comments {question} {entities} {signed} /></div>{/if}
    {#if answer && (compact ? answering && bed.knobs.weights === 'full' : open && bed.knobs.cweights !== 'off')}
      <div class:under={shared}><QuestionWeightInput class="mt-lg" options={WEIGHTS} selected={weight} onShadedBg={!compact} onChange={(w) => bed.setWeight(question.id, w)} /></div>
    {/if}
    {#if compact && toolsBelow && !after && !folded}<div class="tools-below" class:under={shared}><AnswerTools {question} large /></div>{/if}
    {#if !compact && open}
      <div class="actions" class:under={shared}>
        <!-- The answering flow's buttons, at the width they have there -->
        <Button
          onclick={() => bed.clear(question)}
          disabled={answer || bed.partial[question.id] ? undefined : true}
          class="transition-opacity delay-500 disabled:opacity-0"
          color="secondary"
          variant="secondary"
          iconPos="top"
          icon="close"
          text={t('questions.remove')} />
        {#if hasExtendedInfo(question)}<Button onclick={() => showInfo(question)} color="secondary" variant="secondary" iconPos="top" icon="info" text={t('common.readMore')} />{/if}
        {#if start !== 'always'}<Button onclick={onDone} color="secondary" variant="secondary" iconPos="top" icon="check" text="Done" />{/if}
      </div>
    {/if}
  </div>
</li>

<style>
  .question { padding: 10px 12px; border-top: 1px solid var(--color-base-300); }
  .question.roomy { padding-block: 20px; }
  .default { position: relative; isolation: isolate; transition: background-color 0.3s; }
  .default.open { --around: var(--color-base-300); background: var(--around); }
  @media (prefers-reduced-motion: reduce) { .default { transition: none; } }
  .head { --pin: 32px; display: flex; align-items: flex-start; margin-bottom: 8px; }
  h4 { flex: 1; min-width: 0; margin: 0; font-size: 17px; line-height: 1.21; font-weight: inherit; }
  .center h4 { font-weight: 700; text-align: center; }
  /* As much room before the text as the pin takes after it */
  .center.pinnable { padding-inline-start: var(--pin); }
  .text { display: block; width: 100%; padding-block: 4px; font-size: inherit; line-height: inherit; font-weight: inherit; text-align: inherit; }
  .pin { flex: none; width: var(--pin); min-width: 0; margin-top: -8px; justify-content: flex-end; }
  .beside { display: flex; margin: -8px -8px 0 0; }
  /* Above the inputs and the sticky names while a definition is open */
  .question:not(.in-columns) .head:has(:global([role='tooltip'])) { position: relative; z-index: 5; }
  .tag { color: var(--color-primary); margin-inline-start: 4px; }
  .body { min-width: 0; }
  .answer { position: relative; min-width: 0; }
  .answer:has(> .tap:is(:hover, :focus-visible)) { z-index: 6; }
  .tap { position: absolute; inset: -8px; z-index: 2; cursor: pointer; border-radius: 12px; }
  .tap:focus-visible { outline: 2px solid var(--color-base-content); }
  .link { display: flex; margin: 12px auto 0; min-height: 44px; }
  .actions { display: flex; justify-content: center; gap: 10px; margin-top: 20px; }
  .actions > :global(*) { width: calc((100% - 20px) / 3); }
  .fold { min-height: 44px; width: 100%; text-align: start; padding: 8px 12px; border-radius: 8px; background: var(--color-base-200); color: var(--color-primary); font-size: 15px; cursor: pointer; }
  @container (min-width: 700px) {
    .question:not(.in-columns) { display: grid; grid-template-columns: 2fr 3fr; gap: 16px; align-items: start; }
  }
</style>
