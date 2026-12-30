<!--
@component The password-reset screen both apps render: it lets a signed-in user set a new password. A mailed password-recovery link lands its user on the page of the app the link was asked for in.

- While the session owes the account's second factor, it asks for a code of the authenticator app in place of the form.
- It asks for no current password. Whether it is shown at all is the page's server load's decision.
- The address of the account is shown as text and handed to the password form, where a password manager reads it beside the new password.
- The main button stands outside the form and submits it, so Enter in a field does the same as a press. It can always be pressed once the screen's script has loaded: a press with a password the form does not accept saves nothing, and the field says why.
- A saved password leaves the user signed in and leads to the app's home, with the loads rerun; a page with no project is left by a full load of the home's address. A failed save is reported as an alert, and the form stays with what was typed.
- The form, the address and the save are the shared `PasswordSaveForm`.
- Beside the main button, a support button that opens the support form with the password-reset code.

### Properties

- `appName`: The name of the app, shown above the heading.
- `email`: The address of the signed-in account.
- `secondFactorNeeded`: Whether the account's second factor is asked for before the form.
- `setPassword`: The app's own store of a new password for the signed-in account.
- `homeHref`: The address of the app's home.
- `testId`: The test id of the screen's root.

### Usage

```tsx
<PasswordResetScreen
  appName={contestantAppName}
  email={data.email}
  secondFactorNeeded={data.secondFactorNeeded}
  {setPassword}
  homeHref={getRoute.current('ContestantAppHome')}
  testId="contestant-password-reset" />
```
-->

<script lang="ts">
  import { HeadingGroup, PreHeading } from '#lib/components/headingGroup/index.ts';
  import { leaveByFullLoad } from '#lib/components/preventNavigation/navigationGuards.ts';
  import { getComponentContext } from '#lib/contexts/component/index.ts';
  import { ContactSupport } from '#lib/dynamic-components/contactSupport/index.ts';
  import { GateOutlet } from '#lib/dynamic-components/gates/index.ts';
  import { PasswordSaveForm } from '#lib/dynamic-components/passwordSaveForm/index.ts';
  import { goto } from '$app/navigation';
  import { page } from '$app/state';
  import PasswordResetSecondFactor from './PasswordResetSecondFactor.svelte';
  import type { PasswordResetScreenProps } from './PasswordResetScreen.type';

  let { appName, email, secondFactorNeeded, setPassword, homeHref, testId }: PasswordResetScreenProps = $props();

  const { t } = getComponentContext();

  // The session is the one the password was saved on, and the loads of the page it leads to are run again over it.
  // A page with no project is left by a full load: the i18n context takes the offered locales once, when the document starts, and those of such a page are the whole pool.
  function afterSave(): Promise<void> {
    if (page.data.projectId === null) return leaveByFullLoad(homeHref);
    return goto(homeHref, { refreshAll: true });
  }
</script>

<GateOutlet gate={secondFactorNeeded ? 'secondFactor' : null} views={{ secondFactor: PasswordResetSecondFactor }}>
  <PasswordSaveForm
    title={t('common.account.resetPassword.createNewPassword')}
    {email}
    {setPassword}
    {afterSave}
    onShadedBg
    {testId}
    emailTestId="password-reset-email"
    errorTestId="password-reset-error">
    {#snippet heading()}
      <HeadingGroup>
        <PreHeading>{appName}</PreHeading>
        <h1 tabindex="-1">{t('common.account.resetPassword.createNewPassword')}</h1>
      </HeadingGroup>
    {/snippet}

    {#snippet secondaryAction()}
      <ContactSupport action="form" failure="password-reset" variant="normal" />
    {/snippet}
  </PasswordSaveForm>
</GateOutlet>
