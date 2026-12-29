<script lang="ts">
  import { getContext } from 'svelte';
  import Today from '../../../../../../apps/frontend/src/lib/components/ranking/RankingInput.svelte';
  import Next from '../../next/ranking/RankingInput.svelte';

  let { value = $bindable([]), ...rest }: any = $props();
  const Shown: any = getContext('version') === 'today' ? Today : Next;
  let field: any = $state();
  export const focus = () => field?.focus();
</script>

<Shown bind:this={field} bind:value {...rest} />
