import { describe, expect, it } from 'vitest';
import { DEFAULT_VIDEO_VIEWER_PREFERENCES, sanitizeVideoViewerPreferences } from './videoViewerPreferences';

/**
 * Specification for the viewer preference model.
 *
 * A stored preferences value is untrusted: it is sanitised member by member, and any member outside its allowlist falls back to its default, so no raw stored string can reach a class or a style.
 */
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
    const value = { captionSize: '150', captionColor: 'yellow', captionBackground: 'none', playbackRate: 1.5 };
    expect(sanitizeVideoViewerPreferences(value)).toEqual(value);
  });

  it('falls back to the default per member for a tampered value', () => {
    expect(
      sanitizeVideoViewerPreferences({
        captionSize: '999',
        captionColor: 'red;}body{',
        captionBackground: 'solid',
        playbackRate: 3
      })
    ).toEqual({
      captionSize: '100',
      captionColor: 'white',
      captionBackground: 'solid',
      playbackRate: 1
    });
  });

  it('rejects a playback rate stored as a string and drops unknown keys', () => {
    const result = sanitizeVideoViewerPreferences({ playbackRate: '1.5', extra: 'x', style: 'color:red' });
    expect(result).toEqual(DEFAULT_VIDEO_VIEWER_PREFERENCES);
    expect(Object.keys(result).sort()).toEqual(['captionBackground', 'captionColor', 'captionSize', 'playbackRate']);
  });

  it('returns a fresh object, not the shared defaults', () => {
    const result = sanitizeVideoViewerPreferences(undefined);
    expect(result).not.toBe(DEFAULT_VIDEO_VIEWER_PREFERENCES);
  });
});
