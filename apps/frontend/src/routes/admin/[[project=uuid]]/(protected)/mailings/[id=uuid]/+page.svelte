<!--@component

# Admin mass mail

One mail to many contestants: its texts, preview and sending while it is a draft, and its progress once it is started. An announcement of invitations is never a draft, so it has no editor.
-->

<script lang="ts">
  import { untrack } from 'svelte';
  import { withOutcome } from '#lib/admin/collections/withOutcome.ts';
  import { ConfirmDialog } from '#lib/admin/components/dialog/index.ts';
  import { AdminPage } from '#lib/admin/components/page/index.ts';
  import { MailingForm, MailingProgress } from '#lib/admin/mailings/components/index.ts';
  import { MAILING_STATUS_LABELS } from '#lib/admin/mailings/labels.ts';
  import { listHref } from '#lib/admin/utils/urlList.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { createLiveAnnouncer } from '#lib/components/input/liveAnnouncer.svelte.ts';
  import { getAdminContext } from '#lib/contexts/admin/index.ts';
  import { focusNavigationTarget } from '#lib/utils/focusNavigationTarget.ts';
  import { goto, refreshAll } from '$app/navigation';
  import type { MailingReply } from '#lib/admin/mailings/components/index.ts';
  import type { PageData } from './$types';

  let { data, form }: { data: PageData; form: MailingReply | null } = $props();

  // `t`, `getRoute` and `commands` are stable references.
  const { t, getRoute, commands } = getAdminContext();

  let deleteDialog = $state<ConfirmDialog | undefined>();

  const mailing = $derived(data.mail?.mailing);
  const mailingsHref = $derived(getRoute.current('AdminAppMailings'));

  /** Whether the project is suspended or archived, so that a draft cannot be sent. */
  const inactive = $derived(data.projectStatus === 'suspended' || data.projectStatus === 'archived');

  /** The state of a mail that was started, as it is announced: that it stands still while the project keeps it from being sent, else its status. */
  const startedState = $derived.by((): string => {
    if (!mailing || mailing.status === 'draft') return '';
    return t(data.mail?.paused ? 'adminApp.mailings.progress.paused' : MAILING_STATUS_LABELS[mailing.status]);
  });

  const announcer = createLiveAnnouncer();
  $effect(() => {
    const message = startedState || (form?.type === 'saved' ? t('adminApp.collections.editor.saved') : '');
    untrack(() => announcer.announce(message));
  });

  async function remove(): Promise<string | void> {
    const result = await commands.deleteMailing({ id: mailing!.id });
    if (result.type === 'success') return goto(withOutcome(mailingsHref, 'deleted'));
    // The draft was sent meanwhile, which the page then shows.
    if (result.type === 'failure' && result.status === 409) return refreshAll();
    return t('adminApp.collections.editor.writeFailed');
  }
</script>

<AdminPage
  title={t(mailing?.kind === 'announcement' ? 'adminApp.mailings.announcement.name' : 'adminApp.mailings.editor.title')}
  back={{ href: mailingsHref, label: t('adminApp.mailings.title'), testId: 'admin-mailing-back' }}>
  {#snippet ingress()}
    {#if mailing}
      <p data-testid="admin-mailing-group">
        {#if 'count' in mailing.group}
          {t(`adminApp.mailings.group.chosen.${mailing.entity_type}`, { count: mailing.group.count })}
        {:else}
          {t(`adminApp.mailings.group.search.${mailing.entity_type}`)}
          <a
            class="link"
            href={listHref(
              getRoute.current({ route: 'AdminAppContestantList', entityType: mailing.entity_type }),
              data.mail?.search ?? '?'
            )}>
            {t('adminApp.mailings.group.show')}
          </a>
        {/if}
      </p>
    {/if}
  {/snippet}

  <div class="gap-lg flex w-full flex-col">
    <div class="sr-only" role="status" aria-live="polite" aria-atomic="true" data-testid="admin-mailing-announcer">
      {announcer.message}
    </div>
    {#if mailing?.status === 'draft'}
      {#key mailing.updated_at}
        <MailingForm {mailing} {form} cancelHref={mailingsHref} {inactive} />
      {/key}
      <Button
        type="button"
        icon="trash"
        class="self-start"
        text={t('adminApp.mailings.delete.action')}
        onclick={() => deleteDialog?.openModal()}
        data-testid="admin-mailing-delete" />
    {:else if mailing}
      <MailingProgress {mailing} paused={data.mail?.paused} />
    {/if}
  </div>
</AdminPage>

<!-- bind: keep — deleteDialog is a $state single ref; Delete opens it imperatively -->
<ConfirmDialog
  bind:this={deleteDialog}
  title={t('adminApp.mailings.delete.title')}
  confirmLabel={t('adminApp.mailings.delete.action')}
  destructive
  onConfirm={remove}
  onClose={() => {
    // The Delete button, which would get focus back, is gone.
    if (startedState) focusNavigationTarget();
  }}
  confirmTestId="admin-mailing-delete-confirm">
  <p>{t('adminApp.mailings.delete.consequence')}</p>
</ConfirmDialog>
