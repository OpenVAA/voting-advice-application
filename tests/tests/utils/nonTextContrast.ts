/**
 * Non-text contrast (WCAG 2.1 SC 1.4.11): the border or the outline of a control against what surrounds it; and placeholder contrast (WCAG 2.1 SC 1.4.3): a text field's placeholder against the field's fill.
 *
 * axe-core has no rule for SC 1.4.11 and does not measure a placeholder, so an axe scan passes a control whose boundary cannot be seen and a field whose placeholder, where it is the field's only visible label, cannot be read. These helpers measure both in the browser instead: the computed colour of the control's top border or outline, or of the field's `::placeholder`, against the background painted behind it.
 *
 * Every colour is resolved to sRGB by painting it onto a 1x1 canvas in the page and reading the pixel back, never by parsing the computed string, because Chromium may serialise a computed colour as `oklch()`, `oklab()` or `color()` rather than `rgb()`. Painting also composites a translucent colour over what lies under it, which is the colour the eye sees.
 */

import { luminance } from '@openvaa/app-shared';
import type { Locator, Page } from '@playwright/test';

/** An sRGB colour as three bytes, each 0-255. */
export type Rgb = readonly [number, number, number];

/** The colour schemes a contrast is measured in, in the order they are measured. */
export const COLOR_SCHEMES = ['light', 'dark'] as const;

/** One of {@link COLOR_SCHEMES}. */
export type ColorScheme = (typeof COLOR_SCHEMES)[number];

/** The least contrast WCAG 2.1 SC 1.4.11 allows between a control's boundary and its surroundings. */
export const NON_TEXT_CONTRAST_MINIMUM = 3;

/** The least contrast WCAG 2.1 SC 1.4.3 allows for normal-size text. */
export const TEXT_CONTRAST_MINIMUM = 4.5;

/**
 * The WCAG 2.1 contrast ratio of two sRGB colours, in either order.
 * @param a - One colour.
 * @param b - The other colour.
 * @returns A value from 1 (equal luminance) to 21 (black on white).
 */
export function contrastRatio(a: Rgb, b: Rgb): number {
  const [lighter, darker] = [luminance([...a]), luminance([...b])].sort((x, y) => y - x);
  return (lighter + 0.05) / (darker + 0.05);
}

/** Which edge of a control {@link measureEdge} reads: the element's own top border, the boundary the control is seen by, the colour of the field's placeholder, or the element's own outline. */
type EdgeMode = 'ownBorder' | 'boundary' | 'placeholder' | 'outline';

/**
 * Measure an edge's contrast against the nearest opaque background behind it, inside the page.
 *
 * In `ownBorder` mode the edge is the element's own top border. In `boundary` mode it is found by walking from the element up through its ancestors, short of the body, to the first element that has a visible top border or an opaque background: the border when it has one, otherwise its background, the fill a borderless control is seen by. In `placeholder` mode it is the colour of the element's `::placeholder`, and the background includes the element's own. In `outline` mode it is the element's own outline.
 * @param locator - The element, which must be attached.
 * @param mode - Which edge to read.
 * @returns The contrast ratio, or 1 when there is no edge to read, since such an edge draws nothing.
 */
async function measureEdge(locator: Locator, mode: EdgeMode): Promise<number> {
  const colors = await locator.evaluate((element, edgeMode): { edge: Rgb; background: Rgb } | null => {
    const canvas = document.createElement('canvas');
    canvas.width = 1;
    canvas.height = 1;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) throw new Error('measureEdge: the page gave no 2D canvas context');

    const read = (): [number, number, number, number] => {
      const [r, g, b, a] = context.getImageData(0, 0, 1, 1).data;
      return [r, g, b, a];
    };
    const paint = (color: string): void => {
      // A string the canvas cannot parse leaves the previous fill style, so it is reset to transparent first.
      context.fillStyle = 'rgba(0, 0, 0, 0)';
      context.fillStyle = color;
      context.fillRect(0, 0, 1, 1);
    };
    const alphaOf = (color: string): number => {
      context.clearRect(0, 0, 1, 1);
      paint(color);
      return read()[3];
    };
    const hasBorder = (style: CSSStyleDeclaration): boolean =>
      parseFloat(style.borderTopWidth) > 0 && !['none', 'hidden'].includes(style.borderTopStyle);

    let target: Element | null = null;
    let edgeColor = '';
    if (edgeMode === 'placeholder') {
      target = element;
      edgeColor = getComputedStyle(element, '::placeholder').color;
    } else if (edgeMode === 'outline') {
      const { outlineStyle, outlineWidth, outlineColor } = getComputedStyle(element);
      if (outlineStyle !== 'none' && parseFloat(outlineWidth) > 0) {
        target = element;
        edgeColor = outlineColor;
      }
    } else if (edgeMode === 'ownBorder') {
      const style = getComputedStyle(element);
      if (hasBorder(style)) {
        target = element;
        edgeColor = style.borderTopColor;
      }
    } else {
      for (let node: Element | null = element; node && node !== document.body; node = node.parentElement) {
        const style = getComputedStyle(node);
        if (hasBorder(style) && alphaOf(style.borderTopColor) > 0) {
          target = node;
          edgeColor = style.borderTopColor;
          break;
        }
        if (alphaOf(style.backgroundColor) === 255) {
          target = node;
          edgeColor = style.backgroundColor;
          break;
        }
      }
    }
    if (!target) return null;

    // The backgrounds from the nearest ancestor outwards (from the field itself for a placeholder), up to and including the first opaque one.
    const layers: Array<string> = [];
    for (
      let node: Element | null = edgeMode === 'placeholder' ? target : target.parentElement;
      node;
      node = node.parentElement
    ) {
      const color = getComputedStyle(node).backgroundColor;
      const alpha = alphaOf(color);
      if (alpha === 0) continue;
      layers.push(color);
      if (alpha === 255) break;
    }

    context.clearRect(0, 0, 1, 1);
    paint('#ffffff');
    for (const color of layers.reverse()) paint(color);
    const [br, bg, bb] = read();
    paint(edgeColor);
    const [r, g, b] = read();
    return { edge: [r, g, b], background: [br, bg, bb] };
  }, mode);
  return colors ? contrastRatio(colors.edge, colors.background) : 1;
}

/**
 * Measure the contrast of an element's top border against the nearest opaque background behind it.
 *
 * The background is that of the nearest ancestor whose background is opaque, with the translucent backgrounds of any nearer ancestors composited over it; white when no ancestor paints one. The border's colour is composited over that background. The element's own background is not used: the border is what separates the control from its surroundings.
 * @param locator - The element, which must be attached.
 * @returns The contrast ratio, or 1 when the border has no width or no style, since such a border draws nothing.
 */
export async function measureBorderContrast(locator: Locator): Promise<number> {
  return measureEdge(locator, 'ownBorder');
}

/**
 * Measure the contrast of the boundary a control is seen by against the nearest opaque background behind it.
 *
 * A control's test id often sits on an inner element that draws nothing, such as the `<input>` inside a row that carries the fill or the border. The boundary is therefore that of the element or of its nearest ancestor, short of the body, that has a visible top border or an opaque background: its border colour when it has a border, otherwise its own background. Either is composited and compared as in {@link measureBorderContrast}.
 * @param locator - The control, which must be attached.
 * @returns The contrast ratio, or 1 when neither the control nor any ancestor below the body draws a border or an opaque background.
 */
export async function measureControlBoundaryContrast(locator: Locator): Promise<number> {
  return measureEdge(locator, 'boundary');
}

/**
 * Measure the contrast of a text field's placeholder against the background behind it: the field's own background over those of its ancestors, up to the first opaque one, all over white.
 * @param locator - The field, an `<input>` or `<textarea>` that must be attached.
 * @returns The contrast ratio, to compare with {@link TEXT_CONTRAST_MINIMUM}.
 */
export async function measurePlaceholderContrast(locator: Locator): Promise<number> {
  return measureEdge(locator, 'placeholder');
}

/**
 * Measure the contrast of an element's outline against the background behind it: the backgrounds of its ancestors, up to the first opaque one, all over white.
 * @param locator - The element that draws the outline, which must be attached.
 * @returns The contrast ratio, or 1 when the element draws no outline.
 */
export async function measureOutlineContrast(locator: Locator): Promise<number> {
  return measureEdge(locator, 'outline');
}

/**
 * Measure an element's contrast in each of {@link COLOR_SCHEMES}: emulate the scheme, open the view afresh and measure the element `open` returns.
 * @param page - The page, whose colour scheme is left at the last one measured.
 * @param open - Opens the view under the current scheme and returns the element to measure.
 * @param measure - How the element is measured: {@link measureBorderContrast} by default, {@link measureControlBoundaryContrast} for a control whose boundary is drawn by an ancestor, or {@link measurePlaceholderContrast} for a text field's placeholder.
 * @returns The contrast ratio in each scheme.
 */
export async function measureContrastInSchemes(
  page: Page,
  open: () => Promise<Locator>,
  measure: (locator: Locator) => Promise<number> = measureBorderContrast
): Promise<Record<ColorScheme, number>> {
  const ratios = {} as Record<ColorScheme, number>;
  for (const colorScheme of COLOR_SCHEMES) {
    await page.emulateMedia({ colorScheme });
    ratios[colorScheme] = await measure(await open());
  }
  return ratios;
}
