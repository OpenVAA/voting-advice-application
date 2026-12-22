/**
 * The steps of a walk by the Tab key alone, shared by the specs that prove a page can be operated without a pointer.
 *
 * Nothing here focuses an element from the script: a focus set by `focus()` would pass on an element the Tab key never reaches. After a navigation, wait for `waitForNavigationFocusReset` first.
 */

import { expect } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';

/** The most presses {@link tabTo} makes before it gives up. */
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
  const reached: Array<string> = [];
  for (let press = 0; press < MAX_PRESSES; press++) {
    await page.keyboard.press(backwards ? 'Shift+Tab' : 'Tab');
    if (await target.evaluate((element) => element === document.activeElement)) return;
    reached.push(await describeFocused(page));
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
    const { outlineStyle, outlineWidth, outlineOffset, outlineColor } = getComputedStyle(element);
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

    // A canvas turns a colour of any notation into the sRGB bytes that are painted.
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 1;
    const context = canvas.getContext('2d', { willReadFrequently: true })!;
    const luminanceOf = (...layers: Array<string>): number => {
      context.clearRect(0, 0, 1, 1);
      for (const colour of layers) {
        context.fillStyle = colour;
        context.fillRect(0, 0, 1, 1);
      }
      const [red, green, blue] = [...context.getImageData(0, 0, 1, 1).data].map((byte) => {
        const part = byte / 255;
        return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
    };
    const behind: Array<string> = [];
    for (let node = element.parentElement; node; node = node.parentElement)
      behind.unshift(getComputedStyle(node).backgroundColor);
    const [darker, lighter] = [luminanceOf(...behind), luminanceOf(...behind, outlineColor)].sort((a, b) => a - b);
    const contrast = Math.round(((lighter + 0.05) / (darker + 0.05)) * 100) / 100;
    return { drawn: outlineStyle !== 'none' && width > 0, contrast, cutBy };
  });
  expect(outline.drawn, `${what} shows a focus outline`).toBe(true);
  expect(outline.contrast, `${what} shows a focus outline that stands out from its background`).toBeGreaterThanOrEqual(
    3
  );
  expect(outline.cutBy, `${what} shows its whole focus outline`).toEqual([]);
}
