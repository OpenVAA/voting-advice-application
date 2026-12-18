/**
 * The loading status of a video. `error-pending` is a media error the player is still waiting to see resolved.
 */
export const VIDEO_BUFFER_STATUSES = ['normal', 'buffering', 'error-pending', 'error'] as const;

/**
 * One of {@link VIDEO_BUFFER_STATUSES}.
 */
export type VideoBufferStatus = (typeof VIDEO_BUFFER_STATUSES)[number];

/**
 * The player state the watchdog reads on each check.
 */
export type VideoErrorWatchdogInput = {
  /** The playback position in seconds. */
  currentTime: number;
  /** Whether the transcript is shown instead of the video. Checking stops when it is. */
  transcriptVisible: boolean;
  /** Whether the player has content to play. Checking does not start without it. */
  hasContent: boolean;
};

/**
 * Notices a video that should be playing but is not.
 *
 * While the video should play, the playback position is checked at a regular interval. When it has not advanced for `ERROR_DELAY`, the status becomes `error` and `onError` is called, once on each check until the position advances again or checking stops.
 *
 * ```ts
 * const watchdog = new VideoErrorWatchdog(
 *   () => ({ currentTime, transcriptVisible, hasContent }),
 *   () => tracking.add({ error: true })
 * );
 * onDestroy(() => watchdog.stop());
 * ```
 *
 * `status` and `errorDismissed` are reactive: read them off the instance inside a tracking scope.
 */
export class VideoErrorWatchdog {
  /** How long the position may stay still while the video should play before it is an error, in milliseconds. */
  static readonly ERROR_DELAY = 4_000;
  /** How often the position is checked, in milliseconds. */
  static readonly CHECK_INTERVAL = 1_005;

  #status = $state<VideoBufferStatus>('normal');
  #errorDismissed = $state(false);
  readonly #read: () => VideoErrorWatchdogInput;
  readonly #onError: () => void;
  #interval: ReturnType<typeof setInterval> | undefined;
  #shouldPlay = false;
  /** The wall-clock time and the playback position at the last check where the position had advanced, or when checking started. */
  #lastPlaying = { time: -1, videoTime: -1 };

  /**
   * @param read - Returns the current player state.
   * @param onError - Called on each check that finds the video stalled.
   */
  constructor(read: () => VideoErrorWatchdogInput, onError: () => void) {
    this.#read = read;
    this.#onError = onError;
  }

  /** The current loading status. */
  get status(): VideoBufferStatus {
    return this.#status;
  }

  /** Whether the voter has dismissed the error message since checking last started. */
  get errorDismissed(): boolean {
    return this.#errorDismissed;
  }

  /**
   * Set whether the video should be playing now. `true` starts checking if it has not started and the player has content; `false` stops it.
   * @param value - Whether the video should be playing.
   */
  setShouldPlay(value: boolean): void {
    if (!value || !this.#read().hasContent) {
      this.stop();
      return;
    }
    if (this.#interval === undefined) this.#start();
    this.#shouldPlay = true;
  }

  /** Mark the video as buffering, as on the media `waiting` event. */
  markBuffering(): void {
    this.#status = 'buffering';
  }

  /** Mark a media error that may still resolve, as on the media `error` event. */
  markPending(): void {
    this.#status = 'error-pending';
  }

  /** Mark the video as loading normally, as on the media `canplay` and `playing` events. */
  markNormal(): void {
    this.#status = 'normal';
  }

  /** Hide the error message until checking starts again. */
  dismissError(): void {
    this.#errorDismissed = true;
  }

  /** Stop checking and return to the normal status. Safe to call when not checking. */
  stop(): void {
    if (this.#interval !== undefined) clearInterval(this.#interval);
    this.#interval = undefined;
    this.#status = 'normal';
    this.#shouldPlay = false;
  }

  #start(): void {
    this.stop();
    this.#errorDismissed = false;
    this.#lastPlaying = { time: Date.now(), videoTime: this.#read().currentTime };
    this.#interval = setInterval(this.#check, VideoErrorWatchdog.CHECK_INTERVAL);
  }

  #check = (): void => {
    const { currentTime, transcriptVisible } = this.#read();
    if (transcriptVisible) {
      this.stop();
      return;
    }
    // The `playing` state is not reliable in every browser, so only an advancing position counts as playing.
    if (currentTime !== this.#lastPlaying.videoTime) this.#lastPlaying = { time: Date.now(), videoTime: currentTime };
    if (!this.#shouldPlay || Date.now() - this.#lastPlaying.time < VideoErrorWatchdog.ERROR_DELAY) {
      this.#status = 'normal';
      return;
    }
    this.#status = 'error';
    this.#onError();
  };
}
