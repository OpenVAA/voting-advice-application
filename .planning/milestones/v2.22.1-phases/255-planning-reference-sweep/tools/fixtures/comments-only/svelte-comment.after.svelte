<script lang="ts">
  // The label comes from the parent.
  let { label }: { label: string } = $props();
</script>

<!-- The step line -->
<p class="x">{label} of the flow</p>

<style>
  /* The step colour. */
  .x {
    color: red;
  }
</style>
