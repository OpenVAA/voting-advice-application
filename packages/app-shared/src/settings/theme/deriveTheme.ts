import { z } from 'zod';
import { checkThemeContrast, formatContrastFailure, measureThemeContrast } from './contrastPairs';
import { ThemeInputSchema } from './themeInput.schema';
import { DERIVED_KEYS } from './themeKeys';
import { calcContrast } from '../../utils/color/adjustContrast';
import { luminance } from '../../utils/color/luminance';
import { hexToOklch, oklchToHex } from '../../utils/color/oklch';
import { parseColorString } from '../../utils/color/parseColorString';
import type { Oklch } from '../../utils/color/oklch';
import type { RGB } from '../../utils/color/rgb';
import type { ContrastFailure, ContrastResult, ContrastSchemeLabel } from './contrastPairs';
import type {
  DerivedKey,
  PaletteKey,
  ResolvedPalette,
  ResolvedTheme,
  ThemeColorInput,
  ThemeInput,
  ThemeInputKey
} from './themeKeys';

/** The contrast of `base-200` against `base-100`. */
const BASE_200_RATIO = 1.11;

/** The contrast of `base-300` against `base-100`. */
const BASE_300_RATIO = 1.25;

/** The contrast of `line-color` against `base-100`. */
const LINE_RATIO = 1.4;

/** The chroma of `base-200` is at most this times its lightness, and never more than the tint's. */
const BASE_200_CHROMA_FACTOR = 0.015;

/** The chroma of `base-300` is at most this times its lightness, and never more than the tint's. */
const BASE_300_CHROMA_FACTOR = 0.03;

/** The number of bisection steps when solving a shade's lightness for a contrast ratio. */
const LIGHTNESS_SEARCH_STEPS = 40;

/** A colour whose WCAG luminance is at least this is a light background, and its shades darken. */
const LIGHT_BACKGROUND_LUMINANCE = 0.18;

/** The highest chroma of the base and tint of a dark scheme derived from the light inputs. */
const DERIVED_DARK_BASE_CHROMA = 0.01;

/** The lightness step when moving a derived dark brand colour away from its background. */
const DERIVED_DARK_LIGHTNESS_STEP = 0.01;

/** The minimum contrast of a derived dark brand colour as text on the derived dark `base-300`. */
const DERIVED_DARK_TEXT_MINIMUM = 4.5;

/** The minimum contrast of a derived dark brand colour against the derived dark `base-100`. */
const DERIVED_DARK_NON_TEXT_MINIMUM = 3;

/** One scheme's measured contrast pairs. */
export type SchemeContrast = {
  readonly scheme: ContrastSchemeLabel;
  /** One result per pair of `THEME_CONTRAST_PAIRS`, in table order. */
  readonly results: ReadonlyArray<ContrastResult>;
};

/** A derived theme with its contrast measured, whether or not it passes. */
export type ThemeEvaluation = {
  readonly theme: ResolvedTheme;
  readonly contrast: { readonly light: SchemeContrast; readonly dark: SchemeContrast };
  /** Every failing pair, light then dark; empty when the theme passes. */
  readonly failures: ReadonlyArray<ContrastFailure>;
};

const BLACK = '#000000';
const WHITE = '#ffffff';

/**
 * Thrown by {@link deriveTheme} when a palette fails a pair of the contrast table. The message describes the first failure; `failures` holds them all as plain data.
 */
export class ThemeContrastError extends Error {
  readonly failures: ReadonlyArray<ContrastFailure>;

  /**
   * @param failures - Every failing pair, at least one.
   */
  constructor(failures: ReadonlyArray<ContrastFailure>) {
    const more = failures.length > 1 ? ` and ${failures.length - 1} more` : '';
    super(`deriveTheme: ${formatContrastFailure(failures[0])}${more}`);
    this.name = 'ThemeContrastError';
    this.failures = failures;
  }
}

/**
 * Derive the complete light and dark palettes from brand colour inputs.
 *
 * For each scheme the six brand colours are used as they are. `base-200` and `base-300` take the hue of `tint` (by default `primary`) at a low chroma, with their OKLCH lightness solved so they reach 1.11:1 and 1.25:1 against `base-100`; `line-color` is a grey at 1.4:1. The shades darken on a light `base-100` and lighten on a dark one. Each `*-content` is black or white, whichever contrasts more; `base-content`, `progress-color` and `progress-label-color` are `neutral`; `success`, `info` and `error` are `primary`, `accent` and `warning`, and their contents follow those colours' contents. `overrides` pin any derived colour; an overridden content of `primary`, `accent` or `warning` carries to its alias unless the alias itself is overridden.
 *
 * When `dark` is omitted it is derived from `light`: the base and tint take the inverted OKLCH lightness at a low chroma, and each brand colour keeps its hue, starts at the inverted lightness and moves away from the dark background until it reaches 4.5:1 on the dark `base-300` and 3:1 on the dark `base-100`.
 *
 * Every palette is then checked against `THEME_CONTRAST_PAIRS`. Brand colours and overrides are never altered to pass: only `*-content` colours are chosen. {@link evaluateTheme} is the non-throwing form, which reports every pair instead.
 *
 * @param input - The brand colour inputs.
 * @returns The resolved light and dark palettes, every value lowercase `#rrggbb`.
 * @throws An `Error` listing each offending path when `input` does not match `ThemeInputSchema`.
 * @throws A {@link ThemeContrastError} when a palette fails a contrast pair, with the message `deriveTheme: the <scheme> scheme fails '<foreground>' on '<background>': <ratio>:1, below <minimum>:1`, followed by ` (override '<key>')` when an overridden colour is in the pair and ` and <n> more` when more pairs fail. The scheme of a derived dark palette is `dark (derived)`.
 */
export function deriveTheme(input: ThemeInput): ResolvedTheme {
  const { theme, failures } = evaluateTheme(input);
  if (failures.length > 0) throw new ThemeContrastError(failures);
  return theme;
}

/**
 * Derive the light and dark palettes as {@link deriveTheme} does and measure both against `THEME_CONTRAST_PAIRS`, without throwing on a failing pair.
 * @param input - The brand colour inputs.
 * @returns The resolved theme, each scheme's results under its label (`light`, `dark` or `dark (derived)`), and the failing pairs.
 * @throws An `Error` listing each offending path when `input` does not match `ThemeInputSchema`, the same one {@link deriveTheme} throws.
 */
export function evaluateTheme(input: ThemeInput): ThemeEvaluation {
  const result = ThemeInputSchema.safeParse(input);
  if (!result.success) throw new Error(`deriveTheme: invalid theme input:\n${z.prettifyError(result.error)}`);
  const light = lowercased(result.data.light);
  const dark = result.data.dark ? lowercased(result.data.dark) : undefined;
  const theme = {
    light: derivePalette(light),
    dark: derivePalette(dark ?? deriveDarkInput(light))
  };
  const schemes = [
    { scheme: 'light', palette: theme.light, overridden: overriddenKeys(light) },
    { scheme: dark ? 'dark' : 'dark (derived)', palette: theme.dark, overridden: overriddenKeys(dark) }
  ] as const;
  const [lightContrast, darkContrast] = schemes.map(({ scheme, palette, overridden }) => ({
    scheme,
    results: measureThemeContrast(palette, scheme, overridden)
  }));
  const failures = schemes.flatMap(({ scheme, palette, overridden }) =>
    checkThemeContrast(palette, scheme, overridden)
  );
  return { theme, contrast: { light: lightContrast, dark: darkContrast }, failures };
}

/**
 * Derive the palette of one scheme.
 * @param input - The scheme's inputs, lowercased.
 * @returns The palette, overrides applied.
 */
function derivePalette(input: ThemeColorInput): ResolvedPalette {
  const overrides = input.overrides ?? {};
  const base = input['base-100'];
  const tint = hexToOklch(input.tint ?? input.primary)!;
  function pick(key: DerivedKey, derive: () => string): string {
    return overrides[key] ?? derive();
  }
  /** An alias follows its source colour, and its content follows the source's content, unless the alias itself is overridden. */
  function aliasContent(alias: 'success' | 'info' | 'error', aliasValue: string, sourceContent: string): string {
    return overrides[alias] === undefined ? sourceContent : contentColor(aliasValue);
  }
  const primaryContent = pick('primary-content', () => contentColor(input.primary));
  const accentContent = pick('accent-content', () => contentColor(input.accent));
  const warningContent = pick('warning-content', () => contentColor(input.warning));
  const success = pick('success', () => input.primary);
  const info = pick('info', () => input.accent);
  const error = pick('error', () => input.warning);
  return {
    primary: input.primary,
    'primary-content': primaryContent,
    secondary: input.secondary,
    'secondary-content': pick('secondary-content', () => contentColor(input.secondary)),
    accent: input.accent,
    'accent-content': accentContent,
    neutral: input.neutral,
    'neutral-content': pick('neutral-content', () => contentColor(input.neutral)),
    'base-100': base,
    'base-200': pick('base-200', () => baseShade(base, tint, BASE_200_RATIO, BASE_200_CHROMA_FACTOR)),
    'base-300': pick('base-300', () => baseShade(base, tint, BASE_300_RATIO, BASE_300_CHROMA_FACTOR)),
    'base-content': pick('base-content', () => input.neutral),
    info,
    'info-content': pick('info-content', () => aliasContent('info', info, accentContent)),
    success,
    'success-content': pick('success-content', () => aliasContent('success', success, primaryContent)),
    warning: input.warning,
    'warning-content': warningContent,
    error,
    'error-content': pick('error-content', () => aliasContent('error', error, warningContent)),
    'line-color': pick('line-color', () => baseShade(base, tint, LINE_RATIO, 0)),
    'progress-color': pick('progress-color', () => input.neutral),
    'progress-label-color': pick('progress-label-color', () => input.neutral)
  };
}

/**
 * Derive dark-scheme inputs from the light ones.
 * @param light - The light inputs, lowercased.
 * @returns Dark inputs without a tint override or overrides.
 */
function deriveDarkInput(light: ThemeColorInput): ThemeColorInput {
  function invert({ l, c, h }: Oklch, maxChroma: number): string {
    return oklchToHex({ l: 1 - l, c: Math.min(c, maxChroma), h });
  }
  const base = invert(hexToOklch(light['base-100'])!, DERIVED_DARK_BASE_CHROMA);
  const tint = invert(hexToOklch(light.tint ?? light.primary)!, DERIVED_DARK_BASE_CHROMA);
  const tintOklch = hexToOklch(tint)!;
  const base300 = baseShade(base, tintOklch, BASE_300_RATIO, BASE_300_CHROMA_FACTOR);
  function brand(key: ThemeInputKey): string {
    return darkBrandColor(hexToOklch(light[key])!, rgb(base), rgb(base300));
  }
  return {
    primary: brand('primary'),
    secondary: brand('secondary'),
    accent: brand('accent'),
    neutral: brand('neutral'),
    'base-100': base,
    warning: brand('warning'),
    tint
  };
}

/**
 * Map a light brand colour into a derived dark scheme: keep its hue and chroma, start at the inverted lightness and move away from the background until it reaches the derived-dark minimums, or the end of the lightness range.
 * @param light - The light brand colour.
 * @param base100 - The derived dark `base-100`.
 * @param base300 - The derived dark `base-300`.
 * @returns The dark brand colour. One that still fails at the end of the range is returned as it is, for the contrast check to reject.
 */
function darkBrandColor(light: Oklch, base100: RGB, base300: RGB): string {
  const direction = luminance(base100) >= LIGHT_BACKGROUND_LUMINANCE ? -1 : 1;
  function passes(hex: string): boolean {
    return (
      calcContrast(rgb(hex), base300).contrast >= DERIVED_DARK_TEXT_MINIMUM &&
      calcContrast(rgb(hex), base100).contrast >= DERIVED_DARK_NON_TEXT_MINIMUM
    );
  }
  let l = 1 - light.l;
  let hex = oklchToHex({ ...light, l });
  while (!passes(hex) && l > 0 && l < 1) {
    l = Math.min(Math.max(l + direction * DERIVED_DARK_LIGHTNESS_STEP, 0), 1);
    hex = oklchToHex({ ...light, l });
  }
  return hex;
}

/**
 * A shade of `base` at the tint's hue whose contrast against `base` is `ratio`, darker than a light base and lighter than a dark one.
 * @param base - The background, `base-100`.
 * @param tint - The colour whose hue the shade takes.
 * @param ratio - The target contrast against `base`.
 * @param chromaFactor - The shade's chroma is at most this times its lightness, and never more than the tint's; 0 gives a grey.
 * @returns The shade.
 */
function baseShade(base: string, tint: Oklch, ratio: number, chromaFactor: number): string {
  const baseRgb = rgb(base);
  const darken = luminance(baseRgb) >= LIGHT_BACKGROUND_LUMINANCE;
  const baseL = hexToOklch(base)!.l;
  function shadeAt(l: number): string {
    return oklchToHex({ l, c: Math.min(tint.c, chromaFactor * l), h: tint.h });
  }
  let low = darken ? 0 : baseL;
  let high = darken ? baseL : 1;
  for (let i = 0; i < LIGHTNESS_SEARCH_STEPS; i++) {
    const mid = (low + high) / 2;
    const tooFar = calcContrast(rgb(shadeAt(mid)), baseRgb).contrast > ratio;
    if (tooFar === darken) low = mid;
    else high = mid;
  }
  return shadeAt((low + high) / 2);
}

/**
 * Black or white, whichever contrasts more with `color`. The better of the two always reaches at least 4.58:1.
 * @param color - The background colour.
 * @returns `#000000` or `#ffffff`.
 */
function contentColor(color: string): string {
  const background = rgb(color);
  return calcContrast(rgb(BLACK), background).contrast >= calcContrast(rgb(WHITE), background).contrast ? BLACK : WHITE;
}

/**
 * The keys a scheme's overrides pin.
 * @param input - The scheme's inputs, if given.
 * @returns The overridden keys.
 */
function overriddenKeys(input: ThemeColorInput | undefined): ReadonlySet<PaletteKey> {
  return new Set(DERIVED_KEYS.filter((key) => input?.overrides?.[key] !== undefined));
}

/**
 * A scheme's inputs with every colour lowercased.
 * @param input - The validated inputs.
 * @returns The same inputs, lowercased.
 */
function lowercased(input: ThemeColorInput): ThemeColorInput {
  function lower(entries: object): Record<string, string> {
    return Object.fromEntries(Object.entries(entries).map(([key, value]) => [key, (value as string).toLowerCase()]));
  }
  const { overrides, ...colors } = input;
  return {
    ...(lower(colors) as Omit<ThemeColorInput, 'overrides'>),
    ...(overrides ? { overrides: lower(overrides) } : {})
  };
}

/**
 * The RGB value of a hex colour known to be valid.
 * @param hex - The colour.
 * @returns Its RGB value.
 */
function rgb(hex: string): RGB {
  return parseColorString(hex)!;
}
