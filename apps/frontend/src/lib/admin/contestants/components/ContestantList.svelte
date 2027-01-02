<!--@component

# Contestant list

One page of the Admin App's contestant list as a `CollectionList`, with a row per contestant whose name links to that contestant's page. A contestant without a name, such as a party an identity provider registered before it was named, is linked with its short name or with a text that says it has no name, so no link is left without text.

- The account state and the confirmation are filtered from their columns. The other filters are in the bar's form.
- The email column shows the first address the contestant's accounts have and how many accounts more; an address an identity provider made is never delivered, so such an account shows none.
- A row's menu opens the contestant's page and, for a contestant whom a link can reach, a `ContestantLinkDialog`.
- The identifier column shows the first masked identifier of the accounts.

### Properties

- `type`: the entity type of the rows.
- `portraits`: the image of each row that has one, by the row's id. A row without one shows its initials.
- `onLinkSent`: called with the sentence that says a link was sent.
- `columns`: the columns, as `contestantColumns` makes them.
- Any other property of a `CollectionList`.

### Usage

```tsx
<ContestantList type="candidate" rows={page.rows} {columns} {onLinkSent} caption={t('adminApp.contestants.lists.candidate.title')} />
```
-->

<script lang="ts">
  import { CollectionList } from '#lib/admin/components/collectionList/index.ts';
  import { IconText } from '#lib/admin/components/iconText/index.ts';
  import { contestantRowName } from '#lib/admin/contestants/contestantDisplayName.ts';
  import { ACCOUNT_STATE_ICONS, ACCOUNT_STATE_KEYS } from '#lib/admin/contestants/labels.ts';
  import { Avatar } from '#lib/components/avatar/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { translate } from '#lib/i18n/index.ts';
  import ContestantLinkDialog from './ContestantLinkDialog.svelte';
  import NominationCell from './NominationCell.svelte';
  import type { ContestantListRow } from '@openvaa/app-shared';
  import type { Snippet } from 'svelte';
  import type { ActionItem } from '#lib/admin/components/actionMenu/index.ts';
  import type { AdminColumn } from '#lib/admin/components/table/index.ts';
  import type { ContestantColumn, ContestantFieldColumn } from '../columns';
  import type { ContestantListProps } from './ContestantList.type';

  let { type, portraits = {}, columns, onLinkSent, ...restProps }: ContestantListProps = $props();

  // `t` and `getRoute` are stable references; `locale` is a reactive accessor and is read as `ctx.locale`.
  const ctx = getAppContext();
  const { t, getRoute } = ctx;

  /** How each column is shown and filtered. */
  const OPTIONS: Partial<Record<ContestantFieldColumn['kind'], Partial<AdminColumn<ContestantListRow>>>> = {
    state: { filter: 'state' },
    confirmed: { filter: 'confirmed', hideBelow: 'sm' },
    email: { hideBelow: 'lg' },
    identifier: { optional: true },
    externalId: { optional: true }
  };

  function nameOf(row: ContestantListRow): string {
    return contestantRowName(type, row, ctx.locale, t('adminApp.contestants.noName'));
  }

  /** A party's short name, which its picture shows in place of initials when there is no image. */
  function shortNameOf(row: ContestantListRow): string {
    return type === 'organization' && row.short_name ? translate(row.short_name, ctx.locale) : '';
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

  function pageOf({ id }: ContestantListRow): string {
    return getRoute.current({ route: 'AdminAppContestant', entityType: type, entityId: id });
  }

  let linkDialog = $state<ContestantLinkDialog | undefined>();

  function actionsOf(row: ContestantListRow): Array<ActionItem> {
    const open: ActionItem = { label: t('adminApp.invitations.openContestant'), icon: 'create', href: pageOf(row) };
    if (!reachable(row)) return [open];
    return [
      open,
      {
        label: t('adminApp.contestants.links.open'),
        icon: 'mail',
        onSelect: () => linkDialog?.open(row.id, nameOf(row)),
        testId: 'admin-contestants-links-open'
      }
    ];
  }

  /** The nomination columns by election id, which is the column's `id`. */
  const nominationColumns = $derived(
    new Map(columns.flatMap((column) => (column.kind === 'nomination' ? [[column.electionId, column] as const] : [])))
  );

  const tableColumns: Array<AdminColumn<ContestantListRow>> = $derived.by(() => {
    const cells: Record<ContestantFieldColumn['kind'], Snippet<[ContestantListRow]>> = {
      name: nameCell,
      state: stateCell,
      confirmed: confirmedCell,
      email: emailCell,
      identifier: identifierCell,
      externalId: externalIdCell
    };
    return columns.map((column): AdminColumn<ContestantListRow> => {
      const header = headerOf(column);
      if (column.kind === 'nomination')
        return {
          id: column.electionId,
          header,
          cell: nominationCell,
          hideBelow: 'md',
          headerTestId: 'admin-contestants-nomination-header',
          cellTestId: 'admin-contestants-nomination-cell'
        };
      const { kind } = column;
      return {
        id: kind,
        header,
        cell: cells[kind],
        ...OPTIONS[kind],
        ...(kind === 'name' ? { rowHeader: true } : { cellTestId: `admin-contestants-cell-${kind}` })
      };
    });
  });
</script>

{#snippet nameCell(row: ContestantListRow)}
  {@const name = nameOf(row)}
  <span class="gap-md flex items-center">
    <!-- The name stands beside it, so the picture says nothing of its own. -->
    <Avatar
      entity={{ name, shortName: shortNameOf(row), image: portraits[row.id] }}
      size="sm"
      aria-hidden="true"
      data-testid="admin-contestants-portrait" />
    <a class="link" href={pageOf(row)}>{name}</a>
  </span>
{/snippet}

{#snippet stateCell(row: ContestantListRow)}
  <IconText
    icon={ACCOUNT_STATE_ICONS[row.account_state]}
    text={t(ACCOUNT_STATE_KEYS[row.account_state])}
    tone={row.account_state === 'none' ? 'secondary' : 'primary'} />
{/snippet}

{#snippet confirmedCell(row: ContestantListRow)}
  <IconText
    icon={row.confirmed ? 'check' : 'warning'}
    text={t(row.confirmed ? 'adminApp.contestants.confirmed.yes' : 'adminApp.contestants.confirmed.no')}
    tone={row.confirmed ? 'success' : 'warning'} />
{/snippet}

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

{#snippet externalIdCell(row: ContestantListRow)}{row.external_id}{/snippet}

<CollectionList
  {...restProps}
  testIdPrefix="admin-contestants"
  rowId={(row) => row.id}
  rowName={nameOf}
  actions={actionsOf}
  columns={tableColumns}
  regionLabel={t('adminApp.contestants.columns.nominationsRegion')}
  emptyText={t('adminApp.contestants.empty')}
  noResultsText={t('adminApp.contestants.noResults')} />

<!-- bind: keep — linkDialog is a $state single ref; read in the row buttons' handlers -->
<ContestantLinkDialog bind:this={linkDialog} {type} onSent={onLinkSent} />
