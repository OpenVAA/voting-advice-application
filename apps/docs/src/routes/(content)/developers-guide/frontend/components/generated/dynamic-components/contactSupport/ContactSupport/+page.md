# ContactSupport

A block that leads the user to support: an optional lead-in and one button, or a sentence whose own words are the control. The button or the control leads to the support section of the Help page or opens the support form.

The block builds no route into the pages of an entity, so it can be rendered on a page whose URL names none. In the Contestant App, on a page whose route names an entity, the block hands that entity to the support form, and its link to the Help page carries it as `?entityType=&entityId=`. Outside the Contestant App there is no Help page, so the block always opens the support form there.

### Dynamic component

Accesses `AppContext`. The app it is rendered in decides whether the Help page can be linked to and whether the route's entity is handed over.

### Properties

- `children`: Optional lead-in rendered above the button, e.g. a sentence saying when to contact support. Not rendered with `sentence`.
- `sentence`: The translation key of a sentence holding the placeholder `{contactSupportLink}`. With it the block is that sentence, one paragraph, with the control in place of the placeholder, and no button. The control's words are `contestantApp.common.contactSupportLink`.
- `action`: Where the button or the control leads in the Contestant App. Outside it the block always opens the support form. Default: `'help'`
  - `'help'`: A link to the support section of the Help page.
  - `'form'`: Opens the support form in its dialog.
- `failure`: The code of the screen the form was opened from, sent in the support request's context.
- `variant`: The variant of the button. Default: `'prominent'`
- `icon`: The icon of the button, or `null` for a button with no icon. Default: `'help'` for the `'help'` action, `'feedback'` for the `'form'` action
- `iconPos`: The position of the icon in the button. Passed to the `Button`. Default: the `Button`’s own default for its variant
- Any valid attributes of a `<div>` element, given to the paragraph with `sentence`.

### Settings

None of its own: the support form it opens writes to `admin.email` only in its fallback.

### Usage

```tsx
<ContactSupport />
<ContactSupport variant="main" icon={null}>
  <p>Contact support if you cannot find your profile.</p>
</ContactSupport>
<ContactSupport action="form" failure="read-failure" variant="normal" />
<ContactSupport sentence="contestantApp.identityProvider.error.retry.support" action="form" failure="identity-provider" />
```

## Source

- Component: [apps/frontend/src/lib/dynamic-components/contactSupport/ContactSupport.svelte](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/dynamic-components/contactSupport/ContactSupport.svelte)
- Types: [apps/frontend/src/lib/dynamic-components/contactSupport/ContactSupport.type.ts](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/dynamic-components/contactSupport/ContactSupport.type.ts)
