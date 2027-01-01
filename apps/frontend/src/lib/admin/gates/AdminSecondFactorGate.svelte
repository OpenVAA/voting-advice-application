<!--
@component The Admin App's second-factor view: asks for a code of the account's authenticator app, setting the app up first when the account has none, and offers a sign-out. Only a rerun load that finds the factor given removes it.

### Dynamic component

Accesses `AdminContext` and the page's data, whose `secondFactor` says whether the account has a factor.

### Properties

None.

### Usage

```tsx
<AdminSecondFactorGate />
```
-->

<script lang="ts">
  import { MainContent } from '#layouts/main/index.ts';
  import { getAdminContext } from '#lib/contexts/admin/index.ts';
  import { LogoutButton } from '#lib/dynamic-components/logoutButton/index.ts';
  import { SecondFactorForm } from '#lib/dynamic-components/secondFactor/index.ts';
  import { refreshAll } from '$app/navigation';
  import { page } from '$app/state';

  const { logout, t, track } = getAdminContext();

  const enrolled = $derived(page.data.secondFactor?.enrolled === true);

  async function afterDone(): Promise<void> {
    if (!enrolled) track('adminSecondFactor_changed', { action: 'setUp' });
    await refreshAll();
  }
</script>

<MainContent title={t('adminApp.secondFactor.gate.title')} data-testid="admin-second-factor-gate">
  <p class="text-center">
    {t(enrolled ? 'adminApp.secondFactor.gate.whyVerify' : 'adminApp.secondFactor.gate.whySetUp')}
  </p>
  <SecondFactorForm mode={enrolled ? 'verify' : 'setUp'} {afterDone} />
  {#snippet primaryActions()}
    <LogoutButton {logout} icon={undefined} data-testid="second-factor-logout" />
  {/snippet}
</MainContent>
