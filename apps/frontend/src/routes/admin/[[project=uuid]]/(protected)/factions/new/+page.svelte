<!--@component

# Admin new faction

The form a faction is created with. A saved one opens on its own page.
-->

<script lang="ts">
  import { CollectionEditor } from '#lib/admin/collections/components/index.ts';
  import { FACTIONS } from '#lib/admin/entities/entities.ts';
  import { getAdminContext } from '#lib/contexts/admin/index.ts';
  import type { CollectionEditorReply } from '#lib/admin/collections/components/index.ts';
  import type { PageData } from './$types';

  let { data, form }: { data: PageData; form: CollectionEditorReply } = $props();

  // `getRoute` is a stable reference.
  const { getRoute } = getAdminContext();
</script>

<CollectionEditor
  collection={FACTIONS}
  {data}
  {form}
  listHref={getRoute.current('AdminAppFactions')}
  createdHref={(id) => getRoute.current({ route: 'AdminAppFaction', id })} />
