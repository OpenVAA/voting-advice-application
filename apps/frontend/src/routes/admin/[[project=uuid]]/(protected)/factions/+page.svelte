<!--@component

# Admin factions

The factions of the project, with a search, sortable columns and Add.
-->

<script lang="ts">
  import { CollectionPage } from '#lib/admin/collections/components/index.ts';
  import { FACTIONS } from '#lib/admin/entities/entities.ts';
  import { getAdminContext } from '#lib/contexts/admin/index.ts';
  import type { PageData } from './$types';

  let { data }: { data: PageData } = $props();

  // `getRoute` is a stable reference.
  const { getRoute } = getAdminContext();
</script>

<CollectionPage
  collection={FACTIONS}
  {data}
  newHref={getRoute.current('AdminAppFactionNew')}
  rowHref={(id) => getRoute.current({ route: 'AdminAppFaction', id })} />
