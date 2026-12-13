<!--@component

# Copy link dialog

A button that opens a dialog in which an admin copies a Contestant App sign-in link for an account or an invitation.

- The dialog first warns that anyone with the link can sign in as the contestant, that it works once and only until a newer link is made. Only when the admin goes on is the link made, by the page's `copyLink` action.
- The link is then shown in a read-only field with a copy button. It lives in this component's state alone and is dropped when the dialog closes, and the page's data is then read again, so the history shows the copy.
- A refusal, such as a link made too soon after another, is shown in the dialog.
- A result that arrives after the dialog was closed is not shown: a link made then is dropped and the page's data read again.

### Properties

- `target`: the account (`{ userId }`) or the invitation (`{ invitationId }`) the link is for.
- `contestantName`: the contestant's name, which the warning names.
- `data-testid`: the test id of the opening button; the dialog carries it with `-dialog`, its parts with `-show`, `-link`, `-copy`, `-status`, `-error` and `-close`.

### Usage

```tsx
<CopyLinkDialog target={{ userId }} contestantName="Anna Aalto" data-testid="admin-contestant-copy-link" />
```
-->

<script lang="ts">
  import { AdminDialog } from '#lib/admin/components/dialog/index.ts';
  import { FormField } from '#lib/admin/components/formField/index.ts';
  import { StatusBanner } from '#lib/admin/components/statusBanner/index.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { deserialize } from '$app/forms';
  import { invalidateAll } from '$app/navigation';
  import { refusalKey } from '../labels';
  import type { TranslationKey } from '#types/index.ts';
  import type { CopyLinkDialogProps } from './ContestantPage.type';

  let { target, contestantName, 'data-testid': testId }: CopyLinkDialogProps = $props();

  const { t } = getAppContext();

  const uid = $props.id();
  const linkId = `${uid}-link`;

  let modalRef = $state<AdminDialog | undefined>();
  let link = $state<string | null>(null);
  let pending = $state(false);
  let problem = $state<TranslationKey | null>(null);
  let copied = $state(false);
  let shown = false;
  /** Counts the dialog's closes, so a request answered after a close is recognised as stale. */
  let opening = 0;

  function part(name: string): string | undefined {
    return testId ? `${testId}-${name}` : undefined;
  }

  async function showLink(): Promise<void> {
    if (pending) return;
    pending = true;
    problem = null;
    const requestedIn = opening;
    try {
      const body = new FormData();
      if ('userId' in target) body.set('userId', target.userId);
      else body.set('invitationId', target.invitationId);
      const response = await fetch('?/copyLink', {
        method: 'POST',
        body,
        headers: { 'x-sveltekit-action': 'true' }
      });
      const result = deserialize(await response.text());
      if (requestedIn !== opening) {
        if (result.type === 'success') invalidateAll();
        return;
      }
      if (result.type === 'success' && result.data?.type === 'link' && typeof result.data.link === 'string') {
        link = result.data.link;
        shown = true;
      } else if (result.type === 'failure' && result.data?.type === 'refused') {
        problem = refusalKey(result.data.reason);
      } else if (result.type === 'failure' && (result.status === 401 || result.status === 403)) {
        problem = 'adminApp.contestants.refusals.forbidden';
      } else {
        problem = 'adminApp.contestants.refusals.failure';
      }
    } catch {
      if (requestedIn === opening) problem = 'adminApp.contestants.refusals.failure';
    } finally {
      if (requestedIn === opening) pending = false;
    }
  }

  async function copy(): Promise<void> {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link);
      copied = true;
    } catch {
      problem = 'adminApp.contestants.refusals.failure';
    }
  }

  function handleClose(): void {
    opening += 1;
    pending = false;
    link = null;
    problem = null;
    copied = false;
    if (shown) {
      shown = false;
      invalidateAll();
    }
  }
</script>

<Button
  text={t('adminApp.contestants.actions.copyLink')}
  onclick={() => modalRef?.openModal()}
  type="button"
  data-testid={testId} />

<!-- bind: keep — modalRef is a $state single ref; read in event handlers -->
<AdminDialog
  bind:this={modalRef}
  title={t('adminApp.contestants.dialogs.copyLink.title')}
  onClose={handleClose}
  data-testid={part('dialog')}>
  {#if link === null}
    <p>{t('adminApp.contestants.dialogs.copyLink.body', { contestant: contestantName })}</p>
  {:else}
    <FormField
      kind="text"
      id={linkId}
      label={t('adminApp.contestants.dialogs.copyLink.label')}
      value={link}
      readonly
      selectOnFocus
      data-testid={part('link')} />
  {/if}
  {#if problem}
    <StatusBanner mode="alert" tone="error" message={t(problem)} data-testid={part('error')} />
  {/if}
  <StatusBanner
    mode="live"
    tone="success"
    message={copied && !problem ? t('adminApp.contestants.notices.linkCopied') : ''}
    data-testid={part('status')} />
  {#snippet actions()}
    <div class="flex w-full flex-col items-center">
      {#if link === null}
        <Button
          text={t('adminApp.contestants.dialogs.copyLink.show')}
          variant="main"
          loading={pending}
          onclick={showLink}
          type="button"
          data-testid={part('show')} />
      {:else}
        <Button
          text={t('adminApp.contestants.actions.copy')}
          variant="main"
          onclick={copy}
          type="button"
          data-testid={part('copy')} />
      {/if}
      <Button
        text={t(link === null ? 'adminApp.contestants.actions.cancel' : 'common.close')}
        onclick={() => modalRef?.closeModal()}
        type="button"
        data-testid={part('close')} />
    </div>
  {/snippet}
</AdminDialog>
