/**
 * How the `Video` player starts, plays, seeks and fails: refused playback, the start mode, the mute rules, the waiting loop, the play state and the load-error panel.
 *
 * The player is mounted for real against a fake component context whose `t` returns its key. Assertions are on the DOM and the media elements, never on component state.
 */

import { log } from '@openvaa/app-shared';
import { flushSync } from 'svelte';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { reportCaughtError } from '#lib/clientErrors/reporter.ts';
import { expectNoAxeViolations } from '#lib/testing/axe.ts';
import { stubMatchMedia } from '#lib/testing/matchMedia.ts';
import { rejectWith } from '#lib/testing/media.ts';
import { loopPausedPreference, videoSessionChoices } from './component-stores.svelte';
import {
  buttonNamed,
  CONTENT,
  installVideoTestHooks,
  LOAD_DELAY,
  LOOP_CONTENT,
  loopOf,
  markMetadataLoaded,
  playButtonOf,
  render,
  renderLoaded,
  setDuration,
  settle,
  spyPause,
  spyPlay,
  stubCurrentTime,
  teardown,
  transcriptOf,
  videoOf
} from './video.testUtils';
import { VideoErrorWatchdog } from './videoErrorWatchdog.svelte';
import type * as ReporterModule from '#lib/clientErrors/reporter.ts';
import type { PlayCall, Player } from './video.testUtils';

vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({ t: (key: string) => key, locale: 'en', darkMode: false })
}));

vi.mock('#lib/clientErrors/reporter.ts', async (importOriginal) => ({
  ...(await importOriginal<typeof ReporterModule>()),
  reportCaughtError: vi.fn()
}));

installVideoTestHooks();

/** The calls made on the main `<video>`, not on the waiting loop. */
function mainCalls(calls: Array<PlayCall>): Array<PlayCall> {
  return calls.filter(({ element }) => element.dataset.testid !== 'video-loop');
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
    teardown.push(stubMatchMedia('prefers-reduced-motion: reduce'));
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
    teardown.push(stubMatchMedia('prefers-reduced-motion: reduce'));
    closeOf(root).click();
    flushSync();
    await settle();
    expect(errorPanelOf(root)).toBeNull();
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
