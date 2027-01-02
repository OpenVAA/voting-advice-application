<!--@component An icon with its text, which leaves the text out where the container is narrow. The text stays as the name and the tooltip. `mode`: `auto` (by the width of the nearest `.adapts`), `icon` or `full`. A button when `onclick` is given. -->
<script lang="ts">
  import { Icon } from '#lib/components/icon/index.ts';
  import type { Snippet } from 'svelte';
  import type { IconName } from '#lib/components/icon/index.ts';

  let { icon, text, tip = text, mode = 'auto', tone = 'quiet', onclick, disabled, children, ...rest }: { icon: IconName; text: string; tip?: string; mode?: string; tone?: 'quiet' | 'primary' | 'warning' | 'main'; onclick?: (e: MouseEvent) => void; disabled?: boolean; children?: Snippet; [key: string]: unknown } = $props();
</script>

<svelte:element
  this={onclick ? 'button' : 'span'}
  role={onclick ? 'button' : undefined}
  class="adaptive {mode} {tone}"
  class:press={onclick}
  title={tip}
  disabled={onclick ? disabled : undefined}
  {onclick}
  {...rest}>
  <Icon name={icon} size="sm" />
  <span class="words">{text}</span>{#if tip !== text}<span class="sr-only">: {tip}</span>{/if}
  {@render children?.()}
</svelte:element>
