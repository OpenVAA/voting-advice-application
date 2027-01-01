<!--@component

# Answer editor

The voter's answers to all opinion questions of an election and an entity type, open for editing below the best matches, which follow each change. It is the content of the drawer that `resultsAnswerEditor` opens over the results. On a wide screen the results are beside it, and the best matches are left out.

The questions can be searched by their text and narrowed to those without an answer, and all answers cleared, after a question. While a search is on, they stand under no headings, so that none it finds is hidden in a folded category.

On a phone the grip drags the drawer down to one question at a time, so that the results show behind it, and from there down to close it. Pressing the grip switches between one question and all.

### Dynamic component

Accesses `VoterContext`.

### Properties

- `electionId`: The election whose questions and best matches to show.
- `entityType`: The entity type whose questions and best matches to show.
- `shape`: The shape of the drawer the editor is in.
- `onShape`: Called with the shape the user asks for.
- `onClose`: Called when the user drags the smallest shape down.

### Settings

- `answerEditing.showResultsPreview`: Whether the best matches are shown where the results are not beside the editor.
- `matching.minimumAnswers`: The number of answers from which they are.

### Tracking events

- `results_ranked_entity`: Dispatched when one of the best matches is opened.

### Accessibility

- The grip is a button, so nothing depends on dragging.
- The position among the questions is announced, and so is the message of an empty list or the number of questions a search finds. The changes in the ranking are not.
- When `Previous` or `Next` becomes disabled by its own press, the focus moves to the other.

### Usage

```svelte
const editor = resultsAnswerEditor();
if (editor.isAvailable) editor.open();
```
-->

<script lang="ts">
  import { tick } from 'svelte';
  import { Button } from '#lib/components/button/index.ts';
  import { TextEntityFilter } from '#lib/components/entityFilters/text/index.ts';
  import { drawerHost } from '#lib/components/modal/drawerHost/index.ts';
  import { getVoterContext } from '#lib/contexts/voter/index.ts';
  import { ClearAnswersModal } from '#lib/dynamic-components/clearAnswers/index.ts';
  import { openEntityDrawer } from '#lib/dynamic-components/entityDetails/index.ts';
  import { listStatus } from '#lib/dynamic-components/entityList/index.ts';
  import { OpinionQuestionList } from '#lib/dynamic-components/opinionQuestions/index.ts';
  import { TopMatches } from '#lib/dynamic-components/resultsPreview/index.ts';
  import { unwrapEntity } from '#lib/utils/entities.ts';
  import { currentMatch, topMatches } from '#lib/utils/matches.ts';
  import { categoriesDisplay } from '#lib/utils/questions/index.ts';
  import { textSearch } from '#lib/utils/textSearch.svelte.ts';
  import type { Id } from '@openvaa/core';
  import type { AnyQuestionVariant } from '@openvaa/data';
  import type { AnswerEditorProps } from './AnswerEditor.type';

  let { electionId, entityType, shape, onShape, onClose }: AnswerEditorProps = $props();

  const NUM_MATCHES = 5;

  const voterCtx = getVoterContext();
  const { answers, pinnedQuestions, questionWeights, t, track } = voterCtx;

  let root = $state<HTMLElement>();
  let headHeight = $state(0);

  /** Whether the results are in view beside the editor. */
  const isColumn = $derived(drawerHost.hasRoom);

  ////////////////////////////////////////////////////////////////////
  // Questions
  ////////////////////////////////////////////////////////////////////

  const questions = $derived(voterCtx.getOpinionQuestions(electionId, entityType));
  const numAnswered = $derived(questions.filter(isAnswered).length);

  /** The questions without an answer when the voter asked for them alone, so that none goes away as it is answered. */
  let unansweredIds = $state.raw<ReadonlyArray<Id>>();

  const search = textSearch({ getLocale: () => voterCtx.locale });

  const listed = $derived(
    questions.filter(
      (question) =>
        (!unansweredIds || unansweredIds.includes(question.id) || !isAnswered(question)) &&
        (search.filter?.testValue(question.text) ?? true)
    )
  );
  const isSearching = $derived(!!search.filter?.include);
  const status = $derived.by(() => {
    if (isSearching) return listStatus({ numItems: questions.length, numShown: listed.length, hasFilters: false, t });
    return listed.length ? undefined : t('questions.editing.allAnswered');
  });
  const categories = $derived(
    categoriesDisplay({ showCategories: voterCtx.appSettings.questions.showCategoryTags, isSearching })
  );

  function isAnswered(question: AnyQuestionVariant): boolean {
    return question.isAnswered(answers.answers[question.id]);
  }

  function toggleUnanswered(): void {
    unansweredIds = unansweredIds ? undefined : questions.filter((q) => !isAnswered(q)).map(({ id }) => id);
  }

  let clearModal = $state<ClearAnswersModal>();

  ////////////////////////////////////////////////////////////////////
  // Best matches
  ////////////////////////////////////////////////////////////////////

  const numMissing = $derived(
    voterCtx.appSettings.matching.minimumAnswers - (voterCtx.getMatchAnswerCount(electionId, entityType) ?? 0)
  );
  const top = $derived(
    !isColumn && voterCtx.voterTools.previewWhileEditing && numMissing <= 0
      ? topMatches(voterCtx.getMatches(electionId, entityType) ?? [], NUM_MATCHES, voterCtx.locale)
      : []
  );

  let openedEntity = $state.raw<MaybeWrappedEntityVariant>();

  openEntityDrawer(
    () => openedEntity && currentMatch(voterCtx.matches, openedEntity),
    () => (openedEntity = undefined),
    {
      testId: 'answer-editor-entity-drawer',
      excludeTabs: ['children'],
      linkParent: false,
      closeOnNavigation: true,
      over: true
    }
  );

  function openEntity(entity: MaybeWrappedEntityVariant): void {
    const { entity: naked, match } = unwrapEntity(entity);
    if (match) track('results_ranked_entity', { entityType: naked.type, score: match.score });
    openedEntity = entity;
  }

  ////////////////////////////////////////////////////////////////////
  // One question at a time
  ////////////////////////////////////////////////////////////////////

  /** How far, in pixels, the grip is dragged to change the shape. */
  const DRAG = { down: 70, up: -50 };
  /** How far the panel follows a drag upwards. */
  const MAX_UP = -40;

  const isOne = $derived(shape.size === 'content' && !isColumn);
  let currentId = $state<Id>();
  const currentIndex = $derived(
    Math.max(
      0,
      listed.findIndex(({ id }) => id === currentId)
    )
  );
  const current = $derived(listed[currentIndex]);

  let stepButtons = $state<HTMLElement>();

  /** Shows the next or the previous question, and keeps the focus on a button that can be pressed. */
  async function step(by: 1 | -1): Promise<void> {
    currentId = listed[currentIndex + by].id;
    await tick();
    if (currentIndex === 0 || currentIndex === listed.length - 1)
      stepButtons?.querySelector<HTMLElement>('button:enabled')?.focus();
  }

  let dragStart: number | undefined;
  let wasDragged = false;

  function shrink(): void {
    // The first question below the head
    const top = (root?.getBoundingClientRect().top ?? 0) + (root?.parentElement?.scrollTop ?? 0) + headHeight;
    currentId = [...(root?.querySelectorAll<HTMLElement>('[data-question]') ?? [])].find(
      (element) => (element.firstElementChild?.getBoundingClientRect().bottom ?? 0) > top
    )?.dataset.question;
    onShape({ size: 'content' });
  }

  function grow(): void {
    const id = current?.id;
    onShape({});
    if (id)
      void tick().then(() =>
        root
          ?.querySelector(`[data-question="${CSS.escape(id)}"]`)
          ?.firstElementChild?.scrollIntoView({ block: 'center' })
      );
  }

  function startDrag(event: PointerEvent & { currentTarget: HTMLElement }): void {
    dragStart = event.clientY;
    wasDragged = false;
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function drag({ clientY }: PointerEvent): void {
    if (dragStart === undefined) return;
    const offset = clientY - dragStart;
    if (Math.abs(offset) > 6) wasDragged = true;
    if (wasDragged) onShape({ ...shape, offset: Math.max(offset, isOne ? MAX_UP : 0) });
  }

  function endDrag({ clientY }: PointerEvent): void {
    if (dragStart === undefined) return;
    const offset = clientY - dragStart;
    dragStart = undefined;
    if (!wasDragged) return;
    if (offset > DRAG.down) {
      if (isOne) onClose();
      else shrink();
    } else if (offset < DRAG.up && isOne) grow();
    else onShape({ ...shape, offset: 0 });
  }

  function pressGrip(): void {
    // The click that ends a drag
    if (wasDragged) wasDragged = false;
    else if (isOne) grow();
    else shrink();
  }
</script>

<div bind:this={root} style:--table-top="{headHeight}px" data-testid="answer-editor">
  <div bind:clientHeight={headHeight} class="bg-base-100 sticky top-0 z-10 rounded-t-lg">
    {#if listed.length && !isColumn}
      <button
        type="button"
        aria-label={isOne ? t('questions.editing.showAll') : t('questions.editing.showOne')}
        data-testid="answer-editor-grip"
        class={[
          'focus-visible:outline-base-content grid h-32 w-full cursor-grab touch-none place-items-center rounded-t-lg focus-visible:outline-2 focus-visible:-outline-offset-2',
          !isOne && 'match-w-xl:hidden'
        ]}
        onpointerdown={startDrag}
        onpointermove={drag}
        onpointerup={endDrag}
        onpointercancel={endDrag}
        onclick={pressGrip}>
        <span class="bg-secondary h-4 w-48 rounded-full"></span>
      </button>
    {/if}
    {#if voterCtx.voterTools.previewWhileEditing && !isOne && !isColumn}
      {#if numMissing > 0}
        <p class="text-secondary p-md m-0 text-center" data-testid="answer-editor-answer-more">
          {t('questions.resultsPreview.answerMore', { numQuestions: numMissing })}
        </p>
      {:else if top.length}
        <TopMatches
          matches={top}
          layout="row"
          onOpenEntity={openEntity}
          class="px-4 pt-4"
          aria-label={t('questions.resultsPreview.title')}
          data-testid="answer-editor-top-matches">
          {#snippet caption(match)}
            {@const party = unwrapEntity(match).nomination?.parentNomination?.entity}
            {#if party}
              <span aria-hidden="true" class="text-secondary max-w-full truncate text-xs">{party.shortName}</span>
            {/if}
          {/snippet}
        </TopMatches>
      {/if}
    {/if}
    <div class={['gap-sm flex min-h-48 items-center ps-12', isColumn ? 'pe-48' : 'pe-4']}>
      <h2 class="m-0 grow text-start text-base font-bold">
        {t('questions.editing.title')}
        <span class="text-secondary text-sm font-normal whitespace-nowrap" data-testid="answer-editor-progress"
          >{t('questions.editing.progress', { numAnswered, numQuestions: questions.length })}</span>
      </h2>
      {#if !isOne}
        <Button
          onclick={() => clearModal?.openModal()}
          text={t('questions.editing.clearAll')}
          color="warning"
          class="shrink-0"
          data-testid="answer-editor-clear" />
      {/if}
    </div>
  </div>

  {#if !isOne}
    <div class="gap-x-lg flex flex-wrap items-center px-12 pb-8">
      <!-- Stays enabled while it is on, so that the voter who has answered the last question can turn it off -->
      <label
        class="gap-sm min-h-touch has-disabled:text-secondary flex cursor-pointer items-center has-disabled:cursor-not-allowed">
        <input
          type="checkbox"
          class="checkbox checkbox-primary checkbox-sm"
          checked={!!unansweredIds}
          disabled={!unansweredIds && numAnswered === questions.length}
          onchange={toggleUnanswered}
          data-testid="answer-editor-unanswered" />
        {t('questions.editing.unansweredOnly')}
      </label>
      {#if search.filter}
        <TextEntityFilter
          filter={search.filter}
          label={t('questions.editing.search')}
          placeholder={t('entityList.controls.searchPlaceholder')}
          {status}
          variant="discrete"
          class="min-w-[10rem] flex-1"
          data-testid="answer-editor-search" />
      {/if}
    </div>
  {/if}

  {#if status && !(isOne && listed.length)}
    <p class="text-secondary p-md m-0 text-center" data-testid="answer-editor-status">{status}</p>
  {/if}
  {#if listed.length && isOne}
    {#key current.id}
      <OpinionQuestionList questions={[current]} {answers} {questionWeights} variant="compact" editable />
    {/key}
    <div bind:this={stepButtons} class="gap-sm flex items-center justify-center px-12 pt-4">
      <Button
        text={t('questions.previous')}
        variant="icon"
        icon="previous"
        disabled={currentIndex === 0}
        onclick={() => step(-1)}
        data-testid="answer-editor-previous" />
      <span class="text-sm" aria-live="polite">
        {t('questions.editing.position', { position: currentIndex + 1, numQuestions: listed.length })}
      </span>
      <Button
        text={t('questions.next')}
        variant="icon"
        icon="next"
        disabled={currentIndex === listed.length - 1}
        onclick={() => step(1)}
        data-testid="answer-editor-next" />
    </div>
  {:else if listed.length}
    <OpinionQuestionList
      questions={listed}
      {answers}
      {questionWeights}
      {pinnedQuestions}
      variant="compact"
      editable
      {categories} />
  {/if}
</div>

<ClearAnswersModal bind:this={clearModal} />
