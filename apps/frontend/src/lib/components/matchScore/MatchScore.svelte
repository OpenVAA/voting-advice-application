<!--
@component Display an entity's match score. When the score changes in view, its digits turn to the new one as on a wheel, except under reduced motion.

### Properties

- `score`: The match score as a `string` or a `number`. Note that `t('components.matchScore.label')` will be used display the score.
- `label`: The label to display under the score. Default: `t('components.matchScore.label')`
- `showLabel`: Whether to show the label. Default: `true`
- Any valid attributes of a `<div>` element

### Usage

```tsx
<MatchScore score="25%"/>
```
-->

<script lang="ts">
  import { getComponentContext } from '#lib/contexts/component/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import { prefersReducedMotion } from '#lib/utils/motion.ts';
  import { rollNumber, stopRolling } from '#lib/utils/rollNumber.ts';
  import { DELAY } from '#lib/utils/timing.ts';
  import type { MatchScoreProps } from './MatchScore.type';

  let { score, label, showLabel = true, ...restProps }: MatchScoreProps = $props();

  const { t } = getComponentContext();

  const text = $derived(t('components.matchScore.score', { score }));
  let element: HTMLElement;
  // Not state, which would have the list render twice for each change and its cards not slide.
  let shown: string | undefined;

  $effect(() => {
    const before = shown;
    shown = text;
    if (before === undefined || before === text) return;
    const { top, bottom } = element.getBoundingClientRect();
    if (prefersReducedMotion() || bottom < 0 || top > innerHeight) stopRolling(element);
    else rollNumber(element, before, text, DELAY.lg);
  });
  $effect(() => () => stopRolling(element));
</script>

<div {...concatClass(restProps, 'flex min-w-[3.125rem] flex-col items-center')}>
  <span class="relative text-lg font-bold tabular-nums" data-testid="match-score">
    <!-- bind: keep — `element` is a plain let, read in effects alone -->
    <span bind:this={element} class="block">{text}</span>
  </span>
  {#if showLabel && label !== ''}
    <span class="text-secondary text-center text-xs">{label ?? t('components.matchScore.label')}</span>
  {/if}
</div>
