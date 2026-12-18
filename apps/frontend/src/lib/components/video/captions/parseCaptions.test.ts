import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { cueNodesToText } from './cueText';
import { MAX_CAPTION_CUES, MAX_CAPTION_TEXT_LENGTH, parseCaptions } from './parseCaptions';
import type { Cue, ParsedCaptions } from './cue.type';

/**
 * The malformed-file corpus of the lenient caption parser. Multi-line files live in `__fixtures__`, single timing lines are written inline.
 */
function fixture(name: string): string {
  return readFileSync(join(__dirname, '__fixtures__', name), 'utf8');
}

/** The comparable shape of a cue: its times, its plain text and its placement. */
function summary(cues: Array<Cue>): Array<[number, number, string, Cue['placement']]> {
  return cues.map((c) => [c.start, c.end, cueNodesToText(c.nodes), c.placement]);
}

/** One SRT cue around the given timing line. */
function srtCue(timing: string, text = 'Text'): string {
  return `1\n${timing}\n${text}\n`;
}

const CLEAN: Array<[number, number, string, Cue['placement']]> = [
  [1, 2.5, 'Hello there', 'bottom'],
  [3, 4, 'Second cue\non two lines', 'bottom'],
  [5, 6, 'Third', 'bottom']
];

describe('parseCaptions: the clean files', () => {
  it('parses an SRT file into sorted cues', () => {
    const parsed = parseCaptions(fixture('clean.srt'));
    expect(parsed.format).toBe('srt');
    expect(summary(parsed.cues)).toEqual(CLEAN);
    expect(parsed.skipped).toBe(0);
    expect(parsed.truncated).toBe(false);
  });

  it('parses a VTT file into the same cues, skipping its header, STYLE, REGION and NOTE blocks', () => {
    const parsed = parseCaptions(fixture('clean.vtt'));
    expect(parsed.format).toBe('vtt');
    expect(summary(parsed.cues), 'no block other than a cue may become a cue').toEqual(CLEAN);
    expect(parsed.skipped).toBe(0);
  });

  it('keeps the <i> markup of a payload as an element node', () => {
    const [, second] = parseCaptions(fixture('clean.srt')).cues;
    expect(second.nodes).toEqual([
      { type: 'text', text: 'Second ' },
      { type: 'i', children: [{ type: 'text', text: 'cue' }] },
      { type: 'text', text: '\non two lines' }
    ]);
  });
});

describe('parseCaptions: encodings and line endings', () => {
  it.each<[string, (text: string) => string]>([
    ['a byte-order mark', (text) => `\uFEFF${text}`],
    ['CRLF line endings', (text) => text.replace(/\n/g, '\r\n')],
    ['CR-only line endings', (text) => text.replace(/\n/g, '\r')],
    ['a BOM and CRLF together', (text) => `\uFEFF${text.replace(/\n/g, '\r\n')}`]
  ])('an SRT file with %s parses like the clean file', (_label, transform) => {
    expect(summary(parseCaptions(transform(fixture('clean.srt'))).cues)).toEqual(CLEAN);
  });

  it.each<[string, (text: string) => string]>([
    ['a byte-order mark', (text) => `\uFEFF${text}`],
    ['CRLF line endings', (text) => text.replace(/\n/g, '\r\n')],
    ['CR-only line endings', (text) => text.replace(/\n/g, '\r')]
  ])('a VTT file with %s parses like the clean file', (_label, transform) => {
    const parsed = parseCaptions(transform(fixture('clean.vtt')));
    expect(parsed.format, 'the BOM must not hide the header').toBe('vtt');
    expect(summary(parsed.cues)).toEqual(CLEAN);
  });
});

describe('parseCaptions: timestamps', () => {
  it.each<[string, string, number, number]>([
    ['a comma before the fraction', '00:00:01,500 --> 00:00:02,000', 1.5, 2],
    ['a full stop before the fraction', '00:00:01.500 --> 00:00:02.000', 1.5, 2],
    ['a one-digit fraction, read as tenths', '00:00:01,1 --> 00:00:02,000', 1.1, 2],
    ['a two-digit fraction, read as hundredths', '00:00:01,12 --> 00:00:02,000', 1.12, 2],
    ['a three-digit fraction', '00:00:01,123 --> 00:00:02,000', 1.123, 2],
    ['a missing fraction, read as whole seconds', '00:00:01 --> 00:00:02', 1, 2],
    ['missing hours', '01:02.000 --> 01:03.000', 62, 63],
    ['one-digit hours', '0:00:01,000 --> 0:00:02,000', 1, 2],
    ['hours above 99', '100:00:00,000 --> 100:00:01,000', 360_000, 360_001],
    ['one-digit minutes and seconds', '0:1:2,000 --> 0:1:3,000', 62, 63],
    ['stray spaces everywhere', '00 : 00 : 01 , 000   -->   00:00:02,000', 1, 2],
    ['a short arrow', '00:00:01,000 -> 00:00:02,000', 1, 2],
    ['an en dash arrow', '00:00:01,000 –> 00:00:02,000', 1, 2],
    ['leading and trailing whitespace', '   00:00:01,000 --> 00:00:02,000   ', 1, 2]
  ])('reads %s', (_label, timing, start, end) => {
    const parsed = parseCaptions(srtCue(timing));
    expect(parsed.cues).toHaveLength(1);
    expect(parsed.cues[0].start).toBeCloseTo(start, 6);
    expect(parsed.cues[0].end).toBeCloseTo(end, 6);
  });
});

describe('parseCaptions: blank lines and cue numbers', () => {
  it('keeps every cue with no blank line between cues, several blank lines and missing cue numbers', () => {
    const parsed = parseCaptions(fixture('blank-lines.srt'));
    expect(summary(parsed.cues), 'the cue number "2" before a timing line must not become text').toEqual(CLEAN);
    expect(parsed.skipped).toBe(0);
  });

  it('keeps a last payload line "42" that a blank line separates from the next cue, and drops a bare cue number', () => {
    const parsed = parseCaptions(fixture('cue-number.vtt'));
    expect(summary(parsed.cues)).toEqual([
      [1, 2, 'The answer is\n42', 'bottom'],
      [3, 4, 'Next cue', 'bottom'],
      [5, 6, 'Last cue', 'bottom']
    ]);
  });
});

describe('parseCaptions: broken cues', () => {
  it('skips a cue that ends before it starts, an unparseable timestamp and an empty payload, keeping the neighbours', () => {
    const parsed = parseCaptions(fixture('broken-cues.srt'));
    expect(summary(parsed.cues)).toEqual([
      [1, 2, 'Kept before', 'bottom'],
      [10, 11, 'Kept after', 'bottom']
    ]);
    expect(parsed.skipped, 'every skipped cue is counted').toBe(3);
  });

  it('skips a cue whose end equals its start', () => {
    const parsed = parseCaptions(srtCue('00:00:01,000 --> 00:00:01,000'));
    expect(parsed.cues).toEqual([]);
    expect(parsed.skipped).toBe(1);
  });

  it('keeps a payload line containing --> that is not a whole timing line', () => {
    const parsed = parseCaptions(srtCue('00:00:01,000 --> 00:00:02,000', 'Turn left --> then right\nA 00:00:01 --> B'));
    expect(summary(parsed.cues)).toEqual([[1, 2, 'Turn left --> then right\nA 00:00:01 --> B', 'bottom']]);
  });
});

describe('parseCaptions: order', () => {
  it('sorts stably by start, then end, and keeps overlapping cues', () => {
    expect(summary(parseCaptions(fixture('unsorted.srt')).cues)).toEqual([
      [1, 2, 'First, short', 'bottom'],
      [1, 3, 'First, long', 'bottom'],
      [2, 4, 'Overlaps', 'bottom'],
      [5, 6, 'Third', 'bottom']
    ]);
  });

  it('keeps the file order of cues with the same start and end', () => {
    const text = `${srtCue('00:00:01,000 --> 00:00:02,000', 'A')}\n${srtCue('00:00:01,000 --> 00:00:02,000', 'B')}`;
    expect(parseCaptions(text).cues.map((c) => cueNodesToText(c.nodes))).toEqual(['A', 'B']);
  });
});

describe('parseCaptions: placement', () => {
  it('reads only the VTT line setting: top for line 0 and 10%, bottom for -1, 90% and none', () => {
    expect(parseCaptions(fixture('placement.vtt')).cues.map((c) => c.placement)).toEqual([
      'top',
      'top',
      'bottom',
      'bottom',
      'bottom'
    ]);
  });

  it('reads SRT {\\an7}, {\\an8} and {\\an9} as top, strips every override and ignores coordinates', () => {
    expect(summary(parseCaptions(fixture('placement.srt')).cues)).toEqual([
      [1, 2, 'Top left', 'top'],
      [3, 4, 'Top centre', 'top'],
      [5, 6, 'Top right', 'top'],
      [7, 8, 'Bottom', 'bottom'],
      [9, 10, 'Plain', 'bottom']
    ]);
  });
});

describe('parseCaptions: content detection', () => {
  it('parses a file that starts with WEBVTT as VTT, whatever its name', () => {
    const misnamed = { name: 'captions.srt', text: fixture('placement.vtt') };
    const parsed = parseCaptions(misnamed.text);
    expect(parsed.format).toBe('vtt');
    expect(parsed.cues[0].placement, 'VTT settings are read').toBe('top');
  });

  it('parses a file without the header as SRT', () => {
    const misnamed = { name: 'captions.vtt', text: fixture('placement.srt') };
    const parsed = parseCaptions(misnamed.text);
    expect(parsed.format).toBe('srt');
    expect(parsed.cues[0].placement, 'SRT overrides are read').toBe('top');
  });

  it('does not take a later WEBVTT line for the header', () => {
    expect(parseCaptions(`\n\n${srtCue('00:00:01,000 --> 00:00:02,000', 'WEBVTT')}`).format).toBe('srt');
  });
});

describe('parseCaptions: empty, garbage and limits', () => {
  it.each<[string, string]>([
    ['an empty string', ''],
    ['whitespace only', ' \n\n\t\r\n'],
    ['a bare header', 'WEBVTT'],
    ['random garbage', 'lorem ipsum\n<<>>&&;;\n-->\n12\n:::\n00:00\n\u0000\uFFFF\n-> --> -->\n99:99:99,999 --> x']
  ])('parses %s to no cues without throwing', (_label, text) => {
    let parsed: ParsedCaptions | undefined;
    expect(() => (parsed = parseCaptions(text))).not.toThrow();
    expect(parsed?.cues).toEqual([]);
    expect(parsed?.truncated).toBe(false);
  });

  it(`returns exactly ${MAX_CAPTION_CUES} cues of a longer file and reports the truncation`, () => {
    const lines: Array<string> = [];
    for (let i = 0; i <= MAX_CAPTION_CUES; i++) lines.push(`${i}:00:00,000 --> ${i}:00:01,000\nx\n`);
    const parsed = parseCaptions(lines.join('\n'));
    expect(parsed.cues).toHaveLength(MAX_CAPTION_CUES);
    expect(parsed.truncated).toBe(true);
  });

  it(`stops at ${MAX_CAPTION_TEXT_LENGTH} characters and reports the truncation`, () => {
    const head = srtCue('00:00:01,000 --> 00:00:02,000', 'Kept');
    const parsed = parseCaptions(`${head}\n${'a'.repeat(MAX_CAPTION_TEXT_LENGTH)}`);
    expect(parsed.truncated).toBe(true);
    expect(summary(parsed.cues), 'the cues before the limit are kept').toEqual([[1, 2, 'Kept', 'bottom']]);
  });

  it('parses a 200 000-character line of timestamp-like repeats in under 200 ms', () => {
    const line = '0:0:0:0:'.repeat(25_000);
    const text = `${line}\n${line} --> ${line}\n1\n${srtCue('00:00:01,000 --> 00:00:02,000')}`;
    const started = performance.now();
    const parsed = parseCaptions(text);
    const elapsed = performance.now() - started;
    expect(elapsed, 'the timing pattern must not backtrack catastrophically').toBeLessThan(200);
    expect(parsed.cues).toHaveLength(1);
  });
});
