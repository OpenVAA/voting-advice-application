<!--@component

# Admin support queue

The project's support tickets, oldest first, in one table: each ticket's reference, category, time, state and what became of the email to the administrators who asked to be told, with its message, reply address and the details sent with it behind a disclosure.

- The URL holds the state, the category, the search, the page and an opened ticket, so a view can be reloaded, bookmarked and shared, and every change is a navigation the server load answers. The state shown by default is open.
- The filters and the search are one GET form, which works without JavaScript; with it, it navigates without reloading and keeps focus where it is. A new search or filter starts at the first page and closes an opened ticket.
- `?ticket=<id>` opens that ticket's details, moves focus to them and scrolls them into view; the link in a notification email opens it.
- A message is shown as plain text, line breaks kept. A reply address the sender did not confirm by signing in is marked unverified. A purged ticket says that its personal details were erased.
- A user who may resolve tickets selects rows with their checkboxes, or every row of the page with the header's, and resolves, reopens, marks as spam or deletes them from the bar above the table, with an optional resolution note. With no row selected the bar's buttons stay in the Tab order and are described by the count of selected tickets. Delete asks first. A ticket that changed since the page was loaded is left as it is and named in the report, which the polite status region announces; the queue then reloads.
- A user who may read the tickets but not resolve them sees no checkbox, no bar and no action.
- An administrator with a direct grant on the project has a switch that asks for an email about each new ticket.
- Below the table, a link per page carries the query; the current page is marked. A page past the last says it has no tickets and links to the first page.
-->

<script lang="ts">
  import { SUPPORT_RESOLUTION_NOTE_MAX_LENGTH, SUPPORT_TICKET_CATEGORIES } from '@openvaa/app-shared';
  import { tick, untrack } from 'svelte';
  import { SvelteSet } from 'svelte/reactivity';
  import { ConfirmDialog } from '#lib/admin/components/dialog/index.ts';
  import { EmptyState } from '#lib/admin/components/emptyState/index.ts';
  import { FormField } from '#lib/admin/components/formField/index.ts';
  import { AdminPage } from '#lib/admin/components/page/index.ts';
  import { StatusBanner } from '#lib/admin/components/statusBanner/index.ts';
  import { AdminTable } from '#lib/admin/components/table/index.ts';
  import { nameText } from '#lib/admin/pendingTasks/subject.ts';
  import { SUPPORT_COLUMNS } from '#lib/admin/support/columns.ts';
  import { contextKeyLabel, notifyStateKey, STATUS_KEYS } from '#lib/admin/support/labels.ts';
  import {
    parseSupportQuery,
    SUPPORT_STATUS_FILTERS,
    supportPageCount,
    supportPageLinks,
    supportQueryParams
  } from '#lib/admin/support/listQuery.ts';
  import { actionRefusal } from '#lib/admin/utils/actionRefusal.ts';
  import { listHref, searchParamsOf } from '#lib/admin/utils/urlList.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { getAdminContext } from '#lib/contexts/admin/index.ts';
  import { match as isServedEntityType } from '#lib/routes/matchers/servedEntityType.ts';
  import { CATEGORY_KEYS } from '#lib/support/labels.ts';
  import { FOCUS_ON_NAV_SELECTOR } from '#lib/utils/focusNavigationTarget.ts';
  import { applyAction, enhance } from '$app/forms';
  import { afterNavigate, goto, refreshAll } from '$app/navigation';
  import { page } from '$app/state';
  import type { SupportResolveResult, SupportTicketRow } from '@openvaa/app-shared';
  import type { StatusBannerTone } from '#lib/admin/components/statusBanner/index.ts';
  import type { AdminColumn, AdminTableSelection } from '#lib/admin/components/table/index.ts';
  import type { SupportQuery } from '#lib/admin/support/listQuery.ts';
  import type { ActionRefusal } from '#lib/admin/utils/actionRefusal.ts';
  import type { TranslationKey } from '#types/index.ts';
  import type { SubmitFunction } from '$app/forms';
  import type { PageData } from './$types';

  let { data }: { data: PageData } = $props();

  // `t` and `getRoute` are stable references; `locale` is a reactive accessor and is read as `ctx.locale`.
  const ctx = getAdminContext();
  const { t, getRoute } = ctx;

  /** The message of each way an action is refused. */
  const REFUSAL_KEYS = {
    forbidden: 'adminApp.support.result.forbidden',
    invalid: 'adminApp.support.result.invalid',
    failed: 'adminApp.support.result.failed'
  } as const satisfies Record<ActionRefusal, TranslationKey>;

  const queuePage = $derived(data.page);
  const mayResolve = $derived(!!queuePage?.may_resolve);
  const pageCount = $derived(queuePage ? supportPageCount(queuePage.total) : 1);
  const pageLinks = $derived(supportPageLinks(data.query.page, pageCount));
  const narrowed = $derived(!!data.query.q || !!data.query.category || data.query.status !== 'open');

  const tableColumns: Array<AdminColumn<SupportTicketRow>> = $derived(
    SUPPORT_COLUMNS.map(({ id, label }): AdminColumn<SupportTicketRow> => {
      const header = t(label);
      const cellTestId = `admin-support-cell-${id}`;
      switch (id) {
        case 'reference':
          return { id, header, rowHeader: true, cell: referenceCell, cellTestId, cellClass: 'font-mono' };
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

  /** The selected ticket ids. */
  const selected = new SvelteSet<string>();
  const queryKey = $derived(supportQueryParams(data.query).toString());
  $effect(() => {
    void queryKey;
    untrack(() => selected.clear());
  });

  const selectedRows = $derived((queuePage?.rows ?? []).filter((row) => selected.has(row.id)));
  /** The selected rows as the resolve action takes them. */
  const selectedItems = $derived(JSON.stringify(selectedRows.map(({ id, version }) => ({ id, version }))));

  const selection: AdminTableSelection<SupportTicketRow> | undefined = $derived(
    mayResolve
      ? {
          selected,
          label: (row) => t('adminApp.support.select.row', { reference: row.reference }),
          selectAllLabel: t('adminApp.support.select.all'),
          onChange: (next) => {
            selected.clear();
            for (const id of next) selected.add(id);
          }
        }
      : undefined
  );

  /** The answers of the page's actions it reads. */
  type ActionDone =
    | { type: 'done'; results: Array<SupportResolveResult> }
    | { type: 'done'; deleted: number }
    | { type: 'done'; optedIn: boolean };

  type ActionName = 'resolve' | 'deleteTickets' | 'optIn';

  let deleteForm = $state<HTMLFormElement | undefined>();
  let optInForm = $state<HTMLFormElement | undefined>();
  let note = $state('');
  let idsField = $state('');
  let optInField = $state('');
  /** The opt-in switch's state: what the queue last answered, until the switch is pressed. */
  let optedIn = $derived(!!queuePage?.opted_in);
  let pending = $state(false);

  /** The references of the rows an action was posted for, by id, which name them in its report. */
  let sentReferences = new Map<string, string>();

  /** The latest report: its text, its tone and a key new per report, so a dismissed report of the same text shows again. */
  let report = $state<{ message: string; tone: StatusBannerTone; key: object } | null>(null);

  let deleteDialog = $state<ConfirmDialog | undefined>();

  /** Post the selected rows through the delete form, once the dialog was confirmed. */
  async function deleteSelected(): Promise<void> {
    if (pending || !deleteForm || selectedRows.length === 0) return;
    idsField = JSON.stringify(selectedRows.map(({ id }) => id));
    await tick();
    deleteForm.requestSubmit();
  }

  /** Post the opt-in switch's new state. While an action runs, the switch goes back to its previous state instead. */
  async function toggleOptIn(): Promise<void> {
    if (pending) {
      optedIn = !optedIn;
      return;
    }
    if (!optInForm) return;
    optInField = String(optedIn);
    await tick();
    optInForm.requestSubmit();
  }

  /** Show a report in the status region. */
  function show(message: string, tone: StatusBannerTone): void {
    report = { message, tone, key: {} };
  }

  /** The report of a resolve: how many were updated, and which were left as they were and why. */
  function resolveReport(results: Array<SupportResolveResult>): { message: string; tone: StatusBannerTone } {
    function referencesOf(outcome: SupportResolveResult['outcome']): string {
      const references = results
        .filter((result) => result.outcome === outcome)
        .map(({ id }) => sentReferences.get(id) ?? id);
      return new Intl.ListFormat(ctx.locale, { type: 'conjunction' }).format(references);
    }
    const done = results.filter((result) => result.outcome === 'done').length;
    const changed = referencesOf('changed');
    const notFound = referencesOf('not-found');
    const sentences = [t('adminApp.support.result.done', { count: done })];
    if (changed) sentences.push(t('adminApp.support.result.changed', { references: changed }));
    if (notFound) sentences.push(t('adminApp.support.result.notFound', { references: notFound }));
    return { message: sentences.join(' '), tone: changed || notFound ? 'warning' : 'success' };
  }

  /** The enhance callback of the action named. It cancels a submission made while an action runs, and a resolve with no row selected. */
  function submitAction(action: ActionName): SubmitFunction<ActionDone> {
    return ({ cancel }) => {
      if (pending || (action === 'resolve' && selectedRows.length === 0)) return cancel();
      if (action === 'resolve') sentReferences = new Map(selectedRows.map((row) => [row.id, row.reference]));
      pending = true;
      return async ({ result }) => {
        try {
          if (result.type === 'redirect') return applyAction(result);
          if (result.type === 'success' && result.data?.type === 'done') {
            const answer = result.data;
            if ('results' in answer) {
              const { message, tone } = resolveReport(answer.results);
              show(message, tone);
              selected.clear();
              note = '';
            } else if ('deleted' in answer) {
              show(t('adminApp.support.result.deleted', { count: answer.deleted }), 'success');
              selected.clear();
            } else {
              show(t(answer.optedIn ? 'adminApp.support.optIn.on' : 'adminApp.support.optIn.off'), 'success');
            }
            await refreshAll();
            await tick();
            // The reload can remove the control that was pressed, such as the bar with the last ticket of the view.
            if (document.activeElement === document.body) document.querySelector<HTMLElement>('h1')?.focus();
            return;
          }
          if (action === 'optIn') optedIn = !!queuePage?.opted_in;
          show(t(REFUSAL_KEYS[actionRefusal(result)]), 'error');
        } finally {
          pending = false;
        }
      };
    };
  }

  ////////////////////////////////////////////////////////////////////
  // The opened ticket
  ////////////////////////////////////////////////////////////////////

  // The root layout's focus reset lands on the opened ticket's summary without scrolling to it.
  afterNavigate(() => {
    document.querySelector(FOCUS_ON_NAV_SELECTOR)?.scrollIntoView({ block: 'center' });
  });

  ////////////////////////////////////////////////////////////////////
  // Addresses and text
  ////////////////////////////////////////////////////////////////////

  /** The address of the queue for `query`. */
  function queueHref(query: SupportQuery): string {
    const search = supportQueryParams(query).toString();
    return listHref(page.url.pathname, search ? `?${search}` : '?');
  }

  function handleSubmit(event: SubmitEvent & { currentTarget: HTMLFormElement }): void {
    event.preventDefault();
    const { ticket: _ticket, ...query } = parseSupportQuery(searchParamsOf(event.currentTarget));
    goto(queueHref({ ...query, page: 1 }), { reset: false });
  }

  /** The Admin App page of an entity, for the entity types it serves. */
  function entityHref(entityType: string, entityId: string): string | undefined {
    return isServedEntityType(entityType)
      ? getRoute.current({ route: 'AdminAppContestant', entityType, entityId })
      : undefined;
  }

  /** A context value as text: a yes or no, a list or the value itself. */
  function contextText(value: unknown): string {
    if (typeof value === 'boolean') return t(value ? 'support.details.yes' : 'support.details.no');
    if (Array.isArray(value))
      return value
        .map((item) => (typeof item === 'object' && item !== null ? JSON.stringify(item) : String(item)))
        .join(', ');
    if (typeof value === 'object' && value !== null) return JSON.stringify(value);
    return String(value);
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
  <details data-testid="admin-support-details" data-ticket-id={row.id} open={row.id === data.query.ticket}>
    <summary class="cursor-pointer" data-focus-on-nav={row.id === data.query.ticket ? '' : undefined}
      >{t('adminApp.support.details.show')}</summary>
    <div class="gap-sm pt-sm flex flex-col">
      {#if row.purged}
        <p data-testid="admin-support-purged">{t('adminApp.support.details.purged')}</p>
      {/if}
      {#if row.message !== null}
        <div>
          <p class="font-bold">{t('adminApp.support.details.message')}</p>
          <p class="whitespace-pre-wrap" data-testid="admin-support-message">{row.message}</p>
        </div>
      {/if}
      {#if !row.purged}
        <p data-testid="admin-support-reply">
          {#if row.reply_email}
            <span class="font-bold">{t('adminApp.support.details.replyEmail')}:</span>
            {row.reply_email}
            ({t(row.reply_verified ? 'adminApp.support.details.verified' : 'adminApp.support.details.unverified')})
          {:else}
            {t('adminApp.support.details.noReply')}
          {/if}
        </p>
      {/if}
      {#if row.reporter_signed_in}
        <p data-testid="admin-support-signed-in">{t('adminApp.support.details.signedIn')}</p>
      {/if}
      {#if row.entity}
        {@const name = nameText(row.entity.name, ctx.locale, t('adminApp.pendingTasks.noName'))}
        {@const href = entityHref(row.entity.type, row.entity.id)}
        <p data-testid="admin-support-entity">
          <span class="font-bold">{t('adminApp.support.details.entity')}:</span>
          {#if href}<a class="link" {href}>{name}</a>{:else}{name}{/if}
        </p>
      {/if}
      {#if Object.keys(row.context).length > 0}
        <div>
          <p class="font-bold">{t('adminApp.support.details.context')}</p>
          <dl class="gap-x-md grid grid-cols-[auto_1fr]" data-testid="admin-support-context">
            {#each Object.entries(row.context) as [key, value] (key)}
              {@const label = contextKeyLabel(key)}
              <dt>{label ? t(label) : key}</dt>
              <dd class="break-all">{contextText(value)}</dd>
            {/each}
          </dl>
        </div>
      {/if}
      {#if row.user_agent}
        <p class="break-all">
          <span class="font-bold">{t('adminApp.support.details.userAgent')}:</span>
          {row.user_agent}
        </p>
      {/if}
      {#if row.resolution_note}
        <div>
          <p class="font-bold">{t('adminApp.support.details.note')}</p>
          <p class="whitespace-pre-wrap" data-testid="admin-support-note">{row.resolution_note}</p>
        </div>
      {/if}
    </div>
  </details>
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
      <!-- bind: keep — optInForm is a $state single ref; submitted from the switch's change -->
      <form method="POST" action="?/optIn" hidden bind:this={optInForm} use:enhance={submitAction('optIn')}>
        <input type="hidden" name="optIn" value={optInField} />
      </form>
      <FormField
        type="checkbox"
        role="switch"
        label={t('adminApp.support.optIn.label')}
        hint={t('adminApp.support.optIn.hint')}
        bind:checked={optedIn}
        onchange={toggleOptIn}
        data-testid="admin-support-opt-in" />
    {/if}

    {#if mayResolve}
      <!-- bind: keep — deleteForm is a $state single ref; submitted after the delete dialog -->
      <form
        method="POST"
        action="?/deleteTickets"
        hidden
        bind:this={deleteForm}
        use:enhance={submitAction('deleteTickets')}>
        <input type="hidden" name="ids" value={idsField} />
      </form>
      <!-- bind: keep — deleteDialog is a $state single ref; opened from the bar -->
      <ConfirmDialog
        bind:this={deleteDialog}
        destructive
        title={t('adminApp.support.bulk.deleteTitle')}
        confirmLabel={t('adminApp.support.bulk.deleteConfirm')}
        onConfirm={() => void deleteSelected()}
        confirmTestId="admin-support-bulk-delete-confirm"
        cancelTestId="admin-support-bulk-delete-cancel"
        data-testid="admin-support-bulk-delete-dialog">
        <p>{t('adminApp.support.bulk.deleteBody', { count: selectedRows.length })}</p>
      </ConfirmDialog>
    {/if}

    <form method="GET" role="search" class="gap-sm flex flex-wrap items-end" onsubmit={handleSubmit}>
      <FormField
        type="select"
        label={t('adminApp.support.filters.status')}
        name="status"
        value={data.query.status}
        data-testid="admin-support-filter-status">
        {#each SUPPORT_STATUS_FILTERS as status (status)}
          <option value={status}>{t(STATUS_KEYS[status])}</option>
        {/each}
      </FormField>
      <FormField
        type="select"
        label={t('adminApp.support.filters.category')}
        name="category"
        value={data.query.category ?? ''}
        data-testid="admin-support-filter-category">
        <option value="">{t('adminApp.support.filters.allCategories')}</option>
        {#each SUPPORT_TICKET_CATEGORIES as category (category)}
          <option value={category}>{t(CATEGORY_KEYS[category])}</option>
        {/each}
      </FormField>
      <FormField
        type="search"
        label={t('adminApp.common.search.label')}
        name="q"
        value={data.query.q ?? ''}
        placeholder={t('adminApp.support.search.placeholder')}
        containerProps={{ class: 'grow' }}
        data-testid="admin-support-search-input" />
      <Button
        type="submit"
        variant="prominent"
        class="w-auto"
        text={t('adminApp.support.filters.apply')}
        data-testid="admin-support-apply" />
      {#if narrowed || data.query.ticket}
        <Button
          href={queueHref({ status: 'open', page: 1 })}
          text={t('adminApp.common.filters.clear')}
          class="w-auto"
          data-testid="admin-support-clear" />
      {/if}
    </form>

    {#if data.error}
      <StatusBanner
        mode="alert"
        tone="error"
        message={t('adminApp.support.loadFailed')}
        data-testid="admin-support-load-failed" />
    {:else if queuePage}
      <p aria-live="polite" data-testid="admin-support-total">
        {t('adminApp.support.total', { total: queuePage.total })}
      </p>
      {#if mayResolve && queuePage.rows.length > 0}
        <form method="POST" action="?/resolve" use:enhance={submitAction('resolve')}>
          <input type="hidden" name="items" value={selectedItems} />
          <div
            class="gap-sm flex flex-wrap items-end"
            role="group"
            aria-label={t('adminApp.support.bulk.label')}
            data-testid="admin-support-bulk">
            <p id="admin-support-bulk-count" aria-live="polite" class="w-full" data-testid="admin-support-bulk-count">
              {t('adminApp.support.bulk.selected', { count: selectedRows.length })}
            </p>
            <FormField
              type="textarea"
              label={t('adminApp.support.bulk.note')}
              hint={t('adminApp.support.bulk.noteHint')}
              name="note"
              maxlength={SUPPORT_RESOLUTION_NOTE_MAX_LENGTH}
              bind:value={note}
              containerProps={{ class: 'w-full' }}
              data-testid="admin-support-bulk-note" />
            <Button
              type="submit"
              name="status"
              value="resolved"
              class="w-auto"
              text={t('adminApp.support.bulk.resolve')}
              disabled={selectedRows.length === 0}
              disabledReasonId="admin-support-bulk-count"
              data-testid="admin-support-bulk-resolve" />
            <Button
              type="submit"
              name="status"
              value="open"
              class="w-auto"
              text={t('adminApp.support.bulk.reopen')}
              disabled={selectedRows.length === 0}
              disabledReasonId="admin-support-bulk-count"
              data-testid="admin-support-bulk-reopen" />
            <Button
              type="submit"
              name="status"
              value="spam"
              class="w-auto"
              text={t('adminApp.support.bulk.spam')}
              disabled={selectedRows.length === 0}
              disabledReasonId="admin-support-bulk-count"
              data-testid="admin-support-bulk-spam" />
            <Button
              type="button"
              color="warning"
              class="w-auto"
              text={t('adminApp.support.bulk.delete')}
              disabled={selectedRows.length === 0}
              disabledReasonId="admin-support-bulk-count"
              onclick={() => {
                if (!pending) deleteDialog?.openModal();
              }}
              data-testid="admin-support-bulk-delete" />
          </div>
        </form>
      {/if}
      <AdminTable
        rows={queuePage.rows}
        rowId={(row) => row.id}
        columns={tableColumns}
        caption={t('adminApp.support.title')}
        regionLabel={t('adminApp.support.regionLabel')}
        regionTestId="admin-support-scroll-region"
        tableTestId="admin-support-table"
        rowTestId="admin-support-row"
        {selection}>
        {#snippet empty()}
          {#if data.query.page > pageCount}
            <EmptyState message={t('adminApp.support.pageOutOfRange')} data-testid="admin-support-out-of-range">
              {#snippet action()}
                <Button
                  href={queueHref({ ...data.query, page: 1 })}
                  text={t('adminApp.support.pager.firstPage')}
                  class="w-auto"
                  data-testid="admin-support-first-page" />
              {/snippet}
            </EmptyState>
          {:else if narrowed || queuePage.total > 0}
            <EmptyState message={t('adminApp.support.noResults')} data-testid="admin-support-no-result" />
          {:else}
            <EmptyState message={t('adminApp.support.empty')} data-testid="admin-support-empty" />
          {/if}
        {/snippet}
      </AdminTable>
      {#if pageLinks.length > 1}
        <nav aria-label={t('adminApp.support.pager.label')} data-testid="admin-support-pages">
          <ul class="gap-sm flex flex-wrap justify-center">
            {#each pageLinks as pageNumber (pageNumber)}
              <li>
                <a
                  class="link px-sm min-h-touch inline-flex items-center"
                  href={queueHref({ ...data.query, page: pageNumber })}
                  aria-current={pageNumber === data.query.page ? 'page' : undefined}
                  aria-label={t('adminApp.support.pager.page', { page: pageNumber })}>{pageNumber}</a>
              </li>
            {/each}
          </ul>
        </nav>
      {/if}
    {/if}
  </div>
</AdminPage>
