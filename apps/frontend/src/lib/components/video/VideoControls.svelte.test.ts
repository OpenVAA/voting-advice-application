/**
 * `VideoControls` mounted for real against a fake component context whose `t` returns its key.
 *
 * Assertions are on the DOM, never on component state.
 */

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Component } from 'svelte';

vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({ t: (key: string) => key, locale: 'en', darkMode: false })
}));

const { VideoControls } = await import('.');

let teardown: Array<() => void> = [];

afterEach(() => {
  for (const fn of teardown.reverse()) fn();
  teardown = [];
});

/** The props every control row needs, with no-op handlers. */
function baseProps(): Record<string, unknown> {
  return {
    currentTime: 0,
    duration: 10,
    atEnd: false,
    muted: false,
    textTracksHidden: false,
    playButtonAction: 'pause',
    onTranscript: () => undefined,
    onCaptions: () => undefined,
    onSettings: () => undefined,
    onJump: () => undefined,
    onTogglePlay: () => undefined,
    onSound: () => undefined,
    onScreenJump: () => undefined,
    onTryUnmute: () => undefined,
    fullscreen: false,
    onFullscreen: () => undefined
  };
}

/** Mount the controls with `props` over the base props and return the target. */
function render(props: Record<string, unknown> = {}): HTMLElement {
  const target = document.createElement('div');
  document.body.appendChild(target);
  const mounted = mount(VideoControls as Component<never>, { target, props: { ...baseProps(), ...props } as never });
  flushSync();
  teardown.push(() => {
    unmount(mounted);
    target.remove();
  });
  return target;
}

/** The settings button, if rendered. */
function settingsButtonOf(target: HTMLElement): HTMLButtonElement | null {
  return target.querySelector<HTMLButtonElement>('[data-testid="video-settings-button"]');
}

describe('VideoControls — the settings button', () => {
  it('renders a button named components.video.settings', () => {
    const button = settingsButtonOf(render());
    expect(button).not.toBeNull();
    expect(button!.tagName).toBe('BUTTON');
    expect(button!.getAttribute('aria-label')).toBe('components.video.settings');
  });

  it('calls onSettings when pressed', () => {
    const onSettings = vi.fn();
    settingsButtonOf(render({ onSettings }))!.click();
    expect(onSettings).toHaveBeenCalledTimes(1);
  });

  it("is hidden when hideControls includes 'settings'", () => {
    expect(settingsButtonOf(render({ hideControls: ['settings'] }))).toBeNull();
  });

  it('comes right after the caption button', () => {
    const target = render();
    const labels = [...target.querySelectorAll('button[aria-label]')].map((b) => b.getAttribute('aria-label'));
    expect(labels.indexOf('components.video.settings')).toBe(labels.indexOf('components.video.hideCaptions') + 1);
  });
});

/** The fullscreen button, if rendered. */
function fullscreenButtonOf(target: HTMLElement): HTMLButtonElement | null {
  return target.querySelector<HTMLButtonElement>('[data-testid="video-fullscreen-button"]');
}

describe('VideoControls — the fullscreen button', () => {
  it('is named by the action it performs: enter, or exit while fullscreen', () => {
    expect(fullscreenButtonOf(render({ fullscreen: false }))!.getAttribute('aria-label')).toBe(
      'components.video.fullscreen'
    );
    expect(fullscreenButtonOf(render({ fullscreen: true }))!.getAttribute('aria-label')).toBe(
      'components.video.exitFullscreen'
    );
  });

  it('calls onFullscreen when pressed', () => {
    const onFullscreen = vi.fn();
    fullscreenButtonOf(render({ fullscreen: false, onFullscreen }))!.click();
    expect(onFullscreen).toHaveBeenCalledTimes(1);
  });

  it("is hidden when hideControls includes 'fullscreen'", () => {
    expect(fullscreenButtonOf(render({ hideControls: ['fullscreen'] }))).toBeNull();
  });
});
