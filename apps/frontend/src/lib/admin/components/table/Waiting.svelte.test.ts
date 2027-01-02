/**
 * `Waiting.svelte`: no sign for a quick answer, the sign and the faded content after the grace period, and both gone when the wait ends.
 */

import { createRawSnippet, flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Waiting } from './index';

vi.mock('#lib/contexts/component/index.ts', () => ({ getComponentContext: () => ({ t: (key: string) => key }) }));

let teardown: (() => void) | undefined;

beforeEach(() => {
  vi.useFakeTimers();
  // jsdom has no Web Animations, which the sign's fade asks for.
  Element.prototype.animate ??= () => ({ cancel: () => {}, finished: Promise.resolve() }) as unknown as Animation;
});

afterEach(() => {
  teardown?.();
  teardown = undefined;
  vi.useRealTimers();
});

function render(waiting: boolean) {
  const target = document.body.appendChild(document.createElement('div'));
  const props = $state({
    waiting,
    children: createRawSnippet(() => ({ render: () => '<p><a href="/row">Row</a></p>' }))
  });
  const component = mount(Waiting, { target, props });
  flushSync();
  teardown = () => {
    unmount(component);
    target.remove();
  };
  return { target, props };
}

function sign(target: HTMLElement): Element | null {
  return target.querySelector('[data-testid="waiting-sign"]');
}

function content(target: HTMLElement): HTMLElement {
  return target.querySelector('p')!.parentElement!;
}

describe('Waiting', () => {
  it('shows no sign while nothing waits', () => {
    const { target } = render(false);
    vi.advanceTimersByTime(1000);
    flushSync();
    expect(sign(target)).toBeNull();
    expect(target.firstElementChild!.getAttribute('aria-busy')).toBe('false');
  });

  it('shows no sign for a wait that ends within the grace period', () => {
    const { target, props } = render(true);
    vi.advanceTimersByTime(200);
    props.waiting = false;
    flushSync();
    vi.advanceTimersByTime(1000);
    flushSync();
    expect(sign(target)).toBeNull();
  });

  it('shows the sign and puts the content out of reach of the pointer after the grace period, until the wait ends', () => {
    const { target, props } = render(true);
    expect(target.firstElementChild!.getAttribute('aria-busy')).toBe('true');
    vi.advanceTimersByTime(300);
    flushSync();
    expect(sign(target)).not.toBeNull();
    expect(content(target).classList).toContain('pointer-events-none');
    props.waiting = false;
    flushSync();
    expect(content(target).classList).not.toContain('pointer-events-none');
  });

  it('keeps the focus inside the content while the wait is shown and after it', () => {
    const { target, props } = render(false);
    const link = target.querySelector('a')!;
    link.focus();
    props.waiting = true;
    flushSync();
    vi.advanceTimersByTime(300);
    flushSync();
    expect(sign(target)).not.toBeNull();
    // jsdom leaves the focus in an inert subtree, where a browser does not.
    expect(link.closest('[inert]')).toBeNull();
    expect(document.activeElement).toBe(link);
    props.waiting = false;
    flushSync();
    expect(document.activeElement).toBe(link);
  });
});
