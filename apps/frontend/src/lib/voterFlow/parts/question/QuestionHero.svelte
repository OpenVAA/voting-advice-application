<!--@component
The hero of the shown question, if it has one. The figure is drawn without one too, as the place the hero moves from and to between two questions.
-->

<script lang="ts">
  import { getCustomData } from '@openvaa/app-shared';
  import { Hero } from '#lib/components/hero/index.ts';
  import { getVoterContext } from '#lib/contexts/voter/index.ts';

  const q = getVoterContext().flow.question;
  const hero = $derived(q.question && getCustomData(q.question)?.hero);
</script>

<figure role="presentation" data-testid="voter-questions-hero" style="view-transition-name: question-hero">
  {#if hero}
    <Hero content={hero} />
  {/if}
</figure>
