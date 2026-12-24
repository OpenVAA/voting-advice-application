<!--@component

# The fixture's projects table

A labelled Admin App table of projects, each row headed by the project's name and showing its status. With no projects it says so.

### Properties

- `projects`: the projects, each with its `id`, `name` and `status`.
-->

<script lang="ts">
  import { AdminTable, EmptyState, t } from '$extension';
  import type { AdminColumn } from '$extension';

  type ProjectRow = { id: string; name: string; status: string };

  let { projects }: { projects: ReadonlyArray<ProjectRow> } = $props();

  const columns: Array<AdminColumn<ProjectRow>> = $derived([
    { id: 'name', header: t('ext.fixture.projects.name'), rowHeader: true, cell: nameCell },
    { id: 'status', header: t('ext.fixture.projects.status'), cell: statusCell }
  ]);

  function statusText(status: string): string {
    switch (status) {
      case 'active':
        return t('ext.fixture.status.active');
      case 'suspended':
        return t('ext.fixture.status.suspended');
      case 'archived':
        return t('ext.fixture.status.archived');
      default:
        return status;
    }
  }
</script>

{#snippet nameCell(row: ProjectRow)}
  <span data-testid="fixture-project-name" data-project-id={row.id}>{row.name}</span>
{/snippet}

{#snippet statusCell(row: ProjectRow)}
  <span data-testid="fixture-project-status" data-status={row.status}>{statusText(row.status)}</span>
{/snippet}

<AdminTable
  caption={t('ext.fixture.projects.caption')}
  regionLabel={t('ext.fixture.projects.caption')}
  {columns}
  rows={projects}
  rowId={(row) => row.id}
  tableTestId="fixture-projects-table"
  rowTestId="fixture-project-row">
  {#snippet empty()}
    <EmptyState message={t('ext.fixture.projects.empty')} />
  {/snippet}
</AdminTable>
