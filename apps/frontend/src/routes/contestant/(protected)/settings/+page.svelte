<!--@component

# Contestant app settings page

The signed-in user's own settings page: the account's address, which cannot be edited here, and the form that changes the password, which asks for the current one unless the session began from a mailed link. It belongs to the user and not to an entity, so it sits at the app's root and is reached from every state: by a user with no entity, with one and with several alike. The protected layout's gates decide it as they decide every protected page. Return leads to the app's root.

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
  import { ErrorMessage, LiveErrorMessage } from '#lib/components/errorMessage/index.ts';
  import { Input } from '#lib/components/input/index.ts';
  import { PasswordSetter } from '#lib/components/passwordSetter/index.ts';
  import SuccessMessage from '#lib/components/successMessage/SuccessMessage.svelte';
  import { PendingAddressPanel } from '#lib/contestant/components/pendingAddressPanel/index.ts';
  import { getContestantContext } from '#lib/contexts/contestant/index.ts';
  import { getLayoutContext } from '#lib/contexts/layout/index.ts';
  import { SecondFactorForm } from '#lib/dynamic-components/secondFactor/index.ts';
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
  // Handle password change
  ////////////////////////////////////////////////////////////////////

  let isNewPasswordValid = $state(false);
  let password = $state('');
  let currentPassword = $state('');
  let currentPasswordError = $state<string | undefined>(undefined);
  let passwordSetterRef: { reset: () => void } | undefined = $state();
  let status = $state<ActionStatus>('idle');
  let validationError = $state<string | undefined>(undefined);

  let canSubmit = $derived(status !== 'loading' && isNewPasswordValid && !!password);
  let submitLabel = $derived(validationError || t('contestantApp.settings.password.update'));

  async function handleSubmit(): Promise<void> {
    if (!canSubmit) {
      log.debug('HandleSubmit called when canSubmit is false');
      return undefined;
    }
    status = 'loading';

    currentPasswordError = undefined;

    const result = await setPassword({ password, currentPassword: currentPassword || undefined }).catch((e) => {
      log.error(`Error with register: ${e?.message}`);
      return undefined;
    });

    if (result?.type !== 'success') {
      if (result?.type === 'refused') {
        status = 'idle';
        currentPasswordError = t(
          result.reason === 'current-password-wrong'
            ? 'contestantApp.settings.password.currentWrong'
            : 'contestantApp.settings.password.currentRequired'
        );
        await tick();
        document.getElementById(currentPasswordId)?.focus();
        return;
      }
      status = 'error';
      return;
    }

    status = 'success';
    // Clear fields on success
    passwordSetterRef?.reset();
    currentPassword = '';
  }

  async function handleSecondFactorGiven(): Promise<void> {
    await refreshAll();
    await tick();
    document.getElementById(currentPasswordId)?.focus();
  }

  ////////////////////////////////////////////////////////////////////
  // Handle account deletion
  ////////////////////////////////////////////////////////////////////

  let deleteStatus = $state<'idle' | 'confirming' | 'deleting' | 'refused' | 'failed'>('idle');

  async function handleStartDelete(): Promise<void> {
    deleteStatus = 'confirming';
    await tick();
    document.getElementById(deleteConfirmId)?.focus();
  }

  async function handleCancelDelete(): Promise<void> {
    deleteStatus = 'idle';
    await tick();
    document.getElementById(deleteStartId)?.focus();
  }

  async function handleDelete(): Promise<void> {
    deleteStatus = 'deleting';
    const result = await deleteAccount().catch((e) => {
      log.error(`Error deleting the account: ${e?.message}`);
      return undefined;
    });
    if (result?.type !== 'success') {
      deleteStatus = result ? 'refused' : 'failed';
      return;
    }
    track('contestantAccount_deleted');
    // The account is gone, so the sign-out's request may fail: the page leaves for the entry either way.
    await logout().catch(() => undefined);
  }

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
  const currentPasswordId = `${uid}-current-password`;
  const deleteStartId = `${uid}-delete-start`;
  const deleteConfirmId = `${uid}-delete-confirm`;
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

  onMount(() => {
    mounted = true;
  });

  ///////////////////////////////////////////////////////////////////
  // Top bar and styling
  ////////////////////////////////////////////////////////////////////

  pageStyles.use({ drawer: { background: 'bg-base-200' } });
  const subheadingClass = 'text-lg mt-lg mb-md mx-md';
</script>

<MainContent title={t('contestantApp.settings.title')}>
  <div class="text-center">
    <p>{t('contestantApp.settings.ingress')}</p>
  </div>

  <!-- Immutable data -->

  <section class="mt-lg">
    <Input
      type="text"
      label={t('common.email')}
      info={addressPending
        ? t('contestantApp.settings.emailPendingInfo')
        : t('contestantApp.settings.emailDescription')}
      value={pendingEmail ?? contestantCtx.user?.email}
      onShadedBg
      locked
      data-testid="settings-email" />

    <p class="mx-md mt-sm text-secondary text-sm" data-testid="settings-mail-language">
      {t('contestantApp.settings.mailLanguage')}
    </p>

    {#snippet emailForm()}
      <form
        id={emailFormId}
        method="POST"
        novalidate
        onsubmit={handleSaveEmail}
        class="gap-md mt-md flex w-full flex-col">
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
  </section>

  <!-- Editable data -->

  <section class="self-stretch">
    <h2 class={subheadingClass}>{t('contestantApp.settings.password.update')}</h2>

    {#if data.secondFactorNeeded}
      <div class="gap-md flex flex-col items-center" data-testid="settings-password-second-factor">
        <p class="text-center">{t('adminApp.secondFactor.gate.whyVerify')}</p>
        <SecondFactorForm mode="verify" afterDone={handleSecondFactorGiven} />
      </div>
    {:else}
      <div class="gap-md flex flex-col">
        <div class="flex flex-col items-center" data-testid="settings-new-password">
          <!-- bind: keep — PasswordSetter.password is $bindable(''); bind:this is the component reference handleSubmit calls reset() on. Validity and the error message are derived inside the component and arrive through onValidityChange, so neither is bindable. -->
          <Input
            bind:value={currentPassword}
            bind:error={currentPasswordError}
            type="password"
            id={currentPasswordId}
            label={t('contestantApp.settings.password.current')}
            info={t('contestantApp.settings.password.currentInfo')}
            name="current-password"
            autocomplete="current-password"
            onShadedBg
            data-testid="settings-current-password"
            errorTestId="settings-current-password-error" />
          <PasswordSetter
            bind:password
            bind:this={passwordSetterRef}
            username={contestantCtx.user?.address.state === 'proved' ? contestantCtx.user.email : undefined}
            onShadedBg
            onValidityChange={({ valid, errorMessage }) => {
              isNewPasswordValid = valid;
              validationError = errorMessage;
            }} />

          <!-- The result of a password change. Both regions are always rendered, so that a message put into one is announced. -->
          <div role="alert" data-testid="settings-password-error">
            {#if status === 'error'}
              <ErrorMessage inline message={t('common.account.setPassword.error')} class="mb-lg mt-md" />
            {/if}
          </div>
          <div role="status" data-testid="settings-password-updated">
            {#if status === 'success'}
              <SuccessMessage inline message={t('contestantApp.settings.password.updated')} class="mb-lg mt-md" />
            {/if}
          </div>

          <Button
            onclick={handleSubmit}
            disabled={!canSubmit}
            variant="main"
            text={submitLabel}
            data-testid="settings-update-password" />

          <Button
            href={getRoute.current('ContestantAppHelp')}
            text={t('support.contactSupport')}
            disabled={status === 'success'}
            data-testid="settings-contact-support" />
        </div>
      </div>
    {/if}
  </section>

  <section class="mt-lg self-stretch" data-testid="settings-delete-account">
    <h2 class={subheadingClass}>{t('contestantApp.settings.deleteAccount.title')}</h2>
    <p class="mx-md">{t('contestantApp.settings.deleteAccount.info')}</p>
    <div class="mt-md flex flex-col items-center">
      {#if deleteStatus === 'idle'}
        <Button
          id={deleteStartId}
          onclick={handleStartDelete}
          color="warning"
          text={t('contestantApp.settings.deleteAccount.start')}
          data-testid="settings-delete-account-start" />
      {:else}
        <Button
          id={deleteConfirmId}
          onclick={handleDelete}
          variant="main"
          color="warning"
          text={t('contestantApp.settings.deleteAccount.confirm')}
          loading={deleteStatus === 'deleting'}
          data-testid="settings-delete-account-confirm" />
        <Button
          onclick={handleCancelDelete}
          disabled={deleteStatus === 'deleting'}
          text={t('common.cancel')}
          data-testid="settings-delete-account-cancel" />
      {/if}
      <LiveErrorMessage
        class="my-md"
        message={deleteStatus === 'refused'
          ? t('contestantApp.settings.deleteAccount.refused')
          : deleteStatus === 'failed'
            ? t('contestantApp.settings.deleteAccount.error')
            : undefined}
        data-testid="settings-delete-account-error" />
    </div>
  </section>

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
