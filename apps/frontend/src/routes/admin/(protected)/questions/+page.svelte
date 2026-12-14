<!--@component

# Admin question list

The project's question categories in stored order, each with its questions, their types, answer counts and statuses, narrowed by five filters.

- The whole project is loaded at once and filtered on the page; the filters live in the URL, so a filtered view can be reloaded, bookmarked and shared, and applying them is a navigation.
- The filters form is a GET form, which works without JavaScript; with it, it navigates without reloading. The Election filter is shown only when the project has more than one election and the Constituency filter only when it has constituencies, whose options are narrowed to the chosen election's.
- The total line says how many questions the project holds, or how many of them the filters show.
- A project with no category says so; filters that match nothing say so with Clear filters; a list that could not be read says so instead of the filters and the list; answer counts that could not be read are said to be unavailable and the list is still shown.
- Each question row has one publish toggle, Publish while the question is a draft and Unpublish otherwise; the label and icon flip on the same element, so focus stays on it. A draft that is not ready keeps its Publish focusable but disabled, described by its readiness line. The toggle posts to `?/setQuestionDraft`, which works without JavaScript; with it, the list reloads and the outcome is announced.
- Each category header has one toggle, Publish category or Unpublish category, disabled with the category's readiness line while the category is a draft that is not ready. It opens a dialog stating the consequence: how many questions publishing makes visible and how many drafts stay hidden, or that voters stop seeing the category. A refusal stays inside the dialog.
- Each question row has Delete. When the answer counts are known it opens a danger dialog naming how many answers the delete removes, offering Unpublish instead for a published question, and asking for the question's external id, or its name in the default locale when it has none, before Delete question can be pressed. When the counts are unknown it opens a dialog that says so and can only unpublish the question or close: no delete can be confirmed without the counts.
- Each category header has Delete category, always enabled. For an empty category it opens a danger dialog that deletes it; for a category that still holds questions it opens a dialog explaining why it cannot be deleted, with one Close. A category that gained a question after the page was loaded is refused by the database, and the refusal is explained in the alert banner.
- Add category, the page's focal action, opens the new-category page; it is shown whenever the list was read, and again in the empty state of a project with no category. After a category is created the page says so. Each category header has Edit category, which opens the category's page.
- After a question is deleted focus moves to its category heading, or to the total line when that heading is not listed; after a category is deleted, to the next category's heading, or to Add category when there is none.
- The page banner is always mounted, so an outcome written into it is announced; a refusal is shown in an alert banner below it. When the filters are set and a write takes the item out of the list, the banner says so and focus moves to the item's category heading, or to the total line when the category is no longer listed either.
-->

<script lang="ts">
  import { tick, untrack } from 'svelte';
  import { MainContent } from '#layouts/main/index.ts';
  import { AdminDialog, ConfirmDialog } from '#lib/admin/components/dialog/index.ts';
  import { EmptyState } from '#lib/admin/components/emptyState/index.ts';
  import { FormField } from '#lib/admin/components/formField/index.ts';
  import { StatusBanner } from '#lib/admin/components/statusBanner/index.ts';
  import { DeleteQuestionBody, QuestionCategorySection } from '#lib/admin/questions/components/index.ts';
  import { displayName } from '#lib/admin/questions/labels.ts';
  import { buildQuestionList } from '#lib/admin/questions/listModel.ts';
  import {
    EMPTY_QUESTION_LIST_QUERY,
    hasActiveFilter,
    parseQuestionListQuery,
    serializeQuestionListQuery
  } from '#lib/admin/questions/listQuery.ts';
  import { categoryReadiness, questionReadiness } from '#lib/admin/questions/readiness.ts';
  import { projectLocaleNames, projectLocales, readinessReasonList } from '#lib/admin/questions/readinessMessages.ts';
  import { listHref, searchParamsOf } from '#lib/admin/utils/urlList.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { getAdminContext } from '#lib/contexts/admin/index.ts';
  import { applyAction, deserialize, enhance } from '$app/forms';
  import { goto, invalidateAll } from '$app/navigation';
  import { page } from '$app/state';
  import type { AdminQuestionCategoryRow, AdminQuestionRow } from '@openvaa/app-shared';
  import type { QuestionListQuery } from '#lib/admin/questions/listQuery.ts';
  import type { ReadinessReason } from '#lib/admin/questions/readiness.ts';
  import type { TranslationKey } from '#types/index.ts';
  import type { SubmitFunction } from '$app/forms';
  import type { PageData } from './$types';

  let { data }: { data: PageData } = $props();

  // `t` and `getRoute` are stable references.
  const ctx = getAdminContext();
  const { t, getRoute } = ctx;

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

  const locales = projectLocales();
  const localeNames = projectLocaleNames();

  /** The message of each outcome a publish action answers. */
  const QUESTION_NOTICE_KEYS: Readonly<Record<'published' | 'publishedHidden' | 'unpublished', TranslationKey>> = {
    published: 'adminApp.questions.publish.questionDone',
    publishedHidden: 'adminApp.questions.publish.questionDoneHidden',
    unpublished: 'adminApp.questions.unpublish.questionDone'
  };

  /** A form action's answer, as `deserialize` and `enhance` give it. */
  type ActionResult = ReturnType<typeof deserialize>;

  /** The latest outcome, as the page banner or, for a refusal, the alert banner shows it. */
  let status = $state<{ text: string; error: boolean } | null>(null);

  /** The category whose publish or unpublish dialog is open, with the counts its dialog states. */
  let pendingCategory = $state<{ id: string; name: string; count: number; drafts: number } | null>(null);
  let publishDialog = $state<ConfirmDialog | undefined>();
  let unpublishDialog = $state<ConfirmDialog | undefined>();
  let totalLine = $state<HTMLElement | undefined>();
  /** Where focus goes once a category dialog has closed, when its opener is no longer listed. */
  let focusAfterDialog: HTMLElement | undefined;
  /** The questions whose toggle has posted and not yet been answered. */
  const sending = new Set<string>();

  /** The question whose delete dialog is open: its name, the phrase to type, its answer counts (null when unknown), whether it is a draft and its category. */
  let pendingDelete = $state<{
    id: string;
    name: string;
    phrase: string;
    counts: { candidates: number; organizations: number } | null;
    isDraft: boolean;
    categoryId: string;
  } | null>(null);
  let deleteDialog = $state<ConfirmDialog | undefined>();
  let countsUnknownDialog = $state<AdminDialog | undefined>();
  /** A refusal of a write made from a delete dialog, shown inside it. */
  let deleteError = $state('');
  /** Whether Unpublish instead has posted and not yet been answered. */
  let unpublishing = $state(false);

  /** The category whose delete dialog, or not-deletable dialog, is open, with how many questions it holds. */
  let pendingCategoryDelete = $state<{ id: string; name: string; count: number } | null>(null);
  let deleteCategoryDialog = $state<ConfirmDialog | undefined>();
  let notDeletableDialog = $state<AdminDialog | undefined>();

  const countsUnknownReasonId = $props.id();
  const addCategoryId = `${countsUnknownReasonId}-add-category`;

  /** The category a create has just named, announced once per category. */
  let announcedCreated: string | undefined;
  $effect(() => {
    const created = data.created;
    if (!created || created.id === announcedCreated) return;
    announcedCreated = created.id;
    untrack(() => {
      status = { text: t('adminApp.questions.category.created', { category: created.name }), error: false };
    });
  });

  const questionById = $derived(new Map(data.questions.map((question) => [question.id, question])));

  function questionNameOf(question: AdminQuestionRow): string {
    return displayName(question.name, ctx.locale, locales[0]) || t('adminApp.questions.question.untitled');
  }

  function categoryNameOf(category: AdminQuestionCategoryRow): string {
    return displayName(category.name, ctx.locale, locales[0]) || t('adminApp.questions.category.untitled');
  }

  function isQuestionNotReady(question: AdminQuestionRow): boolean {
    return question.draft && questionReadiness(question, locales).length > 0;
  }

  function isCategoryNotReady(category: AdminQuestionCategoryRow): boolean {
    return (
      category.draft && categoryReadiness(category, questionsByCategory.get(category.id) ?? [], locales).length > 0
    );
  }

  function isQuestionListed(id: string): boolean {
    return list.sections.some((section) => section.questions.some((question) => question.id === id));
  }

  function isCategoryListed(id: string): boolean {
    return list.sections.some((section) => section.category.id === id);
  }

  /** The refusal of an item that is not ready, naming it and what it lacks. */
  function refusedText(item: string, reasons: Array<ReadinessReason>): string {
    return t('adminApp.questions.publish.refused', {
      item,
      reasons: readinessReasonList(reasons, {
        t,
        locale: ctx.locale,
        localeNames,
        questionName: (id) => {
          const question = questionById.get(id);
          return question ? questionNameOf(question) : id;
        }
      })
    });
  }

  /** The text of a refusal the publish actions answer: what the item lacks, or that the change was not saved. */
  function refusalOf(result: ActionResult, item: string): string {
    if (result.type === 'failure' && result.status === 422 && result.data?.type === 'notReady')
      return refusedText(item, result.data.reasons as Array<ReadinessReason>);
    return t('adminApp.questions.errors.writeFailed');
  }

  /** The outcome sentence, followed by the left-the-list sentence when the item is no longer listed. */
  function outcomeText(text: string, left: boolean): string {
    return left ? `${text} ${t('adminApp.questions.list.leftFilter')}` : text;
  }

  /** The enhance callback of a question's toggle: once the list has reloaded, the outcome is announced and focus is placed. */
  function submitQuestion(id: string): SubmitFunction {
    return ({ cancel }) => {
      if (sending.has(id)) return cancel();
      sending.add(id);
      status = null;
      const question = questionById.get(id);
      const name = question ? questionNameOf(question) : '';
      const categoryId = question?.category_id;
      return async ({ result, update }) => {
        try {
          if (result.type === 'redirect') return applyAction(result);
          if (result.type !== 'success' || result.data?.type !== 'done') {
            status = { text: refusalOf(result, name), error: true };
            return;
          }
          const notice = result.data.notice as keyof typeof QUESTION_NOTICE_KEYS;
          await update({ reset: false });
          await tick();
          const left = filtered && !isQuestionListed(id);
          status = { text: outcomeText(t(QUESTION_NOTICE_KEYS[notice], { question: name }), left), error: false };
          const target = !left
            ? document.getElementById(`${id}-visibility`)
            : categoryId && isCategoryListed(categoryId)
              ? document.getElementById(`${categoryId}-heading`)
              : totalLine;
          target?.focus();
        } finally {
          sending.delete(id);
        }
      };
    };
  }

  /** Open the publish or unpublish dialog of a category, with the counts it states. */
  async function openCategoryDialog(id: string): Promise<void> {
    const category = data.categories.find((candidate) => candidate.id === id);
    if (!category) return;
    const questions = questionsByCategory.get(id) ?? [];
    const count = questions.filter((question) => !question.draft).length;
    pendingCategory = { id, name: categoryNameOf(category), count, drafts: questions.length - count };
    focusAfterDialog = undefined;
    status = null;
    await tick();
    (category.draft ? publishDialog : unpublishDialog)?.openModal();
  }

  /** Post a category's publish or unpublish. A refusal is returned, which keeps the dialog open and shows it. */
  async function confirmCategory(publish: boolean): Promise<string | void> {
    const pending = pendingCategory;
    if (!pending) return;
    const body = new FormData();
    body.set('id', pending.id);
    body.set('draft', publish ? 'false' : 'true');
    let result: ActionResult;
    try {
      const response = await fetch('?/setCategoryDraft', {
        method: 'POST',
        body,
        headers: { 'x-sveltekit-action': 'true' }
      });
      result = deserialize(await response.text());
    } catch {
      return t('adminApp.questions.errors.writeFailed');
    }
    if (result.type !== 'success' || result.data?.type !== 'done') return refusalOf(result, pending.name);
    const count = Number(result.data.count);
    await invalidateAll();
    await tick();
    const left = filtered && !isCategoryListed(pending.id);
    const text = publish
      ? t('adminApp.questions.publish.categoryDone', { category: pending.name, count })
      : t('adminApp.questions.unpublish.categoryDone', { category: pending.name });
    status = { text: outcomeText(text, left), error: false };
    focusAfterDialog = left ? totalLine : undefined;
  }

  /** Post a form action through `fetch`, answering null when the request itself failed. */
  async function postAction(action: string, fields: Record<string, string>): Promise<ActionResult | null> {
    const body = new FormData();
    for (const [key, value] of Object.entries(fields)) body.set(key, value);
    try {
      const response = await fetch(`?/${action}`, { method: 'POST', body, headers: { 'x-sveltekit-action': 'true' } });
      return deserialize(await response.text());
    } catch {
      return null;
    }
  }

  /** The heading of a category when it is listed, else the total line. */
  function headingOrTotal(categoryId: string | undefined): HTMLElement | undefined {
    return (
      (categoryId && isCategoryListed(categoryId) && document.getElementById(`${categoryId}-heading`)) || totalLine
    );
  }

  /** Open a question's delete dialog, or, when its answer counts are unknown, the dialog that says it cannot be deleted now. */
  async function openDelete(id: string): Promise<void> {
    const question = questionById.get(id);
    if (!question) return;
    const counts = data.counts?.[id] ?? null;
    pendingDelete = {
      id,
      name: questionNameOf(question),
      phrase:
        question.external_id ||
        displayName(question.name, locales[0], locales[0]) ||
        t('adminApp.questions.question.untitled'),
      counts,
      isDraft: question.draft,
      categoryId: question.category_id
    };
    deleteError = '';
    focusAfterDialog = undefined;
    status = null;
    await tick();
    (counts ? deleteDialog : countsUnknownDialog)?.openModal();
  }

  /** Delete the question of the open dialog. A refusal is returned, which keeps the dialog open and shows it. */
  async function confirmDelete(): Promise<string | void> {
    const pending = pendingDelete;
    if (!pending) return;
    const result = await postAction('deleteQuestion', { id: pending.id });
    if (!result || result.type !== 'success' || result.data?.type !== 'done')
      return t('adminApp.questions.errors.writeFailed');
    await invalidateAll();
    await tick();
    status = { text: t('adminApp.questions.delete.questionDone', { question: pending.name }), error: false };
    focusAfterDialog = headingOrTotal(pending.categoryId);
  }

  /** Unpublish the question of the open delete dialog instead of deleting it, then close the dialog. A refusal is shown inside the dialog. */
  async function unpublishInstead(): Promise<void> {
    const pending = pendingDelete;
    if (!pending || unpublishing) return;
    unpublishing = true;
    deleteError = '';
    try {
      const result = await postAction('setQuestionDraft', { id: pending.id, draft: 'true' });
      if (!result || result.type !== 'success' || result.data?.type !== 'done') {
        deleteError = result ? refusalOf(result, pending.name) : t('adminApp.questions.errors.writeFailed');
        return;
      }
      await invalidateAll();
      await tick();
      const left = filtered && !isQuestionListed(pending.id);
      status = {
        text: outcomeText(t('adminApp.questions.unpublish.questionDone', { question: pending.name }), left),
        error: false
      };
      focusAfterDialog = left ? headingOrTotal(pending.categoryId) : undefined;
    } finally {
      unpublishing = false;
    }
    (pending.counts ? deleteDialog : countsUnknownDialog)?.closeModal();
  }

  /** Open an empty category's delete dialog, or, for one that still holds questions, the dialog that explains why it cannot be deleted. */
  async function openCategoryDelete(id: string): Promise<void> {
    const category = data.categories.find((candidate) => candidate.id === id);
    if (!category) return;
    const count = (questionsByCategory.get(id) ?? []).length;
    pendingCategoryDelete = { id, name: categoryNameOf(category), count };
    focusAfterDialog = undefined;
    status = null;
    await tick();
    (count > 0 ? notDeletableDialog : deleteCategoryDialog)?.openModal();
  }

  /** Delete the category of the open dialog. A `notEmpty` refusal closes the dialog and is explained in the alert banner; any other refusal is returned and shown inside the dialog. */
  async function confirmCategoryDelete(): Promise<string | void> {
    const pending = pendingCategoryDelete;
    if (!pending) return;
    const ids = list.sections.map((section) => section.category.id);
    const nextId = ids[ids.indexOf(pending.id) + 1];
    const result = await postAction('deleteCategory', { id: pending.id });
    if (result?.type === 'failure' && result.status === 422 && result.data?.reason === 'notEmpty') {
      await invalidateAll();
      await tick();
      const count = (questionsByCategory.get(pending.id) ?? []).length;
      status = { text: t('adminApp.questions.delete.categoryBlockedBody', { count }), error: true };
      return;
    }
    if (!result || result.type !== 'success' || result.data?.type !== 'done')
      return t('adminApp.questions.errors.writeFailed');
    await invalidateAll();
    await tick();
    status = { text: t('adminApp.questions.delete.categoryDone', { category: pending.name }), error: false };
    focusAfterDialog =
      (nextId && isCategoryListed(nextId) && document.getElementById(`${nextId}-heading`)) ||
      document.getElementById(addCategoryId) ||
      totalLine;
  }

  /** Once a dialog has closed: focus the element a write chose, its opener being gone or no longer the place to be. */
  function handleDialogClose(): void {
    const target = focusAfterDialog;
    focusAfterDialog = undefined;
    target?.focus();
  }

  /** A toggle's action address: the list's own query followed by the action, so a submission, with or without JavaScript, lands on the list as it is filtered. */
  const questionAction = $derived.by(() => {
    const search = new URLSearchParams(page.url.search).toString();
    return `?${search ? `${search}&` : ''}/setQuestionDraft`;
  });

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

{#snippet rowActions(question: AdminQuestionRow)}
  {@const notReady = isQuestionNotReady(question)}
  <form method="POST" action={questionAction} use:enhance={submitQuestion(question.id)} class="contents">
    <input type="hidden" name="id" value={question.id} />
    <input type="hidden" name="draft" value={question.draft ? 'false' : 'true'} />
    <Button
      type="submit"
      id="{question.id}-visibility"
      color="secondary"
      class="w-auto"
      text={t(question.draft ? 'adminApp.questions.publish.question' : 'adminApp.questions.unpublish.question')}
      icon={question.draft ? 'show' : 'hide'}
      disabled={notReady}
      disabledReasonId={notReady ? `${question.id}-readiness` : undefined}
      aria-describedby="{question.id}-name"
      data-testid="admin-questions-row-visibility" />
  </form>
  <Button
    type="button"
    color="warning"
    class="w-auto"
    icon="trash"
    text={t('adminApp.questions.delete.question')}
    aria-describedby="{question.id}-name"
    onclick={() => openDelete(question.id)}
    data-testid="admin-questions-row-delete" />
{/snippet}

{#snippet headerActions(category: AdminQuestionCategoryRow)}
  {@const notReady = isCategoryNotReady(category)}
  <Button
    href={getRoute.current({ route: 'AdminAppQuestionCategory', categoryId: category.id })}
    class="w-auto"
    icon="create"
    text={t('adminApp.questions.category.edit')}
    aria-describedby="{category.id}-heading"
    data-testid="admin-questions-category-edit" />
  <Button
    id="{category.id}-visibility"
    class="w-auto"
    text={t(category.draft ? 'adminApp.questions.category.publish' : 'adminApp.questions.category.unpublish')}
    icon={category.draft ? 'show' : 'hide'}
    disabled={notReady}
    disabledReasonId={notReady ? `${category.id}-readiness` : undefined}
    aria-describedby="{category.id}-heading"
    onclick={() => openCategoryDialog(category.id)}
    data-testid="admin-questions-category-visibility" />
  <Button
    color="warning"
    class="w-auto"
    icon="trash"
    text={t('adminApp.questions.category.delete')}
    aria-describedby="{category.id}-heading"
    onclick={() => openCategoryDelete(category.id)}
    data-testid="admin-questions-category-delete" />
{/snippet}

{#snippet addCategory()}
  <Button
    href={getRoute.current('AdminAppQuestionCategoryNew')}
    class="w-auto"
    icon="create"
    text={t('adminApp.questions.actions.addCategory')} />
{/snippet}

{#snippet clearFilters()}
  <Button href={clearHref} text={t('adminApp.common.filters.clear')} class="w-auto" />
{/snippet}

<MainContent title={t('adminApp.questions.title')}>
  <p class="mb-md text-center">{t('adminApp.questions.intro')}</p>

  <div class="gap-md flex w-full flex-col">
    <StatusBanner
      mode="live"
      tone="success"
      message={status && !status.error ? status.text : ''}
      data-testid="admin-questions-status" />
    {#if status?.error}
      <StatusBanner mode="alert" tone="error" message={status.text} data-testid="admin-questions-refused" />
    {/if}

    {#if data.error}
      <StatusBanner
        mode="alert"
        tone="error"
        message={t('adminApp.questions.list.loadFailed')}
        data-testid="admin-questions-load-failed" />
    {:else}
      <div class="gap-sm flex flex-wrap items-center">
        <Button
          id={addCategoryId}
          href={getRoute.current('AdminAppQuestionCategoryNew')}
          variant="main"
          icon="create"
          class="w-auto"
          text={t('adminApp.questions.actions.addCategory')}
          data-testid="admin-questions-add-category" />
      </div>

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

      <!-- bind: keep — totalLine is a $state single ref; focused when a write takes an item and its category out of the list -->
      <p aria-live="polite" tabindex="-1" bind:this={totalLine} data-testid="admin-questions-total">
        {filtered
          ? t('adminApp.questions.list.shown', { shown: list.shown, total: list.total })
          : t('adminApp.questions.list.total', { count: list.total, categories: list.categoryCount })}
      </p>

      {#if list.categoryCount === 0}
        <EmptyState
          icon="list"
          message={t('adminApp.questions.list.empty')}
          action={addCategory}
          data-testid="admin-questions-empty" />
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
              counts={data.counts}
              {headerActions}
              {rowActions} />
          {/each}
        </div>
      {/if}
    {/if}
  </div>

  <!-- bind: keep — publishDialog is a $state single ref; opened from a category toggle's handler -->
  <ConfirmDialog
    bind:this={publishDialog}
    title={t('adminApp.questions.publish.categoryTitle', { category: pendingCategory?.name ?? '' })}
    confirmLabel={t('adminApp.questions.publish.categoryConfirm')}
    onConfirm={() => confirmCategory(true)}
    onClose={handleDialogClose}
    confirmTestId="admin-questions-publish-category-confirm">
    <p>{t('adminApp.questions.publish.categoryBody', { count: pendingCategory?.count ?? 0 })}</p>
    {#if pendingCategory && pendingCategory.drafts > 0}
      <p>{t('adminApp.questions.publish.categoryDraftsStay', { drafts: pendingCategory.drafts })}</p>
    {/if}
  </ConfirmDialog>

  <!-- bind: keep — unpublishDialog is a $state single ref; opened from a category toggle's handler -->
  <ConfirmDialog
    bind:this={unpublishDialog}
    title={t('adminApp.questions.unpublish.categoryTitle', { category: pendingCategory?.name ?? '' })}
    confirmLabel={t('adminApp.questions.unpublish.categoryConfirm')}
    onConfirm={() => confirmCategory(false)}
    onClose={handleDialogClose}
    confirmTestId="admin-questions-unpublish-category-confirm">
    <p>{t('adminApp.questions.unpublish.categoryBody', { count: pendingCategory?.count ?? 0 })}</p>
  </ConfirmDialog>

  <!-- bind: keep — deleteDialog is a $state single ref; opened from a row's Delete -->
  <ConfirmDialog
    bind:this={deleteDialog}
    tone="danger"
    title={t('adminApp.questions.delete.questionTitle', { question: pendingDelete?.name ?? '' })}
    confirmLabel={t('adminApp.questions.delete.questionConfirm')}
    typeToConfirm={pendingDelete?.phrase}
    pending={unpublishing}
    error={deleteError}
    onConfirm={confirmDelete}
    onClose={handleDialogClose}
    confirmTestId="admin-questions-delete-confirm">
    {#if pendingDelete}
      <DeleteQuestionBody
        counts={pendingDelete.counts}
        isDraft={pendingDelete.isDraft}
        reasonId={countsUnknownReasonId}
        pending={unpublishing}
        onUnpublishInstead={unpublishInstead} />
    {/if}
  </ConfirmDialog>

  <!-- bind: keep — countsUnknownDialog is a $state single ref; opened from a row's Delete while the answer counts are unknown -->
  <AdminDialog
    bind:this={countsUnknownDialog}
    title={t('adminApp.questions.delete.questionTitle', { question: pendingDelete?.name ?? '' })}
    pending={unpublishing}
    error={deleteError}
    onClose={handleDialogClose}
    data-testid="admin-questions-delete-counts-unknown">
    {#if pendingDelete}
      <DeleteQuestionBody
        counts={null}
        isDraft={pendingDelete.isDraft}
        reasonId={countsUnknownReasonId}
        showUnpublishButton={false}
        onUnpublishInstead={unpublishInstead} />
    {/if}
    {#snippet actions()}
      <div class="gap-sm flex w-full flex-col items-center">
        {#if pendingDelete && !pendingDelete.isDraft}
          <Button
            type="button"
            icon="hide"
            text={t('adminApp.questions.delete.unpublishInstead')}
            loading={unpublishing}
            onclick={unpublishInstead}
            data-testid="admin-questions-delete-unpublish-instead" />
        {/if}
        <Button
          type="button"
          variant="main"
          text={t('common.close')}
          onclick={() => countsUnknownDialog?.closeModal()}
          data-testid="admin-questions-delete-counts-unknown-close" />
      </div>
    {/snippet}
  </AdminDialog>

  <!-- bind: keep — deleteCategoryDialog is a $state single ref; opened from an empty category's Delete category -->
  <ConfirmDialog
    bind:this={deleteCategoryDialog}
    tone="danger"
    title={t('adminApp.questions.delete.categoryTitle', { category: pendingCategoryDelete?.name ?? '' })}
    confirmLabel={t('adminApp.questions.delete.categoryConfirm')}
    onConfirm={confirmCategoryDelete}
    onClose={handleDialogClose}
    confirmTestId="admin-questions-delete-category-confirm">
    <p>{t('adminApp.questions.delete.categoryBody')}</p>
  </ConfirmDialog>

  <!-- bind: keep — notDeletableDialog is a $state single ref; opened from the Delete category of a category that holds questions -->
  <AdminDialog
    bind:this={notDeletableDialog}
    title={t('adminApp.questions.delete.categoryBlockedTitle', { category: pendingCategoryDelete?.name ?? '' })}
    data-testid="admin-questions-category-not-deletable">
    <p>{t('adminApp.questions.delete.categoryBlockedBody', { count: pendingCategoryDelete?.count ?? 0 })}</p>
    {#snippet actions()}
      <div class="flex w-full flex-col items-center">
        <Button
          type="button"
          variant="main"
          text={t('common.close')}
          onclick={() => notDeletableDialog?.closeModal()}
          data-testid="admin-questions-category-not-deletable-close" />
      </div>
    {/snippet}
  </AdminDialog>
</MainContent>
