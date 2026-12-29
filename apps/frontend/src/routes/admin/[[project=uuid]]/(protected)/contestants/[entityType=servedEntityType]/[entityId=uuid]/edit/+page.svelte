<!--@component

# Admin contestant editor

The form in which every stored field, the image and the answers of a candidate or a party are edited, and the contestant deleted. Back goes to the contestant's page, which holds the accounts and the nominations.
-->

<script lang="ts">
  import { CollectionEditor } from '#lib/admin/collections/components/index.ts';
  import { contestantListHref } from '#lib/admin/contestants/listQuery.ts';
  import { CONTESTANTS } from '#lib/admin/entities/entities.ts';
  import { getAdminContext } from '#lib/contexts/admin/index.ts';
  import type { CollectionEditorReply } from '#lib/admin/collections/components/index.ts';
  import type { PageProps } from './$types';

  let { data, form, params }: Omit<PageProps, 'form'> & { form: CollectionEditorReply } = $props();

  // `t` and `getRoute` are stable references.
  const { t, getRoute } = getAdminContext();
</script>

<CollectionEditor
  collection={CONTESTANTS[params.entityType]}
  {data}
  {form}
  listHref={contestantListHref(getRoute.current('AdminAppContestants'), params.entityType)}
  back={{
    href: getRoute.current({
      route: 'AdminAppContestant',
      entityType: params.entityType,
      entityId: params.entityId
    }),
    label: t('adminApp.entities.backToContestant')
  }} />
