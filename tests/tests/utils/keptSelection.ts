import type { Page } from '@playwright/test';

/** The name of the cookie in which the Voter App keeps the chosen elections and constituencies for the visit. */
const SELECTION_COOKIE = 'openvaa-voter-selection';

/**
 * The elections and constituencies the Voter App keeps for the visit, each sorted. No address carries them.
 *
 * @param page - A page of the visit.
 */
export async function keptSelection(page: Page): Promise<{ electionId: Array<string>; constituencyId: Array<string> }> {
  const cookie = (await page.context().cookies()).find(({ name }) => name === SELECTION_COOKIE);
  const { e = [], c = [] } = cookie
    ? (JSON.parse(decodeURIComponent(cookie.value)) as { e?: Array<string>; c?: Array<string> })
    : {};
  return { electionId: [...e].sort(), constituencyId: [...c].sort() };
}
