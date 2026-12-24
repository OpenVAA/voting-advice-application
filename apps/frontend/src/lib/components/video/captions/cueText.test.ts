import { describe, expect, it } from 'vitest';
import { cueNodesToText, parseCueText } from './cueText';
import type { CueNode } from './cue.type';

/**
 * The cue-text tokenizer turns a payload into text, `i`, `b` and `u` nodes and nothing else, so no cue markup can ever reach the page as HTML.
 */
function text(value: string): CueNode {
  return { type: 'text', text: value };
}

/** Every node type that occurs anywhere in the tree. */
function nodeTypes(nodes: Array<CueNode>): Set<string> {
  const types = new Set<string>();
  function walk(list: Array<CueNode>): void {
    for (const node of list) {
      types.add(node.type);
      if (node.type !== 'text') walk(node.children);
    }
  }
  walk(nodes);
  return types;
}

describe('parseCueText: the known tags', () => {
  it('turns <i>, <b> and <u> into element nodes', () => {
    expect(parseCueText('<i>a</i> <b>b</b> <u>c</u>')).toEqual([
      { type: 'i', children: [text('a')] },
      text(' '),
      { type: 'b', children: [text('b')] },
      text(' '),
      { type: 'u', children: [text('c')] }
    ]);
  });

  it('nests elements', () => {
    expect(parseCueText('<i><b>x</b></i>')).toEqual([{ type: 'i', children: [{ type: 'b', children: [text('x')] }] }]);
  });

  it('reads the tags case-insensitively', () => {
    expect(parseCueText('<I>x</I>')).toEqual([{ type: 'i', children: [text('x')] }]);
  });

  it('keeps a line break inside one text node', () => {
    expect(parseCueText('first line\nsecond line')).toEqual([text('first line\nsecond line')]);
  });
});

describe('parseCueText: unwrapped tags', () => {
  it.each<[string, string, string]>([
    ['a voice tag, without the speaker name', '<v Roger Bingham>Hello', 'Hello'],
    ['a voice tag with a class and a closer', '<v.loud Roger>Hi</v>', 'Hi'],
    ['a class span', '<c.yellow>x</c>', 'x'],
    ['a language span', '<lang fi>x</lang>', 'x'],
    ['ruby text', '<ruby>x<rt>y</rt></ruby>', 'xy'],
    ['a font tag', '<font color="red">x</font>', 'x'],
    ['a span', '<span>x</span>', 'x']
  ])('unwraps %s', (_label, payload, expected) => {
    expect(parseCueText(payload)).toEqual([text(expected)]);
  });

  it('drops timestamp tags', () => {
    expect(parseCueText('one <00:00:01.000>two <01:02.500>three')).toEqual([text('one two three')]);
  });
});

describe('parseCueText: literal text', () => {
  it.each<[string, string]>([
    ['a comparison', 'a < b'],
    ['a heart', '<3'],
    ['a script element', '<script>alert(1)</script>'],
    ['an image with an error handler', '<img src=x onerror=alert(1)>'],
    ['an unknown tag that starts like a known one', '<br>x</br>'],
    ['a lone angle bracket at the end', 'x <']
  ])('keeps %s as text', (_label, payload) => {
    const nodes = parseCueText(payload);
    expect(nodes).toEqual([text(payload)]);
    expect([...nodeTypes(nodes)]).toEqual(['text']);
  });

  it('never produces a node type other than text, i, b or u from hostile markup', () => {
    const payload =
      '<i onclick=alert(1)>a</i><script>x</script><b style="x">b</b><iframe src=x><u>c</u><svg onload=alert(1)>';
    const types = nodeTypes(parseCueText(payload));
    for (const type of types) expect(['text', 'i', 'b', 'u']).toContain(type);
    expect(cueNodesToText(parseCueText(payload))).toContain('<script>x</script>');
  });
});

describe('parseCueText: unbalanced tags', () => {
  it('closes an open element at the end of the cue', () => {
    expect(parseCueText('<i>open')).toEqual([{ type: 'i', children: [text('open')] }]);
  });

  it('drops a stray closer', () => {
    expect(parseCueText('a</b>b')).toEqual([text('ab')]);
  });

  it('closes inner elements when an outer one closes', () => {
    expect(parseCueText('<i><b>x</i>y')).toEqual([
      { type: 'i', children: [{ type: 'b', children: [text('x')] }] },
      text('y')
    ]);
  });
});

describe('parseCueText: character references', () => {
  it('decodes the named and numeric references it knows', () => {
    expect(parseCueText('&amp; &lt; &gt; &nbsp; &lrm; &rlm; &#228; &#xE4;')).toEqual([
      text('& < > \u00A0 \u200E \u200F ä ä')
    ]);
  });

  it('keeps an unknown reference as written', () => {
    expect(parseCueText('&unknown; &amp')).toEqual([text('&unknown; &amp')]);
  });

  it('keeps an encoded tag as text rather than a tag', () => {
    expect(parseCueText('&lt;i&gt;x')).toEqual([text('<i>x')]);
  });
});

describe('cueNodesToText', () => {
  it('flattens a tree into its plain text', () => {
    expect(cueNodesToText(parseCueText('<i>a <b>b</b></i>\n<u>c</u>'))).toBe('a b\nc');
  });

  it('returns an empty string for no nodes', () => {
    expect(cueNodesToText([])).toBe('');
  });
});
