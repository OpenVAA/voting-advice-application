<!--
@component The controls drawn over a video: three invisible tap zones, a row of icon buttons and a progress bar. Holds no playback state: the player passes its state down and handles the presses.

The tap zones are hidden from assistive technology and left out of the Tab order, because every action they offer is also an icon button.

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
    onScreenJump,
    onTryUnmute,
    ...restProps
  }: VideoControlsProps = $props();

  const { t } = getComponentContext();

  /** A dark disc inside a white ring, so each button keeps at least 3:1 against any picture: the ring against dark areas, the disc against light ones. The same treatment as the play button and the loop toggle. */
  const OVERLAY_BUTTON_CLASS =
    'rounded-full bg-black/60 ring-2 ring-white shadow-md hover:bg-black/75 active:bg-white active:!text-black focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-black focus-visible:ring-offset-2 focus-visible:ring-offset-black';

  /** The look of a button while its tap zone is pressed, the same as the button's own `active` look. */
  const PRESSED_CLASS = '!bg-white !text-black';

  /** Whether `duration` is a usable maximum for the progress bar. */
  let hasDuration = $derived(Number.isFinite(duration) && duration > 0);

  let progressNow = $derived(Math.round(Math.max(0, hasDuration ? Math.min(currentTime, duration) : currentTime)));

  let progressPercent = $derived(!hasDuration ? 0 : atEnd ? 100 : ((100 * currentTime) / duration).toFixed(2));

  /**
   * Format a time in seconds as `m:ss`.
   */
  function formatTime(seconds: number): string {
    const whole = Math.max(0, Math.round(seconds || 0));
    return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
  }
</script>

<div {...concatClass(restProps, 'absolute top-0 right-0 bottom-0 left-0 flex flex-col')}>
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
    class="px-sm flex items-center justify-between py-4 {!hideControls || hideControls.length === 0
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

  <!-- Progress bar -->
  <div
    role="progressbar"
    aria-valuemin={0}
    aria-valuemax={hasDuration ? Math.round(duration) : undefined}
    aria-valuenow={progressNow}
    aria-label={t('components.video.progressLabel')}
    aria-valuetext={hasDuration
      ? t('components.video.progressValue', { elapsed: formatTime(currentTime), total: formatTime(duration) })
      : undefined}
    style:--progress={`${progressPercent}%`}
    class="bg-primary relative h-2 w-[var(--progress)] overflow-hidden rounded-full">
  </div>
</div>
