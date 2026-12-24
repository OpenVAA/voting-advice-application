/**
 * The html part of an account-access mail, read as its element tree, and the assertion of its unbranded shape.
 */

import { expect } from '@playwright/test';
import { attributeOf, bodyElements, childElements, descendants } from './htmlElements';
import type { EmailRecord } from '../fixtures/shared/emailBucket.fixture';
import type { HtmlElement } from './htmlElements';

/**
 * Assert that a mail's html is one `div` whose `lang` is the locale, and return that element.
 *
 * @param html - The mail's html part.
 * @param locale - The locale the mail was requested in.
 */
export function localizedRootOf(html: string, locale: string): HtmlElement {
  const elements = bodyElements(html);
  expect(elements.map(({ tagName }) => tagName)).toEqual(['div']);
  expect(attributeOf(elements[0], 'lang')).toBe(locale);
  return elements[0];
}

/** The elements of a tag name inside an element, at any depth. */
export function namedIn(element: HtmlElement, tagName: string): Array<HtmlElement> {
  return descendants(element).filter((descendant) => descendant.tagName === tagName);
}

/** The anchors with an address inside an element, at any depth. */
export function linksIn(element: HtmlElement): Array<HtmlElement> {
  return namedIn(element, 'a').filter((link) => attributeOf(link, 'href') !== undefined);
}

/**
 * Assert that an account-access mail's html is the plain shape of an unbranded project: it starts with one element whose `lang` is the mail's locale and that element's first paragraph, and the element holds four paragraphs, the second holding only the link the text part carries, with no image, no button table and no background colour.
 *
 * @param mail - The mail as the mail catcher holds it.
 * @param locale - The locale the mail was requested in.
 */
export function expectPlainHtml(mail: EmailRecord, locale: string): void {
  expect(mail.html.startsWith(`<div lang="${locale}"><p>`)).toBe(true);
  const root = localizedRootOf(mail.html, locale);
  expect(namedIn(root, 'img')).toHaveLength(0);
  expect([root, ...descendants(root)].filter((element) => attributeOf(element, 'bgcolor') !== undefined)).toHaveLength(
    0
  );
  expect(namedIn(root, 'table')).toHaveLength(0);
  const paragraphs = childElements(root);
  expect(paragraphs.map(({ tagName }) => tagName)).toEqual(['p', 'p', 'p', 'p']);
  expect(linksIn(root)).toHaveLength(1);
  const links = childElements(paragraphs[1]);
  expect(links.map(({ tagName }) => tagName)).toEqual(['a']);
  expect(attributeOf(links[0], 'href')).toBeDefined();
  expect(attributeOf(links[0], 'href')).toBe(mail.text.split(/\r?\n/)[1]);
}
