<!--
@component The Contestant App's second-factor view: the shared second-factor view, given the Contestant App's Log out. It is shown to a contestant whose project asks for a second factor, and to an account that has one and no password, before the set-password view. An account with no factor sets one up first, as the page's data says; an account whose state could not be read is asked for a code.

### Dynamic component

Accesses `ContestantContext` and the page's data, whose `secondFactor` says whether the account has a factor.

### Tracking events

- `contestantSecondFactor_setUp`: the factor has been set up.

### Properties

None.

### Usage

```tsx
<ContestantSecondFactorGate />
```
-->

<script lang="ts">
  import { getContestantContext } from '#lib/contexts/contestant/contestantContext.svelte.ts';
  import { SecondFactorGate } from '#lib/dynamic-components/gates/index.ts';
  import { LogoutButton } from '#lib/dynamic-components/logoutButton/index.ts';
  import { refreshAll } from '$app/navigation';
  import { page } from '$app/state';

  const { logout, track } = getContestantContext();

  const mode = $derived(page.data.secondFactor?.enrolled === false ? 'setUp' : 'verify');

  async function afterDone(): Promise<void> {
    if (mode === 'setUp') track('contestantSecondFactor_setUp');
    await refreshAll();
  }
</script>

<SecondFactorGate {mode} {afterDone} testId="contestant-second-factor-gate">
  {#snippet action()}
    <LogoutButton {logout} icon={undefined} data-testid="second-factor-logout" />
  {/snippet}
</SecondFactorGate>
