<!--@component

# Questions frame

What the views of the answering share: the top bar with the progress and the `start` parameter. The view itself is drawn as its children.

## Params

- `start`: Optional, on the address of a question. Set to a truish value to start answering from this question with every category chosen.

## Settings

- `answerSaving.prompt`: With `beforeQuestions`, the voter is asked where to keep their answers before the first question page they come to, and a question's video is held back until then.
- `questions.showResultsLink`: Whether the top bar links to the results.
-->

<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import { getLayoutContext } from '#lib/contexts/layout/index.ts';
  import { getVoterContext } from '#lib/contexts/voter/index.ts';
  import { page } from '$app/state';
  import type { Snippet } from 'svelte';

  const voterCtx = getVoterContext();
  const { topBarSettings, progress, video } = getLayoutContext();

  let { children }: { children: Snippet } = $props();

  const flow = voterCtx.flow;

  /** Whether the voter is asked where to keep their answers, in place of the page they came to. */
  const asksToSaveAnswers = $derived(flow.resolution.view === 'answerSaving');

  ////////////////////////////////////////////////////////////////////
  // Edit layout and set progress max
  ////////////////////////////////////////////////////////////////////

  topBarSettings.use({
    progress: 'show',
    actions: {
      // One-time init read — read off voterCtx directly to avoid a reactive-rune init-capture warning.
      results: voterCtx.appSettings.questions.showResultsLink ? 'show' : 'hide'
    }
  });

  $effect(() => {
    progress.max = voterCtx.selectedQuestionBlocks.questions.length + 1;
  });

  // The question is not shown while the voter is asked where to keep their answers, so neither is its video. Untracked, because pausing reads the player's own state.
  $effect(() => {
    if (!asksToSaveAnswers) return;
    untrack(() => {
      video.player?.togglePlay('pause');
      video.hasContent = false;
      video.show = false;
    });
  });

  ////////////////////////////////////////////////////////////////////
  // Handle `start` query param
  ////////////////////////////////////////////////////////////////////

  // `onMount`, deliberately. The `start` param is only present on the entry URL of a "start answering from here" deep-link, so it is handled once for as long as this frame stays, not at every move between the questions.
  onMount(() => {
    if (page.url.searchParams.get('start')) flow.question.startFromHere();
  });
</script>

{@render children?.()}
