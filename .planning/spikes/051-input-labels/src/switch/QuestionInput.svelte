<script lang="ts">
  import { getContext } from 'svelte';
  import Today from '../../../../../apps/frontend/src/lib/components/input/QuestionInput.svelte';
  import Next from '../next/QuestionInput.svelte';

  let { error = $bindable(), ...rest }: any = $props();
  const Shown: any = getContext('version') === 'today' ? Today : Next;
  let field: any = $state();
  export const focus = () => field?.focus();

</script>

<Shown bind:this={field} bind:error {...rest} />
