<!--@component

# Contestant app page of every opinion question

Shows every opinion question the entity the user edits is asked on one page, under its category's heading, each with its answering input, so that the questions can be answered without moving from one page to the next. Open answers are written on each question's own page.

A chosen answer is a draft until the one Save stores every drafted answer and returns to the questions list. Save is disabled while a multiple-choice selection is outside its allowed count. Cancel discards the drafts and returns; leaving the page any other way with drafts asks first. Every drafted answer counts as unsaved here, whichever page drafted it, so this page's Save stores it and its Cancel discards it.

A save that fails stays on the page, with the drafts, and says so. A save refused because the entity was changed elsewhere since it was read stays too and says that instead: the store has read the entity again and kept the drafts, and the next press of Save stores them. When the database refused it because answers were locked after the page was opened, or a read of the lock alone after any other failure finds answers locked, the page reads its data again and shows the note that answers can no longer be edited. While answers are locked the page shows the answers without inputs and a Return button.

### Settings

- `elections.showElectionTags`: Whether a question shows the elections it is asked in.

### Accessibility

- Each category is a section named by its heading.
- The message of a save that was not stored, a failure or a refusal because the entity was changed elsewhere, is an alert, and its region is always rendered.
-->

<script lang="ts">
  import { log } from '@openvaa/app-shared';
  import { NotEditableNote } from '#contestant/components/notEditableNote/index.ts';
  import { MainContent } from '#layouts/main/index.ts';
  import { AnswersLockedError } from '#lib/api/base/answersLockedError.ts';
  import { Button } from '#lib/components/button/index.ts';
  import ElectionTag from '#lib/components/electionTag/ElectionTag.svelte';
  import { ErrorMessage } from '#lib/components/errorMessage/index.ts';
  import { HeadingGroup, PreHeading } from '#lib/components/headingGroup/index.ts';
  import { PreventNavigation } from '#lib/components/preventNavigation/index.ts';
  import { OpinionQuestionInput } from '#lib/components/questions/index.ts';
  import { lockedAfterRefusedSave } from '#lib/contestant/utils/rereadPageData.ts';
  import { getContestantContext } from '#lib/contexts/contestant/index.ts';
  import { getElectionsToShow } from '#lib/utils/questions/index.ts';
  import { goto } from '$app/navigation';
  import type { LocalizedAnswer } from '@openvaa/app-shared';
  import type { AnyQuestionVariant } from '@openvaa/data';

  ////////////////////////////////////////////////////////////////////
  // Get contexts
  ////////////////////////////////////////////////////////////////////

  // Stable references only; the reactive accessors are read via contestantCtx.X.
  const contestantCtx = getContestantContext();
  const { getRoute, t, userData } = contestantCtx;

  ////////////////////////////////////////////////////////////////////
  // State variables
  ////////////////////////////////////////////////////////////////////

  let bypassPreventNavigation = $state(false);
  let status = $state<ActionStatus>('idle');
  let errorMessage = $state<string | undefined>();
  /** Whether the last save was refused because the entity was changed elsewhere since it was read. */
  let changedElsewhere = $state(false);
  /** Whether the database refused a save of this page because answers are locked. */
  let refusedByLock = $state(false);
  /** The validity each answer input reports, by question id. Only a multiple-choice selection out of its allowed count is invalid. An input not yet reported is valid: the input's `valid` has a fallback, so it may not be bound to `undefined`. */
  const validity = $state<Record<string, boolean>>({});

  const answersLocked = $derived(contestantCtx.answersLocked || refusedByLock);
  const allValid = $derived(Object.values(validity).every(Boolean));
  const canSubmit = $derived(status !== 'loading' && allValid);
  const submitLabel = $derived(userData.hasUnsaved ? t('common.saveAndReturn') : t('common.return'));

  ////////////////////////////////////////////////////////////////////
  // Handle answers
  ////////////////////////////////////////////////////////////////////

  /**
   * Draft a chosen value over the answer the store holds for the question, keeping its open answer.
   */
  function handleChange({ value, question }: { value: unknown; question: AnyQuestionVariant }): void {
    if (answersLocked) return;
    userData.setAnswer(question.id, {
      ...userData.current?.entity.answers?.[question.id],
      value
    } as LocalizedAnswer);
    status = 'idle';
  }

  /**
   * Store every drafted answer and return to the questions list.
   */
  async function handleSubmit(): Promise<void> {
    if (!userData.hasUnsaved) {
      goto(getRoute.current('ContestantAppQuestions'));
      return;
    }
    if (!canSubmit) return;
    status = 'loading';
    errorMessage = undefined;
    changedElsewhere = false;
    let lockRefused = false;
    const result = await userData.save().catch((e) => {
      lockRefused = e instanceof AnswersLockedError;
      log.error(`Error saving userData: ${e?.message}`);
      return undefined;
    });
    if (result?.type === 'changed') {
      changedElsewhere = true;
      status = 'idle';
      return;
    }
    if (result?.type !== 'success') {
      const locked = await lockedAfterRefusedSave({
        refusedByLock: lockRefused,
        locale: contestantCtx.locale,
        logLabel: '[Contestant app all questions page]'
      });
      if (locked) {
        refusedByLock = true;
        status = 'idle';
        return;
      }
      status = 'error';
      errorMessage = t('contestantApp.error.saveFailed');
      return;
    }
    status = 'success';
    bypassPreventNavigation = true;
    goto(getRoute.current('ContestantAppQuestions')).then(() => (bypassPreventNavigation = false));
  }

  /**
   * Discard every drafted answer and return to the questions list.
   */
  function handleCancel(): void {
    bypassPreventNavigation = true;
    userData.resetUnsaved();
    goto(getRoute.current('ContestantAppQuestions')).then(() => (bypassPreventNavigation = false));
  }
</script>

<PreventNavigation
  active={() => !bypassPreventNavigation && userData.hasUnsaved && !answersLocked}
  onConfirm={() => userData.resetUnsaved()} />

<MainContent title={t('contestantApp.questions.all.title')}>
  {#snippet note()}
    {#if answersLocked}
      <NotEditableNote reason="answersLocked" data-testid="contestant-answers-locked-warning" />
    {/if}
  {/snippet}

  {#if !answersLocked}
    <p class="mb-lg text-center" data-testid="contestant-questions-all-ingress">
      {t('contestantApp.questions.all.ingress')}
    </p>
  {/if}

  <div class="gap-xl grid">
    {#each contestantCtx.questionBlocks.blocks.filter((b) => b.length) as questions (questions[0].category.id)}
      {@const category = questions[0].category}
      <section
        class="gap-lg grid"
        aria-labelledby="questions-all-{category.id}"
        data-testid="contestant-questions-all-category">
        <h2 id="questions-all-{category.id}" class="text-center">{category.name}</h2>
        {#each questions as question (question.id)}
          {@const elections = getElectionsToShow({ question, elections: contestantCtx.selectedElections })}
          <div class="gap-md bg-base-100 p-lg grid rounded-md" data-testid="contestant-questions-all-card">
            <HeadingGroup class="text-center">
              {#if contestantCtx.appSettings.elections.showElectionTags && elections.length}
                <PreHeading>
                  {#each elections as election}
                    <ElectionTag {election} />
                  {/each}
                </PreHeading>
              {/if}
              <h3>{question.text}</h3>
            </HeadingGroup>
            <OpinionQuestionInput
              {question}
              answer={userData.current?.entity.answers?.[question.id]}
              mode={answersLocked ? 'display' : 'answer'}
              bind:valid={() => validity[question.id] ?? true, (value) => (validity[question.id] = value)}
              onChange={handleChange} />
          </div>
        {/each}
      </section>
    {/each}
  </div>

  {#snippet primaryActions()}
    <div class="gap-lg grid w-full justify-items-center">
      <!-- The message of a save that was not stored. The region is always rendered, so that a message put into it is announced. -->
      <div role="alert" data-testid="contestant-questions-all-save-message">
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

      <div class="grid w-full justify-items-center">
        {#if !answersLocked}
          <Button
            text={submitLabel}
            onclick={handleSubmit}
            disabled={!canSubmit}
            loading={status === 'loading'}
            loadingText={t('common.saving')}
            type="submit"
            variant="main"
            icon="next"
            data-testid="contestant-questions-all-save" />
          <Button
            text={t('common.cancel')}
            disabled={!userData.hasUnsaved || status === 'loading'}
            onclick={handleCancel}
            color="warning"
            data-testid="contestant-questions-all-cancel" />
        {:else}
          <Button
            text={t('common.return')}
            href={getRoute.current('ContestantAppQuestions')}
            variant="main"
            data-testid="contestant-questions-all-return" />
        {/if}
      </div>
    </div>
  {/snippet}
</MainContent>
