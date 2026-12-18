import { tick } from 'svelte';
import { createZoneSortable } from './reorderDrag.svelte.ts';
import {
  arrangementOf,
  isUnchanged,
  moveCategory,
  moveCategoryBy,
  moveQuestion,
  moveQuestionBy,
  toReorderPayload
} from './reorderModel.ts';
import type { AdminQuestionCategoryRow, AdminQuestionRow, QuestionReorderPayload } from '@openvaa/app-shared';
import type { Attachment } from 'svelte/attachments';
import type { ReorderDirection } from '#lib/admin/questions/components/index.ts';
import type { TranslationKey } from '#types/index.ts';
import type { ZoneSortable } from './reorderDrag.svelte.ts';
import type { Arrangement } from './reorderModel.ts';

/**
 * Reorder mode of the admin question list as state, apart from the page: the arrangement on screen, its pointer dragging and one-step moves with their focus and announcements, and the save, discard and reload that end it. The module posts through the `postReorder` it is given and imports no `$app` module.
 */

/** How the server answered a posted order. */
export type ReorderOutcome = 'saved' | 'stale' | 'failed';

/** A refused save, shown in the save row; `stale` adds Reload questions. */
export type ReorderRefusal = { text: string; error: true; stale: boolean };

/** What a session needs. */
export type ReorderSessionOptions = {
  /** The project's stored categories and questions. */
  rows: () => {
    categories: ReadonlyArray<AdminQuestionCategoryRow>;
    questions: ReadonlyArray<AdminQuestionRow>;
  };
  /** Announces a move in the page's assertive live region. */
  announce: (text: string) => void;
  t: (key: TranslationKey, params?: Record<string, unknown>) => string;
  /** The display name of a category or a question. */
  nameOf: (kind: 'category' | 'question', id: string) => string;
  /** Posts the whole order. */
  postReorder: (payload: QuestionReorderPayload) => Promise<ReorderOutcome>;
  /** Reads the list again. */
  refresh: () => Promise<void>;
  /** The ids of Reorder questions and Save order, which take focus when the mode ends and after a refused save. */
  ids: { reorderButton: string; saveOrder: string };
};

/** The reorder mode of one question list. To be constructed while the page is initialised. */
export class ReorderSession {
  /** Whether the page is in reorder mode. */
  reordering = $state(false);
  /** The order on screen in reorder mode. */
  arrangement = $state.raw<Arrangement>({ categories: [] });
  /** Whether Save order has posted and not yet been answered. */
  saving = $state(false);
  /** The refusal of the last save, until the next save, discard or reload. */
  status = $state.raw<ReorderRefusal | null>(null);
  /** The element holding the categories, inside which the Move buttons are found. */
  root = $state<HTMLElement | undefined>();

  /** Pointer dragging of the categories. */
  readonly categorySortable: ZoneSortable;
  /** The handle attachment of each category, by id. */
  readonly categoryHandle: (id: string) => Attachment<HTMLElement>;

  readonly #options: ReorderSessionOptions;

  constructor(options: ReorderSessionOptions) {
    this.#options = options;
    this.categorySortable = createZoneSortable({
      ids: () => this.arrangement.categories.map(({ id }) => id),
      move: (id, toIndex) => {
        this.arrangement = moveCategory(this.arrangement, id, toIndex) ?? this.arrangement;
      },
      onDrop: (id, toIndex) => this.#afterCategoryMove(id, toIndex, 'up'),
      disabled: () => this.saving
    });
    this.categoryHandle = memoizedHandles(this.categorySortable);
  }

  /** Whether the arrangement differs from the stored order. */
  readonly changed = $derived.by(() => {
    if (!this.reordering) return false;
    const { categories, questions } = this.#options.rows();
    return !isUnchanged(this.arrangement, arrangementOf(categories, questions));
  });

  /** The ids of the project's categories, which key the question sortables. */
  readonly #categoryKey = $derived.by(() =>
    this.#options
      .rows()
      .categories.map(({ id }) => id)
      .join(',')
  );

  /** Pointer dragging of each category's questions, with its zone and handle attachments, by category id. */
  readonly questionSortables = $derived.by(() => {
    const ids = this.#categoryKey ? this.#categoryKey.split(',') : [];
    return new Map(
      ids.map((categoryId) => {
        const sortable = createZoneSortable({
          ids: () => this.arrangement.categories.find(({ id }) => id === categoryId)?.questionIds ?? [],
          move: (questionId, toIndex) => {
            this.arrangement = moveQuestion(this.arrangement, categoryId, questionId, toIndex) ?? this.arrangement;
          },
          onDrop: (questionId, toIndex) => this.#afterQuestionMove(categoryId, questionId, toIndex, 'up'),
          disabled: () => this.saving
        });
        return [categoryId, { sortable, zone: sortable.zone(), handle: memoizedHandles(sortable) }];
      })
    );
  });

  /** Enter reorder mode with the stored order and focus the first category's Move down. */
  async enter(): Promise<void> {
    if (this.reordering) return;
    const { categories, questions } = this.#options.rows();
    this.arrangement = arrangementOf(categories, questions);
    this.status = null;
    this.reordering = true;
    await tick();
    this.#focusMove('categories', 0, 'down');
  }

  moveCategoryOneStep(id: string, direction: ReorderDirection): void {
    if (this.saving) return;
    const next = moveCategoryBy(this.arrangement, id, direction === 'up' ? -1 : 1);
    if (!next) return;
    this.arrangement = next;
    this.#afterCategoryMove(
      id,
      next.categories.findIndex((category) => category.id === id),
      direction
    );
  }

  moveQuestionOneStep(categoryId: string, questionId: string, direction: ReorderDirection): void {
    if (this.saving) return;
    const next = moveQuestionBy(this.arrangement, categoryId, questionId, direction === 'up' ? -1 : 1);
    if (!next) return;
    this.arrangement = next;
    const index = next.categories.find(({ id }) => id === categoryId)?.questionIds.indexOf(questionId) ?? -1;
    this.#afterQuestionMove(categoryId, questionId, index, direction);
  }

  /**
   * Post the whole arrangement. A saved order reloads the list and ends reorder mode; a refusal keeps reorder mode and the arrangement, so the save can be retried, and focuses Save order.
   * @returns Whether the order was saved.
   */
  async save(): Promise<boolean> {
    if (this.saving || !this.changed) return false;
    this.saving = true;
    this.status = null;
    let outcome: ReorderOutcome;
    try {
      outcome = await this.#options.postReorder(toReorderPayload(this.arrangement));
    } finally {
      this.saving = false;
    }
    if (outcome === 'saved') {
      await this.#options.refresh();
      await this.#end();
      return true;
    }
    const stale = outcome === 'stale';
    this.status = {
      text: this.#options.t(stale ? 'adminApp.questions.reorder.stale' : 'adminApp.questions.reorder.failed'),
      error: true,
      stale
    };
    await tick();
    document.getElementById(this.#options.ids.saveOrder)?.focus();
    return false;
  }

  /** Restore the stored order and end reorder mode. */
  async discard(): Promise<void> {
    if (this.saving) return;
    await this.#end();
  }

  /** After a stale refusal: read the list again and end reorder mode. */
  async reload(): Promise<void> {
    await this.#options.refresh();
    await this.#end();
  }

  /** End reorder mode and focus Reorder questions. */
  async #end(): Promise<void> {
    this.reordering = false;
    this.arrangement = { categories: [] };
    this.status = null;
    await tick();
    document.getElementById(this.#options.ids.reorderButton)?.focus();
  }

  /** A Move button of reorder mode, by its zone, the item's position and the direction. */
  #moveButton(zone: string, index: number, direction: ReorderDirection): HTMLButtonElement | null | undefined {
    return this.root?.querySelector<HTMLButtonElement>(
      `[data-zone="${zone}"][data-index="${index}"][data-move="${direction}"]`
    );
  }

  /** Focus the item's Move button of `direction`, or its other one when that is disabled. */
  #focusMove(zone: string, index: number, direction: ReorderDirection): void {
    const same = this.#moveButton(zone, index, direction);
    const target = same && !same.disabled ? same : this.#moveButton(zone, index, direction === 'up' ? 'down' : 'up');
    target?.focus();
  }

  /** Once a category has moved: place focus on its Move button and announce its new position. */
  async #afterCategoryMove(id: string, index: number, direction: ReorderDirection): Promise<void> {
    await tick();
    this.#focusMove('categories', index, direction);
    this.#options.announce(
      this.#options.t('adminApp.questions.reorder.movedCategory', {
        category: this.#options.nameOf('category', id),
        position: index + 1,
        count: this.arrangement.categories.length
      })
    );
  }

  /** Once a question has moved within its category: place focus on its Move button and announce its new position. */
  async #afterQuestionMove(
    categoryId: string,
    questionId: string,
    index: number,
    direction: ReorderDirection
  ): Promise<void> {
    await tick();
    this.#focusMove(categoryId, index, direction);
    this.#options.announce(
      this.#options.t('adminApp.questions.reorder.movedQuestion', {
        question: this.#options.nameOf('question', questionId),
        position: index + 1,
        count: this.arrangement.categories.find(({ id }) => id === categoryId)?.questionIds.length ?? 0,
        category: this.#options.nameOf('category', categoryId)
      })
    );
  }
}

/**
 * Each attachment is made once and handed out again, by item id. A handle attachment made anew while its item is dragged would end the drag, since a handle's removal ends the drag that started from it, and a section's `reorder` object is rebuilt each time the drag's gap moves.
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
