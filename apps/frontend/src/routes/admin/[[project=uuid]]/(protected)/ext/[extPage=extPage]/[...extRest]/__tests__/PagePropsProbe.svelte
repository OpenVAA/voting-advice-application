<!--
@component A stand-in for a downstream's `Page.svelte` that renders the props it receives as JSON, for the dispatcher page's test.
-->

<script lang="ts">
  import type { AdminExtensionPageProps } from '#lib/extension/types.ts';

  let { data, form, rest }: AdminExtensionPageProps = $props();
</script>

<pre data-testid="probe">{JSON.stringify({ data, form, rest })}</pre>
