/**
 * Pure helpers for a video's text cues, transcript, source and end position.
 */

/**
 * A small margin in seconds within which the video is treated as being at the end.
 */
export const END_EPS = 0.05;

/**
 * Create a transcript from a text track, one `<p>` per cue. A cue ending in a dash continues into the next one, and the two are joined into one paragraph.
 *
 * The cue text is kept as is, markup included, so the result must be rendered through `sanitizeHtml`.
 * @param track - The text track, if any.
 * @returns The transcript HTML, or `undefined` if the track has no cues.
 */
export function buildTranscript(track: TextTrack | undefined): string | undefined {
  if (!track?.cues) return;
  const blocks: Array<string> = [];
  // A cue sometimes continues the previous one, so they may need to be concatenated
  let combined = '';
  for (const cue of [...track.cues].filter((cue) => 'text' in cue && typeof cue.text === 'string')) {
    let continued = false;
    let text = (cue as VTTCue).text.trim();
    // The text continues in the next cue
    if (text.match(/[-–—]$/)) {
      text = text.slice(0, text.length - 1);
      continued = true;
    }
    if (combined && !continued) {
      // This was the last part to combine
      text = `${combined} ${text}`;
      combined = '';
    }
    // The text will still continue
    if (continued) {
      combined += ` ${text}`;
      continue;
    }
    // The text is not continuing
    blocks.push(text);
  }
  // An unfinished continuation is emitted as it is
  if (combined) blocks.push(combined);
  return blocks.map((text) => `<p>${text}</p>`).join('\n');
}

/**
 * Returns the index of the cue which would have been the current or the last to display for the given time, or -1 if the first cue would not have been displayed yet.
 * @param cues - The cues of the text track, in start-time order.
 * @param timepoint - The time point on the video to check.
 * @returns The index of the cue or `-1` if the first cue would not have been displayed.
 * @throws Error if no cues are available.
 */
export function findCue(cues: ArrayLike<{ startTime: number }> | null | undefined, timepoint: number): number {
  if (!cues) throw new Error('No cues available.');
  for (let i = 0; i < cues.length; i++) {
    if (cues[i].startTime > timepoint) return i - 1;
  }
  return cues.length - 1;
}

/**
 * The media URL as tracked: everything from the first `?` or `#` on is removed.
 * @param url - The media URL, if any.
 * @returns The URL without its query and fragment.
 */
export function stripQueryAndFragment(url: string | undefined): string | undefined {
  return url?.split(/[?#]/, 1)[0];
}

/**
 * Get the source type of a video source from its file extension.
 * @param src - The source URL.
 * @returns The MIME type, e.g. `video/webm`, or `undefined` if the URL has no extension.
 */
export function getVideoType(src: string): string | undefined {
  const match = src.match(/\.(\w+)$/);
  return match ? `video/${match[1]}` : undefined;
}

/**
 * Check whether the supplied time is at the end of the video, within `END_EPS`.
 * @param timepoint - The time point to check.
 * @param duration - The video's duration.
 * @returns Whether the time point is at the end.
 */
export function isAtEnd(timepoint: number, duration: number): boolean {
  return duration - timepoint <= END_EPS;
}
