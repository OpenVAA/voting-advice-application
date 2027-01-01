<!-- The heading of a category, which folds its questions. -->
<script lang="ts">
  import { bed } from './bed.svelte';
  import Chevron from './Chevron.svelte';

  let { id, name }: { id: string; name: string } = $props();
</script>

<h3 class="category">
  <button class="head" aria-expanded={!bed.folded[id]} onclick={() => (bed.folded[id] = !bed.folded[id])}>{name}<Chevron /></button>
</h3>

<style>
  .category { margin: 0; background: var(--color-base-300); border-top: 1px solid var(--color-base-100); }
  .head { display: flex; align-items: center; justify-content: space-between; gap: 8px; width: 100%; min-height: 48px; padding: 8px 12px; font-size: 16px; font-weight: 700; text-align: start; background: none; box-shadow: none; cursor: pointer; }
  .head:focus-visible { outline: 2px solid var(--color-base-content); outline-offset: -2px; }
</style>
