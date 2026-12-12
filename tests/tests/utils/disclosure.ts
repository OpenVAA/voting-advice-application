import { expect } from '@playwright/test';
import type { Locator } from '@playwright/test';

/**
 * The disclosure button of an Expander. The expanded content may hold buttons of its own, so the toggle is the first button carrying `aria-expanded`.
 *
 * @param container - The Expander, or an element that holds it before any other disclosure button.
 * @returns The disclosure button.
 */
export function disclosureToggle(container: Locator): Locator {
  // reason: the disclosure contract is the `aria-expanded` attribute, which is locale-stable; getByRole cannot select on the attribute's presence regardless of its value.
  // eslint-disable-next-line playwright/no-restricted-locators, playwright/no-raw-locators
  return container.locator('button[aria-expanded]').first();
}

/**
 * Open an Expander: click its disclosure button when it reads `aria-expanded="false"`, then assert that it reads `"true"`. An Expander that is already open is left as it is.
 *
 * @param container - The Expander, or an element that holds it before any other disclosure button.
 */
export async function expandDisclosure(container: Locator): Promise<void> {
  const toggle = disclosureToggle(container);
  if ((await toggle.getAttribute('aria-expanded')) === 'false') {
    await toggle.click();
  }
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
}
