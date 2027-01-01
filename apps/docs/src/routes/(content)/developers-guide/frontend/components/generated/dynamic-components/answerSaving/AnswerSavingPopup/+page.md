# AnswerSavingPopup

# Answer saving popup

A non-modal popup below the header, pointing at the menu button, that asks the voter whether to save their answers on the device. It is the light form of `AnswerSavingPage`: the page stays usable, and the popup says that the choice can be changed in the menu.

- It opens on the question pages while the voter has not chosen, once there are questions and no modal popup is open.
- Choosing, here or in the menu, closes it for good. Escape and the close button close it until the voter next comes to the questions.
- It never takes focus when it opens. A polite live region outside it announces the question. Closing it from inside moves focus to the page's heading.

Render it inside the header, which it is positioned against.

### Dynamic component

Accesses `VoterContext`.

### Settings

- `answerSaving.prompt`: The popup is shown only when this is `popup`.
- `answerSaving.expireFrom`, `answerSaving.expireAfterDays`: When saved answers are removed, which the popup tells unless it is never.

### Tracking events

- `answerSaving_shown`: each time the popup opens, with `from: 'popup'`
- `answerSaving_chosen`: with the choice, through the voter context

### Usage

```tsx
<AnswerSavingPopup />
```

## Source

- Component: [apps/frontend/src/lib/dynamic-components/answerSaving/AnswerSavingPopup.svelte](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/dynamic-components/answerSaving/AnswerSavingPopup.svelte)
