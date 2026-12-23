/**
 * A `ResizeObserver` that observes nothing, for jsdom, which has neither the class nor a layout to observe.
 */
class InertResizeObserver {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}

/**
 * Give a jsdom component test file a `ResizeObserver`, which Svelte's dimension bindings (`bind:clientHeight` and the like) create when their element mounts. Every observed size stays 0. It is installed on the global object rather than stubbed, so a test's `vi.unstubAllGlobals()` keeps it.
 */
export function installResizeObserver(): void {
  globalThis.ResizeObserver ??= InertResizeObserver as unknown as typeof ResizeObserver;
}
