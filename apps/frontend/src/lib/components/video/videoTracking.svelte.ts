import { stripQueryAndFragment } from '#lib/analytics/stripQueryAndFragment.ts';
import type { TrackingEvent } from '#lib/contexts/app/tracking/index.ts';
import type { VideoTrackingEventData } from './Video.type';

/**
 * The player state a video tracking event is built from, read when the event starts and when it ends.
 */
export type VideoTrackingSnapshot = {
  /** Whether the player has content to play. No event is started without it. */
  hasContent: boolean;
  /** The media URL being played. */
  src: string | undefined;
  /** The playback position in seconds. */
  currentTime: number;
  /** The video's duration in seconds, `NaN` or `Infinity` before it is known. */
  duration: number;
  /** Whether the playback position is at the end. */
  atEnd: boolean;
  /** Whether the sound is off. */
  muted: boolean;
  /** Whether the transcript is shown instead of the video. */
  transcriptVisible: boolean;
  /** Whether captions are shown on the video. */
  captionsShown: boolean;
};

/**
 * The analytics event of one video shown: opened when the video is loaded, added to while it is shown and sent when it ends or is left, whether or not it was started.
 *
 * ```ts
 * const tracking = new VideoTracking(
 *   () => ({ hasContent, src: video?.currentSrc, currentTime, duration, atEnd, muted, transcriptVisible, captionsShown }),
 *   () => onTrack
 * );
 * onMount(() => tracking.start());
 * beforeNavigate(() => tracking.end());
 * ```
 *
 * The player state and the emitter are read through accessors, so the event always records their values at the moment it starts or ends.
 */
export class VideoTracking {
  readonly #read: () => VideoTrackingSnapshot;
  readonly #emit: () => ((event: TrackingEvent<'video'>) => void) | undefined;
  #event: TrackingEvent<'video'> | undefined;

  /**
   * @param read - Returns the current player state.
   * @param emit - Returns the function the finished event is passed to, if any.
   */
  constructor(read: () => VideoTrackingSnapshot, emit: () => ((event: TrackingEvent<'video'>) => void) | undefined) {
    this.#read = read;
    this.#emit = emit;
  }

  /** Open an event with the start fields read now. Has no effect when an event is open or the player has no content. */
  start(): void {
    if (this.#event) return;
    const { hasContent, muted, transcriptVisible, captionsShown } = this.#read();
    if (!hasContent) return;
    this.#event = {
      name: 'video',
      data: {
        startMuted: muted,
        startWithTranscript: transcriptVisible,
        startWithCaptions: captionsShown
      }
    };
  }

  /** Close the open event with the end fields read now and pass it to the emitter. Has no effect when no event is open. */
  end(): void {
    const event = this.#event;
    if (!event) return;
    this.#event = undefined;
    const { src, currentTime, duration, atEnd, muted, transcriptVisible, captionsShown } = this.#read();
    // Before the metadata loads, the element reports a `NaN` duration. The vocabulary accepts only finite numbers, so the duration and the end point are then left out.
    const knownDuration = Number.isFinite(duration) ? duration : undefined;
    let endAt: VideoTrackingEventData['endAt'];
    if (atEnd) endAt = 'end';
    else if (knownDuration !== undefined) endAt = knownDuration !== 0 ? currentTime / knownDuration : 0;
    event.data = {
      ...event.data,
      src: src === undefined ? undefined : stripQueryAndFragment(src),
      duration: knownDuration,
      endAt,
      endMuted: muted,
      endWithTranscript: transcriptVisible,
      endWithCaptions: captionsShown
    };
    this.#emit()?.(event);
  }

  /**
   * Merge data into the open event, opening one first if none is.
   * @param data - The fields to merge, or a function returning them from the event's current data.
   */
  add(
    data: Partial<VideoTrackingEventData> | ((current: VideoTrackingEventData) => Partial<VideoTrackingEventData>)
  ): void {
    this.start();
    const event = this.#event;
    if (!event) return;
    event.data = { ...event.data, ...(typeof data === 'function' ? data(event.data) : data) };
  }
}
