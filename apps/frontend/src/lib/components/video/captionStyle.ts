/**
 * The inline style of the caption overlay, built from the viewer's preferences.
 *
 * Every returned value comes from a lookup table keyed by a sanitised preference member, so no stored value ever reaches a style.
 */

import { sanitizeVideoViewerPreferences } from './videoViewerPreferences';
import type { CaptionBackground, CaptionColour, CaptionSize, VideoViewerPreferences } from './videoViewerPreferences';

/**
 * The alpha of the semi-transparent background. At 0.75 the lightest preset text still reaches about 9.7:1 against its background composited over a pure white picture, well above 4.5:1, whereas 0.5 would fall below it.
 */
export const CAPTION_TRANSLUCENT_ALPHA = 0.75;

/**
 * The text and background colour of each colour preset, as hex.
 */
export const CAPTION_PRESET_COLOURS: Readonly<Record<CaptionColour, { text: string; background: string }>> =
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

const BACKGROUND_RGB: Readonly<Record<CaptionColour, string>> = Object.freeze({
  white: '0 0 0',
  yellow: '0 0 0',
  black: '255 255 255'
});

const BACKGROUND_ALPHA: Readonly<Record<Exclude<CaptionBackground, 'none'>, string>> = Object.freeze({
  solid: '1',
  translucent: String(CAPTION_TRANSLUCENT_ALPHA)
});

const OUTLINE_OFFSETS = ['-1px -1px', '0 -1px', '1px -1px', '-1px 0', '1px 0', '-1px 1px', '0 1px', '1px 1px'];

function outline(colour: string): string {
  return [...OUTLINE_OFFSETS.map((offset) => `${offset} 0 ${colour}`), `0 0 2px ${colour}`].join(', ');
}

const OUTLINE: Readonly<Record<CaptionColour, string>> = Object.freeze({
  white: outline(CAPTION_PRESET_COLOURS.white.background),
  yellow: outline(CAPTION_PRESET_COLOURS.yellow.background),
  black: outline(CAPTION_PRESET_COLOURS.black.background)
});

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
 * @returns The style properties, each taken from a lookup table.
 */
export function captionStyle(
  prefs: VideoViewerPreferences,
  { prefersMoreContrast }: { prefersMoreContrast: boolean }
): CaptionStyle {
  const { captionSize, captionColour, captionBackground } = sanitizeVideoViewerPreferences(prefs);
  const background: CaptionBackground = prefersMoreContrast ? 'solid' : captionBackground;
  return {
    fontSize: FONT_SIZE[captionSize],
    color: CAPTION_PRESET_COLOURS[captionColour].text,
    backgroundColor:
      background === 'none' ? 'transparent' : `rgb(${BACKGROUND_RGB[captionColour]} / ${BACKGROUND_ALPHA[background]})`,
    textShadow: background === 'none' ? OUTLINE[captionColour] : undefined
  };
}
