<!--@component

# Contestant app settings page

The signed-in user's own settings page, drawn by the `UserSettings` component the Admin App shares: the account's address, which cannot be edited here, the form that changes the password, which asks for the current one unless the session began from a mailed link, and the deletion of the account. This page adds what only a contestant's account has, the address that awaits its link. It belongs to the user and not to an entity, so it sits at the app's root and is reached from every state: by a user with no entity, with one and with several alike. The protected layout's gates decide it as they decide every protected page. Return leads to the app's root.

### The address

- For an account whose address is proved, the address is shown in a locked field with the sentence that says what it is used for, and the change-password form is given it as its user name.
- For an account an identity provider made, whose typed address awaits the link mailed to it, the locked field holds that pending address with the sentence that it has not been confirmed yet and that until the link is opened the user signs in with Bank ID. Under it "Send again" mails the link once more, and "Use another email address" shows the address and its confirmation in place, with a button that saves them. A saved address replaces the pending one and is mailed a link of its own; the loads then rerun and the field shows it. An address another account holds, and one an open invitation is addressed to, which is told to sign in by email with that invitation instead, is told at the address field; any other failure is told under the fields, and what was typed is kept. The change-password form is given no user name, so a password manager is not handed the pending address.
- For an account with no address, the locked field is empty.
- Under the address a sentence says that mail to the user is sent in the language they last used the app in, which the protected load stores as the account's preferred locale.

### The password of an account with a second factor

The auth service refuses a new password until the session has given the account's second factor. While the page's load says so in `secondFactorNeeded`, a form for the authenticator app's code stands in place of the password fields; a right code reruns the loads, which show the fields, and focus moves to the first of them.

### Accessibility

- "Send again" keeps focus when pressed. While unavailable it is `aria-disabled`, still a tab stop, and its label ends with the seconds left, which also describe it. A polite status region says when a new email has been asked for and when another can be asked for.
- "Use another email address" moves focus to the address field it shows.
- A failed save is announced as an alert.
- A current password that is missing or wrong is said on its own field, which takes focus.
- The message that the password could not be changed is an alert, and the line that it was changed a status message; both regions are always rendered.

### Deleting the account

- "Delete my account" shows a second button that confirms it, which takes focus, and Cancel. Cancel returns focus to Delete my account. A confirmed deletion removes the account and signs the user out; a refusal, which an account that also administers the service meets, and a deletion that failed are each announced as an alert in their own words, and the buttons stay.
-->

<script lang="ts">
  import { log } from '@openvaa/app-shared';
  import { onMount, tick } from 'svelte';
  import { MainContent } from '#layouts/main/index.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { EmailEntry } from '#lib/components/emailEntry/index.ts';
  import { LiveErrorMessage } from '#lib/components/errorMessage/index.ts';
  import { PendingAddressPanel } from '#lib/contestant/components/pendingAddressPanel/index.ts';
  import { getContestantContext } from '#lib/contexts/contestant/index.ts';
  import { getLayoutContext } from '#lib/contexts/layout/index.ts';
  import { UserSettings } from '#lib/dynamic-components/userSettings/index.ts';
  import { refreshAll } from '$app/navigation';
  import type { PageData } from './$types';

  let { data }: { data: PageData } = $props();

  ////////////////////////////////////////////////////////////////////
  // Get contexts
  ////////////////////////////////////////////////////////////////////

  const contestantCtx = getContestantContext();
  const { deleteAccount, getRoute, logout, registerIdentityProviderAccount, setPassword, t, track } = contestantCtx;
  const { pageStyles } = getLayoutContext();

  ////////////////////////////////////////////////////////////////////
  // The address awaiting its link
  ////////////////////////////////////////////////////////////////////

  // user is a reactive accessor: read via contestantCtx.user in each tracking scope, never destructured.
  /** The address awaiting its link, or `undefined` when none is. */
  const pendingEmail = $derived(
    contestantCtx.user?.address.state === 'pending' ? contestantCtx.user.address.email : undefined
  );
  const addressPending = $derived(pendingEmail !== undefined);

  const uid = $props.id();
  const emailFormId = `${uid}-email-form`;
  const emailEntryId = `${uid}-email-entry`;
  /** Whether the user chose to give another address in place of the pending one. */
  let changingEmail = $state(false);
  let emailEntry: EmailEntry | undefined = $state();
  let newEmail = $state('');
  let emailStatus = $state<'idle' | 'saving' | 'failed'>('idle');
  let mounted = $state(false);

  async function handleChangeEmail(): Promise<void> {
    changingEmail = true;
    await tick();
    document.getElementById(`${emailEntryId}-email`)?.focus();
  }

  async function handleSaveEmail(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    if (emailStatus === 'saving') return;
    emailStatus = 'idle';
    if (!emailEntry?.validate()) return;
    emailStatus = 'saving';
    const result = await registerIdentityProviderAccount({ intent: 'save', email: newEmail });
    if (result === 'saved') {
      try {
        await refreshAll();
      } catch (error) {
        log.error('Failed to rerun the loads after the address was saved', { err: error });
      }
      changingEmail = false;
      newEmail = '';
      emailStatus = 'idle';
    } else if (result === 'in-use' || result === 'invited') {
      emailStatus = 'idle';
      await tick();
      emailEntry?.showEmailError(
        t(
          result === 'in-use'
            ? 'contestantApp.identityProvider.emailInUse'
            : 'contestantApp.identityProvider.emailInvited'
        ),
        result
      );
    } else {
      emailStatus = 'failed';
    }
  }

  ////////////////////////////////////////////////////////////////////
  // The texts and the deletion
  ////////////////////////////////////////////////////////////////////

  const texts = $derived({
    emailInfo: addressPending
      ? t('contestantApp.settings.emailPendingInfo')
      : t('contestantApp.settings.emailDescription'),
    mailLanguage: t('contestantApp.settings.mailLanguage'),
    password: {
      update: t('contestantApp.settings.password.update'),
      current: t('contestantApp.settings.password.current'),
      currentInfo: t('contestantApp.settings.password.currentInfo'),
      currentRequired: t('contestantApp.settings.password.currentRequired'),
      currentWrong: t('contestantApp.settings.password.currentWrong'),
      updated: t('contestantApp.settings.password.updated')
    },
    deleteAccount: {
      title: t('contestantApp.settings.deleteAccount.title'),
      info: t('contestantApp.settings.deleteAccount.info'),
      start: t('contestantApp.settings.deleteAccount.start'),
      confirm: t('contestantApp.settings.deleteAccount.confirm'),
      refused: t('contestantApp.settings.deleteAccount.refused'),
      error: t('contestantApp.settings.deleteAccount.error')
    }
  });

  async function handleDeleted(): Promise<void> {
    track('contestantAccount_deleted');
    // The account is gone, so the sign-out's request may fail: the page leaves for the entry either way.
    await logout().catch(() => undefined);
  }

  onMount(() => {
    mounted = true;
  });

  ///////////////////////////////////////////////////////////////////
  // Top bar and styling
  ////////////////////////////////////////////////////////////////////

  pageStyles.use({ drawer: { background: 'bg-base-200' } });
</script>

{#snippet emailForm()}
  <form id={emailFormId} method="POST" novalidate onsubmit={handleSaveEmail} class="gap-md mt-md flex w-full flex-col">
    <EmailEntry id={emailEntryId} bind:email={newEmail} bind:this={emailEntry} />
    <Button
      type="submit"
      variant="main"
      text={t('contestantApp.settings.saveEmail')}
      disabled={!mounted}
      loading={emailStatus === 'saving'}
      loadingText={t('common.saving')}
      data-testid="settings-email-save" />
  </form>
  <LiveErrorMessage
    class="my-md"
    message={emailStatus === 'failed' ? t('contestantApp.identityProvider.saveFailed') : undefined}
    data-testid="settings-email-error" />
{/snippet}

{#snippet pendingAddress()}
  {#if addressPending}
    <PendingAddressPanel
      class="mt-md"
      onchangeaddress={handleChangeEmail}
      changeForm={changingEmail ? emailForm : undefined}
      testIds={{
        resend: 'settings-email-pending-resend',
        countdown: 'settings-email-pending-countdown',
        change: 'settings-email-pending-change',
        status: 'settings-email-pending-status'
      }} />
  {/if}
{/snippet}

<MainContent title={t('contestantApp.settings.title')}>
  <div class="text-center">
    <p>{t('contestantApp.settings.ingress')}</p>
  </div>

  <UserSettings
    {texts}
    email={pendingEmail ?? contestantCtx.user?.email}
    username={contestantCtx.user?.address.state === 'proved' ? contestantCtx.user.email : undefined}
    emailExtra={pendingAddress}
    secondFactorNeeded={data.secondFactorNeeded}
    onSecondFactorGiven={refreshAll}
    {setPassword}
    {deleteAccount}
    onDeleted={handleDeleted}
    supportHref={getRoute.current('ContestantAppHelp')}
    onShadedBg />

  <!-- Submit button and error messages -->

  {#snippet primaryActions()}
    <div class="grid w-full justify-items-center">
      <Button
        text={t('common.return')}
        href={getRoute.current('ContestantAppHome')}
        icon="previous"
        variant="prominent"
        data-testid="settings-return" />
    </div>
  {/snippet}
</MainContent>
