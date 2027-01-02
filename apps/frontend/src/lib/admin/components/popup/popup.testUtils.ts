import { flushSync, tick } from 'svelte';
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

/** Let the popup library's ticks and timers run: it opens, focuses and closes a popup after them. */
export async function settle(): Promise<void> {
  flushSync();
  await tick();
  await new Promise((resolve) => setTimeout(resolve, 20));
  flushSync();
}

/**
 * Press a key on the focused element, or on the body, and let the popup library react.
 * @param key - The key, as `KeyboardEvent.key` names it.
 * @returns The event, whose `defaultPrevented` says whether something took it.
 */
export async function press(key: string): Promise<KeyboardEvent> {
  const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
  (document.activeElement ?? document.body).dispatchEvent(event);
  await settle();
  return event;
}

/**
 * Open an `ActionMenu` from the keyboard.
 * @param trigger - The menu's button.
 */
export async function openActions(trigger: HTMLElement): Promise<void> {
  trigger.focus();
  await press('Enter');
}

/**
 * Open an `ActionMenu` and choose one of its actions.
 * @param trigger - The menu's button.
 * @param testId - The action's test id.
 */
export async function chooseAction(trigger: HTMLElement, testId: string): Promise<void> {
  await openActions(trigger);
  const item = document.querySelector<HTMLElement>(`[data-testid="${testId}"]`);
  if (!item) throw new Error(`The menu has no action ${testId}`);
  item.click();
  await settle();
}
