<!--@component

# Contestant history

The administrator actions recorded on a contestant as an `AdminTable`, newest first: what was done, to which fields, when, by whom and through which connected program.

### Properties

- `history`: the audit entries, newest first.
- `entityType`: the type of the entity the entries were recorded on, which some action labels name. Default: `'organization'`.
- Any valid attributes of a `<div>` element, given to the region around the table.

### Usage

```tsx
<ContestantHistory history={summary.history} />
```
-->

<script lang="ts">
  import { EmptyState } from '#lib/admin/components/emptyState/index.ts';
  import { AdminTable } from '#lib/admin/components/table/index.ts';
  import { formatDateTime } from '#lib/admin/utils/formatDateTime.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { isCanonicalUuid } from '#lib/utils/uuid.ts';
  import { FIELD_KEYS, historyActionKey } from '../labels';
  import type { AdminColumn } from '#lib/admin/components/table/index.ts';
  import type { ContestantHistoryProps } from './ContestantHistory.type';

  type ContestantHistoryEntry = ContestantHistoryProps['history'][number];
  /** An entry and its place in the history, which identifies it. */
  type Row = { entry: ContestantHistoryEntry; id: string };

  let { history, entityType = 'organization', ...restProps }: ContestantHistoryProps = $props();

  // `t` is a stable reference; `locale` is a reactive accessor and is read as `ctx.locale`.
  const ctx = getAppContext();
  const { t } = ctx;

  const rows: Array<Row> = $derived(history.map((entry, index) => ({ entry, id: `${index}` })));

  const columns: Array<AdminColumn<Row>> = $derived([
    {
      id: 'action',
      header: t('adminApp.contestants.history.columns.action'),
      cell: actionCell,
      rowHeader: true,
      cellTestId: 'admin-contestant-history-action'
    },
    { id: 'fields', header: t('adminApp.contestants.history.columns.fields'), cell: fieldsCell, hideBelow: 'md' },
    { id: 'when', header: t('adminApp.contestants.history.columns.when'), cell: whenCell },
    {
      id: 'actor',
      header: t('adminApp.contestants.history.columns.actor'),
      cell: actorCell,
      cellClass: 'wrap-anywhere',
      cellTestId: 'admin-contestant-history-actor',
      hideBelow: 'sm'
    }
  ]);

  function actionLabel({ action, details }: ContestantHistoryEntry): string {
    const key = historyActionKey(action, entityType, details);
    return key ? t(key) : action;
  }

  /** Who acted and, when a connected program acted for them, through which one. */
  function actorLabel({ actor_email, program_name: program }: ContestantHistoryEntry): string {
    const actor = actor_email ?? t('adminApp.contestants.history.unknownActor');
    return program ? t('adminApp.contestants.history.actorThroughProgram', { actor, program }) : actor;
  }

  /** The changed fields in words. An entry on a nomination names it by its id, which says nothing to a reader and is left out. */
  function fieldLabels({ fields }: ContestantHistoryEntry): string {
    return fields
      .filter((field) => !isCanonicalUuid(field))
      .map((field) => (Object.hasOwn(FIELD_KEYS, field) ? t(FIELD_KEYS[field]) : field))
      .join(', ');
  }
</script>

{#snippet actionCell({ entry }: Row)}{actionLabel(entry)}{/snippet}

{#snippet fieldsCell({ entry }: Row)}{fieldLabels(entry)}{/snippet}

{#snippet whenCell({ entry }: Row)}
  <time datetime={entry.created_at}>{formatDateTime(entry.created_at, ctx.locale)}</time>
{/snippet}

{#snippet actorCell({ entry }: Row)}{actorLabel(entry)}{/snippet}

<AdminTable
  {...restProps}
  {rows}
  rowId={({ id }) => id}
  {columns}
  caption={t('adminApp.contestants.summary.history')}
  regionLabel={t('adminApp.contestants.summary.history')}
  columnsKey="admin-contestant-history"
  tableTestId="admin-contestant-history-table"
  rowTestId="admin-contestant-history-entry">
  {#snippet empty()}
    <EmptyState message={t('adminApp.contestants.summary.noHistory')} data-testid="admin-contestant-no-history" />
  {/snippet}
</AdminTable>
