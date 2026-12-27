<!--@component

# Admin new election

The form an election is created with. A saved one is added to the list, which then opens.
-->

<script lang="ts">
  import { CollectionEditor } from '#lib/admin/collections/components/index.ts';
  import { ELECTIONS } from '#lib/admin/structure/structure.ts';
  import { getAdminContext } from '#lib/contexts/admin/index.ts';
  import type { CollectionEditorReply } from '#lib/admin/collections/components/index.ts';
  import type { PageData } from './$types';

  let { data, form }: { data: PageData; form: CollectionEditorReply } = $props();

  // `getRoute` is a stable reference.
  const { getRoute } = getAdminContext();
</script>

<CollectionEditor collection={ELECTIONS} {data} {form} listHref={getRoute.current('AdminAppElections')} />
