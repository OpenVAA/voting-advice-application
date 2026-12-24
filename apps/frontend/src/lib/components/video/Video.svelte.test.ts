/**
 * The `Video` player mounted for real against a fake component context whose `t` returns its key.
 *
 * Proves the public API that `VideoController`, the layout context and the banner's transcript toggle call (`load`, `togglePlay`, `toggleTranscript` and the `mode` binding) and the accessible names and roles of the player's markup. Assertions are on the DOM, never on component state.
 */

import { log } from '@openvaa/app-shared';
import { flushSync, mount, unmount } from 'svelte';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { reportCaughtError } from '#lib/clientErrors/reporter.ts';
import { expectNoAxeViolations } from '#lib/testing/axe.ts';
import { rejectWith, setVideoDimensions, stubMediaPlayback } from '#lib/testing/media.ts';
import {
  loopPausedPreference,
  videoSessionChoices,
  videoViewerPreferences,
  writeVideoViewerPreferences
} from './component-stores.svelte';
import { VideoErrorWatchdog } from './videoErrorWatchdog.svelte';
import { FITTED_HEIGHT } from './videoSizing';
import { DEFAULT_VIDEO_VIEWER_PREFERENCES } from './videoViewerPreferences';
import { polyfillDialogs } from '../modal/dialogPlatform.testUtils';
import type * as ReporterModule from '#lib/clientErrors/reporter.ts';
import type { VideoMode } from './Video.type';

vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({ t: (key: string) => key, locale: 'en', darkMode: false })
}));

vi.mock('#lib/clientErrors/reporter.ts', async (importOriginal) => ({
  ...(await importOriginal<typeof ReporterModule>()),
  reportCaughtError: vi.fn()
}));

const { Video, VideoPlayButton } = await import('.');

const CONTENT = {
  title: 'Introduction',
  sources: ['/a.webm'],
  captions: { src: '/a.vtt', lang: 'en' },
  poster: '/p.jpg',
  aspectRatio: 16 / 9
};

/** The delay `load` waits before it reloads the media, with a margin. */
const LOAD_DELAY = 300;

/** The caption file every `fetch` answers with unless a test stubs another. */
const DEFAULT_VTT = 'WEBVTT\n\n00:00.000 --> 00:05.000\nDefault caption\n';

let restoreMedia: () => void;
let restoreObjectUrls: () => void;
let teardown: Array<() => void> = [];

/** The blob URLs created, in order. jsdom implements neither `createObjectURL` nor `revokeObjectURL`. */
let createdUrls: Array<string> = [];
let revokedUrls: Array<string> = [];

beforeAll(() => {
  restoreMedia = stubMediaPlayback();
  const original = { create: URL.createObjectURL, revoke: URL.revokeObjectURL };
  URL.createObjectURL = () => {
    const url = `blob:test/${createdUrls.length}`;
    createdUrls.push(url);
    return url;
  };
  URL.revokeObjectURL = (url: string) => {
    revokedUrls.push(url);
  };
  restoreObjectUrls = () => {
    URL.createObjectURL = original.create;
    URL.revokeObjectURL = original.revoke;
  };
});

afterAll(() => {
  restoreMedia();
  restoreObjectUrls();
});

beforeEach(() => {
  videoSessionChoices.set({ muted: false, captionsHidden: undefined, transcriptVisible: undefined });
  loopPausedPreference.set(false);
  videoViewerPreferences.set({ ...DEFAULT_VIDEO_VIEWER_PREFERENCES });
  vi.mocked(reportCaughtError).mockClear();
  createdUrls = [];
  revokedUrls = [];
  stubFetch(() => Promise.resolve(new Response(DEFAULT_VTT)));
});

afterEach(() => {
  for (const fn of teardown.reverse()) fn();
  teardown = [];
  vi.useRealTimers();
  vi.restoreAllMocks();
});

/** The exported functions of the player that the tests call. */
type Player = {
  load: (props: Record<string, unknown>) => Promise<boolean>;
  togglePlay: (action?: 'play' | 'pause' | 'replay') => void;
  toggleTranscript: (show?: boolean) => void;
  jump: (steps: number) => void;
  gotoAndPlay: (timepoint: number) => void;
  seek: (time: number) => void;
};

/** Mount a player with the given props and return it, its root and a record of the bound `mode`. */
function render(props: Record<string, unknown> = {}): {
  player: Player;
  root: HTMLElement;
  target: HTMLElement;
  bound: { mode: VideoMode | undefined };
} {
  const target = document.createElement('div');
  document.body.appendChild(target);
  const bound: { mode: VideoMode | undefined } = { mode: undefined };
  const allProps = {
    ...props,
    get mode() {
      return bound.mode;
    },
    set mode(value: VideoMode | undefined) {
      bound.mode = value;
    }
  };
  const player = mount(Video as never, { target, props: allProps as never }) as Player;
  flushSync();
  teardown.push(() => {
    unmount(player);
    target.remove();
  });
  return { player, root: target.querySelector<HTMLElement>('[data-testid="video"]')!, target, bound };
}

/** The `<video>` element of a mounted player. */
function videoOf(root: HTMLElement): HTMLVideoElement {
  return root.querySelector('video')!;
}

/** The transcript region of a mounted player. */
function transcriptOf(root: HTMLElement): HTMLElement {
  return root.querySelector<HTMLElement>('.video-transcript')!;
}

/** The icon button whose accessible name is one of the given keys. */
function buttonNamed(root: HTMLElement, ...names: Array<string>): HTMLButtonElement | undefined {
  return [...root.querySelectorAll('button')].find((b) => names.includes(b.getAttribute('aria-label') ?? ''));
}

/**
 * Mark a video's metadata as loaded, as a browser does before the user can see it. axe waits for the metadata of an autoplaying video, which jsdom never loads.
 */
function markMetadataLoaded(video: HTMLVideoElement): void {
  Object.defineProperty(video, 'readyState', { configurable: true, get: () => HTMLMediaElement.HAVE_METADATA });
}

/** One call of the stubbed `fetch`: the URL and the abort signal it was given. */
type FetchCall = { url: string; signal: AbortSignal | undefined };

/**
 * Replace the global `fetch` with a spy that answers each call with `answer`, which receives the call's index from 0.
 *
 * @returns The live list of calls.
 */
function stubFetch(answer: (index: number) => Promise<Response>): Array<FetchCall> {
  const calls = new Array<FetchCall>();
  vi.spyOn(globalThis, 'fetch').mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
    calls.push({ url: String(input), signal: init?.signal ?? undefined });
    return answer(calls.length - 1);
  });
  return calls;
}

/** The caption overlay of a mounted player, if rendered. */
function captionsOf(root: HTMLElement): HTMLElement | null {
  return root.querySelector<HTMLElement>('[data-testid="video-captions"]');
}

/** The texts of the cue blocks the overlay shows. */
function cueTextsOf(root: HTMLElement): Array<string> {
  return [...root.querySelectorAll('[data-testid="video-caption-cue"]')].map((cue) => cue.textContent ?? '');
}

/** Give a video a writable `currentTime`, which the jsdom element does not keep, starting at `seconds`. */
function stubCurrentTime(video: HTMLVideoElement, seconds: number): { value: number } {
  const time = { value: seconds };
  Object.defineProperty(video, 'currentTime', {
    configurable: true,
    get: () => time.value,
    set: (value: number) => (time.value = value)
  });
  return time;
}

/** Mount a player and load `content` into it, waiting for the load and its caption fetch. */
async function renderWithCaptions(
  content: Record<string, unknown> = CONTENT,
  props: Record<string, unknown> = {}
): Promise<ReturnType<typeof render>> {
  vi.useFakeTimers();
  const rendered = render(props);
  const loaded = rendered.player.load({ ...content });
  await vi.advanceTimersByTimeAsync(LOAD_DELAY);
  await expect(loaded).resolves.toBe(true);
  await settleFetch();
  return rendered;
}

/** Let a stubbed fetch, its body read and the parse resolve. */
async function settleFetch(): Promise<void> {
  for (let i = 0; i < 20; i++) await Promise.resolve();
  await vi.advanceTimersByTimeAsync(0);
  flushSync();
}

/** Mark the analytics event of the current video as finished, by loading another video, and return its data. */
async function finishedEventOf(player: Player, onTrack: ReturnType<typeof vi.fn>): Promise<Record<string, unknown>> {
  const loaded = player.load({ ...CONTENT, title: 'Next' });
  await vi.advanceTimersByTimeAsync(LOAD_DELAY);
  await loaded;
  expect(onTrack).toHaveBeenCalledTimes(1);
  return onTrack.mock.calls[0][0].data;
}

describe('Video — the public API', () => {
  it('renders the root hidden, not destroyed, without content', () => {
    const { root } = render();
    expect(root).not.toBeNull();
    expect(root.classList.contains('hidden')).toBe(true);
    expect(videoOf(root)).not.toBeNull();
  });

  it('loads content: resolves true, shows the root and renders one source per URL', async () => {
    vi.useFakeTimers();
    const { player, root } = render();
    const result = player.load({ ...CONTENT });
    vi.advanceTimersByTime(LOAD_DELAY);
    await expect(result).resolves.toBe(true);
    flushSync();
    expect(root.classList.contains('hidden')).toBe(false);
    const sources = root.querySelectorAll('source');
    expect(sources).toHaveLength(1);
    expect(sources[0].getAttribute('src')).toBe('/a.webm');
    expect(sources[0].getAttribute('type')).toBe('video/webm');
  });

  it('marks the track and the overlay with the caption file’s language, not the UI locale', async () => {
    const fetches = stubFetch(() => Promise.resolve(new Response(DEFAULT_VTT)));
    const { root } = await renderWithCaptions({ ...CONTENT, captions: { src: '/x.vtt', lang: 'fi' } });
    expect(fetches.map(({ url }) => url)).toEqual(['/x.vtt']);
    expect(root.querySelector('track')!.getAttribute('srclang')).toBe('fi');
    expect(captionsOf(root)!.getAttribute('lang')).toBe('fi');
  });

  it('load() called from an effect, as the question pages call it, does not make that effect run again', () => {
    vi.useFakeTimers();
    const { player } = render();
    let runs = 0;
    const stop = $effect.root(() => {
      $effect(() => {
        runs++;
        player.load({ ...CONTENT });
      });
    });
    teardown.push(stop);
    flushSync();
    flushSync();
    expect(runs).toBe(1);
  });

  it('pauses the media with togglePlay("pause")', () => {
    const pause = vi.spyOn(HTMLMediaElement.prototype, 'pause');
    const { player } = render({ ...CONTENT });
    player.togglePlay('pause');
    expect(pause).toHaveBeenCalled();
  });

  it('toggles the transcript and writes the bound mode', () => {
    const { player, root, bound } = render({ ...CONTENT });
    expect(bound.mode).toBe('video');
    expect(transcriptOf(root).classList.contains('hidden')).toBe(true);
    player.toggleTranscript();
    flushSync();
    expect(transcriptOf(root).classList.contains('hidden')).toBe(false);
    expect(bound.mode).toBe('text');
    player.toggleTranscript();
    flushSync();
    expect(transcriptOf(root).classList.contains('hidden')).toBe(true);
    expect(bound.mode).toBe('video');
  });

  it('applies showCaptions given to load() when the voter has not chosen', async () => {
    const { root } = await renderWithCaptions({ ...CONTENT, showCaptions: false });
    expect(captionsOf(root)).toBeNull();
  });

  it('keeps the voter’s caption choice over showCaptions given to load()', async () => {
    videoSessionChoices.set({ muted: false, captionsHidden: false, transcriptVisible: undefined });
    const { root } = await renderWithCaptions({ ...CONTENT, showCaptions: false });
    expect(cueTextsOf(root)).toEqual(['Default caption']);
  });

  it('opens the transcript when load() is given showTranscript and the voter has not chosen', async () => {
    vi.useFakeTimers();
    const { player, root, bound } = render();
    const loaded = player.load({ ...CONTENT, showTranscript: true, transcript: '<p>Hello</p>' });
    await vi.advanceTimersByTimeAsync(LOAD_DELAY);
    await loaded;
    flushSync();
    expect(transcriptOf(root).classList.contains('hidden')).toBe(false);
    expect(bound.mode).toBe('text');
  });

  it('keeps the voter’s transcript choice over showTranscript given to load()', async () => {
    videoSessionChoices.set({ muted: false, captionsHidden: undefined, transcriptVisible: false });
    vi.useFakeTimers();
    const { player, root, bound } = render();
    const loaded = player.load({ ...CONTENT, showTranscript: true, transcript: '<p>Hello</p>' });
    await vi.advanceTimersByTimeAsync(LOAD_DELAY);
    await loaded;
    flushSync();
    expect(transcriptOf(root).classList.contains('hidden')).toBe(true);
    expect(bound.mode).toBe('video');
  });
});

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

describe('Video — accessible names and roles', () => {
  it('makes the transcript a focusable, named region', () => {
    const { root } = render({ ...CONTENT, showTranscript: true });
    const region = transcriptOf(root);
    expect(region.getAttribute('role')).toBe('region');
    expect(region.getAttribute('tabindex')).toBe('0');
    expect(region.getAttribute('aria-label')).toBeTruthy();
  });

  it('names the video by its title, with no title tooltip', () => {
    const { root } = render({ ...CONTENT });
    const video = videoOf(root);
    expect(video.getAttribute('aria-label')).toBe(CONTENT.title);
    expect(video.hasAttribute('title')).toBe(false);
  });

  it('labels the seek slider as video progress, with no NaN or infinite maximum', () => {
    const { root } = render({ ...CONTENT });
    videoOf(root).dispatchEvent(new Event('durationchange'));
    flushSync();
    const slider = root.querySelector<HTMLInputElement>('[data-testid="video-seek"]')!;
    expect(slider.getAttribute('aria-label')).toBe('components.video.progressLabel');
    expect(Number.isFinite(Number(slider.max))).toBe(true);
    expect(root.querySelector('[role="progressbar"]')).toBeNull();
  });

  it('names the caption toggle by the action it performs', () => {
    const { root } = render({ ...CONTENT });
    const toggle = buttonNamed(root, 'components.video.hideCaptions', 'components.video.showCaptions')!;
    expect(toggle.getAttribute('aria-label')).toBe('components.video.hideCaptions');
    toggle.click();
    flushSync();
    expect(toggle.getAttribute('aria-label')).toBe('components.video.showCaptions');
  });

  it('names the middle tap zone by the play button’s action', () => {
    const { root } = render({ ...CONTENT });
    const zones = root.querySelectorAll('button[aria-hidden="true"]');
    expect(zones).toHaveLength(3);
    expect(zones[1].textContent?.trim()).toBe('components.video.play');
  });

  it('has no axe violations in video mode', async () => {
    const { target, root } = render({ ...CONTENT });
    markMetadataLoaded(videoOf(root));
    await expectNoAxeViolations(target);
  });

  it('has no axe violations in transcript mode', async () => {
    const { target, root } = render({ ...CONTENT, showTranscript: true, transcript: '<p>Hello</p>' });
    markMetadataLoaded(videoOf(root));
    await expectNoAxeViolations(target);
  });
});

describe('Video — the transcript', () => {
  it('renders no event handler attribute from the transcript HTML', () => {
    const { root } = render({
      ...CONTENT,
      showTranscript: true,
      transcript: '<p>Hi</p><img src=x onerror=alert(1)>'
    });
    const region = transcriptOf(root);
    expect(region.textContent).toContain('Hi');
    expect(region.querySelector('[onerror]')).toBeNull();
  });
});

describe('Video — the languages of its texts', () => {
  const TEXTS = {
    title: 'Muodot',
    titleLang: 'fi',
    description: 'Kuvaus',
    descriptionLang: 'sv',
    transcript: '<p>Litterointi</p>',
    transcriptLang: 'da'
  };
  const NO_SPEECH = { ...CONTENT, captions: undefined, noSpeech: true, ...TEXTS };

  /** The `lang` the title, the authored transcript and the visually hidden description are marked with. */
  function langsOf(root: HTMLElement): Array<string | null | undefined> {
    return [
      videoOf(root).getAttribute('lang'),
      transcriptOf(root).querySelector('p')?.closest('[lang]')?.getAttribute('lang'),
      root.querySelector('[data-testid="video-description"]')?.getAttribute('lang')
    ];
  }

  it('marks the title, the transcript and the description, and replaces the languages on load()', async () => {
    vi.useFakeTimers();
    const { player, root } = render(NO_SPEECH);
    expect(langsOf(root)).toEqual(['fi', 'da', 'sv']);
    async function load(content: Record<string, unknown>): Promise<void> {
      const loaded = player.load(content);
      await vi.advanceTimersByTimeAsync(LOAD_DELAY);
      await loaded;
      flushSync();
    }
    await load({ ...NO_SPEECH, titleLang: 'en', transcriptLang: 'et', descriptionLang: 'fr' });
    expect(langsOf(root)).toEqual(['en', 'et', 'fr']);
    await load({ ...NO_SPEECH, titleLang: undefined, transcriptLang: undefined, descriptionLang: undefined });
    expect(langsOf(root)).toEqual([null, undefined, null]);
  });

  it('marks the description shown in place of a transcript', async () => {
    vi.useFakeTimers();
    const { player, root } = render({ ...NO_SPEECH, transcript: undefined, showTranscript: true });
    expect(transcriptOf(root).querySelector('p')!.getAttribute('lang')).toBe('sv');
    const loaded = player.load({ ...NO_SPEECH, transcript: undefined, descriptionLang: 'fr' });
    await vi.advanceTimersByTimeAsync(LOAD_DELAY);
    await loaded;
    flushSync();
    expect(transcriptOf(root).querySelector('p')!.getAttribute('lang')).toBe('fr');
  });
});

describe('Video — a noSpeech video', () => {
  const NO_SPEECH = {
    title: 'Shapes',
    sources: ['/s.webm'],
    poster: '/s.jpg',
    noSpeech: true,
    description: 'Kuvaus'
  };

  /** Load content into an empty player, let the load settle and return the player and its root. */
  async function loadSettled(content: Record<string, unknown>): Promise<{ player: Player; root: HTMLElement }> {
    vi.useFakeTimers();
    const { player, root } = render();
    const result = player.load(content);
    vi.advanceTimersByTime(LOAD_DELAY);
    await expect(result).resolves.toBe(true);
    flushSync();
    return { player, root };
  }

  it('shows the player without captions: no caption button, no track, and the description describes the video', async () => {
    const { root } = await loadSettled({ ...NO_SPEECH });
    expect(root.classList.contains('hidden')).toBe(false);
    expect(buttonNamed(root, 'components.video.showCaptions', 'components.video.hideCaptions')).toBeUndefined();
    expect(root.querySelector('track')).toBeNull();
    const describedBy = videoOf(root).getAttribute('aria-describedby');
    expect(describedBy).toBeTruthy();
    const description = document.getElementById(describedBy!);
    expect(description?.textContent?.trim()).toBe('Kuvaus');
    expect(root.contains(description)).toBe(true);
  });

  it('shows the description in the transcript when no transcript is given', async () => {
    const { player, root } = await loadSettled({ ...NO_SPEECH });
    player.toggleTranscript(true);
    flushSync();
    const region = transcriptOf(root);
    expect(region.classList.contains('hidden')).toBe(false);
    expect(region.textContent?.trim()).toBe('Kuvaus');
  });

  it('renders the description as text, never as HTML', async () => {
    const { player, root } = await loadSettled({ ...NO_SPEECH, description: '<b onclick="x()">Kuvaus</b>' });
    player.toggleTranscript(true);
    flushSync();
    const region = transcriptOf(root);
    expect(region.textContent).toContain('<b onclick="x()">Kuvaus</b>');
    expect(region.querySelector('b')).toBeNull();
  });

  it('shows the authored transcript instead of the description when one is given', async () => {
    const { player, root } = await loadSettled({ ...NO_SPEECH, transcript: '<p>Litterointi</p>' });
    player.toggleTranscript(true);
    flushSync();
    const region = transcriptOf(root);
    expect(region.classList.contains('hidden')).toBe(false);
    expect(region.querySelector('p')?.textContent).toBe('Litterointi');
    expect(region.textContent).not.toContain('Kuvaus');
  });

  it('has no axe violations', async () => {
    const { root } = await loadSettled({ ...NO_SPEECH });
    markMetadataLoaded(videoOf(root));
    vi.useRealTimers();
    await expectNoAxeViolations(root.parentElement!);
  });
});

////////////////////////////////////////////////////////////////////////////////
// Playback: the central play button, rejections, the start mode, mute rules and the waiting loop
////////////////////////////////////////////////////////////////////////////////

const LOOP_CONTENT = { ...CONTENT, waitingSources: ['/loop.webm'] };

/** One call of the stubbed `play`: the element it was called on and whether that element was muted then. */
type PlayCall = { element: HTMLMediaElement; muted: boolean };

/**
 * Replace `play` with a spy that records each call and answers it with `answer`, which receives the call's index from 0.
 *
 * @returns The live list of calls.
 */
function spyPlay(answer: (index: number) => Promise<void> = () => Promise.resolve()): Array<PlayCall> {
  const calls = new Array<PlayCall>();
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(function (this: HTMLMediaElement) {
    calls.push({ element: this, muted: this.muted });
    return answer(calls.length - 1);
  });
  return calls;
}

/** Replace `pause` with a spy that records the elements it was called on. */
function spyPause(): Array<HTMLMediaElement> {
  const elements = new Array<HTMLMediaElement>();
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(function (this: HTMLMediaElement) {
    elements.push(this);
  });
  return elements;
}

/** The calls made on the main `<video>`, not on the waiting loop. */
function mainCalls(calls: Array<PlayCall>): Array<PlayCall> {
  return calls.filter(({ element }) => element.dataset.testid !== 'video-loop');
}

/** The waiting-loop `<video>` of a mounted player, if rendered. */
function loopOf(root: HTMLElement): HTMLVideoElement | null {
  return root.querySelector<HTMLVideoElement>('[data-testid="video-loop"]');
}

/** The central play button of a mounted player, if rendered. */
function playButtonOf(root: HTMLElement): HTMLButtonElement | null {
  return root.querySelector<HTMLButtonElement>('[data-testid="video-play-button"]');
}

/** Give a video a finite duration, as its metadata would. */
function setDuration(video: HTMLVideoElement, seconds: number): void {
  Object.defineProperty(video, 'duration', { configurable: true, get: () => seconds });
  video.dispatchEvent(new Event('durationchange'));
}

/** Let pending promise callbacks run. */
async function settle(): Promise<void> {
  for (let i = 0; i < 5; i++) await Promise.resolve();
  flushSync();
}

/** Mount a player, load `content` with `props` and wait for the load and its first play outcome. */
async function renderLoaded(
  content: Record<string, unknown>,
  props: Record<string, unknown> = {}
): Promise<ReturnType<typeof render>> {
  vi.useFakeTimers();
  const rendered = render(props);
  setDuration(videoOf(rendered.root), 10);
  const loaded = rendered.player.load({ ...content });
  await vi.advanceTimersByTimeAsync(LOAD_DELAY);
  await expect(loaded).resolves.toBe(true);
  await settle();
  return rendered;
}

/** Stub `matchMedia` so that reduced motion is preferred. */
function preferReducedMotion(): void {
  const original = window.matchMedia;
  window.matchMedia = ((query: string) => ({
    matches: query.includes('reduce'),
    addEventListener: () => undefined,
    removeEventListener: () => undefined
  })) as unknown as typeof window.matchMedia;
  teardown.push(() => (window.matchMedia = original));
}

/** Make the browser ask to save data. */
function askToSaveData(): void {
  Object.defineProperty(navigator, 'connection', { configurable: true, value: { saveData: true } });
  teardown.push(() => Reflect.deleteProperty(navigator, 'connection'));
}

describe('Video — play() rejections', () => {
  it('shows the play button and only logs at debug level when autoplay is blocked by policy', async () => {
    const debug = vi.spyOn(log, 'debug');
    spyPlay(rejectWith('NotAllowedError'));
    const { root } = await renderLoaded(CONTENT);
    expect(playButtonOf(root)).not.toBeNull();
    expect(reportCaughtError).not.toHaveBeenCalled();
    expect(debug).toHaveBeenCalledTimes(1);
  });

  it('shows the play button and reports any other rejection once', async () => {
    const error = new DOMException('x', 'NotSupportedError');
    spyPlay(() => Promise.reject(error));
    const { root } = await renderLoaded(CONTENT);
    expect(playButtonOf(root)).not.toBeNull();
    expect(reportCaughtError).toHaveBeenCalledTimes(1);
    expect(reportCaughtError).toHaveBeenCalledWith(error, 'rejection');
  });

  it('neither reports nor shows the play button for an aborted play()', async () => {
    spyPlay(rejectWith('AbortError'));
    const { root } = await renderLoaded(CONTENT);
    expect(playButtonOf(root)).toBeNull();
    expect(reportCaughtError).not.toHaveBeenCalled();
  });

  it('retries a pressed play once muted when the policy refuses sound', async () => {
    const calls = spyPlay((index) => (index === 0 ? rejectWith('NotAllowedError')() : Promise.resolve()));
    const { root } = await renderLoaded(CONTENT, { startMode: 'click' });
    playButtonOf(root)!.click();
    await settle();
    expect(mainCalls(calls).map(({ muted }) => muted)).toEqual([false, true]);
    expect(playButtonOf(root)).toBeNull();
  });

  it.each([
    ['jump(1)', (player: Player) => player.jump(1)],
    ['gotoAndPlay(0)', (player: Player) => player.gotoAndPlay(0)]
  ])('%s reports a failed play() through the shared handler', async (_, act) => {
    const unhandled = new Array<unknown>();
    function onUnhandled(reason: unknown): void {
      unhandled.push(reason);
    }
    process.on('unhandledRejection', onUnhandled);
    teardown.push(() => process.off('unhandledRejection', onUnhandled));
    const error = new DOMException('x', 'NotSupportedError');
    spyPlay(() => Promise.reject(error));
    const { player, root } = render({ ...CONTENT });
    setDuration(videoOf(root), 100);
    act(player);
    await settle();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(reportCaughtError).toHaveBeenCalledTimes(1);
    expect(reportCaughtError).toHaveBeenCalledWith(error, 'rejection');
    expect(unhandled).toEqual([]);
  });

  it.each([
    ['jump(1)', (player: Player) => player.jump(1)],
    ['gotoAndPlay(0)', (player: Player) => player.gotoAndPlay(0)]
  ])('%s does not report an aborted play()', async (_, act) => {
    spyPlay(rejectWith('AbortError'));
    const { player, root } = render({ ...CONTENT });
    setDuration(videoOf(root), 100);
    act(player);
    await settle();
    expect(reportCaughtError).not.toHaveBeenCalled();
  });

  it('ignores the play outcome of an earlier load', async () => {
    let rejectFirst!: (error: unknown) => void;
    spyPlay((index) => (index === 0 ? new Promise<void>((_, reject) => (rejectFirst = reject)) : Promise.resolve()));
    const { player, root } = await renderLoaded(CONTENT);
    const second = player.load({ ...CONTENT, title: 'Second' });
    await vi.advanceTimersByTimeAsync(LOAD_DELAY);
    await expect(second).resolves.toBe(true);
    await settle();
    rejectFirst(new DOMException('x', 'NotAllowedError'));
    await settle();
    expect(playButtonOf(root)).toBeNull();
  });
});

describe('Video — the start mode and the play button', () => {
  it('shows the poster and the play button in click mode, and pressing it plays with sound', async () => {
    const calls = spyPlay();
    const { root } = await renderLoaded(CONTENT, { startMode: 'click' });
    expect(mainCalls(calls)).toHaveLength(0);
    playButtonOf(root)!.click();
    await settle();
    expect(mainCalls(calls).map(({ muted }) => muted)).toEqual([false]);
  });

  it('moves focus from the pressed play button to the play/pause button', async () => {
    spyPlay();
    const { root } = await renderLoaded(CONTENT, { startMode: 'click' });
    playButtonOf(root)!.focus();
    playButtonOf(root)!.click();
    await settle();
    expect(document.activeElement).toBe(root.querySelector('[data-testid="video-toggle-play"]'));
  });

  it('moves focus to the seek slider when the play/pause button is hidden', async () => {
    spyPlay();
    const { root } = await renderLoaded({ ...CONTENT, hideControls: ['pause'] }, { startMode: 'click' });
    playButtonOf(root)!.focus();
    playButtonOf(root)!.click();
    await settle();
    expect(document.activeElement).toBe(root.querySelector('[data-testid="video-seek"]'));
  });

  it('leaves focus where it is when the play button did not have it', async () => {
    spyPlay();
    const { root } = await renderLoaded(CONTENT, { startMode: 'click' });
    (document.activeElement as HTMLElement | null)?.blur();
    playButtonOf(root)!.click();
    await settle();
    expect(document.activeElement).toBe(document.body);
  });

  it('disables the play button until the load settles', async () => {
    spyPlay();
    vi.useFakeTimers();
    const { player, root } = render({ startMode: 'click' });
    const loaded = player.load({ ...CONTENT });
    flushSync();
    expect(playButtonOf(root)!.disabled).toBe(true);
    await vi.advanceTimersByTimeAsync(LOAD_DELAY);
    await loaded;
    flushSync();
    expect(playButtonOf(root)!.disabled).toBe(false);
  });

  it('merges a caller’s class into the play button’s own', () => {
    const target = document.createElement('div');
    document.body.appendChild(target);
    const button = mount(VideoPlayButton as never, {
      target,
      props: { text: 'Play', onclick: () => undefined, class: 'extra' } as never
    });
    flushSync();
    teardown.push(() => {
      unmount(button);
      target.remove();
    });
    const element = target.querySelector('button')!;
    expect(element.classList.contains('extra')).toBe(true);
    expect(element.classList.length).toBeGreaterThan(1);
    expect(element.getAttribute('aria-label')).toBe('Play');
  });
});

describe('Video — mute rules', () => {
  beforeEach(() => videoSessionChoices.set({ muted: true, captionsHidden: undefined, transcriptVisible: undefined }));

  it('keeps the voter’s mute choice when resuming and replaying', async () => {
    const calls = spyPlay();
    spyPause();
    const { player, root } = await renderLoaded(CONTENT);
    player.togglePlay('pause');
    player.togglePlay('play');
    await settle();
    videoOf(root).dispatchEvent(new Event('ended'));
    flushSync();
    player.togglePlay('replay');
    await settle();
    expect(mainCalls(calls).map(({ muted }) => muted)).toEqual([true, true, true]);
  });

  it('unmutes when the central play button is pressed from the poster', async () => {
    const calls = spyPlay();
    const { root } = await renderLoaded(CONTENT, { startMode: 'click' });
    playButtonOf(root)!.click();
    await settle();
    expect(mainCalls(calls).map(({ muted }) => muted)).toEqual([false]);
  });
});

describe('Video — no start under the play button', () => {
  it.each([
    ['poster (click mode)', CONTENT, false],
    ['loop', LOOP_CONTENT, false],
    ['loop-paused', LOOP_CONTENT, true]
  ])('closing the transcript in %s does not play the main video', async (_, content, loopPaused) => {
    loopPausedPreference.set(loopPaused);
    const calls = spyPlay();
    spyPause();
    const { player, root } = await renderLoaded(content, { startMode: 'click' });
    player.toggleTranscript(true);
    flushSync();
    player.toggleTranscript(false);
    await settle();
    expect(mainCalls(calls)).toHaveLength(0);
    expect(playButtonOf(root)).not.toBeNull();
  });

  it('loading with showTranscript into an empty player does not start the main video', async () => {
    const calls = spyPlay();
    const { root } = await renderLoaded({ ...CONTENT, showTranscript: true, transcript: '<p>Hello</p>' });
    expect(transcriptOf(root).classList.contains('hidden')).toBe(false);
    expect(mainCalls(calls)).toHaveLength(0);
  });

  it('jump and gotoAndPlay do not play the main video under the button', async () => {
    const calls = spyPlay();
    const { player, root } = await renderLoaded(CONTENT, { startMode: 'click' });
    player.jump(1);
    player.gotoAndPlay(0);
    await settle();
    expect(mainCalls(calls)).toHaveLength(0);
    expect(playButtonOf(root)).not.toBeNull();
  });
});

describe('Video — the waiting loop', () => {
  it('renders a muted, looping, playsinline loop hidden from assistive tech', async () => {
    const calls = spyPlay();
    const { root } = await renderLoaded(LOOP_CONTENT);
    const loop = loopOf(root)!;
    expect(loop).not.toBeNull();
    expect(loop.getAttribute('aria-hidden')).toBe('true');
    expect(loop.muted).toBe(true);
    expect(loop.loop).toBe(true);
    expect(loop.hasAttribute('playsinline')).toBe(true);
    expect(calls.filter(({ element }) => element === loop)).toHaveLength(1);
    expect(mainCalls(calls)).toHaveLength(0);
    expect(playButtonOf(root)).not.toBeNull();
  });

  it('pressing play starts the main video from 0 with sound and removes the loop', async () => {
    const calls = spyPlay();
    const { root } = await renderLoaded(LOOP_CONTENT);
    videoOf(root).currentTime = 5;
    playButtonOf(root)!.click();
    await settle();
    expect(mainCalls(calls).map(({ muted }) => muted)).toEqual([false]);
    expect(videoOf(root).currentTime).toBe(0);
    expect(loopOf(root)).toBeNull();
  });

  it('togglePlay("pause") pauses the loop, and the next load plays it again', async () => {
    const calls = spyPlay();
    const paused = spyPause();
    const { player, root } = await renderLoaded(LOOP_CONTENT);
    const loop = loopOf(root)!;
    player.togglePlay('pause');
    expect(paused).toContain(loop);
    expect(loop.paused).toBe(true);
    expect(mainCalls(calls)).toHaveLength(0);
    const loaded = player.load({ ...LOOP_CONTENT, title: 'Next' });
    await vi.advanceTimersByTimeAsync(LOAD_DELAY);
    await loaded;
    await settle();
    expect(calls.filter(({ element }) => element.dataset.testid === 'video-loop')).toHaveLength(2);
  });

  it('renders no loop with waitingLoop off, and the start mode applies', async () => {
    const calls = spyPlay();
    const { root } = await renderLoaded(LOOP_CONTENT, { waitingLoop: false });
    expect(loopOf(root)).toBeNull();
    expect(mainCalls(calls)).toHaveLength(1);
  });

  it('renders no loop under reduced motion, and shows the play button', async () => {
    preferReducedMotion();
    spyPlay();
    const { root } = await renderLoaded(LOOP_CONTENT);
    expect(loopOf(root)).toBeNull();
    expect(playButtonOf(root)).not.toBeNull();
  });

  it('renders no loop when the browser asks to save data, and shows the play button', async () => {
    askToSaveData();
    spyPlay();
    const { root } = await renderLoaded(LOOP_CONTENT);
    expect(loopOf(root)).toBeNull();
    expect(playButtonOf(root)).not.toBeNull();
  });
});

/** The waiting loop's pause toggle of a mounted player, if rendered. */
function loopToggleOf(root: HTMLElement): HTMLButtonElement | null {
  return root.querySelector<HTMLButtonElement>('[data-testid="video-loop-toggle"]');
}

describe("Video — the waiting loop's pause toggle", () => {
  it('pauses the loop, remembers the choice and names the next action', async () => {
    spyPlay();
    const paused = spyPause();
    const { root } = await renderLoaded(LOOP_CONTENT);
    const toggle = loopToggleOf(root)!;
    expect(toggle).not.toBeNull();
    expect(toggle.getAttribute('aria-label')).toBe('components.video.pauseLoop');
    toggle.click();
    flushSync();
    expect(paused).toContain(loopOf(root));
    expect(loopPausedPreference.current).toBe(true);
    expect(loopToggleOf(root)!.getAttribute('aria-label')).toBe('components.video.resumeLoop');
    expect(playButtonOf(root)).not.toBeNull();
  });

  it('resumes the loop and forgets the choice when pressed again', async () => {
    const calls = spyPlay();
    spyPause();
    const { root } = await renderLoaded(LOOP_CONTENT);
    loopToggleOf(root)!.click();
    flushSync();
    loopToggleOf(root)!.click();
    await settle();
    const loop = loopOf(root)!;
    expect(calls.filter(({ element }) => element === loop)).toHaveLength(2);
    expect(loopPausedPreference.current).toBe(false);
    expect(loopToggleOf(root)!.getAttribute('aria-label')).toBe('components.video.pauseLoop');
    expect(mainCalls(calls)).toHaveLength(0);
  });

  it('offers to resume a loop paused from outside, without recording a choice of the voter', async () => {
    const calls = spyPlay();
    spyPause();
    const { player, root } = await renderLoaded(LOOP_CONTENT);
    player.togglePlay('pause');
    flushSync();
    expect(loopToggleOf(root)!.getAttribute('aria-label')).toBe('components.video.resumeLoop');
    expect(loopPausedPreference.current).toBe(false);
    loopToggleOf(root)!.click();
    await settle();
    expect(calls.filter(({ element }) => element === loopOf(root))).toHaveLength(2);
    expect(loopToggleOf(root)!.getAttribute('aria-label')).toBe('components.video.pauseLoop');
  });

  it('starts the next looped video paused once the voter has paused a loop', async () => {
    const calls = spyPlay();
    const paused = spyPause();
    const { player, root } = await renderLoaded(LOOP_CONTENT);
    loopToggleOf(root)!.click();
    flushSync();
    const loaded = player.load({ ...LOOP_CONTENT, title: 'Next' });
    await vi.advanceTimersByTimeAsync(LOAD_DELAY);
    await loaded;
    await settle();
    const loop = loopOf(root)!;
    expect(loop).not.toBeNull();
    expect(loopToggleOf(root)!.getAttribute('aria-label')).toBe('components.video.resumeLoop');
    expect(paused).toContain(loop);
    expect(calls.filter(({ element }) => element.dataset.testid === 'video-loop')).toHaveLength(1);
  });

  it('is absent over the poster', async () => {
    spyPlay();
    const { root } = await renderLoaded(CONTENT, { startMode: 'click' });
    expect(playButtonOf(root)).not.toBeNull();
    expect(loopToggleOf(root)).toBeNull();
  });

  it('is absent while the main video is starting', async () => {
    spyPlay(() => new Promise<void>(() => undefined));
    const { root } = await renderLoaded(CONTENT);
    expect(playButtonOf(root)).toBeNull();
    expect(loopToggleOf(root)).toBeNull();
  });

  it('is absent while the main video plays, after play was pressed over the loop', async () => {
    spyPlay();
    const { root } = await renderLoaded(LOOP_CONTENT);
    playButtonOf(root)!.click();
    await settle();
    expect(loopOf(root)).toBeNull();
    expect(loopToggleOf(root)).toBeNull();
  });
});

describe('Video — accessibility of the play button and the loop', () => {
  it('has no axe violations over the poster after a policy rejection', async () => {
    spyPlay(rejectWith('NotAllowedError'));
    const { root, target } = await renderLoaded(CONTENT);
    expect(playButtonOf(root)).not.toBeNull();
    markMetadataLoaded(videoOf(root));
    vi.useRealTimers();
    await expectNoAxeViolations(target);
  });

  it('has no axe violations while the waiting loop plays', async () => {
    spyPlay();
    const { root, target } = await renderLoaded(LOOP_CONTENT);
    expect(loopOf(root)).not.toBeNull();
    markMetadataLoaded(videoOf(root));
    vi.useRealTimers();
    await expectNoAxeViolations(target);
  });
});

describe('Video — media attributes and errors', () => {
  it('[media-attrs] has no autoplay attribute and preloads metadata, or nothing when saving data', async () => {
    spyPlay();
    const { player, root } = render({ ...CONTENT });
    const video = videoOf(root);
    expect(video.hasAttribute('autoplay')).toBe(false);
    expect(video.getAttribute('preload')).toBe('metadata');
    askToSaveData();
    vi.useFakeTimers();
    const loaded = player.load({ ...CONTENT });
    await vi.advanceTimersByTimeAsync(LOAD_DELAY);
    await loaded;
    flushSync();
    expect(video.getAttribute('preload')).toBe('none');
  });

  it('[media-error] reports the failure of the last source by a code-derived name', () => {
    const { root } = render({ ...CONTENT });
    const sources = root.querySelectorAll('source');
    sources[sources.length - 1].dispatchEvent(new Event('error'));
    expect(reportCaughtError).toHaveBeenCalledTimes(1);
    const [error, kind] = vi.mocked(reportCaughtError).mock.calls[0];
    expect((error as Error).name).toBe('MediaErrNoSource');
    expect(kind).toBe('error');
  });
});

////////////////////////////////////////////////////////////////////////////////
// The load-error panel
////////////////////////////////////////////////////////////////////////////////

/** Long enough for the watchdog to find the video stalled, with a margin. */
const TIME_TO_ERROR = VideoErrorWatchdog.ERROR_DELAY + 2 * VideoErrorWatchdog.CHECK_INTERVAL;

/**
 * Give elements an `animate` that finishes after its duration on the (fake) timers, as a browser's Web Animations would. jsdom has none, and Svelte's transitions run on it.
 */
function stubAnimate(): void {
  Object.defineProperty(Element.prototype, 'animate', {
    configurable: true,
    value: (_keyframes: unknown, { duration = 0 }: { duration?: number } = {}) => {
      const animation = {
        onfinish: null as (() => void) | null,
        currentTime: 0,
        playState: 'running',
        effect: null,
        cancel: () => undefined
      };
      setTimeout(() => animation.onfinish?.(), duration);
      return animation;
    }
  });
  teardown.push(() => Reflect.deleteProperty(Element.prototype, 'animate'));
}

/** Mount a player whose video loads and is asked to play but never advances, so that the error panel shows. */
async function renderStalled(): Promise<ReturnType<typeof render>> {
  stubAnimate();
  spyPlay();
  const rendered = await renderLoaded(CONTENT);
  await vi.advanceTimersByTimeAsync(TIME_TO_ERROR);
  flushSync();
  return rendered;
}

/** The error panel of a mounted player, if rendered. */
function errorPanelOf(root: HTMLElement): HTMLElement | null {
  return root.querySelector<HTMLElement>('[role="status"]');
}

/** A button's accessible name: its `aria-label`, or else its text without the parts hidden from assistive tech. */
function accessibleNameOf(button: HTMLButtonElement): string {
  const label = button.getAttribute('aria-label');
  if (label) return label;
  const copy = button.cloneNode(true) as HTMLElement;
  for (const hidden of copy.querySelectorAll('[aria-hidden="true"]')) hidden.remove();
  return copy.textContent?.trim() ?? '';
}

/** The panel's close control, found by its accessible name. */
function closeOf(root: HTMLElement): HTMLButtonElement {
  return [...errorPanelOf(root)!.querySelectorAll('button')].find((b) => accessibleNameOf(b) === 'common.close')!;
}

describe('Video — the loading spinner', () => {
  it('reaches assistive technology only while the video is buffering', async () => {
    const { root } = await renderLoaded(CONTENT);
    const spinner = root.querySelector<HTMLElement>('[data-testid="loading-indicator"]')!;
    expect(spinner.getAttribute('aria-hidden')).toBe('true');

    videoOf(root).dispatchEvent(new Event('waiting'));
    flushSync();
    expect(spinner.getAttribute('aria-hidden')).not.toBe('true');

    videoOf(root).dispatchEvent(new Event('playing'));
    flushSync();
    expect(spinner.getAttribute('aria-hidden')).toBe('true');
  });
});

describe('Video — the load-error panel', () => {
  it('is a status without a redundant aria-live', async () => {
    const { root } = await renderStalled();
    const panel = errorPanelOf(root)!;
    expect(panel).not.toBeNull();
    expect(panel.hasAttribute('aria-live')).toBe(false);
  });

  it('keeps its wording and offers the transcript and a close control, but no retry', async () => {
    const { root } = await renderStalled();
    const panel = errorPanelOf(root)!;
    expect(panel.textContent).toContain('components.video.error');
    expect([...panel.querySelectorAll('button')].map(accessibleNameOf)).toEqual([
      'components.video.showTranscript',
      'common.close'
    ]);
  });

  it('has a close control named common.close, an icon button, which hides the panel', async () => {
    const { root } = await renderStalled();
    const close = closeOf(root);
    expect(close.getAttribute('aria-label')).toBe('common.close');
    expect(close.textContent?.trim()).toBe('');
    close.click();
    flushSync();
    await vi.advanceTimersByTimeAsync(1_000);
    flushSync();
    expect(errorPanelOf(root)).toBeNull();
  });

  it('is removed without a fade under reduced motion', async () => {
    const { root } = await renderStalled();
    preferReducedMotion();
    closeOf(root).click();
    flushSync();
    await settle();
    expect(errorPanelOf(root)).toBeNull();
  });
});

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

describe('Video — the viewer preferences', () => {
  /** Stub `matchMedia` so that more contrast is preferred. */
  function preferMoreContrast(): void {
    const original = window.matchMedia;
    window.matchMedia = ((query: string) => ({
      matches: query.includes('prefers-contrast: more'),
      addEventListener: () => undefined,
      removeEventListener: () => undefined
    })) as unknown as typeof window.matchMedia;
    teardown.push(() => (window.matchMedia = original));
  }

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
    preferMoreContrast();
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

describe('Video — the analytics event', () => {
  it.each([
    ['a pressed start', () => Promise.resolve(), false],
    [
      'a pressed start the browser allows only muted',
      (index: number) => (index === 0 ? rejectWith('NotAllowedError')() : Promise.resolve()),
      true
    ]
  ])('records in startMuted whether %s was muted', async (_, answer, startMuted) => {
    const onTrack = vi.fn();
    spyPlay(answer);
    const { player, root } = await renderLoaded(CONTENT, { startMode: 'click', onTrack });
    playButtonOf(root)!.click();
    await settle();
    expect(await finishedEventOf(player, onTrack)).toMatchObject({ startMuted, started: true });
  });

  it('is sent without `started` for a video shown and never started', async () => {
    const onTrack = vi.fn();
    spyPlay();
    const { player } = await renderLoaded(CONTENT, { startMode: 'click', onTrack });
    const data = await finishedEventOf(player, onTrack);
    expect(data).toMatchObject({ endAt: 0 });
    expect(data).not.toHaveProperty('started');
  });

  it('records the skips of a video without captions', async () => {
    const onTrack = vi.fn();
    spyPlay();
    const { player } = await renderLoaded({ ...CONTENT, captions: undefined, noSpeech: true }, { onTrack });
    player.jump(1);
    player.jump(-1);
    expect(await finishedEventOf(player, onTrack)).toMatchObject({ jump: '1,-1,' });
  });

  it('records a move of the seek slider', async () => {
    const onTrack = vi.fn();
    spyPlay();
    const { player, root } = await renderLoaded(CONTENT, { onTrack });
    root
      .querySelector('[data-testid="video-seek"]')!
      .dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true, cancelable: true }));
    const data = await finishedEventOf(player, onTrack);
    expect(data).toMatchObject({ seeked: true });
    expect(data).not.toHaveProperty('fullscreen');
  });

  it.each([
    [
      'the player box',
      (root: HTMLElement) => {
        Object.defineProperty(document, 'fullscreenElement', { configurable: true, get: () => root });
        teardown.push(() => Reflect.deleteProperty(document, 'fullscreenElement'));
        document.dispatchEvent(new Event('fullscreenchange'));
      }
    ],
    ['the native player', (root: HTMLElement) => videoOf(root).dispatchEvent(new Event('webkitbeginfullscreen'))]
  ])('records fullscreen of %s', async (_, enter) => {
    const onTrack = vi.fn();
    spyPlay();
    const { player, root } = await renderLoaded(CONTENT, { onTrack });
    enter(root);
    expect(await finishedEventOf(player, onTrack)).toMatchObject({ fullscreen: true });
  });
});

describe('Video — seek', () => {
  it('moves a paused video to the time and leaves it paused', async () => {
    const calls = spyPlay();
    spyPause();
    const { player, root } = await renderLoaded(CONTENT);
    player.togglePlay('pause');
    await settle();
    const time = stubCurrentTime(videoOf(root), 1);
    const playsBefore = mainCalls(calls).length;
    player.seek(3);
    await settle();
    expect(time.value).toBe(3);
    expect(mainCalls(calls)).toHaveLength(playsBefore);
  });

  it.each([
    [-1, 0],
    [99, 10]
  ])('clamps %s to %s, within the video', async (requested, expected) => {
    const { player, root } = await renderLoaded(CONTENT);
    const time = stubCurrentTime(videoOf(root), 5);
    player.seek(requested);
    expect(time.value).toBe(expected);
  });

  it('seeks from the slider of the controls', async () => {
    const { root } = await renderLoaded(CONTENT);
    const time = stubCurrentTime(videoOf(root), 5);
    const slider = root.querySelector<HTMLInputElement>('[data-testid="video-seek"]')!;
    slider.dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', bubbles: true, cancelable: true }));
    expect(time.value).toBe(0);
  });
});

describe('Video — the play state of the controls', () => {
  /** Make the main video report that it plays from `seconds` with its data loaded, and announce it with `play` and `timeupdate`. */
  function startPlaying(video: HTMLVideoElement, seconds: number): void {
    Object.defineProperty(video, 'paused', { configurable: true, get: () => false });
    Object.defineProperty(video, 'readyState', { configurable: true, get: () => HTMLMediaElement.HAVE_ENOUGH_DATA });
    stubCurrentTime(video, seconds);
    video.dispatchEvent(new Event('play'));
    video.dispatchEvent(new Event('timeupdate'));
    flushSync();
  }

  it('names the play button Pause while the video plays, and a press pauses it', async () => {
    const pauses = spyPause();
    const { root } = await renderLoaded(CONTENT);
    startPlaying(videoOf(root), 1);
    const button = buttonNamed(root, 'components.video.pause');
    expect(button).toBeDefined();
    button!.click();
    expect(pauses.filter((element) => element === videoOf(root))).toHaveLength(1);
  });

  it('jumps by cue from a side tap zone while the video plays', async () => {
    const { root } = await renderLoaded(CONTENT);
    const video = videoOf(root);
    startPlaying(video, 1);
    const zones = root.querySelectorAll<HTMLButtonElement>('button[aria-hidden="true"]');
    zones[2].click();
    expect(video.currentTime).toBeGreaterThan(1);
  });

  it('counts a video whose time advances as playing, though its ready state stays at current data', async () => {
    const { root } = await renderLoaded(CONTENT);
    const video = videoOf(root);
    Object.defineProperty(video, 'paused', { configurable: true, get: () => false });
    Object.defineProperty(video, 'readyState', { configurable: true, get: () => HTMLMediaElement.HAVE_CURRENT_DATA });
    video.dispatchEvent(new Event('play'));
    for (const seconds of [1, 1.25, 1.5]) {
      stubCurrentTime(video, seconds);
      video.dispatchEvent(new Event('timeupdate'));
    }
    flushSync();
    expect(buttonNamed(root, 'components.video.pause')).toBeDefined();
    const zones = root.querySelectorAll<HTMLButtonElement>('button[aria-hidden="true"]');
    zones[2].click();
    expect(video.currentTime).toBeGreaterThan(1.5);
  });
});
