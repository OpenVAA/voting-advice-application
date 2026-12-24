<!--@component

# Video transcript action

The top-bar toggle between the video and its transcript, shown while the layout's video player has content.

### Dynamic component

Accesses `AppContext` and `LayoutContext`.

### Usage

```tsx
<VideoTranscriptAction />
```
-->

<script lang="ts">
  import { Button } from '#lib/components/button/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { getLayoutContext } from '#lib/contexts/layout/index.ts';

  const { t } = getAppContext();
  const { video } = getLayoutContext();
</script>

{#if video.hasContent}
  <Button
    onclick={() => video.player?.toggleTranscript()}
    variant="responsive-icon"
    icon={video.mode === 'video' ? 'videoOn' : 'videoOff'}
    text={video.mode === 'video' ? t('components.video.showTranscript') : t('components.video.showVideo')} />
{/if}
