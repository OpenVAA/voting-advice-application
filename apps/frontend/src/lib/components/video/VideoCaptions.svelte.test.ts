/**
 * `VideoCaptions` mounted for real. Assertions are on the DOM, never on component state.
 */

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it } from 'vitest';
import { expectNoAxeViolations } from '#lib/testing/axe.ts';
import { parseCueText } from './captions/cueText';
import { CAPTION_PRESET_COLOURS } from './captionStyle';
import { DEFAULT_VIDEO_VIEWER_PREFERENCES } from './videoViewerPreferences';
import type { Component } from 'svelte';
import type { Cue } from './captions/cue.type';
import type { VideoViewerPreferences } from './videoViewerPreferences';

const { VideoCaptions } = await import('.');

let teardown: Array<() => void> = [];

afterEach(() => {
  for (const fn of teardown.reverse()) fn();
  teardown = [];
});

const CUES: ReadonlyArray<Cue> = [
  { start: 0, end: 2, nodes: parseCueText('one'), placement: 'bottom' },
  { start: 1, end: 3, nodes: parseCueText('two'), placement: 'top' }
];

/** The props a test does not set. */
const BASE = {
  cues: CUES,
  currentTime: 1.5,
  lang: 'fi',
  preferences: DEFAULT_VIDEO_VIEWER_PREFERENCES
};

type Rendered = {
  target: HTMLElement;
  root: () => HTMLElement;
  top: () => HTMLElement;
  bottom: () => HTMLElement;
  cueBlocks: () => Array<HTMLElement>;
  props: Record<string, unknown>;
};

/** Mount the overlay with reactive props, so a test can change them after mounting. */
function render(overrides: Record<string, unknown> = {}): Rendered {
  const target = document.createElement('div');
  document.body.appendChild(target);
  const props = $state<Record<string, unknown>>({ ...BASE, ...overrides });
  const mounted = mount(VideoCaptions as Component<never>, { target, props: props as never });
  flushSync();
  teardown.push(() => {
    unmount(mounted);
    target.remove();
  });
  function query(testId: string): HTMLElement {
    return target.querySelector<HTMLElement>(`[data-testid="${testId}"]`)!;
  }
  return {
    target,
    props,
    root: () => query('video-captions'),
    top: () => query('video-captions-top'),
    bottom: () => query('video-captions-bottom'),
    cueBlocks: () => [...target.querySelectorAll<HTMLElement>('[data-testid="video-caption-cue"]')]
  };
}

/** The colour a style declaration normalises a CSS colour value to. */
function normalisedColour(value: string): string {
  const probe = document.createElement('div');
  probe.style.color = value;
  return probe.style.color;
}

describe('VideoCaptions', () => {
  it('is hidden from assistive technology, is no live region and carries the caption language', () => {
    const root = render().root();
    expect(root.getAttribute('aria-hidden')).toBe('true');
    expect(root.getAttribute('lang')).toBe('fi');
    expect(root.hasAttribute('aria-live')).toBe(false);
    expect(root.hasAttribute('role')).toBe(false);
    expect(root.querySelector('[aria-live], [role]')).toBeNull();
  });

  it('shows the cues active at the current time in their placement stacks', () => {
    const r = render();
    expect(r.bottom().textContent?.trim()).toBe('one');
    expect(r.top().textContent?.trim()).toBe('two');
    r.props.currentTime = 2.5;
    flushSync();
    expect(r.cueBlocks().map((el) => el.textContent?.trim())).toEqual(['two']);
    expect(r.top().textContent?.trim()).toBe('two');
    r.props.currentTime = 4;
    flushSync();
    expect(r.cueBlocks()).toHaveLength(0);
  });

  it('styles each cue from the preferences', () => {
    const preferences: VideoViewerPreferences = {
      ...DEFAULT_VIDEO_VIEWER_PREFERENCES,
      captionSize: '200',
      captionColour: 'yellow',
      captionBackground: 'translucent'
    };
    const block = render({ preferences }).cueBlocks()[0];
    expect(block.style.fontSize).toBe('2em');
    expect(block.style.color).toBe(normalisedColour(CAPTION_PRESET_COLOURS.yellow.text));
    expect(block.style.backgroundColor).not.toBe('');
    expect(block.style.backgroundColor).not.toMatch(/\/\s*1\)$/);
  });

  it('uses a solid background when more contrast is preferred', () => {
    const preferences: VideoViewerPreferences = {
      ...DEFAULT_VIDEO_VIEWER_PREFERENCES,
      captionBackground: 'translucent'
    };
    const block = render({ preferences, prefersMoreContrast: true }).cueBlocks()[0];
    const background = block.style.backgroundColor;
    expect(background).not.toBe('');
    const alpha = background.match(/\/\s*([\d.]+)\)$/)?.[1] ?? background.match(/rgba\([^)]*,\s*([\d.]+)\)$/)?.[1];
    expect(alpha === undefined || Number(alpha) === 1).toBe(true);
  });

  it('is placed over the given picture rectangle', () => {
    const root = render({ rect: { left: 10, top: 0, width: 80, height: 100 } }).root();
    expect(root.style.left).toBe('10%');
    expect(root.style.width).toBe('80%');
    expect(root.style.top).toBe('0%');
    expect(root.style.height).toBe('100%');
  });

  it('covers the full box without a rectangle', () => {
    const root = render().root();
    expect(root.style.left).toBe('0%');
    expect(root.style.width).toBe('100%');
  });

  it('lifts the bottom stack while the controls show', () => {
    const r = render({ liftForControls: false });
    const lowered = r.root().style.getPropertyValue('--video-captions-lift');
    r.props.liftForControls = true;
    flushSync();
    const lifted = r.root().style.getPropertyValue('--video-captions-lift');
    expect(lowered).not.toBe('');
    expect(lifted).not.toBe('');
    expect(lifted).not.toBe(lowered);
  });

  it('ignores pointer events and centres its text', () => {
    const root = render().root();
    expect(root.classList.contains('pointer-events-none')).toBe(true);
    expect(root.classList.contains('text-center')).toBe(true);
  });

  it('has no axe violations with a visible cue', async () => {
    const r = render();
    expect(r.cueBlocks().length).toBeGreaterThan(0);
    await expectNoAxeViolations(r.target);
  });
});
