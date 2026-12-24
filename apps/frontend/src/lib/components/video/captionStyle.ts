/**
 * The inline style of the caption overlay, built from the viewer's preferences.
 *
 * Every returned value is built from lookup tables keyed by a sanitised preference member, so no stored value ever reaches a style.
 */

import { sanitizeVideoViewerPreferences } from './videoViewerPreferences';
import type { CaptionBackground, CaptionColor, CaptionSize, VideoViewerPreferences } from './videoViewerPreferences';

/**
 * The alpha of the semi-transparent background. At 0.75 the lightest preset text still reaches about 9.7:1 against its background composited over a pure white picture, well above 4.5:1, whereas 0.5 would fall below it.
 */
export const CAPTION_TRANSLUCENT_ALPHA = 0.75;

/**
 * The text and background colour of each colour preset, as hex.
 */
export const CAPTION_PRESET_COLORS: Readonly<Record<CaptionColor, { text: string; background: string }>> =
  Object.freeze({
    white: { text: '#ffffff', background: '#000000' },
    yellow: { text: '#ffff00', background: '#000000' },
    black: { text: '#000000', background: '#ffffff' }
  });

const FONT_SIZE: Readonly<Record<CaptionSize, string>> = Object.freeze({
  '100': '1em',
  '125': '1.25em',
  '150': '1.5em',
  '200': '2em'
});

const OUTLINE_OFFSETS = ['-1px -1px', '0 -1px', '1px -1px', '-1px 0', '1px 0', '-1px 1px', '0 1px', '1px 1px'];

function outline(color: string): string {
  return [...OUTLINE_OFFSETS.map((offset) => `${offset} 0 ${color}`), `0 0 2px ${color}`].join(', ');
}

const OUTLINE: Readonly<Record<CaptionColor, string>> = Object.freeze({
  white: outline(CAPTION_PRESET_COLORS.white.background),
  yellow: outline(CAPTION_PRESET_COLORS.yellow.background),
  black: outline(CAPTION_PRESET_COLORS.black.background)
});

function backgroundColor(color: string, background: CaptionBackground): string {
  if (background === 'none') return 'transparent';
  if (background === 'solid') return color;
  return `color-mix(in srgb, ${color} ${CAPTION_TRANSLUCENT_ALPHA * 100}%, transparent)`;
}

/**
 * The caption overlay's inline style properties.
 */
export type CaptionStyle = {
  fontSize: string;
  color: string;
  backgroundColor: string;
  textShadow: string | undefined;
};

/**
 * The caption style for the viewer's preferences. With `prefersMoreContrast` the background is solid whatever the stored choice.
 * @param prefs - The viewer's preferences; sanitised again here, so an unchecked value yields the defaults per member.
 * @param options - `prefersMoreContrast`: whether the user agent reports `prefers-contrast: more`.
 * @returns The style properties, each built from the lookup tables.
 */
export function captionStyle(
  prefs: VideoViewerPreferences,
  { prefersMoreContrast }: { prefersMoreContrast: boolean }
): CaptionStyle {
  const { captionSize, captionColor, captionBackground } = sanitizeVideoViewerPreferences(prefs);
  const background: CaptionBackground = prefersMoreContrast ? 'solid' : captionBackground;
  return {
    fontSize: FONT_SIZE[captionSize],
    color: CAPTION_PRESET_COLORS[captionColor].text,
    backgroundColor: backgroundColor(CAPTION_PRESET_COLORS[captionColor].background, background),
    textShadow: background === 'none' ? OUTLINE[captionColor] : undefined
  };
}
