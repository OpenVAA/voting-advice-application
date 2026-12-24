<!--
@component Reusable progress bar component for displaying task progress.

### Properties

- `progress`: Progress value between 0 and 1.
- `label`: Label for the progress bar. An empty label hides the label row; the bar then keeps the default label as its accessible name. Default: `t('adminApp.jobs.progress')`
- `showPercentage`: Whether to show the percentage. Default: `true`
- `color`: Color theme for the progress bar. Default: `'primary'`
- `size`: Size of the progress bar. Default: `'md'`
- Any valid attributes of a `<div>` element

### Usage

```tsx
<ProgressBar progress={0.75} label={t('adminApp.jobs.progress')} />
```
-->

<script lang="ts">
  import { getComponentContext } from '#lib/contexts/component/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import type { ProgressBarProps } from './ProgressBar.type';

  let {
    progress,
    label = undefined,
    showPercentage = true,
    color = undefined,
    size = undefined,
    ...restProps
  }: ProgressBarProps = $props();

  const ctx = getComponentContext();
  // `t` is a stable reference; `locale` is read as `ctx.locale`.
  const { t } = ctx;

  // Set defaults via derived
  let effectiveSize = $derived(size || 'md');
  let effectiveColor = $derived(color || 'primary');
  let effectiveLabel = $derived(label ?? t('adminApp.jobs.progress'));

  // Normalize progress value
  let normalizedProgress = $derived(Math.max(0, Math.min(1, progress)));
  let percentage = $derived(Math.round(normalizedProgress * 100));
  let formattedPercentage = $derived(
    new Intl.NumberFormat(ctx.locale, { style: 'percent', maximumFractionDigits: 0 }).format(normalizedProgress)
  );

  // Size classes
  const sizeClasses: Record<string, string> = {
    sm: 'h-4 text-xs',
    md: 'h-8 text-sm',
    lg: 'h-12 text-base'
  };

  // Color classes
  const colorClasses: Record<string, string> = {
    primary: 'bg-primary',
    secondary: 'bg-secondary',
    accent: 'bg-accent'
  };
</script>

<div {...concatClass(restProps, 'w-full')}>
  {#if effectiveLabel}
    <div class="mb-sm flex justify-between text-sm">
      <span>{effectiveLabel}</span>
      {#if showPercentage}
        <span>{formattedPercentage}</span>
      {/if}
    </div>
  {/if}

  <div
    class="bg-base-300 w-full rounded-full {sizeClasses[effectiveSize]}"
    role="progressbar"
    aria-valuemin={0}
    aria-valuemax={100}
    aria-valuenow={percentage}
    aria-valuetext={formattedPercentage}
    aria-label={effectiveLabel || t('adminApp.jobs.progress')}>
    <div
      class="{colorClasses[effectiveColor]} h-full rounded-full transition-all duration-300 ease-out"
      style="width: {percentage}%">
    </div>
  </div>
</div>
