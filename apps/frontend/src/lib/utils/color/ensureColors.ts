import { adjustContrast } from '@openvaa/app-shared';
import { STATIC_THEME } from './staticTheme.ts';
import { HEX_COLOR } from './toHexColor.ts';
import type { ResolvedTheme } from '@openvaa/app-shared';
import type { Colors } from '@openvaa/data';

/**
 * The backgrounds a colour pair must stay legible on: `light` for the normal colour, `dark` for the dark one.
 */
export type ContrastBackgrounds = { light: string; dark: string };

/**
 * The base-300 of each scheme of the build-time theme, which colours are checked against when the project has no theme of its own.
 */
export const STATIC_CONTRAST_BACKGROUNDS: ContrastBackgrounds = contrastBackgroundsOf(STATIC_THEME);

/**
 * Ensure that a colour pair has a sufficient contrast ratio on the background of each theme, and that nothing but a colour is returned. Each member is parsed and adjusted, and a member that is absent or cannot be parsed counts as absent: the normal colour is then the empty string, and the dark colour is constructed from the normal one, or is the empty string when there is none. A returned member is therefore a hex colour or the empty string and never the text that was passed in, so it is safe to write into a `style` attribute.
 * @param normal - The light theme color
 * @param dark - The dark theme color
 * @param backgrounds - The background of each scheme. Default: the build-time theme's.
 * @returns An object with the adjusted colors
 */
export function ensureColors(
  { normal, dark }: Partial<Colors>,
  backgrounds: ContrastBackgrounds = STATIC_CONTRAST_BACKGROUNDS
): WithRequired<Colors, 'dark'> {
  const ensuredNormal = adjustedOrNothing(normal, backgrounds.light);
  return {
    normal: ensuredNormal,
    dark: adjustedOrNothing(dark, backgrounds.dark) || adjustedOrNothing(ensuredNormal, backgrounds.dark)
  };
}

/**
 * The backgrounds a theme's colours are checked against: the base-300 of each scheme, which is the darkest surface of the light scheme and the lightest of the dark one, so a colour legible on it is legible on every surface of its scheme.
 * @param theme - A resolved theme, or nothing.
 * @returns The theme's backgrounds, or `undefined` when there is no theme.
 */
export function contrastBackgroundsOf(theme: ResolvedTheme): ContrastBackgrounds;
export function contrastBackgroundsOf(theme?: ResolvedTheme): ContrastBackgrounds | undefined;
export function contrastBackgroundsOf(theme?: ResolvedTheme): ContrastBackgrounds | undefined {
  return theme ? { light: theme.light['base-300'], dark: theme.dark['base-300'] } : undefined;
}

/**
 * Adjust the colour of each object for contrast on a project theme's backgrounds.
 * @param objects - Objects whose colours were adjusted for the build-time theme, or not at all.
 * @param theme - The project's resolved theme, or nothing.
 * @returns The same array when there is no theme, otherwise new objects with re-adjusted colours; an object without a colour is kept as it is.
 */
export function recolorForTheme<TObject extends { color?: Partial<Colors> | null }>(
  objects: Array<TObject>,
  theme?: ResolvedTheme
): Array<TObject> {
  const backgrounds = contrastBackgroundsOf(theme);
  if (!backgrounds) return objects;
  return objects.map((o) => (o.color ? { ...o, color: ensureColors(o.color, backgrounds) } : o));
}

/**
 * A colour adjusted for contrast on a background.
 * @param color - The colour as stored, of whatever type the stored value turned out to have.
 * @param background - The background the colour is shown on.
 * @returns The adjusted colour as a hex colour, or the empty string when the value is not a colour the parser reads.
 */
function adjustedOrNothing(color: unknown, background: string): string {
  if (typeof color !== 'string' || color === '') return '';
  const adjusted = adjustContrast(color, background);
  return adjusted !== undefined && HEX_COLOR.test(adjusted) ? adjusted : '';
}
