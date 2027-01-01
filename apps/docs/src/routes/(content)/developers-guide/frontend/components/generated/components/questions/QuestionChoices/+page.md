# QuestionChoices

Display the buttons used for answering Likert and other single choice questions.

The buttons are rendered as `<input type="radio">` elements contained inside a `<fieldset>`. The group is named by its visually hidden legend, the question's text; pass `aria-labelledby` to name it by a visible element instead.

The buttons for ordinal questions are by default displayed horizontally and with a line connecting them, while categorical ones are displayed vertically using a larger text size and without a line. These can be overridden by setting the relevant properties. The vertical layout should always be used for choices with long labels.

A horizontal scale of more than five choices is a vertical list where the component is narrower than 33rem, whatever the width of the screen, because a label would be narrower than its longest word. Setting `variant` turns this off.

In answer mode, the radio buttons form a radiogroup named by the question. Their behaviour is as follows when using a pointer or touch device, or assistive technology such as VoiceOver:

1. Selecting an option triggers the `onChange` callback and then `onConfirm`
2. Clicking on the selected radio button triggers the `onReselect` callback and then `onConfirm`

Keyboard navigation works in the following way:

1. `Tab` focuses the whole radio group, and leaving it with `Tab` triggers no callback
2. The arrow keys, `Home` and `End` change the focused radio button and _select_ it at the same time, triggering `onChange` (or `onReselect` when moving back to the initially selected option) but never `onConfirm`
3. `Space` or `Enter` selects the focused radio button if it is not yet selected, triggering `onChange`, and then triggers `onConfirm`

### Display mode

With `mode` set to `'display'` the buttons cannot be selected, the choices nobody picked are drawn as small dots, and the picked one is headed by whose it is.

### Comparison

In either mode `compare` marks the choices that others picked with an `AnswerMarker` each. In answer mode the choices the voter did not pick are drawn as small open circles. On a side-by-side scale the markers stand one below another from the choice itself down, or from below it where the voter picked it too; in a list they go from the choice to the left. Every choice keeps its name, and assistive technology hears who picked it. A scale that would be a list in a narrow place is one everywhere.

### Properties

- `question`: The question to answer or display. A `MultipleChoiceCategoricalQuestion` uses checkboxes, any other question radio buttons.
- `choices`: The choices to show, in place of the question's own. Required for a `BooleanQuestion`.
- `disabled`: Whether to disable all the buttons. @default `false`
- `mode`: The same component can be used both for answering the questions and displaying answers. @default `'answer'`
- `selectedId`: The initially selected key of the radio group.
- `selectedIds`: The initially selected keys in checkbox mode.
- `compare`: The answers of others to mark on the choices, each an `Answerer` with the ids of its choices.
- `size`: `'compact'` draws smaller texts, and in answer mode the unpicked choices as small open circles. @default `'default'`
- `showNames`: Whether the choices of a side-by-side scale are named. Without them, only assistive technology hears the names. @default `true`
- `showLine`: Whether to show a line connecting the choices. @default `true` for ordinal questions, and `false` for categorical questions
- `background`: The colour of the background the component stands on: `'base-100'`, `'base-200'` or `'base-300'`. @default `'base-100'`
- `warnUnmetConstraint`: Whether the sentence stating how many choices a multiple-choice question takes is drawn in the warning colour while the number chosen is outside it. @default `false`
- `variant`: Defines the layout variant of the buttons. The `vertical` variant can be used for questions with longer labels. Applies at every width. @default `'horizontal'` for ordinal questions, in narrow places only up to five choices, and `'vertical'` for categorical questions.
- Any valid attributes of a `<fieldset>` element

### Accessibility

- A multiple-choice question's sentence stating how many choices it takes is the fieldset's description, after any `aria-describedby` the caller passed, so it is read when the group is entered.

### Callbacks

- `onReselect`: Triggered when user has clicked on the same radio button that was initially selected.
- `onChange`: Triggered when the user has clicked on a different radio button than which was initially selected or there was no selected value initially.
- `onConfirm`: Triggered after a selection with a pointer or assistive technology and when `Space` or `Enter` is pressed on a choice. The arrow keys select without confirming.

### Usage

```tsx
<QuestionChoices
  {question}
  selectedId={question.ensureValue(answers.answers[question.id]?.value)}
  onChange={answerQuestion}
  onReselect={doFoo} />

<QuestionChoices
  {question}
  mode="display"
  selectedId={question.ensureValue(answers.answers[question.id]?.value)}
  compare={[{ entity: candidate, selectedIds: ['1'] }]} />
```

## Source

- Component: [apps/frontend/src/lib/components/questions/QuestionChoices.svelte](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/components/questions/QuestionChoices.svelte)
- Types: [apps/frontend/src/lib/components/questions/QuestionChoices.type.ts](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/components/questions/QuestionChoices.type.ts)
