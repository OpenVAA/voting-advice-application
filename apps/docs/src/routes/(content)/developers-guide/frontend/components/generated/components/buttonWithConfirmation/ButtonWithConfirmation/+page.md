# ButtonWithConfirmation

A button which asks the user to confirm before the action is executed, inline, in place of the button.

Use it where the question should stay beside what it concerns and the rest of the page in view: for a destructive action on one item among several shown together, such as a card in a list, and, in the Voter and Contestant Apps, for one on the user's own data, such as clearing the voter's bookmarks on the bookmarks page.

### Properties

- `modalTitle`: The question the confirmation asks, shown in place of the button.
- `onConfirm`: Callback triggered when the user confirms the action.
- `onCancel`: Callback triggered when the user cancels the action.
- `cancelLabel`: The label for the cancel button. @default t('common.cancel')
- `confirmLabel`: The label for the confirm button. @default t('common.continue')
- `open`: Bindable. Whether the prompt is shown in place of the button. @default false
- Any valid properties of a `<Button>` component except `href`, `onclick`, `disabledReason` and `onDisabledPress`.

### Confirmation

Pressing the button replaces it with a warning that asks `modalTitle`, followed by Confirm and Cancel. Confirm has the button's `icon`, `iconPos` and `color`, and is described by the question.

- Pressing the button moves focus to Confirm; Cancel closes the prompt and moves focus back to the button.
- While the promise `onConfirm` returns is pending, Confirm shows its loading state and Cancel is disabled. The prompt then closes. Focus moves back to the button when it is still rendered and the caller has put focus nowhere else.
- With a `data-testid` on the button, the prompt, Confirm and Cancel carry it followed by `-prompt`, `-confirm` and `-cancel`.

### Reactivity

Reactivity is not supported for the properties: `variant`, `iconPos`.

### Usage

```tsx
<ButtonWithConfirmation
  bind:open={confirming}
  text="Delete"
  icon="removeFromList"
  color="warning"
  modalTitle="Delete this nomination?"
  confirmLabel="Delete"
  onConfirm={deleteNomination}
/>
```

## Source

- Component: [apps/frontend/src/lib/components/buttonWithConfirmation/ButtonWithConfirmation.svelte](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/components/buttonWithConfirmation/ButtonWithConfirmation.svelte)
- Types: [apps/frontend/src/lib/components/buttonWithConfirmation/ButtonWithConfirmation.type.ts](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/components/buttonWithConfirmation/ButtonWithConfirmation.type.ts)
