<!--@component The title of every page, with the icon its page has in the menu. Size, spacing and colour are those of `.title-icon` alone. `view`: the page whose icon it takes. Pages that the menu does not name have none. -->
<script lang="ts">
  import { Icon } from '#lib/components/icon/index.ts';
  import { bed } from './bed.svelte';
  import { iconOf } from './pages';
  import type { View } from './knobs';

  let { title, view }: { title: string; view?: View } = $props();
  const icon = $derived(view && iconOf(view));
</script>

<h1 tabindex="-1">{#if icon}<Icon name={icon} class="title-icon {bed.knobs.titleIcon}" />{/if}{title}</h1>
