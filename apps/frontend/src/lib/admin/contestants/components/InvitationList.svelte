<!--@component

# Invitation list

The invitations of a contestant on the Admin App's contestant page, and the form that invites a new address.

- Each invitation shows its kind, its address, its state, when it was made and when it expires.
- An open invitation can be reissued, an email invitation to a changed address; an open email invitation's sign-in link can be sent or copied.
- A suspended invitation is open but not honoured while the project does not allow its way of registering or the Contestant App is closed: it can be reissued, and no link is offered for it.
- The new-invitation form's address input carries `inviteInputId`, so the page can move focus to it, as it does after removing an account's access.
- Every control is a form posted to one of the page's actions, enhanced with `submit`.

### Properties

- `invitations`: the invitations.
- `contestantName`: the contestant's name, which the copy-link warning names.
- `inviteInputId`: the id of the new-invitation address input.
- `submit`: the enhance callback of every form.
- Any valid attributes of a `<section>` element.

### Usage

```tsx
<InvitationList {invitations} contestantName="Anna Aalto" inviteInputId="invite" {submit} />
```
-->

<script lang="ts">
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import { enhance } from '$app/forms';
  import CopyLinkDialog from './CopyLinkDialog.svelte';
  import type { ContestantInvitationDetail } from '@openvaa/app-shared';
  import type { TranslationKey } from '#types/index.ts';
  import type { InvitationListProps } from './ContestantPage.type';

  let { invitations, contestantName, inviteInputId, submit, ...restProps }: InvitationListProps = $props();

  // `t` is a stable reference; `locale` is a reactive accessor and is read as `ctx.locale`.
  const ctx = getAppContext();
  const { t } = ctx;

  const uid = $props.id();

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
            {t('adminApp.contestants.invitation.created')}: {dateOf(invitation.created_at)} ·
            {#if invitation.expires_at}
              {t('adminApp.contestants.invitation.expires')}: {dateOf(invitation.expires_at)}
            {:else}
              {t('adminApp.contestants.invitation.noExpiry')}
            {/if}
          </p>
          {#if invitation.state === 'open' || invitation.state === 'suspended'}
            <form
              method="POST"
              action="?/replaceInvitation"
              use:enhance={submit}
              class="gap-sm flex flex-wrap items-end">
              <input type="hidden" name="invitationId" value={invitation.id} />
              {#if invitation.kind === 'email'}
                <div class="flex grow flex-col">
                  <label for={addressId}>{t('adminApp.contestants.dialogs.replaceInvitation.label')}</label>
                  <input
                    id={addressId}
                    type="email"
                    name="email"
                    autocomplete="off"
                    class="input input-bordered w-full"
                    data-testid="admin-contestant-replace-invitation-input" />
                </div>
              {/if}
              <button type="submit" class="btn btn-outline" data-testid="admin-contestant-replace-invitation"
                >{t('adminApp.contestants.actions.replaceInvitation')}</button>
            </form>
            <p class="text-sm">{t('adminApp.contestants.dialogs.replaceInvitation.body')}</p>
            {#if invitation.kind === 'email' && invitation.state === 'open'}
              <div class="gap-sm flex flex-wrap">
                <form method="POST" action="?/sendLink" use:enhance={submit}>
                  <input type="hidden" name="invitationId" value={invitation.id} />
                  <button type="submit" class="btn btn-outline" data-testid="admin-contestant-invitation-send-link"
                    >{t('adminApp.contestants.actions.sendLink')}</button>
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
    <button type="submit" class="btn btn-outline" data-testid="admin-contestant-create-invitation"
      >{t('adminApp.contestants.actions.createInvitation')}</button>
  </form>
</div>
