import type { ThemeInput } from './theme/themeKeys';

/**
 *  These settings can only be set by editing the `staticSettings.ts` file and they cannot, thus, change after initialisation.
 */
export type StaticSettings = {
  /**
   * Settings related to the administrative functions.
   */
  readonly admin: {
    /**
     * The admin email of the application. When errors occur, users may be asked to contact this address.
     */
    readonly email: string;
  };
  /**
   * Settings related to the version of the app and handling of saved user data.
   */
  readonly appVersion: {
    /**
     * The current version of the app.
     */
    readonly version: number;
    /**
     * If the app version in which user data is last saved is smaller than this, the data will be reset.
     */
    readonly requireUserDataVersion: number;
    /**
     * The url of the source code for the app.
     */
    readonly source: string;
  };
  /**
   * Settings defining the data adapters to use, which may be a database interface or one using local files. When using the `local` adapter, check also that the `LOCAL_DATA_DIR` environment variable is set correctly.
   */
  readonly dataAdapter: LocalDataAdapter | SupabaseDataAdapter;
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
  readonly colors: ThemeInput;
  /**
   * The main font used in the application. Fallback sans-serif and emoji fonts will be added automatically.
   */
  readonly font: {
    /**
     * A plain font family name (letters, digits, spaces, `_`, `-`), unquoted, which the frontend quotes itself. You must also supply the url property.
     */
    readonly name: string;
    /**
     * The download url of the font, a same-origin path or an `https:` URL. This will be added to the <link> tag in the <head> section of the HTML.
     */
    readonly url: string;
    /**
     * The style of the font, i.e. 'sans' (the default) or 'serif', which will decide the fallback fonts to use.
     */
    readonly style?: 'sans' | 'serif';
  };
  /**
   * A list of the locales supported by the application.
   */
  readonly supportedLocales: ReadonlyArray<{
    /**
     * The ISO 639 locale code, e.g, 'en' or 'es-CO'.
     */
    readonly code: string;
    /**
     * The name of the language in the language itself, e.g. 'English' for locale 'en' or 'Suomi' for locale 'fi'.
     */
    readonly name: string;
    /**
     * Whether the language is the default language for the application. Only mark one language as the default language for the application.
     */
    readonly isDefault?: boolean;
  }>;
  /**
   * The static fallback logo, used when the backend supplies no `publisherLogo`.
   */
  readonly logo?: {
    /**
     * A same-origin path (e.g. a file under `instance/static/`) or an `https:` URL.
     */
    readonly url: string;
    /**
     * The version of the logo for a dark background, in the same form as `url`.
     */
    readonly urlDark?: string;
  };
};

/**
 * Settings shared by every `dataAdapter` variant, readable without narrowing on `type`.
 */
export type DataAdapterBase = {
  /**
   * Rows requested per page by the Supabase data provider's paged reads.
   *
   * It is declared on every variant because the client uses the Supabase data provider whatever `dataAdapter.type` names (`apps/frontend/src/lib/api/dataProvider.ts`), so a `local` configuration must not leave it unreadable.
   *
   * Must equal PostgREST `max_rows` — `apps/supabase/supabase/config.toml` sets `max_rows = 50000` locally, and a hosted project sets it in its API settings. A server cap below this value is caught by the provider's short-page guard, which issues one confirming request and logs a warning rather than truncating the read.
   */
  readonly pageSize: number;
};

export type LocalDataAdapter = DataAdapterBase & {
  readonly type: 'local';
  readonly supportsContestantApp: false;
  readonly supportsAdminApp: false;
};

export type SupabaseDataAdapter = DataAdapterBase & {
  readonly type: 'supabase';
  readonly supportsContestantApp: true;
  readonly supportsAdminApp: true;
};
