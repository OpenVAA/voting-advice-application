import { z } from 'zod';

/**
 * A six-digit hex colour, e.g. `#2546a8`, the form the shipped settings use. The values are written into CSS, so this format is also what keeps a colour from escaping its declaration.
 */
const HexColorSchema = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Expected a six-digit hex colour, e.g. #2546a8');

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
 * The colours of one theme: the nine required keys and the six optional `*-content` keys. The same schema describes the light and the dark theme.
 */
const ThemeColorsSchema = z
  .strictObject({
    primary: HexColorSchema,
    secondary: HexColorSchema,
    accent: HexColorSchema,
    neutral: HexColorSchema,
    'base-100': HexColorSchema,
    'base-200': HexColorSchema,
    'base-300': HexColorSchema,
    warning: HexColorSchema,
    'line-color': HexColorSchema,
    /** The text colour on `primary`, also set as `success-content`. Omitting it keeps the built-in value. */
    'primary-content': HexColorSchema.optional(),
    /** The text colour on `secondary`. Omitting it keeps the built-in value. */
    'secondary-content': HexColorSchema.optional(),
    /** The text colour on `accent`, also set as `info-content`. Omitting it keeps the built-in value. */
    'accent-content': HexColorSchema.optional(),
    /** The text colour on `neutral`. Omitting it keeps the built-in value. */
    'neutral-content': HexColorSchema.optional(),
    /** The text colour on the `base-*` colours. Omitting it keeps the built-in value. */
    'base-content': HexColorSchema.optional(),
    /** The text colour on `warning`, also set as `error-content`. Omitting it keeps the built-in value. */
    'warning-content': HexColorSchema.optional()
  })
  .readonly();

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
 * The members shared by every `dataAdapter` variant.
 */
const dataAdapterBaseShape = {
  /**
   * Rows requested per page by the Supabase data provider's paged reads.
   *
   * It is declared on every variant because the client uses the Supabase data provider whatever `dataAdapter.type` names (`apps/frontend/src/lib/api/dataProvider.ts`), so a `local` configuration must not leave it unreadable.
   *
   * Must equal PostgREST `max_rows` — `apps/supabase/supabase/config.toml` sets `max_rows = 50000` locally, and a hosted project sets it in its API settings. A server cap below this value is caught by the provider's short-page guard, which issues one confirming request and logs a warning rather than truncating the read.
   */
  pageSize: z.number().int().positive()
};

/**
 * The validation schema of `StaticSettings`, and the source of that type.
 *
 * It is strict at every level, array elements and each `dataAdapter` variant included, so a mistyped key fails instead of being ignored. `resolveStaticSettings` validates the merged settings with it, which is how an instance overlay is checked at build time.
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
     * Settings defining the data adapters to use, which may be a database interface or one using local files. When using the `local` adapter, check also that the `LOCAL_DATA_DIR` environment variable is set correctly.
     */
    dataAdapter: z
      .discriminatedUnion('type', [
        z
          .strictObject({
            type: z.literal('local'),
            supportsContestantApp: z.literal(false),
            supportsAdminApp: z.literal(false),
            ...dataAdapterBaseShape
          })
          .readonly(),
        z
          .strictObject({
            type: z.literal('supabase'),
            supportsContestantApp: z.literal(true),
            supportsAdminApp: z.literal(true),
            ...dataAdapterBaseShape
          })
          .readonly()
      ])
      .readonly(),
    /**
     * The main DaisyUI colors used by the application, written into the frontend's DaisyUI light and dark themes at build time. These have to be defined separately for both the light (default) and dark themes. Only some of the named colors are used in the application: e.g., 'warning' is also used for 'error'. Every color is a six-digit hex value, e.g. `#2546a8`.
     */
    colors: z
      .strictObject({
        /**
         * The light (default) theme.
         */
        light: ThemeColorsSchema,
        /**
         * The dark theme.
         */
        dark: ThemeColorsSchema
      })
      .readonly(),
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
        urlDark: AssetUrlSchema.optional()
      })
      .readonly()
      .optional()
  })
  .readonly();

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
