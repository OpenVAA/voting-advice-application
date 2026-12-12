import { deriveTheme, staticSettings } from '@openvaa/app-shared';
import type { ResolvedTheme } from '@openvaa/app-shared';

/**
 * The light and dark palettes derived from the static settings' colours: the theme the build writes into `app.css`. Per-project colours come from the runtime theme instead.
 */
export const STATIC_THEME: ResolvedTheme = deriveTheme(staticSettings.colors);
