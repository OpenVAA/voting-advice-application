<!--@component

# Admin question list

The project's question categories in stored order, each with its questions, their types, answer counts and statuses, narrowed by five filters.

- The whole project is loaded at once and filtered on the page; the filters live in the URL, so a filtered view can be reloaded, bookmarked and shared, and applying them is a navigation.
- The filters form is a GET form, which works without JavaScript; with it, it navigates without reloading. The Election filter is shown only when the project has more than one election and the Constituency filter only when it has constituencies, whose options are narrowed to the chosen election's.
- The total line says how many questions the project holds, or how many of them the filters show.
- A project with no category says so; filters that match nothing say so with Clear filters; a list that could not be read says so instead of the filters and the list; answer counts that could not be read are said to be unavailable and the list is still shown.
- The page banner is always mounted, so an outcome written into it is announced.
-->

<script lang="ts">
  import { MainContent } from '#layouts/main/index.ts';
  import { EmptyState } from '#lib/admin/components/emptyState/index.ts';
  import { FormField } from '#lib/admin/components/formField/index.ts';
  import { StatusBanner } from '#lib/admin/components/statusBanner/index.ts';
  import { QuestionCategorySection } from '#lib/admin/questions/components/index.ts';
  import { buildQuestionList } from '#lib/admin/questions/listModel.ts';
  import {
    EMPTY_QUESTION_LIST_QUERY,
    hasActiveFilter,
    parseQuestionListQuery,
    serializeQuestionListQuery
  } from '#lib/admin/questions/listQuery.ts';
  import { listHref, searchParamsOf } from '#lib/admin/utils/urlList.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { getAdminContext } from '#lib/contexts/admin/index.ts';
  import { goto } from '$app/navigation';
  import { page } from '$app/state';
  import type { AdminQuestionRow } from '@openvaa/app-shared';
  import type { QuestionListQuery } from '#lib/admin/questions/listQuery.ts';
  import type { PageData } from './$types';

  let { data }: { data: PageData } = $props();

  // `t` is a stable reference.
  const ctx = getAdminContext();
  const { t } = ctx;

  const list = $derived(
    buildQuestionList({ categories: data.categories, questions: data.questions, query: data.query })
  );
  const filtered = $derived(hasActiveFilter(data.query));

  /** Every question of each category whatever the filters, for the category's readiness and the questions' positions. */
  const questionsByCategory = $derived.by(() => {
    const byCategory = new Map<string, Array<AdminQuestionRow>>();
    for (const question of data.questions) {
      const questions = byCategory.get(question.category_id);
      if (questions) questions.push(question);
      else byCategory.set(question.category_id, [question]);
    }
    return byCategory;
  });

  // The election chosen in the filter form, before it is applied, which narrows the constituency options.
  let electionChoice = $derived(data.query.election ?? '');
  const constituencies = $derived.by(() => {
    const election = data.elections.find(({ id }) => id === electionChoice);
    return election
      ? data.constituencies.filter(({ id }) => election.constituencyIds.includes(id))
      : data.constituencies;
  });
  // The applied constituency while the chosen election still offers it, otherwise any.
  const constituencyChoice = $derived(
    constituencies.some(({ id }) => id === data.query.constituency) ? (data.query.constituency ?? '') : ''
  );

  /** The address of the list for `query`. */
  function hrefOf(query: QuestionListQuery): string {
    return listHref(page.url.pathname, serializeQuestionListQuery(query));
  }

  const clearHref = $derived(hrefOf(EMPTY_QUESTION_LIST_QUERY));

  function handleSubmit(event: SubmitEvent & { currentTarget: HTMLFormElement }): void {
    event.preventDefault();
    goto(hrefOf(parseQuestionListQuery(searchParamsOf(event.currentTarget))), { reset: false });
  }
</script>

{#snippet clearFilters()}
  <Button href={clearHref} text={t('adminApp.common.filters.clear')} class="w-auto" />
{/snippet}

<MainContent title={t('adminApp.questions.title')}>
  <p class="mb-md text-center">{t('adminApp.questions.intro')}</p>

  <div class="gap-md flex w-full flex-col">
    <StatusBanner mode="live" data-testid="admin-questions-status" />

    {#if data.error}
      <StatusBanner
        mode="alert"
        tone="error"
        message={t('adminApp.questions.list.loadFailed')}
        data-testid="admin-questions-load-failed" />
    {:else}
      <form method="GET" class="gap-sm flex flex-col" onsubmit={handleSubmit} data-testid="admin-questions-filters">
        <fieldset class="gap-sm flex flex-wrap items-end">
          <legend class="font-bold">{t('adminApp.common.filters.label')}</legend>
          {#if data.elections.length > 1}
            <FormField
              kind="select"
              label={t('adminApp.common.filters.election')}
              name="election"
              value={data.query.election ?? ''}
              onchange={(event) => (electionChoice = event.currentTarget.value)}
              data-testid="admin-questions-filter-election">
              <option value="">{t('adminApp.questions.filters.any')}</option>
              {#each data.elections as election (election.id)}
                <option value={election.id}>{election.name}</option>
              {/each}
            </FormField>
          {/if}
          {#if data.constituencies.length > 0}
            <FormField
              kind="select"
              label={t('adminApp.questions.filters.constituency')}
              name="constituency"
              value={constituencyChoice}
              data-testid="admin-questions-filter-constituency">
              <option value="">{t('adminApp.questions.filters.any')}</option>
              {#each constituencies as constituency (constituency.id)}
                <option value={constituency.id}>{constituency.name}</option>
              {/each}
            </FormField>
          {/if}
          <FormField
            kind="select"
            label={t('adminApp.questions.filters.entityType')}
            name="entityType"
            value={data.query.entityType ?? ''}
            data-testid="admin-questions-filter-entity-type">
            <option value="">{t('adminApp.questions.filters.any')}</option>
            <option value="candidate">{t('adminApp.questions.entityTypes.candidate')}</option>
            <option value="organization">{t('adminApp.questions.entityTypes.organization')}</option>
          </FormField>
          <FormField
            kind="select"
            label={t('adminApp.questions.filters.categoryType')}
            name="categoryType"
            value={data.query.categoryType ?? ''}
            data-testid="admin-questions-filter-category-type">
            <option value="">{t('adminApp.questions.filters.any')}</option>
            <option value="opinion">{t('adminApp.questions.categoryTypes.opinion')}</option>
            <option value="info">{t('adminApp.questions.categoryTypes.info')}</option>
          </FormField>
          <FormField
            kind="select"
            label={t('adminApp.questions.filters.status')}
            name="status"
            value={data.query.status ?? ''}
            data-testid="admin-questions-filter-status">
            <option value="">{t('adminApp.questions.filters.any')}</option>
            <option value="visible">{t('adminApp.questions.filters.statusVisible')}</option>
            <option value="hidden">{t('adminApp.questions.filters.statusHidden')}</option>
            <option value="draft">{t('adminApp.questions.filters.statusDraft')}</option>
          </FormField>
          <Button
            type="submit"
            variant="prominent"
            class="w-auto"
            text={t('adminApp.questions.filters.apply')}
            data-testid="admin-questions-filters-apply" />
          {#if filtered}
            {@render clearFilters()}
          {/if}
        </fieldset>
      </form>

      {#if data.counts === null}
        <StatusBanner
          mode="alert"
          tone="warning"
          message={t('adminApp.questions.list.countsFailed')}
          data-testid="admin-questions-counts-failed" />
      {/if}

      <p aria-live="polite" data-testid="admin-questions-total">
        {filtered
          ? t('adminApp.questions.list.shown', { shown: list.shown, total: list.total })
          : t('adminApp.questions.list.total', { count: list.total, categories: list.categoryCount })}
      </p>

      {#if list.categoryCount === 0}
        <EmptyState icon="list" message={t('adminApp.questions.list.empty')} data-testid="admin-questions-empty" />
      {:else if list.sections.length === 0}
        <EmptyState
          message={t('adminApp.questions.list.noResults')}
          action={clearFilters}
          data-testid="admin-questions-no-result" />
      {:else}
        <div class="gap-lg flex flex-col">
          {#each list.sections as section (section.category.id)}
            <QuestionCategorySection
              {section}
              categoryQuestions={questionsByCategory.get(section.category.id) ?? []}
              counts={data.counts} />
          {/each}
        </div>
      {/if}
    {/if}
  </div>
</MainContent>
