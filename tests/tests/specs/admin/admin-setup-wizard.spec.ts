import { expect, test } from '@playwright/test';
import { openAdminPage } from '../../fixtures/admin/adminCollection.fixture';
import { signInToAdminApp } from '../../fixtures/admin/adminContestants.fixture';
import { createAdminExportDialog, createAdminImportDialog } from '../../fixtures/admin/adminQuestionImport';
import { TIMEOUTS } from '../../helpers';
import { textsFor } from '../../utils/adminQuestionsData';
import { assertAxeScan } from '../../utils/axeScan';
import {
  ADMIN_SETUP_WIZARD_ADDRESS_PREFIX,
  freshInvitationAddress,
  freshPassword
} from '../../utils/invitationConstants';
import { SupabaseAdminClient } from '../../utils/supabaseAdminClient';
import { toScanEntry } from '../../utils/themedAxeScans';
import type { Page, TestInfo } from '@playwright/test';
import type { Persona } from '../../fixtures/admin/adminContestants.fixture';
import type { ImportFile } from '../../fixtures/admin/adminQuestionImport';

/**
 * # A project set up by the wizard and filled from its workbook
 *
 * The suite's project is emptied, and one admin answers the setup wizard, fills the project from a file and moves it through the workbook. The tests are the steps of that one walk and run in order.
 *
 * - The wizard refuses a step with a missing answer, and at the end makes the election and its constituency group.
 * - The project is filled from a JSON project file, and its workbook then imports as nothing to change.
 * - The same workbook, imported into the project emptied again, makes every row anew, each constituency in the group its column names.
 * - With content of its own the project has no wizard.
 *
 * It replaces everything in the suite's project, so it runs after every other project of the suite. `afterAll` empties the project again, gives it back every language, opens it and removes the spec's admin.
 */

test.use({ storageState: { cookies: [], origins: [] } });
test.describe.configure({ mode: 'serial' });

const ELECTION = 'Archipelago council election';
const GROUP = 'Islands';
const ISLANDS = ['east-island', 'west-island'] as const;
const TABLES = ['elections', 'constituency_groups', 'constituencies', 'question_categories', 'questions'] as const;

const svc = new SupabaseAdminClient();
let persona: Persona;
let workbook: ImportFile;

test.beforeAll(async () => {
  await svc.removeUsersByEmailPrefix(ADMIN_SETUP_WIZARD_ADDRESS_PREFIX);
  await svc.emptyOwnProject();
  persona = { email: freshInvitationAddress(ADMIN_SETUP_WIZARD_ADDRESS_PREFIX), password: freshPassword() };
  await svc.forceRegisterAdmin(persona.email, persona.password);
});

test.afterAll(async () => {
  await svc.emptyOwnProject();
  await svc.setProjectLocales(null, 'en');
  await svc.ensureProject();
  await svc.removeUsersByEmailPrefix(ADMIN_SETUP_WIZARD_ADDRESS_PREFIX);
  expect(await svc.countUsersByEmailPrefix(ADMIN_SETUP_WIZARD_ADDRESS_PREFIX)).toBe(0);
});

/** The names a translated field takes in every language of the project. */
function inEveryLocale(text: string): Record<string, string> {
  return textsFor((code) => (code === 'en' ? text : `${text} (${code})`));
}

/** The stored rows of a table, as the service role reads them. */
async function rowsOf(table: string): Promise<Array<Record<string, unknown>>> {
  const { data, cause } = await svc.findData(table, {});
  if (!data) throw new Error(`admin-setup-wizard: reading ${table} failed: ${cause}`);
  return data;
}

/** What a workbook carries of every row, by table and external id. */
async function contentOfProject(): Promise<Record<string, unknown>> {
  const content: Record<string, unknown> = {};
  for (const table of TABLES)
    content[table] = Object.fromEntries(
      (await rowsOf(table)).map(({ external_id: id, name, type }) => [id, { name, type }])
    );
  return content;
}

/** Fill a localized field of the wizard in every language of the project. */
async function fillNames(page: Page, prefix: string, text: string): Promise<void> {
  for (const [code, value] of Object.entries(inEveryLocale(text)))
    await page.getByTestId(`${prefix}-${code}`).fill(value);
}

/** Go to the wizard's next step and wait for its heading, which takes the focus. */
async function nextStep(page: Page): Promise<void> {
  const heading = page.getByTestId('admin-setup-heading');
  const before = await heading.textContent();
  await page.getByTestId('admin-setup-next').click();
  await expect(heading).not.toHaveText(before ?? '');
  await expect(heading).toBeFocused();
}

/** The import dialog of the whole-project page. */
function createProjectImport(page: Page) {
  return createAdminImportDialog(page, {
    open: 'admin-project-file-import',
    dialog: 'admin-project-file-import-dialog'
  });
}

/** Import a file on the whole-project page and wait for its result. */
async function importFile(page: Page, file: ImportFile): Promise<void> {
  await openAdminPage(page, 'AdminAppProjectFile');
  const importer = createProjectImport(page);
  await importer.open();
  await importer.choose(file);
  await importer.check();
  await importer.commit();
  await importer.close();
}

/** Scan the page as it is. */
async function scan(page: Page, name: string, contentTestId: string, testInfo: TestInfo): Promise<void> {
  const entry = {
    name,
    routeId: 'AdminAppSetup' as const,
    contentTestId,
    reach: async () => {},
    proveReach: async () => {
      await expect(page.getByTestId(contentTestId)).toBeVisible();
    }
  };
  await assertAxeScan(page, toScanEntry(entry, name, false), testInfo, name);
}

test('the wizard asks for what is missing and sets the project up', async ({ page }, testInfo) => {
  await signInToAdminApp(page, persona);
  await page.getByTestId('admin-home-setup').getByRole('link').click();
  await expect(page.getByTestId('admin-setup-form')).toBeVisible({ timeout: TIMEOUTS.slowPage });
  // Only the project's default language is chosen at first.
  for (const checkbox of await page.getByTestId('admin-setup-form').getByRole('checkbox').all()) await checkbox.check();
  await nextStep(page);

  await page.getByTestId('admin-setup-next').click();
  await expect(page.getByTestId('admin-setup-errors')).toBeVisible();
  await scan(page, 'admin-setup-errors', 'admin-setup-errors', testInfo);
  await fillNames(page, 'admin-setup-election-0-name', ELECTION);
  await nextStep(page);

  await page.getByTestId('admin-setup-shape-0-organization_list_and_independents').check();
  await nextStep(page);

  await page.getByTestId('admin-setup-area-shared').check();
  await fillNames(page, 'admin-setup-group-districts', GROUP);
  await nextStep(page);

  await page.getByTestId('admin-setup-registration-candidate').check();
  await page.getByTestId('admin-setup-registration-candidate-email').check();
  await nextStep(page);

  await expect(page.getByTestId('admin-setup-summary')).toContainText(ELECTION);
  await expect(page.getByTestId('admin-setup-summary')).toContainText(GROUP);
  await scan(page, 'admin-setup-summary', 'admin-setup-summary', testInfo);
  expect(await rowsOf('elections'), 'nothing is written before the last step').toEqual([]);
  await page.getByTestId('admin-setup-next').click();
  await expect(page.getByTestId('admin-setup-workbook')).toBeVisible({ timeout: TIMEOUTS.slowPage });
  await scan(page, 'admin-setup-done', 'admin-setup-workbook', testInfo);

  expect(await rowsOf('elections')).toMatchObject([
    { name: inEveryLocale(ELECTION), nomination_shape: 'organization_list_and_independents' }
  ]);
  expect(await rowsOf('constituency_groups')).toMatchObject([{ name: inEveryLocale(GROUP) }]);
});

test('the project is filled from a file, and its workbook imports as nothing to change', async ({ page }) => {
  const [{ external_id: group }] = await rowsOf('constituency_groups');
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
  expect(await rowsOf('constituencies')).toHaveLength(ISLANDS.length);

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

test('a project with content of its own has no wizard', async ({ page }) => {
  await signInToAdminApp(page, persona);
  await openAdminPage(page, 'AdminAppSetup');
  await expect(page.getByTestId('admin-setup-closed')).toBeVisible({ timeout: TIMEOUTS.slowPage });
  await expect(page.getByTestId('admin-setup-form')).toHaveCount(0);
});
