/**
 * `VideoControls` mounted for real against a fake component context whose `t` returns its key, followed by its parameters as JSON when it is given any.
 *
 * Assertions are on the DOM, never on component state.
 */

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Component } from 'svelte';

vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({
    t: (key: string, params?: Record<string, unknown>) => (params ? `${key} ${JSON.stringify(params)}` : key),
    locale: 'en',
    darkMode: false
  })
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
    captionsHidden: false,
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

describe('VideoControls — the gradient behind the buttons', () => {
  it.each([
    ['no control is hidden', undefined],
    ['the browser offers no fullscreen', ['fullscreen']],
    ['the video has no captions either', ['transcript', 'captions', 'fullscreen']]
  ])('is drawn when %s', (_, hideControls) => {
    const row = settingsButtonOf(render({ hideControls }))!.parentElement!;
    expect(row.className).toMatch(/before:bg-gradient-to-t/);
  });
});

/** The accessible names of the buttons drawn as pressed. */
function highlighted(target: HTMLElement): Array<string | null> {
  return [...target.querySelectorAll('button[aria-label]')]
    .filter((button) => button.classList.contains('!bg-white'))
    .map((button) => button.getAttribute('aria-label'));
}

describe('VideoControls — the highlighted button', () => {
  it.each([
    ['jumpBack', ['components.video.jumpBack']],
    ['togglePlay', ['components.video.pause']],
    ['jumpForward', ['components.video.jumpForward']],
    [undefined, []]
  ])('highlights only the button of the pressed action %s', (pressed, expected) => {
    expect(highlighted(render({ pressed }))).toEqual(expected);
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

/** The seek slider, if rendered. */
function seekSliderOf(target: HTMLElement): HTMLInputElement | null {
  return target.querySelector<HTMLInputElement>('[data-testid="video-seek"]');
}

/** Press `key` on the slider and return whether the press was cancelled. */
function pressKey(slider: HTMLInputElement, key: string): boolean {
  const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
  slider.dispatchEvent(event);
  return event.defaultPrevented;
}

describe('VideoControls — the seek slider', () => {
  it('is a range input named components.video.progressLabel, and no progress bar remains', () => {
    const target = render({ currentTime: 4, duration: 10 });
    const slider = seekSliderOf(target);
    expect(slider).not.toBeNull();
    expect(slider!.type).toBe('range');
    expect(slider!.getAttribute('aria-label')).toBe('components.video.progressLabel');
    expect(slider!.min).toBe('0');
    expect(slider!.max).toBe('10');
    expect(slider!.valueAsNumber).toBe(4);
    expect(target.querySelector('[role="progressbar"]')).toBeNull();
  });

  it.each([NaN, Infinity, 0])('is disabled while the duration is %s', (duration) => {
    const slider = seekSliderOf(render({ duration }))!;
    expect(slider.disabled).toBe(true);
    expect(Number.isFinite(Number(slider.max))).toBe(true);
  });

  it('is enabled once the duration is known', () => {
    expect(seekSliderOf(render({ duration: 10 }))!.disabled).toBe(false);
  });

  it.each([
    ['ArrowRight', 6, 11],
    ['ArrowLeft', 6, 1],
    ['PageUp', 6, 7],
    ['PageDown', 6, 5],
    ['Home', 6, 0],
    ['End', 6, 10],
    ['ArrowRight', 8, 10],
    ['ArrowLeft', 3, 0]
  ])('%s at %ss seeks to the time the key gives, within the video', (key, currentTime, expected) => {
    const onSeek = vi.fn();
    const slider = seekSliderOf(render({ currentTime, duration: 10, onSeek }))!;
    expect(pressKey(slider, key)).toBe(true);
    expect(onSeek).toHaveBeenCalledTimes(1);
    expect(onSeek).toHaveBeenCalledWith(Math.min(10, expected));
  });

  it('leaves other keys to the browser', () => {
    const onSeek = vi.fn();
    const slider = seekSliderOf(render({ currentTime: 6, duration: 10, onSeek }))!;
    expect(pressKey(slider, 'Tab')).toBe(false);
    expect(onSeek).not.toHaveBeenCalled();
  });

  it('seeks to the value a drag or a tap sets', () => {
    const onSeek = vi.fn();
    const slider = seekSliderOf(render({ currentTime: 0, duration: 10, onSeek }))!;
    slider.value = '3.5';
    slider.dispatchEvent(new Event('input', { bubbles: true }));
    expect(onSeek).toHaveBeenCalledWith(3.5);
  });

  it('speaks its value as the current time of the total, in m:ss', () => {
    const slider = seekSliderOf(render({ currentTime: 65.7, duration: 125.2 }))!;
    expect(slider.getAttribute('aria-valuetext')).toBe(
      `components.video.progressValue ${JSON.stringify({ current: '1:05', total: '2:05' })}`
    );
  });

  it('comes after every button, at the end of the Tab order', () => {
    const target = render({ duration: 10 });
    const focusable = [...target.querySelectorAll<HTMLElement>('button, input')].filter((el) => el.tabIndex >= 0);
    expect(focusable.at(-1)).toBe(seekSliderOf(target));
  });
});
