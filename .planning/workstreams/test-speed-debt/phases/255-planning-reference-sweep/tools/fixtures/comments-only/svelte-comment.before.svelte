<script lang="ts">
  // Wired in phase 13 (D-21).
  let { label }: { label: string } = $props();
</script>

<!-- Rule from D-22 -->
<p class="x">{label} of the flow</p>

<style>
  /* D-23 */
  .x {
    color: red;
  }
</style>
