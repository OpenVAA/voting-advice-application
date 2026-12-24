/**
 * @file Composition root for the Admin App's question-management spec.
 *
 * Consumed by `specs/admin/admin-questions.spec.ts`.
 *
 * Surface:
 *   - `test`   — Playwright test extended with the worker-scoped `adminQuestions` steps of `utils/adminQuestionsRows.ts` ({@link createAdminQuestions}), which act through the service role in the suite's project:
 *       - `createAdmin()` — make the spec's project admin under its own address prefix and answer it as a {@link Persona}.
 *       - `removeAdmins()` — remove every user whose address begins with the spec's prefix, with their grants.
 *       - `adminsLeft()` — how many users under the spec's prefix exist.
 *       - `removeOwnedRows()` — delete every owned question and category: the questions by the owned external-id prefix first, then every owned category and every category whose English name carries the UI name marker, each with every question still in it whatever that question's external id (the editor gives a question it creates a generated one).
 *       - `leftovers()` — how many owned rows of either kind exist.
 *       - `seedOwnedRows()` — write the owned categories and questions, every category a draft, each choice question with its choices and each question with its settings in `custom_data`, and answer their ids by key as {@link OwnedIds}.
 *       - `seedProjectLocaleQuestion(key, name?)` — write one owned draft category holding one owned draft yes-no question, both named in the project's locales alone, after the key unless a `name` is given for the question, and answer the question's id. The rows `seedOwnedRows()` writes carry names in every catalogue locale, which an export of a project with fewer locales leaves out, so a round trip over them would not read back unchanged.
 *       - `recordBaseSortOrders()` — keep the `sort_order` of every category and question that is not owned.
 *       - `restoreBaseSortOrders()` — write each recorded `sort_order` back where it changed, then read every recorded row again and assert each holds its recorded value.
 *       - `scopeRows()` — the ids of the project's elections and constituencies, each in stored order.
 *       - `categoryOrder()` — the ids of the project's categories in stored order.
 *       - `projectCounts()` — how many categories and questions the project holds, and how many questions are in categories of each type.
 *       - `baseAnsweredQuestion(type?)` — the first base question by external id, of this type when one is given, that a candidate has answered, with its candidate and party answer counts.
 *       - `answerCounts(questionId)` — how many candidates and parties of the project have answered a question.
 *       - `answeredChoiceIds(questionId)` — the distinct choice ids the stored candidate and party answers of a single-choice question give, sorted; it writes nothing.
 *       - `baseQuestionByExternalId(externalId)` — the one base question of this external id: its id, its stored row and its answer counts, as {@link BaseQuestion}.
 *       - `answeringCandidateNames(questionId)` — the last names and full names of the candidates who have answered a question (a first name alone, such as `Hidden`, can be an ordinary word of the page).
 *       - `recordQuestion(id)` — keep every column of a question as stored but `updated_at`, and answer the row.
 *       - `recordedQuestionIds()` — the ids of the questions recorded and not yet restored.
 *       - `restoreQuestion(id)` — write a recorded question's choices and `custom_data` back where they differ, then read the row and assert every recorded column holds its recorded value.
 *       - `storedDraft(id)` — the stored `draft` flag of a question or category of the project.
 *       - `questionExists(id)`, `categoryExists(id)` — whether the project holds a question or a category of this id.
 *       - `categoryRow(id)` — a category of the project as stored, as {@link StoredCategory}.
 *       - `categoryIdNamed(name)` — the id of the one category of the project whose English name is this.
 *       - `categorySortOrders()` — the `sort_order` of every category of the project, by id.
 *       - `bumpCategoryVersion(id)` — write a category's Danish name as another writer would, without naming `updated_at`, and assert its stored version moved on.
 *       - `categoryAnswerTotal(id)` — how many candidate and party answers the questions of a category have, in all.
 *       - `electionNames()` — the project's elections in stored order, each with its English name.
 *       - `storedOrder(categoryIds)` — these categories in stored order, each with its questions' ids in stored order (`sort_order`, then id), as {@link StoredCategoryOrder}.
 *       - `insertDraftQuestionAfterLoad(categoryKey)` — write one more owned draft question, named with the UI name marker, into an owned category, as another admin would after the list was loaded, and answer its id and English name.
 *       - `readQuestion(id)` — a question of the project as stored, as {@link StoredQuestion}.
 *       - `questionsIn(categoryId)` — the id and `sort_order` of every question in a category, in stored order.
 *       - `bumpQuestionVersion(id, locale)` — write a question's description in one locale, Danish by default, as another writer would, without naming `updated_at`, and assert its stored version moved on.
 *       - `writeQuestionNameIn(id, locale, text)` — write a question's name in one locale, keeping the others, as another writer would, and assert it is stored.
 *       - `writeQuestionInfo(id, info)` — write a question's description, every locale at once, as another writer would, and assert it is stored.
 *       - `questionByExternalId(externalId)`, `categoryByExternalId(externalId)` — the question or category of the project with this external id as stored, or `undefined` when the project holds none.
 *       - `writeJobKey(id, key, value)` — merge one key into a question's `custom_data` through `merge_question_custom_data`, as a background job does, and assert the key is stored.
 *   - `adminQuestionsList` — the test-scoped page object of the question list, {@link createAdminQuestionsList} in `adminQuestionsList.ts`.
 *   - `adminQuestionCategoryPage` — the test-scoped page object of the category create and edit pages, {@link createAdminQuestionCategoryPage} in `adminQuestionCategoryPage.ts`.
 *   - `adminQuestionEditor` — the test-scoped page object of the question editor's new and edit pages, {@link createAdminQuestionEditorPage} in `adminQuestionEditorPage.ts`: besides opening, filling and saving, `gotoNew(categoryId?)` opens the new-question page, `fillChoice(index, locale, label)` and `fillChoiceValue(index, value)` write a choice's label and value, `addChoice()` presses Add choice, and `setSetting(key, value)` writes a type setting.
 *   - `adminQuestionImport` — the test-scoped page object of the import dialog, {@link createAdminQuestionImportDialog} in `adminQuestionImport.ts`: `open()`, `choose(file)`, `check()`, `section(kind)`, `rows(kind)`, `rowFor(externalId)`, `confirm()`, `unconfirm()`, `absentLine()`, `staleBanner()`, `commit()`, `commitExpectingStale()`, `recheck()`, `close()`, `cancel()` and `commitReason()`.
 *   - `adminQuestionExport` — the test-scoped page object of the export dialog, {@link createAdminQuestionExportDialog}: `open()`, `chooseFormat(format)`, `chooseExpansion(expansion)`, `imagesNotice()`, `unservedNotice()` (the notice of the languages the export leaves out) and `download()`, which answers the downloaded file's name and bytes.
 *   - `signInToAdminApp(page, persona)` — re-exported from the contestant-management fixture.
 *   - `expect` — re-exported from @playwright/test.
 *   - The factories and types of the modules above, re-exported.
 *
 * The steps are worker-scoped, so `beforeAll` and `afterAll` speak in them too.
 *
 * **Rigidity contract:** NO soft expectation, NO `try/catch` wrapping `expect(...)`, NO catch handler that answers a failed assertion-bearing locator interaction with `null`. Every step throws on a failed read or write; none answers a failure as "nothing there".
 */

import { expect, test as base } from '@playwright/test';
import { signInToAdminApp } from './adminContestants.fixture';
import { createAdminQuestionCategoryPage } from './adminQuestionCategoryPage';
import { createAdminQuestionEditorPage } from './adminQuestionEditorPage';
import { createAdminQuestionExportDialog, createAdminQuestionImportDialog } from './adminQuestionImport';
import { createAdminQuestionsList } from './adminQuestionsList';
import { createAdminQuestions } from '../../utils/adminQuestionsRows';
import type { AdminQuestionsFixture } from '../../utils/adminQuestionsRows';
import type { Persona } from './adminContestants.fixture';
import type { AdminQuestionCategoryPageFixture } from './adminQuestionCategoryPage';
import type { AdminQuestionEditorPageFixture } from './adminQuestionEditorPage';
import type { AdminQuestionExportDialogFixture, AdminQuestionImportDialogFixture } from './adminQuestionImport';
import type { AdminQuestionsListFixture } from './adminQuestionsList';

export {
  createAdminQuestionCategoryPage,
  createAdminQuestionEditorPage,
  createAdminQuestions,
  createAdminQuestionsList,
  signInToAdminApp
};
export type {
  AdminQuestionCategoryPageFixture,
  AdminQuestionEditorPageFixture,
  AdminQuestionsFixture,
  AdminQuestionsListFixture,
  Persona
};
export type {
  AnswerCounts,
  AnsweredQuestion,
  BaseQuestion,
  OwnedIds,
  ProjectCounts,
  StoredCategory,
  StoredCategoryOrder,
  StoredChoice,
  StoredQuestion
} from '../../utils/adminQuestionsRows';

export const test = base.extend<
  {
    adminQuestionsList: AdminQuestionsListFixture;
    adminQuestionCategoryPage: AdminQuestionCategoryPageFixture;
    adminQuestionEditor: AdminQuestionEditorPageFixture;
    adminQuestionImport: AdminQuestionImportDialogFixture;
    adminQuestionExport: AdminQuestionExportDialogFixture;
  },
  { adminQuestions: AdminQuestionsFixture }
>({
  adminQuestions: [
    async ({}, use) => {
      await use(createAdminQuestions());
    },
    { scope: 'worker' }
  ],
  adminQuestionsList: async ({ page }, use) => {
    await use(createAdminQuestionsList(page));
  },
  adminQuestionCategoryPage: async ({ page }, use) => {
    await use(createAdminQuestionCategoryPage(page));
  },
  adminQuestionEditor: async ({ page }, use) => {
    await use(createAdminQuestionEditorPage(page));
  },
  adminQuestionImport: async ({ page }, use) => {
    await use(createAdminQuestionImportDialog(page));
  },
  adminQuestionExport: async ({ page }, use) => {
    await use(createAdminQuestionExportDialog(page));
  }
});

export { expect };
