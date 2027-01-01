<!--@component

# Admin question list

The project's questions in one table, below the headings of their categories, with their types, scopes, answer counts and statuses.

- The whole project is loaded at once, and searched, filtered and sorted on the page; the view lives in the URL, so it can be reloaded, bookmarked and shared, and changing it does not run the load again.
- The election and constituency columns and filters are there only when the project has several of them.
- A question's menu edits, publishes or unpublishes, duplicates, moves and deletes it. A draft that lacks something shows what, and its Publish is disabled with the same reason. A category's heading has a menu of its own.
- Selected questions are published, unpublished, moved and deleted together; what could not be done is said.
- Questions and categories are put in order by dragging them, or with Move up and Move down. Each move is saved at once, shown before it is saved, and announced. The order can be changed only while the list is neither filtered nor sorted, as a move's place is among all the questions.
- A move of answered questions between opinion and information categories is asked about first, since it changes what the results are based on.
- When the questions changed since the page was loaded, a move is refused and the alert offers to reload them.
- When a filter is set and a write takes the question out of the list, the banner says so. Focus then moves to the menu of its category, or to the page's title when that is not listed either.
- A list that could not be read says so; answer counts that could not be read are said to be unavailable, and the list is still shown.
-->

<script lang="ts">
  import { SERVED_ENTITY_TYPES } from '@openvaa/app-shared';
  import { QUESTION_TYPE } from '@openvaa/data';
  import { onMount, tick } from 'svelte';
  import { CollectionList } from '#lib/admin/components/collectionList/index.ts';
  import { ConfirmDialog } from '#lib/admin/components/dialog/index.ts';
  import { isNarrowed } from '#lib/admin/components/filterBar/index.ts';
  import { IconText } from '#lib/admin/components/iconText/index.ts';
  import { AiDraftReview } from '#lib/admin/components/languageFeatures/index.ts';
  import { AdminPage } from '#lib/admin/components/page/index.ts';
  import { createRowSelection } from '#lib/admin/components/selection/index.ts';
  import { StatusBanner } from '#lib/admin/components/statusBanner/index.ts';
  import { focusTableMenu } from '#lib/admin/components/table/index.ts';
  import {
    DeleteQuestionsDialog,
    MoveQuestionsDialog,
    QuestionBulkActions
  } from '#lib/admin/questions/components/index.ts';
  import { groupQuestionsByCategory } from '#lib/admin/questions/groupQuestions.ts';
  import { ExportDialog, ImportDialog } from '#lib/admin/questions/import/components/index.ts';
  import {
    categoryTitle,
    QUESTION_TYPE_KEYS,
    questionTitle,
    STATUS_ICONS,
    STATUS_KEYS
  } from '#lib/admin/questions/labels.ts';
  import { buildQuestionList, effectiveScope } from '#lib/admin/questions/listModel.ts';
  import {
    QUESTION_LIST_CATEGORY_TYPES,
    QUESTION_LIST_QUERY,
    QUESTION_LIST_STATUSES
  } from '#lib/admin/questions/listQuery.ts';
  import { categoryReadiness, questionReadiness } from '#lib/admin/questions/readiness.ts';
  import { readinessMessage, readinessReasonList } from '#lib/admin/questions/readinessMessages.ts';
  import {
    arrangementOf,
    categoryMoves,
    moveCategory,
    placeQuestions,
    toReorderPayload
  } from '#lib/admin/questions/reorderModel.ts';
  import { scopeChoicesOf } from '#lib/admin/questions/scopeChoices.ts';
  import { refusalReason } from '#lib/admin/utils/actionRefusal.ts';
  import { projectLocaleNames, projectLocales } from '#lib/admin/utils/localeNames.ts';
  import { Button } from '#lib/components/button/index.ts';
  import { createLiveAnnouncer } from '#lib/components/input/liveAnnouncer.svelte.ts';
  import { getAdminContext } from '#lib/contexts/admin/index.ts';
  import { getDefaultLocale } from '#lib/i18n/index.ts';
  import { goto, refreshAll } from '$app/navigation';
  import { page } from '$app/state';
  import type { AdminQuestionCategoryRow } from '@openvaa/app-shared';
  import type { ImportResult } from '#lib/admin/collections/import/importSession.svelte.ts';
  import type { ActionItem } from '#lib/admin/components/actionMenu/index.ts';
  import type { FilterField } from '#lib/admin/components/filterBar/index.ts';
  import type { PageTool } from '#lib/admin/components/page/index.ts';
  import type { AdminColumn, AdminTableDrop } from '#lib/admin/components/table/index.ts';
  import type { ExportOutcome } from '#lib/admin/questions/import/components/index.ts';
  import type { QuestionListRow } from '#lib/admin/questions/listModel.ts';
  import type { ReadinessReason } from '#lib/admin/questions/readiness.ts';
  import type { Arrangement } from '#lib/admin/questions/reorderModel.ts';
  import type { AdminCommands } from '#lib/commands/admin/adminCommands.type.ts';
  import type { TranslationKey } from '#types/index.ts';
  import type { PageData } from './$types';

  let { data }: { data: PageData } = $props();

  // `t`, `getRoute` and `commands` are stable references; `locale` is a reactive accessor and is read as `ctx.locale`.
  const ctx = getAdminContext();
  const { t, getRoute, commands } = ctx;

  const TEST_ID = 'admin-questions';
  const locales = projectLocales();
  const localeNames = $derived(projectLocaleNames(ctx.locale));

  ////////////////////////////////////////////////////////////////////
  // The list
  ////////////////////////////////////////////////////////////////////

  const query = $derived(QUESTION_LIST_QUERY.parse(new URLSearchParams(page.url.search)));

  /** An order that is being saved, which the list shows meanwhile. */
  let pendingOrder = $state.raw<Arrangement | null>(null);
  const arrangement = $derived(pendingOrder ?? arrangementOf(data.categories, data.questions));
  const list = $derived(
    buildQuestionList({
      categories: data.categories,
      questions: data.questions,
      arrangement,
      counts: data.counts,
      query,
      locale: ctx.locale,
      typeName: (type) => t(QUESTION_TYPE_KEYS[type])
    })
  );
  const categoryById = $derived(new Map(data.categories.map((category) => [category.id, category])));
  const questionById = $derived(new Map(data.questions.map((question) => [question.id, question])));
  /** Every question of each category, whatever the filters. */
  const questionsByCategory = $derived(groupQuestionsByCategory(data.questions));

  const scopeChoices = $derived(scopeChoicesOf(data.electionData, data.constituencyData));
  const elections = $derived(scopeChoices?.elections ?? []);
  const constituencies = $derived(scopeChoices?.constituencies ?? []);
  const scopeNames = $derived(new Map([...elections, ...constituencies].map(({ id, name }) => [id, name])));

  const filterFields = $derived.by((): Array<FilterField> => {
    const fields: Array<FilterField> = [
      { type: 'search', name: 'q', value: query.q, placeholder: t('adminApp.questions.search') }
    ];
    function add(
      name: 'type' | 'election' | 'constituency' | 'entityType' | 'categoryType' | 'status',
      label: string,
      options: Extract<FilterField, { type: 'select' }>['options']
    ): void {
      fields.push({ type: 'select', name, label, value: query[name]?.join(), options, multiple: true });
    }
    add(
      'type',
      t('adminApp.questions.columns.type'),
      Object.values(QUESTION_TYPE).map((value) => ({ value, label: t(QUESTION_TYPE_KEYS[value]) }))
    );
    if (elections.length > 1)
      add(
        'election',
        t('adminApp.common.filters.election'),
        elections.map(({ id, name }) => ({ value: id, label: name }))
      );
    if (constituencies.length > 1)
      add('constituency', t('adminApp.common.filters.constituency'), ({ election }) => {
        const chosen = elections.filter(({ id }) => election?.split(',').includes(id));
        return constituencies
          .filter(({ id }) => !chosen.length || chosen.some(({ constituencyIds }) => constituencyIds.includes(id)))
          .map(({ id, name }) => ({ value: id, label: name }));
      });
    add(
      'entityType',
      t('adminApp.questions.filters.entityType'),
      SERVED_ENTITY_TYPES.map((value) => ({ value, label: t(`adminApp.questions.entityTypes.${value}`) }))
    );
    add(
      'categoryType',
      t('adminApp.questions.filters.categoryType'),
      QUESTION_LIST_CATEGORY_TYPES.map((value) => ({ value, label: t(`adminApp.questions.categoryTypes.${value}`) }))
    );
    add(
      'status',
      t('adminApp.questions.filters.status'),
      QUESTION_LIST_STATUSES.map((value) => ({ value, label: t(STATUS_KEYS[value]) }))
    );
    return fields;
  });
  const filtered = $derived(isNarrowed(filterFields));

  const columns = $derived.by((): Array<AdminColumn<QuestionListRow>> => {
    const scope = { cell: scopeCell, hideBelow: 'xl' } as const;
    return [
      {
        id: 'name',
        header: t('adminApp.questions.columns.question'),
        rowHeader: true,
        sortable: true,
        cell: nameCell,
        cellClass: 'wrap-anywhere hyphens-auto'
      },
      {
        id: 'type',
        header: t('adminApp.questions.columns.type'),
        sortable: true,
        filter: 'type',
        cell: typeCell,
        hideBelow: 'sm'
      },
      ...(elections.length > 1
        ? [{ id: 'election_ids', header: t('adminApp.common.filters.election'), filter: 'election', ...scope }]
        : []),
      ...(constituencies.length > 1
        ? [
            {
              id: 'constituency_ids',
              header: t('adminApp.common.filters.constituency'),
              filter: 'constituency',
              ...scope
            }
          ]
        : []),
      { id: 'entity_type', header: t('adminApp.questions.filters.entityType'), filter: 'entityType', ...scope },
      {
        id: 'candidates',
        header: t('adminApp.questions.columns.candidateAnswers'),
        sortable: true,
        numeric: true,
        cell: countCell,
        hideBelow: 'md'
      },
      {
        id: 'organizations',
        header: t('adminApp.questions.columns.partyAnswers'),
        sortable: true,
        numeric: true,
        cell: countCell,
        hideBelow: 'lg'
      },
      {
        id: 'status',
        header: t('adminApp.questions.columns.status'),
        sortable: true,
        filter: 'status',
        cell: statusCell
      }
    ];
  });

  const selection = createRowSelection<QuestionListRow>({
    rows: () => list.rows,
    rowId: ({ id }) => id,
    queryKey: () => page.url.search,
    label: (row) => t('adminApp.questions.bulk.selectRow', { name: nameOf(row) }),
    selectAllLabel: () => t('adminApp.questions.bulk.selectAll')
  });

  function nameOf({ question }: Pick<QuestionListRow, 'question'>): string {
    return questionTitle(question, ctx.locale, t);
  }

  function categoryName(id: string): string {
    const category = categoryById.get(id);
    return category ? categoryTitle(category, ctx.locale, t) : '';
  }

  const readinessOptions = $derived({
    t,
    locale: ctx.locale,
    localeNames,
    questionName: (id: string) => {
      const question = questionById.get(id);
      return question ? questionTitle(question, ctx.locale, t) : id;
    }
  });

  /** What a draft question lacks before it may be published. */
  function lackOf({ question }: QuestionListRow): Array<ReadinessReason> {
    return question.draft ? questionReadiness(question, locales) : [];
  }

  ////////////////////////////////////////////////////////////////////
  // Outcomes
  ////////////////////////////////////////////////////////////////////

  let hadDrafts = false;
  /** Whether the review of drafts is shown: from the first draft on, also after the last one is reviewed. */
  const reviewShown = $derived.by(() => {
    if (data.drafts?.length !== 0) hadDrafts = true;
    return hadDrafts;
  });

  /** The latest outcome, in the live banner or, for a refusal, in the alert; `stale` adds Reload questions to it. */
  let status = $state.raw<{ text: string; error?: boolean; stale?: boolean } | null>(null);
  const announcer = createLiveAnnouncer();

  /** Opened on a category just created, which `?created=<id>` names: say so, and take the parameter out of the address so a reload does not say it again. An id that is not one of the loaded categories is dropped silently. */
  onMount(() => {
    const url = new URL(page.url.href);
    const id = url.searchParams.get('created');
    if (id === null) return;
    if (categoryById.has(id))
      status = { text: t('adminApp.questions.category.created', { category: categoryName(id) }) };
    url.searchParams.delete('created');
    // A task, not a microtask: on a page loaded with the parameter, the router starts only after the first mount.
    setTimeout(() => goto(url, { replace: true, shallow: true, state: page.state }));
  });

  /** Read the list again after a write. */
  async function reload(): Promise<void> {
    await refreshAll();
    await tick();
  }

  /**
   * Read the list again and say what was done.
   * @param text - What was done.
   * @param id - The question it was done to, which the filters may now leave out.
   */
  async function reportDone(text: string, id?: string): Promise<void> {
    await reload();
    const left = filtered && !!id && questionById.has(id) && !list.rows.some((row) => row.id === id);
    status = { text: left ? `${text} ${t('adminApp.questions.list.leftFilter')}` : text };
  }

  /** Give focus to the menu of a question, else to its category's, else to the page's title. */
  function focusQuestion(id: string, categoryId: string): void {
    if (!focusTableMenu(id) && !focusTableMenu(categoryId, 'group')) focusTitle();
  }

  function focusTitle(): void {
    document.querySelector<HTMLElement>('h1')?.focus();
  }

  /** The text of a refusal of a publish: what the item lacks, or that the change was not saved. */
  function refusalOf(result: Awaited<ReturnType<AdminCommands['setQuestionDraft']>>, item: string): string {
    if (result.type === 'failure' && result.data.type === 'notReady')
      return t('adminApp.questions.publish.refused', {
        item,
        reasons: readinessReasonList(result.data.reasons, readinessOptions)
      });
    return t('adminApp.questions.errors.writeFailed');
  }

  ////////////////////////////////////////////////////////////////////
  // Questions
  ////////////////////////////////////////////////////////////////////

  /** The message of each outcome a publish Command answers. */
  const NOTICE_KEYS: Readonly<Record<'published' | 'publishedHidden' | 'unpublished', TranslationKey>> = {
    published: 'adminApp.questions.publish.questionDone',
    publishedHidden: 'adminApp.questions.publish.questionDoneHidden',
    unpublished: 'adminApp.questions.unpublish.questionDone'
  };

  let moveDialog = $state<MoveQuestionsDialog | undefined>();
  let deleteDialog = $state<DeleteQuestionsDialog | undefined>();

  function questionActions(row: QuestionListRow): Array<ActionItem> {
    const { id, question, category } = row;
    const lack = lackOf(row);
    const peers = arrangement.categories.find((arranged) => arranged.id === category.id)?.questionIds ?? [];
    const at = peers.indexOf(id);
    return [
      {
        label: t('adminApp.questions.actions.edit'),
        icon: 'create',
        href: getRoute.current({ route: 'AdminAppQuestion', questionId: id }),
        testId: `${TEST_ID}-row-menu-edit`
      },
      {
        label: t(question.draft ? 'adminApp.questions.publish.question' : 'adminApp.questions.unpublish.question'),
        icon: question.draft ? 'show' : 'hide',
        disabled: lack.length > 0,
        disabledReason: readinessMessage(lack, readinessOptions),
        onSelect: () => toggleQuestion(row),
        testId: `${TEST_ID}-row-visibility`
      },
      {
        label: t('adminApp.questions.actions.duplicate'),
        icon: 'copy',
        onSelect: () => duplicate(row),
        testId: `${TEST_ID}-row-duplicate`
      },
      ...moveItems(at, peers.length, `${TEST_ID}-row`, (index) =>
        saveOrder(placeQuestions(arrangement, [id], category.id, index), () => {
          announceQuestion(id);
          focusTableMenu(id);
        })
      ),
      {
        label: t('adminApp.questions.actions.move'),
        icon: 'move',
        onSelect: () => moveDialog?.open([id]),
        testId: `${TEST_ID}-row-move`
      },
      {
        label: t('adminApp.questions.actions.delete'),
        icon: 'trash',
        danger: true,
        separated: true,
        onSelect: () => deleteDialog?.open([row]),
        testId: `${TEST_ID}-row-delete`
      }
    ];
  }

  async function toggleQuestion(row: QuestionListRow): Promise<void> {
    const { id, question, category } = row;
    const name = nameOf(row);
    status = null;
    const result = await commands.setQuestionDraft({ id, draft: !question.draft });
    if (result.type !== 'success') {
      status = { text: refusalOf(result, name), error: true };
      return;
    }
    await reportDone(t(NOTICE_KEYS[result.data.notice], { question: name }), id);
    focusQuestion(id, category.id);
  }

  async function duplicate(row: QuestionListRow): Promise<void> {
    status = null;
    const result = await commands.duplicateQuestion({ id: row.id });
    if (result.type !== 'success') {
      status = { text: t('adminApp.questions.errors.writeFailed'), error: true };
      return;
    }
    const text = t('adminApp.questions.duplicate.done', { question: nameOf(row) });
    await reportDone(
      result.data.isMediaLeftOut ? `${text} ${t('adminApp.questions.duplicate.media')}` : text,
      result.data.id
    );
  }

  /** Publish or unpublish the selected questions one after the other, and say how many were and were not. */
  async function setDraftOfMany(rows: ReadonlyArray<QuestionListRow>, draft: boolean): Promise<void> {
    status = null;
    const asked = rows.filter(({ question }) => question.draft !== draft);
    const ready = asked.filter((row) => draft || !lackOf(row).length);
    let failed = 0;
    for (const { id } of ready) if ((await commands.setQuestionDraft({ id, draft })).type !== 'success') failed++;
    const done = ready.length - failed;
    const texts = [
      done && t(draft ? 'adminApp.questions.bulk.unpublished' : 'adminApp.questions.bulk.published', { count: done }),
      asked.length > ready.length && t('adminApp.questions.bulk.notReady', { count: asked.length - ready.length }),
      failed && t('adminApp.questions.bulk.failed', { count: failed })
    ];
    await reload();
    selection.clear();
    status = { text: texts.filter(Boolean).join(' '), error: failed > 0 };
  }

  async function handleDeleted(text: string): Promise<void> {
    selection.clear();
    await reportDone(text);
  }

  async function handleDeleteFailed(text: string): Promise<void> {
    await reload();
    selection.clear();
    status = { text, error: true };
  }

  ////////////////////////////////////////////////////////////////////
  // The order
  ////////////////////////////////////////////////////////////////////

  /** Whether a place in the list is a place in the order. */
  const canReorder = $derived(!filtered && !query.sort && !pendingOrder);
  /** A move between opinion and information categories that waits to be confirmed. */
  let askedMove = $state.raw<{
    order: Arrangement;
    onSaved: () => void;
    total: number | null;
    category: string;
  } | null>(null);
  let moveConfirm = $state<ConfirmDialog | undefined>();

  /** Move up and Move down. */
  function moveItems(at: number, count: number, testId: string, moveTo: (index: number) => void): Array<ActionItem> {
    const off = { disabledReason: canReorder || pendingOrder ? undefined : t('adminApp.questions.reorder.off') };
    return [
      {
        label: t('adminApp.questions.actions.moveUp'),
        icon: 'moveUp',
        separated: true,
        disabled: !canReorder || at <= 0,
        onSelect: () => moveTo(at - 1),
        testId: `${testId}-up`,
        ...off
      },
      {
        label: t('adminApp.questions.actions.moveDown'),
        icon: 'moveDown',
        disabled: !canReorder || at >= count - 1,
        onSelect: () => moveTo(at + 1),
        testId: `${testId}-down`,
        ...off
      }
    ];
  }

  /**
   * Save an order, which the list shows at once.
   * @param order - The order, or `null` for a move that changes nothing.
   * @param onSaved - Called once the saved order is in the list.
   * @param confirmed - Whether a move that changes what the results are based on has been agreed to.
   */
  async function saveOrder(order: Arrangement | null, onSaved: () => void, confirmed = false): Promise<void> {
    if (!order || (pendingOrder && !confirmed)) return;
    pendingOrder = order;
    status = null;
    const moved = categoryMoves(order, data.questions);
    const result = await commands.reorderQuestions({ order: toReorderPayload(order), moved, confirmed });
    if (result.type === 'failure' && result.data.type === 'confirm') {
      const to = order.categories.find(({ questionIds }) => questionIds.includes(moved[0]?.id));
      askedMove = { order, onSaved, total: result.data.total, category: to ? categoryName(to.id) : '' };
      await tick();
      moveConfirm?.openModal();
      return;
    }
    if (result.type === 'success') await reload();
    pendingOrder = null;
    await tick();
    if (result.type === 'success') return onSaved();
    const stale = result.type === 'failure' && result.data.type === 'stale';
    status = { text: t(`adminApp.questions.reorder.${stale ? 'stale' : 'failed'}`), error: true, stale };
  }

  function handleDrop(drop: AdminTableDrop): void {
    if (drop.type === 'group')
      saveOrder(moveCategory(arrangement, drop.id, drop.index), () => announceCategory(drop.id));
    else saveOrder(placeQuestions(arrangement, [drop.id], drop.group!, drop.index), () => announceQuestion(drop.id));
  }

  function announceQuestion(id: string): void {
    const category = arrangement.categories.find(({ questionIds }) => questionIds.includes(id));
    if (!category) return;
    announcer.announce(
      t('adminApp.questions.reorder.movedQuestion', {
        question: readinessOptions.questionName(id),
        position: category.questionIds.indexOf(id) + 1,
        count: category.questionIds.length,
        category: categoryName(category.id)
      })
    );
  }

  function announceCategory(id: string): void {
    announcer.announce(
      t('adminApp.questions.reorder.movedCategory', {
        category: categoryName(id),
        position: arrangement.categories.findIndex((category) => category.id === id) + 1,
        count: arrangement.categories.length
      })
    );
  }

  /** Move questions to the end of a category. */
  function moveTo(ids: ReadonlyArray<string>, categoryId: string): void {
    const count = ids.length;
    saveOrder(placeQuestions(arrangement, ids, categoryId), () => {
      selection.clear();
      status = { text: t('adminApp.questions.move.done', { count, category: categoryName(categoryId) }) };
      focusQuestion(ids[0], categoryId);
    });
  }

  /** Add a category for questions to move to, of the type of the first one's category, so that the move does not change what the answers are used for. */
  async function createCategory(name: string, ids: ReadonlyArray<string>): Promise<{ id: string } | { error: string }> {
    const type = categoryById.get(questionById.get(ids[0])?.category_id ?? '')?.category_type ?? null;
    const result = await commands.createQuestionCategory({
      category: {
        name: { [getDefaultLocale()]: name },
        short_name: {},
        info: {},
        category_type: type,
        election_ids: [],
        constituency_ids: [],
        entity_type: []
      }
    });
    if (result.type !== 'success') return { error: t('adminApp.questions.errors.writeFailed') };
    await reload();
    return { id: result.data.id };
  }

  ////////////////////////////////////////////////////////////////////
  // Categories
  ////////////////////////////////////////////////////////////////////

  /** The category whose dialog is open. */
  let askedCategory = $state.raw<{ id: string; name: string; count: number; drafts: number } | null>(null);
  let publishDialog = $state<ConfirmDialog | undefined>();
  let unpublishDialog = $state<ConfirmDialog | undefined>();
  let deleteCategoryDialog = $state<ConfirmDialog | undefined>();

  const groups = $derived({
    items: list.categories.map((category) => ({ id: category.id, name: categoryTitle(category, ctx.locale, t) })),
    of: ({ category }: QuestionListRow) => category.id,
    summary: categorySummary,
    edit: (id: string) => ({
      href: getRoute.current({ route: 'AdminAppQuestionCategory', categoryId: id }),
      label: t('adminApp.questions.category.editTitle', {
        category: categoryTitle(categoryById.get(id)!, ctx.locale, t)
      })
    }),
    actions: categoryActions,
    showEmpty: !filtered
  });

  /** What a draft category lacks before it may be published. */
  function lackOfCategory(category: AdminQuestionCategoryRow): Array<ReadinessReason> {
    return category.draft ? categoryReadiness(category, questionsByCategory.get(category.id) ?? [], locales) : [];
  }

  function categoryActions(id: string): Array<ActionItem> {
    const category = categoryById.get(id)!;
    const lack = lackOfCategory(category);
    const at = arrangement.categories.findIndex((arranged) => arranged.id === id);
    const isEmpty = !questionsByCategory.get(id)?.length;
    const testId = `${TEST_ID}-category`;
    return [
      {
        label: t('adminApp.questions.actions.addHere'),
        icon: 'add',
        href: `${getRoute.current('AdminAppQuestionNew')}?category=${encodeURIComponent(id)}`,
        testId: `${testId}-add-question`
      },
      {
        label: t('adminApp.questions.category.edit'),
        icon: 'create',
        href: getRoute.current({ route: 'AdminAppQuestionCategory', categoryId: id }),
        testId: `${testId}-edit`
      },
      {
        label: t(category.draft ? 'adminApp.questions.category.publish' : 'adminApp.questions.category.unpublish'),
        icon: category.draft ? 'show' : 'hide',
        disabled: lack.length > 0,
        disabledReason: readinessMessage(lack, readinessOptions),
        onSelect: () => askCategory(id, category.draft ? publishDialog : unpublishDialog),
        testId: `${testId}-visibility`
      },
      ...moveItems(at, arrangement.categories.length, testId, (index) =>
        saveOrder(moveCategory(arrangement, id, index), () => {
          announceCategory(id);
          focusTableMenu(id, 'group');
        })
      ),
      {
        label: t('adminApp.questions.category.deleteAsk'),
        icon: 'trash',
        danger: true,
        separated: true,
        disabled: !isEmpty,
        disabledReason: t('adminApp.questions.category.notEmpty'),
        onSelect: () => askCategory(id, deleteCategoryDialog),
        testId: `${testId}-delete`
      }
    ];
  }

  async function askCategory(id: string, dialog: ConfirmDialog | undefined): Promise<void> {
    const questions = questionsByCategory.get(id) ?? [];
    const count = questions.filter((question) => !question.draft).length;
    askedCategory = { id, name: categoryName(id), count, drafts: questions.length - count };
    status = null;
    await tick();
    dialog?.openModal();
  }

  /** Publish or unpublish the category of the open dialog. A refusal is returned, which keeps the dialog open and shows it. */
  async function confirmCategory(publish: boolean): Promise<string | void> {
    const { id, name } = askedCategory!;
    const result = await commands.setQuestionCategoryDraft({ id, draft: !publish });
    if (result.type !== 'success') return refusalOf(result, name);
    await reportDone(
      publish
        ? t('adminApp.questions.publish.categoryDone', { category: name, count: result.data.count })
        : t('adminApp.questions.unpublish.categoryDone', { category: name })
    );
  }

  /** Delete the category of the open dialog. That it is in use closes the dialog and is said in the alert; any other refusal is shown inside it. */
  async function confirmCategoryDelete(): Promise<string | void> {
    const { id, name } = askedCategory!;
    const result = await commands.deleteQuestionCategory({ id });
    if (refusalReason(result) === 'inUse') {
      await reload();
      const count = questionsByCategory.get(id)?.length ?? 0;
      status = { text: t('adminApp.questions.delete.categoryBlockedBody', { count }), error: true };
    } else if (result.type !== 'success') return t('adminApp.questions.errors.writeFailed');
    else await reportDone(t('adminApp.questions.delete.categoryDone', { category: name }));
  }

  /** Once a category's dialog has closed: focus its menu, or the page's title when it is gone. */
  function handleCategoryDialogClose(): void {
    if (askedCategory && !focusTableMenu(askedCategory.id, 'group')) focusTitle();
  }

  ////////////////////////////////////////////////////////////////////
  // Import and export
  ////////////////////////////////////////////////////////////////////

  let importDialog = $state<ImportDialog | undefined>();
  let exportDialog = $state<ExportDialog | undefined>();

  const tools = $derived.by((): Array<PageTool> => {
    const isEmpty = data.categories.length === 0;
    return [
      ...(isEmpty
        ? []
        : [
            {
              label: t('adminApp.questions.actions.addCategory'),
              icon: 'add' as const,
              worded: true,
              href: getRoute.current('AdminAppQuestionCategoryNew'),
              testId: `${TEST_ID}-add-category`
            }
          ]),
      {
        label: t('adminApp.import.actions.export'),
        icon: 'download',
        disabled: isEmpty,
        disabledReason: isEmpty ? t('adminApp.import.export.nothing') : undefined,
        onSelect: () => exportDialog?.openModal(),
        testId: `${TEST_ID}-export`
      },
      {
        label: t('adminApp.import.actions.import'),
        icon: 'upload',
        onSelect: () => importDialog?.openModal(),
        testId: `${TEST_ID}-import`
      }
    ];
  });

  /** Once an import is saved: reload the list and say what it saved. */
  async function handleImported({ created, updated }: ImportResult): Promise<void> {
    await reportDone(t('adminApp.import.result.pageBanner', { created, updated }));
  }

  /** Once an export has started its download: name the file and its counts, and the images it left out. */
  function handleExported({ fileName, categories, questions, imageCount }: ExportOutcome): void {
    const done = t('adminApp.import.export.done', { fileName, categories, questions });
    status = {
      text: imageCount > 0 ? `${done} ${t('adminApp.import.export.doneImages', { count: imageCount })}` : done
    };
  }
</script>

{#snippet nameCell(row: QuestionListRow)}
  {@const lack = lackOf(row)}
  <div class="flex min-w-0 flex-col">
    <a
      href={getRoute.current({ route: 'AdminAppQuestion', questionId: row.id })}
      class="link font-bold"
      data-testid="{TEST_ID}-row-edit">{nameOf(row)}</a>
    {#if row.question.external_id || lack.length}
      <span class="small-info gap-x-md flex flex-wrap items-center font-normal">
        {row.question.external_id}
        {#if lack.length}
          <IconText
            icon="warning"
            tone="warning"
            mode="full"
            text={readinessReasonList(lack, readinessOptions)}
            data-testid="{TEST_ID}-row-lack" />
        {/if}
      </span>
    {/if}
  </div>
{/snippet}

{#snippet typeCell({ question }: QuestionListRow)}{t(QUESTION_TYPE_KEYS[question.type])}{/snippet}

{#snippet scopeCell(row: QuestionListRow, column: string)}
  {@const ids = effectiveScope(row, column as Parameters<typeof effectiveScope>[1])}
  {#if !ids}<span aria-hidden="true">—</span><span class="sr-only">{t('adminApp.questions.scope.all')}</span>
  {:else if !ids.length}<IconText icon="warning" tone="warning" text={t('adminApp.questions.scope.none')} mode="icon" />
  {:else}{ids
      .map((id) =>
        column === 'entity_type'
          ? t(`adminApp.questions.entityTypes.${id as (typeof SERVED_ENTITY_TYPES)[number]}`)
          : (scopeNames.get(id) ?? id)
      )
      .join(', ')}{/if}
{/snippet}

{#snippet countCell({ answers }: QuestionListRow, kind: string)}
  {#if answers}{answers[kind as 'candidates' | 'organizations']}{:else}<span aria-hidden="true">—</span><span
      class="sr-only">{t('adminApp.questions.answers.unavailable')}</span
    >{/if}
{/snippet}

{#snippet statusCell({ status }: QuestionListRow)}
  <IconText icon={STATUS_ICONS[status]} text={t(STATUS_KEYS[status])} />
{/snippet}

{#snippet categorySummary(id: string, count: number)}
  {@const category = categoryById.get(id)!}
  {@const lack = lackOfCategory(category)}
  <small class="text-secondary font-normal" data-testid="{TEST_ID}-category-count"
    >{t('adminApp.questions.category.count', { count })}</small>
  {#if category.category_type === 'info'}
    <IconText
      icon="info"
      text={t('adminApp.questions.categoryTypes.info')}
      description={t('adminApp.questions.categoryTypes.infoHint')} />
  {/if}
  {#if category.draft}
    <IconText
      icon="create"
      text={t('adminApp.questions.status.draft')}
      description={t('adminApp.questions.category.draftHint')} />
  {/if}
  {#if lack.length}
    <IconText icon="warning" tone="warning" text={readinessMessage(lack, readinessOptions)} mode="icon" />
  {/if}
{/snippet}

{#snippet bulk()}
  <QuestionBulkActions
    {selection}
    onSetDraft={setDraftOfMany}
    onMove={(rows) => moveDialog?.open(rows.map(({ id }) => id))}
    onDelete={(rows) => deleteDialog?.open(rows)} />
{/snippet}

{#snippet addCategory()}
  <Button
    href={getRoute.current('AdminAppQuestionCategoryNew')}
    variant="main"
    class="w-auto"
    icon="add"
    text={t('adminApp.questions.actions.addCategory')}
    data-testid="{TEST_ID}-add-category" />
{/snippet}

{#snippet addQuestion()}
  <Button
    href={getRoute.current('AdminAppQuestionNew')}
    variant="main"
    class="w-auto"
    icon="add"
    text={t('adminApp.questions.editor.addQuestion')}
    data-testid="{TEST_ID}-add-question" />
{/snippet}

<AdminPage
  title={t('adminApp.questions.title')}
  tools={data.error ? undefined : tools}
  actions={data.error || !data.categories.length ? undefined : addQuestion}>
  {#snippet ingress()}
    <p>{t('adminApp.questions.intro')}</p>
  {/snippet}

  <div class="gap-md flex w-full flex-col">
    <StatusBanner
      mode="live"
      tone="success"
      message={status && !status.error ? status.text : ''}
      dismissKey={status}
      data-testid="{TEST_ID}-status" />
    {#if status?.error}
      <StatusBanner mode="alert" tone="error" message={status.text} dismissKey={status} data-testid="{TEST_ID}-refused">
        {#if status.stale}
          <Button
            type="button"
            text={t('adminApp.questions.reorder.reload')}
            onclick={async () => {
              await reload();
              status = null;
              focusTitle();
            }}
            data-testid="{TEST_ID}-reorder-reload" />
        {/if}
      </StatusBanner>
    {/if}
    <div aria-live="assertive" aria-atomic="true" class="sr-only" data-testid="{TEST_ID}-reorder-announcer">
      {announcer.message}
    </div>
    {#if !data.error && data.counts === null}
      <StatusBanner
        mode="alert"
        tone="warning"
        message={t('adminApp.questions.list.countsFailed')}
        data-testid="{TEST_ID}-counts-failed" />
    {/if}

    <CollectionList
      testIdPrefix={TEST_ID}
      filters={{
        fields: filterFields,
        kept: query.sort && {
          sort: QUESTION_LIST_QUERY.toParams({ sort: query.sort }).get('sort')!
        },
        href: (params) => QUESTION_LIST_QUERY.href(page.url.pathname, QUESTION_LIST_QUERY.parse(params))
      }}
      rows={data.error ? undefined : list.rows}
      total={list.total}
      totalText={filtered
        ? t('adminApp.questions.list.shown', { shown: list.rows.length, total: list.total })
        : t('adminApp.questions.list.total', { count: list.total, categories: list.categories.length })}
      loadError={data.error ? t('adminApp.questions.list.loadFailed') : undefined}
      rowId={({ id }) => id}
      rowName={nameOf}
      {columns}
      caption={t('adminApp.questions.title')}
      regionLabel={t('adminApp.questions.title')}
      selection={selection.table}
      sort={{
        current: query.sort,
        href: (sort) => QUESTION_LIST_QUERY.href(page.url.pathname, { ...query, sort: sort as (typeof query)['sort'] })
      }}
      actions={questionActions}
      {groups}
      drag={{ enabled: canReorder, onDrop: handleDrop }}
      {bulk}
      emptyText={t('adminApp.questions.list.empty')}
      emptyAction={addCategory}
      noResultsText={t('adminApp.questions.list.noResults')} />

    {#if reviewShown && !data.error}
      <AiDraftReview drafts={data.drafts} data-testid="{TEST_ID}-drafts" />
    {/if}
  </div>
</AdminPage>

<!-- bind: keep — moveDialog is a $state single ref; opened from a question's menu and the bulk actions -->
<MoveQuestionsDialog
  bind:this={moveDialog}
  categories={list.categories}
  onMove={moveTo}
  onCreateCategory={createCategory} />

<!-- bind: keep — deleteDialog is a $state single ref; opened from a question's menu and the bulk actions -->
<DeleteQuestionsDialog
  bind:this={deleteDialog}
  onDone={handleDeleted}
  onFailed={handleDeleteFailed}
  onClose={({ id, category }) => focusQuestion(id, category.id)} />

<!-- bind: keep — moveConfirm is a $state single ref; opened when the database asks for the move to be confirmed -->
<ConfirmDialog
  bind:this={moveConfirm}
  title={t('adminApp.questions.move.confirmTitle', { category: askedMove?.category ?? '' })}
  confirmLabel={t('adminApp.questions.move.confirm')}
  onConfirm={() => {
    const asked = askedMove;
    askedMove = null;
    if (asked) return saveOrder(asked.order, asked.onSaved, true);
  }}
  onClose={() => {
    if (askedMove) pendingOrder = null;
    askedMove = null;
  }}
  confirmTestId="{TEST_ID}-move-confirm">
  <p>
    {askedMove?.total == null
      ? t('adminApp.questions.category.typeChangeBodyUnknown')
      : t('adminApp.questions.move.confirmBody', { total: askedMove.total })}
  </p>
</ConfirmDialog>

<!-- bind: keep — publishDialog is a $state single ref; opened from a category's menu -->
<ConfirmDialog
  bind:this={publishDialog}
  title={t('adminApp.questions.publish.categoryTitle', { category: askedCategory?.name ?? '' })}
  confirmLabel={t('adminApp.questions.publish.categoryConfirm')}
  onConfirm={() => confirmCategory(true)}
  onClose={handleCategoryDialogClose}
  confirmTestId="{TEST_ID}-publish-category-confirm">
  <p>{t('adminApp.questions.publish.categoryBody', { count: askedCategory?.count ?? 0 })}</p>
  {#if askedCategory?.drafts}
    <p>{t('adminApp.questions.publish.categoryDraftsStay', { drafts: askedCategory.drafts })}</p>
  {/if}
</ConfirmDialog>

<!-- bind: keep — unpublishDialog is a $state single ref; opened from a category's menu -->
<ConfirmDialog
  bind:this={unpublishDialog}
  title={t('adminApp.questions.unpublish.categoryTitle', { category: askedCategory?.name ?? '' })}
  confirmLabel={t('adminApp.questions.unpublish.categoryConfirm')}
  onConfirm={() => confirmCategory(false)}
  onClose={handleCategoryDialogClose}
  confirmTestId="{TEST_ID}-unpublish-category-confirm">
  <p>{t('adminApp.questions.unpublish.categoryBody', { count: askedCategory?.count ?? 0 })}</p>
</ConfirmDialog>

<!-- bind: keep — deleteCategoryDialog is a $state single ref; opened from an empty category's menu -->
<ConfirmDialog
  bind:this={deleteCategoryDialog}
  destructive
  title={t('adminApp.questions.delete.categoryTitle', { category: askedCategory?.name ?? '' })}
  confirmLabel={t('adminApp.questions.delete.categoryConfirm')}
  onConfirm={confirmCategoryDelete}
  onClose={handleCategoryDialogClose}
  confirmTestId="{TEST_ID}-delete-category-confirm">
  <p>{t('adminApp.questions.delete.categoryBody')}</p>
</ConfirmDialog>

<!-- bind: keep — importDialog is a $state single ref; the page's Import opens it -->
<ImportDialog
  bind:this={importDialog}
  {locales}
  defaultLocale={locales[0]}
  onImported={handleImported}
  data-testid="admin-import-dialog" />

<!-- bind: keep — exportDialog is a $state single ref; the page's Export opens it -->
<ExportDialog
  bind:this={exportDialog}
  {locales}
  counts={{ categories: data.categories.length, questions: data.questions.length }}
  onExported={handleExported}
  data-testid="admin-export-dialog" />
