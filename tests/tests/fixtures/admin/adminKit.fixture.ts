/**
 * @file Locators of the Admin kit's shared components, for the Admin App's page objects.
 *
 * Surface:
 *  - `kitSaveRow(scope)` — the save row a `FormActions` renders inside the scope: a group named by the kit's `formActions.label`.
 *  - `fillLocalizedField(page, prefix, values)` — writes texts into a `LocalizedField`, showing its translations when it must.
 *  - `showPagePart(page, prefix, part)` — shows a part of a `PartTabs`, by its tab, when another is shown.
 *  - `openMenu(trigger)` — opens an `ActionMenu`, whose items are then found by their test ids on the page.
 *  - `pressPageAction(page, testId)` — presses one of an `AdminPage`'s secondary actions, in its menu where the page is narrow.
 *  - `openFilters(page, prefix)`, `pickOption(page, input, label)` — a `FilterBar`'s popover, and an option of one of its `Picker`s.
 */

import { expect } from '@playwright/test';
import { TIMEOUTS } from '../../helpers';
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
 * Write texts into the inputs of a localized field, by locale code. The translations are shown first when the input of one of the locales is not.
 *
 * @param page - The page.
 * @param prefix - The field's test-id prefix.
 * @param values - The texts by locale code; the other locales' inputs are left as they are.
 */
export async function fillLocalizedField(
  page: Page,
  prefix: string,
  values: Readonly<Record<string, string>>
): Promise<void> {
  for (const [code, text] of Object.entries(values)) {
    const input = page.getByTestId(`${prefix}-${code}`);
    if (!(await input.isVisible())) await page.getByTestId(`${prefix}-translations`).click();
    await input.fill(text);
  }
}

/**
 * Open an action menu with one press and wait until its items are shown. The page must have hydrated, and the menu must be closed.
 *
 * @param trigger - The menu's button.
 */
export async function openMenu(trigger: Locator): Promise<void> {
  await trigger.click();
  await expect(trigger).toHaveAttribute('aria-expanded', 'true', { timeout: TIMEOUTS.page });
}

/**
 * Press one of a page's secondary actions: its button, or its item in the “…” menu that a narrow page has in the buttons' place.
 *
 * @param page - The page.
 * @param testId - The action's test id.
 */
export async function pressPageAction(page: Page, testId: string): Promise<void> {
  const button = page.getByTestId(testId);
  const menu = page.getByTestId('admin-page-secondary-actions');
  await expect(button.or(menu).filter({ visible: true }).first()).toBeVisible({ timeout: TIMEOUTS.slowPage });
  if (await button.isVisible()) return button.click();
  await openMenu(menu);
  await page.getByTestId(`${testId}-menu-item`).click();
}

/**
 * Open the filters of a collection list, or leave them open when they are, as they are after a first filter is chosen.
 *
 * @param page - The page.
 * @param prefix - The list's test-id prefix.
 */
export async function openFilters(page: Page, prefix: string): Promise<void> {
  const filters = page.getByTestId(`${prefix}-filters`);
  if (await filters.isVisible()) return;
  await openMenu(page.getByTestId(`${prefix}-filters-open`));
  await expect(filters).toBeVisible();
}

/**
 * Search a picker for an option and choose it. The options of a picker that takes several stay open.
 *
 * @param page - The page.
 * @param input - The picker's text box.
 * @param label - The option's label.
 * @param options.exact - Whether the label is the option's whole name, rather than a part of it. @default true
 */
export async function pickOption(
  page: Page,
  input: Locator,
  label: string,
  { exact = true }: { exact?: boolean } = {}
): Promise<void> {
  await input.click();
  await input.fill(label);
  await page.getByRole('option', { name: label, exact }).first().click();
}

/**
 * Show a part of a `PartTabs` by pressing its tab, when another part is shown. A control in a part that is not shown cannot be found by its role or pressed.
 *
 * @param page - The page.
 * @param prefix - The test-id prefix of the tabs.
 * @param part - The id of the part.
 */
export async function showPagePart(page: Page, prefix: string, part: string): Promise<void> {
  const panel = page.getByTestId(`${prefix}-panel-${part}`);
  await expect(panel).toBeAttached({ timeout: TIMEOUTS.slowPage });
  if (await panel.isHidden()) {
    // The panels are siblings in the order of their tabs, and the one shown is labelled by its tab, whose id ends in its position.
    const tabId = await panel.evaluate((element, panelPrefix) => {
      const panels = [...element.parentElement!.children].filter((sibling) =>
        sibling.getAttribute('data-testid')?.startsWith(panelPrefix)
      );
      const shownTabId = panels.find((each) => each.hasAttribute('aria-labelledby'))?.getAttribute('aria-labelledby');
      return shownTabId?.replace(/\d+$/, String(panels.indexOf(element)));
    }, `${prefix}-panel-`);
    // reason: a tab carries no test id of its part; its id is the tabs' id and its position, which reads no translated string.
    // eslint-disable-next-line playwright/no-restricted-locators
    await page.locator(`[id="${tabId}"]`).click();
  }
  await expect(panel).toBeVisible();
}
