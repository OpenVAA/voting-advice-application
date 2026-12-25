<!--@component

# Admin alliance

The form an alliance is edited and deleted with, the parties nominated under it and its own nominations.
-->

<script lang="ts">
  import { CollectionEditor } from '#lib/admin/collections/components/index.ts';
  import { ALLIANCES } from '#lib/admin/entities/entities.ts';
  import { EntityNominations } from '#lib/admin/nominations/components/index.ts';
  import { getAdminContext } from '#lib/contexts/admin/index.ts';
  import type { CollectionEditorReply } from '#lib/admin/collections/components/index.ts';
  import type { ActionData, PageData } from './$types';

  let { data, form }: { data: PageData; form: ActionData } = $props();

  /** The answer of the editor's own actions. The nominations' dialogs post theirs apart from the page's `form`. */
  const reply = $derived(form as CollectionEditorReply);

  // `getRoute` is a stable reference.
  const { getRoute } = getAdminContext();
</script>

<CollectionEditor
  collection={ALLIANCES}
  {data}
  form={reply}
  listHref={getRoute.current('AdminAppAlliances')}
  referenceHref={(_collection, entityId) =>
    getRoute.current({ route: 'AdminAppContestant', entityType: 'organization', entityId })}>
  {#if data.nominations && data.row}
    <EntityNominations data={data.nominations} collection={ALLIANCES} row={data.row} />
  {/if}
</CollectionEditor>
