<!-- What the candidates say to one info question, under a shared row of their pictures. -->
<script lang="ts">
  import { InfoAnswer } from '#lib/components/infoAnswer/index.ts';
  import Cells from './Cells.svelte';
  import Clamped from './Clamped.svelte';
  import { candidateAnswer, valueOf } from './questions';
  import type { AnyEntityVariant, AnyQuestionVariant } from '@openvaa/data';

  /** `you` leaves the voter's column empty, where the opinions below have one. */
  let { question, entities, you }: { question: AnyQuestionVariant; entities: Array<AnyEntityVariant>; you: boolean } = $props();
</script>

{#snippet said(e: AnyEntityVariant)}
  {@const answer = candidateAnswer(e, question) as never}
  {#if valueOf(question, answer) === undefined}
    <span class="faint">–<span class="sr-only">No answer</span></span>
  {:else if question.subtype === 'link'}
    <InfoAnswer {answer} {question} />
  {:else}
    <Clamped title="{e.name}: {question.text}" text={question.formatAnswer({ answer } as never)}><InfoAnswer {answer} {question} /></Clamped>
  {/if}
{/snippet}

{#snippet empty()}{/snippet}

<li class="row grid-row" data-info={question.id}>
  <span class="text head">{question.text}</span>
  <Cells label={question.text} {entities} you={you ? empty : undefined}>{#snippet cell(e)}<div>{@render said(e)}</div>{/snippet}</Cells>
</li>

<style>
  .row { padding: 10px 12px; border-top: 1px solid var(--color-base-300); }
  .text { display: block; font-size: 15px; line-height: 1.35; padding-block: 4px; }
  .row :global(.cell) { align-items: flex-start; min-height: 0; hyphens: auto; }
  .row :global(.vaa-tag) { font-size: 12px; white-space: normal; }
  .faint { color: var(--color-secondary); }
  @container (min-width: 700px) {
    .row :global(.cell) { font-size: 13px; }
  }
</style>
