import { calcContrast } from '../../utils/color/adjustContrast';
import { parseColorString } from '../../utils/color/parseColorString';
import type { PaletteKey, ResolvedPalette } from './themeKeys';

/** The WCAG 2.1 AA minimum contrast of text (SC 1.4.3). */
export const TEXT_CONTRAST_MINIMUM = 4.5;

/** The WCAG 2.1 AA minimum contrast of a control or a graphical edge (SC 1.4.11). */
export const NON_TEXT_CONTRAST_MINIMUM = 3;

/** Whether a pair is text on a background or a control edge against it. */
export type ContrastKind = 'text' | 'non-text';

/** One pair of palette colours that must reach a minimum contrast. */
export type ContrastPair = {
  readonly foreground: PaletteKey;
  readonly background: PaletteKey;
  readonly kind: ContrastKind;
  readonly minimum: number;
};

/** The scheme a palette is checked as. `dark (derived)` is a dark palette derived from the light inputs. */
export type ContrastSchemeLabel = 'light' | 'dark' | 'dark (derived)';

/** A pair that falls below its minimum. Plain data. */
export type ContrastFailure = {
  readonly scheme: ContrastSchemeLabel;
  readonly foreground: PaletteKey;
  readonly background: PaletteKey;
  /** The measured contrast ratio, unrounded. */
  readonly ratio: number;
  readonly minimum: number;
  readonly kind: ContrastKind;
  /** The overridden key of the pair, when one of its colours was pinned by an override. */
  readonly override?: PaletteKey;
};

/** The colours used as text, controls and fills, each with its own `*-content`. */
const COLOURED_KEYS = ['primary', 'secondary', 'accent', 'neutral', 'warning', 'success', 'info', 'error'] as const;

/** The background shades. */
const BASE_KEYS = ['base-100', 'base-200', 'base-300'] as const;

/** The colours that draw controls or edges against `base-100`. */
const NON_TEXT_KEYS = ['primary', 'secondary', 'accent', 'neutral', 'warning', 'progress-color'] as const;

/**
 * The pairs every palette must pass. `line-color` is decorative and in no pair.
 *
 * - text, 4.5:1: each `*-content` on its colour; `base-content` on each base shade; each coloured key as text on each base shade; `progress-label-color` on `base-100`
 * - non-text, 3:1: primary, secondary, accent, neutral, warning and `progress-color` against `base-100`
 */
export const THEME_CONTRAST_PAIRS: ReadonlyArray<ContrastPair> = [
  ...COLOURED_KEYS.map((key) => textPair(`${key}-content`, key)),
  ...BASE_KEYS.map((base) => textPair('base-content', base)),
  ...COLOURED_KEYS.flatMap((key) => BASE_KEYS.map((base) => textPair(key, base))),
  textPair('progress-label-color', 'base-100'),
  ...NON_TEXT_KEYS.map((key): ContrastPair => ({
    foreground: key,
    background: 'base-100',
    kind: 'non-text',
    minimum: NON_TEXT_CONTRAST_MINIMUM
  }))
];

/** A measured pair, passing or failing. Plain data. */
export type ContrastResult = ContrastFailure & {
  /** Whether the unrounded ratio reaches the minimum. */
  readonly passes: boolean;
};

/**
 * Measure a palette against every contrast pair.
 * @param palette - The palette to measure.
 * @param scheme - The scheme label the results carry.
 * @param overridden - The keys pinned by overrides; a result involving one names it, passing or failing.
 * @param pairs - The pairs to measure. Defaults to {@link THEME_CONTRAST_PAIRS}.
 * @returns One result per pair, in table order. The ratio is compared unrounded.
 * @throws An `Error` naming the key when a palette value is not a hex colour.
 */
export function measureThemeContrast(
  palette: ResolvedPalette,
  scheme: ContrastSchemeLabel,
  overridden: ReadonlySet<PaletteKey> = new Set(),
  pairs: ReadonlyArray<ContrastPair> = THEME_CONTRAST_PAIRS
): Array<ContrastResult> {
  return pairs.map(({ foreground, background, kind, minimum }) => {
    const ratio = calcContrast(rgbOf(palette, foreground), rgbOf(palette, background)).contrast;
    const override = [foreground, background].find((key) => overridden.has(key));
    return {
      scheme,
      foreground,
      background,
      ratio,
      minimum,
      kind,
      ...(override ? { override } : {}),
      passes: ratio >= minimum
    };
  });
}

/**
 * Check a palette against the contrast pairs: the failing results of {@link measureThemeContrast}.
 * @param palette - The palette to check.
 * @param scheme - The scheme label the failures carry.
 * @param overridden - The keys pinned by overrides; a failure involving one names it.
 * @param pairs - The pairs to check. Defaults to {@link THEME_CONTRAST_PAIRS}.
 * @returns Every failing pair, in table order; empty when the palette passes. The ratio is compared unrounded.
 * @throws An `Error` naming the key when a palette value is not a hex colour.
 */
export function checkThemeContrast(
  palette: ResolvedPalette,
  scheme: ContrastSchemeLabel,
  overridden: ReadonlySet<PaletteKey> = new Set(),
  pairs: ReadonlyArray<ContrastPair> = THEME_CONTRAST_PAIRS
): Array<ContrastFailure> {
  return measureThemeContrast(palette, scheme, overridden, pairs)
    .filter(({ passes }) => !passes)
    .map(({ passes: _passes, ...failure }) => failure);
}

/**
 * Describe a contrast failure in one line.
 * @param failure - The failure.
 * @returns E.g. `the light scheme fails 'warning' on 'base-300': 4.12:1, below 4.5:1 (override 'base-300')`.
 */
export function formatContrastFailure({
  scheme,
  foreground,
  background,
  ratio,
  minimum,
  override
}: ContrastFailure): string {
  const overrideNote = override ? ` (override '${override}')` : '';
  return `the ${scheme} scheme fails '${foreground}' on '${background}': ${ratio.toFixed(2)}:1, below ${minimum}:1${overrideNote}`;
}

/**
 * A text pair at the text minimum.
 * @param foreground - The text colour.
 * @param background - The background colour.
 * @returns The pair.
 */
function textPair(foreground: PaletteKey, background: PaletteKey): ContrastPair {
  return { foreground, background, kind: 'text', minimum: TEXT_CONTRAST_MINIMUM };
}

/**
 * The RGB value of a palette colour.
 * @param palette - The palette.
 * @param key - The colour key.
 * @returns The colour.
 */
function rgbOf(palette: ResolvedPalette, key: PaletteKey) {
  const rgb = parseColorString(palette[key]);
  if (!rgb) throw new Error(`checkThemeContrast: '${key}' is not a hex colour: ${palette[key]}`);
  return rgb;
}
