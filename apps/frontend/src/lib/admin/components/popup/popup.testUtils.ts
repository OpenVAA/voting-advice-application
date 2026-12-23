import { vi } from 'vitest';

/**
 * Add the layout functions the popup library calls and jsdom lacks. They measure nothing: positions are checked in a browser.
 */
export function mockLayout(): void {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe(): void {}
      unobserve(): void {}
      disconnect(): void {}
    }
  );
  Element.prototype.scrollIntoView ??= () => {};
  Element.prototype.hasPointerCapture ??= () => false;
  Element.prototype.releasePointerCapture ??= () => {};
}
