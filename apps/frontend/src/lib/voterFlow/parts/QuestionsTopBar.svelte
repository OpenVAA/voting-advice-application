<!--@component

# Questions top bar

Sets the top bar for the whole questions section: the progress bar and the link to the results.
-->

<script lang="ts">
  import { getLayoutContext } from '#lib/contexts/layout/index.ts';
  import { getVoterContext } from '#lib/contexts/voter/index.ts';

  const voterCtx = getVoterContext();
  const { topBarSettings, progress } = getLayoutContext();

  topBarSettings.use({
    progress: 'show',
    actions: {
      // svelte-warning: accepted — the setting is read once, when the section opens
      results: voterCtx.appSettings.questions.showResultsLink ? 'show' : 'hide'
    }
  });

  $effect(() => {
    progress.max = voterCtx.selectedQuestionBlocks.questions.length + 1;
  });
</script>
