/**
 * Give jsdom, which has no Web Animations, ones that are over as they start, so that a fold is too.
 * @returns A function that takes them away again.
 */
export function endAnimationsAtOnce(): () => void {
  Element.prototype.animate = () =>
    ({
      cancel: () => undefined,
      set onfinish(end: () => void) {
        end();
      }
    }) as never;
  return () => void delete (Element.prototype as Partial<Element>).animate;
}
