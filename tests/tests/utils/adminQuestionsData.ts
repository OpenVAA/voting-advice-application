import { ADMIN_QUESTIONS_ADDRESS_PREFIX } from './invitationConstants';

/**
 * The rows the Admin App's question-management spec owns and the test ids of the pages it drives.
 *
 * Every owned category is a draft, so no owned question reaches a voter whatever a test publishes inside it. Owned categories sort after every base category. The rows are written by the spec's hooks, never by the dataset template, and carry the external-id prefix {@link OWNED_PREFIX}; a category a test creates through the page carries {@link UI_NAME_MARKER} in its English name instead.
 *
 * Plain module, no Playwright import.
 */

export { ADMIN_QUESTIONS_ADDRESS_PREFIX };

/** The external-id prefix of every row the spec's hooks write. A `test-` prefix, which the base dataset's `test-e2e-base-` is not the beginning of. */
export const OWNED_PREFIX = 'test-e2e-admin-questions-';

/** The marker in the English name of every category a test creates through the page, by which the hooks find and remove it: such a category gets a generated external id, not the owned prefix. */
export const UI_NAME_MARKER = '[admin-questions]';

/** The locales the owned rows are written in: every locale the application ships messages for. */
export const LOCALES: ReadonlyArray<string> = Object.freeze(['da', 'en', 'et', 'fi', 'fr', 'lb', 'sv']);

/** A localized text: a string per locale. */
export type LocalizedText = Readonly<Record<string, string>>;

/**
 * A text in every locale of {@link LOCALES}, each written as `<text> (<locale>)`, so the row is ready to publish in any project locale.
 *
 * @param text - The text the locale is appended to.
 */
export function localized(text: string): LocalizedText {
  return Object.freeze(Object.fromEntries(LOCALES.map((locale) => [locale, `${text} (${locale})`])));
}

/** The test ids of the question list, as the page carries them. Row-level ids repeat per row: a spec scopes them by the section's `data-category-id` and by the row header's text. */
export const LIST_TEST_IDS = Object.freeze({
  status: 'admin-questions-status',
  addCategory: 'admin-questions-add-category',
  reorder: 'admin-questions-reorder',
  filters: 'admin-questions-filters',
  filter: Object.freeze({
    election: 'admin-questions-filter-election',
    constituency: 'admin-questions-filter-constituency',
    entityType: 'admin-questions-filter-entity-type',
    categoryType: 'admin-questions-filter-category-type',
    status: 'admin-questions-filter-status'
  }),
  filtersApply: 'admin-questions-filters-apply',
  total: 'admin-questions-total',
  loadFailed: 'admin-questions-load-failed',
  empty: 'admin-questions-empty',
  noResult: 'admin-questions-no-result',
  category: 'admin-questions-category',
  categoryEdit: 'admin-questions-category-edit',
  categoryVisibility: 'admin-questions-category-visibility',
  categoryDelete: 'admin-questions-category-delete',
  table: 'admin-questions-table',
  row: 'admin-questions-row',
  rowVisibility: 'admin-questions-row-visibility',
  rowDelete: 'admin-questions-row-delete',
  deleteUnpublishInstead: 'admin-questions-delete-unpublish-instead',
  deleteConfirm: 'admin-questions-delete-confirm',
  publishCategoryConfirm: 'admin-questions-publish-category-confirm',
  unpublishCategoryConfirm: 'admin-questions-unpublish-category-confirm',
  categoryNotDeletable: 'admin-questions-category-not-deletable',
  categoryNotDeletableClose: 'admin-questions-category-not-deletable-close',
  deleteCategoryConfirm: 'admin-questions-delete-category-confirm',
  dragHandle: 'admin-questions-drag-handle',
  reorderSave: 'admin-questions-reorder-save',
  reorderDiscard: 'admin-questions-reorder-discard',
  reorderAnnouncer: 'admin-questions-reorder-announcer',
  reorderReload: 'admin-questions-reorder-reload',
  reorderLeaveConfirm: 'admin-questions-reorder-leave-confirm',
  refused: 'admin-questions-refused'
});

/** A filter of the question list, by the key its value takes in the address. */
export type QuestionListFilter = keyof typeof LIST_TEST_IDS.filter;

/** The test ids of the category page. A localized field's id is its prefix followed by `-<locale>`. */
export const CATEGORY_PAGE_TEST_IDS = Object.freeze({
  back: 'admin-question-category-back',
  save: 'admin-question-category-save',
  reload: 'admin-question-category-reload',
  status: 'admin-question-category-status',
  conflict: 'admin-question-category-conflict',
  errors: 'admin-question-category-errors',
  externalId: 'admin-question-category-external-id',
  typeChangeConfirm: 'admin-question-category-type-change-confirm',
  type: 'admin-question-category-type',
  namePrefix: 'admin-question-category-name',
  shortNamePrefix: 'admin-question-category-short-name',
  infoPrefix: 'admin-question-category-info'
});

/** A localized field of the category page. */
export type CategoryPageField = 'name' | 'shortName' | 'info';

/** A scope group of the category page. */
export type CategoryScopeGroup = 'elections' | 'constituencies' | 'entityTypes';

/** The scope an owned question is restricted to, resolved by the hooks against the base dataset when they seed. */
export type OwnedScope =
  /** The base dataset's second election by sort order. */
  | 'election'
  /** The base dataset's first constituency by sort order. */
  | 'constituency'
  /** Parties alone. */
  | 'party';

/** An owned question as the hooks write it. */
export interface OwnedQuestion {
  readonly key: string;
  readonly type: 'text' | 'boolean';
  readonly draft: boolean;
  readonly name: LocalizedText;
  readonly scope?: OwnedScope;
}

/** An owned category as the hooks write it, always a draft, with its questions in stored order. */
export interface OwnedCategory {
  readonly key: string;
  readonly categoryType: 'opinion' | 'info';
  readonly sortOrder: number;
  readonly name: LocalizedText;
  readonly questions: ReadonlyArray<OwnedQuestion>;
}

/** The external id of an owned row. */
export function ownedExternalId(key: string): string {
  return `${OWNED_PREFIX}${key}`;
}

function question(
  key: string,
  type: OwnedQuestion['type'],
  draft: boolean,
  options: { name?: LocalizedText; scope?: OwnedScope } = {}
): OwnedQuestion {
  return Object.freeze({ key, type, draft, name: options.name ?? localized(`Owned ${key}`), scope: options.scope });
}

function category(
  key: string,
  categoryType: OwnedCategory['categoryType'],
  sortOrder: number,
  questions: ReadonlyArray<OwnedQuestion>
): OwnedCategory {
  return Object.freeze({
    key,
    categoryType,
    sortOrder,
    name: localized(`Owned ${key}`),
    questions: Object.freeze(questions)
  });
}

/** The owned categories in stored order, each a draft, sorted after every base category. */
export const OWNED: ReadonlyArray<OwnedCategory> = Object.freeze([
  category('cat-a', 'opinion', 10000, [
    question('q-unready', 'text', true, { name: Object.freeze({ en: 'Owned q-unready (en)' }) }),
    question('q-ready', 'boolean', true),
    question('q-published-1', 'boolean', false),
    question('q-published-2', 'boolean', false)
  ]),
  category('cat-b', 'opinion', 10001, [question('q-b1', 'boolean', true), question('q-b2', 'boolean', true)]),
  category('cat-empty', 'opinion', 10002, []),
  category('cat-info', 'info', 10003, [question('q-info', 'text', true)]),
  category('cat-scope', 'opinion', 10004, [
    question('q-scope-election', 'boolean', true, { scope: 'election' }),
    question('q-scope-constituency', 'boolean', true, { scope: 'constituency' }),
    question('q-scope-party', 'boolean', true, { scope: 'party' })
  ])
]);

/** Every owned question, in stored order. */
export const OWNED_QUESTIONS: ReadonlyArray<OwnedQuestion> = Object.freeze(OWNED.flatMap((c) => c.questions));

/** The owned category of a key. */
export function ownedCategory(key: string): OwnedCategory {
  const found = OWNED.find((c) => c.key === key);
  if (!found) throw new Error(`adminQuestionsData: no owned category ${key}`);
  return found;
}

/** The owned question of a key. */
export function ownedQuestion(key: string): OwnedQuestion {
  const found = OWNED_QUESTIONS.find((q) => q.key === key);
  if (!found) throw new Error(`adminQuestionsData: no owned question ${key}`);
  return found;
}
