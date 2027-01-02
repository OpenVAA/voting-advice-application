<!--
@component The Contestant App's second-factor view: the shared second-factor view, given the Contestant App's Log out. It is shown to a contestant whose project asks for a second factor, and to an account that has one and no password, before the set-password view. An account with no factor sets one up first, as the page's data says.

### Dynamic component

Accesses `ContestantContext` and the page's data, whose `secondFactorEnrolled` says whether the account has a factor.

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
  import { page } from '$app/state';

  const { logout } = getContestantContext();

  const mode = $derived(page.data.secondFactorEnrolled === false ? 'setUp' : 'verify');
</script>

<SecondFactorGate {mode} testId="contestant-second-factor-gate">
  {#snippet action()}
    <LogoutButton {logout} icon={undefined} data-testid="second-factor-logout" />
  {/snippet}
</SecondFactorGate>
