<!-- `MatchScore` whose digits turn to a new score. The markup is today's, with one element more round the text. -->
<script lang="ts">
  import { getComponentContext } from '#lib/contexts/component/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import { prefersReducedMotion } from '#lib/utils/motion.ts';
  import { bed } from './bed.svelte';
  import { rollNumber, stop } from './roll';

  let { score, label, showLabel = true, ...restProps }: { score: string | number; label?: string; showLabel?: boolean; [k: string]: unknown } = $props();

  const { t } = getComponentContext();
  const text = $derived(t('components.matchScore.score', { score }));
  let element: HTMLElement;
  // Not state: a write to state from an effect sends the list through a second pass (spike 054)
  let shown: string | undefined;

  $effect(() => {
    const before = shown;
    shown = text;
    if (before === undefined || before === text) return;
    const { look, path, turn } = bed.knobs;
    const { top, bottom } = element.getBoundingClientRect();
    if (look === 'none' || prefersReducedMotion() || bottom < 0 || top > innerHeight) return stop(element);
    const [duration, delay] = turn === 'after' ? [450, 450] : [Number(turn), 0];
    rollNumber(element, before, text, { look: look as never, path: path as never, duration, delay });
  });
  $effect(() => () => stop(element));
</script>

<div {...concatClass(restProps, 'flex min-w-[3.125rem] flex-col items-center')}>
  <span class="relative text-lg font-bold tabular-nums" data-testid="match-score"><span class="block" bind:this={element}>{text}</span></span>
  {#if showLabel && label !== ''}
    <span class="text-secondary text-center text-xs">{label ?? t('components.matchScore.label')}</span>
  {/if}
</div>
