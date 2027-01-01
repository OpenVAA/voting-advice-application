<!-- What the entities have written of their answers: one entity's as the app shows it, or those of several behind a button. -->
<script lang="ts">
  import { QuestionOpenAnswer } from '#lib/components/questions/index.ts';
  import { bed } from './bed.svelte';
  import Chevron from './Chevron.svelte';
  import CommentDot from './CommentDot.svelte';
  import { fold } from './fold';
  import Marker from './Marker.svelte';
  import { commentOf } from './questions';
  import type { AnyEntityVariant, AnyQuestionVariant } from '@openvaa/data';

  let {
    question,
    entities,
    signed = false
  }: {
    question: AnyQuestionVariant;
    entities: Array<AnyEntityVariant>;
    /** Whether each comment has its writer's picture. */
    signed?: boolean;
  } = $props();

  const id = $props.id();
  const comments = $derived(entities.map((entity) => ({ entity, text: commentOf(entity, question) })).filter((c) => c.text));
  const always = $derived(!signed || bed.knobs.comments === 'open');
  const shown = $derived(always || !!bed.comments[question.id]);
</script>

{#if comments.length && bed.knobs.comments !== 'off'}
  <div class="comments" data-comments>
    {#if !always}
      <button aria-expanded={shown} aria-controls={id} onclick={() => (bed.comments[question.id] = !shown)}>
        <CommentDot inline />
        {shown ? 'Hide' : 'Show'} {comments.length} comment{comments.length > 1 ? 's' : ''}<span class="sr-only">: {question.text}</span><Chevron />
      </button>
    {/if}
    <!-- The list opens and closes as a whole, with its comments in it until it is closed -->
    <div {id}>
      {#if shown}
        <div class:signed transition:fold>
          {#each comments as { entity, text } (entity.id)}
            {#if signed}
              <div class="by" title={entity.name}>
                <Marker {entity} size={24} />
                <div><span class="sr-only">{entity.name}: </span><QuestionOpenAnswer content={text!} class="text-start" /></div>
              </div>
            {:else}
              <QuestionOpenAnswer content={text!} />
            {/if}
          {/each}
        </div>
      {/if}
    </div>
  </div>
{/if}

<style>
  .comments { padding-top: 12px; }
  button { display: flex; align-items: center; gap: 4px; min-height: 44px; margin: -8px auto -12px; padding-inline: 12px; font-size: 14px; color: var(--color-secondary); cursor: pointer; }
  button > :global(svg) { width: 14px; }
  .signed { padding-top: 12px; font-size: 15px; line-height: 1.4; }
  .by { display: flex; gap: 10px; padding: 10px; border-radius: 6px; background: var(--color-base-200); }
  /* The first line is level with the picture */
  .by > div { flex: 1; min-width: 0; padding-top: 1px; }
  .by :global([id]) { margin: 0; }
  .by:not(:first-child) { margin-top: 8px; }
</style>
