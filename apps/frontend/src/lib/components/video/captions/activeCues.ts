import type { Cue } from './cue.type';

/**
 * The cues shown at a time: every cue with `start <= t < end`. The result depends on the time alone, so it follows the media's current time at any playback rate and after any seek.
 *
 * @param cues - The cues, sorted by start.
 * @param t - The media time in seconds.
 * @returns The active cues in their original order.
 */
export function activeCues(cues: ReadonlyArray<Cue>, t: number): Array<Cue> {
  const active: Array<Cue> = [];
  const last = findCueIndex(cues, t);
  for (let i = 0; i <= last; i++) {
    if (t < cues[i].end) active.push(cues[i]);
  }
  return active;
}

/**
 * The index of the cue that is the current or the last one shown at a time.
 *
 * @param cues - The cues, sorted by start.
 * @param t - The media time in seconds.
 * @returns The index of the last cue starting at or before `t`, or `-1` before the first cue or when there are no cues.
 */
export function findCueIndex(cues: ReadonlyArray<Cue>, t: number): number {
  let low = 0;
  let high = cues.length;
  while (low < high) {
    const mid = (low + high) >>> 1;
    if (cues[mid].start <= t) low = mid + 1;
    else high = mid;
  }
  return low - 1;
}
