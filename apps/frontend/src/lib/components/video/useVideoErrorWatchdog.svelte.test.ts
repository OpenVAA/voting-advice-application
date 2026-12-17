import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { VIDEO_BUFFER_STATUSES, VideoErrorWatchdog } from './useVideoErrorWatchdog.svelte';
import type { Mock } from 'vitest';

describe('VideoErrorWatchdog', () => {
  let input: { currentTime: number; transcriptVisible: boolean; hasContent: boolean };
  let onError: Mock<() => void>;
  let watchdog: VideoErrorWatchdog;

  /** The number of interval ticks after which a stalled video is an error. */
  const TICKS_TO_ERROR = Math.ceil(VideoErrorWatchdog.ERROR_DELAY / VideoErrorWatchdog.CHECK_INTERVAL);

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(1_000_000);
    input = { currentTime: 0, transcriptVisible: false, hasContent: true };
    onError = vi.fn<() => void>();
    watchdog = new VideoErrorWatchdog(() => input, onError);
  });

  afterEach(() => {
    watchdog.stop();
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('names the buffering status `buffering`', () => {
    expect(VIDEO_BUFFER_STATUSES).toEqual(['normal', 'buffering', 'error-pending', 'error']);
  });

  it('keeps today’s timings', () => {
    expect(VideoErrorWatchdog.ERROR_DELAY).toBe(4000);
    expect(VideoErrorWatchdog.CHECK_INTERVAL).toBe(1005);
  });

  it('starts in the normal status', () => {
    expect(watchdog.status).toBe('normal');
  });

  it('reports an error once the video has not advanced for the error delay, once per tick', () => {
    watchdog.setShouldPlay(true);
    vi.advanceTimersByTime(VideoErrorWatchdog.CHECK_INTERVAL * (TICKS_TO_ERROR - 1));
    expect(watchdog.status).toBe('normal');
    expect(onError).not.toHaveBeenCalled();
    vi.advanceTimersByTime(VideoErrorWatchdog.CHECK_INTERVAL);
    expect(watchdog.status).toBe('error');
    expect(onError).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(VideoErrorWatchdog.CHECK_INTERVAL);
    expect(onError).toHaveBeenCalledTimes(2);
  });

  it('stays normal while the video advances', () => {
    watchdog.setShouldPlay(true);
    for (let i = 0; i < TICKS_TO_ERROR * 2; i++) {
      input.currentTime += 1;
      vi.advanceTimersByTime(VideoErrorWatchdog.CHECK_INTERVAL);
    }
    expect(watchdog.status).toBe('normal');
    expect(onError).not.toHaveBeenCalled();
  });

  it('returns to normal once a stalled video advances again', () => {
    watchdog.setShouldPlay(true);
    vi.advanceTimersByTime(VideoErrorWatchdog.CHECK_INTERVAL * TICKS_TO_ERROR);
    expect(watchdog.status).toBe('error');
    input.currentTime = 1;
    vi.advanceTimersByTime(VideoErrorWatchdog.CHECK_INTERVAL);
    expect(watchdog.status).toBe('normal');
  });

  it('stops checking when the transcript is visible', () => {
    const clear = vi.spyOn(globalThis, 'clearInterval');
    watchdog.setShouldPlay(true);
    input.transcriptVisible = true;
    vi.advanceTimersByTime(VideoErrorWatchdog.CHECK_INTERVAL);
    expect(clear).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(VideoErrorWatchdog.CHECK_INTERVAL * TICKS_TO_ERROR * 2);
    expect(watchdog.status).toBe('normal');
    expect(onError).not.toHaveBeenCalled();
  });

  it.each<[string, (watchdog: VideoErrorWatchdog) => void]>([
    ['setShouldPlay(false)', (w) => w.setShouldPlay(false)],
    ['stop()', (w) => w.stop()]
  ])('%s clears the interval and returns to normal', (_label, act) => {
    const clear = vi.spyOn(globalThis, 'clearInterval');
    watchdog.setShouldPlay(true);
    vi.advanceTimersByTime(VideoErrorWatchdog.CHECK_INTERVAL * TICKS_TO_ERROR);
    expect(watchdog.status).toBe('error');
    act(watchdog);
    expect(clear).toHaveBeenCalledTimes(1);
    expect(watchdog.status).toBe('normal');
    vi.advanceTimersByTime(VideoErrorWatchdog.CHECK_INTERVAL * TICKS_TO_ERROR * 2);
    expect(watchdog.status).toBe('normal');
    expect(onError).toHaveBeenCalledTimes(1);
  });

  it('stop() is idempotent', () => {
    const clear = vi.spyOn(globalThis, 'clearInterval');
    watchdog.setShouldPlay(true);
    watchdog.stop();
    watchdog.stop();
    expect(clear).toHaveBeenCalledTimes(1);
    expect(watchdog.status).toBe('normal');
  });

  it('does not check without content', () => {
    const set = vi.spyOn(globalThis, 'setInterval');
    input.hasContent = false;
    watchdog.setShouldPlay(true);
    expect(set).not.toHaveBeenCalled();
    vi.advanceTimersByTime(VideoErrorWatchdog.CHECK_INTERVAL * TICKS_TO_ERROR * 2);
    expect(onError).not.toHaveBeenCalled();
  });

  it('keeps one interval across repeated play requests', () => {
    const set = vi.spyOn(globalThis, 'setInterval');
    watchdog.setShouldPlay(true);
    watchdog.setShouldPlay(true);
    expect(set).toHaveBeenCalledTimes(1);
  });

  it.each<[string, (watchdog: VideoErrorWatchdog) => void, string]>([
    ['markBuffering', (w) => w.markBuffering(), 'buffering'],
    ['markPending', (w) => w.markPending(), 'error-pending'],
    ['markNormal after markBuffering', (w) => (w.markBuffering(), w.markNormal()), 'normal']
  ])('%s sets the status', (_label, act, expected) => {
    act(watchdog);
    expect(watchdog.status).toBe(expected);
  });

  it('lets the error be dismissed until checking starts again', () => {
    watchdog.setShouldPlay(true);
    vi.advanceTimersByTime(VideoErrorWatchdog.CHECK_INTERVAL * TICKS_TO_ERROR);
    expect(watchdog.errorDismissed).toBe(false);
    watchdog.dismissError();
    expect(watchdog.errorDismissed).toBe(true);
    watchdog.setShouldPlay(true);
    expect(watchdog.errorDismissed).toBe(true);
    watchdog.stop();
    watchdog.setShouldPlay(true);
    expect(watchdog.errorDismissed).toBe(false);
  });
});
