<!--@component

# User settings

The signed-in user's own settings, the same in the Contestant App and the Admin App: the account's address, which cannot be edited here, the form that changes the password, and the deletion of the account. The page around it gives the title, the sentences that differ between the apps and what follows a deletion.

### Dynamic component

- Accesses the `AuthContext` to store the password and delete the account.
- Reruns the loads once the second factor is given.

### The password

- The form asks for the current password, which is not needed when the session began from a mailed link.
- The auth service refuses a new password until the session has given the account's second factor. While `secondFactorNeeded` says so, a form for the authenticator app's code stands in place of the password fields; a right code reruns the loads, and focus moves to the first of the fields.

### Deleting the account

- "Delete my account" is a `ButtonWithConfirmation`: pressing it asks in its place, with focus on the button that confirms, and Cancel returns focus to it. A confirmed deletion calls `onDeleted`; a refusal and a deletion that failed are each announced as an alert in their own words, and Delete my account is shown again with focus.

### Properties

- `texts`: the sentences that differ between the apps.
- `email`: the address shown in the locked field.
- `username`: the address given to a password manager with the new password.
- `emailExtra`: rendered below the address.
- `secondFactorNeeded`: see above.
- `onDeleted`: called after the account is deleted, to sign the user out.
- `supportHref`: where support is asked.
- `sections`: sections rendered between the password and the deletion.
- `onShadedBg`: set on a dark background. @default false

### Accessibility

- A current password that is missing or wrong is said on its own field, which takes focus.
- The button that updates the password stands outside the form and submits it, so Enter in a new-password field does the same as a press. It is unavailable only while a change is being saved. A press with a new password the form does not accept saves nothing: the field says why and takes focus.
- The message that the password could not be changed is announced from an assertive live region, and the line that it was changed from a status region; both regions are always rendered.

### Usage

```tsx
<UserSettings {texts} email={user.email} secondFactorNeeded={data.secondFactorNeeded} onDeleted={logout} />
```
-->

<script lang="ts">
  import { log } from '@openvaa/app-shared';
  import { tick } from 'svelte';
  import { Button } from '#lib/components/button/index.ts';
  import { ButtonWithConfirmation } from '#lib/components/buttonWithConfirmation/index.ts';
  import { LiveErrorMessage } from '#lib/components/errorMessage/index.ts';
  import { Input } from '#lib/components/input/index.ts';
  import { PasswordSetter } from '#lib/components/passwordSetter/index.ts';
  import { SuccessMessage } from '#lib/components/successMessage/index.ts';
  import { getAuthContext } from '#lib/contexts/auth/index.ts';
  import { getComponentContext } from '#lib/contexts/component/index.ts';
  import { SecondFactorForm } from '#lib/dynamic-components/secondFactor/index.ts';
  import { refreshAll } from '$app/navigation';
  import type { UserSettingsProps } from './UserSettings.type';

  let {
    texts,
    email,
    username,
    emailExtra,
    secondFactorNeeded,
    onDeleted,
    supportHref,
    sections,
    onShadedBg = false
  }: UserSettingsProps = $props();

  // `t`, `setPassword` and `deleteAccount` are stable references.
  const { t } = getComponentContext();
  const { setPassword, deleteAccount } = getAuthContext();

  const uid = $props.id();
  const currentPasswordId = `${uid}-current-password`;
  const newPasswordFormId = `${uid}-new-password`;
  const subheadingClass = 'text-lg mt-lg mb-md mx-md';

  ////////////////////////////////////////////////////////////////////
  // The password
  ////////////////////////////////////////////////////////////////////

  let password = $state('');
  let currentPassword = $state('');
  let currentPasswordError = $state<string | undefined>(undefined);
  let passwordSetterRef: PasswordSetter | undefined = $state();
  let status = $state<ActionStatus>('idle');

  async function handleSubmit(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    if (status === 'loading' || !passwordSetterRef?.validate()) return;
    status = 'loading';
    currentPasswordError = undefined;

    const result = await setPassword({ password, currentPassword: currentPassword || undefined }).catch((e) => {
      log.error(`Error setting the password: ${e?.message}`);
      return undefined;
    });

    if (result?.type === 'refused') {
      status = 'idle';
      currentPasswordError = t(
        result.reason === 'current-password-wrong'
          ? 'common.account.settings.password.currentWrong'
          : 'common.account.settings.password.currentRequired'
      );
      await tick();
      document.getElementById(currentPasswordId)?.focus();
      return;
    }
    if (result?.type !== 'success') {
      status = 'error';
      return;
    }
    status = 'success';
    passwordSetterRef?.reset();
    currentPassword = '';
  }

  async function handleSecondFactorGiven(): Promise<void> {
    await refreshAll();
    await tick();
    document.getElementById(currentPasswordId)?.focus();
  }

  ////////////////////////////////////////////////////////////////////
  // The deletion
  ////////////////////////////////////////////////////////////////////

  let deleteStatus = $state<'idle' | 'refused' | 'failed'>('idle');

  async function handleDelete(): Promise<void> {
    deleteStatus = 'idle';
    const result = await deleteAccount().catch((e) => {
      log.error(`Error deleting the account: ${e?.message}`);
      return undefined;
    });
    if (result?.type !== 'success') {
      deleteStatus = result ? 'refused' : 'failed';
      return;
    }
    await onDeleted();
  }
</script>

<section class="mt-lg self-stretch">
  <Input
    type="text"
    label={t('common.email')}
    info={texts.emailInfo}
    value={email}
    {onShadedBg}
    locked
    data-testid="settings-email" />

  <p class="mx-md mt-sm text-secondary text-sm" data-testid="settings-mail-language">
    {texts.mailLanguage}
  </p>

  {@render emailExtra?.()}
</section>

<section class="self-stretch">
  <h2 class={subheadingClass}>{t('common.account.settings.password.update')}</h2>

  {#if secondFactorNeeded}
    <div class="gap-md flex flex-col items-center" data-testid="settings-password-second-factor">
      <p class="text-center">{t('adminApp.secondFactor.gate.whyVerify')}</p>
      <SecondFactorForm mode="verify" afterDone={handleSecondFactorGiven} />
    </div>
  {:else}
    <div class="flex flex-col items-center" data-testid="settings-new-password">
      <!-- bind: keep — handleSubmit reads the field's value and writes its error. -->
      <Input
        bind:value={currentPassword}
        bind:error={currentPasswordError}
        type="password"
        id={currentPasswordId}
        label={t('common.account.settings.password.current')}
        info={t('common.account.settings.password.currentInfo')}
        name="current-password"
        autocomplete="current-password"
        {onShadedBg}
        data-testid="settings-current-password"
        errorTestId="settings-current-password-error" />
      <!-- bind: keep — PasswordSetter.password is $bindable(''); bind:this is the component reference handleSubmit calls validate() and reset() on. -->
      <PasswordSetter
        id={newPasswordFormId}
        bind:password
        bind:this={passwordSetterRef}
        {username}
        {onShadedBg}
        onsubmit={handleSubmit} />

      <LiveErrorMessage
        class="mb-lg mt-md"
        message={status === 'error' ? t('common.account.setPassword.error') : undefined}
        data-testid="settings-password-error" />
      <!-- Always rendered, so that a message put into it is announced. -->
      <div role="status" data-testid="settings-password-updated">
        {#if status === 'success'}
          <SuccessMessage inline message={t('common.account.settings.password.updated')} class="mb-lg mt-md" />
        {/if}
      </div>

      <Button
        type="submit"
        form={newPasswordFormId}
        variant="main"
        text={t('common.account.settings.password.update')}
        loading={status === 'loading'}
        loadingText={t('common.saving')}
        data-testid="settings-update-password" />

      {#if supportHref}
        <Button
          href={supportHref}
          text={t('support.contactSupport')}
          disabled={status === 'success'}
          data-testid="settings-contact-support" />
      {/if}
    </div>
  {/if}
</section>

{@render sections?.()}

<section class="mt-lg self-stretch">
  <h2 class={subheadingClass}>{t('common.account.settings.deleteAccount.title')}</h2>
  <p class="mx-md">{texts.deleteAccountInfo}</p>
  <div class="mt-md flex flex-col items-center">
    <ButtonWithConfirmation
      color="warning"
      text={t('common.account.settings.deleteAccount.start')}
      modalTitle={t('common.account.settings.deleteAccount.title')}
      confirmLabel={t('common.account.settings.deleteAccount.confirm')}
      onConfirm={handleDelete}
      data-testid="settings-delete-account" />
    <LiveErrorMessage
      class="my-md"
      message={deleteStatus === 'refused'
        ? texts.deleteAccountRefused
        : deleteStatus === 'failed'
          ? t('common.account.settings.deleteAccount.error')
          : undefined}
      data-testid="settings-delete-account-error" />
  </div>
</section>
