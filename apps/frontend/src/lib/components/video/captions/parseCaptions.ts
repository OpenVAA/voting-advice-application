import { parseCueText } from './cueText';
import type { Cue, CuePlacement, ParsedCaptions } from './cue.type';

/** The most cues one file yields; parsing stops there and reports the truncation. */
export const MAX_CAPTION_CUES = 10_000;

/** The most characters of one file that are parsed; the rest is dropped and the truncation reported. */
export const MAX_CAPTION_TEXT_LENGTH = 1_048_576;

/** One timestamp: hours optional and of any length, minutes and seconds of one or two digits, an optional fraction. */
const TIMESTAMP = String.raw`(?:(\d+) *: *)?(\d{1,2}) *: *(\d{1,2})(?: *[.,] *(\d+))?`;
/** A whole timing line: two timestamps around an arrow, then optional settings after whitespace. */
const TIMING_LINE = new RegExp(String.raw`^\s*${TIMESTAMP} *(?:--?>|[–—]>) *${TIMESTAMP}(?:\s(.*))?$`);
/** A line that looks like a timing line but does not parse: it starts a broken cue. */
const BROKEN_TIMING_LINE = /^\s*\d.*(?:--?>|[–—]>)/;
const BYTE_ORDER_MARK = new RegExp(`^${String.fromCharCode(0xfeff)}`);
const CUE_NUMBER = /^\s*\d+\s*$/;
const VTT_HEADER = /^WEBVTT(?:\s|$)/;
const VTT_BLOCK = /^(?:NOTE|STYLE|REGION)(?:[ \t]|$)/;
const VTT_LINE_SETTING = /(?:^|\s)line:(-?\d+(?:\.\d+)?)(%?)/;
const SRT_OVERRIDE = /\{\\[^{}]*\}/g;
const SRT_TOP_ALIGNMENT = /\{\\an[789]\}/;

type PendingCue = {
  start: number;
  end: number;
  settings: string;
  lines: Array<string>;
};

/**
 * Parse a VTT or SRT caption file into one sorted list of cues.
 *
 * The format is told by the content, never by the file name: after a byte-order mark and leading whitespace, a file that starts with `WEBVTT` is VTT and any other file is SRT. The parser is deliberately lenient:
 *
 * - `\r\n` and `\r` line endings and a byte-order mark are accepted.
 * - A timing line may use `,` or `.` before the fraction, omit the hours, use one or two digits for minutes and
 *   seconds, carry stray spaces and use `-->`, `->` or a dash and `>` as the arrow. The fraction is decimal: `1,5` is
 *   1.5 s, so `,5`, `,50` and `,500` all mean half a second.
 * - Cue numbers are optional. A bare number is a cue number only on the line directly before a timing line; a number
 *   separated from the next timing line by a blank line stays in its cue's text.
 * - A cue's text runs to the next blank line or the next whole timing line, so missing or extra blank lines are fine.
 *   A line containing an arrow that is not a whole timing line is text.
 * - A broken cue, whose timestamps do not parse, whose end is not after its start or whose text is empty, is left out
 *   and counted in `skipped`; the rest of the file still parses. Text that is not captions yields no cues.
 * - VTT `NOTE`, `STYLE` and `REGION` blocks are skipped. Of the VTT cue settings only `line` is read: a non-negative
 *   line number or a percentage below 50 places the cue at the top, anything else at the bottom.
 * - SRT `{\an7}`, `{\an8}` and `{\an9}` place the cue at the top; every `{\...}` override is removed from the text and
 *   trailing coordinates on the timing line are ignored.
 * - Cues are sorted stably by start and then end; overlapping cues are kept.
 * - At most `MAX_CAPTION_TEXT_LENGTH` characters and `MAX_CAPTION_CUES` cues are read; `truncated` reports a cut.
 *
 * @param text - The decoded text of the file.
 * @returns The format, the cues, the count of skipped cues and whether the input was truncated.
 */
export function parseCaptions(text: string): ParsedCaptions {
  let truncated = text.length > MAX_CAPTION_TEXT_LENGTH;
  const input = truncated ? text.slice(0, MAX_CAPTION_TEXT_LENGTH) : text;
  const normalized = input.replace(BYTE_ORDER_MARK, '').replace(/\r\n?/g, '\n');
  const format: ParsedCaptions['format'] = VTT_HEADER.test(normalized.trimStart()) ? 'vtt' : 'srt';

  const cues: Array<Cue> = [];
  let skipped = 0;
  let cue: PendingCue | undefined;
  // A block whose lines are not cue text: the VTT header, a NOTE, STYLE or REGION block, or a broken cue's text.
  let skipping = false;
  let headerSeen = format !== 'vtt';
  let full = false;

  function finish(): void {
    if (!cue) return;
    const built = buildCue(cue, format);
    cue = undefined;
    if (!built) {
      skipped++;
    } else if (cues.length >= MAX_CAPTION_CUES) {
      full = true;
      truncated = true;
    } else {
      cues.push(built);
    }
  }

  for (const line of normalized.split('\n')) {
    if (full) break;
    const timing = line.includes('>') ? TIMING_LINE.exec(line) : null;
    if (timing) {
      if (cue && CUE_NUMBER.test(cue.lines.at(-1) ?? '')) cue.lines.pop();
      finish();
      skipping = false;
      headerSeen = true;
      cue = parseTiming(timing);
      continue;
    }
    if (!line.trim()) {
      finish();
      skipping = false;
      continue;
    }
    if (cue) {
      cue.lines.push(line);
      continue;
    }
    if (skipping) continue;
    if (!headerSeen) {
      headerSeen = true;
      if (VTT_HEADER.test(line.trimStart())) {
        skipping = true;
        continue;
      }
    }
    if (format === 'vtt' && VTT_BLOCK.test(line)) {
      skipping = true;
    } else if (BROKEN_TIMING_LINE.test(line)) {
      skipped++;
      skipping = true;
    }
  }
  if (!full) finish();

  cues.sort((a, b) => a.start - b.start || a.end - b.end);
  return { format, cues, skipped, truncated };
}

/** The pending cue of a matched timing line, with `NaN` times when a timestamp is out of range. */
function parseTiming(match: RegExpExecArray): PendingCue {
  return {
    start: toSeconds(match[1], match[2], match[3], match[4]),
    end: toSeconds(match[5], match[6], match[7], match[8]),
    settings: match[9] ?? '',
    lines: []
  };
}

/** Seconds from the parts of a timestamp; minutes or seconds above 59 give `NaN`. */
function toSeconds(hours: string | undefined, minutes: string, seconds: string, fraction: string | undefined): number {
  const m = Number(minutes);
  const s = Number(seconds);
  if (m > 59 || s > 59) return Number.NaN;
  return Number(hours ?? 0) * 3600 + m * 60 + s + (fraction ? Number(`0.${fraction}`) : 0);
}

/** The finished cue, or `undefined` when it is broken. */
function buildCue({ start, end, settings, lines }: PendingCue, format: ParsedCaptions['format']): Cue | undefined {
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return undefined;
  let payload = lines.join('\n');
  let placement: CuePlacement = 'bottom';
  if (format === 'srt') {
    if (SRT_TOP_ALIGNMENT.test(payload)) placement = 'top';
    payload = payload.replace(SRT_OVERRIDE, '');
  } else {
    placement = vttPlacement(settings);
  }
  const nodes = parseCueText(payload);
  if (!nodes.length) return undefined;
  return { start, end, nodes, placement };
}

/** The placement a VTT cue's settings ask for. */
function vttPlacement(settings: string): CuePlacement {
  const line = VTT_LINE_SETTING.exec(settings);
  if (!line) return 'bottom';
  const value = Number(line[1]);
  if (line[2]) return value < 50 ? 'top' : 'bottom';
  return value >= 0 ? 'top' : 'bottom';
}
