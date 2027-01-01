<!--@component

# Question category intro page

Display the intro to a question category and possibly a button with which to skip the whole category.

## Settings

- `questions.categoryIntros.show`: If `false`, this route is bypassed: the view controller leads on to the category's first question, which the questions layout follows.
- `questions.categoryIntros.allowSkip`: If `true`, display a button with which to skip the whole category.

## Params

- `categoryId`: The `Id` of the category to display.
-->

<script lang="ts">
  import { getCustomData } from '@openvaa/app-shared';
  import { MainContent } from '#layouts/main/index.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { CategoryTag } from '#lib/components/categoryTag/index.ts';
  import { HeadingGroup, PreHeading } from '#lib/components/headingGroup/index.ts';
  import { Hero } from '#lib/components/hero/index.ts';
  import { Loading } from '#lib/components/loading/index.ts';
  import { getLayoutContext } from '#lib/contexts/layout/index.ts';
  import { getVoterContext } from '#lib/contexts/voter/index.ts';
  import { parseParams } from '#lib/routes/index.ts';
  import { page } from '$app/state';

  ////////////////////////////////////////////////////////////////////
  // Get contexts
  ////////////////////////////////////////////////////////////////////

  // selectedQuestionBlocks is a reactive context getter; access via voterCtx.X (live $state).
  const voterCtx = getVoterContext();
  const { t } = voterCtx;
  // dataRoot is identity-stable (#version-bridge): read `voterCtx.dataRoot.<prop>` directly in the tracking scope, never via an intermediate `$derived` alias (stale on cold entry). See CLAUDE.md "Context Destructuring Rule" and the stable-reference alias anti-pattern.
  const { pageStyles, video } = getLayoutContext();

  ////////////////////////////////////////////////////////////////////
  // Get the current category and first question id Use $derived to avoid effect-writes-state pattern that causes effect_update_depth_exceeded during SvelteKit navigation
  ////////////////////////////////////////////////////////////////////

  let categoryId = $derived(parseParams(page).categoryId);
  let category = $derived(categoryId ? voterCtx.dataRoot.getQuestionCategory(categoryId) : undefined);
  let block = $derived(category ? voterCtx.selectedQuestionBlocks.getByCategory(category) : undefined);
  let customData = $derived(category ? getCustomData(category) : undefined);
  /** Where the buttons lead, as the view controller says: to the category's first question, and past the category where the project allows. */
  let steps = $derived(voterCtx.flow.steps);

  // Side effect: load video content when category has video data
  $effect(() => {
    if (customData?.video) video.load(customData.video);
  });

  ////////////////////////////////////////////////////////////////////
  // Edit layout
  ////////////////////////////////////////////////////////////////////

  pageStyles.use({ drawer: { background: 'bg-base-300' } });
</script>

{#if category}
  <MainContent title={category.name}>
    {#snippet hero()}
      <figure role="presentation" data-testid="voter-questions-category-hero">
        {#if customData?.hero}
          <Hero content={customData?.hero} />
        {/if}
      </figure>
    {/snippet}

    {#snippet heading()}
      <HeadingGroup class="relative" data-testid="voter-questions-category-intro">
        <h1><CategoryTag category={category!} class="text-xl" /></h1>
        <PreHeading class="text-secondary">
          {t('questions.category.numQuestions', {
            numQuestions: block?.block.length ?? -1
          })}
        </PreHeading>
      </HeadingGroup>
    {/snippet}

    {#if !customData?.video && category.info}
      <p class="text-center">{category.info}</p>
    {/if}

    {#snippet primaryActions()}
      <Button
        variant="main"
        href={steps.next && voterCtx.flow.href(steps.next.intent)}
        text={t('common.continue')}
        data-testid="voter-questions-category-start" />
      {#if steps.skip}
        <Button
          icon="skip"
          color="secondary"
          href={voterCtx.flow.href(steps.skip.intent)}
          text={steps.skip.label === 'skipCategory' ? t('questions.category.skip') : t('questions.skipToResults')}
          class="justify-center"
          data-testid="voter-questions-category-skip" />
      {/if}
    {/snippet}
  </MainContent>
{:else}
  <Loading />
{/if}
