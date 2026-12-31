# SavedAnswersPopup

# Saved answers popup

A dialog that tells a returning voter that their earlier answers are in use and for which constituency they were given, and leads to the results or the questions or clears the answers. Closing it leaves the voter where they are, with the answers in use. To be used with `popupQueue`.

The results are offered only with at least `matching.minimumAnswers` answers. Both links carry the saved elections and constituencies, so that the voter is not asked for them again, unless the address already names some.

### Dynamic component

Reads the voter context from its property.

### Properties

- `voterContext`: The voter context, passed as a property because the popup queue renders its popups outside the Voter App.
- `onClear`: Called, once the dialog has closed, when the voter chooses to clear the answers.
- Any valid properties of a `<Modal>` component.

### Settings

- `matching.minimumAnswers`: Affects whether the results are offered.

### Tracking events

- `returningVoter_chosen`: with the choice, when the voter follows a link or clears the answers

### Usage

```tsx
popupQueue.push({ component: SavedAnswersPopup, props: { voterContext, onClear } });
```

## Source

- Component: [apps/frontend/src/lib/dynamic-components/savedAnswers/SavedAnswersPopup.svelte](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/dynamic-components/savedAnswers/SavedAnswersPopup.svelte)
- Types: [apps/frontend/src/lib/dynamic-components/savedAnswers/SavedAnswersPopup.type.ts](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/dynamic-components/savedAnswers/SavedAnswersPopup.type.ts)
