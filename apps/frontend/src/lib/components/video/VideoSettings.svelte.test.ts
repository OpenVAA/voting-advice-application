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
  function sliders(): Array<HTMLInputElement> {
    return [...dialog.querySelectorAll<HTMLInputElement>('input[type="range"]')];
  }
  function slider(name: string): HTMLInputElement {
    return dialog.querySelector<HTMLInputElement>(`input[type="range"][name="${name}"]`)!;
  }
  function sliderLabel(input: HTMLInputElement): string | undefined {
    return dialog.querySelector(`label[for="${input.id}"]`)?.textContent?.trim();
  }
  /** Move a slider to a step's index as a pointer or a key would. */
  function moveTo(input: HTMLInputElement, index: number): void {
    input.value = String(index);
    input.dispatchEvent(new Event('input', { bubbles: true }));
    flushSync();
  }
  return {
    target,
    dialog,
    onChange,
    onClose,
    radio,
    checked,
    legends,
    sample,
    labelOf,
    sliders,
    slider,
    sliderLabel,
    moveTo
  };
}

describe('VideoSettings', () => {
  it('opens titled, with the speed slider first, then the caption size slider and the two thumbnail groups, showing the current preferences', () => {
    const { dialog, legends, checked, sliders, sliderLabel } = renderOpen();
    expect(dialog.hasAttribute('open')).toBe(true);
    expect(dialog.querySelector('h2')?.textContent?.trim()).toBe('components.video.settings');
    expect(sliders().map(sliderLabel)).toStrictEqual([
      'components.video.playbackSpeed',
      'components.video.captionSize'
    ]);
    expect(sliders().map((input) => input.getAttribute('aria-valuetext'))).toStrictEqual([
      'components.video.normalSpeed',
      '125%'
    ]);
    expect(legends()).toStrictEqual(['components.video.captionColour', 'components.video.captionBackground']);
    expect(checked('video-caption-colour')).toBe('white');
    expect(checked('video-caption-background')).toBe('translucent');
    const [speed, size] = sliders();
    const firstGroup = dialog.querySelector('fieldset')!;
    expect(speed.compareDocumentPosition(size) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(size.compareDocumentPosition(firstGroup) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('steps the speed slider through every playback rate and the size slider through every caption size', () => {
    const { slider } = renderOpen();
    expect(slider('video-playback-speed').max).toBe('7');
    expect(slider('video-caption-size').max).toBe('3');
  });

  it('applies a colour at once, to the sample too', () => {
    const { radio, onChange, sample } = renderOpen();
    radio('video-caption-colour', 'yellow').click();
    flushSync();
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith({ ...PREFERENCES, captionColour: 'yellow' });
    expect(sample()!.style.color).toBe(rgb(CAPTION_PRESET_COLOURS.yellow.text));
  });

  it('applies a playback speed as a number as soon as the slider moves', () => {
    const { slider, moveTo, onChange } = renderOpen();
    moveTo(slider('video-playback-speed'), 5);
    expect(onChange).toHaveBeenCalledWith({ ...PREFERENCES, playbackRate: 1.5 });
    expect(slider('video-playback-speed').getAttribute('aria-valuetext')).toBe('1.5×');
  });

  it('applies a caption size as soon as the slider moves, to the sample too', () => {
    const { slider, moveTo, onChange, sample } = renderOpen();
    const sizeBefore = sample()!.style.fontSize;
    moveTo(slider('video-caption-size'), 3);
    expect(onChange).toHaveBeenCalledWith({ ...PREFERENCES, captionSize: '200' });
    expect(slider('video-caption-size').getAttribute('aria-valuetext')).toBe('200%');
    expect(sample()!.style.fontSize).not.toBe(sizeBefore);
  });

  it('shows only the speed slider, and no sample, for a video without speech', () => {
    const { legends, sample, sliders, sliderLabel } = renderOpen({ showCaptionOptions: false });
    expect(sliders().map(sliderLabel)).toStrictEqual(['components.video.playbackSpeed']);
    expect(legends()).toStrictEqual([]);
    expect(sample()).toBeNull();
  });

  it('names the normal speed in words and the others as locale numbers', () => {
    const { slider, moveTo } = renderOpen();
    const speed = slider('video-playback-speed');
    expect(speed.getAttribute('aria-valuetext')).toBe('components.video.normalSpeed');
    moveTo(speed, 0);
    expect(speed.getAttribute('aria-valuetext')).toBe('0.25×');
  });

  it("names each thumbnail's radio by its option, with the sample letters hidden from assistive technology", () => {
    const { radio, labelOf } = renderOpen();
    const yellow = radio('video-caption-colour', 'yellow');
    expect(labelOf(yellow)).toContain('components.video.captionColours.yellow');
    expect(yellow.closest('label')!.querySelector('[aria-hidden="true"]')?.textContent?.trim()).toBe('Aa');
  });

  it("draws each thumbnail's letters in its own option's style", () => {
    const { radio } = renderOpen();
    const letters = radio('video-caption-colour', 'yellow')
      .closest('label')!
      .querySelector<HTMLElement>('[aria-hidden="true"] span')!;
    expect(letters.style.color).toBe(rgb(CAPTION_PRESET_COLOURS.yellow.text));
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
