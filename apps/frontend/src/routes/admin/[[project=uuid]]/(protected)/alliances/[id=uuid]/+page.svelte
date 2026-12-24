<!--@component

# Admin alliance

The form an alliance is edited and deleted with, and the parties nominated under it.
-->

<script lang="ts">
  import { CollectionEditor } from '#lib/admin/collections/components/index.ts';
  import { ALLIANCES } from '#lib/admin/entities/entities.ts';
  import { getAdminContext } from '#lib/contexts/admin/index.ts';
  import type { ActionData, PageData } from './$types';

  let { data, form }: { data: PageData; form: ActionData } = $props();

  // `getRoute` is a stable reference.
  const { getRoute } = getAdminContext();
</script>

<CollectionEditor
  collection={ALLIANCES}
  {data}
  {form}
  listHref={getRoute.current('AdminAppAlliances')}
  referenceHref={(_collection, entityId) =>
    getRoute.current({ route: 'AdminAppContestant', entityType: 'organization', entityId })} />
