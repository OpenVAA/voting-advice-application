<!--@component

# Admin pending-tasks queue

The tasks that wait for an administrator, oldest first, in one table: groups of nominations that ask for a party or an alliance not yet in the project, unconfirmed parties, unconfirmed nominations and name changes.

- The URL holds the kind, the election, the search and the page, so a view can be reloaded, bookmarked and shared, and every change is a navigation the server load answers.
- The filters and the search are one GET form, which works without JavaScript; with it, it navigates without reloading and keeps focus where it is. A new search or filter starts at the first page.
- A requested-parent group names the requested party, the election and how many ask for it, lists them with their constituencies and says what accepting would do.
- A user who may read the queue but not resolve it is told so.
- An empty queue says that there are no pending tasks; a search or filter that finds nothing, or a page past the last, says that nothing matches; a queue that could not be read says so.
-->

<script lang="ts">
  import { QUEUE_KINDS, SERVED_ENTITY_TYPES } from '@openvaa/app-shared';
  import { MainContent } from '#layouts/main/index.ts';
  import { AdminTable } from '#lib/admin/components/table/index.ts';
  import { queueColumns } from '#lib/admin/pendingTasks/columns.ts';
  import { ACCEPT_EFFECT_KEYS, QUEUE_KIND_KEYS } from '#lib/admin/pendingTasks/labels.ts';
  import {
    parsePendingTasksQuery,
    pendingTasksPageCount,
    serializePendingTasksQuery
  } from '#lib/admin/pendingTasks/queueQuery.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { getAdminContext } from '#lib/contexts/admin/index.ts';
  import { translate } from '#lib/i18n/index.ts';
  import { goto } from '$app/navigation';
  import { page } from '$app/state';
  import type { EntityNames, LocalizedText, QueueRow, ServedEntityType } from '@openvaa/app-shared';
  import type { AdminColumn } from '#lib/admin/components/table/index.ts';
  import type { PendingTasksListQuery } from '#lib/admin/pendingTasks/queueQuery.ts';
  import type { PageData } from './$types';

  let { data }: { data: PageData } = $props();

  // `t` and `getRoute` are stable references; `locale` is a reactive accessor and is read as `ctx.locale`.
  const ctx = getAdminContext();
  const { t, getRoute } = ctx;

  const uid = $props.id();
  const searchId = `${uid}-search`;

  type GroupRow = Extract<QueueRow, { kind: 'requested-party' | 'requested-alliance' }>;
  type PlaceholderRow = Extract<QueueRow, { kind: 'placeholder' }>;
  type UnconfirmedRow = Extract<QueueRow, { kind: 'unconfirmed' }>;
  type NameChangeRow = Extract<QueueRow, { kind: 'name-change' }>;

  const queuePage = $derived(data.page);
  const pageCount = $derived(queuePage ? pendingTasksPageCount(queuePage.total) : 1);
  const narrowed = $derived(!!data.query.q || !!data.query.kind || !!data.query.election);
  const narrowedByFilter = $derived(!!data.query.kind || !!data.query.election);

  const tableColumns: Array<AdminColumn<QueueRow>> = $derived(
    queueColumns(data.query.kind).map(({ id, label }) => {
      const header = t(label);
      switch (id) {
        case 'kind':
          return { id, header, cell: kindCell, cellTestId: 'admin-pending-tasks-cell-kind' };
        case 'subject':
          return { id, header, rowHeader: true, cell: subjectCell, cellTestId: 'admin-pending-tasks-cell-subject' };
        case 'election':
          return { id, header, cell: electionCell, cellTestId: 'admin-pending-tasks-cell-election' };
        case 'details':
          return { id, header, cell: detailsCell, cellTestId: 'admin-pending-tasks-cell-details' };
        case 'requested':
          return {
            id,
            header,
            cell: requestedCell,
            cellTestId: 'admin-pending-tasks-cell-requested',
            cellClass: 'whitespace-nowrap'
          };
      }
    })
  );

  /** A localized or plain name in the current locale, or the no-name text. */
  function textOf(value: string | LocalizedText | null | undefined): string {
    return translate(value, ctx.locale) || t('adminApp.pendingTasks.noName');
  }

  /** An entity's names as one line: a candidate's first and last name, an organization's name with its short name. */
  function namesOf(names: EntityNames | NameChangeRow['current']): string {
    if ('first_name' in names) return [names.first_name, names.last_name].filter(Boolean).join(' ') || textOf(null);
    const name = textOf(names.name);
    const short = names.short_name ? translate(names.short_name, ctx.locale) : '';
    return short ? `${name} (${short})` : name;
  }

  /** The Admin App page of an entity, for the entity types it serves. */
  function contestantHref(entityType: string, entityId: string): string | undefined {
    return SERVED_ENTITY_TYPES.includes(entityType as ServedEntityType)
      ? getRoute.current({ route: 'AdminAppContestant', entityType, entityId })
      : undefined;
  }

  /** The summary sentence of a requested-parent group. */
  function groupSummary(row: GroupRow): string {
    const values = { count: row.members.length, name: row.requested_name, election: textOf(row.election.name) };
    return row.kind === 'requested-party'
      ? t('adminApp.pendingTasks.group.candidates', values)
      : t('adminApp.pendingTasks.group.organizations', values);
  }

  /** What accepting a requested-parent group would do. */
  function acceptEffect(row: GroupRow): string {
    const effect = row.accept_effect;
    const party = effect.type === 'link' ? textOf(effect.name) : row.requested_name;
    return t(ACCEPT_EFFECT_KEYS[effect.type], { party });
  }

  /** The address of the queue for `query`. */
  function queueHref(query: PendingTasksListQuery): string {
    const search = serializePendingTasksQuery(query);
    return search === '?' ? page.url.pathname : `${page.url.pathname}${search}`;
  }

  function handleSubmit(event: SubmitEvent & { currentTarget: HTMLFormElement }): void {
    event.preventDefault();
    const params = new URLSearchParams();
    for (const [key, value] of new FormData(event.currentTarget))
      if (typeof value === 'string') params.append(key, value);
    goto(queueHref({ ...parsePendingTasksQuery(params), page: 1 }), { reset: false });
  }
</script>

{#snippet kindCell(row: QueueRow)}{t(QUEUE_KIND_KEYS[row.kind])}{/snippet}

{#snippet contestantLink(entityType: string, entityId: string, name: string)}
  {@const href = contestantHref(entityType, entityId)}
  {#if href}<a class="link" {href}>{name}</a>{:else}{name}{/if}
{/snippet}

{#snippet subjectCell(row: QueueRow)}
  {#if row.kind === 'requested-party' || row.kind === 'requested-alliance'}
    {groupSummary(row)}
  {:else if row.kind === 'placeholder'}
    {@render contestantLink(row.entity_type, row.entity_id, textOf(row.name))}
  {:else if row.kind === 'unconfirmed'}
    {@render contestantLink(row.entity_type, row.entity_id, textOf(row.contestant_name))}
  {:else}
    {@render contestantLink(row.entity_type, row.entity_id, namesOf(row.current))}
  {/if}
{/snippet}

{#snippet electionCell(row: QueueRow)}{row.kind === 'name-change' ? '' : textOf(row.election.name)}{/snippet}

{#snippet groupDetails(row: GroupRow)}
  <ul class="ps-md list-disc">
    {#each row.members as member (member.nomination_id)}
      <li>
        {@render contestantLink(member.entity_type, member.entity_id, textOf(member.contestant_name))},
        {textOf(member.constituency.name)}
      </li>
    {/each}
  </ul>
  <p data-testid="admin-pending-tasks-accept-effect">{acceptEffect(row)}</p>
  {#if row.parent_required}
    <p class="text-warning">{t('adminApp.pendingTasks.parentRequired.group')}</p>
  {/if}
{/snippet}

{#snippet placeholderDetails(row: PlaceholderRow)}
  <p>{textOf(row.constituency.name)}</p>
  <p>{t('adminApp.pendingTasks.placeholder.children', { count: row.children_count })}</p>
  {#if row.parent_required}
    <p class="text-warning">{t('adminApp.pendingTasks.parentRequired.placeholder')}</p>
  {/if}
{/snippet}

{#snippet unconfirmedDetails(row: UnconfirmedRow)}
  <p>{textOf(row.constituency.name)}</p>
  {#if row.election_symbol}
    <p>{t('adminApp.pendingTasks.unconfirmed.symbol', { symbol: row.election_symbol })}</p>
  {/if}
  {#if !row.entity_confirmed}
    <p>{t('adminApp.pendingTasks.unconfirmed.entityUnconfirmed')}</p>
  {/if}
{/snippet}

{#snippet detailsCell(row: QueueRow)}
  {#if row.kind === 'requested-party' || row.kind === 'requested-alliance'}
    {@render groupDetails(row)}
  {:else if row.kind === 'placeholder'}
    {@render placeholderDetails(row)}
  {:else if row.kind === 'unconfirmed'}
    {@render unconfirmedDetails(row)}
  {:else}
    {namesOf(row.requested)}
  {/if}
{/snippet}

{#snippet requestedCell(row: QueueRow)}
  <time datetime={row.sort_at}>{new Date(row.sort_at).toLocaleString(ctx.locale)}</time>
{/snippet}

<MainContent title={t('adminApp.pendingTasks.title')}>
  <p class="mb-md text-center">{t('adminApp.pendingTasks.description')}</p>

  <div class="gap-md flex w-full flex-col">
    {#if queuePage && !data.mayResolve}
      <p class="text-center" data-testid="admin-pending-tasks-read-only">{t('adminApp.pendingTasks.readOnly')}</p>
    {/if}

    <form method="GET" role="search" class="gap-sm flex flex-wrap items-end" onsubmit={handleSubmit}>
      <label class="flex flex-col">
        <span>{t('adminApp.pendingTasks.filters.kind')}</span>
        <select name="kind" class="select select-bordered" data-testid="admin-pending-tasks-filter-kind">
          <option value="">{t('adminApp.pendingTasks.filters.all')}</option>
          {#each QUEUE_KINDS as kind (kind)}
            <option value={kind} selected={kind === data.query.kind}>{t(QUEUE_KIND_KEYS[kind])}</option>
          {/each}
        </select>
      </label>
      <label class="flex flex-col">
        <span>{t('adminApp.pendingTasks.filters.election')}</span>
        <select name="election" class="select select-bordered" data-testid="admin-pending-tasks-filter-election">
          <option value="">{t('adminApp.pendingTasks.filters.all')}</option>
          {#each queuePage?.elections ?? [] as election (election.id)}
            <option value={election.id} selected={election.id === data.query.election}>{textOf(election.name)}</option>
          {/each}
        </select>
      </label>
      <div class="flex grow flex-col">
        <label for={searchId}>{t('adminApp.pendingTasks.search.label')}</label>
        <input
          id={searchId}
          type="search"
          name="q"
          class="input input-bordered w-full"
          value={data.query.q ?? ''}
          placeholder={t('adminApp.pendingTasks.search.placeholder')}
          data-testid="admin-pending-tasks-search-input" />
      </div>
      <button type="submit" class="btn btn-primary" data-testid="admin-pending-tasks-apply"
        >{t('adminApp.pendingTasks.filters.apply')}</button>
      {#if narrowedByFilter || data.query.q}
        <a class="btn btn-ghost" href={queueHref({ page: 1 })} data-testid="admin-pending-tasks-clear"
          >{t('adminApp.pendingTasks.filters.clear')}</a>
      {/if}
    </form>

    {#if data.error}
      <p class="text-error text-center" role="alert" data-testid="admin-pending-tasks-load-failed">
        {t('adminApp.pendingTasks.loadFailed')}
      </p>
    {:else if queuePage}
      <p aria-live="polite" data-testid="admin-pending-tasks-total">
        {t('adminApp.pendingTasks.pager.total', { total: queuePage.total })}
      </p>
      {#if queuePage.rows.length > 0}
        <AdminTable
          rows={queuePage.rows}
          rowId={(row) => row.id}
          columns={tableColumns}
          caption={t('adminApp.pendingTasks.title')}
          regionLabel={t('adminApp.pendingTasks.regionLabel')}
          regionTestId="admin-pending-tasks-scroll-region"
          tableTestId="admin-pending-tasks-table"
          rowTestId="admin-pending-tasks-row" />
      {:else if narrowed || queuePage.total > 0}
        <p class="text-center" data-testid="admin-pending-tasks-no-result">{t('adminApp.pendingTasks.noResults')}</p>
      {:else}
        <p class="text-center" data-testid="admin-pending-tasks-empty">{t('adminApp.pendingTasks.empty')}</p>
      {/if}
      {#if pageCount > 1 || data.query.page > 1}
        <nav
          aria-label={t('adminApp.pendingTasks.pager.label')}
          class="gap-sm flex flex-wrap items-center justify-center"
          data-testid="admin-pending-tasks-pager">
          {#if data.query.page > 1}
            <Button
              href={queueHref({ ...data.query, page: data.query.page - 1 })}
              text={t('adminApp.pendingTasks.pager.previous')}
              data-testid="admin-pending-tasks-previous" />
          {/if}
          <span>{t('adminApp.pendingTasks.pager.pageOf', { page: data.query.page, pages: pageCount })}</span>
          {#if data.query.page < pageCount}
            <Button
              href={queueHref({ ...data.query, page: data.query.page + 1 })}
              text={t('adminApp.pendingTasks.pager.next')}
              data-testid="admin-pending-tasks-next" />
          {/if}
        </nav>
      {/if}
    {/if}
  </div>
</MainContent>
