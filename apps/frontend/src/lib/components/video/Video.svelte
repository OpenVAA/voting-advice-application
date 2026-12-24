<!--
@component A video player that also includes a switcher between the video and a text transcript. The player also supports a variety of controls that mimic social media video controls.

The player can be initialized without providing any content in which case it will be hidden until the content is provided using the `load` function.

It's best to supply a number of sources, such as `mp4` and `webm` to support different browsers and devices. You also need to supply a `poster` image and `captions`, a WebVTT or SRT file, for accessibility reasons, unless the video is flagged `noSpeech`. With an `aspectRatio` the player keeps that ratio and letterboxes a video of another shape; without one it fills its container and the video covers it, cropped at `alignment`. A text `transcript` is recommended to be supplied, but if it's missing, one will be created from the `captions`.

### Captions

The player fetches the caption file itself, parses it and draws the active cues over the picture. The overlay is hidden from assistive technology and is never a live region: the transcript is the text path to the same words. Cue text is rendered as text, with only `<i>`, `<b>` and `<u>` built as elements, so no markup in a caption file reaches the page. The native `<track>` is fed a WebVTT file generated from the same cues and is kept `hidden`, so the browser draws no captions of its own; it serves the native fullscreen player of an iPhone (see Fullscreen). A caption load belongs to the `load` that started it and is aborted by the next one. A file that cannot be loaded, is truncated or holds no cues is reported to the client error relay and the video plays without captions.

You can hide some of the controls using the `hideControls` property, in which case you should implement the functionality otherwise by binding to the control functions (see below).

The player will try to unmute the video when the user first interacts with it. You can disable this by setting `autoUnmute` to `false`.

### Fullscreen

The fullscreen button in the controls puts the player's own box in fullscreen through the Fullscreen API, so the app's captions, controls and settings stay; the box then fills the screen and letterboxes the video. Where the API is missing but the video has `webkitEnterFullscreen`, as on an iPhone, the button opens the native fullscreen player instead: the native track is set `showing` first when the captions are on, and the app's caption layer hides while the native player is open. When the native player closes, the track returns to `hidden` and the app's captions show again. A refused request is logged at debug level and changes nothing. Where the browser offers neither way, the button is not shown.

### Viewer settings

The settings button in the controls opens `VideoSettings`, where the viewer chooses the caption size, colour and background and the playback speed. A choice applies at once and is kept on the device, in `localStorage`, for every later video; it is never sent to the backend or to analytics. The speed applies to the main video only, never to the waiting loop. When the user agent asks for more contrast (`prefers-contrast: more`), the caption background is solid whatever the stored choice, and the dialog does not offer it. A video without speech offers only the speed.

User choices are held in the in-memory `videoSessionChoices` rune handle for the page session; a page reload starts afresh. The preferences included are `muted`, `captionsHidden` and `transcriptVisible`. Until the user has shown or hidden the captions or the transcript, `showCaptions` and `showTranscript` decide; a `showCaptions` or `showTranscript` given to `load` applies to the video it loads.

### Content properties

If not provided, the `video` element will be hidden until these properties are provided using the `load` function.

- `title`: The title of the video for labelling.
- `titleLang`, `descriptionLang`, `transcriptLang`: Optional languages of the `title`, `description` and `transcript`, set as the `lang` of the elements that carry them, for a text that fell back to another language than the UI's.
- `sources`: The source URLs of the video.
- `captions`: The caption file as an object `{ src, lang }`: its URL and the language of the file itself, resolved from the stored per-locale caption map. The file may be WebVTT or SRT. The overlay's `lang` and the native track's `srclang` are that language, not the UI locale.
- `poster`: The poster image URL for the video.
- `noSpeech`: Optional flag of a video with no speech or meaningful audio. Such a video needs no `captions`: it has no caption control and no text track, and its `description` is the video's accessible description.
- `description`: The text alternative of a `noSpeech` video. It is rendered visually hidden as the video's accessible description, and as plain text in the transcript view when there is no `transcript`.
- `aspectRatio`: Optional aspect ratio of the player's box. The box keeps it, also once the video has loaded, and the video is letterboxed inside it if its own ratio differs. Without it the box fills its container at a height of `min(36rem, 100cqw)` and the video covers it.
- `transcript`: Optional transcript text for the video as a HTML string. If empty, `captions` will be used instead, or the `description` of a `noSpeech` video.
- `waitingSources`: Optional source URLs of a short, silent loop that plays muted while the voter has not yet pressed play.
- `alignment`: Optional part of the video that stays visible when it covers a box without an `aspectRatio`. Default: `center`

### Starting playback

The main video never starts by itself through the `autoplay` attribute: `load` decides how it starts. When the content has `waitingSources`, `waitingLoop` is on, and the voter neither prefers reduced motion nor saves data, the loop plays muted and hidden from assistive technology under a large play button. Otherwise, with `startMode` `'autoplay'` the main video starts muted, and with `'click'` its poster shows with the play button. When the browser refuses to play, the poster and the play button show; a refusal by the autoplay policy is logged at debug level only, and any other failure is reported to the client error relay.

While the loop shows, a toggle in its bottom-left corner pauses and resumes it. Once the voter pauses a loop, every later loop starts paused for the rest of the tab's session, also after a reload.

Pressing the play button starts the main video from the beginning with sound and removes the loop. Focus on the button moves to the controls that replace it. While the button is shown, nothing else starts the main video. Resuming, replaying and the controls' play button keep the voter's mute choice.

### Other properties

- `hideControls`: The controls to hide. All are shown if the list is not defined. Default: `undefined`
- `startMode`: How the main video of content without a waiting loop starts: `'autoplay'` (muted) or `'click'` (poster and play button). Default: `'autoplay'`
- `waitingLoop`: Whether a video's waiting loop may play. Default: `true`
- `autoUnmute`: Whether to automatically try to unmute the video when the user interacts with it. Default: `true`
- `showCaptions`: Whether to show captions by default. Default: `true`
- `showTranscript`: Whether to show the transcript instead of the video by default. Default: `false`
- `skipByCue`: Whether to skip using the captions' cues. Default: `true`
- `skipAmount`: The amount in seconds to skip if not using cues. Default: `10`

### Callbacks

- `onTrack`: A callback triggered when the video tracking event should be sent. Send to `TrackingService.track` to track.
- `endTrackingOnNavigate`: Whether a navigation ends the open tracking event. Default: every navigation does.
- `onEnded`: Forwarded from the `<video>` element.

### Bindable properties

- `atEnd`: Bindable: Whether the video is at the end (with a small margin)
- `mode`: Bindable: Whether the video or the transcript is visible.

### Bindable functions

- `togglePlay`: Toggle video playback or replay.
- `toggleSound`: Toggle sound
- `toggleCaptions`: Show or hide captions.
- `toggleTranscript`:  Toggle transcript visibility.
- `toggleFullscreen`: Enter or leave fullscreen (see Fullscreen).
- `jump`: Skip the video a number of steps based on the caption cues or `skipAmount` if cues are not available. If the video is at the end, a `steps` of `-1` skips to the beginning of the last cue. If `steps` would result in a negative index or one greater than the number of cues, the video will be scrolled to the beginning or the end.
- `gotoAndPlay`: Scroll the video to the given time and play.
- `seek`: Move the video to the given time, clamped to the video, and keep it paused or playing. The controls' seek slider calls it.
- `load`: Change the video contents, i.e. sources, captions, poster and transcript, and optionally other properties.

### Tracking events

- `video`: The video player creates an analytics event for each video shown, whether or not it is started, which combines a number of properties. See the `VideoTrackingEventData` in `Video.type.ts` for a complete description. The event is started and submitted when:
  - the component is created/destroyed
  - when the video shown is changed with `load`
  - when the page's visibility changes to `hidden`.

### Usage

```tsx
<Video
  title="Video title"
  sources={['https://openvaa.org/video.webm', 'https://openvaa.org/video.mp4']}
  captions={{ src: 'https://openvaa.org/video.vtt', lang: 'en' }}
  poster="https://openvaa.org/video.jpg"
  aspectRatio={4/5}
  transcript="<p>Transcript text</p>"/>
```
-->

<script lang="ts">
  import { log } from '@openvaa/app-shared';
  import { onDestroy, onMount, tick, untrack } from 'svelte';
  import { MediaQuery } from 'svelte/reactivity';
  import { fade } from 'svelte/transition';
  import { reportCaughtError, toReportableMediaError } from '#lib/clientErrors/reporter.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { Icon } from '#lib/components/icon/index.ts';
  import { Loading } from '#lib/components/loading/index.ts';
  import { getComponentContext } from '#lib/contexts/component/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import { prefersReducedMotion } from '#lib/utils/motion.ts';
  import { sanitizeHtml } from '#lib/utils/sanitize.ts';
  import { beforeNavigate } from '$app/navigation';
  import { findCueIndex } from './captions/activeCues';
  import { captionError, loadCaptionCues } from './captions/loadCaptionCues';
  import { serializeVtt } from './captions/serializeVtt';
  import { buildTranscriptBlocks } from './captions/transcriptBlocks';
  import {
    loopPausedPreference,
    readVideoViewerPreferences,
    videoSessionChoices,
    writeVideoViewerPreferences
  } from './component-stores.svelte';
  import CueText from './CueText.svelte';
  import VideoCaptions from './VideoCaptions.svelte';
  import VideoControls from './VideoControls.svelte';
  import { VideoErrorWatchdog } from './videoErrorWatchdog.svelte';
  import VideoLoopToggle from './VideoLoopToggle.svelte';
  import { END_EPS, getVideoType, isAtEnd } from './videoMedia';
  import {
    classifyPlayRejection,
    INITIAL_PLAYBACK_STATE,
    loopEnvironmentAllowed,
    readLoopEnvironment,
    showsLoop,
    showsPlayButton,
    transition
  } from './videoPlayback';
  import VideoPlayButton from './VideoPlayButton.svelte';
  import VideoSettings from './VideoSettings.svelte';
  import {
    FITTED_HEIGHT,
    objectPosition,
    pictureRect,
    RATIO_MAX_HEIGHT,
    RATIO_MIN_WIDTH,
    sizingMode
  } from './videoSizing';
  import { VideoTracking } from './videoTracking.svelte';
  import type { ResolvedVideoContent } from '@openvaa/app-shared';
  import type { Cue } from './captions/cue.type';
  import type { OptionalVideoProps, PlayButtonAction, VideoControl, VideoProps } from './Video.type';
  import type { VideoControlsProps } from './VideoControls.type';
  import type { PlaybackEvent, PlaybackState } from './videoPlayback';
  import type { PlaybackRate } from './videoViewerPreferences';

  ////////////////////////////////////////////////////////////////////////////////
  // CONSTANTS
  ////////////////////////////////////////////////////////////////////////////////

  /**
   * The default skip amount
   */
  const DEFAULT_SKIP_AMOUNT = 10;

  ////////////////////////////////////////////////////////////////////////////////
  // PUBLIC PROPERTIES
  ////////////////////////////////////////////////////////////////////////////////

  // Props that are reassigned in load() need $bindable() to allow internal mutation.
  let {
    title = $bindable(undefined),
    titleLang = $bindable(undefined),
    sources = $bindable(undefined),
    captions = $bindable(undefined),
    poster = $bindable(undefined),
    noSpeech = $bindable(undefined),
    description = $bindable(undefined),
    descriptionLang = $bindable(undefined),
    aspectRatio = $bindable(undefined),
    transcript = $bindable<string | undefined>(''),
    transcriptLang = $bindable(undefined),
    waitingSources = $bindable(undefined),
    alignment = $bindable(undefined),
    hideControls = $bindable(undefined),
    startMode = 'autoplay',
    waitingLoop = true,
    autoUnmute = $bindable(true),
    showCaptions = $bindable(true),
    showTranscript = $bindable(false),
    skipByCue = $bindable(true),
    skipAmount = $bindable(DEFAULT_SKIP_AMOUNT),
    endTrackingOnNavigate = () => true,
    onTrack = undefined,
    onEnded = undefined,
    mode = $bindable(undefined),
    atEnd = $bindable(undefined),
    ...restProps
  }: VideoProps = $props();

  ////////////////////////////////////////////////////////////////////
  // Get contexts
  ////////////////////////////////////////////////////////////////////

  const { t } = getComponentContext();

  ////////////////////////////////////////////////////////////////////////////////
  // CONTENT AVAILABLE
  ////////////////////////////////////////////////////////////////////////////////

  let hasContent = $derived(!!title && !!sources?.length && (!!captions || noSpeech === true));

  /**
   * Whether the browser offers a way into fullscreen, read once the player is mounted.
   */
  let canFullscreen = $state(true);

  /**
   * The controls to hide: a `noSpeech` video has no captions to toggle, and a browser may offer no fullscreen.
   */
  let hiddenControls = $derived.by<Array<VideoControl> | undefined>(() => {
    const unavailable = new Array<VideoControl>();
    if (noSpeech) unavailable.push('captions');
    if (!canFullscreen) unavailable.push('fullscreen');
    return unavailable.length ? [...(hideControls ?? []), ...unavailable] : hideControls;
  });

  const uid = $props.id();

  /**
   * The id of the visually hidden element holding a `noSpeech` video's description.
   */
  const descriptionId = `${uid}-description`;

  /**
   * How the box is sized: at the configured `aspectRatio`, or fitted to the container. The video's own dimensions never size it, so nothing shifts when they load.
   */
  let sizing = $derived(sizingMode(aspectRatio));

  ////////////////////////////////////////////////////////////////////////////////
  // CAPTIONS
  ////////////////////////////////////////////////////////////////////////////////

  /**
   * Whether the captions are hidden
   */
  let captionsHidden = $state(videoSessionChoices.current.captionsHidden ?? !showCaptions);

  /**
   * The parsed cues of the current caption file, empty until it has loaded.
   */
  let cues = $state.raw<Array<Cue>>([]);

  /**
   * The blob URL of the WebVTT file generated from `cues`, which feeds the native track.
   */
  let trackUrl = $state<string | undefined>(undefined);

  /**
   * Aborts the caption load in flight.
   */
  let captionsAbort: AbortController | undefined;

  /**
   * The transcript paragraphs built from the cues, used when no transcript is given.
   */
  let transcriptBlocks = $derived(buildTranscriptBlocks(cues));

  /**
   * Fetch, parse and show the current caption file. The result is dropped when a newer load has started.
   */
  function loadCaptions(): void {
    clearCaptions();
    if (noSpeech || !captions) return;
    const { src } = captions;
    const controller = new AbortController();
    captionsAbort = controller;
    const token = playback.loadToken;
    loadCaptionCues(src, { signal: controller.signal }).then(
      (parsed) => {
        if (controller.signal.aborted || token !== playback.loadToken) return;
        if (parsed.truncated) reportCaughtError(captionError('CaptionTruncatedError'));
        if (parsed.cues.length === 0) reportCaughtError(captionError('CaptionFileEmpty'));
        cues = parsed.cues;
        if (parsed.cues.length) {
          trackUrl = URL.createObjectURL(new Blob([serializeVtt(parsed.cues)], { type: 'text/vtt' }));
        }
      },
      (error: unknown) => {
        if (controller.signal.aborted) return;
        // A failed request or read is a `TypeError` that does not say it was a caption file.
        reportCaughtError(error instanceof TypeError ? captionError('CaptionNetworkError') : error);
      }
    );
  }

  /**
   * Abort the caption load in flight, drop the cues and revoke the native track's blob URL.
   */
  function clearCaptions(): void {
    captionsAbort?.abort();
    captionsAbort = undefined;
    cues = [];
    if (trackUrl) URL.revokeObjectURL(trackUrl);
    trackUrl = undefined;
  }

  onMount(() => {
    if (hasContent) loadCaptions();
  });
  onDestroy(clearCaptions);

  /**
   * The native `<track>` of the current caption blob.
   */
  let trackElement: HTMLTrackElement | undefined;

  /**
   * Keep the native track `hidden`: the browser loads its cues but draws nothing.
   */
  function attachTrack(element: HTMLTrackElement): () => void {
    trackElement = element;
    setTrackMode('hidden');
    return () => {
      if (trackElement === element) trackElement = undefined;
    };
  }

  function setTrackMode(mode: TextTrackMode): void {
    if (trackElement?.track) trackElement.track.mode = mode;
  }

  ////////////////////////////////////////////////////////////////////////////////
  // BOUND PROPS OF <video>
  ////////////////////////////////////////////////////////////////////////////////

  let video: HTMLVideoElement | undefined;
  let currentTime = $state(0);

  /**
   * The video's own width divided by its height, once its metadata has loaded.
   */
  let mediaRatio = $state<number | undefined>(undefined);
  let duration = $state<number>(0);
  let muted = $state(true);

  /**
   * Whether the main video is paused, read from the element on its media events. It is not a `bind:paused`, which would call `play()` itself, outside the rejection handling below.
   */
  let boundPaused = $state<boolean>(true);

  function syncPaused(): void {
    boundPaused = video?.paused ?? true;
  }

  /**
   * The waiting-loop `<video>`, while it is rendered.
   */
  let loopVideo = $state<HTMLVideoElement | undefined>(undefined);

  /**
   * Whether the browser asked to save data when the current video was loaded.
   */
  let saveData = $state(false);

  ////////////////////////////////////////////////////////////////////////////////
  // VIEWER SETTINGS
  ////////////////////////////////////////////////////////////////////////////////

  /**
   * The viewer's caption style and playback speed, read from the device and sanitised.
   */
  let viewerPreferences = $derived(readVideoViewerPreferences());

  /**
   * Whether the user agent asks for more contrast. Absent where `matchMedia` is not available.
   */
  const moreContrast = typeof matchMedia === 'function' ? new MediaQuery('(prefers-contrast: more)') : undefined;

  let settingsDialog = $state<VideoSettings | undefined>(undefined);

  /**
   * Apply a playback speed to the main video. The default rate is set as well, because the media's `load()` resets the rate to it. The waiting loop is never touched.
   * @param rate - The speed. Default: the stored one.
   */
  function applyPlaybackRate(rate: PlaybackRate = untrack(() => viewerPreferences.playbackRate)): void {
    if (!video) return;
    video.defaultPlaybackRate = rate;
    video.playbackRate = rate;
  }

  $effect(() => applyPlaybackRate(viewerPreferences.playbackRate));

  ////////////////////////////////////////////////////////////////////////////////
  // PLAYBACK STATE
  ////////////////////////////////////////////////////////////////////////////////

  /**
   * The phase the voter sees and the token of the current load.
   */
  let playback = $state.raw<PlaybackState>(INITIAL_PLAYBACK_STATE);

  /**
   * Whether the current `load()` has finished. The play button is disabled until it has.
   */
  let loadSettled = $state(true);

  function dispatch(event: PlaybackEvent): void {
    const next = transition(playback, event);
    if (next !== playback) playback = next;
  }

  /**
   * Bindable: Whether the video is at the end (with a small margin)
   */
  $effect(() => {
    atEnd = isAtEnd(currentTime, duration);
  });

  /**
   * Whether the main video's time advanced at its last `timeupdate` while it was not paused. WebKit on Linux keeps `readyState` at `HAVE_CURRENT_DATA` while it plays after a seek, so advancing time also counts as playing.
   */
  let progressing = $state(false);

  /**
   * We need a custom `playing` property because the bound one from the video element does not always work.
   * For more criteria, see https://stackoverflow.com/questions/6877403/how-to-tell-if-a-video-element-is-currently-playing
   *
   * The reactive `currentTime` and `boundPaused` are read before the element, which is not reactive: the first read happens before `bind:this` has set it, and a read that stopped at the element would leave the derived with no dependencies, `false` for good.
   */
  let playing = $derived(
    currentTime > 0 && !boundPaused && !!video && !video.ended && (video.readyState > 2 || progressing)
  );

  /** The main video's time at its last `timeupdate` or seek. */
  let lastProgressTime = 0;

  function trackProgress(): void {
    if (!video) return;
    progressing = !video.paused && video.currentTime > lastProgressTime;
    lastProgressTime = video.currentTime;
  }

  function resetProgress(): void {
    progressing = false;
    lastProgressTime = video?.currentTime ?? 0;
  }

  ////////////////////////////////////////////////////////////////////////////////
  // ERROR DETECTION
  ////////////////////////////////////////////////////////////////////////////////

  /**
   * Notices a video that should be playing but is not, and shows an error message when it does.
   */
  const watchdog = new VideoErrorWatchdog(
    () => ({ currentTime, transcriptVisible, hasContent }),
    () => tracking.add({ error: true })
  );

  $effect(() => {
    if (atEnd) watchdog.stop();
  });
  onDestroy(() => watchdog.stop());

  ////////////////////////////////////////////////////////////////////////////////
  // TRANSCRIPT
  ////////////////////////////////////////////////////////////////////////////////

  let transcriptVisible = $state(videoSessionChoices.current.transcriptVisible ?? showTranscript);
  $effect(() => {
    mode = transcriptVisible ? 'text' : 'video';
  });

  ////////////////////////////////////////////////////////////////////////////////
  // CONTROLS
  ////////////////////////////////////////////////////////////////////////////////

  /**
   * The current action of the combined play/pause/replay button.
   */
  let playButtonAction = $derived<PlayButtonAction>(playing ? 'pause' : atEnd ? 'replay' : 'play');

  /**
   * Whether the loading spinner is visible.
   */
  let showsSpinner = $derived(watchdog.status === 'buffering' || watchdog.status === 'error-pending');

  /**
   * The control highlighted because the invisible screen area with the same action was pressed.
   */
  let pressed = $state<VideoControlsProps['pressed']>();

  let controls = $state<VideoControls | undefined>(undefined);

  let pressedTimer: ReturnType<typeof setTimeout> | undefined;

  /**
   * Highlight a control briefly.
   */
  function flash(control: NonNullable<VideoControlsProps['pressed']>): void {
    clearTimeout(pressedTimer);
    pressed = control;
    pressedTimer = setTimeout(() => (pressed = undefined), 125);
  }

  ////////////////////////////////////////////////////////////////////////////////
  // EVENTS
  ////////////////////////////////////////////////////////////////////////////////

  function handleEnded(): void {
    tracking.add({ ended: true });
    onEnded?.();
  }

  ////////////////////////////////////////////////////////////////////////////////
  // TRACKING
  ////////////////////////////////////////////////////////////////////////////////

  /**
   * The analytics event of the current video
   */
  const tracking = new VideoTracking(
    () => ({
      hasContent,
      src: video?.currentSrc,
      currentTime,
      duration,
      atEnd: !!atEnd,
      muted,
      transcriptVisible,
      captionsShown: !noSpeech && !captionsHidden
    }),
    () => onTrack
  );

  beforeNavigate((navigation) => {
    if (endTrackingOnNavigate(navigation)) tracking.end();
  });
  onMount(() => tracking.start());

  ////////////////////////////////////////////////////////////////////////////////
  // FULLSCREEN
  ////////////////////////////////////////////////////////////////////////////////

  /**
   * A video element with the native fullscreen method of WebKit on an iPhone, which the DOM typings do not declare.
   */
  type WebkitFullscreenVideo = HTMLVideoElement & { webkitEnterFullscreen?: () => void };

  let root = $state<HTMLDivElement | undefined>(undefined);

  /**
   * Whether the player's box is the document's fullscreen element.
   */
  let boxFullscreen = $state(false);

  /**
   * Whether the main video is open in an iPhone's native fullscreen player.
   */
  let nativeFullscreen = $state(false);

  let windowWidth = $state(0);
  let windowHeight = $state(0);

  onMount(() => {
    function onFullscreenChange(): void {
      boxFullscreen = !!root && document.fullscreenElement === root;
      if (boxFullscreen) tracking.add({ fullscreen: true });
    }
    canFullscreen =
      (document.fullscreenEnabled && typeof root?.requestFullscreen === 'function') ||
      typeof (video as WebkitFullscreenVideo | undefined)?.webkitEnterFullscreen === 'function';
    document.addEventListener('fullscreenchange', onFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', onFullscreenChange);
  });

  /**
   * The native player draws the captions from the track while it is open, and the app's layer takes them back after.
   */
  $effect(() => {
    const element = video;
    if (!element) return;
    function onBegin(): void {
      nativeFullscreen = true;
      tracking.add({ fullscreen: true });
      if (!captionsHidden) setTrackMode('showing');
    }
    function onEnd(): void {
      nativeFullscreen = false;
      setTrackMode('hidden');
    }
    element.addEventListener('webkitbeginfullscreen', onBegin);
    element.addEventListener('webkitendfullscreen', onEnd);
    return () => {
      element.removeEventListener('webkitbeginfullscreen', onBegin);
      element.removeEventListener('webkitendfullscreen', onEnd);
    };
  });

  /**
   * The ratio of the box the video is letterboxed in: the screen's in box fullscreen, the configured one otherwise.
   */
  let boxRatio = $derived(
    boxFullscreen && windowWidth && windowHeight
      ? windowWidth / windowHeight
      : sizing === 'ratio'
        ? aspectRatio
        : undefined
  );

  ////////////////////////////////////////////////////////////////////////////////
  // CONTROL FUNCTIONS
  ////////////////////////////////////////////////////////////////////////////////

  /**
   * Enter or leave fullscreen: the player's box through the Fullscreen API where it exists, or else the native fullscreen player of an iPhone, which the viewer leaves with its own Done button.
   */
  export function toggleFullscreen(): void {
    if (!root) return;
    if (document.fullscreenEnabled && typeof root.requestFullscreen === 'function') {
      const request = boxFullscreen ? document.exitFullscreen() : root.requestFullscreen();
      request.then(undefined, (error: unknown) => log.debug('The browser refused a fullscreen change', { err: error }));
      return;
    }
    const element: WebkitFullscreenVideo | undefined = video;
    if (typeof element?.webkitEnterFullscreen !== 'function') return;
    // WebKit applies a track mode changed during native fullscreen late (WebKit bug 258116), so the track shows before it opens.
    if (!captionsHidden) setTrackMode('showing');
    element.webkitEnterFullscreen();
  }

  /**
   * On the first interaction, try to unmute the video
   */
  function tryUnmute(): void {
    if (!muted || !autoUnmute || videoSessionChoices.current.muted) return;
    muted = false;
  }

  /**
   * Fired when the invisible jump areas of the screen are pressed. These clicks are treated as jumps only if the video is not paused.
   * @param steps - Passed to `jump`
   */
  function screenJump(steps: number): void {
    if (!playing || steps === 0) {
      togglePlay();
      flash('togglePlay');
      return;
    }
    flash(steps < 0 ? 'jumpBack' : 'jumpForward');
    jump(steps);
  }

  /**
   * Toggle video playback or replay.
   * @param action - The action to perform: `'play'`, `'pause'` or `'replay'`. Default: Toggle between `'play'` and `'pause'`.
   */
  export function togglePlay(action?: PlayButtonAction): void {
    if (action == null) action = playButtonAction;
    switch (action) {
      case 'replay':
        return gotoAndPlay(0);
      case 'pause':
        // Navigation pauses through here while the player stays mounted, so the loop must not keep playing. Its toggle then offers to resume it, but the voter's own choice is left as it was.
        loopVideo?.pause();
        if (playback.phase === 'loop') dispatch({ type: 'toggleLoop' });
        return setPaused(true);
      default:
        return startMain('resume');
    }
  }

  /**
   * Toggle sound
   * @param unmuted - If defined will define whether sounds are unmuted, otherwise sound will be toggled.
   */
  export function toggleSound(unmute?: boolean): void {
    unmute ??= muted;
    muted = !unmute;
    videoSessionChoices.update((p) => ({ ...p, muted }));
  }

  /**
   * Show or hide captions.
   * @param show - If defined will define whether the captions should be shown, otherwise their visibility will be toggled.
   */
  export function toggleCaptions(show?: boolean): void {
    if (noSpeech) return;
    show ??= captionsHidden;
    captionsHidden = !show;
    videoSessionChoices.update((p) => ({ ...p, captionsHidden }));
  }

  /**
   * Toggle transcript visibility.
   * @param show - If defined will define whether the transcript should be shown, otherwise its visibility will be toggled.
   */
  export function toggleTranscript(show?: boolean): void {
    if (!hasContent) return;
    if (show == null) show = !transcriptVisible;
    if (show === transcriptVisible) return;
    transcriptVisible = show;
    setPaused(show || !!atEnd);
    tracking.add((data) => ({
      toggleTranscript: `${data.toggleTranscript ?? ''}${show ? 'true' : 'false'},`
    }));
    videoSessionChoices.update((p) => ({ ...p, transcriptVisible }));
  }

  /**
   * Skip the video a number of steps based on the caption cues or `skipAmount` if cues are not available. If the video is at the end, a `steps` of `-1` skips to the beginning of the last cue. If `steps` would result in a negative index or one greater than the number of cues, the video will be scrolled to the beginning or the end.
   * @param steps - A positive or negative number of steps to skip. If zero, the current cue will be rewound.
   */
  export function jump(steps: number): void {
    if (!video || !hasContent || (steps > 0 && atEnd)) return;
    tracking.add((data) => ({ jump: `${data.jump ?? ''}${steps},` }));
    const effectiveTime = video.currentTime;
    if (!skipByCue || cues.length === 0) {
      gotoAndPlay(effectiveTime + (skipAmount ?? DEFAULT_SKIP_AMOUNT) * steps);
      return;
    }
    const index = (atEnd ? cues.length : findCueIndex(cues, effectiveTime)) + steps;
    const target = index < 0 ? 0 : index >= cues.length ? duration : cues[index].start;
    gotoAndPlay(target);
  }

  /**
   * Scroll the video to the given time and play.
   * @param timepoint
   */
  export function gotoAndPlay(timepoint: number): void {
    if (!video || !hasContent) return;
    // On Safari, a timepoint that is not precise enough sometimes freezes the player. Therefore, we add a tiny fraction to the value.
    // We also need to deduct a small margin from duration, bc otherwise the video will start again
    video.currentTime = Math.max(0, Math.min(timepoint, duration - END_EPS)) + 1e-10;
    setPaused(false);
  }

  /**
   * Move the video to a time, clamped to the video, and keep it paused or playing.
   * @param time - The time in seconds.
   */
  export function seek(time: number): void {
    if (!video || !hasContent) return;
    const target = Math.max(0, Number.isFinite(duration) ? Math.min(time, duration) : time);
    video.currentTime = target;
    currentTime = target;
    tracking.add({ seeked: true });
  }

  /**
   * Try to play or pause the video.
   * @param paused - Whether to pause or play the video.
   */
  function setPaused(paused: boolean): void {
    if (!video || !hasContent) return;
    if (!paused) return startMain('resume');
    video.pause();
    watchdog.setShouldPlay(false);
  }

  /**
   * Start the main video. Every `play()` of the main element goes through here, so that each rejection is handled once.
   * @param source - `'press'` for the central play button, `'auto'` for the start after `load`, `'resume'` for every other path (the controls, `togglePlay`, `jump`, `gotoAndPlay` and closing the transcript).
   */
  function startMain(source: 'auto' | 'press' | 'resume'): void {
    if (!video || !hasContent) return;
    const leavingPrompt = showsPlayButton(playback.phase);
    // While the play button is shown, only pressing it starts the main video.
    if (source === 'resume' && leavingPrompt) return;
    if (source === 'press' && leavingPrompt) {
      const hadFocus = !!root?.contains(document.activeElement);
      // The press is the voter's gesture: the element is unmuted synchronously so that `play()` below starts with sound.
      video.muted = false;
      muted = false;
      tracking.add({ startMuted: false });
      if (showsLoop(playback.phase)) video.currentTime = 0;
      dispatch({ type: 'pressPlay' });
      // The press removes the play button, so its focus goes to the controls that take its place.
      if (hadFocus) tick().then(() => controls?.focusMainControl());
    }
    playMain(source);
  }

  /**
   * Call `play()` on the main element and hand its outcome to the playback state.
   */
  function playMain(source: 'auto' | 'press' | 'resume'): void {
    if (!video) return;
    watchdog.setShouldPlay(true);
    const token = playback.loadToken;
    video.play().then(
      () => {
        dispatch({ type: 'playResolved', token });
        if (token === playback.loadToken) tracking.add({ started: true });
      },
      (error: unknown) => onPlayRejected(error, token, source)
    );
  }

  /**
   * Handle a rejected `play()` of the main element. A refusal by the autoplay policy is expected and only logged; an interrupted call, as from closely repeated pause and play, is ignored; anything else is reported.
   */
  function onPlayRejected(error: unknown, token: number, source: 'auto' | 'press' | 'resume'): void {
    const kind = classifyPlayRejection(error);
    const current = token === playback.loadToken;
    if (kind === 'policy' && source === 'press' && current && video && !video.muted) {
      // The browser refused sound even after the press: play muted instead.
      video.muted = true;
      muted = true;
      tracking.add({ startMuted: true });
      return playMain('auto');
    }
    if (kind === 'policy') log.debug("Video playback was blocked by the browser's autoplay policy");
    else if (kind === 'other') reportCaughtError(error, 'rejection');
    if (kind !== 'abort' && current) watchdog.setShouldPlay(false);
    dispatch({ type: 'playRejected', token, kind });
  }

  /**
   * Handle a rejected `play()` of the waiting loop: the poster and the play button show instead.
   */
  function onLoopRejected(error: unknown, token: number): void {
    const kind = classifyPlayRejection(error);
    if (kind === 'abort') return;
    if (kind === 'policy') log.debug("The video's waiting loop was blocked by the browser's autoplay policy");
    else reportCaughtError(error, 'rejection');
    dispatch({ type: 'loopRejected', token });
  }

  /**
   * Pause or resume the waiting loop, and remember the choice for the tab's session.
   */
  function toggleLoop(): void {
    dispatch({ type: 'toggleLoop' });
    loopPausedPreference.set(playback.phase === 'loop-paused');
  }

  /**
   * Play the waiting loop in the `loop` phase and pause it in `loop-paused`, again after every `load`.
   */
  $effect(() => {
    const element = loopVideo;
    const { phase, loadToken } = playback;
    if (!element) return;
    if (phase === 'loop') element.play().then(undefined, (error: unknown) => onLoopRejected(error, loadToken));
    else if (phase === 'loop-paused') element.pause();
  });

  /**
   * Report a failure of the main video's media by a name derived from its code.
   * @param mediaError - The element's `error`, or `null` when every `<source>` failed.
   */
  function onMediaError(mediaError: MediaError | null | undefined): void {
    watchdog.markPending();
    reportCaughtError(toReportableMediaError(mediaError), 'error');
  }

  /**
   * Change the video contents, i.e. sources, captions, poster and transcript, and optionally other properties.
   * TODO: Consider converting to an init function which is always called, even on first use of the component
   * @returns A `Promise` that resolves to `true` if the `video` element was present.
   */
  export function load(props: ResolvedVideoContent & OptionalVideoProps): Promise<boolean> {
    // Callers load from their own effects. The player's state read and written here must not become their dependencies, or each load would run their effect again.
    return new Promise((resolve) =>
      untrack(() => {
        if (!video) return resolve(false);
        loadSettled = false;
        // End the current video tracking event if it exists
        tracking.end();
        ({
          // Content props
          title,
          titleLang,
          sources,
          captions,
          poster,
          noSpeech,
          description,
          descriptionLang,
          aspectRatio,
          transcript,
          transcriptLang,
          waitingSources,
          alignment,
          // Optional props
          skipAmount,
          skipByCue,
          showTranscript,
          showCaptions,
          autoUnmute,
          hideControls
        } = {
          // Use the current values as defaults for optional props; content props, the transcript included, belong to the loaded video only
          skipAmount,
          skipByCue,
          showTranscript,
          showCaptions,
          autoUnmute,
          hideControls,
          ...props
        });
        // Until the voter shows or hides the captions, the loaded content's `showCaptions` decides.
        if (videoSessionChoices.current.captionsHidden === undefined) captionsHidden = !showCaptions;
        // Likewise for the transcript, which also keeps the main video from starting.
        if (videoSessionChoices.current.transcriptVisible === undefined) transcriptVisible = showTranscript;
        atEnd = false;
        mediaRatio = undefined;
        watchdog.stop();
        const environment = readLoopEnvironment();
        saveData = environment.saveData;
        dispatch({
          type: 'load',
          hasLoop: !!waitingSources?.length,
          loopSetting: waitingLoop,
          loopEnvironmentAllowed: loopEnvironmentAllowed(environment),
          startMode,
          loopPausedBySession: loopPausedPreference.current
        });
        const token = playback.loadToken;
        loadCaptions();
        setTimeout(() => {
          // A newer load has started: it finishes the work and settles the play button.
          if (playback.loadToken !== token) return resolve(true);
          video?.load();
          applyPlaybackRate();
          if (playback.phase === 'starting-main' && !transcriptVisible) startMain('auto');
          // Start a new video tracking event
          tracking.start();
          loadSettled = true;
          resolve(true);
        }, 225);
      })
    );
  }
</script>

<svelte:window bind:innerWidth={windowWidth} bind:innerHeight={windowHeight} />

<!-- select-none and touch-manipulation avoid distracting text selection and gestures on touch devices -->
<div
  bind:this={root}
  data-testid="video"
  {...concatClass(
    restProps,
    `relative select-none touch-manipulation overflow-hidden rounded-b-md sm:rounded-t-md bg-accent ${
      boxFullscreen
        ? 'h-dvh w-screen'
        : sizing === 'ratio'
          ? 'aspect-[var(--video-aspectRatio)]'
          : 'h-[var(--video-fittedHeight)] w-full'
    }`
  )}
  class:hidden={!hasContent}
  style:--video-aspectRatio={aspectRatio}
  style:max-height={sizing === 'ratio' && !boxFullscreen ? RATIO_MAX_HEIGHT : undefined}
  style:width={sizing === 'ratio' && !boxFullscreen ? RATIO_MIN_WIDTH : undefined}
  style:min-width={sizing === 'ratio' && !boxFullscreen ? RATIO_MIN_WIDTH : undefined}
  style:--video-fittedHeight={sizing === 'fitted' ? FITTED_HEIGHT : undefined}>
  <!-- Show video button if transcript visible -->
  {#if !hideControls?.includes('transcript') && transcriptVisible}
    <Button
      variant="icon"
      color="white"
      icon="videoOff"
      onclick={() => toggleTranscript(false)}
      text={t('components.video.showVideo')}
      class="left-sm bg-primary !absolute bottom-4 z-20 rounded-full" />
  {/if}

  <!-- Transcript -->
  <!-- svelte-warning: accepted — a region that scrolls must take focus so a keyboard user can scroll it (WCAG 2.1.1, axe scrollable-region-focusable). -->
  <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
  <div
    role="region"
    tabindex="0"
    aria-label={t('components.video.transcript')}
    class="video-transcript bg-base-300 p-lg leading-lg relative h-full w-full overflow-scroll rounded-md sm:mt-0 sm:h-full"
    class:pb-[4rem]={!hideControls?.includes('transcript')}
    class:hidden={!transcriptVisible}>
    <div class="w-full">
      {#if transcript}
        <div lang={transcriptLang}>{@html sanitizeHtml(transcript)}</div>
      {:else if noSpeech && description}
        <p lang={descriptionLang}>{description}</p>
      {:else}
        {#each transcriptBlocks as block, index (index)}
          <p lang={captions?.lang}><CueText nodes={block} /></p>
        {/each}
      {/if}
    </div>
  </div>

  {#if noSpeech && description}
    <p id={descriptionId} data-testid="video-description" lang={descriptionLang} class="sr-only">{description}</p>
  {/if}

  <!-- Video -->
  <div class="h-full w-full" class:hidden={transcriptVisible}>
    <!-- bind: keep — single ref; two-way DOM video props ($state) -->
    <video
      bind:this={video}
      bind:currentTime
      bind:duration
      bind:muted
      onplay={syncPaused}
      onpause={syncPaused}
      onemptied={() => {
        syncPaused();
        resetProgress();
      }}
      ontimeupdate={trackProgress}
      onseeking={resetProgress}
      oncanplay={() => {
        syncPaused();
        watchdog.markNormal();
      }}
      onplaying={() => {
        syncPaused();
        watchdog.markNormal();
      }}
      onloadedmetadata={() => {
        applyPlaybackRate();
        if (video?.videoWidth && video.videoHeight) mediaRatio = video.videoWidth / video.videoHeight;
      }}
      onwaiting={() => watchdog.markBuffering()}
      onerror={() => onMediaError(video?.error)}
      onended={handleEnded}
      {poster}
      crossorigin="anonymous"
      disablepictureinpicture={true}
      playsinline={true}
      preload={saveData ? 'none' : 'metadata'}
      lang={titleLang}
      aria-label={title}
      aria-describedby={noSpeech && description ? descriptionId : undefined}
      style:object-position={sizing === 'fitted' && !boxFullscreen ? objectPosition(alignment) : undefined}
      class="relative h-full w-full {sizing === 'ratio' || boxFullscreen ? 'object-contain' : 'object-cover'}">
      {#if sources}
        {#each sources as src, i}
          <!-- An error on the last source means that every source failed -->
          <source
            {src}
            type={getVideoType(src)}
            onerror={i === sources.length - 1 ? () => onMediaError(null) : undefined} />
        {/each}
      {/if}

      {#if !noSpeech}
        {#key trackUrl}
          <track
            label={t('components.video.captions')}
            kind="captions"
            srclang={captions?.lang}
            src={trackUrl}
            {@attach attachTrack} />
        {/key}
      {/if}

      <div class="bg-base-100 p-lg text-warning flex items-center text-center">
        {t('components.video.unsupportedWarning')}
      </div>
    </video>

    <!-- The captions, drawn over the picture -->
    {#if !noSpeech && captions && !captionsHidden && !transcriptVisible && !nativeFullscreen && cues.length > 0}
      <VideoCaptions
        {cues}
        {currentTime}
        lang={captions.lang}
        preferences={viewerPreferences}
        prefersMoreContrast={moreContrast?.current ?? false}
        rect={boxRatio && mediaRatio ? pictureRect(boxRatio, mediaRatio) : undefined}
        liftForControls={!showsPlayButton(playback.phase)} />
    {/if}

    <!-- The decorative waiting loop, muted and hidden from assistive technology, over the idle main video -->
    {#if showsLoop(playback.phase) && waitingSources?.length && !transcriptVisible}
      <!-- bind: keep — single ref for play and pause -->
      <video
        bind:this={loopVideo}
        data-testid="video-loop"
        aria-hidden="true"
        tabindex="-1"
        muted
        loop
        playsinline
        preload="auto"
        crossorigin="anonymous"
        {poster}
        style:object-position={objectPosition(alignment)}
        class="absolute inset-0 h-full w-full object-cover">
        {#each waitingSources as src}
          <source {src} type={getVideoType(src)} />
        {/each}
      </video>
      <VideoLoopToggle paused={playback.phase === 'loop-paused'} onToggle={toggleLoop} />
    {/if}

    <!-- The play button over the poster or the waiting loop -->
    {#if showsPlayButton(playback.phase) && !transcriptVisible}
      <VideoPlayButton
        text={t('components.video.playVideo')}
        disabled={!loadSettled}
        onclick={() => startMain('press')} />
    {/if}

    <!-- All controls. These must not overlap. They are drawn over the captions, which ignore pointer events and leave room for them while they show, so a large caption that still reaches them goes behind them. -->
    {#if !showsPlayButton(playback.phase)}
      <VideoControls
        bind:this={controls}
        {currentTime}
        {duration}
        atEnd={!!atEnd}
        {muted}
        {captionsHidden}
        {playButtonAction}
        fullscreen={boxFullscreen}
        hideControls={hiddenControls}
        {pressed}
        onTranscript={() => toggleTranscript(true)}
        onCaptions={() => toggleCaptions()}
        onSettings={() => settingsDialog?.openModal()}
        onJump={jump}
        onTogglePlay={() => togglePlay()}
        onSound={() => toggleSound()}
        onFullscreen={() => toggleFullscreen()}
        onSeek={seek}
        onScreenJump={screenJump}
        onTryUnmute={tryUnmute}
        class="z-20" />
    {/if}

    <!-- Loading spinner. It stays mounted for its fade, so it is hidden from assistive technology while transparent. -->
    <Loading
      inline
      size="md"
      aria-hidden={!showsSpinner}
      class="duration-sm absolute top-[3.1rem] right-[0.8rem] !text-white transition-all
        {showsSpinner ? '' : 'opacity-0'}" />

    <!-- Error message. It comes after the controls at their level, so it lies over their tap zones. -->
    {#if watchdog.status === 'error' && !watchdog.errorDismissed}
      <div
        role="status"
        transition:fade={{ duration: prefersReducedMotion() ? 0 : 150 }}
        class="bg-base-100 py-md text-warning absolute top-[3.1rem] right-[0.8rem] left-[0.8rem] z-20 grid justify-items-center rounded-md px-48">
        <Icon name="warning" />
        <div class="mt-sm text-center">
          {t('components.video.error')}
        </div>
        <Button onclick={() => toggleTranscript(true)} text={t('components.video.showTranscript')} />
        <Button
          variant="icon"
          icon="close"
          text={t('common.close')}
          onclick={() => watchdog.dismissError()}
          class="!absolute end-2 top-2" />
      </div>
    {/if}
  </div>
</div>

<!-- The settings dialog is a modal in the top layer, so it sits outside the player's clipped box. -->
<VideoSettings
  bind:this={settingsDialog}
  preferences={viewerPreferences}
  showCaptionOptions={!noSpeech}
  prefersMoreContrast={moreContrast?.current ?? false}
  onChange={writeVideoViewerPreferences} />

<style lang="postcss">
  @reference "../../../tailwind-theme.css";

  /* The transcript is injected HTML, which takes no class, so its images, figures and headings are styled here. */
  :global(.video-transcript img) {
    @apply my-lg mx-auto max-h-[100cqw] rounded-sm;
  }
  :global(.video-transcript figure img) {
    @apply mb-sm;
  }
  :global(.video-transcript figure) {
    @apply text-secondary mb-lg text-center text-sm;
  }
  :global(.video-transcript figcaption) {
    @apply text-secondary text-center text-sm;
  }

  :global(.video-transcript h1),
  :global(.video-transcript h2),
  :global(.video-transcript h3),
  :global(.video-transcript h4) {
    @apply mb-sm mt-lg text-md text-start;
  }
</style>
