import { z } from 'zod';
import { formatContrastFailure } from './theme/contrastPairs';
import { deriveTheme, ThemeContrastError } from './theme/deriveTheme';
import { ThemeInputSchema } from './theme/themeInput.schema';
import type { DeepRequired, Expect, MutuallyAssignable } from './schemaParity.type';
import type { StaticSettings } from './staticSettings.type';
import type { ThemeInput } from './theme/themeKeys';

/**
 * Characters that may not appear in an asset URL, because the URL is written into HTML attributes and CSS `url()` values.
 */
const UNSAFE_URL_CHARACTERS = /[\s"'<>()\\]/;

/**
 * A `..` path segment.
 */
const PARENT_SEGMENT = /(^|\/)\.\.(\/|$)/;

/**
 * An asset URL: either a same-origin absolute path (a single leading `/`, no `..` segment) or an `https:` URL, in both cases free of whitespace, quotes, angle brackets, parentheses and backslashes.
 */
const AssetUrlSchema = z
  .string()
  .refine(isSafeAssetUrl, 'Expected a same-origin path starting with a single / or an https: URL');

/**
 * A plain font family name: letters, digits, spaces, `_` and `-`, unquoted and without surrounding whitespace.
 */
const FontNameSchema = z
  .string()
  .regex(/^[A-Za-z0-9 _-]+$/, 'Expected an unquoted font family name of letters, digits, spaces, _ and -')
  .refine((name) => name.trim() === name, 'Expected no leading or trailing whitespace');

/**
 * One element of `supportedLocales`.
 */
const LocaleSchema = z.strictObject({
  code: z.string().min(1),
  name: z.string().min(1),
  isDefault: z.boolean().optional()
});

/**
 * The validation schema of {@link StaticSettings}.
 *
 * It is strict at every level, array elements and each `dataAdapter` variant included, so a mistyped key fails instead of being ignored. `resolveStaticSettings` validates the merged settings with it, which is how an instance overlay is checked at build time. {@link StaticSettingsSchemaParity} keeps the schema equal to the type.
 */
export const StaticSettingsSchema = z.strictObject({
  /** Settings related to the administrative functions. */
  admin: z.strictObject({
    /** The admin email of the application. */
    email: z.email()
  }),
  /** The version of the app and the handling of saved user data. */
  appVersion: z.strictObject({
    /** The current version of the app. */
    version: z.number().int().nonnegative(),
    /** Saved user data of a lower version is reset. */
    requireUserDataVersion: z.number().int().nonnegative(),
    /** The url of the source code for the app. */
    source: z.url()
  }),
  /** The data adapter, one of the two variants. */
  dataAdapter: z.discriminatedUnion('type', [
    z.strictObject({
      type: z.literal('local'),
      supportsContestantApp: z.literal(false),
      supportsAdminApp: z.literal(false),
      pageSize: z.number().int().positive()
    }),
    z.strictObject({
      type: z.literal('supabase'),
      supportsContestantApp: z.literal(true),
      supportsAdminApp: z.literal(true),
      pageSize: z.number().int().positive()
    })
  ]),
  /** The brand colour inputs of the light and dark schemes, checked for contrast by `deriveTheme`. */
  colors: ThemeInputSchema.superRefine(reportContrastFailures),
  /** The main font. */
  font: z.strictObject({
    /** The plain font family name. */
    name: FontNameSchema,
    /** The download url of the font. */
    url: AssetUrlSchema,
    /** The fallback font family. */
    style: z.enum(['sans', 'serif']).optional()
  }),
  /** The supported locales, at least one and at most one of them the default. */
  supportedLocales: z
    .array(LocaleSchema)
    .min(1)
    .refine(
      (locales) => locales.filter((locale) => locale.isDefault === true).length <= 1,
      'supportedLocales may mark at most one locale as isDefault'
    )
    .readonly(),
  /** The static fallback logo. */
  logo: z
    .strictObject({
      /** The logo for a light background. */
      url: AssetUrlSchema,
      /** The logo for a dark background. */
      urlDark: AssetUrlSchema.optional()
    })
    .optional()
});

/**
 * A compile-time check that {@link StaticSettingsSchema} describes exactly {@link StaticSettings}: a member added to, removed from or retyped in only one of the two, optional members included, fails `typecheck` here.
 */
export type StaticSettingsSchemaParity = [
  Expect<MutuallyAssignable<z.infer<typeof StaticSettingsSchema>, StaticSettings>>,
  Expect<MutuallyAssignable<DeepRequired<z.infer<typeof StaticSettingsSchema>>, DeepRequired<StaticSettings>>>
];

/**
 * Add one issue per contrast failure of the theme `colors` derive, at the path of the failing scheme. Colours that fail the shape or hex checks are left to those checks' own issues.
 * @param colors - The colour inputs.
 * @param context - The refinement context.
 */
function reportContrastFailures(colors: ThemeInput, context: z.RefinementCtx): void {
  if (!ThemeInputSchema.safeParse(colors).success) return;
  try {
    deriveTheme(colors);
  } catch (error) {
    if (!(error instanceof ThemeContrastError)) throw error;
    for (const failure of error.failures)
      context.addIssue({
        code: 'custom',
        path: [failure.scheme === 'light' ? 'light' : 'dark'],
        message: formatContrastFailure(failure)
      });
  }
}

/**
 * Whether `url` is a same-origin absolute path or an `https:` URL containing none of {@link UNSAFE_URL_CHARACTERS}.
 */
function isSafeAssetUrl(url: string): boolean {
  if (UNSAFE_URL_CHARACTERS.test(url)) return false;
  if (url.startsWith('/')) return !url.startsWith('//') && !PARENT_SEGMENT.test(url);
  try {
    return new URL(url).protocol === 'https:';
  } catch {
    return false;
  }
}
