import { z } from 'zod';
import { DERIVED_KEYS } from './themeKeys';
import type { DeepRequired, Expect, MutuallyAssignable } from '../schemaParity.type';
import type { DerivedKey, ThemeInput } from './themeKeys';

/**
 * A six-digit hex colour, e.g. `#2546a8`. The values are written into CSS, so this format is also what keeps a colour from escaping its declaration.
 */
export const HexColorSchema = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Expected a six-digit hex colour, e.g. #2546a8');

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
 * The colour inputs of one scheme, see {@link ThemeColorInput}.
 */
export const ThemeColorInputSchema = z.strictObject({
  primary: HexColorSchema,
  secondary: HexColorSchema,
  accent: HexColorSchema,
  neutral: HexColorSchema,
  'base-100': HexColorSchema,
  warning: HexColorSchema,
  tint: HexColorSchema.optional(),
  overrides: ThemeOverridesSchema.optional()
});

/**
 * The colour inputs of a theme, see {@link ThemeInput}. It checks the shape and the hex format only; `deriveTheme` checks contrast.
 */
export const ThemeInputSchema = z.strictObject({
  light: ThemeColorInputSchema,
  dark: ThemeColorInputSchema.optional()
});

/**
 * A compile-time check that {@link ThemeInputSchema} describes exactly {@link ThemeInput}, optional members included.
 */
export type ThemeInputSchemaParity = [
  Expect<MutuallyAssignable<z.infer<typeof ThemeInputSchema>, ThemeInput>>,
  Expect<MutuallyAssignable<DeepRequired<z.infer<typeof ThemeInputSchema>>, DeepRequired<ThemeInput>>>
];
