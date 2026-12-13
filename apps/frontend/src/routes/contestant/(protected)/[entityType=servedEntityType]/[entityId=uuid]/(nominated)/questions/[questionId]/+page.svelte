<!--@component

# Contestant app question page

Display a question for answering, or for display while answers are locked.

A chosen answer is stored at once through the page's autosave, as on the questions list, with a status line under the answer. A multiple-choice selection is stored only while the number chosen is inside its limits, and a ranking only while its bounds accept it. The open answer of a question that allows one is stored as it is typed, once typing pauses and when the field is left, while the question has an answer. Text still pending when the page moves to another question is stored for the question it was typed for. An open answer written before an answer is chosen is held by the page and stored with the answer once one is: nothing ever stores an open answer with no answer. Leaving the page while it holds such an open answer, or a multiple-choice selection or ranking outside its limits, asks first, and Cancel drops either.

Emptying a ranking whose answer is stored deletes that answer at once, after which the question counts as unanswered, and the main button reads Return and leads to the questions list. The open answer of the emptied ranking is held by the page, as one written before an answer, and stored with the next ranking; the main button drops it with the deleted answer, so it leads on without asking. Emptying a ranking with no stored answer drops its draft.

The main button only leads on: to the first opinion question that is still unanswered while one remains; once this question has answered the last unanswered one, to the entity's first incomplete task or, with none, to the entity's home; and back to the questions list after an edit of an answered question when none is unanswered. Its label says which, Continue or Return. A press of it first reads the entity's data again, showing that it is loading, and leads where that data says, so that a nomination removed elsewhere meanwhile leads to the entity's home. A navigation that begins while it reads, through a link, the browser's history or a redirect of the load, wins: the main button then leads nowhere. It stays disabled until an answer is chosen, and while a multiple-choice selection is outside its limits or a ranking is one its bounds do not accept, unless the page has just deleted the question's answer. It stays in the Tab order meanwhile: the sentence above it says why and is its description, and a press of it moves focus to the answer: its chosen option, its first, or, for a ranking, the ranking's first unranked choice.

Beside the main button, Cancel drops what the page holds unstored and returns to the questions list. It is disabled while the main button reads the entity's data. With nothing held, it is a Return to the list while the main button leads on, and it is not shown while the main button itself returns to the list.

A write refused because the entity was changed elsewhere since it was read says so in the status line, which offers a button that saves it again. When a write is not stored and the database refused it because answers were locked after the page was opened, or a read of the lock alone after any other failure finds answers locked, the page reads its data again and shows the note that answers can no longer be edited for the question. No other failure runs a load again, because a load that reruns after a fault can sign the user out or replace the page.

## Params

- `questionId`: The `Id` of the question to display.

## Settings

- `questions.showCategoryTags`: Whether to show category tags for questions.
- `contestantApp.questions.hideVideo`: Whether to hide video content for questions.
- `contestantApp.questions.hideHero`: Whether to hide hero content for questions.

## Tracking events

- `contestantAnswer_saved`: Sent with `from` `question` each time a write of an answer or an open answer is stored. The tracking service sends nothing while an administrator acts as the entity.

## Accessibility

- The message of an edit the page refuses is an alert, and its region is always rendered.
- The status line of the answer's autosave is a polite live region that is always rendered.
-->

<script lang="ts">
  import { getCustomData, log } from '@openvaa/app-shared';
  import { isEmptyValue, isPreferenceOrderQuestion } from '@openvaa/data';
  import { error } from '@sveltejs/kit';
  import { onDestroy } from 'svelte';
  import { AutosaveStatus } from '#contestant/components/autosaveStatus/index.ts';
  import { NotEditableNote } from '#contestant/components/notEditableNote/index.ts';
  import { MainContent } from '#layouts/main/index.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { ErrorMessage } from '#lib/components/errorMessage/index.ts';
  import { Hero } from '#lib/components/hero/index.ts';
  import { Input } from '#lib/components/input/index.ts';
  import { Loading } from '#lib/components/loading/index.ts';
  import { PreventNavigation } from '#lib/components/preventNavigation/index.ts';
  import { OpinionQuestionInput, QuestionBasicInfo } from '#lib/components/questions/index.ts';
  import { hasNomination, questionContinueTarget, taskStateOf } from '#lib/contestant/tasks/index.ts';
  import { createAnswerAutosave, createOpinionAnswerStager } from '#lib/contestant/utils/answerAutosave.svelte.ts';
  import { getEntityRefresh } from '#lib/contestant/utils/entityRefresh.ts';
  import { lockedAfterRefusedSave } from '#lib/contestant/utils/rereadPageData.ts';
  import { getContestantContext } from '#lib/contexts/contestant/index.ts';
  import { getLayoutContext } from '#lib/contexts/layout/index.ts';
  import { QuestionHeading } from '#lib/dynamic-components/questionHeading/index.ts';
  import { parseParams } from '#lib/routes/index.ts';
  import { beforeNavigate, goto } from '$app/navigation';
  import { page } from '$app/state';
  import type { Id } from '@openvaa/core';
  import type { AnyQuestionVariant } from '@openvaa/data';
  import type { TranslationKey } from '#types/index.ts';

  ////////////////////////////////////////////////////////////////////
  // Get contexts
  ////////////////////////////////////////////////////////////////////

  // Stable references (functions, stores, objects with internal getters): destructure-safe.
  const contestantCtx = getContestantContext();
  const { getRoute, t, track, userData } = contestantCtx;
  // appSettings/dataRoot are reactive accessors — read via contestantCtx.X, never destructure.
  const appSettings = $derived(contestantCtx.appSettings);
  // dataRoot is identity-stable (#version-bridge): read `contestantCtx.dataRoot.<prop>` directly in the tracking scope, never via an intermediate `$derived` alias (stale on cold entry). See CLAUDE.md "Context Destructuring Rule" and the stable-reference alias anti-pattern.
  /** The id of the question whose write was not stored and after which answers were found locked. The page is kept across questions, so the refusal is held for that question alone. */
  let saveRefusedByLockFor = $state<string | undefined>();
  // Reactive accessors ($state / $derived backed): read via contestantCtx.X. Aliased through $derived for template readability — see CLAUDE.md "Context Destructuring Rule". Answers are locked for this page also when a write of its question was refused for the lock.
  const answersLocked = $derived(contestantCtx.answersLocked || saveRefusedByLockFor === parseParams(page).questionId);
  const questionBlocks = $derived(contestantCtx.questionBlocks);
  const { pageStyles, video } = getLayoutContext();
  const refreshEntity = getEntityRefresh();

  /**
   * Report a stored write.
   */
  function handleSaved(): void {
    track('contestantAnswer_saved', { from: 'question' });
  }

  /** The autosave every answer of the page is stored through, one question at a time. */
  const autosave = createAnswerAutosave({ userData, onFailed: handleFailedWrite, onSaved: handleSaved });

  /** What the page holds back from the autosave: an open answer written before the answer or kept from a deleted ranking, and a selection or ranking outside its limits. */
  const stager = createOpinionAnswerStager(autosave, userData);

  /**
   * Whether answers are locked for a question: for every question while the project's answers are locked, and for the question whose write was refused for the lock.
   */
  function lockedFor(questionId: Id): boolean {
    return contestantCtx.answersLocked || saveRefusedByLockFor === questionId;
  }

  /**
   * After a write that was not stored, ask whether answers are locked, and show the lock for the question if they are.
   */
  async function handleFailedWrite(questionId: Id, details: { refusedByLock: boolean }): Promise<void> {
    const locked = await lockedAfterRefusedSave({
      refusedByLock: details.refusedByLock,
      locale: contestantCtx.locale,
      logLabel: '[Contestant app question page]'
    });
    if (locked) saveRefusedByLockFor = questionId;
  }

  ////////////////////////////////////////////////////////////////////
  // State variables
  ////////////////////////////////////////////////////////////////////

  let bypassPreventNavigation = $state(false);
  let errorMessage = $state<string | undefined>(undefined);
  let status = $state<'idle' | 'error'>('idle');
  // Validity surfaced by `OpinionQuestionInput`. The `{#key question.id}` remount around the input resets it per question; only the multi-choice and ranking branches ever set it false (a selection outside min/max, a ranking its bounds do not accept). ANDed into `canContinue` so the main button is gated while either is out of range.
  let answerValid = $state(true);
  /** The element around the answer input, in which `focusAnswer` looks for the answer's controls. */
  let answerArea = $state<HTMLElement>();
  /** Whether the main button is reading the entity's data again before it leads on. */
  let leading = $state(false);
  /** Whether the page has been torn down, as it is when a refresh of the entity's data redirected elsewhere. */
  let destroyed = false;
  onDestroy(() => (destroyed = true));
  /** Whether the main button is waiting for the entity's data to be read again, and whether a navigation began meanwhile. Its own navigation follows the read, so it never counts. */
  let refreshing = false;
  let navigatedWhileRefreshing = false;
  beforeNavigate(() => {
    if (refreshing) navigatedWhileRefreshing = true;
  });

  ////////////////////////////////////////////////////////////////////
  // Get the current question
  ////////////////////////////////////////////////////////////////////

  let questionData = $derived.by(() => {
    const questionId = parseParams(page).questionId;
    if (!questionId) error(500, 'No questionId provided.');
    try {
      const q = contestantCtx.dataRoot.getQuestion(questionId);
      const cd = getCustomData(q);
      return { question: q, customData: cd };
    } catch {
      error(404, `Question with id ${questionId} not found.`);
    }
  });

  let question = $derived(questionData!.question);

  $effect(() => {
    const cd = questionData!.customData;
    status = 'idle';
    if (!appSettings.contestantApp.questions.hideVideo && cd?.video) {
      video.load(cd.video);
    }
  });

  ////////////////////////////////////////////////////////////////////
  // Where the main button leads
  ////////////////////////////////////////////////////////////////////

  /** The questions answered on this page that had no stored answer before, by id. Storing the answer takes a question out of the unanswered ones, so this keeps what the page read before. */
  let answeredHere = $state.raw<Record<Id, true>>({});
  /** The questions whose stored answer was deleted on this page, as emptying a ranking deletes it, by id. */
  let deletedHere = $state.raw<Record<Id, true>>({});

  /** Whether this question had no stored answer before it was answered on this page. */
  const wasUnanswered = $derived(
    !!answeredHere[question.id] || contestantCtx.unansweredOpinionQuestions.some((q) => q.id === question.id)
  );

  /**
   * Where the main button leads: asked of the entity's task state as it is once this question's answer is stored — this question answered, and the first unanswered question the first other than this one — so that the target does not wait for a running write. Nothing is decided from the answer while the stored state is not known.
   */
  const prospectiveTarget = $derived.by(() => {
    const saved = contestantCtx.taskState;
    const facts = { wasUnanswered, deletesAnswer: deletesStoredAnswer };
    if (!saved.known) return questionContinueTarget(saved, facts);
    const stillUnanswered = contestantCtx.unansweredOpinionQuestions.filter((q) => q.id !== question.id);
    const unansweredRequiredInfoCount = contestantCtx.unansweredRequiredInfoQuestions.length;
    // The profile is not edited on this page, so it stays as the saved state has it: one that is incomplete although every required info question is answered lacks a required name.
    const profileIncomplete = saved.tasks.some((task) => task.id === 'profile' && task.status === 'incomplete');
    return questionContinueTarget(
      taskStateOf({
        // A known state is one whose entity is known and, where the entity has a nomination, whose question lists are loaded.
        entityKnown: true,
        hasNomination: hasNomination(contestantCtx.nominations),
        nominationEntryOffered: contestantCtx.nominationEntryOffered,
        questionsReady: true,
        unansweredRequiredInfoCount,
        requiredNameMissing: profileIncomplete && unansweredRequiredInfoCount === 0,
        opinionCount: contestantCtx.opinionQuestions.length,
        unansweredOpinionCount: stillUnanswered.length,
        firstUnansweredOpinionId: stillUnanswered[0]?.id
      }),
      facts
    );
  });

  ////////////////////////////////////////////////////////////////////
  // What the page holds unstored, and the button labels
  ////////////////////////////////////////////////////////////////////

  /** Whether the question has no answer, which keeps the main button disabled. An open answer alone is not an answer. */
  const answerMissing = $derived(isEmptyValue(userData.current?.entity.answers?.[question.id]?.value));

  /** Whether the answer the question had was deleted on this page, as emptying a ranking deletes it, and the question has none since. */
  const deletesStoredAnswer = $derived(!!deletedHere[question.id] && answerMissing);

  const canContinue = $derived(deletesStoredAnswer || (!answerMissing && answerValid));

  /** Whether the page holds something unstored for the question of the route: an open answer written before the answer, or a selection outside its limits. It reads the route rather than the question because the page's guard reads it across a route change, and the question throws on a route that names none. */
  const holdsUnstored = $derived.by(() => {
    const questionId = parseParams(page).questionId;
    if (questionId == null) return false;
    return stager.holds(questionId);
  });

  /** The id of the sentence beside the main button that says why it is disabled. */
  const CONTINUE_REASON_ID = 'contestant-questions-save-reason';

  /** Why the main button cannot lead on, as the key of the sentence that says so, or nothing while it can. */
  const continueBlockedReason = $derived.by((): TranslationKey | undefined => {
    if (deletesStoredAnswer) return undefined;
    if (answerMissing) return 'contestantApp.questions.answerQuestionFirst';
    if (!answerValid)
      return isPreferenceOrderQuestion(question)
        ? 'contestantApp.questions.rankingOutOfLimits'
        : 'contestantApp.questions.selectionOutOfLimits';
    return undefined;
  });

  /** The answer's input, through which focus moves to a ranking. */
  let answerInput = $state<OpinionQuestionInput>();

  /**
   * Move focus to the answer: its chosen option, its first, or, for a ranking, the ranking's first unranked choice.
   */
  function focusAnswer(): void {
    if (isPreferenceOrderQuestion(question)) {
      answerInput?.focus();
      return;
    }
    const inputs = [...(answerArea?.querySelectorAll<HTMLInputElement>('input:not([disabled])') ?? [])];
    (inputs.find((input) => input.checked) ?? inputs[0])?.focus();
  }

  const continueLabel = $derived(prospectiveTarget.continues ? t('common.continue') : t('common.return'));

  const cancelLabel = $derived(holdsUnstored ? t('common.cancel') : t('common.return'));

  ////////////////////////////////////////////////////////////////////
  // Storing answers
  ////////////////////////////////////////////////////////////////////

  /**
   * Say that an edit was refused because answers are locked for the question.
   */
  function refuseLocked(): void {
    status = 'error';
    errorMessage = t('contestantApp.common.editingNotAllowed');
    log.debug('[Contestant app question page]: an answer was changed while answers are locked');
  }

  /**
   * Store an answer chosen in `OpinionQuestionInput`, with an open answer the page holds for it. A multiple-choice selection or ranking outside its limits is not stored, and an emptied ranking deletes the stored answer.
   */
  function handleValueChange({
    value,
    question: inputQuestion
  }: {
    value: unknown;
    question: AnyQuestionVariant;
  }): void {
    if (inputQuestion.id !== question.id) {
      status = 'error';
      errorMessage = undefined;
      log.debug('handleValueChange: questionId mismatch');
      return;
    }
    if (lockedFor(question.id)) return refuseLocked();
    const wasUnansweredBefore = contestantCtx.unansweredOpinionQuestions.some((q) => q.id === question.id);
    const deletes = isPreferenceOrderQuestion(inputQuestion) && Array.isArray(value) && value.length === 0;
    if (!deletes && deletedHere[question.id]) {
      const { [question.id]: _answered, ...rest } = deletedHere;
      deletedHere = rest;
    }
    if (!stager.stageValue(inputQuestion, value)) return;
    if (deletes) deletedHere = { ...deletedHere, [question.id]: true };
    else if (wasUnansweredBefore) answeredHere = { ...answeredHere, [question.id]: true };
    status = 'idle';
  }

  /**
   * The handler of the open-answer `Input` of a question. The id is fixed when `Input` reads the prop, at the keystroke, so a report flushed after the page moved on still names the question it was typed for.
   * @param questionId - The question the open answer is typed for.
   */
  function infoChangeFor(questionId: Id): (info: unknown) => void {
    return (info) => handleInfoChange(info, questionId);
  }

  /**
   * Store an open answer as it is typed, or hold it while the question has no answer.
   */
  function handleInfoChange(info: unknown, questionId: Id): void {
    if (lockedFor(questionId)) return refuseLocked();
    // We can be sure of the value type but it cannot be properly typed in `Input.type`
    stager.stageInfo(questionId, info as LocalizedString);
  }

  /**
   * Read the entity's data again, then lead on from the question to where the main button says by that data. The refresh runs before the navigation, because an invalidation while a navigation is in flight replaces it. Nothing follows the refresh when it moved the user elsewhere, as the load of a page that needs a nomination does for an entity that lost it, or when another navigation began while it ran. When the page leads nowhere, or its navigation fails, it forgets the refresh, so the user's next move reads the data again.
   */
  async function handleContinue(): Promise<void> {
    if (!canContinue || leading) return;
    leading = true;
    const questionId = question.id;
    try {
      refreshing = true;
      navigatedWhileRefreshing = false;
      // Never rejects.
      const refreshed = await refreshEntity();
      refreshing = false;
      // The refresh gives up without a word when a navigation begins while it loads, and the page and its params change only once that navigation completes, so the flag is what tells that one began.
      if (destroyed || navigatedWhileRefreshing || parseParams(page).questionId !== questionId) {
        refreshed.forget();
        return;
      }
      // The open answer held from a deleted ranking goes with the deleted answer, so leading on does not ask about it.
      if (deletesStoredAnswer) stager.drop();
      await goto(getRoute.current(prospectiveTarget.route)).catch((e) => {
        refreshed.forget();
        log.error(`[Contestant app question page] Error leading on from the question: ${(e as Error)?.message}`);
      });
    } finally {
      leading = false;
    }
  }

  /**
   * Drop what the page holds unstored and return to the questions list.
   */
  function handleCancel(): void {
    bypassPreventNavigation = true;
    stager.drop();
    goto(getRoute.current('ContestantAppQuestions')).then(() => (bypassPreventNavigation = false));
  }

  ////////////////////////////////////////////////////////////////////
  // Styling
  ////////////////////////////////////////////////////////////////////

  pageStyles.use({ drawer: { background: 'bg-base-200' } });
</script>

{#if question}
  {@const { info, text } = question}
  {@const customData = getCustomData(question)}
  {@const answer = userData.current?.entity.answers?.[question.id]}

  <!-- {#key}: keep — remount drops in-progress draft state from the prior question (form input refs, OpinionQuestionInput internal $state) when the URL navigates question N → N+1. Without it, draft state from the prior question would leak into the next form on navigation. -->
  {#key question.id}
    <PreventNavigation
      active={() => !bypassPreventNavigation && holdsUnstored && !answersLocked}
      onConfirm={() => stager.drop()} />

    <MainContent title={text}>
      {#snippet note()}
        {#if answersLocked}
          <NotEditableNote reason="answersLocked" data-testid="contestant-answers-locked-warning" />
        {/if}
      {/snippet}

      {#snippet hero()}
        <figure role="presentation" data-testid="contestant-questions-hero" style="view-transition-name: question-hero">
          {#if !appSettings.contestantApp.questions.hideHero && customData?.hero}
            <Hero content={customData.hero} />
          {/if}
        </figure>
      {/snippet}

      {#snippet heading()}
        <QuestionHeading
          {question}
          {questionBlocks}
          onShadedBg
          data-focus-on-nav
          tabindex={-1}
          style="view-transition-name: question-heading" />
      {/snippet}

      {#if !(appSettings.contestantApp.questions.hideVideo && customData.video) && info && info !== ''}
        <QuestionBasicInfo {info} />
      {/if}

      {#snippet primaryActions()}
        <div class="gap-lg grid w-full justify-items-center">
          <!-- Question answer proper -->

          <!-- bind: keep — answerArea is $state(); focusAnswer looks for the answer's controls inside it -->
          <div bind:this={answerArea} class="contents">
            <OpinionQuestionInput
              {question}
              {answer}
              mode={answersLocked ? 'display' : 'answer'}
              onShadedBg
              warnUnmetConstraint
              bind:valid={answerValid}
              bind:this={answerInput}
              onChange={handleValueChange}
              data-testid="contestant-questions-answer" />
          </div>

          <!-- Open answer -->

          {#if customData.allowOpen}
            <!-- Honor the per-question `disableMultilingual` opt-out on the open-answer comment, as `QuestionInput` does for info-question inputs. -->
            <Input
              type={customData.disableMultilingual ? 'textarea' : 'textarea-multilingual'}
              label={t('contestantApp.questions.openAnswerPrompt')}
              value={answer?.info ?? (stager.heldInfo(question.id) as NonNullable<typeof answer>['info'])}
              locked={answersLocked}
              onShadedBg
              commitOn="input"
              onChange={infoChangeFor(question.id)}
              data-testid="contestant-questions-comment"
              class="w-full" />
          {/if}

          {#if !answersLocked}
            <AutosaveStatus
              status={autosave.status(question.id)}
              onSaveAgain={() => autosave.saveAgain(question.id)}
              class="self-start" />
          {/if}

          <!-- Error message. The region is always rendered, so that a message put into it is announced. -->

          <div role="alert" data-testid="contestant-questions-save-message">
            {#if status === 'error'}
              <ErrorMessage inline message={errorMessage} class="mb-lg mt-md" />
            {/if}
          </div>

          <!-- Lead on or cancel -->

          <div class="grid w-full justify-items-center">
            {#if !answersLocked}
              {#if continueBlockedReason}
                <p id={CONTINUE_REASON_ID} class="mb-md text-center" data-testid="contestant-questions-save-reason">
                  {t(continueBlockedReason)}
                </p>
              {/if}
              <Button
                text={continueLabel}
                onclick={handleContinue}
                disabled={!canContinue}
                loading={leading}
                disabledReasonId={continueBlockedReason ? CONTINUE_REASON_ID : undefined}
                onDisabledPress={focusAnswer}
                variant="main"
                icon="next"
                data-testid="contestant-questions-save" />
              {#if holdsUnstored || prospectiveTarget.continues}
                <Button
                  text={cancelLabel}
                  onclick={handleCancel}
                  disabled={leading}
                  color="warning"
                  data-testid="contestant-questions-cancel" />
              {/if}
            {:else}
              <Button
                text={t('common.return')}
                href={getRoute.current('ContestantAppQuestions')}
                variant="main"
                data-testid="contestant-questions-return" />
            {/if}
          </div>
        </div>
      {/snippet}
    </MainContent>
  {/key}
{:else}
  <Loading class="mt-lg" />
{/if}
