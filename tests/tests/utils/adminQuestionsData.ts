import { defaultLocaleCode, staticSettings } from '@openvaa/app-shared';
import { ADMIN_QUESTIONS_ADDRESS_PREFIX } from './invitationConstants';
import { catalogueLocales } from './messages';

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

/** The catalogue locales, which the owned rows are written in: every locale the application ships messages for. */
export const CATALOGUE_LOCALES: ReadonlyArray<string> = Object.freeze([...catalogueLocales()]);

/** A localized text: a string per locale. */
export type LocalizedText = Readonly<Record<string, string>>;

/**
 * A text in every locale of {@link CATALOGUE_LOCALES}, each written as `<text> (<locale>)`, so the row is ready to publish in any project locale.
 *
 * @param text - The text the locale is appended to.
 */
export function catalogueLocalized(text: string): LocalizedText {
  return Object.freeze(Object.fromEntries(CATALOGUE_LOCALES.map((locale) => [locale, `${text} (${locale})`])));
}

/**
 * A text for every project locale, by locale code.
 *
 * @param text - The text in the locale of a code.
 */
export function textsFor(text: (code: string) => string): Record<string, string> {
  return Object.fromEntries(staticSettings.supportedLocales.map(({ code }) => [code, text(code)]));
}

/**
 * A text in every project locale: as it is in English, and followed by the locale's code in the others.
 *
 * @param text - The English text.
 */
export function inEveryLocale(text: string): Record<string, string> {
  return textsFor((code) => (code === 'en' ? text : `${text} (${code})`));
}

/** The test ids of the question list, as the page carries them. A row and a category's heading are told apart by the `data-entry` beside their shared test id: the question's id, or the category's after {@link GROUP_ENTRY_PREFIX}. */
export const LIST_TEST_IDS = Object.freeze({
  status: 'admin-questions-status',
  refused: 'admin-questions-refused',
  addQuestion: 'admin-questions-add-question',
  addCategory: 'admin-questions-add-category',
  filtersOpen: 'admin-questions-filters-open',
  filters: 'admin-questions-filters',
  filter: Object.freeze({
    type: 'admin-questions-filter-type',
    election: 'admin-questions-filter-election',
    constituency: 'admin-questions-filter-constituency',
    entityType: 'admin-questions-filter-entityType',
    categoryType: 'admin-questions-filter-categoryType',
    status: 'admin-questions-filter-status'
  }),
  filtersApply: 'admin-questions-filters-apply',
  filtersActive: 'admin-questions-filters-active',
  filtersClear: 'admin-questions-filters-clear',
  search: 'admin-questions-search-input',
  total: 'admin-questions-total',
  table: 'admin-questions-table',
  columns: 'admin-questions-table-columns',
  group: 'admin-questions-row-group',
  groupActions: 'admin-questions-row-group-actions',
  categoryCount: 'admin-questions-category-count',
  categoryAddQuestion: 'admin-questions-category-add-question',
  categoryEdit: 'admin-questions-category-edit',
  categoryVisibility: 'admin-questions-category-visibility',
  categoryUp: 'admin-questions-category-up',
  categoryDown: 'admin-questions-category-down',
  categoryDelete: 'admin-questions-category-delete',
  row: 'admin-questions-row',
  rowEdit: 'admin-questions-row-edit',
  rowLack: 'admin-questions-row-lack',
  rowActions: 'admin-questions-row-actions',
  rowVisibility: 'admin-questions-row-visibility',
  rowDuplicate: 'admin-questions-row-duplicate',
  rowUp: 'admin-questions-row-up',
  rowDown: 'admin-questions-row-down',
  rowMove: 'admin-questions-row-move',
  rowDelete: 'admin-questions-row-delete',
  dragHandle: 'drag-handle',
  reorderAnnouncer: 'admin-questions-reorder-announcer',
  reorderReload: 'admin-questions-reorder-reload',
  bulk: 'admin-questions-bulk',
  bulkCount: 'admin-questions-bulk-count',
  bulkClear: 'admin-questions-bulk-clear',
  bulkPublish: 'admin-questions-bulk-publish',
  bulkUnpublish: 'admin-questions-bulk-unpublish',
  bulkMove: 'admin-questions-bulk-move',
  bulkDelete: 'admin-questions-bulk-delete',
  move: 'admin-questions-move',
  moveCategory: 'admin-questions-move-category',
  moveNew: 'admin-questions-move-new',
  moveNewName: 'admin-questions-move-new-name',
  moveCreate: 'admin-questions-move-create',
  moveConfirm: 'admin-questions-move-confirm',
  deleteUnpublishInstead: 'admin-questions-delete-unpublish-instead',
  deleteConfirm: 'admin-questions-delete-confirm',
  publishCategoryConfirm: 'admin-questions-publish-category-confirm',
  unpublishCategoryConfirm: 'admin-questions-unpublish-category-confirm',
  deleteCategoryConfirm: 'admin-questions-delete-category-confirm',
  aiDrafts: 'admin-questions-drafts',
  aiDraft: 'admin-ai-draft',
  aiDraftApprove: 'admin-ai-draft-approve'
});

/** What comes before a category's id in the `data-entry` of its heading in the question list. */
export const GROUP_ENTRY_PREFIX = 'group:';

/** The test ids of the import dialog and of the list's Import questions, as the page carries them. A section's id is `section` followed by its kind. */
export const IMPORT_TEST_IDS = Object.freeze({
  open: 'admin-questions-import',
  dialog: 'admin-import-dialog',
  file: 'admin-import-file',
  check: 'admin-import-check',
  checking: 'admin-import-checking',
  preview: 'admin-import-preview',
  summary: 'admin-import-summary',
  noChanges: 'admin-import-no-changes',
  absent: 'admin-import-absent',
  fileLine: 'admin-import-file-line',
  fileNotice: 'admin-import-file-notice',
  section: 'admin-import-section-',
  row: 'admin-import-row',
  notice: 'admin-import-notice',
  error: 'admin-import-error',
  changes: 'admin-import-changes',
  removeLinks: 'admin-import-remove-links',
  confirm: 'admin-import-confirm',
  commit: 'admin-import-commit',
  stale: 'admin-import-stale',
  recheck: 'admin-import-recheck',
  result: 'admin-import-result',
  codes: 'admin-import-codes',
  close: 'admin-import-close',
  chooseAnother: 'admin-import-choose-another',
  cancel: 'admin-import-cancel'
});

/** The test id of an Admin dialog's body, the region that scrolls while the dialog's actions stay. */
export const ADMIN_DIALOG_BODY_TEST_ID = 'admin-dialog-body';

/** A section of the import preview, by the kind of rows it lists. */
export type ImportSectionKind = 'errors' | 'confirm' | 'create' | 'update' | 'unchanged';

/** The test ids of the export dialog and of the list's Export questions, as the page carries them. */
export const EXPORT_TEST_IDS = Object.freeze({
  open: 'admin-questions-export',
  dialog: 'admin-export-dialog',
  options: 'admin-export-options',
  format: 'admin-export-format',
  expansion: 'admin-export-expansion',
  imagesOmitted: 'admin-export-images-omitted',
  unservedLocales: 'admin-export-unserved-locales',
  download: 'admin-export-download'
});

/** A filter of the question list, by the key its value takes in the address. */
export type QuestionListFilter = keyof typeof LIST_TEST_IDS.filter;

/** The test ids of the category page. A localized field's id is its prefix followed by `-<locale>`. */
export const CATEGORY_PAGE_TEST_IDS = Object.freeze({
  form: 'admin-question-category-form',
  panelPrefix: 'admin-question-category-panel',
  back: 'admin-question-category-back',
  save: 'admin-question-category-save',
  cancel: 'admin-question-category-cancel',
  reload: 'admin-question-category-reload',
  status: 'admin-question-category-status',
  announcer: 'admin-question-category-announcer',
  conflict: 'admin-question-category-conflict',
  errors: 'admin-question-category-errors',
  externalId: 'admin-question-category-external-id',
  typeChangeConfirm: 'admin-question-category-type-change-confirm',
  type: 'admin-question-category-type',
  namePrefix: 'admin-question-category-name',
  shortNamePrefix: 'admin-question-category-short-name',
  infoPrefix: 'admin-question-category-info'
});

/** The test ids of the question editor. A localized field's id is its prefix followed by `-<locale>`; choice-level ids repeat per choice, whose row carries its choice id as `data-choice-id`. */
export const EDITOR_TEST_IDS = Object.freeze({
  back: 'admin-question-editor-back',
  status: 'admin-question-editor-status',
  summary: 'admin-question-editor-summary',
  answerCounts: 'admin-question-editor-answer-counts',
  liveNote: 'admin-question-editor-live-note',
  readiness: 'admin-question-editor-readiness',
  conflict: 'admin-question-editor-conflict',
  reload: 'admin-question-editor-reload',
  refused: 'admin-question-editor-refused',
  errors: 'admin-question-editor-errors',
  form: 'admin-question-editor-form',
  panelPrefix: 'admin-question-editor-panel',
  namePrefix: 'admin-question-editor-name',
  shortNamePrefix: 'admin-question-editor-short-name',
  infoPrefix: 'admin-question-editor-info',
  missing: 'admin-question-editor-missing',
  type: 'admin-question-editor-type',
  choices: 'admin-question-editor-choices',
  choice: 'admin-question-editor-choice',
  choiceActions: 'admin-question-editor-choice-actions',
  choiceUnlock: 'admin-question-editor-choice-unlock',
  sharedThis: 'admin-question-editor-shared-this',
  sharedAll: 'admin-question-editor-shared-all',
  choiceUp: 'admin-question-editor-choice-up',
  choiceDown: 'admin-question-editor-choice-down',
  choiceRemove: 'admin-question-editor-choice-remove',
  choiceLabelPrefix: 'admin-question-editor-choice-label',
  choiceValue: 'admin-question-editor-choice-value',
  choiceAdd: 'admin-question-editor-choice-add',
  choiceAnnouncer: 'admin-question-editor-choice-announcer',
  scaleWarning: 'admin-question-editor-scale-warning',
  settingPrefix: 'admin-question-editor-setting',
  rankingNote: 'admin-question-editor-ranking-note',
  allowOpen: 'admin-question-editor-allow-open',
  required: 'admin-question-editor-required',
  category: 'admin-question-editor-category',
  categoryScope: 'admin-question-editor-category-scope',
  elections: 'admin-question-editor-elections',
  constituencies: 'admin-question-editor-constituencies',
  entityTypes: 'admin-question-editor-entity-types',
  scopeWarning: 'admin-question-editor-scope-warning',
  save: 'admin-question-editor-save',
  cancel: 'admin-question-editor-cancel',
  announcer: 'admin-question-editor-announcer',
  confirm: 'admin-question-editor-confirm',
  leaveConfirm: 'admin-question-editor-leave-confirm'
});

/** A part of the question editor, shown by its tab. */
export type EditorPart = 'text' | 'answers' | 'scope' | 'settings';

/** A localized field of the question editor's text section. */
export type EditorField = 'name' | 'shortName' | 'info';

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

/** One choice of an owned choice question: its id, its label in every locale and its value on the scale. */
export interface OwnedChoice {
  readonly id: string;
  readonly label: LocalizedText;
  readonly value: number;
}

/** An owned question as the hooks write it. */
export interface OwnedQuestion {
  readonly key: string;
  readonly type: 'text' | 'boolean' | 'singleChoiceOrdinal';
  readonly draft: boolean;
  readonly name: LocalizedText;
  readonly scope?: OwnedScope;
  /** The choices, in stored order, of a choice question. */
  readonly choices?: ReadonlyArray<OwnedChoice>;
  /** The type's settings, stored as `custom_data` keys. */
  readonly settings?: Readonly<Record<string, unknown>>;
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
  options: {
    name?: LocalizedText;
    scope?: OwnedScope;
    choices?: ReadonlyArray<OwnedChoice>;
    settings?: Readonly<Record<string, unknown>>;
  } = {}
): OwnedQuestion {
  return Object.freeze({
    key,
    type,
    draft,
    name: options.name ?? catalogueLocalized(`Owned ${key}`),
    scope: options.scope,
    choices: options.choices && Object.freeze(options.choices.map((choice) => Object.freeze({ ...choice }))),
    settings: options.settings && Object.freeze({ ...options.settings })
  });
}

/** Five ordinal choices, ids `choice-1` … `choice-5` with the values 1 … 5, labelled in every locale. */
function ordinalChoices(): Array<OwnedChoice> {
  return [1, 2, 3, 4, 5].map((value) => ({
    id: `choice-${value}`,
    label: catalogueLocalized(`Choice ${value}`),
    value
  }));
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
    name: catalogueLocalized(`Owned ${key}`),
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
  ]),
  category('cat-editor', 'opinion', 10005, [
    question('q-ordinal', 'singleChoiceOrdinal', true, { choices: ordinalChoices() }),
    question('q-edit', 'text', true, { settings: { maxlength: 500 } })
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

/**
 * The locales the question editor has inputs for: the project's locales, the default first, the rest as `staticSettings.supportedLocales` gives them. A smaller set than {@link CATALOGUE_LOCALES}, which also holds catalogue locales the editor shows no input for.
 */
export const EDITOR_LOCALES: ReadonlyArray<string> = Object.freeze(editorLocales());

function editorLocales(): Array<string> {
  const codes = staticSettings.supportedLocales.map(({ code }) => code);
  const first = defaultLocaleCode(staticSettings.supportedLocales);
  return [first, ...codes.filter((code) => code !== first)];
}

/** The project's default locale, whose inputs every localized field of the editor has. */
export const EDITOR_DEFAULT_LOCALE = EDITOR_LOCALES[0];

/**
 * A text in every locale of {@link EDITOR_LOCALES}, each written as `<text> (<locale>)`.
 *
 * @param text - The text the locale is appended to.
 */
export function editorLocalized(text: string): LocalizedText {
  return Object.freeze(Object.fromEntries(EDITOR_LOCALES.map((locale) => [locale, `${text} (${locale})`])));
}

/** One choice of a question a test creates through the editor: its label in every editor locale and, on an ordinal question, the value the editor gives it for its place. */
export interface NewChoice {
  readonly label: LocalizedText;
  readonly value?: number;
}

/** A question a test creates through the editor, with what it types into each field. */
export interface NewQuestion {
  readonly type:
    | 'text'
    | 'number'
    | 'multipleText'
    | 'boolean'
    | 'singleChoiceOrdinal'
    | 'singleChoiceCategorical'
    | 'multipleChoiceCategorical'
    | 'preferenceOrder';
  /** The name in every editor locale. */
  readonly name: LocalizedText;
  /** The choices of a choice question, in the order typed. */
  readonly choices?: ReadonlyArray<NewChoice>;
  /** The type's settings by `custom_data` key, as they are stored: a number, or `true` for a checked box. */
  readonly settings: Readonly<Record<string, number | boolean>>;
}

function newQuestion(
  type: NewQuestion['type'],
  settings: NewQuestion['settings'],
  choices?: ReadonlyArray<NewChoice>
): NewQuestion {
  return Object.freeze({
    type,
    name: editorLocalized(`New ${type}`),
    choices: choices && Object.freeze(choices.map((choice) => Object.freeze({ ...choice }))),
    settings: Object.freeze({ ...settings })
  });
}

/** Three choices labelled in every editor locale, with the values 1 … 3 when `valued`. */
function newChoices(valued: boolean): Array<NewChoice> {
  return [1, 2, 3].map((n) => ({ label: editorLocalized(`New choice ${n}`), ...(valued ? { value: n } : {}) }));
}

/** The eight question types a test creates through the editor, each with its settings and, on a choice type, its choices. */
export const NEW_QUESTIONS: Readonly<Record<NewQuestion['type'], NewQuestion>> = Object.freeze({
  text: newQuestion('text', { longText: true, maxlength: 280 }),
  number: newQuestion('number', { min: 0, max: 100 }),
  multipleText: newQuestion('multipleText', { maxItems: 3 }),
  boolean: newQuestion('boolean', {}),
  singleChoiceOrdinal: newQuestion('singleChoiceOrdinal', {}, newChoices(true)),
  singleChoiceCategorical: newQuestion('singleChoiceCategorical', {}, newChoices(false)),
  multipleChoiceCategorical: newQuestion(
    'multipleChoiceCategorical',
    { minSelections: 1, maxSelections: 2 },
    newChoices(false)
  ),
  preferenceOrder: newQuestion('preferenceOrder', { minSelections: 2, maxSelections: 3 }, newChoices(false))
});
