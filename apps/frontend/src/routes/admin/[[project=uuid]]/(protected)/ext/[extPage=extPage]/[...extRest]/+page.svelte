<!--@component

# The dispatcher of a downstream's Admin pages

Renders the page registered under the URL's page name with what its `load` answered (`data`), what its last action answered (`form`) and the path after the page (`rest`). The pages come from the registry the admin-extension Vite plugin builds from the overlay's `admin/pages/`; a page is looked up as an own key of that registry, which has no prototype.
-->

<script lang="ts">
  import { pages } from 'virtual:openvaa/admin-extension';
  import { page } from '$app/state';
  import type { PageProps } from './$types';

  let { data, form }: PageProps = $props();

  const Page = $derived(Object.hasOwn(pages, page.params.extPage ?? '') ? pages[page.params.extPage ?? ''] : undefined);
  const rest = $derived((page.params.extRest ?? '').split('/').filter(Boolean));
</script>

{#if Page}
  <Page data={data.ext ?? {}} form={form ?? null} {rest} />
{/if}
