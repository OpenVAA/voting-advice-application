<!--@component

# Admin contestant list

The project's candidates and parties, one tab each, searched, filtered and paged on the server.

- The URL holds the tab, the search, the filters and the page, so a view can be reloaded, bookmarked and shared, and every change is a navigation the server load answers.
- The search and the filters are one GET form, which works without JavaScript. A new search or filter starts at the first page.
- A tab change keeps the search and the filters and starts at the first page.
- The constituency filter offers the constituencies of the chosen election, or every one when no election is chosen.
- Send a link, on a contestant's row, opens a dialog that sends or copies a password reset or a sign-in link.
- The ticked contestants, or every one the search matches, can be written a mail, given registration codes or have their invitations announced, the last two in a project that allows those ways of registering.
- Import and Export move all candidates and parties, with alliances and factions, whichever tab is open.
- Add opens the form for a new contestant of the tab's type. After a contestant was deleted, the page says so.
- An empty list says that there are no contestants of the type yet; a search or filter that finds nothing says that nothing matches; a page past the last links to the first; a list that could not be read says so.
-->

<script lang="ts">
  import { CONTESTANT_ACCOUNT_STATES, CONTESTANT_LAST_SIGN_INS, CONTESTANT_UNANSWERED } from '@openvaa/app-shared';
  import { onMount } from 'svelte';
  import { CollectionTransferActions, takeOutcome } from '#lib/admin/collections/components/index.ts';
  import { transferTools } from '#lib/admin/collections/transferTools.ts';
  import { AdminPage } from '#lib/admin/components/page/index.ts';
  import { createRowSelection } from '#lib/admin/components/selection/index.ts';
  import { StatusBanner } from '#lib/admin/components/statusBanner/index.ts';
  import { contestantColumns } from '#lib/admin/contestants/columns.ts';
  import { ContestantBulkActions, ContestantList } from '#lib/admin/contestants/components/index.ts';
  import { contestantRowName } from '#lib/admin/contestants/contestantDisplayName.ts';
  import { invitationModes } from '#lib/admin/contestants/invitationModes.ts';
  import { ACCOUNT_STATE_KEYS, LAST_SIGN_IN_KEYS, UNANSWERED_KEYS } from '#lib/admin/contestants/labels.ts';
  import {
    contestantListPageCount,
    parseContestantListQuery,
    serializeContestantListQuery
  } from '#lib/admin/contestants/listQuery.ts';
  import { ENTITY_TRANSFER } from '#lib/admin/entities/entityTransfer.ts';
  import { listHref as hrefOf } from '#lib/admin/utils/urlList.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { tabPanelAttributes, Tabs } from '#lib/components/tabs/index.ts';
  import { getAdminContext } from '#lib/contexts/admin/index.ts';
  import { translate } from '#lib/i18n/index.ts';
  import { goto, refreshAll } from '$app/navigation';
  import { page } from '$app/state';
  import type { ContestantListRow, ServedEntityType } from '@openvaa/app-shared';
  import type { FilterField } from '#lib/admin/components/filterBar/index.ts';
  import type { ContestantListQuery } from '#lib/admin/contestants/listQuery.ts';
  import type { TranslationKey } from '#types/index.ts';
  import type { PageData } from './$types';

  let { data }: { data: PageData } = $props();

  // `t` and `getRoute` are stable references; `locale` is a reactive accessor and is read as `ctx.locale`.
  const ctx = getAdminContext();
  const { t, getRoute } = ctx;

  /** What was done on the page, or that a contestant was deleted just before it was opened. */
  let status = $state.raw({ text: '' });
  let transferDialogs = $state<CollectionTransferActions | undefined>();
  onMount(() => {
    if (takeOutcome() === 'deleted') status = { text: t('adminApp.entities.contestantDeleted') };
  });

  const uid = $props.id();
  const tabsId = `${uid}-tabs`;

  type TypeTab = { id: ServedEntityType; label: string };
  const tabs = $derived<Array<TypeTab>>([
    { id: 'candidate', label: t('adminApp.contestants.tabs.candidate') },
    { id: 'organization', label: t('adminApp.contestants.tabs.organization') }
  ]);
  const activeTab = $derived(tabs.find((tab) => tab.id === data.query.tab) ?? tabs[0]);
  const panel = $derived(tabPanelAttributes(tabsId, tabs, data.query.tab));

  const listPage = $derived(data.page);
  const pageCount = $derived(listPage ? contestantListPageCount(listPage.total) : 1);
  const columns = $derived(
    listPage
      ? contestantColumns(data.query.tab, {
          elections: listPage.elections,
          electionFilter: data.query.filters.election
        })
      : []
  );

  /** The field of a filter that is on, off or not set. */
  function flagField(
    name: string,
    label: TranslationKey,
    value: boolean | undefined,
    yes: TranslationKey,
    no: TranslationKey
  ): FilterField {
    return {
      type: 'select',
      name,
      label: t(label),
      value: value === undefined ? undefined : value ? 'yes' : 'no',
      options: [
        { value: 'yes', label: t(yes) },
        { value: 'no', label: t(no) }
      ]
    };
  }

  const filterFields = $derived.by((): Array<FilterField> => {
    const { q, filters } = data.query;
    return [
      { type: 'search', name: 'q', value: q, placeholder: t('adminApp.contestants.search.placeholder') },
      {
        type: 'select',
        name: 'state',
        label: t('adminApp.contestants.filters.state'),
        value: filters.state,
        options: CONTESTANT_ACCOUNT_STATES.map((value) => ({ value, label: t(ACCOUNT_STATE_KEYS[value]) }))
      },
      {
        type: 'select',
        name: 'lastSignIn',
        label: t('adminApp.contestants.account.lastSignIn'),
        value: filters.lastSignIn,
        options: CONTESTANT_LAST_SIGN_INS.map((value) => ({ value, label: t(LAST_SIGN_IN_KEYS[value]) }))
      },
      flagField(
        'confirmed',
        'adminApp.contestants.filters.confirmed',
        filters.confirmed,
        'adminApp.contestants.confirmed.yes',
        'adminApp.contestants.confirmed.no'
      ),
      flagField(
        'nominated',
        'adminApp.contestants.nominations.title',
        filters.nominated,
        'adminApp.contestants.filters.nominatedYes',
        'adminApp.contestants.filters.nominatedNo'
      ),
      flagField(
        'infoMissing',
        'adminApp.contestants.filters.requiredInfo',
        filters.infoMissing,
        'adminApp.contestants.filters.infoMissing',
        'adminApp.contestants.filters.infoComplete'
      ),
      {
        type: 'select',
        name: 'unanswered',
        label: t('adminApp.contestants.filters.opinions'),
        value: filters.unanswered,
        options: CONTESTANT_UNANSWERED.map((value) => ({ value, label: t(UNANSWERED_KEYS[value]) }))
      },
      {
        type: 'select',
        name: 'election',
        label: t('adminApp.common.filters.election'),
        value: filters.election,
        options: (listPage?.elections ?? []).map(({ id, name }) => ({ value: id, label: translate(name, ctx.locale) }))
      },
      {
        type: 'select',
        name: 'constituency',
        label: t('adminApp.common.filters.constituency'),
        value: filters.constituency,
        options: ({ election }) =>
          (listPage?.constituencies ?? [])
            .filter(({ election_ids }) => !election || election_ids.includes(election))
            .map(({ id, name }) => ({ value: id, label: translate(name, ctx.locale) }))
      },
      ...(data.query.tab === 'candidate'
        ? [
            {
              type: 'select' as const,
              name: 'party',
              label: t('adminApp.contestants.columns.party'),
              value: filters.party,
              options: (listPage?.organizations ?? []).map(({ id, name }) => ({
                value: id,
                label: translate(name, ctx.locale)
              }))
            }
          ]
        : [])
    ];
  });

  const modes = $derived(invitationModes(ctx.appSettings, data.query.tab));
  const selection = createRowSelection<ContestantListRow>({
    rows: () => listPage?.rows ?? [],
    rowId: ({ id }) => id,
    queryKey: () => page.url.search,
    label: (row) =>
      t('adminApp.invitations.bulk.selectRow', {
        name: contestantRowName(data.query.tab, row, ctx.locale, t('adminApp.contestants.noName'))
      }),
    selectAllLabel: () => t('adminApp.invitations.bulk.selectPage')
  });

  /** Say what an action on many did, and read the list again. */
  async function handleBulkDone(text: string): Promise<void> {
    status = { text };
    await refreshAll();
  }

  /** The address of the list for `query`. */
  function listHref(query: ContestantListQuery): string {
    return hrefOf(page.url.pathname, serializeContestantListQuery(query));
  }

  function handleTabChange(tab: TypeTab): void {
    goto(listHref({ ...data.query, tab: tab.id, page: 1 }), { reset: false });
  }

  // The page's tools: export and import, and for whoever may confirm nominations the comparison with the official list.
  const pageTools = $derived([
    ...transferTools({ t, testId: 'admin-contestants', dialogs: () => transferDialogs }),
    ...(!data.permissions || data.permissions.includes('nomination.confirm')
      ? [
          {
            label: t('adminApp.officialList.title'),
            icon: 'checkAll' as const,
            href: getRoute.current('AdminAppOfficialList'),
            testId: 'admin-contestants-official-list'
          }
        ]
      : [])
  ]);
</script>

{#snippet bulk()}
  <ContestantBulkActions
    type={data.query.tab}
    {selection}
    query={page.url.search}
    total={listPage?.total ?? 0}
    {modes}
    onDone={handleBulkDone} />
{/snippet}

<AdminPage title={t('adminApp.contestants.title')} tools={listPage ? pageTools : undefined}>
  {#snippet ingress()}
    <p>{t('adminApp.contestants.intro')}</p>
  {/snippet}
  {#snippet actions()}
    {#if listPage}
      <Button
        href={getRoute.current({ route: 'AdminAppContestantNew', entityType: data.query.tab })}
        variant="main"
        icon="add"
        class="w-auto"
        text={t(`adminApp.entities.${data.query.tab}s.newTitle`)}
        data-testid="admin-contestants-add" />
    {/if}
  {/snippet}

  <div class="gap-md flex w-full flex-col">
    <StatusBanner tone="success" message={status.text} dismissKey={status} data-testid="admin-contestants-status" />
    <Tabs
      id={tabsId}
      {tabs}
      activeTab={data.query.tab}
      onChange={handleTabChange}
      aria-label={t('adminApp.contestants.tabs.label')}
      data-testid="admin-contestants-tabs" />

    <div {...panel}>
      <ContestantList
        type={data.query.tab}
        filters={{
          fields: filterFields,
          kept: { tab: data.query.tab },
          href: (params) => listHref(parseContestantListQuery(params))
        }}
        rows={listPage?.rows}
        total={listPage?.total}
        totalText={t('adminApp.contestants.pager.total', { total: listPage?.total ?? 0 })}
        loadError={data.error ? t('adminApp.contestants.loadFailed') : undefined}
        {columns}
        onLinkSent={(text) => (status = { text })}
        selection={selection.table}
        {bulk}
        caption={activeTab.label}
        pagination={{
          page: data.query.page,
          pageCount,
          href: (pageNumber) => listHref({ ...data.query, page: pageNumber })
        }} />
    </div>
  </div>
</AdminPage>

<!-- bind: keep — transferDialogs is a $state single ref; the page's tools open it -->
<CollectionTransferActions
  bind:this={transferDialogs}
  dialogsOnly
  transfer={ENTITY_TRANSFER}
  testId="admin-contestants"
  onDone={(text) => (status = { text })} />
