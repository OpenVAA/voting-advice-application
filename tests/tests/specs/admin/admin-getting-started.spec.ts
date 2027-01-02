import { staticSettings } from '@openvaa/app-shared';
import { expect, test } from '@playwright/test';
import { openAdminPage } from '../../fixtures/admin/adminCollection.fixture';
import { signInToAdminApp } from '../../fixtures/admin/adminContestants.fixture';
import { fillLocalizedField, pickOption } from '../../fixtures/admin/adminKit.fixture';
import { checkState } from '../../fixtures/admin/adminPageState.fixture';
import { createAdminExportDialog, createAdminImportDialog } from '../../fixtures/admin/adminQuestionImport';
import { TIMEOUTS } from '../../helpers';
import { inEveryLocale } from '../../utils/adminQuestionsData';
import {
  ADMIN_GETTING_STARTED_ADDRESS_PREFIX,
  freshInvitationAddress,
  freshPassword
} from '../../utils/invitationConstants';
import { messageOf } from '../../utils/messages';
import { SupabaseAdminClient } from '../../utils/supabaseAdminClient';
import type { Locator, Page, TestInfo } from '@playwright/test';
import type { Persona } from '../../fixtures/admin/adminContestants.fixture';
import type { ImportFile } from '../../fixtures/admin/adminQuestionImport';

/**
 * # A project set up on the list of getting started and filled from its workbook
 *
 * The suite's project is emptied, and one admin answers the setup's steps on the list of getting started, fills the project from a file and moves it through the workbook. The tests are the steps of that one walk and run in order.
 *
 * - The list before anything is saved, a refused step, each answered step and the list after the setup are scanned with axe in both themes and checked at 320 px.
 * - While the setup waits, Home keeps the other pages closed and says why.
 * - Each step is saved on its own and only after those before it, and makes its rows at once.
 * - Who answers the questions is asked after the setup, needs an answer with a way to register, and is stored as the settings of the Contestant App, which stays as open as it was.
 * - A step saved again replaces the earlier constituency groups, and an election keeps its row when the one before it is removed.
 * - A step whose end only the reader can judge is marked as completed by hand.
 * - The project is filled from a JSON project file, and its workbook then imports as nothing to change.
 * - The same workbook, imported into the project emptied again, makes every row anew, each constituency in the group its column names.
 * - With content of its own the project's setup is not answered on the list.
 *
 * It replaces everything in the suite's project, so it runs after every other project of the suite. `afterAll` empties the project again, gives it back every language, opens it and removes the spec's admin.
 */

test.use({ storageState: { cookies: [], origins: [] } });
test.describe.configure({ mode: 'serial' });

const ELECTION = 'Archipelago council election';
const PARISH_ELECTION = 'Parish election';
const GROUP = 'Islands';
const SHAPE = 'organization_list_and_independents';
/** The languages of the pool beside English, by the names the list shows. */
const OTHER_LANGUAGES = staticSettings.supportedLocales
  .filter(({ code }) => code !== 'en')
  .map(({ code }) => new Intl.DisplayNames('en', { type: 'language' }).of(code)!);
const ISLANDS = ['east-island', 'west-island'] as const;
const TABLES = ['elections', 'constituency_groups', 'constituencies', 'question_categories', 'questions'] as const;

const svc = new SupabaseAdminClient();
let persona: Persona;
let workbook: ImportFile;

test.beforeAll(async () => {
  await svc.removeUsersByEmailPrefix(ADMIN_GETTING_STARTED_ADDRESS_PREFIX);
  await svc.emptyOwnProject();
  persona = { email: freshInvitationAddress(ADMIN_GETTING_STARTED_ADDRESS_PREFIX), password: freshPassword() };
  await svc.forceRegisterAdmin(persona.email, persona.password);
});

test.afterAll(async () => {
  await svc.emptyOwnProject();
  await svc.setProjectLocales(null, 'en');
  await svc.ensureProject();
  await svc.removeUsersByEmailPrefix(ADMIN_GETTING_STARTED_ADDRESS_PREFIX);
  expect(await svc.countUsersByEmailPrefix(ADMIN_GETTING_STARTED_ADDRESS_PREFIX)).toBe(0);
});

async function externalIdsOf(table: string): Promise<Array<unknown>> {
  return (await svc.rowsOf(table)).map(({ external_id: id }) => id).sort();
}

/** What a workbook carries of every row, by table and external id. */
async function contentOfProject(): Promise<Record<string, unknown>> {
  const content: Record<string, unknown> = {};
  for (const table of TABLES)
    content[table] = Object.fromEntries(
      (await svc.rowsOf(table)).map(({ external_id: id, name, type }) => [id, { name, type }])
    );
  return content;
}

/** Fill a localized field of the setup in every language of the project. */
async function fillNames(page: Page, prefix: string, text: string): Promise<void> {
  await fillLocalizedField(page, prefix, inEveryLocale(text));
}

/** Open the list of getting started and wait for its steps. */
async function openList(page: Page): Promise<void> {
  await openAdminPage(page, 'AdminAppGettingStarted');
  await expect(page.getByTestId('getting-started-count')).toBeVisible({ timeout: TIMEOUTS.slowPage });
}

/** A step's card. */
function stepOf(page: Page, step: string): Locator {
  return page.getByTestId(`getting-started-step-${step}`);
}

/** Show a step's contents, when the card is folded. */
async function unfold(page: Page, step: string): Promise<void> {
  const toggle = page.getByTestId(`getting-started-step-${step}-toggle`);
  if ((await toggle.getAttribute('aria-expanded')) !== 'true') await toggle.click();
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
}

/** Save a step of the setup and wait until the list shows it done and has moved on. */
async function saveStep(page: Page, step: string): Promise<void> {
  await page.getByTestId(`admin-setup-${step}-save`).click();
  await expect(page.getByTestId(`admin-setup-${step}-form`)).toHaveCount(0, { timeout: TIMEOUTS.slowPage });
  await expect(stepOf(page, step)).toHaveAttribute('data-done', 'true');
}

/** Scan the list as it is, with `reach` bringing the dark twin to the same state. */
async function checkList(
  page: Page,
  testInfo: TestInfo,
  name: string,
  contentTestId: string,
  reach: (page: Page) => Promise<void> = async () => {}
): Promise<void> {
  await checkState(
    page,
    {
      name,
      routeId: 'AdminAppGettingStarted',
      contentTestId,
      reach: async (reached) => {
        await expect(reached.getByTestId('getting-started-count')).toBeVisible({ timeout: TIMEOUTS.slowPage });
        await reach(reached);
      }
    },
    testInfo
  );
}

/** Import a file on the whole-project page and wait for its result. */
function createProjectImport(page: Page) {
  return createAdminImportDialog(page, {
    open: 'admin-project-file-import',
    dialog: 'admin-project-file-import-dialog'
  });
}

async function importFile(page: Page, file: ImportFile): Promise<void> {
  await openAdminPage(page, 'AdminAppProjectFile');
  const importer = createProjectImport(page);
  await importer.open();
  await importer.choose(file);
  await importer.check();
  await importer.commit();
  await importer.close();
}

test('an empty project waits for its setup, whose steps are saved in order', async ({ page }, testInfo) => {
  await signInToAdminApp(page, persona);
  await expect(page.getByTestId('admin-home-pending')).toBeVisible({ timeout: TIMEOUTS.slowPage });
  await expect(
    page.getByRole('button', { name: messageOf('adminApp.questions', 'title'), exact: true })
  ).toHaveAttribute('aria-disabled', 'true');
  await checkState(
    page,
    { name: 'admin-home-pending', routeId: 'AdminAppHome', contentTestId: 'admin-home-pending' },
    testInfo
  );

  await page.getByTestId('admin-home-start').click();
  await expect(page.getByTestId('admin-setup-languages-form')).toBeVisible({ timeout: TIMEOUTS.slowPage });
  await expect(stepOf(page, 'languages')).toHaveAttribute('aria-current', 'step');
  await expect(page.getByTestId('getting-started-import')).toBeVisible();
  await expect(page.getByTestId('admin-setup-elections-form')).toHaveCount(0);

  const waits = async (reached: Page) => {
    await unfold(reached, 'elections');
    await expect(reached.getByTestId('getting-started-step-elections-waits')).toBeVisible();
  };
  await waits(page);
  await checkList(page, testInfo, 'getting-started-new', 'admin-setup-languages-form', waits);
  expect(await svc.rowsOf('elections')).toEqual([]);
});

test('the languages are chosen from a list and saved on their own', async ({ page }, testInfo) => {
  await signInToAdminApp(page, persona);
  await openList(page);
  const choose = async (reached: Page) => {
    for (const language of OTHER_LANGUAGES)
      await pickOption(reached, reached.getByTestId('admin-setup-locales'), language);
    await expect(reached.getByTestId('admin-setup-locales-default-en')).toBeChecked();
  };
  await choose(page);
  await checkList(page, testInfo, 'getting-started-languages', 'admin-setup-locales-default-fi', choose);

  await saveStep(page, 'languages');
  await expect(page.getByTestId('getting-started-saved')).toBeVisible();
  await expect(page).not.toHaveURL(/saved/);
  await expect(stepOf(page, 'elections')).toHaveAttribute('aria-current', 'step');
  await expect(page.getByTestId('admin-setup-elections-form')).toBeVisible();
});

test('a step asks for what is missing, and the setup makes the election and its group', async ({ page }, testInfo) => {
  await signInToAdminApp(page, persona);
  await openList(page);
  const refuse = async (reached: Page) => {
    await reached.getByTestId('admin-setup-elections-save').click();
    await expect(reached.getByTestId('admin-setup-election-0-name-en')).toBeFocused();
  };
  await refuse(page);
  await checkList(page, testInfo, 'getting-started-elections-refused', 'admin-setup-elections-form', refuse);
  expect(await svc.rowsOf('elections'), 'a refused step writes nothing').toEqual([]);

  await fillNames(page, 'admin-setup-election-0-name', ELECTION);
  await page.getByTestId(`admin-setup-shape-0-${SHAPE}`).check();
  await saveStep(page, 'elections');
  await expect(page.getByTestId('getting-started-step-constituencies-toggle')).toBeFocused();
  expect(await svc.rowsOf('elections')).toMatchObject([{ name: inEveryLocale(ELECTION), nomination_shape: SHAPE }]);
  expect(await svc.rowsOf('constituency_groups')).toEqual([]);

  const arrange = async (reached: Page) => {
    await reached.getByTestId('admin-setup-arrangement-shared').check();
    await fillNames(reached, 'admin-setup-group-districts', GROUP);
  };
  await arrange(page);
  await checkList(page, testInfo, 'getting-started-constituencies', 'admin-setup-group-districts-en', arrange);
  await saveStep(page, 'constituencies');
  await expect(page.getByTestId('getting-started-step-registration-toggle')).toBeFocused();
  await expect(page.getByTestId('getting-started-import')).toBeVisible();
  expect(await svc.rowsOf('constituency_groups')).toMatchObject([{ name: inEveryLocale(GROUP) }]);
  await checkList(page, testInfo, 'getting-started-set-up', 'getting-started-count');

  await unfold(page, 'look');
  const mark = page.getByTestId('getting-started-step-look-mark');
  await mark.check();
  await expect(stepOf(page, 'look')).toHaveAttribute('data-done', 'true');
  await unfold(page, 'look');
  await mark.uncheck();
  await expect(stepOf(page, 'look')).toHaveAttribute('data-done', 'false');

  await openAdminPage(page, 'AdminAppHome');
  await expect(page.getByTestId('admin-home-start')).toBeVisible({ timeout: TIMEOUTS.slowPage });
  await expect(page.getByTestId('admin-home-pending')).toHaveCount(0);
});

test('who answers the questions is saved as the settings of the Contestant App', async ({ page }, testInfo) => {
  await signInToAdminApp(page, persona);
  await openList(page);
  await expect(stepOf(page, 'registration')).toHaveAttribute('aria-current', 'step');
  const refuse = async (reached: Page) => {
    await reached.getByTestId('admin-setup-registration-candidate').check();
    await reached.getByTestId('admin-setup-registration-save').click();
    await expect(reached.getByTestId('admin-setup-registration-candidate-error')).toBeVisible();
  };
  await refuse(page);
  await checkList(page, testInfo, 'getting-started-registration-refused', 'admin-setup-registration-form', refuse);
  expect(await svc.requireAppSettings(), 'a refused step writes nothing').not.toHaveProperty('contestantApp');

  await page.getByTestId('admin-setup-registration-candidate-email').check();
  await saveStep(page, 'registration');
  await expect(page.getByTestId('getting-started-step-constituencyList-toggle')).toBeFocused();
  const settings = await svc.requireAppSettings();
  expect(settings).toMatchObject({
    contestantApp: { servedEntityTypes: { candidate: { registrationModes: ['email'] } } }
  });
  expect(settings, 'the opening of the Contestant App is left as it was').not.toHaveProperty('access.contestantApp');

  await unfold(page, 'answers');
  await page.getByTestId('getting-started-show-registration').click();
  await expect(page.getByTestId('getting-started-step-registration-toggle')).toBeFocused();
  await expect(page.getByTestId('admin-setup-registration-candidate-email')).toBeChecked();
});

test('a step saved again replaces what it made, and keeps the election that stays', async ({ page }) => {
  await signInToAdminApp(page, persona);
  await openList(page);
  await unfold(page, 'elections');
  await page.getByTestId('admin-setup-election-add').click();
  await fillNames(page, 'admin-setup-election-1-name', PARISH_ELECTION);
  await saveStep(page, 'elections');
  await expect(page.getByTestId('getting-started-saved')).toBeVisible();

  await unfold(page, 'constituencies');
  await page.getByTestId('admin-setup-arrangement-separate').check();
  await fillNames(page, 'admin-setup-group-districts-1', GROUP);
  await fillNames(page, 'admin-setup-group-districts-2', 'Parishes');
  await saveStep(page, 'constituencies');
  expect(await externalIdsOf('constituency_groups')).toEqual(['districts-1', 'districts-2']);
  const kept = (await svc.rowsOf('elections')).find(({ external_id: id }) => id === 'election-2');

  await unfold(page, 'elections');
  await page.getByTestId('admin-setup-election-0-remove').click();
  await page.getByTestId('admin-setup-elections-save').click();
  // One election is not held in groups of its own, so the arrangement is asked again.
  await expect(stepOf(page, 'constituencies')).toHaveAttribute('aria-current', 'step', {
    timeout: TIMEOUTS.slowPage
  });
  await page.getByTestId('admin-setup-arrangement-shared').check();
  await fillNames(page, 'admin-setup-group-districts', GROUP);
  await saveStep(page, 'constituencies');
  expect(await svc.rowsOf('elections')).toMatchObject([{ id: kept!.id, name: inEveryLocale(PARISH_ELECTION) }]);
  expect(await externalIdsOf('constituency_groups')).toEqual(['districts']);
});

test('the project is filled from a file, and its workbook imports as nothing to change', async ({ page }) => {
  const [{ external_id: group }] = await svc.rowsOf('constituency_groups');
  const document = {
    format: 'openvaa-project',
    version: 1,
    constituencies: ISLANDS.map((id) => ({ external_id: id, name: inEveryLocale(id) })),
    constituency_groups: [{ external_id: group, constituencies: ISLANDS }],
    question_categories: [{ external_id: 'sea', name: inEveryLocale('Sea'), category_type: 'opinion', draft: false }],
    questions: [
      {
        external_id: 'ferry',
        type: 'singleChoiceOrdinal',
        category: 'sea',
        name: inEveryLocale('The ferry should be free.'),
        draft: false,
        choices: ['Disagree', 'Agree'].map((label, index) => ({
          id: String(index + 1),
          label: inEveryLocale(label),
          normalizableValue: index + 1
        }))
      }
    ]
  };
  await signInToAdminApp(page, persona);
  await importFile(page, {
    name: 'project.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(document))
  });
  expect(await svc.rowsOf('constituencies')).toHaveLength(ISLANDS.length);

  await openAdminPage(page, 'AdminAppProjectFile');
  const exporter = createAdminExportDialog(page, {
    open: 'admin-project-file-export',
    dialog: 'admin-project-file-export-dialog'
  });
  await exporter.open();
  await exporter.expectDefaultFormat('xlsx');
  const { fileName, bytes } = await exporter.download();
  expect(fileName).toMatch(/\.xlsx$/);
  workbook = {
    name: fileName,
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    buffer: bytes
  };

  const importer = createProjectImport(page);
  await importer.open();
  await importer.choose(workbook);
  await importer.check();
  await expect(importer.noChanges()).toBeVisible();
});

test('the workbook makes the whole project anew in an empty one', async ({ page }) => {
  const before = await contentOfProject();
  await svc.emptyOwnProject();
  await signInToAdminApp(page, persona);
  await importFile(page, workbook);

  expect(await contentOfProject()).toEqual(before);
  const importer = createProjectImport(page);
  await importer.open();
  await importer.choose(workbook);
  await importer.check();
  await expect(importer.noChanges(), 'the links of the workbook were made too').toBeVisible();
});

test('a project with content of its own answers the setup on its own pages', async ({ page }) => {
  await signInToAdminApp(page, persona);
  await openAdminPage(page, 'AdminAppGettingStarted');
  await expect(page).toHaveURL(/\/getting-started$/);
  await expect(page.getByTestId('getting-started-count')).toBeVisible({ timeout: TIMEOUTS.slowPage });
  await expect(page.getByTestId('getting-started-import')).toHaveCount(0);
  await unfold(page, 'elections');
  await expect(page.getByTestId('admin-setup-elections-form')).toHaveCount(0);
  await expect(
    stepOf(page, 'elections').getByRole('link', { name: messageOf('adminApp.structure', 'elections.title') })
  ).toBeVisible();
});
