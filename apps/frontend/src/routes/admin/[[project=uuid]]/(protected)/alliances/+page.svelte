<!--@component

# Admin alliances

The alliances of the project, with a search, sortable columns, Add, Import and Export.
-->

<script lang="ts">
  import { CollectionPage } from '#lib/admin/collections/components/index.ts';
  import { ALLIANCES } from '#lib/admin/entities/entities.ts';
  import { ENTITY_TRANSFER } from '#lib/admin/entities/entityTransfer.ts';
  import { getAdminContext } from '#lib/contexts/admin/index.ts';
  import type { PageData } from './$types';

  let { data }: { data: PageData } = $props();

  // `getRoute` is a stable reference.
  const { getRoute } = getAdminContext();
</script>

<CollectionPage
  collection={ALLIANCES}
  transfer={ENTITY_TRANSFER}
  {data}
  newHref={getRoute.current('AdminAppAllianceNew')}
  rowHref={(id) => getRoute.current({ route: 'AdminAppAlliance', id })} />
