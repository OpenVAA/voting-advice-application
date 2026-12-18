/**
 * Media playback stubs for jsdom component tests.
 *
 * jsdom implements no media playback: `play()` returns `undefined` instead of a promise, `pause()` and `load()` throw "not implemented", and `videoWidth` and `videoHeight` are always 0. A component that starts playback or reads a video's dimensions needs these stubs.
 */

/** Options of {@link stubMediaPlayback}. */
export type StubMediaPlaybackOptions = {
  /** Replaces `HTMLMediaElement.prototype.play`. By default it resolves. */
  play?: (this: HTMLMediaElement) => Promise<void>;
};

/**
 * Replace `play`, `pause` and `load` of `HTMLMediaElement.prototype` with working stubs.
 *
 * @param options - The `play` stub to use instead of one that resolves.
 * @returns A function that puts the original methods back.
 */
export function stubMediaPlayback(options: StubMediaPlaybackOptions = {}): () => void {
  const media = HTMLMediaElement.prototype;
  const original = { play: media.play, pause: media.pause, load: media.load };
  media.play = options.play ?? (() => Promise.resolve());
  media.pause = () => undefined;
  media.load = () => undefined;
  return () => {
    media.play = original.play;
    media.pause = original.pause;
    media.load = original.load;
  };
}

/**
 * Give one video element intrinsic dimensions and announce them with `loadedmetadata`, as a browser does once the metadata has loaded.
 *
 * @param element - The video element.
 * @param width - Its `videoWidth`.
 * @param height - Its `videoHeight`.
 */
export function setVideoDimensions(element: HTMLVideoElement, width: number, height: number): void {
  Object.defineProperty(element, 'videoWidth', { configurable: true, get: () => width });
  Object.defineProperty(element, 'videoHeight', { configurable: true, get: () => height });
  element.dispatchEvent(new Event('loadedmetadata'));
}

/**
 * A `play` stub that rejects as a browser does when it refuses or fails playback.
 *
 * @param name - The `DOMException` name, such as `NotAllowedError` or `NotSupportedError`.
 * @returns A function that returns a promise rejecting with a `DOMException` of that name.
 */
export function rejectWith(name: string): () => Promise<void> {
  return () => Promise.reject(new DOMException(name, name));
}
