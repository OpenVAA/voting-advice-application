import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import {
  ADMIN_COLLECTIONS,
  createAdminCollectionEditor,
  createAdminImport,
  openAdminPage
} from '../../fixtures/admin/adminCollection.fixture';
import { signInToAdminApp } from '../../fixtures/admin/adminContestants.fixture';
import { createAdminQuestionCategoryPage } from '../../fixtures/admin/adminQuestionCategoryPage';
import { createAdminQuestionEditorPage } from '../../fixtures/admin/adminQuestionEditorPage';
import { createAdminQuestionsList } from '../../fixtures/admin/adminQuestionsList';
import { createContestantActAsBanner } from '../../fixtures/contestant/contestantActAsBanner.fixture';
import { createContestantEntityPages } from '../../fixtures/contestant/contestantEntityPages.fixture';
import { createContestantQuestionPage } from '../../fixtures/contestant/contestantQuestionPage.fixture';
import { createEmailBucket } from '../../fixtures/shared/emailBucket.fixture';
import { createPageGeometry } from '../../fixtures/shared/pageGeometry.fixture';
import { createResultsPage } from '../../fixtures/voter/resultsPage.fixture';
import { answerAndAdvanceToResults, walkUntilQuestionsIntro } from '../../fixtures/voter/voter-journey.fixture';
import { TIMEOUTS, waitForNavigationFocusReset } from '../../helpers';
import { LIST_TEST_IDS } from '../../utils/adminQuestionsData';
import { assertAxeScan } from '../../utils/axeScan';
import { expectNoEnglishLeak } from '../../utils/englishLeakScan';
import { ADMIN_PROJECT_SETUP_ADDRESS_PREFIX, freshInvitationAddress } from '../../utils/invitationConstants';
import { localePath } from '../../utils/localePath';
import { SupabaseAdminClient } from '../../utils/supabaseAdminClient';
import { testIds } from '../../utils/testIds';
import { toScanEntry } from '../../utils/themedAxeScans';
import type { Page, TestInfo } from '@playwright/test';
import type { Route } from '../../../../apps/frontend/src/lib/routes/route';
import type { Persona } from '../../fixtures/admin/adminContestants.fixture';

/**
 * # A project set up from nothing in the Admin App
 *
 * The suite's project is emptied and closed, and one admin then sets it up through the Admin App's pages alone, until a voter gets results from it. The tests are the steps of that one walk and run in order: each needs what the ones before it stored.
 *
 * - The Admin App opens on a project that holds nothing, and voters are shown that the project is closed.
 * - The electoral structure: constituencies, a group made with the keyboard alone, and an election.
 * - A question category and two questions, published.
 * - A party, a faction and an alliance by hand, and candidates with their nominations and invitations from one spreadsheet; no mail is sent.
 * - The official nomination list, in another notation than the stored names: nothing is written before it is confirmed, and the candidate the list leaves out stays unconfirmed.
 * - The answers, given while acting as a candidate.
 * - The settings and a reworded text.
 * - A mass mail to the invited candidates.
 * - The project opened to voters: a voter finds the confirmed candidates in the order their answers give and not the one the list left out, and reads the reworded text.
 * - The project file, which imports into the project it came from as nothing to change.
 *
 * The states of pages that show only with stored rows are scanned with axe and checked at 320 px here, and the mailing's page is read in Finnish; `admin-a11y-scan` does the same for every page as it loads.
 *
 * ## What it writes
 *
 * Every row of the suite's project. It therefore runs after every other project of the suite, and `afterAll` empties the project again, opens it and removes the spec's users.
 *
 * Rigidity contract: HARD assertions only (no expect.soft / try-catch / .catch around an expectation).
 */

test.use({ storageState: { cookies: [], origins: [] } });

const LOCALES = ['en', 'fi', 'sv'] as const;

const ELECTION = 'Lakeside council election';
const GROUP = 'Districts';
const DISTRICTS = ['North district', 'South district'] as const;
const PARTY = 'Harbour Party';
const FACTION = 'Harbour Youth';
const ALLIANCE = 'Waterside Alliance';
const CATEGORY = 'Transport';
const QUESTIONS = ['The ferry should be free.', 'The harbour should be closed to cars.'] as const;
const CHOICES = [
  { label: 'Disagree', value: 1 },
  { label: 'Agree', value: 5 }
];
const REWORDED = 'Find your Lakeside candidate';

const CANDIDATES = [
  { key: 'aino', first: 'Aino', last: 'Saarinen' },
  { key: 'bertil', first: 'Bertil', last: 'Holm' },
  { key: 'cecilia', first: 'Cecilia', last: 'Lund' }
].map((candidate) => ({
  ...candidate,
  email: freshInvitationAddress(ADMIN_PROJECT_SETUP_ADDRESS_PREFIX)
}));
const [AGREES, DISAGREES, LEFT_OUT] = CANDIDATES;

const svc = new SupabaseAdminClient();
let persona: Persona;

test.describe.configure({ mode: 'serial' });

test.beforeAll(async () => {
  await svc.removeUsersByEmailPrefix(ADMIN_PROJECT_SETUP_ADDRESS_PREFIX);
  await svc.emptyOwnProject();
  persona = {
    email: freshInvitationAddress(ADMIN_PROJECT_SETUP_ADDRESS_PREFIX),
    password: `Adm1n!Setup-${randomUUID().slice(0, 12)}`
  };
  await svc.forceRegisterAdmin(persona.email, persona.password);
});

test.afterAll(async () => {
  await svc.emptyOwnProject();
  await svc.ensureProject();
  await svc.removeUsersByEmailPrefix(ADMIN_PROJECT_SETUP_ADDRESS_PREFIX);
  expect(await svc.countUsersByEmailPrefix(ADMIN_PROJECT_SETUP_ADDRESS_PREFIX)).toBe(0);
});

/** The names a translated field takes in every language of the project. */
function inEveryLocale(text: string): Record<string, string> {
  return Object.fromEntries(LOCALES.map((locale) => [locale, locale === 'en' ? text : `${text} (${locale})`]));
}

/** A spreadsheet saved as CSV. */
function csv(name: string, rows: ReadonlyArray<ReadonlyArray<string>>, separator = ',') {
  return { name, mimeType: 'text/csv', buffer: Buffer.from(rows.map((row) => row.join(separator)).join('\r\n')) };
}

/** The stored rows of a table, as the service role reads them. */
async function rowsOf(collection: string): Promise<Array<Record<string, unknown>>> {
  const { data, cause } = await svc.findData(collection, {});
  if (!data) throw new Error(`admin-project-setup: reading ${collection} failed: ${cause}`);
  return data;
}

/** Press Tab until the element with the test id holds focus. */
async function tabTo(page: Page, testId: string): Promise<void> {
  const target = page.getByTestId(testId);
  await expect(target).toBeVisible({ timeout: TIMEOUTS.slowPage });
  await expect(async () => {
    await page.keyboard.press('Tab');
    await expect(target).toBeFocused({ timeout: 50 });
  }, `Tab reaches ${testId}`).toPass({ intervals: [0], timeout: TIMEOUTS.slowPage });
}

/** A state of a page, to scan in both themes. */
interface PageState {
  readonly name: string;
  readonly routeId: Route;
  readonly contentTestId: string;
  /** Bring the page to the state from its address. Absent, the address is enough. */
  readonly reach?: (page: Page) => Promise<void>;
}

/** Scan the state the page is in and check it at 320 px, then scan the same state in a context created dark. */
async function checkState(page: Page, { reach, ...state }: PageState, testInfo: TestInfo): Promise<void> {
  const entryOf = (scanned: Page, reachIt: () => Promise<void>) => ({
    ...state,
    reach: reachIt,
    proveReach: async () => {
      await expect(scanned.getByTestId(state.contentTestId).first()).toBeVisible({ timeout: TIMEOUTS.slowPage });
    }
  });
  const light = entryOf(page, async () => {});
  await assertAxeScan(page, toScanEntry(light, state.name, false), testInfo, state.name);
  await createPageGeometry(page).expectNoHorizontalOverflowAt(320);

  const label = `${state.name}-dark`;
  const context = await page
    .context()
    .browser()!
    .newContext({ colorScheme: 'dark', storageState: await page.context().storageState() });
  const twin = await context.newPage();
  await twin.goto(page.url(), { waitUntil: 'domcontentloaded' });
  const dark = entryOf(twin, async () => reach?.(twin));
  await assertAxeScan(twin, toScanEntry(dark, label, true), testInfo, label);
  await context.close();
}

/** Choose the official list, a file in Finnish with the names in two notations, and wait for its columns. */
async function chooseOfficialList(page: Page): Promise<void> {
  await waitForNavigationFocusReset(page);
  await page.getByTestId('admin-list-file').setInputFiles(
    csv(
      'official.csv',
      [
        ['Nimi', 'Vaalipiiri', 'Puolue', 'Ehdokasnumero'],
        ['SAARINEN, Aino', 'NORTH DISTRICT', 'harbour party', '12'],
        ['Holm Bertil', 'North district', 'Harbour Party', '13']
      ],
      ';'
    )
  );
  await expect(page.getByTestId('admin-list-mapping')).toBeVisible();
}

/** Compare the chosen list with the project. */
async function compareOfficialList(page: Page): Promise<void> {
  await page.getByTestId('admin-list-compare').click();
  await expect(page.getByTestId('admin-list-summary')).toBeVisible({ timeout: TIMEOUTS.slowPage });
}

test('an empty project opens in the Admin App and is closed to voters', async ({ page, browser }) => {
  await signInToAdminApp(page, persona);
  await openAdminPage(page, 'AdminAppElections');
  await expect(page.getByTestId('admin-elections-empty')).toBeVisible();
  await openAdminPage(page, 'AdminAppOfficialList');
  await expect(page.getByTestId('admin-list-no-election')).toBeVisible();

  const voter = await browser.newPage({ storageState: { cookies: [], origins: [] } });
  await voter.goto('/');
  await expect(voter.getByTestId(testIds.shared.maintenancePage)).toBeVisible({ timeout: TIMEOUTS.slowPage });
  await voter.close();
});

test('the electoral structure is built, one part of it with the keyboard alone', async ({ page }) => {
  await signInToAdminApp(page, persona);
  const constituencies = createAdminCollectionEditor(page, ADMIN_COLLECTIONS.constituencies.testId);
  for (const name of DISTRICTS) {
    await openAdminPage(page, ADMIN_COLLECTIONS.constituencies.create);
    await constituencies.field('name-en').fill(name);
    await constituencies.saveToList(name);
  }

  const groups = createAdminCollectionEditor(page, ADMIN_COLLECTIONS.constituencyGroups.testId);
  await openAdminPage(page, ADMIN_COLLECTIONS.constituencyGroups.list);
  await tabTo(page, 'admin-constituency-groups-add');
  await page.keyboard.press('Enter');
  await expect(groups.saveButton()).toBeVisible({ timeout: TIMEOUTS.slowPage });
  await tabTo(page, 'admin-constituency-groups-field-name-en');
  await page.keyboard.type(GROUP);
  await tabTo(page, 'admin-constituency-groups-field-constituencies');
  for (const name of DISTRICTS) {
    await page.keyboard.type(name);
    await expect(page.getByRole('option', { name })).toBeVisible();
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
  }
  await page.keyboard.press('Escape');
  await tabTo(page, 'admin-constituency-groups-save');
  await page.keyboard.press('Enter');
  await groups.expectListed(GROUP);

  const elections = createAdminCollectionEditor(page, ADMIN_COLLECTIONS.elections.testId);
  await openAdminPage(page, ADMIN_COLLECTIONS.elections.create);
  await elections.field('name-en').fill(ELECTION);
  await elections.pick('constituency_groups', GROUP);
  await elections.saveToList(ELECTION);
  expect(await rowsOf('elections')).toHaveLength(1);
  expect(await rowsOf('constituencies')).toHaveLength(DISTRICTS.length);
});

test('a category and its questions are written and published', async ({ page }) => {
  await signInToAdminApp(page, persona);
  const category = createAdminQuestionCategoryPage(page);
  const editor = createAdminQuestionEditorPage(page);
  const list = createAdminQuestionsList(page);

  await category.gotoNew();
  await category.fillLocalized('name', inEveryLocale(CATEGORY));
  await category.save();
  await list.expectLoaded();
  const [categoryId] = await list.sectionIds();

  for (const question of QUESTIONS) {
    await editor.gotoNew(categoryId);
    await editor.fill('name', inEveryLocale(question));
    await editor.selectType('singleChoiceOrdinal');
    for (const [index, choice] of CHOICES.entries()) {
      for (const [locale, label] of Object.entries(inEveryLocale(choice.label)))
        await editor.fillChoice(index, locale, label);
      await editor.fillChoiceValue(index, choice.value);
    }
    await editor.save();
    await expect(editor.banner()).toBeVisible({ timeout: TIMEOUTS.slowPage });
    await list.goto();
    await list.expectLoaded();
    await list.toggleQuestion(inEveryLocale(question).en);
    await expect(list.banner()).toBeVisible({ timeout: TIMEOUTS.slowPage });
  }
  const dialog = await list.toggleCategory(categoryId);
  await dialog.getByTestId(LIST_TEST_IDS.publishCategoryConfirm).click();
  await expect(dialog).toHaveCount(0);
  await expect.poll(async () => (await rowsOf('question_categories')).map(({ draft }) => draft)).toEqual([false]);
  expect((await rowsOf('questions')).map(({ draft }) => draft)).toEqual([false, false]);
});

test('candidates are let in by email', async ({ page }) => {
  await signInToAdminApp(page, persona);
  await openAdminPage(page, 'AdminAppSettingsGroup', { group: 'access' });
  const field = 'admin-setting-contestantApp.servedEntityTypes-candidate';
  await expect(page.getByTestId(field)).toBeChecked();
  await page.getByTestId(`${field}-email`).check();
  await page.getByTestId('admin-settings-save').click();
  await expect(page.getByTestId('admin-settings-announcer')).not.toBeEmpty({ timeout: TIMEOUTS.slowPage });
});

test('entities are added by hand, and candidates with nominations and invitations from one sheet', async ({
  page
}, testInfo) => {
  await signInToAdminApp(page, persona);
  const organizations = createAdminCollectionEditor(page, 'admin-organizations');
  await openAdminPage(page, 'AdminAppContestantNew', { entityType: 'organization' });
  await organizations.field('name-en').fill(PARTY);
  await organizations.saveToEditor();

  const alliances = createAdminCollectionEditor(page, ADMIN_COLLECTIONS.alliances.testId);
  await openAdminPage(page, ADMIN_COLLECTIONS.alliances.create);
  await alliances.field('name-en').fill(ALLIANCE);
  await alliances.saveToEditor();

  const factions = createAdminCollectionEditor(page, ADMIN_COLLECTIONS.factions.testId);
  await openAdminPage(page, ADMIN_COLLECTIONS.factions.create);
  await factions.field('name-en').fill(FACTION);
  await factions.pick('organization', PARTY);
  await factions.saveToEditor();
  await checkState(
    page,
    { name: 'admin-faction', routeId: 'AdminAppFaction', contentTestId: 'admin-factions-save' },
    testInfo
  );

  const [party] = await rowsOf('organizations');
  const [election] = await rowsOf('elections');
  const north = (await rowsOf('constituencies')).find(({ name }) => (name as { en: string }).en === DISTRICTS[0]);
  const header = [
    'format_version',
    'kind',
    'external_id',
    'first_name',
    'last_name',
    'nominations.1.election',
    'nominations.1.constituency',
    'nominations.1.organization',
    'invitation'
  ];
  const sheet = csv('candidates.csv', [
    header,
    ...CANDIDATES.map(({ key, first, last, email }) => [
      '1',
      'candidate',
      key,
      first,
      last,
      String(election.external_id),
      String(north?.external_id),
      String(party.external_id),
      email
    ])
  ]);
  await openAdminPage(page, 'AdminAppContestants');
  const importer = createAdminImport(page, 'admin-contestants');
  await importer.check(sheet);
  await expect(importer.rows()).toHaveCount(CANDIDATES.length);
  await importer.commitButton().click();
  await expect.poll(async () => (await rowsOf('candidates')).length).toBe(CANDIDATES.length);
  expect((await rowsOf('nominations')).filter(({ candidate_id }) => candidate_id)).toHaveLength(CANDIDATES.length);
  for (const { email } of CANDIDATES) expect(await createEmailBucket(null, email).listSubjects()).toEqual([]);
});

test('the official list confirms the nominations it names and leaves the others', async ({ page }, testInfo) => {
  await signInToAdminApp(page, persona);
  await openAdminPage(page, 'AdminAppOfficialList');
  await chooseOfficialList(page);
  await checkState(
    page,
    {
      routeId: 'AdminAppOfficialList',
      name: 'admin-official-list-columns',
      contentTestId: 'admin-list-mapping',
      reach: chooseOfficialList
    },
    testInfo
  );
  await compareOfficialList(page);
  await checkState(
    page,
    {
      routeId: 'AdminAppOfficialList',
      name: 'admin-official-list-result',
      contentTestId: 'admin-list-summary',
      reach: async (twin) => {
        await chooseOfficialList(twin);
        await compareOfficialList(twin);
      }
    },
    testInfo
  );
  await expect(page.getByTestId('admin-list-absent-row')).toHaveCount(1);
  await expect(page.getByTestId('admin-list-absent-row')).toContainText(LEFT_OUT.last);
  expect((await rowsOf('nominations')).filter(({ confirmed }) => confirmed)).toEqual([]);

  // A name alone is never taken as certain: the administrator says who each row is about.
  const undecided = page.getByTestId('admin-list-section-choose').getByTestId('admin-list-suggestion');
  await expect(undecided).toHaveCount(2);
  await undecided.first().getByRole('button').click();
  await expect(undecided).toHaveCount(1);
  await undecided.getByRole('button').click();
  const section = page.getByTestId('admin-list-section-differs');
  await expect(section.getByTestId('admin-list-row')).toHaveCount(2);
  await section.getByTestId('admin-list-write').click();
  await page.getByRole('dialog').getByTestId('admin-list-write-confirm').click();
  await expect(page.getByTestId('admin-list-section-confirmed').getByTestId('admin-list-row')).toHaveCount(2, {
    timeout: TIMEOUTS.slowPage
  });
  const candidates = await rowsOf('candidates');
  const confirmed = (await rowsOf('nominations')).filter((row) => row.confirmed && row.candidate_id);
  expect(confirmed.map((row) => candidates.find(({ id }) => id === row.candidate_id)?.external_id).sort()).toEqual([
    AGREES.key,
    DISAGREES.key
  ]);
  expect(confirmed.map(({ election_symbol }) => election_symbol).sort()).toEqual(['12', '13']);
});

test('the candidates are answered for while acting as them', async ({ page }) => {
  await signInToAdminApp(page, persona);
  const questions = await rowsOf('questions');
  const pages = createContestantEntityPages(page, svc);
  const question = createContestantQuestionPage(page);
  for (const [candidate, choice] of [
    [AGREES, 1],
    [DISAGREES, 0]
  ] as const) {
    const entity = { entityType: 'candidate', externalId: candidate.key } as const;
    for (const { id } of questions) {
      await pages.openQuestion(entity, String(id));
      await createContestantActAsBanner(page).expectBanner(candidate.last);
      await question.selectChoice(choice);
      await question.saveAndLeave();
    }
    await expect
      .poll(async () => {
        const stored = (await rowsOf('candidates')).find(({ external_id }) => external_id === candidate.key);
        return Object.keys((stored?.answers ?? {}) as object).length;
      })
      .toBe(questions.length);
  }
});

test('settings and a text are changed', async ({ page }) => {
  await signInToAdminApp(page, persona);
  await openAdminPage(page, 'AdminAppSettingsGroup', { group: 'matching' });
  await page.getByTestId('admin-setting-matching.minimumAnswers').fill('1');
  await page.getByTestId('admin-settings-save').click();
  await expect.poll(async () => (await svc.getAppSettings())?.matching).toEqual({ minimumAnswers: 1 });

  await openAdminPage(page, 'AdminAppText', { id: 'dynamic.frontPage.startButton' });
  await page.getByTestId('admin-text-en').fill(REWORDED);
  await page.getByTestId('admin-text-save').click();
  await expect(page.getByTestId('admin-text-announcer')).not.toBeEmpty({ timeout: TIMEOUTS.slowPage });
});

test('a mass mail reaches the invited candidates once', async ({ page }, testInfo) => {
  await signInToAdminApp(page, persona);
  await openAdminPage(page, 'AdminAppContestants');
  await page.getByTestId('admin-contestants-bulk-all').click();
  await expect(page.getByTestId('admin-contestants-bulk-count')).toContainText(String(CANDIDATES.length));
  await page.getByTestId('admin-contestants-bulk-mail').click();
  await expect(page.getByTestId('admin-mailing-group')).toBeVisible({ timeout: TIMEOUTS.slowPage });
  await page.getByTestId('admin-mailing-en-subject').fill('Your candidate page is open');
  await page.getByTestId('admin-mailing-en-body').fill('Dear {{candidate.first_name}}, please check your answers.');
  await page.getByTestId('admin-mailing-save').click();
  await expect(page.getByTestId('admin-mailing-count')).toBeVisible({ timeout: TIMEOUTS.slowPage });
  await checkState(
    page,
    { name: 'admin-mailing-ready', routeId: 'AdminAppMailing', contentTestId: 'admin-mailing-count' },
    testInfo
  );
  const address = new URL(page.url()).pathname;
  await page.goto(`${localePath('fi')}${address}`, { waitUntil: 'domcontentloaded' });
  await expect(page.getByTestId('admin-mailing-count')).toBeVisible({ timeout: TIMEOUTS.slowPage });
  await expectNoEnglishLeak(page, 'fi', 'admin-mailing-ready');
  await page.goto(address, { waitUntil: 'domcontentloaded' });
  await page.getByTestId('admin-mailing-send').click();
  await page.getByTestId('admin-mailing-send-confirm').click();
  await expect(page.getByTestId('admin-mailing-progress')).toBeVisible({ timeout: TIMEOUTS.slowPage });
  for (const { email, first } of CANDIDATES) {
    const bucket = createEmailBucket(null, email);
    const mail = await bucket.getEmail('Your candidate page is open');
    expect(mail.text).toContain(`Dear ${first},`);
    expect(await bucket.listSubjects()).toHaveLength(1);
  }
  await checkState(
    page,
    { name: 'admin-mailing-sent', routeId: 'AdminAppMailing', contentTestId: 'admin-mailing-progress' },
    testInfo
  );
});

test('the project is opened and a voter gets the confirmed candidates in the order of agreement', async ({
  page,
  browser
}) => {
  await signInToAdminApp(page, persona);
  await openAdminPage(page, 'AdminAppSettingsGroup', { group: 'project' });
  await page.getByTestId('admin-setting-open_for_voters').click();
  await page.getByTestId('admin-settings-save').click();
  await page.getByTestId('admin-settings-effects-confirm').click();
  await expect(page.getByTestId('admin-settings-announcer')).not.toBeEmpty({ timeout: TIMEOUTS.slowPage });

  const context = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  const voter = await context.newPage();
  await expect(async () => {
    await voter.goto('/');
    await expect(voter.getByTestId(testIds.voter.home.startButton)).toContainText(REWORDED, { timeout: 2000 });
  }).toPass({ timeout: TIMEOUTS.testMax / 3 });
  await walkUntilQuestionsIntro(voter);
  await answerAndAdvanceToResults(voter, 'max');
  const results = createResultsPage(voter);
  await expect(results.getEntityCards()).toHaveCount(2);
  await expect(results.getEntityCards().first()).toContainText(AGREES.last);
  await expect(results.getEntityCards().last()).toContainText(DISAGREES.last);
  await context.close();
});

test('the project file imports into its own project as nothing to change', async ({ page }) => {
  await signInToAdminApp(page, persona);
  await openAdminPage(page, 'AdminAppProjectFile');
  await page.getByTestId('admin-project-file-export').click();
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByTestId('admin-export-download').click()
  ]);
  const buffer = await readFile(await download.path());
  for (const { email } of CANDIDATES) expect(buffer.toString()).not.toContain(email);

  await openAdminPage(page, 'AdminAppProjectFile');
  const importer = createAdminImport(page, 'admin-project-file');
  await importer.check({ name: 'project.json', mimeType: 'application/json', buffer });
  await expect(importer.noChanges()).toBeVisible();
});
