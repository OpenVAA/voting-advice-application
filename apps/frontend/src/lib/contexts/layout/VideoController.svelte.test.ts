import { flushSync } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { VideoController } from './VideoController.svelte';
import type { StoredVideoContent } from '@openvaa/app-shared';
import type { Video } from '#lib/components/video/index.ts';

const locales = vi.hoisted(() => ({ current: 'fi', default: 'en', offered: ['en', 'fi', 'sv'] }));
const reportCaughtError = vi.hoisted(() => vi.fn());
const page = vi.hoisted(() => ({ params: {} as Record<string, string | undefined> }));

vi.mock('#lib/paraglide/runtime.js', () => ({ getLocale: () => locales.current }));
vi.mock('#lib/i18n/index.ts', () => ({
  getDefaultLocale: () => locales.default,
  getProjectLocales: () => locales.offered
}));
vi.mock('#lib/clientErrors/reporter.ts', () => ({ reportCaughtError }));
vi.mock('$app/state', () => ({ page }));

// A minimal `Video` stub: `load` resolves to a configurable boolean and `togglePlay` is a no-op. Only the members `VideoController` touches are implemented; the rest of the `Video` surface is unused here.
function makePlayer(loadResult: boolean, marker = 'player'): Video {
  return {
    marker,
    load: vi.fn(async () => loadResult),
    togglePlay: vi.fn()
  } as unknown as Video;
}

// A valid stored video with a legacy caption string, read as the default locale's file.
const PROPS: StoredVideoContent = {
  title: 'Video',
  sources: ['/v.webm'],
  poster: '/p.jpg',
  captions: '/c.vtt'
};

/** The first argument `player.load` was called with. */
function loadedProps(player: Video): Record<string, unknown> {
  return (player.load as unknown as ReturnType<typeof vi.fn>).mock.calls[0][0];
}

describe('VideoController', () => {
  let cleanup: (() => void) | undefined;

  afterEach(() => {
    cleanup?.();
    cleanup = undefined;
    locales.current = 'fi';
    locales.default = 'en';
    page.params = {};
    reportCaughtError.mockClear();
    vi.restoreAllMocks();
  });

  /** Construct the controller inside an `$effect.root` so its `$state` fields settle (A11). */
  function setup(): VideoController {
    let controller!: VideoController;
    cleanup = $effect.root(() => {
      controller = new VideoController();
    });
    flushSync();
    return controller;
  }

  it('a fresh VideoController has the documented defaults', () => {
    const video = setup();
    expect(video.show).toBe(false);
    expect(video.hasContent).toBe(false);
    expect(video.mode).toBe('video');
    expect(video.player).toBeUndefined();
  });

  it('setting show/hasContent/mode/player round-trips through the $state fields', () => {
    const video = setup();
    const player = makePlayer(true, 'round-trip');
    video.show = true;
    video.hasContent = true;
    video.mode = 'text';
    video.player = player;
    flushSync();
    expect(video.show).toBe(true);
    expect(video.hasContent).toBe(true);
    expect(video.mode).toBe('text');
    // `.player` reads through the `$state` proxy (a distinct ref from the original object — see popupStore.svelte.test.ts), so compare by marker, not identity.
    expect((video.player as unknown as { marker: string }).marker).toBe('round-trip');
  });

  it('load() returns false and is a no-op when there is no player ref', async () => {
    const video = setup();
    const result = await video.load(PROPS);
    flushSync();
    expect(result).toBe(false);
    expect(video.hasContent).toBe(false);
    expect(video.show).toBe(false);
  });

  it('load() with a player resolving truthy sets hasContent + show (autoshow default) and returns true', async () => {
    const video = setup();
    video.player = makePlayer(true);
    flushSync();
    const result = await video.load(PROPS);
    flushSync();
    expect(result).toBe(true);
    expect(video.hasContent).toBe(true);
    expect(video.show).toBe(true);
  });

  it('load() with { autoshow: false } sets hasContent but leaves show unchanged', async () => {
    const video = setup();
    video.player = makePlayer(true);
    flushSync();
    const result = await video.load(PROPS, { autoshow: false });
    flushSync();
    expect(result).toBe(true);
    expect(video.hasContent).toBe(true);
    expect(video.show).toBe(false);
  });

  it('load() with a player resolving falsy returns false and does not set hasContent/show', async () => {
    const video = setup();
    video.player = makePlayer(false);
    flushSync();
    const result = await video.load(PROPS);
    flushSync();
    expect(result).toBe(false);
    expect(video.hasContent).toBe(false);
    expect(video.show).toBe(false);
  });

  it('load is an arrow-function field that survives detach (captures this)', async () => {
    const video = setup();
    video.player = makePlayer(true);
    flushSync();
    const { load } = video;
    const result = await load(PROPS);
    flushSync();
    expect(result).toBe(true);
    expect(video.hasContent).toBe(true);
  });

  it('load() reads a legacy caption string as the default locale file', async () => {
    const video = setup();
    const player = makePlayer(true);
    video.player = player;
    flushSync();
    const result = await video.load(PROPS);
    expect(result).toBe(true);
    const props = loadedProps(player);
    expect(props.captions).toEqual({ src: '/c.vtt', lang: 'en' });
    expect(props.title).toBe('Video');
  });

  it('load() picks the current locale caption file from a caption map', async () => {
    const video = setup();
    const player = makePlayer(true);
    video.player = player;
    flushSync();
    await video.load({ ...PROPS, captions: { fi: '/fi.vtt', en: '/en.vtt' } });
    expect(loadedProps(player).captions).toEqual({ src: '/fi.vtt', lang: 'fi' });
  });

  it('load() picks the current locale video from a per-locale video map', async () => {
    locales.current = 'en';
    const video = setup();
    const player = makePlayer(true);
    video.player = player;
    flushSync();
    await video.load({
      fi: { ...PROPS, sources: ['/fi.webm'] },
      en: { ...PROPS, sources: ['/en.webm'] }
    });
    expect(loadedProps(player).sources).toEqual(['/en.webm']);
  });

  it('load() picks no video stored only in locales the project does not offer', async () => {
    const video = setup();
    const player = makePlayer(true);
    video.player = player;
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    await expect(video.load({ et: PROPS })).resolves.toBe(false);
    expect(player.load).not.toHaveBeenCalled();
  });

  it('load() refuses invalid content: returns false, skips the player and reports the error', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const video = setup();
    const player = makePlayer(true);
    video.player = player;
    flushSync();
    const result = await video.load({ title: 'x' } as unknown as StoredVideoContent);
    flushSync();
    expect(result).toBe(false);
    expect(player.load).not.toHaveBeenCalled();
    expect(video.hasContent).toBe(false);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(reportCaughtError).toHaveBeenCalledTimes(1);
    expect((reportCaughtError.mock.calls[0][0] as Error).message).toMatch(/^Invalid video content/);
  });

  it('load() forwards optional player props given in the options', async () => {
    const video = setup();
    const player = makePlayer(true);
    video.player = player;
    flushSync();
    await video.load(PROPS, { showCaptions: false });
    expect(loadedProps(player).showCaptions).toBe(false);
  });

  it('load() with `retainWithin` records the scope; a later load without it clears the scope', async () => {
    const video = setup();
    video.player = makePlayer(true);
    flushSync();
    await video.load(PROPS, { retainWithin: '/(voters)/(located)/results' });
    expect(video.retainWithin).toBe('/(voters)/(located)/results');
    await video.load(PROPS);
    expect(video.retainWithin).toBeUndefined();
  });

  it('load() does not pass `retainWithin` on to the player', async () => {
    const video = setup();
    const player = makePlayer(true);
    video.player = player;
    flushSync();
    await video.load(PROPS, { retainWithin: 'x' });
    expect('retainWithin' in loadedProps(player)).toBe(false);
  });

  it('load() with `retainWithin` pauses the player when the page already shows the entity drawer', async () => {
    page.params = { electionTab: 'e1', entity: 'candidate', id: 'c1' };
    const video = setup();
    const player = makePlayer(true);
    video.player = player;
    flushSync();
    await video.load(PROPS, { retainWithin: 'x' });
    expect(player.togglePlay).toHaveBeenCalledExactlyOnceWith('pause');
    expect(video.show).toBe(true);
  });

  it('load() with `retainWithin` leaves the player as it is when the page shows no drawer', async () => {
    page.params = { electionTab: 'e1' };
    const video = setup();
    const player = makePlayer(true);
    video.player = player;
    flushSync();
    await video.load(PROPS, { retainWithin: 'x' });
    expect(player.togglePlay).not.toHaveBeenCalled();
  });

  it('a refused value leaves the scope unchanged', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const video = setup();
    video.player = makePlayer(true);
    flushSync();
    await video.load(PROPS, { retainWithin: 'x' });
    await video.load({ title: 'Bad' } as unknown as StoredVideoContent, { retainWithin: 'y' });
    expect(video.retainWithin).toBe('x');
  });
});
