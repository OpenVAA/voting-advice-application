/**
 * @file The page object of the Preview button, which floats over an app that the public cannot open, for a visitor who is let in.
 *
 * **Rigidity contract:** NO `expect.soft`, NO `try/catch` wrapping `expect(...)`, NO `.catch(() => null)` on assertion-bearing locator interactions.
 */

import { expect } from '@playwright/test';
import { TIMEOUTS, waitForNavigationFocusReset } from '../../helpers';
import { messageOf } from '../../utils/messages';
import type { Locator, Page } from '@playwright/test';

/** The test ids of the button and of the link its card shows to an administrator. */
export const PREVIEW_TEST_IDS = Object.freeze({ button: 'preview-button', leave: 'preview-leave' });

/**
 * The page object of the Preview button.
 *
 * @param page - The page, on an app that is previewed.
 */
export function createPreviewButton(page: Page) {
  const button = page.getByTestId(PREVIEW_TEST_IDS.button);

  /** Wait until the button rests in this half of the page. */
  async function expectSide(side: 'left' | 'right'): Promise<void> {
    await expect
      .poll(
        () =>
          button.evaluate((element) => {
            const { left, width } = element.getBoundingClientRect();
            return left + width / 2 < window.innerWidth / 2 ? 'left' : 'right';
          }),
        { message: 'the side the Preview button rests at', timeout: TIMEOUTS.page }
      )
      .toBe(side);
  }

  return {
    /** The button. */
    button(): Locator {
      return button;
    },

    /** The link of the open card that leads back to the Admin App. */
    leave(): Locator {
      return page.getByTestId(PREVIEW_TEST_IDS.leave);
    },

    /** On a page opened by its address, wait until it has hydrated and press the button, which opens its card. */
    async open(): Promise<void> {
      await waitForNavigationFocusReset(page);
      await button.click();
      await expect(button).toHaveAttribute('aria-expanded', 'true', { timeout: TIMEOUTS.page });
    },

    /** Assert that the button is named and that its description says how it is moved. */
    async expectNamedAndDescribed(): Promise<void> {
      await expect(button).toHaveAccessibleName(messageOf('preview', 'button'));
      await expect(button).toHaveAccessibleDescription(messageOf('preview', 'moveHint'));
    },

    /** With the card open and the button on the right, its place on a fresh visit, close the card, assert that the arrow keys move the button to the left side and back, and open the card again. All of it is done with the keyboard. */
    async expectMovedByArrowKeys(): Promise<void> {
      await page.keyboard.press('Escape');
      await expect(button).toHaveAttribute('aria-expanded', 'false');
      await expect(button).toBeFocused();
      await expectSide('right');
      await page.keyboard.press('ArrowLeft');
      await expectSide('left');
      await page.keyboard.press('ArrowRight');
      await expectSide('right');
      await page.keyboard.press('Enter');
      await expect(button).toHaveAttribute('aria-expanded', 'true');
    }
  };
}

export type PreviewButtonFixture = ReturnType<typeof createPreviewButton>;
