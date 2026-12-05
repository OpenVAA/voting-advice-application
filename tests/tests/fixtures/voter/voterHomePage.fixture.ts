/**
 * @file voterHomePage fixture.
 *
 * Function-fixture for the voter app front page (`apps/frontend/src/routes/(voters)/+page.svelte`), carrying the canonical `goToPage(locale?)` + `expectPageVisible(visible?)` paradigm.
 *
 * The page is always opened under its locale's own prefix, such as `/en/`. The app serves its default locale without a prefix and redirects a document request for the default locale's prefixed address there, so `/en/` serves English whichever locale is the default.
 *
 * Load anchor: `testIds.voter.home.page` ('voter-home') — the always-rendered `MainContent` root content div (NOT `startButton`, which is hidden under the access.voterApp=false maintenance variant).
 *
 * **Rigidity contract**:
 * - NO `expect.soft`, NO `try/catch` wrapping `expect(...)`, NO
 *   `.catch(() => null)` on assertion-bearing locator interactions.
 */

import { expect } from '@playwright/test';
import { buildRoute } from '../../utils/buildRoute';
import { localePath } from '../../utils/localePath';
import { testIds } from '../../utils/testIds';
import type { Page } from '@playwright/test';

export function createVoterHomePage(page: Page) {
  /**
   * Assert the home page content is (not) visible via its load anchor.
   */
  async function expectPageVisible(visible = true): Promise<void> {
    await expect(page.getByTestId(testIds.voter.home.page)).toBeVisible({ visible, timeout: 5_000 });
  }

  return {
    /**
     * Navigate to the voter home page (locale-aware) and assert it loaded.
     */
    async goToPage(locale = 'en'): Promise<void> {
      // `buildRoute` returns '' for the route-group-only Home route.
      await page.goto(localePath(locale, buildRoute({ route: 'Home', locale }) || '/'));
      await expectPageVisible(true);
    },

    expectPageVisible,

    /**
     * Click the front-page start button (advances to the Intro page).
     */
    async clickStart(): Promise<void> {
      await page.getByTestId(testIds.voter.home.startButton).click();
    }
  };
}

export type VoterHomePageFixture = ReturnType<typeof createVoterHomePage>;
