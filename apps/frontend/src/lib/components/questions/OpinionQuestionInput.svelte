<!--
@component Display an opinion `Question`'s answering input. Shows an error if the question is of an unsupported type.

NB. The layout differs from the `QuestionInput` component, which is used for info questions.

A preference-order question renders `RankingInput` with its choices and effective bounds, centred, and passes it `onShadedBg`. In answer mode the input keeps its in-progress ranking per question, so a parent that clears an incomplete answer does not take the picks with it. In display mode both rankings are shown side by side with `RankingCompare` when `answer` and `otherAnswer` both hold one, and otherwise the one there is with `RankingDisplay`. When `otherLabel` is given, that one ranking is headed by whose it is: `questions.answers.yourAnswer` for `answer`, `otherLabel` for `otherAnswer`.

### Properties

- `question`: The opinion `Question` for which to show the input. Not reactive.
- `answer`: The `Answer` object to the question. Not reactive.
- `mode`: The same component can be used both for answering the questions and displaying answers. @default `'answer'`
- `otherAnswer`:The `Answer` of the other entity in `display` mode. @default undefined
- `otherLabel`: The label for the entity's answer. Be sure to supply this if `otherSelected` is supplied.
- `valid`: Bindable: whether the current selection is a saveable answer. The multiple-choice and ranking branches compute it with `isMultiChoiceCountValid` from `@openvaa/app-shared`, which checks the number chosen against the question's effective bounds, and assign it synchronously before the bubbled `onChange`. Every other type leaves it `true`. @default `true`
- `onConfirm`: Called with the question when a single-choice or boolean answer is confirmed by a pointer selection, `Enter` or `Space`; never by the arrow keys or by the other input types. @default undefined
- `fillingInfo`: Instructions for filling in the answer, shown below the input of every supported type in answer mode only, and named as a description of the control or the group. Pass it only where a contestant answers, such as a question's `customData.fillingInfo`. @default undefined
- `warnUnmetConstraint`: Whether a multiple-choice question's sentence stating how many choices it takes, or a ranking question's sentence stating how many choices to rank, is drawn in the warning colour while the number chosen is outside it. @default `false`
- Any properties of `QuestionInput`.

### Bindable functions

- `focus`: Moves focus to the ranking input of a preference-order question in answer mode, as its own `focus` does: to the first unranked choice, else to the first enabled control of the first ranked row. Does nothing for other types or in display mode.

### Usage

```tsx
<OpinionQuestionInput
  {question}
  answer={answers.answers[question.id]}
  onChange={answerQuestion} />
<OpinionQuestionInput
  {question}
  mode="display"
  answer={answers.answers[question.id]}
  otherAnswer={entity.getAnswer(question)}
  otherLabel={entity.shortName} />
```
-->

<script lang="ts">
  import { getCustomData, isMultiChoiceCountValid, log } from '@openvaa/app-shared';
  import {
    isBooleanQuestion,
    isMultipleChoiceCategoricalQuestion,
    isNumberQuestion,
    isPreferenceOrderQuestion,
    isSingleChoiceQuestion
  } from '@openvaa/data';
  import { untrack } from 'svelte';
  import { RankingCompare, RankingDisplay, RankingInput } from '#lib/components/ranking/index.ts';
  import { getComponentContext } from '#lib/contexts/component/index.ts';
  import { cn, idRefs } from '#lib/utils/components.ts';
  import NumberScaleInput from './NumberScaleInput.svelte';
  import QuestionChoices from './QuestionChoices.svelte';
  import ErrorMessage from '../errorMessage/ErrorMessage.svelte';
  import type { Id } from '@openvaa/core';
  import type { Choice } from '@openvaa/data';
  import type { OpinionQuestionInputProps } from './OpinionQuestionInput.type';

  let {
    question,
    mode = 'answer',
    answer = undefined,
    otherAnswer = undefined,
    otherLabel = undefined,
    valid = $bindable(true),
    warnUnmetConstraint = false,
    fillingInfo,
    onChange,
    onConfirm = undefined,
    ...restProps
  }: OpinionQuestionInputProps = $props();

  ////////////////////////////////////////////////////////////////////
  // Selection validity
  ////////////////////////////////////////////////////////////////////

  // The current selection of a multiple-choice question, updated on every checkbox toggle, or the in-progress ranking of a preference-order question, which drives the ranking input rather than `answer`, as the voter layout deletes the answer while the ranking is incomplete. Seeded from the ensured answer value and reset when the question identity changes (voter same-type Q→Q reuse does not remount this component).
  let currentSelection = $state<Array<Id>>([]);
  $effect(() => {
    // Track question identity so the seed re-runs on Q→Q navigation; read the answer untracked so a parent answer update does not clobber in-progress toggles.
    void question.id;
    untrack(() => {
      const ensured = question.ensureValue(answer?.value);
      currentSelection = Array.isArray(ensured) ? [...ensured] : [];
    });
  });

  /** Whether a selection is a saveable answer: for a multiple-choice or preference-order question, by the shared `isMultiChoiceCountValid` gate, which checks the number chosen against the question's effective bounds; for any other question, always. */
  function computeValid(ids: Array<Id>): boolean {
    if (isPreferenceOrderQuestion(question) || isMultipleChoiceCategoricalQuestion(question))
      return isMultiChoiceCountValid(question, ids.length);
    return true;
  }

  // Push validity to the bound `valid` prop. Only multi-choice and ranking questions constrain it; every other question type leaves it `true` (the component never disables anything — callers gate on this value). This $effect handles the mount seed, question-identity changes, and the reset for the other types; the multi-choice and ranking onChange wrappers additionally assign `valid` SYNCHRONOUSLY (see below) because this $effect flushes too late for the same-stack read in the voter layout's handleAnswer.
  $effect(() => {
    valid = computeValid(currentSelection);
  });

  ////////////////////////////////////////////////////////////////////
  // Focus
  ////////////////////////////////////////////////////////////////////

  /** The ranking input of a preference-order question in answer mode. */
  let rankingInput = $state<RankingInput>();

  /**
   * Move focus to the ranking input of a preference-order question in answer mode: to the first unranked choice, else to the first enabled control of the first ranked row. Does nothing for other types or in display mode.
   */
  export function focus(): void {
    rankingInput?.focus();
  }

  // Debug warning — runs reactively so devs see the warning whenever the prop combination becomes invalid, not just at mount.
  $effect(() => {
    if (mode === 'display' && otherAnswer && !otherLabel)
      log.debug('You should supply an otherLabel when mode is "display" and otherSelected is provided');
  });

  ////////////////////////////////////////////////////////////////////
  // Get contexts
  ////////////////////////////////////////////////////////////////////

  const { t } = getComponentContext();

  ////////////////////////////////////////////////////////////////////
  // Filling instructions
  ////////////////////////////////////////////////////////////////////

  const uid = $props.id();
  const fillingInfoId = `${uid}-filling-info`;

  /** Whether the question is of a type this component has an input for. */
  const isSupported = $derived(
    isSingleChoiceQuestion(question) ||
      isBooleanQuestion(question) ||
      (isNumberQuestion(question) && question.isMatchable) ||
      isPreferenceOrderQuestion(question) ||
      isMultipleChoiceCategoricalQuestion(question)
  );
  const showFillingInfo = $derived(mode === 'answer' && !!fillingInfo && isSupported);
  /** The caller's description, then the filling instructions while they are shown. */
  const describedBy = $derived(idRefs(restProps['aria-describedby'], showFillingInfo && fillingInfoId));

  ////////////////////////////////////////////////////////////////////
  // BooleanQuestion support
  ////////////////////////////////////////////////////////////////////

  // Synthesized pseudo-choices for `BooleanQuestion`. Uses existing i18n keys under `common.answer.*` (verified present in en/fi/sv/da).
  // Order: `no` first matches the ordinal low→high left-to-right convention (see `QuestionChoices.doShowLine` default for booleans).
  const booleanChoices = $derived<Array<Choice>>([
    { id: 'no', label: t('common.answer.no') },
    { id: 'yes', label: t('common.answer.yes') }
  ]);

  // Translate between stored boolean answer value and pseudo-choice id.
  // Answers MUST be stored as boolean (`true`/`false`), never as the strings `'yes'`/`'no'`. The branch's onChange adapter maps `'yes'` → `true` and `'no'` → `false` before bubbling to the parent.
  function booleanToChoiceId(v: unknown): string | null {
    if (v === true) return 'yes';
    if (v === false) return 'no';
    return null;
  }
</script>

<div data-testid="opinion-question-input" class="w-full">
  {#if isSingleChoiceQuestion(question)}
    {@const selectedId = question.ensureValue(answer?.value)}
    {@const otherSelected = question.ensureValue(otherAnswer?.value)}
    <QuestionChoices
      {question}
      {mode}
      {selectedId}
      {otherSelected}
      {otherLabel}
      onChange={onChange ? (d) => onChange({ value: d.value, question: d.question }) : undefined}
      onConfirm={onConfirm ? (d) => onConfirm({ question: d.question }) : undefined}
      {...restProps}
      aria-describedby={describedBy} />
  {:else if isBooleanQuestion(question)}
    {@const selectedId = booleanToChoiceId(answer?.value)}
    {@const otherSelected = booleanToChoiceId(otherAnswer?.value)}
    <QuestionChoices
      {question}
      choices={booleanChoices}
      {mode}
      {selectedId}
      {otherSelected}
      {otherLabel}
      onChange={onChange ? (d) => onChange({ value: d.value === 'yes', question: d.question }) : undefined}
      onConfirm={onConfirm ? (d) => onConfirm({ question: d.question }) : undefined}
      {...restProps}
      aria-describedby={describedBy} />
  {:else if isNumberQuestion(question) && question.isMatchable}
    <!-- `isMatchable` gates on a defined min/max range so rangeless number
         questions fall through to the unsupported fallback rather than rendering a broken 0-width slider. Values routed through `ensureValue`; missing /
         non-number answers coerce to `null` (unanswered). -->
    {@const rawValue = question.ensureValue(answer?.value)}
    {@const rawOther = question.ensureValue(otherAnswer?.value)}
    {@const numberValue = typeof rawValue === 'number' ? rawValue : null}
    {@const otherNumberValue = typeof rawOther === 'number' ? rawOther : null}
    <!-- restProps is spread FIRST: it carries `value?: unknown` from
         InputPropsBase, which would otherwise override the typed
         `value={numberValue}` and fail NumberScaleInput's `number | null` prop. -->
    <NumberScaleInput
      {...restProps}
      aria-describedby={describedBy}
      {question}
      {mode}
      value={numberValue}
      otherValue={otherNumberValue}
      {otherLabel}
      onChange={onChange ? (d) => onChange({ value: d.value, question: d.question }) : undefined} />
  {:else if isPreferenceOrderQuestion(question)}
    <!-- Before the multiple-choice branch. Answer mode is driven by `currentSelection`; display mode shows both rankings side by side, or the one there is. The ranking components take the caller's props they understand by name rather than by spread: the rest are an `Input`'s, not a `<div>`'s. -->
    {#if mode === 'answer'}
      <!-- Keyed by question, so that moving on to another ranking question drops an announcement still waiting -->
      {#key question.id}
        <RankingInput
          bind:this={rankingInput}
          label={question.shortName}
          options={question.choices}
          minSelections={question.effectiveMinSelections}
          maxSelections={question.effectiveMaxSelections}
          bind:value={currentSelection}
          {warnUnmetConstraint}
          rangeLabels={getCustomData(question).rangeLabels}
          disabled={restProps.disabled}
          onShadedBg={restProps.onShadedBg}
          class={cn('mx-auto', restProps.class)}
          describedBy={restProps['aria-describedby'] ?? undefined}
          aria-describedby={showFillingInfo ? fillingInfoId : undefined}
          data-testid={restProps['data-testid']}
          onChange={(ids) => {
            // Assigned SYNCHRONOUSLY before bubbling onChange, as in the multi-choice branch below.
            valid = computeValid(ids);
            onChange?.({ value: ids, question });
          }} />
      {/key}
    {:else}
      {@const ranking = question.ensureValue(answer?.value)}
      {@const otherRanking = question.ensureValue(otherAnswer?.value)}
      {@const shown = Array.isArray(ranking) ? ranking : otherRanking}
      {#if Array.isArray(ranking) && Array.isArray(otherRanking)}
        <RankingCompare
          options={question.choices}
          ranked={question.getChoices(ranking)}
          otherRanked={question.getChoices(otherRanking)}
          otherLabel={otherLabel ?? ''}
          caption={question.text}
          rangeLabels={getCustomData(question).rangeLabels}
          onShadedBg={restProps.onShadedBg}
          class={restProps.class} />
      {:else if Array.isArray(shown)}
        <!-- Headed by whose it is when `otherLabel` says the other side could be shown too -->
        {#if otherLabel}
          <div class="text-secondary pb-6 text-xs font-normal uppercase" data-testid="opinion-ranking-heading">
            {shown === ranking ? t('questions.answers.yourAnswer') : otherLabel}
          </div>
        {/if}
        <RankingDisplay
          options={question.choices}
          ranked={question.getChoices(shown)}
          rangeLabels={getCustomData(question).rangeLabels}
          onShadedBg={restProps.onShadedBg}
          class={restProps.class}
          data-testid={restProps['data-testid']} />
      {/if}
    {/if}
  {:else if isMultipleChoiceCategoricalQuestion(question)}
    <!-- Checkbox multi-select mode. Values are choice-Id arrays routed
         through `ensureValue`; missing / non-array answers coerce to `null`.
         Validity is surfaced via the bound `valid` prop — this component never
         disables anything; callers gate Save (candidate) / Skip (voter). -->
    {@const rawSelected = question.ensureValue(answer?.value)}
    {@const rawOther = question.ensureValue(otherAnswer?.value)}
    {@const selectedIds = Array.isArray(rawSelected) ? rawSelected : null}
    {@const otherSelectedIds = Array.isArray(rawOther) ? rawOther : null}
    <QuestionChoices
      {question}
      {mode}
      {selectedIds}
      {otherSelectedIds}
      {otherLabel}
      {warnUnmetConstraint}
      onChange={(d) => {
        if (Array.isArray(d.value)) {
          currentSelection = d.value;
          // Assign the bound `valid` SYNCHRONOUSLY before bubbling onChange: `$bindable` writes propagate to the parent's bound $state within this same call stack, whereas the validity $effect above flushes only after the event handler returns. The voter layout's handleAnswer reads `opinionInputValid` inside this synchronous onChange stack, so it must see fresh validity here.
          valid = computeValid(d.value);
        }
        onChange?.({ value: d.value, question: d.question });
      }}
      {...restProps}
      aria-describedby={describedBy} />
  {:else}
    <ErrorMessage inline message={t('error.unsupportedQuestion')} class="text-center" />
  {/if}
  {#if showFillingInfo}
    <p id={fillingInfoId} class="small-info mt-md text-center" data-testid="opinion-question-filling-info">
      {fillingInfo}
    </p>
  {/if}
</div>
