import { staticSettings } from '@openvaa/app-shared';
import {
  createAdminQuestionsList,
  expect,
  selectedMessageOf,
  signInToAdminApp,
  test
} from '../../fixtures/admin/adminQuestions.fixture';
import { TIMEOUTS } from '../../helpers';
import { LIST_TEST_IDS, OWNED, OWNED_QUESTIONS, ownedCategory, ownedQuestion } from '../../utils/adminQuestionsData';
import { fillMessage, messageOf } from '../../utils/messages';
import { declareLightAndDarkScans } from '../../utils/themedAxeScans';
import type { OwnedIds, Persona } from '../../fixtures/admin/adminQuestions.fixture';
import type { QuestionListFilter } from '../../utils/adminQuestionsData';

/**
 * # The Admin App's question management
 *
 * An admin of the project lists the project's questions grouped by category, with each question's type, effective status, readiness and answer counts, and narrows the list with its filters.
 *
 * ## The cases
 *
 * - `list:` the categories are listed in stored order, the owned ones after every base one, each with its name and a meta line saying it is a draft; an empty category says so; a draft question lacking names reads Draft with a readiness line naming the missing languages; a published question in a draft category reads as hidden by its category; a base question's answer cells equal the database's counts; the total line counts the whole project.
 * - `filters:` the election, constituency, entity-type, category-type and status filters each narrow the list alone, the total line says how many are shown, the address keeps the filter across a reload, and Clear filters restores the whole list.
 * - `publish:` a draft question that is not ready has a Publish button marked disabled that stays focusable and is described by its readiness line; a ready draft in a draft category is published, reads as hidden by its category, and is unpublished back to Draft, the focus staying on the one toggle whose label flips and the banner stating each outcome; publishing a draft category opens a dialog stating how many questions it makes visible and how many drafts stay hidden, and Cancel changes nothing; a category whose questions are all drafts is published and unpublished through its dialogs; with the Status filter set, a question that leaves the list moves focus to its category heading and the banner says it is no longer listed.
 * - `admin-questions-publish-category-dialog` and `admin-questions-unpublish-category-dialog`: the two category dialogs open, scanned in both themes.
 * - `admin-questions-list-states`: the list with the owned rows, the draft question's readiness line shown, scanned for accessibility in the light theme and in a browser context created dark.
 *
 * ## What it writes
 *
 * Categories and questions under the external-id prefix `test-e2e-admin-questions-`, every category written as a draft, so nothing it publishes is read by a voter: a test publishes a question only inside a draft category, and publishes a category only when every question in it is a draft; categories a test creates through the page carry the `[admin-questions]` marker in their English name. `beforeEach` removes every owned row and writes them again, so each test starts from the same rows. The one write on base rows is their display order, which a saved reorder renumbers: the base categories' and questions' `sort_order` is recorded before the first test, and `afterEach` and `afterAll` write it back and assert every value. One project admin under the spec's address prefix. `beforeAll` removes what an interrupted run left and asserts nothing owned is left; `afterAll` removes the owned rows and the admin and asserts that no owned row and no user under the prefix is left.
 *
 * Rigidity contract: HARD assertions only (no soft expectation, no try-catch around an expectation). No expectation takes a password as its subject.
 */

// Every test signs in from scratch.
test.use({ storageState: { cookies: [], origins: [] } });

const MESSAGES = 'adminApp.questions';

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
    for (const category of OWNED) {
      const section = list.section(owned.categories[category.key]);
      await expect(list.heading(section)).toHaveText(category.name.en);
      await expect(section).toContainText(
        selectedMessageOf(MESSAGES, 'category.meta', {
          count: category.questions.length,
          type: messageOf(MESSAGES, `categoryTypes.${category.categoryType}`),
          status: draft
        })
      );
    }
    await expect(list.section(owned.categories['cat-empty'])).toContainText(messageOf(MESSAGES, 'category.empty'));

    const categoryA = list.section(owned.categories['cat-a']);
    const unready = list.row(categoryA, ownedQuestion('q-unready').name.en);
    await expect(await list.statusOf(unready)).toContainText(draft);
    const missing = staticSettings.supportedLocales.filter(({ code }) => !ownedQuestion('q-unready').name[code]);
    expect(missing.length).toBeGreaterThan(0);
    const reasons = fillMessage(messageOf(MESSAGES, 'readiness.nameMissing'), {
      languages: new Intl.ListFormat('en', { type: 'conjunction' }).format(missing.map(({ name }) => name))
    });
    await expect(list.readinessOf(unready, owned.questions['q-unready'])).toHaveText(
      fillMessage(messageOf(MESSAGES, 'readiness.notReady'), { reasons })
    );
    const ready = list.row(categoryA, ownedQuestion('q-ready').name.en);
    await expect(await list.statusOf(ready)).toContainText(draft);
    await expect(list.readinessOf(ready, owned.questions['q-ready'])).toHaveCount(0);
    const published = list.row(categoryA, ownedQuestion('q-published-1').name.en);
    await expect(await list.statusOf(published)).toContainText(messageOf(MESSAGES, 'status.hiddenByCategory'));

    const answered = await adminQuestions.baseAnsweredQuestion();
    const counts = await list.countsOf(list.row(list.section(answered.categoryId), answered.name));
    await expect(counts.candidates).toHaveText(String(answered.candidates));
    await expect(counts.organizations).toHaveText(String(answered.organizations));

    const totals = await adminQuestions.projectCounts();
    await expect(list.total()).toHaveText(
      selectedMessageOf(MESSAGES, 'list.total', { count: totals.questions, categories: totals.categories })
    );
  });

  test('filters: election, constituency, entity type, category type and status each narrow the list, the address keeps them, and Clear filters restores the whole list', async ({
    page,
    adminQuestions,
    adminQuestionsList: list
  }) => {
    await signInToAdminApp(page, persona);
    const { elections, constituencies } = await adminQuestions.scopeRows();
    const totals = await adminQuestions.projectCounts();
    const ownedCategoryIds = new Set(Object.values(owned.categories));
    const nameOf = (key: string) => ownedQuestion(key).name.en;
    const shown = (count: number) =>
      selectedMessageOf(MESSAGES, 'list.shown', { shown: count, total: totals.questions });

    /** Open the whole list, set one filter and apply it. */
    async function filterAlone(name: QuestionListFilter, value: string): Promise<void> {
      await list.goto();
      await list.expectLoaded();
      await list.filter(name, value);
      await list.apply({ [name]: value });
      await list.expectLoaded();
    }

    await filterAlone('election', elections[0]);
    await expect(list.rowsNamed(nameOf('q-scope-election'))).toHaveCount(0);
    await filterAlone('election', elections[1]);
    await expect(list.rowsNamed(nameOf('q-scope-election'))).toHaveCount(1);

    await filterAlone('constituency', constituencies[0]);
    await expect(list.rowsNamed(nameOf('q-scope-constituency'))).toHaveCount(1);
    await filterAlone('constituency', constituencies[1]);
    await expect(list.rowsNamed(nameOf('q-scope-constituency'))).toHaveCount(0);

    await filterAlone('entityType', 'organization');
    await expect(list.rowsNamed(nameOf('q-scope-party'))).toHaveCount(1);
    await filterAlone('entityType', 'candidate');
    await expect(list.rowsNamed(nameOf('q-scope-party'))).toHaveCount(0);

    await filterAlone('categoryType', 'info');
    expect((await list.sectionIds()).filter((id) => ownedCategoryIds.has(id))).toEqual([owned.categories['cat-info']]);
    await expect(list.total()).toHaveText(shown(totals.questionsByCategoryType.info));
    await page.reload();
    await list.expectQuery({ categoryType: 'info' });
    await list.expectLoaded();
    await expect(list.filterControl('categoryType')).toHaveValue('info');
    expect((await list.sectionIds()).filter((id) => ownedCategoryIds.has(id))).toEqual([owned.categories['cat-info']]);
    await expect(list.total()).toHaveText(shown(totals.questionsByCategoryType.info));
    await list.clear();
    await list.expectLoaded();
    await expect(list.total()).toHaveText(
      selectedMessageOf(MESSAGES, 'list.total', { count: totals.questions, categories: totals.categories })
    );

    const ownedDrafts = OWNED_QUESTIONS.filter((question) => question.draft).length;
    await filterAlone('status', 'draft');
    await expect(list.rowsNamed(nameOf('q-unready'))).toHaveCount(1);
    await expect(list.rowsNamed(nameOf('q-published-1'))).toHaveCount(0);
    await expect(list.total()).toHaveText(shown(ownedDrafts));
    await filterAlone('status', 'hidden');
    await expect(list.rowsNamed(nameOf('q-unready'))).toHaveCount(1);
    await expect(list.rowsNamed(nameOf('q-published-1'))).toHaveCount(1);
    await expect(list.total()).toHaveText(shown(OWNED_QUESTIONS.length));
    await filterAlone('status', 'visible');
    await expect(list.rowsNamed(nameOf('q-unready'))).toHaveCount(0);
    await expect(list.rowsNamed(nameOf('q-published-1'))).toHaveCount(0);
    await expect(list.total()).toHaveText(shown(totals.questions - OWNED_QUESTIONS.length));
  });

  test('publish: a draft question that is not ready shows why and its Publish button is disabled with that reason', async ({
    page,
    adminQuestionsList: list
  }) => {
    await signInToAdminApp(page, persona);
    await list.goto();
    await list.expectLoaded();

    const name = ownedQuestion('q-unready').name.en;
    const toggle = list.questionToggle(name);
    await expect(toggle).toHaveAccessibleName(messageOf(MESSAGES, 'publish.question'));
    await expect(toggle).toHaveAttribute('aria-disabled', 'true');
    await toggle.focus();
    await list.expectFocused(toggle);
    const readiness = list.readinessOf(list.rowsNamed(name), owned.questions['q-unready']);
    const reasonText = (await readiness.textContent())?.trim() ?? '';
    expect(reasonText.length).toBeGreaterThan(0);
    await expect(toggle).toHaveAccessibleDescription(`${reasonText} ${name}`);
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
    const toggle = list.questionToggle(name);
    await expect(toggle).toHaveAccessibleName(messageOf(MESSAGES, 'publish.question'));
    const element = await toggle.elementHandle();
    expect(element).not.toBeNull();

    await list.toggleQuestion(name);
    await expect(list.banner()).toContainText(
      fillMessage(messageOf(MESSAGES, 'publish.questionDoneHidden'), { question: name }),
      { timeout: TIMEOUTS.page }
    );
    await expect(await list.statusOf(list.rowsNamed(name))).toContainText(
      messageOf(MESSAGES, 'status.hiddenByCategory')
    );
    await expect(toggle).toHaveAccessibleName(messageOf(MESSAGES, 'unpublish.question'));
    await list.expectFocused(toggle);
    expect(await element!.evaluate((node) => node === document.activeElement)).toBe(true);
    expect(await adminQuestions.storedDraft(id)).toBe(false);

    await list.toggleQuestion(name);
    await expect(list.banner()).toContainText(
      fillMessage(messageOf(MESSAGES, 'unpublish.questionDone'), { question: name }),
      { timeout: TIMEOUTS.page }
    );
    await expect(await list.statusOf(list.rowsNamed(name))).toContainText(messageOf(MESSAGES, 'status.draft'));
    await expect(toggle).toHaveAccessibleName(messageOf(MESSAGES, 'publish.question'));
    await list.expectFocused(toggle);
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
    const toggle = list.categoryToggle(categoryId);
    await expect(toggle).toHaveAccessibleName(messageOf(MESSAGES, 'category.publish'));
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
    await list.expectFocused(toggle);
    await expect(toggle).toHaveAccessibleName(messageOf(MESSAGES, 'category.publish'));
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
    const toggle = list.categoryToggle(categoryId);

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
    await expect(section).toContainText(
      selectedMessageOf(MESSAGES, 'category.meta', {
        count: category.questions.length,
        type: messageOf(MESSAGES, `categoryTypes.${category.categoryType}`),
        status: messageOf(MESSAGES, 'status.visible')
      })
    );
    await expect(toggle).toHaveAccessibleName(messageOf(MESSAGES, 'category.unpublish'));
    await list.expectFocused(toggle);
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
    await expect(toggle).toHaveAccessibleName(messageOf(MESSAGES, 'category.publish'));
    await list.expectFocused(toggle);
    expect(await adminQuestions.storedDraft(categoryId)).toBe(true);
  });

  test('publish: with the Status filter set, a question that leaves the list moves focus to its category heading and the banner says so', async ({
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
    await list.expectFocused(list.heading(list.section(owned.categories['cat-a'])));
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
        await expect(list.categoryToggle(categoryId)).toHaveAccessibleName(messageOf(MESSAGES, 'category.unpublish'));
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
      name: 'admin-questions-list-states',
      routeId: 'AdminAppQuestions',
      contentTestId: LIST_TEST_IDS.total,
      open: (page) => signInToAdminApp(page, persona),
      reach: (page) => createAdminQuestionsList(page).goto(),
      proveReach: async (page) => {
        const list = createAdminQuestionsList(page);
        const categoryA = list.section(owned.categories['cat-a']);
        await expect(categoryA).toBeVisible({ timeout: TIMEOUTS.slowPage });
        const unready = list.row(categoryA, ownedQuestion('q-unready').name.en);
        await expect(list.readinessOf(unready, owned.questions['q-unready'])).toBeVisible();
      }
    },
    test
  );
});
