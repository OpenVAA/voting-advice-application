import { parse } from 'parse5';
import type { DefaultTreeAdapterTypes } from 'parse5';

/**
 * The `href` of every anchor in an HTML document or fragment, in document order.
 *
 * The values are decoded as a browser decodes them (`&amp;` is `&`). An anchor with no `href`, or an empty one, is left out.
 *
 * @param html - The markup, for instance a mail's HTML body.
 */
export function linksInHtml(html: string): Array<string> {
  const hrefs: Array<string> = [];

  function visit(node: DefaultTreeAdapterTypes.Node): void {
    if ('tagName' in node && node.tagName === 'a') {
      const href = node.attrs.find(({ name }) => name === 'href')?.value;
      if (href) hrefs.push(href);
    }
    if ('childNodes' in node) node.childNodes.forEach(visit);
  }

  visit(parse(html));
  return hrefs;
}
