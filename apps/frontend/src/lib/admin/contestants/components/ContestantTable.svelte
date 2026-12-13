<!--@component

# Contestant table

One page of the Admin App's contestant list as a table: a caption, a column header per column, and a row per contestant whose name links to that contestant's page. A contestant without a name, such as a party an identity provider registered before it was named, is linked with its short name or with a text that says it has no name, so no link is left without text.

- The table sits in one region with an accessible name that can take focus, so a keyboard user can scroll it sideways when the nomination columns, one per election, make it wider than the page. The name column stays in view while it scrolls.
- The email column shows the first address the contestant's accounts have and how many accounts more; an address an identity provider made is never delivered, so such an account shows none.
- The identifier column shows the first masked identifier of the accounts.

### Properties

- `type`: the entity type of the rows.
- `rows`: the rows of the page.
- `columns`: the columns, as `contestantColumns` makes them.
- `caption`: the table's caption.
- `pagination`: the properties of the pager below the table.
- `empty`: rendered in place of the table when there are no rows.
- Any valid attributes of a `<div>` element, given to the region.

### Usage

```tsx
<ContestantTable type="candidate" rows={page.rows} {columns} caption={t('adminApp.contestants.tabs.candidate')} />
```
-->

<script lang="ts">
  import { AdminTable } from '#lib/admin/components/table/index.ts';
  import { contestantDisplayName } from '#lib/admin/contestants/contestantDisplayName.ts';
  import { ACCOUNT_STATE_KEYS } from '#lib/admin/contestants/labels.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { translate } from '#lib/i18n/index.ts';
  import NominationCell from './NominationCell.svelte';
  import type { ContestantListRow } from '@openvaa/app-shared';
  import type { AdminColumn } from '#lib/admin/components/table/index.ts';
  import type { ContestantColumn } from '../columns';
  import type { ContestantTableProps } from './ContestantTable.type';

  let { type, rows, columns, caption, pagination, empty, ...restProps }: ContestantTableProps = $props();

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

{#snippet nominationCell(row: ContestantListRow, electionId: string)}
  <NominationCell
    nominations={row.nominations.filter((nomination) => nomination.election_id === electionId)}
    parentLabel={nominationColumns.get(electionId)!.parentLabel} />
{/snippet}

{#snippet identifierCell(row: ContestantListRow)}{firstIdentifier(row)}{/snippet}

{#snippet externalIdCell(row: ContestantListRow)}{row.external_id ?? ''}{/snippet}

<AdminTable
  {...restProps}
  {rows}
  rowId={(row) => row.id}
  columns={tableColumns}
  {caption}
  {pagination}
  {empty}
  regionLabel={t('adminApp.contestants.columns.nominationsRegion')}
  regionTestId="admin-contestants-scroll-region"
  tableTestId="admin-contestants-table"
  rowTestId="admin-contestants-row" />
