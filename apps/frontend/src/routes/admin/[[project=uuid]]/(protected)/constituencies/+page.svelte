<!--@component

# Admin constituencies

The constituencies of the project, with a search, sortable columns, Add, and the export and import of the electoral structure.
-->

<script lang="ts">
  import { CollectionPage } from '#lib/admin/collections/components/index.ts';
  import { CONSTITUENCIES, STRUCTURE_TRANSFER } from '#lib/admin/structure/structure.ts';
  import { getAdminContext } from '#lib/contexts/admin/index.ts';
  import type { PageData } from './$types';

  let { data }: { data: PageData } = $props();

  // `getRoute` is a stable reference.
  const { getRoute } = getAdminContext();
</script>

<CollectionPage
  collection={CONSTITUENCIES}
  transfer={STRUCTURE_TRANSFER}
  {data}
  newHref={getRoute.current('AdminAppConstituencyNew')}
  rowHref={(id) => getRoute.current({ route: 'AdminAppConstituency', id })} />
