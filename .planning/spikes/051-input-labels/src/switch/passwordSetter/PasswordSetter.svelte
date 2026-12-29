<script lang="ts">
  import { getContext } from 'svelte';
  import Today from '../../../../../../apps/frontend/src/lib/components/passwordSetter/PasswordSetter.svelte';
  import Next from '../../next/passwordSetter/PasswordSetter.svelte';

  let { password = $bindable(''), ...rest }: any = $props();
  const Shown: any = getContext('version') === 'today' ? Today : Next;
  let field: any = $state();
  export const validate = () => field?.validate();
  export const reset = () => field?.reset();
</script>

<Shown bind:this={field} bind:password {...rest} />
