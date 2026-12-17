/**
 * Where a cue is drawn over the picture. Only the vertical side is honoured; finer positioning in a caption file is ignored.
 */
export type CuePlacement = 'top' | 'bottom';

/**
 * One node of a cue's text. The tree holds plain text and the `i`, `b` and `u` elements only, so rendering it never needs HTML.
 */
export type CueNode = { type: 'text'; text: string } | { type: 'i' | 'b' | 'u'; children: Array<CueNode> };

/**
 * One caption cue, with its times in seconds.
 */
export type Cue = {
  start: number;
  end: number;
  nodes: Array<CueNode>;
  placement: CuePlacement;
};

/**
 * The result of parsing a caption file.
 * - `format`: the format detected from the content.
 * - `cues`: the valid cues, sorted by start and then end.
 * - `skipped`: the number of broken cues left out.
 * - `truncated`: whether parsing stopped at a size or cue-count limit.
 */
export type ParsedCaptions = {
  format: 'vtt' | 'srt';
  cues: Array<Cue>;
  skipped: number;
  truncated: boolean;
};
