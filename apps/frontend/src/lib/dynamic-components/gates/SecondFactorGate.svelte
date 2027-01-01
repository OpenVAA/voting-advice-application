<!--
@component Ask a signed-in user for a code of the account's authenticator app, in place of the page. Both apps' second-factor gates and the password-reset screen render it, each with its own way out beside the form.

### Dynamic component

Accesses the component context for its translations. The code form reads `AuthContext`.

### Properties

- `mode`: `verify` asks for the code alone; `setUp` sets the authenticator app up first. @default 'verify'
- `afterDone`: Called once a right code has been confirmed. Reruns the page's loads by default, which then replace this view.
- `action`: The way out offered in place of the code, such as the app's Log out.
- `testId`: The test id of the view's root.

### Usage

```tsx
<SecondFactorGate testId="contestant-second-factor-gate">
  {#snippet action()}
    <LogoutButton {logout} icon={undefined} />
  {/snippet}
</SecondFactorGate>
```
-->

<script lang="ts">
  import { MainContent } from '#layouts/main/index.ts';
  import { getComponentContext } from '#lib/contexts/component/index.ts';
  import { SecondFactorForm } from '#lib/dynamic-components/secondFactor/index.ts';
  import { refreshAll } from '$app/navigation';
  import type { SecondFactorGateProps } from './SecondFactorGate.type';

  let { mode = 'verify', afterDone = refreshAll, action, testId }: SecondFactorGateProps = $props();

  const { t } = getComponentContext();
</script>

<MainContent title={t('adminApp.secondFactor.gate.title')} data-testid={testId}>
  <p class="text-center">
    {t(mode === 'verify' ? 'adminApp.secondFactor.gate.whyVerify' : 'adminApp.secondFactor.gate.whySetUp')}
  </p>
  <SecondFactorForm {mode} {afterDone} />
  {#snippet primaryActions()}
    {@render action()}
  {/snippet}
</MainContent>
