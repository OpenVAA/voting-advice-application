<!--@component

# Admin support queue

The project's support tickets, oldest first, in one table: each ticket's reference, category, time, state and what became of the email to the administrators who asked to be told and the explicit contact, with its message, reply address and the details sent with it behind a disclosure.

- The URL holds the state, the category, the search, the page and an opened ticket, so a view can be reloaded, bookmarked and shared, and every change is a navigation the server load answers. The state shown by default is open.
- The filters and the search are one GET form, which works without JavaScript; with it, it navigates without reloading or scrolling, and focus moves to the page's heading, as after every navigation. A new search or filter starts at the first page and closes an opened ticket.
- `?ticket=<id>` opens that ticket's details, moves focus to them and scrolls them into view; the link in a notification email opens it. The ticket is found whatever its state, unless the address names one.
- A message is shown as plain text, line breaks kept. A reply address the sender did not confirm by signing in is marked unverified. A purged ticket says that its personal details were erased.
- A user who may resolve tickets selects rows with their checkboxes, or every row of the page with the header's, and resolves, reopens, marks as spam or deletes them from the bar above the table, with an optional resolution note. With no row selected the bar's buttons stay in the Tab order and are described by the count of selected tickets. Delete asks first. A ticket that changed since the page was loaded is left as it is and named in the report, which the polite status region announces; the queue then reloads.
- A user who may read the tickets but not resolve them sees no checkbox, no bar and no action.
- An administrator with a direct grant on the project has a switch that asks for an email about each new ticket.
- Below the table, Previous and Next carry the query, around the current page's number and the number of pages. A page past the last says it has no tickets and links to the first page.
-->

<script lang="ts">
  import { SUPPORT_TICKET_CATEGORIES } from '@openvaa/app-shared';
  import { tick } from 'svelte';
  import { CollectionList } from '#lib/admin/components/collectionList/index.ts';
  import { FormField } from '#lib/admin/components/formField/index.ts';
  import { AdminPage } from '#lib/admin/components/page/index.ts';
  import { createRowSelection } from '#lib/admin/components/selection/index.ts';
  import { StatusBanner } from '#lib/admin/components/statusBanner/index.ts';
  import { SUPPORT_COLUMNS } from '#lib/admin/support/columns.ts';
  import { SupportTicketActionBar, SupportTicketDetails } from '#lib/admin/support/components/index.ts';
  import { notifyStateKey, STATUS_KEYS } from '#lib/admin/support/labels.ts';
  import {
    DEFAULT_SUPPORT_STATUS,
    parseSupportQuery,
    SUPPORT_STATUS_FILTERS,
    supportHref,
    supportPageCount
  } from '#lib/admin/support/listQuery.ts';
  import { actionRefusal } from '#lib/admin/utils/actionRefusal.ts';
  import { joinWords } from '#lib/admin/utils/joinWords.ts';
  import { getAdminContext } from '#lib/contexts/admin/index.ts';
  import { CATEGORY_KEYS } from '#lib/support/labels.ts';
  import { FOCUS_ON_NAV_SELECTOR } from '#lib/utils/focusNavigationTarget.ts';
  import { afterNavigate, refreshAll } from '$app/navigation';
  import { page } from '$app/state';
  import type { SupportResolveResult, SupportTicketRow, SupportTicketStatus } from '@openvaa/app-shared';
  import type { FilterField } from '#lib/admin/components/filterBar/index.ts';
  import type { StatusBannerTone } from '#lib/admin/components/statusBanner/index.ts';
  import type { AdminColumn } from '#lib/admin/components/table/index.ts';
  import type { SupportQuery } from '#lib/admin/support/listQuery.ts';
  import type { ActionRefusal } from '#lib/admin/utils/actionRefusal.ts';
  import type { CommandResult } from '#lib/commands/index.ts';
  import type { TranslationKey } from '#types/index.ts';
  import type { PageData } from './$types';

  let { data }: { data: PageData } = $props();

  // `t` and `commands` are stable references; `locale` is a reactive accessor and is read as `ctx.locale`.
  const ctx = getAdminContext();
  const { t, commands } = ctx;

  /** The message of each way an action is refused. */
  const REFUSAL_KEYS = {
    forbidden: 'adminApp.support.result.forbidden',
    invalid: 'adminApp.support.result.invalid',
    failed: 'adminApp.support.result.failed'
  } as const satisfies Record<ActionRefusal, TranslationKey>;

  const queuePage = $derived(data.page);
  const mayResolve = $derived(!!queuePage?.may_resolve);
  const pageCount = $derived(queuePage ? supportPageCount(queuePage.total) : 1);

  const filterFields = $derived.by((): Array<FilterField> => {
    const { status, category, q } = data.query;
    return [
      {
        type: 'select',
        name: 'status',
        label: t('adminApp.support.filters.status'),
        value: status,
        defaultValue: DEFAULT_SUPPORT_STATUS,
        options: SUPPORT_STATUS_FILTERS.map((value) => ({ value, label: t(STATUS_KEYS[value]) }))
      },
      {
        type: 'select',
        name: 'category',
        label: t('adminApp.support.filters.category'),
        value: category,
        options: SUPPORT_TICKET_CATEGORIES.map((value) => ({ value, label: t(CATEGORY_KEYS[value]) }))
      },
      { type: 'search', name: 'q', value: q, placeholder: t('adminApp.support.search.placeholder') }
    ];
  });

  const tableColumns: Array<AdminColumn<SupportTicketRow>> = $derived(
    SUPPORT_COLUMNS.map(({ id, label }): AdminColumn<SupportTicketRow> => {
      const header = t(label);
      const cellTestId = `admin-support-cell-${id}`;
      switch (id) {
        case 'reference':
          return {
            id,
            header,
            rowHeader: true,
            cell: referenceCell,
            cellTestId,
            cellClass: 'tabular-nums whitespace-nowrap'
          };
        case 'category':
          return { id, header, cell: categoryCell, cellTestId };
        case 'created':
          return { id, header, cell: createdCell, cellTestId, cellClass: 'whitespace-nowrap' };
        case 'status':
          return { id, header, cell: statusCell, cellTestId };
        case 'notification':
          return { id, header, cell: notificationCell, cellTestId };
        case 'details':
          return { id, header, cell: detailsCell, cellTestId };
      }
    })
  );

  ////////////////////////////////////////////////////////////////////
  // Selection, actions and their report
  ////////////////////////////////////////////////////////////////////

  const selection = createRowSelection<SupportTicketRow>({
    rows: () => queuePage?.rows ?? [],
    rowId: (row) => row.id,
    queryKey: () => supportHref('', data.query),
    label: (row) => t('adminApp.support.select.row', { reference: row.reference }),
    selectAllLabel: () => t('adminApp.support.select.all')
  });

  let note = $state('');
  /** The opt-in switch's state: what the queue last answered, until the switch is pressed. */
  let optedIn = $derived(!!queuePage?.opted_in);
  let pending = $state(false);

  /** The latest report: its text, its tone and a key new per report, so a dismissed report of the same text shows again. */
  let report = $state<{ message: string; tone: StatusBannerTone; key: object } | null>(null);

  /** Give the selected tickets a status, at the versions the page listed them at. */
  async function resolveSelected(status: SupportTicketStatus): Promise<void> {
    const { rows } = selection;
    if (pending || rows.length === 0) return;
    const tickets = rows.map(({ id, version }) => ({ id, version }));
    await act(
      () => commands.resolveTickets({ tickets, status, note }),
      ({ results }) => {
        const { message, tone } = resolveReport(results, new Map(rows.map(({ id, reference }) => [id, reference])));
        show(message, tone);
        selection.clear();
        note = '';
      }
    );
  }

  /** Delete the selected tickets, once the dialog was confirmed. */
  async function deleteSelected(): Promise<void> {
    if (pending || selection.rows.length === 0) return;
    await act(
      () => commands.deleteTickets({ ids: selection.rows.map(({ id }) => id) }),
      ({ count }) => {
        show(t('adminApp.support.result.deleted', { count }), 'success');
        selection.clear();
      }
    );
  }

  /** Save the opt-in switch's new state. While another action runs, or when it is refused, the switch goes back. */
  async function toggleOptIn(): Promise<void> {
    if (pending) {
      optedIn = !optedIn;
      return;
    }
    const wanted = optedIn;
    const saved = await act(
      () => commands.setSupportNotices({ wanted }),
      () => show(t(wanted ? 'adminApp.support.optIn.on' : 'adminApp.support.optIn.off'), 'success')
    );
    if (!saved) optedIn = !!queuePage?.opted_in;
  }

  /**
   * Run a Command, report what it did and read the queue again, or report why it did nothing.
   * @returns Whether it succeeded.
   */
  async function act<TData>(
    run: () => Promise<CommandResult<TData, unknown>>,
    onDone: (data: TData) => void
  ): Promise<boolean> {
    pending = true;
    try {
      const result = await run();
      if (result.type !== 'success') {
        show(t(REFUSAL_KEYS[actionRefusal(result)]), 'error');
        return false;
      }
      onDone(result.data);
      await refreshAll();
      await tick();
      // The reload can remove the control that was pressed, such as the bar with the last ticket of the view.
      if (document.activeElement === document.body) document.querySelector<HTMLElement>('h1')?.focus();
      return true;
    } finally {
      pending = false;
    }
  }

  /** Show a report in the status region. */
  function show(message: string, tone: StatusBannerTone): void {
    report = { message, tone, key: {} };
  }

  /** The report of a resolve: how many were updated, and which were left as they were and why. */
  function resolveReport(
    results: ReadonlyArray<SupportResolveResult>,
    references: ReadonlyMap<string, string>
  ): { message: string; tone: StatusBannerTone } {
    function referencesOf(outcome: SupportResolveResult['outcome']): string {
      const named = results.filter((result) => result.outcome === outcome).map(({ id }) => references.get(id) ?? id);
      return joinWords(named, ctx.locale);
    }
    const done = results.filter((result) => result.outcome === 'done').length;
    const changed = referencesOf('changed');
    const notFound = referencesOf('not-found');
    const sentences = [t('adminApp.support.result.done', { count: done })];
    if (changed) sentences.push(t('adminApp.support.result.changed', { references: changed }));
    if (notFound) sentences.push(t('adminApp.support.result.notFound', { references: notFound }));
    return { message: sentences.join(' '), tone: changed || notFound ? 'warning' : 'success' };
  }

  ////////////////////////////////////////////////////////////////////
  // The opened ticket
  ////////////////////////////////////////////////////////////////////

  // The root layout's focus reset lands on the opened ticket's summary without scrolling to it.
  afterNavigate(() => {
    document.querySelector(FOCUS_ON_NAV_SELECTOR)?.scrollIntoView({ block: 'center' });
  });

  ////////////////////////////////////////////////////////////////////
  // Addresses
  ////////////////////////////////////////////////////////////////////

  /** The address of the queue for `query`. */
  function queueHref(query: SupportQuery): string {
    return supportHref(page.url.pathname, query);
  }
</script>

{#snippet referenceCell(row: SupportTicketRow)}{row.reference}{/snippet}

{#snippet categoryCell(row: SupportTicketRow)}{t(CATEGORY_KEYS[row.category])}{/snippet}

{#snippet createdCell(row: SupportTicketRow)}
  <time datetime={row.created_at}>{new Date(row.created_at).toLocaleString(ctx.locale)}</time>
{/snippet}

{#snippet statusCell(row: SupportTicketRow)}{t(STATUS_KEYS[row.status])}{/snippet}

{#snippet notificationCell(row: SupportTicketRow)}{t(notifyStateKey(row.notify_state))}{/snippet}

{#snippet detailsCell(row: SupportTicketRow)}
  <SupportTicketDetails {row} open={row.id === data.query.ticket} />
{/snippet}

{#snippet bulk()}
  <SupportTicketActionBar
    rows={selection.rows}
    {pending}
    bind:note
    onResolve={(status) => void resolveSelected(status)}
    onDelete={() => void deleteSelected()} />
{/snippet}

<AdminPage title={t('adminApp.support.title')}>
  {#snippet ingress()}
    <p>{t('adminApp.support.intro')}</p>
  {/snippet}

  <div class="gap-md flex w-full flex-col">
    <StatusBanner
      mode="live"
      tone={report?.tone ?? 'info'}
      message={report?.message}
      dismissKey={report?.key}
      data-testid="admin-support-status" />

    {#if queuePage?.may_opt_in}
      <FormField
        type="checkbox"
        role="switch"
        label={t('adminApp.support.optIn.label')}
        hint={t('adminApp.support.optIn.hint')}
        bind:checked={optedIn}
        onchange={toggleOptIn}
        data-testid="admin-support-opt-in" />
    {/if}

    <CollectionList
      testIdPrefix="admin-support"
      filters={{ fields: filterFields, href: (params) => queueHref(parseSupportQuery(params)) }}
      rows={queuePage?.rows}
      total={queuePage?.total}
      totalText={t('adminApp.support.total', { total: queuePage?.total ?? 0 })}
      loadError={data.error ? t('adminApp.support.loadFailed') : undefined}
      rowId={(row) => row.id}
      columns={tableColumns}
      caption={t('adminApp.support.title')}
      regionLabel={t('adminApp.support.regionLabel')}
      selection={mayResolve ? selection.table : undefined}
      bulk={mayResolve ? bulk : undefined}
      emptyText={t('adminApp.support.empty')}
      noResultsText={t('adminApp.support.noResults')}
      pagination={{
        page: data.query.page,
        pageCount,
        href: (pageNumber) => queueHref({ ...data.query, page: pageNumber })
      }} />
  </div>
</AdminPage>
