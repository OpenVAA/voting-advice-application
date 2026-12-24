import { describe, expect, it } from 'vitest';
import { attributeOf, bodyElements, childElements, descendants, textOf } from './htmlElements';

const MAIL =
  '<div lang="fi"><p>Hei &amp; <b>terve</b><!-- a comment --></p> <table><tr><td bgcolor="#123"><a href="/x?a=1&amp;b=2">go</a></td></tr></table></div>';

describe('htmlElements', () => {
  it('returns the elements of a fragment and of a whole document that are directly in the body', () => {
    expect(bodyElements(MAIL).map(({ tagName }) => tagName)).toEqual(['div']);
    expect(
      bodyElements('<html><head><title>t</title></head><body>text<p></p><!-- c --><img></body></html>').map(
        ({ tagName }) => tagName
      )
    ).toEqual(['p', 'img']);
    expect(bodyElements('')).toEqual([]);
  });

  it('tells direct children from descendants', () => {
    const [root] = bodyElements(MAIL);
    expect(childElements(root).map(({ tagName }) => tagName)).toEqual(['p', 'table']);
    expect(descendants(root).map(({ tagName }) => tagName)).toEqual(['p', 'b', 'table', 'tbody', 'tr', 'td', 'a']);
  });

  it('reads an attribute decoded, an empty one as empty and a missing one as undefined', () => {
    const [root] = bodyElements(MAIL);
    const link = descendants(root).find(({ tagName }) => tagName === 'a')!;
    expect(attributeOf(link, 'href')).toBe('/x?a=1&b=2');
    expect(attributeOf(link, 'lang')).toBeUndefined();
    expect(attributeOf(bodyElements('<a href="">x</a>')[0], 'href')).toBe('');
  });

  it('reads the text at any depth, without comments', () => {
    const [paragraph] = childElements(bodyElements(MAIL)[0]);
    expect(textOf(paragraph)).toBe('Hei & terve');
  });
});
