<!--@component
# Try the Apps Page

The way into the Voter App and the Contestant App before they are open, with the project's test candidates and parties: many added at once for the Voter App, one at a time for the Contestant App, each opened there as itself, and all removed together; and the preview links, which show the closed Voter App to somebody with no account.

The test candidates and parties are loaded at once, and searched, filtered, sorted and paged on the page; the view lives in the URL, and changing it does not run the load again.
-->

<script lang="ts">
  import { SERVED_ENTITY_TYPES } from '@openvaa/app-shared';
  import { tick } from 'svelte';
  import { CollectionList } from '#lib/admin/components/collectionList/index.ts';
  import { ConfirmDialog } from '#lib/admin/components/dialog/index.ts';
  import { AdminPage } from '#lib/admin/components/page/index.ts';
  import { PlanNotice } from '#lib/admin/components/planNotice/index.ts';
  import { StatusBanner } from '#lib/admin/components/statusBanner/index.ts';
  import { TEST_CONTESTANT_LIST_QUERY, testContestantListPage } from '#lib/admin/testContestants/testContestantList.ts';
  import {
    MAX_TEST_CONTESTANTS,
    MAX_TEST_LIST_SIZE,
    MAX_TEST_ORGANIZATIONS,
    TEST_LEVELS
  } from '#lib/admin/testContestants/testContestants.ts';
  import { formatDateTime } from '#lib/admin/utils/formatDateTime.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { Input, RadioGroup } from '#lib/components/input/index.ts';
  import { getAdminContext } from '#lib/contexts/admin/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { translate } from '#lib/i18n/index.ts';
  import { MAX_PREVIEW_LINK_NAME, MAX_PREVIEW_LINKS, PREVIEW_LINK_DAYS } from '#lib/preview/preview.ts';
  import { refreshAll } from '$app/navigation';
  import { page } from '$app/state';
  import type { PlanFeature, ServedEntityType } from '@openvaa/app-shared';
  import type { ActionItem } from '#lib/admin/components/actionMenu/index.ts';
  import type { FilterField } from '#lib/admin/components/filterBar/index.ts';
  import type { PageAction } from '#lib/admin/components/page/index.ts';
  import type { StatusBannerTone } from '#lib/admin/components/statusBanner/index.ts';
  import type { AdminColumn } from '#lib/admin/components/table/index.ts';
  import type { TestContestantListQuery, TestContestantRow } from '#lib/admin/testContestants/testContestantList.ts';
  import type { TestLevel } from '#lib/admin/testContestants/testContestants.ts';
  import type { PreviewLink, PreviewLinkDays } from '#lib/api/base/adminWriter/contestants.type.ts';
  import type { CommandResult } from '#lib/commands/command.type.ts';

  const { data } = $props();

  const { t, getRoute, track } = getAppContext();
  // `commands` is a stable reference; `locale` is a reactive accessor and is read as `admin.locale`.
  const admin = getAdminContext();
  const { commands } = admin;

  let organizations = $state(3);
  let listSize = $state(2);
  let entityType = $state<ServedEntityType>('candidate');
  let level = $state<TestLevel>('info');
  let pending = $state(false);
  let status = $state<{ text: string; tone: StatusBannerTone } | undefined>();
  let removeDialog = $state<ConfirmDialog | undefined>();
  let linkName = $state('');
  let linkDays = $state<PreviewLinkDays>(7);
  /** The address of the link just made, which no later read can show again. */
  let madeLink = $state<string | undefined>();

  /** Whether the project's plan leaves out what this page adds and makes. */
  const previewsWithheld = $derived(
    data.withheldFeatures?.some((feature: PlanFeature) => feature === 'try_apps') === true
  );

  /** Every test candidate and party, the parties first. */
  const tests: Array<TestContestantRow> = $derived([
    ...(data.testContestants?.organizations ?? [])
      .map(({ id, name }) => ({ id, name: translate(name, admin.locale), type: 'organization' as const }))
      .sort((a, b) => a.name.localeCompare(b.name, admin.locale)),
    ...(data.testContestants?.candidates ?? []).map(({ id, firstName, lastName }) => ({
      id,
      name: `${firstName} ${lastName}`,
      type: 'candidate' as const
    }))
  ]);

  const query = $derived(TEST_CONTESTANT_LIST_QUERY.parse(new URLSearchParams(page.url.search)));
  const list = $derived(testContestantListPage(tests, query, admin.locale));

  const filterFields: Array<FilterField> = $derived([
    { type: 'search', name: 'q', value: query.q },
    {
      type: 'select',
      name: 'type',
      label: t('adminApp.contestants.invitation.columns.kind'),
      value: query.type,
      options: SERVED_ENTITY_TYPES.map((value) => ({ value, label: t(`adminApp.tryApps.list.${value}`) }))
    }
  ]);
  const testColumns: Array<AdminColumn<TestContestantRow>> = $derived([
    {
      id: 'name',
      header: t('adminApp.contestants.columns.name'),
      rowHeader: true,
      sortable: true,
      cell: testNameCell,
      cellClass: 'wrap-anywhere'
    },
    { id: 'type', header: t('adminApp.contestants.invitation.columns.kind'), filter: 'type', cell: typeCell }
  ]);
  const linkColumns: Array<AdminColumn<PreviewLink>> = $derived([
    {
      id: 'name',
      header: t('adminApp.contestants.columns.name'),
      rowHeader: true,
      cell: linkNameCell,
      cellClass: 'wrap-anywhere'
    },
    { id: 'opened', header: t('adminApp.tryApps.links.opened'), numeric: true, cell: openedCell },
    { id: 'expires', header: t('adminApp.contestants.invitation.columns.expires'), cell: expiresCell }
  ]);
  const secondaryActions: Array<PageAction> | undefined = $derived(
    tests.length > 0
      ? [
          {
            label: t('adminApp.tryApps.remove.button'),
            icon: 'trash',
            danger: true,
            showLabel: true,
            onSelect: () => {
              if (!pending) removeDialog?.openModal();
            },
            testId: 'admin-try-remove'
          }
        ]
      : undefined
  );

  /** The address of the list of test candidates and parties for a query. */
  function listAddress(query: TestContestantListQuery): string {
    return TEST_CONTESTANT_LIST_QUERY.href(page.url.pathname, query);
  }

  function testActions({ id, type }: TestContestantRow): Array<ActionItem> {
    if (data.contestantAppOrigin === null) return [];
    const href = getRoute.current({ route: 'ContestantAppEntityHome', entityType: type, entityId: id });
    return [
      {
        label: t('adminApp.tryApps.list.open'),
        icon: 'next',
        href: `${data.contestantAppOrigin}${href}`,
        // Another document: the Contestant App may be on the project's own host.
        reload: true,
        testId: 'admin-try-open-contestant'
      }
    ];
  }

  /** The message of a reply that changed nothing. */
  function refusalOf({ data }: { type: string; data?: { type?: string } }): string {
    const reason = data?.type;
    if (reason === 'test-contestant-limit')
      return t('adminApp.tryApps.outcome.testLimit', { max: MAX_TEST_CONTESTANTS });
    if (reason === 'no-contests') return t('adminApp.tryApps.outcome.noContests');
    if (reason === 'preview-link-limit') return t('adminApp.tryApps.links.outcome.limit', { max: MAX_PREVIEW_LINKS });
    if (reason === 'feature-not-allowed') return t('adminApp.tryApps.links.outcome.notInPlan');
    if (reason === 'no-address') return t('adminApp.tryApps.links.outcome.noAddress');
    return t('adminApp.tryApps.outcome.failed');
  }

  /**
   * Call a Command, one at a time, and after a success show its message and reload the page's data.
   * @param call - Calls the Command.
   * @param done - Takes the answer and gives the message of the success.
   * @returns The message of a refusal, or `undefined` after a success and while another call is pending.
   */
  async function run<TData>(
    call: () => Promise<CommandResult<TData, { type: string }>>,
    done: (data: TData) => string
  ): Promise<string | undefined> {
    if (pending) return undefined;
    pending = true;
    const result = await call();
    let refusal: string | undefined;
    if (result.type === 'success') {
      status = { text: done(result.data), tone: 'success' };
      await refreshAll();
    } else {
      refusal = refusalOf(result);
    }
    pending = false;
    return refusal;
  }

  function showRefusal(refusal: string | undefined): void {
    if (refusal !== undefined) status = { text: refusal, tone: 'error' };
  }

  async function add(
    call: () => Promise<CommandResult<{ organizations: number; candidates: number }, { type: string }>>
  ): Promise<void> {
    showRefusal(
      await run(call, ({ organizations, candidates }) => {
        track('adminTestContestants_added', { organizations, candidates });
        return [
          organizations > 0 && t('adminApp.tryApps.outcome.addedOrganizations', { count: organizations }),
          candidates > 0 && t('adminApp.tryApps.outcome.addedCandidates', { count: candidates })
        ]
          .filter(Boolean)
          .join(' ');
      })
    );
  }

  async function makeLink(): Promise<void> {
    if (linkName.trim() === '') return;
    const days = linkDays;
    showRefusal(
      await run(
        () => commands.createPreviewLink({ name: linkName, days }),
        ({ href }) => {
          track('adminPreviewLink_made', { days });
          madeLink = href;
          linkName = '';
          return t('adminApp.tryApps.links.created');
        }
      )
    );
  }

  async function copyLink(): Promise<void> {
    if (madeLink === undefined) return;
    try {
      await navigator.clipboard.writeText(madeLink);
      status = { text: t('adminApp.tryApps.links.copied'), tone: 'success' };
    } catch {
      status = { text: t('adminApp.tryApps.links.copyFailed'), tone: 'error' };
    }
  }

  async function withdrawLink(id: string): Promise<void> {
    showRefusal(
      await run(
        () => commands.removePreviewLink({ id }),
        () => {
          track('adminPreviewLink_withdrawn');
          return t('adminApp.tryApps.links.outcome.withdrawn');
        }
      )
    );
    if (data.links?.some((link) => link.id === id)) return;
    // The row went with its menu, which had focus.
    await tick();
    document.getElementById('admin-try-links')?.focus();
  }

  function removeAll(): Promise<string | undefined> {
    return run(
      () => commands.removeTestContestants({}),
      ({ removed }) => {
        track('adminTestContestants_removed');
        return t('adminApp.tryApps.outcome.removed', { count: removed });
      }
    );
  }
</script>

{#snippet testNameCell({ id, name, type }: TestContestantRow)}
  <a class="link" href={getRoute.current({ route: 'AdminAppContestant', entityType: type, entityId: id })}>{name}</a>
{/snippet}

{#snippet typeCell({ type }: TestContestantRow)}
  {t(`adminApp.tryApps.list.${type}`)}
{/snippet}

{#snippet linkNameCell({ name }: PreviewLink)}
  {name}
{/snippet}

{#snippet openedCell({ opened }: PreviewLink)}
  {opened}
{/snippet}

{#snippet expiresCell({ expiresAt }: PreviewLink)}
  {formatDateTime(expiresAt, admin.locale)}
{/snippet}

<AdminPage title={t('adminApp.tryApps.title')} {secondaryActions}>
  {#snippet ingress()}
    <p>{t('adminApp.tryApps.ingress')}</p>
  {/snippet}

  <PlanNotice features={['try_apps']} />

  <StatusBanner
    mode="live"
    tone={status?.tone ?? 'success'}
    message={status?.text ?? ''}
    dismissKey={status}
    data-testid="admin-try-status" />

  <div class="page-wide gap-md mx-auto flex w-full max-w-5xl flex-wrap items-start justify-center">
    <section
      class="bg-base-200 gap-md px-lg py-lg flex max-w-full flex-[1_1_24rem] flex-col rounded-lg"
      aria-labelledby="admin-try-voter"
      data-testid="admin-try-voter">
      <h2 id="admin-try-voter" class="text-lg font-bold">{t('adminApp.tryApps.voter.title')}</h2>
      <p>{t('adminApp.tryApps.voter.text')}</p>
      {#if data.voterAppHref}
        <!-- Another document: the address may be on the project's own host, and the entry redirects. -->
        <Button
          class="w-auto self-start"
          href={data.voterAppHref}
          data-sveltekit-reload
          text={t('adminApp.tryApps.voter.open')}
          icon="show"
          data-testid="admin-try-open-voter" />
      {:else}
        <p class="small-info">{t('adminApp.tryApps.voter.noAddress')}</p>
      {/if}
      <form
        class="gap-md border-base-300 pt-md flex flex-col border-t"
        onsubmit={(event) => {
          event.preventDefault();
          add(() => commands.addTestContestants({ organizations, listSize }));
        }}>
        <h3 class="text-base font-bold">{t('adminApp.tryApps.many.title')}</h3>
        <p>{t('adminApp.tryApps.many.text')}</p>
        <Input
          type="number"
          label={t('adminApp.tryApps.many.parties')}
          min={0}
          max={MAX_TEST_ORGANIZATIONS}
          value={organizations}
          onChange={(value) => (organizations = typeof value === 'number' ? value : 0)}
          data-testid="admin-try-parties" />
        <Input
          type="number"
          label={t('adminApp.tryApps.many.listSize')}
          min={0}
          max={MAX_TEST_LIST_SIZE}
          value={listSize}
          onChange={(value) => (listSize = typeof value === 'number' ? value : 0)}
          data-testid="admin-try-list-size" />
        <Button
          type="submit"
          variant="main"
          class="w-auto self-start"
          loading={pending}
          disabled={previewsWithheld}
          text={t('adminApp.tryApps.many.submit')}
          data-testid="admin-try-add-many" />
      </form>
    </section>

    <section
      class="bg-base-200 gap-md px-lg py-lg flex max-w-full flex-[1_1_24rem] flex-col rounded-lg"
      aria-labelledby="admin-try-contestant"
      data-testid="admin-try-contestant">
      <h2 id="admin-try-contestant" class="text-lg font-bold">{t('adminApp.tryApps.contestant.title')}</h2>
      <p>{t('adminApp.tryApps.contestant.text')}</p>
      <form
        class="gap-md border-base-300 pt-md flex flex-col border-t"
        onsubmit={(event) => {
          event.preventDefault();
          add(() => commands.addTestContestant({ entityType, level }));
        }}>
        <h3 class="text-base font-bold">{t('adminApp.tryApps.single.title')}</h3>
        <RadioGroup
          legend={t('adminApp.tryApps.single.kind')}
          name="entityType"
          options={SERVED_ENTITY_TYPES.map((value) => ({ value, label: t(`adminApp.tryApps.single.kinds.${value}`) }))}
          bind:selected={() => entityType, (value) => (entityType = value ?? 'candidate')}
          radioProps={(value) => ({ 'data-testid': `admin-try-kind-${value}` })} />
        <RadioGroup
          legend={t('adminApp.tryApps.single.level')}
          name="level"
          options={TEST_LEVELS.map((value) => ({ value, label: t(`adminApp.tryApps.single.levels.${value}`) }))}
          bind:selected={() => level, (value) => (level = value ?? 'info')}
          radioProps={(value) => ({ 'data-testid': `admin-try-level-${value}` })} />
        <Button
          type="submit"
          variant="main"
          class="w-auto self-start"
          loading={pending}
          disabled={previewsWithheld}
          text={t('adminApp.tryApps.single.submit')}
          data-testid="admin-try-add-one" />
      </form>
    </section>
  </div>

  <section class="gap-md flex flex-col" aria-labelledby="admin-try-links" data-testid="admin-try-links">
    <h2 id="admin-try-links" tabindex="-1" class="text-lg font-bold">{t('adminApp.tryApps.links.title')}</h2>
    <p>{t('adminApp.tryApps.links.text')}</p>
    <form
      class="gap-md flex flex-col"
      onsubmit={(event) => {
        event.preventDefault();
        makeLink();
      }}>
      <!-- bind: keep — linkName is a $state the form sends and empties -->
      <Input
        type="text"
        commitOn="input"
        required
        label={t('adminApp.tryApps.links.name')}
        maxlength={MAX_PREVIEW_LINK_NAME}
        bind:value={linkName}
        data-testid="admin-try-link-name" />
      <RadioGroup
        legend={t('adminApp.tryApps.links.days')}
        name="days"
        options={PREVIEW_LINK_DAYS.map((value) => ({
          value: String(value),
          label: t(`adminApp.tryApps.links.daysOptions.${value}`)
        }))}
        bind:selected={
          () => String(linkDays), (value) => (linkDays = PREVIEW_LINK_DAYS.find((days) => String(days) === value) ?? 7)
        }
        radioProps={(value) => ({ 'data-testid': `admin-try-link-days-${value}` })} />
      <Button
        type="submit"
        variant="main"
        class="w-auto self-start"
        loading={pending}
        disabled={previewsWithheld || linkName.trim() === ''}
        text={t('adminApp.tryApps.links.submit')}
        data-testid="admin-try-link-make" />
    </form>
    {#if madeLink !== undefined}
      <div class="bg-base-200 gap-md px-lg py-lg flex flex-col rounded-lg" data-testid="admin-try-link-made">
        <p>{t('adminApp.tryApps.links.created')}</p>
        <Input
          type="text"
          label={t('adminApp.tryApps.links.address')}
          value={madeLink}
          readonly
          data-testid="admin-try-link-address" />
        <Button
          type="button"
          class="w-auto self-start"
          icon="copy"
          text={t('adminApp.tryApps.links.copy')}
          onclick={copyLink}
          data-testid="admin-try-link-copy" />
      </div>
    {/if}
    <CollectionList
      testIdPrefix="admin-try-links"
      rows={data.links ?? undefined}
      loadError={data.links ? undefined : t('adminApp.collections.list.loadFailed')}
      rowId={({ id }) => id}
      rowName={({ name }) => name}
      columns={linkColumns}
      caption={t('adminApp.tryApps.links.title')}
      regionLabel={t('adminApp.tryApps.links.title')}
      actions={({ id }) => [
        {
          label: t('adminApp.tryApps.links.withdraw'),
          icon: 'trash',
          danger: true,
          onSelect: () => withdrawLink(id),
          testId: 'admin-try-link-withdraw'
        }
      ]}
      emptyText={t('adminApp.tryApps.links.listEmpty')}
      noResultsText={t('adminApp.collections.list.noResults')} />
  </section>

  <section class="gap-md flex flex-col" aria-labelledby="admin-try-list" data-testid="admin-try-list">
    <h2 id="admin-try-list" tabindex="-1" class="text-lg font-bold">{t('adminApp.tryApps.list.title')}</h2>
    <CollectionList
      testIdPrefix="admin-try-tests"
      filters={{
        fields: filterFields,
        kept: Object.fromEntries(TEST_CONTESTANT_LIST_QUERY.toParams({ sort: query.sort })),
        href: (params) => listAddress(TEST_CONTESTANT_LIST_QUERY.parse(params))
      }}
      rows={data.testContestants ? list.rows : undefined}
      total={list.total}
      totalText={t('adminApp.collections.list.total', { count: list.total, total: list.total })}
      loadError={data.testContestants ? undefined : t('adminApp.collections.list.loadFailed')}
      rowId={({ id }) => id}
      rowName={({ name }) => name}
      columns={testColumns}
      caption={t('adminApp.tryApps.list.title')}
      regionLabel={t('adminApp.tryApps.list.title')}
      sort={{
        current: query.sort,
        href: (sort) => listAddress({ ...query, page: 1, sort: sort as TestContestantListQuery['sort'] })
      }}
      actions={testActions}
      pagination={{ page: query.page, pageCount: list.pageCount, href: (page) => listAddress({ ...query, page }) }}
      emptyText={t('adminApp.tryApps.list.empty')}
      noResultsText={t('adminApp.collections.list.noResults')} />
  </section>
</AdminPage>

<!-- bind: keep — removeDialog is a $state single ref; read in the button's handler -->
<ConfirmDialog
  bind:this={removeDialog}
  destructive
  title={t('adminApp.tryApps.remove.title')}
  confirmLabel={t('adminApp.tryApps.remove.confirm')}
  onConfirm={removeAll}
  onClose={() => {
    if (!tests.length) document.getElementById('admin-try-list')?.focus();
  }}
  confirmTestId="admin-try-remove-confirm">
  <p>{t('adminApp.tryApps.remove.text')}</p>
</ConfirmDialog>
