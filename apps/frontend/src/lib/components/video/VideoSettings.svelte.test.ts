/**
 * `VideoSettings` mounted for real, with its `<dialog>`'s `showModal` and `close` polyfilled. Assertions are on the DOM, never on component state.
 */

import { flushSync, mount, unmount } from 'svelte';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { expectNoAxeViolations } from '#lib/testing/axe.ts';
import { CAPTION_PRESET_COLOURS } from './captionStyle';
import { DEFAULT_VIDEO_VIEWER_PREFERENCES } from './videoViewerPreferences';
import { polyfillDialogs, pressEscape } from '../modal/dialogPlatform.testUtils';
import type { Component } from 'svelte';
import type { VideoViewerPreferences } from './videoViewerPreferences';

vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({ t: (key: string) => key, locale: 'en', darkMode: false })
}));

const { VideoSettings } = await import('.');

let restoreDialogs: () => void;

beforeAll(() => {
  restoreDialogs = polyfillDialogs();
});

afterAll(() => restoreDialogs());

let teardown: Array<() => void> = [];

afterEach(() => {
  for (const fn of teardown.reverse()) fn();
  teardown = [];
});

const PREFERENCES: VideoViewerPreferences = { ...DEFAULT_VIDEO_VIEWER_PREFERENCES, captionSize: '125' };

/** Mount the dialog, open it, and return what a case drives it through. */
function renderOpen(props: Record<string, unknown> = {}) {
  const onChange = vi.fn();
  const onClose = vi.fn();
  const target = document.createElement('div');
  document.body.appendChild(target);
  const component = mount(VideoSettings as Component<never>, {
    target,
    props: { preferences: PREFERENCES, showCaptionOptions: true, onChange, onClose, ...props } as never
  }) as { openModal: () => void; closeModal: () => void };
  flushSync();
  component.openModal();
  flushSync();
  teardown.push(() => {
    unmount(component);
    target.remove();
  });
  const dialog = target.querySelector<HTMLDialogElement>('[data-testid="video-settings"]')!;
  function radio(name: string, value: string): HTMLInputElement {
    return dialog.querySelector<HTMLInputElement>(`input[name="${name}"][value="${value}"]`)!;
  }
  function checked(name: string): string | undefined {
    return dialog.querySelector<HTMLInputElement>(`input[name="${name}"]:checked`)?.value;
  }
  function legends(): Array<string | undefined> {
    return [...dialog.querySelectorAll('legend')].map((legend) => legend.textContent?.trim());
  }
  function sample(): HTMLElement | null {
    return dialog.querySelector<HTMLElement>('[data-testid="video-settings-sample"]');
  }
  function labelOf(input: HTMLInputElement): string | undefined {
    return input.closest('label')?.textContent?.trim();
  }
  return { target, dialog, onChange, onClose, radio, checked, legends, sample, labelOf };
}

describe('VideoSettings', () => {
  it('opens titled, with the four groups and the current preferences chosen', () => {
    const { dialog, legends, checked } = renderOpen();
    expect(dialog.hasAttribute('open')).toBe(true);
    expect(dialog.querySelector('h2')?.textContent?.trim()).toBe('components.video.settings');
    expect(legends()).toStrictEqual([
      'components.video.captionSize',
      'components.video.captionColour',
      'components.video.captionBackground',
      'components.video.playbackSpeed'
    ]);
    expect(checked('video-caption-size')).toBe('125');
    expect(checked('video-caption-colour')).toBe('white');
    expect(checked('video-caption-background')).toBe('translucent');
    expect(checked('video-playback-speed')).toBe('1');
  });

  it('applies a colour at once, to the sample too', () => {
    const { radio, onChange, sample } = renderOpen();
    radio('video-caption-colour', 'yellow').click();
    flushSync();
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith({ ...PREFERENCES, captionColour: 'yellow' });
    expect(sample()!.style.color).toBe(rgb(CAPTION_PRESET_COLOURS.yellow.text));
  });

  it('applies a playback speed as a number', () => {
    const { radio, onChange } = renderOpen();
    radio('video-playback-speed', '1.5').click();
    flushSync();
    expect(onChange).toHaveBeenCalledWith({ ...PREFERENCES, playbackRate: 1.5 });
  });

  it('shows only the speed group, and no sample, for a video without speech', () => {
    const { legends, sample } = renderOpen({ showCaptionOptions: false });
    expect(legends()).toStrictEqual(['components.video.playbackSpeed']);
    expect(sample()).toBeNull();
  });

  it('names the normal speed in words and the others as locale numbers', () => {
    const { radio, labelOf } = renderOpen();
    expect(labelOf(radio('video-playback-speed', '1'))).toBe('components.video.normalSpeed');
    expect(labelOf(radio('video-playback-speed', '0.25'))).toBe('0.25×');
    expect(labelOf(radio('video-caption-size', '150'))).toBe('150%');
  });

  it('hides the sample from assistive technology', () => {
    const { sample } = renderOpen();
    expect(sample()!.getAttribute('aria-hidden')).toBe('true');
  });

  it('closes on Escape and reports the close', () => {
    const { dialog, onClose } = renderOpen();
    pressEscape();
    expect(dialog.hasAttribute('open')).toBe(false);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('has no axe violations while open', async () => {
    const { target } = renderOpen();
    await expectNoAxeViolations(target);
  });
});

/** A hex colour as jsdom serialises an inline colour. */
function rgb(hex: string): string {
  const [r, g, b] = [1, 3, 5].map((start) => parseInt(hex.slice(start, start + 2), 16));
  return `rgb(${r}, ${g}, ${b})`;
}
