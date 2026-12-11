<!--@component

# Contestant app questions page

Shows the opinion questions the entity the user edits is asked, under their categories, for answering on this page. Each question's heading leads to the question's own page, which also shows its background information.

While answers are not locked, each question shows its answering input, and a chosen answer is stored at once, one question at a time, with a status line under the question. A multiple-choice selection is stored only while the number chosen is inside its limits, and the sentence stating them is drawn in the warning colour while it is not; a ranking is stored only while its bounds accept it. Emptying a ranking deletes its stored answer at once, and the question then counts as unanswered; the open answer of a ranking that takes one is held by the page and stored with the next ranking. Under the input of a question that takes an open answer is its field: the full field while the answer holds text, otherwise a single row that grows into the full field once something is typed into it. An open answer is stored as it is typed, once typing pauses and when the field is left. One written before an answer is chosen is held by the page and stored with the answer once one is. Leaving the page while it holds such an open answer, or a multiple-choice selection outside its limits, asks first.

A write refused because the entity was changed elsewhere since it was read says so in the question's status line, which offers a button that saves it again. When a write is not stored and answers turn out to be locked, the page reads its data again and shows the note that answers can no longer be edited. While answers are locked each question shows its answer and open answer without inputs.

### Settings

- `entities.hideIfMissingAnswers`: Affects message shown. The key read is that of the selected entity's type.
- `elections.showElectionTags`: Whether a question shows the elections it is asked in.

### Accessibility

- Each question's status line is a polite live region that is always rendered. While it says that the answer is being saved or is saved it takes no room: it is aligned to the end and hangs into the space below the question, so the page does not move.
- A multiple-choice question's sentence stating how many choices it takes is the description of its group of checkboxes.
-->

<script lang="ts">
  import { getCustomData, isLocalizedString } from '@openvaa/app-shared';
  import { isEmptyValue, isMultipleChoiceQuestion, isPreferenceOrderQuestion } from '@openvaa/data';
  import { AutosaveStatus } from '#contestant/components/autosaveStatus/index.ts';
  import { NotEditableNote } from '#contestant/components/notEditableNote/index.ts';
  import { OpenAnswerField } from '#contestant/components/openAnswerField/index.ts';
  import { MainContent } from '#layouts/main/index.ts';
  import { Button } from '#lib/components/button/index.ts';
  import ElectionTag from '#lib/components/electionTag/ElectionTag.svelte';
  import { Expander } from '#lib/components/expander/index.ts';
  import { HeadingGroup, PreHeading } from '#lib/components/headingGroup/index.ts';
  import { Icon } from '#lib/components/icon/index.ts';
  import { PreventNavigation } from '#lib/components/preventNavigation/index.ts';
  import { OpinionQuestionInput, QuestionBasicInfo, QuestionOpenAnswer } from '#lib/components/questions/index.ts';
  import { SuccessMessage } from '#lib/components/successMessage/index.ts';
  import { TextDivider } from '#lib/components/textDivider/index.ts';
  import { questionsResumeRoute } from '#lib/contestant/tasks/index.ts';
  import { createAnswerAutosave } from '#lib/contestant/utils/answerAutosave.svelte.ts';
  import { isHiddenIfMissingAnswers } from '#lib/contestant/utils/hideIfMissingAnswers.ts';
  import { lockedAfterRefusedSave } from '#lib/contestant/utils/rereadPageData.ts';
  import { getContestantContext } from '#lib/contexts/contestant/index.ts';
  import { isMultiChoiceCountValid } from '#lib/utils/multiChoiceValidity.ts';
  import { getElectionsToShow } from '#lib/utils/questions/index.ts';
  import type { LocalizedAnswer } from '@openvaa/app-shared';
  import type { Id } from '@openvaa/core';
  import type { Answer, AnyQuestionVariant } from '@openvaa/data';

  ////////////////////////////////////////////////////////////////////
  // Get contexts
  ////////////////////////////////////////////////////////////////////

  // Read the reactive context getters via contestantCtx.X.
  const contestantCtx = getContestantContext();
  const { getRoute, t, translate, userData } = contestantCtx;
  // appSettings is a reactive accessor — read via contestantCtx.X, never destructure.
  const appSettings = $derived(contestantCtx.appSettings);
  /** Whether the entity being edited is hidden from voters while it has unanswered opinion questions. */
  const hiddenIfMissingAnswers = $derived(
    isHiddenIfMissingAnswers({ entityType: contestantCtx.selectedEntity?.type, appSettings })
  );

  ////////////////////////////////////////////////////////////////////
  // Choose page variant to show
  ////////////////////////////////////////////////////////////////////

  let completion = $derived<'empty' | 'partial' | 'full'>(
    contestantCtx.unansweredOpinionQuestions.length === 0
      ? 'full'
      : contestantCtx.unansweredOpinionQuestions.length === contestantCtx.opinionQuestions.length
        ? 'empty'
        : 'partial'
  );

  /** The first unanswered opinion question, where the start and continue buttons lead. Nothing while no question is unanswered or the entity's task state is not known. */
  const resumeRoute = $derived(questionsResumeRoute(contestantCtx.taskState));

  ////////////////////////////////////////////////////////////////////
  // Locking
  ////////////////////////////////////////////////////////////////////

  /** Whether a write of this page was not stored and answers were then found locked. */
  let refusedByLock = $state(false);
  const answersLocked = $derived(contestantCtx.answersLocked || refusedByLock);

  /**
   * After a write that was not stored, ask whether answers are locked, and show the lock if they are.
   */
  async function handleFailedWrite(_questionId: Id, details: { refusedByLock: boolean }): Promise<void> {
    const locked = await lockedAfterRefusedSave({
      refusedByLock: details.refusedByLock,
      locale: contestantCtx.locale,
      logLabel: '[Contestant app questions page]'
    });
    if (locked) refusedByLock = true;
  }

  ////////////////////////////////////////////////////////////////////
  // Saving answers
  ////////////////////////////////////////////////////////////////////

  /** The autosave every answer of the page is stored through, one question at a time. */
  const autosave = createAnswerAutosave({ userData, onFailed: handleFailedWrite });

  /** The open answers written before an answer was chosen, by question id. They are stored with the answer once one is chosen. Replaced whole on every change, so a held text is handed on as it was given, never as a state proxy. */
  let heldInfo = $state.raw<Record<Id, LocalizedString | string>>({});
  /** The questions whose multiple-choice selection is outside its limits, or whose ranking its bounds do not accept, and so not stored. */
  let outOfRange = $state.raw<Record<Id, true>>({});

  /** A copy of `record` without `key`. */
  function without<TValue>(record: Record<Id, TValue>, key: Id): Record<Id, TValue> {
    const { [key]: _dropped, ...rest } = record;
    return rest;
  }

  /** Whether leaving would lose something the page holds unstored. */
  const holdsUnstored = $derived(Object.keys(heldInfo).length > 0 || Object.keys(outOfRange).length > 0);

  /**
   * Store an answer chosen in a question's input, with an open answer the page holds for it. A multiple-choice selection outside its limits, or a non-empty ranking its bounds do not accept, is not stored. An emptied ranking deletes the stored answer, or one whose write is staged, and the page holds its open answer where the question takes one; with neither, its draft is dropped.
   */
  function handleValueChange({ value, question }: { value: unknown; question: AnyQuestionVariant }): void {
    if (answersLocked) return;
    if (isPreferenceOrderQuestion(question) && Array.isArray(value) && value.length === 0) {
      outOfRange = without(outOfRange, question.id);
      const stored =
        !isEmptyValue(userData.savedEntityData?.answers?.[question.id]?.value) ||
        autosave.lastStaged(question.id) !== undefined;
      if (!stored) {
        userData.resetAnswer(question.id);
        return;
      }
      const info = userData.current?.entity.answers?.[question.id]?.info ?? heldInfo[question.id];
      if (getCustomData(question).allowOpen && !isEmptyValue(info)) heldInfo = { ...heldInfo, [question.id]: info };
      autosave.stage(question.id, null);
      return;
    }
    if (isMultipleChoiceQuestion(question) && Array.isArray(value)) {
      const { minSelections, maxSelections } = getCustomData(question);
      if (
        !isMultiChoiceCountValid({
          count: value.length,
          minSelections,
          maxSelections,
          choiceCount: question.choices.length
        })
      ) {
        outOfRange = { ...outOfRange, [question.id]: true };
        return;
      }
    }
    if (isPreferenceOrderQuestion(question) && Array.isArray(value) && !question.isAnswered({ value })) {
      outOfRange = { ...outOfRange, [question.id]: true };
      return;
    }
    outOfRange = without(outOfRange, question.id);
    const answer = { ...userData.current?.entity.answers?.[question.id], value } as LocalizedAnswer;
    const held = heldInfo[question.id];
    if (held != null) {
      answer.info = held as LocalizedString;
      heldInfo = without(heldInfo, question.id);
    }
    autosave.stage(question.id, answer);
  }

  /**
   * Store an open answer as it is typed, or hold it while the question has no stored answer.
   */
  function handleInfoChange(questionId: Id, info: LocalizedString | string): void {
    if (answersLocked) return;
    const current = userData.current?.entity.answers?.[questionId];
    if (isEmptyValue(current?.value)) {
      heldInfo = { ...heldInfo, [questionId]: info };
      return;
    }
    autosave.stage(questionId, { ...current, info: info as LocalizedString } as LocalizedAnswer);
  }

  /**
   * Drop what the page holds unstored when the user confirms leaving.
   */
  function handleNavigationConfirm(): void {
    heldInfo = {};
    outOfRange = {};
  }

  ////////////////////////////////////////////////////////////////////
  // Display of locked answers
  ////////////////////////////////////////////////////////////////////

  /**
   * A utility for getting the saved answer for a given question, translating it if necessary, because the saved answers are `LocalizedAnswer`s.
   * NB. This makes answers non-reactive.
   */
  function getSavedAnswer(question: AnyQuestionVariant): Answer | undefined {
    const localizedAnswer = userData.savedEntityData?.answers?.[question.id];
    // Use the canonical emptiness predicate, not a truthiness test (which would discard a saved `false`) nor a bare null check, so this stays consistent with contestantContext's completion gating. `isEmptyValue(undefined)` is `true`, so the first clause already covers a missing `localizedAnswer`; the second is unreachable at runtime and exists only to narrow the type, since the predicate returns a plain `boolean`.
    if (isEmptyValue(localizedAnswer?.value) || localizedAnswer == null) return undefined;
    const { value, info } = localizedAnswer;
    const answer = {
      value: isLocalizedString(value) ? translate(value) : value,
      info: isLocalizedString(info) ? translate(info) : info
    };
    return question.ensureAnswer(answer);
  }
</script>

<PreventNavigation active={() => holdsUnstored && !answersLocked} onConfirm={handleNavigationConfirm} />

<MainContent title={completion === 'empty' ? t('contestantApp.questions.start') : t('contestantApp.questions.title')}>
  <!-- Tip or notification -->

  {#snippet note()}
    {#if completion === 'empty' && !answersLocked}
      <Icon name="tip" />
      {t('contestantApp.questions.tip')}
    {/if}
    {#if answersLocked}
      <NotEditableNote reason="answersLocked" data-testid="contestant-answers-locked-warning">
        {#if contestantCtx.unansweredRequiredInfoQuestions?.length !== 0 || (hiddenIfMissingAnswers && contestantCtx.unansweredOpinionQuestions?.length !== 0)}
          {t('contestantApp.common.isHiddenBecauseMissing')}
        {/if}
      </NotEditableNote>
    {:else if contestantCtx.taskState.allComplete}
      <SuccessMessage inline message={t('contestantApp.common.fullyCompleted')} />
    {/if}
  {/snippet}

  <div class="mb-lg gap-md grid justify-items-center" data-testid="contestant-questions-intro">
    {#if completion === 'empty' && !answersLocked}
      <p class="text-center">
        {t('contestantApp.questions.ingress.empty', { numQuestions: contestantCtx.opinionQuestions.length })}
      </p>
      {#if resumeRoute}
        <Button
          href={getRoute.current(resumeRoute)}
          variant="main"
          icon="next"
          text={t('contestantApp.questions.answerOneByOne')}
          data-testid="contestant-questions-start" />
        <TextDivider text={t('contestantApp.questions.orAnswerAllInOneGo')} data-testid="contestant-questions-or" />
      {/if}
    {:else}
      <p class="text-center">
        {completion === 'partial'
          ? t('contestantApp.questions.ingress.partial')
          : t('contestantApp.questions.ingress.default')}
      </p>
      {#if completion !== 'full' && !answersLocked}
        <div class="text-warning text-center" data-testid="contestant-questions-progress">
          {t('contestantApp.questions.unansweredWarning', {
            numUnansweredQuestions: contestantCtx.unansweredOpinionQuestions?.length
          })}
          {#if hiddenIfMissingAnswers}
            {t('contestantApp.common.willBeHiddenIfMissing')}
          {/if}
        </div>
        <!-- Shortcut to the first unanswered question -->
        {#if resumeRoute}
          <Button
            href={getRoute.current(resumeRoute)}
            text={t('contestantApp.questions.enterMissingAnswers')}
            variant="main"
            icon="next"
            data-testid="contestant-questions-continue" />
          <TextDivider text={t('contestantApp.questions.orAnswerAllInOneGo')} data-testid="contestant-questions-or" />
        {/if}
      {/if}
    {/if}
  </div>

  <!-- The list is outside the branches above, so that an answer stored on it never redraws it. -->
  <div class="edgetoedge-x mt-lg gap-xs grid !px-0" data-testid="contestant-questions-list">
    {#each contestantCtx.questionBlocks.blocks.filter((b) => b.length) as questions (questions[0].category.id)}
      {@const category = questions[0].category}
      <Expander
        title={category.name}
        variant="category"
        defaultExpanded={contestantCtx.unansweredOpinionQuestions.some((q) => q.category.id === category.id)}
        class="match-w-xl:rounded-md"
        data-testid="contestant-questions-category-expander">
        <div class="gap-xxl p-lg grid">
          {#each questions as question (question.id)}
            {@const elections = getElectionsToShow({ question, elections: contestantCtx.selectedElections })}
            {@const customData = getCustomData(question)}
            {@const showInfo =
              !(appSettings.contestantApp.questions.hideVideo && customData.video) &&
              !!question.info &&
              question.info !== ''}

            <div
              class="gap-lg before:border-md relative grid before:absolute before:top-[-1.8rem] before:right-0 before:left-0 before:content-[''] first:before:content-none"
              data-testid="contestant-questions-card">
              <HeadingGroup class="text-center">
                {#if appSettings.elections.showElectionTags && elections.length}
                  <PreHeading>
                    {#each elections as election}
                      <ElectionTag {election} />
                    {/each}
                  </PreHeading>
                {/if}
                <h3>
                  <a
                    href={getRoute.current({ route: 'ContestantAppQuestion', questionId: question.id })}
                    class="hover:underline focus-visible:underline"
                    data-testid="contestant-questions-card-link">{question.text}</a>
                </h3>
              </HeadingGroup>

              {#if answersLocked}
                {@const answer = getSavedAnswer(question)}
                {#if answer != null}
                  <OpinionQuestionInput {question} mode="display" {answer} />
                  {#if showInfo}
                    <QuestionBasicInfo info={question.info} />
                  {/if}
                  {#if answer.info}
                    <QuestionOpenAnswer content={answer.info} />
                  {/if}
                {/if}
              {:else}
                {@const answer = userData.current?.entity.answers?.[question.id]}
                <OpinionQuestionInput
                  {question}
                  {answer}
                  mode="answer"
                  warnUnmetConstraint
                  onChange={handleValueChange}
                  data-testid="contestant-questions-card-answer" />
                {#if showInfo}
                  <QuestionBasicInfo info={question.info} />
                {/if}
                {#if customData.allowOpen}
                  <OpenAnswerField
                    id="contestant-questions-comment-{question.id}"
                    label={t('contestantApp.questions.openAnswerPrompt')}
                    value={answer?.info ?? heldInfo[question.id]}
                    multilingual={!customData.disableMultilingual}
                    onChange={(info) => handleInfoChange(question.id, info)}
                    testId="contestant-questions-comment" />
                {/if}
                <AutosaveStatus
                  status={autosave.status(question.id)}
                  onSaveAgain={() => autosave.saveAgain(question.id)}
                  floating />
              {/if}
            </div>
          {/each}
        </div>
      </Expander>
    {/each}
  </div>

  <div class="flex w-full justify-center py-40">
    <Button
      text={t('common.home')}
      variant={completion === 'full' ? 'main' : 'prominent'}
      icon="previous"
      iconPos="left"
      href={getRoute.current('ContestantAppEntityHome')}
      data-testid="contestant-questions-home" />
  </div>
</MainContent>
