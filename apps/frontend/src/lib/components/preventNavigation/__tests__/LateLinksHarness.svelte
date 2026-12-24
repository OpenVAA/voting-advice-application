<!--
  Test-only harness: calls `register` once during its initialisation, as a component that registers navigation callbacks does.
-->
<script lang="ts">
  const { register }: { register: () => void } = $props();

  // svelte-warning: accepted — a test harness reads its initial props once at init.
  // svelte-ignore state_referenced_locally
  register();
</script>
