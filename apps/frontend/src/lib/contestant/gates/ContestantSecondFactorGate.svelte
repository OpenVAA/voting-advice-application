<!--
@component The Contestant App's second-factor view: the shared second-factor view, given the Contestant App's Log out. It is shown only to an account that has a second factor and no password, before the set-password view.

### Dynamic component

Accesses `ContestantContext`.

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

  const { logout } = getContestantContext();
</script>

<SecondFactorGate testId="contestant-second-factor-gate">
  {#snippet action()}
    <LogoutButton {logout} icon={undefined} data-testid="second-factor-logout" />
  {/snippet}
</SecondFactorGate>
