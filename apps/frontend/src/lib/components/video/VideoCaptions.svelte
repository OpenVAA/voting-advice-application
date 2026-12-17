<!--
@component The captions of a video, drawn by the app over the picture. It shows the cues active at the current time: top cues at the top of the picture rectangle, bottom cues at its bottom, lifted above the controls while they show.

The overlay is `aria-hidden` and never a live region: the transcript is the screen-reader path to the same text. It carries the caption file's language, centres its text and ignores pointer events, so the controls under it stay usable.

It reads the media time only, so it follows any playback rate and any seek. Size, colour and background come from the viewer's preferences through `captionStyle`, whose values are all lookups; with `prefersMoreContrast` the background is solid. Cue text is rendered by `CueText`, never as HTML.

### Properties

- `cues`: The parsed cues, sorted by start.
- `currentTime`: The media's current time in seconds.
- `lang`: The language of the caption file.
- `preferences`: The viewer's caption preferences.
- `prefersMoreContrast`: Whether the user agent reports `prefers-contrast: more`. Default: `false`
- `rect`: The picture rectangle inside the video box, in percent of the box. Default: the full box
- `liftForControls`: Whether the controls show, lifting the bottom cues above them. Default: `false`
- Any valid attributes of a `<div>` element.

### Usage

```tsx
<VideoCaptions
  {cues}
  currentTime={video.currentTime}
  lang="fi"
  {preferences}
  rect={pictureRect(boxRatio, mediaRatio)}
  liftForControls={controlsShown} />
```
-->

<script lang="ts">
  import { concatClass } from '#lib/utils/components.ts';
  import { activeCues } from './captions/activeCues';
  import { captionStyle } from './captionStyle';
  import CueText from './CueText.svelte';
  import type { Cue } from './captions/cue.type';
  import type { VideoCaptionsProps } from './VideoCaptions.type';

  /** The bottom inset of the bottom stack while the controls show, clearing the controls row. */
  const LIFT_ABOVE_CONTROLS = '4.5rem';
  /** The bottom inset of the bottom stack while the controls are hidden. */
  const LIFT_AT_REST = '0.75rem';

  let {
    cues,
    currentTime,
    lang,
    preferences,
    prefersMoreContrast = false,
    rect = { left: 0, top: 0, width: 100, height: 100 },
    liftForControls = false,
    ...restProps
  }: VideoCaptionsProps = $props();

  const active = $derived(activeCues(cues, currentTime));
  const topCues = $derived(active.filter((cue) => cue.placement === 'top'));
  const bottomCues = $derived(active.filter((cue) => cue.placement === 'bottom'));
  const style = $derived(captionStyle(preferences, { prefersMoreContrast }));
</script>

{#snippet stack(list: ReadonlyArray<Cue>)}
  {#each list as cue, index (index)}
    <div
      data-testid="video-caption-cue"
      class="px-sm max-w-[90%] rounded-sm py-2 whitespace-pre-line"
      style:font-size={style.fontSize}
      style:color={style.color}
      style:background-color={style.backgroundColor}
      style:text-shadow={style.textShadow}>
      <CueText nodes={cue.nodes} />
    </div>
  {/each}
{/snippet}

<div
  {...concatClass(restProps, 'pointer-events-none absolute z-10 text-center text-lg leading-snug')}
  data-testid="video-captions"
  aria-hidden="true"
  {lang}
  style:left="{rect.left}%"
  style:top="{rect.top}%"
  style:width="{rect.width}%"
  style:height="{rect.height}%"
  style:--video-captions-lift={liftForControls ? LIFT_ABOVE_CONTROLS : LIFT_AT_REST}>
  <div data-testid="video-captions-top" class="gap-xs absolute inset-x-0 top-[3.1rem] flex flex-col items-center">
    {@render stack(topCues)}
  </div>
  <div
    data-testid="video-captions-bottom"
    class="gap-xs absolute inset-x-0 bottom-(--video-captions-lift) flex flex-col items-center transition-[bottom] motion-reduce:transition-none">
    {@render stack(bottomCues)}
  </div>
</div>
