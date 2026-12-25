<!--@component
A page for the tests: its title and its content, without the layout an `AdminPage` registers with.
-->

<script lang="ts">
  import type { AdminPageProps } from '#lib/admin/components/page/index.ts';

  let { title, ingress, children }: AdminPageProps = $props();
</script>

<main>
  <h1>{title}</h1>
  {@render ingress?.()}
  {@render children?.()}
</main>
