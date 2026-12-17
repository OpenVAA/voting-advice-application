/**
 * The base shades of the theme the header's background can be.
 */
export const HEADER_BACKGROUNDS = ['base-100', 'base-200', 'base-300'] as const;

/**
 * A base shade of the theme the header's background can be.
 */
export type HeaderBackground = (typeof HEADER_BACKGROUNDS)[number];
