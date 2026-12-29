import { expect, test } from '@playwright/test';
import { openAdminPage } from '../../fixtures/admin/adminCollection.fixture';
import { signInToAdminApp } from '../../fixtures/admin/adminContestants.fixture';
import { fillLocalizedField } from '../../fixtures/admin/adminKit.fixture';
import { checkState, reachAndCheck } from '../../fixtures/admin/adminPageState.fixture';
import { createAdminExportDialog, createAdminImportDialog } from '../../fixtures/admin/adminQuestionImport';
import { TIMEOUTS } from '../../helpers';
import { inEveryLocale } from '../../utils/adminQuestionsData';
import { buildRoute } from '../../utils/buildRoute';
import {
  ADMIN_SETUP_WIZARD_ADDRESS_PREFIX,
  freshInvitationAddress,
  freshPassword
} from '../../utils/invitationConstants';
import { SupabaseAdminClient } from '../../utils/supabaseAdminClient';
import type { Page } from '@playwright/test';
import type { Persona } from '../../fixtures/admin/adminContestants.fixture';
import type { ReachedState } from '../../fixtures/admin/adminPageState.fixture';
import type { ImportFile } from '../../fixtures/admin/adminQuestionImport';

/**
 * # A project set up by the wizard and filled from its workbook
 *
 * The suite's project is emptied, and one admin answers the setup wizard, fills the project from a file and moves it through the workbook. The tests are the steps of that one walk and run in order.
 *
 * - Every step of the wizard, its errors and the page after the setup are scanned with axe in both themes and checked at 320 px.
 * - The wizard refuses a step with a missing answer, and at the end makes the election and its constituency group.
 * - Taken again, the wizard replaces the earlier constituency groups, and an election keeps its row when the one before it is removed.
 * - The project is filled from a JSON project file, and its workbook then imports as nothing to change.
 * - The same workbook, imported into the project emptied again, makes every row anew, each constituency in the group its column names.
 * - With content of its own the project has no wizard.
 *
 * It replaces everything in the suite's project, so it runs after every other project of the suite. `afterAll` empties the project again, gives it back every language, opens it and removes the spec's admin.
 */

test.use({ storageState: { cookies: [], origins: [] } });
test.describe.configure({ mode: 'serial' });

const ELECTION = 'Archipelago council election';
const PARISH_ELECTION = 'Parish election';
const GROUP = 'Islands';
const CONTROLLER = 'Archipelago Election Office';
const PRIVACY_ADDRESS = 'privacy@example.org';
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

/** Fill a localized field of the wizard in every language of the project. */
async function fillNames(page: Page, prefix: string, text: string): Promise<void> {
  await fillLocalizedField(page, prefix, inEveryLocale(text));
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

/** A step of the wizard that asks something. */
interface WizardStep {
  readonly name: string;
  /** An element of the step that is shown once it is answered. */
  readonly contentTestId: string;
  readonly answer: (page: Page) => Promise<void>;
}

/** The first step. Only the project's default language is chosen at first. */
const LANGUAGES_STEP: WizardStep = {
  name: 'admin-setup-languages',
  contentTestId: 'admin-setting-default_locale',
  answer: async (page) => {
    for (const checkbox of await page.getByTestId('admin-setup-form').getByRole('checkbox').all())
      await checkbox.check();
  }
};

const LATER_STEPS: ReadonlyArray<WizardStep> = [
  {
    name: 'admin-setup-elections',
    contentTestId: 'admin-setup-election-0-name-en',
    answer: (page) => fillNames(page, 'admin-setup-election-0-name', ELECTION)
  },
  {
    name: 'admin-setup-types',
    contentTestId: 'admin-setup-shape-0-organization_list_and_independents',
    answer: (page) => page.getByTestId('admin-setup-shape-0-organization_list_and_independents').check()
  },
  {
    name: 'admin-setup-constituencies',
    contentTestId: 'admin-setup-group-districts-en',
    answer: async (page) => {
      await page.getByTestId('admin-setup-arrangement-shared').check();
      await fillNames(page, 'admin-setup-group-districts', GROUP);
    }
  },
  {
    name: 'admin-setup-registration',
    contentTestId: 'admin-setup-registration-candidate-email',
    answer: async (page) => {
      await page.getByTestId('admin-setup-registration-candidate').check();
      await page.getByTestId('admin-setup-registration-candidate-email').check();
    }
  },
  {
    name: 'admin-setup-privacy',
    contentTestId: 'admin-setting-privacy.contactEmail',
    answer: async (page) => {
      await page.getByTestId('admin-setting-privacy.controllerName').fill(CONTROLLER);
      await page.getByTestId('admin-setting-privacy.contactEmail').fill(PRIVACY_ADDRESS);
    }
  }
];

const STEPS = [LANGUAGES_STEP, ...LATER_STEPS];

/** Answer steps of the wizard, going on from each. */
async function answerSteps(page: Page, steps: ReadonlyArray<WizardStep>): Promise<void> {
  for (const { answer } of steps) {
    await answer(page);
    await nextStep(page);
  }
}

/** Open the wizard and answer its first `count` steps. */
async function openWizardAfter(page: Page, count: number): Promise<void> {
  await openAdminPage(page, 'AdminAppSetup');
  await expect(page.getByTestId('admin-setup-form')).toBeVisible({ timeout: TIMEOUTS.slowPage });
  await answerSteps(page, STEPS.slice(0, count));
}

/** Continue from the elections step without a name. */
async function refuseElections(page: Page): Promise<void> {
  await page.getByTestId('admin-setup-next').click();
  await expect(page.getByTestId('admin-setup-errors')).toBeVisible();
}

/** Wait for the page after a setup, once it has taken `created` out of its address. */
async function expectSetUp(page: Page): Promise<void> {
  await expect(page.getByTestId('admin-setup-workbook')).toBeVisible({ timeout: TIMEOUTS.slowPage });
  await expect(page.getByTestId('admin-setup-next-privacy')).toHaveAttribute('href', /\/settings\/privacy$/);
  await expect(page).not.toHaveURL(/created/);
}

/** The states of the wizard before it saves anything: each step answered, a refused step, and the summary. */
const WIZARD_STATES: ReadonlyArray<ReachedState> = [
  ...STEPS.map(({ name, contentTestId, answer }, index) => ({
    name,
    routeId: 'AdminAppSetup' as const,
    contentTestId,
    reach: async (page: Page) => {
      await openWizardAfter(page, index);
      await answer(page);
    }
  })),
  {
    name: 'admin-setup-errors',
    routeId: 'AdminAppSetup',
    contentTestId: 'admin-setup-errors',
    reach: async (page) => {
      await openWizardAfter(page, 1);
      await refuseElections(page);
    }
  },
  {
    name: 'admin-setup-summary',
    routeId: 'AdminAppSetup',
    contentTestId: 'admin-setup-summary',
    reach: (page) => openWizardAfter(page, STEPS.length)
  }
];

for (const state of WIZARD_STATES)
  test(`axe accessibility scan and 320 px — ${state.name}`, async ({ page }, testInfo) => {
    await signInToAdminApp(page, persona);
    await reachAndCheck(page, state, testInfo);
    expect(await svc.rowsOf('elections'), 'nothing is written before the last step').toEqual([]);
  });

test('the wizard asks for what is missing and sets the project up', async ({ page }, testInfo) => {
  await signInToAdminApp(page, persona);
  await page.getByTestId('admin-home-setup').getByRole('link').click();
  await expect(page.getByTestId('admin-setup-form')).toBeVisible({ timeout: TIMEOUTS.slowPage });
  await answerSteps(page, [LANGUAGES_STEP]);
  await refuseElections(page);
  await answerSteps(page, LATER_STEPS);

  await expect(page.getByTestId('admin-setup-summary')).toContainText(ELECTION);
  await expect(page.getByTestId('admin-setup-summary')).toContainText(GROUP);
  expect(await svc.rowsOf('elections'), 'nothing is written before the last step').toEqual([]);
  await page.getByTestId('admin-setup-next').click();
  await expectSetUp(page);
  await checkState(
    page,
    {
      name: 'admin-setup-done',
      routeId: 'AdminAppSetup',
      contentTestId: 'admin-setup-workbook',
      // The page's own address opens the wizard again.
      reach: async (reached) => {
        await reached.goto(`${buildRoute({ route: 'AdminAppSetup', locale: 'en' })}?created`, {
          waitUntil: 'domcontentloaded'
        });
        await expectSetUp(reached);
      }
    },
    testInfo
  );

  expect(await svc.rowsOf('elections')).toMatchObject([
    { name: inEveryLocale(ELECTION), nomination_shape: 'organization_list_and_independents' }
  ]);
  expect(await svc.rowsOf('constituency_groups')).toMatchObject([{ name: inEveryLocale(GROUP) }]);
  expect((await svc.getAppSettings())?.privacy).toMatchObject({
    controllerName: CONTROLLER,
    contactEmail: PRIVACY_ADDRESS
  });
});

test('the wizard taken again replaces what it made, and keeps the election that stays', async ({ page }) => {
  await signInToAdminApp(page, persona);
  await openAdminPage(page, 'AdminAppSetup');
  await expect(page.getByTestId('admin-setup-form')).toBeVisible({ timeout: TIMEOUTS.slowPage });
  await nextStep(page);
  await page.getByTestId('admin-setup-election-add').click();
  await fillNames(page, 'admin-setup-election-1-name', PARISH_ELECTION);
  await nextStep(page);
  await nextStep(page);
  await page.getByTestId('admin-setup-arrangement-separate').check();
  await fillNames(page, 'admin-setup-group-districts-1', GROUP);
  await fillNames(page, 'admin-setup-group-districts-2', 'Parishes');
  await nextStep(page);
  await nextStep(page);
  await nextStep(page);
  await page.getByTestId('admin-setup-next').click();
  await expect(page.getByTestId('admin-setup-workbook')).toBeVisible({ timeout: TIMEOUTS.slowPage });
  expect(await externalIdsOf('constituency_groups')).toEqual(['districts-1', 'districts-2']);
  const kept = (await svc.rowsOf('elections')).find(({ external_id: id }) => id === 'election-2');

  await page.getByTestId('admin-setup-change').click();
  await nextStep(page);
  await page.getByTestId('admin-setup-election-0-remove').click();
  await nextStep(page);
  await nextStep(page);
  await page.getByTestId('admin-setup-arrangement-shared').check();
  await fillNames(page, 'admin-setup-group-districts', GROUP);
  await nextStep(page);
  await nextStep(page);
  await expect(page.getByTestId('admin-setting-privacy.controllerName')).toHaveValue(CONTROLLER);
  await nextStep(page);
  await page.getByTestId('admin-setup-next').click();
  await expect(page.getByTestId('admin-setup-workbook')).toBeVisible({ timeout: TIMEOUTS.slowPage });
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

test('a project with content of its own has no wizard', async ({ page }) => {
  await signInToAdminApp(page, persona);
  await openAdminPage(page, 'AdminAppSetup');
  await expect(page.getByTestId('admin-setup-closed')).toBeVisible({ timeout: TIMEOUTS.slowPage });
  await expect(page.getByTestId('admin-setup-form')).toHaveCount(0);
});
