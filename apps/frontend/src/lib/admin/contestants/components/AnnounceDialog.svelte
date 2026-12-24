<!--@component

# Announce dialog

The dialog that mails the people invited by email to edit the selected contestants where to ask for a sign-in link.

- Before anything is sent it says how many addresses the message goes to, and how many of the contestants have no open invitation by email. With no address the send button is disabled.
- The messages are sent some at a time. When that fails on the way, another press goes on with the rest, and nobody gets the message twice.

### Properties

- `type`, `targets`: the contestants and their type.
- `onDone`: called with the sentence that says how many messages were sent.

### Bindable functions

- `open`: open the dialog.

### Usage

```tsx
<AnnounceDialog bind:this={dialog} type="candidate" targets={selected} {onDone} />
```
-->

<script lang="ts">
  import { AdminDialog } from '#lib/admin/components/dialog/index.ts';
  import { StatusBanner } from '#lib/admin/components/statusBanner/index.ts';
  import { postAction } from '#lib/admin/utils/postAction.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import type { InvitationAudience } from '@openvaa/app-shared';
  import type { AnnounceDialogProps } from './AnnounceDialog.type';

  let { type, targets, onDone }: AnnounceDialogProps = $props();

  const { t } = getAppContext();

  const uid = $props.id();
  const audienceId = `${uid}-audience`;

  let dialog = $state<AdminDialog | undefined>();
  let fields: Record<string, string> = {};
  let audience = $state.raw<InvitationAudience | undefined>();
  let failed = $state(false);
  let mailed = $state(0);
  let unsent = $state(0);

  export async function open(): Promise<void> {
    const opened = {
      entityType: type,
      ids: JSON.stringify(targets.map(({ id }) => id)),
      requestId: crypto.randomUUID()
    };
    fields = opened;
    audience = undefined;
    failed = false;
    mailed = unsent = 0;
    dialog?.openModal();
    const result = await postAction('getAudience', opened);
    if (fields !== opened) return;
    if (result?.type === 'success') audience = result.data?.audience as InvitationAudience;
    else failed = true;
  }

  async function send(): Promise<string | void> {
    for (;;) {
      const result = await postAction('announce', fields);
      if (result?.type !== 'success' || !result.data)
        return mailed + unsent > 0
          ? t('adminApp.invitations.announce.stopped', { count: mailed })
          : t('adminApp.contestants.refusals.failure');
      mailed += result.data.mailed as number;
      unsent += result.data.failed as number;
      if (!result.data.more) break;
    }
    onDone(
      [
        t('adminApp.invitations.announce.sent', { count: mailed }),
        ...(unsent > 0 ? [t('adminApp.invitations.announce.unsent', { count: unsent })] : [])
      ].join(' ')
    );
  }
</script>

<!-- bind: keep — dialog is a $state single ref; read in open() -->
<AdminDialog
  bind:this={dialog}
  title={t('adminApp.invitations.announce.title')}
  confirmLabel={t('adminApp.invitations.announce.confirm')}
  confirmDisabled={!audience?.addresses}
  confirmDisabledReasonId={audienceId}
  onConfirm={send}
  confirmTestId="admin-announce-confirm"
  data-testid="admin-announce-dialog">
  <div class="gap-md flex flex-col">
    <p>{t('adminApp.invitations.announce.body')}</p>
    {#if failed}
      <StatusBanner mode="alert" tone="error" message={t('adminApp.contestants.refusals.failure')} />
    {/if}
    <p id={audienceId} role="status" data-testid="admin-announce-audience">
      {audience
        ? t('adminApp.invitations.announce.audience', { count: audience.addresses })
        : failed
          ? ''
          : t('adminApp.invitations.announce.counting')}
    </p>
    {#if audience && audience.addresses > 0 && audience.entities > audience.emails}
      <p data-testid="admin-announce-left">
        {t('adminApp.invitations.announce.left', { count: audience.entities - audience.emails })}
      </p>
    {/if}
  </div>
</AdminDialog>
