# Input

Display any data input, its associated label and possible info. The HTML element used to for the input is defined by the `type` property.

The input itself is wrapped in multiple container elements, the outermost of which can be passed the `containerProps` prop.

Multilingual features are only available if the `locales` store contains more than one locale.

### Properties

- `type`: The type of input element to use. This also defines the type of the `value` prop, which of the other properties are allowed or required, and the HTML element rendered.
  - `boolean`: A boolean toggle.
  - `color`: A colour as a hex code: a text field for the code, and the platform colour picker over a round swatch. The value is lowercase `#rrggbb` or nothing; an entry that is not a hex colour stays in the field, shows an error and leaves the value as it was.
  - `date`: A date input.
  - `image`: An image file input.
  - `multiple-text`: A row list of plain text inputs, one per value.
  - `multiple-text-multilingual`: A row list whose every row is a multilingual text input.
  - `number`: A numeric input.
  - `password`: A masked single-line text input with a button that shows and hides what was typed. The value is written on every input event, and is masked as the server renders it. The control asks the platform not to capitalise, correct or spell-check what is typed, masked and revealed alike. The button keeps one name and says whether it is pressed with `aria-pressed`, pressed while what was typed is shown. A pointer press on the button does not take focus from the control and leaves focus on the control with the caret at the end and nothing selected; a press from the keyboard leaves focus on the button, so that the next press toggles again.
  - `ranking`: `RankingInput`, which ranks the options in order of preference. `minItems` and `maxItems` are the fewest and the most choices to rank. The label names its group. Unless `required`, a ranking that needs every choice has a Delete answer button.
  - `select`: A combobox (`Select` with autocomplete) offering the options. While nothing is chosen, it shows a prompt (the `placeholder`). A choice cannot be cleared.
  - `select-multiple`: A combobox offering the options not yet selected, from which multiple options can be selected, below the rows of the selected ones. See also the `ordered` prop.
  - `text`: A single-line text input.
  - `text-multilingual`: A multilingual single-line text input.
  - `textarea`: A multi-line text input.
  - `textarea-multilingual`: A multilingual multi-line text input.
- `label`: The label shown above the input, or above the group of inputs if `multilingual`. The required and locked badges follow it, and it takes the warning colour while a `required` input is empty.
- `hideLabel`: Whether a `text`, `url`, `email` or `password` input shows its label only as the placeholder, which is gone once something is typed. The label still names the input to screen readers, and the badges stand inside the field at its end. @default false
- `joinedSide`: The side on which a `password` input touches another one, `above` or `below`: the corners there are square and one line parts the two. Only with `hideLabel`. @default undefined
- `containerProps`: Any additional props to be passed to the container element of the input.
- `id`: The id of the input. If not provided, a unique id will be generated.
- `info`: Additional info displayed below the input.
- `disabled`: Works the same way as a normal `input`'s `disabled` attribute.
- `locked`: If `locked` the input will be disabled and a lock icon follows the label.
- `autocomplete`: The `autocomplete` token of the control, for an input that collects a value the browser can fill in, such as the user's own name. @default undefined
- `name`: The name the control is submitted under in a form. @default undefined
- `autocorrect`: Whether the browser may correct what is typed into the control, as Safari does. @default undefined
- `passwordrules`: A rule string for browsers that suggest passwords, for the `password` kind. @default undefined
- `required`: If `true`, a badge follows the label while the value is empty, or stands inside the field with `hideLabel`, and the control of a kind that renders one control is marked `aria-required`. @default false
- `requiredLocale`: The locale whose entry must not be blank, for the `text-multilingual` and `textarea-multilingual` kinds. On a `required` input, `required` is then judged on that entry instead of on the whole value, that locale's field is shown even while the translations are hidden, and the required language is named in the info line. A locale that is not a supported one is ignored. @default undefined
- `value`: Bindable: the value of the input. Depends on the `type` prop.
- `error`: Bindable: the message shown as the inline error. A caller sets it to put the input in error, and the input sets it itself when it refuses an entry. Cleared when the user edits the input.
- `validate`: Whether the `url` and `email` kinds judge an entry when it is committed: refuse one that is not a URL or an address with their own error, and store a usable one without its spaces. With `false` the caller judges the entry and every entry is stored as typed. @default true
- `commitOn`: When the text kinds take an entry in: `'change'` when it is committed, or `'input'` while typing. A single-line kind (`text`, `url`, `email`) then takes it on every keystroke, as typed and without the judgement `validate` asks for, which then waits for the commit. A textarea kind reports the text once typing has paused for `TEXTAREA_COMMIT_DELAY_MS`, at once when the field is committed, and before the input is destroyed, always to the `onChange` given when the text was typed: a handler that depends on route state binds its target in the function it passes. @default 'change'
- `errorTestId`: The test id of the inline error. @default 'input-error'
- `errorReason`: A word naming why the input is in error, written on the inline error as `data-reason`. Nothing is written without one.
- `onShadedBg`: Set to `true` if using the component on a dark (`base-300`) background, where the fields are filled with `base-100` instead of `base-200`. @default false
- `options`: The options to show for a `select` or `select-multiple` input, or the choices to rank for a `ranking` input.
- `ordered`: If `true`, the selected values of a `select-multiple` input keep their order, and each can be moved up or down. @default false
- `minItems`: The minimum number of rows for a `multiple-text` input, or the fewest choices to rank for a `ranking` input. @default 1
- `maxItems`: The maximum number of rows for a `multiple-text` input, the most options to select in a `select-multiple` input, or the most choices to rank for a `ranking` input. In a `select-multiple` input a sentence takes the combobox's place once the limit is reached, and the info line states a limit below the number of options.
- `min`, `max`: The least and the greatest value a `number` input takes. The info line states them, and an entry outside them is refused with an error.
- `warnUnmetConstraint`: Whether the sentence of a `ranking` input stating how many choices to rank is drawn in the warning colour while the number ranked is outside the bounds. @default false
- `rangeLabels`: The labels of the two ends of a `ranking` input, shown above and below the ranking when given and not blank.
- `maxFilesize`: The maximum file size for `image` inputs. @default `20 * 1024**2` (20MB)
- `multilingualInfo`: Additional info displayed below the input for multilingual input together with possible `info`. @default t('components.input.multilingualInfo')
- `accept`: The file types the `image` kind's file dialog offers. @default `'image/jpeg, image/png, image/gif'`
- `imageFit`: How the `image` kind's preview fits its square, `cover` or `contain`. @default `'cover'`
- `imageTools`: The tools the `image` kind offers for its image: `crop` to turn and crop it, `crop-background` to take its background away too. @default `undefined`, none
- `onImageEdited`: Called after `onChange` with what one of the image tools did to the image, unless every edit is taken back.
- `imageInfo`: The sentence on the `image` kind's size limit in its info line. @default `t('components.input.imageInfo', { maxFilesize })`
- `form`: The id of the form the `image` kind's file input belongs to; with `name`, the chosen file is posted as that form's field.
- Any valid attributes of the HTML element (`input` or `textarea`) used for the input, except in the case of `image`, whose hidden input takes `name` alone. For the `select` and `select-multiple` kinds, they reach the combobox's text input.

### Snippets

- `imageAction`: A control for the `image` kind's row, rendered after the button that opens the file dialog, as that button's sibling.
- `optionAction`: A control at the end of each selected row of a `select-multiple` input, before the row's own buttons, given the row's option.

### Functions

- `focus()`: Move focus to the control, or for a kind with several controls to its main one.
- `checkValidity()`: Whether the control of a kind that renders one control reports its entry valid, as the element's own `checkValidity()` does. `false` for a kind that renders no single control.

### Accessibility

- The info line has the id `{id}-info` and the inline error the id `{id}-error`. Every control of the input names the ones that are rendered in its `aria-describedby`, after any `aria-describedby` the caller passed.
- An entry the browser cannot read in the `number` or `date` kind is refused with its own error and reported as no change, as an invalid URL is.
- The inline error is put into an assertive live region that is always rendered, so that it is announced, and the control is `aria-invalid` while it is shown. An error that appears as focus leaves the control, such as one judged when the entry is committed with Tab, is shown at once and, if focus is elsewhere `ANNOUNCEMENT_DELAY_MS` later, repeated with the field's label in a polite region, which a screen reader reads after the control it has moved to.
- The `select` kind is the combobox of `Select`, named by the input's label: its list opens on focus, a click or an arrow key, the highlighted option is its `aria-activedescendant`, Enter chooses that option and Escape closes the list.
- Each locale's field of a multilingual kind, and its language label, carries `lang`. The language label is inside the field, above its text.
- The translation info of a multilingual kind, shown in the info line, has the id `{id}-translation-info`. Only the displayed locale's field names it in its `aria-describedby`, the first row's for a multi-text kind, and only while the translations are hidden.
- The field of the `number` kind is not written while the user steps or types its value, so that a screen reader reads each new value.
- For `select-multiple` and the multi-text kinds, see the Accessibility sections of `SelectMultiplePart` and `MultipleTextPart` in `./parts`.
- For `ranking`, see the Accessibility section of `RankingInput` in `#lib/components/ranking`. Its group is not marked `aria-required` or `aria-invalid`, which a group does not take: the `required` badge and the error, which describes every pool row, carry them.

### Callbacks

- `onChange`: Event handler triggered when the value changes with the new `value`.

### Usage

```tsx
<Input type="text" label="Name" placeholder="Enter your name" onChange={(v) => console.info(v)} />

<Input type="select-multiple" label="Favourite colours" ordered value={['c3', 'c1']} options={[
    { id: 'c1', label: 'Red' },
    { id: 'c2', label: 'Blue' },
    { id: 'c3', label: 'Green' },
  ]}
  onChange={(v) => console.info(v)}
  info="Select any number of colours in the order you prefer them." />
```

## Source

- Component: [apps/frontend/src/lib/components/input/Input.svelte](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/components/input/Input.svelte)
- Types: [apps/frontend/src/lib/components/input/Input.type.ts](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/components/input/Input.type.ts)
