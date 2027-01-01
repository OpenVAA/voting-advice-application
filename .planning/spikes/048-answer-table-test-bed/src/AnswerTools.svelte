<!-- The info, importance and delete buttons of a question. -->
<script lang="ts">
  import { Icon } from '#lib/components/icon/index.ts';
  import { hasExtendedInfo } from '#lib/utils/questions/index.ts';
  import { bed, WEIGHTS } from './bed.svelte';
  import { showInfo } from './showInfo';
  import type { AnyQuestionVariant } from '@openvaa/data';

  let { question, large = false }: { question: AnyQuestionVariant; large?: boolean } = $props();

  const answered = $derived(!!bed.answers[question.id]);
  const weight = $derived(bed.weight(question.id));
  function stepWeight() {
    const i = WEIGHTS.findIndex((w) => w.weight === weight);
    bed.setWeight(question.id, WEIGHTS[(i + 1) % WEIGHTS.length].weight);
  }
</script>

{#if hasExtendedInfo(question)}
  <button class="tool" class:large aria-label="Read more: {question.text}" onclick={() => showInfo(question)}><Icon name="info" size={large ? 'md' : 'sm'} /></button>
{/if}
{#if answered && bed.knobs.weights === 'step'}
  <button class="tool" class:large class:lit={weight !== 1} aria-label="Importance {weight}×. Change it: {question.text}" onclick={stepWeight}>{weight === 0.5 ? '½×' : `${weight}×`}</button>
{/if}
{#if answered || bed.partial[question.id]}
  <button class="tool" class:large aria-label="Remove your answer: {question.text}" onclick={() => bed.clear(question)}>
    <svg viewBox="0 0 24 24" width={large ? 20 : 16} aria-hidden="true"><path d="M5 5l14 14M19 5L5 19" stroke="currentColor" stroke-width="2.2" /></svg>
  </button>
{/if}
