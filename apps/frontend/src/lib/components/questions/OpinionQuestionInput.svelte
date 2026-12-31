<!--
@component Display an opinion `Question`'s answering input. Shows an error if the question is of an unsupported type.

NB. The layout differs from the `QuestionInput` component, which is used for info questions.

A preference-order question renders `RankingInput` with its choices and effective bounds, centred. In answer mode the input keeps its in-progress ranking per question, so a parent that clears an incomplete answer does not take the picks with it. In display mode the rankings are shown side by side with `RankingCompare`, and a single one with `RankingDisplay`, headed by whose it is when there is someone in `compare`.

### Properties

- `question`: The opinion `Question` for which to show the input. Not reactive.
- `answer`: The `Answer` object to the question. Not reactive.
- `mode`: The same component can be used both for answering the questions and displaying answers. @default `'answer'`
- `compare`: The answers of others to show with this one, in either mode, each an `Answerer` with its `answer`. An answer the question does not accept counts as none. @default undefined
- `size`: `'compact'` draws smaller texts and choices. @default `'default'`
- `showNames`: Whether the choices of a side-by-side scale are named. Without them, only assistive technology hears the names. @default `true`
- `background`: The colour of the background the component stands on: `'base-100'`, `'base-200'` or `'base-300'`. @default `'base-100'`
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
  compare={[{ entity, answer: entity.getAnswer(question) }]} />
```
-->

<script lang="ts">
  import { getCustomData, isMultiChoiceCountValid } from '@openvaa/app-shared';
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
  import type { ComparedRanking } from '#lib/components/ranking/index.ts';
  import type { Answerer } from './answerer';
  import type { OpinionQuestionInputProps } from './OpinionQuestionInput.type';

  let {
    question,
    mode = 'answer',
    answer = undefined,
    compare = undefined,
    size = 'default',
    showNames = true,
    background = 'base-100',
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

  ////////////////////////////////////////////////////////////////////
  // Comparison
  ////////////////////////////////////////////////////////////////////

  /** The others' answers as the ids of the choices picked, for the questions drawn as choices. */
  const compareChoices = $derived(
    compare?.flatMap(({ answer: other, ...answerer }) => {
      const ensured = isBooleanQuestion(question)
        ? booleanToChoiceId(question.ensureValue(other?.value))
        : question.ensureValue(other?.value);
      if (ensured == null) return [];
      return [{ ...answerer, selectedIds: (Array.isArray(ensured) ? ensured : [ensured]) as Array<Id> }];
    })
  );
  const compareNumbers = $derived(
    compare?.flatMap(({ answer: other, ...answerer }) => {
      const ensured = question.ensureValue(other?.value);
      return typeof ensured === 'number' ? [{ ...answerer, value: ensured }] : [];
    })
  );

  const comparesSeveral = $derived((compare?.length ?? 0) > 1);
  /** The rankings to show beside each other. The voter's is the first of many, but follows that of a single other. */
  const rankings = $derived.by((): Array<ComparedRanking> => {
    if (!isPreferenceOrderQuestion(question)) return [];
    const asked = question;
    function rankingOf(value: unknown, answerer?: Answerer): Array<ComparedRanking> {
      const ids = asked.ensureValue(value);
      return Array.isArray(ids) ? [{ answerer, ranked: asked.getChoices(ids) }] : [];
    }
    const own = rankingOf(answer?.value);
    const others = compare?.flatMap(({ answer: other, ...answerer }) => rankingOf(other?.value, answerer)) ?? [];
    return comparesSeveral ? [...own, ...others] : [...others, ...own];
  });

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
    <QuestionChoices
      {question}
      {mode}
      {selectedId}
      compare={compareChoices}
      {size}
      {showNames}
      {background}
      onChange={onChange ? (d) => onChange({ value: d.value, question: d.question }) : undefined}
      onConfirm={onConfirm ? (d) => onConfirm({ question: d.question }) : undefined}
      {...restProps}
      aria-describedby={describedBy} />
  {:else if isBooleanQuestion(question)}
    {@const selectedId = booleanToChoiceId(answer?.value)}
    <QuestionChoices
      {question}
      choices={booleanChoices}
      {mode}
      {selectedId}
      compare={compareChoices}
      {size}
      {showNames}
      {background}
      onChange={onChange ? (d) => onChange({ value: d.value === 'yes', question: d.question }) : undefined}
      onConfirm={onConfirm ? (d) => onConfirm({ question: d.question }) : undefined}
      {...restProps}
      aria-describedby={describedBy} />
  {:else if isNumberQuestion(question) && question.isMatchable}
    <!-- `isMatchable` gates on a defined min/max range so rangeless number
         questions fall through to the unsupported fallback rather than rendering a broken 0-width slider. Values routed through `ensureValue`; missing /
         non-number answers coerce to `null` (unanswered). -->
    {@const rawValue = question.ensureValue(answer?.value)}
    {@const numberValue = typeof rawValue === 'number' ? rawValue : null}
    <!-- restProps is spread FIRST: it carries `value?: unknown` from
         InputPropsBase, which would otherwise override the typed
         `value={numberValue}` and fail NumberScaleInput's `number | null` prop. -->
    <NumberScaleInput
      {...restProps}
      aria-describedby={describedBy}
      {question}
      {mode}
      value={numberValue}
      compare={compareNumbers}
      {size}
      {background}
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
          onShadedBg={background !== 'base-100'}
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
    {:else if rankings.length > 1 || (rankings.length && comparesSeveral)}
      <RankingCompare
        options={question.choices}
        {rankings}
        caption={question.text}
        rangeLabels={getCustomData(question).rangeLabels}
        onShadedBg={background !== 'base-100'}
        class={restProps.class} />
    {:else if rankings.length}
      {@const { answerer, ranked } = rankings[0]}
      <!-- Headed by whose it is when the other side could be shown too -->
      {#if compare?.length}
        <div class="text-secondary pb-6 text-xs font-normal uppercase" data-testid="opinion-ranking-heading">
          {answerer ? answerer.entity.shortName : t('questions.answers.yourAnswer')}
        </div>
      {/if}
      <RankingDisplay
        options={question.choices}
        {ranked}
        rangeLabels={getCustomData(question).rangeLabels}
        onShadedBg={background !== 'base-100'}
        class={restProps.class}
        data-testid={restProps['data-testid']} />
    {/if}
  {:else if isMultipleChoiceCategoricalQuestion(question)}
    <!-- Checkbox multi-select mode. Values are choice-Id arrays routed
         through `ensureValue`; missing / non-array answers coerce to `null`.
         Validity is surfaced via the bound `valid` prop — this component never
         disables anything; callers gate Save (candidate) / Skip (voter). -->
    {@const rawSelected = question.ensureValue(answer?.value)}
    {@const selectedIds = Array.isArray(rawSelected) ? rawSelected : null}
    <QuestionChoices
      {question}
      {mode}
      {selectedIds}
      compare={compareChoices}
      {size}
      {showNames}
      {background}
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
