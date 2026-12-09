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
  const searchId = `${uid}-search`;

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
        <div class="flex grow flex-col">
          <label for={searchId} class="font-bold">{t('adminApp.contestants.search.label')}</label>
          <input
            id={searchId}
            type="search"
            name="q"
            class="input input-bordered w-full"
            value={data.query.q ?? ''}
            placeholder={t('adminApp.contestants.search.placeholder')}
            data-testid="admin-contestants-search-input" />
        </div>
        <button type="submit" class="btn btn-primary" data-testid="admin-contestants-search-submit"
          >{t('adminApp.contestants.search.submit')}</button>
      </form>

      <form method="GET" class="gap-sm flex flex-col" onsubmit={handleSubmit} data-testid="admin-contestants-filters">
        <fieldset class="gap-sm flex flex-wrap items-end">
          <legend class="font-bold">{t('adminApp.contestants.filters.label')}</legend>
          {#each keptParams(['state', 'confirmed', 'election', 'constituency']) as [name, value] (name)}
            <input type="hidden" {name} {value} />
          {/each}
          <label class="flex flex-col">
            <span>{t('adminApp.contestants.filters.state')}</span>
            <select name="state" class="select select-bordered" data-testid="admin-contestants-filter-state">
              <option value="">{t('adminApp.contestants.filters.any')}</option>
              {#each CONTESTANT_ACCOUNT_STATES as state (state)}
                <option value={state} selected={state === data.query.filters.state}>{t(STATE_LABELS[state])}</option>
              {/each}
            </select>
          </label>
          <label class="flex flex-col">
            <span>{t('adminApp.contestants.filters.confirmed')}</span>
            <select name="confirmed" class="select select-bordered" data-testid="admin-contestants-filter-confirmed">
              <option value="">{t('adminApp.contestants.filters.any')}</option>
              <option value="yes" selected={data.query.filters.confirmed === true}
                >{t('adminApp.contestants.confirmed.yes')}</option>
              <option value="no" selected={data.query.filters.confirmed === false}
                >{t('adminApp.contestants.confirmed.no')}</option>
            </select>
          </label>
          <label class="flex flex-col">
            <span>{t('adminApp.contestants.filters.election')}</span>
            <select
              name="election"
              class="select select-bordered"
              onchange={(event) => (electionChoice = event.currentTarget.value)}
              data-testid="admin-contestants-filter-election">
              <option value="">{t('adminApp.contestants.filters.any')}</option>
              {#each listPage?.elections ?? [] as election (election.id)}
                <option value={election.id} selected={election.id === data.query.filters.election}
                  >{translate(election.name, ctx.locale)}</option>
              {/each}
            </select>
          </label>
          <label class="flex flex-col">
            <span>{t('adminApp.contestants.filters.constituency')}</span>
            <select
              name="constituency"
              class="select select-bordered"
              data-testid="admin-contestants-filter-constituency">
              <option value="">{t('adminApp.contestants.filters.any')}</option>
              {#each constituencies as constituency (constituency.id)}
                <option value={constituency.id} selected={constituency.id === data.query.filters.constituency}
                  >{translate(constituency.name, ctx.locale)}</option>
              {/each}
            </select>
          </label>
          <button type="submit" class="btn btn-primary" data-testid="admin-contestants-filters-apply"
            >{t('adminApp.contestants.filters.apply')}</button>
          {#if Object.keys(data.query.filters).length > 0}
            <a
              class="btn btn-ghost"
              href={listHref({ tab: data.query.tab, q: data.query.q, page: 1, filters: {} })}
              data-testid="admin-contestants-filters-clear">{t('adminApp.contestants.filters.clear')}</a>
          {/if}
        </fieldset>
      </form>

      {#if data.error}
        <p class="text-error text-center" role="alert" data-testid="admin-contestants-load-failed">
          {t('adminApp.contestants.loadFailed')}
        </p>
      {:else if listPage}
        <p aria-live="polite" data-testid="admin-contestants-total">
          {t('adminApp.contestants.pager.total', { total: listPage.total })}
        </p>
        {#if listPage.rows.length > 0}
          <ContestantTable type={data.query.tab} rows={listPage.rows} {columns} caption={activeTab.label} />
        {:else if narrowed || listPage.total > 0}
          <p class="text-center" data-testid="admin-contestants-no-result">{t('adminApp.contestants.noResults')}</p>
        {:else}
          <p class="text-center" data-testid="admin-contestants-empty">{t('adminApp.contestants.empty')}</p>
        {/if}
        {#if pageCount > 1 || data.query.page > 1}
          <nav
            aria-label={t('adminApp.contestants.pager.label')}
            class="gap-sm flex flex-wrap items-center justify-center"
            data-testid="admin-contestants-pager">
            {#if data.query.page > 1}
              <Button
                href={listHref({ ...data.query, page: data.query.page - 1 })}
                text={t('adminApp.contestants.pager.previous')}
                data-testid="admin-contestants-previous" />
            {/if}
            <span>{t('adminApp.contestants.pager.pageOf', { page: data.query.page, pages: pageCount })}</span>
            {#if data.query.page < pageCount}
              <Button
                href={listHref({ ...data.query, page: data.query.page + 1 })}
                text={t('adminApp.contestants.pager.next')}
                data-testid="admin-contestants-next" />
            {/if}
          </nav>
        {/if}
      {/if}
    </div>
  </div>
</MainContent>
