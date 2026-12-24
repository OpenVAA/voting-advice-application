import { describe, expect, it } from 'vitest';
import { attributeOf, bodyElements, childElements, descendants, linksInHtml, textOf } from './htmlElements';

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

describe('linksInHtml', () => {
  it('returns every href in document order, nested anchors of a full document included', () => {
    const html =
      '<html><head><link href="https://a.example/style.css"></head><body><p><a href="https://a.example/1">1</a></p><div><p><a class="x" href="https://a.example/2"><b>2</b></a></p></div></body></html>';
    expect(linksInHtml(html)).toEqual(['https://a.example/1', 'https://a.example/2']);
  });

  it('decodes the character references of a value', () => {
    expect(linksInHtml('<a href="https://a.example/?token=1&amp;next=%2Fx&#39;">go</a>')).toEqual([
      "https://a.example/?token=1&next=%2Fx'"
    ]);
  });

  it('leaves out an anchor with no href, an empty one, and markup that is only text', () => {
    expect(linksInHtml('<a>none</a><a href="">empty</a>&lt;a href="https://a.example"&gt;')).toEqual([]);
  });
});
