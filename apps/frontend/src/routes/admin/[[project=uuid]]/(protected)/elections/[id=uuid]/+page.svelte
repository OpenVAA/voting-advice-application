<!--@component

# Admin election

The form an election is edited and deleted with.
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
