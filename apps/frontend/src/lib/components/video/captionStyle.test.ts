import { calcContrast, parseColorString } from '@openvaa/app-shared';
import { describe, expect, it } from 'vitest';
import { CAPTION_PRESET_COLOURS, CAPTION_TRANSLUCENT_ALPHA, captionStyle } from './captionStyle';
import { CAPTION_BACKGROUNDS, CAPTION_COLOURS, DEFAULT_VIDEO_VIEWER_PREFERENCES } from './videoViewerPreferences';
import type { RGB } from '@openvaa/app-shared';
import type { CaptionColour, VideoViewerPreferences } from './videoViewerPreferences';

/**
 * Specification for the caption style lookup.
 *
 * Every returned value comes from a lookup table. The contrast rows compute the WCAG ratio of each colour preset's text over its background composited at the background's alpha on the worst-case picture pixel, pure white or pure black, so the 4.5:1 claim is measured rather than asserted.
 */

const WORST_CASE_PIXELS: Array<RGB> = [
  [255, 255, 255],
  [0, 0, 0]
];

function rgb(hex: string): RGB {
  const parsed = parseColorString(hex);
  if (!parsed) throw new Error(`Unparseable colour ${hex}`);
  return parsed;
}

function composite(top: RGB, alpha: number, bottom: RGB): RGB {
  return top.map((channel, i) => channel * alpha + bottom[i] * (1 - alpha)) as RGB;
}

function worstContrast(colour: CaptionColour, alpha: number): number {
  const { text, background } = CAPTION_PRESET_COLOURS[colour];
  return Math.min(
    ...WORST_CASE_PIXELS.map((pixel) => calcContrast(rgb(text), composite(rgb(background), alpha, pixel)).contrast)
  );
}

function prefs(overrides: Partial<VideoViewerPreferences>): VideoViewerPreferences {
  return { ...DEFAULT_VIDEO_VIEWER_PREFERENCES, ...overrides };
}

describe('captionStyle', () => {
  it.each<[VideoViewerPreferences['captionSize'], string]>([
    ['100', '1em'],
    ['125', '1.25em'],
    ['150', '1.5em'],
    ['200', '2em']
  ])('maps size %s to font size %s', (captionSize, fontSize) => {
    expect(captionStyle(prefs({ captionSize }), { prefersMoreContrast: false }).fontSize).toBe(fontSize);
  });

  it('draws yellow text on a translucent black background without an outline', () => {
    const style = captionStyle(prefs({ captionColour: 'yellow', captionBackground: 'translucent' }), {
      prefersMoreContrast: false
    });
    expect(style.color).toBe('#ffff00');
    expect(style.backgroundColor).toBe(`rgb(0 0 0 / ${CAPTION_TRANSLUCENT_ALPHA})`);
    expect(CAPTION_TRANSLUCENT_ALPHA).toBe(0.75);
    expect(style.textShadow).toBeUndefined();
  });

  it('draws a solid background at alpha 1', () => {
    const style = captionStyle(prefs({ captionColour: 'white', captionBackground: 'solid' }), {
      prefersMoreContrast: false
    });
    expect(style.color).toBe('#ffffff');
    expect(style.backgroundColor).toBe('rgb(0 0 0 / 1)');
    expect(style.textShadow).toBeUndefined();
  });

  it('draws black text with no background inside a white outline', () => {
    const style = captionStyle(prefs({ captionColour: 'black', captionBackground: 'none' }), {
      prefersMoreContrast: false
    });
    expect(style.color).toBe('#000000');
    expect(style.backgroundColor).toBe('transparent');
    expect(style.textShadow).toBeTruthy();
    expect(style.textShadow).toContain('#ffffff');
    expect(style.textShadow).not.toContain('#000000');
  });

  it.each(CAPTION_BACKGROUNDS.flatMap((background) => CAPTION_COLOURS.map((colour) => [colour, background] as const)))(
    'forces a solid background for %s text on %s under prefers-contrast: more',
    (captionColour, captionBackground) => {
      const style = captionStyle(prefs({ captionColour, captionBackground }), { prefersMoreContrast: true });
      const [r, g, b] = rgb(CAPTION_PRESET_COLOURS[captionColour].background);
      expect(style.backgroundColor).toBe(`rgb(${r} ${g} ${b} / 1)`);
      expect(style.textShadow).toBeUndefined();
    }
  );

  it('never returns a value that is not in a lookup table', () => {
    const style = captionStyle({ ...prefs({}), captionColour: 'red;}body{' } as unknown as VideoViewerPreferences, {
      prefersMoreContrast: false
    });
    expect(JSON.stringify(style)).not.toContain('body');
  });
});

describe('caption preset contrast against the worst-case picture pixel', () => {
  it.each(CAPTION_COLOURS)('%s text on a solid background reaches 4.5:1', (colour) => {
    expect(worstContrast(colour, 1)).toBeGreaterThanOrEqual(4.5);
  });

  it.each(CAPTION_COLOURS)('%s text on a translucent background reaches 4.5:1', (colour) => {
    expect(worstContrast(colour, CAPTION_TRANSLUCENT_ALPHA)).toBeGreaterThanOrEqual(4.5);
  });

  it('measures a failure for white text at alpha 0.5', () => {
    expect(worstContrast('white', 0.5)).toBeLessThan(4.5);
  });
});
