<!--
@component A stand-in for a downstream's `ProjectSelection.svelte` that renders the props it receives as JSON, with the answers of `hrefFor` for two ids, for the Admin navigation's test.
-->

<script lang="ts">
  import type { ProjectSelectionProps } from '#lib/extension/types.ts';

  let { projects, currentProjectId, hrefFor }: ProjectSelectionProps = $props();
</script>

<pre data-testid="selection-probe">{JSON.stringify({
    projects,
    currentProjectId,
    hrefs: { x: hrefFor('x'), current: hrefFor(currentProjectId) }
  })}</pre>
