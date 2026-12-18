/**
 * @file Locators of the Admin kit's shared components, for the Admin App's page objects.
 *
 * Surface:
 *  - `kitSaveRow(scope)` — the save row a `FormActions` renders inside the scope: a group named by the kit's `formActions.label`.
 *  - `kitDismissButton(page, bannerTestId)` — the Dismiss message button of a `StatusBanner`, whose test id is the banner's followed by `-dismiss`.
 */

import { messageOf } from '../../utils/messages';
import type { Locator, Page } from '@playwright/test';

/**
 * The save row of a form: its actions and the messages above them.
 *
 * @param scope - The page, or the element the save row is inside.
 */
export function kitSaveRow(scope: Page | Locator): Locator {
  return scope.getByRole('group', { name: messageOf('adminApp.components', 'formActions.label'), exact: true });
}

/**
 * The Dismiss message button of a status banner.
 *
 * @param page - The page.
 * @param bannerTestId - The banner's test id.
 */
export function kitDismissButton(page: Page, bannerTestId: string): Locator {
  return page.getByTestId(`${bannerTestId}-dismiss`);
}
