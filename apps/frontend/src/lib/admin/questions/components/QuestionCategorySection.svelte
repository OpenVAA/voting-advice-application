<!--@component

# Question category section

One category of the Admin App's question list: a header band with the category's name, its type, question count and status, and what it lacks before it may be published, then a table of its questions or a sentence saying it has none.

- The section is labelled by its heading, which can take focus, so a page can move focus to it after an action.
- Each question's row shows its position in the category, its name with its external id, its type, how many candidates and parties have answered it, and its status with what a draft lacks. When the counts could not be read, the count cells say they are not available.
- The table sits in a labelled region that scrolls sideways with the name column in view.
- Names are shown in the UI locale, else in the project's default locale, else as untitled.
- Rows are keyed by question id.

### Properties

- `section`: the category and the questions of it the list shows.
- `categoryQuestions`: every question of the category whatever the filters. @default the section's questions
- `counts`: the answer counts by question id, or null when they could not be read.
- `headerActions`: the category's actions, at the end of the header band.
- `rowActions`: a question's actions; when given, the table has an Actions column.
- `nameCell`: a question's name, in place of the plain name.
- Any valid attributes of a `<section>` element.

### Usage

```tsx
<QuestionCategorySection {section} counts={data.counts} />
```
-->

<script lang="ts">
  import { bySortOrderThenId } from '@openvaa/app-shared';
  import { EmptyState } from '#lib/admin/components/emptyState/index.ts';
  import { AdminTable } from '#lib/admin/components/table/index.ts';
  import { Icon } from '#lib/components/icon/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import QuestionStatus from './QuestionStatus.svelte';
  import { CATEGORY_TYPE_KEYS, displayName, QUESTION_TYPE_KEYS } from '../labels.ts';
  import { effectiveStatus } from '../listModel.ts';
  import { categoryReadiness, questionReadiness } from '../readiness.ts';
  import { projectLocaleNames, projectLocales, readinessMessage } from '../readinessMessages.ts';
  import type { AdminQuestionRow } from '@openvaa/app-shared';
  import type { AdminColumn } from '#lib/admin/components/table/index.ts';
  import type { QuestionCategorySectionProps } from './QuestionCategorySection.type';

  let {
    section,
    categoryQuestions,
    counts,
    headerActions,
    rowActions,
    nameCell,
    ...restProps
  }: QuestionCategorySectionProps = $props();

  // `t` is a stable reference; `locale` is a reactive accessor and is read as `ctx.locale`.
  const ctx = getAppContext();
  const { t } = ctx;

  const locales = projectLocales();
  const localeNames = projectLocaleNames();

  const category = $derived(section.category);
  const id = $derived(category.id);
  const allQuestions = $derived([...(categoryQuestions ?? section.questions)].sort(bySortOrderThenId));
  const positions = $derived(new Map(allQuestions.map((question, index) => [question.id, index + 1])));

  const categoryName = $derived(
    displayName(category.name, ctx.locale, locales[0]) || t('adminApp.questions.category.untitled')
  );

  const meta = $derived(
    t('adminApp.questions.category.meta', {
      count: section.questionCount,
      type: t(CATEGORY_TYPE_KEYS[category.category_type]),
      status: t(category.draft ? 'adminApp.questions.status.draft' : 'adminApp.questions.status.visible')
    })
  );

  const categoryReadinessLine = $derived.by(() => {
    if (!category.draft) return undefined;
    const reasons = categoryReadiness(category, allQuestions, locales);
    if (reasons.length === 0) return undefined;
    return readinessMessage(reasons, {
      t,
      locale: ctx.locale,
      localeNames,
      questionName: (questionId) => {
        const question = allQuestions.find((candidate) => candidate.id === questionId);
        return question ? questionNameOf(question) : questionId;
      }
    });
  });

  function questionNameOf(question: AdminQuestionRow): string {
    return displayName(question.name, ctx.locale, locales[0]) || t('adminApp.questions.question.untitled');
  }

  function countOf(question: AdminQuestionRow, kind: 'candidates' | 'organizations'): number | undefined {
    return counts?.[question.id]?.[kind];
  }

  const countClass = 'tabular-nums text-right';

  const columns: Array<AdminColumn<AdminQuestionRow>> = $derived([
    {
      id: 'position',
      header: t('adminApp.questions.columns.position'),
      cell: positionCell,
      cellClass: 'tabular-nums'
    },
    {
      id: 'question',
      header: t('adminApp.questions.columns.question'),
      rowHeader: true,
      sticky: true,
      cell: questionCell,
      cellClass: 'wrap-anywhere'
    },
    { id: 'type', header: t('adminApp.questions.columns.type'), cell: typeCell },
    {
      id: 'candidates',
      header: t('adminApp.questions.columns.candidateAnswers'),
      cell: countCell,
      cellClass: countClass
    },
    {
      id: 'organizations',
      header: t('adminApp.questions.columns.partyAnswers'),
      cell: countCell,
      cellClass: countClass
    },
    { id: 'status', header: t('adminApp.questions.columns.status'), cell: statusCell },
    ...(rowActions ? [{ id: 'actions', header: t('adminApp.questions.columns.actions'), cell: actionsCell }] : [])
  ]);
</script>

{#snippet positionCell(question: AdminQuestionRow)}{positions.get(question.id) ?? ''}{/snippet}

{#snippet questionCell(question: AdminQuestionRow)}
  <span id="{question.id}-name" class="block font-bold"
    >{#if nameCell}{@render nameCell(question)}{:else}{questionNameOf(question)}{/if}</span>
  <span class="small-info block font-normal"
    >{question.external_id ?? t('adminApp.questions.question.noExternalId')}</span>
{/snippet}

{#snippet typeCell(question: AdminQuestionRow)}{t(QUESTION_TYPE_KEYS[question.type])}{/snippet}

{#snippet countCell(question: AdminQuestionRow, kind: string)}
  {@const count = countOf(question, kind === 'candidates' ? 'candidates' : 'organizations')}
  {#if count === undefined}<span aria-hidden="true">—</span><span class="sr-only"
      >{t('adminApp.questions.answers.unavailable')}</span
    >{:else}{count}{/if}
{/snippet}

{#snippet statusCell(question: AdminQuestionRow)}
  {@const status = effectiveStatus(question, category)}
  <QuestionStatus
    {status}
    reasons={status === 'draft' ? questionReadiness(question, locales) : []}
    id="{question.id}-readiness" />
{/snippet}

{#snippet actionsCell(question: AdminQuestionRow)}
  <div class="gap-sm flex flex-wrap">{@render rowActions?.(question)}</div>
{/snippet}

<section
  {...concatClass(restProps, 'gap-md flex flex-col')}
  aria-labelledby="{id}-heading"
  data-testid="admin-questions-category"
  data-category-id={id}>
  <div class="gap-sm rounded-box bg-base-200 p-md flex flex-wrap items-start justify-between">
    <div class="gap-xs flex flex-col">
      <h2 id="{id}-heading" tabindex="-1">{categoryName}</h2>
      <p class="small-info">{meta}</p>
      {#if categoryReadinessLine}
        <p id="{id}-readiness" class="small-info gap-xs flex items-start">
          <Icon name="warning" size="sm" class="text-warning" aria-hidden="true" />
          {categoryReadinessLine}
        </p>
      {/if}
    </div>
    {#if headerActions}
      <div class="gap-sm flex flex-wrap">{@render headerActions(category)}</div>
    {/if}
  </div>
  {#if section.questions.length > 0}
    <AdminTable
      rows={section.questions}
      rowId={(question) => question.id}
      {columns}
      caption={categoryName}
      regionLabel={t('adminApp.questions.table.regionLabel', { category: categoryName })}
      tableTestId="admin-questions-table"
      rowTestId="admin-questions-row" />
  {:else}
    <EmptyState message={t('adminApp.questions.category.empty')} />
  {/if}
</section>
