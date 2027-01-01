<!--
@component The view the password-reset screen shows in place of its form while the session owes the account's second factor: it asks for a code of the authenticator app. A right code reruns the page's loads, which then show the form.

### Dynamic component

Accesses the component context for its translations. The code form reads `AuthContext`, and the support button the app context.

### Usage

```tsx
<PasswordResetSecondFactor />
```
-->

<script lang="ts">
  import { MainContent } from '#layouts/main/index.ts';
  import { getComponentContext } from '#lib/contexts/component/index.ts';
  import { ContactSupport } from '#lib/dynamic-components/contactSupport/index.ts';
  import { SecondFactorForm } from '#lib/dynamic-components/secondFactor/index.ts';
  import { refreshAll } from '$app/navigation';

  const { t } = getComponentContext();
</script>

<MainContent title={t('adminApp.secondFactor.gate.title')} data-testid="password-reset-second-factor">
  <p class="text-center">{t('adminApp.secondFactor.gate.whyVerify')}</p>
  <SecondFactorForm mode="verify" afterDone={refreshAll} />
  {#snippet primaryActions()}
    <ContactSupport action="form" failure="password-reset" variant="normal" />
  {/snippet}
</MainContent>
