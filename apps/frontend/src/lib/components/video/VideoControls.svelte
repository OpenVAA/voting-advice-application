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
- `textTracksHidden`: Whether the captions are hidden.
- `playButtonAction`: The current action of the combined play/pause/replay button.
- `fullscreen`: Whether the player is in fullscreen. The fullscreen button is named and drawn by the action it performs.
- `hideControls`: The controls to hide. All are shown if the list is not defined. Default: `undefined`
- `jumpBackPressed`, `jumpForwardPressed`, `togglePlayPressed`: Whether to highlight the matching button while a tap zone is pressed. Default: `false`
- `onTranscript`, `onCaptions`, `onSettings`, `onJump`, `onTogglePlay`, `onSound`, `onFullscreen`: Called when the matching button is pressed. The settings button opens the caption and playback speed settings and follows the caption button.
- `onSeek`: Called with the time in seconds, within the video, that the seek slider is moved to.
- `onScreenJump`: Called in the capture phase when a tap zone is pressed with `-1`, `0` or `1` for the left, middle or right zone.
- `onTryUnmute`: Called on any press of a tap zone, and before the caption, jump and play buttons' own handlers.
- Any valid attributes of a `<div>` element.

### Usage

```tsx
<VideoControls
  {currentTime}
  {duration}
  atEnd={!!atEnd}
  {muted}
  {textTracksHidden}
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
  import type { VideoControlsProps } from './VideoControls.type';

  let {
    currentTime,
    duration,
    atEnd,
    muted,
    textTracksHidden,
    playButtonAction,
    fullscreen,
    hideControls = undefined,
    jumpBackPressed = false,
    jumpForwardPressed = false,
    togglePlayPressed = false,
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

  /** A dark disc inside a white ring, so each button keeps at least 3:1 against any picture: the ring against dark areas, the disc against light ones. The same treatment as the play button and the loop toggle. In a player narrower than 30rem the buttons shrink to 2.25rem, so the row of eight still fits at 320 px. */
  const OVERLAY_BUTTON_CLASS =
    '@max-[30rem]:min-h-[2.25rem] @max-[30rem]:min-w-[2.25rem] @max-[30rem]:px-0 justify-center rounded-full bg-black/60 ring-2 ring-white shadow-md hover:bg-black/75 active:bg-white active:!text-black focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-black focus-visible:ring-offset-2 focus-visible:ring-offset-black';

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

<div {...concatClass(restProps, '@container absolute top-0 right-0 bottom-0 left-0 flex flex-col')}>
  <!-- Invisible tap zones -->
  <div class="flex grow flex-row justify-stretch">
    <button
      onclick={onTryUnmute}
      onclickcapture={() => onScreenJump(-1)}
      aria-hidden="true"
      tabindex="-1"
      class="duration-sm active:from-neutral w-[33.333%] opacity-20 transition-colors active:bg-gradient-to-r active:to-50%"
      ><span class="sr-only">{t('components.video.jumpBack')}</span></button>
    <button
      onclick={onTryUnmute}
      onclickcapture={() => onScreenJump(0)}
      aria-hidden="true"
      tabindex="-1"
      class="duration-sm active:via-neutral w-[33.333%] grow-1 opacity-20 transition-colors active:bg-gradient-to-r active:from-transparent active:via-50%"
      ><span class="sr-only">{t(`components.video.${playButtonAction}`)}</span></button>
    <button
      onclick={onTryUnmute}
      onclickcapture={() => onScreenJump(1)}
      aria-hidden="true"
      tabindex="-1"
      class="duration-sm active:from-neutral w-[33.333%] opacity-20 transition-colors active:bg-gradient-to-l active:to-50%"
      class:hidden={atEnd}><span class="sr-only">{t('components.video.jumpForward')}</span></button>
  </div>

  <!-- Icon buttons -->
  <div
    class="px-sm flex items-center justify-between pt-4 {!hideControls || hideControls.length === 0
      ? "before:from-neutral before:absolute before:right-0 before:bottom-0 before:left-0 before:h-[4rem] before:bg-gradient-to-t before:from-50% before:opacity-50 before:content-['']"
      : ''}">
    {#if !hideControls?.includes('transcript')}
      <Button
        variant="icon"
        color="white"
        icon="videoOn"
        onclick={onTranscript}
        text={t('components.video.showTranscript')}
        class={OVERLAY_BUTTON_CLASS} />
    {/if}
    {#if !hideControls?.includes('captions')}
      <Button
        variant="icon"
        color="white"
        icon={textTracksHidden ? 'subtitlesOff' : 'subtitlesOn'}
        onclick={() => {
          onTryUnmute();
          onCaptions();
        }}
        text={t(`components.video.${textTracksHidden ? 'showCaptions' : 'hideCaptions'}`)}
        class="relative {OVERLAY_BUTTON_CLASS}" />
    {/if}
    {#if !hideControls?.includes('settings')}
      <Button
        variant="icon"
        color="white"
        icon="settings"
        onclick={onSettings}
        text={t('components.video.settings')}
        data-testid="video-settings-button"
        class="relative {OVERLAY_BUTTON_CLASS}" />
    {/if}
    {#if !hideControls?.includes('skip')}
      <Button
        variant="icon"
        color="white"
        icon="skipPrevious"
        onclick={() => {
          onTryUnmute();
          onJump(-1);
        }}
        text={t('components.video.jumpBack')}
        class="relative {OVERLAY_BUTTON_CLASS} {jumpBackPressed ? PRESSED_CLASS : ''}" />
    {/if}
    {#if !hideControls?.includes('pause')}
      <Button
        variant="icon"
        color="white"
        icon={playButtonAction}
        onclick={() => {
          onTryUnmute();
          onTogglePlay();
        }}
        text={t(`components.video.${playButtonAction}`)}
        class="relative {OVERLAY_BUTTON_CLASS} {togglePlayPressed ? PRESSED_CLASS : ''}" />
    {/if}
    {#if !hideControls?.includes('skip')}
      <Button
        variant="icon"
        color="white"
        icon="skipNext"
        onclick={() => {
          onTryUnmute();
          onJump(1);
        }}
        text={t('components.video.jumpForward')}
        class="relative {OVERLAY_BUTTON_CLASS} {jumpForwardPressed ? PRESSED_CLASS : ''}" />
    {/if}
    {#if !hideControls?.includes('mute')}
      <Button
        variant="icon"
        color="white"
        icon={muted ? 'soundOff' : 'soundOn'}
        onclick={onSound}
        text={t(`components.video.${muted ? 'unmute' : 'mute'}`)}
        class="relative {OVERLAY_BUTTON_CLASS}" />
    {/if}
    {#if !hideControls?.includes('fullscreen')}
      <Button
        variant="icon"
        color="white"
        icon={fullscreen ? 'fullscreenExit' : 'fullscreen'}
        onclick={onFullscreen}
        text={t(`components.video.${fullscreen ? 'exitFullscreen' : 'fullscreen'}`)}
        data-testid="video-fullscreen-button"
        class="relative {OVERLAY_BUTTON_CLASS}" />
    {/if}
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
