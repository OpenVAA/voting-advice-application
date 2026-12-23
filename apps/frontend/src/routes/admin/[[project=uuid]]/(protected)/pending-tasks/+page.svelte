<!--@component

# Admin pending-tasks queue

The tasks that wait for an administrator, oldest first, in one table: groups of nominations that ask for a party or an alliance not yet in the project, unconfirmed parties, unconfirmed nominations and name changes.

- The URL holds the kind, the election, the search and the page, so a view can be reloaded, bookmarked and shared, and every change is a navigation the server load answers.
- The filters and the search are one GET form, which works without JavaScript; with it, it navigates without reloading or scrolling, and focus moves to the page's heading, as after every navigation. A new search or filter starts at the first page.
- A requested-parent group names the requested party, the election and how many ask for it, lists them with their constituencies and says what accepting would do.
- A user who may resolve tasks selects rows with their checkboxes, or every row of the page with the header's, and accepts or rejects them together from the bar above the table, which says what each will do before it is done. The page then reports what became of each row, moves focus to the report and reloads the queue. Dismiss message removes the report and moves focus to the queue's table, or to the page's heading when no table is shown. The selection is dropped when the kind, the election, the search or the page changes.
- The same user resolves a row on its own from its Actions cell: a group in the resolve dialog, which links it to a chosen party, creates one or rejects it; an unconfirmed party by confirming, merging or removing it; a nomination by confirming it; a name change by approving or rejecting it. One row's action is posted through the same form and reported in the same way.
- The resolve dialog is the page's, not the row's, so that a dialog still open after the queue reloads, such as one reporting a logo that was not saved, outlives its row. A created party's logo is posted to `?/uploadPartyImage` after the create.
- The nomination rows ask the right to resolve nominations and the name changes the right to decide names: a user with only one sees the actions and the checkboxes of only those rows, and the bulk actions leave the other rows out. A user who may read the queue but resolve none of it, or none of the kind the view is narrowed to, is told so, and sees no checkbox and no action.
- An unconfirmed party that is itself not confirmed says so, with a link to the party's page: confirming its nomination does not confirm the party.
- An empty queue says that there are no pending tasks; a search or filter that finds nothing, or a page past the last, says that nothing matches; a queue that could not be read says so.
-->

<script lang="ts">
  import { PENDING_TASK_KINDS } from '@openvaa/app-shared';
  import { tick, untrack } from 'svelte';
  import { SvelteSet } from 'svelte/reactivity';
  import { EmptyState } from '#lib/admin/components/emptyState/index.ts';
  import { FormField } from '#lib/admin/components/formField/index.ts';
  import { AdminPage } from '#lib/admin/components/page/index.ts';
  import { StatusBanner } from '#lib/admin/components/statusBanner/index.ts';
  import { AdminTable } from '#lib/admin/components/table/index.ts';
  import { queueColumns } from '#lib/admin/pendingTasks/columns.ts';
  import {
    ActionResultReport,
    BulkActionBar,
    ResolveRequestDialog,
    RowActions
  } from '#lib/admin/pendingTasks/components/index.ts';
  import { acceptEffectKey, isAllianceRow, QUEUE_KIND_KEYS, rowKindKey } from '#lib/admin/pendingTasks/labels.ts';
  import {
    parsePendingTasksQuery,
    pendingTasksPageCount,
    serializePendingTasksQuery
  } from '#lib/admin/pendingTasks/listQuery.ts';
  import { mayResolveAny, mayResolveRow } from '#lib/admin/pendingTasks/resolveRights.ts';
  import { namesText, nameText, rowSubject } from '#lib/admin/pendingTasks/subject.ts';
  import { actionRefusal } from '#lib/admin/utils/actionRefusal.ts';
  import { listHref, searchParamsOf } from '#lib/admin/utils/urlList.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { getAdminContext } from '#lib/contexts/admin/index.ts';
  import { match as isServedEntityType } from '#lib/routes/matchers/servedEntityType.ts';
  import { applyAction, deserialize, enhance } from '$app/forms';
  import { goto, refreshAll } from '$app/navigation';
  import { page } from '$app/state';
  import type {
    EntityNames,
    LocalizedString,
    NominationAction,
    NominationActionResult,
    PendingTask
  } from '@openvaa/app-shared';
  import type { AdminColumn, AdminTableSelection } from '#lib/admin/components/table/index.ts';
  import type { BulkPlan } from '#lib/admin/pendingTasks/bulkPlan.ts';
  import type { RequestGroupRow } from '#lib/admin/pendingTasks/components/index.ts';
  import type { ActionRefusal } from '#lib/admin/utils/actionRefusal.ts';
  import type { PendingTasksQuery } from '#lib/api/adminWriter.ts';
  import type { TranslationKey } from '#types/index.ts';
  import type { SubmitFunction } from '$app/forms';
  import type { PageData } from './$types';

  let { data }: { data: PageData } = $props();

  // `t` and `getRoute` are stable references; `locale` is a reactive accessor and is read as `ctx.locale`.
  const ctx = getAdminContext();
  const { t, getRoute } = ctx;

  /** The message of each way the apply action is refused. */
  const REFUSAL_KEYS = {
    forbidden: 'adminApp.pendingTasks.result.forbidden',
    invalid: 'adminApp.pendingTasks.result.invalid',
    failed: 'adminApp.pendingTasks.result.failed'
  } as const satisfies Record<ActionRefusal, TranslationKey>;

  type GroupRow = Extract<PendingTask, { kind: 'requested-party' | 'requested-alliance' }>;
  type ProvisionalRow = Extract<PendingTask, { kind: 'provisional' }>;
  type UnconfirmedRow = Extract<PendingTask, { kind: 'unconfirmed' }>;
  type NameChangeRow = Extract<PendingTask, { kind: 'name-change' }>;

  const queuePage = $derived(data.page);
  /** Whether the user may resolve a row of the kind the view shows, which brings the selection, the bulk actions and the Actions column. */
  const mayResolveSome = $derived(mayResolveAny(data.mayResolve, data.query.kind));
  const pageCount = $derived(queuePage ? pendingTasksPageCount(queuePage.total) : 1);
  const narrowed = $derived(!!data.query.q || !!data.query.kind || !!data.query.election);
  const narrowedByFilter = $derived(!!data.query.kind || !!data.query.election);

  const tableColumns: Array<AdminColumn<PendingTask>> = $derived([
    ...queueColumns(data.query.kind).map(({ id, label }): AdminColumn<PendingTask> => {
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
    }),
    ...(mayResolveSome
      ? [
          {
            id: 'actions',
            header: t('adminApp.pendingTasks.columns.actions'),
            cell: actionsCell,
            cellTestId: 'admin-pending-tasks-cell-actions'
          }
        ]
      : [])
  ]);

  /** A localized or plain name in the current locale, or the no-name text. */
  function textOf(value: string | LocalizedString | null | undefined): string {
    return nameText(value, ctx.locale, t('adminApp.pendingTasks.noName'));
  }

  /** An entity's names as one line: a candidate's first and last name, an organization's name with its short name. */
  function namesOf(names: EntityNames | NameChangeRow['current']): string {
    return namesText(names, ctx.locale, t('adminApp.pendingTasks.noName'));
  }

  ////////////////////////////////////////////////////////////////////
  // Selection and bulk actions
  ////////////////////////////////////////////////////////////////////

  /** The selected row ids. */
  const selected = new SvelteSet<string>();
  const queryKey = $derived(serializePendingTasksQuery(data.query));
  $effect(() => {
    void queryKey;
    untrack(() => selected.clear());
  });

  const selection: AdminTableSelection<PendingTask> | undefined = $derived(
    mayResolveSome
      ? {
          selected,
          label: (row) =>
            t('adminApp.pendingTasks.select.row', {
              subject: rowSubject(row, ctx.locale, t('adminApp.pendingTasks.noName'))
            }),
          selectAllLabel: t('adminApp.pendingTasks.select.all'),
          onChange: (next) => {
            selected.clear();
            for (const id of next) selected.add(id);
          },
          isSelectable: (row) => mayResolveRow(row, data.mayResolve)
        }
      : undefined
  );

  /** The answer of the `apply` action this page reads. */
  type ApplyDone = { type: 'done'; results: Array<NominationActionResult>; noticeFailed: boolean };

  let applyForm = $state<HTMLFormElement | undefined>();
  /** The `actions` field of the next post. */
  let applyField = $state('');
  /** A plan being applied, the rows it was made from, which name the rows of its report, and who waits for its results. */
  type Sending = {
    plan: BulkPlan;
    rows: ReadonlyArray<PendingTask>;
    settle: (results: Array<NominationActionResult> | undefined) => void;
  };
  /** The plan being applied. */
  let sending: Sending | null = null;
  let applying = $state(false);
  /** The latest report; `key` remounts it, so each new one takes focus. */
  let report = $state<{
    key: number;
    plan: BulkPlan;
    rows: ReadonlyArray<PendingTask>;
    results: Array<NominationActionResult>;
    noticeFailed: boolean;
  } | null>(null);
  let reportRef = $state<ActionResultReport | undefined>();
  /** The latest refusal of a whole call, as the status line announces it; every value is a failure, so the line's tone is `error`. */
  let status = $state<TranslationKey | null>(null);

  /**
   * Post a plan through the apply form. Answers its results, or `undefined` when the call as a whole did not land.
   *
   * One plan is sent at a time: `sending` is claimed synchronously, before the post, so a plan applied while another is still being sent posts nothing and is answered `undefined` at once.
   */
  async function apply(plan: BulkPlan): Promise<Array<NominationActionResult> | undefined> {
    if (applying || sending || !applyForm) return undefined;
    const form = applyForm;
    let resolveResults: Sending['settle'] | undefined;
    const results = new Promise<Array<NominationActionResult> | undefined>((resolve) => {
      resolveResults = resolve;
    });
    const claim: Sending = { plan, rows: queuePage?.rows ?? [], settle: (answer) => resolveResults?.(answer) };
    sending = claim;
    try {
      applyField = JSON.stringify(plan.actions);
      await tick();
      form.requestSubmit();
    } catch {
      if (sending === claim) sending = null;
      claim.settle(undefined);
    }
    return results;
  }

  /** Send one action for one row, through the same form and report as a bulk plan. */
  async function applyOne(row: PendingTask, action: NominationAction): Promise<NominationActionResult | undefined> {
    const results = await apply({
      actions: [action],
      rowIdOfAction: [row.id],
      skipped: [],
      counts: { link: 0, create: 0, confirm: 0, approve: 0, reject: 0, deleteParty: 0, deleteAlliance: 0 }
    });
    return results?.[0];
  }

  ////////////////////////////////////////////////////////////////////
  // Resolving a group and a created party's logo
  ////////////////////////////////////////////////////////////////////

  let resolveDialog = $state<ResolveRequestDialog | undefined>();
  /** The group the resolve dialog was opened for, which names the row of its report. */
  let resolving: RequestGroupRow | null = null;

  function openResolve(row: RequestGroupRow): void {
    resolving = row;
    resolveDialog?.open(row);
  }

  function applyResolve(action: NominationAction): Promise<NominationActionResult | undefined> {
    return resolving ? applyOne(resolving, action) : Promise.resolve(undefined);
  }

  /** Upload a created party's logo. Whether it was saved; a failure is answered, never thrown. */
  async function uploadPartyImage(id: string, version: string, file: File): Promise<boolean> {
    try {
      const body = new FormData();
      body.set('id', id);
      body.set('expectedVersion', version);
      body.set('image', file);
      const response = await fetch('?/uploadPartyImage', {
        method: 'POST',
        body,
        headers: { 'x-sveltekit-action': 'true' }
      });
      const result = deserialize(await response.text());
      return result.type === 'success' && result.data?.type === 'saved';
    } catch {
      return false;
    }
  }

  /** Remove the report and move focus to the queue's table, or to the page's heading when the queue shows no table. */
  async function dismissReport(): Promise<void> {
    report = null;
    await tick();
    const region = document.querySelector<HTMLElement>('[data-testid="admin-pending-tasks-scroll-region"]');
    if (region) return region.focus();
    const heading = document.querySelector<HTMLElement>('h1');
    if (heading && !heading.hasAttribute('tabindex')) heading.setAttribute('tabindex', '-1');
    heading?.focus();
  }

  /** The enhance callback of the apply form. */
  function submit(): ReturnType<SubmitFunction<ApplyDone>> {
    const sent = sending;
    sending = null;
    status = null;
    applying = true;
    return async ({ result }) => {
      let results: Array<NominationActionResult> | undefined;
      try {
        if (result.type === 'redirect') return applyAction(result);
        if (result.type === 'success' && result.data?.type === 'done' && sent) {
          results = result.data.results;
          report = {
            key: (report?.key ?? 0) + 1,
            plan: sent.plan,
            rows: sent.rows,
            results: result.data.results,
            noticeFailed: result.data.noticeFailed
          };
          selected.clear();
          await refreshAll();
        } else {
          status = REFUSAL_KEYS[actionRefusal(result)];
        }
      } finally {
        applying = false;
        sent?.settle(results);
      }
    };
  }

  /** The Admin App page of an entity, for the entity types it serves. */
  function contestantHref(entityType: string, entityId: string): string | undefined {
    return isServedEntityType(entityType)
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
    return t(acceptEffectKey(effect.type, isAllianceRow(row)), { party });
  }

  /** The address of the queue for `query`. */
  function queueHref(query: PendingTasksQuery): string {
    return listHref(page.url.pathname, serializePendingTasksQuery(query));
  }

  function handleSubmit(event: SubmitEvent & { currentTarget: HTMLFormElement }): void {
    event.preventDefault();
    goto(queueHref({ ...parsePendingTasksQuery(searchParamsOf(event.currentTarget)), page: 1 }), { reset: false });
  }
</script>

{#snippet kindCell(row: PendingTask)}{t(rowKindKey(row))}{/snippet}

{#snippet contestantLink(entityType: string, entityId: string, name: string)}
  {@const href = contestantHref(entityType, entityId)}
  {#if href}<a class="link" {href}>{name}</a>{:else}{name}{/if}
{/snippet}

{#snippet subjectCell(row: PendingTask)}
  {#if row.kind === 'requested-party' || row.kind === 'requested-alliance'}
    {groupSummary(row)}
  {:else if row.kind === 'provisional'}
    {@render contestantLink(row.entity_type, row.entity_id, textOf(row.name))}
  {:else if row.kind === 'unconfirmed'}
    {@render contestantLink(row.entity_type, row.entity_id, textOf(row.contestant_name))}
  {:else}
    {@render contestantLink(row.entity_type, row.entity_id, namesOf(row.current))}
  {/if}
{/snippet}

{#snippet electionCell(row: PendingTask)}{row.kind === 'name-change' ? '' : textOf(row.election.name)}{/snippet}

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
    <p class="text-warning">
      {t(
        isAllianceRow(row)
          ? 'adminApp.pendingTasks.parentRequired.group.alliance'
          : 'adminApp.pendingTasks.parentRequired.group.party'
      )}
    </p>
  {/if}
{/snippet}

{#snippet provisionalDetails(row: ProvisionalRow)}
  {@const partyHref = contestantHref(row.entity_type, row.entity_id)}
  <p>{textOf(row.constituency.name)}</p>
  <p>
    {t(
      isAllianceRow(row)
        ? 'adminApp.pendingTasks.provisional.children.alliance'
        : 'adminApp.pendingTasks.provisional.children.party',
      { count: row.children_count }
    )}
  </p>
  {#if row.parent_required}
    <p class="text-warning">
      {t(
        isAllianceRow(row)
          ? 'adminApp.pendingTasks.parentRequired.provisional.alliance'
          : 'adminApp.pendingTasks.parentRequired.provisional.party'
      )}
    </p>
  {/if}
  {#if !row.entity_confirmed}
    <p data-testid="admin-pending-tasks-party-unconfirmed">
      {t('adminApp.pendingTasks.unconfirmed.entityUnconfirmed')}
      {#if partyHref}
        <a class="link" href={partyHref}>{t('adminApp.pendingTasks.provisional.openParty')}</a>
      {/if}
    </p>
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

{#snippet detailsCell(row: PendingTask)}
  {#if row.kind === 'requested-party' || row.kind === 'requested-alliance'}
    {@render groupDetails(row)}
  {:else if row.kind === 'provisional'}
    {@render provisionalDetails(row)}
  {:else if row.kind === 'unconfirmed'}
    {@render unconfirmedDetails(row)}
  {:else}
    {namesOf(row.requested)}
  {/if}
{/snippet}

{#snippet actionsCell(row: PendingTask)}
  <RowActions
    {row}
    parents={data.parents}
    mayResolve={mayResolveRow(row, data.mayResolve)}
    pending={applying}
    onSubmit={(action) => applyOne(row, action)}
    onResolve={openResolve} />
{/snippet}

{#snippet requestedCell(row: PendingTask)}
  <time datetime={row.sort_at}>{new Date(row.sort_at).toLocaleString(ctx.locale)}</time>
{/snippet}

<AdminPage title={t('adminApp.pendingTasks.title')}>
  {#snippet ingress()}
    <p>{t('adminApp.pendingTasks.description')}</p>
  {/snippet}

  <div class="gap-md flex w-full flex-col">
    {#if queuePage && !mayResolveSome}
      <p class="text-center" data-testid="admin-pending-tasks-read-only">{t('adminApp.pendingTasks.readOnly')}</p>
    {/if}

    <StatusBanner
      mode="live"
      tone="error"
      message={status ? t(status) : undefined}
      data-testid="admin-pending-tasks-status" />

    {#if report}
      {#key report.key}
        <!-- bind: keep — reportRef is a $state single ref; focused after the create dialog closes -->
        <ActionResultReport
          bind:this={reportRef}
          results={report.results}
          rowIdOfAction={report.plan.rowIdOfAction}
          skipped={report.plan.skipped}
          rows={report.rows}
          noticeFailed={report.noticeFailed}
          onDismiss={dismissReport} />
      {/key}
    {/if}

    {#if mayResolveSome}
      <!-- bind: keep — applyForm is a $state single ref; submitted from the bar's callback -->
      <form method="POST" action="?/apply" hidden bind:this={applyForm} use:enhance={submit}>
        <input type="hidden" name="actions" value={applyField} />
      </form>
      <!-- bind: keep — resolveDialog is a $state single ref; opened from a row's Resolve -->
      <ResolveRequestDialog
        bind:this={resolveDialog}
        parents={data.parents}
        defaultLocale={queuePage?.default_locale ?? ''}
        onSubmit={applyResolve}
        onUploadImage={uploadPartyImage}
        partyHref={(id) => contestantHref('organization', id)}
        onCreated={() => reportRef?.focus()} />
    {/if}

    <form method="GET" role="search" class="gap-sm flex flex-wrap items-end" onsubmit={handleSubmit}>
      <FormField
        type="select"
        label={t('adminApp.pendingTasks.filters.kind')}
        name="kind"
        value={data.query.kind ?? ''}
        data-testid="admin-pending-tasks-filter-kind">
        <option value="">{t('adminApp.pendingTasks.filters.all')}</option>
        {#each PENDING_TASK_KINDS as kind (kind)}
          <option value={kind}>{t(QUEUE_KIND_KEYS[kind])}</option>
        {/each}
      </FormField>
      <FormField
        type="select"
        label={t('adminApp.common.filters.election')}
        name="election"
        value={data.query.election ?? ''}
        data-testid="admin-pending-tasks-filter-election">
        <option value="">{t('adminApp.pendingTasks.filters.all')}</option>
        {#each queuePage?.elections ?? [] as election (election.id)}
          <option value={election.id}>{textOf(election.name)}</option>
        {/each}
      </FormField>
      <FormField
        type="search"
        label={t('adminApp.common.search.label')}
        name="q"
        value={data.query.q ?? ''}
        placeholder={t('adminApp.pendingTasks.search.placeholder')}
        containerProps={{ class: 'grow' }}
        data-testid="admin-pending-tasks-search-input" />
      <Button
        type="submit"
        variant="prominent"
        class="w-auto"
        text={t('adminApp.pendingTasks.filters.apply')}
        data-testid="admin-pending-tasks-apply" />
      {#if narrowedByFilter || data.query.q}
        <Button
          href={queueHref({ page: 1 })}
          text={t('adminApp.common.filters.clear')}
          class="w-auto"
          data-testid="admin-pending-tasks-clear" />
      {/if}
    </form>

    {#if data.error}
      <StatusBanner
        mode="alert"
        tone="error"
        message={t('adminApp.pendingTasks.loadFailed')}
        data-testid="admin-pending-tasks-load-failed" />
    {:else if queuePage}
      <p aria-live="polite" data-testid="admin-pending-tasks-total">
        {t('adminApp.pendingTasks.pager.total', { total: queuePage.total })}
      </p>
      {#if mayResolveSome && queuePage.rows.length > 0}
        <BulkActionBar
          rows={queuePage.rows}
          {selected}
          mayResolve={data.mayResolve}
          onApply={(plan) => void apply(plan)}
          pending={applying} />
      {/if}
      <AdminTable
        rows={queuePage.rows}
        rowId={(row) => row.id}
        columns={tableColumns}
        caption={t('adminApp.pendingTasks.title')}
        regionLabel={t('adminApp.pendingTasks.regionLabel')}
        regionTestId="admin-pending-tasks-scroll-region"
        tableTestId="admin-pending-tasks-table"
        rowTestId="admin-pending-tasks-row"
        {selection}
        pagination={{
          page: data.query.page,
          pageCount,
          href: (pageNumber) => queueHref({ ...data.query, page: pageNumber }),
          navTestId: 'admin-pending-tasks-pager',
          previousTestId: 'admin-pending-tasks-previous',
          nextTestId: 'admin-pending-tasks-next'
        }}>
        {#snippet empty()}
          {#if narrowed || queuePage.total > 0}
            <EmptyState message={t('adminApp.pendingTasks.noResults')} data-testid="admin-pending-tasks-no-result" />
          {:else}
            <EmptyState message={t('adminApp.pendingTasks.empty')} data-testid="admin-pending-tasks-empty" />
          {/if}
        {/snippet}
      </AdminTable>
    {/if}
  </div>
</AdminPage>
