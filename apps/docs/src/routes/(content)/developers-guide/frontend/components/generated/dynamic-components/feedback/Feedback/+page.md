# Feedback

Show a form for sending feedback.

### Dynamic component

Accesses the `AppContext` and the `FeedbackWriter` api.

### Properties

- `showActions`: Whether to show the standard action buttons below the feedback form. Default: `true`
- `variant`: The layout variant of the feedback form. Default: `'default'`
- Any valid attributes of a `<form>` element.

### Bindable properties

- `canSubmit`: Bind to this to know whether the feedback can be submitted, i.e. the user has entered something. Default: `false`
- `status`: Bind to this to access the status of the feedback form. Default: `'default'`
- `submit`: Submit the feedback, or close the form once it has been sent or sending failed, without sending again.
- `reset`: Reset the form so that if the user opens it again, they can fill new feedback. You should call this when closing any modal containing the feedback.

### Callback Props

- `onCancel`: Called when the user clicks the cancel button or the submit button again after submitting or an error, indicating that the form should close.
- `onError`: Called when there is an error sending the feedback.
- `onSent`: Called when the feedback is successfully sent.

### Accessibility

The description has a visible label, a limit of 4,000 characters and a counter of the characters left that describes it. Sending and sent are announced in a polite status region, which takes focus when the form is submitted, because the pressed button is disabled while sending. When sending fails or does not finish within five seconds, the form shows a `SendFallback` at once: an alert that takes focus, the text in a readonly field, a Copy button and an email link whose body begins with the rating and the text. Try again below it sends the kept rating and text once more and moves focus to the status region; since feedback carries no retry token, a retry after a timeout may store the feedback twice. A submission of the form never navigates.

### Tracking events

- `feedback_sent`: Feedback is successfully sent. Contains the `rating` property only.
- `feedback_error`: There was an error sending the feedback. Contains the `rating` property only.

### Usage

```tsx
<script lang="ts">
  let reset: () => void;
  function close() {
    // Also hide the feedback somehow
    reset();
  }
</script>
<Feedback bind:reset onCancel={close} onSent={close}/>
```

## Source

- Component: [apps/frontend/src/lib/dynamic-components/feedback/Feedback.svelte](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/dynamic-components/feedback/Feedback.svelte)
- Types: [apps/frontend/src/lib/dynamic-components/feedback/Feedback.type.ts](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/dynamic-components/feedback/Feedback.type.ts)
