<!--@component

# Admin texts

The words of the apps, searched by what they say or by key. Each text links to the page that rewords it in every language of the project.

- The URL holds the search, the app, the state and the page. A text is shown in the interface's language, or in the language the search finds it in.
- Texts of the project that break a rule are counted above the list, with a link that lists them. So are those whose key the apps no longer have, which can be removed together.
- Export and Import carry the texts to a translator and back.
- A removal that lands sends `adminTexts_saved` with the `action` `remove`.
-->

<script lang="ts">
  import { onMount } from 'svelte';
  import { CollectionTransferActions, takeOutcome } from '#lib/admin/collections/components/index.ts';
  import { transferTools } from '#lib/admin/collections/transferTools.ts';
  import { CollectionList } from '#lib/admin/components/collectionList/index.ts';
  import { ConfirmDialog } from '#lib/admin/components/dialog/index.ts';
  import { AdminPage } from '#lib/admin/components/page/index.ts';
  import { StatusBanner } from '#lib/admin/components/statusBanner/index.ts';
  import { TEXT_APP_LABELS, TEXT_STATE_LABELS } from '#lib/admin/texts/textLabels.ts';
  import { TEXT_QUERY, TEXT_STATES } from '#lib/admin/texts/textQuery.ts';
  import { TEXT_APPS } from '#lib/admin/texts/textRules.ts';
  import { TEXT_TRANSFER } from '#lib/admin/texts/textTransfer.ts';
  import { localeName, projectLocaleNames } from '#lib/admin/utils/localeNames.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { getAdminContext } from '#lib/contexts/admin/index.ts';
  import { refreshAll } from '$app/navigation';
  import { page } from '$app/state';
  import type { AdminColumn } from '#lib/admin/components/table/index.ts';
  import type { TextQuery } from '#lib/admin/texts/textQuery.ts';
  import type { TextRow } from '#lib/server/admin/textPages.ts';
  import type { PageData } from './$types';

  let { data }: { data: PageData } = $props();

  // `t`, `getRoute`, `track` and `commands` are stable references; `locale` is a reactive accessor and is read as `ctx.locale`.
  const ctx = getAdminContext();
  const { t, getRoute, track, commands } = ctx;

  let status = $state.raw({ text: '' });
  let transferDialogs = $state<CollectionTransferActions | undefined>();
  let removeDialog = $state<ConfirmDialog | undefined>();

  const list = $derived(data.page);
  const names = $derived(projectLocaleNames(ctx.locale));

  const columns: Array<AdminColumn<TextRow>> = $derived([
    { id: 'text', header: t('adminApp.texts.columns.text'), cell: textCell, rowHeader: true },
    { id: 'app', header: t('adminApp.texts.columns.app'), cell: appCell, filter: 'app', hideBelow: 'sm' },
    { id: 'state', header: t('adminApp.texts.columns.state'), cell: stateCell, filter: 'state' }
  ]);

  function listHref(query: Partial<TextQuery>): string {
    return TEXT_QUERY.href(page.url.pathname, query);
  }

  function languages(codes: ReadonlyArray<string>): string {
    return new Intl.ListFormat(ctx.locale, { style: 'short', type: 'unit' }).format(codes.map((code) => names[code]));
  }

  async function removeUnused(): Promise<string | void> {
    const result = await commands.removeUnusedTexts({ keys: [...(list?.unused ?? [])] });
    if (result.type === 'success') {
      track('adminTexts_saved', { action: 'remove' });
      status = { text: t('adminApp.texts.unused.removed', { count: result.data.count }) };
      return refreshAll();
    }
    return result.type === 'failure' && result.status === 409
      ? t('adminApp.texts.unused.changed')
      : t('adminApp.collections.editor.writeFailed');
  }

  onMount(() => {
    if (takeOutcome() === 'deleted') status = { text: t('adminApp.texts.unused.removed', { count: 1 }) };
  });
</script>

{#snippet textCell({ key, text, locale }: TextRow)}
  <a class="link line-clamp-2" href={getRoute.current({ route: 'AdminAppText', textKey: key })} lang={locale}>
    {text || key}
  </a>
  <code class="small-info block break-all">{key}</code>
  {#if locale !== ctx.locale}
    <span class="small-info block">{localeName(locale, ctx.locale)}</span>
  {/if}
{/snippet}

{#snippet appCell({ app }: TextRow)}
  {app ? t(TEXT_APP_LABELS[app]) : ''}
{/snippet}

{#snippet stateCell({ app, changed, broken }: TextRow)}
  {#if !app}
    {t('adminApp.texts.states.unused')}
  {:else}
    {#if changed.length > 0}
      <span class="block">{t('adminApp.texts.changedIn', { languages: languages(changed) })}</span>
    {/if}
    {#if broken.length > 0}
      <span class="text-warning block">{t('adminApp.texts.brokenIn', { languages: languages(broken) })}</span>
    {/if}
  {/if}
{/snippet}

<AdminPage
  title={t('adminApp.texts.title')}
  tools={list ? transferTools({ t, testId: 'admin-texts', dialogs: () => transferDialogs }) : undefined}>
  {#snippet ingress()}
    <p>{t('adminApp.texts.intro')}</p>
  {/snippet}

  <div class="gap-md flex w-full flex-col">
    <StatusBanner tone="success" message={status.text} dismissKey={status} data-testid="admin-texts-status" />
    {#if list}
      {#if list.broken > 0}
        <StatusBanner mode="static" tone="warning" data-testid="admin-texts-broken">
          {t('adminApp.texts.broken', { count: list.broken })}
          {#if data.query.state !== 'broken'}
            <a class="link" href={listHref({ state: 'broken' })}>{t('adminApp.texts.show')}</a>
          {/if}
        </StatusBanner>
      {/if}
      {#if list.unused.length > 0}
        <StatusBanner mode="static" tone="info" data-testid="admin-texts-unused">
          {t('adminApp.texts.unused.count', { count: list.unused.length })}
          {#if data.query.state !== 'unused'}
            <a class="link" href={listHref({ state: 'unused' })}>{t('adminApp.texts.show')}</a>
          {/if}
        </StatusBanner>
        {#if data.query.state === 'unused'}
          <Button
            type="button"
            icon="trash"
            iconPos="left"
            class="w-auto self-start"
            text={t('adminApp.texts.unused.removeAll')}
            onclick={() => removeDialog?.openModal()}
            data-testid="admin-texts-remove-unused" />
        {/if}
      {/if}
    {/if}

    <CollectionList
      testIdPrefix="admin-texts"
      filters={{
        fields: [
          {
            type: 'search',
            name: 'q',
            value: data.query.q,
            placeholder: t('adminApp.texts.searchPlaceholder')
          },
          {
            type: 'select',
            name: 'app',
            label: t('adminApp.texts.columns.app'),
            value: data.query.app,
            options: TEXT_APPS.map((value) => ({ value, label: t(TEXT_APP_LABELS[value]) }))
          },
          {
            type: 'select',
            name: 'state',
            label: t('adminApp.texts.columns.state'),
            value: data.query.state,
            options: TEXT_STATES.map((value) => ({ value, label: t(TEXT_STATE_LABELS[value]) }))
          }
        ],
        href: (params) => listHref(TEXT_QUERY.parse(params))
      }}
      rows={list?.rows}
      total={list?.total}
      totalText={t('adminApp.texts.total', {
        count: list?.total ?? 0,
        total: new Intl.NumberFormat(ctx.locale).format(list?.total ?? 0)
      })}
      loadError={data.error ? t('adminApp.collections.list.loadFailed') : undefined}
      rowId={({ key }) => key}
      {columns}
      caption={t('adminApp.texts.title')}
      regionLabel={t('adminApp.texts.title')}
      emptyText={t('adminApp.collections.list.empty')}
      noResultsText={t('adminApp.collections.list.noResults')}
      pagination={{
        page: data.query.page,
        pageCount: list?.pageCount ?? 1,
        href: (pageNumber) => listHref({ ...data.query, page: pageNumber })
      }} />
  </div>
</AdminPage>

<!-- bind: keep — transferDialogs is a $state single ref; the page's tools open it -->
<CollectionTransferActions
  bind:this={transferDialogs}
  dialogsOnly
  transfer={TEXT_TRANSFER}
  testId="admin-texts"
  onDone={(text) => (status = { text })} />

<!-- bind: keep — removeDialog is a $state single ref; Remove opens it imperatively -->
<ConfirmDialog
  bind:this={removeDialog}
  title={t('adminApp.texts.unused.removeTitle', { count: list?.unused.length ?? 0 })}
  confirmLabel={t('adminApp.texts.unused.remove')}
  destructive
  onConfirm={removeUnused}
  confirmTestId="admin-texts-remove-unused-confirm">
  <p>{t('adminApp.texts.unused.consequence')}</p>
</ConfirmDialog>
