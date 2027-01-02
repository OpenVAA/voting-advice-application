# SecondFactorForm

Ask for a code of the signed-in account's authenticator app. In `setUp` mode it first starts a set-up and shows the QR code and its secret as text.

### Dynamic component

Accesses the component context for its translations and `AuthContext` for the account's second factor, so it can be shown in either app.

### Properties

- `mode`: `setUp` or `verify`.
- `afterDone`: Called once a right code has been confirmed.

### Accessibility

- The code field is labelled, takes digits alone and offers the one-time code of the device.
- A wrong code is said on the code field, which names it as its error. Too many tries, a check that failed and a failed set-up are announced as alerts.
- The secret is shown as text beside the QR code, so the set-up does not need a camera.

### Usage

```tsx
<SecondFactorForm mode="verify" afterDone={refreshAll} />
```

## Source

- Component: [apps/frontend/src/lib/dynamic-components/secondFactor/SecondFactorForm.svelte](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/dynamic-components/secondFactor/SecondFactorForm.svelte)
- Types: [apps/frontend/src/lib/dynamic-components/secondFactor/SecondFactorForm.type.ts](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/dynamic-components/secondFactor/SecondFactorForm.type.ts)
