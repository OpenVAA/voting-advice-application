# UserSettings

# User settings

The signed-in user's own settings, the same in the Contestant App and the Admin App: the account's address, which cannot be edited here, the form that changes the password, and the deletion of the account. The page around it gives the title, the sentences that differ between the apps and what follows a deletion.

### Dynamic component

- Accesses the `AuthContext` to store the password and delete the account.
- Reruns the loads once the second factor is given.

### The password

- The form asks for the current password, which is not needed when the session began from a mailed link.
- The auth service refuses a new password until the session has given the account's second factor. While `secondFactorNeeded` says so, a form for the authenticator app's code stands in place of the password fields; a right code reruns the loads, and focus moves to the first of the fields.

### Deleting the account

- "Delete my account" is a `ButtonWithConfirmation`: pressing it asks in its place, with focus on the button that confirms, and Cancel returns focus to it. A confirmed deletion calls `onDeleted`; a refusal and a deletion that failed are each announced as an alert in their own words, and Delete my account is shown again with focus.

### Properties

- `texts`: the sentences that differ between the apps.
- `email`: the address shown in the locked field.
- `username`: the address given to a password manager with the new password.
- `emailExtra`: rendered below the address.
- `secondFactorNeeded`: see above.
- `onDeleted`: called after the account is deleted, to sign the user out.
- `supportHref`: where support is asked.
- `sections`: sections rendered between the password and the deletion.
- `onShadedBg`: set on a dark background. @default false

### Accessibility

- A current password that is missing or wrong is said on its own field, which takes focus.
- The button that updates the password stands outside the form and submits it, so Enter in a new-password field does the same as a press. It is unavailable only while a change is being saved. A press with a new password the form does not accept saves nothing: the field says why and takes focus.
- The message that the password could not be changed is announced from an assertive live region, and the line that it was changed from a status region; both regions are always rendered.

### Usage

```tsx
<UserSettings {texts} email={user.email} secondFactorNeeded={data.secondFactorNeeded} onDeleted={logout} />
```

## Source

- Component: [apps/frontend/src/lib/dynamic-components/userSettings/UserSettings.svelte](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/dynamic-components/userSettings/UserSettings.svelte)
- Types: [apps/frontend/src/lib/dynamic-components/userSettings/UserSettings.type.ts](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/dynamic-components/userSettings/UserSettings.type.ts)
