import { afterEach, describe, expect, it, vi } from 'vitest';
import { VideoFullscreen } from './videoFullscreen.svelte';

let teardown: Array<() => void> = [];

afterEach(() => {
  for (const fn of teardown.reverse()) fn();
  teardown = [];
});

/** Give the document a `prop` reading `value` for this test. */
function stubDocument(prop: string, value: unknown): void {
  Object.defineProperty(document, prop, { configurable: true, get: () => value });
  teardown.push(() => Reflect.deleteProperty(document, prop));
}

/** A fullscreen over a box and a video given the listed methods, already listening. */
function setUp({
  requestFullscreen,
  webkitEnterFullscreen,
  captionsHidden = false
}: {
  requestFullscreen?: () => Promise<void>;
  webkitEnterFullscreen?: () => void;
  captionsHidden?: boolean;
} = {}) {
  const box = Object.assign(document.createElement('div'), requestFullscreen && { requestFullscreen });
  const video = Object.assign(document.createElement('video'), webkitEnterFullscreen && { webkitEnterFullscreen });
  const setTrackMode = vi.fn();
  const onEnter = vi.fn();
  const fullscreen = new VideoFullscreen(() => ({ box, video, captionsHidden }), { setTrackMode, onEnter });
  const stop = fullscreen.listen();
  teardown.push(stop);
  return { box, video, setTrackMode, onEnter, fullscreen, stop };
}

describe('VideoFullscreen', () => {
  it('is unavailable where the browser offers neither way', () => {
    stubDocument('fullscreenEnabled', false);
    expect(setUp().fullscreen.available).toBe(false);
  });

  it('prefers the box over the native player', () => {
    stubDocument('fullscreenEnabled', true);
    const requestFullscreen = vi.fn(() => Promise.resolve());
    const webkitEnterFullscreen = vi.fn();
    const { fullscreen } = setUp({ requestFullscreen, webkitEnterFullscreen });
    expect(fullscreen.available).toBe(true);
    fullscreen.toggle();
    expect(requestFullscreen).toHaveBeenCalledTimes(1);
    expect(webkitEnterFullscreen).not.toHaveBeenCalled();
  });

  it('follows the box in and out of fullscreen until it stops listening', () => {
    const { box, fullscreen, onEnter, stop } = setUp();
    stubDocument('fullscreenElement', box);
    document.dispatchEvent(new Event('fullscreenchange'));
    expect(fullscreen.box).toBe(true);
    expect(onEnter).toHaveBeenCalledTimes(1);
    stubDocument('fullscreenElement', null);
    document.dispatchEvent(new Event('fullscreenchange'));
    expect(fullscreen.box).toBe(false);
    expect(onEnter).toHaveBeenCalledTimes(1);
    stop();
    stubDocument('fullscreenElement', box);
    document.dispatchEvent(new Event('fullscreenchange'));
    expect(fullscreen.box).toBe(false);
  });

  it('shows the native track before it opens the native player', () => {
    stubDocument('fullscreenEnabled', false);
    const webkitEnterFullscreen = vi.fn();
    const { fullscreen, setTrackMode } = setUp({ webkitEnterFullscreen });
    expect(fullscreen.available).toBe(true);
    fullscreen.toggle();
    expect(setTrackMode).toHaveBeenCalledWith('showing');
    expect(setTrackMode.mock.invocationCallOrder[0]).toBeLessThan(webkitEnterFullscreen.mock.invocationCallOrder[0]);
  });

  it.each([
    [false, [['showing'], ['hidden']]],
    [true, [['hidden']]]
  ])('with captionsHidden %s, hands the track over while the native player is open', (captionsHidden, modes) => {
    const { video, fullscreen, setTrackMode, onEnter } = setUp({ captionsHidden });
    video.dispatchEvent(new Event('webkitbeginfullscreen'));
    expect(fullscreen.native).toBe(true);
    expect(onEnter).toHaveBeenCalledTimes(1);
    video.dispatchEvent(new Event('webkitendfullscreen'));
    expect(fullscreen.native).toBe(false);
    expect(setTrackMode.mock.calls).toEqual(modes);
  });
});
