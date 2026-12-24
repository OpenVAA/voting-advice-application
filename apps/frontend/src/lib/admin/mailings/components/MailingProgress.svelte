<!--@component

# Mailing progress

How far a mass mail has come, who was not sent it and why, and what was written. While it is under way, the page's data is read again every few seconds. The sending itself does not need the page.

- **Stop** sends no more; what was sent stays sent.
- **Continue** is offered when the sending has stood still for some minutes. Nobody gets a second copy.

### Properties

- `mailing`: the mailing, under way or ended.
-->

<script lang="ts">
  import { onMount } from 'svelte';
  import { ConfirmDialog } from '#lib/admin/components/dialog/index.ts';
  import { ProgressBar } from '#lib/admin/components/jobs/index.ts';
  import { StatusBanner } from '#lib/admin/components/statusBanner/index.ts';
  import { contestantDisplayName } from '#lib/admin/contestants/contestantDisplayName.ts';
  import { localeName, projectLocales } from '#lib/admin/utils/localeNames.ts';
  import { postAction } from '#lib/admin/utils/postAction.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { getAdminContext } from '#lib/contexts/admin/index.ts';
  import { refreshAll } from '$app/navigation';
  import { MAILING_STATUS_LABELS, RECIPIENT_PROBLEM_LABELS } from '../labels';
  import { mailingProgress } from '../mailingProgress';
  import type { Mailing } from '@openvaa/app-shared';
  import type { MailingProgressProps } from './MailingProgress.type';

  let { mailing }: MailingProgressProps = $props();

  // `t` and `getRoute` are stable references; `locale` is a reactive accessor and is read as `ctx.locale`.
  const ctx = getAdminContext();
  const { t, getRoute } = ctx;

  const POLL_MS = 3000;

  let stopDialog = $state<ConfirmDialog | undefined>();
  let continuing = $state(false);
  let problem = $state.raw({ text: '' });

  const progress = $derived(mailingProgress(mailing.counts));
  const unsent = $derived(progress.failed + (mailing.counts.incomplete ?? 0));
  const templates = $derived(
    projectLocales().flatMap((code) => (mailing.templates[code] ? [{ code, ...mailing.templates[code] }] : []))
  );
  const time = $derived(new Intl.DateTimeFormat(ctx.locale, { dateStyle: 'medium', timeStyle: 'short' }));

  onMount(() => {
    let reading = false;
    const timer = setInterval(async () => {
      if (mailing.status !== 'sending' || reading || document.hidden) return;
      reading = true;
      await refreshAll().catch(() => undefined);
      reading = false;
    }, POLL_MS);
    return () => clearInterval(timer);
  });

  function nameOf(person: Mailing['problems'][number]): string {
    return contestantDisplayName(
      mailing.entity_type,
      { firstName: person.first_name, lastName: person.last_name, name: person.name },
      ctx.locale,
      t('adminApp.contestants.noName')
    );
  }

  async function control(action: 'stop' | 'continue'): Promise<string | void> {
    const result = await postAction(action, {});
    // A mailing that is no longer under way has ended by itself, which the page then shows.
    if (result?.type === 'success' || (result?.type === 'failure' && result.status === 409)) return refreshAll();
    return t('adminApp.mailings.refusals.failure');
  }

  async function resume(): Promise<void> {
    if (continuing) return;
    continuing = true;
    problem = { text: (await control('continue')) ?? '' };
    continuing = false;
  }
</script>

<div class="gap-lg flex flex-col">
  <div>
    <p class="text-lg font-bold" role="status" data-testid="admin-mailing-state">
      {t(MAILING_STATUS_LABELS[mailing.status])}
    </p>
    {#if mailing.started_at}
      <p class="small-info" data-testid="admin-mailing-started">
        {t('adminApp.mailings.progress.started', {
          time: time.format(new Date(mailing.started_at)),
          author: mailing.author ?? '–'
        })}
      </p>
    {/if}
  </div>
  <div>
    <ProgressBar
      progress={progress.share}
      label={t('adminApp.mailings.progress.sent', { sent: progress.sent, total: progress.total })}
      data-testid="admin-mailing-progress" />
    {#if unsent > 0}
      <p class="mt-sm" data-testid="admin-mailing-unsent">
        {t('adminApp.mailings.progress.unsent', { count: unsent })}
      </p>
    {/if}
    {#if mailing.status === 'stopped' && progress.waiting > 0}
      <p class="mt-sm" data-testid="admin-mailing-never">
        {t('adminApp.mailings.progress.never', { count: progress.waiting })}
      </p>
    {/if}
  </div>
  {#if mailing.status === 'sending'}
    <p>{t('adminApp.mailings.progress.background')}</p>
    {#if mailing.stalled}
      <StatusBanner mode="static" tone="warning" data-testid="admin-mailing-stalled">
        {t('adminApp.mailings.progress.stalled')}
        <Button
          type="button"
          class="w-auto"
          text={t('adminApp.mailings.progress.continue')}
          loading={continuing}
          onclick={resume}
          data-testid="admin-mailing-continue" />
      </StatusBanner>
    {/if}
    {#if problem.text}
      <StatusBanner mode="alert" tone="error" message={problem.text} dismissKey={problem} />
    {/if}
    <Button
      type="button"
      icon="close"
      iconPos="left"
      class="w-auto self-start"
      text={t('adminApp.mailings.progress.stop')}
      onclick={() => stopDialog?.openModal()}
      data-testid="admin-mailing-stop" />
  {/if}
  {#if mailing.problems.length > 0}
    <section aria-labelledby="admin-mailing-problems-title">
      <h2 class="mb-sm" id="admin-mailing-problems-title">{t('adminApp.mailings.progress.problems.title')}</h2>
      {#if mailing.problems.length < unsent}
        <p class="small-info">{t('adminApp.mailings.progress.problems.first', { count: mailing.problems.length })}</p>
      {/if}
      <ul class="ml-lg list-disc" data-testid="admin-mailing-problem-list">
        {#each mailing.problems as person, i (i)}
          <li>
            <a
              class="link"
              href={getRoute.current({
                route: 'AdminAppContestant',
                entityType: mailing.entity_type,
                entityId: person.entity_id
              })}>{nameOf(person)}</a
            >: {t(RECIPIENT_PROBLEM_LABELS[person.status])}{person.code ? ` (${person.code})` : ''}
          </li>
        {/each}
      </ul>
    </section>
  {/if}
  <section class="gap-md flex flex-col" aria-labelledby="admin-mailing-texts-title">
    <h2 id="admin-mailing-texts-title">{t('adminApp.mailings.progress.texts')}</h2>
    {#each templates as { code, subject, body } (code)}
      <article class="border-base-300 p-md rounded-md border" data-testid="admin-mailing-text-{code}">
        <h3 class="mb-sm">{localeName(code, ctx.locale)}</h3>
        <p class="mb-md font-bold" lang={code}>{subject}</p>
        <p class="break-words whitespace-pre-wrap" lang={code}>{body}</p>
      </article>
    {/each}
  </section>
</div>

<!-- bind: keep — stopDialog is a $state single ref; Stop opens it imperatively -->
<ConfirmDialog
  bind:this={stopDialog}
  destructive
  title={t('adminApp.mailings.progress.stopTitle')}
  confirmLabel={t('adminApp.mailings.progress.stop')}
  onConfirm={() => control('stop')}
  confirmTestId="admin-mailing-stop-confirm">
  <p>{t('adminApp.mailings.progress.stopConsequence')}</p>
</ConfirmDialog>
