import { log } from '@openvaa/app-shared';

/**
 * The player state fullscreen works on, read when it is needed.
 */
export type VideoFullscreenInput = {
  /** The player's own box, once mounted. */
  box: HTMLElement | undefined;
  /** The main `<video>`, once mounted. */
  video: HTMLVideoElement | undefined;
  /** Whether the viewer has hidden the captions. The native player then shows none either. */
  captionsHidden: boolean;
};

/**
 * What the fullscreen changes act on.
 */
export type VideoFullscreenCallbacks = {
  /** Sets the mode of the native caption track, which draws the captions in the native player. */
  setTrackMode: (mode: TextTrackMode) => void;
  /** Called each time the box or the native player enters fullscreen. */
  onEnter: () => void;
};

/**
 * The player's fullscreen: its own box through the Fullscreen API where it exists, or else the native fullscreen player of an iPhone.
 *
 * ```ts
 * const fullscreen = new VideoFullscreen(() => ({ box: root, video, captionsHidden }), {
 *   setTrackMode: (mode) => captionTrack.setMode(mode),
 *   onEnter: () => tracking.add({ fullscreen: true })
 * });
 * onMount(() => fullscreen.listen());
 * ```
 *
 * `available`, `box` and `native` are reactive: read them off the instance inside a tracking scope.
 */
export class VideoFullscreen {
  #available = $state(true);
  #box = $state(false);
  #native = $state(false);
  readonly #read: () => VideoFullscreenInput;
  readonly #callbacks: VideoFullscreenCallbacks;

  /**
   * @param read - Returns the current player state.
   * @param callbacks - What entering and leaving fullscreen acts on.
   */
  constructor(read: () => VideoFullscreenInput, callbacks: VideoFullscreenCallbacks) {
    this.#read = read;
    this.#callbacks = callbacks;
  }

  /** Whether the browser offers a way into fullscreen, read once by `listen`. */
  get available(): boolean {
    return this.#available;
  }

  /** Whether the player's box is the document's fullscreen element. */
  get box(): boolean {
    return this.#box;
  }

  /** Whether the main video is open in an iPhone's native fullscreen player. */
  get native(): boolean {
    return this.#native;
  }

  /**
   * Find out whether fullscreen is available and follow its changes. Call it once the box and the video are mounted.
   * @returns A function that stops following them.
   */
  listen(): () => void {
    const { box, video } = this.#read();
    this.#available = canRequestFullscreen(box) || canEnterNativeFullscreen(video);
    document.addEventListener('fullscreenchange', this.#onBoxChange);
    video?.addEventListener('webkitbeginfullscreen', this.#onNativeBegin);
    video?.addEventListener('webkitendfullscreen', this.#onNativeEnd);
    return () => {
      document.removeEventListener('fullscreenchange', this.#onBoxChange);
      video?.removeEventListener('webkitbeginfullscreen', this.#onNativeBegin);
      video?.removeEventListener('webkitendfullscreen', this.#onNativeEnd);
    };
  }

  /** Enter or leave fullscreen. The viewer leaves the native player with its own Done button. */
  toggle(): void {
    const { box, video, captionsHidden } = this.#read();
    if (canRequestFullscreen(box)) {
      const request = this.#box ? document.exitFullscreen() : box.requestFullscreen();
      request.then(undefined, (error: unknown) => log.debug('The browser refused a fullscreen change', { err: error }));
      return;
    }
    if (!canEnterNativeFullscreen(video)) return;
    // WebKit applies a track mode changed during native fullscreen late (WebKit bug 258116), so the track shows before it opens.
    if (!captionsHidden) this.#callbacks.setTrackMode('showing');
    video.webkitEnterFullscreen();
  }

  #onBoxChange = (): void => {
    const { box } = this.#read();
    this.#box = !!box && document.fullscreenElement === box;
    if (this.#box) this.#callbacks.onEnter();
  };

  /** The native player draws the captions from the track while it is open, and the app's layer takes them back after. */
  #onNativeBegin = (): void => {
    this.#native = true;
    this.#callbacks.onEnter();
    if (!this.#read().captionsHidden) this.#callbacks.setTrackMode('showing');
  };

  #onNativeEnd = (): void => {
    this.#native = false;
    this.#callbacks.setTrackMode('hidden');
  };
}

/**
 * A video element with the native fullscreen method of WebKit on an iPhone, which the DOM typings do not declare.
 */
type WebkitFullscreenVideo = HTMLVideoElement & { webkitEnterFullscreen: () => void };

function canRequestFullscreen(box: HTMLElement | undefined): box is HTMLElement {
  return document.fullscreenEnabled && typeof box?.requestFullscreen === 'function';
}

function canEnterNativeFullscreen(video: HTMLVideoElement | undefined): video is WebkitFullscreenVideo {
  return typeof (video as Partial<WebkitFullscreenVideo> | undefined)?.webkitEnterFullscreen === 'function';
}
