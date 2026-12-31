<!--@component
The hero of the shown question, in a figure that is there for every question so that it can move between them.
-->

<script lang="ts">
  import { getCustomData } from '@openvaa/app-shared';
  import { Hero } from '#lib/components/hero/index.ts';
  import { getVoterFlow } from '../../voterFlow.svelte';

  const q = getVoterFlow().question;
  const hero = $derived(q.question ? getCustomData(q.question)?.hero : undefined);
</script>

<figure role="presentation" data-testid="voter-questions-hero" style="view-transition-name: question-hero">
  {#if hero}
    <Hero content={hero} />
  {/if}
</figure>
