<!--
@component The large round play button centred over a video's poster or waiting loop. Pressing it is the voter's gesture that starts the main video with sound.

The button has no visible text: `text` is its accessible name and tooltip. A disabled button is dimmed.

### Properties

- `text`: The button's accessible name and tooltip.
- `onclick`: Called when the button is pressed.
- Any valid attributes of a `<button>` element, including `class` and `disabled`.

### Usage

```tsx
<VideoPlayButton text={t('components.video.playVideo')} disabled={!loadSettled} onclick={() => startMain('press')} />
```
-->

<script lang="ts">
  import { Icon } from '#lib/components/icon/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import type { VideoPlayButtonProps } from './VideoPlayButton.type';

  let { text, onclick, ...restProps }: VideoPlayButtonProps = $props();
</script>

<button
  type="button"
  data-testid="video-play-button"
  aria-label={text}
  title={text}
  {onclick}
  {...concatClass(
    restProps,
    'absolute inset-0 z-20 m-auto flex h-[4.5rem] w-[4.5rem] items-center justify-center rounded-full bg-black/60 text-white shadow-lg ring-2 ring-white transition-opacity hover:bg-black/75 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-black focus-visible:ring-offset-2 focus-visible:ring-offset-black disabled:cursor-default disabled:opacity-50'
  )}>
  <Icon name="play" size={null} class="h-[3rem] w-[3rem]" />
</button>
