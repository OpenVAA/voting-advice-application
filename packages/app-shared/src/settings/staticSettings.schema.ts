import { z } from 'zod';
import { AssetUrlSchema, FontNameSchema } from './cssSafe.schema';
import { FONT_STYLES } from './theme/fontFallback';
import { reportThemeContrastFailures } from './theme/reportThemeContrastFailures';
import { ThemeInputSchema } from './theme/themeInput.schema';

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
     * Whether the locale is the fallback default, used until a project's own default locale is applied, and the build's base locale. Mark at most one.
     */
    isDefault: z.boolean().optional()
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
         * The deployment's default contact address, used for a project that stores no `admin.email` of its own. When errors occur, users may be asked to contact it.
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
     * The deployment's default brand colour inputs of the light and dark schemes, each a six-digit hex value, used for a project that stores no theme of its own in its app customization. The complete daisyUI palette and the application's per-scheme variables are derived from them by `deriveTheme` and written into the frontend's themes at build time.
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
     * The deployment's default font, used for a project that stores no font of its own in its app customization. Fallback sans-serif and emoji fonts will be added automatically.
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
        style: z.enum(FONT_STYLES).optional()
      })
      .readonly(),
    /**
     * The pool of locales the deployment supports, from which each project's offered locales are drawn: at least one, with at most one marked as the default.
     */
    supportedLocales: z
      .array(LocaleSchema)
      .min(1)
      .refine(
        (locales) => locales.filter((locale) => locale.isDefault === true).length <= 1,
        'supportedLocales may mark at most one locale as isDefault'
      )
      .readonly()
  })
  .readonly();
