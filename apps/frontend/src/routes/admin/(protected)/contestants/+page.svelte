<!--@component

# Admin contestant list

The project's candidates and parties, one tab each, searched, filtered and paged on the server.

- The URL holds the tab, the search, the filters and the page, so a view can be reloaded, bookmarked and shared, and every change is a navigation the server load answers.
- The search and the filters are GET forms, which work without JavaScript; with it they navigate without reloading and keep focus where it is. A new search or filter starts at the first page.
- A tab change keeps the search and the filters and starts at the first page.
- The constituency filter offers the constituencies of the chosen election, or every one when no election is chosen.
- An empty list says that there are no contestants of the type yet; a search or filter that finds nothing, or a page past the last, says that nothing matches; a list that could not be read says so.
-->

<script lang="ts">
  import { CONTESTANT_ACCOUNT_STATES } from '@openvaa/app-shared';
  import { MainContent } from '#layouts/main/index.ts';
  import { EmptyState } from '#lib/admin/components/emptyState/index.ts';
  import { FormField } from '#lib/admin/components/formField/index.ts';
  import { StatusBanner } from '#lib/admin/components/statusBanner/index.ts';
  import { contestantColumns } from '#lib/admin/contestants/columns.ts';
  import { ContestantTable } from '#lib/admin/contestants/components/index.ts';
  import {
    contestantListPageCount,
    parseContestantListQuery,
    serializeContestantListQuery
  } from '#lib/admin/contestants/listQuery.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { tabPanelAttributes, Tabs } from '#lib/components/tabs/index.ts';
  import { getAdminContext } from '#lib/contexts/admin/index.ts';
  import { translate } from '#lib/i18n/index.ts';
  import { goto } from '$app/navigation';
  import { page } from '$app/state';
  import type { ContestantAccountState, ServedEntityType } from '@openvaa/app-shared';
  import type { ContestantListQuery } from '#lib/admin/contestants/listQuery.ts';
  import type { TranslationKey } from '#types/index.ts';
  import type { PageData } from './$types';

  let { data }: { data: PageData } = $props();

  // `t` is a stable reference; `locale` is a reactive accessor and is read as `ctx.locale`.
  const ctx = getAdminContext();
  const { t } = ctx;

  const uid = $props.id();
  const tabsId = `${uid}-tabs`;

  const STATE_LABELS: Record<ContestantAccountState, TranslationKey> = {
    none: 'adminApp.contestants.states.none',
    invited: 'adminApp.contestants.states.invited',
    'signed-in': 'adminApp.contestants.states.signedIn',
    'identity-provider': 'adminApp.contestants.states.identityProvider'
  };

  type TypeTab = { id: ServedEntityType; label: string };
  const tabs = $derived<Array<TypeTab>>([
    { id: 'candidate', label: t('adminApp.contestants.tabs.candidate') },
    { id: 'organization', label: t('adminApp.contestants.tabs.organization') }
  ]);
  const activeTab = $derived(tabs.find((tab) => tab.id === data.query.tab) ?? tabs[0]);
  const panel = $derived(tabPanelAttributes(tabsId, tabs, data.query.tab));

  const listPage = $derived(data.page);
  const pageCount = $derived(listPage ? contestantListPageCount(listPage.total) : 1);
  const narrowed = $derived(!!data.query.q || Object.keys(data.query.filters).length > 0);
  const columns = $derived(
    listPage
      ? contestantColumns(data.query.tab, {
          elections: listPage.elections,
          electionFilter: data.query.filters.election,
          anyExternalId: listPage.rows.some((row) => !!row.external_id)
        })
      : []
  );

  // The election chosen in the filter form, before it is applied, which narrows the constituency options.
  let electionChoice = $derived(data.query.filters.election ?? '');
  const constituencies = $derived(
    (listPage?.constituencies ?? []).filter(
      (constituency) => electionChoice === '' || constituency.election_ids.includes(electionChoice)
    )
  );
  // The applied constituency while the chosen election still offers it, otherwise any.
  const constituencyChoice = $derived(
    constituencies.some((constituency) => constituency.id === data.query.filters.constituency)
      ? (data.query.filters.constituency ?? '')
      : ''
  );
  const confirmedChoice = $derived(
    data.query.filters.confirmed === true ? 'yes' : data.query.filters.confirmed === false ? 'no' : ''
  );

  /** The address of the list for `query`. */
  function listHref(query: ContestantListQuery): string {
    const search = serializeContestantListQuery(query);
    return search === '?' ? page.url.pathname : `${page.url.pathname}${search}`;
  }

  /** The current query's parameters but those in `omit`, for a form's hidden inputs. The page is always left out, so a submitted form starts at the first page. */
  function keptParams(omit: Array<string>): Array<[string, string]> {
    return [...new URLSearchParams(serializeContestantListQuery(data.query)).entries()].filter(
      ([key]) => key !== 'page' && !omit.includes(key)
    );
  }

  function navigate(query: ContestantListQuery): void {
    goto(listHref(query), { reset: false });
  }

  function handleTabChange(tab: TypeTab): void {
    navigate({ ...data.query, tab: tab.id, page: 1 });
  }

  function handleSubmit(event: SubmitEvent & { currentTarget: HTMLFormElement }): void {
    event.preventDefault();
    const params = new URLSearchParams();
    for (const [key, value] of new FormData(event.currentTarget))
      if (typeof value === 'string') params.append(key, value);
    navigate({ ...parseContestantListQuery(params), page: 1 });
  }
</script>

<MainContent title={t('adminApp.contestants.title')}>
  <p class="mb-md text-center">{t('adminApp.contestants.intro')}</p>

  <div class="gap-md flex w-full flex-col">
    <Tabs
      id={tabsId}
      {tabs}
      activeTab={data.query.tab}
      onChange={handleTabChange}
      aria-label={t('adminApp.contestants.tabs.label')}
      data-testid="admin-contestants-tabs" />

    <div {...panel} class="gap-md flex flex-col">
      <form method="GET" role="search" class="gap-sm flex flex-wrap items-end" onsubmit={handleSubmit}>
        {#each keptParams(['q']) as [name, value] (name)}
          <input type="hidden" {name} {value} />
        {/each}
        <FormField
          kind="search"
          label={t('adminApp.contestants.search.label')}
          name="q"
          value={data.query.q ?? ''}
          placeholder={t('adminApp.contestants.search.placeholder')}
          containerProps={{ class: 'grow' }}
          data-testid="admin-contestants-search-input" />
        <Button
          type="submit"
          icon={null}
          class="w-auto"
          text={t('adminApp.contestants.search.submit')}
          data-testid="admin-contestants-search-submit" />
      </form>

      <form method="GET" class="gap-sm flex flex-col" onsubmit={handleSubmit} data-testid="admin-contestants-filters">
        <fieldset class="gap-sm flex flex-wrap items-end">
          <legend class="font-bold">{t('adminApp.contestants.filters.label')}</legend>
          {#each keptParams(['state', 'confirmed', 'election', 'constituency']) as [name, value] (name)}
            <input type="hidden" {name} {value} />
          {/each}
          <FormField
            kind="select"
            label={t('adminApp.contestants.filters.state')}
            name="state"
            value={data.query.filters.state ?? ''}
            data-testid="admin-contestants-filter-state">
            <option value="">{t('adminApp.contestants.filters.any')}</option>
            {#each CONTESTANT_ACCOUNT_STATES as state (state)}
              <option value={state}>{t(STATE_LABELS[state])}</option>
            {/each}
          </FormField>
          <FormField
            kind="select"
            label={t('adminApp.contestants.filters.confirmed')}
            name="confirmed"
            value={confirmedChoice}
            data-testid="admin-contestants-filter-confirmed">
            <option value="">{t('adminApp.contestants.filters.any')}</option>
            <option value="yes">{t('adminApp.contestants.confirmed.yes')}</option>
            <option value="no">{t('adminApp.contestants.confirmed.no')}</option>
          </FormField>
          <FormField
            kind="select"
            label={t('adminApp.contestants.filters.election')}
            name="election"
            value={data.query.filters.election ?? ''}
            onchange={(event) => (electionChoice = event.currentTarget.value)}
            data-testid="admin-contestants-filter-election">
            <option value="">{t('adminApp.contestants.filters.any')}</option>
            {#each listPage?.elections ?? [] as election (election.id)}
              <option value={election.id}>{translate(election.name, ctx.locale)}</option>
            {/each}
          </FormField>
          <FormField
            kind="select"
            label={t('adminApp.contestants.filters.constituency')}
            name="constituency"
            value={constituencyChoice}
            data-testid="admin-contestants-filter-constituency">
            <option value="">{t('adminApp.contestants.filters.any')}</option>
            {#each constituencies as constituency (constituency.id)}
              <option value={constituency.id}>{translate(constituency.name, ctx.locale)}</option>
            {/each}
          </FormField>
          <Button
            type="submit"
            variant="main"
            class="w-auto"
            text={t('adminApp.contestants.filters.apply')}
            data-testid="admin-contestants-filters-apply" />
          {#if Object.keys(data.query.filters).length > 0}
            <Button
              href={listHref({ tab: data.query.tab, q: data.query.q, page: 1, filters: {} })}
              class="w-auto"
              text={t('adminApp.contestants.filters.clear')}
              data-testid="admin-contestants-filters-clear" />
          {/if}
        </fieldset>
      </form>

      {#if data.error}
        <StatusBanner
          mode="alert"
          tone="error"
          message={t('adminApp.contestants.loadFailed')}
          data-testid="admin-contestants-load-failed" />
      {:else if listPage}
        <p aria-live="polite" data-testid="admin-contestants-total">
          {t('adminApp.contestants.pager.total', { total: listPage.total })}
        </p>
        <ContestantTable
          type={data.query.tab}
          rows={listPage.rows}
          {columns}
          caption={activeTab.label}
          pagination={{
            page: data.query.page,
            pageCount,
            href: (pageNumber) => listHref({ ...data.query, page: pageNumber }),
            navTestId: 'admin-contestants-pager',
            previousTestId: 'admin-contestants-previous',
            nextTestId: 'admin-contestants-next'
          }}>
          {#snippet empty()}
            {#if narrowed || listPage.total > 0}
              <EmptyState message={t('adminApp.contestants.noResults')} data-testid="admin-contestants-no-result" />
            {:else}
              <EmptyState message={t('adminApp.contestants.empty')} data-testid="admin-contestants-empty" />
            {/if}
          {/snippet}
        </ContestantTable>
      {/if}
    </div>
  </div>
</MainContent>
