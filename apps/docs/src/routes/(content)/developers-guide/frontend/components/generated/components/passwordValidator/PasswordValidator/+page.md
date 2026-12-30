# PasswordValidator

Component for real-time password validation UI.
Password is validated against rules defined in `passwordValidation.ts`.

A progress bar is shown that indicates the share of completed positive rules, which serves as the password's strength.
The progress bar is colored based on the validation state.

There are two types of rules:

- Positive rules: These are qualities of a good password, and their status is always shown in the UI.
  Enforced positive rules must be met for the password to be valid; the others only add to its strength and are listed under a "Stronger with:" label.
  Completed positive rules are shown in a different color.
- Negative rules: These are rules that are used to prevent bad password practises.
  These can be either enforced or non-enforced. Negative rules are shown if they are violated.

Due to the use of debounced validation, the component will only update after a delay when the user stops typing.
Therefore, the validity should be also checked on form submit as well and on the server side for security reasons.

The password must also not contain a word of the application's name (`dynamic.appName`) or of the product's own list.

### Dynamic component

Accesses validation functions from `#lib/utils/password-validation/passwordValidation.ts`.

### Properties

- `password`: The password to validate.
- `username`: The username used to prevent the password from being too similar. Default: `''`
- `validPassword`: Bindable: Whether the password is valid.
- `id`: The id of the rule list, for a password field to name in its `aria-describedby`. @default a per-instance id from `$props.id()`
- Any valid attributes of a `<div>` element

### Accessibility

- Each rule is preceded by a visually hidden word saying whether it is met, and a met rule also shows a check icon, so its state is not told by colour and weight alone.
- The ✘ before a violated rule is hidden from assistive technology.
- The strength bar is named by its `aria-label`.

### Usage

When using this component, the `validPassword` property should be bound to a boolean variable that is used to enable/disable the submit button.
`password` and `username` should be given as props.

```tsx
<PasswordValidator bind:validPassword={validPassword} password={password} username={username} />
```

## Source

- Component: [apps/frontend/src/lib/components/passwordValidator/PasswordValidator.svelte](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/components/passwordValidator/PasswordValidator.svelte)
- Types: [apps/frontend/src/lib/components/passwordValidator/PasswordValidator.type.ts](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/components/passwordValidator/PasswordValidator.type.ts)
