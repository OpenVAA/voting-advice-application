<!--@component

# Collection page

The list page of a described collection: its title, its rows with a search, sortable columns and pages, and Add, Import and Export.

- The first column names the row and links to its editor. Every other column shows its value in words, as the description names them.
- The search and the sort live in the URL, so a view can be reloaded, bookmarked and shared.
- Import and Export open the shared dialogs over the `transfer`. A saved import reloads the list; both say in the page's banner what was done.
- Opened with `?created` or `?deleted`, as after a row was added or deleted, the page says so and takes the parameter out of the address.

### Properties

- `collection`: the description.
- `transfer`: the description of the export and import.
- `data`: what `loadCollectionList` answered.
- `newHref`, `rowHref`: the addresses of the editor, for a new row and for a stored one.
- The properties of `AdminPage`, apart from `title`, `ingress` and `children`.

### Usage

```tsx
<CollectionPage
  collection={ELECTIONS}
  transfer={ELECTION_TRANSFER}
  {data}
  newHref={getRoute.current('AdminAppElectionNew')}
  rowHref={(id) => getRoute.current({ route: 'AdminAppElection', id })} />
```
-->

<script lang="ts">
  import { onMount } from 'svelte';
  import { CollectionList } from '#lib/admin/components/collectionList/index.ts';
  import { AdminPage } from '#lib/admin/components/page/index.ts';
  import { StatusBanner } from '#lib/admin/components/statusBanner/index.ts';
  import { projectLocales } from '#lib/admin/utils/localeNames.ts';
  import { postAction } from '#lib/admin/utils/postAction.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { goto, refreshAll } from '$app/navigation';
  import { page } from '$app/state';
  import { cellText, rowName } from '../cellText';
  import { ExportDialog, ImportDialog } from '../import/components';
  import type { AdminColumn } from '#lib/admin/components/table/index.ts';
  import type { CollectionRow } from '#lib/api/adminWriter.ts';
  import type { CellContext } from '../cellText';
  import type { CollectionQuery } from '../collectionDescription';
  import type { ExportOutcome } from '../import/components';
  import type { ImportResult } from '../import/importSession.svelte';
  import type { CollectionPageProps } from './CollectionPage.type';

  let { collection, transfer, data, newHref, rowHref, ...restProps }: CollectionPageProps = $props();

  // `t` is a stable reference; `locale` is a reactive accessor and is read as `ctx.locale`.
  const ctx = getAppContext();
  const { t } = ctx;

  const locales = projectLocales();

  /** The latest outcome, as the page banner shows it. */
  let status = $state('');
  let importDialog = $state<ImportDialog | undefined>();
  let exportDialog = $state<ExportDialog | undefined>();

  const cellContext = $derived<CellContext>({ t, locale: ctx.locale, names: data.page?.names ?? {} });

  const columns = $derived(
    collection.columns.map((key, index): AdminColumn<CollectionRow> => ({
      id: key,
      header: t(collection.fields[key]?.label ?? 'adminApp.collections.editor.externalId'),
      cell: index === 0 ? nameCell : valueCell,
      rowHeader: index === 0,
      sticky: index === 0,
      sortable: true
    }))
  );

  /** The address of the list for `query`. */
  function listHref(query: CollectionQuery): string {
    return collection.query.href(page.url.pathname, query);
  }

  const keptSort = $derived(collection.query.toParams({ sort: data.query.sort }).get('sort'));

  onMount(() => {
    const url = new URL(page.url.href);
    if (url.searchParams.has('created')) status = t('adminApp.collections.list.created');
    else if (url.searchParams.has('deleted')) status = t('adminApp.collections.list.deleted');
    else return;
    url.searchParams.delete('created');
    url.searchParams.delete('deleted');
    // A task, not a microtask: on a page loaded with the parameter, the router starts only after the first mount.
    setTimeout(() => goto(url, { replace: true, shallow: true, state: page.state }));
  });

  async function handleImported({ created, updated }: ImportResult): Promise<void> {
    await refreshAll();
    status = t('adminApp.collections.list.imported', { created, updated });
  }

  function handleExported({ fileName }: ExportOutcome): void {
    status = t('adminApp.collections.list.exported', { fileName });
  }
</script>

{#snippet nameCell(row: CollectionRow)}
  <a href={rowHref(row.id)} class="link">{rowName(collection, row, cellContext)}</a>
{/snippet}

{#snippet valueCell(row: CollectionRow, key: string)}
  {@const text = cellText(collection, row, key, cellContext)}
  {#if collection.interchange.fields[key].type === 'referenceList'}
    <span class="line-clamp-2">{text}</span>
  {:else}
    {text}
  {/if}
{/snippet}

{#snippet addButton()}
  {#if newHref}
    <Button
      href={newHref}
      variant="main"
      icon="create"
      class="w-auto"
      text={t('adminApp.collections.list.add')}
      data-testid="{collection.testId}-add" />
  {/if}
{/snippet}

<AdminPage {...restProps} title={t(collection.texts.title)}>
  {#snippet ingress()}
    {#if collection.texts.intro}
      <p>{t(collection.texts.intro)}</p>
    {/if}
  {/snippet}

  <div class="gap-md flex w-full flex-col">
    <StatusBanner tone="success" message={status} data-testid="{collection.testId}-status" />
    {#if data.page}
      <div class="gap-md flex flex-wrap items-center">
        {@render addButton()}
        {#if transfer}
          <Button
            type="button"
            icon="upload"
            iconPos="left"
            class="w-auto"
            text={t('adminApp.collections.list.import')}
            onclick={() => importDialog?.openModal()}
            data-testid="{collection.testId}-import" />
          {#if data.page.stored > 0}
            <Button
              type="button"
              icon="download"
              iconPos="left"
              class="w-auto"
              text={t('adminApp.collections.list.export')}
              onclick={() => exportDialog?.openModal()}
              data-testid="{collection.testId}-export" />
          {/if}
        {/if}
      </div>
    {/if}

    <CollectionList
      testIdPrefix={collection.testId}
      filters={{
        fields: [
          {
            type: 'search',
            name: 'q',
            value: data.query.q,
            placeholder: t('adminApp.collections.list.searchPlaceholder')
          }
        ],
        kept: keptSort ? { sort: keptSort } : undefined,
        href: (params) => listHref(collection.query.parse(params))
      }}
      rows={data.page?.rows}
      total={data.page?.total}
      totalText={t('adminApp.collections.list.total', {
        count: data.page?.total ?? 0,
        total: data.page?.total ?? 0
      })}
      loadError={data.error ? t('adminApp.collections.list.loadFailed') : undefined}
      rowId={({ id }) => id}
      {columns}
      sort={{ current: data.query.sort, href: (sort) => listHref({ ...data.query, sort, page: 1 }) }}
      caption={t(collection.texts.title)}
      regionLabel={t(collection.texts.title)}
      emptyText={t('adminApp.collections.list.empty')}
      noResultsText={t('adminApp.collections.list.noResults')}
      pagination={{
        page: data.query.page,
        pageCount: data.page?.pageCount ?? 1,
        href: (pageNumber) => listHref({ ...data.query, page: pageNumber })
      }} />
  </div>

  {#if transfer}
    <!-- bind: keep — importDialog is a $state single ref; the toolbar's Import opens it imperatively -->
    <ImportDialog
      bind:this={importDialog}
      description={transfer}
      {postAction}
      {locales}
      defaultLocale={locales[0]}
      onImported={handleImported}
      data-testid="{collection.testId}-import-dialog" />

    <!-- bind: keep — exportDialog is a $state single ref; the toolbar's Export opens it imperatively -->
    <ExportDialog
      bind:this={exportDialog}
      description={transfer}
      {postAction}
      {locales}
      counts={{}}
      onExported={handleExported}
      data-testid="{collection.testId}-export-dialog" />
  {/if}
</AdminPage>
