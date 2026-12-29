<!--@component The frame of every page. The page takes the whole width; its content stands in a column of the reading width, except what is marked `wide`, such as a table. -->
<script lang="ts">
  import { bed } from './bed.svelte';
  import type { Snippet } from 'svelte';

  let { title, intro, actions, children }: { title: string; intro?: string; actions?: Snippet; children: Snippet } = $props();
</script>

<div class="page place-{bed.knobs.place} width-{bed.knobs.width} title-{bed.knobs.title}">
  <div class="page-head wide">
    <div class="page-title"><h1 tabindex="-1">{title}</h1>{#if intro}<p>{intro}</p>{/if}</div>
    {#if actions}<div class="page-actions adapts">{@render actions()}</div>{/if}
  </div>
  {@render children()}
</div>
