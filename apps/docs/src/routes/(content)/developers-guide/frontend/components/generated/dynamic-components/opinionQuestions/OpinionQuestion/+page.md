# OpinionQuestion

An opinion question among many: its text, the answers to it and the user's own controls for it, as a list item.

In the default variant the answers are shown until the user presses them, which opens the question for editing on a shade, with the importance and the buttons for deleting the answer, reading more and closing. The answers and comments of several others are then hidden. The compact variant is always open for editing and has small buttons.

An unfinished ranking or multiple choice is no answer yet: it is kept while the question is open, and a complete answer given earlier is deleted. An answer changed where the question is shown elsewhere replaces what the input holds.

### Dynamic component

This is a dynamic component, because it reads the settings and sends tracking events via `AppContext`. The user's answer, weight and pin are given as properties, so it can be used in any app.

### Properties

- `question`: The opinion question.
- `answer`: The user's own answer. Default: `undefined`
- `compare`: The answers of others to show with the user's. The open answer of a single one is shown, and those of several behind a button. The answers of several are hidden while the question is open. Default: `[]`
- `variant`: `'default'` or `'compact'`. Default: `'default'`
- `hasOwnAnswers`: Whether the user has answers of their own here. Default: `true`
- `editable`: Whether the user can answer the question here. Default: `false`
- `pinnable`: Whether the user can pin the question. Default: `false`
- `pinned`: Whether the question is pinned. Default: `false`
- `weightOptions`: The weights the user can give the question. Default: `[]`
- `weight`: The question's weight. Default: `1`
- `open`: Whether the question is open for editing in the default variant. Default: `false`
- `showCategory`: Whether the question has the tag of its category. Default: `false`
- `headingLevel`: The heading level of the question's text, `'h3'` or `'h4'`: one below that of the heading it stands under. Default: `'h4'`
- `showNames`: Whether the choices of a side-by-side scale are named. Default: `true`
- `sharedNames`: The choice names to show once below this question for all that use the same scale. Default: `undefined`
- Any valid attributes of an `<li>` element

### Callbacks

- `onAnswer`: Called with the value when the user gives an answer the question accepts.
- `onDelete`: Called when the user removes their answer, or changes it to one that is not complete.
- `onWeight`: Called with the weight the user picks, and with the default one when they delete their answer.
- `onPin`: Called when the user pins or unpins the question.
- `onOpen`: Called when the user opens the question.
- `onDone`: Called when the user is done with editing.

### Settings

- `questions.interactiveInfo.enabled`: Whether a question with extended info has the button that opens it.

### Tracking events

- `questionExtendedInfo_open`, `questionExtendedInfo_collapseSection`, `questionExtendedInfo_expandSection`: As in `QuestionInfo`.

### Accessibility

- Opening the question, or deleting its answer, moves the focus to its first control, or to the chosen one, and closing it back to the button that opened it. The question stays where it is on the screen, and its height changes at once with reduced motion.
- `sharedNames` are hidden from assistive technology, which hears the names from each question's own choices.

### Usage

```tsx
<OpinionQuestion {question} answer={answers.answers[question.id]} compare={[{ entity, answer }]} editable {open} />
```

## Source

- Component: [apps/frontend/src/lib/dynamic-components/opinionQuestions/OpinionQuestion.svelte](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/dynamic-components/opinionQuestions/OpinionQuestion.svelte)
- Types: [apps/frontend/src/lib/dynamic-components/opinionQuestions/OpinionQuestion.type.ts](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/dynamic-components/opinionQuestions/OpinionQuestion.type.ts)
