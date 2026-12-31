<script lang="ts">
  import { getContext } from 'svelte';
  import Today from '../../../../apps/frontend/src/lib/components/button/Button.svelte';
  import New from './ButtonNew.svelte';

  let props = $props();
  const Shown = getContext('side') === 'new' ? New : Today;
</script>

<Shown {...props} />
