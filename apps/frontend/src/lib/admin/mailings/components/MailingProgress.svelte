<!--@component

# Mailing progress

How far a mass mail has come, who was not sent it and why, and what was written, or for an announcement what its fixed message says. While it is under way, the page's data is read again every few seconds. The sending itself does not need the page.

- **Stop** sends no more; what was sent stays sent.
- **Continue** is offered when the sending has stood still for some minutes. Nobody gets a second copy. While the project is suspended or archived, the page says so instead.

### Properties

- `mailing`: the mailing, under way or ended.
- `paused`: whether the project is suspended or archived. Default: `false`.
-->

<script lang="ts">
  import { onMount, tick } from 'svelte';
  import { ConfirmDialog } from '#lib/admin/components/dialog/index.ts';
  import { ProgressBar } from '#lib/admin/components/jobs/index.ts';
  import { StatusBanner } from '#lib/admin/components/statusBanner/index.ts';
  import { contestantDisplayName } from '#lib/admin/contestants/contestantDisplayName.ts';
  import { formatDateTime } from '#lib/admin/utils/formatDateTime.ts';
  import { localeName, projectLocales } from '#lib/admin/utils/localeNames.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { getAdminContext } from '#lib/contexts/admin/index.ts';
  import { focusNavigationTarget } from '#lib/utils/focusNavigationTarget.ts';
  import { invalidate, refreshAll } from '$app/navigation';
  import { MAILING_STATUS_LABELS, RECIPIENT_PROBLEM_LABELS } from '../labels';
  import { MAILING_DEPENDENCY } from '../mailingDependency';
  import { mailingTally } from '../mailingTally';
  import type { MailingDetails } from '#lib/api/adminWriter.ts';
  import type { MailingProgressProps } from './MailingProgress.type';

  let { mailing, paused = false }: MailingProgressProps = $props();

  // `t`, `getRoute` and `commands` are stable references; `locale` is a reactive accessor and is read as `ctx.locale`.
  const ctx = getAdminContext();
  const { t, getRoute, commands } = ctx;

  const POLL_MS = 3000;

  let stopDialog = $state<ConfirmDialog | undefined>();
  let continuing = $state(false);
  let problem = $state.raw({ text: '' });

  const tally = $derived(mailingTally(mailing.counts));
  /** The texts as sent: in the project's languages first, then in those it no longer offers. */
  const templates = $derived(
    [...new Set([...projectLocales(), ...Object.keys(mailing.templates)])].flatMap((code) =>
      mailing.templates[code] ? [{ code, ...mailing.templates[code] }] : []
    )
  );

  onMount(() => {
    let reading = false;
    const timer = setInterval(async () => {
      if (mailing.status !== 'sending' || reading || document.hidden) return;
      reading = true;
      await invalidate(MAILING_DEPENDENCY).catch(() => undefined);
      reading = false;
    }, POLL_MS);
    return () => clearInterval(timer);
  });

  function nameOf(person: MailingDetails['problems'][number]): string {
    return contestantDisplayName(
      mailing.entity_type,
      { firstName: person.first_name, lastName: person.last_name, name: person.name },
      ctx.locale,
      t('adminApp.contestants.noName')
    );
  }

  function problemOf({ status, code }: MailingDetails['problems'][number]): string {
    const problem = t(RECIPIENT_PROBLEM_LABELS[status]);
    return code ? t('adminApp.mailings.progress.problems.withCode', { problem, code }) : problem;
  }

  async function control(action: 'stop' | 'continue'): Promise<string | void> {
    const result = await commands[`${action}Mailing`]({ id: mailing.id });
    // A mailing that is no longer under way has ended by itself, which the page then shows.
    if (result.type === 'success' || (result.type === 'failure' && result.status === 409)) return refreshAll();
    return t('adminApp.mailings.refusals.failure');
  }

  async function resume(): Promise<void> {
    if (continuing) return;
    continuing = true;
    problem = { text: (await control('continue')) ?? '' };
    continuing = false;
    await tick();
    // The Continue button, which had focus, is gone with its banner.
    if (mailing.status !== 'sending' || paused || !mailing.stalled) focusNavigationTarget();
  }
</script>

<div class="gap-lg flex flex-col">
  <div>
    <p class="text-lg font-bold" data-testid="admin-mailing-state">
      {t(MAILING_STATUS_LABELS[mailing.status])}
    </p>
    {#if mailing.started_at}
      <p class="small-info" data-testid="admin-mailing-started">
        {t('adminApp.mailings.progress.started', {
          time: formatDateTime(mailing.started_at, ctx.locale),
          author: mailing.author ?? '–'
        })}
      </p>
    {/if}
  </div>
  <div>
    <ProgressBar
      progress={tally.share}
      label={t('adminApp.mailings.progress.sent', { sent: tally.sent, total: tally.total })}
      data-testid="admin-mailing-progress" />
    {#if tally.unsent > 0}
      <p class="mt-sm" data-testid="admin-mailing-unsent">
        {t('adminApp.mailings.progress.unsent', { count: tally.unsent })}
      </p>
    {/if}
    {#if mailing.status === 'stopped' && tally.waiting > 0}
      <p class="mt-sm" data-testid="admin-mailing-never">
        {t('adminApp.mailings.progress.never', { count: tally.waiting })}
      </p>
    {/if}
  </div>
  {#if mailing.status === 'sending'}
    {#if !paused}
      <p>{t('adminApp.mailings.progress.background')}</p>
    {/if}
    {#if paused}
      <StatusBanner mode="static" tone="warning" data-testid="admin-mailing-paused">
        {t('adminApp.mailings.progress.paused')}
      </StatusBanner>
    {:else if mailing.stalled}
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
      {#if mailing.problems.length < tally.unsent}
        <p class="small-info">{t('adminApp.mailings.progress.problems.first', { count: mailing.problems.length })}</p>
      {/if}
      <ul class="ps-lg list-disc" data-testid="admin-mailing-problem-list">
        {#each mailing.problems as person, i (i)}
          <li>
            <a
              class="link"
              href={getRoute.current({
                route: 'AdminAppContestant',
                entityType: mailing.entity_type,
                entityId: person.entity_id
              })}>{nameOf(person)}</a>
            <span class="small-info block">{problemOf(person)}</span>
          </li>
        {/each}
      </ul>
    </section>
  {/if}
  {#if mailing.kind === 'announcement'}
    <p data-testid="admin-mailing-announcement">{t('adminApp.mailings.announcement.text')}</p>
  {:else}
    <section class="gap-md flex flex-col" aria-labelledby="admin-mailing-texts-title">
      <h2 id="admin-mailing-texts-title">{t('adminApp.mailings.progress.texts')}</h2>
      {#each templates as { code, subject, body } (code)}
        <article class="border-base-300 p-md rounded-lg border" data-testid="admin-mailing-text-{code}">
          <h3 class="mb-sm">{localeName(code, ctx.locale)}</h3>
          <p class="mb-md font-bold" lang={code}>{subject}</p>
          <p class="break-words whitespace-pre-wrap" lang={code}>{body}</p>
        </article>
      {/each}
    </section>
  {/if}
</div>

<!-- bind: keep — stopDialog is a $state single ref; Stop opens it imperatively -->
<ConfirmDialog
  bind:this={stopDialog}
  destructive
  title={t('adminApp.mailings.progress.stopTitle')}
  confirmLabel={t('adminApp.mailings.progress.stop')}
  onConfirm={() => control('stop')}
  onClose={() => {
    // The Stop button, which would get focus back, is gone.
    if (mailing.status !== 'sending') focusNavigationTarget();
  }}
  confirmTestId="admin-mailing-stop-confirm">
  <p>{t('adminApp.mailings.progress.stopConsequence')}</p>
</ConfirmDialog>
