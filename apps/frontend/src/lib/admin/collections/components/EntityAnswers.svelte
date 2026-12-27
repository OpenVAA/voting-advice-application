<!--@component

# Entity answers

The info questions that apply to an entity's type, by category, each with the control the Contestant App gives it. The changed answers are the JSON of the hidden input `answers`, an emptied one as null, and an image is a file input of its own. A question that is locked for the contestants can be answered here.

### Properties

- `questions`, `entityType`: the project's questions, and the type they must apply to.
- `answers`, `imageUrls`: what is stored.
- `id`, `testId`: the starts of the controls' ids and test ids.
- `errorOf`: the error of an image, by the name of its input.
- `onChange`: called after every change.

`refusedEntries()` answers what keeps the form from being saved.
-->

<script lang="ts">
  import { isLocalizedString } from '@openvaa/app-shared';
  import { isEmptyValue } from '@openvaa/core';
  import { DataRoot, QUESTION_TYPE } from '@openvaa/data';
  import { untrack } from 'svelte';
  import { ImageField } from '#lib/admin/components/imageField/index.ts';
  import { QuestionInput } from '#lib/components/input/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { normalizeLocalizedName } from '#lib/utils/localizedText.ts';
  import { answerImageName } from '../entityForm';
  import type { Answer, AnyQuestionVariant } from '@openvaa/data';
  import type { ErrorSummaryItem } from '#lib/admin/components/errorSummary/index.ts';
  import type { EntityAnswersProps } from './EntityAnswers.type';

  let { questions, entityType, answers, imageUrls, id, errorOf, onChange, testId }: EntityAnswersProps = $props();

  // `t` is a stable reference.
  const { t } = getAppContext();

  /** The categories with a question for the type. The page mounts the form again for every version of the entity, so what it shows is settled here. */
  const categories = untrack(() => {
    const root = new DataRoot();
    root.provideQuestionData(questions);
    return (root.questionCategories ?? [])
      .filter(({ isInfo }) => isInfo)
      .map((category) => ({
        id: category.id,
        name: category.name,
        questions: category.getApplicableQuestions({ entityType }) as Array<AnyQuestionVariant>
      }))
      .filter(({ questions }) => questions.length > 0);
  });

  /** The answers the controls are filled with. The multilingual ones write into the value they are given, so it is a copy. */
  const initial = untrack(() => structuredClone($state.snapshot(answers)));

  /** The new values, by question. */
  let changed = $state.raw<Readonly<Record<string, unknown>>>({});
  let refused = $state<Record<string, string | undefined>>({});

  const sent = $derived(
    Object.fromEntries(
      Object.entries(changed).flatMap(([questionId, value]): Array<[string, unknown]> => {
        const stored = answers[questionId];
        if (isEmptyValue(value)) return isEmptyValue(stored?.value) ? [] : [[questionId, null]];
        return JSON.stringify(value) === JSON.stringify(stored?.value)
          ? []
          : [[questionId, { ...(stored?.info ? { info: stored.info } : {}), value }]];
      })
    )
  );

  /**
   * The entries the controls refuse. They are not among what is sent, so a save would leave them out unsaid.
   */
  export function refusedEntries(): Array<ErrorSummaryItem> {
    return categories
      .flatMap(({ questions }) => questions)
      .flatMap((question) => {
        const message = refused[question.id];
        return message
          ? [
              {
                fieldId: `${id}-${question.id}`,
                message: t('components.input.errorWithLabel', { label: question.name, error: message })
              }
            ]
          : [];
      });
  }

  /** A value as it is stored: texts without blanks. */
  function storedForm(value: unknown): unknown {
    if (Array.isArray(value)) return value.map(storedForm).filter((item) => !isEmptyValue(item));
    return isLocalizedString(value) ? normalizeLocalizedName(value) : value;
  }

  function handleChange({ value, question }: { value: unknown; question: AnyQuestionVariant }): void {
    changed = { ...changed, [question.id]: storedForm($state.snapshot(value)) };
    onChange();
  }
</script>

{#if categories.length > 0}
  <section class="gap-lg flex flex-col" aria-labelledby="{id}-title" data-testid={testId}>
    <h2 id="{id}-title">{t('adminApp.entities.answers.title')}</h2>
    {#each categories as category (category.id)}
      <div class="gap-md flex flex-col">
        <h3>{category.name}</h3>
        {#each category.questions as question (question.id)}
          {@const inputId = `${id}-${question.id}`}
          {#if question.type === QUESTION_TYPE.Image}
            {@const name = answerImageName(question.id)}
            <ImageField
              id={inputId}
              {name}
              label={question.name}
              hint={question.info}
              url={imageUrls[name]}
              error={errorOf(name)}
              {onChange}
              data-testid="{testId}-{question.id}" />
          {:else}
            <QuestionInput
              id={inputId}
              {question}
              answer={initial[question.id] as Answer | null}
              locked={false}
              bind:error={refused[question.id]}
              onChange={handleChange} />
          {/if}
        {/each}
      </div>
    {/each}
    {#if Object.keys(sent).length > 0}
      <input type="hidden" name="answers" value={JSON.stringify(sent)} />
    {/if}
  </section>
{/if}
