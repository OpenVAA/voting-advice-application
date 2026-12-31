<script lang="ts">
  import { setContext } from 'svelte';
  import type { Snippet } from 'svelte';

  let { side, children }: { side: 'today' | 'new'; children: Snippet } = $props();
  // svelte-ignore state_referenced_locally
  setContext('side', side);
</script>

{@render children()}
