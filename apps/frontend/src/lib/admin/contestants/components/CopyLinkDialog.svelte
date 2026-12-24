<!--@component

# Copy link dialog

A button that opens a dialog in which an admin copies a password reset or sign-in link to the Contestant App, for an account or an invitation.

- The dialog first warns that anyone with the link can sign in as the contestant, that it works once and only until a newer link is made. Only when the admin goes on is the link made, by the page's `copyLink` action.
- The link is then shown in a `CopyableValue`: a read-only field with a copy button and its status. It lives in this component's state alone and is dropped when the dialog closes, and the page's data is then read again, so the history shows the copy.
- A refusal, such as a link made too soon after another, is shown in an error banner until the link is shown.
- A result that arrives after the dialog was closed is not shown: a link made then is dropped and the page's data read again.

### Properties

- `target`: the account (`{ userId, mail }`, with the kind of link) or the invitation (`{ invitationId }`) the link is for.
- `contestantName`: the contestant's name, which the warning names.
- `noLinkReasonId`: the id of the visible sentence that says why no link can be made; while it is set, the opening button is disabled and described by it.
- `data-testid`: the test id of the opening button; the dialog carries it with `-dialog`, its parts with `-show`, `-error` (a refusal), `-value` (the link), `-copy`, `-status` (the copy's outcome) and `-close`.

### Usage

```tsx
<CopyLinkDialog target={{ userId, mail: 'sign-in' }} contestantName="Anna Aalto" data-testid="admin-contestant-copy-link" />
```
-->

<script lang="ts">
  import { AdminDialog } from '#lib/admin/components/dialog/index.ts';
  import { StatusBanner } from '#lib/admin/components/statusBanner/index.ts';
  import { postAction } from '#lib/admin/utils/postAction.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { refreshAll } from '$app/navigation';
  import CopyableValue from './CopyableValue.svelte';
  import { copiedLink, linkMailOf } from '../contestantLinks';
  import { LINK_KEYS } from '../labels';
  import type { TranslationKey } from '#types/index.ts';
  import type { CopyLinkDialogProps } from './CopyLinkDialog.type';

  let { target, contestantName, noLinkReasonId, 'data-testid': testId }: CopyLinkDialogProps = $props();

  const { t } = getAppContext();

  const keys = $derived(LINK_KEYS[linkMailOf(target)]);

  let modalRef = $state<AdminDialog | undefined>();
  let link = $state<string | null>(null);
  let pending = $state(false);
  let problem = $state<TranslationKey | null>(null);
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
    const result = await postAction('copyLink', target);
    if (requestedIn !== opening) {
      if (result?.type === 'success') refreshAll();
      return;
    }
    pending = false;
    const answer = copiedLink(result);
    if ('link' in answer) {
      link = answer.link;
      shown = true;
    } else {
      problem = answer.problem;
    }
  }

  function handleClose(): void {
    opening += 1;
    pending = false;
    link = null;
    problem = null;
    if (shown) {
      shown = false;
      refreshAll();
    }
  }
</script>

<Button
  text={t(keys.copy)}
  onclick={() => modalRef?.openModal()}
  type="button"
  disabled={!!noLinkReasonId}
  disabledReasonId={noLinkReasonId}
  class="w-auto"
  data-testid={testId} />

<!-- bind: keep — modalRef is a $state single ref; read in event handlers -->
<AdminDialog bind:this={modalRef} title={t(keys.copy)} onClose={handleClose} data-testid={part('dialog')}>
  {#if link === null}
    <p>{t(keys.warning, { contestant: contestantName })}</p>
    {#if problem}
      <StatusBanner mode="alert" tone="error" message={t(problem)} data-testid={part('error')} />
    {/if}
  {:else}
    <CopyableValue
      label={t(keys.label)}
      value={link}
      copiedText={t('adminApp.contestants.notices.linkCopied')}
      data-testid={testId} />
  {/if}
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
      {/if}
      <Button
        text={t(link === null ? 'common.cancel' : 'common.close')}
        onclick={() => modalRef?.closeModal()}
        type="button"
        data-testid={part('close')} />
    </div>
  {/snippet}
</AdminDialog>
