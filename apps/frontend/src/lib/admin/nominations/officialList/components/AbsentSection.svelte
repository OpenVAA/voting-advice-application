<!--@component

# Absent section

The stored nominations that no row of an official list is of. They stay as they are unless some are selected and their confirmation is removed, after a dialog that states how many. The section's id is `official-list-absent`.

### Properties

- `absent`: the nominations, each with its candidate.
- `labels`: the names of what the list was compared with.
- `busy`: whether a comparison or a write is under way.
- `onUnconfirm`: removes the confirmation of the given nominations.
-->

<script lang="ts">
  import { ConfirmDialog } from '#lib/admin/components/dialog/index.ts';
  import { createRowSelection, SelectionBar } from '#lib/admin/components/selection/index.ts';
  import { AdminTable } from '#lib/admin/components/table/index.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { getAdminContext } from '#lib/contexts/admin/index.ts';
  import type { AdminColumn } from '#lib/admin/components/table/index.ts';
  import type { ListComparison } from '../officialList.type';
  import type { AbsentSectionProps } from './AbsentSection.type';

  type AbsentRow = ListComparison['absent'][number];

  let { absent, labels, busy, onUnconfirm }: AbsentSectionProps = $props();

  // `t` and `getRoute` are stable references; `locale` is a reactive accessor and is read as `ctx.locale`.
  const ctx = getAdminContext();
  const { t, getRoute } = ctx;

  const uid = $props.id();
  const headingId = `${uid}-heading`;
  let dialog = $state<ConfirmDialog | undefined>();

  const numberFormat = $derived(new Intl.NumberFormat(ctx.locale));
  const selection = createRowSelection<AbsentRow>({
    rows: () => absent,
    rowId: ({ nomination }) => nomination.id,
    queryKey: () => '',
    label: ({ candidate }) => labels.candidateName(candidate.id),
    selectAllLabel: () => t('adminApp.officialList.selectAll'),
    isSelectable: ({ nomination }) => nomination.confirmed
  });

  const columns: Array<AdminColumn<AbsentRow>> = $derived([
    { id: 'name', header: t('adminApp.officialList.columns.name'), cell: nameCell, rowHeader: true },
    { id: 'nomination', header: t('adminApp.officialList.columns.project'), cell: nominationCell },
    { id: 'state', header: t('adminApp.contestants.columns.confirmed'), cell: stateCell }
  ]);

  async function unconfirm(): Promise<string | void> {
    const refusal = await onUnconfirm(selection.rows);
    if (!refusal) selection.clear();
    return refusal;
  }
</script>

{#snippet nameCell({ candidate }: AbsentRow)}
  <a
    class="link"
    href={getRoute.current({ route: 'AdminAppContestant', entityType: 'candidate', entityId: candidate.id })}>
    {labels.candidateName(candidate.id)}
  </a>
{/snippet}

{#snippet nominationCell({ nomination }: AbsentRow)}
  {[
    nomination.election_symbol,
    labels.valueName(nomination.constituency_id),
    labels.valueName(nomination.organization_id)
  ]
    .filter(Boolean)
    .join(' · ')}
{/snippet}

{#snippet stateCell({ nomination }: AbsentRow)}
  {t(nomination.confirmed ? 'adminApp.contestants.confirmed.yes' : 'adminApp.contestants.confirmed.no')}
{/snippet}

<section
  id="official-list-absent"
  class="gap-md flex flex-col"
  aria-labelledby={headingId}
  data-testid="admin-list-absent">
  <div>
    <h2 id={headingId} tabindex="-1">
      {t('adminApp.officialList.absent.title')} ({numberFormat.format(absent.length)})
    </h2>
    <p>{t(absent.length ? 'adminApp.officialList.absent.hint' : 'adminApp.officialList.absent.none')}</p>
  </div>
  {#if absent.length}
    <p class="sr-only" role="status">{t('adminApp.officialList.selected', { count: selection.rows.length })}</p>
    <SelectionBar
      label={t('adminApp.officialList.absent.title')}
      count={t('adminApp.officialList.selected', { count: selection.rows.length })}
      onClear={selection.rows.length ? selection.clear : undefined}>
      <Button
        type="button"
        icon="close"
        color="warning"
        text={t('adminApp.officialList.absent.unconfirm')}
        disabled={!selection.rows.length || busy}
        disabledReason={selection.rows.length ? undefined : t('adminApp.officialList.selected', { count: 0 })}
        onclick={() => dialog?.openModal()}
        data-testid="admin-list-unconfirm" />
    </SelectionBar>
    <AdminTable
      rows={absent}
      rowId={({ nomination }) => nomination.id}
      {columns}
      caption={t('adminApp.officialList.absent.title')}
      regionLabel={t('adminApp.officialList.absent.title')}
      rowTestId="admin-list-absent-row"
      selection={selection.table} />
  {/if}
</section>

<!-- bind: keep — dialog is a $state single ref; opened by the button above -->
<ConfirmDialog
  bind:this={dialog}
  title={t('adminApp.officialList.absent.unconfirm')}
  confirmLabel={t('adminApp.officialList.absent.unconfirm')}
  destructive
  onConfirm={unconfirm}>
  <p>{t('adminApp.officialList.absent.unconfirmBody', { count: selection.rows.length })}</p>
</ConfirmDialog>
