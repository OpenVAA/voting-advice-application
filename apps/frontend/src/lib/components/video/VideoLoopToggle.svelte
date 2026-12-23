<!--
@component The control that pauses and resumes a video's waiting loop, separate from the play button that starts the video itself. It sits in the bottom-left corner over the loop.

The button has no visible text: its accessible name and tooltip name the action it performs, "pause" while the loop plays and "resume" while it is paused, and its icon shows the same action.

### Properties

- `paused`: Whether the waiting loop is paused.
- `onToggle`: Called when the button is pressed.
- Any valid attributes of a `Button`, including `class`, except `text`, `icon`, `variant`, `color` and `onclick`.

### Usage

```tsx
<VideoLoopToggle paused={playback.phase === 'loop-paused'} onToggle={toggleLoop} />
```
-->

<script lang="ts">
  import { Button } from '#lib/components/button/index.ts';
  import { getComponentContext } from '#lib/contexts/component/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import type { VideoLoopToggleProps } from './VideoLoopToggle.type';

  let { paused, onToggle, ...restProps }: VideoLoopToggleProps = $props();

  const { t } = getComponentContext();
</script>

<Button
  variant="icon"
  color="white"
  icon={paused ? 'play' : 'pause'}
  text={t(paused ? 'components.video.resumeLoop' : 'components.video.pauseLoop')}
  onclick={onToggle}
  data-testid="video-loop-toggle"
  {...concatClass(
    restProps,
    '!absolute bottom-4 left-4 z-20 rounded-full bg-black/60 ring-2 ring-white shadow-md hover:bg-black/75 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-black focus-visible:ring-offset-2 focus-visible:ring-offset-black'
  )} />
