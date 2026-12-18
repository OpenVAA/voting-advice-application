import type { CueNode } from './cue.type';

type ElementType = 'i' | 'b' | 'u';
type ElementNode = Extract<CueNode, { type: ElementType }>;

/** A tag the tokenizer recognises: `i`, `b` and `u` become elements, the rest are unwrapped. */
const TAG = /<(\/?)(i|b|u|v|c|lang|ruby|rt|font|span)\b[^<>]*>/iy;
/** A VTT timestamp tag inside a cue, such as `<00:00:01.000>`. */
const TIMESTAMP_TAG = /<\d+(?::\d+){1,2}(?:[.,]\d+)?>/y;
/** A character reference: numeric, hexadecimal or named. */
const CHARACTER_REFERENCE = /&(#[xX][0-9a-fA-F]{1,6}|#\d{1,7}|[a-zA-Z]{2,8});/y;

const NAMED_REFERENCES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  nbsp: String.fromCharCode(0xa0),
  lrm: String.fromCharCode(0x200e),
  rlm: String.fromCharCode(0x200f)
};

const ELEMENT_TYPES: ReadonlySet<string> = new Set<ElementType>(['i', 'b', 'u']);

/**
 * Parse the payload of one cue into a tree of text, `i`, `b` and `u` nodes. The result never contains HTML and no other node type can occur.
 *
 * - `<i>`, `<b>` and `<u>` (in any case, attributes ignored) become element nodes. An element still open at the end of
 *   the cue closes there; a closer without an open element is dropped; closing an outer element closes the inner ones.
 * - `<v>`, `<c>`, `<lang>`, `<ruby>`, `<rt>`, `<font>` and `<span>` are unwrapped: the tag goes and its text stays. A
 *   voice tag's speaker name is not shown.
 * - Timestamp tags such as `<00:00:01.000>` are dropped.
 * - Anything else beginning with `<` is literal text, so `a < b`, `<3` and `<script>` are shown as written.
 * - `&amp;`, `&lt;`, `&gt;`, `&nbsp;`, `&lrm;`, `&rlm;` and numeric references are decoded; any other reference is
 *   kept as written.
 * - Line breaks stay as `\n` inside the text nodes.
 *
 * @param payload - The cue's text lines joined with `\n`.
 * @returns The cue's node tree.
 */
export function parseCueText(payload: string): Array<CueNode> {
  const root: Array<CueNode> = [];
  const stack: Array<ElementNode> = [];
  function current(): Array<CueNode> {
    return stack.at(-1)?.children ?? root;
  }

  function appendText(value: string): void {
    if (!value) return;
    const siblings = current();
    const last = siblings.at(-1);
    if (last?.type === 'text') last.text += value;
    else siblings.push({ type: 'text', text: value });
  }

  let pending = '';
  let index = 0;
  while (index < payload.length) {
    const char = payload[index];
    if (char === '<') {
      TAG.lastIndex = index;
      const tag = TAG.exec(payload);
      if (tag) {
        appendText(pending);
        pending = '';
        const name = tag[2].toLowerCase();
        if (ELEMENT_TYPES.has(name)) {
          const type = name as ElementType;
          if (tag[1]) {
            const open = stack.findLastIndex((node) => node.type === type);
            if (open >= 0) stack.length = open;
          } else {
            const node: ElementNode = { type, children: [] };
            current().push(node);
            stack.push(node);
          }
        }
        index = TAG.lastIndex;
        continue;
      }
      TIMESTAMP_TAG.lastIndex = index;
      if (TIMESTAMP_TAG.test(payload)) {
        index = TIMESTAMP_TAG.lastIndex;
        continue;
      }
    } else if (char === '&') {
      CHARACTER_REFERENCE.lastIndex = index;
      const reference = CHARACTER_REFERENCE.exec(payload);
      const decoded = reference ? decodeReference(reference[1]) : undefined;
      if (reference && decoded !== undefined) {
        pending += decoded;
        index = CHARACTER_REFERENCE.lastIndex;
        continue;
      }
    }
    pending += char;
    index++;
  }
  appendText(pending);
  return pruneEmpty(root);
}

/**
 * Flatten a cue's node tree into its plain text.
 *
 * @param nodes - The nodes of a cue.
 * @returns The concatenated text, line breaks included.
 */
export function cueNodesToText(nodes: Array<CueNode>): string {
  return nodes.map((node) => (node.type === 'text' ? node.text : cueNodesToText(node.children))).join('');
}

/** The text of a character reference's body, or `undefined` when it is not one the tokenizer decodes. */
function decodeReference(body: string): string | undefined {
  if (body[0] !== '#') return NAMED_REFERENCES[body];
  const hex = body[1] === 'x' || body[1] === 'X';
  const codePoint = Number.parseInt(body.slice(hex ? 2 : 1), hex ? 16 : 10);
  const valid = codePoint > 0 && codePoint <= 0x10ffff && (codePoint < 0xd800 || codePoint > 0xdfff);
  return valid ? String.fromCodePoint(codePoint) : undefined;
}

/** Remove the element nodes left without any content. */
function pruneEmpty(nodes: Array<CueNode>): Array<CueNode> {
  const kept: Array<CueNode> = [];
  for (const node of nodes) {
    const last = kept.at(-1);
    if (node.type === 'text') {
      if (last?.type === 'text') last.text += node.text;
      else kept.push(node);
      continue;
    }
    const children = pruneEmpty(node.children);
    if (children.length) kept.push({ type: node.type, children });
  }
  return kept;
}
