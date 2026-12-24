import { reportCaughtError } from '#lib/clientErrors/reporter.ts';
import { captionError, loadCaptionCues } from './captions/loadCaptionCues';
import { serializeVtt } from './captions/serializeVtt';
import type { ResolvedVideoContent } from '@openvaa/app-shared';
import type { Cue } from './captions/cue.type';

/**
 * The player state a caption load is built from, read when the load starts and when its file arrives.
 */
export type VideoCaptionTrackInput = {
  /** The caption file of the current video, if it has one. */
  captions: ResolvedVideoContent['captions'];
  /** Whether the video has no speech, and so no captions. */
  noSpeech: boolean | undefined;
  /** The token of the player's current load. A file that arrives under another token is dropped. */
  loadToken: number;
};

/**
 * The captions of the current video: the cues parsed from its caption file, and the native `<track>` fed with a WebVTT file generated from them.
 *
 * ```ts
 * const captionTrack = new VideoCaptionTrack(() => ({ captions, noSpeech, loadToken: playback.loadToken }));
 * onMount(() => captionTrack.load());
 * onDestroy(() => captionTrack.clear());
 * ```
 *
 * `cues` and `trackUrl` are reactive: read them off the instance inside a tracking scope.
 */
export class VideoCaptionTrack {
  #cues = $state.raw<Array<Cue>>([]);
  #trackUrl = $state<string | undefined>(undefined);
  readonly #read: () => VideoCaptionTrackInput;
  /** Aborts the caption load in flight. */
  #abort: AbortController | undefined;
  #element: HTMLTrackElement | undefined;

  /**
   * @param read - Returns the current player state.
   */
  constructor(read: () => VideoCaptionTrackInput) {
    this.#read = read;
  }

  /** The parsed cues of the current caption file, empty until it has loaded. */
  get cues(): Array<Cue> {
    return this.#cues;
  }

  /** The blob URL of the WebVTT file generated from `cues`, which feeds the native track. */
  get trackUrl(): string | undefined {
    return this.#trackUrl;
  }

  /** Fetch, parse and show the current caption file. The result is dropped when a newer load has started. */
  load(): void {
    this.clear();
    const { captions, noSpeech, loadToken } = this.#read();
    if (noSpeech || !captions) return;
    const controller = new AbortController();
    this.#abort = controller;
    loadCaptionCues(captions.src, { signal: controller.signal }).then(
      ({ cues, truncated }) => {
        if (controller.signal.aborted || loadToken !== this.#read().loadToken) return;
        if (truncated) reportCaughtError(captionError('CaptionTruncatedError'));
        if (cues.length === 0) reportCaughtError(captionError('CaptionFileEmpty'));
        this.#cues = cues;
        if (cues.length) {
          this.#trackUrl = URL.createObjectURL(new Blob([serializeVtt(cues)], { type: 'text/vtt' }));
        }
      },
      (error: unknown) => {
        if (controller.signal.aborted) return;
        // A failed request or read is a `TypeError` that does not say it was a caption file.
        reportCaughtError(error instanceof TypeError ? captionError('CaptionNetworkError') : error);
      }
    );
  }

  /** Abort the caption load in flight, drop the cues and revoke the native track's blob URL. */
  clear(): void {
    this.#abort?.abort();
    this.#abort = undefined;
    this.#cues = [];
    if (this.#trackUrl) URL.revokeObjectURL(this.#trackUrl);
    this.#trackUrl = undefined;
  }

  /** The attachment of the native `<track>`. It keeps the track `hidden`: the browser loads its cues but draws nothing. */
  attach = (element: HTMLTrackElement): (() => void) => {
    this.#element = element;
    this.setMode('hidden');
    return () => {
      if (this.#element === element) this.#element = undefined;
    };
  };

  /**
   * Set the mode of the native track, if one is attached.
   * @param mode - `'showing'` lets the browser draw the captions, `'hidden'` does not.
   */
  setMode(mode: TextTrackMode): void {
    if (this.#element?.track) this.#element.track.mode = mode;
  }
}
