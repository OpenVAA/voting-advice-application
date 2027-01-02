<!--@component

# Admin constituency group

The form a constituency group is edited and deleted with.
-->

<script lang="ts">
  import { CollectionEditor } from '#lib/admin/collections/components/index.ts';
  import { CONSTITUENCY_GROUPS } from '#lib/admin/structure/structure.ts';
  import { getAdminContext } from '#lib/contexts/admin/index.ts';
  import type { CollectionEditorReply } from '#lib/admin/collections/components/index.ts';
  import type { PageData } from './$types';

  let { data, form }: { data: PageData; form: CollectionEditorReply } = $props();

  // `t` and `getRoute` are stable references.
  const { t, getRoute } = getAdminContext();
</script>

<CollectionEditor
  collection={CONSTITUENCY_GROUPS}
  {data}
  {form}
  icon="constituency"
  listHref={getRoute.current('AdminAppConstituencies')}
  back={{ href: getRoute.current('AdminAppConstituencies'), label: t('adminApp.structure.constituencies.title') }} />
