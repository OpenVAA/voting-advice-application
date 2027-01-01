<!--
@component Display the buttons used for answering Likert and other single choice questions.

The buttons are rendered as `<input type="radio">` elements contained inside a `<fieldset>`. The group is named by its visually hidden legend, the question's text; pass `aria-labelledby` to name it by a visible element instead.

The buttons for ordinal questions are by default displayed horizontally and with a line connecting them, while categorical ones are displayed vertically using a larger text size and without a line. These can be overridden by setting the relevant properties. The vertical layout should always be used for choices with long labels.

A horizontal scale of more than five choices is a vertical list where the component is narrower than 33rem, whatever the width of the screen, because a label would be narrower than its longest word. Setting `variant` turns this off.

In answer mode, the radio buttons form a radiogroup named by the question. Their behaviour is as follows when using a pointer or touch device, or assistive technology such as VoiceOver:

1. Selecting an option triggers the `onChange` callback and then `onConfirm`
2. Clicking on the selected radio button triggers the `onReselect` callback and then `onConfirm`

Keyboard navigation works in the following way:

1. `Tab` focuses the whole radio group, and leaving it with `Tab` triggers no callback
2. The arrow keys, `Home` and `End` change the focused radio button and *select* it at the same time, triggering `onChange` (or `onReselect` when moving back to the initially selected option) but never `onConfirm`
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
- `showLine`:  Whether to show a line connecting the choices. @default `true` for ordinal questions, and `false` for categorical questions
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
-->

<script lang="ts">
  import { getQuestionSelectionBounds, hasAuthoredSelectionBounds, isMultiChoiceCountValid } from '@openvaa/app-shared';
  import { isMultipleChoiceCategoricalQuestion, isObjectType, OBJECT_TYPE } from '@openvaa/data';
  import { untrack } from 'svelte';
  import { handleRadioGroupKeydown } from '#lib/components/input/radioGroupKeys.ts';
  import { getComponentContext } from '#lib/contexts/component/index.ts';
  import { cn, concatClass, idRefs } from '#lib/utils/components.ts';
  import { choicesLayout } from '#lib/utils/questions/index.ts';
  import AnswerMarker from './AnswerMarker.svelte';
  import type { Id } from '@openvaa/core';
  import type { QuestionChoicesProps } from './QuestionChoices.type';

  let {
    question,
    choices: explicitChoices = undefined,
    disabled = false,
    selectedId = undefined,
    selectedIds = undefined,
    compare = undefined,
    mode = 'answer',
    size = 'default',
    showNames = true,
    background = 'base-100',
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
   * How a radio option that nobody picked is drawn when `subtle`: a small dot on the connecting line. It is applied on top of the input's base classes, and `cn` lets these sizes and outline width replace the base ones.
   */
  const UNPICKED_RADIO = 'm-8 h-16 w-16 border-none bg-(--line-bg) outline-2';

  /** How a checkbox option that nobody picked is drawn when `subtle`: the same dot, with square corners. */
  const UNPICKED_CHECKBOX = cn(UNPICKED_RADIO, 'rounded-sm');

  /** How an unpicked option that can be picked is drawn when `subtle`: an open circle in place of the dot, filled under the pointer. It is white inside and out on any background, so on a shaded one it joins the white line. */
  const PICKABLE =
    'border-lg border-solid border-secondary bg-base-100 outline-base-100 group-hover/choice:border-primary group-hover/choice:bg-primary';

  const compared = $derived(!!compare?.length);
  /** Whether the unpicked choices are drawn small, so that the answers stand out. */
  const subtle = $derived(mode === 'display' || compared || size === 'compact');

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
  // `responsive` is a vertical list until the component is 33rem wide. A seventh of that is about 76 px, which holds 'JOKSEENKIN' (72 px), the longest usual word. The width is in the classes, so the server's page has the right layout before hydration.
  const layout = $derived.by(() => {
    const wanted = variant ?? choicesLayout(question);
    return wanted === 'responsive' && compared ? 'vertical' : wanted;
  });

  // Vertical: the display labels in column 1 and the choices in column 2, one row each. Horizontal: the display labels in row 1 and the choices in row 2, one column each. `--choice` is the number of the choice a display label belongs to.
  const FIELDSET_CLASS = {
    vertical: 'gap-md auto-rows-fr',
    horizontal: 'auto-cols-fr grid-rows-[auto_max-content] gap-0',
    responsive:
      'gap-md auto-rows-fr @choices:auto-cols-fr @choices:auto-rows-auto @choices:grid-rows-[auto_max-content] @choices:gap-0'
  };
  const LABEL_CLASS = {
    vertical: 'col-start-2 min-w-[8rem] auto-cols-fr grid-flow-col grid-cols-[auto] items-center justify-items-start',
    horizontal: 'row-start-2 auto-rows-max grid-flow-row justify-items-center',
    responsive:
      'col-start-2 min-w-[8rem] auto-cols-fr grid-flow-col grid-cols-[auto] items-center justify-items-start @choices:col-start-auto @choices:row-start-2 @choices:min-w-0 @choices:auto-cols-auto @choices:auto-rows-max @choices:grid-flow-row @choices:grid-cols-none @choices:items-stretch @choices:justify-items-center'
  };
  const DISPLAY_LABEL_CLASS = {
    vertical: 'col-start-1 row-start-(--choice) self-center pe-6 text-end',
    horizontal: 'col-start-(--choice) row-start-1 self-end pb-6 text-center',
    responsive:
      'col-start-1 row-start-(--choice) self-center pe-6 text-end @choices:col-start-(--choice) @choices:row-start-1 @choices:self-end @choices:pe-0 @choices:pb-6 @choices:text-center'
  };
  // The line joins the middles of the first and the last choice. `--line-gap` is the gap between the choices.
  const LINE_CLASS = {
    vertical: '[--line-gap:var(--spacing-md)] col-start-2 start-14 top-(--line-start) h-(--line-length) w-4',
    horizontal: '[--line-gap:0px] row-start-2 start-(--line-start) top-16 h-4 w-(--line-length) -translate-y-1/2',
    responsive:
      '[--line-gap:var(--spacing-md)] @choices:[--line-gap:0px] col-start-2 start-14 top-(--line-start) h-(--line-length) w-4 @choices:col-start-auto @choices:row-start-2 @choices:start-(--line-start) @choices:top-16 @choices:h-4 @choices:w-(--line-length) @choices:-translate-y-1/2'
  };
  // Compared answers. Side by side: the names have a row of their own below the markers, whose number differs by choice. In a list: the markers in columns 1 and 2, the choice in column 2 and its name in column 3.
  const COMPARED_FIELDSET_CLASS = {
    vertical: 'gap-y-md auto-rows-fr grid-cols-[minmax(0,2fr)_2rem_minmax(0,3fr)]',
    horizontal: 'auto-cols-fr grid-rows-[auto_max-content_max-content] gap-0'
  };
  const COMPARED_LABEL_CLASS = {
    vertical: 'col-span-full grid-cols-subgrid items-center',
    horizontal: 'gap-y-md row-start-2 row-span-2 grid-rows-subgrid justify-items-center'
  };
  // The marker over a choice that the voter did not pick hides it, and so shows the keyboard focus for it
  const MARKER_FOCUS_CLASS =
    'group-has-[input:focus-visible]/choice:outline-2 group-has-[input:focus-visible]/choice:outline-offset-2 group-has-[input:focus-visible]/choice:outline-neutral';
  const MARKERS_CLASS = {
    vertical: 'col-start-1 col-span-2 row-start-1 flex-row-reverse items-center',
    horizontal: 'col-start-1 row-start-1 flex-col items-center self-start'
  };
  /** Moves the markers past the voter's own choice. */
  const MARKERS_BESIDE_OWN_CLASS = { vertical: 'pe-[2.1875rem]', horizontal: 'pt-[2.1875rem]' };

  const comparedLayout = $derived(layout === 'horizontal' ? 'horizontal' : 'vertical');
  const namesHidden = $derived(!showNames && layout === 'horizontal');

  let fieldsetClass = $derived(
    cn(
      'relative grid w-full grid-flow-row',
      compared ? COMPARED_FIELDSET_CLASS[comparedLayout] : FIELDSET_CLASS[layout]
    )
  );
  let labelClass = $derived(
    cn(
      'group/choice grid',
      compared && !namesHidden ? COMPARED_LABEL_CLASS[comparedLayout] : ['gap-md', LABEL_CLASS[layout]],
      // Without a name below it, the choice alone is a small target.
      namesHidden && 'min-h-touch -my-6 py-6'
    )
  );
  let displayLabelClass = $derived(
    compared ? 'sr-only' : cn('text-secondary text-xs font-normal uppercase', DISPLAY_LABEL_CLASS[layout])
  );
  let inputPlaceClass = $derived(
    compared && (comparedLayout === 'vertical' ? 'col-start-2 row-start-1' : 'col-start-1 row-start-1')
  );
  // At rest the outline has the background's colour and hides the line that joins the choices beside the input. Under keyboard focus it is the focus ring, so it takes the text colour.
  const INPUT_OUTLINE = 'outline-4 outline-(--radio-bg) focus-visible:outline-2 focus-visible:outline-neutral';

  // Horizontal choices share the width, so on a phone a label may be narrower than its longest word. There the text is smaller and in lower case, and a word that still does not fit breaks instead of running into the next label. A five-point scale needs this up to the widths where 'SOMEWHAT' (68 px) and 'JOKSEENKIN' (72 px) fit a fifth of the page; a shorter scale, or a longer one that `variant` keeps horizontal, only on the narrowest phones.
  // A compared scale stands among scales whose shared names are not in capitals.
  // A responsive scale has the vertical list's text on a phone, and the utilities of `small-label` from the breakpoint up.
  let optionLabelClass = $derived([
    compared && (comparedLayout === 'vertical' ? 'col-start-3 ps-md' : 'row-start-2'),
    size === 'compact' && 'text-sm',
    {
      vertical: 'text-start',
      horizontal: cn(
        'small-label text-center wrap-anywhere hyphens-label',
        compared && 'normal-case',
        choices?.length === 5
          ? 'max-[410px]:text-[0.6875rem] max-[410px]:normal-case'
          : 'max-[360px]:text-[0.6875rem] max-[360px]:normal-case'
      ),
      responsive:
        'text-start @choices:text-center @choices:text-xs @choices:font-normal @choices:text-secondary @choices:uppercase @choices:wrap-anywhere @choices:hyphens-label'
    }[layout]
  ]);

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

  /** The name of the inputs, which `handleRadioGroupKeydown` finds them by. It is this component's own: of all the radios on the page with the same name, the browser lets one be checked. */
  const inputName = $derived(`${uid}-questionChoices-${question.id}`);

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
    handleRadioGroupKeydown(event, inputName, (radio) => {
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
  // Who picked what
  ////////////////////////////////////////////////////////////////////

  /** Whether the voter's own answer has the choice. */
  function isOwn(id: Id): boolean {
    if (multiMode) return mode === 'display' ? !!selectedIds?.includes(id) : selectedMulti.includes(id);
    return (mode === 'display' ? selectedId : selected) == id;
  }

  /** The others who picked the choice. */
  function othersAt(id: Id): NonNullable<typeof compare> {
    return compare?.filter(({ selectedIds: ids }) => ids.includes(id)) ?? [];
  }

  /** Whether there is an answer in `display` mode, which leaves the names of the other choices to assistive technology alone. */
  const hasOwnAnswer = $derived(multiMode ? !!selectedIds?.length : !!selectedId);

  function isNameHidden(id: Id): boolean {
    return namesHidden || (mode === 'display' && !compared && hasOwnAnswer && !isOwn(id));
  }

  ////////////////////////////////////////////////////////////////////
  // Callbacks
  ////////////////////////////////////////////////////////////////////

  /**
   * Dispatch `onReselect` when `value` is the saved answer, otherwise `onChange`.
   */
  function triggerCallback(value: Id): void {
    const details = { question, value };
    lastDispatched = value;
    if (selectedId != null && value == selectedId) {
      onReselect?.(details);
    } else {
      onChange?.(details);
    }
  }
</script>

<!-- Whose answer the choice at `index` is: the voter's own, others' or both. It describes the choice. In answer mode the voter knows their own. -->
{#snippet answerer(id: Id, index: number)}
  {@const own = mode === 'display' && isOwn(id)}
  {@const others = othersAt(id)
    .map(({ entity }) => entity.name)
    .join(', ')}
  {#if own || others}
    <div id="{uid}-answerer-{index}" class={displayLabelClass} style:--choice={index + 1}>
      {own && others
        ? t('questions.answers.yourAndOtherAnswer', { other: others })
        : own
          ? t('questions.answers.yourAnswer')
          : others}
    </div>
  {/if}
{/snippet}

<!-- The markers stand inside the choice's label, so that a press on one picks the choice under it. -->
{#snippet markers(id: Id)}
  {@const others = othersAt(id)}
  {#if others.length}
    <span
      class={cn(
        'z-1 flex min-w-0 gap-[0.1875rem]',
        MARKERS_CLASS[comparedLayout],
        isOwn(id) && MARKERS_BESIDE_OWN_CLASS[comparedLayout]
      )}>
      {#each others as other, i (i)}
        <!-- Those in a row overlap when there is no room for all -->
        <span class="flex min-w-0 shrink justify-end">
          <AnswerMarker
            answerer={other}
            class={i === 0 && !isOwn(id) ? MARKER_FOCUS_CLASS : undefined}
            data-testid="entity-selected-answer" />
        </span>
      {/each}
    </span>
  {/if}
{/snippet}

<!-- The container whose width decides a responsive layout -->
<div class="@container w-full">
  <!-- svelte-warning: accepted — the keydown handler serves the arrow keys of the radios inside, whose events bubble to the fieldset; the radios stay the interactive elements. -->
  <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
  <fieldset
    onkeydown={handleKeydown}
    onfocusout={() => (spacePressed = false)}
    role={isRadioGroup ? 'radiogroup' : undefined}
    aria-labelledby={isRadioGroup ? legendId : undefined}
    style:--radio-bg="var(--color-{background})"
    style:--line-bg="var(--color-{background === 'base-100' ? 'base-200' : 'base-100'})"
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
      {@const unpicked = subtle && !isOwn(id)}
      {@const hasAnswerer = !!othersAt(id).length || (mode === 'display' && isOwn(id))}
      {@const describedByAnswerer = hasAnswerer ? `${uid}-answerer-${i}` : undefined}

      {#if mode === 'display' || compared}
        {@render answerer(id, i)}
      {/if}

      {#if multiMode}
        <!-- The `<label>` widens the click target. A checkbox's native change event handles both pointer and keyboard toggles, so none of the radio group's event handling is needed. -->
        <label class={labelClass}>
          <input
            type="checkbox"
            class={cn(
              'checkbox-primary checkbox border-lg relative h-32 w-32 disabled:opacity-100',
              INPUT_OUTLINE,
              inputPlaceClass,
              unpicked && UNPICKED_CHECKBOX,
              unpicked && mode === 'answer' && PICKABLE
            )}
            name={inputName}
            disabled={mode !== 'answer'}
            value={id}
            data-testid="question-choice"
            checked={selectedMulti.includes(id)}
            aria-describedby={describedByAnswerer}
            onchange={() => handleToggle(id)} />
          {@render markers(id)}
          <div class={[isNameHidden(id) ? 'sr-only' : optionLabelClass]}>{label}</div>
        </label>
      {:else}
        <!-- svelte-warning: accepted — the label wraps the interactive radio, and its click listener only widens the click target to the whole label. -->
        <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
        <label class={labelClass} onclick={() => handleClick(id)}>
          <!-- bind: keep — $state target for bind:this; inputs is $state({}) per the declaration above; two-way DOM radio group bind:group={selected}, selected is $state. Directive order is immaterial for these shapes under Svelte 5 semantics. -->
          <input
            type="radio"
            class={cn(
              'radio-primary radio border-lg bg-base-100 relative h-32 w-32 disabled:opacity-100',
              INPUT_OUTLINE,
              inputPlaceClass,
              unpicked && UNPICKED_RADIO,
              unpicked && mode === 'answer' && PICKABLE
            )}
            name={inputName}
            disabled={mode !== 'answer'}
            value={id}
            data-testid="question-choice"
            bind:this={inputs[id]}
            bind:group={selected}
            aria-describedby={describedByAnswerer}
            onkeyup={(e) => handleKeyUp(e, id)} />
          {@render markers(id)}
          <!-- In display mode only the picked choice's name is visible, unless there is none or the answers are compared. Assistive technology always hears them all. -->
          <div class={[isNameHidden(id) ? 'sr-only' : optionLabelClass]}>{label}</div>
        </label>
      {/if}
    {/each}
  </fieldset>
</div>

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
