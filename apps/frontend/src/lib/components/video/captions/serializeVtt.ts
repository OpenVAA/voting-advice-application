import type { Cue, CueNode } from './cue.type';

/**
 * Write cues as a WebVTT file for a native text track.
 *
 * - The file starts with `WEBVTT` and carries no cue ids, settings other than placement, or styles.
 * - A top cue gets ` line:0`; a bottom cue gets no setting.
 * - The text is written from the node tree: `i`, `b` and `u` become tags, and `&`, `<` and `>` are escaped, so an
 *   arrow in the text is written `--&gt;` and can never form a timing line.
 * - Lines that are empty or hold only whitespace are dropped from a payload, so the text cannot end its cue early. A
 *   cue left without text is not written.
 *
 * Reading the result with `parseCaptions` gives back the same cues.
 *
 * @param cues - The cues to write.
 * @returns The VTT text.
 */
export function serializeVtt(cues: ReadonlyArray<Cue>): string {
  const blocks: Array<string> = [];
  for (const cue of cues) {
    const payload = nodesToVtt(cue.nodes)
      .split('\n')
      .filter((line) => line.trim())
      .join('\n');
    if (!payload) continue;
    const setting = cue.placement === 'top' ? ' line:0' : '';
    blocks.push(`${formatTimestamp(cue.start)} --> ${formatTimestamp(cue.end)}${setting}\n${payload}\n`);
  }
  return ['WEBVTT\n', ...blocks].join('\n');
}

/** A time in seconds as `hh:mm:ss.mmm`. */
function formatTimestamp(seconds: number): string {
  const total = Math.max(0, Math.round(seconds * 1000));
  const ms = total % 1000;
  const s = Math.floor(total / 1000) % 60;
  const m = Math.floor(total / 60_000) % 60;
  const h = Math.floor(total / 3_600_000);
  return `${pad(h, 2)}:${pad(m, 2)}:${pad(s, 2)}.${pad(ms, 3)}`;
}

function pad(value: number, length: number): string {
  return String(value).padStart(length, '0');
}

/** The VTT cue text of a node tree. */
function nodesToVtt(nodes: ReadonlyArray<CueNode>): string {
  return nodes
    .map((node) =>
      node.type === 'text' ? escapeText(node.text) : `<${node.type}>${nodesToVtt(node.children)}</${node.type}>`
    )
    .join('');
}

function escapeText(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
