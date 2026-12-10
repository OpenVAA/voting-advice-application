<!--
@component A rank number, right-aligned in a cell as wide as the largest rank `max`, so every number column has one width however many digits a rank has. Without `n` it is an empty cell of that width.
-->
<script lang="ts">
  let { n, max }: { n?: number; max: number } = $props();
</script>

<span class="grid justify-items-end font-bold tabular-nums" aria-hidden="true">
  <span class="col-start-1 row-start-1">{n ?? ''}</span>
  <span class="invisible col-start-1 row-start-1">{max}</span>
</span>
