<!--@component

# Invitation list

The invitations of a contestant on the Admin App's contestant page, and the form that invites a new address.

- Each invitation shows its kind, its address, its state, when it was made and when it expires.
- An open invitation can be reissued, an email invitation to a changed address, once the admin confirms in a prompt in place of the button; an open email invitation's sign-in link can be sent or copied.
- A registration code made by reissuing a code invitation is shown above the list, in a read-only field with a copy button, until the admin dismisses it: it cannot be read again.
- A suspended invitation is open but not honoured while the project does not allow its way of registering or the Contestant App is closed: it can be reissued, and no link is offered for it.
- The new-invitation form's address input carries `inviteInputId`, so the page can move focus to it, as it does after removing an account's access.
- Every control is a form posted to one of the page's actions, enhanced with `submit`.

### Properties

- `invitations`: the invitations.
- `issuedCode`: Bindable. The registration code a reissue just made, or `null`. Dismissing it sets it to `null`.
- `contestantName`: the contestant's name, which the copy-link warning names.
- `inviteInputId`: the id of the new-invitation address input.
- `submit`: the enhance callback of every form.
- Any valid attributes of a `<div>` element.

### Usage

```tsx
<InvitationList {invitations} bind:issuedCode contestantName="Anna Aalto" inviteInputId="invite" {submit} />
```
-->

<script lang="ts">
  import { Button } from '#lib/components/button/index.ts';
  import { ButtonWithConfirmation } from '#lib/components/buttonWithConfirmation/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import { enhance } from '$app/forms';
  import CopyLinkDialog from './CopyLinkDialog.svelte';
  import { preventImplicitSubmit, submitIfValid } from '../confirmedForm';
  import type { ContestantInvitationDetail } from '@openvaa/app-shared';
  import type { TranslationKey } from '#types/index.ts';
  import type { InvitationListProps } from './InvitationList.type';

  let {
    invitations,
    issuedCode = $bindable(null),
    contestantName,
    inviteInputId,
    submit,
    ...restProps
  }: InvitationListProps = $props();

  // `t` is a stable reference; `locale` is a reactive accessor and is read as `ctx.locale`.
  const ctx = getAppContext();
  const { t } = ctx;

  const uid = $props.id();
  const codeId = `${uid}-code`;

  /** The reissue form of each invitation, by id. The forms hold no button: their confirmations submit them. */
  let replaceForms = $state<Record<string, HTMLFormElement>>({});

  /** The code the copy status speaks of, and whether copying it failed. */
  let copyResult = $state<{ code: string; failed: boolean } | null>(null);

  async function copyCode(code: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(code);
      copyResult = { code, failed: false };
    } catch {
      copyResult = { code, failed: true };
    }
  }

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
    {@const code = issuedCode}
    <div class="gap-sm border-base-300 p-md flex flex-col rounded-lg border" data-testid="admin-contestant-issued-code">
      <p>{t('adminApp.contestants.notices.codeShown')}</p>
      <label for={codeId} class="font-bold">{t('adminApp.contestants.dialogs.replaceInvitation.codeLabel')}</label>
      <input
        id={codeId}
        type="text"
        readonly
        value={code}
        class="input input-bordered w-full font-mono"
        onfocus={(event) => event.currentTarget.select()}
        data-testid="admin-contestant-issued-code-value" />
      <p aria-live="polite" data-testid="admin-contestant-issued-code-status">
        {#if copyResult?.code === code}
          {#if copyResult.failed}
            <span class="text-error">{t('adminApp.contestants.refusals.failure')}</span>
          {:else}
            {t('adminApp.contestants.notices.codeCopied')}
          {/if}
        {/if}
      </p>
      <div class="gap-sm flex flex-wrap">
        <Button
          text={t('adminApp.contestants.actions.copy')}
          onclick={() => copyCode(code)}
          type="button"
          data-testid="admin-contestant-issued-code-copy" />
        <Button
          text={t('adminApp.contestants.actions.dismiss')}
          onclick={() => {
            issuedCode = null;
            copyResult = null;
          }}
          type="button"
          data-testid="admin-contestant-issued-code-dismiss" />
      </div>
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
                  <label for={addressId}>{t('adminApp.contestants.dialogs.replaceInvitation.label')}</label>
                  <input
                    id={addressId}
                    type="email"
                    name="email"
                    autocomplete="off"
                    class="input input-bordered w-full"
                    onkeydown={preventImplicitSubmit}
                    data-testid="admin-contestant-replace-invitation-input" />
                {/if}
              </form>
              <ButtonWithConfirmation
                confirmationType="inline"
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
            <p class="text-sm">{t('adminApp.contestants.dialogs.replaceInvitation.body')}</p>
            {#if invitation.kind === 'email' && invitation.state === 'open'}
              <div class="gap-sm flex flex-wrap">
                <form method="POST" action="?/sendLink" use:enhance={submit}>
                  <input type="hidden" name="invitationId" value={invitation.id} />
                  <Button
                    type="submit"
                    text={t('adminApp.contestants.actions.sendLink')}
                    data-testid="admin-contestant-invitation-send-link" />
                </form>
                <CopyLinkDialog
                  target={{ invitationId: invitation.id }}
                  {contestantName}
                  data-testid="admin-contestant-invitation-copy-link" />
              </div>
            {/if}
          {/if}
        </li>
      {/each}
    </ul>
  {/if}

  <form
    method="POST"
    action="?/createInvitation"
    use:enhance={submit}
    class="gap-sm flex flex-wrap items-end"
    data-testid="admin-contestant-create-invitation-form">
    <div class="flex grow flex-col">
      <label for={inviteInputId} class="font-bold">{t('adminApp.contestants.dialogs.createInvitation.label')}</label>
      <input
        id={inviteInputId}
        type="email"
        name="email"
        required
        autocomplete="off"
        class="input input-bordered w-full"
        aria-describedby="{inviteInputId}-help"
        data-testid="admin-contestant-create-invitation-input" />
      <p id="{inviteInputId}-help" class="text-sm">{t('adminApp.contestants.dialogs.createInvitation.body')}</p>
    </div>
    <Button
      type="submit"
      text={t('adminApp.contestants.actions.createInvitation')}
      class="w-auto"
      data-testid="admin-contestant-create-invitation" />
  </form>
</div>
