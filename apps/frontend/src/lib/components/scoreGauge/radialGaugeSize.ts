import type { ScoreGaugeProps } from './ScoreGauge.type';

/** How much larger the radial gauge is drawn from the `lg` breakpoint up. */
export const RADIAL_GAUGE_LG_SCALE = 1.25;

/**
 * The diameter, in rem, of a radial `ScoreGauge` below the `lg` breakpoint: wide enough for its longest score text, `max` with its `unit`, and for at least three characters.
 * @param props - The gauge's `max`, `unit` and `showScore`, with `ScoreGauge`'s defaults.
 * @returns The diameter in rem; multiply by `RADIAL_GAUGE_LG_SCALE` for the size from `lg` up.
 */
export function radialGaugeSize({
  max = 100,
  unit = '',
  showScore = true
}: Pick<ScoreGaugeProps, 'max' | 'unit' | 'showScore'> = {}): number {
  return (showScore ? Math.max(`${max}${unit}`.length, 3) : 3) * 0.7;
}
