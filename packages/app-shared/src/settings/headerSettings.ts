import { BASE_SHADE_KEYS } from './theme/themeKeys';

/**
 * The base shades of the theme the header's background can be.
 */
export const HEADER_BACKGROUNDS = BASE_SHADE_KEYS;

/**
 * A base shade of the theme the header's background can be.
 */
export type HeaderBackground = (typeof HEADER_BACKGROUNDS)[number];
