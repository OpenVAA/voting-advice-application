import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it } from 'vitest';
import VideoPlayButton from './VideoPlayButton.svelte';

let teardown: Array<() => void> = [];

afterEach(() => {
  for (const fn of teardown.reverse()) fn();
  teardown = [];
});

describe('VideoPlayButton', () => {
  it('merges a caller’s class into the play button’s own', () => {
    const target = document.createElement('div');
    document.body.appendChild(target);
    const button = mount(VideoPlayButton as never, {
      target,
      props: { text: 'Play', onclick: () => undefined, class: 'extra' } as never
    });
    flushSync();
    teardown.push(() => {
      unmount(button);
      target.remove();
    });
    const element = target.querySelector('button')!;
    expect(element.classList.contains('extra')).toBe(true);
    expect(element.classList.length).toBeGreaterThan(1);
    expect(element.getAttribute('aria-label')).toBe('Play');
  });
});
