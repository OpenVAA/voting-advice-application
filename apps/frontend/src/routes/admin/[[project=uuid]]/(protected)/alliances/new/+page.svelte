<!--@component

# Admin new alliance

The form an alliance is created with. A saved one opens on its own page.
-->

<script lang="ts">
  import { CollectionEditor } from '#lib/admin/collections/components/index.ts';
  import { ALLIANCES } from '#lib/admin/entities/entities.ts';
  import { getAdminContext } from '#lib/contexts/admin/index.ts';
  import type { CollectionEditorReply } from '#lib/admin/collections/components/index.ts';
  import type { PageData } from './$types';

  let { data, form }: { data: PageData; form: CollectionEditorReply } = $props();

  // `getRoute` is a stable reference.
  const { getRoute } = getAdminContext();
</script>

<CollectionEditor
  collection={ALLIANCES}
  {data}
  {form}
  listHref={getRoute.current('AdminAppAlliances')}
  createdHref={(id) => getRoute.current({ route: 'AdminAppAlliance', id })} />
