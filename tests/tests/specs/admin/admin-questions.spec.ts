import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { staticSettings } from '@openvaa/app-shared';
import { openFilters } from '../../fixtures/admin/adminKit.fixture';
import { createAdminQuestionCategoryPage } from '../../fixtures/admin/adminQuestionCategoryPage';
import { createAdminQuestionEditorPage } from '../../fixtures/admin/adminQuestionEditorPage';
import { createAdminExportDialog, createAdminImportDialog } from '../../fixtures/admin/adminQuestionImport';
import { expect, signInToAdminApp, test } from '../../fixtures/admin/adminQuestions.fixture';
import { createAdminQuestionsList } from '../../fixtures/admin/adminQuestionsList';
import { createNavMenu } from '../../fixtures/shared/navMenu.fixture';
import { createPageGeometry } from '../../fixtures/shared/pageGeometry.fixture';
import { TIMEOUTS } from '../../helpers';
import {
  ADMIN_DIALOG_BODY_TEST_ID,
  CATEGORY_PAGE_TEST_IDS,
  EDITOR_DEFAULT_LOCALE,
  EDITOR_LOCALES,
  EDITOR_TEST_IDS,
  editorLocalized,
  EXPORT_TEST_IDS,
  IMPORT_TEST_IDS,
  LIST_TEST_IDS,
  NEW_QUESTIONS,
  OWNED,
  OWNED_QUESTIONS,
  ownedCategory,
  ownedExternalId,
  ownedQuestion,
  textsFor,
  UI_NAME_MARKER
} from '../../utils/adminQuestionsData';
import { createAdminQuestions } from '../../utils/adminQuestionsRows';
import { buildRoute } from '../../utils/buildRoute';
import { expectDocumentLocale } from '../../utils/documentLocale';
import { routeUntilEnded } from '../../utils/endableRoute';
import { expectNoEnglishLeak } from '../../utils/englishLeakScan';
import { fillMessage, messageOf, selectedMessageOf } from '../../utils/messages';
import { declareLightAndDarkScans } from '../../utils/themedAxeScans';
import type { Page, Request } from '@playwright/test';
import type { Persona } from '../../fixtures/admin/adminContestants.fixture';
import type { AdminQuestionEditorPageFixture } from '../../fixtures/admin/adminQuestionEditorPage';
import type { AdminImportDialogFixture, DownloadedFile, ImportFile } from '../../fixtures/admin/adminQuestionImport';
import type { NewChoice, NewQuestion } from '../../utils/adminQuestionsData';
import type { AdminQuestionsFixture, OwnedIds, StoredChoice, StoredQuestion } from '../../utils/adminQuestionsRows';

/**
 * # The Admin App's question management
 *
 * An admin of the project lists the project's questions in one table below the headings of their categories, with each question's type, effective status, what it lacks and its answer counts, narrows and sorts the list, puts it in order, and changes questions one by one or together.
 *
 * ## The cases
 *
 * - `list:` the categories are listed in stored order, the owned ones after every base one, each with its name, its number of questions and that it is a draft, and with its questions below it; a draft question lacking names reads Draft and names the missing languages; a published question in a draft category reads as hidden by its category; a base question's answer cells equal the database's counts; the total line counts the whole project; a column is sorted from its header within each category, and a column is taken away from the header row.
 * - `filters:` two filters are chosen in the Filters popover and applied together; a status is chosen from the header of its column, which then says it is filtered; the address keeps a filter across a reload; Clear filters restores the whole list; and every other filter and the search narrow the list at their addresses, the total line saying how many are shown.
 * - `publish:` a draft question that is not ready has a disabled Publish in its menu, with what it lacks; a ready draft in a draft category is published, reads as hidden by its category, and is unpublished back to Draft, the focus returning to its menu each time and the banner stating each outcome; publishing a draft category opens a dialog stating how many questions it makes visible and how many drafts stay hidden, and Cancel changes nothing; a category whose questions are all drafts is published and unpublished through its dialogs; with the Status filter set, a question that leaves the list moves focus to its category's menu and the banner says it is no longer listed.
 * - `admin-questions-publish-category-dialog` and `admin-questions-unpublish-category-dialog`: the two category dialogs open, scanned in both themes.
 * - `delete:` the delete dialog of an answered base question names its candidate and party answers and their total, offers Unpublish instead and keeps its confirm disabled until the external id is typed, and Cancel changes nothing; an owned draft question is deleted after its external id is typed, focus moving to its category's menu; Unpublish instead unpublishes an owned published question and closes the dialog; Delete category is disabled, with its reason, on a category that still holds questions; an empty owned category is deleted through its dialog, focus moving to the page's title.
 * - `admin-questions-delete-question-dialog` and `admin-questions-delete-category-dialog`: the two delete dialogs open on owned rows, scanned in both themes.
 * - `category:` Add category on the list opens the new-category page, where a category is created with its name, short name and description in every project locale and its type, as a draft placed last, and the list says it was added and takes the `created` parameter out of the address; Edit category opens a category's page, whose external id is read-only, and a save of one locale's name and of its scope keeps every other stored locale, and Back to questions returns to the list; a save over a version written meanwhile is refused with a conflict banner, Reload category and Save category again, which then lands; changing the type of a base category whose questions are answered asks first, naming the answer total, and Cancel writes nothing; a save without the default locale's name shows the error summary, focused, and creates nothing.
 * - `admin-question-category-page-errors`: the new-category page after a save without a name, scanned in both themes.
 * - `admin-questions-list-states`: the list with the owned rows, what the draft question lacks shown, scanned for accessibility in the light theme and in a browser context created dark.
 * - `reorder:` Move up and Move down, chosen from the keyboard in the menus of an owned category and an owned question, are each saved at once, announced with the new position, and return focus to the menu; the order stands after a reload; a question dragged by its handle takes its place within its category and in another one; a category dragged by its handle takes its questions along; a move the server fails is said in an alert and leaves the list and the stored order as they were, and the next one lands; a move after another question was added is refused as stale, and Reload questions lists the added question; while the list is filtered the moves are disabled and say why.
 * - `move:` a question is moved from its menu to an owned category and to a new one named in the dialog, which is added as a draft of the same type; moving an answered base question to an information category asks first, naming the answer total, and Cancel moves nothing.
 * - `duplicate:` an owned published question is copied as a draft right below it.
 * - `selection:` selected owned questions are published, the unready one staying a draft and the banner saying so, then unpublished, moved and deleted together.
 * - `admin-questions-selection-and-row-menu` and `admin-questions-move-dialog`: the bar of the selected questions with a row's menu open, and the move dialog asking for a new category's name, scanned in both themes.
 * - `admin-questions-column-menu`, `admin-questions-filters-open` and `admin-questions-column-picker`: the menu of the Status column, the Filters popover and the choice of columns, each open over the list and scanned in both themes.
 * - `menu:` in English and in Finnish, the Admin menu has one item named by that locale's questions title, and it leads to the questions list.
 * - `home:` the Admin front page has one link named by the questions title, and it leads to the questions list.
 * - `locale:` in Finnish, an owned question's editor, the new-question page, an owned category's page, the new-category page, the export dialog and the import preview of the file it downloads show no English catalogue string, and the page of a question the project does not have is titled with the Finnish not-found message and shows none either. The import is only checked, never committed.
 * - `editor:` on a question's edit page, a missing translation is named under the question field and in the Before-publishing line until every project locale is filled, each state saved and the questions list agreeing; Move up and Move down in a choice's menu change the order of an ordinal question's choices, each stored choice keeping its id and label and taking the value of its new place, and the order stands after a reload; a save over a version written meanwhile is refused with a conflict banner, Reload question and Save question again, which then lands and keeps what the other writer stored; a key a background job merged into `custom_data` after the page loaded moves the version, so the first save meets the conflict banner, and Save question again keeps the job's key beside the edit and the question's own settings; a question moved to another category is stored last in it and the page says so; a save without the default locale's name shows the error summary, focused, keeps every typed value and writes nothing.
 * - `admin-question-editor-edit`, `admin-question-editor-conflict` and `admin-question-editor-errors`: the edit page with an ordinal question's choices and a missing translation, the conflict banner, and the error summary, scanned in both themes.
 * - `editor:` on an answered base question, a changed choice label opens the confirmation, which names the candidate and party answer counts and lists the change, and Cancel keeps what was typed, returns focus to Save question and writes nothing; a confirmed change of a published base question's selection limit that its stored answers would not fit, with every translation the question lacks filled so that the save is not refused as not ready, is refused by the database, the banner reads the catalogue's text and the page shows no id and no candidate's name, and the row is unchanged; a navigation away with unsaved changes opens the leave dialog, Cancel keeps the typed value and the address, and Leave without saving reaches the questions list.
 * - `admin-question-editor-confirm` and `admin-question-editor-leave`: the confirmation open on an answered base question and the leave dialog open on an owned question, scanned in both themes.
 * - `editor:` Add a question, opened with an owned category in its address, preselects that category; a question of each of the eight answer types is created there with its name in every editor locale, its settings and, on a choice type, its choices, each choice with a generated id, its labels and, on an ordinal question, its value; each is stored as a draft placed after every other question of the category, with a generated external id and with no locale key but the editor's, and the editor opens on it saying it was added as a draft, the `created` parameter gone from the address.
 * - `editor:` on the questions list, the category's menu opens the new-question page with that category chosen, the page's Add question opens it without one, and a question's name is a link to its edit page.
 * - `admin-question-editor-new`: the new-question page with a category preselected, scanned in both themes.
 * - `import:` a relabelled choice of an answered base question is listed under Needs confirmation with its answer counts, and Import changes stays disabled until the confirmation is ticked; removing a choice its stored answers use is an error under Errors, decided by the server's fits check; a row another writer changes after the check makes the commit stale and writes nothing, and Check the file again rebuilds the preview, whose commit lands; the summary counts the stored rows the file does not name. The base questions are only read: each such test cancels and asserts the stored row unchanged.
 * - `admin-questions-export-dialog`, `admin-questions-import-choose`, `admin-questions-import-preview`, `admin-questions-import-stale` and `admin-questions-import-result`: the export dialog with CSV chosen, the import's first step, a preview with every section, the confirmation and the Unchanged section opened, the stale warning, and the result step, scanned in both themes. The preview's answered base question is never committed.
 *
 * ## What it writes
 *
 * Categories and questions under the external-id prefix `test-e2e-admin-questions-`, every category written as a draft (a question a reorder test adds after the list was loaded carries the prefix too), so nothing it publishes is read by a voter: a test publishes a question only inside a draft category, and publishes a category only when every question in it is a draft; a test deletes only an owned draft question or an owned empty category, and a base question's delete dialog is only cancelled; categories a test creates through the page carry the `[admin-questions]` marker in their English name; a test edits only owned categories, and the base category whose type change it opens is never saved: its dialog is cancelled and its version asserted unchanged. `beforeEach` removes every owned row and writes them again, so each test starts from the same rows. A reorder, move or selection test moves only owned categories, among themselves, and owned questions; the move of a base question is cancelled. The one write on base rows is their display order, which a saved reorder renumbers, keeping their relative order: the base categories' and questions' `sort_order` is recorded before the first test, and `afterEach` and `afterAll` write it back and assert every value. The editor tests edit only the owned questions, and move one only into another owned category; the questions the create tests add are written into the owned category `cat-editor` with generated external ids, and `removeOwnedRows` removes them with every other question in an owned category; the background-job key they merge into a question's `custom_data` lives on that owned question, which the next `beforeEach` removes. The answer-aware editor tests and the confirmation scan open answered base questions and only read them: every save on one is cancelled in the confirmation or refused by the database, each test asserts the stored row equals what it recorded before opening the page, and `afterEach` writes back any recorded choices and `custom_data` that differ and asserts every recorded column. One project admin under the spec's address prefix. `beforeAll` removes what an interrupted run left and asserts nothing owned is left; `afterAll` removes the owned rows and the admin and asserts that no owned row and no user under the prefix is left.
 *
 * Rigidity contract: HARD assertions only (no soft expectation, no try-catch around an expectation). No expectation takes a password as its subject.
 */

// Every test signs in from scratch.
test.use({ storageState: { cookies: [], origins: [] } });

const MESSAGES = 'adminApp.questions';

/** What a save bar says while something is not saved. */
const UNSAVED = messageOf('adminApp.components', 'formActions.unsaved');

/** A short random token, so a run's names are its own. */
function randomToken(): string {
  return Math.random().toString(36).slice(2, 10);
}

/** The shape of a generated choice id. */
const CHOICE_ID_PATTERN = /^choice-[0-9a-z]{6}$/;

/** The shape of a generated question external id. */
const QUESTION_EXTERNAL_ID_PATTERN = /^question-[0-9a-z]{10}$/;

/** The address of a question's edit page, as the editor opens on a question it has just created. */
const CREATED_QUESTION_PATH = /\/admin\/questions\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/;

/**
 * Fill every translation a stored question lacks in the editor's locales: its name, a short name or description that has text in some locale, and each choice label stored by locale. A published question is saved only when it is complete, so a save meant to reach the database fills these first.
 */
async function fillMissingTranslations(editor: AdminQuestionEditorPageFixture, row: StoredQuestion): Promise<void> {
  const missing = (text: Record<string, string> | null, fill: (code: string) => string) =>
    Object.fromEntries(EDITOR_LOCALES.filter((code) => !text?.[code]?.trim()).map((code) => [code, fill(code)]));
  await editor.fill(
    'name',
    missing(row.name, (code) => `Filled name ${code}`)
  );
  for (const [field, stored] of [
    ['shortName', row.short_name],
    ['info', row.info]
  ] as const) {
    if (stored && Object.values(stored).some((text) => text.trim()))
      await editor.fill(
        field,
        missing(stored, (code) => `Filled ${field} ${code}`)
      );
  }
  for (const [index, { label }] of (row.choices ?? []).entries()) {
    if (typeof label === 'string') continue;
    for (const code of EDITOR_LOCALES)
      if (!label[code]?.trim()) await editor.fillChoice(index, code, `Filled choice ${index + 1} ${code}`);
  }
}

/** Type a question of {@link NEW_QUESTIONS} into the new-question page: its name in every editor locale, its type, its choices, each with its labels, and its settings. */
async function fillNewQuestion(editor: AdminQuestionEditorPageFixture, question: NewQuestion): Promise<void> {
  await editor.fill('name', question.name);
  await editor.selectType(question.type);
  const choices = question.choices ?? [];
  if (choices.length > 0) {
    await expect(editor.choices()).toHaveCount(2, { timeout: TIMEOUTS.page });
    for (let added = 2; added < choices.length; added++) await editor.addChoice();
  }
  for (const [index, choice] of choices.entries()) {
    for (const code of EDITOR_LOCALES) await editor.fillChoice(index, code, choice.label[code]);
  }
  for (const [key, value] of Object.entries(question.settings)) await editor.setSetting(key, value);
}

/** A choice as the database stores one the editor created: a generated id, the labels typed and, on an ordinal question, the value of its place. */
function expectedChoice(choice: NewChoice): StoredChoice {
  return {
    id: expect.stringMatching(CHOICE_ID_PATTERN) as unknown as string,
    label: choice.label,
    ...(choice.value === undefined ? {} : { normalizableValue: choice.value })
  };
}

/**
 * Create a question on the new-question page opened with a category preselected, and assert what every created question shares: the editor opens on it saying it was added as a draft, with no `created` parameter left in the address, and the database stores it as a draft of its type in that category, with its name in exactly the editor's locales, its settings, a generated external id and a place after every other question of the category.
 *
 * @returns The question as stored.
 */
async function createQuestion(
  page: Page,
  editor: AdminQuestionEditorPageFixture,
  steps: AdminQuestionsFixture,
  categoryId: string,
  question: NewQuestion
): Promise<StoredQuestion> {
  await editor.gotoNew(categoryId);
  await expect(editor.title()).toHaveText(messageOf(MESSAGES, 'editor.newTitle'));
  await expect(editor.categorySelect()).toHaveValue(categoryId);
  await fillNewQuestion(editor, question);
  await editor.save();

  await expect(page).toHaveURL((url) => CREATED_QUESTION_PATH.test(url.pathname) && url.search === '', {
    timeout: TIMEOUTS.slowPage
  });
  await expect(editor.banner()).toContainText(
    fillMessage(messageOf(MESSAGES, 'editor.created'), { question: question.name.en }),
    { timeout: TIMEOUTS.page }
  );
  const id = CREATED_QUESTION_PATH.exec(new URL(page.url()).pathname)?.[1] ?? '';
  const stored = await steps.readQuestion(id);
  expect(stored.draft).toBe(true);
  expect(stored.type).toBe(question.type);
  expect(stored.category_id).toBe(categoryId);
  expect(stored.name).toEqual(question.name);
  expect(Object.keys(stored.name ?? {}).sort()).toEqual([...EDITOR_LOCALES].sort());
  expect(stored.custom_data ?? {}).toEqual(question.settings);
  expect(stored.external_id).toMatch(QUESTION_EXTERNAL_ID_PATTERN);
  const others = (await steps.questionsIn(categoryId)).filter((row) => row.id !== id);
  expect(others.length).toBeGreaterThan(0);
  for (const other of others) expect(stored.sort_order).toBeGreaterThan(other.sort_order);
  return stored;
}

/** The base info question with multiple choices and no selection bounds, which a candidate has answered with two choices. */
const BASE_INFO_MULTIPLE_CHOICE = 'test-e2e-base-qu-info-multipleChoiceCategorical';

/** A UUID anywhere in a text. */
const UUID_PATTERN = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;

/** The list's address. */
const LIST_PATH = buildRoute({ route: 'AdminAppQuestions', locale: 'en' });

/** Where the Admin App's Commands are sent, before their name. */
const COMMANDS_PATH = '/api/admin/commands/';

/** Whether a request sends the list's new order. */
function isReorderCommand(url: URL): boolean {
  return url.pathname === `${COMMANDS_PATH}reorderQuestions`;
}

/** The `custom_data` key the editor tests merge in as a background job would. */
const JOB_KEY = 'e2eJobNote';

/** An info section a language model wrote, as a draft waiting for review. */
const AI_DRAFT = Object.freeze({
  title: 'E2E draft section',
  content: 'A text the model wrote.\nIts second line.',
  generatedAt: '2026-01-01T12:00:00.000Z'
});

/** A language's name in a UI locale, as the Admin App names it: through `Intl.DisplayNames`, the code when it has no name. */
function languageName(code: string, uiLocale = 'en'): string {
  return new Intl.DisplayNames([uiLocale], { type: 'language' }).of(code) ?? code;
}

/** The names of locales in English, joined as the editor and the list join them. */
function languageList(locales: ReadonlyArray<{ code: string }>): string {
  return new Intl.ListFormat('en', { type: 'conjunction' }).format(locales.map(({ code }) => languageName(code)));
}

/** The editor's line under a field that is missing in these locales. */
function missingIn(locales: ReadonlyArray<{ code: string }>): string {
  return fillMessage(messageOf(MESSAGES, 'editor.translations.missing'), { languages: languageList(locales) });
}

/** The readiness line of a question whose name, and nothing else, is missing in these locales. */
function nameNotReady(locales: ReadonlyArray<{ code: string }>): string {
  return fillMessage(messageOf(MESSAGES, 'readiness.notReady'), {
    reasons: fillMessage(messageOf(MESSAGES, 'readiness.nameMissing'), { languages: languageList(locales) })
  });
}

/** The name of the project's default locale in English. */
function defaultLocaleName(): string {
  return languageName(EDITOR_DEFAULT_LOCALE);
}

/** The catalogue file of the import and export dialogs. */
const IMPORT_MESSAGES = 'adminApp.import';

/** The catalogue file of the import sentences that every collection shares. */
const TRANSFER_MESSAGES = 'adminApp.collections';

/** The CSV a Nordic spreadsheet saves: semicolons, a decimal comma, CRLF lines and a byte-order mark. */
const NORDIC_CSV = fileURLToPath(
  new URL('../../../../packages/app-shared/src/data/interchange/fixtures/nordicExcel.csv', import.meta.url)
);

/** A stored name a spreadsheet would run as a formula. */
const FORMULA = '=SUM(1)';

/** The MIME type of an XLSX workbook. */
const XLSX_MIME_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

/** Assert the import preview lists every row as unchanged and Import changes says there is nothing to import. */
async function expectNoChanges(importDialog: AdminImportDialogFixture): Promise<void> {
  await expect(importDialog.preview()).toBeVisible();
  for (const kind of ['errors', 'confirm', 'create', 'update'] as const)
    await expect(importDialog.section(kind)).toHaveCount(0);
  await expect(importDialog.section('unchanged')).toBeVisible();
  await expect(importDialog.dialog().getByTestId(IMPORT_TEST_IDS.noChanges)).toHaveText(
    messageOf(TRANSFER_MESSAGES, 'transfer.noChanges')
  );
  expect(await importDialog.commitReason()).toBe(messageOf(TRANSFER_MESSAGES, 'transfer.reasonNothing'));
}

/** A CSV import file of a header and its rows, each value written as given. */
function csvImport(name: string, header: ReadonlyArray<string>, rows: ReadonlyArray<ReadonlyArray<string>>) {
  const text = [header, ...rows].map((cells) => cells.join(',')).join('\r\n');
  return { name, mimeType: 'text/csv', buffer: Buffer.from(`${text}\r\n`, 'utf8') };
}

/** A JSON import file holding these questions and no categories. */
function jsonImport(name: string, questions: ReadonlyArray<Record<string, unknown>>) {
  const document = { format: 'openvaa-questions', version: 1, question_categories: [], questions };
  return { name, mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(document), 'utf8') };
}

/** An import notice or issue as a row shows it about one column. */
function atColumn(column: string, message: string): string {
  return fillMessage(messageOf(IMPORT_MESSAGES, 'issue.atColumn'), { column, message });
}

/** A field in one language, as the import's change table and notices label it in English. */
function fieldInLanguage(field: string, code: string): string {
  return fillMessage(messageOf(IMPORT_MESSAGES, 'changes.fieldLocale'), { field, language: languageName(code) });
}

/** A question item of an exported JSON document. */
type ExportedQuestion = Record<string, unknown> & {
  external_id: string;
  choices?: Array<Record<string, unknown> & { id: string | number; label: Record<string, string> }>;
};

/** An exported JSON document: its questions, and its other keys kept as exported. */
type ExportedDocument = Record<string, unknown> & { questions: Array<ExportedQuestion> };

/** The exported JSON file with questions edited, by external id, and these questions appended, as an import file. */
function editedExport(
  file: DownloadedFile,
  edits: Readonly<Record<string, (question: ExportedQuestion) => ExportedQuestion>>,
  appended: ReadonlyArray<Record<string, unknown>> = []
): ImportFile {
  const document = JSON.parse(file.bytes.toString('utf8')) as ExportedDocument;
  const exportedIds = document.questions.map((question) => question.external_id);
  for (const externalId of Object.keys(edits)) expect(exportedIds.filter((id) => id === externalId)).toHaveLength(1);
  const questions = [
    ...document.questions.map((question) => edits[question.external_id]?.(question) ?? question),
    ...appended
  ];
  return {
    name: file.fileName,
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ ...document, questions }), 'utf8')
  };
}

/** An edit giving a question's first choice this English label. */
function relabelFirstChoice(label: string): (question: ExportedQuestion) => ExportedQuestion {
  return (question) => ({
    ...question,
    choices: (question.choices ?? []).map((choice, index) =>
      index === 0 ? { ...choice, label: { ...choice.label, en: label } } : choice
    )
  });
}

/** An edit removing the choice of this id from a question. */
function withoutChoice(choiceId: string): (question: ExportedQuestion) => ExportedQuestion {
  return (question) => ({
    ...question,
    choices: (question.choices ?? []).filter((choice) => String(choice.id) !== choiceId)
  });
}

/** Sign in as the admin and open the question list. */
async function openList(page: Page, persona: Persona): Promise<void> {
  await signInToAdminApp(page, persona);
  const list = createAdminQuestionsList(page);
  await list.goto();
  await list.expectLoaded();
}

/** An edit giving a question this English name. */
function renamed(name: string): (question: ExportedQuestion) => ExportedQuestion {
  return (question) => ({ ...question, name: { ...(question.name as Record<string, string>), en: name } });
}

/** Open the import dialog, choose the file and wait for its preview. */
async function previewImport(page: Page, file: ImportFile): Promise<AdminImportDialogFixture> {
  const importDialog = createAdminImportDialog(page);
  await importDialog.open();
  await importDialog.choose(file);
  await importDialog.check();
  await expect(importDialog.preview()).toBeVisible();
  return importDialog;
}

/** A new ordinal question published on import whose choice lacks a Swedish label, which the import refuses as not ready. */
function unreadyQuestion(externalId: string, category: string): Record<string, unknown> {
  return {
    external_id: externalId,
    type: 'singleChoiceOrdinal',
    category,
    name: editorLocalized('Unready'),
    draft: false,
    choices: [
      { id: '1', label: { en: 'No', fi: 'Ei' }, normalizableValue: 1 },
      { id: '2', label: { en: 'Yes', fi: 'Kyllä', sv: 'Ja' }, normalizableValue: 2 }
    ]
  };
}

/** Export the project as JSON from the list and answer the file. */
async function exportJson(page: Page): Promise<DownloadedFile> {
  const exportDialog = createAdminExportDialog(page);
  await exportDialog.open();
  await exportDialog.chooseFormat('json');
  return exportDialog.download();
}

/** An import file renaming one owned question in English, every other value left to the stored row. */
function renameImport(key: string, name: string): ImportFile {
  return jsonImport(`${key}.json`, [{ external_id: ownedExternalId(key), name: { en: name } }]);
}

/** Whether a request sends a Command of the Admin App. The page's Supabase RPC reads and its usage beacons are POSTs too, and write nothing to the form's rows. */
function isCommandPost(page: Page, request: Request): boolean {
  const { origin, pathname } = new URL(request.url());
  return request.method() === 'POST' && origin === new URL(page.url()).origin && pathname.startsWith(COMMANDS_PATH);
}

/** The layout of the open import dialog: its box, its actions and its preview's rows region, in CSS pixels. */
interface ImportDialogLayout {
  viewportHeight: number;
  rem: number;
  box: { top: number; bottom: number; scrollHeight: number; clientHeight: number; paddingBottom: number };
  commit: { top: number; bottom: number };
  cancel: { top: number; bottom: number };
  region: { height: number; scrollHeight: number; clientHeight: number; rowsHeight: number; borders: number };
}

/** Measure the open import dialog's box, Import changes, Cancel and the preview's rows region. */
async function importDialogLayout(importDialog: AdminImportDialogFixture): Promise<ImportDialogLayout> {
  const commit = await importDialog.commitButton().boundingBox();
  const cancel = await importDialog.dialog().getByTestId(IMPORT_TEST_IDS.cancel).boundingBox();
  if (!commit || !cancel) throw new Error('importDialogLayout: Import changes or Cancel has no box');
  const measured = await importDialog
    .dialog()
    .getByTestId(ADMIN_DIALOG_BODY_TEST_ID)
    .evaluate((body, previewTestId) => {
      const box = body.parentElement!;
      const boxRect = box.getBoundingClientRect();
      const region = body.querySelector<HTMLElement>(`[data-testid="${previewTestId}"]`)!;
      const rows = region.querySelector<HTMLElement>(':scope > div')!;
      return {
        viewportHeight: window.innerHeight,
        rem: parseFloat(getComputedStyle(document.documentElement).fontSize),
        box: {
          top: boxRect.top,
          bottom: boxRect.bottom,
          scrollHeight: box.scrollHeight,
          clientHeight: box.clientHeight,
          paddingBottom: parseFloat(getComputedStyle(box).paddingBottom)
        },
        region: {
          height: region.getBoundingClientRect().height,
          scrollHeight: region.scrollHeight,
          clientHeight: region.clientHeight,
          rowsHeight: rows.getBoundingClientRect().height,
          borders: region.offsetHeight - region.clientHeight
        }
      };
    }, IMPORT_TEST_IDS.preview);
  return {
    ...measured,
    commit: { top: commit.y, bottom: commit.y + commit.height },
    cancel: { top: cancel.y, bottom: cancel.y + cancel.height }
  };
}

/** Assert Import changes and Cancel lie inside the window and the dialog box, the box itself does not scroll, and nothing but the box's padding is below Cancel. */
function expectActionsInView(layout: ImportDialogLayout): void {
  for (const button of [layout.commit, layout.cancel]) {
    expect(button.top).toBeGreaterThanOrEqual(Math.max(0, layout.box.top) - 1);
    expect(button.bottom).toBeLessThanOrEqual(Math.min(layout.viewportHeight, layout.box.bottom) + 1);
  }
  expect(layout.box.scrollHeight).toBeLessThanOrEqual(layout.box.clientHeight + 1);
  expect(layout.box.bottom - layout.cancel.bottom).toBeLessThanOrEqual(layout.box.paddingBottom + 1);
}

test.describe("the Admin App's question list", () => {
  let persona: Persona;
  let owned: OwnedIds;

  test.beforeAll(async ({ adminQuestions }) => {
    await adminQuestions.removeAdmins();
    await adminQuestions.removeOwnedRows();
    expect(await adminQuestions.leftovers()).toBe(0);
    await adminQuestions.recordBaseSortOrders();
    persona = await adminQuestions.createAdmin();
  });

  test.beforeEach(async ({ adminQuestions }) => {
    await adminQuestions.removeOwnedRows();
    owned = await adminQuestions.seedOwnedRows();
  });

  test.afterEach(async ({ adminQuestions }) => {
    await adminQuestions.restoreBaseSortOrders();
    for (const id of adminQuestions.recordedQuestionIds()) await adminQuestions.restoreQuestion(id);
  });

  test.afterAll(async ({ adminQuestions }) => {
    await adminQuestions.removeOwnedRows();
    await adminQuestions.restoreBaseSortOrders();
    await adminQuestions.removeAdmins();
    expect(await adminQuestions.adminsLeft()).toBe(0);
    expect(await adminQuestions.leftovers()).toBe(0);
  });

  test('list: the questions are grouped by category in stored order, each with its type, status and answer counts', async ({
    page,
    adminQuestions,
    adminQuestionsList: list
  }) => {
    await signInToAdminApp(page, persona);
    await list.goto();
    await list.expectLoaded();

    const ownedCategoryIds = OWNED.map((category) => owned.categories[category.key]);
    const storedOrder = await adminQuestions.categoryOrder();
    expect(storedOrder.slice(-ownedCategoryIds.length)).toEqual(ownedCategoryIds);
    expect(await list.sectionIds()).toEqual(storedOrder);

    const draft = messageOf(MESSAGES, 'status.draft');
    const info = messageOf(MESSAGES, 'categoryTypes.info');
    for (const category of OWNED) {
      const categoryId = owned.categories[category.key];
      const section = list.section(categoryId);
      await expect(list.heading(categoryId)).toHaveText(category.name.en);
      await expect(section.getByTestId(LIST_TEST_IDS.categoryCount)).toHaveText(
        selectedMessageOf(MESSAGES, 'category.count', { count: category.questions.length })
      );
      await expect(section).toContainText(draft);
      expect(await list.rowQuestionIds(categoryId)).toEqual(
        category.questions.map((question) => owned.questions[question.key])
      );
    }
    await expect(list.section(owned.categories['cat-info'])).toContainText(info);
    await expect(list.section(owned.categories['cat-a'])).not.toContainText(info);

    const unready = list.row(owned.questions['q-unready']);
    await expect(await list.statusOf(unready)).toContainText(draft);
    const missing = staticSettings.supportedLocales.filter(({ code }) => !ownedQuestion('q-unready').name[code]);
    expect(missing.length).toBeGreaterThan(0);
    const reasons = fillMessage(messageOf(MESSAGES, 'readiness.nameMissing'), {
      languages: languageList(missing)
    });
    await expect(list.lackOf(unready)).toHaveText(reasons);
    const ready = list.row(owned.questions['q-ready']);
    await expect(await list.statusOf(ready)).toContainText(draft);
    await expect(list.lackOf(ready)).toHaveCount(0);
    const published = list.row(owned.questions['q-published-1']);
    await expect(await list.statusOf(published)).toContainText(messageOf(MESSAGES, 'status.hiddenByCategory'));

    const answered = await adminQuestions.baseAnsweredQuestion();
    const counts = await list.countsOf(list.row(answered.id));
    await expect(counts.candidates).toHaveText(String(answered.candidates));
    await expect(counts.organizations).toHaveText(String(answered.organizations));

    const totals = await adminQuestions.projectCounts();
    await expect(list.total()).toHaveText(
      selectedMessageOf(MESSAGES, 'list.total', { count: totals.questions, categories: totals.categories })
    );
  });

  test('list: the statuses and other short labels wrap only between words in every locale, and a name with no space in it does not widen the page', async ({
    page,
    adminQuestions
  }) => {
    const unbroken = 'x'.repeat(90);
    await adminQuestions.seedProjectLocaleQuestion('unbroken', unbroken);
    await signInToAdminApp(page, persona);
    const geometry = createPageGeometry(page);

    for (const { code } of staticSettings.supportedLocales) {
      const list = createAdminQuestionsList(page, code);
      await list.goto();
      await list.expectLoaded();
      await expectDocumentLocale(page, code);
      await page.setViewportSize({ width: 1280, height: 900 });
      await geometry.expectWithinViewportWidth(list.rowsNamed(unbroken), `the row of the name with no space, ${code}`);
      for (const width of [1280, 1024, 768, 390]) {
        await page.setViewportSize({ width, height: 900 });
        await geometry.expectWordsUnbroken(list.labelCells(), `the labels of the question table, ${code}, ${width} px`);
        await geometry.expectNoHorizontalOverflow();
      }
    }
  });

  test('filters: the Filters popover, a column header and the address each narrow the list, a reload keeps the filters, and Clear filters restores the whole list', async ({
    page,
    adminQuestions,
    adminQuestionsList: list
  }) => {
    await signInToAdminApp(page, persona);
    const { elections, constituencies } = await adminQuestions.scopeRows();
    const names = await adminQuestions.electionNames();
    const totals = await adminQuestions.projectCounts();
    const nameOf = (key: string) => ownedQuestion(key).name.en;
    const shown = (count: number) =>
      selectedMessageOf(MESSAGES, 'list.shown', { shown: count, total: totals.questions });

    /** Open the list at an address and assert whether it lists an owned question. */
    async function expectAt(query: string, key: string, listed: boolean): Promise<void> {
      await list.goto(query);
      await list.expectLoaded();
      await expect(list.rowsNamed(nameOf(key))).toHaveCount(listed ? 1 : 0);
    }

    // From the popover, two filters at once.
    await list.goto();
    await list.expectLoaded();
    const second = names.find(({ id }) => id === elections[1])!;
    await list.filter('election', second.name);
    await list.filter('entityType', messageOf(MESSAGES, 'entityTypes.organization'));
    await list.apply({ election: second.id, entityType: 'organization' });
    await expect(list.activeFilters()).toHaveCount(2);
    await expect(list.rowsNamed(nameOf('q-scope-election'))).toHaveCount(1);
    await expect(list.rowsNamed(nameOf('q-scope-party'))).toHaveCount(1);

    // From the header of a column, which then says that it is filtered.
    await list.clear();
    const status = messageOf(MESSAGES, 'columns.status');
    const menu = await list.openColumn(status);
    await menu.getByRole('link', { name: messageOf(MESSAGES, 'status.draft'), exact: true }).click();
    await list.expectQuery({ status: 'draft' });
    const ownedDrafts = OWNED_QUESTIONS.filter((question) => question.draft).length;
    await expect(list.total()).toHaveText(shown(ownedDrafts));
    await expect(list.rowsNamed(nameOf('q-unready'))).toHaveCount(1);
    await expect(list.rowsNamed(nameOf('q-published-1'))).toHaveCount(0);
    await expect(page.getByRole('columnheader', { name: new RegExp(`^${status}`) })).toContainText(
      messageOf('adminApp.components', 'table.filtered')
    );
    await page.reload();
    await list.expectQuery({ status: 'draft' });
    await list.expectLoaded();
    await expect(list.total()).toHaveText(shown(ownedDrafts));
    await list.clear();
    await expect(list.total()).toHaveText(
      selectedMessageOf(MESSAGES, 'list.total', { count: totals.questions, categories: totals.categories })
    );

    // Every other filter, at its address.
    await expectAt(`?election=${elections[0]}`, 'q-scope-election', false);
    await expectAt(`?constituency=${constituencies[0]}`, 'q-scope-constituency', true);
    await expectAt(`?constituency=${constituencies[1]}`, 'q-scope-constituency', false);
    await expectAt('?entityType=candidate', 'q-scope-party', false);
    await expectAt('?type=text', 'q-ready', false);
    await expectAt('?type=text,boolean', 'q-ready', true);
    await expectAt('?status=hiddenByCategory', 'q-published-1', true);
    await expect(list.total()).toHaveText(shown(OWNED_QUESTIONS.length - ownedDrafts));
    await expectAt('?status=visible', 'q-published-1', false);
    await expect(list.total()).toHaveText(shown(totals.questions - OWNED_QUESTIONS.length));
    await expectAt(`?q=${encodeURIComponent(nameOf('q-b1'))}`, 'q-b1', true);
    await expect(list.total()).toHaveText(shown(1));
    await expectAt('?categoryType=info', 'q-info', true);
    await expect(list.total()).toHaveText(shown(totals.questionsByCategoryType.info));
    const ownedIds = new Set(Object.values(owned.categories));
    expect((await list.sectionIds()).filter((id) => ownedIds.has(id))).toEqual([owned.categories['cat-info']]);
  });

  test('list: a column is sorted from its header within each category, and its columns are chosen from the header row', async ({
    page,
    adminQuestionsList: list
  }) => {
    await signInToAdminApp(page, persona);
    await list.goto();
    await list.expectLoaded();
    const catA = owned.categories['cat-a'];
    const header = messageOf(MESSAGES, 'columns.question');

    const menu = await list.openColumn(header);
    await menu
      .getByRole('link', { name: messageOf('adminApp.components', 'table.sortText.descending'), exact: true })
      .click();
    await expect(page.getByRole('columnheader', { name: new RegExp(`^${header}`) })).toHaveAttribute(
      'aria-sort',
      'descending',
      { timeout: TIMEOUTS.page }
    );
    const sorted = [...ownedCategory('cat-a').questions].sort((a, b) => b.name.en.localeCompare(a.name.en, 'en'));
    await expect.poll(() => list.rowQuestionIds(catA)).toEqual(sorted.map(({ key }) => owned.questions[key]));

    const type = page.getByRole('columnheader', { name: new RegExp(`^${messageOf(MESSAGES, 'columns.type')}`) });
    await expect(type).toHaveCount(1);
    await page.getByTestId(LIST_TEST_IDS.columns).click();
    await page.getByRole('checkbox', { name: messageOf(MESSAGES, 'columns.type'), exact: true }).uncheck();
    await expect(type).toHaveCount(0);
  });

  test('publish: a draft question that is not ready shows why, and its Publish is disabled with that reason', async ({
    page,
    adminQuestionsList: list
  }) => {
    await signInToAdminApp(page, persona);
    await list.goto();
    await list.expectLoaded();

    const row = list.row(owned.questions['q-unready']);
    const lack = (await list.lackOf(row).textContent())?.trim() ?? '';
    expect(lack.length).toBeGreaterThan(0);
    const publish = await list.openItem(row, LIST_TEST_IDS.rowVisibility);
    await expect(publish).toHaveAttribute('aria-disabled', 'true');
    await expect(publish).toContainText(messageOf(MESSAGES, 'publish.question'));
    await expect(publish).toContainText(fillMessage(messageOf(MESSAGES, 'readiness.notReady'), { reasons: lack }));
  });

  test('publish: a ready draft question in a draft category is published and stays hidden, and unpublishing it returns it to Draft', async ({
    page,
    adminQuestions,
    adminQuestionsList: list
  }) => {
    await signInToAdminApp(page, persona);
    await list.goto();
    await list.expectLoaded();

    const name = ownedQuestion('q-ready').name.en;
    const id = owned.questions['q-ready'];
    const row = list.row(id);
    const menu = list.menuOf(row);
    await expect(await list.openItem(row, LIST_TEST_IDS.rowVisibility)).toHaveText(
      messageOf(MESSAGES, 'publish.question')
    );
    await list.closeMenu();

    await list.toggleQuestion(name);
    await expect(list.banner()).toContainText(
      fillMessage(messageOf(MESSAGES, 'publish.questionDoneHidden'), { question: name }),
      { timeout: TIMEOUTS.page }
    );
    await expect(await list.statusOf(list.rowsNamed(name))).toContainText(
      messageOf(MESSAGES, 'status.hiddenByCategory')
    );
    await list.expectFocused(menu);
    await expect(await list.openItem(row, LIST_TEST_IDS.rowVisibility)).toHaveText(
      messageOf(MESSAGES, 'unpublish.question')
    );
    await list.closeMenu();
    expect(await adminQuestions.storedDraft(id)).toBe(false);

    await list.toggleQuestion(name);
    await expect(list.banner()).toContainText(
      fillMessage(messageOf(MESSAGES, 'unpublish.questionDone'), { question: name }),
      { timeout: TIMEOUTS.page }
    );
    await expect(await list.statusOf(list.rowsNamed(name))).toContainText(messageOf(MESSAGES, 'status.draft'));
    await list.expectFocused(menu);
    expect(await adminQuestions.storedDraft(id)).toBe(true);
  });

  test('publish: publishing a draft category states how many questions it makes visible, and Cancel changes nothing', async ({
    page,
    adminQuestions,
    adminQuestionsList: list
  }) => {
    await signInToAdminApp(page, persona);
    await list.goto();
    await list.expectLoaded();

    const categoryId = owned.categories['cat-a'];
    const category = ownedCategory('cat-a');
    const section = list.section(categoryId);
    const published = category.questions.filter((question) => !question.draft).length;
    const drafts = category.questions.length - published;
    expect(published).toBe(2);
    expect(drafts).toBe(2);

    const dialog = await list.toggleCategory(categoryId);
    await expect(dialog).toContainText(
      fillMessage(messageOf(MESSAGES, 'publish.categoryTitle'), { category: category.name.en })
    );
    await expect(dialog).toContainText(selectedMessageOf(MESSAGES, 'publish.categoryBody', { count: published }));
    await expect(dialog).toContainText(selectedMessageOf(MESSAGES, 'publish.categoryDraftsStay', { drafts }));
    await expect(dialog.getByTestId(LIST_TEST_IDS.publishCategoryConfirm)).toHaveAccessibleName(
      messageOf(MESSAGES, 'publish.categoryConfirm')
    );

    await dialog.getByRole('button', { name: messageOf('common', 'cancel'), exact: true }).click();
    await expect(dialog).toHaveCount(0);
    await list.expectFocused(list.menuOf(section));
    await expect(section).toContainText(messageOf(MESSAGES, 'status.draft'));
    expect(await adminQuestions.storedDraft(categoryId)).toBe(true);
  });

  test('publish: a category whose questions are all drafts is published and unpublished through its dialogs', async ({
    page,
    adminQuestions,
    adminQuestionsList: list
  }) => {
    await signInToAdminApp(page, persona);
    await list.goto();
    await list.expectLoaded();

    const categoryId = owned.categories['cat-b'];
    const category = ownedCategory('cat-b');
    expect(category.questions.every((question) => question.draft)).toBe(true);
    const section = list.section(categoryId);
    const draft = messageOf(MESSAGES, 'status.draft');
    await expect(section).toContainText(draft);

    const publishDialog = await list.toggleCategory(categoryId);
    await expect(publishDialog).toContainText(
      fillMessage(messageOf(MESSAGES, 'publish.categoryTitle'), { category: category.name.en })
    );
    await expect(publishDialog).toContainText(selectedMessageOf(MESSAGES, 'publish.categoryBody', { count: 0 }));
    await expect(publishDialog).toContainText(
      selectedMessageOf(MESSAGES, 'publish.categoryDraftsStay', { drafts: category.questions.length })
    );
    await publishDialog.getByTestId(LIST_TEST_IDS.publishCategoryConfirm).click();
    await expect(publishDialog).toHaveCount(0, { timeout: TIMEOUTS.page });
    await expect(list.banner()).toContainText(
      selectedMessageOf(MESSAGES, 'publish.categoryDone', { count: 0, category: category.name.en })
    );
    await expect(section).not.toContainText(draft);
    await list.expectFocused(list.menuOf(section));
    expect(await adminQuestions.storedDraft(categoryId)).toBe(false);

    const unpublishDialog = await list.toggleCategory(categoryId);
    await expect(unpublishDialog).toContainText(
      fillMessage(messageOf(MESSAGES, 'unpublish.categoryTitle'), { category: category.name.en })
    );
    await expect(unpublishDialog).toContainText(selectedMessageOf(MESSAGES, 'unpublish.categoryBody', { count: 0 }));
    await unpublishDialog.getByTestId(LIST_TEST_IDS.unpublishCategoryConfirm).click();
    await expect(unpublishDialog).toHaveCount(0, { timeout: TIMEOUTS.page });
    await expect(list.banner()).toContainText(
      fillMessage(messageOf(MESSAGES, 'unpublish.categoryDone'), { category: category.name.en })
    );
    await expect(section).toContainText(draft);
    await list.expectFocused(list.menuOf(section));
    expect(await adminQuestions.storedDraft(categoryId)).toBe(true);
  });

  test("publish: with the Status filter set, a question that leaves the list moves focus to its category's menu and the banner says so", async ({
    page,
    adminQuestions,
    adminQuestionsList: list
  }) => {
    await signInToAdminApp(page, persona);
    await list.goto('?status=draft');
    await list.expectQuery({ status: 'draft' });
    await list.expectLoaded();

    const name = ownedQuestion('q-ready').name.en;
    await expect(list.rowsNamed(name)).toHaveCount(1);
    await list.toggleQuestion(name);
    await expect(list.rowsNamed(name)).toHaveCount(0, { timeout: TIMEOUTS.page });
    await list.expectQuery({ status: 'draft' });
    await list.expectFocused(list.menuOf(list.section(owned.categories['cat-a'])));
    await expect(list.banner()).toContainText(
      `${fillMessage(messageOf(MESSAGES, 'publish.questionDoneHidden'), { question: name })} ${messageOf(MESSAGES, 'list.leftFilter')}`
    );
    expect(await adminQuestions.storedDraft(owned.questions['q-ready'])).toBe(false);
  });

  declareLightAndDarkScans(
    {
      name: 'admin-questions-publish-category-dialog',
      routeId: 'AdminAppQuestions',
      contentTestId: LIST_TEST_IDS.publishCategoryConfirm,
      open: (page) => signInToAdminApp(page, persona),
      reach: async (page) => {
        const list = createAdminQuestionsList(page);
        await list.goto();
        await list.expectLoaded();
        await list.toggleCategory(owned.categories['cat-a']);
      },
      proveReach: async (page) => {
        await expect(createAdminQuestionsList(page).dialog()).toContainText(
          fillMessage(messageOf(MESSAGES, 'publish.categoryTitle'), { category: ownedCategory('cat-a').name.en })
        );
      }
    },
    test
  );

  declareLightAndDarkScans(
    {
      name: 'admin-questions-unpublish-category-dialog',
      routeId: 'AdminAppQuestions',
      contentTestId: LIST_TEST_IDS.unpublishCategoryConfirm,
      open: (page) => signInToAdminApp(page, persona),
      reach: async (page) => {
        const list = createAdminQuestionsList(page);
        const categoryId = owned.categories['cat-b'];
        await list.goto();
        await list.expectLoaded();
        const publishDialog = await list.toggleCategory(categoryId);
        await publishDialog.getByTestId(LIST_TEST_IDS.publishCategoryConfirm).click();
        await expect(publishDialog).toHaveCount(0, { timeout: TIMEOUTS.page });
        await expect(list.section(categoryId)).not.toContainText(messageOf(MESSAGES, 'status.draft'));
        await list.toggleCategory(categoryId);
      },
      proveReach: async (page) => {
        await expect(createAdminQuestionsList(page).dialog()).toContainText(
          fillMessage(messageOf(MESSAGES, 'unpublish.categoryTitle'), { category: ownedCategory('cat-b').name.en })
        );
      }
    },
    test
  );

  declareLightAndDarkScans(
    {
      name: 'admin-questions-ai-drafts',
      routeId: 'AdminAppQuestions',
      contentTestId: LIST_TEST_IDS.aiDraft,
      open: (page) => signInToAdminApp(page, persona),
      reach: async (page) => {
        await createAdminQuestions().saveAiDrafts(persona, owned.questions['q-ready'], 'en', {
          infoSections: [
            {
              title: AI_DRAFT.title,
              content: AI_DRAFT.content,
              ai: { model: 'e2e', generatedAt: AI_DRAFT.generatedAt }
            }
          ]
        });
        const list = createAdminQuestionsList(page);
        await list.goto();
        await list.expectLoaded();
      },
      proveReach: async (page) => {
        const draft = page.getByTestId(LIST_TEST_IDS.aiDrafts).getByTestId(LIST_TEST_IDS.aiDraft);
        await expect(draft).toHaveCount(1);
        await expect(draft).toContainText(AI_DRAFT.title);
        await expect(draft).toContainText(AI_DRAFT.content);
      }
    },
    test
  );

  test('delete: the dialog for an answered base question names its candidate and party answers, offers Unpublish instead, and Cancel changes nothing', async ({
    page,
    adminQuestions,
    adminQuestionsList: list
  }) => {
    await signInToAdminApp(page, persona);
    await list.goto();
    await list.expectLoaded();

    const answered = await adminQuestions.baseAnsweredQuestion();
    const counts = await adminQuestions.answerCounts(answered.id);
    expect(counts.candidates).toBeGreaterThan(0);
    const draftBefore = await adminQuestions.storedDraft(answered.id);
    expect(draftBefore).toBe(false);
    const row = list.row(answered.id);

    const dialog = await list.openDelete(row);
    await expect(dialog).toContainText(
      fillMessage(messageOf(MESSAGES, 'delete.questionTitle'), { question: answered.name })
    );
    await expect(dialog).toContainText(
      selectedMessageOf(MESSAGES, 'delete.questionAnswers', {
        total: counts.candidates + counts.organizations,
        candidates: counts.candidates,
        parties: counts.organizations
      })
    );
    await expect(dialog).toContainText(messageOf(MESSAGES, 'delete.unpublishOffer'));
    await expect(dialog.getByTestId(LIST_TEST_IDS.deleteUnpublishInstead)).toHaveAccessibleName(
      messageOf(MESSAGES, 'delete.unpublishInstead')
    );
    const confirm = dialog.getByTestId(LIST_TEST_IDS.deleteConfirm);
    await expect(confirm).toHaveAccessibleName(messageOf(MESSAGES, 'delete.questionConfirm'));
    await expect(confirm).toHaveAttribute('aria-disabled', 'true');
    await dialog.getByRole('textbox').fill(answered.externalId);
    await expect(confirm).not.toHaveAttribute('aria-disabled', 'true');

    await dialog.getByRole('button', { name: messageOf('common', 'cancel'), exact: true }).click();
    await expect(dialog).toHaveCount(0);
    await list.expectFocused(list.menuOf(row));
    expect(await adminQuestions.questionExists(answered.id)).toBe(true);
    expect(await adminQuestions.storedDraft(answered.id)).toBe(draftBefore);
    expect(await adminQuestions.answerCounts(answered.id)).toEqual(counts);
  });

  test('delete: an owned draft question is deleted after its external id is typed', async ({
    page,
    adminQuestions,
    adminQuestionsList: list
  }) => {
    await signInToAdminApp(page, persona);
    await list.goto();
    await list.expectLoaded();

    const name = ownedQuestion('q-ready').name.en;
    const id = owned.questions['q-ready'];
    const dialog = await list.openDelete(list.row(id));
    await expect(dialog).toContainText(fillMessage(messageOf(MESSAGES, 'delete.questionTitle'), { question: name }));
    await expect(dialog).toContainText(
      selectedMessageOf(MESSAGES, 'delete.questionAnswers', { total: 0, candidates: 0, parties: 0 })
    );
    await expect(dialog).toContainText(messageOf(MESSAGES, 'delete.alreadyDraft'));
    await expect(dialog.getByTestId(LIST_TEST_IDS.deleteUnpublishInstead)).toHaveCount(0);

    const confirm = dialog.getByTestId(LIST_TEST_IDS.deleteConfirm);
    const phrase = dialog.getByRole('textbox');
    await expect(confirm).toHaveAttribute('aria-disabled', 'true');
    await phrase.fill(`${ownedExternalId('q-ready')}-wrong`);
    await expect(confirm).toHaveAttribute('aria-disabled', 'true');
    await phrase.fill(ownedExternalId('q-ready'));
    await expect(confirm).not.toHaveAttribute('aria-disabled', 'true');

    await confirm.click();
    await expect(dialog).toHaveCount(0, { timeout: TIMEOUTS.page });
    await expect(list.banner()).toContainText(
      fillMessage(messageOf(MESSAGES, 'delete.questionDone'), { question: name })
    );
    await expect(list.rowsNamed(name)).toHaveCount(0);
    await list.expectFocused(list.menuOf(list.section(owned.categories['cat-a'])));
    expect(await adminQuestions.questionExists(id)).toBe(false);
  });

  test('delete: Unpublish instead unpublishes an owned published question and closes the dialog', async ({
    page,
    adminQuestions,
    adminQuestionsList: list
  }) => {
    await signInToAdminApp(page, persona);
    await list.goto();
    await list.expectLoaded();

    const name = ownedQuestion('q-published-1').name.en;
    const id = owned.questions['q-published-1'];
    expect(await adminQuestions.storedDraft(id)).toBe(false);
    const dialog = await list.openDelete(list.row(id));
    await expect(dialog).toContainText(messageOf(MESSAGES, 'delete.unpublishOffer'));
    await dialog.getByTestId(LIST_TEST_IDS.deleteUnpublishInstead).click();
    await expect(dialog).toHaveCount(0, { timeout: TIMEOUTS.page });
    await expect(list.banner()).toContainText(
      fillMessage(messageOf(MESSAGES, 'unpublish.questionDone'), { question: name })
    );
    await expect(await list.statusOf(list.rowsNamed(name))).toContainText(messageOf(MESSAGES, 'status.draft'));
    expect(await adminQuestions.storedDraft(id)).toBe(true);
    expect(await adminQuestions.questionExists(id)).toBe(true);
  });

  test('delete: a category that still holds questions cannot be deleted, and its menu says why', async ({
    page,
    adminQuestionsList: list
  }) => {
    await signInToAdminApp(page, persona);
    await list.goto();
    await list.expectLoaded();

    const item = await list.openItem(list.section(owned.categories['cat-a']), LIST_TEST_IDS.categoryDelete);
    await expect(item).toHaveAttribute('aria-disabled', 'true');
    await expect(item).toContainText(messageOf(MESSAGES, 'category.deleteAsk'));
    await expect(item).toContainText(messageOf(MESSAGES, 'category.notEmpty'));
  });

  test('delete: an empty owned category is deleted through its dialog', async ({
    page,
    adminQuestions,
    adminQuestionsList: list
  }) => {
    await signInToAdminApp(page, persona);
    await list.goto();
    await list.expectLoaded();

    const categoryId = owned.categories['cat-empty'];
    const category = ownedCategory('cat-empty');
    expect(category.questions).toHaveLength(0);
    const dialog = await list.openCategoryDelete(categoryId);
    await expect(dialog).toContainText(
      fillMessage(messageOf(MESSAGES, 'delete.categoryTitle'), { category: category.name.en })
    );
    await expect(dialog).toContainText(messageOf(MESSAGES, 'delete.categoryBody'));
    const confirm = dialog.getByTestId(LIST_TEST_IDS.deleteCategoryConfirm);
    await expect(confirm).toHaveAccessibleName(messageOf(MESSAGES, 'delete.categoryConfirm'));

    await confirm.click();
    await expect(dialog).toHaveCount(0, { timeout: TIMEOUTS.page });
    await expect(list.banner()).toContainText(
      fillMessage(messageOf(MESSAGES, 'delete.categoryDone'), { category: category.name.en })
    );
    await expect(list.section(categoryId)).toHaveCount(0);
    await list.expectFocused(page.getByRole('heading', { level: 1 }));
    expect(await adminQuestions.categoryExists(categoryId)).toBe(false);
  });

  declareLightAndDarkScans(
    {
      name: 'admin-questions-delete-question-dialog',
      routeId: 'AdminAppQuestions',
      contentTestId: LIST_TEST_IDS.deleteConfirm,
      open: (page) => signInToAdminApp(page, persona),
      reach: async (page) => {
        const list = createAdminQuestionsList(page);
        await list.goto();
        await list.expectLoaded();
        await list.openDelete(list.row(owned.questions['q-ready']));
      },
      proveReach: async (page) => {
        await expect(createAdminQuestionsList(page).dialog()).toContainText(
          fillMessage(messageOf(MESSAGES, 'delete.questionTitle'), { question: ownedQuestion('q-ready').name.en })
        );
      }
    },
    test
  );

  declareLightAndDarkScans(
    {
      name: 'admin-questions-delete-category-dialog',
      routeId: 'AdminAppQuestions',
      contentTestId: LIST_TEST_IDS.deleteCategoryConfirm,
      open: (page) => signInToAdminApp(page, persona),
      reach: async (page) => {
        const list = createAdminQuestionsList(page);
        await list.goto();
        await list.expectLoaded();
        await list.openCategoryDelete(owned.categories['cat-empty']);
      },
      proveReach: async (page) => {
        await expect(createAdminQuestionsList(page).dialog()).toContainText(
          fillMessage(messageOf(MESSAGES, 'delete.categoryTitle'), { category: ownedCategory('cat-empty').name.en })
        );
      }
    },
    test
  );

  test("category: Add category creates a draft category, last, with every locale's name, short name and description, and the list says so", async ({
    page,
    adminQuestions,
    adminQuestionsList: list,
    adminQuestionCategoryPage: form
  }) => {
    await signInToAdminApp(page, persona);
    await list.goto();
    await list.expectLoaded();

    const addCategory = list.addCategory();
    await expect(addCategory).toHaveAccessibleName(messageOf(MESSAGES, 'actions.addCategory'));
    await addCategory.click();
    await expect(page).toHaveURL((url) => url.pathname === form.newPath(), { timeout: TIMEOUTS.slowPage });
    await form.expectLoaded();
    await expect(form.title()).toHaveText(messageOf(MESSAGES, 'category.newTitle'));
    await expect(form.externalId()).toHaveCount(0);
    await form.showPart('scope');
    await expect(form.typeRadio('opinion')).toBeChecked();

    const name = `${UI_NAME_MARKER} New ${randomToken()}`;
    const names = textsFor((code) => (code === 'en' ? name : `${name} ${code}`));
    const shortNames = textsFor((code) => `Short ${code}`);
    const infos = textsFor((code) => `Description ${code}`);
    await form.fillLocalized('name', names);
    await form.fillLocalized('shortName', shortNames);
    await form.fillLocalized('info', infos);
    await form.chooseType('info');
    await form.save();

    await list.expectQuery({});
    await list.expectLoaded();
    await expect(list.banner()).toContainText(fillMessage(messageOf(MESSAGES, 'category.created'), { category: name }));
    await expect(page).toHaveURL((url) => !url.searchParams.has('created'), { timeout: TIMEOUTS.page });
    const id = await adminQuestions.categoryIdNamed(name);
    expect((await list.sectionIds()).at(-1)).toBe(id);
    await expect(list.heading(id)).toHaveText(name);
    await expect(list.section(id)).toContainText(messageOf(MESSAGES, 'categoryTypes.info'));
    await expect(list.section(id)).toContainText(messageOf(MESSAGES, 'status.draft'));

    const stored = await adminQuestions.categoryRow(id);
    expect(stored.draft).toBe(true);
    expect(stored.name).toEqual(names);
    expect(stored.short_name).toEqual(shortNames);
    expect(stored.info).toEqual(infos);
    expect(stored.category_type).toBe('info');
    expect(stored.external_id).toMatch(/^category-[0-9a-z]{10}$/);
    const others = [...(await adminQuestions.categorySortOrders())].filter(([other]) => other !== id);
    expect(others.length).toBeGreaterThan(0);
    for (const [, sortOrder] of others) expect(stored.sort_order).toBeGreaterThan(sortOrder);
  });

  test('category: editing a category keeps every locale it does not change and saves its type and scope', async ({
    page,
    adminQuestions,
    adminQuestionsList: list,
    adminQuestionCategoryPage: form
  }) => {
    await signInToAdminApp(page, persona);
    await list.goto();
    await list.expectLoaded();

    const id = owned.categories['cat-info'];
    const category = ownedCategory('cat-info');
    const before = await adminQuestions.categoryRow(id);
    expect(before.name).toEqual(category.name);
    const [firstElection] = await adminQuestions.electionNames();

    const edit = await list.openItem(list.section(id), LIST_TEST_IDS.categoryEdit);
    await expect(edit).toHaveText(messageOf(MESSAGES, 'category.edit'));
    await edit.click();
    await expect(page).toHaveURL((url) => url.pathname === form.editPath(id), { timeout: TIMEOUTS.slowPage });
    await form.expectLoaded();
    await expect(form.title()).toHaveText(
      fillMessage(messageOf(MESSAGES, 'category.editTitle'), { category: category.name.en })
    );
    await expect(form.externalId()).toHaveValue(ownedExternalId('cat-info'));
    await expect(form.externalId()).toHaveAttribute('readonly', '');
    await form.showPart('scope');
    await expect(form.typeRadio('info')).toBeChecked();

    const fiName = `Edited ${randomToken()}`;
    await form.fillLocalized('name', { fi: fiName });
    await form.checkScope('entityTypes', messageOf(MESSAGES, 'entityTypes.organization'));
    await form.checkScope('elections', firstElection.name);
    await form.save();

    await expect(form.banner()).toContainText(
      fillMessage(messageOf(MESSAGES, 'category.saved'), { category: category.name.en }),
      { timeout: TIMEOUTS.page }
    );
    const after = await adminQuestions.categoryRow(id);
    expect(after.name).toEqual({ ...category.name, fi: fiName });
    expect(after.entity_type).toEqual(['organization']);
    expect(after.election_ids).toEqual([firstElection.id]);
    expect(after.category_type).toBe('info');
    expect(after.draft).toBe(true);
    expect(after.external_id).toBe(ownedExternalId('cat-info'));
    expect(after.sort_order).toBe(before.sort_order);

    await form.back().click();
    await list.expectQuery({});
    await list.expectLoaded();
  });

  test('category: a save over a newer version is refused with Reload category and Save category again, and Save category again lands', async ({
    page,
    adminQuestions,
    adminQuestionCategoryPage: form
  }) => {
    await signInToAdminApp(page, persona);
    const id = owned.categories['cat-b'];
    await form.gotoEdit(id);
    await adminQuestions.bumpCategoryVersion(id);
    const bumped = await adminQuestions.categoryRow(id);
    const enName = `Owned cat-b ${randomToken()}`;
    await form.fillLocalized('name', { en: enName });
    await expect(form.saveButton()).toHaveAccessibleName(messageOf(MESSAGES, 'category.save'));
    await form.save();

    const conflict = form.conflictBanner();
    await expect(conflict).toContainText(messageOf('adminApp.components', 'editorForm.conflict'), {
      timeout: TIMEOUTS.page
    });
    await expect(conflict).toHaveAttribute('role', 'alert');
    await expect(form.reloadButton()).toHaveAccessibleName(messageOf('adminApp.components', 'editorForm.reload'));
    await expect(form.saveButton()).toHaveAccessibleName(messageOf(MESSAGES, 'category.saveAgain'));
    await expect(form.input('name', 'en')).toHaveValue(enName);
    expect((await adminQuestions.categoryRow(id)).updated_at).toBe(bumped.updated_at);

    await form.save();
    await expect(form.banner()).toContainText(
      fillMessage(messageOf(MESSAGES, 'category.saved'), { category: enName }),
      { timeout: TIMEOUTS.page }
    );
    await expect(form.conflictBanner()).toHaveCount(0);
    const stored = await adminQuestions.categoryRow(id);
    expect(stored.name?.en).toBe(enName);
    expect(stored.name?.da).toBe(bumped.name?.da);
    expect(stored.updated_at).not.toBe(bumped.updated_at);
  });

  test('category: changing the type of an answered category asks first, and Cancel keeps the stored type', async ({
    page,
    adminQuestions,
    adminQuestionCategoryPage: form
  }) => {
    await signInToAdminApp(page, persona);
    const answered = await adminQuestions.baseAnsweredQuestion();
    const before = await adminQuestions.categoryRow(answered.categoryId);
    const total = await adminQuestions.categoryAnswerTotal(answered.categoryId);
    expect(total).toBeGreaterThan(0);
    const name = before.name?.en;
    expect(name).toBeTruthy();

    await form.gotoEdit(answered.categoryId);
    await form.chooseType(before.category_type === 'opinion' ? 'info' : 'opinion');
    await form.save();

    const dialog = form.dialog();
    await expect(dialog).toBeVisible({ timeout: TIMEOUTS.page });
    await expect(dialog).toContainText(
      fillMessage(messageOf(MESSAGES, 'category.typeChangeTitle'), { category: name! })
    );
    await expect(dialog).toContainText(selectedMessageOf(MESSAGES, 'category.typeChangeBody', { total }));
    await expect(dialog.getByTestId(CATEGORY_PAGE_TEST_IDS.typeChangeConfirm)).toHaveAccessibleName(
      messageOf(MESSAGES, 'category.typeChangeConfirm')
    );

    await dialog.getByRole('button', { name: messageOf('common', 'cancel'), exact: true }).click();
    await expect(dialog).toHaveCount(0);
    await expect(form.saveButton()).toBeFocused();
    await expect(form.banner()).toHaveText(UNSAVED);
    const after = await adminQuestions.categoryRow(answered.categoryId);
    expect(after.category_type).toBe(before.category_type);
    expect(after.updated_at).toBe(before.updated_at);
  });

  test('category: a save without a name shows the error summary and saves nothing', async ({
    page,
    adminQuestions,
    adminQuestionCategoryPage: form
  }) => {
    await signInToAdminApp(page, persona);
    const before = await adminQuestions.projectCounts();
    await form.gotoNew();

    await form.fillLocalized('name', { en: '', fi: `${UI_NAME_MARKER} Nameless ${randomToken()}` });
    await form.save();

    const summary = form.errorSummary();
    await expect(summary).toBeVisible({ timeout: TIMEOUTS.page });
    await expect(summary).toBeFocused();
    const nameError = fillMessage(messageOf(MESSAGES, 'category.errors.nameMissing'), {
      language: defaultLocaleName()
    });
    await expect(summary.getByRole('link', { name: nameError, exact: true })).toHaveCount(1);
    await expect(page).toHaveURL((url) => url.pathname === form.newPath());
    expect((await adminQuestions.projectCounts()).categories).toBe(before.categories);
  });

  test('category: Save category appears with the first change, and Cancel returns to the list without saving', async ({
    page,
    adminQuestions,
    adminQuestionCategoryPage: form
  }) => {
    await signInToAdminApp(page, persona);
    const id = owned.categories['cat-b'];
    const before = await adminQuestions.categoryRow(id);
    const posts: Array<string> = [];
    page.on('request', (request) => {
      if (isCommandPost(page, request)) posts.push(request.url());
    });

    await form.gotoEdit(id);
    const save = form.saveButton();
    await expect(save).toBeHidden();
    const stored = await form.input('name', 'en').inputValue();
    await form.fillLocalized('name', { en: `${stored} ${randomToken()}` });
    await expect(save).toBeVisible();

    const cancel = form.cancelButton();
    await expect(cancel).toHaveAccessibleName(messageOf('common', 'cancel'));
    await expect(form.saveRow().getByTestId(CATEGORY_PAGE_TEST_IDS.cancel)).toHaveCount(1);
    const cancelBox = await cancel.boundingBox();
    const saveBox = await save.boundingBox();
    expect(cancelBox && saveBox && cancelBox.x + cancelBox.width <= saveBox.x).toBe(true);
    await cancel.click();
    await expect(page).toHaveURL((url) => url.pathname === LIST_PATH, { timeout: TIMEOUTS.slowPage });
    expect(posts).toEqual([]);
    expect(await adminQuestions.categoryRow(id)).toEqual(before);

    await form.gotoNew();
    await expect(save).toBeVisible();
    await expect(save).toHaveAccessibleName(messageOf(MESSAGES, 'category.save'));
  });

  declareLightAndDarkScans(
    {
      name: 'admin-question-category-page-errors',
      routeId: 'AdminAppQuestionCategoryNew',
      contentTestId: CATEGORY_PAGE_TEST_IDS.errors,
      open: (page) => signInToAdminApp(page, persona),
      reach: async (page) => {
        const form = createAdminQuestionCategoryPage(page);
        await form.gotoNew();
        await form.fillLocalized('name', { fi: `${UI_NAME_MARKER} Nameless ${randomToken()}` });
        await form.save();
      },
      proveReach: async (page) => {
        await expect(createAdminQuestionCategoryPage(page).errorSummary()).toContainText(
          fillMessage(messageOf(MESSAGES, 'category.errors.nameMissing'), { language: defaultLocaleName() }),
          { timeout: TIMEOUTS.page }
        );
      }
    },
    test
  );

  declareLightAndDarkScans(
    {
      name: 'admin-questions-list-states',
      routeId: 'AdminAppQuestions',
      contentTestId: LIST_TEST_IDS.total,
      open: (page) => signInToAdminApp(page, persona),
      reach: (page) => createAdminQuestionsList(page).goto(),
      proveReach: async (page) => {
        const list = createAdminQuestionsList(page);
        const unready = list.row(owned.questions['q-unready']);
        await expect(unready).toBeVisible({ timeout: TIMEOUTS.slowPage });
        await expect(list.lackOf(unready)).toBeVisible();
      }
    },
    test
  );

  /** The owned categories' ids in seeded order. */
  function ownedCategoryIds(): Array<string> {
    return OWNED.map((category) => owned.categories[category.key]);
  }

  /** The ids of the owned categories of keys, in that order, followed by every other owned category in seeded order. */
  function ownedIdsInOrder(keys: ReadonlyArray<string>): Array<string> {
    const rest = OWNED.map((category) => category.key).filter((key) => !keys.includes(key));
    return [...keys, ...rest].map((key) => owned.categories[key]);
  }

  /** The ids of the owned questions of keys, in that order. */
  function questionIds(keys: ReadonlyArray<string>): Array<string> {
    return keys.map((key) => owned.questions[key]);
  }

  /** What the list announces once a question has a new place. */
  function movedQuestion(key: string, categoryKey: string, position: number, count: number): string {
    return fillMessage(messageOf(MESSAGES, 'reorder.movedQuestion'), {
      question: ownedQuestion(key).name.en,
      position,
      count,
      category: ownedCategory(categoryKey).name.en
    });
  }

  test('reorder: Move up and Move down, chosen from the keyboard, are saved at once and announced, and the order stands after a reload', async ({
    page,
    adminQuestions,
    adminQuestionsList: list
  }) => {
    await signInToAdminApp(page, persona);
    const ownedIds = ownedCategoryIds();
    const before = await adminQuestions.categoryOrder();
    const baseIds = before.filter((id) => !ownedIds.includes(id));
    const catA = owned.categories['cat-a'];
    const catB = list.section(owned.categories['cat-b']);
    const ready = list.row(owned.questions['q-ready']);
    await list.goto();
    await list.expectLoaded();

    const firstUp = await list.openItem(list.section(before[0]), LIST_TEST_IDS.categoryUp);
    await expect(firstUp).toHaveAttribute('aria-disabled', 'true');
    await list.closeMenu();

    await (await list.openItem(catB, LIST_TEST_IDS.categoryUp)).press('Enter');
    await expect(list.announcer()).toHaveText(
      fillMessage(messageOf(MESSAGES, 'reorder.movedCategory'), {
        category: ownedCategory('cat-b').name.en,
        position: before.indexOf(owned.categories['cat-b']),
        count: before.length
      }),
      { timeout: TIMEOUTS.page }
    );
    await list.expectFocused(list.menuOf(catB));

    await (await list.openItem(ready, LIST_TEST_IDS.rowDown)).press('Enter');
    await expect(list.announcer()).toHaveText(movedQuestion('q-ready', 'cat-a', 3, 4), { timeout: TIMEOUTS.page });
    await list.expectFocused(list.menuOf(ready));

    const expectedCategories = ownedIdsInOrder(['cat-b', 'cat-a', 'cat-empty', 'cat-info', 'cat-scope']);
    const expectedCatA = questionIds(['q-unready', 'q-published-1', 'q-ready', 'q-published-2']);
    const stored = await adminQuestions.storedOrder(ownedIds);
    expect(stored.map(({ id }) => id)).toEqual(expectedCategories);
    expect(stored.find(({ id }) => id === catA)?.questionIds).toEqual(expectedCatA);
    expect((await adminQuestions.categoryOrder()).filter((id) => !ownedIds.includes(id))).toEqual(baseIds);

    await page.reload({ waitUntil: 'domcontentloaded' });
    await list.expectLoaded();
    expect((await list.sectionIds()).slice(-ownedIds.length)).toEqual(expectedCategories);
    expect(await list.rowQuestionIds(catA)).toEqual(expectedCatA);
  });

  test('reorder: a question is dragged by its handle within its category and into another, and each drop is saved', async ({
    page,
    adminQuestions,
    adminQuestionsList: list
  }) => {
    await signInToAdminApp(page, persona);
    await list.goto();
    await list.expectLoaded();
    const catA = owned.categories['cat-a'];
    const catB = owned.categories['cat-b'];
    const row = (key: string) => list.row(owned.questions[key]);

    await list.dragBefore(row('q-b2'), row('q-b1'));
    await expect(list.announcer()).toHaveText(movedQuestion('q-b2', 'cat-b', 1, 2), { timeout: TIMEOUTS.page });
    expect(await list.rowQuestionIds(catB)).toEqual(questionIds(['q-b2', 'q-b1']));

    await list.dragBefore(row('q-b2'), row('q-ready'));
    await expect(list.announcer()).toHaveText(movedQuestion('q-b2', 'cat-a', 2, 5), { timeout: TIMEOUTS.page });
    const expectedCatA = questionIds(['q-unready', 'q-b2', 'q-ready', 'q-published-1', 'q-published-2']);
    expect(await list.rowQuestionIds(catA)).toEqual(expectedCatA);
    expect((await adminQuestions.storedOrder([catA, catB])).map(({ questionIds: ids }) => ids)).toEqual([
      expectedCatA,
      questionIds(['q-b1'])
    ]);
  });

  test('reorder: a category is dragged by its handle with its questions, and the order stands after a reload', async ({
    page,
    adminQuestions,
    adminQuestionsList: list
  }) => {
    await signInToAdminApp(page, persona);
    const ownedIds = ownedCategoryIds();
    const before = await adminQuestions.categoryOrder();
    const baseIds = before.filter((id) => !ownedIds.includes(id));
    await list.goto();
    await list.expectLoaded();

    await list.dragBefore(list.section(owned.categories['cat-info']), list.section(owned.categories['cat-b']));
    const expectedCategories = ownedIdsInOrder(['cat-a', 'cat-info', 'cat-b', 'cat-empty', 'cat-scope']);
    await expect(list.announcer()).toHaveText(
      fillMessage(messageOf(MESSAGES, 'reorder.movedCategory'), {
        category: ownedCategory('cat-info').name.en,
        position: before.indexOf(owned.categories['cat-b']) + 1,
        count: before.length
      }),
      { timeout: TIMEOUTS.page }
    );
    expect((await adminQuestions.storedOrder(ownedIds)).map(({ id }) => id)).toEqual(expectedCategories);
    expect((await adminQuestions.categoryOrder()).filter((id) => !ownedIds.includes(id))).toEqual(baseIds);

    await page.reload({ waitUntil: 'domcontentloaded' });
    await list.expectLoaded();
    expect((await list.sectionIds()).slice(-ownedIds.length)).toEqual(expectedCategories);
    expect(await list.rowQuestionIds(owned.categories['cat-info'])).toEqual(questionIds(['q-info']));
  });

  test('reorder: a move that cannot be saved is said in an alert, and the list and the stored order stay as they were', async ({
    page,
    adminQuestions,
    adminQuestionsList: list
  }) => {
    await signInToAdminApp(page, persona);
    const ownedIds = ownedCategoryIds();
    const catB = list.section(owned.categories['cat-b']);
    const storedBefore = await adminQuestions.storedOrder(ownedIds);
    const endFailure = await routeUntilEnded(page, isReorderCommand, (route) =>
      route.fulfill({ status: 500, body: '' })
    );
    await list.goto();
    await list.expectLoaded();

    await list.choose(catB, LIST_TEST_IDS.categoryUp);
    await expect(list.refused()).toContainText(messageOf(MESSAGES, 'reorder.failed'), { timeout: TIMEOUTS.page });
    await expect(list.refused()).toHaveAttribute('role', 'alert');
    expect((await list.sectionIds()).slice(-ownedIds.length)).toEqual(ownedIds);
    expect(await adminQuestions.storedOrder(ownedIds)).toEqual(storedBefore);

    endFailure();
    await list.choose(catB, LIST_TEST_IDS.categoryUp);
    const moved = ownedIdsInOrder(['cat-b', 'cat-a', 'cat-empty', 'cat-info', 'cat-scope']);
    await expect.poll(async () => (await adminQuestions.storedOrder(ownedIds)).map(({ id }) => id)).toEqual(moved);
    await expect(list.refused()).toHaveCount(0);
  });

  test('reorder: a move after a question was added is refused as stale, and Reload questions shows the current list', async ({
    page,
    adminQuestions,
    adminQuestionsList: list
  }) => {
    await signInToAdminApp(page, persona);
    const ownedIds = ownedCategoryIds();
    await list.goto();
    await list.expectLoaded();
    const late = await adminQuestions.insertDraftQuestionAfterLoad('cat-b');
    const storedBefore = await adminQuestions.storedOrder(ownedIds);
    expect(storedBefore.find(({ id }) => id === owned.categories['cat-b'])?.questionIds).toContain(late.id);

    await list.choose(list.section(owned.categories['cat-b']), LIST_TEST_IDS.categoryUp);
    await expect(list.refused()).toContainText(messageOf(MESSAGES, 'reorder.stale'), { timeout: TIMEOUTS.page });
    await expect(list.reloadQuestionsButton()).toHaveAccessibleName(messageOf(MESSAGES, 'reorder.reload'));
    expect(await adminQuestions.storedOrder(ownedIds)).toEqual(storedBefore);

    await list.reloadQuestionsButton().click();
    await expect(list.refused()).toHaveCount(0, { timeout: TIMEOUTS.page });
    await expect(list.rowsNamed(late.name)).toHaveCount(1);
    await list.expectFocused(page.getByRole('heading', { level: 1 }));
    expect(await adminQuestions.storedOrder(ownedIds)).toEqual(storedBefore);
  });

  test('reorder: the order cannot be changed while the list is filtered, and the menu says why', async ({
    page,
    adminQuestionsList: list
  }) => {
    await signInToAdminApp(page, persona);
    await list.goto('?status=draft');
    await list.expectLoaded();
    const down = await list.openItem(list.row(owned.questions['q-b1']), LIST_TEST_IDS.rowDown);
    await expect(down).toHaveAttribute('aria-disabled', 'true');
    await expect(down).toContainText(messageOf(MESSAGES, 'reorder.off'));
  });

  test('move: a question is moved to another category from its menu, and to a new category named in the dialog', async ({
    page,
    adminQuestions,
    adminQuestionsList: list
  }) => {
    await signInToAdminApp(page, persona);
    await list.goto();
    await list.expectLoaded();
    const id = owned.questions['q-b1'];
    const row = list.row(id);
    const done = (category: string) => selectedMessageOf(MESSAGES, 'move.done', { count: 1, category });

    let dialog = await list.openMove(row);
    const catEmpty = ownedCategory('cat-empty').name.en;
    await dialog.getByTestId(LIST_TEST_IDS.moveCategory).filter({ hasText: catEmpty }).click();
    await expect(list.banner()).toContainText(done(catEmpty), { timeout: TIMEOUTS.page });
    await expect(dialog).toHaveCount(0);
    await list.expectFocused(list.menuOf(row));
    expect(await list.rowQuestionIds(owned.categories['cat-empty'])).toEqual([id]);
    expect((await adminQuestions.readQuestion(id)).category_id).toBe(owned.categories['cat-empty']);

    const name = `${UI_NAME_MARKER} Moved ${randomToken()}`;
    dialog = await list.openMove(row);
    await dialog.getByTestId(LIST_TEST_IDS.moveNew).click();
    const nameInput = dialog.getByTestId(LIST_TEST_IDS.moveNewName);
    await expect(nameInput).toBeFocused();
    await nameInput.fill(name);
    await dialog.getByTestId(LIST_TEST_IDS.moveCreate).click();
    await expect(list.banner()).toContainText(done(name), { timeout: TIMEOUTS.page });
    const created = await adminQuestions.categoryIdNamed(name);
    expect(await list.rowQuestionIds(created)).toEqual([id]);
    const stored = await adminQuestions.categoryRow(created);
    expect(stored.draft).toBe(true);
    expect(stored.category_type).toBe('opinion');
  });

  test('move: moving an answered question between opinion and information categories asks first, and Cancel moves nothing', async ({
    page,
    adminQuestions,
    adminQuestionsList: list
  }) => {
    await signInToAdminApp(page, persona);
    const answered = await adminQuestions.baseAnsweredQuestion('singleChoiceOrdinal');
    expect((await adminQuestions.categoryRow(answered.categoryId)).category_type).toBe('opinion');
    const before = await adminQuestions.recordQuestion(answered.id);
    await list.goto();
    await list.expectLoaded();
    const idsBefore = await list.rowQuestionIds(answered.categoryId);

    const target = ownedCategory('cat-info').name.en;
    const choice = await list.openMove(list.row(answered.id));
    await choice.getByTestId(LIST_TEST_IDS.moveCategory).filter({ hasText: target }).click();
    const confirm = page.getByTestId(LIST_TEST_IDS.moveConfirm);
    await expect(confirm).toBeVisible({ timeout: TIMEOUTS.page });
    const dialog = list.dialog();
    await expect(dialog).toContainText(fillMessage(messageOf(MESSAGES, 'move.confirmTitle'), { category: target }));
    await expect(dialog).toContainText(
      selectedMessageOf(MESSAGES, 'move.confirmBody', { total: answered.candidates + answered.organizations })
    );
    await dialog.getByRole('button', { name: messageOf('common', 'cancel'), exact: true }).click();
    await expect(dialog).toHaveCount(0);
    expect(await list.rowQuestionIds(answered.categoryId)).toEqual(idsBefore);
    expect(await adminQuestions.readQuestion(answered.id)).toEqual(before);
  });

  test('duplicate: a question is copied as a draft below the original', async ({
    page,
    adminQuestions,
    adminQuestionsList: list
  }) => {
    await signInToAdminApp(page, persona);
    await list.goto();
    await list.expectLoaded();
    const id = owned.questions['q-published-1'];
    const name = ownedQuestion('q-published-1').name;
    await list.choose(list.row(id), LIST_TEST_IDS.rowDuplicate);
    await expect(list.banner()).toContainText(
      fillMessage(messageOf(MESSAGES, 'duplicate.done'), { question: name.en }),
      { timeout: TIMEOUTS.page }
    );
    const ids = await list.rowQuestionIds(owned.categories['cat-a']);
    expect(ids).toHaveLength(ownedCategory('cat-a').questions.length + 1);
    const copy = await adminQuestions.readQuestion(ids[ids.indexOf(id) + 1]);
    expect(copy.name?.en).toBe(fillMessage(messageOf(MESSAGES, 'duplicate.name'), { name: name.en }));
    expect(copy.draft).toBe(true);
    expect(copy.type).toBe('boolean');
  });

  test('selection: the selected questions are published, unpublished, moved and deleted together, and what could not be done is said', async ({
    page,
    adminQuestions,
    adminQuestionsList: list
  }) => {
    await signInToAdminApp(page, persona);
    await list.goto();
    await list.expectLoaded();
    const nameOf = (key: string) => ownedQuestion(key).name.en;
    const bulk = page.getByTestId(LIST_TEST_IDS.bulk);
    const selected = (count: number) => selectedMessageOf(MESSAGES, 'bulk.selected', { count });
    await expect(bulk).toHaveCount(0);

    await list.select(nameOf('q-unready'), nameOf('q-ready'), nameOf('q-b1'));
    await expect(page.getByTestId(LIST_TEST_IDS.bulkCount)).toHaveText(selected(3));
    await expect(page.getByTestId(LIST_TEST_IDS.bulkUnpublish)).toBeDisabled();
    await page.getByTestId(LIST_TEST_IDS.bulkPublish).click();
    await expect(list.banner()).toContainText(
      `${selectedMessageOf(MESSAGES, 'bulk.published', { count: 2 })} ${selectedMessageOf(MESSAGES, 'bulk.notReady', { count: 1 })}`,
      { timeout: TIMEOUTS.page }
    );
    await expect(bulk).toHaveCount(0);
    for (const [key, draft] of [
      ['q-unready', true],
      ['q-ready', false],
      ['q-b1', false]
    ] as const)
      expect(await adminQuestions.storedDraft(owned.questions[key])).toBe(draft);

    await list.select(nameOf('q-ready'), nameOf('q-b1'));
    await page.getByTestId(LIST_TEST_IDS.bulkUnpublish).click();
    await expect(list.banner()).toContainText(selectedMessageOf(MESSAGES, 'bulk.unpublished', { count: 2 }), {
      timeout: TIMEOUTS.page
    });
    expect(await adminQuestions.storedDraft(owned.questions['q-ready'])).toBe(true);

    await list.select(nameOf('q-ready'), nameOf('q-b1'));
    await page.getByTestId(LIST_TEST_IDS.bulkMove).click();
    const target = ownedCategory('cat-empty').name.en;
    await list.dialog().getByTestId(LIST_TEST_IDS.moveCategory).filter({ hasText: target }).click();
    await expect(list.banner()).toContainText(
      selectedMessageOf(MESSAGES, 'move.done', { count: 2, category: target }),
      { timeout: TIMEOUTS.page }
    );
    const moved = questionIds(['q-ready', 'q-b1']);
    expect(await list.rowQuestionIds(owned.categories['cat-empty'])).toEqual(moved);

    await list.select(nameOf('q-ready'), nameOf('q-b1'));
    await page.getByTestId(LIST_TEST_IDS.bulkDelete).click();
    const dialog = list.dialog();
    await expect(dialog).toContainText(selectedMessageOf(MESSAGES, 'bulk.deleteTitle', { count: 2 }));
    const confirm = dialog.getByTestId(LIST_TEST_IDS.deleteConfirm);
    await expect(confirm).toHaveAttribute('aria-disabled', 'true');
    await dialog.getByRole('textbox').fill('2');
    await confirm.click();
    await expect(list.banner()).toContainText(selectedMessageOf(MESSAGES, 'bulk.deleted', { count: 2 }), {
      timeout: TIMEOUTS.page
    });
    for (const id of moved) expect(await adminQuestions.questionExists(id)).toBe(false);
  });

  test("menu: the Admin menu leads to the questions list, named in the admin's locale", async ({
    page,
    adminQuestionsList: list
  }) => {
    // The base locale is served without a prefix; every other locale carries its code as the first path segment.
    const locales = [
      { locale: 'en', home: buildRoute({ route: 'AdminAppHome', locale: 'en' }), prefix: '(?:/en)?' },
      { locale: 'fi', home: `/fi${buildRoute({ route: 'AdminAppHome', locale: 'fi' })}`, prefix: '/fi' }
    ];
    await signInToAdminApp(page, persona);

    for (const { locale, home, prefix } of locales) {
      await page.goto(home, { waitUntil: 'domcontentloaded' });
      const menu = createNavMenu(page);
      await menu.openMobileNav();
      const item = menu
        .items()
        .and(menu.menu.getByRole('link', { name: messageOf(MESSAGES, 'title', locale), exact: true }));
      await expect(item, `the ${locale} menu's questions item`).toHaveCount(1);
      await expect(item).toHaveAttribute('href', new RegExp(`^${prefix}${LIST_PATH}$`));
      await item.click();
      await expect(page).toHaveURL(new RegExp(`${prefix}${LIST_PATH}$`));
      await list.expectLoaded();
    }
  });

  test('home: the Admin front page leads to the questions list', async ({ page, adminQuestionsList: list }) => {
    await signInToAdminApp(page, persona);
    await page.goto(buildRoute({ route: 'AdminAppHome', locale: 'en' }), { waitUntil: 'domcontentloaded' });

    const entry = page.getByRole('main').getByRole('link', { name: messageOf(MESSAGES, 'title'), exact: true });
    await expect(entry).toHaveCount(1, { timeout: TIMEOUTS.page });
    await expect(entry).toHaveAttribute('href', new RegExp(`^(?:/en)?${LIST_PATH}$`));
    await entry.click();
    await expect(page).toHaveURL(new RegExp(`${LIST_PATH}$`));
    await list.expectLoaded();
  });

  test("locale: in Finnish the question and category pages, the import preview, the export dialog and an unknown question's page show no English catalogue string", async ({
    page
  }) => {
    const locale = 'fi';
    // Question and category names, choice labels and the file's rows are data, not UI text.
    const dataRegionTestIds = [LIST_TEST_IDS.table, IMPORT_TEST_IDS.row, IMPORT_TEST_IDS.fileLine];
    await signInToAdminApp(page, persona);

    const editor = createAdminQuestionEditorPage(page, locale);
    await editor.goto(owned.questions['q-ordinal']);
    await expectDocumentLocale(page, locale);
    await expectNoEnglishLeak(page, locale, 'question editor', { dataRegionTestIds });
    await editor.gotoNew(owned.categories['cat-editor']);
    await expectNoEnglishLeak(page, locale, 'new-question page', { dataRegionTestIds });

    const categoryPage = createAdminQuestionCategoryPage(page, locale);
    await categoryPage.gotoEdit(owned.categories['cat-a']);
    await expectNoEnglishLeak(page, locale, 'category page', { dataRegionTestIds });
    await categoryPage.gotoNew();
    await expectNoEnglishLeak(page, locale, 'new-category page', { dataRegionTestIds });

    const list = createAdminQuestionsList(page, locale);
    await list.goto();
    await list.expectLoaded();
    const exportDialog = createAdminExportDialog(page);
    await exportDialog.open();
    await expectNoEnglishLeak(page, locale, 'export dialog', { dataRegionTestIds });
    const file = await exportDialog.download();
    const importDialog = createAdminImportDialog(page);
    await importDialog.open();
    await importDialog.choose({ name: file.fileName, mimeType: XLSX_MIME_TYPE, buffer: file.bytes });
    await importDialog.check();
    await expect(importDialog.preview()).toBeVisible();
    await expectNoEnglishLeak(page, locale, 'import preview', { dataRegionTestIds });
    await importDialog.cancel();

    await page.goto(editor.path(randomUUID()), { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(messageOf('error', '404', locale), {
      timeout: TIMEOUTS.slowPage
    });
    await expectNoEnglishLeak(page, locale, 'unknown question', { dataRegionTestIds });
  });

  declareLightAndDarkScans(
    {
      name: 'admin-questions-selection-and-row-menu',
      routeId: 'AdminAppQuestions',
      contentTestId: LIST_TEST_IDS.rowMove,
      open: (page) => signInToAdminApp(page, persona),
      reach: async (page) => {
        const list = createAdminQuestionsList(page);
        // Room for the menu below its row, so that it covers no header, whose contrast could then not be judged.
        await page.setViewportSize({ width: 1280, height: 2400 });
        await list.goto();
        await list.expectLoaded();
        await list.select(ownedQuestion('q-unready').name.en, ownedQuestion('q-ready').name.en);
        await list.openItem(list.row(owned.questions['q-unready']), LIST_TEST_IDS.rowMove);
      },
      proveReach: async (page) => {
        await expect(page.getByTestId(LIST_TEST_IDS.bulk)).toBeVisible();
      }
    },
    test
  );

  declareLightAndDarkScans(
    {
      name: 'admin-questions-column-menu',
      routeId: 'AdminAppQuestions',
      contentTestId: LIST_TEST_IDS.statusMenu,
      open: (page) => signInToAdminApp(page, persona),
      reach: async (page) => {
        const list = createAdminQuestionsList(page);
        // Room for the menu below its header, so that it covers no other button, whose contrast could then not be judged.
        await page.setViewportSize({ width: 1280, height: 2400 });
        await list.goto();
        await list.expectLoaded();
        await list.openColumn(messageOf(MESSAGES, 'columns.status'));
      },
      proveReach: async (page) => {
        await expect(
          page
            .getByTestId(LIST_TEST_IDS.statusMenu)
            .getByRole('link', { name: messageOf(MESSAGES, 'status.draft'), exact: true })
        ).toBeVisible();
      }
    },
    test
  );

  declareLightAndDarkScans(
    {
      name: 'admin-questions-filters-open',
      routeId: 'AdminAppQuestions',
      contentTestId: LIST_TEST_IDS.filters,
      open: (page) => signInToAdminApp(page, persona),
      reach: async (page) => {
        const list = createAdminQuestionsList(page);
        await page.setViewportSize({ width: 1280, height: 2400 });
        await list.goto();
        await list.expectLoaded();
        // Without these columns the popover covers no header's button, whose contrast could then not be judged.
        await list.openColumnPicker();
        for (const id of ['type', 'candidates', 'organizations', 'status']) await list.columnChoice(id).uncheck();
        await page.keyboard.press('Escape');
        await expect(list.columnChoice('status')).toBeHidden();
        await openFilters(page, 'admin-questions');
      },
      proveReach: async (page) => {
        await expect(page.getByTestId(LIST_TEST_IDS.filter.status)).toBeVisible();
      }
    },
    test
  );

  declareLightAndDarkScans(
    {
      name: 'admin-questions-column-picker',
      routeId: 'AdminAppQuestions',
      contentTestId: `${LIST_TEST_IDS.columns}-type`,
      open: (page) => signInToAdminApp(page, persona),
      reach: async (page) => {
        const list = createAdminQuestionsList(page);
        await page.setViewportSize({ width: 1280, height: 2400 });
        await list.goto();
        await list.expectLoaded();
        await list.openColumnPicker();
      },
      proveReach: async (page) => {
        await expect(createAdminQuestionsList(page).columnChoice('type')).toBeChecked();
      }
    },
    test
  );

  declareLightAndDarkScans(
    {
      name: 'admin-questions-move-dialog',
      routeId: 'AdminAppQuestions',
      contentTestId: LIST_TEST_IDS.moveNewName,
      open: (page) => signInToAdminApp(page, persona),
      reach: async (page) => {
        const list = createAdminQuestionsList(page);
        await list.goto();
        await list.expectLoaded();
        const dialog = await list.openMove(list.row(owned.questions['q-ready']));
        await dialog.getByTestId(LIST_TEST_IDS.moveNew).click();
      },
      proveReach: async (page) => {
        await expect(createAdminQuestionsList(page).dialog()).toContainText(
          selectedMessageOf(MESSAGES, 'move.title', { count: 1 })
        );
      }
    },
    test
  );

  test('editor: a missing translation is listed until every locale is filled, and the questions list agrees', async ({
    page,
    adminQuestions,
    adminQuestionsList: list,
    adminQuestionEditor: editor
  }) => {
    await signInToAdminApp(page, persona);
    const id = owned.questions['q-unready'];
    const question = ownedQuestion('q-unready');
    const missing = staticSettings.supportedLocales.filter(({ code }) => !question.name[code]);
    expect(missing.length).toBeGreaterThan(1);
    const [first, ...rest] = missing;

    await editor.goto(id);
    await expect(editor.title()).toHaveText(
      fillMessage(messageOf(MESSAGES, 'editor.editTitle'), { question: question.name.en })
    );
    await expect(await editor.missingLine('name')).toHaveText(missingIn(missing));
    await expect(editor.readinessLine()).toHaveText(nameNotReady(missing));

    const firstName = `Filled ${first.code} ${randomToken()}`;
    await editor.fill('name', { [first.code]: firstName });
    await expect(await editor.missingLine('name')).toHaveText(missingIn(rest));
    await expect(editor.readinessLine()).toHaveText(nameNotReady(rest));
    await editor.save();
    await expect(editor.banner()).toContainText(
      fillMessage(messageOf(MESSAGES, 'editor.saved'), { question: question.name.en }),
      { timeout: TIMEOUTS.page }
    );
    expect((await adminQuestions.readQuestion(id)).name).toEqual({ ...question.name, [first.code]: firstName });

    await list.goto();
    await list.expectLoaded();
    await expect(list.lackOf(list.row(id))).toHaveText(
      fillMessage(messageOf(MESSAGES, 'readiness.nameMissing'), { languages: languageList(rest) })
    );

    await editor.goto(id);
    await expect(await editor.missingLine('name')).toHaveText(missingIn(rest));
    const restNames = Object.fromEntries(rest.map(({ code }) => [code, `Filled ${code} ${randomToken()}`]));
    await editor.fill('name', restNames);
    await expect(page.getByTestId(EDITOR_TEST_IDS.missing)).toHaveCount(0);
    await expect(editor.readinessLine()).toHaveCount(0);
    await editor.save();
    await expect(editor.banner()).toContainText(
      fillMessage(messageOf(MESSAGES, 'editor.saved'), { question: question.name.en }),
      { timeout: TIMEOUTS.page }
    );
    expect((await adminQuestions.readQuestion(id)).name).toEqual({
      ...question.name,
      [first.code]: firstName,
      ...restNames
    });

    await list.goto();
    await list.expectLoaded();
    await expect(list.row(id)).toHaveCount(1);
    await expect(list.lackOf(list.row(id))).toHaveCount(0);
  });

  test("editor: language names are in the interface's language: Finnish and Swedish in English, suomi and ruotsi in Finnish", async ({
    page
  }) => {
    const codes = staticSettings.supportedLocales
      .map(({ code }) => code)
      .filter((code) => code === 'fi' || code === 'sv');
    expect(codes).toEqual(['fi', 'sv']);
    await signInToAdminApp(page, persona);
    for (const uiLocale of ['en', 'fi']) {
      const editor = createAdminQuestionEditorPage(page, uiLocale);
      await editor.goto(owned.questions['q-ordinal']);
      await expectDocumentLocale(page, uiLocale);
      for (const code of codes) {
        const name = languageName(code, uiLocale);
        const endonym = staticSettings.supportedLocales.find((locale) => locale.code === code)?.name ?? code;
        expect(name).not.toBe(endonym);
        const label = fillMessage(messageOf('adminApp.components', 'localizedField.inputLabel', uiLocale), {
          field: messageOf(MESSAGES, 'editor.fields.name', uiLocale),
          language: name
        });
        await expect(editor.field('name', code)).toHaveAccessibleName(label);
        await expect(editor.field('name', code)).not.toHaveAccessibleName(new RegExp(`\\(${endonym}\\)`));
      }
    }
  });

  test('editor: moving choices keeps their ids and labels, and the values of the scale follow the new order', async ({
    page,
    adminQuestions,
    adminQuestionEditor: editor
  }) => {
    await signInToAdminApp(page, persona);
    const id = owned.questions['q-ordinal'];
    const question = ownedQuestion('q-ordinal');
    const before = await adminQuestions.readQuestion(id);
    expect(before.choices?.map((choice) => choice.id)).toEqual(question.choices?.map((choice) => choice.id));
    expect(before.choices?.map((choice) => choice.normalizableValue)).toEqual(
      question.choices?.map((choice) => choice.value)
    );

    await editor.goto(id);
    expect(await editor.choiceIds()).toEqual(question.choices?.map((choice) => choice.id));
    await editor.moveChoice(0, 'down');
    await editor.moveChoice(4, 'up');
    const order = ['choice-2', 'choice-1', 'choice-3', 'choice-5', 'choice-4'];
    expect(await editor.choiceIds()).toEqual(order);
    await editor.save();
    await expect(editor.banner()).toContainText(
      fillMessage(messageOf(MESSAGES, 'editor.saved'), { question: question.name.en }),
      { timeout: TIMEOUTS.page }
    );

    const after = await adminQuestions.readQuestion(id);
    const storedById = new Map((before.choices ?? []).map((choice) => [choice.id, choice]));
    expect(after.choices).toEqual(
      order.map((choiceId, index) => ({ ...storedById.get(choiceId), normalizableValue: index + 1 }))
    );
    expect(after.type).toBe(before.type);
    expect(after.updated_at).not.toBe(before.updated_at);

    await page.reload({ waitUntil: 'domcontentloaded' });
    await editor.expectLoaded();
    expect(await editor.choiceIds()).toEqual(order);
  });

  test('editor: a save over a newer version offers Reload question and Save question again, and Save again lands', async ({
    page,
    adminQuestions,
    adminQuestionEditor: editor
  }) => {
    await signInToAdminApp(page, persona);
    const id = owned.questions['q-edit'];
    await editor.goto(id);
    await adminQuestions.bumpQuestionVersion(id);
    const bumped = await adminQuestions.readQuestion(id);
    const enName = `Owned q-edit ${randomToken()}`;
    await editor.fill('name', { en: enName });
    await expect(editor.saveButton()).toHaveAccessibleName(messageOf(MESSAGES, 'editor.save'));
    await editor.save();

    const conflict = editor.conflictBanner();
    await expect(conflict).toContainText(messageOf('adminApp.components', 'editorForm.conflict'), {
      timeout: TIMEOUTS.page
    });
    await expect(conflict).toHaveAttribute('role', 'alert');
    await expect(editor.reloadButton()).toHaveAccessibleName(messageOf('adminApp.components', 'editorForm.reload'));
    await expect(editor.saveButton()).toHaveAccessibleName(messageOf(MESSAGES, 'editor.saveAgain'));
    await expect(editor.field('name', 'en')).toHaveValue(enName);
    expect((await adminQuestions.readQuestion(id)).updated_at).toBe(bumped.updated_at);

    await editor.saveAgain();
    await expect(editor.banner()).toContainText(
      fillMessage(messageOf(MESSAGES, 'editor.saved'), { question: enName }),
      { timeout: TIMEOUTS.page }
    );
    await expect(editor.conflictBanner()).toHaveCount(0);
    const stored = await adminQuestions.readQuestion(id);
    expect(stored.name?.en).toBe(enName);
    expect(stored.info?.da).toBe(bumped.info?.da);
    expect(stored.updated_at).not.toBe(bumped.updated_at);
  });

  test('editor: a key a background job wrote after the page loaded survives a save', async ({
    page,
    adminQuestions,
    adminQuestionEditor: editor
  }) => {
    await signInToAdminApp(page, persona);
    const id = owned.questions['q-edit'];
    await editor.goto(id);
    const loaded = await adminQuestions.readQuestion(id);
    expect(loaded.custom_data).toEqual(ownedQuestion('q-edit').settings);

    const jobValue = { written: randomToken() };
    await adminQuestions.writeJobKey(id, JOB_KEY, jobValue);
    expect((await adminQuestions.readQuestion(id)).updated_at).not.toBe(loaded.updated_at);
    const enName = `Owned q-edit ${randomToken()}`;
    await editor.fill('name', { en: enName });
    await editor.save();

    await expect(editor.conflictBanner()).toContainText(messageOf('adminApp.components', 'editorForm.conflict'), {
      timeout: TIMEOUTS.page
    });
    await editor.saveAgain();
    await expect(editor.banner()).toContainText(
      fillMessage(messageOf(MESSAGES, 'editor.saved'), { question: enName }),
      { timeout: TIMEOUTS.page }
    );
    const stored = await adminQuestions.readQuestion(id);
    expect(stored.name?.en).toBe(enName);
    expect(stored.custom_data).toEqual({ ...ownedQuestion('q-edit').settings, [JOB_KEY]: jobValue });
  });

  test('editor: a question moved to another category is placed last in it', async ({
    page,
    adminQuestions,
    adminQuestionsList: list,
    adminQuestionEditor: editor
  }) => {
    await signInToAdminApp(page, persona);
    const id = owned.questions['q-edit'];
    const target = owned.categories['cat-b'];
    const targetName = ownedCategory('cat-b').name.en;
    await editor.goto(id);
    await editor.selectCategory(target);
    await editor.save();

    await expect(editor.banner()).toContainText(
      fillMessage(messageOf(MESSAGES, 'editor.saved'), { question: ownedQuestion('q-edit').name.en }),
      { timeout: TIMEOUTS.page }
    );
    await expect(editor.banner()).toContainText(
      fillMessage(messageOf(MESSAGES, 'editor.movedCategory'), { category: targetName })
    );
    const stored = await adminQuestions.readQuestion(id);
    expect(stored.category_id).toBe(target);
    const others = (await adminQuestions.questionsIn(target)).filter((row) => row.id !== id);
    expect(others).toHaveLength(ownedCategory('cat-b').questions.length);
    for (const other of others) expect(stored.sort_order).toBeGreaterThan(other.sort_order);

    await list.goto();
    await list.expectLoaded();
    expect((await list.rowQuestionIds(target)).at(-1)).toBe(id);
  });

  test('editor: field errors are listed in the error summary, which takes focus, and keep what was typed', async ({
    page,
    adminQuestions,
    adminQuestionEditor: editor
  }) => {
    await signInToAdminApp(page, persona);
    const id = owned.questions['q-edit'];
    const before = await adminQuestions.readQuestion(id);
    await editor.goto(id);

    const fiName = `Typed ${randomToken()}`;
    await editor.fill('name', { en: '', fi: fiName });
    await editor.save();

    const summary = editor.errorSummary();
    await expect(summary).toBeVisible({ timeout: TIMEOUTS.page });
    await expect(summary).toBeFocused();
    const nameError = fillMessage(messageOf(MESSAGES, 'editor.errors.nameMissing'), {
      language: defaultLocaleName()
    });
    await expect(summary.getByRole('link', { name: nameError, exact: true })).toHaveCount(1);
    await expect(editor.field('name', 'en')).toHaveValue('');
    await expect(editor.field('name', 'fi')).toHaveValue(fiName);
    await expect(page).toHaveURL((url) => url.pathname === editor.path(id));
    expect((await adminQuestions.readQuestion(id)).updated_at).toBe(before.updated_at);
  });

  test('editor: changing a choice of an answered question asks first with its answer counts, and Cancel writes nothing', async ({
    page,
    adminQuestions,
    adminQuestionEditor: editor
  }) => {
    await signInToAdminApp(page, persona);
    const answered = await adminQuestions.baseAnsweredQuestion('singleChoiceOrdinal');
    expect(answered.candidates).toBeGreaterThan(0);
    const before = await adminQuestions.recordQuestion(answered.id);
    await editor.goto(answered.id);

    const label = `Relabelled ${randomToken()}`;
    await editor.unlockChoices('this');
    await editor.fillChoice(0, 'en', label);
    await editor.save();

    const dialog = editor.confirmDialog();
    await expect(dialog).toBeVisible({ timeout: TIMEOUTS.page });
    await expect(dialog).toContainText(
      selectedMessageOf(MESSAGES, 'editor.confirm.counts', {
        candidates: answered.candidates,
        parties: answered.organizations
      })
    );
    await expect(dialog.getByRole('listitem')).toHaveText([
      fillMessage(messageOf(MESSAGES, 'editor.changes.choiceLabel'), { position: 1, label })
    ]);
    await expect(dialog.getByTestId(EDITOR_TEST_IDS.confirm)).toHaveAccessibleName(
      messageOf(MESSAGES, 'editor.confirm.confirm')
    );

    await editor.cancelDialog(dialog);
    await expect(editor.saveButton()).toBeFocused();
    await expect(editor.choiceLabel(0, 'en')).toHaveValue(label);
    await expect(editor.banner()).toHaveText(UNSAVED);
    expect(await adminQuestions.readQuestion(answered.id)).toEqual(before);
  });

  test('editor: a confirmed change that would invalidate stored answers is refused with a banner that names no candidate', async ({
    page,
    adminQuestions,
    adminQuestionEditor: editor
  }) => {
    await signInToAdminApp(page, persona);
    const base = await adminQuestions.baseQuestionByExternalId(BASE_INFO_MULTIPLE_CHOICE);
    expect(base.row.custom_data?.minSelections).toBeUndefined();
    expect(base.row.custom_data?.maxSelections).toBeUndefined();
    expect(base.counts.candidates).toBeGreaterThan(0);
    const candidateNames = await adminQuestions.answeringCandidateNames(base.id);
    expect(candidateNames.length).toBeGreaterThan(0);
    const before = await adminQuestions.recordQuestion(base.id);
    expect(base.row.draft).toBe(false);
    await editor.goto(base.id);

    await fillMissingTranslations(editor, base.row);
    await editor.setSetting('maxSelections', 1);
    await editor.save();

    const dialog = editor.confirmDialog();
    await expect(dialog).toBeVisible({ timeout: TIMEOUTS.page });
    await expect(dialog).toContainText(
      selectedMessageOf(MESSAGES, 'editor.confirm.counts', {
        candidates: base.counts.candidates,
        parties: base.counts.organizations
      })
    );
    await dialog.getByTestId(EDITOR_TEST_IDS.confirm).click();
    await expect(dialog).toHaveCount(0);

    await expect(editor.refusedBanner()).toHaveText(messageOf(MESSAGES, 'editor.refused.answers'), {
      timeout: TIMEOUTS.page
    });
    const shown = await page.evaluate(() => document.body.innerText);
    expect(shown).not.toMatch(UUID_PATTERN);
    expect(candidateNames.filter((name) => shown.includes(name))).toEqual([]);
    await expect(editor.setting('maxSelections')).toHaveValue('1');
    expect(await adminQuestions.readQuestion(base.id)).toEqual(before);
  });

  test('editor: leaving with unsaved changes asks first, and Cancel keeps what was typed', async ({
    page,
    adminQuestions,
    adminQuestionEditor: editor
  }) => {
    await signInToAdminApp(page, persona);
    const id = owned.questions['q-edit'];
    const before = await adminQuestions.readQuestion(id);
    await editor.goto(id);

    const typed = `Typed ${randomToken()}`;
    await editor.fill('name', { en: typed });
    await editor.back().click();

    const dialog = editor.leaveDialog();
    await expect(dialog).toBeVisible({ timeout: TIMEOUTS.page });
    await expect(dialog).toContainText(messageOf('adminApp.components', 'editorForm.leave.body'));
    const leave = dialog.getByTestId(EDITOR_TEST_IDS.leaveConfirm);
    await expect(leave).toHaveAccessibleName(messageOf('adminApp.components', 'editorForm.leave.confirm'));

    await editor.cancelDialog(dialog);
    await expect(editor.saveButton()).toBeFocused();
    await expect(editor.field('name', 'en')).toHaveValue(typed);
    await expect(page).toHaveURL((url) => url.pathname === editor.path(id));

    await editor.back().click();
    await expect(dialog).toBeVisible({ timeout: TIMEOUTS.page });
    await leave.click();
    await expect(page).toHaveURL((url) => url.pathname === LIST_PATH, { timeout: TIMEOUTS.slowPage });
    expect((await adminQuestions.readQuestion(id)).updated_at).toBe(before.updated_at);
  });

  test('editor: Save question is shown while something has changed, and always on the new-question page', async ({
    page,
    adminQuestions,
    adminQuestionEditor: editor
  }) => {
    await signInToAdminApp(page, persona);
    const id = owned.questions['q-edit'];
    const before = await adminQuestions.readQuestion(id);
    const posts: Array<string> = [];
    page.on('request', (request) => {
      if (isCommandPost(page, request)) posts.push(request.url());
    });

    await editor.goto(id);
    const save = editor.saveButton();
    await expect(save).toBeHidden();
    const stored = await editor.field('name', 'en').inputValue();
    await editor.fill('name', { en: `${stored} ${randomToken()}` });
    await expect(save).toBeVisible();
    await editor.fill('name', { en: stored });
    await expect(save).toBeHidden();
    expect(posts).toEqual([]);
    expect((await adminQuestions.readQuestion(id)).updated_at).toBe(before.updated_at);

    await editor.gotoNew(owned.categories['cat-editor']);
    await expect(save).toBeVisible();
    await expect(save).toHaveAccessibleName(messageOf(MESSAGES, 'editor.create'));
  });

  test('editor: Cancel returns to the questions list without asking and writes nothing', async ({
    page,
    adminQuestions,
    adminQuestionEditor: editor
  }) => {
    await signInToAdminApp(page, persona);
    const id = owned.questions['q-edit'];
    const before = await adminQuestions.readQuestion(id);
    await editor.goto(id);
    await editor.fill('name', { en: `Typed ${randomToken()}` });
    await expect(editor.saveButton()).toBeVisible();

    const cancel = editor.cancelButton();
    await expect(cancel).toHaveAccessibleName(messageOf('common', 'cancel'));
    const cancelBox = await cancel.boundingBox();
    const saveBox = await editor.saveButton().boundingBox();
    expect(cancelBox && saveBox && cancelBox.x + cancelBox.width <= saveBox.x).toBe(true);
    let dialogs = 0;
    page.on('dialog', () => (dialogs += 1));
    await cancel.click();

    await expect(page).toHaveURL((url) => url.pathname === LIST_PATH, { timeout: TIMEOUTS.slowPage });
    await expect(editor.leaveDialog()).toHaveCount(0);
    expect(dialogs).toBe(0);
    expect(await adminQuestions.readQuestion(id)).toEqual(before);
  });

  test('editor: the save row stays in view while the form is on screen, and the saved message stands in it until the next change', async ({
    page,
    adminQuestions,
    adminQuestionEditor: editor
  }) => {
    await signInToAdminApp(page, persona);
    const id = owned.questions['q-edit'];
    const name = ownedQuestion('q-edit').name.en;
    const savedText = fillMessage(messageOf(MESSAGES, 'editor.saved'), { question: name });
    await page.setViewportSize({ width: 1280, height: 600 });
    await editor.goto(id);
    const row = editor.saveRow();
    const save = editor.saveButton();

    await editor.setSetting('maxlength', 400);
    await page.evaluate(() => window.scrollTo(0, 0));
    await expect(row).toBeInViewport({ ratio: 1 });
    const stuck = await row.boundingBox();
    expect(stuck && 600 - (stuck.y + stuck.height)).toBeGreaterThanOrEqual(0);
    expect(stuck && 600 - (stuck.y + stuck.height)).toBeLessThanOrEqual(8);
    await page.mouse.wheel(0, 200);
    await expect
      .poll(async () => {
        const box = await row.boundingBox();
        return !!box && !!stuck && Math.abs(box.y - stuck.y) <= 1 && (await page.evaluate(() => window.scrollY)) > 0;
      })
      .toBe(true);
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    const lastSection = page.getByTestId(`${EDITOR_TEST_IDS.panelPrefix}-answers`);
    await expect
      .poll(async () => {
        const [rowBox, sectionBox] = await Promise.all([row.boundingBox(), lastSection.boundingBox()]);
        return !!rowBox && !!sectionBox && rowBox.y >= sectionBox.y + sectionBox.height - 1;
      })
      .toBe(true);

    await editor.save();
    await expect(editor.banner()).toHaveText(savedText, { timeout: TIMEOUTS.page });
    await expect(row.getByTestId(EDITOR_TEST_IDS.status)).toHaveCount(1);
    await expect(editor.banner()).toBeInViewport({ ratio: 1 });
    await expect(editor.announcer()).toHaveText(savedText);

    await editor.setSetting('maxlength', 300);
    await expect(editor.banner()).toHaveText(UNSAVED);
    await editor.save();
    await expect(editor.banner()).toHaveText(savedText, { timeout: TIMEOUTS.page });
    expect((await adminQuestions.readQuestion(id)).custom_data?.maxlength).toBe(300);

    await page.setViewportSize({ width: 390, height: 664 });
    const mobileRow = await row.boundingBox();
    expect(mobileRow && mobileRow.height).toBeLessThanOrEqual(332);

    await editor.fill('name', { en: '' });
    await editor.save();
    const summary = editor.errorSummary();
    await expect(row.getByTestId(EDITOR_TEST_IDS.errors)).toBeVisible({ timeout: TIMEOUTS.page });
    await expect(summary).toBeFocused();
    const withErrors = await row.boundingBox();
    expect(withErrors && withErrors.height).toBeLessThanOrEqual(332);
    await expect(save).toBeInViewport({ ratio: 1 });
    await expect(editor.cancelButton()).toBeInViewport({ ratio: 1 });
    await summary.getByRole('link').first().click();
    await expect(editor.field('name', 'en')).toBeFocused();
    await expect(editor.field('name', 'en')).toBeInViewport();
  });

  test("editor: a text, number, multiple-text and yes-no question is each created as a draft, last in its category, with every locale's name", async ({
    page,
    adminQuestions,
    adminQuestionEditor: editor
  }) => {
    await signInToAdminApp(page, persona);
    const categoryId = owned.categories['cat-editor'];
    for (const type of ['text', 'number', 'multipleText', 'boolean'] as const) {
      const stored = await createQuestion(page, editor, adminQuestions, categoryId, NEW_QUESTIONS[type]);
      expect(stored.choices).toBeNull();
    }
  });

  test('editor: an ordinal, categorical, multiple-choice and ranking question is each created with its choices and settings', async ({
    page,
    adminQuestions,
    adminQuestionEditor: editor
  }) => {
    await signInToAdminApp(page, persona);
    const categoryId = owned.categories['cat-editor'];
    for (const type of [
      'singleChoiceOrdinal',
      'singleChoiceCategorical',
      'multipleChoiceCategorical',
      'preferenceOrder'
    ] as const) {
      const question = NEW_QUESTIONS[type];
      const stored = await createQuestion(page, editor, adminQuestions, categoryId, question);
      expect(stored.choices).toEqual((question.choices ?? []).map(expectedChoice));
      const ids = (stored.choices ?? []).map(({ id }) => id);
      expect(new Set(ids).size).toBe(ids.length);
    }
  });

  test("editor: a category's menu adds a question to it, the page's Add question asks for the category, and a question's name opens its editor", async ({
    page,
    adminQuestionsList: list,
    adminQuestionEditor: editor
  }) => {
    await signInToAdminApp(page, persona);
    const newPath = editor.newPath();
    const categoryId = owned.categories['cat-empty'];
    await list.goto();
    await list.expectLoaded();
    const add = await list.openItem(list.section(categoryId), LIST_TEST_IDS.categoryAddQuestion);
    await expect(add).toHaveText(messageOf(MESSAGES, 'actions.addHere'));
    await add.click();
    await expect(page).toHaveURL((url) => url.pathname === newPath && url.searchParams.get('category') === categoryId, {
      timeout: TIMEOUTS.slowPage
    });
    await editor.expectLoaded();
    await expect(editor.title()).toHaveText(messageOf(MESSAGES, 'editor.newTitle'));
    await expect(editor.categorySelect()).toHaveValue(categoryId);

    await list.goto();
    await list.expectLoaded();
    const addQuestion = page.getByTestId(LIST_TEST_IDS.addQuestion);
    await expect(addQuestion).toHaveAccessibleName(messageOf(MESSAGES, 'editor.addQuestion'));
    await addQuestion.click();
    await expect(page).toHaveURL((url) => url.pathname === newPath && url.search === '', {
      timeout: TIMEOUTS.slowPage
    });
    await editor.expectLoaded();

    const questionId = owned.questions['q-ready'];
    const name = ownedQuestion('q-ready').name.en;
    await list.goto();
    await list.expectLoaded();
    const link = list.row(questionId).getByTestId(LIST_TEST_IDS.rowEdit);
    await expect(link).toHaveRole('link');
    await expect(link).toHaveAccessibleName(name);
    await link.click();
    await expect(page).toHaveURL((url) => url.pathname === editor.path(questionId), { timeout: TIMEOUTS.slowPage });
    await editor.expectLoaded();
    await expect(editor.field('name', 'en')).toHaveValue(name);
  });

  declareLightAndDarkScans(
    {
      name: 'admin-question-editor-edit',
      routeId: 'AdminAppQuestion',
      contentTestId: EDITOR_TEST_IDS.form,
      open: (page) => signInToAdminApp(page, persona),
      reach: async (page) => {
        const editor = createAdminQuestionEditorPage(page);
        await editor.goto(owned.questions['q-ordinal']);
        await editor.fill('name', { fi: '' });
      },
      proveReach: async (page) => {
        const editor = createAdminQuestionEditorPage(page);
        await expect(editor.choices()).toHaveCount(ownedQuestion('q-ordinal').choices?.length ?? 0);
        await expect(await editor.missingLine('name')).toBeVisible({ timeout: TIMEOUTS.page });
      }
    },
    test
  );

  declareLightAndDarkScans(
    {
      name: 'admin-question-editor-conflict',
      routeId: 'AdminAppQuestion',
      contentTestId: EDITOR_TEST_IDS.conflict,
      open: (page) => signInToAdminApp(page, persona),
      reach: async (page) => {
        const editor = createAdminQuestionEditorPage(page);
        await editor.goto(owned.questions['q-edit']);
        await createAdminQuestions().bumpQuestionVersion(owned.questions['q-edit']);
        await editor.fill('name', { en: `Owned q-edit ${randomToken()}` });
        await editor.save();
      },
      proveReach: async (page) => {
        await expect(createAdminQuestionEditorPage(page).conflictBanner()).toContainText(
          messageOf('adminApp.components', 'editorForm.conflict'),
          { timeout: TIMEOUTS.page }
        );
      }
    },
    test
  );

  declareLightAndDarkScans(
    {
      name: 'admin-question-editor-errors',
      routeId: 'AdminAppQuestion',
      contentTestId: EDITOR_TEST_IDS.errors,
      open: (page) => signInToAdminApp(page, persona),
      reach: async (page) => {
        const editor = createAdminQuestionEditorPage(page);
        await editor.goto(owned.questions['q-edit']);
        await editor.fill('name', { en: '' });
        await editor.save();
      },
      proveReach: async (page) => {
        await expect(createAdminQuestionEditorPage(page).errorSummary()).toContainText(
          fillMessage(messageOf(MESSAGES, 'editor.errors.nameMissing'), { language: defaultLocaleName() }),
          { timeout: TIMEOUTS.page }
        );
      }
    },
    test
  );

  declareLightAndDarkScans(
    {
      name: 'admin-question-editor-confirm',
      routeId: 'AdminAppQuestion',
      contentTestId: EDITOR_TEST_IDS.confirm,
      open: (page) => signInToAdminApp(page, persona),
      reach: async (page) => {
        const steps = createAdminQuestions();
        const answered = await steps.baseAnsweredQuestion('singleChoiceOrdinal');
        await steps.recordQuestion(answered.id);
        const editor = createAdminQuestionEditorPage(page);
        await editor.goto(answered.id);
        await editor.unlockChoices('this');
        await editor.fillChoice(0, 'en', `Relabelled ${randomToken()}`);
        await editor.save();
      },
      proveReach: async (page) => {
        const dialog = createAdminQuestionEditorPage(page).confirmDialog();
        await expect(dialog).toBeVisible({ timeout: TIMEOUTS.page });
        await expect(dialog.getByRole('listitem')).toHaveCount(1);
      }
    },
    test
  );

  declareLightAndDarkScans(
    {
      name: 'admin-question-editor-leave',
      routeId: 'AdminAppQuestion',
      contentTestId: EDITOR_TEST_IDS.leaveConfirm,
      open: (page) => signInToAdminApp(page, persona),
      reach: async (page) => {
        const editor = createAdminQuestionEditorPage(page);
        await editor.goto(owned.questions['q-edit']);
        await editor.fill('name', { en: `Owned q-edit ${randomToken()}` });
        await editor.back().click();
      },
      proveReach: async (page) => {
        await expect(createAdminQuestionEditorPage(page).leaveDialog()).toContainText(
          messageOf('adminApp.components', 'editorForm.leave.body'),
          { timeout: TIMEOUTS.page }
        );
      }
    },
    test
  );

  declareLightAndDarkScans(
    {
      name: 'admin-question-editor-new',
      routeId: 'AdminAppQuestionNew',
      contentTestId: EDITOR_TEST_IDS.form,
      open: (page) => signInToAdminApp(page, persona),
      reach: async (page) => {
        await createAdminQuestionEditorPage(page).gotoNew(owned.categories['cat-editor']);
      },
      proveReach: async (page) => {
        const editor = createAdminQuestionEditorPage(page);
        await expect(editor.title()).toHaveText(messageOf(MESSAGES, 'editor.newTitle'));
        await expect(editor.categorySelect()).toHaveValue(owned.categories['cat-editor']);
      }
    },
    test
  );

  test.describe('import and export', () => {
    // The owned rows carry names in every catalogue locale, and the export leaves out stored text in a locale the project does not serve, so the round-trip tests run on the base rows and on rows written in the project's locales, where the export leaves nothing out.
    test.beforeEach(async ({ adminQuestions }) => {
      await adminQuestions.removeOwnedRows();
      expect(await adminQuestions.leftovers()).toBe(0);
    });

    test('import: a project exported as JSON imports back with no changes', async ({
      page,
      adminQuestionsList: list,
      adminQuestionExport: exportDialog,
      adminQuestionImport: importDialog
    }) => {
      await signInToAdminApp(page, persona);
      await list.goto();
      await list.expectLoaded();

      await exportDialog.open();
      await exportDialog.chooseFormat('json');
      const file = await exportDialog.download();
      expect(file.fileName).toMatch(/\.json$/);

      await importDialog.open();
      await importDialog.choose({ name: file.fileName, mimeType: 'application/json', buffer: file.bytes });
      await importDialog.check();
      await expectNoChanges(importDialog);
      await importDialog.cancel();
    });

    test('import: a project exported as CSV with each Columns setting imports back with no changes', async ({
      page,
      adminQuestionsList: list,
      adminQuestionExport: exportDialog,
      adminQuestionImport: importDialog
    }) => {
      await signInToAdminApp(page, persona);
      await list.goto();
      await list.expectLoaded();

      for (const expansion of ['default', 'all', 'none'] as const) {
        await exportDialog.open();
        await exportDialog.chooseFormat('csv');
        await exportDialog.chooseExpansion(expansion);
        const file = await exportDialog.download();
        expect(file.fileName).toMatch(/\.csv$/);
        expect([...file.bytes.subarray(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);

        await importDialog.open();
        await importDialog.choose({ name: file.fileName, mimeType: 'text/csv', buffer: file.bytes });
        await importDialog.check();
        await expectNoChanges(importDialog);
        await importDialog.cancel();
      }
    });

    test('import: a project exported as XLSX, the default format, imports back with no changes', async ({
      page,
      adminQuestionsList: list,
      adminQuestionExport: exportDialog,
      adminQuestionImport: importDialog
    }) => {
      await signInToAdminApp(page, persona);
      await list.goto();
      await list.expectLoaded();

      await exportDialog.open();
      await exportDialog.expectDefaultFormat('xlsx');
      await exportDialog.chooseExpansion('all');
      const file = await exportDialog.download();
      expect(file.fileName).toMatch(/\.xlsx$/);
      expect([...file.bytes.subarray(0, 2)]).toEqual([0x50, 0x4b]);

      await importDialog.open();
      await importDialog.choose({ name: file.fileName, mimeType: XLSX_MIME_TYPE, buffer: file.bytes });
      await importDialog.check();
      await expect(importDialog.dialog().getByTestId(IMPORT_TEST_IDS.fileLine)).toContainText(file.fileName);
      await expectNoChanges(importDialog);
      await importDialog.cancel();
    });

    test('import: a CSV a Nordic spreadsheet saved, with semicolons, decimal commas and a byte-order mark, reads with its numbers parsed', async ({
      page,
      adminQuestions,
      adminQuestionsList: list,
      adminQuestionImport: importDialog
    }) => {
      const nordic = (await readFile(NORDIC_CSV, 'utf8')).replaceAll('nordic-', ownedExternalId('nordic-'));
      expect(nordic.charCodeAt(0)).toBe(0xfeff);
      const before = await adminQuestions.leftovers();
      await signInToAdminApp(page, persona);
      await list.goto();
      await list.expectLoaded();

      await importDialog.open();
      await importDialog.choose({ name: 'nordic.csv', mimeType: 'text/csv', buffer: Buffer.from(nordic, 'utf8') });
      await importDialog.check();
      await expect(importDialog.section('errors')).toHaveCount(0);
      await expect(importDialog.rows('create')).toHaveCount(3);
      for (const key of ['nordic-cat', 'nordic-q-likert', 'nordic-q-text'])
        await expect(importDialog.rowFor(ownedExternalId(key))).toHaveCount(1);
      await expect(importDialog.dialog()).toContainText(
        fillMessage(messageOf(IMPORT_MESSAGES, 'notices.decimalComma'), { value: '2,5', number: 2.5 })
      );
      await importDialog.cancel();
      expect(await adminQuestions.leftovers()).toBe(before);
    });

    test('import: a name that reads as a formula is exported neutralised and imports back unchanged', async ({
      page,
      adminQuestions,
      adminQuestionsList: list,
      adminQuestionExport: exportDialog,
      adminQuestionImport: importDialog
    }) => {
      const id = await adminQuestions.seedProjectLocaleQuestion('formula');
      await adminQuestions.writeQuestionNameIn(id, 'en', FORMULA);
      await signInToAdminApp(page, persona);
      await list.goto();
      await list.expectLoaded();

      await exportDialog.open();
      await exportDialog.chooseFormat('csv');
      await exportDialog.chooseExpansion('default');
      const file = await exportDialog.download();
      const cells = file.bytes.toString('utf8').split(/[,\r\n]/);
      expect(cells).toContain(`'${FORMULA}`);
      expect(cells).not.toContain(FORMULA);

      await importDialog.open();
      await importDialog.choose({ name: file.fileName, mimeType: 'text/csv', buffer: file.bytes });
      await importDialog.check();
      await expectNoChanges(importDialog);
      await importDialog.cancel();
      expect((await adminQuestions.readQuestion(id)).name?.en).toBe(FORMULA);
    });

    test('import: an import edits, clears with the token and leaves an empty cell stored', async ({
      page,
      adminQuestions,
      adminQuestionsList: list,
      adminQuestionImport: importDialog
    }) => {
      const id = await adminQuestions.seedProjectLocaleQuestion('merge');
      const stored = await adminQuestions.readQuestion(id);
      const info = { en: 'Stored description', fi: 'Tallennettu kuvaus' };
      await adminQuestions.writeQuestionInfo(id, info);
      const newName = `Merged name ${randomToken()}`;
      await signInToAdminApp(page, persona);
      await list.goto();
      await list.expectLoaded();

      await importDialog.open();
      await importDialog.choose(
        csvImport(
          'merge.csv',
          ['format_version', 'kind', 'external_id', 'name.en', 'info.en', 'info.fi'],
          [['1', 'question', ownedExternalId('merge'), newName, '#CLEAR', '']]
        )
      );
      await importDialog.check();
      await expect(importDialog.section('errors')).toHaveCount(0);
      await expect(importDialog.rows('update')).toHaveCount(1);
      const row = importDialog.rowFor(ownedExternalId('merge'));
      await expect(importDialog.section('update').getByTestId(IMPORT_TEST_IDS.row)).toHaveAttribute(
        'data-external-id',
        ownedExternalId('merge')
      );
      const changes = row.getByTestId(IMPORT_TEST_IDS.changes);
      const nameLabel = fieldInLanguage(messageOf(MESSAGES, 'editor.fields.name'), 'en');
      const infoLabel = fieldInLanguage(messageOf(MESSAGES, 'fields.info'), 'en');
      await expect(changes.getByRole('rowheader')).toHaveText([nameLabel, infoLabel]);
      await expect(
        changes.getByRole('row').filter({ has: page.getByRole('rowheader', { name: nameLabel }) })
      ).toContainText(newName);
      await expect(
        changes.getByRole('row').filter({ has: page.getByRole('rowheader', { name: infoLabel }) })
      ).toContainText(messageOf(IMPORT_MESSAGES, 'changes.cleared'));
      await expect(row.getByTestId(IMPORT_TEST_IDS.notice)).toContainText([
        atColumn(
          'info.fi',
          fillMessage(messageOf(IMPORT_MESSAGES, 'notices.emptyOverStored'), {
            field: fieldInLanguage(messageOf(MESSAGES, 'fields.info'), 'fi'),
            token: '#CLEAR'
          })
        )
      ]);

      await importDialog.commit();
      await expect(importDialog.dialog().getByTestId(IMPORT_TEST_IDS.result)).toContainText(
        selectedMessageOf(IMPORT_MESSAGES, 'result.updated', { count: 1 })
      );
      await importDialog.close();
      const after = await adminQuestions.readQuestion(id);
      expect(after.name).toEqual({ ...stored.name, en: newName });
      expect(after.info).toEqual({ fi: info.fi });
    });

    test('import: a project with stored text in a language it does not serve exports without it and imports back with no changes', async ({
      page,
      adminQuestions,
      adminQuestionsList: list,
      adminQuestionExport: exportDialog,
      adminQuestionImport: importDialog
    }) => {
      expect(EDITOR_LOCALES).not.toContain('da');
      const id = await adminQuestions.seedProjectLocaleQuestion('unserved');
      const servedName = (await adminQuestions.readQuestion(id)).name;
      await adminQuestions.writeQuestionNameIn(id, 'da', 'Ejet spørgsmål på dansk');
      await adminQuestions.writeQuestionInfo(id, { en: 'Stored description', da: 'Gemt beskrivelse' });
      const stored = await adminQuestions.readQuestion(id);
      const languages = languageName('da');
      await signInToAdminApp(page, persona);
      await list.goto();
      await list.expectLoaded();

      await exportDialog.open();
      await expect(exportDialog.unservedNotice()).toHaveText(
        fillMessage(messageOf(IMPORT_MESSAGES, 'export.unservedLocales'), { languages })
      );
      await exportDialog.chooseFormat('json');
      const file = await exportDialog.download();
      const document = JSON.parse(file.bytes.toString('utf8')) as {
        questions: Array<{ external_id: string; name?: unknown; info?: unknown }>;
        question_categories: Array<{ external_id: string }>;
      };
      const exported = document.questions.find(({ external_id }) => external_id === ownedExternalId('unserved'));
      expect(exported?.name).toEqual(servedName);
      expect(exported?.info).toEqual({ en: 'Stored description' });
      const ownedItems = [...document.question_categories, ...document.questions].filter(({ external_id }) =>
        external_id.startsWith(ownedExternalId(''))
      );
      expect(JSON.stringify(ownedItems)).not.toContain('"da"');

      await importDialog.open();
      await importDialog.choose({ name: file.fileName, mimeType: 'application/json', buffer: file.bytes });
      await importDialog.check();
      await expect(importDialog.dialog().getByTestId(IMPORT_TEST_IDS.fileNotice)).toContainText([
        fillMessage(messageOf(TRANSFER_MESSAGES, 'transfer.storedUnservedLocales'), { languages })
      ]);
      await expectNoChanges(importDialog);
      await importDialog.cancel();
      expect(await adminQuestions.readQuestion(id)).toEqual(stored);
    });

    test('import: a commit keeps the stored text in a language the project does not serve', async ({
      page,
      adminQuestions,
      adminQuestionsList: list,
      adminQuestionImport: importDialog
    }) => {
      expect(EDITOR_LOCALES).not.toContain('da');
      const id = await adminQuestions.seedProjectLocaleQuestion('unserved-commit');
      const danishInfo = 'Gemt beskrivelse';
      await adminQuestions.writeQuestionNameIn(id, 'da', 'Ejet spørgsmål på dansk');
      await adminQuestions.writeQuestionInfo(id, { en: 'Stored description', da: danishInfo });
      const stored = await adminQuestions.readQuestion(id);
      const languages = languageName('da');
      const newName = `Kept name ${randomToken()}`;
      await signInToAdminApp(page, persona);
      await list.goto();
      await list.expectLoaded();

      await importDialog.open();
      await importDialog.choose(
        csvImport(
          'unserved.csv',
          ['format_version', 'kind', 'external_id', 'name.en', 'info.en'],
          [['1', 'question', ownedExternalId('unserved-commit'), newName, '#CLEAR']]
        )
      );
      await importDialog.check();
      await expect(importDialog.section('errors')).toHaveCount(0);
      await expect(importDialog.dialog().getByTestId(IMPORT_TEST_IDS.fileNotice)).toContainText([
        fillMessage(messageOf(TRANSFER_MESSAGES, 'transfer.storedUnservedLocales'), { languages })
      ]);
      await expect(importDialog.rows('update')).toHaveCount(1);
      const changes = importDialog.rowFor(ownedExternalId('unserved-commit')).getByTestId(IMPORT_TEST_IDS.changes);
      await expect(changes.getByRole('rowheader')).toHaveText([
        fieldInLanguage(messageOf(MESSAGES, 'editor.fields.name'), 'en'),
        fieldInLanguage(messageOf(MESSAGES, 'fields.info'), 'en')
      ]);

      await importDialog.commit();
      await expect(importDialog.dialog().getByTestId(IMPORT_TEST_IDS.result)).toContainText(
        selectedMessageOf(IMPORT_MESSAGES, 'result.updated', { count: 1 })
      );
      await importDialog.close();
      const after = await adminQuestions.readQuestion(id);
      expect(after.name).toEqual({ ...stored.name, en: newName });
      expect(after.info).toEqual({ da: danishInfo });
    });

    test('import: an invalid row is listed under Errors and blocks the commit', async ({
      page,
      adminQuestions,
      adminQuestionsList: list,
      adminQuestionImport: importDialog
    }) => {
      const seeded = await adminQuestions.seedProjectLocaleQuestion('invalid');
      const categoryId = (await adminQuestions.readQuestion(seeded)).category_id;
      const before = await adminQuestions.questionsIn(categoryId);
      await signInToAdminApp(page, persona);
      await list.goto();
      await list.expectLoaded();

      await importDialog.open();
      await importDialog.choose(
        csvImport(
          'invalid.csv',
          ['format_version', 'kind', 'external_id', 'category', 'type', 'name.en', 'name.fi', 'name.sv'],
          [
            [
              '1',
              'question',
              ownedExternalId('valid-row'),
              ownedExternalId('invalid-category'),
              'boolean',
              'Valid',
              'Kelvollinen',
              'Giltig'
            ],
            [
              '1',
              'question',
              ownedExternalId('bogus-row'),
              ownedExternalId('invalid-category'),
              'bogus',
              'Bogus',
              'Virheellinen',
              'Ogiltig'
            ]
          ]
        )
      );
      await importDialog.check();
      await expect(importDialog.dialog().getByTestId(IMPORT_TEST_IDS.fileLine)).toHaveText(
        fillMessage(messageOf(IMPORT_MESSAGES, 'file.readCsv'), {
          fileName: 'invalid.csv',
          separator: messageOf(IMPORT_MESSAGES, 'file.separatorComma'),
          rows: 2
        })
      );
      await expect(importDialog.rows('errors')).toHaveCount(1);
      const errorRow = importDialog.rows('errors').first();
      await expect(errorRow).toContainText(fillMessage(messageOf(IMPORT_MESSAGES, 'row.locationTable'), { row: 2 }));
      await expect(errorRow.getByTestId(IMPORT_TEST_IDS.error)).toContainText([
        atColumn('type', messageOf(IMPORT_MESSAGES, 'issues.invalid_value'))
      ]);
      // A file with a parse error is not checked against the stored rows, so its valid rows wait for the fix.
      await expect(importDialog.section('create')).toHaveCount(0);
      await expect(importDialog.dialog()).toContainText(messageOf(TRANSFER_MESSAGES, 'transfer.serverCheckPending'));
      expect(await importDialog.commitReason()).toBe(
        selectedMessageOf(IMPORT_MESSAGES, 'commit.reasonErrors', { count: 1 })
      );

      await importDialog.cancel();
      expect(await adminQuestions.questionByExternalId(ownedExternalId('valid-row'))).toBeUndefined();
      expect(await adminQuestions.questionByExternalId(ownedExternalId('bogus-row'))).toBeUndefined();
      expect(await adminQuestions.questionsIn(categoryId)).toEqual(before);
    });

    test('import: a question naming a missing category creates it as a draft', async ({
      page,
      adminQuestions,
      adminQuestionsList: list,
      adminQuestionImport: importDialog
    }) => {
      await adminQuestions.seedProjectLocaleQuestion('auto');
      const closest = ownedExternalId('auto-category');
      const missing = ownedExternalId('auto-categor');
      const questionExternalId = ownedExternalId('auto-new');
      expect(await adminQuestions.categoryByExternalId(missing)).toBeUndefined();
      await signInToAdminApp(page, persona);
      await list.goto();
      await list.expectLoaded();

      await importDialog.open();
      await importDialog.choose(
        jsonImport('auto.json', [
          {
            external_id: questionExternalId,
            type: 'boolean',
            category: missing,
            name: { en: 'Auto', fi: 'Auto', sv: 'Auto' }
          }
        ])
      );
      await importDialog.check();
      await expect(importDialog.section('errors')).toHaveCount(0);
      await expect(importDialog.rows('create')).toHaveCount(2);
      await expect(importDialog.rowFor(missing)).toHaveAttribute('data-kind', 'autoCategory');
      await expect(importDialog.rowFor(questionExternalId).getByTestId(IMPORT_TEST_IDS.notice)).toContainText([
        fillMessage(messageOf(IMPORT_MESSAGES, 'notices.autoCategory'), { category: missing, closest })
      ]);

      await importDialog.commit();
      await expect(importDialog.dialog().getByTestId(IMPORT_TEST_IDS.result)).toContainText(
        selectedMessageOf(IMPORT_MESSAGES, 'result.autoCategories', { count: 1 })
      );
      await importDialog.close();
      const category = await adminQuestions.categoryByExternalId(missing);
      expect(category?.draft).toBe(true);
      const question = await adminQuestions.questionByExternalId(questionExternalId);
      expect(question?.category_id).toBe(category?.id);
      expect(question?.draft).toBe(true);
      expect((await adminQuestions.questionsIn(category?.id ?? '')).map(({ id }) => id)).toEqual([question?.id]);
      expect((await adminQuestions.categoryByExternalId(closest))?.draft).toBe(true);
    });

    test('import: new rows are drafts unless the file publishes a ready one; an unready publish is an error; updated rows keep their status', async ({
      page,
      adminQuestions,
      adminQuestionsList: list,
      adminQuestionImport: importDialog
    }) => {
      const updatedId = await adminQuestions.seedProjectLocaleQuestion('status');
      const category = ownedExternalId('status-category');
      const unready = ownedExternalId('status-unready');
      const valid = ownedExternalId('status-valid');
      const defaulted = ownedExternalId('status-default');
      const published = ownedExternalId('status-published');
      await signInToAdminApp(page, persona);
      await list.goto();
      await list.expectLoaded();

      await importDialog.open();
      await importDialog.choose(
        jsonImport('unready.json', [
          {
            external_id: unready,
            type: 'singleChoiceOrdinal',
            category,
            name: editorLocalized('Unready'),
            draft: false,
            choices: [
              { id: '1', label: { en: 'No', fi: 'Ei' }, normalizableValue: 1 },
              { id: '2', label: { en: 'Yes', fi: 'Kyllä', sv: 'Ja' }, normalizableValue: 2 }
            ]
          },
          { external_id: valid, type: 'boolean', category, name: editorLocalized('Valid') }
        ])
      );
      await importDialog.check();
      await expect(importDialog.rows('errors')).toHaveCount(1);
      await expect(importDialog.section('errors').getByTestId(IMPORT_TEST_IDS.row)).toHaveAttribute(
        'data-external-id',
        unready
      );
      await expect(importDialog.rows('create')).toHaveCount(1);
      await expect(importDialog.section('create').getByTestId(IMPORT_TEST_IDS.row)).toHaveAttribute(
        'data-external-id',
        valid
      );
      const reasons = fillMessage(messageOf(MESSAGES, 'readiness.choiceLabelsMissing'), {
        languages: languageList(staticSettings.supportedLocales.filter(({ code }) => code === 'sv'))
      });
      await expect(importDialog.rowFor(unready).getByTestId(IMPORT_TEST_IDS.error)).toContainText([
        fillMessage(messageOf(IMPORT_MESSAGES, 'issues.not_ready'), { reasons })
      ]);
      expect(await importDialog.commitReason()).toBe(
        selectedMessageOf(IMPORT_MESSAGES, 'commit.reasonErrors', { count: 1 })
      );
      await importDialog.cancel();
      expect(await adminQuestions.questionByExternalId(unready)).toBeUndefined();
      expect(await adminQuestions.questionByExternalId(valid)).toBeUndefined();

      const renamed = `Renamed ${randomToken()}`;
      await importDialog.open();
      await importDialog.choose(
        jsonImport('status.json', [
          { external_id: defaulted, type: 'boolean', category, name: editorLocalized('Defaulted') },
          { external_id: published, type: 'boolean', category, name: editorLocalized('Published'), draft: false },
          { external_id: ownedExternalId('status'), name: { en: renamed }, draft: false }
        ])
      );
      await importDialog.check();
      await expect(importDialog.section('errors')).toHaveCount(0);
      await expect(importDialog.rowFor(defaulted).getByTestId(IMPORT_TEST_IDS.notice)).toContainText([
        messageOf(IMPORT_MESSAGES, 'notices.newDraftDefault')
      ]);
      await expect(importDialog.rowFor(published).getByTestId(IMPORT_TEST_IDS.notice)).toContainText([
        selectedMessageOf(IMPORT_MESSAGES, 'notices.newPublished', { when: 'category', category })
      ]);
      await expect(importDialog.section('update').getByTestId(IMPORT_TEST_IDS.row)).toHaveAttribute(
        'data-external-id',
        ownedExternalId('status')
      );
      await expect(importDialog.rowFor(ownedExternalId('status')).getByTestId(IMPORT_TEST_IDS.notice)).toContainText([
        selectedMessageOf(IMPORT_MESSAGES, 'notices.draftIgnored', { kind: 'question', status: 'draft' })
      ]);
      await expect(importDialog.commitButton()).toBeEnabled();

      await importDialog.commit();
      await importDialog.close();
      expect((await adminQuestions.questionByExternalId(defaulted))?.draft).toBe(true);
      expect((await adminQuestions.questionByExternalId(published))?.draft).toBe(false);
      const updated = await adminQuestions.readQuestion(updatedId);
      expect(updated.name?.en).toBe(renamed);
      expect(updated.draft).toBe(true);
      expect((await adminQuestions.categoryByExternalId(category))?.draft).toBe(true);
    });

    test('import: sort_order cells are written as given and new rows without one go last', async ({
      page,
      adminQuestions,
      adminQuestionsList: list,
      adminQuestionImport: importDialog
    }) => {
      const seeded = await adminQuestions.seedProjectLocaleQuestion('order');
      const categoryId = (await adminQuestions.readQuestion(seeded)).category_id;
      const category = ownedExternalId('order-category');
      const given = ownedExternalId('order-given');
      const appended = ownedExternalId('order-appended');
      await signInToAdminApp(page, persona);
      await list.goto();
      await list.expectLoaded();

      await importDialog.open();
      await importDialog.choose(
        jsonImport('order.json', [
          { external_id: given, type: 'boolean', category, name: editorLocalized('Given'), sort_order: 5 },
          { external_id: appended, type: 'boolean', category, name: editorLocalized('Appended') }
        ])
      );
      await importDialog.check();
      await expect(importDialog.section('errors')).toHaveCount(0);
      await expect(importDialog.rowFor(appended).getByTestId(IMPORT_TEST_IDS.notice)).toContainText([
        fillMessage(messageOf(IMPORT_MESSAGES, 'notices.sortOrderAppended'), { category })
      ]);
      await importDialog.commit();
      await importDialog.close();

      const givenRow = await adminQuestions.questionByExternalId(given);
      const appendedRow = await adminQuestions.questionByExternalId(appended);
      expect(givenRow?.sort_order).toBe(5);
      const inCategory = await adminQuestions.questionsIn(categoryId);
      expect(inCategory.map(({ id }) => id).sort()).toEqual([seeded, givenRow?.id, appendedRow?.id].sort());
      for (const other of inCategory.filter(({ id }) => id !== appendedRow?.id))
        expect(appendedRow?.sort_order).toBeGreaterThan(other.sort_order);
    });

    test('import: a semantic change to an answered question needs one confirmation', async ({
      page,
      adminQuestions,
      adminQuestionImport: importDialog
    }) => {
      const answered = await adminQuestions.baseAnsweredQuestion('singleChoiceOrdinal');
      const before = await adminQuestions.readQuestion(answered.id);
      await openList(page, persona);
      const file = editedExport(await exportJson(page), {
        [answered.externalId]: relabelFirstChoice(`Relabelled ${randomToken()}`)
      });

      await importDialog.open();
      await importDialog.choose(file);
      await importDialog.check();
      await expect(importDialog.section('errors')).toHaveCount(0);
      await expect(importDialog.rows('confirm')).toHaveCount(1);
      await expect(importDialog.section('confirm').getByTestId(IMPORT_TEST_IDS.row)).toHaveAttribute(
        'data-external-id',
        answered.externalId
      );
      await expect(importDialog.rowFor(answered.externalId)).toContainText(
        selectedMessageOf(MESSAGES, 'editor.confirm.counts', {
          candidates: answered.candidates,
          parties: answered.organizations
        })
      );
      await expect(importDialog.dialog().getByTestId(IMPORT_TEST_IDS.confirm)).toHaveAccessibleName(
        selectedMessageOf(IMPORT_MESSAGES, 'confirm.label', { count: 1 })
      );
      expect(await importDialog.commitReason()).toBe(messageOf(IMPORT_MESSAGES, 'commit.reasonConfirm'));

      await importDialog.confirm();
      await expect(importDialog.commitButton()).toBeEnabled();
      await importDialog.unconfirm();
      expect(await importDialog.commitReason()).toBe(messageOf(IMPORT_MESSAGES, 'commit.reasonConfirm'));

      await importDialog.cancel();
      const after = await adminQuestions.readQuestion(answered.id);
      expect(after.updated_at).toBe(before.updated_at);
      expect(after).toEqual(before);
    });

    test('import: removing a choice that stored answers use is refused before the commit', async ({
      page,
      adminQuestions,
      adminQuestionImport: importDialog
    }) => {
      const answered = await adminQuestions.baseAnsweredQuestion('singleChoiceOrdinal');
      const before = await adminQuestions.readQuestion(answered.id);
      expect(before.choices?.length ?? 0).toBeGreaterThanOrEqual(3);
      const used = await adminQuestions.answeredChoiceIds(answered.id);
      expect(used).not.toHaveLength(0);
      await openList(page, persona);
      const file = editedExport(await exportJson(page), { [answered.externalId]: withoutChoice(used[0]) });

      await importDialog.open();
      await importDialog.choose(file);
      await importDialog.check();
      await expect(importDialog.section('confirm')).toHaveCount(0);
      await expect(importDialog.rows('errors')).toHaveCount(1);
      await expect(importDialog.section('errors').getByTestId(IMPORT_TEST_IDS.row)).toHaveAttribute(
        'data-external-id',
        answered.externalId
      );
      await expect(importDialog.rowFor(answered.externalId).getByTestId(IMPORT_TEST_IDS.error)).toContainText([
        messageOf(IMPORT_MESSAGES, 'issues.refused_answers')
      ]);
      expect(await importDialog.commitReason()).toBe(
        selectedMessageOf(IMPORT_MESSAGES, 'commit.reasonErrors', { count: 1 })
      );

      await importDialog.cancel();
      const after = await adminQuestions.readQuestion(answered.id);
      expect(after.updated_at).toBe(before.updated_at);
      expect(after.choices).toEqual(before.choices);
    });

    test('import: a row changed by another writer after the check makes the commit stale', async ({
      page,
      adminQuestions,
      adminQuestionImport: importDialog
    }) => {
      const id = await adminQuestions.seedProjectLocaleQuestion('stale');
      const name = `Imported name ${randomToken()}`;
      await openList(page, persona);

      await importDialog.open();
      await importDialog.choose(renameImport('stale', name));
      await importDialog.check();
      await expect(importDialog.rows('update')).toHaveCount(1);
      await adminQuestions.bumpQuestionVersion(id, 'fi');
      const written = await adminQuestions.readQuestion(id);

      await importDialog.commitExpectingStale();
      await expect(importDialog.staleBanner()).toContainText(
        selectedMessageOf(TRANSFER_MESSAGES, 'transfer.stale', { count: 1 })
      );
      expect(await adminQuestions.readQuestion(id)).toEqual(written);

      await importDialog.recheck();
      await expect(importDialog.section('errors')).toHaveCount(0);
      await expect(importDialog.rows('update')).toHaveCount(1);
      await importDialog.commit();
      await expect(importDialog.dialog().getByTestId(IMPORT_TEST_IDS.result)).toContainText(
        selectedMessageOf(IMPORT_MESSAGES, 'result.updated', { count: 1 })
      );
      await importDialog.close();
      const after = await adminQuestions.readQuestion(id);
      expect(after.name).toEqual({ ...written.name, en: name });
      expect(after.info).toEqual(written.info);
    });

    test('import: a long preview keeps Commit and Cancel in view and the dialog no taller than its content, on a desktop and a phone', async ({
      page,
      adminQuestions,
      adminQuestionImport: importDialog
    }) => {
      const category = ownedExternalId('long-category');
      const questions = Array.from({ length: 40 }, (_, index) => ({
        external_id: ownedExternalId(`long-${index}`),
        type: 'boolean',
        category,
        name: editorLocalized(`Long ${index}`)
      }));
      const longFile = jsonImport('long.json', questions);
      await adminQuestions.seedProjectLocaleQuestion('short');
      await openList(page, persona);

      for (const size of [
        { width: 1280, height: 720, regionFloorRem: 10 },
        { width: 390, height: 664, regionFloorRem: 0 }
      ]) {
        await page.setViewportSize({ width: size.width, height: size.height });
        await previewImport(page, longFile);
        await expect(importDialog.rows('create')).toHaveCount(questions.length + 1);
        const layout = await importDialogLayout(importDialog);
        expectActionsInView(layout);
        expect(layout.region.scrollHeight).toBeGreaterThan(layout.region.clientHeight);
        expect(layout.region.height).toBeGreaterThanOrEqual(size.regionFloorRem * layout.rem - 1);
        await importDialog.cancel();
      }

      // A desktop window tall enough for the whole one-row preview: its summary, its change table and the three actions.
      await page.setViewportSize({ width: 1280, height: 800 });
      await previewImport(page, renameImport('short', `Short ${randomToken()}`));
      await expect(importDialog.rows('update')).toHaveCount(1);
      const short = await importDialogLayout(importDialog);
      expectActionsInView(short);
      expect(short.region.scrollHeight).toBeLessThanOrEqual(short.region.clientHeight + 1);
      expect(Math.abs(short.region.height - (short.region.rowsHeight + short.region.borders))).toBeLessThanOrEqual(1);
      await importDialog.cancel();
    });

    test('import: the preview offers only Commit, Choose another file and Cancel', async ({
      page,
      adminQuestions,
      adminQuestionImport: importDialog
    }) => {
      const answered = await adminQuestions.baseAnsweredQuestion('singleChoiceOrdinal');
      await openList(page, persona);
      const exported = JSON.parse((await exportJson(page)).bytes.toString('utf8')) as ExportedDocument;
      const question = exported.questions.find(({ external_id }) => external_id === answered.externalId);
      expect(question).toBeDefined();
      const file: ImportFile = {
        name: 'confirm.json',
        mimeType: 'application/json',
        buffer: Buffer.from(
          JSON.stringify({
            ...exported,
            question_categories: [],
            questions: [relabelFirstChoice(`Relabelled ${randomToken()}`)(question!)]
          }),
          'utf8'
        )
      };

      await previewImport(page, file);
      await expect(importDialog.rows('confirm')).toHaveCount(1);
      const dialog = importDialog.dialog();
      await expect(dialog.getByTestId(ADMIN_DIALOG_BODY_TEST_ID).getByRole('button')).toHaveCount(0);
      const buttons = dialog.getByRole('button');
      await expect(buttons).toHaveCount(4);
      await expect(importDialog.commitButton()).toHaveAccessibleName(messageOf(IMPORT_MESSAGES, 'import.commit'));
      await expect(dialog.getByTestId(IMPORT_TEST_IDS.chooseAnother)).toHaveAccessibleName(
        messageOf(IMPORT_MESSAGES, 'import.chooseAnother')
      );
      await expect(dialog.getByTestId(IMPORT_TEST_IDS.cancel)).toHaveAccessibleName(messageOf('common', 'cancel'));
      await expect(dialog.getByRole('button', { name: messageOf('common', 'closeDialog'), exact: true })).toHaveCount(
        1
      );

      const heading = importDialog
        .section('confirm')
        .getByRole('heading', { name: fillMessage(messageOf(IMPORT_MESSAGES, 'sections.confirm'), { count: 1 }) });
      await expect(heading).toBeVisible();
      await importDialog.cancel();
    });

    test('import: the summary states that rows absent from the file are left unchanged', async ({
      page,
      adminQuestions,
      adminQuestionImport: importDialog
    }) => {
      const id = await adminQuestions.seedProjectLocaleQuestion('absent');
      const stored = await adminQuestions.readQuestion(id);
      const counts = await adminQuestions.projectCounts();
      await openList(page, persona);

      await importDialog.open();
      await importDialog.choose(renameImport('absent', `Absent ${randomToken()}`));
      await importDialog.check();
      await expect(importDialog.rows('update')).toHaveCount(1);
      await expect(importDialog.absentLine()).toHaveText(
        selectedMessageOf(IMPORT_MESSAGES, 'summary.absent', { count: counts.categories + counts.questions - 1 })
      );

      await importDialog.cancel();
      expect(await adminQuestions.readQuestion(id)).toEqual(stored);
    });

    declareLightAndDarkScans(
      {
        name: 'admin-questions-export-dialog',
        routeId: 'AdminAppQuestions',
        contentTestId: EXPORT_TEST_IDS.dialog,
        open: (page) => openList(page, persona),
        reach: async (page) => {
          const exportDialog = createAdminExportDialog(page);
          await exportDialog.open();
          await exportDialog.chooseFormat('csv');
        },
        proveReach: async (page) => {
          const dialog = createAdminExportDialog(page).dialog();
          await expect(dialog.getByTestId(EXPORT_TEST_IDS.expansion)).toBeVisible();
          await expect(dialog.getByTestId(EXPORT_TEST_IDS.download)).toBeEnabled();
        }
      },
      test
    );

    declareLightAndDarkScans(
      {
        name: 'admin-questions-import-choose',
        routeId: 'AdminAppQuestions',
        contentTestId: IMPORT_TEST_IDS.file,
        open: (page) => openList(page, persona),
        reach: async (page) => {
          await createAdminImportDialog(page).open();
        },
        proveReach: async (page) => {
          const dialog = createAdminImportDialog(page).dialog();
          await expect(dialog.getByTestId(IMPORT_TEST_IDS.check)).toBeVisible();
          await expect(dialog.getByTestId(IMPORT_TEST_IDS.preview)).toHaveCount(0);
        }
      },
      test
    );

    declareLightAndDarkScans(
      {
        name: 'admin-questions-import-preview',
        routeId: 'AdminAppQuestions',
        contentTestId: IMPORT_TEST_IDS.preview,
        open: (page) => openList(page, persona),
        reach: async (page) => {
          const steps = createAdminQuestions();
          await steps.seedProjectLocaleQuestion('scan-preview');
          const answered = await steps.baseAnsweredQuestion('singleChoiceOrdinal');
          const category = ownedExternalId('scan-preview-category');
          const file = editedExport(
            await exportJson(page),
            {
              [answered.externalId]: relabelFirstChoice(`Relabelled ${randomToken()}`),
              [ownedExternalId('scan-preview')]: renamed(`Renamed ${randomToken()}`)
            },
            [
              unreadyQuestion(ownedExternalId('scan-preview-unready'), category),
              {
                external_id: ownedExternalId('scan-preview-new'),
                type: 'boolean',
                category,
                name: editorLocalized('New')
              }
            ]
          );
          const importDialog = await previewImport(page, file);
          await importDialog.section('unchanged').getByRole('button').click();
        },
        proveReach: async (page) => {
          const importDialog = createAdminImportDialog(page);
          for (const kind of ['errors', 'confirm', 'create', 'update'] as const)
            await expect(importDialog.rows(kind)).toHaveCount(1);
          await expect(importDialog.section('unchanged').getByRole('button')).toHaveAttribute('aria-expanded', 'true');
          await expect(importDialog.dialog().getByTestId(IMPORT_TEST_IDS.confirm)).toBeVisible();
        }
      },
      test
    );

    declareLightAndDarkScans(
      {
        name: 'admin-questions-import-stale',
        routeId: 'AdminAppQuestions',
        contentTestId: IMPORT_TEST_IDS.stale,
        open: (page) => openList(page, persona),
        reach: async (page) => {
          const steps = createAdminQuestions();
          const id = await steps.seedProjectLocaleQuestion('scan-stale');
          const importDialog = await previewImport(page, renameImport('scan-stale', `Stale ${randomToken()}`));
          await steps.bumpQuestionVersion(id, 'fi');
          await importDialog.commitExpectingStale();
        },
        proveReach: async (page) => {
          const importDialog = createAdminImportDialog(page);
          await expect(importDialog.staleBanner()).toContainText(
            selectedMessageOf(TRANSFER_MESSAGES, 'transfer.stale', { count: 1 })
          );
          await expect(importDialog.dialog().getByTestId(IMPORT_TEST_IDS.recheck)).toBeVisible();
        }
      },
      test
    );

    declareLightAndDarkScans(
      {
        name: 'admin-questions-import-result',
        routeId: 'AdminAppQuestions',
        contentTestId: IMPORT_TEST_IDS.result,
        open: (page) => openList(page, persona),
        reach: async (page) => {
          await createAdminQuestions().seedProjectLocaleQuestion('scan-result');
          const importDialog = await previewImport(page, renameImport('scan-result', `Result ${randomToken()}`));
          await importDialog.commit();
        },
        proveReach: async (page) => {
          const dialog = createAdminImportDialog(page).dialog();
          await expect(dialog.getByTestId(IMPORT_TEST_IDS.result)).toContainText(
            selectedMessageOf(IMPORT_MESSAGES, 'result.updated', { count: 1 })
          );
          await expect(dialog.getByTestId(IMPORT_TEST_IDS.close)).toBeVisible();
        }
      },
      test
    );
  });
});
