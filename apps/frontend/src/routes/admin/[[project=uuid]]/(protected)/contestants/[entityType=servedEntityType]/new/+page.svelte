<!--@component

# Admin new contestant

The form a candidate or a party is created with. A saved one opens in its editor.
-->

<script lang="ts">
  import { CollectionEditor } from '#lib/admin/collections/components/index.ts';
  import { contestantListHref } from '#lib/admin/contestants/listQuery.ts';
  import { CONTESTANTS } from '#lib/admin/entities/entities.ts';
  import { getAdminContext } from '#lib/contexts/admin/index.ts';
  import type { PageProps } from './$types';

  let { data, form, params }: PageProps = $props();

  // `getRoute` is a stable reference.
  const { getRoute } = getAdminContext();
</script>

<CollectionEditor
  collection={CONTESTANTS[params.entityType]}
  {data}
  {form}
  listHref={contestantListHref(getRoute.current('AdminAppContestants'), params.entityType)} />
