import type { ResolvedTheme } from '@openvaa/app-shared';
import type { ResolvedFont } from '#lib/contexts/app/appCustomization.type.ts';

export type ProjectThemeProps = {
  /**
   * The project's palette in both schemes. When it is not given, the build-time theme of `app.css` applies.
   */
  theme?: ResolvedTheme;
  /**
   * The project's font. When it is not given, the static font applies.
   */
  font?: ResolvedFont;
};
