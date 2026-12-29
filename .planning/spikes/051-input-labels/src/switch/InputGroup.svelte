<script lang="ts">
  import { getContext } from 'svelte';
  import Today from '../../../../../apps/frontend/src/lib/components/input/InputGroup.svelte';
  import Next from '../next/InputGroup.svelte';

  let props: any = $props();
  const Shown: any = getContext('version') === 'today' ? Today : Next;
</script>

<Shown {...props} />
