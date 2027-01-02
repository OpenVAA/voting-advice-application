import { isShortId, normalizeShortId } from '../../../apps/frontend/src/lib/utils/shortId';
import type { Page } from '@playwright/test';

/** The last segment of an address's path. */
export function lastSegment(url: string): string {
  return new URL(url).pathname.split('/').filter(Boolean).pop() ?? '';
}

/**
 * The id of the row an address of the Voter App ends in, such as the question of a question's address. The address holds a short id, which the application itself is asked to read.
 * @param page - The page whose session asks.
 * @param url - The address. @default the page's own
 * @returns The id, or the last segment as it is when it is no short id, as the first question's placeholder.
 */
export async function idOfAddress(page: Page, url = page.url()): Promise<string> {
  const segment = lastSegment(url);
  if (!isShortId(segment)) return segment;
  const answer = await page.evaluate(
    async (id): Promise<Record<string, string>> => (await fetch(`/api/address-ids?id=${id}`)).json(),
    segment
  );
  const id = answer[normalizeShortId(segment)];
  if (!id) throw new Error(`The application knows no row of the short id ${segment}`);
  return id;
}
