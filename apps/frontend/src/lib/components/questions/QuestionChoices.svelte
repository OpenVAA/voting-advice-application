<!--
@component Display the buttons used for answering Likert and other single choice questions.

The buttons are rendered as `<input type="radio">` elements contained inside a `<fieldset>`. Consider passing an `aria-labelledby` pointing to the question or an `aria-label`.

The buttons for ordinal questions are by default displayed horizontally and with a line connecting them, while categorical ones are displayed vertically using a larger text size and without a line. These can be overridden by setting the relevant properties. The vertical layout should always be used for choices with long labels.

A horizontal scale of more than five choices is a vertical list on screens narrower than 576 px, where a label would be narrower than its longest word. Setting `variant` turns this off.

In answer mode, the radio buttons form a radiogroup named by the question. Their behaviour is as follows when using a pointer or touch device, or assistive technology such as VoiceOver:

1. Selecting an option triggers the `onChange` callback and then `onConfirm`
2. Clicking on the selected radio button triggers the `onReselect` callback and then `onConfirm`

Keyboard navigation works in the following way:

1. `Tab` focuses the whole radio group, and leaving it with `Tab` triggers no callback
2. The arrow keys, `Home` and `End` change the focused radio button and *select* it at the same time, triggering `onChange` (or `onReselect` when moving back to the initially selected option) but never `onConfirm`
3. `Space` or `Enter` selects the focused radio button if it is not yet selected, triggering `onChange`, and then triggers `onConfirm`

### Display mode

The same component can also be used to display the answers of the voter and another entity by setting `mode` to `'display'` and supplying `otherSelected` and `otherLabel`. In this case the buttons cannot be selected.

### Properties

- `question`: The question to answer or display. A `MultipleChoiceCategoricalQuestion` uses checkboxes, any other question radio buttons.
- `choices`: The choices to show, in place of the question's own. Required for a `BooleanQuestion`.
- `disabled`: Whether to disable all the buttons. @default `false`
- `mode`: The same component can be used both for answering the questions and displaying answers. @default `'answer'`
- `selectedId`: The initially selected key of the radio group.
- `selectedIds`: The initially selected keys in checkbox mode.
- `otherSelected`: The answer key of the entity in display mode.
- `otherSelectedIds`: The answer keys of the entity in display mode, in checkbox mode.
- `otherLabel`: The label for the entity's answer. Be sure to supply this if `otherSelected` is supplied.
- `showLine`:  Whether to show a line connecting the choices. @default `true` for ordinal questions, and `false` for categorical questions
- `onShadedBg`: Set to `true` if using the component on a dark (`base-300`) background. @default `false`
- `warnUnmetConstraint`: Whether the sentence stating how many choices a multiple-choice question takes is drawn in the warning colour while the number chosen is outside it. @default `false`
- `variant`: Defines the layout variant of the buttons. The `vertical` variant can be used for questions with longer labels. Applies at every screen width. @default `'horizontal'` for ordinal questions, on narrow screens only up to five choices, and `'vertical'` for categorical questions.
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
  otherSelected={candidateAnswer}
  otherLabel={entity.shortName} />
```
-->

<script lang="ts">
  import {
    getCustomData,
    getQuestionSelectionBounds,
    hasAuthoredSelectionBounds,
    isMultiChoiceCountValid
  } from '@openvaa/app-shared';
  import { isMultipleChoiceCategoricalQuestion, isObjectType, OBJECT_TYPE } from '@openvaa/data';
  import { untrack } from 'svelte';
  import { handleRadioGroupKeydown } from '#lib/components/input/radioGroupKeys.ts';
  import { getComponentContext } from '#lib/contexts/component/index.ts';
  import { cn, concatClass, idRefs } from '#lib/utils/components.ts';
  import type { Id } from '@openvaa/core';
  import type { QuestionChoicesProps } from './QuestionChoices.type';

  let {
    question,
    choices: explicitChoices = undefined,
    disabled = false,
    selectedId = undefined,
    selectedIds = undefined,
    otherSelected = undefined,
    otherSelectedIds = undefined,
    otherLabel = '',
    mode = 'answer',
    onShadedBg = false,
    showLine = undefined,
    variant = undefined,
    warnUnmetConstraint = false,
    onReselect = undefined,
    onChange = undefined,
    onConfirm = undefined,
    'aria-describedby': callerDescribedBy = undefined,
    ...restProps
  }: QuestionChoicesProps = $props();

  const uid = $props.id();
  /** The id of the sentence stating how many choices a multiple-choice question takes. */
  const constraintId = `${uid}-constraint`;
  /** The id of the legend, which names the radiogroup. */
  const legendId = `${uid}-legend`;

  ////////////////////////////////////////////////////////////////////
  // Display-mode styling
  ////////////////////////////////////////////////////////////////////

  /**
   * How a radio option that neither the voter nor the entity picked is drawn in `display` mode: a small dot on the connecting line. It is applied on top of the input's base classes, and `cn` lets these sizes and outline width replace the base ones.
   */
  const UNPICKED_RADIO = 'm-8 h-16 w-16 border-none bg-(--line-bg) outline-2';

  /** How a checkbox option that neither the voter nor the entity picked is drawn in `display` mode: the same dot, with square corners. */
  const UNPICKED_CHECKBOX = cn(UNPICKED_RADIO, 'rounded-sm');

  /** How the entity's answer is drawn in `display` mode when the voter did not pick it: a filled dot inside a ring. */
  const ENTITY_PICKED =
    'disabled:not-checked:border-neutral disabled:not-checked:bg-neutral disabled:not-checked:shadow-[inset_0_0_0_4px_var(--color-base-100)]';

  ////////////////////////////////////////////////////////////////////
  // Multi-select (checkbox) mode
  ////////////////////////////////////////////////////////////////////

  // Checkbox multi-select mode is used for a `MultipleChoiceCategoricalQuestion`, and radio buttons for every other question.
  let multiMode = $derived(isMultipleChoiceCategoricalQuestion(question));

  // For convenience. `explicitChoices` wins when provided (required for `BooleanQuestion`, which has no native `.choices`; caller synthesizes them).
  let choices = $derived(explicitChoices ?? ('choices' in question ? question.choices : undefined));
  let text = $derived(question.text);

  ////////////////////////////////////////////////////////////////////
  // Get contexts
  ////////////////////////////////////////////////////////////////////

  const { t } = getComponentContext();

  ////////////////////////////////////////////////////////////////////
  // Layout variants
  ////////////////////////////////////////////////////////////////////

  // The default is to show the line for ordinal and boolean questions and not for categorical ones.
  let doShowLine = $derived.by(() => {
    if (showLine !== undefined) return showLine;
    return (
      isObjectType(question, OBJECT_TYPE.SingleChoiceOrdinalQuestion) ||
      isObjectType(question, OBJECT_TYPE.BooleanQuestion)
    );
  });
  /** The most choices a default horizontal scale keeps side by side on a phone. */
  const MAX_CHOICES_IN_PHONE_ROW = 5;

  // The default layout for ordinal questions is horizontal, and vertical for categorical ones (both single- and multi-choice categorical).
  // `responsive` is a horizontal scale with too many choices for a phone: a vertical list below the `match-w-xl` breakpoint. There a seventh of the page is 76 px, which holds 'JOKSEENKIN' (72 px), the longest usual word. The breakpoint is in the classes, so the server's page has the right layout before hydration.
  let layout: 'horizontal' | 'vertical' | 'responsive' = $derived.by(() => {
    if (variant) return variant;
    if (
      isObjectType(question, OBJECT_TYPE.SingleChoiceCategoricalQuestion) ||
      isObjectType(question, OBJECT_TYPE.MultipleChoiceCategoricalQuestion) ||
      !!getCustomData(question).vertical
    )
      return 'vertical';
    return (choices?.length ?? 0) > MAX_CHOICES_IN_PHONE_ROW ? 'responsive' : 'horizontal';
  });

  // Vertical: the display labels in column 1 and the choices in column 2, one row each. Horizontal: the display labels in row 1 and the choices in row 2, one column each. `--choice` is the number of the choice a display label belongs to.
  const FIELDSET_CLASS = {
    vertical: 'gap-md auto-rows-fr',
    horizontal: 'auto-cols-fr grid-rows-[auto_max-content] gap-0',
    responsive:
      'gap-md auto-rows-fr match-w-xl:auto-cols-fr match-w-xl:auto-rows-auto match-w-xl:grid-rows-[auto_max-content] match-w-xl:gap-0'
  };
  const LABEL_CLASS = {
    vertical: 'col-start-2 min-w-[8rem] auto-cols-fr grid-flow-col grid-cols-[auto] items-center justify-items-start',
    horizontal: 'row-start-2 auto-rows-max grid-flow-row justify-items-center',
    responsive:
      'col-start-2 min-w-[8rem] auto-cols-fr grid-flow-col grid-cols-[auto] items-center justify-items-start match-w-xl:col-start-auto match-w-xl:row-start-2 match-w-xl:min-w-0 match-w-xl:auto-cols-auto match-w-xl:auto-rows-max match-w-xl:grid-flow-row match-w-xl:grid-cols-none match-w-xl:items-stretch match-w-xl:justify-items-center'
  };
  const DISPLAY_LABEL_CLASS = {
    vertical: 'col-start-1 row-start-(--choice) self-center pe-6 text-end',
    horizontal: 'col-start-(--choice) row-start-1 self-end pb-6 text-center',
    responsive:
      'col-start-1 row-start-(--choice) self-center pe-6 text-end match-w-xl:col-start-(--choice) match-w-xl:row-start-1 match-w-xl:self-end match-w-xl:pe-0 match-w-xl:pb-6 match-w-xl:text-center'
  };
  // The line joins the middles of the first and the last choice. `--line-gap` is the gap between the choices.
  const LINE_CLASS = {
    vertical:
      '[--line-gap:var(--spacing-md)] col-start-2 left-16 top-(--line-start) h-(--line-length) w-4 -translate-x-1/2',
    horizontal: '[--line-gap:0px] row-start-2 left-(--line-start) top-16 h-4 w-(--line-length) -translate-y-1/2',
    responsive:
      '[--line-gap:var(--spacing-md)] match-w-xl:[--line-gap:0px] col-start-2 left-16 top-(--line-start) h-(--line-length) w-4 -translate-x-1/2 match-w-xl:col-start-auto match-w-xl:row-start-2 match-w-xl:left-(--line-start) match-w-xl:top-16 match-w-xl:h-4 match-w-xl:w-(--line-length) match-w-xl:translate-x-0 match-w-xl:-translate-y-1/2'
  };
  let fieldsetClass = $derived(cn('relative grid w-full grid-flow-row', FIELDSET_CLASS[layout]));
  let labelClass = $derived(cn('gap-md grid', LABEL_CLASS[layout]));
  let displayLabelClass = $derived(cn('text-secondary text-xs font-normal uppercase', DISPLAY_LABEL_CLASS[layout]));
  // At rest the outline has the background's colour and hides the line that joins the choices beside the input. Under keyboard focus it is the focus ring, so it takes the text colour.
  const INPUT_OUTLINE = 'outline-4 outline-(--radio-bg) focus-visible:outline-2 focus-visible:outline-neutral';

  // Horizontal choices share the width, so on a phone a label may be narrower than its longest word. There the text is smaller and in lower case, and a word that still does not fit breaks instead of running into the next label. A five-point scale needs this up to the widths where 'SOMEWHAT' (68 px) and 'JOKSEENKIN' (72 px) fit a fifth of the page; a shorter scale, or a longer one that `variant` keeps horizontal, only on the narrowest phones.
  // A responsive scale has the vertical list's text on a phone, and the utilities of `small-label` from the breakpoint up.
  let optionLabelClass = $derived(
    {
      vertical: 'text-start',
      horizontal: cn(
        'small-label text-center wrap-anywhere',
        choices?.length === 5
          ? 'max-[410px]:text-[0.6875rem] max-[410px]:normal-case'
          : 'max-[360px]:text-[0.6875rem] max-[360px]:normal-case'
      ),
      responsive:
        'text-start match-w-xl:text-center match-w-xl:text-xs match-w-xl:font-normal match-w-xl:text-secondary match-w-xl:uppercase match-w-xl:wrap-anywhere'
    }[layout]
  );

  ////////////////////////////////////////////////////////////////////
  // Selecting choices
  ////////////////////////////////////////////////////////////////////

  /** Holds the currently selected value and is initialized with the value of `selectedId` */
  let selected: Id | null | undefined = $state(undefined);
  const inputs: Record<string, HTMLInputElement> = $state({});
  /** The value last passed to `onChange` or `onReselect`, so that a confirming key does not dispatch it again. */
  let lastDispatched: Id | null | undefined = undefined;
  // Only `selectedId` and the inputs are tracked, so that a selection made here is not reset before the caller stores it.
  $effect(() => {
    const id = selectedId;
    const element = id ? inputs[id] : undefined;
    untrack(() => {
      selected = id;
      lastDispatched = undefined;
    });
    // We need to explicitly set the selected value, because group binding does not consistently update the input states themeselves
    if (element) element.checked = true;
  });

  ////////////////////////////////////////////////////////////////////
  // Multi-select checkbox state + change dispatch
  ////////////////////////////////////////////////////////////////////

  /**
   * Holds the currently selected `Id`s in checkbox multi-select mode. Seeded per question identity: the effect tracks `question.id` (Q→Q re-seed) and reads the `selectedIds` prop UNTRACKED. The prop is deliberately NOT live-tracked — when the voter layout deletes an invalid in-progress answer (gate), the `selectedIds` prop transitions to null and a live-tracking sync would wipe the voter's checked boxes mid-interaction (the boxes render from `selectedMulti.includes(id)`). Q→Q re-seeding is preserved via the `question.id` key; explicit deletes clear via the layout's delete-epoch remount. Mirrors OpinionQuestionInput.svelte's question-keyed untrack seed.
   */
  let selectedMulti: Array<Id> = $state([]);
  $effect(() => {
    void question.id;
    untrack(() => {
      selectedMulti = Array.isArray(selectedIds) ? [...selectedIds] : [];
    });
  });

  /**
   * Toggle a checkbox choice and dispatch the full selection as an array of choice `Id`s. Labels play no role in the value. Over-selection beyond `maxSelections` stays physically possible and surfaces as invalidity in the callers — we never disable unchecked boxes here.
   */
  function handleToggle(id: Id): void {
    if (disabled || mode !== 'answer') return;
    const next = selectedMulti.includes(id) ? selectedMulti.filter((x) => x !== id) : [...selectedMulti, id];
    selectedMulti = next;
    onChange?.({ question, value: [...next] });
  }

  /**
   * The min/max selection constraints for the helper text. Returns `undefined` when neither `minSelections` nor `maxSelections` is authored.
   * The bounds come from `getQuestionSelectionBounds`, the same derivation the saveability gate uses, so the helper text cannot advertise a floor the gate refuses to accept.
   */
  let multiConstraints = $derived(
    isMultipleChoiceCategoricalQuestion(question) && hasAuthoredSelectionBounds(question)
      ? getQuestionSelectionBounds(question)
      : undefined
  );

  /** Whether the constraint sentence is rendered. */
  const showConstraint = $derived(mode === 'answer' && !!multiConstraints);

  /** Whether the number chosen is outside the constraint, drawn in the warning colour where `warnUnmetConstraint` asks for it. */
  const constraintUnmet = $derived(
    warnUnmetConstraint &&
      showConstraint &&
      isMultipleChoiceCategoricalQuestion(question) &&
      !isMultiChoiceCountValid(question, selectedMulti.length)
  );

  /** The fieldset's description: the caller's, then the constraint sentence while it is rendered. */
  const describedBy = $derived(idRefs(callerDescribedBy, showConstraint ? constraintId : undefined));

  /** The radios' shared name, which `handleRadioGroupKeydown` finds them by. */
  let radioName = $derived(`questionChoices-${question.id}`);

  /** Whether the choices are an answerable radiogroup. */
  let isRadioGroup = $derived(mode === 'answer' && !multiMode);

  // To behave correctly for mouse, touch and keyboard users on different browsers, we listen to several events. The radio inputs' events are fired in this order:
  //
  // 1. `keydown` (keyboard only) or `pointerdown` (mouse/touch only; Chrome also fires this when `disabled`)
  // 2. `pointerup`: mouse/touch only (Chrome also fires this when `disabled`)
  // 3. `click`: both mouse/touch and keyboard users (`Space` checks the radio through a click), but Safari does not fire this if the `<label>` is clicked even though that selects the radio button
  // 4. `change`: the group value is only updated at this point
  // 5. `keyup`: keyboard only
  //
  // The behaviour is therefore implemented as follows:
  //
  // 1. Listen to `keydown` on the `<fieldset>`: the arrow keys, `Home` and `End` move to a radio and select it through `handleRadioGroupKeydown`, which dispatches `change`/`reselect` but not `confirm`; `Enter` selects the focused radio the same way
  // 2. Listen to `click` events of the `<label>`
  //    - If the click belongs to a press of `Space`, do nothing, because the `keyup` handler covers it
  //    - Otherwise dispatch `change`/`reselect` using the value passed to the event handler, because the radio group's value is not yet updated, and then `confirm`. The source is then a mouse, touch or assistive technology: VoiceOver and other tools send a bare click, with no pointer type, a zero `detail` and no key events, so none of these may be required of a click
  //    - A click on the label's text is followed by a second one on the radio in the same task, which is ignored
  // 3. Listen to `keyup` events of the `<input>` elements: on `Space` or `Enter`, dispatch `change`/`reselect` unless the value was already dispatched, and then `confirm`

  /** Whether `Space` is being pressed on a radio, which makes the browser click it. */
  let spacePressed = false;
  /** The option whose click was already handled in the current task. */
  let clickedId: Id | undefined = undefined;

  /** Whether the key is `Space`, under either of its names. Control-Option-Space is not: it is VoiceOver's own command, which ends in a click. */
  function isSpace({ key, ctrlKey, altKey }: KeyboardEvent): boolean {
    return (key === ' ' || key === 'Spacebar') && !(ctrlKey && altKey);
  }

  /**
   * Select a radio chosen with the keyboard and dispatch the change.
   */
  function handleKeydown(event: KeyboardEvent): void {
    if (disabled || !isRadioGroup) return;
    if (isSpace(event)) spacePressed = true;
    handleRadioGroupKeydown(event, radioName, (radio) => {
      selected = radio.value;
      radio.checked = true;
      triggerCallback(radio.value);
    });
  }

  /**
   * Select and confirm the option on a click, whether from a pointer or from assistive technology. The click of a `Space` press is left to the key handlers.
   */
  function handleClick(value: Id): void {
    if (disabled || spacePressed || clickedId === value) return;
    clickedId = value;
    setTimeout(() => (clickedId = undefined));
    triggerCallback(value);
    onConfirm?.({ question, value });
  }

  /**
   * Select the option, if it is not yet selected, and confirm it when the user presses the space or enter key in the radio group.
   */
  function handleKeyUp(event: KeyboardEvent, value: Id) {
    // The browser's click may follow the `keyup`, in the same task.
    if (isSpace(event)) setTimeout(() => (spacePressed = false));
    if (disabled) return;
    if (isSpace(event) || event.key === 'Enter') {
      selected = value;
      if (value != selectedId && value !== lastDispatched) triggerCallback(value);
      onConfirm?.({ question, value });
    }
  }

  ////////////////////////////////////////////////////////////////////
  // Callbacks
  ////////////////////////////////////////////////////////////////////

  /**
   * Trigger a callback depending on either the value passed or the radio group's value if no value is supplied.
   *
   * NB. The event will only be dispatched if a valid value is either supplied or selected in the radio group.
   *
   * @param value - Optional value that overrides the current value of the radio group. This should be passed when invoking this function from the `click` event handler, because it is fired before the radio group's value is updated. @default undefined
   */
  function triggerCallback(value?: Id | null): void {
    // Use the selected value if no value is supplied
    value ??= selected;
    // Only dispatch the event if the value is defined
    if (value == null) return;
    const details = { question, value };
    lastDispatched = value;
    if (selectedId != null && value == selectedId) {
      onReselect?.(details);
    } else {
      onChange?.(details);
    }
  }
</script>

<!-- svelte-warning: accepted — the keydown handler serves the arrow keys of the radios inside, whose events bubble to the fieldset; the radios stay the interactive elements. -->
<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<fieldset
  onkeydown={handleKeydown}
  onfocusout={() => (spacePressed = false)}
  role={isRadioGroup ? 'radiogroup' : undefined}
  aria-labelledby={isRadioGroup ? legendId : undefined}
  style:--radio-bg={onShadedBg ? 'var(--color-base-200)' : 'var(--color-base-100)'}
  style:--line-bg={onShadedBg ? 'var(--color-base-100)' : 'var(--color-base-200)'}
  style:--num-choices={choices?.length ?? 0}
  data-testid="question-choices"
  aria-describedby={describedBy}
  {...concatClass(restProps, fieldsetClass)}>
  <!-- Add a label for screen readers -->
  <legend id={legendId} class="sr-only">{text}</legend>

  <!-- The line behind the choices -->
  {#if doShowLine}
    <div
      aria-hidden="true"
      class={cn('absolute bg-(--line-bg)', LINE_CLASS[layout])}
      style:--line-start="calc((100% - var(--line-gap) * (var(--num-choices) - 1)) / var(--num-choices) / 2)"
      style:--line-length="calc(100% - 2 * var(--line-start))"
      data-testid="question-choices-line">
    </div>
  {/if}

  <!-- The choice buttons -->
  {#each choices ?? [] as { id, label }, i}
    {#if multiMode}
      <!-- Checkbox multi-select mode (MultipleChoiceCategoricalQuestion) -->
      {@const voterSelected = selectedIds?.includes(id) ?? false}
      {@const entitySelected = otherSelectedIds?.includes(id) ?? false}
      {@const hasAnySelection = (selectedIds?.length ?? 0) > 0 || (otherSelectedIds?.length ?? 0) > 0}
      <!-- NB. deliberately NOT the same predicate as the `sr-only` one below, which additionally
           requires that SOMETHING is selected. With nothing selected the labels stay visible but every
           option is still drawn as a dot. -->
      {@const unpicked = mode === 'display' && !voterSelected && !entitySelected}

      <!-- The voter's and entity's answers in `display` mode -->
      {#if mode === 'display'}
        {@const style = `--choice: ${i + 1};`}
        {#if voterSelected && entitySelected}
          <div class={displayLabelClass} {style} data-testid="question-choice-answerer">
            {t('questions.answers.yourAndOtherAnswer', { other: otherLabel })}
          </div>
        {:else if voterSelected}
          <div class={displayLabelClass} {style} data-testid="question-choice-answerer">
            {t('questions.answers.yourAnswer')}
          </div>
        {:else if entitySelected}
          <div class={displayLabelClass} {style} data-testid="question-choice-answerer">{otherLabel}</div>
        {/if}
      {/if}

      <!-- The checkbox. The `<label>` widens the click target; a checkbox's
           native change event handles both pointer and keyboard toggles, so no
           custom keydown/focusout plumbing is needed (unlike the radio group). -->
      <label class={labelClass}>
        <input
          type="checkbox"
          class={cn(
            'checkbox-primary checkbox border-lg relative h-32 w-32 disabled:opacity-100',
            INPUT_OUTLINE,
            unpicked && UNPICKED_CHECKBOX,
            entitySelected && ENTITY_PICKED
          )}
          name="questionChoices-{question.id}"
          disabled={mode !== 'answer'}
          value={id}
          data-testid="question-choice"
          checked={selectedMulti.includes(id)}
          onchange={() => handleToggle(id)} />

        <!-- A test id marker for the entity's answer in display mode. -->
        {#if entitySelected}
          <span data-testid="entity-selected-answer" class="sr-only">entity-selected</span>
        {/if}

        <div
          class:sr-only={mode === 'display' && hasAnySelection && !voterSelected && !entitySelected}
          class={optionLabelClass}>
          {label}
        </div>
      </label>
    {:else}
      <!-- NB. deliberately NOT the same predicate as the `sr-only` one below, which additionally
           requires that SOMETHING is selected. With nothing selected the labels stay visible but every
           option is still drawn as a dot. -->
      {@const unpicked = mode === 'display' && selectedId != id && otherSelected != id}

      <!-- The voter's and entity's answers in `display` mode -->
      {#if mode === 'display'}
        {@const style = `--choice: ${i + 1};`}
        {#if selectedId == id && otherSelected == id}
          <div class={displayLabelClass} {style} data-testid="question-choice-answerer">
            {t('questions.answers.yourAndOtherAnswer', { other: otherLabel })}
          </div>
        {:else if selectedId == id}
          <div class={displayLabelClass} {style} data-testid="question-choice-answerer">
            {t('questions.answers.yourAnswer')}
          </div>
        {:else if otherSelected == id}
          <div class={displayLabelClass} {style} data-testid="question-choice-answerer">{otherLabel}</div>
        {/if}
      {/if}

      <!-- The button -->
      <!-- svelte-warning: accepted — the label wraps the interactive radio, and its click listener only widens the click target to the whole label. -->
      <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
      <label class={labelClass} onclick={() => handleClick(id)}>
        <!-- bind: keep — $state target for bind:this; inputs is $state({}) per the declaration above; two-way DOM radio group bind:group={selected}, selected is $state. Directive order is immaterial for these shapes under Svelte 5 semantics. -->
        <input
          type="radio"
          class={cn(
            'radio-primary radio border-lg bg-base-100 relative h-32 w-32 disabled:opacity-100',
            INPUT_OUTLINE,
            unpicked && UNPICKED_RADIO,
            otherSelected == id && ENTITY_PICKED
          )}
          name={radioName}
          disabled={mode !== 'answer'}
          value={id}
          data-testid="question-choice"
          bind:this={inputs[id]}
          bind:group={selected}
          onkeyup={(e) => handleKeyUp(e, id)} />

        <!--
          A test id marker for the entity's answer in display mode. It is a separate sr-only element because the input already carries `data-testid="question-choice"` and an element can have only one `data-testid`.
        -->
        {#if otherSelected == id}
          <span data-testid="entity-selected-answer" class="sr-only">entity-selected</span>
        {/if}

        <!-- The text label. If we are displaying answers, we only show the label when it's in use to reduce clutter. We do show the answer also, when none are selected, because it would look weird otherwise. Due to Aria concerns we always show it to screenreaders. -->
        <div
          class:sr-only={mode === 'display' && (selectedId || otherSelected) && selectedId != id && otherSelected != id}
          class={optionLabelClass}>
          {label}
        </div>
      </label>
    {/if}
  {/each}
</fieldset>

<!-- Multi-select constraint helper text. Rendered outside the grid
     `<fieldset>` so it does not create a stray grid cell. -->
{#if showConstraint && multiConstraints}
  <p
    id={constraintId}
    class="small-label mt-md text-center {constraintUnmet ? 'text-warning' : 'text-secondary'}"
    data-unmet={constraintUnmet ? 'true' : undefined}
    data-testid="question-choice-helper">
    {multiConstraints.effectiveMin === multiConstraints.effectiveMax
      ? t('questions.multiChoice.selectExact', { count: multiConstraints.effectiveMax })
      : t('questions.multiChoice.selectRange', {
          min: multiConstraints.effectiveMin,
          max: multiConstraints.effectiveMax
        })}
  </p>
{/if}
