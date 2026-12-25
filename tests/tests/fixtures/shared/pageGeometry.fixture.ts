/**
 * @file pageGeometry fixture.
 *
 * Function-fixture for what an accessibility scan cannot report: whether a page is wider than its viewport, and where the boxes of its elements lie in relation to each other. It holds no locator of its own. A page fixture that knows its elements hands them over, so a spec speaks of a page that fits and of a row whose controls fit, and never of boxes.
 *
 * Surface:
 *  - expectNoHorizontalOverflow()          — the document is no wider than its viewport.
 *  - expectNothingClipped()                — no visible text of the open dialog, or else of `main`, is wider than its box or cut by the viewport or a clipping ancestor.
 *  - expectContentsWithinViewport(target)  — no element inside `target` reaches beyond the viewport's left or right edge, whatever clips it.
 *  - expectWithinViewportWidth(target)     — the box of `target` lies between the viewport's left and right edges.
 *  - expectShowsWholeText(target)          — the content of `target` does not reach beyond its own box.
 *  - expectWordsUnbroken(target)           — no word of `target` is split over two lines.
 *  - expectInside(inner, outer)            — the whole box of `inner` lies inside the box of `outer`.
 *  - expectNoOverlap(a, b)                 — the boxes of `a` and `b` do not intersect.
 *  - expectLinedUp(targets, line, direction) — `targets` stand in one column or row, and `line` joins the first to the last.
 *  - expectAtLeast(target, width, height)  — the box of `target` is at least that wide and that high, in CSS pixels.
 *
 * **Rigidity contract:** NO `expect.soft`, NO `try/catch` wrapping `expect(...)`, NO `.catch(() => null)` on assertion-bearing locator interactions.
 */

import { expect } from '@playwright/test';
import { TIMEOUTS } from '../../helpers';
import type { Locator, Page } from '@playwright/test';

/** The box of an element, in CSS pixels of the page. */
interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** The least width and height of a pointer target, in CSS pixels. */
export const MIN_TARGET_SIZE = 44;

/** How many elements a failed page-width or clipped-text check names. */
const MAX_NAMED_ELEMENTS = 12;

/** How far two edges may differ and still count as the same edge: a box's edges are fractions of a pixel once a layout rounds. */
const EDGE_TOLERANCE = 0.5;

/**
 * Create the geometry steps for one page.
 *
 * @param page - The page the steps measure.
 * @returns The fixture's steps.
 */
export function createPageGeometry(page: Page) {
  /**
   * The box of a visible element.
   * @throws If the element has no box, which is the case for one that is not rendered.
   */
  async function boxOf(element: Locator, what: string): Promise<Box> {
    await expect(element, `${what} is visible`).toBeVisible({ timeout: TIMEOUTS.page });
    const box = await element.boundingBox();
    if (!box) throw new Error(`pageGeometry: ${what} has no box`);
    return box;
  }

  const geometry = {
    /**
     * Assert that the document is no wider than its viewport. A failure names the elements that reach furthest beyond the viewport's right edge, widest reach first, so that it says what does not fit and not only by how much.
     *
     * The measure is the root element's own width against the width of what it holds. Under a mobile descriptor the layout viewport grows to the content, so the width of the viewport itself equals the content's width and measures nothing.
     */
    async expectNoHorizontalOverflow(): Promise<void> {
      await expect
        .poll(
          () =>
            page.evaluate((maxNamed) => {
              const root = document.documentElement;
              const overflow = root.scrollWidth - root.clientWidth;
              if (overflow <= 0) return { overflow: 0, beyondViewport: [] as Array<string> };
              const beyondViewport = [...document.body.querySelectorAll('*')]
                .map((element) => ({ element, box: element.getBoundingClientRect() }))
                .filter(({ box }) => box.width > 0 && box.right > root.clientWidth + 0.5)
                .sort((first, second) => second.box.right - first.box.right)
                .slice(0, maxNamed)
                .map(({ element, box }) => {
                  const testId = element.getAttribute('data-testid');
                  const classes = (element.getAttribute('class') ?? '').trim().slice(0, 90);
                  const text = (element.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 40);
                  return (
                    `<${element.tagName.toLowerCase()}${testId ? ` data-testid="${testId}"` : ''} class="${classes}">` +
                    ` right ${Math.round(box.right)}, width ${Math.round(box.width)}, text "${text}"`
                  );
                });
              return { overflow, beyondViewport };
            }, MAX_NAMED_ELEMENTS),
          { message: 'the document must not be wider than its viewport', timeout: TIMEOUTS.page }
        )
        .toEqual({ overflow: 0, beyondViewport: [] });
    },

    /**
     * Assert the same of the page at another viewport width, then give the page its own size back.
     *
     * @param width - The width, in CSS pixels.
     */
    async expectNoHorizontalOverflowAt(width: number): Promise<void> {
      const size = page.viewportSize();
      if (!size) throw new Error('pageGeometry: the page has no fixed viewport');
      await page.setViewportSize({ ...size, width });
      await geometry.expectNoHorizontalOverflow();
      await page.setViewportSize(size);
    },

    /**
     * Assert that no visible text of the page is clipped. The region measured is the open dialog when one is shown, else `main`, else the body. Its headings, paragraphs, legends, labels, list items, terms, summaries, buttons, links and the label of each `.btn` are read, but those not rendered, those hidden visually (the `sr-only` pattern) and those holding no text a sighted user sees, such as a button whose only text is for screen readers. An element is clipped when its content is wider than its own box, or when a line of its own text reaches beyond the viewport's left or right edge or beyond the left or right edge of its nearest ancestor that does not let content overflow horizontally. The first first-level heading of the region must also end within the viewport. A failure names each clipped element and its text.
     *
     * The page-width step does not see text that an `overflow-hidden` frame cuts: the frame keeps the document no wider than the viewport. This step does.
     */
    async expectNothingClipped(): Promise<void> {
      await expect
        .poll(
          () =>
            page.evaluate((maxNamed) => {
              const TOLERANCE = 1;
              const scope = document.querySelector('dialog[open]') ?? document.querySelector('main') ?? document.body;
              const viewportWidth = Math.min(window.innerWidth, document.documentElement.clientWidth);

              const isRendered = (element: HTMLElement): boolean =>
                element.offsetParent !== null || getComputedStyle(element).position === 'fixed';

              /** The element, or an ancestor up to the region, is a box of at most one pixel that shows none of what it holds. */
              const isVisuallyHidden = (element: HTMLElement): boolean => {
                for (
                  let node: HTMLElement | null = element;
                  node && node !== scope.parentElement;
                  node = node.parentElement
                ) {
                  const style = getComputedStyle(node);
                  const box = node.getBoundingClientRect();
                  const hides =
                    style.clip !== 'auto' ||
                    style.clipPath !== 'none' ||
                    (style.overflowX !== 'visible' && style.overflowY !== 'visible');
                  if (hides && box.width <= TOLERANCE && box.height <= TOLERANCE) return true;
                }
                return false;
              };

              /** The nearest element, from `start` up, whose content may not overflow horizontally. */
              const clippingAncestor = (start: HTMLElement): HTMLElement | null => {
                for (let node: HTMLElement | null = start; node; node = node.parentElement)
                  if (getComputedStyle(node).overflowX !== 'visible') return node;
                return null;
              };

              const describe = (element: HTMLElement, reason: string): string => {
                const testId = element.getAttribute('data-testid');
                const text = (element.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 60);
                return `${element.tagName.toLowerCase()}${testId ? `[data-testid=${testId}]` : ''}: ${text} (${reason})`;
              };

              /** Why a line of the element's own text is cut, or `null` when none is. */
              const textCut = (element: HTMLElement): string | null => {
                const frame = clippingAncestor(element);
                const frameBox = frame?.getBoundingClientRect();
                for (const node of element.childNodes) {
                  if (node.nodeType !== Node.TEXT_NODE || !(node.textContent ?? '').trim()) continue;
                  const range = document.createRange();
                  range.selectNodeContents(node);
                  for (const line of range.getClientRects()) {
                    if (line.width === 0) continue;
                    if (line.left < -TOLERANCE || line.right > viewportWidth + TOLERANCE) return 'beyond the viewport';
                    if (
                      frame &&
                      frameBox &&
                      (line.left < frameBox.left - TOLERANCE || line.right > frameBox.right + TOLERANCE)
                    )
                      return `cut by <${frame.tagName.toLowerCase()}>`;
                  }
                }
                return null;
              };

              /** The element holds text a sighted user sees: a text node that is neither empty nor inside a visually hidden element. An element whose only text is for screen readers shows none to clip. */
              const showsText = (element: HTMLElement): boolean => {
                const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
                for (let node = walker.nextNode(); node; node = walker.nextNode()) {
                  const parent = node.parentElement;
                  if ((node.textContent ?? '').trim() && parent && !isVisuallyHidden(parent)) return true;
                }
                return false;
              };

              const clipped: Array<string> = [];
              const elements = scope.querySelectorAll<HTMLElement>(
                'h1, h2, h3, p, legend, label, li, dt, dd, summary, button, a, [role=button], .btn > div'
              );
              for (const element of elements) {
                if (!isRendered(element) || isVisuallyHidden(element) || !showsText(element)) continue;
                if (element.scrollWidth > element.clientWidth + TOLERANCE)
                  clipped.push(describe(element, 'wider than its box'));
                else {
                  const cut = textCut(element);
                  if (cut) clipped.push(describe(element, cut));
                }
              }

              const heading = scope.querySelector('h1');
              const headingOutside = heading
                ? heading.getBoundingClientRect().right > viewportWidth + TOLERANCE
                : false;
              return { clipped: clipped.slice(0, maxNamed), headingOutside };
            }, MAX_NAMED_ELEMENTS),
          { message: 'no text may be wider than its box or cut by a clipping ancestor', timeout: TIMEOUTS.page }
        )
        .toEqual({ clipped: [], headingOutside: false });
    },

    /**
     * Assert that every rendered element inside `target` lies between the left and the right edge of the viewport. Elements inside a horizontal scroll container are left out, because the user can scroll to them, and so are those of at most one pixel (the `sr-only` pattern).
     *
     * Use it on a region that clips its own content, such as the results list with its `content-visibility` or a drawer: there an element that is too wide widens neither the document nor any text's box, so the two steps above do not see it. A failure names the elements, widest reach first.
     * @param what - What the region is, for the failure message.
     */
    async expectContentsWithinViewport(target: Locator, what: string): Promise<void> {
      await expect(target, `${what} is visible`).toBeVisible({ timeout: TIMEOUTS.page });
      await expect
        .poll(
          () =>
            target.evaluate((region, maxNamed) => {
              const viewportWidth = document.documentElement.clientWidth;
              const scrolls = (start: Element): boolean => {
                for (let node: Element | null = start; node && node !== region; node = node.parentElement)
                  if (/auto|scroll/.test(getComputedStyle(node).overflowX)) return true;
                return false;
              };
              return [...region.querySelectorAll('*')]
                .map((element) => ({ element, box: element.getBoundingClientRect() }))
                .filter(
                  ({ element, box }) =>
                    box.width > 1 &&
                    box.height > 1 &&
                    (box.left < -0.5 || box.right > viewportWidth + 0.5) &&
                    !scrolls(element.parentElement ?? element)
                )
                .sort((first, second) => second.box.right - first.box.right)
                .slice(0, maxNamed)
                .map(({ element, box }) => {
                  const testId = element.getAttribute('data-testid');
                  const classes = (element.getAttribute('class') ?? '').trim().slice(0, 90);
                  return (
                    `<${element.tagName.toLowerCase()}${testId ? ` data-testid="${testId}"` : ''} class="${classes}">` +
                    ` from ${Math.round(box.left)} to ${Math.round(box.right)}`
                  );
                });
            }, MAX_NAMED_ELEMENTS),
          { message: `${what}: nothing inside may reach beyond the viewport`, timeout: TIMEOUTS.page }
        )
        .toEqual([]);
    },

    /**
     * Assert that the box of `target` lies between the left and the right edge of the viewport, wherever the page is scrolled to vertically. The page's own width does not show an element that a clipping container holds beyond the viewport's edge; its box does.
     * @param what - What the element is, for the failure message.
     */
    async expectWithinViewportWidth(target: Locator, what: string): Promise<void> {
      const box = await boxOf(target, what);
      const viewportWidth = await page.evaluate(() => document.documentElement.clientWidth);
      expect(box.x, `${what}: the left edge`).toBeGreaterThanOrEqual(-EDGE_TOLERANCE);
      expect(box.x + box.width, `${what}: the right edge`).toBeLessThanOrEqual(viewportWidth + EDGE_TOLERANCE);
    },

    /**
     * Assert that the content of `target` does not reach beyond its own box: a text kept on one line in an element narrower than the line runs out of the element, over whatever is beside it, and its box does not show that.
     * @param what - What the element is, for the failure message.
     */
    async expectShowsWholeText(target: Locator, what: string): Promise<void> {
      await expect(target, `${what} is visible`).toBeVisible({ timeout: TIMEOUTS.page });
      const beyond = await target.evaluate((element) => ({
        width: element.scrollWidth - element.clientWidth,
        height: element.scrollHeight - element.clientHeight
      }));
      expect(beyond.width, `${what}: how far its content reaches beyond its width`).toBeLessThanOrEqual(1);
      expect(beyond.height, `${what}: how far its content reaches beyond its height`).toBeLessThanOrEqual(1);
    },

    /**
     * Assert that no word of `target` is split over two lines, which is what a text gets that may break anywhere or be hyphenated and has too little room. A failure names the split words.
     * @param target - One element, or several whose words are all read.
     * @param what - What the element is, for the failure message.
     */
    async expectWordsUnbroken(target: Locator, what: string): Promise<void> {
      await expect(target.first(), `${what} is visible`).toBeVisible({ timeout: TIMEOUTS.page });
      const broken = await target.evaluateAll((elements) => {
        const split: Array<string> = [];
        for (const element of elements) {
          const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
          for (let node = walker.nextNode(); node; node = walker.nextNode())
            for (const match of (node.textContent ?? '').matchAll(/\S+/g)) {
              const range = document.createRange();
              range.setStart(node, match.index);
              range.setEnd(node, match.index + match[0].length);
              if (new Set([...range.getClientRects()].map(({ top }) => Math.round(top))).size > 1) split.push(match[0]);
            }
        }
        return split;
      });
      expect(broken, `${what}: the words split over two lines`).toEqual([]);
    },

    /**
     * Assert that the whole box of `inner` lies inside the box of `outer`: an element that a clipping container cuts off, or pushes out of itself, fails.
     * @param inner - The element that must fit.
     * @param outer - The element it must fit into.
     * @param what - What the two are, for the failure message.
     */
    async expectInside(inner: Locator, outer: Locator, what: string): Promise<void> {
      const innerBox = await boxOf(inner, `${what}: the inner element`);
      const outerBox = await boxOf(outer, `${what}: the outer element`);
      expect(innerBox.x, `${what}: the left edge`).toBeGreaterThanOrEqual(outerBox.x - EDGE_TOLERANCE);
      expect(innerBox.y, `${what}: the top edge`).toBeGreaterThanOrEqual(outerBox.y - EDGE_TOLERANCE);
      expect(innerBox.x + innerBox.width, `${what}: the right edge`).toBeLessThanOrEqual(
        outerBox.x + outerBox.width + EDGE_TOLERANCE
      );
      expect(innerBox.y + innerBox.height, `${what}: the bottom edge`).toBeLessThanOrEqual(
        outerBox.y + outerBox.height + EDGE_TOLERANCE
      );
    },

    /**
     * Assert that the boxes of `a` and `b` do not intersect: they lie side by side or one above the other.
     * @param what - What the two are, for the failure message.
     */
    async expectNoOverlap(a: Locator, b: Locator, what: string): Promise<void> {
      const boxA = await boxOf(a, `${what}: the first element`);
      const boxB = await boxOf(b, `${what}: the second element`);
      const apartHorizontally =
        boxA.x + boxA.width <= boxB.x + EDGE_TOLERANCE || boxB.x + boxB.width <= boxA.x + EDGE_TOLERANCE;
      const apartVertically =
        boxA.y + boxA.height <= boxB.y + EDGE_TOLERANCE || boxB.y + boxB.height <= boxA.y + EDGE_TOLERANCE;
      expect(
        apartHorizontally || apartVertically,
        `${what}: the boxes ${JSON.stringify(boxA)} and ${JSON.stringify(boxB)} must not intersect`
      ).toBe(true);
    },

    /**
     * Assert that the centres of `targets` stand in one column, or in one row, in document order, and that `line` runs from the centre of the first to that of the last.
     * @param targets - The elements, two or more.
     * @param line - The line that joins them.
     * @param direction - Whether they stand below or beside each other.
     * @param what - What the elements are, for the failure message.
     */
    async expectLinedUp(targets: Locator, line: Locator, direction: 'column' | 'row', what: string): Promise<void> {
      const centresOf = (elements: Locator): Promise<Array<{ x: number; y: number }>> =>
        elements.evaluateAll((all) =>
          all.map((element) => {
            const { left, top, width, height } = element.getBoundingClientRect();
            return { x: left + width / 2, y: top + height / 2 };
          })
        );
      const [along, across] = direction === 'column' ? (['y', 'x'] as const) : (['x', 'y'] as const);
      const centres = await centresOf(targets);
      expect(centres.length, `${what}: more than one`).toBeGreaterThan(1);
      for (const [index, centre] of centres.entries()) {
        expect(
          Math.abs(centre[across] - centres[0][across]),
          `${what}: number ${index + 1} is in the ${direction}`
        ).toBeLessThanOrEqual(EDGE_TOLERANCE);
        if (index > 0)
          expect(centre[along], `${what}: number ${index + 1} follows in the ${direction}`).toBeGreaterThan(
            centres[index - 1][along]
          );
      }
      const lineBox = await boxOf(line, `${what}: the line`);
      const [start, length] = direction === 'column' ? [lineBox.y, lineBox.height] : [lineBox.x, lineBox.width];
      expect(Math.abs(start - centres[0][along]), `${what}: the line starts at the first`).toBeLessThanOrEqual(1);
      expect(
        Math.abs(start + length - centres[centres.length - 1][along]),
        `${what}: the line ends at the last`
      ).toBeLessThanOrEqual(1);
      const [lineCentre] = await centresOf(line);
      expect(
        Math.abs(lineCentre[across] - centres[0][across]),
        `${what}: the line runs through the middle`
      ).toBeLessThanOrEqual(1);
    },

    /**
     * Assert that the box of `target` is at least `width` wide and `height` high, in CSS pixels.
     * @param what - What the element is, for the failure message.
     */
    async expectAtLeast(target: Locator, width: number, height: number, what: string): Promise<void> {
      const box = await boxOf(target, what);
      expect(box.width, `${what}: the width`).toBeGreaterThanOrEqual(width);
      expect(box.height, `${what}: the height`).toBeGreaterThanOrEqual(height);
    }
  };

  return geometry;
}

/** The steps of the page-geometry fixture. */
export type PageGeometryFixture = ReturnType<typeof createPageGeometry>;
