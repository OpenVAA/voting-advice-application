/**
 * `LiveErrorMessage`: its assertive live region is rendered before there is a message, a message is put into that same region with the attributes it was given, and the empty region takes back the gap it was told to.
 */

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({
    locale: 'en',
    locales: ['en'],
    t: (key: string) => key,
    translate: (value: unknown) => (typeof value === 'string' ? value : ''),
    darkMode: false
  })
}));

const { LiveErrorMessage } = await import('.');

const SENTENCE = 'The save failed.';

let teardown: Array<() => void> = [];

afterEach(() => {
  for (const fn of teardown.reverse()) fn();
  teardown = [];
});

/** Mount the component with a message that can be changed afterwards. */
function render(props: Record<string, unknown> = {}): { target: HTMLElement; box: { message: string | undefined } } {
  const box = $state<{ message: string | undefined }>({ message: undefined });
  const target = document.createElement('div');
  document.body.appendChild(target);
  const component = mount(LiveErrorMessage, {
    target,
    props: {
      ...props,
      get message() {
        return box.message;
      }
    } as never
  });
  flushSync();
  teardown.push(() => {
    unmount(component);
    target.remove();
  });
  return { target, box };
}

describe('LiveErrorMessage', () => {
  it('renders an empty assertive, atomic region while there is no message', () => {
    const { target } = render();

    const region = target.querySelector('[aria-live="assertive"]');
    expect(region).not.toBeNull();
    expect(region!.getAttribute('aria-atomic')).toBe('true');
    expect(region!.childElementCount).toBe(0);
    expect(region!.hasAttribute('role')).toBe(false);
  });

  it('puts a message into the region rendered before it, with the attributes it was given', () => {
    const { target, box } = render({ id: 'save-error', class: 'my-md', 'data-testid': 'save-error' });
    const region = target.querySelector('[aria-live="assertive"]');

    box.message = SENTENCE;
    flushSync();

    const message = target.querySelector<HTMLElement>('[data-testid="save-error"]');
    expect(message?.parentElement).toBe(region);
    expect(message?.id).toBe('save-error');
    expect(message?.classList.contains('my-md')).toBe(true);
    expect(message?.textContent).toContain(SENTENCE);
    expect(target.querySelector('[aria-live="assertive"]')).toBe(region);
  });

  it('empties the same region when the message is cleared', () => {
    const { target, box } = render();
    const region = target.querySelector('[aria-live="assertive"]')!;
    box.message = SENTENCE;
    flushSync();

    box.message = undefined;
    flushSync();

    expect(target.querySelector('[aria-live="assertive"]')).toBe(region);
    expect(region.childElementCount).toBe(0);
  });

  it.each([
    ['sm', '-mt-sm'],
    ['md', '-mt-md']
  ])('takes back a %s gap only while it is empty', (collapseGap, gapClass) => {
    const { target, box } = render({ collapseGap });
    const region = target.querySelector('[aria-live="assertive"]')!;
    expect(region.classList.contains(gapClass)).toBe(true);

    box.message = SENTENCE;
    flushSync();

    expect(region.classList.contains(gapClass)).toBe(false);
  });

  it('takes back no gap when it is given none', () => {
    const { target } = render();

    expect(target.querySelector('[aria-live="assertive"]')!.className).toBe('');
  });
});
