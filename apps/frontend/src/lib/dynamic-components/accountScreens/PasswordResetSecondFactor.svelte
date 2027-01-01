<!--
@component The view the password-reset screen shows in place of its form while the session owes the account's second factor: the shared second-factor view, with a support button. A right code reruns the page's loads, which then show the form.

### Dynamic component

Renders `SecondFactorGate`, and `ContactSupport`, which reads the app context.

### Usage

```tsx
<PasswordResetSecondFactor />
```
-->

<script lang="ts">
  import { ContactSupport } from '#lib/dynamic-components/contactSupport/index.ts';
  import { SecondFactorGate } from '#lib/dynamic-components/gates/index.ts';
</script>

<SecondFactorGate testId="password-reset-second-factor">
  {#snippet action()}
    <ContactSupport action="form" failure="password-reset" variant="normal" />
  {/snippet}
</SecondFactorGate>
