import { cueNodesToText } from './cueText';
import type { Cue, CueNode } from './cue.type';

/** A dash at the end of a cue's text: the sentence continues in the next cue. */
const CONTINUATION_DASH = /[-–—]$/;

/**
 * Build a transcript from cues as paragraphs of cue nodes, so it renders without HTML.
 *
 * Each cue is one paragraph, trimmed. A cue whose plain text ends in `-`, `–` or `—` loses that dash and continues into the next cue's paragraph, the two joined by a space. A continuation left unfinished at the end is emitted as it is. The cues themselves are not changed.
 *
 * @param cues - The cues, sorted by start.
 * @returns One node list per paragraph; empty for no cues.
 */
export function buildTranscriptBlocks(cues: ReadonlyArray<Cue>): Array<Array<CueNode>> {
  const blocks: Array<Array<CueNode>> = [];
  let combined: Array<CueNode> | undefined;
  for (const cue of cues) {
    let nodes = trimNodes(structuredClone(cue.nodes));
    const continued = CONTINUATION_DASH.test(cueNodesToText(nodes));
    if (continued) nodes = trimNodes(removeLastCharacter(nodes));
    if (!nodes.length && !continued) continue;
    if (combined) {
      if (nodes.length) combined = mergeText([...combined, { type: 'text', text: ' ' }, ...nodes]);
    } else {
      combined = nodes;
    }
    if (continued) continue;
    blocks.push(combined);
    combined = undefined;
  }
  if (combined?.length) blocks.push(combined);
  return blocks;
}

/** Remove leading whitespace from the first text and trailing whitespace from the last, pruning what is left empty. */
function trimNodes(nodes: Array<CueNode>): Array<CueNode> {
  return trimEdge(trimEdge(nodes, 'start'), 'end');
}

function trimEdge(nodes: Array<CueNode>, edge: 'start' | 'end'): Array<CueNode> {
  const result = [...nodes];
  while (result.length) {
    const index = edge === 'start' ? 0 : result.length - 1;
    const node = result[index];
    if (node.type === 'text') {
      const text = edge === 'start' ? node.text.trimStart() : node.text.trimEnd();
      if (text) {
        result[index] = { type: 'text', text };
        break;
      }
    } else {
      const children = trimEdge(node.children, edge);
      if (children.length) {
        result[index] = { type: node.type, children };
        break;
      }
    }
    result.splice(index, 1);
  }
  return result;
}

/** Remove the last character of the deepest last text node, pruning what is left empty. */
function removeLastCharacter(nodes: Array<CueNode>): Array<CueNode> {
  const result = [...nodes];
  const last = result.at(-1);
  if (!last) return result;
  if (last.type === 'text') {
    const text = last.text.slice(0, -1);
    if (text) result[result.length - 1] = { type: 'text', text };
    else result.pop();
  } else {
    const children = removeLastCharacter(last.children);
    if (children.length) result[result.length - 1] = { type: last.type, children };
    else result.pop();
  }
  return result;
}

/** Merge adjacent text nodes at the top level. */
function mergeText(nodes: Array<CueNode>): Array<CueNode> {
  const merged: Array<CueNode> = [];
  for (const node of nodes) {
    const previous = merged.at(-1);
    if (node.type === 'text' && previous?.type === 'text')
      merged[merged.length - 1] = { type: 'text', text: previous.text + node.text };
    else merged.push(node);
  }
  return merged;
}
