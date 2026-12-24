/**
 * The steps of a walk by the Tab key alone, shared by the specs that prove a page can be operated without a pointer.
 *
 * Nothing here focuses an element from the script: a focus set by `focus()` would pass on an element the Tab key never reaches. After a navigation, wait for `waitForNavigationFocusReset` first.
 */

import { expect } from '@playwright/test';
import { measureOutlineContrast, NON_TEXT_CONTRAST_MINIMUM } from './nonTextContrast';
import type { Locator, Page } from '@playwright/test';

/** The most presses {@link walkFocusTo} makes before it gives up. */
const MAX_PRESSES = 40;

/**
 * Press Tab, or Shift+Tab, until `target` has focus, starting from where focus is.
 *
 * @param page - The page to walk.
 * @param target - The element the walk must reach.
 * @param what - What the element is, for the failure message, which also lists what the walk reached instead.
 * @param backwards - Whether to press Shift+Tab, for an element that comes before the focused one.
 */
export async function tabTo(
  page: Page,
  target: Locator,
  what: string,
  { backwards = false }: { backwards?: boolean } = {}
): Promise<void> {
  await walkFocusTo({ press: () => page.keyboard.press(backwards ? 'Shift+Tab' : 'Tab'), target, what });
}

/**
 * Press a key until `target` has focus, starting from where focus is.
 *
 * @param press - Presses the key that moves focus once.
 * @param target - The element the walk must reach.
 * @param what - What the element is, for the failure message, which also lists what the walk reached instead.
 */
export async function walkFocusTo({
  press,
  target,
  what
}: {
  press: () => Promise<void>;
  target: Locator;
  what: string;
}): Promise<void> {
  const reached: Array<string> = [];
  for (let presses = 0; presses < MAX_PRESSES; presses++) {
    await press();
    if (await target.evaluate((element) => element === document.activeElement)) return;
    reached.push(await describeFocused(target.page()));
  }
  expect(reached, `Tab must reach ${what} within ${MAX_PRESSES} presses`).toContain(what);
}

/** The focused element's role or tag and its name, for a failure message. */
function describeFocused(page: Page): Promise<string> {
  return page.evaluate(() => {
    const element = document.activeElement;
    if (!element) return 'nothing';
    const name = element.getAttribute('aria-label') ?? (element.textContent ?? '').replace(/\s+/g, ' ').trim();
    return `${element.getAttribute('role') ?? element.tagName.toLowerCase()} "${name.slice(0, 40)}"`;
  });
}

/**
 * Assert that `drawn` lies within the viewport and shows a focus outline that no ancestor cuts off, with a contrast of at least 3:1 to the background it is drawn on.
 *
 * @param drawn - The element that draws the outline: the focused one, or the one that draws it on its behalf.
 * @param what - What the element is, for the failure message.
 */
export async function expectFocusOutline(drawn: Locator, what: string): Promise<void> {
  await expect(drawn, `${what} is on screen while it has focus`).toBeInViewport();
  const outline = await drawn.evaluate((element) => {
    const { outlineStyle, outlineWidth, outlineOffset } = getComputedStyle(element);
    const width = parseFloat(outlineWidth);
    const reach = width + parseFloat(outlineOffset);
    const box = element.getBoundingClientRect();
    const cutBy: Array<string> = [];
    for (let node = element.parentElement; node && node !== document.body; node = node.parentElement) {
      if (getComputedStyle(node).overflowX === 'visible') continue;
      const frame = node.getBoundingClientRect();
      const sides = {
        left: frame.left - (box.left - reach),
        right: box.right + reach - frame.right,
        top: frame.top - (box.top - reach),
        bottom: box.bottom + reach - frame.bottom
      };
      for (const [side, beyond] of Object.entries(sides))
        if (beyond > 0.5) cutBy.push(`${side} by <${node.tagName.toLowerCase()} role="${node.getAttribute('role')}">`);
    }
    return { drawn: outlineStyle !== 'none' && width > 0, cutBy };
  });
  expect(outline.drawn, `${what} shows a focus outline`).toBe(true);
  expect(
    await measureOutlineContrast(drawn),
    `${what} shows a focus outline that stands out from its background`
  ).toBeGreaterThanOrEqual(NON_TEXT_CONTRAST_MINIMUM);
  expect(outline.cutBy, `${what} shows its whole focus outline`).toEqual([]);
}
