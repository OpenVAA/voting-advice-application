# SupportForm

The support form: a category, a message, an optional reply address and the details sent with them, filed as a support ticket of the page's project. It answers with the ticket's reference, and it never loses what the user wrote: the draft is kept per project in the tab's session storage until a ticket is filed, and when filing fails, times out or is refused the text stays editable, Retry files again, and a `SendFallback` offers Copy and an email to the published contact. An unchanged request is filed again with the same client token, so it files one ticket; a changed one gets a new token, so the change is never dropped. The draft keeps the reply address only when the user changed or removed it, never the prefilled one.

It needs no app settings and no data: without settings it writes to the static `admin.email`, and when the page's data does not say which project the page has, it files for the project the server wrote on `<body data-project-id>`. A `projectId` of `null` in the page's data means the page has no project, whatever the body says. With no project it says it cannot file and offers the email at once.

### Dynamic component

Accesses `AppContext` (the app, the locale, the contact, tracking and `fileSupportTicket`).

### Properties

- `errorStatus`: The status of the error page the form is on. Sent in the context.
- `failure`: The screen the form was opened from. Sent in the context.
- `entity`: The entity the request is about, sent as given. Default: none
- `replyEmail`: An address to prefill the reply field with. Default: the signed-in user's address, when the page knows it
- `onClose`: Called when the user presses Close in the dialog variant.
- `variant`: `'dialog'`, with a Close button, or `'inline'`. Default: `'dialog'`
- Any valid attributes of a `<form>` element.

### Accessibility

The category is a select named by its visible label; the message has a visible label, a limit of 4,000 characters and a counter; Send stays reachable while the message is blank and says why. The honeypot field is out of the tab order and hidden from assistive technology. While a request is being sent, the message and reply fields are read-only and a visually hidden status region says so and takes focus. The reference is shown in a status region that takes focus; a failure is shown in an alert that takes focus.

### Tracking events

- `support_error`: A request could not be filed. Contains the `reason` only. A filed request sends no event, so that the time of an ordinary ticket matches no event of a visit.

### Usage

```tsx
<SupportForm errorStatus={page.status} variant="inline" />
<SupportForm failure="read-failure" onClose={close} />
```

## Source

- Component: [apps/frontend/src/lib/dynamic-components/support/SupportForm.svelte](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/dynamic-components/support/SupportForm.svelte)
- Types: [apps/frontend/src/lib/dynamic-components/support/SupportForm.type.ts](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/dynamic-components/support/SupportForm.type.ts)
