/**
 * How the `Video` player sizes its box and places the video in it.
 *
 * The player is mounted for real against a fake component context whose `t` returns its key. Assertions are on the DOM and the media elements, never on component state.
 */

import { flushSync } from 'svelte';
import { describe, expect, it, vi } from 'vitest';
import { setVideoDimensions } from '#lib/testing/media.ts';
import { CONTENT, installVideoTestHooks, LOAD_DELAY, renderLoaded, settle, videoOf } from './video.testUtils';
import { FITTED_HEIGHT } from './videoSizing';
import type * as ReporterModule from '#lib/clientErrors/reporter.ts';
import type { Player } from './video.testUtils';

vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({ t: (key: string) => key, locale: 'en', darkMode: false })
}));

vi.mock('#lib/clientErrors/reporter.ts', async (importOriginal) => ({
  ...(await importOriginal<typeof ReporterModule>()),
  reportCaughtError: vi.fn()
}));

installVideoTestHooks();

/** The `CONTENT` without its configured ratio. */
const FITTED_CONTENT = { ...CONTENT, aspectRatio: undefined };

/** The value of a custom property in the root's inline style. */
function customProperty(root: HTMLElement, name: string): string {
  return root.style.getPropertyValue(name).trim();
}

/** Load content into a mounted player and let the load settle. */
async function loadInto(player: Player, content: Record<string, unknown>): Promise<void> {
  const loaded = player.load({ ...content });
  await vi.advanceTimersByTimeAsync(LOAD_DELAY);
  await expect(loaded).resolves.toBe(true);
  await settle();
}

describe('Video — sizing', () => {
  it('keeps a configured ratio, bounded by container units, and contains the video in it', async () => {
    const { root } = await renderLoaded(CONTENT);
    const main = videoOf(root);
    expect(Number(customProperty(root, '--video-aspectRatio'))).toBeCloseTo(16 / 9);
    const style = root.getAttribute('style') ?? '';
    expect(style).toContain('cqw');
    expect(style).not.toMatch(/\d+vw/);
    expect(main.classList.contains('object-contain')).toBe(true);
    expect(main.classList.contains('object-cover')).toBe(false);
  });

  it("does not resize a configured box to the video's own dimensions", async () => {
    const { root } = await renderLoaded(CONTENT);
    setVideoDimensions(videoOf(root), 288, 360);
    flushSync();
    expect(Number(customProperty(root, '--video-aspectRatio'))).toBeCloseTo(16 / 9);
  });

  it('fills its container without a configured ratio and covers it at the centre', async () => {
    const { root } = await renderLoaded(FITTED_CONTENT);
    const main = videoOf(root);
    expect(customProperty(root, '--video-fittedHeight')).toBe(FITTED_HEIGHT);
    expect(customProperty(root, '--video-aspectRatio')).toBe('');
    expect(main.classList.contains('object-cover')).toBe(true);
    expect(main.classList.contains('object-contain')).toBe(false);
    expect(main.style.objectPosition).toBe('center');
  });

  it('places a fitted video at its alignment and falls back to the centre for an unknown one', async () => {
    const { player, root } = await renderLoaded({ ...FITTED_CONTENT, alignment: 'top-left' });
    expect(videoOf(root).style.objectPosition).toBe('left top');
    await loadInto(player, { ...FITTED_CONTENT, alignment: 'nonsense' });
    expect(videoOf(root).style.objectPosition).toBe('center');
  });

  it("does not resize a fitted box to the video's own dimensions", async () => {
    const { root } = await renderLoaded(FITTED_CONTENT);
    const before = root.getAttribute('style');
    setVideoDimensions(videoOf(root), 288, 360);
    flushSync();
    expect(root.getAttribute('style')).toBe(before);
  });

  it('takes each loaded video’s own sizing, with no carry-over from the one before', async () => {
    const { player, root } = await renderLoaded(CONTENT);
    await loadInto(player, { ...CONTENT, aspectRatio: 4 / 3 });
    expect(Number(customProperty(root, '--video-aspectRatio'))).toBeCloseTo(4 / 3);
    const { aspectRatio: _omitted, ...withoutRatio } = CONTENT;
    await loadInto(player, withoutRatio);
    expect(customProperty(root, '--video-aspectRatio')).toBe('');
    expect(customProperty(root, '--video-fittedHeight')).toBe(FITTED_HEIGHT);
  });
});
