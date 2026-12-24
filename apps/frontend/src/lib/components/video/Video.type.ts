import type { ResolvedVideoContent, VideoStartMode } from '@openvaa/app-shared';
import type { SvelteHTMLElements } from 'svelte/elements';
import type { TrackingEvent, TrackingEventData } from '#lib/contexts/app/tracking/index.ts';
import type { BeforeNavigate } from '$app/navigation';

/**
 * If the `ResolvedVideoContent` properties are not provided, the `video` element will be hidden until these properties are provided.
 */
export type VideoProps = SvelteHTMLElements['div'] &
  Partial<ResolvedVideoContent> &
  OptionalVideoProps &
  VideoStartProps &
  VideoCallbackProps &
  BindableVideoProps;

/**
 * How the project starts and tracks its videos.
 */
export type VideoStartProps = {
  /**
   * How the main video of content without a waiting loop starts: `'autoplay'` starts it muted, `'click'` shows its poster and a play button. @default 'autoplay'
   */
  startMode?: VideoStartMode;
  /**
   * Whether a video's waiting loop may play. When `false`, videos behave as if they had no `waitingSources`. @default true
   */
  waitingLoop?: boolean;
};

/**
 * The host's callbacks, which are given to the component and not to `load`.
 */
export type VideoCallbackProps = {
  /**
   * A callback triggered when the `video` element’s `ended` event is triggered.
   */
  onEnded?: () => void;
  /**
   * A callback triggered when the video tracking event should be sent. Send to `TrackingService.track` to track.
   */
  onTrack?: (event: TrackingEvent<'video'>) => void;
  /**
   * Whether a navigation ends the open video tracking event. A host that keeps the video playing through some navigations returns `false` for them, so one viewing stays one event. @default every navigation ends it
   */
  endTrackingOnNavigate?: (navigation: BeforeNavigate) => boolean;
};

/**
 * Optional video properties.
 */
export type OptionalVideoProps = {
  /**
   * The controls to hide. All are shown if the list is not defined. @default undefined
   */
  hideControls?: Array<VideoControl>;
  /**
   * Whether to automatically try to unmute the video when the user interacts with it. @default true
   */
  autoUnmute?: boolean;
  /**
   * Whether to show captions by default. @default true
   */
  showCaptions?: boolean;
  /**
   * Whether to show the transcript instead of the video by default. @default false
   */
  showTranscript?: boolean;
  /**
   * Whether to skip using the captions' cues. @default true
   */
  skipByCue?: boolean;
  /**
   * The amount in seconds to skip if not using cues. @default 10
   */
  skipAmount?: number;
};

/**
 * Bindable video properties.
 */
export type BindableVideoProps = {
  /**
   * Bindable: Whether the video is at the end (with a small margin)
   */
  atEnd?: boolean;
  /**
   * Bindable: Whether the video or the transcript is visible.
   */
  mode?: VideoMode;
};

/**
 * The actions and icons for the combined play/pause/replay button.
 */
export type PlayButtonAction = 'play' | 'pause' | 'replay';

/**
 * Whether the video or the transcript is visible.
 */
export type VideoMode = 'video' | 'text';

/**
 * The types of video controls to show or hide. `settings` is the button that opens the caption and playback speed settings.
 */
export type VideoControl = 'pause' | 'mute' | 'skip' | 'captions' | 'settings' | 'transcript' | 'fullscreen';

/**
 * The analytics data for a video event: the attributes of the `video` event of the vocabulary, all optional. `duration` is in seconds, `started` tells whether the main video played at any point, `endAt` is a fraction of the duration in [0, 1] or `'end'`, `ended` tells whether the end was reached at any point, `jump` lists the jump steps as `'1,-1,1,'`, `seeked` and `fullscreen` tell whether the visitor moved the seek slider and opened fullscreen, and `toggleTranscript` the toggle values as `'true,false,true,'`.
 */
export type VideoTrackingEventData = TrackingEventData<'video'>;
