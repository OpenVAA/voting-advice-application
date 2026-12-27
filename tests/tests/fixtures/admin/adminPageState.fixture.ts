/**
 * @file The check of a state an Admin App page shows only after an action or with stored rows: an axe scan in the light theme, the 320 px width check, and the scan again in a browser context created dark.
 *
 *   - `checkState(page, state, testInfo)` — check the state the page is in.
 *   - `reachAndCheck(page, state, testInfo)` — bring the page to the state first.
 */

import { expect } from '@playwright/test';
import { TIMEOUTS } from '../../helpers';
import { assertAxeScan } from '../../utils/axeScan';
import { toScanEntry } from '../../utils/themedAxeScans';
import { createPageGeometry } from '../shared/pageGeometry.fixture';
import type { Page, TestInfo } from '@playwright/test';
import type { Route } from '../../../../apps/frontend/src/lib/routes/route';

/** A state of a page, to scan in both themes. */
export interface PageState {
  readonly name: string;
  readonly routeId: Route;
  readonly contentTestId: string;
  /** Bring the page to the state from its address. Absent, the address is enough. */
  readonly reach?: (page: Page) => Promise<void>;
}

/** A state of a page that is reached by steps, and checked in both themes by the same ones. */
export type ReachedState = PageState & Required<Pick<PageState, 'reach'>>;

/**
 * Scan the state the page is in and check it at 320 px, then scan the same state in a context created dark.
 *
 * @param page - The page, in the state.
 * @param state - The state. Its `reach` is run in the dark context alone, on the address `page` is at.
 * @param testInfo - The test's info, which the scans' reports are attached to.
 */
export async function checkState(page: Page, { reach, ...state }: PageState, testInfo: TestInfo): Promise<void> {
  const entryOf = (scanned: Page, reachIt: () => Promise<void>) => ({
    ...state,
    reach: reachIt,
    proveReach: async () => {
      await expect(scanned.getByTestId(state.contentTestId).first()).toBeVisible({ timeout: TIMEOUTS.slowPage });
    }
  });
  const light = entryOf(page, async () => {});
  await assertAxeScan(page, toScanEntry(light, state.name, false), testInfo, state.name);
  await createPageGeometry(page).expectNoHorizontalOverflowAt(320);

  const label = `${state.name}-dark`;
  const context = await page
    .context()
    .browser()!
    .newContext({ colorScheme: 'dark', storageState: await page.context().storageState() });
  const twin = await context.newPage();
  await twin.goto(page.url(), { waitUntil: 'domcontentloaded' });
  const dark = entryOf(twin, async () => reach?.(twin));
  await assertAxeScan(twin, toScanEntry(dark, label, true), testInfo, label);
  await context.close();
}

/**
 * Bring the page to a state and check it there.
 *
 * @param page - The page, signed in as an admin.
 * @param state - The state.
 * @param testInfo - The test's info, which the scans' reports are attached to.
 */
export async function reachAndCheck(page: Page, state: ReachedState, testInfo: TestInfo): Promise<void> {
  await state.reach(page);
  await checkState(page, state, testInfo);
}
