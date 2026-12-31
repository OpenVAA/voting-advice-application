<!--@component
The info text of the question category in view, unless its video says it.
-->

<script lang="ts">
  import { useCategory } from './category.svelte';

  const current = useCategory();
</script>

{#if !current.customData?.video && current.category?.info}
  <p class="text-center">{current.category.info}</p>
{/if}
