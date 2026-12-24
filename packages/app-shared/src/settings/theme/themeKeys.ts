/**
 * The brand colours a theme is derived from, one set per colour scheme. Every other palette colour is derived from these.
 */
export const THEME_INPUT_KEYS = ['primary', 'secondary', 'accent', 'neutral', 'base-100', 'warning'] as const;

/** A brand colour key of {@link THEME_INPUT_KEYS}. */
export type ThemeInputKey = (typeof THEME_INPUT_KEYS)[number];

/**
 * Every colour of a resolved palette, in the order the CSS declarations are written. The first twenty are the daisyUI theme colours, the last three are the application's own per-scheme variables.
 */
export const PALETTE_KEYS = [
  'primary',
  'primary-content',
  'secondary',
  'secondary-content',
  'accent',
  'accent-content',
  'neutral',
  'neutral-content',
  'base-100',
  'base-200',
  'base-300',
  'base-content',
  'info',
  'info-content',
  'success',
  'success-content',
  'warning',
  'warning-content',
  'error',
  'error-content',
  'line-color',
  'progress-color',
  'progress-label-color'
] as const;

/** A colour key of {@link PALETTE_KEYS}. */
export type PaletteKey = (typeof PALETTE_KEYS)[number];

/** The background shades of a palette: `base-100` and the two shades derived from it. */
export const BASE_SHADE_KEYS = ['base-100', 'base-200', 'base-300'] as const satisfies ReadonlyArray<PaletteKey>;

/** A palette colour that is derived rather than given, and which an `overrides` entry may pin. */
export type DerivedKey = Exclude<PaletteKey, ThemeInputKey>;

/** The palette keys that are derived, in palette order. */
export const DERIVED_KEYS: ReadonlyArray<DerivedKey> = PALETTE_KEYS.filter(
  (key): key is DerivedKey => !(THEME_INPUT_KEYS as ReadonlyArray<string>).includes(key)
);

/** Every colour of one scheme, as lowercase `#rrggbb`. */
export type ResolvedPalette = Readonly<Record<PaletteKey, string>>;

/** The resolved light and dark palettes. Plain data, safe to serialise. */
export type ResolvedTheme = {
  readonly light: ResolvedPalette;
  readonly dark: ResolvedPalette;
};

/** A colour scheme of a theme. */
export type ThemeScheme = keyof ResolvedTheme;
