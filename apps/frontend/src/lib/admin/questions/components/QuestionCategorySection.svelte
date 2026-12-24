<!--@component

# Question category section

One category of the Admin App's question list: a header band with the category's name, its type, question count and status, and what it lacks before it may be published, then a table of its questions or a sentence saying it has none.

- The section is labelled by its heading, which can take focus, so a page can move focus to it after an action.
- Each question's row shows its position in the category, its name with its external id, its type, how many candidates and parties have answered it, and its status with what a draft lacks. When the counts could not be read, the count cells say they are not available.
- The table sits in a labelled region that scrolls sideways with the name column in view.
- Names are shown in the UI locale, else in the project's default locale, else as untitled.
- Rows are keyed by question id.
- In reorder mode the header holds the category's drag handle, Move up and Move down before its heading, the header actions, the empty action and the Actions column are left out, the rows follow the given order and are rendered by position, not keyed, so a focused Move button keeps focus across a move, and each # cell holds the question's drag handle, Move up and Move down. Each row is marked as an item of the questions' drop zone; the row being dragged is dimmed and the insertion cue is drawn where a drop would land.

### Properties

- `section`: the category and the questions of it the list shows.
- `categoryQuestions`: every question of the category whatever the filters. @default the section's questions
- `counts`: the answer counts by question id, or null when they could not be read.
- `headerActions`: the category's actions, at the end of the header band.
- `rowActions`: a question's actions; when given, the table has an Actions column.
- `emptyAction`: the action of an empty category, below the sentence saying it has none.
- `nameCell`: a question's name, in place of the plain name.
- `reorder`: reorder mode: the category's place, its questions' order, the moves and the drag attachments.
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
  import { projectLocaleNames, projectLocales } from '#lib/admin/utils/localeNames.ts';
  import { Icon } from '#lib/components/icon/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import QuestionStatus from './QuestionStatus.svelte';
  import ReorderControls from './ReorderControls.svelte';
  import { CATEGORY_TYPE_KEYS, categoryTitle, QUESTION_TYPE_KEYS, questionTitle } from '../labels.ts';
  import { effectiveStatus } from '../listModel.ts';
  import { categoryReadiness, questionReadiness } from '../readiness.ts';
  import { readinessMessage } from '../readinessMessages.ts';
  import type { AdminQuestionRow } from '@openvaa/app-shared';
  import type { Attachment } from 'svelte/attachments';
  import type { AdminColumn } from '#lib/admin/components/table/index.ts';
  import type { QuestionCategorySectionProps } from './QuestionCategorySection.type';

  let {
    section,
    categoryQuestions,
    counts,
    headerActions,
    rowActions,
    emptyAction,
    nameCell,
    reorder,
    ...restProps
  }: QuestionCategorySectionProps = $props();

  // `t` is a stable reference; `locale` is a reactive accessor and is read as `ctx.locale`.
  const ctx = getAppContext();
  const { t } = ctx;

  const locales = projectLocales();
  const localeNames = $derived(projectLocaleNames(ctx.locale));

  const category = $derived(section.category);
  const id = $derived(category.id);
  const allQuestions = $derived([...(categoryQuestions ?? section.questions)].sort(bySortOrderThenId));
  const positions = $derived(new Map(allQuestions.map((question, index) => [question.id, index + 1])));

  const categoryName = $derived(categoryTitle(category, ctx.locale, t));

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
        return question ? questionTitle(question, ctx.locale, t) : questionId;
      }
    });
  });

  function countOf(question: AdminQuestionRow, kind: 'candidates' | 'organizations'): number | undefined {
    return counts === null ? undefined : (counts[question.id]?.[kind] ?? 0);
  }

  const countClass = 'tabular-nums text-end';

  /** A row of the table: a question at its 0-based place in the rows. */
  type QuestionTableRow = { position: number; question: AdminQuestionRow };

  const questionById = $derived(new Map(allQuestions.map((question) => [question.id, question])));

  const tableRows: Array<QuestionTableRow> = $derived.by(() => {
    if (!reorder) return section.questions.map((question, position) => ({ position, question }));
    return reorder.questionOrder.flatMap((questionId, position) => {
      const question = questionById.get(questionId);
      return question ? [{ position, question }] : [];
    });
  });

  /**
   * Mark a row as an item of the questions' drop zone and dim it while it is dragged. Attached inside the row's # cell, as the table renders the row element.
   */
  function reorderRow(questionId: string): Attachment<HTMLElement> {
    return (node) => {
      const row = node.closest('tr');
      if (!row) return;
      row.dataset.reorderItem = '';
      row.classList.add('relative');
      row.classList.toggle('opacity-40', reorder?.draggingQuestionId === questionId);
      return () => {
        delete row.dataset.reorderItem;
        row.classList.remove('relative', 'opacity-40');
      };
    };
  }

  const columns: Array<AdminColumn<QuestionTableRow>> = $derived([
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
      cellClass: 'wrap-anywhere hyphens-auto'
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
    ...(rowActions && !reorder
      ? [{ id: 'actions', header: t('adminApp.questions.columns.actions'), cell: actionsCell }]
      : [])
  ]);
</script>

{#snippet dropCue(edge: string)}
  <span class="bg-primary pointer-events-none absolute inset-x-0 z-20 h-4 rounded-full {edge}" aria-hidden="true"
  ></span>
{/snippet}

{#snippet positionCell({ position, question }: QuestionTableRow)}
  {#if reorder}
    {#if reorder.questionGap === position}
      {@render dropCue('top-0')}
    {/if}
    {#if reorder.questionGap === tableRows.length && position === tableRows.length - 1}
      {@render dropCue('bottom-0')}
    {/if}
    <ReorderControls
      name={questionTitle(question, ctx.locale, t)}
      kind="question"
      index={position}
      count={tableRows.length}
      zone={id}
      disabled={reorder.disabled}
      handle={reorder.questionHandle?.(question.id)}
      onmove={(direction) => reorder?.onmoveQuestion(question.id, direction)}
      {@attach reorderRow(question.id)} />
  {:else}{positions.get(question.id) ?? ''}{/if}
{/snippet}

{#snippet questionCell({ question }: QuestionTableRow)}
  <span id="{question.id}-name" class="block font-bold"
    >{#if nameCell}{@render nameCell(question)}{:else}{questionTitle(question, ctx.locale, t)}{/if}</span>
  <span class="small-info block font-normal"
    >{question.external_id ?? t('adminApp.questions.question.noExternalId')}</span>
{/snippet}

{#snippet typeCell({ question }: QuestionTableRow)}{t(QUESTION_TYPE_KEYS[question.type])}{/snippet}

{#snippet countCell({ question }: QuestionTableRow, kind: string)}
  {@const count = countOf(question, kind === 'candidates' ? 'candidates' : 'organizations')}
  {#if count === undefined}<span aria-hidden="true">—</span><span class="sr-only"
      >{t('adminApp.questions.answers.unavailable')}</span
    >{:else}{count}{/if}
{/snippet}

{#snippet statusCell({ question }: QuestionTableRow)}
  {@const status = effectiveStatus(question, category)}
  <QuestionStatus
    {status}
    reasons={status === 'draft' ? questionReadiness(question, locales) : []}
    id="{question.id}-readiness" />
{/snippet}

{#snippet categoryEmptyAction()}{@render emptyAction?.(category)}{/snippet}

{#snippet actionsCell({ question }: QuestionTableRow)}
  <div class="gap-sm flex flex-wrap">{@render rowActions?.(question)}</div>
{/snippet}

<section
  {...concatClass(restProps, 'gap-md flex flex-col')}
  aria-labelledby="{id}-heading"
  data-testid="admin-questions-category"
  data-category-id={id}>
  <div class="gap-sm rounded-box bg-base-200 p-md flex flex-wrap items-start justify-between">
    <div class="gap-sm flex items-start">
      {#if reorder}
        <ReorderControls
          name={categoryName}
          kind="category"
          index={reorder.index}
          count={reorder.count}
          zone="categories"
          disabled={reorder.disabled}
          handle={reorder.categoryHandle}
          onmove={(direction) => reorder?.onmoveCategory(direction)} />
      {/if}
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
    </div>
    {#if headerActions && !reorder}
      <div class="gap-sm flex flex-wrap">{@render headerActions(category)}</div>
    {/if}
  </div>
  {#if tableRows.length > 0}
    <!-- A hyphenated column may shrink to a part of a word, so only the names, which are of any length, are hyphenated. -->
    <AdminTable
      class="hyphens-none"
      rows={tableRows}
      rowId={(row) => (reorder ? String(row.position) : row.question.id)}
      {columns}
      caption={categoryName}
      regionLabel={t('adminApp.questions.table.regionLabel', { category: categoryName })}
      tableTestId="admin-questions-table"
      rowTestId="admin-questions-row"
      {@attach reorder?.questionZone} />
  {:else}
    <EmptyState
      message={t('adminApp.questions.category.empty')}
      action={emptyAction && !reorder ? categoryEmptyAction : undefined} />
  {/if}
</section>
