<!--@component
The hero of the question category in view, and its video when it has one.
-->

<script lang="ts">
  import { Hero } from '#lib/components/hero/index.ts';
  import { getLayoutContext } from '#lib/contexts/layout/index.ts';
  import { useCategory } from './category.svelte';

  const current = useCategory();
  const { video } = getLayoutContext();

  $effect(() => {
    if (current.customData?.video) video.load(current.customData.video);
  });
</script>

<figure role="presentation" data-testid="voter-questions-category-hero">
  {#if current.customData?.hero}
    <Hero content={current.customData.hero} />
  {/if}
</figure>
