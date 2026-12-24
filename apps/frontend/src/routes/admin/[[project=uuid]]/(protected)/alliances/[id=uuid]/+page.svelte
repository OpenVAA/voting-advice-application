<!--@component

# Admin alliance

The form an alliance is edited and deleted with, the parties nominated under it and its own nominations.
-->

<script lang="ts">
  import { CollectionEditor } from '#lib/admin/collections/components/index.ts';
  import { ALLIANCES } from '#lib/admin/entities/entities.ts';
  import { EntityNominations } from '#lib/admin/nominations/components/index.ts';
  import { getAdminContext } from '#lib/contexts/admin/index.ts';
  import { translate } from '#lib/i18n/index.ts';
  import type { LocalizedString } from '@openvaa/app-shared';
  import type { CollectionEditorReply } from '#lib/admin/collections/components/index.ts';
  import type { ActionData, PageData } from './$types';

  let { data, form }: { data: PageData; form: ActionData } = $props();

  /** The answer of the editor's own actions. The nominations' dialogs post theirs apart from the page's `form`. */
  const reply = $derived(form as CollectionEditorReply);

  // `t` and `getRoute` are stable references; `locale` is a reactive accessor and is read as `ctx.locale`.
  const ctx = getAdminContext();
  const { t, getRoute } = ctx;
</script>

{#snippet nominations()}
  {#if data.nominations && data.row}
    <EntityNominations
      data={data.nominations}
      type="alliance"
      name={translate(data.row.name as LocalizedString | null, ctx.locale) || t('adminApp.contestants.noName')}
      confirmed={data.row.confirmed === true} />
  {/if}
{/snippet}

<CollectionEditor
  collection={ALLIANCES}
  {data}
  form={reply}
  listHref={getRoute.current('AdminAppAlliances')}
  referenceHref={(_collection, entityId) =>
    getRoute.current({ route: 'AdminAppContestant', entityType: 'organization', entityId })}>
  {@render nominations()}
</CollectionEditor>
