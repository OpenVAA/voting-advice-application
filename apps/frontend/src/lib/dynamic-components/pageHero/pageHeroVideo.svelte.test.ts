/**
 * `loadPageHeroVideo` loads a page's video hero into the layout's player, once per video.
 */

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { StoredVideoField } from '@openvaa/app-shared';
import type { ResolvedPageHero } from '#lib/contexts/app/appCustomization.type.ts';

const video = vi.hoisted(() => ({ load: vi.fn(async (..._args: Array<unknown>) => true), hasContent: false }));

vi.mock('#lib/contexts/layout/index.ts', () => ({ getLayoutContext: () => ({ video }) }));

const { default: Harness } = await import('./__tests__/PageHeroVideoHarness.svelte');

const VIDEO: StoredVideoField = { title: 'T', sources: ['/v.webm'], poster: '/p.jpg', captions: '/c.vtt' };
const OTHER: StoredVideoField = { title: 'U', sources: ['/u.webm'], poster: '/u.jpg', captions: '/u.vtt' };

let teardown: (() => void) | undefined;

afterEach(() => {
  teardown?.();
  teardown = undefined;
  video.load.mockClear();
  video.hasContent = false;
});

function render(
  initial: ResolvedPageHero | undefined,
  retainWithin?: string
): { set: (hero: ResolvedPageHero) => void } {
  const target = document.body.appendChild(document.createElement('div'));
  const props = $state<{ hero?: ResolvedPageHero; retainWithin?: string }>({ hero: initial, retainWithin });
  const component = mount(Harness, { target, props });
  flushSync();
  teardown = () => {
    void unmount(component);
    target.remove();
  };
  return {
    set(hero) {
      props.hero = hero;
      flushSync();
    }
  };
}

describe('loadPageHeroVideo', () => {
  it('loads a video hero once', () => {
    render({ type: 'video', video: VIDEO });
    expect(video.load).toHaveBeenCalledTimes(1);
    expect(video.load.mock.calls[0][0]).toEqual(VIDEO);
  });

  it('never loads for an image hero', () => {
    render({ type: 'image', image: { url: '/i.png' } });
    expect(video.load).not.toHaveBeenCalled();
  });

  it('loads once when the hero changes from an image to a video', () => {
    const harness = render({ type: 'image', image: { url: '/i.png' } });
    harness.set({ type: 'video', video: VIDEO });
    expect(video.load).toHaveBeenCalledTimes(1);
  });

  it('passes `retainWithin` on to the player', () => {
    render({ type: 'video', video: VIDEO }, '/(voters)/(located)/results');
    expect(video.load.mock.calls[0][1]).toEqual({ retainWithin: '/(voters)/(located)/results' });
  });

  it('does not reload an equal video while the player holds content', async () => {
    const harness = render({ type: 'video', video: VIDEO });
    await Promise.resolve();
    video.hasContent = true;
    harness.set({ type: 'video', video: { ...VIDEO } });
    expect(video.load).toHaveBeenCalledTimes(1);
  });

  it('reloads an equal video once the player has lost its content', async () => {
    const harness = render({ type: 'video', video: VIDEO });
    await Promise.resolve();
    video.hasContent = false;
    harness.set({ type: 'video', video: { ...VIDEO } });
    expect(video.load).toHaveBeenCalledTimes(2);
  });

  it('loads a different video', async () => {
    const harness = render({ type: 'video', video: VIDEO });
    await Promise.resolve();
    video.hasContent = true;
    harness.set({ type: 'video', video: OTHER });
    expect(video.load).toHaveBeenCalledTimes(2);
  });
});
