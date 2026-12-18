/**
 * @file supportLeakScan fixture.
 *
 * The checks of the leak scan: whether a text, a page's HTML or a page's `mailto:` links hold any of a set of addresses that must never reach a user.
 *
 * Surface:
 *  - expectNoAddressIn(text, addresses, where)   — the text holds none of the addresses, ignoring case.
 *  - expectNoAddressInPage(page, addresses, where) — neither the page's document nor any `mailto:` link of it holds one.
 *  - mailtoHrefs(page)                             — every `mailto:` link of the page.
 *
 * Every failure names where the address was found and never the address: an assertion compares a boolean, so neither its message nor its diff can print one.
 *
 * **Rigidity contract**: NO `expect.soft`, NO `try/catch` wrapping `expect(...)`, NO `.catch(() => null)` on assertion-bearing locator interactions.
 */

import { expect } from '@playwright/test';
import type { Page } from '@playwright/test';

/**
 * Assert that a text holds none of the addresses, compared without regard to case.
 *
 * @param text - The text read: a response body, a document, a link.
 * @param addresses - The addresses that must not appear.
 * @param where - What the text is, named in the failure.
 */
export function expectNoAddressIn(text: string, addresses: ReadonlyArray<string>, where: string): void {
  const haystack = text.toLowerCase();
  const found = addresses.some((address) => haystack.includes(address.toLowerCase()));
  expect(found, `${where} holds an opted-in admin's address`).toBe(false);
}

/**
 * Every `mailto:` link of the page, as the document holds it.
 *
 * @param page - The page.
 */
export async function mailtoHrefs(page: Page): Promise<Array<string>> {
  return page.evaluate(() =>
    [...document.querySelectorAll<HTMLAnchorElement>('a[href^="mailto:"]')].map(
      (link) => link.getAttribute('href') ?? ''
    )
  );
}

/**
 * Assert that neither the page's document nor any of its `mailto:` links holds one of the addresses.
 *
 * @param page - The page, rendered.
 * @param addresses - The addresses that must not appear.
 * @param where - The page, named in the failure.
 */
export async function expectNoAddressInPage(
  page: Page,
  addresses: ReadonlyArray<string>,
  where: string
): Promise<void> {
  expectNoAddressIn(await page.content(), addresses, `the document of ${where}`);
  for (const href of await mailtoHrefs(page)) {
    expectNoAddressIn(decodeURIComponent(href), addresses, `a mailto link of ${where}`);
  }
}
