<!--@component
The name of the question category in view as the page heading, with the number of its questions.
-->

<script lang="ts">
  import { CategoryTag } from '#lib/components/categoryTag/index.ts';
  import { HeadingGroup, PreHeading } from '#lib/components/headingGroup/index.ts';
  import { getVoterContext } from '#lib/contexts/voter/index.ts';
  import { useCategory } from './category.svelte';

  const current = useCategory();
  const { t } = getVoterContext();
</script>

{#if current.category}
  <HeadingGroup class="relative" data-testid="voter-questions-category-intro">
    <h1><CategoryTag category={current.category} class="text-xl" /></h1>
    <PreHeading class="text-secondary">
      {t('questions.category.numQuestions', { numQuestions: current.questionCount ?? -1 })}
    </PreHeading>
  </HeadingGroup>
{/if}
