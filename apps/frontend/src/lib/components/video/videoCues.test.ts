import { describe, expect, it } from 'vitest';
import { sanitizeHtml } from '#lib/utils/sanitize.ts';
import { buildTranscript, END_EPS, findCue, getVideoType, isAtEnd, stripQueryAndFragment } from './videoCues';

/**
 * Specification for the cue and transcript helpers.
 *
 * jsdom has no `VTTCue`, so cues are plain objects cast to `TextTrackCue` and a track is a plain object holding them.
 */
function cue(text: unknown, startTime = 0): TextTrackCue {
  return { startTime, endTime: startTime + 1, text } as unknown as TextTrackCue;
}

function track(cues: Array<TextTrackCue> | null): TextTrack {
  return { cues } as unknown as TextTrack;
}

describe('buildTranscript', () => {
  it.each<[string, TextTrack | undefined, string | undefined]>([
    ['no track', undefined, undefined],
    ['a track without cues', track(null), undefined],
    ['two plain cues, one paragraph each', track([cue('Hello'), cue('world')]), '<p>Hello</p>\n<p>world</p>'],
    [
      'a trailing dash continues into the next cue',
      track([cue('This goes –'), cue('on and on')]),
      '<p> This goes  on and on</p>'
    ],
    ['an unfinished continuation is still emitted', track([cue('Unfinished –')]), '<p> Unfinished </p>'],
    ['non-text cues are skipped', track([cue({ not: 'text' }), cue('Only this')]), '<p>Only this</p>']
  ])('%s', (_label, input, expected) => {
    expect(buildTranscript(input), 'the transcript must match the shell’s current output').toBe(expected);
  });

  it('keeps cue markup as text, made safe only by sanitizeHtml', () => {
    const payload = '<img src=x onerror=alert(1)>Hi';
    const transcript = buildTranscript(track([cue(payload)]));
    expect(transcript, 'the transcript is raw by design').toContain(payload);
    expect(sanitizeHtml(transcript), 'rendering must go through sanitizeHtml').not.toContain('onerror');
  });

  it('strips a script through sanitizeHtml', () => {
    const transcript = buildTranscript(track([cue('<script>alert(1)</script>Hi')]));
    expect(sanitizeHtml(transcript)).not.toContain('<script');
  });
});

describe('findCue', () => {
  const cues = [{ startTime: 0 }, { startTime: 2 }, { startTime: 4 }];
  it.each<[number, number]>([
    [-1, -1],
    [0, 0],
    [3, 1],
    [10, 2]
  ])('at %s returns cue %s', (timepoint, expected) => {
    expect(findCue(cues, timepoint), 'the cue current or last shown at the time').toBe(expected);
  });

  it.each([null, undefined])('throws when cues are %s', (absent) => {
    expect(() => findCue(absent, 1)).toThrow('No cues available.');
  });
});

describe('stripQueryAndFragment', () => {
  it.each<[string | undefined, string | undefined]>([
    ['https://x/v.webm?token=a#t=1', 'https://x/v.webm'],
    ['https://x/v.webm#t=1', 'https://x/v.webm'],
    ['https://x/v.webm', 'https://x/v.webm'],
    [undefined, undefined]
  ])('%s → %s', (url, expected) => {
    expect(stripQueryAndFragment(url)).toBe(expected);
  });
});

describe('getVideoType', () => {
  it.each<[string, string | undefined]>([
    ['/a/b.webm', 'video/webm'],
    ['/a/b.mp4', 'video/mp4'],
    ['/a/b', undefined]
  ])('%s → %s', (src, expected) => {
    expect(getVideoType(src)).toBe(expected);
  });
});

describe('isAtEnd', () => {
  it('uses the same margin as the player', () => {
    expect(END_EPS).toBe(0.05);
  });

  it.each<[number, number, boolean]>([
    [9.99, 10, true],
    [10, 10, true],
    [9.96, 10, true],
    [9.9, 10, false],
    [0, 10, false]
  ])('%s of %s → %s', (timepoint, duration, expected) => {
    expect(isAtEnd(timepoint, duration), 'within END_EPS of the duration counts as the end').toBe(expected);
  });
});
