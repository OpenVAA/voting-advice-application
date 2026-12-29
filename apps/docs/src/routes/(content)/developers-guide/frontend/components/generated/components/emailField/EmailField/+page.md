# EmailField

One labelled email input with an optional hint and an error: the input library's `Input` of the `email` kind, on a lighter row so that it shows on a shaded page. It knows nothing of what it is used for: its label, its name and its autocomplete token are given by its caller.

The field holds no rule of its own about what an acceptable address is, and `Input` judges nothing for it either. Its caller says when it is in error, by setting `error`, and whether the address is usable is the control's own verdict, which `checkValidity()` answers; an empty field is not usable. The value is never rewritten: what the user typed or pasted is what the caller is handed, as it is typed.

### Properties

- `value`: Bindable: The address in the field. Default: `''`
- `label`: The label of the field, shown as its placeholder. Default: `t('common.email')`
- `name`: The name the control is submitted under. Two email fields in one form need different names. Default: `'email'`
- `autocomplete`: What the control tells the browser it holds: `'username'` where the address signs a user in, `'email'` elsewhere. Default: `'email'`
- `info`: An optional hint shown under the control.
- `error`: Bindable: The message shown while the field is in error. Cleared when the user edits the field.
- `id`: The id of the control. The hint takes the id `<id>-info` and the error `<id>-error`. Default: a generated id
- `errorTestId`: The test id of the error message.
- `errorReason`: A word naming why the field is in error, written on the error message as `data-reason`. Nothing is written without one.
- `data-testid`: The test id of the control, not of the root element.
- `focus`: Bindable: Function to set focus to the control.
- `checkValidity`: Bindable: Function that answers whether the control holds a usable address.
- Any valid attributes of a `<div>` element, given to the root element of the `Input`.

### Accessibility

- The label is visually hidden and tied to the control by `for`; its text is the control's placeholder.
- The control is `aria-required`, without the badge an empty required `Input` shows.
- The control is described by the hint and the error that are rendered, and is `aria-invalid` while the error is shown.
- The error is announced from an assertive live region that is always rendered.

### Usage

```tsx
<EmailField bind:value={email} bind:error={emailError} autocomplete="username" />
<EmailField
  bind:value={confirmation}
  label={t('common.emailConfirmation')}
  name="email-confirmation"
  info="A hint shown under the control." />
```

## Source

- Component: [apps/frontend/src/lib/components/emailField/EmailField.svelte](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/components/emailField/EmailField.svelte)
- Types: [apps/frontend/src/lib/components/emailField/EmailField.type.ts](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/components/emailField/EmailField.type.ts)
