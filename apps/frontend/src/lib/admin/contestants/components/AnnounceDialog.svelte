<!--@component

# Announce dialog

The dialog that starts a mail to the people invited by email to edit the selected contestants where to ask for a sign-in link.

- Before anything is sent it says how many addresses the message goes to, and how many of the contestants have no open invitation by email. With no address the send button is disabled.
- The sending goes on without the page and is followed on the mass-mail pages. A refusal is shown and the dialog stays open; another press asks again, also after the dialog was closed and opened again for the same contestants, and nobody gets the message twice.

### Properties

- `type`, `ids`: the contestants and their type.
- `onDone`: called with the sentence that says how many addresses the message is being sent to.

### Tracking events

- `adminMailing_started`: sent with the `kind` `announcement`, the `entityType` and the number of `recipients` when the sending starts.

### Bindable functions

- `open`: open the dialog.

### Usage

```tsx
<AnnounceDialog bind:this={dialog} type="candidate" ids={selected} {onDone} />
```
-->

<script lang="ts">
  import { AdminDialog } from '#lib/admin/components/dialog/index.ts';
  import { StatusBanner } from '#lib/admin/components/statusBanner/index.ts';
  import { MAILING_REFUSAL_LABELS } from '#lib/admin/mailings/labels.ts';
  import { postAction } from '#lib/admin/utils/postAction.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { selectionKey } from '../contestantTargets';
  import { actionProblem } from '../labels';
  import type { ContestantAdminRefusal, InvitationAudience } from '@openvaa/app-shared';
  import type { TranslationKey } from '#types/index.ts';
  import type { AnnounceDialogProps } from './AnnounceDialog.type';

  let { type, ids, onDone }: AnnounceDialogProps = $props();

  const { t, track } = getAppContext();

  const uid = $props.id();
  const audienceId = `${uid}-audience`;

  let dialog = $state<AdminDialog | undefined>();
  let fields: Record<string, string> = {};
  let audience = $state.raw<InvitationAudience | undefined>();
  let problem = $state<TranslationKey | null>(null);
  /** The announcement asked for and not known to have started: the {@link selectionKey} it is for and its request. */
  let unfinished: { key: string; requestId: string } | null = null;

  export async function open(): Promise<void> {
    if (unfinished?.key !== selectionKey(type, ids)) unfinished = null;
    const opened = {
      entityType: type,
      ids: JSON.stringify(ids),
      requestId: unfinished?.requestId ?? crypto.randomUUID()
    };
    fields = opened;
    audience = undefined;
    problem = null;
    dialog?.openModal();
    const result = await postAction('getAudience', opened);
    if (fields !== opened) return;
    if (result?.type === 'success') audience = result.data?.audience as InvitationAudience;
    else problem = actionProblem(result);
  }

  async function send(): Promise<string | void> {
    unfinished = {
      key: selectionKey(type, ids),
      requestId: fields.requestId
    };
    const result = await postAction('announce', fields);
    if (result?.type === 'success' && result.data) {
      unfinished = null;
      const recipients = result.data.recipients as number;
      track('adminMailing_started', { kind: 'announcement', entityType: type, recipients });
      return onDone(t('adminApp.invitations.announce.started', { count: recipients }));
    }
    const reason = result?.type === 'failure' ? (result.data?.reason as ContestantAdminRefusal | undefined) : undefined;
    return t((reason && MAILING_REFUSAL_LABELS[reason]) || actionProblem(result));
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
    {#if problem}
      <StatusBanner mode="alert" tone="error" message={t(problem)} />
    {/if}
    <p id={audienceId} role="status" data-testid="admin-announce-audience">
      {audience
        ? t('adminApp.invitations.announce.audience', { count: audience.addresses })
        : problem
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
