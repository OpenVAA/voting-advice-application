<!--@component

# Mailing send

The preview of a saved draft, its test copy and its sending. Mounted, it counts whom the draft goes to.

- **Preview:** how many people get the mail, in which languages, who is left out and why, and the copy of a chosen recipient.
- **Test:** that copy, mailed to the administrator's own address.
- **Send:** a dialog states the exact count. When the group has changed since the count, nothing is sent: the change is told, and the new count is confirmed again.

### Properties

- `mailing`: the draft, with its texts saved.
-->

<script lang="ts">
  import { onMount } from 'svelte';
  import { ConfirmDialog } from '#lib/admin/components/dialog/index.ts';
  import { Picker } from '#lib/admin/components/picker/index.ts';
  import { StatusBanner } from '#lib/admin/components/statusBanner/index.ts';
  import { localeName } from '#lib/admin/utils/localeNames.ts';
  import { postAction } from '#lib/admin/utils/postAction.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { refreshAll } from '$app/navigation';
  import { MAIL_PROBLEM_LABELS, MAILING_REFUSAL_LABELS } from '../labels';
  import type { ContestantAdminRefusal, MailingPreview, MassMailProblem } from '@openvaa/app-shared';
  import type { StatusBannerTone } from '#lib/admin/components/statusBanner/index.ts';
  import type { ActionResult } from '$app/forms';
  import type { MailingSendProps } from './MailingSend.type';

  let { mailing }: MailingSendProps = $props();

  // `t` is a stable reference; `locale` is a reactive accessor and is read as `ctx.locale`.
  const ctx = getAppContext();
  const { t } = ctx;
  const uid = $props.id();
  const REASON_ID = `${uid}-reason`;

  let preview = $state.raw<MailingPreview | undefined>();
  let recipient = $state('0');
  let busy = $state<'preview' | 'test' | undefined>();
  let notice = $state.raw<{ tone: StatusBannerTone; text: string } | undefined>();
  let sendDialog = $state<ConfirmDialog | undefined>();

  const recipients = $derived(preview?.recipients ?? 0);
  /** Whether the texts were saved elsewhere since the page read them, so that the preview is not of what the page shows. */
  const outdated = $derived(!!preview && Date.parse(preview.updated_at) !== Date.parse(mailing.updated_at));
  const sentences = $derived(preview ? sentencesOf(preview) : []);
  /** Why the mail cannot be sent now. */
  const blocked = $derived.by((): string => {
    if (!preview || busy === 'preview') return t('adminApp.mailings.send.counting');
    if (outdated) return t('adminApp.mailings.send.outdated');
    if (preview.problems.length > 0) return t('adminApp.mailings.refusals.notReady');
    if (recipients === 0) return t('adminApp.mailings.refusals.empty');
    return recipients > preview.left ? t('adminApp.mailings.refusals.limit') : '';
  });

  onMount(() => void count());

  function sentencesOf({
    contestants,
    unreached,
    incomplete,
    without_account,
    locales
  }: MailingPreview): Array<string> {
    const languages = Object.entries(locales).map(([code, count]) => `${localeName(code, ctx.locale)} ${count}`);
    return [
      t(`adminApp.mailings.send.contestants.${mailing.entity_type}`, { count: contestants }),
      ...(languages.length > 0 ? [t('adminApp.mailings.send.languages', { languages: languages.join(', ') })] : []),
      ...(unreached > 0 ? [t('adminApp.mailings.send.unreached', { count: unreached })] : []),
      ...(incomplete > 0 ? [t('adminApp.mailings.send.incomplete', { count: incomplete })] : []),
      ...(without_account > 0 ? [t('adminApp.mailings.send.withoutAccount', { count: without_account })] : [])
    ];
  }

  function problemText(problem: MassMailProblem): string {
    return t(MAIL_PROBLEM_LABELS[problem.code], {
      language: localeName(problem.locale, ctx.locale),
      variable: 'variable' in problem ? problem.variable : ''
    });
  }

  function reasonOf(result: ActionResult | null): ContestantAdminRefusal | undefined {
    return result?.type === 'failure' ? result.data?.reason : undefined;
  }

  function refusalText(result: ActionResult | null): string {
    const reason = reasonOf(result);
    return t((reason && MAILING_REFUSAL_LABELS[reason]) || 'adminApp.mailings.refusals.failure');
  }

  /** Count the recipients again and read the chosen one's copy. */
  async function count(): Promise<void> {
    busy = 'preview';
    const result = await postAction('preview', { recipient });
    busy = undefined;
    if (result?.type === 'success' && result.data) preview = result.data.preview as MailingPreview;
    else notice = { tone: 'error', text: refusalText(result) };
  }

  async function test(): Promise<void> {
    if (busy) return;
    busy = 'test';
    const result = await postAction('test', { recipient });
    busy = undefined;
    notice =
      result?.type === 'success'
        ? { tone: 'success', text: t('adminApp.mailings.send.tested', { email: String(result.data?.email) }) }
        : { tone: 'error', text: refusalText(result) };
    if (preview && result?.type === 'success') preview = { ...preview, left: Math.max(preview.left - 1, 0) };
  }

  async function start(): Promise<string | void> {
    if (!preview) return;
    const before = preview.recipients;
    const result = await postAction('start', { digest: preview.digest, updatedAt: preview.updated_at });
    if (result?.type === 'success') return refreshAll();
    if (reasonOf(result) !== 'changed') return refusalText(result);
    recipient = '0';
    await count();
    notice = { tone: 'warning', text: t('adminApp.mailings.send.changed', { before, now: recipients }) };
  }
</script>

<StatusBanner
  mode={notice && notice.tone !== 'success' ? 'alert' : 'live'}
  tone={notice?.tone}
  message={notice?.text}
  dismissible
  dismissKey={notice}
  data-testid="admin-mailing-notice" />

{#if preview}
  <div>
    <p class="text-lg font-bold" data-testid="admin-mailing-count">
      {t('adminApp.mailings.send.recipients', { count: recipients })}
    </p>
    <ul class="ml-lg list-disc" data-testid="admin-mailing-summary">
      {#each sentences as sentence (sentence)}
        <li>{sentence}</li>
      {/each}
    </ul>
    <p class="small-info mt-sm" data-testid="admin-mailing-limit">
      {t('adminApp.mailings.send.limit', { left: preview.left, limit: preview.limit })}
    </p>
  </div>

  {#if outdated}
    <StatusBanner mode="static" tone="warning" data-testid="admin-mailing-outdated">
      {t('adminApp.mailings.send.outdated')}
      <Button
        type="button"
        class="w-auto"
        text={t('adminApp.components.editorForm.reload')}
        onclick={() => void refreshAll()} />
    </StatusBanner>
  {:else if preview.problems.length > 0}
    <StatusBanner mode="static" tone="warning" data-testid="admin-mailing-problems">
      <ul class="ml-lg list-disc">
        {#each preview.problems as problem (JSON.stringify(problem))}
          <li>{problemText(problem)}</li>
        {/each}
      </ul>
    </StatusBanner>
  {/if}

  {#if preview.people.length > 0}
    <Picker
      label={t('adminApp.mailings.send.recipient')}
      options={preview.people.map(({ name, email }, i) => ({
        value: `${i}`,
        label: name || email,
        ...(name && { description: email })
      }))}
      required
      bind:value={recipient}
      onChange={() => void count()}
      inputTestId="admin-mailing-recipient" />
    {#if preview.sample}
      <article
        class="border-base-300 p-md rounded-md border"
        lang={preview.sample.locale}
        aria-label={t('adminApp.mailings.send.copy')}
        data-testid="admin-mailing-sample">
        <p class="mb-md font-bold">{preview.sample.subject}</p>
        <p class="break-words whitespace-pre-wrap">{preview.sample.text.trim()}</p>
      </article>
    {:else}
      <p data-testid="admin-mailing-no-sample">{t('adminApp.mailings.send.noCopy')}</p>
    {/if}
  {/if}
{/if}

{#if blocked}
  <p id={REASON_ID} role="status" data-testid="admin-mailing-blocked">{blocked}</p>
{/if}
<div class="gap-md flex flex-wrap">
  <Button
    type="button"
    class="w-auto"
    text={t('adminApp.mailings.send.countAgain')}
    loading={busy === 'preview'}
    onclick={() => void count()}
    data-testid="admin-mailing-recount" />
  <Button
    type="button"
    class="w-auto"
    text={t('adminApp.mailings.send.test')}
    loading={busy === 'test'}
    disabled={busy === 'preview' || !preview?.sample || outdated}
    onclick={test}
    data-testid="admin-mailing-test" />
  <Button
    type="button"
    variant="main"
    icon="mail"
    class="w-auto"
    text={t('adminApp.mailings.send.send')}
    disabled={blocked !== ''}
    disabledReasonId={REASON_ID}
    onclick={() => sendDialog?.openModal()}
    data-testid="admin-mailing-send" />
</div>

<!-- bind: keep — sendDialog is a $state single ref; Send opens it imperatively -->
<ConfirmDialog
  bind:this={sendDialog}
  title={t('adminApp.mailings.send.confirmTitle', { count: recipients })}
  confirmLabel={t('adminApp.mailings.send.confirm', { count: recipients })}
  destructive
  onConfirm={start}
  confirmTestId="admin-mailing-send-confirm"
  data-testid="admin-mailing-send-dialog">
  <p>{t('adminApp.mailings.send.consequence')}</p>
</ConfirmDialog>
