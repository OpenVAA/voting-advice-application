<!--
@component Display an entity's sub-matches.

### Properties

- `matches`: The `SubMatch`es of a `Match`.
- `variant`: Variant layout, controlling the spacing of gauges. @default `'tight'`
- Any valid attributes of a `<div>` element

### Usage

```tsx
<SubMatches matches={ranking.subMatches}/>
```
-->

<script lang="ts">
  import { RADIAL_GAUGE_LG_SCALE, radialGaugeSize, ScoreGauge } from '#lib/components/scoreGauge/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import type { SubMatchesProps } from './SubMatches.type';

  let { matches, variant = 'tight', scoreGaugeProps = {}, ...restProps }: SubMatchesProps = $props();

  /** The width of a label column, in characters of the label's font. */
  const LABEL_MIN_CHARS = 15;

  /** The gap between a gauge's ring and its label, as in `ScoreGauge`'s `gap-4`. */
  const RING_LABEL_GAP = 'var(--spacing-4)';

  // Each column fits a ring and a label of about `LABEL_MIN_CHARS` characters; `auto-fit` stretches the columns to fill the row. The grid's `text-sm` is the label's font size, so `ch` counts the label's characters.
  let gridStyle = $derived.by(() => {
    const size = radialGaugeSize(scoreGaugeProps);
    return [
      `--sub-match-ring: ${size.toFixed(3)}rem`,
      `--sub-match-ring-lg: ${(size * RADIAL_GAUGE_LG_SCALE).toFixed(3)}rem`,
      `--sub-match-min: calc(${LABEL_MIN_CHARS}ch + var(--sub-match-ring) + ${RING_LABEL_GAP})`
    ].join('; ');
  });
</script>

<div
  {...concatClass(
    restProps,
    `grid gap-y-sm text-sm grid-cols-[repeat(auto-fit,minmax(min(100%,var(--sub-match-min)),1fr))] lg:[--sub-match-ring:var(--sub-match-ring-lg)] ${variant === 'loose' ? 'gap-x-lg' : 'gap-x-md'}`
  )}
  data-testid="sub-matches"
  style={gridStyle}>
  {#each matches as { score, questionGroup }}
    <ScoreGauge {score} label={questionGroup.name} color={questionGroup.color} variant="radial" {...scoreGaugeProps} />
  {/each}
</div>
