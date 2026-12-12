/**
 * Placeholder contrast (WCAG 2.1 SC 1.4.3): the placeholder of a text field against the field's fill.
 *
 * axe-core does not measure the contrast of a placeholder, so an axe scan passes a field whose placeholder, where it is the field's only visible label, cannot be read. This helper measures it in the browser instead: the computed colour of the field's `::placeholder` against the background the field paints with its ancestors behind it.
 *
 * Every colour is resolved to sRGB by painting it onto a 1x1 canvas in the page and reading the pixel back, as `nonTextContrast.ts` does, because Chromium may serialise a computed colour as `oklch()`, `oklab()` or `color()`, and a translucent colour is seen composited over what lies under it.
 */

import { contrastRatio } from './nonTextContrast';
import type { Locator } from '@playwright/test';
import type { Rgb } from './nonTextContrast';

/** The least contrast WCAG 2.1 SC 1.4.3 allows for normal-size text. */
export const TEXT_CONTRAST_MINIMUM = 4.5;

/**
 * Measure the contrast of a text field's placeholder against the background behind it: the field's own background over those of its ancestors, up to the first opaque one, all over white.
 * @param locator - The field, an `<input>` or `<textarea>` that must be attached.
 * @returns The contrast ratio.
 */
export async function measurePlaceholderContrast(locator: Locator): Promise<number> {
  const colours = await locator.evaluate((element): { text: Rgb; background: Rgb } => {
    const canvas = document.createElement('canvas');
    canvas.width = 1;
    canvas.height = 1;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) throw new Error('measurePlaceholderContrast: the page gave no 2D canvas context');

    const read = (): [number, number, number, number] => {
      const [r, g, b, a] = context.getImageData(0, 0, 1, 1).data;
      return [r, g, b, a];
    };
    const paint = (colour: string): void => {
      // A string the canvas cannot parse leaves the previous fill style, so it is reset to transparent first.
      context.fillStyle = 'rgba(0, 0, 0, 0)';
      context.fillStyle = colour;
      context.fillRect(0, 0, 1, 1);
    };
    const alphaOf = (colour: string): number => {
      context.clearRect(0, 0, 1, 1);
      paint(colour);
      return read()[3];
    };

    // The backgrounds from the field outwards, up to and including the first opaque one.
    const layers: Array<string> = [];
    for (let node: Element | null = element; node; node = node.parentElement) {
      const colour = getComputedStyle(node).backgroundColor;
      const alpha = alphaOf(colour);
      if (alpha === 0) continue;
      layers.push(colour);
      if (alpha === 255) break;
    }

    context.clearRect(0, 0, 1, 1);
    paint('#ffffff');
    for (const colour of layers.reverse()) paint(colour);
    const [br, bg, bb] = read();
    paint(getComputedStyle(element, '::placeholder').color);
    const [r, g, b] = read();
    return { text: [r, g, b], background: [br, bg, bb] };
  });
  return contrastRatio(colours.text, colours.background);
}
