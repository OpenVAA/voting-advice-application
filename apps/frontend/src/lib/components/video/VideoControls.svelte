<!--
@component The controls drawn over a video: three invisible tap zones, a row of icon buttons and a seek slider. Holds no playback state: the player passes its state down and handles the presses.

The tap zones are hidden from assistive technology and left out of the Tab order, because every action they offer is also an icon button.

In a player narrower than 30rem the buttons shrink from the touch size to 2.25rem, still above the 24 px minimum target size, so that the row fits down to 320 px.

The seek slider is a native range input below the buttons, last in the Tab order. Dragging or tapping it seeks; ArrowLeft and ArrowRight (and ArrowDown and ArrowUp) move 5 seconds, PageDown and PageUp a tenth of the duration, Home to the start and End to the end. It speaks its value as the current time of the total, in `m:ss`, and is disabled until the duration is known.

### Properties

- `currentTime`: The playback position in seconds.
- `duration`: The length of the video in seconds. May be `NaN` or `Infinity` before the metadata has loaded.
- `atEnd`: Whether the video is at the end (with a small margin).
- `muted`: Whether the sound is off.
- `captionsHidden`: Whether the captions are hidden.
- `playButtonAction`: The current action of the combined play/pause/replay button.
- `fullscreen`: Whether the player is in fullscreen. The fullscreen button is named and drawn by the action it performs.
- `hideControls`: The controls to hide. All are shown if the list is not defined. Default: `undefined`
- `pressed`: The button to highlight while the tap zone with the same action is pressed: `'jumpBack'`, `'togglePlay'` or `'jumpForward'`. Default: `undefined`
- `onTranscript`, `onCaptions`, `onSettings`, `onJump`, `onTogglePlay`, `onSound`, `onFullscreen`: Called when the matching button is pressed. The settings button opens the caption and playback speed settings and follows the caption button.
- `onSeek`: Called with the time in seconds, within the video, that the seek slider is moved to.
- `onScreenJump`: Called in the capture phase when a tap zone is pressed with `-1`, `0` or `1` for the left, middle or right zone.
- `onTryUnmute`: Called on any press of a tap zone, and before the caption, jump and play buttons' own handlers.
- Any valid attributes of a `<div>` element.

### Bindable functions

- `focusMainControl`: Moves keyboard focus to the play/pause button, or to the seek slider when that button is hidden.

### Usage

```tsx
<VideoControls
  {currentTime}
  {duration}
  atEnd={!!atEnd}
  {muted}
  {captionsHidden}
  {playButtonAction}
  fullscreen={boxFullscreen}
  onTranscript={() => toggleTranscript(true)}
  onCaptions={() => toggleCaptions()}
  onSettings={() => settingsDialog?.openModal()}
  onJump={jump}
  onTogglePlay={() => togglePlay()}
  onSound={() => toggleSound()}
  onFullscreen={() => toggleFullscreen()}
  onSeek={seek}
  onScreenJump={screenJump}
  onTryUnmute={tryUnmute} />
```
-->

<script lang="ts">
  import { Button } from '#lib/components/button/index.ts';
  import { getComponentContext } from '#lib/contexts/component/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import { OVERLAY_DISC_CLASS, OVERLAY_PRESS_CLASS } from './overlayButton';
  import type { IconName } from '#lib/components/icon/index.ts';
  import type { VideoControl } from './Video.type';
  import type { VideoControlsProps } from './VideoControls.type';

  let {
    currentTime,
    duration,
    atEnd,
    muted,
    captionsHidden,
    playButtonAction,
    fullscreen,
    hideControls = undefined,
    pressed = undefined,
    onTranscript,
    onCaptions,
    onSettings,
    onJump,
    onTogglePlay,
    onSound,
    onFullscreen,
    onSeek,
    onScreenJump,
    onTryUnmute,
    ...restProps
  }: VideoControlsProps = $props();

  const { t } = getComponentContext();

  let root: HTMLDivElement | undefined;

  /**
   * Move keyboard focus to the play/pause button, or to the seek slider when `hideControls` leaves that button out.
   */
  export function focusMainControl(): void {
    const testId = hideControls?.includes('pause') ? 'video-seek' : 'video-toggle-play';
    root?.querySelector<HTMLElement>(`[data-testid="${testId}"]`)?.focus();
  }

  /** In a player narrower than 30rem the buttons shrink to 2.25rem, so the row of eight still fits at 320 px. */
  const OVERLAY_BUTTON_CLASS = `@max-[30rem]:min-h-[2.25rem] @max-[30rem]:min-w-[2.25rem] @max-[30rem]:px-0 justify-center shadow-md ${OVERLAY_DISC_CLASS} ${OVERLAY_PRESS_CLASS}`;

  /** The look of a button while its tap zone is pressed, the same as the button's own `active` look. */
  const PRESSED_CLASS = '!bg-white !text-black';

  /** The seconds an arrow key moves the seek slider. */
  const ARROW_STEP = 5;

  /** The share of the duration Page Up and Page Down move the seek slider. */
  const PAGE_STEP = 0.1;

  /** Whether `duration` is a usable maximum for the seek slider. */
  let hasDuration = $derived(Number.isFinite(duration) && duration > 0);

  /** The seek slider's position: the playback position within the video, or 0 before the duration is known. */
  let position = $derived(hasDuration ? Math.max(0, Math.min(atEnd ? duration : currentTime, duration)) : 0);

  let progressPercent = $derived(hasDuration ? (100 * position) / duration : 0);

  /**
   * Format a time as `m:ss`, rounded down to the second.
   */
  function formatTime(seconds: number): string {
    const whole = Math.floor(seconds);
    return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
  }

  /**
   * The time a seek key moves the slider to, or `undefined` for a key the slider leaves to the browser.
   */
  function keyTarget(key: string): number | undefined {
    switch (key) {
      case 'ArrowRight':
      case 'ArrowUp':
        return position + ARROW_STEP;
      case 'ArrowLeft':
      case 'ArrowDown':
        return position - ARROW_STEP;
      case 'PageUp':
        return position + duration * PAGE_STEP;
      case 'PageDown':
        return position - duration * PAGE_STEP;
      case 'Home':
        return 0;
      case 'End':
        return duration;
    }
  }

  function handleSeekKey(event: KeyboardEvent): void {
    if (!hasDuration) return;
    const target = keyTarget(event.key);
    if (target == null) return;
    event.preventDefault();
    onSeek(Math.max(0, Math.min(target, duration)));
  }
</script>

{#snippet control(
  id: VideoControl,
  icon: IconName,
  text: string,
  onclick: () => void,
  { pressed = false, testId }: { pressed?: boolean; testId?: string } = {}
)}
  {#if !hideControls?.includes(id)}
    <Button
      variant="icon"
      color="white"
      {icon}
      {onclick}
      {text}
      data-testid={testId}
      class="{OVERLAY_BUTTON_CLASS} {pressed ? PRESSED_CLASS : ''}" />
  {/if}
{/snippet}

<!-- bind: keep — single ref to find the controls in -->
<div bind:this={root} {...concatClass(restProps, '@container absolute top-0 right-0 bottom-0 left-0 flex flex-col')}>
  <!-- Invisible tap zones -->
  <div class="flex grow flex-row justify-stretch">
    <button
      onclick={onTryUnmute}
      onclickcapture={() => onScreenJump(-1)}
      aria-hidden="true"
      tabindex="-1"
      class="duration-sm w-[33.333%] opacity-20 transition-colors active:bg-gradient-to-r active:from-black active:to-50%"
      ><span class="sr-only">{t('components.video.jumpBack')}</span></button>
    <button
      onclick={onTryUnmute}
      onclickcapture={() => onScreenJump(0)}
      aria-hidden="true"
      tabindex="-1"
      class="duration-sm w-[33.333%] grow-1 opacity-20 transition-colors active:bg-gradient-to-r active:from-transparent active:via-black active:via-50%"
      ><span class="sr-only">{t(`components.video.${playButtonAction}`)}</span></button>
    <button
      onclick={onTryUnmute}
      onclickcapture={() => onScreenJump(1)}
      aria-hidden="true"
      tabindex="-1"
      class="duration-sm w-[33.333%] opacity-20 transition-colors active:bg-gradient-to-l active:from-black active:to-50%"
      class:hidden={atEnd}><span class="sr-only">{t('components.video.jumpForward')}</span></button>
  </div>

  <!-- Icon buttons, over a gradient that also lies behind the seek slider and so shows whichever buttons are hidden -->
  <div
    class="px-sm flex items-center justify-between pt-4 before:absolute before:right-0 before:bottom-0 before:left-0 before:h-[4rem] before:bg-gradient-to-t before:from-black/65 before:from-70% before:content-['']">
    {@render control('transcript', 'videoOn', t('components.video.showTranscript'), onTranscript)}
    {@render control(
      'captions',
      captionsHidden ? 'subtitlesOff' : 'subtitlesOn',
      t(`components.video.${captionsHidden ? 'showCaptions' : 'hideCaptions'}`),
      () => {
        onTryUnmute();
        onCaptions();
      }
    )}
    {@render control('settings', 'settings', t('components.video.settings'), onSettings, {
      testId: 'video-settings-button'
    })}
    {@render control(
      'skip',
      'skipPrevious',
      t('components.video.jumpBack'),
      () => {
        onTryUnmute();
        onJump(-1);
      },
      { pressed: pressed === 'jumpBack' }
    )}
    {@render control(
      'pause',
      playButtonAction,
      t(`components.video.${playButtonAction}`),
      () => {
        onTryUnmute();
        onTogglePlay();
      },
      { pressed: pressed === 'togglePlay', testId: 'video-toggle-play' }
    )}
    {@render control(
      'skip',
      'skipNext',
      t('components.video.jumpForward'),
      () => {
        onTryUnmute();
        onJump(1);
      },
      { pressed: pressed === 'jumpForward' }
    )}
    {@render control(
      'mute',
      muted ? 'soundOff' : 'soundOn',
      t(`components.video.${muted ? 'unmute' : 'mute'}`),
      onSound
    )}
    {@render control(
      'fullscreen',
      fullscreen ? 'fullscreenExit' : 'fullscreen',
      t(`components.video.${fullscreen ? 'exitFullscreen' : 'fullscreen'}`),
      onFullscreen,
      { testId: 'video-fullscreen-button' }
    )}
  </div>

  <!-- Seek slider -->
  <div class="px-sm">
    <input
      type="range"
      data-testid="video-seek"
      min="0"
      max={hasDuration ? duration : 0}
      step="0.1"
      value={position}
      disabled={!hasDuration}
      aria-label={t('components.video.progressLabel')}
      aria-valuetext={hasDuration
        ? t('components.video.progressValue', { current: formatTime(position), total: formatTime(duration) })
        : undefined}
      oninput={(event) => onSeek(event.currentTarget.valueAsNumber)}
      onkeydown={handleSeekKey}
      style:--progress={`${progressPercent}%`}
      class="video-seek relative block h-24 w-full cursor-pointer appearance-none rounded-full bg-transparent disabled:cursor-default" />
  </div>
</div>

<style>
  /* The slider's thin track, filled in the primary colour up to the position, inside the input's 1.5rem hit area. The track and thumb are vendor pseudo-elements with no utility form. */
  .video-seek::-webkit-slider-runnable-track {
    height: 0.375rem;
    border-radius: 9999px;
    background: linear-gradient(to right, var(--color-primary) var(--progress), rgb(255 255 255 / 0.5) var(--progress));
  }
  .video-seek::-moz-range-track {
    height: 0.375rem;
    border-radius: 9999px;
    background: linear-gradient(to right, var(--color-primary) var(--progress), rgb(255 255 255 / 0.5) var(--progress));
  }

  /* A white disc in a dark ring, so the thumb keeps 3:1 against any picture, as the buttons do. */
  .video-seek::-webkit-slider-thumb {
    appearance: none;
    width: 1rem;
    height: 1rem;
    margin-top: -0.3125rem;
    border-radius: 9999px;
    background: white;
    box-shadow: 0 0 0 2px rgb(0 0 0 / 0.6);
  }
  .video-seek::-moz-range-thumb {
    width: 1rem;
    height: 1rem;
    border: none;
    border-radius: 9999px;
    background: white;
    box-shadow: 0 0 0 2px rgb(0 0 0 / 0.6);
  }
  .video-seek:disabled::-webkit-slider-thumb {
    visibility: hidden;
  }
  .video-seek:disabled::-moz-range-thumb {
    visibility: hidden;
  }

  .video-seek:focus-visible {
    outline: 2px solid white;
    outline-offset: 2px;
    box-shadow: 0 0 0 4px black;
  }
</style>
