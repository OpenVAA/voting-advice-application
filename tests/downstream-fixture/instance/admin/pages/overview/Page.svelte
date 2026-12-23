<!--@component

# The fixture's overview page

The downstream fixture's Admin page: the caller's projects, the pending tasks across them (their number and the first rows, each naming its project), a form posting the page's `ping` action with the answer it gets, and the fixture's mark. A part that could not be read is reported in an error banner.
-->

<script lang="ts">
  import { AdminPage, AdminTable, Button, EmptyState, StatusBanner, t } from '$extension';
  import { enhance } from '$app/forms';
  import ProjectsTable from '../../lib/ProjectsTable.svelte';
  import type { AdminColumn, AdminExtensionPageProps } from '$extension';

  type QueueRow = { key: string; projectId: string; projectName: string; kind: string };
  type OverviewData = {
    projects: { type: 'ok'; rows: Array<{ id: string; name: string; status: string }> } | { type: 'failure' };
    queue: { type: 'ok'; total: number; rows: Array<QueueRow> } | { type: 'failure' };
  };

  let { data, form }: AdminExtensionPageProps<OverviewData, { pong?: boolean }> = $props();

  const failed = $derived(data.projects?.type !== 'ok' || data.queue?.type !== 'ok');

  const queueColumns: Array<AdminColumn<QueueRow>> = $derived([
    { id: 'project', header: t('ext.fixture.queue.project'), rowHeader: true, cell: projectCell },
    { id: 'kind', header: t('ext.fixture.queue.kind'), cell: kindCell }
  ]);

  function kindText(kind: string): string {
    switch (kind) {
      case 'requested-party':
        return t('ext.fixture.kind.requestedParty');
      case 'requested-alliance':
        return t('ext.fixture.kind.requestedAlliance');
      case 'provisional':
        return t('ext.fixture.kind.provisional');
      case 'unconfirmed':
        return t('ext.fixture.kind.unconfirmed');
      case 'name-change':
        return t('ext.fixture.kind.nameChange');
      default:
        return kind;
    }
  }
</script>

{#snippet projectCell(row: QueueRow)}
  <span data-testid="fixture-queue-project" data-project-id={row.projectId}>{row.projectName}</span>
{/snippet}

{#snippet kindCell(row: QueueRow)}
  <span data-testid="fixture-queue-kind" data-kind={row.kind}>{kindText(row.kind)}</span>
{/snippet}

<AdminPage title={t('ext.fixture.title')} data-testid="fixture-overview">
  {#snippet ingress()}
    <img src="/ext/fixture-mark.svg" alt={t('ext.fixture.mark')} width="48" height="48" class="mx-auto mb-md" data-testid="fixture-mark" />
    <p>{t('ext.fixture.intro')}</p>
  {/snippet}

  {#if failed}
    <StatusBanner
      mode="alert"
      tone="error"
      dismissible={false}
      message={t('ext.fixture.failure')}
      data-testid="fixture-failure" />
  {/if}

  <section aria-labelledby="fixture-projects-heading" class="flex flex-col gap-md">
    <h2 id="fixture-projects-heading">{t('ext.fixture.projects.heading')}</h2>
    {#if data.projects?.type === 'ok'}
      <ProjectsTable projects={data.projects.rows} />
    {/if}
  </section>

  <section aria-labelledby="fixture-queue-heading" class="flex flex-col gap-md">
    <h2 id="fixture-queue-heading">{t('ext.fixture.queue.heading')}</h2>
    {#if data.queue?.type === 'ok'}
      <p data-testid="fixture-queue-total" data-total={data.queue.total}>
        {t('ext.fixture.queue.total', { total: data.queue.total })}
      </p>
      <AdminTable
        caption={t('ext.fixture.queue.caption')}
        regionLabel={t('ext.fixture.queue.caption')}
        columns={queueColumns}
        rows={data.queue.rows}
        rowId={(row) => row.key}
        tableTestId="fixture-queue-table"
        rowTestId="fixture-queue-row">
        {#snippet empty()}
          <EmptyState message={t('ext.fixture.queue.empty')} />
        {/snippet}
      </AdminTable>
    {/if}
  </section>

  <section aria-labelledby="fixture-ping-heading" class="flex flex-col items-start gap-md">
    <h2 id="fixture-ping-heading">{t('ext.fixture.ping.heading')}</h2>
    <form method="POST" action="?/ping" use:enhance>
      <Button type="submit" variant="main" text={t('ext.fixture.ping.button')} data-testid="fixture-ping-submit" />
    </form>
    <StatusBanner
      tone="success"
      dismissible={false}
      message={form?.pong ? t('ext.fixture.ping.answer') : ''}
      data-testid="fixture-ping-answer" />
  </section>
</AdminPage>
