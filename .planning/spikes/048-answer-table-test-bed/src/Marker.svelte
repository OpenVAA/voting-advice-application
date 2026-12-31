<!-- A candidate as a small picture: a portrait or initials, coloured by party or by the order of saving. -->
<script lang="ts">
  import { bed } from './bed.svelte';
  import CommentDot from './CommentDot.svelte';
  import type { AnyEntityVariant } from '@openvaa/data';

  /** `commented` adds a dot, for an entity that has written of its answer. */
  let { entity, size = 30, commented = false }: { entity: AnyEntityVariant; size?: number; commented?: boolean } = $props();
  const color = $derived(bed.color(entity.id));
  const portrait = $derived(bed.knobs.picture === 'portrait' ? entity.image?.url : undefined);
  const initials = $derived(entity.name.split(' ').map((w) => w[0]).join(''));
</script>

{#snippet picture()}
<span
  class="marker"
  class:plain={!color}
  class:ring={portrait && color && bed.knobs.ring === 'on'}
  style:--c={color}
  style:--s="{size}px"
  aria-hidden="true">
  {#if portrait}<img src={portrait} alt="" />{:else}{initials}{/if}
</span>
{/snippet}

{#if commented}<span class="dotted">{@render picture()}<CommentDot /></span>{:else}{@render picture()}{/if}

<style>
  .dotted { position: relative; display: inline-flex; flex: none; }
</style>
