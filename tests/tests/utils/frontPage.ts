/**
 * @file Readers for the Voter App front page and its link preview: the server-rendered Open Graph and Twitter card tags, the listed steps, the partner logos' stored images, and stubs of the Web Share API.
 *
 * Expected addresses come from the customization the writer stored, so nothing here copies a value the application computes.
 */

import { validateStoredCustomization } from '@openvaa/app-shared';
import { publicAssetUrl } from './branding';
import { localePath } from './localePath';
import type { Page } from '@playwright/test';

/** The link-preview tags of a page, by their `property` or `name`. */
export type PreviewTags = Record<string, string>;

/** What a page handed to the stubbed `navigator.share`. */
export interface SharedData {
  title?: string;
  text?: string;
  url?: string;
}

/** The window property the stubbed `navigator.share` records its argument in. */
const SHARED_PROPERTY = '__e2eSharedData';

/**
 * The path of the front page in a locale: `/` for the base locale, `/<locale>` otherwise.
 *
 * @param locale - The locale.
 */
export function homePath(locale: string): string {
  return localePath(locale) || '/';
}

/**
 * Read every `og:` and `twitter:` tag of the page head.
 *
 * @param page - The page to read.
 * @returns Each tag's `content`, keyed by its `property` or `name`.
 */
export async function readPreviewTags(page: Page): Promise<PreviewTags> {
  return page.evaluate(() =>
    Object.fromEntries(
      [...document.head.querySelectorAll('meta[property^="og:"], meta[name^="twitter:"]')].map((meta) => [
        meta.getAttribute('property') ?? meta.getAttribute('name') ?? '',
        meta.getAttribute('content') ?? ''
      ])
    )
  );
}

/**
 * The texts of the items of a list of steps.
 *
 * @param page - The page to read.
 * @param testId - The test id of the list.
 * @returns Each item's text, trimmed, in order.
 */
export async function stepTexts(page: Page, testId: string): Promise<Array<string>> {
  const texts = await page.getByTestId(testId).getByRole('listitem').allInnerTexts();
  return texts.map((text) => text.trim());
}

/**
 * The public address of a partner logo's image in a locale: the locale's replacement when one is stored, else the default image.
 *
 * @param stored - The `customization` column as stored.
 * @param id - The partner logo's id.
 * @param locale - The locale.
 * @throws When the customization holds no partner logo of that id.
 */
export function partnerImageUrl(stored: Record<string, unknown>, id: string, locale: string): string {
  const logo = validateStoredCustomization(stored).partnerLogos?.find((entry) => entry.id === id);
  if (!logo) throw new Error(`frontPage: the stored customization has no partner logo ${id}`);
  return publicAssetUrl(logo.byLocale?.[locale]?.path ?? logo.path);
}

/**
 * A copy of a stored customization without the given members.
 *
 * @param stored - The `customization` column as stored.
 * @param members - The members to leave out.
 */
export function withoutMembers(
  stored: Record<string, unknown>,
  members: ReadonlyArray<string>
): Record<string, unknown> {
  return Object.fromEntries(Object.entries(stored).filter(([member]) => !members.includes(member)));
}

/**
 * Before any page script runs, replace `navigator.share` with a stub that records its argument and resolves.
 *
 * @param page - The page whose documents get the stub.
 */
export async function stubNativeShare(page: Page): Promise<void> {
  await page.addInitScript((property) => {
    Object.defineProperty(navigator, 'share', {
      configurable: true,
      value: (data: ShareData) => {
        Object.assign(window, { [property]: { title: data.title, text: data.text, url: data.url } });
        return Promise.resolve();
      }
    });
  }, SHARED_PROPERTY);
}

/**
 * Before any page script runs, remove the Web Share API, as a browser without a share sheet lacks it.
 *
 * @param page - The page whose documents lose it.
 */
export async function removeNativeShare(page: Page): Promise<void> {
  await page.addInitScript(() => {
    Reflect.deleteProperty(Navigator.prototype, 'share');
    Reflect.deleteProperty(navigator, 'share');
  });
}

/**
 * What the page handed to the stubbed `navigator.share`, if it has called it.
 *
 * @param page - The page to read.
 */
export async function readSharedData(page: Page): Promise<SharedData | undefined> {
  return page.evaluate(
    (property) => (window as unknown as Record<string, SharedData | undefined>)[property],
    SHARED_PROPERTY
  );
}
