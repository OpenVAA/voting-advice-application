/**
 * `VideoLoopToggle` mounted for real against a fake component context whose `t` returns its key.
 *
 * Assertions are on the DOM, never on component state.
 */

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { expectNoAxeViolations } from '#lib/testing/axe.ts';
import type { Component } from 'svelte';

vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({ t: (key: string) => key, locale: 'en', darkMode: false })
}));

const { VideoLoopToggle } = await import('.');

let teardown: Array<() => void> = [];

afterEach(() => {
  for (const fn of teardown.reverse()) fn();
  teardown = [];
});

/** Mount a toggle and return its target and its button. */
function render(props: Record<string, unknown>): { target: HTMLElement; button: HTMLButtonElement } {
  const target = document.createElement('div');
  document.body.appendChild(target);
  const mounted = mount(VideoLoopToggle as Component<never>, { target, props: props as never });
  flushSync();
  teardown.push(() => {
    unmount(mounted);
    target.remove();
  });
  return { target, button: target.querySelector<HTMLButtonElement>('[data-testid="video-loop-toggle"]')! };
}

describe('VideoLoopToggle', () => {
  it('is a button reachable by keyboard and exposed to assistive technology', () => {
    const { button } = render({ paused: false, onToggle: () => undefined });
    expect(button).not.toBeNull();
    expect(button.tagName).toBe('BUTTON');
    expect(button.hasAttribute('aria-hidden')).toBe(false);
    expect(Number(button.getAttribute('tabindex') ?? 0)).toBeGreaterThanOrEqual(0);
  });

  it('is named by the action it performs: pause while the loop plays, resume while it is paused', () => {
    expect(render({ paused: false, onToggle: () => undefined }).button.getAttribute('aria-label')).toBe(
      'components.video.pauseLoop'
    );
    expect(render({ paused: true, onToggle: () => undefined }).button.getAttribute('aria-label')).toBe(
      'components.video.resumeLoop'
    );
  });

  it('calls onToggle when pressed', () => {
    const onToggle = vi.fn();
    const { button } = render({ paused: false, onToggle });
    button.click();
    expect(onToggle).toHaveBeenCalledTimes(1);
  });

  it('has no axe violations', async () => {
    const { target } = render({ paused: true, onToggle: () => undefined });
    await expectNoAxeViolations(target);
  });
});
