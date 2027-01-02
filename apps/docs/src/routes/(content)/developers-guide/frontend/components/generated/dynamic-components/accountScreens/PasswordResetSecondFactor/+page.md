# PasswordResetSecondFactor

The view the password-reset screen shows in place of its form while the session owes the account's second factor: the shared second-factor view, with a support button. A right code reruns the page's loads, which then show the form.

### Dynamic component

Renders `SecondFactorGate`, and `ContactSupport`, which reads the app context.

### Usage

```tsx
<PasswordResetSecondFactor />
```

## Source

- Component: [apps/frontend/src/lib/dynamic-components/accountScreens/PasswordResetSecondFactor.svelte](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/dynamic-components/accountScreens/PasswordResetSecondFactor.svelte)
