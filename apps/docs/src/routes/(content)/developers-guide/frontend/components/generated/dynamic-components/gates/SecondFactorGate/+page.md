# SecondFactorGate

Ask a signed-in user for a code of the account's authenticator app, in place of the page. Both apps' second-factor gates and the password-reset screen render it, each with its own way out beside the form.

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

## Source

- Component: [apps/frontend/src/lib/dynamic-components/gates/SecondFactorGate.svelte](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/dynamic-components/gates/SecondFactorGate.svelte)
- Types: [apps/frontend/src/lib/dynamic-components/gates/SecondFactorGate.type.ts](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/dynamic-components/gates/SecondFactorGate.type.ts)
