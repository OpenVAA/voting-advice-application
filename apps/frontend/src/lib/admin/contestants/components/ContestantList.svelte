<!--@component

# Contestant list

One page of the Admin App's contestant list as a `CollectionList`, with a row per contestant whose name links to that contestant's page. A contestant without a name, such as a party an identity provider registered before it was named, is linked with its short name or with a text that says it has no name, so no link is left without text.

- The name column stays in view while the table scrolls sideways, which the nomination columns, one per election, can make it do.
- The email column shows the first address the contestant's accounts have and how many accounts more; an address an identity provider made is never delivered, so such an account shows none.
- The links column has a button that opens a `ContestantLinkDialog`, on the row of a contestant whom a link can reach.
- The identifier column shows the first masked identifier of the accounts.

### Properties

- `type`: the entity type of the rows.
- `onLinkSent`: called with the sentence that says a link was sent.
- `columns`: the columns, as `contestantColumns` makes them.
- Any other property of a `CollectionList`.

### Usage

```tsx
<ContestantList type="candidate" rows={page.rows} {columns} {onLinkSent} caption={t('adminApp.contestants.tabs.candidate')} />
```
-->

<script lang="ts">
  import { CollectionList } from '#lib/admin/components/collectionList/index.ts';
  import { contestantDisplayName } from '#lib/admin/contestants/contestantDisplayName.ts';
  import { ACCOUNT_STATE_KEYS } from '#lib/admin/contestants/labels.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { translate } from '#lib/i18n/index.ts';
  import ContestantLinkDialog from './ContestantLinkDialog.svelte';
  import NominationCell from './NominationCell.svelte';
  import type { ContestantListRow } from '@openvaa/app-shared';
  import type { AdminColumn } from '#lib/admin/components/table/index.ts';
  import type { ContestantColumn } from '../columns';
  import type { ContestantListProps } from './ContestantList.type';

  let { type, columns, onLinkSent, ...restProps }: ContestantListProps = $props();

  // `t` and `getRoute` are stable references; `locale` is a reactive accessor and is read as `ctx.locale`.
  const ctx = getAppContext();
  const { t, getRoute } = ctx;

  function nameOf(row: ContestantListRow): string {
    return contestantDisplayName(
      type,
      { firstName: row.first_name, lastName: row.last_name, name: row.name, shortName: row.short_name },
      ctx.locale,
      t('adminApp.contestants.noName')
    );
  }

  function headerOf(column: ContestantColumn): string {
    return column.kind === 'nomination' ? translate(column.electionName, ctx.locale) : t(column.label);
  }

  function firstAddress(row: ContestantListRow): string | undefined {
    return row.accounts.find((account) => account.email)?.email ?? undefined;
  }

  function firstIdentifier(row: ContestantListRow): string {
    return row.accounts.find((account) => account.masked_identifier)?.masked_identifier ?? '';
  }

  /** Whether the contestant has an address or an invitation that a link could be made for. */
  function reachable(row: ContestantListRow): boolean {
    return row.account_state === 'invited' || firstAddress(row) !== undefined;
  }

  let linkDialog = $state<ContestantLinkDialog | undefined>();

  /** The nomination columns by election id, which is the column's `id`. */
  const nominationColumns = $derived(
    new Map(columns.flatMap((column) => (column.kind === 'nomination' ? [[column.electionId, column] as const] : [])))
  );

  const tableColumns: Array<AdminColumn<ContestantListRow>> = $derived(
    columns.map((column, index) => {
      const header = headerOf(column);
      const sticky = index === 0;
      switch (column.kind) {
        case 'name':
          return { id: column.kind, header, sticky, rowHeader: true, cell: nameCell };
        case 'state':
          return { id: column.kind, header, sticky, cell: stateCell, cellTestId: 'admin-contestants-cell-state' };
        case 'confirmed':
          return {
            id: column.kind,
            header,
            sticky,
            cell: confirmedCell,
            cellTestId: 'admin-contestants-cell-confirmed'
          };
        case 'email':
          return { id: column.kind, header, sticky, cell: emailCell, cellTestId: 'admin-contestants-cell-email' };
        case 'links':
          return { id: column.kind, header, sticky, cell: linksCell, cellTestId: 'admin-contestants-cell-links' };
        case 'identifier':
          return {
            id: column.kind,
            header,
            sticky,
            cell: identifierCell,
            cellTestId: 'admin-contestants-cell-identifier'
          };
        case 'externalId':
          return {
            id: column.kind,
            header,
            sticky,
            cell: externalIdCell,
            cellTestId: 'admin-contestants-cell-externalId'
          };
        case 'nomination':
          return {
            id: column.electionId,
            header,
            sticky,
            cell: nominationCell,
            headerTestId: 'admin-contestants-nomination-header',
            cellTestId: 'admin-contestants-nomination-cell',
            cellClass: 'whitespace-nowrap'
          };
      }
    })
  );
</script>

{#snippet nameCell(row: ContestantListRow)}
  <a class="link" href={getRoute.current({ route: 'AdminAppContestant', entityType: type, entityId: row.id })}
    >{nameOf(row)}</a>
{/snippet}

{#snippet stateCell(row: ContestantListRow)}{t(ACCOUNT_STATE_KEYS[row.account_state])}{/snippet}

{#snippet confirmedCell(row: ContestantListRow)}{t(
    row.confirmed ? 'adminApp.contestants.confirmed.yes' : 'adminApp.contestants.confirmed.no'
  )}{/snippet}

{#snippet emailCell(row: ContestantListRow)}
  {@const address = firstAddress(row)}
  {#if address}{address}{#if row.account_count > 1}{' '}<span
        >{t('adminApp.contestants.emailMore', { count: row.account_count - 1 })}</span
      >{/if}{/if}
{/snippet}

{#snippet linksCell(row: ContestantListRow)}
  {#if reachable(row)}
    {@const name = nameOf(row)}
    <Button
      type="button"
      text={t('adminApp.contestants.links.open')}
      aria-label={t('adminApp.contestants.links.openFor', { name })}
      class="w-auto whitespace-nowrap"
      onclick={() => linkDialog?.open(row.id, name)}
      data-testid="admin-contestants-links-open" />
  {/if}
{/snippet}

{#snippet nominationCell(row: ContestantListRow, electionId: string)}
  <NominationCell
    nominations={row.nominations.filter((nomination) => nomination.election_id === electionId)}
    parentLabel={nominationColumns.get(electionId)!.parentLabel} />
{/snippet}

{#snippet identifierCell(row: ContestantListRow)}{firstIdentifier(row)}{/snippet}

{#snippet externalIdCell(row: ContestantListRow)}{row.external_id ?? ''}{/snippet}

<CollectionList
  {...restProps}
  testIdPrefix="admin-contestants"
  rowId={(row) => row.id}
  columns={tableColumns}
  regionLabel={t('adminApp.contestants.columns.nominationsRegion')}
  emptyText={t('adminApp.contestants.empty')}
  noResultsText={t('adminApp.contestants.noResults')} />

<!-- bind: keep — linkDialog is a $state single ref; read in the row buttons' handlers -->
<ContestantLinkDialog bind:this={linkDialog} {type} onSent={onLinkSent} />
