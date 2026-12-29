<script lang="ts">
  import { setContext } from 'svelte';
  import { bed } from './bed.svelte';
  import type { Snippet } from 'svelte';

  let { version, place, tone, children }: { version: 'new' | 'today'; place?: string; tone: string; children: Snippet } = $props();
  // svelte-ignore state_referenced_locally
  setContext('version', version);
  // svelte-ignore state_referenced_locally
  setContext('place', place);
</script>

<div class="pane" data-version={version} style:background="var(--color-{tone})">
  {#if bed.show === 'both'}<p class="tag-line">{version === 'new' ? 'New' : 'Today'}</p>{/if}
  {#key `${bed.knobs.languages}${bed.knobs.open}`}{@render children()}{/key}
</div>
