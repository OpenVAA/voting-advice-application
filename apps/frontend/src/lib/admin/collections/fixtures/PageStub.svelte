<!--@component
A page for the tests: its title, its actions, its tools as buttons and its content, without the layout an `AdminPage` registers with.
-->

<script lang="ts">
  import type { AdminPageProps } from '#lib/admin/components/page/index.ts';

  let { title, ingress, actions, tools, children }: AdminPageProps = $props();
</script>

<main>
  <h1>{title}</h1>
  {@render ingress?.()}
  {@render actions?.()}
  {#each tools ?? [] as { label, onSelect, testId } (label)}
    <button type="button" onclick={onSelect} data-testid={testId}>{label}</button>
  {/each}
  {@render children?.()}
</main>
