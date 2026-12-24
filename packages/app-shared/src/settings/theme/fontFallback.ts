import type { FontMetrics } from '../../data/schemas/storedFont.schema';

/**
 * The styles of a font.
 */
export const FONT_STYLES = ['sans', 'serif'] as const;

/**
 * Whether a font is a sans or a serif, which picks its local fallback face and its fallback family list.
 */
export type FontStyle = (typeof FONT_STYLES)[number];

/**
 * The metrics of a locally installed fallback font, with the `local()` names it is found under.
 */
export type FallbackFontMetrics = FontMetrics & {
  /** The `local()` names of the metric-compatible fonts, in order of preference. */
  localSources: ReadonlyArray<string>;
};

/**
 * A `@font-face` that sizes a local font to the metrics of a project font, so that text keeps its width and line height while the project font loads. Every number is a percentage rounded to 2 decimals.
 */
export type FontFallbackFace = {
  /** The family name of the fallback face, `<family> Fallback`. */
  family: string;
  /** The `local()` names of the fallback face. */
  localSources: ReadonlyArray<string>;
  /** The `size-adjust` percentage. */
  sizeAdjust: number;
  /** The `ascent-override` percentage. */
  ascentOverride: number;
  /** The `descent-override` percentage. */
  descentOverride: number;
  /** The `line-gap-override` percentage. */
  lineGapOverride: number;
};

/**
 * The metrics of the local fallback fonts: Liberation Sans Regular and Liberation Serif Regular, metric-compatible with Arial and Times New Roman. The vertical metrics are the `hhea` values, which equal the fonts' win metrics; `xWidthAvg` uses the same letter-frequency weighting as the upload reader.
 */
export const FALLBACK_FONT_METRICS: Readonly<Record<FontStyle, FallbackFontMetrics>> = {
  sans: {
    /** Liberation Sans Regular `head.unitsPerEm`. */
    unitsPerEm: 2048,
    /** Liberation Sans Regular `hhea.ascender`. */
    ascent: 1854,
    /** Liberation Sans Regular `hhea.descender`. */
    descent: -434,
    /** Liberation Sans Regular `hhea.lineGap`. */
    lineGap: 67,
    /** Liberation Sans Regular weighted average advance of a-z and the space. */
    xWidthAvg: 915,
    localSources: ['Arial', 'Liberation Sans', 'Helvetica']
  },
  serif: {
    /** Liberation Serif Regular `head.unitsPerEm`. */
    unitsPerEm: 2048,
    /** Liberation Serif Regular `hhea.ascender`. */
    ascent: 1825,
    /** Liberation Serif Regular `hhea.descender`. */
    descent: -443,
    /** Liberation Serif Regular `hhea.lineGap`. */
    lineGap: 87,
    /** Liberation Serif Regular weighted average advance of a-z and the space. */
    xWidthAvg: 830,
    localSources: ['Times New Roman', 'Liberation Serif', 'Times']
  }
};

/**
 * The fallback families of a sans font in `--font-base`, after the font's own family and before the emoji families.
 */
export const SANS_FONT_STACK =
  "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, 'Noto Sans', sans-serif";

/**
 * The fallback families of a serif font in `--font-base`, after the font's own family and before the emoji families.
 */
export const SERIF_FONT_STACK = "ui-serif, Georgia, Cambria, 'Times New Roman', Times, serif";

/**
 * The emoji families that end `--font-base`.
 */
export const EMOJI_FONT_STACK = "'Apple Color Emoji', 'Segoe UI Emoji', 'Segoe UI Symbol', 'Noto Color Emoji'";

/**
 * Compute the local fallback face of a project font: the fallback font is scaled so that its average character width equals the project font's, and its vertical metrics are overridden with the project font's, divided by that scale because the browser applies `size-adjust` to the overrides too.
 * @param metrics - The metrics of the project font's regular face.
 * @param style - Whether the project font is a sans or a serif.
 * @param family - The project font's family name.
 * @returns The fallback face, its numbers as percentages rounded to 2 decimals.
 */
export function fontFallbackFace(metrics: FontMetrics, style: FontStyle, family: string): FontFallbackFace {
  const fallback = FALLBACK_FONT_METRICS[style];
  const sizeAdjust = metrics.xWidthAvg / metrics.unitsPerEm / (fallback.xWidthAvg / fallback.unitsPerEm);
  const scaledEm = metrics.unitsPerEm * sizeAdjust;
  return {
    family: `${family} Fallback`,
    localSources: fallback.localSources,
    sizeAdjust: toPercentage(sizeAdjust),
    ascentOverride: toPercentage(metrics.ascent / scaledEm),
    descentOverride: toPercentage(Math.abs(metrics.descent) / scaledEm),
    lineGapOverride: toPercentage(metrics.lineGap / scaledEm)
  };
}

/**
 * Build the `--font-base` family list of a font: the family, its fallback face when there is one, the sans or serif fallback families and the emoji families. The names are quoted as they are, so they must have passed `FontNameSchema`.
 * @param family - The font's family name.
 * @param style - Whether the font is a sans or a serif.
 * @param fallbackFamily - The family name of the font's size-matched fallback face, if any.
 * @returns The value of `--font-base`.
 */
export function fontFamilyStack(family: string, style: FontStyle, fallbackFamily?: string): string {
  const families = [`'${family}'`];
  if (fallbackFamily) families.push(`'${fallbackFamily}'`);
  families.push(style === 'serif' ? SERIF_FONT_STACK : SANS_FONT_STACK, EMOJI_FONT_STACK);
  return families.join(', ');
}

/**
 * A ratio as a percentage rounded to 2 decimals.
 * @param ratio - The ratio.
 */
function toPercentage(ratio: number): number {
  return Math.round(ratio * 10000) / 100;
}
