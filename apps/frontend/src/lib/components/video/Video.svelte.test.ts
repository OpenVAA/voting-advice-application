/**
 * `Video`'s captions button, mounted for real against a fake component context whose `t` returns its key.
 *
 * Like the mute and play buttons, the captions button is named by the action it performs, not by the current state.
 */

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { videoPreferences } from './component-stores.svelte';
import type { Component } from 'svelte';

vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({ t: (key: string) => key, locale: 'en', darkMode: false })
}));

// jsdom implements no media playback; the component chains on the promise `play()` returns.
vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
vi.spyOn(HTMLMediaElement.prototype, 'pause').mockReturnValue(undefined);
vi.spyOn(HTMLMediaElement.prototype, 'load').mockReturnValue(undefined);

const { Video } = await import('.');

const content = {
  title: 'Video title',
  sources: ['https://example.org/video.mp4'],
  captions: 'https://example.org/video.vtt',
  autoPlay: false
};

let teardown: Array<() => void> = [];

afterEach(() => {
  for (const fn of teardown.reverse()) fn();
  teardown = [];
});

/** Mount a video with `textTracksHidden` as the session's captions preference and return its host element. */
function render(props: Record<string, unknown>, textTracksHidden: boolean): HTMLElement {
  const initial = videoPreferences.current;
  videoPreferences.set({ ...initial, textTracksHidden });
  const target = document.createElement('div');
  document.body.appendChild(target);
  const mounted = mount(Video as Component<never>, { target, props: { ...content, ...props } as never });
  flushSync();
  teardown.push(() => {
    unmount(mounted);
    target.remove();
    videoPreferences.set(initial);
  });
  return target;
}

/** The captions toggle, found by its subtitles icon's message keys. */
function captionsButton(root: HTMLElement): HTMLButtonElement {
  const button = [...root.querySelectorAll('button')].find((b) =>
    /components\.video\.(show|hide)Captions/.test(b.getAttribute('aria-label') ?? '')
  );
  expect(button, 'the video renders a captions button').toBeDefined();
  return button!;
}

describe('Video — captions button name', () => {
  it('offers to show the captions while they are hidden', () => {
    const button = captionsButton(render({ showCaptions: false }, true));
    expect(button.getAttribute('aria-label')).toBe('components.video.showCaptions');
    expect(button.getAttribute('title')).toBe('components.video.showCaptions');
  });

  it('offers to hide the captions while they are shown', () => {
    const button = captionsButton(render({ showCaptions: true }, false));
    expect(button.getAttribute('aria-label')).toBe('components.video.hideCaptions');
    expect(button.getAttribute('title')).toBe('components.video.hideCaptions');
  });
});
