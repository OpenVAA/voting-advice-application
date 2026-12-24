/**
 * Give a jsdom component test a `window.matchMedia`. jsdom has none, and `svelte/motion` reads it when it is imported, so a file that imports it, directly or through a barrel such as `#layouts/main`, fails at import without this stub. Call it before the dynamic import of the component.
 *
 * @param matching - A text that a matching query contains, such as `prefers-reduced-motion`. With it the global is always replaced. Without it no query matches, which answers "no preference", and an existing `window.matchMedia` is kept.
 * @returns A function that puts back what was there before.
 */
export function stubMatchMedia(matching?: string): () => void {
  if (matching === undefined && typeof window.matchMedia === 'function') return () => undefined;
  const original = Object.getOwnPropertyDescriptor(window, 'matchMedia');
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: (query: string): MediaQueryList => ({
      matches: matching !== undefined && query.includes(matching),
      media: query,
      onchange: null,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      addListener: () => undefined,
      removeListener: () => undefined,
      dispatchEvent: () => false
    })
  });
  return () => {
    if (original) Object.defineProperty(window, 'matchMedia', original);
    else Reflect.deleteProperty(window, 'matchMedia');
  };
}
