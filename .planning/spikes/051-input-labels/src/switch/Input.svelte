<script lang="ts">
  import { getContext } from 'svelte';
  import Today from '../../../../../apps/frontend/src/lib/components/input/Input.svelte';
  import Next from '../next/Input.svelte';

  let { value = $bindable(), error = $bindable(), ...rest }: any = $props();
  const Shown: any = getContext('version') === 'today' ? Today : Next;
  let field: any = $state();
  export const focus = () => field?.focus();
  export const checkValidity = () => field?.checkValidity() ?? false;
</script>

<Shown bind:this={field} bind:value bind:error {...rest} />
