<!--@component

# Contestant app question page

Display a question for answering, or for display while answers are locked.

The open answer of a question that allows one can be written before an answer is chosen. Until one is, the page holds it, and it goes into the draft together with the answer once one is chosen: the draft never holds an open answer with no answer, which the next save of any question would store. Leaving the page while it holds one asks first, as an unsaved draft does. Save stays disabled until an answer is chosen, and while a multiple-choice selection is outside its limits or a ranking is one its bounds do not accept. It stays in the Tab order meanwhile: the sentence above it says why and is its description, and a press of it moves focus to the answer: its chosen option, its first, or, for an answer with no such input, its first enabled button.

Emptying a ranking whose answer is stored drafts the deletion of that answer. Save is then enabled and reads "Save and Return": it deletes the stored answer, after which the question counts as unanswered, and leads to the questions list. Until then the open answer of the emptied ranking is held by the page, as one written before an answer, and stored with the next ranking; Save of the deletion removes it with the answer. Emptying a ranking with no stored answer drops its draft.

The open answer of a question whose answer is stored, while its choice is not changed, is stored as it is typed, once typing pauses and when the field is left, with a status line under the field. A choice changed after that is an ordinary unsaved change: leaving asks first and Cancel drops it, while an open answer already stored stays stored. Text still pending when the page moves to another question is saved for the question it was typed for. Any other open answer goes into the draft and is stored by Save.

The Save button stores the answer and leads on: to the first opinion question that is still unanswered while one remains; once the save has answered the last unanswered one, to the entity's first incomplete task or, with none, to the entity's home; and back to the questions list after an edit of an answered question when none is unanswered. Its label says which before the save. A save that fails stays on the page, with the draft, and says so. A save refused because the entity was changed elsewhere since it was read stays too and says that instead: the store has read the entity again and kept the draft, and the next press of Save stores it; an autosaved open answer refused the same way says so in its status line, which offers a button that saves it again. When the database refused it because answers were locked after the page was opened, or a read of the lock alone after any other failure finds answers locked, the page reads its data again and shows the note that answers can no longer be edited in place of the failure. No other failure runs a load again, because a load that reruns after a fault can sign the user out or replace the page.

## Params

- `questionId`: The `Id` of the question to display.

## Settings

- `questions.showCategoryTags`: Whether to show category tags for questions.
- `contestantApp.questions.hideVideo`: Whether to hide video content for questions.
- `contestantApp.questions.hideHero`: Whether to hide hero content for questions.

## Accessibility

- The message of a save that was not stored, a failure or a refusal because the entity was changed elsewhere, is an alert, and its region is always rendered.
-->

<script lang="ts">
  import { getCustomData, log } from '@openvaa/app-shared';
  import { isEmptyValue, isPreferenceOrderQuestion } from '@openvaa/data';
  import { error } from '@sveltejs/kit';
  import { AutosaveStatus } from '#contestant/components/autosaveStatus/index.ts';
  import { NotEditableNote } from '#contestant/components/notEditableNote/index.ts';
  import { MainContent } from '#layouts/main/index.ts';
  import { AnswersLockedError } from '#lib/api/base/answersLockedError.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { ErrorMessage } from '#lib/components/errorMessage/index.ts';
  import { Hero } from '#lib/components/hero/index.ts';
  import { Input } from '#lib/components/input/index.ts';
  import { Loading } from '#lib/components/loading/index.ts';
  import { PreventNavigation } from '#lib/components/preventNavigation/index.ts';
  import { OpinionQuestionInput, QuestionBasicInfo } from '#lib/components/questions/index.ts';
  import { hasNomination, questionSaveTarget, taskStateOf } from '#lib/contestant/tasks/index.ts';
  import { createAnswerAutosave } from '#lib/contestant/utils/answerAutosave.svelte.ts';
  import { lockedAfterRefusedSave } from '#lib/contestant/utils/rereadPageData.ts';
  import { getContestantContext } from '#lib/contexts/contestant/index.ts';
  import { getLayoutContext } from '#lib/contexts/layout/index.ts';
  import { QuestionHeading } from '#lib/dynamic-components/questionHeading/index.ts';
  import { parseParams } from '#lib/routes/index.ts';
  import { goto } from '$app/navigation';
  import { page } from '$app/state';
  import type { LocalizedAnswer } from '@openvaa/app-shared';
  import type { Id } from '@openvaa/core';
  import type { AnyQuestionVariant } from '@openvaa/data';
  import type { LocalizedEntityData } from '#lib/api/base/dataWriter.type.ts';
  import type { TranslationKey } from '#types/index.ts';

  ////////////////////////////////////////////////////////////////////
  // Get contexts
  ////////////////////////////////////////////////////////////////////

  // Stable references (functions, stores, objects with internal getters): destructure-safe.
  const contestantCtx = getContestantContext();
  const { getRoute, t, userData } = contestantCtx;
  // appSettings/dataRoot are reactive accessors — read via contestantCtx.X, never destructure.
  const appSettings = $derived(contestantCtx.appSettings);
  // dataRoot is identity-stable (#version-bridge): read `contestantCtx.dataRoot.<prop>` directly in the tracking scope, never via an intermediate `$derived` alias (stale on cold entry). See CLAUDE.md "Context Destructuring Rule" and the stable-reference alias anti-pattern.
  /** The id of the question whose save was refused because the project's answers are locked. The page is kept across questions, so the refusal is held for that question alone. */
  let saveRefusedByLockFor = $state<string | undefined>();
  // Reactive accessors ($state / $derived backed): read via contestantCtx.X. Aliased through $derived for template readability — see CLAUDE.md "Context Destructuring Rule". Answers are locked for this page also when the database refused the save of its question for the lock.
  const answersLocked = $derived(contestantCtx.answersLocked || saveRefusedByLockFor === parseParams(page).questionId);
  const questionBlocks = $derived(contestantCtx.questionBlocks);
  const { pageStyles, video } = getLayoutContext();

  /** The autosave of the open answers of answered questions, which are stored as they are typed. */
  const autosave = createAnswerAutosave({ userData });

  /**
   * Whether answers are locked for a question: for every question while the project's answers are locked, and for the question whose save the database refused for the lock.
   */
  function lockedFor(questionId: Id): boolean {
    return contestantCtx.answersLocked || saveRefusedByLockFor === questionId;
  }

  /**
   * Whether the open answer of a question is stored as it is typed: while answers are not locked for it, its answer value is stored, and the draft holds that same value.
   */
  function openAnswerAutosavesFor(questionId: Id): boolean {
    const stored = userData.savedEntityData?.answers?.[questionId]?.value;
    return (
      !lockedFor(questionId) &&
      !isEmptyValue(stored) &&
      JSON.stringify(stored) === JSON.stringify(userData.current?.entity.answers?.[questionId]?.value)
    );
  }

  ////////////////////////////////////////////////////////////////////
  // State variables
  ////////////////////////////////////////////////////////////////////

  let bypassPreventNavigation = $state(false);
  let errorMessage = $state<string | undefined>(undefined);
  let status = $state<ActionStatus>('loading');
  /** Whether the last save was refused because the entity was changed elsewhere since it was read. */
  let changedElsewhere = $state(false);
  // Validity surfaced by `OpinionQuestionInput`. The `{#key question.id}` remount around the input resets it per question; only the multi-choice and ranking branches ever set it false (a selection outside min/max, a ranking its bounds do not accept). ANDed into `canSubmit` so Save is gated while either is out of range.
  let answerValid = $state(true);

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
    changedElsewhere = false;
    if (!appSettings.contestantApp.questions.hideVideo && cd?.video) {
      video.load(cd.video);
    }
  });

  ////////////////////////////////////////////////////////////////////
  // Where the save leads
  ////////////////////////////////////////////////////////////////////

  /** Whether this question has no saved answer. A save changes that, so `handleSubmit` copies it into `wasUnanswered` before it saves. */
  const unanswered = $derived(contestantCtx.unansweredOpinionQuestions.some((q) => q.id === question.id));

  /**
   * Where a save would lead, for the label: asked of the entity's task state as it will be once this question's draft is saved — this question answered, and the first unanswered question the first other than this one. Nothing is decided from a draft while the saved state is not known.
   */
  const prospectiveTarget = $derived.by(() => {
    const saved = contestantCtx.taskState;
    const facts = { wasUnanswered: unanswered };
    if (!saved.known) return questionSaveTarget(saved, facts);
    const stillUnanswered = contestantCtx.unansweredOpinionQuestions.filter((q) => q.id !== question.id);
    const unansweredRequiredInfoCount = contestantCtx.unansweredRequiredInfoQuestions.length;
    // The profile is not edited on this page, so it stays as the saved state has it: one that is incomplete although every required info question is answered lacks a required name.
    const profileIncomplete = saved.tasks.some((task) => task.id === 'profile' && task.status === 'incomplete');
    return questionSaveTarget(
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
  // Check if the form is dirty or empty and define button labels
  ////////////////////////////////////////////////////////////////////

  /** Whether the draft and the saved data hold no answer to the question, which keeps Save disabled. An open answer alone is not an answer. */
  const answerMissing = $derived(isEmptyValue(userData.current?.entity.answers?.[question.id]?.value));

  /** Whether the draft deletes the stored answer of the question, as an emptied ranking drafts it. */
  const deletesStoredAnswer = $derived(
    userData.unsavedQuestionIds.includes(question.id) &&
      userData.current?.entity.answers?.[question.id] === null &&
      !isEmptyValue(userData.savedEntityData?.answers?.[question.id]?.value)
  );

  let canSubmit = $derived(status !== 'loading' && (deletesStoredAnswer || (!answerMissing && answerValid)));

  /** Whether the open answer of the question shown is stored as it is typed. */
  const openAnswerAutosaves = $derived(openAnswerAutosavesFor(question.id));

  /** An open answer written while the question has no answer, with the id of its question. The page holds it until an answer is chosen and never stages it on its own. */
  let heldOpenAnswer = $state<{ questionId: string; info: LocalizedString } | undefined>();
  /** The open answer the page holds for this question, or `null`. It reads the route rather than the question because the page's guard reads it across a route change, and the question throws on a route that names none. */
  const heldInfo = $derived(
    heldOpenAnswer?.questionId === parseParams(page).questionId ? (heldOpenAnswer?.info ?? null) : null
  );
  /** The open answer the field shows: the one the draft or the saved data holds, else the one the page holds. */
  const shownInfo = $derived(
    userData.current?.entity.answers?.[question.id]?.info ??
      (heldInfo as NonNullable<NonNullable<LocalizedEntityData['answers']>[Id]>['info']) ??
      undefined
  );
  /** Whether anything is unsaved that the autosave does not cover: a staged property, or a drafted answer other than what the autosave is storing. */
  const hasUnsavedDraft = $derived(
    userData.unsavedProperties.length > 0 || userData.unsavedQuestionIds.some((id) => !autosave.handles(id))
  );
  /** Whether leaving would lose something: an unsaved draft the autosave does not cover, or an open answer the page holds. */
  const hasUnsaved = $derived(hasUnsavedDraft || heldInfo != null);

  /** The id of the sentence beside the Save button that says why it is disabled. */
  const SAVE_REASON_ID = 'contestant-questions-save-reason';

  /** Why Save cannot store the answer, as the key of the sentence that says so, or nothing while it can. */
  const saveBlockedReason = $derived.by((): TranslationKey | undefined => {
    if (deletesStoredAnswer) return undefined;
    if (answerMissing) return 'contestantApp.questions.answerQuestionFirst';
    if (!answerValid) return 'contestantApp.questions.selectionOutOfLimits';
    return undefined;
  });

  /**
   * Move focus to the answer: its chosen option, its first, or, for an answer with no enabled input, its first enabled button.
   */
  function focusAnswer(): void {
    const inputs = document.querySelectorAll<HTMLInputElement>(
      '[data-testid="contestant-questions-answer"] input:not([disabled])'
    );
    const target =
      [...inputs].find((input) => input.checked) ??
      inputs[0] ??
      document.querySelector<HTMLButtonElement>('[data-testid="contestant-questions-answer"] button:not([disabled])');
    target?.focus();
  }

  let submitLabel = $derived.by(() => {
    if (deletesStoredAnswer) return t('common.saveAndReturn');
    if (prospectiveTarget.continues) return t('common.saveAndContinue');
    return hasUnsavedDraft ? t('common.saveAndReturn') : t('common.return');
  });

  // The label is return when loading, bc saving isn't cancellable anymore
  let cancelLabel = $derived(status === 'loading' || !hasUnsaved ? t('common.return') : t('common.cancel'));

  ////////////////////////////////////////////////////////////////////
  // Handle saving answers
  ////////////////////////////////////////////////////////////////////

  /**
   * Handle `OpinionQuestionInput` value changes.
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
    setAnswer({ value });
  }

  /**
   * The handler of the open-answer `Input` of a question. The id is fixed when `Input` reads the prop, at the keystroke, so a report flushed after the page moved on still names the question it was typed for.
   * @param questionId - The question the open answer is typed for.
   */
  function infoChangeFor(questionId: Id): (info: unknown) => void {
    return (info) => handleInfoChange(info, questionId);
  }

  /**
   * Handle an open answer typed for a question: stored as typed while the question's open answer autosaves, drafted otherwise.
   */
  function handleInfoChange(info: unknown, questionId: Id): void {
    // We can be sure of the value type but it cannot be properly typed in `Input.type`
    if (openAnswerAutosavesFor(questionId)) {
      autosave.stage(questionId, {
        ...userData.current?.entity.answers?.[questionId],
        info: info as LocalizedString
      } as LocalizedAnswer);
      return;
    }
    setAnswer({ info: info as LocalizedString, questionId });
  }

  /**
   * Merge info or value with the existing answer of a question, the question shown unless another is named.
   */
  function setAnswer({
    value,
    info,
    questionId = question.id
  }: {
    value?: unknown;
    info?: LocalizedString;
    questionId?: Id;
  }): void {
    if (lockedFor(questionId)) {
      status = 'error';
      errorMessage = t('contestantApp.common.editingNotAllowed');
      log.debug('[Contestant app question page]: setAnswer called when answersLocked');
      return;
    }
    if (value == null && info == null) {
      status = 'error';
      // Internal empty-payload guard (programmer error) — not a lock condition, so use the generic save-failure message rather than "editing not allowed".
      errorMessage = t('contestantApp.error.saveFailed');
      log.debug('[Contestant app question page]: setAnswer called with no value nor info');
      return;
    }
    const target = contestantCtx.dataRoot.getQuestion(questionId);
    const allowOpen = getCustomData(target).allowOpen;
    if (isPreferenceOrderQuestion(target) && Array.isArray(value) && value.length === 0) {
      // The open answer of an emptied ranking is held: the deletion removes the stored row with it.
      const shown =
        info ??
        (heldOpenAnswer?.questionId === questionId ? heldOpenAnswer.info : undefined) ??
        userData.current?.entity.answers?.[questionId]?.info ??
        undefined;
      heldOpenAnswer = allowOpen && !isEmptyValue(shown) ? { questionId, info: shown as LocalizedString } : undefined;
      if (isEmptyValue(userData.savedEntityData?.answers?.[questionId]?.value)) userData.resetAnswer(questionId);
      else userData.setAnswer(questionId, null);
      status = 'idle';
      return;
    }
    const answer: Partial<LocalizedAnswer> = { ...userData.current?.entity.answers?.[questionId] };
    if (value != null) answer.value = value as LocalizedAnswer['value'];
    const held = heldOpenAnswer?.questionId === questionId ? heldOpenAnswer.info : undefined;
    const openAnswer = allowOpen ? (info ?? held) : undefined;
    if (isEmptyValue(answer.value)) {
      // An open answer with no answer is held here: staged, it would be stored with no answer by the next save of any question.
      heldOpenAnswer = openAnswer ? { questionId, info: openAnswer } : undefined;
      delete answer.info;
      status = 'idle';
      if (value == null) return;
    } else {
      heldOpenAnswer = undefined;
      if (openAnswer) answer.info = openAnswer;
    }
    userData.setAnswer(questionId, answer as LocalizedAnswer);
    status = 'idle';
  }

  /**
   * Handle the submit button click.
   */
  async function handleSubmit(): Promise<void> {
    if (!canSubmit) {
      status = 'error';
      errorMessage = t('contestantApp.error.saveFailed');
      log.debug('[Contestant app question page]: handleSubmit called when canSubmit is false');
      return;
    }
    status = 'loading';
    changedElsewhere = false;
    // Read before the save: the save takes this question out of the unanswered ones, so the state read after it cannot tell.
    const wasUnanswered = unanswered;
    // A stored deletion leaves the question unanswered, where the save target would lead back to it.
    const deleted = deletesStoredAnswer;
    let refusedByLock = false;
    const result = await userData.save().catch((e) => {
      refusedByLock = e instanceof AnswersLockedError;
      log.error(`Error saving userData: ${e?.message}`);
      return undefined;
    });
    if (result?.type === 'changed') {
      // The store has read the entity again and kept the draft; the next save is made over the version it read.
      changedElsewhere = true;
      status = 'idle';
      return;
    }
    if (result?.type !== 'success') {
      // The page's data is read again only for the lock, so that every view shows it.
      const locked = await lockedAfterRefusedSave({
        refusedByLock,
        locale: contestantCtx.locale,
        logLabel: '[Contestant app question page]'
      });
      if (locked) {
        // The note says why the save was not stored, so no failure is said.
        saveRefusedByLockFor = question.id;
        status = 'idle';
        errorMessage = undefined;
        return;
      }
      status = 'error';
      errorMessage = t('contestantApp.error.saveFailed');
      return;
    }
    status = 'success';
    if (deleted) {
      // The stored row the deletion removed held the open answer too.
      heldOpenAnswer = undefined;
      goto(getRoute.current('ContestantAppQuestions'));
      return;
    }
    // The target is asked only now, of the state the save left.
    goto(getRoute.current(questionSaveTarget(contestantCtx.taskState, { wasUnanswered }).route));
  }

  /**
   * Handle cancel button click.
   */
  function handleCancel(): void {
    bypassPreventNavigation = true;
    heldOpenAnswer = undefined;
    userData.resetUnsaved({ keep: autosave.keptIds });
    goto(getRoute.current('ContestantAppQuestions')).then(() => (bypassPreventNavigation = false));
  }

  /**
   * Reset saved answers when leaving the page.
   */
  function handleNavigationConfirm(): void {
    heldOpenAnswer = undefined;
    userData.resetUnsaved({ keep: autosave.keptIds });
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
      active={() => !bypassPreventNavigation && hasUnsaved && !answersLocked}
      onConfirm={handleNavigationConfirm} />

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

          <OpinionQuestionInput
            {question}
            {answer}
            mode={answersLocked ? 'display' : 'answer'}
            onShadedBg
            warnUnmetConstraint
            bind:valid={answerValid}
            onChange={handleValueChange}
            data-testid="contestant-questions-answer" />

          <!-- Open answer -->

          {#if customData.allowOpen}
            <!-- Honor the per-question `disableMultilingual` opt-out on the
                 open-answer comment, mirroring QuestionInput.svelte:73 (which gates info-question inputs). Without this the comment always rendered the multilingual translations toggle, ignoring the
                 opt-out that info questions respect. -->
            <Input
              type={customData.disableMultilingual ? 'textarea' : 'textarea-multilingual'}
              label={t('contestantApp.questions.openAnswerPrompt')}
              value={shownInfo}
              disabled={status === 'loading'}
              locked={answersLocked}
              onShadedBg
              commitOn={openAnswerAutosaves ? 'input' : undefined}
              onChange={infoChangeFor(question.id)}
              data-testid="contestant-questions-comment"
              class="w-full" />
            {#if openAnswerAutosaves}
              <AutosaveStatus
                status={autosave.status(question.id)}
                onSaveAgain={() => autosave.saveAgain(question.id)}
                class="self-start" />
            {/if}
          {/if}

          <!-- Error message. The region is always rendered, so that a message put into it is announced. -->

          <div role="alert" data-testid="contestant-questions-save-message">
            {#if status === 'error'}
              <ErrorMessage inline message={errorMessage} class="mb-lg mt-md" />
            {:else if changedElsewhere}
              <ErrorMessage
                inline
                message={t('contestantApp.common.changedElsewhere')}
                class="mb-lg mt-md"
                data-testid="contestant-save-changed" />
            {/if}
          </div>

          <!-- Submit or cancel -->

          <div class="grid w-full justify-items-center">
            {#if !answersLocked}
              {#if saveBlockedReason}
                <p id={SAVE_REASON_ID} class="mb-md text-center" data-testid="contestant-questions-save-reason">
                  {t(saveBlockedReason)}
                </p>
              {/if}
              <Button
                text={submitLabel}
                onclick={handleSubmit}
                disabled={!canSubmit}
                disabledReasonId={saveBlockedReason ? SAVE_REASON_ID : undefined}
                onDisabledPress={focusAnswer}
                loading={status === 'loading'}
                loadingText={t('common.saving')}
                type="submit"
                id="submitButton"
                variant="main"
                icon="next"
                data-testid="contestant-questions-save" />
              <Button
                text={cancelLabel}
                onclick={handleCancel}
                color="warning"
                data-testid="contestant-questions-cancel" />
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
