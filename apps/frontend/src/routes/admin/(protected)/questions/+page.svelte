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
- Import questions and Export questions follow Add category. Import is always enabled; Export is disabled, with its reason, while the project has no category. Each opens its dialog, which never navigates, and focus returns to the button when it closes. A saved import reloads the list and says what it created and updated in the page banner; an export names its file, its counts and the images it left out there.
- Add category, the page's focal action, opens the new-category page; it is shown whenever the list was read, and again in the empty state of a project with no category. After a category is created the page says so. Each category header has Edit category, which opens the category's page.
- Each category header's first action is Add question, described by the category's heading, which opens the new-question page with the category chosen; an empty category offers it again in its empty state. Each question's name is a link to its editor, and is plain text in reorder mode.
- After a question is deleted focus moves to its category heading, or to the total line when that heading is not listed; after a category is deleted, to the next category's heading, or to Add category when there is none.
- The page banner is always mounted, so an outcome written into it is announced; a refusal is shown in an alert banner below it. When the filters are set and a write takes the item out of the list, the banner says so and focus moves to the item's category heading, or to the total line when the category is no longer listed either.
- Reorder questions enters reorder mode, held in page state, not the URL. It is absent when the project has no category and disabled, with its reason, while a filter is set, since the order covers every question. In reorder mode the filters, the total line, Add category and every action give way to the instructions above the list and, after it, the kit's save row with Discard new order left of Save order, which stays at the bottom of the window while the list is on screen; each category and question has a drag handle, Move up and Move down, and questions move only within their own category. Sections and rows are rendered by position, so a focused Move button keeps focus. Each move, by button or by drag, is announced in an assertive live region that is always mounted; after a button move focus stays on the moved item's button of the same direction, else its other one, and after a drop it goes to the dropped item's Move up, else its Move down.
- Save order, disabled with its reason while nothing has moved, posts the whole order to `?/reorder` in one request; while it is pending every control is held. A saved order ends reorder mode, reloads the list, is announced in the page banner and returns focus to Reorder questions. A refusal keeps reorder mode and the arrangement, says so in a dismissible alert in the save row above Save order and returns focus to Save order; when the questions changed since the page was loaded, the alert offers Reload questions, which reloads the list, ends reorder mode and focuses Reorder questions. Discard new order restores the stored order and ends reorder mode without asking.
- While the order is changed, a navigation away is held and a danger dialog asks first: Cancel keeps the arrangement and focuses Save order, Leave without saving goes on. A full unload is held by the browser's own prompt.
-->

<script lang="ts">
  import { tick, untrack } from 'svelte';
  import { AdminDialog, ConfirmDialog } from '#lib/admin/components/dialog/index.ts';
  import { EmptyState } from '#lib/admin/components/emptyState/index.ts';
  import { FormActions } from '#lib/admin/components/formActions/index.ts';
  import { FormField } from '#lib/admin/components/formField/index.ts';
  import { AdminPage } from '#lib/admin/components/page/index.ts';
  import { StatusBanner } from '#lib/admin/components/statusBanner/index.ts';
  import { DeleteQuestionBody, QuestionCategorySection } from '#lib/admin/questions/components/index.ts';
  import { ExportDialog, ImportDialog } from '#lib/admin/questions/import/components/index.ts';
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
  import { createZoneSortable } from '#lib/admin/questions/reorderDrag.svelte.ts';
  import {
    arrangementOf,
    isUnchanged,
    moveCategory,
    moveCategoryBy,
    moveQuestion,
    moveQuestionBy,
    toReorderPayload
  } from '#lib/admin/questions/reorderModel.ts';
  import { listHref, searchParamsOf } from '#lib/admin/utils/urlList.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { createLiveAnnouncer } from '#lib/components/input/liveAnnouncer.svelte.ts';
  import { getAdminContext } from '#lib/contexts/admin/index.ts';
  import { applyAction, deserialize, enhance } from '$app/forms';
  import { beforeNavigate, goto, invalidateAll } from '$app/navigation';
  import { page } from '$app/state';
  import type { AdminQuestionCategoryRow, AdminQuestionRow } from '@openvaa/app-shared';
  import type { Attachment } from 'svelte/attachments';
  import type { ReorderDirection } from '#lib/admin/questions/components/index.ts';
  import type { ExportOutcome } from '#lib/admin/questions/import/components/index.ts';
  import type { ImportResult } from '#lib/admin/questions/import/importSession.svelte.ts';
  import type { QuestionListQuery } from '#lib/admin/questions/listQuery.ts';
  import type { ReadinessReason } from '#lib/admin/questions/readiness.ts';
  import type { ZoneSortable } from '#lib/admin/questions/reorderDrag.svelte.ts';
  import type { Arrangement } from '#lib/admin/questions/reorderModel.ts';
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
  const localeNames = $derived(projectLocaleNames(ctx.locale));

  /** The message of each outcome a publish action answers. */
  const QUESTION_NOTICE_KEYS: Readonly<Record<'published' | 'publishedHidden' | 'unpublished', TranslationKey>> = {
    published: 'adminApp.questions.publish.questionDone',
    publishedHidden: 'adminApp.questions.publish.questionDoneHidden',
    unpublished: 'adminApp.questions.unpublish.questionDone'
  };

  /** A form action's answer, as `deserialize` and `enhance` give it. */
  type ActionResult = ReturnType<typeof deserialize>;

  /** The latest outcome, as the page banner or, for a refusal, the alert banner shows it; `stale` adds Reload questions to the alert. */
  let status = $state<{ text: string; error: boolean; stale?: boolean } | null>(null);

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
  const exportReasonId = `${countsUnknownReasonId}-export-reason`;

  let importDialog = $state<ImportDialog | undefined>();
  let exportDialog = $state<ExportDialog | undefined>();

  /** Once an import is saved: reload the list and say what it saved. */
  async function handleImported({ created, updated }: ImportResult): Promise<void> {
    await invalidateAll();
    status = { text: t('adminApp.import.result.pageBanner', { created, updated }), error: false };
  }

  /** Once an export has started its download: name the file and its counts, and the images it left out. */
  function handleExported({ fileName, categories, questions, imageCount }: ExportOutcome): void {
    const done = t('adminApp.import.export.done', { fileName, categories, questions });
    status = {
      text: imageCount > 0 ? `${done} ${t('adminApp.import.export.doneImages', { count: imageCount })}` : done,
      error: false
    };
  }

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

  // Reorder mode

  /** The insertion cue drawn above or below a section, as `RankingInput` draws its drop cue. */
  const DROP_CUE_BEFORE =
    "before:bg-primary before:pointer-events-none before:absolute before:inset-x-0 before:-top-lg before:h-1 before:rounded-full before:content-['']";
  const DROP_CUE_AFTER =
    "after:bg-primary after:pointer-events-none after:absolute after:inset-x-0 after:-bottom-lg after:h-1 after:rounded-full after:content-['']";

  /** The classes of a section in reorder mode: dimmed while dragged, with the insertion cue where a dropped category would land. */
  function sectionDragClass(id: string, index: number): string {
    const gap = categorySortable.gap;
    const count = arrangement.categories.length;
    return [
      'relative',
      categorySortable.draggingId === id ? 'opacity-40' : '',
      gap === index ? DROP_CUE_BEFORE : '',
      gap === count && index === count - 1 ? DROP_CUE_AFTER : ''
    ]
      .filter(Boolean)
      .join(' ');
  }

  /** Whether the page is in reorder mode. */
  let reordering = $state(false);
  /** The order on screen in reorder mode. */
  let arrangement = $state<Arrangement>({ categories: [] });
  /** Whether Save order has posted and not yet been answered. */
  let saving = $state(false);
  /** Where a navigation held by the leave guard was going. */
  let pendingLeave = $state<URL | null>(null);
  /** Whether the admin chose to leave without saving, which releases the guard. */
  let leaving = false;
  let leaveDialog = $state<ConfirmDialog | undefined>();
  /** The element holding the categories, inside which the Move buttons are found. */
  let reorderRoot = $state<HTMLElement | undefined>();

  const storedArrangement = $derived(arrangementOf(data.categories, data.questions));
  const changed = $derived(reordering && !isUnchanged(arrangement, storedArrangement));
  const categoryById = $derived(new Map(data.categories.map((category) => [category.id, category])));

  const reorderReasonId = `${countsUnknownReasonId}-reorder-reason`;
  const reorderButtonId = `${countsUnknownReasonId}-reorder`;
  const saveOrderId = `${countsUnknownReasonId}-save-order`;

  const announcer = createLiveAnnouncer();

  /** Pointer dragging of the categories. */
  const categorySortable = createZoneSortable({
    ids: () => arrangement.categories.map(({ id }) => id),
    move: (id, toIndex) => {
      arrangement = moveCategory(arrangement, id, toIndex) ?? arrangement;
    },
    onDrop: (id, toIndex) => afterCategoryMove(id, toIndex, 'up'),
    disabled: () => saving
  });

  /** The ids of the project's categories, which key the question sortables. */
  const categoryKey = $derived(data.categories.map(({ id }) => id).join(','));

  /**
   * Each attachment is made once and handed out again, by item id. A handle attachment made anew while its item is dragged would end the drag, since a handle's removal ends the drag that started from it, and the section's `reorder` object is rebuilt each time the drag's gap moves.
   */
  function memoizedHandles(sortable: ZoneSortable): (id: string) => Attachment<HTMLElement> {
    const handles = new Map<string, Attachment<HTMLElement>>();
    return (id) => {
      let handle = handles.get(id);
      if (!handle) {
        handle = sortable.handle(id);
        handles.set(id, handle);
      }
      return handle;
    };
  }

  const categoryHandle = memoizedHandles(categorySortable);
  const categoryZone = categorySortable.zone();

  /** Pointer dragging of each category's questions, with its zone and handle attachments, by category id. */
  const questionSortables = $derived.by(() => {
    const ids = categoryKey ? categoryKey.split(',') : [];
    return new Map(
      ids.map((categoryId) => {
        const sortable = createZoneSortable({
          ids: () => arrangement.categories.find(({ id }) => id === categoryId)?.questionIds ?? [],
          move: (questionId, toIndex) => {
            arrangement = moveQuestion(arrangement, categoryId, questionId, toIndex) ?? arrangement;
          },
          onDrop: (questionId, toIndex) => afterQuestionMove(categoryId, questionId, toIndex, 'up'),
          disabled: () => saving
        });
        return [categoryId, { sortable, zone: sortable.zone(), handle: memoizedHandles(sortable) }];
      })
    );
  });

  /** A Move button of reorder mode, by its zone, the item's position and the direction. */
  function moveButton(zone: string, index: number, direction: ReorderDirection): HTMLButtonElement | null | undefined {
    return reorderRoot?.querySelector<HTMLButtonElement>(
      `[data-zone="${zone}"][data-index="${index}"][data-move="${direction}"]`
    );
  }

  /** Focus the item's Move button of `direction`, or its other one when that is disabled. */
  function focusMove(zone: string, index: number, direction: ReorderDirection): void {
    const same = moveButton(zone, index, direction);
    const target = same && !same.disabled ? same : moveButton(zone, index, direction === 'up' ? 'down' : 'up');
    target?.focus();
  }

  /** Once a category has moved: place focus on its Move button and announce its new position. */
  async function afterCategoryMove(id: string, index: number, direction: ReorderDirection): Promise<void> {
    await tick();
    focusMove('categories', index, direction);
    const category = categoryById.get(id);
    announcer.announce(
      t('adminApp.questions.reorder.movedCategory', {
        category: category ? categoryNameOf(category) : id,
        position: index + 1,
        count: arrangement.categories.length
      })
    );
  }

  /** Once a question has moved within its category: place focus on its Move button and announce its new position. */
  async function afterQuestionMove(
    categoryId: string,
    questionId: string,
    index: number,
    direction: ReorderDirection
  ): Promise<void> {
    await tick();
    focusMove(categoryId, index, direction);
    const question = questionById.get(questionId);
    const category = categoryById.get(categoryId);
    announcer.announce(
      t('adminApp.questions.reorder.movedQuestion', {
        question: question ? questionNameOf(question) : questionId,
        position: index + 1,
        count: arrangement.categories.find(({ id }) => id === categoryId)?.questionIds.length ?? 0,
        category: category ? categoryNameOf(category) : categoryId
      })
    );
  }

  function moveCategoryOneStep(id: string, direction: ReorderDirection): void {
    if (saving) return;
    const next = moveCategoryBy(arrangement, id, direction === 'up' ? -1 : 1);
    if (!next) return;
    arrangement = next;
    afterCategoryMove(
      id,
      next.categories.findIndex((category) => category.id === id),
      direction
    );
  }

  function moveQuestionOneStep(categoryId: string, questionId: string, direction: ReorderDirection): void {
    if (saving) return;
    const next = moveQuestionBy(arrangement, categoryId, questionId, direction === 'up' ? -1 : 1);
    if (!next) return;
    arrangement = next;
    const index = next.categories.find(({ id }) => id === categoryId)?.questionIds.indexOf(questionId) ?? -1;
    afterQuestionMove(categoryId, questionId, index, direction);
  }

  /** Leave reorder mode and focus Reorder questions. */
  async function endReorder(): Promise<void> {
    reordering = false;
    arrangement = { categories: [] };
    await tick();
    document.getElementById(reorderButtonId)?.focus();
  }

  async function enterReorder(): Promise<void> {
    if (filtered || reordering) return;
    arrangement = arrangementOf(data.categories, data.questions);
    status = null;
    reordering = true;
    await tick();
    focusMove('categories', 0, 'down');
  }

  /** Post the whole arrangement. A refusal keeps reorder mode and the arrangement so the save can be retried. */
  async function saveOrder(): Promise<void> {
    if (saving || !changed) return;
    saving = true;
    status = null;
    let result: ActionResult | null;
    try {
      result = await postAction('reorder', { order: JSON.stringify(toReorderPayload(arrangement)) });
    } finally {
      saving = false;
    }
    if (result?.type === 'success' && result.data?.type === 'reordered') {
      await invalidateAll();
      status = { text: t('adminApp.questions.reorder.saved'), error: false };
      await endReorder();
      return;
    }
    const stale = result?.type === 'failure' && result.status === 409 && result.data?.type === 'stale';
    status = {
      text: t(stale ? 'adminApp.questions.reorder.stale' : 'adminApp.questions.reorder.failed'),
      error: true,
      stale
    };
    await tick();
    document.getElementById(saveOrderId)?.focus();
  }

  /** After a stale refusal: read the list again and leave reorder mode. */
  async function reloadQuestions(): Promise<void> {
    await invalidateAll();
    status = null;
    await endReorder();
  }

  async function discardOrder(): Promise<void> {
    if (saving) return;
    status = null;
    await endReorder();
  }

  beforeNavigate((navigation) => {
    if (leaving || !changed || navigation.type === 'leave') return;
    navigation.cancel();
    if (!navigation.to) return;
    pendingLeave = navigation.to.url;
    leaveDialog?.openModal();
  });

  /** Once the leave dialog has closed: go on to where the navigation was going, or, after Cancel, focus Save order. */
  function handleLeaveClose(): void {
    const target = pendingLeave;
    pendingLeave = null;
    if (leaving && target) {
      if (target.origin === window.location.origin) goto(target);
      else window.location.assign(target);
      return;
    }
    leaving = false;
    document.getElementById(saveOrderId)?.focus();
  }

  $effect(() => {
    if (!changed) return;
    function holdUnload(event: BeforeUnloadEvent): void {
      event.preventDefault();
    }
    window.addEventListener('beforeunload', holdUnload);
    return () => window.removeEventListener('beforeunload', holdUnload);
  });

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

{#snippet nameCell(question: AdminQuestionRow)}
  <a
    href={getRoute.current({ route: 'AdminAppQuestion', questionId: question.id })}
    class="link font-bold"
    data-testid="admin-questions-row-edit">{questionNameOf(question)}</a>
{/snippet}

{#snippet addQuestion(category: AdminQuestionCategoryRow, testId: string)}
  <Button
    href="{getRoute.current('AdminAppQuestionNew')}?category={encodeURIComponent(category.id)}"
    class="w-auto"
    icon="create"
    text={t('adminApp.questions.editor.addQuestion')}
    aria-describedby="{category.id}-heading"
    data-testid={testId} />
{/snippet}

{#snippet emptyAction(category: AdminQuestionCategoryRow)}
  {@render addQuestion(category, 'admin-questions-category-empty-add-question')}
{/snippet}

{#snippet headerActions(category: AdminQuestionCategoryRow)}
  {@const notReady = isCategoryNotReady(category)}
  {@render addQuestion(category, 'admin-questions-category-add-question')}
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

{#snippet refusal(
  refused: { text: string; error: boolean; stale?: boolean },
  focusAfterDismiss?: () => HTMLElement | null
)}
  <StatusBanner
    mode="alert"
    tone="error"
    message={refused.text}
    dismissKey={refused}
    {focusAfterDismiss}
    data-testid="admin-questions-refused">
    {#if refused.stale}
      <Button
        type="button"
        class="w-auto"
        text={t('adminApp.questions.reorder.reload')}
        onclick={reloadQuestions}
        data-testid="admin-questions-reorder-reload" />
    {/if}
  </StatusBanner>
{/snippet}

{#snippet clearFilters()}
  <Button href={clearHref} text={t('adminApp.common.filters.clear')} class="w-auto" />
{/snippet}

<AdminPage title={t('adminApp.questions.title')}>
  {#snippet ingress()}
    <p>{t('adminApp.questions.intro')}</p>
  {/snippet}

  <div class="gap-md flex w-full flex-col">
    <StatusBanner
      mode="live"
      tone="success"
      message={status && !status.error ? status.text : ''}
      dismissKey={status}
      data-testid="admin-questions-status" />
    {#if status?.error && !reordering}
      {@render refusal(status)}
    {/if}
    <div aria-live="assertive" aria-atomic="true" class="sr-only" data-testid="admin-questions-reorder-announcer">
      {announcer.message}
    </div>

    {#if data.error}
      <StatusBanner
        mode="alert"
        tone="error"
        message={t('adminApp.questions.list.loadFailed')}
        data-testid="admin-questions-load-failed" />
    {:else if reordering}
      <StatusBanner
        mode="static"
        tone="info"
        message={t('adminApp.questions.reorder.instructions')}
        data-testid="admin-questions-reorder-instructions" />

      <!-- bind: keep — reorderRoot is a $state single ref; the Move buttons to focus after a move are found inside it -->
      <div class="gap-xxl flex flex-col" bind:this={reorderRoot} {@attach categoryZone}>
        {#each arrangement.categories as arranged, index (index)}
          {@const category = categoryById.get(arranged.id)}
          {@const questionDrag = questionSortables.get(arranged.id)}
          {#if category}
            <QuestionCategorySection
              section={{
                category,
                questions: questionsByCategory.get(category.id) ?? [],
                questionCount: arranged.questionIds.length
              }}
              categoryQuestions={questionsByCategory.get(category.id) ?? []}
              counts={data.counts}
              reorder={{
                index,
                count: arrangement.categories.length,
                questionOrder: arranged.questionIds,
                onmoveCategory: (direction) => moveCategoryOneStep(category.id, direction),
                onmoveQuestion: (questionId, direction) => moveQuestionOneStep(category.id, questionId, direction),
                categoryHandle: categoryHandle(category.id),
                questionHandle: questionDrag?.handle,
                questionZone: questionDrag?.zone,
                draggingQuestionId: questionDrag?.sortable.draggingId,
                questionGap: questionDrag?.sortable.gap,
                disabled: saving
              }}
              class={sectionDragClass(category.id, index)}
              data-reorder-item="" />
          {/if}
        {/each}
      </div>
      <FormActions
        submitType="button"
        onSubmit={saveOrder}
        submitLabel={t('adminApp.questions.reorder.save')}
        submitId={saveOrderId}
        pending={saving}
        submitDisabled={!changed}
        submitDisabledReason={t('adminApp.questions.reorder.unchanged')}
        onCancel={discardOrder}
        cancelLabel={t('adminApp.questions.reorder.discard')}
        statusLive={false}
        submitTestId="admin-questions-reorder-save"
        cancelTestId="admin-questions-reorder-discard">
        {#snippet messages()}
          {#if status?.error}
            {@render refusal(status, () => document.getElementById(saveOrderId))}
          {/if}
        {/snippet}
      </FormActions>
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
        <Button
          type="button"
          icon="upload"
          class="w-auto"
          text={t('adminApp.import.actions.import')}
          onclick={() => {
            status = null;
            importDialog?.openModal();
          }}
          data-testid="admin-questions-import" />
        <Button
          type="button"
          icon="download"
          class="w-auto"
          text={t('adminApp.import.actions.export')}
          disabled={data.categories.length === 0}
          disabledReasonId={data.categories.length === 0 ? exportReasonId : undefined}
          onclick={() => {
            status = null;
            exportDialog?.openModal();
          }}
          data-testid="admin-questions-export" />
        {#if data.categories.length === 0}
          <p id={exportReasonId} class="small-info">{t('adminApp.import.export.nothing')}</p>
        {/if}
        {#if list.categoryCount > 0}
          <Button
            id={reorderButtonId}
            type="button"
            icon="sort"
            class="w-auto"
            text={t('adminApp.questions.actions.reorder')}
            disabled={filtered}
            disabledReasonId={filtered ? reorderReasonId : undefined}
            onclick={enterReorder}
            data-testid="admin-questions-reorder" />
          {#if filtered}
            <p id={reorderReasonId} class="small-info">{t('adminApp.questions.reorder.filtersActive')}</p>
          {/if}
        {/if}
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
              {rowActions}
              {nameCell}
              {emptyAction} />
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

  <!-- bind: keep — leaveDialog is a $state single ref; opened by the leave guard while the new order is unsaved -->
  <ConfirmDialog
    bind:this={leaveDialog}
    tone="danger"
    title={t('adminApp.questions.reorder.leaveTitle')}
    confirmLabel={t('adminApp.questions.reorder.leaveConfirm')}
    onConfirm={() => {
      leaving = true;
    }}
    onClose={handleLeaveClose}
    confirmTestId="admin-questions-reorder-leave-confirm">
    <p>{t('adminApp.questions.reorder.leaveBody')}</p>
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

  <!-- bind: keep — importDialog is a $state single ref; the toolbar's Import opens it imperatively -->
  <ImportDialog
    bind:this={importDialog}
    {postAction}
    {locales}
    defaultLocale={locales[0]}
    onImported={handleImported}
    data-testid="admin-import-dialog" />

  <!-- bind: keep — exportDialog is a $state single ref; the toolbar's Export opens it imperatively -->
  <ExportDialog
    bind:this={exportDialog}
    {postAction}
    {locales}
    counts={{ categories: data.categories.length, questions: data.questions.length }}
    onExported={handleExported}
    data-testid="admin-export-dialog" />
</AdminPage>
