/**
 * What the test files of the `Video` player share: mounting a player, the elements of a mounted one, and the stubs of playback and of `fetch`.
 *
 * A mock applies only to the test file that declares it, so every test file that uses this module mocks the component context, with a `t` that returns its key, and `reportCaughtError`. {@link installVideoTestHooks} then installs the hooks of the file.
 */

import { flushSync, mount, unmount } from 'svelte';
import { afterAll, afterEach, beforeAll, beforeEach, expect, vi } from 'vitest';
import { reportCaughtError } from '#lib/clientErrors/reporter.ts';
import { stubMediaPlayback } from '#lib/testing/media.ts';
import { loopPausedPreference, videoSessionChoices, videoViewerPreferences } from './component-stores.svelte';
import { DEFAULT_VIDEO_VIEWER_PREFERENCES } from './videoViewerPreferences';
import { Video } from '.';
import type { VideoMode } from './Video.type';

export const CONTENT = {
  title: 'Introduction',
  sources: ['/a.webm'],
  captions: { src: '/a.vtt', lang: 'en' },
  poster: '/p.jpg',
  aspectRatio: 16 / 9
};

export const LOOP_CONTENT = { ...CONTENT, waitingSources: ['/loop.webm'] };

/** The delay `load` waits before it reloads the media, with a margin. */
export const LOAD_DELAY = 300;

/** The caption file every `fetch` answers with unless a test stubs another. */
export const DEFAULT_VTT = 'WEBVTT\n\n00:00.000 --> 00:05.000\nDefault caption\n';

/** What a test undoes after itself, run in reverse order by the hooks. */
export const teardown = new Array<() => void>();

/** The blob URLs created, in order. jsdom implements neither `createObjectURL` nor `revokeObjectURL`. */
export const createdUrls = new Array<string>();
export const revokedUrls = new Array<string>();

/**
 * Install the hooks every test file of the player needs: stubbed media playback and blob URLs for the file, and for each test fresh session choices and viewer preferences, a `fetch` that answers with {@link DEFAULT_VTT}, and afterwards the {@link teardown}, real timers and restored mocks.
 */
export function installVideoTestHooks(): void {
  let restoreMedia: () => void;
  let restoreObjectUrls: () => void;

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
    createdUrls.length = 0;
    revokedUrls.length = 0;
    stubFetch(() => Promise.resolve(new Response(DEFAULT_VTT)));
  });

  afterEach(() => {
    for (const fn of teardown.splice(0).reverse()) fn();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });
}

/** The exported functions of the player that the tests call. */
export type Player = {
  load: (props: Record<string, unknown>) => Promise<boolean>;
  togglePlay: (action?: 'play' | 'pause' | 'replay') => void;
  toggleTranscript: (show?: boolean) => void;
  jump: (steps: number) => void;
  gotoAndPlay: (timepoint: number) => void;
  seek: (time: number) => void;
};

/** Mount a player with the given props and return it, its root and a record of the bound `mode`. */
export function render(props: Record<string, unknown> = {}): {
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

/** Mount a player, load `content` with `props` and wait for the load and its first play outcome. */
export async function renderLoaded(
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

/** Mount a player and load `content` into it, waiting for the load and its caption fetch. */
export async function renderWithCaptions(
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

/** The `<video>` element of a mounted player. */
export function videoOf(root: HTMLElement): HTMLVideoElement {
  return root.querySelector('video')!;
}

/** The waiting-loop `<video>` of a mounted player, if rendered. */
export function loopOf(root: HTMLElement): HTMLVideoElement | null {
  return root.querySelector<HTMLVideoElement>('[data-testid="video-loop"]');
}

/** The central play button of a mounted player, if rendered. */
export function playButtonOf(root: HTMLElement): HTMLButtonElement | null {
  return root.querySelector<HTMLButtonElement>('[data-testid="video-play-button"]');
}

/** The transcript region of a mounted player. */
export function transcriptOf(root: HTMLElement): HTMLElement {
  return root.querySelector<HTMLElement>('.video-transcript')!;
}

/** The caption overlay of a mounted player, if rendered. */
export function captionsOf(root: HTMLElement): HTMLElement | null {
  return root.querySelector<HTMLElement>('[data-testid="video-captions"]');
}

/** The texts of the cue blocks the overlay shows. */
export function cueTextsOf(root: HTMLElement): Array<string> {
  return [...root.querySelectorAll('[data-testid="video-caption-cue"]')].map((cue) => cue.textContent ?? '');
}

/** The icon button whose accessible name is one of the given keys. */
export function buttonNamed(root: HTMLElement, ...names: Array<string>): HTMLButtonElement | undefined {
  return [...root.querySelectorAll('button')].find((b) => names.includes(b.getAttribute('aria-label') ?? ''));
}

/**
 * Mark a video's metadata as loaded, as a browser does before the user can see it. axe waits for the metadata of an autoplaying video, which jsdom never loads.
 */
export function markMetadataLoaded(video: HTMLVideoElement): void {
  Object.defineProperty(video, 'readyState', { configurable: true, get: () => HTMLMediaElement.HAVE_METADATA });
}

/** Give a video a finite duration, as its metadata would. */
export function setDuration(video: HTMLVideoElement, seconds: number): void {
  Object.defineProperty(video, 'duration', { configurable: true, get: () => seconds });
  video.dispatchEvent(new Event('durationchange'));
}

/** Give a video a writable `currentTime`, which the jsdom element does not keep, starting at `seconds`. */
export function stubCurrentTime(video: HTMLVideoElement, seconds: number): { value: number } {
  const time = { value: seconds };
  Object.defineProperty(video, 'currentTime', {
    configurable: true,
    get: () => time.value,
    set: (value: number) => (time.value = value)
  });
  return time;
}

/** One call of the stubbed `play`: the element it was called on and whether that element was muted then. */
export type PlayCall = { element: HTMLMediaElement; muted: boolean };

/**
 * Replace `play` with a spy that records each call and answers it with `answer`, which receives the call's index from 0.
 *
 * @returns The live list of calls.
 */
export function spyPlay(answer: (index: number) => Promise<void> = () => Promise.resolve()): Array<PlayCall> {
  const calls = new Array<PlayCall>();
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(function (this: HTMLMediaElement) {
    calls.push({ element: this, muted: this.muted });
    return answer(calls.length - 1);
  });
  return calls;
}

/** Replace `pause` with a spy that records the elements it was called on. */
export function spyPause(): Array<HTMLMediaElement> {
  const elements = new Array<HTMLMediaElement>();
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(function (this: HTMLMediaElement) {
    elements.push(this);
  });
  return elements;
}

/** One call of the stubbed `fetch`: the URL and the abort signal it was given. */
export type FetchCall = { url: string; signal: AbortSignal | undefined };

/**
 * Replace the global `fetch` with a spy that answers each call with `answer`, which receives the call's index from 0.
 *
 * @returns The live list of calls.
 */
export function stubFetch(answer: (index: number) => Promise<Response>): Array<FetchCall> {
  const calls = new Array<FetchCall>();
  vi.spyOn(globalThis, 'fetch').mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
    calls.push({ url: String(input), signal: init?.signal ?? undefined });
    return answer(calls.length - 1);
  });
  return calls;
}

/** Let pending promise callbacks run. */
export async function settle(): Promise<void> {
  for (let i = 0; i < 5; i++) await Promise.resolve();
  flushSync();
}

/** Let a stubbed fetch, its body read and the parse resolve. */
export async function settleFetch(): Promise<void> {
  for (let i = 0; i < 20; i++) await Promise.resolve();
  await vi.advanceTimersByTimeAsync(0);
  flushSync();
}
