# AnswerSavingPage

# Answer saving page

A page that asks the voter whether to save their answers on the device, or to keep them only until the tab is closed. Choosing records the choice in the voter context, and the parent then shows the page the voter came to.

### Dynamic component

Accesses `VoterContext`.

### Settings

- `answerSaving.expireFrom`, `answerSaving.expireAfterDays`: When saved answers are removed, which the page tells unless it is never.

### Tracking events

- `answerSaving_shown`: when the page is shown, with `from: 'beforeQuestions'`
- `answerSaving_chosen`: with the choice, through the voter context

### Usage

```tsx
<AnswerSavingPage />
```

## Source

- Component: [apps/frontend/src/lib/dynamic-components/answerSaving/AnswerSavingPage.svelte](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/dynamic-components/answerSaving/AnswerSavingPage.svelte)
