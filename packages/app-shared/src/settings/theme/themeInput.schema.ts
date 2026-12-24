import { z } from 'zod';
import { DERIVED_KEYS, THEME_INPUT_KEYS } from './themeKeys';
import type { DerivedKey, ThemeInputKey } from './themeKeys';

/**
 * A six-digit hex colour, e.g. `#2546a8`. The values are written into CSS, so this format is also what keeps a colour from escaping its declaration. The parsed value is lowercase.
 */
export const HexColorSchema = z
  .string()
  .regex(/^#[0-9a-fA-F]{6}$/, 'Expected a six-digit hex colour, e.g. #2546a8')
  .toLowerCase();

/**
 * The `overrides` of one scheme: any derived colour, each optional. A brand input key is refused, because brand colours are given, not derived.
 */
const ThemeOverridesSchema = z.strictObject(
  Object.fromEntries(DERIVED_KEYS.map((key) => [key, HexColorSchema.optional()])) as Record<
    DerivedKey,
    z.ZodOptional<typeof HexColorSchema>
  >
);

/**
 * The colour inputs of one scheme: the six brand colours of {@link THEME_INPUT_KEYS}, each a six-digit hex value, with an optional tint and overrides.
 */
export const ThemeColorInputSchema = z.strictObject({
  ...(Object.fromEntries(THEME_INPUT_KEYS.map((key) => [key, HexColorSchema])) as Record<
    ThemeInputKey,
    typeof HexColorSchema
  >),
  /**
   * The hue the `base-200` and `base-300` shades take. Defaults to `primary`.
   */
  tint: HexColorSchema.optional(),
  /**
   * Derived colours to pin instead of deriving them. They are checked for contrast like derived ones.
   */
  overrides: ThemeOverridesSchema.optional()
});

/**
 * The colour inputs of one scheme, see {@link ThemeColorInputSchema}.
 */
export type ThemeColorInput = z.infer<typeof ThemeColorInputSchema>;

/**
 * The colour inputs of a theme. It checks the shape and the hex format only; `deriveTheme` checks contrast.
 */
export const ThemeInputSchema = z.strictObject({
  /**
   * The light (default) scheme.
   */
  light: ThemeColorInputSchema,
  /**
   * The dark scheme. When it is omitted, the dark scheme is derived from `light`.
   */
  dark: ThemeColorInputSchema.optional()
});

/**
 * The colour inputs of a theme, see {@link ThemeInputSchema}.
 */
export type ThemeInput = z.infer<typeof ThemeInputSchema>;
