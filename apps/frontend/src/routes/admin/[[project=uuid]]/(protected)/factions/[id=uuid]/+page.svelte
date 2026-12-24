<!--@component

# Admin faction

The form a faction is edited and deleted with.
-->

<script lang="ts">
  import { CollectionEditor } from '#lib/admin/collections/components/index.ts';
  import { FACTIONS } from '#lib/admin/entities/entities.ts';
  import { getAdminContext } from '#lib/contexts/admin/index.ts';
  import type { ActionData, PageData } from './$types';

  let { data, form }: { data: PageData; form: ActionData } = $props();

  // `getRoute` is a stable reference.
  const { getRoute } = getAdminContext();
</script>

<CollectionEditor collection={FACTIONS} {data} {form} listHref={getRoute.current('AdminAppFactions')} />
