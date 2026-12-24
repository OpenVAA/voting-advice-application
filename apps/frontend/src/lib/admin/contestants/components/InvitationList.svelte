<!--@component

# Invitation list

The invitations of a contestant on the Admin App's contestant page, the form that invites a new address and the button that makes a registration code.

- Each invitation shows its kind, its address, its state, when it was made and when it expires.
- An open invitation can be reissued, an email invitation to a changed address, once the admin confirms in a prompt in place of the button; an open email invitation's sign-in link can be sent or copied.
- Only the ways of inviting that the project allows are offered; with none, a sentence says so.
- A registration code that was made is shown above the list, in a read-only field with a copy button, until the admin dismisses it: it cannot be read again. The field carries `issuedCodeInputId`, so the page can move focus to it once the code is made.
- A suspended invitation is open but not honoured while the project does not allow its way of registering or the Contestant App is closed: it can be reissued, and no link is offered for it.
- The new-invitation form's address input carries `inviteInputId`, so the page can move focus to it, as it does after removing an account's access.
- Every control is a form posted to one of the page's actions, enhanced with `submit`.

### Properties

- `invitations`: the invitations.
- `modes`: the ways of inviting that the project allows.
- `issuedCode`: Bindable. The registration code just made, or `null`. Dismissing it sets it to `null`.
- `contestantName`: the contestant's name, which the copy-link warning names.
- `inviteInputId`: the id of the new-invitation address input.
- `issuedCodeInputId`: the id of the read-only field that shows an issued registration code.
- `noLinkReasonId`: the id of the visible sentence that says why no sign-in link can be made; while it is set, the buttons that send or copy one are disabled and described by it.
- `submit`: the enhance callback of every form.
- Any valid attributes of a `<div>` element.

### Usage

```tsx
<InvitationList {invitations} modes={['email', 'code']} bind:issuedCode contestantName="Anna Aalto" inviteInputId="invite" issuedCodeInputId="issued-code" {submit} />
```
-->

<script lang="ts">
  import { FormField } from '#lib/admin/components/formField/index.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { ButtonWithConfirmation } from '#lib/components/buttonWithConfirmation/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import { enhance } from '$app/forms';
  import CopyableValue from './CopyableValue.svelte';
  import CopyLinkDialog from './CopyLinkDialog.svelte';
  import { preventImplicitSubmit, submitIfValid } from '../confirmedForm';
  import type { ContestantInvitationDetail } from '@openvaa/app-shared';
  import type { TranslationKey } from '#types/index.ts';
  import type { InvitationListProps } from './InvitationList.type';

  let {
    invitations,
    modes,
    issuedCode = $bindable(null),
    contestantName,
    inviteInputId,
    issuedCodeInputId,
    noLinkReasonId,
    submit,
    ...restProps
  }: InvitationListProps = $props();

  // `t` is a stable reference; `locale` is a reactive accessor and is read as `ctx.locale`.
  const ctx = getAppContext();
  const { t } = ctx;

  const uid = $props.id();
  const codeShownId = `${uid}-code-shown`;

  /** The reissue form of each invitation, by id. The forms hold no button: their confirmations submit them. */
  let replaceForms = $state<Record<string, HTMLFormElement>>({});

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

  function dateOf(value: string): string {
    return new Date(value).toLocaleString(ctx.locale);
  }
</script>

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
        class="w-auto self-start"
        data-testid="admin-contestant-issued-code-dismiss" />
    </div>
  {/if}

  {#if invitations.length === 0}
    <p data-testid="admin-contestant-no-invitations">{t('adminApp.contestants.summary.noInvitations')}</p>
  {:else}
    <ul class="gap-md flex flex-col">
      {#each invitations as invitation, index (invitation.id)}
        {@const addressId = `${uid}-replace-${index}`}
        <li
          class="gap-sm border-base-300 p-md flex flex-col rounded-lg border"
          data-testid="admin-contestant-invitation"
          data-invitation-id={invitation.id}
          data-state={invitation.state}>
          <p>
            <span class="font-bold">{t(KIND_KEYS[invitation.kind])}</span>
            {#if invitation.email}
              · <span class="break-all" data-testid="admin-contestant-invitation-email">{invitation.email}</span>
            {/if}
            · <span data-testid="admin-contestant-invitation-state">{t(STATE_KEYS[invitation.state])}</span>
          </p>
          <p class="text-sm">
            {t('adminApp.contestants.invitation.created', { date: dateOf(invitation.created_at) })} ·
            {#if invitation.expires_at}
              {t('adminApp.contestants.invitation.expires', { date: dateOf(invitation.expires_at) })}
            {:else}
              {t('adminApp.contestants.invitation.noExpiry')}
            {/if}
          </p>
          {#if invitation.state === 'open' || invitation.state === 'suspended'}
            <div class="gap-sm flex flex-wrap items-end">
              <form
                method="POST"
                action="?/replaceInvitation"
                use:enhance={submit}
                bind:this={replaceForms[invitation.id]}
                class={invitation.kind === 'email' ? 'flex grow flex-col' : 'hidden'}>
                <input type="hidden" name="invitationId" value={invitation.id} />
                {#if invitation.kind === 'email'}
                  <FormField
                    type="email"
                    id={addressId}
                    label={t('adminApp.contestants.dialogs.replaceInvitation.label')}
                    name="email"
                    autocomplete="off"
                    onkeydown={preventImplicitSubmit}
                    data-testid="admin-contestant-replace-invitation-input" />
                {/if}
              </form>
              <ButtonWithConfirmation
                text={t('adminApp.contestants.actions.replaceInvitation')}
                modalTitle={t('adminApp.contestants.dialogs.replaceInvitation.title')}
                confirmLabel={t('adminApp.contestants.actions.replaceInvitation')}
                onConfirm={() => submitIfValid(replaceForms[invitation.id])}
                data-testid="admin-contestant-replace-invitation">
                <p data-testid="admin-contestant-replace-invitation-body">
                  {t('adminApp.contestants.dialogs.replaceInvitation.body')}
                </p>
              </ButtonWithConfirmation>
            </div>
            {#if invitation.kind === 'email' && invitation.state === 'open'}
              <div class="gap-sm flex flex-wrap">
                <form method="POST" action="?/sendLink" use:enhance={submit}>
                  <input type="hidden" name="invitationId" value={invitation.id} />
                  <Button
                    type="submit"
                    text={t('adminApp.contestants.actions.sendLink')}
                    disabled={!!noLinkReasonId}
                    disabledReasonId={noLinkReasonId}
                    data-testid="admin-contestant-invitation-send-link" />
                </form>
                <CopyLinkDialog
                  target={{ invitationId: invitation.id }}
                  {contestantName}
                  {noLinkReasonId}
                  data-testid="admin-contestant-invitation-copy-link" />
              </div>
            {/if}
          {/if}
        </li>
      {/each}
    </ul>
  {/if}

  {#if modes.length === 0}
    <p data-testid="admin-contestant-no-invitation-modes">{t('adminApp.invitations.notAllowed')}</p>
  {/if}
  {#if modes.includes('email')}
    <form
      method="POST"
      action="?/createInvitation"
      use:enhance={submit}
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
        class="w-auto"
        data-testid="admin-contestant-create-invitation" />
    </form>
  {/if}
  {#if modes.includes('code')}
    <form method="POST" action="?/createCode" use:enhance={submit}>
      <Button
        type="submit"
        text={t('adminApp.invitations.makeCode')}
        class="w-auto"
        data-testid="admin-contestant-create-code" />
    </form>
  {/if}
</div>
