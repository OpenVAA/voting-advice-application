<!--
@component The Admin App's second-factor view: the shared second-factor view, which sets the authenticator app up first when the account has none, given the Admin App's Log out. Only a rerun load that finds the factor given removes it.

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
  import { getAdminContext } from '#lib/contexts/admin/index.ts';
  import { SecondFactorGate } from '#lib/dynamic-components/gates/index.ts';
  import { LogoutButton } from '#lib/dynamic-components/logoutButton/index.ts';
  import { refreshAll } from '$app/navigation';
  import { page } from '$app/state';

  const { logout, track } = getAdminContext();

  const enrolled = $derived(page.data.secondFactor?.enrolled === true);

  async function afterDone(): Promise<void> {
    if (!enrolled) track('adminSecondFactor_changed', { action: 'setUp' });
    await refreshAll();
  }
</script>

<SecondFactorGate mode={enrolled ? 'verify' : 'setUp'} {afterDone} testId="admin-second-factor-gate">
  {#snippet action()}
    <LogoutButton {logout} icon={undefined} data-testid="second-factor-logout" />
  {/snippet}
</SecondFactorGate>
