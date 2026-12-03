<!--@component

# Contestant table

One page of the Admin App's contestant list as a table: a caption, a column header per column, and a row per contestant whose name links to that contestant's page.

- The table sits in one region with an accessible name that can take focus, so a keyboard user can scroll it sideways when the nomination columns, one per election, make it wider than the page. The name column stays in view while it scrolls.
- The email column shows the first address the contestant's accounts have and how many accounts more; an address an identity provider made is never delivered, so such an account shows none.
- The identifier column shows the first masked identifier of the accounts.

### Properties

- `type`: the entity type of the rows.
- `rows`: the rows of the page.
- `columns`: the columns, as `contestantColumns` makes them.
- `caption`: the table's caption.
- Any valid attributes of a `<div>` element, given to the region.

### Usage

```tsx
<ContestantTable type="candidate" rows={page.rows} {columns} caption={t('adminApp.contestants.tabs.candidate')} />
```
-->

<script lang="ts">
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { translate } from '#lib/i18n/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import NominationCell from './NominationCell.svelte';
  import type { ContestantAccountState, ContestantListRow } from '@openvaa/app-shared';
  import type { TranslationKey } from '#types/index.ts';
  import type { ContestantColumn } from '../columns';
  import type { ContestantTableProps } from './ContestantTable.type';

  let { type, rows, columns, caption, ...restProps }: ContestantTableProps = $props();

  // `t` and `getRoute` are stable references; `locale` is a reactive accessor and is read as `ctx.locale`.
  const ctx = getAppContext();
  const { t, getRoute } = ctx;

  const STATE_LABELS: Record<ContestantAccountState, TranslationKey> = {
    none: 'adminApp.contestants.states.none',
    invited: 'adminApp.contestants.states.invited',
    'signed-in': 'adminApp.contestants.states.signedIn',
    'identity-provider': 'adminApp.contestants.states.identityProvider'
  };

  const stickyClass = 'sticky left-0 z-10 bg-base-100';

  function nameOf(row: ContestantListRow): string {
    if (type === 'candidate') return [row.first_name, row.last_name].filter(Boolean).join(' ');
    return translate(row.name, ctx.locale);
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
</script>

<!-- svelte-warning: accepted — a region that scrolls sideways must take focus so a keyboard user can scroll it (WCAG 2.1.1, axe scrollable-region-focusable). -->
<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<div
  {...concatClass(restProps, 'overflow-x-auto focus-visible:outline-2 focus-visible:outline-primary')}
  role="region"
  tabindex="0"
  aria-label={t('adminApp.contestants.columns.nominationsRegion')}
  data-testid="admin-contestants-scroll-region">
  <table class="table" data-testid="admin-contestants-table">
    <caption class="text-start font-bold">{caption}</caption>
    <thead class="text-base-content">
      <tr>
        {#each columns as column, index (column.kind === 'nomination' ? column.electionId : column.kind)}
          <th
            scope="col"
            class={index === 0 ? stickyClass : undefined}
            data-testid={column.kind === 'nomination' ? 'admin-contestants-nomination-header' : undefined}
            >{headerOf(column)}</th>
        {/each}
      </tr>
    </thead>
    <tbody>
      {#each rows as row (row.id)}
        {@const address = firstAddress(row)}
        <tr data-testid="admin-contestants-row">
          {#each columns as column (column.kind === 'nomination' ? column.electionId : column.kind)}
            {#if column.kind === 'name'}
              <th scope="row" class={stickyClass}>
                <a
                  class="link"
                  href={getRoute.current({ route: 'AdminAppContestant', entityType: type, entityId: row.id })}
                  >{nameOf(row)}</a>
              </th>
            {:else if column.kind === 'state'}
              <td data-testid="admin-contestants-cell-state">{t(STATE_LABELS[row.account_state])}</td>
            {:else if column.kind === 'confirmed'}
              <td data-testid="admin-contestants-cell-confirmed"
                >{t(row.confirmed ? 'adminApp.contestants.confirmed.yes' : 'adminApp.contestants.confirmed.no')}</td>
            {:else if column.kind === 'email'}
              <td data-testid="admin-contestants-cell-email"
                >{#if address}{address}{#if row.account_count > 1}{' '}<span
                      >{t('adminApp.contestants.emailMore', { count: row.account_count - 1 })}</span
                    >{/if}{/if}</td>
            {:else if column.kind === 'identifier'}
              <td data-testid="admin-contestants-cell-identifier">{firstIdentifier(row)}</td>
            {:else if column.kind === 'externalId'}
              <td data-testid="admin-contestants-cell-externalId">{row.external_id ?? ''}</td>
            {:else if column.kind === 'nomination'}
              {@const electionId = column.electionId}
              <NominationCell
                nominations={row.nominations.filter((nomination) => nomination.election_id === electionId)}
                parentLabel={column.parentLabel} />
            {/if}
          {/each}
        </tr>
      {/each}
    </tbody>
  </table>
</div>
