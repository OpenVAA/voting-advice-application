/**
 * @file contestantActAsBanner fixture.
 *
 * Function-fixture for the banner an administrator sees on every page of an entity they act as in the Contestant App (`apps/frontend/src/lib/contestant/components/actAsBanner/ActAsBanner.svelte`): its heading naming the entity, the line naming the lock that holds for the entity's own users, and Exit, the link back to the entity's page in the Admin App. The steps read the page that is open; only `exit` navigates.
 *
 * Surface:
 *  - expectBanner(name) — the banner is visible and its heading names the entity.
 *  - expectLock(lock)   — the lock line carries that lock in its `data-lock` attribute, or, for `null`, the banner holds no lock line.
 *  - expectNoBanner()   — the page holds no banner.
 *  - exit()             — follow Exit and wait until the browser is in the Admin App.
 *
 * **Rigidity contract:** NO `expect.soft`, NO `try/catch` wrapping `expect(...)`, NO `.catch(() => null)` on assertion-bearing locator interactions.
 */

import { expect } from '@playwright/test';
import { TIMEOUTS } from '../../helpers';
import { testIds } from '../../utils/testIds';
import type { Page } from '@playwright/test';

/** The lock the banner names, as its `data-lock` attribute carries it: the answers lock, the nominations lock, or the Contestant App closed. */
export type ActAsLock = 'locked' | 'nominationsLocked' | 'closed';

export function createContestantActAsBanner(page: Page) {
  const banner = page.getByTestId(testIds.contestant.actAs.banner);
  const lockLine = banner.getByTestId(testIds.contestant.actAs.lock);
  const exitLink = banner.getByTestId(testIds.contestant.actAs.exit);

  return {
    /**
     * Assert the banner is visible and its heading names the entity.
     * @param name - The entity's name as the heading shows it, or a part of it.
     */
    async expectBanner(name: string | RegExp): Promise<void> {
      await expect(banner).toBeVisible({ timeout: TIMEOUTS.slowPage });
      await expect(banner.getByRole('heading', { level: 2 })).toContainText(name);
    },

    /**
     * Assert the lock line carries `lock` in its `data-lock` attribute, or, for `null`, that the banner holds no lock line.
     */
    async expectLock(lock: ActAsLock | null): Promise<void> {
      await expect(banner).toBeVisible({ timeout: TIMEOUTS.slowPage });
      if (lock === null) {
        await expect(lockLine).toHaveCount(0);
        return;
      }
      await expect(lockLine).toBeVisible();
      await expect(lockLine).toHaveAttribute('data-lock', lock);
    },

    /**
     * Assert the page holds no banner.
     */
    async expectNoBanner(): Promise<void> {
      await expect(banner).toHaveCount(0);
    },

    /**
     * Follow Exit and wait until the address is one of the Admin App.
     */
    async exit(): Promise<void> {
      await exitLink.click();
      await expect(page).toHaveURL(/\/admin\//, { timeout: TIMEOUTS.slowPage });
    }
  };
}

export type ContestantActAsBannerFixture = ReturnType<typeof createContestantActAsBanner>;
