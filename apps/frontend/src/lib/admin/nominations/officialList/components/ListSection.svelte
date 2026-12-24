<!--@component

# List section

The rows of an official list that share a state, with what can be done about them: accept likely candidates, choose one, or confirm, correct and add nominations, all of them or the selected ones, after a confirmation that states how many.

### Properties

- `status`: the state the rows have in common. The section's id is `official-list-` and the state.
- `rows`: the rows.
- `data`: what the list was compared with.
- `choices`: what was chosen, by the row's place.
- `busy`: whether a write is under way.
- `onChoose`: called with the choices for rows.
- `onPick`: called to open the choice among all candidates.
- `onWrite`: writes the given rows.
-->

<script lang="ts">
  import { ConfirmDialog } from '#lib/admin/components/dialog/index.ts';
  import { SelectionBar } from '#lib/admin/components/selection/index.ts';
  import { AdminTable } from '#lib/admin/components/table/index.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { getAdminContext } from '#lib/contexts/admin/index.ts';
  import { translate } from '#lib/i18n/index.ts';
  import { fullNameOf, isWritable, namePartsOf, strongSuggestionOf } from '../compareList';
  import type { AdminColumn } from '#lib/admin/components/table/index.ts';
  import type { TranslationKey } from '#types/index.ts';
  import type { ComparedRow, RowDifference, RowStatus } from '../officialList.type';
  import type { ListSectionProps } from './ListSection.type';

  let { status, rows, data, choices, busy, onChoose, onPick, onWrite }: ListSectionProps = $props();

  // `t` and `getRoute` are stable references; `locale` is a reactive accessor and is read as `ctx.locale`.
  const ctx = getAdminContext();
  const { t, getRoute } = ctx;

  /** How many rows are shown before more are asked for. */
  const STEP = 50;

  /** What the rows of a state are written as. */
  const ACTIONS: Partial<Record<RowStatus, { button: TranslationKey; body: TranslationKey }>> = {
    confirmable: {
      button: 'adminApp.officialList.actions.confirm',
      body: 'adminApp.officialList.actions.confirmBody'
    },
    differs: { button: 'adminApp.officialList.actions.correct', body: 'adminApp.officialList.actions.correctBody' },
    missing: { button: 'adminApp.officialList.actions.add', body: 'adminApp.officialList.actions.addBody' }
  };

  const uid = $props.id();
  const headingId = `${uid}-heading`;
  let shown = $state(STEP);
  let picked = $state.raw<ReadonlySet<string>>(new Set());
  let dialog = $state<ConfirmDialog | undefined>();

  const names = $derived({
    constituency: new Map(data.constituencies.map((item) => [item.id, nameOf(item)])),
    party: new Map(data.organizations.map((item) => [item.id, nameOf(item)]))
  });
  const candidates = $derived(new Map(data.candidates.map((candidate) => [candidate.id, candidate])));
  const nominations = $derived(Map.groupBy(data.nominations, ({ candidate_id }) => candidate_id));
  const action = $derived(ACTIONS[status]);
  const writable = $derived(rows.filter(isWritable));
  const selected = $derived(writable.filter(({ row }) => picked.has(`${row.index}`)));
  const chosen = $derived(selected.length ? selected : writable);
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

  function nameOf({ name, short_name }: { name: object | null; short_name: object | null }): string {
    return translate(name as never, ctx.locale) || translate(short_name as never, ctx.locale) || '–';
  }

  function rowName({ row }: ComparedRow): string {
    return row.name || t('adminApp.officialList.rowNumber', { row: row.index + 1 });
  }

  /** A candidate's nominations in one line, which tells two of one name apart. */
  function nominationLine(candidateId: string): string {
    const lines = (nominations.get(candidateId) ?? []).map(({ constituency_id, organization_id }) =>
      [names.constituency.get(constituency_id ?? ''), names.party.get(organization_id ?? '')].filter(Boolean).join(', ')
    );
    return lines.join('; ') || t('adminApp.officialList.notNominated');
  }

  function differenceText({ nomination, target }: ComparedRow, difference: RowDifference): string {
    const none = t('adminApp.officialList.differences.none');
    const [now, listed] = {
      constituency: [
        names.constituency.get(nomination?.constituency_id ?? ''),
        names.constituency.get(target?.constituencyId ?? '')
      ],
      party: [names.party.get(nomination?.organization_id ?? ''), names.party.get(target?.organizationId ?? '')],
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
  {@const candidate = candidates.get(id)}
  <a class="link" href={getRoute.current({ route: 'AdminAppContestant', entityType: 'candidate', entityId: id })}>
    {(candidate && fullNameOf(candidate)) || '–'}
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
    {#each compared.unknownValues as field (field)}
      <span>{t(`adminApp.officialList.unknownValue.${field}`)}</span>
    {/each}
    {#each compared.suggestions as { candidateId } (candidateId)}
      <div class="gap-sm flex flex-wrap items-center" data-testid="admin-list-suggestion">
        <span>
          {@render candidateLink(candidateId)}
          <span class="small-info block">{nominationLine(candidateId)}</span>
        </span>
        <Button
          type="button"
          class="w-auto"
          text={t('adminApp.officialList.choose.this')}
          aria-label={t('adminApp.officialList.choose.thisFor', {
            candidate: fullNameOf(candidates.get(candidateId) ?? { first_name: null, last_name: null }),
            name: rowName(compared)
          })}
          onclick={() => onChoose({ [compared.row.index]: { candidateId } })}
          data-testid="admin-list-choose" />
      </div>
    {/each}
    {#if choices[compared.row.index]}
      <Button
        type="button"
        class="w-auto"
        text={t('adminApp.officialList.choose.undo')}
        aria-label={t('adminApp.officialList.choose.undoFor', { name: rowName(compared) })}
        onclick={() => onChoose({ [compared.row.index]: undefined })}
        data-testid="admin-list-undo" />
    {:else if status === 'choose' || status === 'unknown'}
      <Button
        type="button"
        class="w-auto"
        text={t('adminApp.officialList.choose.other')}
        aria-label={t('adminApp.officialList.choose.otherFor', { name: rowName(compared) })}
        onclick={() => onPick(compared)}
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
    <h2 id={headingId}>{t(`adminApp.officialList.statuses.${status}`)} ({rows.length})</h2>
    <p>{t(`adminApp.officialList.hints.${status}`)}</p>
  </div>

  {#if strong.length}
    <Button
      type="button"
      class="w-auto self-start"
      icon="checkAll"
      text={t('adminApp.officialList.choose.acceptAll', { count: strong.length })}
      onclick={() => onChoose(Object.fromEntries(strong))}
      data-testid="admin-list-accept-all" />
  {/if}

  {#if action && writable.length}
    <SelectionBar
      label={t(`adminApp.officialList.statuses.${status}`)}
      count={t('adminApp.officialList.selected', { count: selected.length })}
      testId="admin-list-selection">
      <Button
        type="button"
        variant="prominent"
        class="w-auto"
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
        if (!refusal) picked = new Set();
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
    selection={action && {
      selected: picked,
      label: rowName,
      selectAllLabel: t('adminApp.officialList.selectAll'),
      isSelectable: isWritable,
      onChange: (next) => (picked = next)
    }} />
  {#if rows.length > shown}
    <Button
      type="button"
      class="w-auto self-start"
      text={t('adminApp.officialList.more', { count: Math.min(STEP, rows.length - shown) })}
      onclick={() => (shown += STEP)}
      data-testid="admin-list-more" />
  {/if}
</section>
