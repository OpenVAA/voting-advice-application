/**
 * The captions of the `Video` player: how they load and are drawn, the viewer preferences and fullscreen, which hands them to the native track.
 *
 * The player is mounted for real against a fake component context whose `t` returns its key. Assertions are on the DOM and the media elements, never on component state.
 */

import { log } from '@openvaa/app-shared';
import { flushSync } from 'svelte';
import { describe, expect, it, vi } from 'vitest';
import { reportCaughtError } from '#lib/clientErrors/reporter.ts';
import { stubMatchMedia } from '#lib/testing/matchMedia.ts';
import { writeVideoViewerPreferences } from './component-stores.svelte';
import {
  buttonNamed,
  captionsOf,
  CONTENT,
  createdUrls,
  cueTextsOf,
  installVideoTestHooks,
  LOAD_DELAY,
  LOOP_CONTENT,
  loopOf,
  render,
  renderLoaded,
  renderWithCaptions,
  revokedUrls,
  setDuration,
  settleFetch,
  spyPlay,
  stubCurrentTime,
  stubFetch,
  teardown,
  transcriptOf,
  videoOf
} from './video.testUtils';
import { polyfillDialogs } from '../modal/dialogPlatform.testUtils';
import type * as ReporterModule from '#lib/clientErrors/reporter.ts';

vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({ t: (key: string) => key, locale: 'en', darkMode: false })
}));

vi.mock('#lib/clientErrors/reporter.ts', async (importOriginal) => ({
  ...(await importOriginal<typeof ReporterModule>()),
  reportCaughtError: vi.fn()
}));

installVideoTestHooks();

describe('Video — app-rendered captions', () => {
  const CUES_VTT = [
    'WEBVTT',
    '',
    '00:00.000 --> 00:01.000',
    'First cue',
    '',
    '00:01.000 --> 00:02.000',
    'Second cue',
    '',
    '00:02.000 --> 00:03.000',
    'Third cue',
    ''
  ].join('\n');

  const HOSTILE_VTT = 'WEBVTT\n\n00:00.000 --> 00:05.000\n<img src=x onerror=alert(1)><script>x</script>Hostile cue\n';

  it('draws the cue active at the current time once the caption file has loaded', async () => {
    stubFetch(() => Promise.resolve(new Response(CUES_VTT)));
    const { root } = await renderWithCaptions();
    expect(captionsOf(root)!.getAttribute('aria-hidden')).toBe('true');
    expect(cueTextsOf(root)).toEqual(['First cue']);
  });

  it('hides and shows the overlay with toggleCaptions, touching no text track', async () => {
    const textTracks = vi.fn(() => []);
    const { root } = await renderWithCaptions();
    Object.defineProperty(videoOf(root), 'textTracks', { configurable: true, get: textTracks });
    const toggle = buttonNamed(root, 'components.video.hideCaptions')!;
    toggle.click();
    flushSync();
    expect(captionsOf(root)).toBeNull();
    expect(toggle.getAttribute('aria-label')).toBe('components.video.showCaptions');
    toggle.click();
    flushSync();
    expect(cueTextsOf(root)).toEqual(['Default caption']);
    expect(textTracks).not.toHaveBeenCalled();
  });

  it('jumps between the starts of the parsed cues', async () => {
    stubFetch(() => Promise.resolve(new Response(CUES_VTT)));
    const { player, root } = await renderWithCaptions();
    setDuration(videoOf(root), 10);
    const time = stubCurrentTime(videoOf(root), 1.5);
    player.jump(1);
    expect(time.value).toBeCloseTo(2);
    time.value = 1.5;
    player.jump(-1);
    expect(time.value).toBeCloseTo(0);
  });

  it('skips by skipAmount when the caption file has no cues', async () => {
    stubFetch(() => Promise.resolve(new Response('WEBVTT\n')));
    const { player, root } = await renderWithCaptions({ ...CONTENT, skipAmount: 2 });
    setDuration(videoOf(root), 10);
    const time = stubCurrentTime(videoOf(root), 1.5);
    player.jump(1);
    expect(time.value).toBeCloseTo(3.5);
    player.jump(-1);
    expect(time.value).toBeCloseTo(1.5);
  });

  it('builds the transcript from the cues as text when no transcript is given', async () => {
    stubFetch(() => Promise.resolve(new Response(HOSTILE_VTT)));
    const { player, root } = await renderWithCaptions();
    player.toggleTranscript(true);
    flushSync();
    const paragraphs = [...transcriptOf(root).querySelectorAll('p')].map((p) => p.textContent);
    expect(paragraphs).toEqual(['<img src=x onerror=alert(1)><script>x</script>Hostile cue']);
    expect(transcriptOf(root).querySelector('img')).toBeNull();
    expect(transcriptOf(root).querySelector('script')).toBeNull();
    expect(captionsOf(root)).toBeNull();
  });

  it('builds the transcript of a video without one from its own cues, not from the previous video’s transcript', async () => {
    const { player, root } = await renderWithCaptions({ ...CONTENT, transcript: '<p>Authored transcript</p>' });
    const loaded = player.load({ ...CONTENT, captions: { src: '/b.vtt', lang: 'en' } });
    await vi.advanceTimersByTimeAsync(LOAD_DELAY);
    await loaded;
    await settleFetch();
    player.toggleTranscript(true);
    flushSync();
    expect(transcriptOf(root).textContent).not.toContain('Authored transcript');
    expect([...transcriptOf(root).querySelectorAll('p')].map((p) => p.textContent)).toEqual(['Default caption']);
  });

  it('ignores the caption file of an earlier load and aborts its request', async () => {
    const answers: Array<(response: Response) => void> = [];
    const fetches = stubFetch(
      (index) =>
        new Promise<Response>((resolve) => {
          answers[index] = resolve;
        })
    );
    vi.useFakeTimers();
    const { player, root } = render();
    const first = player.load({ ...CONTENT, captions: { src: '/first.vtt', lang: 'en' } });
    const second = player.load({ ...CONTENT, captions: { src: '/second.vtt', lang: 'en' } });
    await vi.advanceTimersByTimeAsync(LOAD_DELAY);
    await Promise.all([first, second]);
    expect(fetches.map(({ url }) => url)).toEqual(['/first.vtt', '/second.vtt']);
    expect(fetches[0].signal?.aborted).toBe(true);
    answers[0](new Response('WEBVTT\n\n00:00.000 --> 00:05.000\nStale cue\n'));
    await settleFetch();
    expect(cueTextsOf(root)).toEqual([]);
    answers[1](new Response('WEBVTT\n\n00:00.000 --> 00:05.000\nCurrent cue\n'));
    await settleFetch();
    expect(cueTextsOf(root)).toEqual(['Current cue']);
  });

  it('reports a failed caption request once and still loads the video', async () => {
    stubFetch(() => Promise.reject(new TypeError('Failed to fetch')));
    const { root } = await renderWithCaptions();
    expect(reportCaughtError).toHaveBeenCalledTimes(1);
    expect(root.classList.contains('hidden')).toBe(false);
    expect(cueTextsOf(root)).toEqual([]);
  });

  it.each([
    ['a network failure', () => Promise.reject(new TypeError('Failed to fetch')), 'CaptionNetworkError'],
    ['a missing file', () => Promise.resolve(new Response('', { status: 404 })), 'CaptionHttpError'],
    [
      'an HTML page served in its place',
      () => Promise.resolve(new Response('<!doctype html><html><body><p>Home</p></body></html>')),
      'CaptionFileEmpty'
    ]
  ])('reports %s by a name of its own', async (_, answer, name) => {
    stubFetch(answer);
    await renderWithCaptions();
    expect(reportCaughtError).toHaveBeenCalledTimes(1);
    expect(vi.mocked(reportCaughtError).mock.calls[0][0]).toMatchObject({ name });
  });

  it('feeds the track a blob without `default` and revokes the previous blob on the next load', async () => {
    const { player, root } = await renderWithCaptions();
    const track = root.querySelector('track')!;
    expect(track.hasAttribute('default')).toBe(false);
    expect(root.querySelector('track')!.getAttribute('src')).toBe(createdUrls[0]);
    expect(createdUrls[0]).toMatch(/^blob:/);
    const loaded = player.load({ ...CONTENT, captions: { src: '/b.vtt', lang: 'en' } });
    await vi.advanceTimersByTimeAsync(LOAD_DELAY);
    await loaded;
    await settleFetch();
    expect(revokedUrls).toEqual([createdUrls[0]]);
    expect(root.querySelector('track')!.getAttribute('src')).toBe(createdUrls[1]);
  });
});

describe('Video — the viewer preferences', () => {
  /** The first drawn cue block of a mounted player. */
  function firstCueOf(root: HTMLElement): HTMLElement {
    return root.querySelector<HTMLElement>('[data-testid="video-caption-cue"]')!;
  }

  it('applies the stored playback speed to the main video after load(), and not to the waiting loop', async () => {
    spyPlay();
    writeVideoViewerPreferences({ playbackRate: 1.5 });
    const { root } = await renderLoaded(LOOP_CONTENT);
    const main = videoOf(root);
    expect(main.dataset.testid).toBeUndefined();
    expect(main.playbackRate).toBe(1.5);
    expect(main.defaultPlaybackRate).toBe(1.5);
    const loop = loopOf(root)!;
    expect(loop.playbackRate).toBe(1);
    expect(loop.defaultPlaybackRate).toBe(1);
  });

  it('keeps the stored playback speed on the next load()', async () => {
    spyPlay();
    writeVideoViewerPreferences({ playbackRate: 1.5 });
    const { player, root } = await renderLoaded(CONTENT);
    const main = videoOf(root);
    main.playbackRate = 1;
    main.defaultPlaybackRate = 1;
    const loaded = player.load({ ...CONTENT, sources: ['/b.webm'] });
    await vi.advanceTimersByTimeAsync(LOAD_DELAY);
    await expect(loaded).resolves.toBe(true);
    expect(main.playbackRate).toBe(1.5);
    expect(main.defaultPlaybackRate).toBe(1.5);
  });

  it('applies a changed playback speed to the main video at once', async () => {
    spyPlay();
    const { root } = await renderLoaded(CONTENT);
    writeVideoViewerPreferences({ playbackRate: 0.5 });
    flushSync();
    expect(videoOf(root).playbackRate).toBe(0.5);
    expect(videoOf(root).defaultPlaybackRate).toBe(0.5);
  });

  it('draws the captions with the stored preferences', async () => {
    writeVideoViewerPreferences({ captionColor: 'yellow', captionSize: '200', captionBackground: 'none' });
    const { root } = await renderWithCaptions();
    const cue = firstCueOf(root);
    expect(cue.style.color).toBe('rgb(255, 255, 0)');
    expect(cue.style.fontSize).toBe('2em');
    expect(cue.style.backgroundColor).toBe('transparent');
    expect(cue.style.textShadow).not.toBe('');
  });

  it('makes the caption background solid under prefers-contrast: more, whatever the stored choice', async () => {
    teardown.push(stubMatchMedia('prefers-contrast: more'));
    writeVideoViewerPreferences({ captionBackground: 'none' });
    const { root } = await renderWithCaptions();
    const cue = firstCueOf(root);
    expect(cue.style.backgroundColor).not.toBe('transparent');
    expect(cue.style.backgroundColor).not.toBe('');
    expect(cue.style.textShadow).toBe('');
  });

  it('opens the settings dialog from the settings button', async () => {
    teardown.push(polyfillDialogs());
    spyPlay();
    const { root } = await renderLoaded(CONTENT);
    root.querySelector<HTMLButtonElement>('[data-testid="video-settings-button"]')!.click();
    flushSync();
    const dialog = document.querySelector<HTMLDialogElement>('[data-testid="video-settings"]');
    expect(dialog).not.toBeNull();
    expect(dialog!.hasAttribute('open')).toBe(true);
  });
});

describe('Video — fullscreen', () => {
  /** The fullscreen button of a mounted player, if rendered. */
  function fullscreenButtonOf(root: HTMLElement): HTMLButtonElement | null {
    return root.querySelector<HTMLButtonElement>('[data-testid="video-fullscreen-button"]');
  }

  /** Give the document a `prop` reading `value` for this test. */
  function stubDocument(prop: string, value: unknown): void {
    Object.defineProperty(document, prop, { configurable: true, get: () => value });
    teardown.push(() => delete (document as unknown as Record<string, unknown>)[prop]);
  }

  /** Give the main video's `<track>` a `TextTrack` stand-in, which jsdom does not implement, starting `hidden`. */
  function stubTrack(root: HTMLElement): { mode: TextTrackMode } {
    const track = { mode: 'hidden' as TextTrackMode };
    Object.defineProperty(root.querySelector('track')!, 'track', { configurable: true, value: track });
    return track;
  }

  /** Give every element of a prototype the method `name` for this test, as a browser with that method has it before the player mounts. */
  function stubMethod(prototype: object, name: string, value: (this: HTMLElement) => unknown): void {
    Object.defineProperty(prototype, name, { configurable: true, value });
    teardown.push(() => Reflect.deleteProperty(prototype, name));
  }

  /** Give videos an iPhone's `webkitEnterFullscreen`, recording the track's mode at each call. */
  function stubWebkitEnterFullscreen(): Array<TextTrackMode> {
    const modesAtEnter = new Array<TextTrackMode>();
    stubMethod(HTMLVideoElement.prototype, 'webkitEnterFullscreen', function () {
      modesAtEnter.push(this.querySelector('track')!.track.mode);
    });
    return modesAtEnter;
  }

  it('shows no fullscreen button where the browser offers no way into fullscreen', async () => {
    stubDocument('fullscreenEnabled', false);
    const { root } = await renderWithCaptions();
    expect(fullscreenButtonOf(root)).toBeNull();
    expect(root.querySelector('[data-testid="video-toggle-play"]')).not.toBeNull();
  });

  it('on an iPhone shows the native track before entering native fullscreen', async () => {
    stubDocument('fullscreenEnabled', false);
    const modesAtEnter = stubWebkitEnterFullscreen();
    const { root } = await renderWithCaptions();
    stubTrack(root);
    fullscreenButtonOf(root)!.click();
    flushSync();
    expect(modesAtEnter).toEqual(['showing']);
  });

  it('hands the captions to the native track in native fullscreen and takes them back on exit', async () => {
    const { root } = await renderWithCaptions();
    const track = stubTrack(root);
    videoOf(root).dispatchEvent(new Event('webkitbeginfullscreen'));
    flushSync();
    expect(captionsOf(root)).toBeNull();
    expect(track.mode).toBe('showing');
    videoOf(root).dispatchEvent(new Event('webkitendfullscreen'));
    flushSync();
    expect(cueTextsOf(root)).toEqual(['Default caption']);
    expect(track.mode).toBe('hidden');
  });

  it('keeps the native track hidden in native fullscreen while the captions are hidden', async () => {
    const { root } = await renderWithCaptions();
    const track = stubTrack(root);
    buttonNamed(root, 'components.video.hideCaptions')!.click();
    flushSync();
    videoOf(root).dispatchEvent(new Event('webkitbeginfullscreen'));
    flushSync();
    expect(track.mode).toBe('hidden');
  });

  it('requests fullscreen for the player box where the Fullscreen API exists, and leaves it from the same button', async () => {
    stubDocument('fullscreenEnabled', true);
    const exitFullscreen = vi.fn(() => Promise.resolve());
    stubDocument('exitFullscreen', exitFullscreen);
    const requestFullscreen = vi.fn(() => Promise.resolve());
    stubMethod(HTMLElement.prototype, 'requestFullscreen', requestFullscreen);
    const { root } = await renderWithCaptions();
    fullscreenButtonOf(root)!.click();
    expect(requestFullscreen).toHaveBeenCalledTimes(1);
    stubDocument('fullscreenElement', root);
    document.dispatchEvent(new Event('fullscreenchange'));
    flushSync();
    expect(fullscreenButtonOf(root)!.getAttribute('aria-label')).toBe('components.video.exitFullscreen');
    expect(cueTextsOf(root)).toEqual(['Default caption']);
    fullscreenButtonOf(root)!.click();
    expect(exitFullscreen).toHaveBeenCalledTimes(1);
  });

  it('logs a refused fullscreen request at debug level and stays out of fullscreen', async () => {
    stubDocument('fullscreenEnabled', true);
    const debug = vi.spyOn(log, 'debug');
    stubMethod(HTMLElement.prototype, 'requestFullscreen', () =>
      Promise.reject(new DOMException('x', 'NotAllowedError'))
    );
    const { root } = await renderWithCaptions();
    fullscreenButtonOf(root)!.click();
    await settleFetch();
    expect(debug).toHaveBeenCalledTimes(1);
    expect(reportCaughtError).not.toHaveBeenCalled();
    expect(fullscreenButtonOf(root)!.getAttribute('aria-label')).toBe('components.video.fullscreen');
  });
});
