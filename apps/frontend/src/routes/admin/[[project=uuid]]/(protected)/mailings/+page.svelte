<!--@component

# Admin mass mails

The mails to many contestants, the newest first: drafts, those being sent and those that ended, announcements of invitations among them. A new one is started from the contestant list, where its recipients are chosen.
-->

<script lang="ts">
  import { onMount } from 'svelte';
  import { takeOutcome } from '#lib/admin/collections/components/index.ts';
  import { CollectionList } from '#lib/admin/components/collectionList/index.ts';
  import { AdminPage } from '#lib/admin/components/page/index.ts';
  import { StatusBanner } from '#lib/admin/components/statusBanner/index.ts';
  import { MAILING_STATUS_LABELS } from '#lib/admin/mailings/labels.ts';
  import { MAILING_QUERY } from '#lib/admin/mailings/mailingQuery.ts';
  import { mailingTally } from '#lib/admin/mailings/mailingTally.ts';
  import { formatDateTime } from '#lib/admin/utils/formatDateTime.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { getAdminContext } from '#lib/contexts/admin/index.ts';
  import { translate } from '#lib/i18n/index.ts';
  import { page } from '$app/state';
  import type { MailingSummary } from '@openvaa/app-shared';
  import type { AdminColumn } from '#lib/admin/components/table/index.ts';
  import type { PageData } from './$types';

  let { data }: { data: PageData } = $props();

  // `t` and `getRoute` are stable references; `locale` is a reactive accessor and is read as `ctx.locale`.
  const ctx = getAdminContext();
  const { t, getRoute } = ctx;

  let status = $state.raw({ text: '' });
  onMount(() => {
    if (takeOutcome() === 'deleted') status = { text: t('adminApp.mailings.deleted') };
  });

  const columns: Array<AdminColumn<MailingSummary>> = $derived([
    { id: 'subject', header: t('adminApp.mailings.columns.subject'), cell: subjectCell, rowHeader: true },
    { id: 'to', header: t('adminApp.mailings.columns.to'), cell: toCell, hideBelow: 'sm' },
    { id: 'state', header: t('adminApp.mailings.columns.state'), cell: stateCell },
    { id: 'author', header: t('adminApp.mailings.columns.author'), cell: authorCell, hideBelow: 'md' }
  ]);
</script>

{#snippet subjectCell({ id, kind, subject }: MailingSummary)}
  <a class="link" href={getRoute.current({ route: 'AdminAppMailing', id })}>
    {kind === 'announcement'
      ? t('adminApp.mailings.announcement.name')
      : translate(subject, ctx.locale) || t('adminApp.mailings.noSubject')}
  </a>
{/snippet}

{#snippet toCell({ entity_type }: MailingSummary)}
  {t(`adminApp.contestants.lists.${entity_type}.title`)}
{/snippet}

{#snippet stateCell({ status, counts }: MailingSummary)}
  {@const { sent, total } = mailingTally(counts)}
  {t(MAILING_STATUS_LABELS[status])}
  {#if status !== 'draft'}
    <span class="small-info block">{t('adminApp.mailings.progress.sent', { sent, total })}</span>
  {/if}
{/snippet}

{#snippet authorCell({ author, started_at, created_at }: MailingSummary)}
  {author ?? '–'}
  <span class="small-info block">{formatDateTime(started_at ?? created_at, ctx.locale)}</span>
{/snippet}

<AdminPage title={t('adminApp.mailings.title')}>
  {#snippet ingress()}
    <p>{t('adminApp.mailings.intro')}</p>
  {/snippet}
  {#snippet actions()}
    <Button
      href={getRoute.current({ route: 'AdminAppContestantList', entityType: 'candidate' })}
      variant="main"
      icon="add"
      class="w-auto"
      text={t('adminApp.mailings.choose')}
      data-testid="admin-mailings-choose" />
  {/snippet}

  <div class="gap-md flex w-full flex-col">
    <StatusBanner tone="success" message={status.text} dismissKey={status} data-testid="admin-mailings-status" />
    <CollectionList
      testIdPrefix="admin-mailings"
      rows={data.rows ?? undefined}
      total={data.total}
      totalText={t('adminApp.mailings.total', { count: data.total })}
      loadError={data.error ? t('adminApp.collections.list.loadFailed') : undefined}
      rowId={({ id }) => id}
      {columns}
      caption={t('adminApp.mailings.title')}
      regionLabel={t('adminApp.mailings.title')}
      emptyText={t('adminApp.mailings.empty')}
      noResultsText={t('adminApp.mailings.empty')}
      pagination={{
        page: data.page,
        pageCount: data.pageCount,
        href: (pageNumber) => MAILING_QUERY.href(page.url.pathname, { page: pageNumber })
      }} />
  </div>
</AdminPage>
