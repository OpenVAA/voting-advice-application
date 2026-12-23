# SendFallback

The block a form shows when it could not send: an alert saying so, which takes focus when the block appears, the user's message in a readonly field they can select, a Copy button and an email link to the published contact whose body begins with the message. When the clipboard is refused, Copy selects the text and a sentence says that it was not copied. When the message does not fit the email link, the link carries a shortened message and a sentence says so and asks the user to paste the copied text instead.

### Properties

- `message`: The sentence that says what failed, shown in the alert.
- `text`: The user's message.
- `extra`: Lines put first in the email's body, e.g. the rating. Default: none
- `to`: The address the email is written to. Without one no email link is shown.
- `subject`: The subject of the email.
- `context`: Compact context lines appended after the message in the email while they fit. Default: none
- `textField`: The caller's own field holding `text`. With it the block shows no field of its own and selects that one when the clipboard is refused. Default: none
- `focusOnMount`: Whether the alert takes focus when the block appears. Default: `true`
- `messageLabel`: The visible label of the readonly field. Default: `t('components.sendFallback.messageLabel')`
- Any valid attributes of a `<div>` element.

### Usage

```tsx
<SendFallback
  message={t('feedback.error.message')}
  text={description}
  extra={[ratingLine]}
  to={ctx.appSettings.admin.email}
  subject={t('feedback.error.emailSubject', { appName })}
/>
```

## Source

- Component: [apps/frontend/src/lib/dynamic-components/sendFallback/SendFallback.svelte](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/dynamic-components/sendFallback/SendFallback.svelte)
- Types: [apps/frontend/src/lib/dynamic-components/sendFallback/SendFallback.type.ts](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/dynamic-components/sendFallback/SendFallback.type.ts)
