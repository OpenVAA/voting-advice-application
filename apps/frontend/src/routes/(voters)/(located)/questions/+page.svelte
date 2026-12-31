<!--@component

# Questions intro page

Display a general intro before starting answering the questions and possibly allow the user the select which question categories to answer.

## Settings

- `questions.questionsIntro.allowCategorySelection`: If `true` show a list of the opinion question categories, from which the user can select one or more. The questions contained in the selected categories must amount up to the minimum number of questions set by the `matching.minimumAnswers` setting for the user to be able to proceed. Until they do, the start button is disabled but stays in the Tab order: the sentence above it says what is needed and is its description, and a press of it moves focus to the first category.
- `questions.questionsIntro.show`: If `false`, this page is bypassed.
-->

<script lang="ts">
  import { error } from '@sveltejs/kit';
  import { onMount } from 'svelte';
  import { MainContent } from '#layouts/main/index.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { CategoryTag } from '#lib/components/categoryTag/index.ts';
  import { HeroEmoji } from '#lib/components/heroEmoji/index.ts';
  import { getLayoutContext } from '#lib/contexts/layout/index.ts';
  import { getVoterContext } from '#lib/contexts/voter/index.ts';
  import { goto } from '$app/navigation';
  import type { Id } from '@openvaa/core';
  import type { QuestionCategory } from '@openvaa/data';

  ////////////////////////////////////////////////////////////////////
  // Get contexts
  ////////////////////////////////////////////////////////////////////

  // Read the reactive context properties (opinionQuestions, voterCtx.opinionQuestionCategories, selectedElections, selectedConstituencies, voterCtx.selectedQuestionBlocks) via voterCtx.X: destructuring them into local consts snapshots the empty initial state and never updates.
  const voterCtx = getVoterContext();
  const { getRoute, t } = voterCtx;
  // appSettings is a reactive accessor — read via voterCtx.X, never destructure.
  const appSettings = $derived(voterCtx.appSettings);
  const elections = $derived(voterCtx.selectedElections);
  const constituencies = $derived(voterCtx.selectedConstituencies);

  const { progress } = getLayoutContext();
  progress.current.set(0);

  ////////////////////////////////////////////////////////////////////
  // Possible redirect and selection initialization
  ////////////////////////////////////////////////////////////////////

  // On mount either redirect or start from all categories if none is selected, and clear out the possible firstQuestionId store
  onMount(() => {
    voterCtx.firstQuestionId = null;
    if (voterCtx.opinionQuestionCategories.length && !voterCtx.selectedQuestionCategoryIds.length)
      voterCtx.selectedQuestionCategoryIds = voterCtx.opinionQuestionCategories.map((c) => c.id);
    // Redirect: unchanged behavior — preserve the existing logic exactly.
    if (!appSettings.questions.questionsIntro.show) {
      const categoryId = voterCtx.selectedQuestionBlocks.blocks[0]?.[0]?.category.id;
      return goto(
        getRoute.current(
          appSettings.questions.categoryIntros?.show && categoryId
            ? { route: 'QuestionCategory', categoryId }
            : { route: 'Question' }
        ),
        { replace: true }
      );
    }
  });

  ////////////////////////////////////////////////////////////////////
  // Selecting question categories and submitting
  ////////////////////////////////////////////////////////////////////

  /** The number of questions needed to submit: the minimum set in the app settings, or all questions if there are fewer. */
  const minQuestions = $derived(Math.min(voterCtx.opinionQuestions.length, appSettings.matching.minimumAnswers));

  // To submit, the number of questions in the selected categories must be at least `minQuestions`.
  let canSubmit = $derived(
    voterCtx.selectedQuestionCategoryIds.length > 0 && voterCtx.selectedQuestionBlocks.questions.length >= minQuestions
  );

  /** The id of the sentence that says why the start button is disabled. */
  const START_REASON_ID = 'voter-questions-start-reason';
  /** The sentence that says why the start button is disabled, shown while the voter can choose the categories and has not chosen enough of them, or nothing. */
  const startReason = $derived(
    appSettings.questions.questionsIntro.allowCategorySelection && !canSubmit
      ? t('questions.intro.selectionRequired', { minQuestions })
      : undefined
  );

  function selectCategory(id: Id, isSelected: boolean): void {
    const others = voterCtx.selectedQuestionCategoryIds.filter((selected) => selected !== id);
    voterCtx.selectedQuestionCategoryIds = isSelected ? [...others, id] : others;
  }

  function handleSubmit(): void {
    if (!canSubmit) return;
    const categoryId = voterCtx.selectedQuestionBlocks.blocks[0]?.[0]?.category.id;
    if (!categoryId) error(500, 'No question categories selected even though canSubmit is true');
    goto(
      getRoute.current(
        appSettings.questions.categoryIntros?.show ? { route: 'QuestionCategory', categoryId } : { route: 'Question' }
      )
    );
  }

  ////////////////////////////////////////////////////////////////////
  // Functions
  ////////////////////////////////////////////////////////////////////

  /**
   * Count the applicable questions in a given category.
   */
  function countQuestions(category: QuestionCategory): number {
    return category.getApplicableQuestions({ elections, constituencies }).length;
  }
</script>

<MainContent title={t('questions.title')}>
  {#snippet hero()}
    <figure role="presentation">
      <HeroEmoji emoji={t('dynamic.questions.heroEmoji')} />
    </figure>
  {/snippet}

  {#if appSettings.questions.questionsIntro.allowCategorySelection}
    <p class="text-center">
      {t('questions.intro.ingress.withCategorySelection', {
        numCategories: voterCtx.opinionQuestionCategories.length,
        minQuestions: appSettings.matching.minimumAnswers
      })}
    </p>
    <div class="gap-sm grid" data-testid="voter-questions-category-list">
      {#each voterCtx.opinionQuestionCategories as category}
        <label class="label gap-sm cursor-pointer justify-start !p-0">
          <input
            type="checkbox"
            class="checkbox"
            name="vaa-selectedCategories"
            value={category.id}
            bind:checked={
              () => voterCtx.selectedQuestionCategoryIds.includes(category.id),
              (checked) => selectCategory(category.id, checked)
            }
            data-testid="voter-questions-category-checkbox" />
          <CategoryTag {category} />
          <span class="text-secondary">{countQuestions(category)}</span>
        </label>
      {/each}
    </div>
  {:else}
    <p class="text-center">
      {t('questions.intro.ingress.withoutCategorySelection', {
        numCategories: voterCtx.opinionQuestionCategories.length,
        numQuestions: voterCtx.selectedQuestionBlocks.questions.length
      })}
    </p>
    <div
      class="
        {voterCtx.opinionQuestionCategories.length > 6 ? 'flex flex-wrap ' : 'grid '}
        gap-sm justify-center justify-items-center
      ">
      {#each voterCtx.opinionQuestionCategories as category}
        <CategoryTag {category} />
      {/each}
    </div>
  {/if}

  {#snippet primaryActions()}
    {#if appSettings.questions.questionsIntro.allowCategorySelection}
      <!-- Always rendered, so that the reason put into it is announced. -->
      <p
        id={START_REASON_ID}
        role="status"
        class={startReason ? 'mb-md text-center' : undefined}
        data-testid={START_REASON_ID}>
        {startReason ?? ''}
      </p>
    {/if}
    <Button
      disabled={!canSubmit}
      disabledReasonId={startReason ? START_REASON_ID : undefined}
      onDisabledPress={() =>
        document.querySelector<HTMLInputElement>('[data-testid="voter-questions-category-checkbox"]')?.focus()}
      onclick={handleSubmit}
      variant="main"
      icon="next"
      text={t('questions.intro.start', {
        numQuestions:
          voterCtx.selectedQuestionCategoryIds.length > 0 ? voterCtx.selectedQuestionBlocks.questions.length : 0
      })}
      data-testid="voter-questions-start" />
  {/snippet}
</MainContent>
