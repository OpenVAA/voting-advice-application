<!--@component

# Invitation list

The invitations of a contestant on the Admin App's contestant page as an `AdminTable`, the form that invites a new address and the button that makes a registration code.

- Each invitation shows its kind, its address, its state, when it was made and when it expires.
- The menu of an open invitation reissues it, in a dialog that says what happens to the old one and, for an email invitation, takes a changed address; that of an open email invitation also sends or copies its sign-in link.
- Only the ways of inviting that the project allows are offered; with none, a sentence says so.
- A registration code that was made is shown above the table, in a read-only field with a copy button, until the admin dismisses it: it cannot be read again. The field carries `issuedCodeInputId`, so the page can move focus to it once the code is made.
- A suspended invitation is open but not honoured while the project does not allow its way of registering or the Contestant App is closed: it can be reissued, and no link is offered for it.
- The new-invitation form's address input carries `inviteInputId`, so the page can move focus to it, as it does after removing an account's access.
- Every write is a form that calls a Command, whose outcome the page tells. The link that is copied is shown in a `CopyLinkDialog`.

### Properties

- `contestant`: the contestant's type and id.
- `invitations`: the invitations.
- `modes`: the ways of inviting that the project allows.
- `issuedCode`: Bindable. The registration code just made, or `null`. Dismissing it sets it to `null`.
- `contestantName`: the contestant's name, which the copy-link warning names.
- `inviteInputId`: the id of the new-invitation address input.
- `issuedCodeInputId`: the id of the read-only field that shows an issued registration code.
- `noLinkReason`: the sentence that says why no sign-in link can be made; while it is set, the actions that send or copy one are disabled and give it as their reason.
- `send`: gives each form its Command and the page the outcome.
- Any valid attributes of a `<div>` element.

### Usage

```tsx
<InvitationList {contestant} {invitations} modes={['email', 'code']} bind:issuedCode contestantName="Anna Aalto" inviteInputId="invite" issuedCodeInputId="issued-code" {send} />
```
-->

<script lang="ts">
  import { tick } from 'svelte';
  import { AdminDialog } from '#lib/admin/components/dialog/index.ts';
  import { EmptyState } from '#lib/admin/components/emptyState/index.ts';
  import { FormField } from '#lib/admin/components/formField/index.ts';
  import { AdminTable } from '#lib/admin/components/table/index.ts';
  import { formatDateTime } from '#lib/admin/utils/formatDateTime.ts';
  import { commandForm } from '#lib/commands/index.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { getAdminContext } from '#lib/contexts/admin/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import CopyableValue from './CopyableValue.svelte';
  import CopyLinkDialog from './CopyLinkDialog.svelte';
  import { preventImplicitSubmit } from '../confirmedForm';
  import { sendLinkForm } from '../contestantLinks';
  import { LINK_KEYS, refusalKey } from '../labels';
  import type { ContestantInvitationDetail } from '@openvaa/app-shared';
  import type { ActionItem } from '#lib/admin/components/actionMenu/index.ts';
  import type { AdminColumn } from '#lib/admin/components/table/index.ts';
  import type { TranslationKey } from '#types/index.ts';
  import type { InvitationListProps } from './InvitationList.type';

  let {
    contestant,
    invitations,
    modes,
    issuedCode = $bindable(null),
    contestantName,
    inviteInputId,
    issuedCodeInputId,
    noLinkReason,
    send,
    ...restProps
  }: InvitationListProps = $props();

  // `t`, `track` and `commands` are stable references; `locale` is a reactive accessor and is read as `ctx.locale`.
  const ctx = getAdminContext();
  const { t, track, commands } = ctx;

  const uid = $props.id();
  const codeShownId = `${uid}-code-shown`;

  /** The invitation whose action was chosen last, a new object for each choice. */
  let chosen = $state.raw<ContestantInvitationDetail | undefined>();
  let replaceDialog = $state<AdminDialog | undefined>();
  let replaceForm = $state<HTMLFormElement | undefined>();
  let sendForm = $state<HTMLFormElement | undefined>();
  let copyDialog = $state<CopyLinkDialog | undefined>();

  const STATE_KEYS: Record<ContestantInvitationDetail['state'], TranslationKey> = {
    open: 'adminApp.contestants.invitation.states.open',
    suspended: 'adminApp.contestants.invitation.states.suspended',
    claimed: 'adminApp.contestants.invitation.states.claimed',
    expired: 'adminApp.contestants.invitation.states.expired'
  };

  const KIND_KEYS: Record<ContestantInvitationDetail['kind'], TranslationKey> = {
    email: 'adminApp.contestants.invitation.kinds.email',
    code: 'adminApp.contestants.invitation.kinds.code'
  };

  const columns: Array<AdminColumn<ContestantInvitationDetail>> = $derived([
    { id: 'kind', header: t('adminApp.contestants.invitation.columns.kind'), cell: kindCell, rowHeader: true },
    {
      id: 'email',
      header: t('adminApp.contestants.columns.email'),
      cell: emailCell,
      cellClass: 'break-all',
      cellTestId: 'admin-contestant-invitation-email'
    },
    {
      id: 'state',
      header: t('adminApp.contestants.invitation.columns.state'),
      cell: stateCell,
      cellTestId: 'admin-contestant-invitation-state'
    },
    {
      id: 'created',
      header: t('adminApp.contestants.invitation.columns.created'),
      cell: createdCell,
      hideBelow: 'md'
    },
    {
      id: 'expires',
      header: t('adminApp.contestants.invitation.columns.expires'),
      cell: expiresCell,
      hideBelow: 'sm'
    }
  ]);

  /** The address of an invitation, or the kind and the time of one that has none. */
  function nameOf({ email, kind, created_at }: ContestantInvitationDetail): string {
    return email ?? `${t(KIND_KEYS[kind])}, ${formatDateTime(created_at, ctx.locale)}`;
  }

  /** Point the forms and the dialogs at an invitation, and then start its action. */
  async function choose(invitation: ContestantInvitationDetail, start: () => void): Promise<void> {
    chosen = { ...invitation };
    await tick();
    start();
  }

  function actionsOf(invitation: ContestantInvitationDetail): Array<ActionItem> {
    const { kind, state } = invitation;
    if (state !== 'open' && state !== 'suspended') return [];
    const replace: ActionItem = {
      label: t('adminApp.contestants.actions.replaceInvitation'),
      icon: 'replay',
      onSelect: () => choose(invitation, () => replaceDialog?.openModal()),
      testId: 'admin-contestant-replace-invitation'
    };
    if (kind !== 'email' || state !== 'open') return [replace];
    const unavailable = { disabled: !!noLinkReason, disabledReason: noLinkReason };
    return [
      {
        label: t(LINK_KEYS['sign-in'].send),
        icon: 'mail',
        onSelect: () => choose(invitation, () => sendForm?.requestSubmit()),
        testId: 'admin-contestant-invitation-send-link',
        ...unavailable
      },
      {
        label: t(LINK_KEYS['sign-in'].copy),
        icon: 'copy',
        onSelect: () => choose(invitation, () => copyDialog?.openModal()),
        testId: 'admin-contestant-invitation-copy-link',
        ...unavailable
      },
      replace
    ];
  }

  /** Send the reissue, whose outcome the page tells, unless the address is not valid. */
  function replace(): false | void {
    if (!replaceForm?.reportValidity()) return false;
    replaceForm.requestSubmit();
  }
</script>

{#snippet kindCell({ kind }: ContestantInvitationDetail)}{t(KIND_KEYS[kind])}{/snippet}

{#snippet emailCell({ email }: ContestantInvitationDetail)}{email}{/snippet}

{#snippet stateCell({ state }: ContestantInvitationDetail)}{t(STATE_KEYS[state])}{/snippet}

{#snippet createdCell({ created_at }: ContestantInvitationDetail)}{formatDateTime(created_at, ctx.locale)}{/snippet}

{#snippet expiresCell({ expires_at }: ContestantInvitationDetail)}
  {expires_at ? formatDateTime(expires_at, ctx.locale) : t('adminApp.contestants.invitation.noExpiry')}
{/snippet}

<div {...concatClass(restProps, 'gap-md flex flex-col')}>
  {#if issuedCode}
    <div class="gap-sm border-base-300 p-md flex flex-col rounded-lg border" data-testid="admin-contestant-issued-code">
      <p id={codeShownId}>{t('adminApp.contestants.notices.codeShown')}</p>
      <CopyableValue
        label={t('adminApp.contestants.dialogs.replaceInvitation.codeLabel')}
        value={issuedCode}
        copiedText={t('adminApp.contestants.notices.codeCopied')}
        id={issuedCodeInputId}
        aria-describedby={codeShownId}
        data-testid="admin-contestant-issued-code" />
      <Button
        text={t('common.dismiss')}
        onclick={() => (issuedCode = null)}
        type="button"
        class="self-start"
        data-testid="admin-contestant-issued-code-dismiss" />
    </div>
  {/if}

  <AdminTable
    rows={invitations}
    rowId={({ id }) => id}
    rowName={nameOf}
    {columns}
    actions={actionsOf}
    caption={t('adminApp.contestants.summary.invitations')}
    regionLabel={t('adminApp.contestants.summary.invitations')}
    columnsKey="admin-contestant-invitations"
    tableTestId="admin-contestant-invitations-table"
    rowTestId="admin-contestant-invitation">
    {#snippet empty()}
      <EmptyState
        message={t('adminApp.contestants.summary.noInvitations')}
        data-testid="admin-contestant-no-invitations" />
    {/snippet}
  </AdminTable>

  {#if modes.length === 0}
    <p data-testid="admin-contestant-no-invitation-modes">{t('adminApp.invitations.notAllowed')}</p>
  {/if}
  {#if modes.includes('email')}
    <form
      method="POST"
      use:commandForm={send('invite', (fields) =>
        commands.createInvitation({ contestant, email: String(fields.get('email')) })
      )}
      class="gap-sm flex flex-wrap items-end"
      data-testid="admin-contestant-create-invitation-form">
      <FormField
        type="email"
        id={inviteInputId}
        label={t('adminApp.contestants.dialogs.createInvitation.label')}
        hint={t('adminApp.contestants.dialogs.createInvitation.body')}
        name="email"
        required
        autocomplete="off"
        containerProps={{ class: 'grow' }}
        data-testid="admin-contestant-create-invitation-input" />
      <Button
        type="submit"
        text={t('adminApp.contestants.actions.createInvitation')}
        data-testid="admin-contestant-create-invitation" />
    </form>
  {/if}
  {#if modes.includes('code')}
    <form
      method="POST"
      use:commandForm={send(
        'createCode',
        () => commands.createCodes({ entityType: contestant.type, ids: [contestant.id], existing: 'add' }),
        ({ codes: [{ code }] }) => {
          if (!code) return { key: refusalKey('not-found'), error: true, reload: false };
          issuedCode = code;
          track('adminContestants_codesCreated', { entityType: contestant.type, created: 1 });
          return { key: 'adminApp.invitations.codeCreated' };
        }
      )}>
      <Button type="submit" text={t('adminApp.invitations.makeCode')} data-testid="admin-contestant-create-code" />
    </form>
  {/if}

  <!-- bind: keep — replaceDialog is a $state single ref; read in the row action's handler -->
  <AdminDialog
    bind:this={replaceDialog}
    title={t('adminApp.contestants.dialogs.replaceInvitation.title')}
    confirmLabel={t('adminApp.contestants.actions.replaceInvitation')}
    onConfirm={replace}
    confirmTestId="admin-contestant-replace-invitation-confirm"
    cancelTestId="admin-contestant-replace-invitation-cancel"
    data-testid="admin-contestant-replace-invitation-prompt">
    <p data-testid="admin-contestant-replace-invitation-body">
      {t('adminApp.contestants.dialogs.replaceInvitation.body')}
    </p>
    {#key chosen}
      {#if chosen}
        {@const { id, kind } = chosen}
        <form
          method="POST"
          use:commandForm={send(
            'replaceInvitation',
            (fields) =>
              commands.replaceInvitation({
                contestant,
                invitationId: id,
                email: String(fields.get('email') ?? '') || undefined
              }),
            ({ code }) => {
              if (code) issuedCode = code;
              return { key: 'adminApp.contestants.notices.invitationReplaced' };
            }
          )}
          bind:this={replaceForm}>
          {#if kind === 'email'}
            <FormField
              type="email"
              id="{uid}-replace"
              label={t('adminApp.contestants.dialogs.replaceInvitation.label')}
              name="email"
              autocomplete="off"
              onkeydown={preventImplicitSubmit}
              data-testid="admin-contestant-replace-invitation-input" />
          {/if}
        </form>
      {/if}
    {/key}
  </AdminDialog>
  {#if chosen}
    {@const target = { invitationId: chosen.id }}
    <form
      method="POST"
      use:commandForm={sendLinkForm(ctx, { send, contestant, target })}
      bind:this={sendForm}
      class="hidden">
    </form>
    <!-- bind: keep — copyDialog is a $state single ref; read in the row action's handler -->
    <CopyLinkDialog
      bind:this={copyDialog}
      {contestant}
      {target}
      {contestantName}
      data-testid="admin-contestant-invitation-copy-link" />
  {/if}
</div>
