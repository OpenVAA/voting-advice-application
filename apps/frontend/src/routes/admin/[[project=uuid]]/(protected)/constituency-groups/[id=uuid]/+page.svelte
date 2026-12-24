<!--@component

# Admin constituency group

The form a constituency group is edited and deleted with.
-->

<script lang="ts">
  import { CollectionEditor } from '#lib/admin/collections/components/index.ts';
  import { CONSTITUENCY_GROUPS } from '#lib/admin/structure/structure.ts';
  import { getAdminContext } from '#lib/contexts/admin/index.ts';
  import type { ActionData, PageData } from './$types';

  let { data, form }: { data: PageData; form: ActionData } = $props();

  // `getRoute` is a stable reference.
  const { getRoute } = getAdminContext();
</script>

<CollectionEditor
  collection={CONSTITUENCY_GROUPS}
  {data}
  {form}
  listHref={getRoute.current('AdminAppConstituencyGroups')} />
