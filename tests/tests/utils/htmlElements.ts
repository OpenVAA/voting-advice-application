import { parse } from 'parse5';
import type { DefaultTreeAdapterTypes } from 'parse5';

/** An element of a parsed HTML document. */
export type HtmlElement = DefaultTreeAdapterTypes.Element;

/**
 * The elements directly inside the body of an HTML document or fragment, parsed as a browser parses it.
 *
 * @param html - The markup, for instance a mail's HTML body.
 */
export function bodyElements(html: string): Array<HtmlElement> {
  const body = descendants(parse(html)).find(({ tagName }) => tagName === 'body');
  return body ? childElements(body) : [];
}

/** The elements directly inside a node, in document order. Text and comments are left out. */
export function childElements(node: DefaultTreeAdapterTypes.ParentNode): Array<HtmlElement> {
  return node.childNodes.filter((child): child is HtmlElement => 'tagName' in child);
}

/** Every element inside a node, at any depth, in document order. */
export function descendants(node: DefaultTreeAdapterTypes.ParentNode): Array<HtmlElement> {
  return childElements(node).flatMap((child) => [child, ...descendants(child)]);
}

/** The value of an element's attribute, with its character references decoded, or `undefined` when the element has no such attribute. */
export function attributeOf(element: HtmlElement, name: string): string | undefined {
  return element.attrs.find((attribute) => attribute.name === name)?.value;
}

/**
 * The `href` of every anchor in an HTML document or fragment, in document order. An anchor with no `href`, or an empty one, is left out.
 *
 * @param html - The markup, for instance a mail's HTML body.
 */
export function linksInHtml(html: string): Array<string> {
  return descendants(parse(html))
    .filter(({ tagName }) => tagName === 'a')
    .map((anchor) => attributeOf(anchor, 'href'))
    .filter((href): href is string => !!href);
}

/** The text inside a node, at any depth, as it is in the document. */
export function textOf(node: DefaultTreeAdapterTypes.ParentNode): string {
  return node.childNodes
    .map((child) => ('value' in child ? child.value : 'childNodes' in child ? textOf(child) : ''))
    .join('');
}
