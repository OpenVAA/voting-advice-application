import { describe, expect, it } from 'vitest';
import {
  CAPTION_BACKGROUNDS,
  CAPTION_COLOURS,
  CAPTION_SIZES,
  DEFAULT_VIDEO_VIEWER_PREFERENCES,
  PLAYBACK_RATES,
  sanitizeVideoViewerPreferences
} from './videoViewerPreferences';

/**
 * Specification for the viewer preference model.
 *
 * A stored preferences value is untrusted: it is sanitised member by member, and any member outside its allowlist falls back to its default, so no raw stored string can reach a class or a style.
 */
describe('viewer preference option lists', () => {
  it('lists the allowed values of every member', () => {
    expect(CAPTION_SIZES).toEqual(['100', '125', '150', '200']);
    expect(CAPTION_COLOURS).toEqual(['white', 'yellow', 'black']);
    expect(CAPTION_BACKGROUNDS).toEqual(['solid', 'translucent', 'none']);
    expect(PLAYBACK_RATES).toEqual([0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2]);
  });

  it('defaults to normal size, white text, a translucent background and normal speed', () => {
    expect(DEFAULT_VIDEO_VIEWER_PREFERENCES).toEqual({
      captionSize: '100',
      captionColour: 'white',
      captionBackground: 'translucent',
      playbackRate: 1
    });
  });
});

describe('sanitizeVideoViewerPreferences', () => {
  it.each<[string, unknown]>([
    ['undefined', undefined],
    ['null', null],
    ['a string', 'solid'],
    ['an array', ['150', 'yellow', 'none', 1.5]],
    ['a number', 2]
  ])('returns the defaults for %s', (_label, value) => {
    expect(sanitizeVideoViewerPreferences(value)).toEqual(DEFAULT_VIDEO_VIEWER_PREFERENCES);
  });

  it('keeps a fully valid value unchanged', () => {
    const value = { captionSize: '150', captionColour: 'yellow', captionBackground: 'none', playbackRate: 1.5 };
    expect(sanitizeVideoViewerPreferences(value)).toEqual(value);
  });

  it('falls back to the default per member for a tampered value', () => {
    expect(
      sanitizeVideoViewerPreferences({
        captionSize: '999',
        captionColour: 'red;}body{',
        captionBackground: 'solid',
        playbackRate: 3
      })
    ).toEqual({
      captionSize: '100',
      captionColour: 'white',
      captionBackground: 'solid',
      playbackRate: 1
    });
  });

  it('rejects a playback rate stored as a string and drops unknown keys', () => {
    const result = sanitizeVideoViewerPreferences({ playbackRate: '1.5', extra: 'x', style: 'color:red' });
    expect(result).toEqual(DEFAULT_VIDEO_VIEWER_PREFERENCES);
    expect(Object.keys(result).sort()).toEqual(['captionBackground', 'captionColour', 'captionSize', 'playbackRate']);
  });

  it('returns a fresh object, not the shared defaults', () => {
    const result = sanitizeVideoViewerPreferences(undefined);
    expect(result).not.toBe(DEFAULT_VIDEO_VIEWER_PREFERENCES);
  });
});
