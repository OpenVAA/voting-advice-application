<!--@component

# Copy link dialog

A button that opens a dialog in which an admin copies a password reset or sign-in link to the Contestant App, for an account or an invitation.

- The dialog first warns that anyone with the link can sign in as the contestant, that it works once and only until a newer link is made. Only when the admin goes on is the link made.
- The link is then shown below the warning in a `CopyableValue`: a read-only field, to which focus moves, with a copy button and its status. It lives in this component's state alone and is dropped when the dialog closes, and the page's data is then read again, so the history shows the copy.
- A refusal, such as a link made too soon after another, is shown in an error banner until the link is shown.
- A result that arrives after the dialog was closed is not shown: a link made then is dropped and the page's data read again.

### Properties

- `contestant`: the contestant's type and id.
- `target`: the account (`{ userId, mail }`, with the kind of link) or the invitation (`{ invitationId }`) the link is for.
- `contestantName`: the contestant's name, which the warning names.
- `noLinkReasonId`: the id of the visible sentence that says why no link can be made; while it is set, the opening button is disabled and described by it.
- `data-testid`: the test id of the opening button; the dialog carries it with `-dialog`, its parts with `-show`, `-error` (a refusal), `-value` (the link), `-copy`, `-status` (the copy's outcome) and `-close`.

### Tracking events

- `adminContestants_linkMade`: sent with the `entityType`, the kind of link as `mail` and the `action` `copy` when the link is shown.

### Usage

```tsx
<CopyLinkDialog {contestant} target={{ userId, mail: 'sign-in' }} contestantName="Anna Aalto" data-testid="admin-contestant-copy-link" />
```
-->

<script lang="ts">
  import { tick } from 'svelte';
  import { AdminDialog } from '#lib/admin/components/dialog/index.ts';
  import { StatusBanner } from '#lib/admin/components/statusBanner/index.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { getAdminContext } from '#lib/contexts/admin/index.ts';
  import { refreshAll } from '$app/navigation';
  import CopyableValue from './CopyableValue.svelte';
  import { linkMailOf } from '../contestantLinks';
  import { LINK_KEYS } from '../labels';
  import { createLinkRequest } from '../linkRequest.svelte';
  import type { CopyLinkDialogProps } from './CopyLinkDialog.type';

  let { contestant, target, contestantName, noLinkReasonId, 'data-testid': testId }: CopyLinkDialogProps = $props();

  // `t`, `track` and `commands` are stable references.
  const { t, track, commands } = getAdminContext();

  const uid = $props.id();
  const linkId = `${uid}-link`;
  const warningId = `${uid}-warning`;

  const keys = $derived(LINK_KEYS[linkMailOf(target)]);

  let modalRef = $state<AdminDialog | undefined>();
  const request = createLinkRequest();

  function part(name: string): string | undefined {
    return testId ? `${testId}-${name}` : undefined;
  }

  async function showLink(): Promise<void> {
    if (request.pending) return;
    const { result, stale } = await request.follow(commands.copyLink({ contestant, target }));
    if (stale) {
      if (result.type === 'success') refreshAll();
      return;
    }
    if (request.link === null) return;
    track('adminContestants_linkMade', {
      entityType: contestant.type,
      mail: linkMailOf(target),
      action: 'copy'
    });
    await tick();
    document.getElementById(linkId)?.focus();
  }

  function handleClose(): void {
    const shown = request.link !== null;
    request.reset();
    if (shown) refreshAll();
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
  <p id={warningId}>{t(keys.warning, { contestant: contestantName })}</p>
  {#if request.problem}
    <StatusBanner mode="alert" tone="error" message={t(request.problem)} data-testid={part('error')} />
  {/if}
  {#if request.link !== null}
    <CopyableValue
      id={linkId}
      aria-describedby={warningId}
      label={t(keys.label)}
      value={request.link}
      copiedText={t('adminApp.contestants.notices.linkCopied')}
      data-testid={testId} />
  {/if}
  {#snippet actions()}
    <div class="flex w-full flex-col items-center">
      {#if request.link === null}
        <Button
          text={t('adminApp.contestants.dialogs.copyLink.show')}
          variant="main"
          loading={request.pending}
          onclick={showLink}
          type="button"
          data-testid={part('show')} />
      {/if}
      <Button
        text={t(request.link === null ? 'common.cancel' : 'common.close')}
        onclick={() => modalRef?.closeModal()}
        type="button"
        data-testid={part('close')} />
    </div>
  {/snippet}
</AdminDialog>
