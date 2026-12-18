import { z } from 'zod';
import { AssetUrlSchema, FontNameSchema } from './cssSafe.schema';
import { ThemeInputSchema } from './theme/themeInput.schema';
import { reportThemeContrastFailures } from './theme/validateCustomization';

/**
 * One element of `supportedLocales`.
 */
const LocaleSchema = z
  .strictObject({
    /**
     * The ISO 639 locale code, e.g, 'en' or 'es-CO'.
     */
    code: z.string().min(1),
    /**
     * The name of the language in the language itself, e.g. 'English' for locale 'en' or 'Suomi' for locale 'fi'.
     */
    name: z.string().min(1),
    /**
     * Whether the language is the default language for the application. Only mark one language as the default language for the application.
     */
    isDefault: z.boolean().optional()
  })
  .readonly();

/**
 * One replacement logo of `publisherLogo.byLocale`.
 */
const LocaleLogoSchema = z
  .strictObject({
    /**
     * The logo for a light background, in the form of `publisherLogo.url`.
     */
    url: AssetUrlSchema,
    /**
     * The logo for a dark background, in the same form.
     */
    urlDark: AssetUrlSchema.optional()
  })
  .readonly();

/**
 * The validation schema of `StaticSettings`, and the source of that type.
 *
 * It is strict at every level, array elements included, so a mistyped key fails instead of being ignored. `resolveStaticSettings` validates the merged settings with it, which is how an instance overlay is checked at build time.
 */
export const StaticSettingsSchema = z
  .strictObject({
    /**
     * Settings related to the administrative functions.
     */
    admin: z
      .strictObject({
        /**
         * The admin email of the application. When errors occur, users may be asked to contact this address.
         */
        email: z.email()
      })
      .readonly(),
    /**
     * Settings related to the version of the app and handling of saved user data.
     */
    appVersion: z
      .strictObject({
        /**
         * The current version of the app.
         */
        version: z.number().int().nonnegative(),
        /**
         * If the app version in which user data is last saved is smaller than this, the data will be reset.
         */
        requireUserDataVersion: z.number().int().nonnegative(),
        /**
         * The url of the source code for the app.
         */
        source: z.url()
      })
      .readonly(),
    /**
     * Settings of the Supabase data provider.
     */
    dataAdapter: z
      .strictObject({
        /**
         * Rows requested per page by the Supabase data provider's paged reads.
         *
         * Must equal PostgREST `max_rows` — `apps/supabase/supabase/config.toml` sets `max_rows = 50000` locally, and a hosted project sets it in its API settings. A server cap below this value is caught by the provider's short-page guard, which issues one confirming request and logs a warning rather than truncating the read.
         */
        pageSize: z.number().int().positive()
      })
      .readonly(),
    /**
     * The brand colour inputs of the light and dark schemes, each a six-digit hex value. The complete daisyUI palette and the application's per-scheme variables are derived from them by `deriveTheme` and written into the frontend's themes at build time.
     *
     * - Each scheme gives `primary`, `secondary`, `accent`, `neutral`, `base-100` and `warning`. `success`, `info` and `error` follow `primary`, `accent` and `warning`.
     * - `tint` is the hue of the `base-200` and `base-300` shades; it defaults to `primary`.
     * - `overrides` pins any derived colour, such as `base-300` or `primary-content`.
     * - `dark` may be omitted, in which case it is derived from `light`.
     *
     * Every palette must pass the WCAG 2.1 AA contrast pairs of `THEME_CONTRAST_PAIRS`; brand colours and overrides are never adjusted, so a failing pair fails validation, naming the scheme, the pair and the ratio.
     */
    colors: ThemeInputSchema.superRefine(reportThemeContrastFailures),
    /**
     * The main font used in the application. Fallback sans-serif and emoji fonts will be added automatically.
     */
    font: z
      .strictObject({
        /**
         * A plain font family name (letters, digits, spaces, `_`, `-`), unquoted, which the frontend quotes itself. You must also supply the url property.
         */
        name: FontNameSchema,
        /**
         * The download url of the font, a same-origin path or an `https:` URL. This will be added to the <link> tag in the <head> section of the HTML. An `https:` URL on another host, such as Google Fonts, makes every voter's browser send its IP address and user agent to that host on every page load, before any consent; prefer a file under `instance/static/`.
         */
        url: AssetUrlSchema,
        /**
         * The style of the font, i.e. 'sans' (the default) or 'serif', which will decide the fallback fonts to use.
         */
        style: z.enum(['sans', 'serif']).optional()
      })
      .readonly(),
    /**
     * A list of the locales supported by the application, at least one and at most one of them the default.
     */
    supportedLocales: z
      .array(LocaleSchema)
      .min(1)
      .refine(
        (locales) => locales.filter((locale) => locale.isDefault === true).length <= 1,
        'supportedLocales may mark at most one locale as isDefault'
      )
      .readonly(),
    /**
     * The static fallback for the publisher logo, used when the backend's `appCustomization` supplies no `publisherLogo`.
     */
    publisherLogo: z
      .strictObject({
        /**
         * A same-origin path (e.g. a file under `instance/static/`) or an `https:` URL. An `https:` URL on another host makes every voter's browser send its IP address and user agent to that host on every page load, before any consent; prefer a file under `instance/static/`.
         */
        url: AssetUrlSchema,
        /**
         * The version of the logo for a dark background, in the same form as `url`.
         */
        urlDark: AssetUrlSchema.optional(),
        /**
         * Replacement logos keyed by locale code, each in the same form as `url` and `urlDark`. A locale without one shows `url` and `urlDark`. Every key must be the code of one of `supportedLocales`.
         */
        byLocale: z.record(z.string(), LocaleLogoSchema).readonly().optional()
      })
      .readonly()
      .optional()
  })
  .superRefine(reportUnsupportedLogoLocales)
  .readonly();

/**
 * Report each `publisherLogo.byLocale` key that is not the code of a supported locale, at its own path, so a mistyped locale fails the build instead of never being shown.
 */
function reportUnsupportedLogoLocales(
  settings: {
    supportedLocales: ReadonlyArray<{ code: string }>;
    publisherLogo?: { byLocale?: Readonly<Record<string, unknown>> };
  },
  context: z.RefinementCtx
): void {
  const codes = new Set(settings.supportedLocales.map(({ code }) => code));
  for (const locale of Object.keys(settings.publisherLogo?.byLocale ?? {})) {
    if (!codes.has(locale))
      context.addIssue({
        code: 'custom',
        path: ['publisherLogo', 'byLocale', locale],
        message: `publisherLogo.byLocale names '${locale}', which is not one of supportedLocales`
      });
  }
}
