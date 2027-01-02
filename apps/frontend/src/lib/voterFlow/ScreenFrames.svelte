<!--@component
Draws a screen within its frames, the outermost first. A frame that two screens share keeps its place, so it stays mounted when the shown view changes from one to the other.

### Properties

- `within`: The frames left to draw, the outermost first.
- `screen`: What is drawn innermost, if anything.
- `data`: The data of the address's loads, handed to each frame and to the screen.
-->

<script lang="ts">
  import ScreenFrames from './ScreenFrames.svelte';
  import type { Frame, Screen } from './screens';

  let {
    within,
    screen: Innermost,
    data
  }: { within: ReadonlyArray<Frame>; screen?: Screen; data: App.PageData } = $props();

  const Outermost = $derived(within[0]);
  const rest = $derived(within.slice(1));
</script>

{#if Outermost}
  <Outermost {data}>
    <ScreenFrames within={rest} screen={Innermost} {data} />
  </Outermost>
{:else if Innermost}
  <Innermost {data} />
{/if}
