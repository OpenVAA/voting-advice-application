<!--@component

# List section

The rows of an official list that share a state, with what can be done about them: accept likely candidates, choose one, or confirm, correct and add nominations, all of them or the selected ones, after a confirmation that states how many.

### Properties

- `status`: the state the rows have in common. The section's id is `official-list-` and the state.
- `rows`: the rows.
- `labels`: the names of what the list was compared with.
- `choices`: what was chosen, by the row's index in the list.
- `busy`: whether a comparison or a write is under way.
- `onChoose`: called with the choices for rows and the first one's place in the section.
- `onPick`: called to open the choice among all candidates, with the row and its place in the section.
- `onWrite`: writes the given rows.
-->

<script lang="ts">
  import { ConfirmDialog } from '#lib/admin/components/dialog/index.ts';
  import { createRowSelection, SelectionBar } from '#lib/admin/components/selection/index.ts';
  import { AdminTable } from '#lib/admin/components/table/index.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { getAdminContext } from '#lib/contexts/admin/index.ts';
  import { isWritable, namePartsOf, partyWaits, strongSuggestionOf, waitsForParty } from '../compareList';
  import { rowNameOf } from '../listLabels';
  import type { AdminColumn } from '#lib/admin/components/table/index.ts';
  import type { IconName } from '#lib/components/icon/index.ts';
  import type { TranslationKey } from '#types/index.ts';
  import type { ComparedRow, RowDifference, RowStatus } from '../officialList.type';
  import type { ListSectionProps } from './ListSection.type';

  let { status, rows, labels, choices, busy, onChoose, onPick, onWrite }: ListSectionProps = $props();

  // `t` and `getRoute` are stable references; `locale` is a reactive accessor and is read as `ctx.locale`.
  const ctx = getAdminContext();
  const { t, getRoute } = ctx;

  /** How many rows are shown before more are asked for. */
  const STEP = 50;

  /** What the rows of a state are written as. */
  const ACTIONS: Partial<Record<RowStatus, { icon: IconName; button: TranslationKey; body: TranslationKey }>> = {
    confirmable: {
      icon: 'check',
      button: 'adminApp.officialList.actions.confirm',
      body: 'adminApp.officialList.actions.confirmBody'
    },
    differs: {
      icon: 'create',
      button: 'adminApp.officialList.actions.correct',
      body: 'adminApp.officialList.actions.correctBody'
    },
    not_nominated: {
      icon: 'add',
      button: 'adminApp.officialList.actions.add',
      body: 'adminApp.officialList.actions.addBody'
    }
  };

  const uid = $props.id();
  const headingId = `${uid}-heading`;
  let shown = $state(STEP);
  let dialog = $state<ConfirmDialog | undefined>();

  const numberFormat = $derived(new Intl.NumberFormat(ctx.locale));
  const action = $derived(ACTIONS[status]);
  const writable = $derived(rows.filter(isWritable));
  const selection = createRowSelection<ComparedRow>({
    rows: () => rows,
    rowId: ({ row }) => String(row.index),
    queryKey: () => status,
    label: rowName,
    selectAllLabel: () => t('adminApp.officialList.selectAll'),
    isSelectable: isWritable
  });
  const chosen = $derived(selection.rows.length ? selection.rows : writable);
  const creates = $derived(chosen.filter(({ create }) => create).length);
  const strong = $derived(
    rows.flatMap((compared) => {
      const candidateId = strongSuggestionOf(compared);
      return candidateId ? [[compared.row.index, { candidateId }] as const] : [];
    })
  );

  const columns: Array<AdminColumn<ComparedRow>> = $derived([
    { id: 'name', header: t('adminApp.officialList.columns.name'), cell: nameCell, rowHeader: true },
    { id: 'listed', header: t('adminApp.officialList.columns.listed'), cell: listedCell },
    { id: 'project', header: t('adminApp.officialList.columns.project'), cell: projectCell }
  ]);

  function rowName({ row }: ComparedRow): string {
    return rowNameOf(row, t);
  }

  function differenceText({ nomination, target }: ComparedRow, difference: RowDifference): string {
    const none = t('adminApp.officialList.differences.none');
    const [now, listed] = {
      constituency: [labels.valueName(nomination?.constituency_id), labels.valueName(target?.constituencyId)],
      party: [labels.valueName(nomination?.organization_id), labels.valueName(target?.organizationId)],
      symbol: [nomination?.election_symbol, target?.symbol]
    }[difference];
    return t(`adminApp.officialList.differences.${difference}`, { now: now || none, listed: listed || none });
  }
</script>

{#snippet nameCell(compared: ComparedRow)}
  {rowName(compared)}
  <span class="small-info block">{t('adminApp.officialList.rowNumber', { row: compared.row.index + 1 })}</span>
{/snippet}

{#snippet listedCell({ row }: ComparedRow)}
  {[row.symbol, row.constituency, row.party].filter(Boolean).join(' · ') || '–'}
{/snippet}

{#snippet candidateLink(id: string)}
  <a class="link" href={getRoute.current({ route: 'AdminAppContestant', entityType: 'candidate', entityId: id })}>
    {labels.candidateName(id)}
  </a>
{/snippet}

{#snippet projectCell(compared: ComparedRow)}
  <div class="gap-xs flex flex-col items-start">
    {#if compared.candidate}
      <div>{@render candidateLink(compared.candidate.id)}</div>
      {#if compared.otherName}
        <span class="small-info">{t('adminApp.officialList.otherName')}</span>
      {/if}
    {:else if compared.create}
      {@const { first_name, last_name } = namePartsOf(compared.row)}
      <span>{t('adminApp.officialList.choose.willCreate', { name: `${first_name} ${last_name}`.trim() })}</span>
    {/if}
    {#each compared.differences as difference (difference)}
      <span data-testid="admin-list-difference">{differenceText(compared, difference)}</span>
    {/each}
    {#if waitsForParty(compared) || partyWaits(compared)}
      <span data-testid="admin-list-waiting">
        {t(`adminApp.officialList.${waitsForParty(compared) ? 'waitingForParty' : 'partyWaiting'}`)}
        <a class="link" href={getRoute.current('AdminAppPendingTasks')}>{t('adminApp.pendingTasks.title')}</a>
      </span>
    {/if}
    {#each compared.unknownValues as field (field)}
      <span>{t(`adminApp.officialList.unknownValue.${field}`)}</span>
    {/each}
    {#each compared.suggestions as { candidateId } (candidateId)}
      <div class="gap-sm flex flex-wrap items-center" data-testid="admin-list-suggestion">
        <span>
          {@render candidateLink(candidateId)}
          <span class="small-info block">
            {labels.nominationLine(candidateId) || t('adminApp.officialList.notNominated')}
          </span>
        </span>
        <Button
          type="button"
          text={t('adminApp.officialList.choose.this')}
          aria-label={t('adminApp.officialList.choose.thisFor', {
            candidate: labels.candidateName(candidateId),
            name: rowName(compared)
          })}
          onclick={() => onChoose({ [compared.row.index]: { candidateId } }, rows.indexOf(compared))}
          data-testid="admin-list-choose" />
      </div>
    {/each}
    {#if choices[compared.row.index]}
      <Button
        type="button"
        text={t('adminApp.officialList.choose.undo')}
        aria-label={t('adminApp.officialList.choose.undoFor', { name: rowName(compared) })}
        onclick={() => onChoose({ [compared.row.index]: undefined }, rows.indexOf(compared))}
        data-testid="admin-list-undo" />
    {:else if status === 'choose' || status === 'unknown'}
      <Button
        type="button"
        text={t('adminApp.officialList.choose.other')}
        aria-label={t('adminApp.officialList.choose.otherFor', { name: rowName(compared) })}
        onclick={() => onPick(compared, rows.indexOf(compared))}
        data-testid="admin-list-pick" />
    {/if}
  </div>
{/snippet}

<section
  id="official-list-{status}"
  class="gap-md flex flex-col"
  aria-labelledby={headingId}
  data-testid="admin-list-section-{status}">
  <div>
    <h2 id={headingId} tabindex="-1">
      {t(`adminApp.officialList.statuses.${status}`)} ({numberFormat.format(rows.length)})
    </h2>
    <p>{t(`adminApp.officialList.hints.${status}`)}</p>
  </div>

  {#if strong.length}
    <Button
      type="button"
      class="self-start"
      icon="checkAll"
      text={t('adminApp.officialList.choose.acceptAll', { count: strong.length })}
      onclick={() => onChoose(Object.fromEntries(strong), 0)}
      data-testid="admin-list-accept-all" />
  {/if}

  {#if action && writable.length}
    <p class="sr-only" role="status">{t('adminApp.officialList.selected', { count: selection.rows.length })}</p>
    <SelectionBar
      label={t(`adminApp.officialList.statuses.${status}`)}
      count={t('adminApp.officialList.selected', { count: selection.rows.length })}
      onClear={selection.rows.length ? selection.clear : undefined}
      testId="admin-list-selection">
      <Button
        type="button"
        variant="prominent"
        icon={action.icon}
        text={t(action.button, { count: chosen.length })}
        disabled={busy}
        onclick={() => dialog?.openModal()}
        data-testid="admin-list-write" />
    </SelectionBar>
    <!-- bind: keep — dialog is a $state single ref; opened by the button above -->
    <ConfirmDialog
      bind:this={dialog}
      title={t(action.button, { count: chosen.length })}
      confirmLabel={t(action.button, { count: chosen.length })}
      confirmTestId="admin-list-write-confirm"
      onConfirm={async () => {
        const refusal = await onWrite(chosen);
        if (!refusal) selection.clear();
        return refusal;
      }}>
      <p>{t(action.body)}</p>
      {#if creates}
        <p>{t('adminApp.officialList.actions.createBody', { count: creates })}</p>
      {/if}
    </ConfirmDialog>
  {/if}

  <AdminTable
    rows={rows.slice(0, shown)}
    rowId={({ row }) => `${row.index}`}
    {columns}
    caption={t(`adminApp.officialList.statuses.${status}`)}
    regionLabel={t(`adminApp.officialList.statuses.${status}`)}
    rowTestId="admin-list-row"
    selection={action && selection.table} />
  {#if rows.length > shown}
    <Button
      type="button"
      class="self-start"
      text={t('adminApp.officialList.more', { count: Math.min(STEP, rows.length - shown) })}
      onclick={() => (shown += STEP)}
      data-testid="admin-list-more" />
  {/if}
</section>
