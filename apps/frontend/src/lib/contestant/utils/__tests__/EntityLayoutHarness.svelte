<!--
  Test-only harness shaped as the entity layout is: it leaves the entity in the cleanup of an `$effect` whose body reads nothing reactive, and renders its page under an `{#if}`. Here the page is an open answer that autosaves as it is typed.

  Props:
    - `onLeave`: called when the layout is torn down, as the layout calls `leaveEntity`.
    - `onText`: called with each text the open answer reports.
-->
<script lang="ts">
  import AutosavedTextHarness from './AutosavedTextHarness.svelte';

  type Props = { onLeave: () => void; onText: (text: string) => void };
  const { onLeave, onText }: Props = $props();

  const ready = $state(true);

  $effect(() => {
    return () => onLeave();
  });
</script>

{#if ready}
  <AutosavedTextHarness {onText} />
{/if}
