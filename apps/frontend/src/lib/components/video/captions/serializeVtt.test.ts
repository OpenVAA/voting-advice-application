import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { cueNodesToText } from './cueText';
import { parseCaptions } from './parseCaptions';
import { serializeVtt } from './serializeVtt';
import type { Cue } from './cue.type';

/**
 * Specification for the VTT serializer behind the native text track. Its output must read back to the same cues, and no cue text may escape its cue.
 */
function fixture(name: string): string {
  return readFileSync(join(__dirname, '__fixtures__', name), 'utf8');
}

/** A bottom cue holding one text node. */
function textCue(start: number, end: number, text: string): Cue {
  return { start, end, nodes: [{ type: 'text', text }], placement: 'bottom' };
}

const FIXTURES = [
  'blank-lines.srt',
  'broken-cues.srt',
  'clean.srt',
  'clean.vtt',
  'cue-number.vtt',
  'placement.srt',
  'placement.vtt',
  'unsorted.srt'
];

describe('serializeVtt: round trip', () => {
  it.each(FIXTURES)('%s reads back to the same cues', (name) => {
    const first = parseCaptions(fixture(name)).cues;
    expect(first.length).toBeGreaterThan(0);
    const again = parseCaptions(serializeVtt(first));
    expect(again.format).toBe('vtt');
    expect(again.skipped).toBe(0);
    expect(again.cues).toEqual(first);
  });

  it('keeps markup and escaped characters through the round trip', () => {
    const cues: Array<Cue> = [
      {
        start: 1,
        end: 2,
        nodes: [
          { type: 'text', text: 'Tom & Jerry ' },
          { type: 'i', children: [{ type: 'text', text: 'say' }] },
          { type: 'text', text: ' a < b > c' }
        ],
        placement: 'bottom'
      }
    ];
    expect(parseCaptions(serializeVtt(cues)).cues).toEqual(cues);
  });
});

describe('serializeVtt: output', () => {
  it('starts with the WEBVTT header and writes no cue ids', () => {
    const vtt = serializeVtt([textCue(1, 2, 'One'), textCue(3, 4, 'Two')]);
    expect(vtt.startsWith('WEBVTT\n\n')).toBe(true);
    expect(vtt).toBe('WEBVTT\n\n00:00:01.000 --> 00:00:02.000\nOne\n\n00:00:03.000 --> 00:00:04.000\nTwo\n');
  });

  it('formats hours, minutes, seconds and milliseconds', () => {
    expect(serializeVtt([textCue(3661.5, 3662, 'x')])).toContain('01:01:01.500 --> 01:01:02.000');
  });

  it('places a top cue with line:0', () => {
    const vtt = serializeVtt([{ ...textCue(1, 2, 'Top'), placement: 'top' }]);
    expect(vtt).toContain('00:00:01.000 --> 00:00:02.000 line:0\n');
    expect(parseCaptions(vtt).cues[0].placement).toBe('top');
  });

  it('escapes markup-like text', () => {
    const vtt = serializeVtt([textCue(1, 2, '<script>alert(1)</script> & co')]);
    expect(vtt).toContain('&lt;script&gt;alert(1)&lt;/script&gt; &amp; co');
    expect(vtt).not.toContain('<script>');
  });

  it('writes an arrow in the text so that it cannot start a cue', () => {
    const vtt = serializeVtt([textCue(1, 2, 'a --> b'), textCue(3, 4, 'next')]);
    expect(vtt).toContain('a --&gt; b');
    const again = parseCaptions(vtt).cues;
    expect(again).toHaveLength(2);
    expect(cueNodesToText(again[0].nodes)).toBe('a --> b');
  });

  it('collapses blank lines inside a payload so that the cue does not split', () => {
    const vtt = serializeVtt([textCue(1, 2, 'first\n\n  \nsecond'), textCue(3, 4, 'next')]);
    const again = parseCaptions(vtt);
    expect(again.cues).toHaveLength(2);
    expect(again.skipped).toBe(0);
    expect(cueNodesToText(again.cues[0].nodes)).toBe('first\nsecond');
  });

  it('cannot smuggle a whole timing line or a cue in through the text', () => {
    const hostile = 'x\n\n00:00:09.000 --> 00:00:10.000\nInjected';
    const again = parseCaptions(serializeVtt([textCue(1, 2, hostile)]));
    expect(again.cues).toHaveLength(1);
    expect(again.cues[0].start).toBe(1);
  });

  it('serializes no cues to the bare header', () => {
    expect(serializeVtt([])).toBe('WEBVTT\n');
  });
});
