import { describe, expect, it } from 'vitest';
import { linksInHtml } from './linksInHtml';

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
