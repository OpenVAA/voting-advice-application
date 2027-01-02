import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { readXlsxRows } from '../../../../apps/frontend/src/lib/admin/collections/import/xlsx';
import {
  ADMIN_COLLECTIONS,
  createAdminCollectionEditor,
  openAdminPage
} from '../../fixtures/admin/adminCollection.fixture';
import { createAdminContestantsList, signInToAdminApp } from '../../fixtures/admin/adminContestants.fixture';
import { createAdminMailing, MAILING_TEST_IDS } from '../../fixtures/admin/adminMailing.fixture';
import {
  createAdminNewCandidate,
  createAdminNominationDialog,
  NEW_CANDIDATE_TEST_IDS,
  NOMINATION_TEST_IDS
} from '../../fixtures/admin/adminNominations.fixture';
import { createAdminOfficialList, OFFICIAL_LIST_TEST_IDS } from '../../fixtures/admin/adminOfficialList.fixture';
import { checkState, reachAndCheck } from '../../fixtures/admin/adminPageState.fixture';
import { createAdminQuestionCategoryPage } from '../../fixtures/admin/adminQuestionCategoryPage';
import { createAdminQuestionEditorPage } from '../../fixtures/admin/adminQuestionEditorPage';
import { createAdminExportDialog, createAdminImportDialog } from '../../fixtures/admin/adminQuestionImport';
import { createAdminQuestionsList } from '../../fixtures/admin/adminQuestionsList';
import { createAdminSettings } from '../../fixtures/admin/adminSettings.fixture';
import { createContestantActAsBanner } from '../../fixtures/contestant/contestantActAsBanner.fixture';
import { createContestantEntityPages } from '../../fixtures/contestant/contestantEntityPages.fixture';
import { createContestantQuestionPage } from '../../fixtures/contestant/contestantQuestionPage.fixture';
import { createContestantRegisterPage } from '../../fixtures/contestant/contestantRegisterPage.fixture';
import { createEmailBucket } from '../../fixtures/shared/emailBucket.fixture';
import { createResultsPage } from '../../fixtures/voter/resultsPage.fixture';
import { answerAndAdvanceToResults, walkUntilQuestionsIntro } from '../../fixtures/voter/voter-journey.fixture';
import { TIMEOUTS } from '../../helpers';
import { EXPORT_TEST_IDS, IMPORT_TEST_IDS, inEveryLocale, LIST_TEST_IDS } from '../../utils/adminQuestionsData';
import { expectNoEnglishLeak } from '../../utils/englishLeakScan';
import { ADMIN_PROJECT_SETUP_ADDRESS_PREFIX, freshInvitationAddress } from '../../utils/invitationConstants';
import { localePath } from '../../utils/localePath';
import { messageOf } from '../../utils/messages';
import { SupabaseAdminClient } from '../../utils/supabaseAdminClient';
import { testIds } from '../../utils/testIds';
import type { Page } from '@playwright/test';
import type { Persona } from '../../fixtures/admin/adminContestants.fixture';
import type { ImportFile } from '../../fixtures/admin/adminQuestionImport';

/**
 * # A project set up from nothing in the Admin App
 *
 * The suite's project is emptied and closed, and one admin then sets it up through the Admin App's pages alone, until a voter gets results from it. The tests are the steps of that one walk and run in order: each needs what the ones before it stored.
 *
 * - The Admin App opens on a project that holds nothing, and voters are shown that the project is closed.
 * - The electoral structure: constituencies, a group made with the keyboard alone, and an election.
 * - A question category and two questions, published.
 * - A party, a faction and an alliance by hand, the last two confirmed by a save that changes nothing else, and candidates with their nominations and invitations from one spreadsheet; no mail is sent.
 * - The official nomination list, in another notation than the stored names: nothing is written before it is confirmed, and the candidate the list leaves out stays unconfirmed.
 * - The answers, given while acting as a candidate.
 * - The settings, saved over another admin's change of the same page, which is kept, and a reworded text.
 * - A mass mail to the invited candidates, of which the admin is sent a copy first, and the announcement of their invitations.
 * - The project opened to voters, with a published alliance no party is in and a published faction no candidate is in: a voter finds the confirmed candidates in the order their answers give and not the one the list left out, and reads the reworded text.
 * - The project file, which imports into the project it came from as nothing to change.
 * - The dialogs and the pages that show a registration code, for which more candidates are added.
 * - Registration codes at once for the candidates who have no invitation by email, one of which leads on from the registration page.
 * - A nomination changed and removed, and a faction deleted.
 *
 * The states of pages that show only with stored rows are scanned with axe and checked at 320 px here, and the mailing's page is read in Finnish; `admin-a11y-scan` does the same for every page as it loads.
 *
 * ## What it writes
 *
 * The structure, questions, entities, nominations, invitations, settings and texts of the suite's project, and two mailings, which stay. It therefore runs after every other project of the suite, and `afterAll` empties the project again, opens it and removes the spec's users.
 *
 * Rigidity contract: HARD assertions only (no expect.soft / try-catch / .catch around an expectation).
 */

test.use({ storageState: { cookies: [], origins: [] } });

const ELECTION = 'Lakeside council election';
const GROUP = 'Districts';
const DISTRICTS = ['North district', 'South district'] as const;
const PARTY = 'Harbour Party';
const FACTION = 'Harbour Youth';
const ALLIANCE = 'Waterside Alliance';
const CATEGORY = 'Transport';
const QUESTIONS = ['The ferry should be free.', 'The harbour should be closed to cars.'] as const;
const CHOICES = ['Disagree', 'Agree'];
const REWORDED = 'Find your Lakeside candidate';
const MAIL_SUBJECT = 'Your candidate page is open';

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

/** A spreadsheet saved as CSV. */
function csv(name: string, rows: ReadonlyArray<ReadonlyArray<string>>, separator = ',') {
  return { name, mimeType: 'text/csv', buffer: Buffer.from(rows.map((row) => row.join(separator)).join('\r\n')) };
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

/** The official list, a file in Finnish with the names in two notations. */
const OFFICIAL_LIST = csv(
  'official.csv',
  [
    ['Nimi', 'Vaalipiiri', 'Puolue', 'Ehdokasnumero'],
    ['SAARINEN, Aino', 'NORTH DISTRICT', 'harbour party', '12'],
    ['Holm Bertil', 'North district', 'Harbour Party', '13']
  ],
  ';'
);

/** An official list with identifiers, which no candidate has, and a party that is not in the project. */
const LIST_WITH_UNKNOWNS = csv(
  'official-with-unknowns.csv',
  [
    ['Nimi', 'Tunniste', 'Vaalipiiri', 'Puolue', 'Ehdokasnumero'],
    ['Saarinen Aino', 'REG-900X', 'North district', 'Harbour Party', '12'],
    ['Holm Bertil', 'REG-901Y', 'North district', 'Quayside League', '13']
  ],
  ';'
);

/** Open the official list's page, choose a list and compare it with the project. */
async function compareOfficialList(page: Page, file: ImportFile): Promise<void> {
  const list = createAdminOfficialList(page);
  await list.open();
  await list.choose(file);
  await list.compare();
}

/** Compare the list with unknowns and open the candidates it could not compare by identifier. */
async function openListDetails(page: Page): Promise<void> {
  await compareOfficialList(page, LIST_WITH_UNKNOWNS);
  await createAdminOfficialList(page).openWithoutIdentifier();
}

/** The rows of a spreadsheet's first sheet, below its header. */
async function readSheet(file: Buffer): Promise<Array<Array<string>>> {
  const read = await readXlsxRows(new Blob([new Uint8Array(file)]));
  if (!read.success) throw new Error('the file is no spreadsheet');
  return read.rows;
}

/** Whether each nomination that names an entity in the column is confirmed. */
async function nominationsOf(column: 'alliance_id' | 'faction_id'): Promise<Array<unknown>> {
  return (await svc.rowsOf('nominations')).filter((row) => row[column]).map(({ confirmed }) => confirmed);
}

/** The import dialog of the contestants list. */
function createContestantsImport(page: Page) {
  return createAdminImportDialog(page, {
    open: 'admin-contestants-import',
    dialog: 'admin-contestants-import-dialog'
  });
}

test('an empty project opens in the Admin App and is closed to voters', async ({ page, browser }) => {
  await signInToAdminApp(page, persona);
  await openAdminPage(page, 'AdminAppElections');
  await expect(page.getByTestId('admin-elections-empty')).toBeVisible();
  const list = createAdminOfficialList(page);
  await list.open();
  await expect(list.noElection()).toBeVisible();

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
  await expect(page.getByTestId('admin-constituencies-row-group').filter({ hasText: GROUP })).toBeVisible({
    timeout: TIMEOUTS.slowPage
  });
  for (const name of DISTRICTS) await expect(page.getByRole('link', { name, exact: true })).toBeVisible();

  const elections = createAdminCollectionEditor(page, ADMIN_COLLECTIONS.elections.testId);
  await openAdminPage(page, ADMIN_COLLECTIONS.elections.create);
  await elections.field('name-en').fill(ELECTION);
  await elections.pick('constituency_groups', GROUP);
  await elections.saveToList(ELECTION);
  expect(await svc.rowsOf('elections')).toHaveLength(1);
  expect(await svc.rowsOf('constituencies')).toHaveLength(DISTRICTS.length);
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
    for (const [index, label] of CHOICES.entries()) {
      for (const [locale, text] of Object.entries(inEveryLocale(label))) await editor.fillChoice(index, locale, text);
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
  await expect.poll(async () => (await svc.rowsOf('question_categories')).map(({ draft }) => draft)).toEqual([false]);
  expect((await svc.rowsOf('questions')).map(({ draft }) => draft)).toEqual([false, false]);
});

test('candidates are let in by email', async ({ page }) => {
  await signInToAdminApp(page, persona);
  await createAdminSettings(page).allowCandidatesBy('email');
  expect(await svc.getAppSettings()).toMatchObject({
    contestantApp: { servedEntityTypes: { candidate: { registrationModes: expect.arrayContaining(['email']) } } }
  });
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
  await alliances.field('confirmed').check();
  await alliances.save();
  expect((await svc.rowsOf('alliances')).map(({ confirmed }) => confirmed)).toEqual([true]);

  const factions = createAdminCollectionEditor(page, ADMIN_COLLECTIONS.factions.testId);
  await openAdminPage(page, ADMIN_COLLECTIONS.factions.create);
  await factions.field('name-en').fill(FACTION);
  await factions.pick('organization', PARTY);
  await factions.saveToEditor();
  await factions.field('confirmed').check();
  await factions.save();
  expect((await svc.rowsOf('factions')).map(({ confirmed }) => confirmed)).toEqual([true]);
  await checkState(
    page,
    { name: 'admin-faction', routeId: 'AdminAppFaction', contentTestId: 'admin-factions-field-confirmed' },
    testInfo
  );

  const [party] = await svc.rowsOf('organizations');
  const [election] = await svc.rowsOf('elections');
  const north = (await svc.rowsOf('constituencies')).find(({ name }) => (name as { en: string }).en === DISTRICTS[0]);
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
  await openAdminPage(page, 'AdminAppContestantList', { entityType: 'candidate' });
  const importer = createContestantsImport(page);
  await importer.open();
  await importer.choose(sheet);
  await importer.check();
  await expect(importer.rows()).toHaveCount(CANDIDATES.length);
  await importer.commit();
  expect(await svc.rowsOf('candidates')).toHaveLength(CANDIDATES.length);
  expect((await svc.rowsOf('nominations')).filter(({ candidate_id }) => candidate_id)).toHaveLength(CANDIDATES.length);
  for (const { email } of CANDIDATES) expect(await createEmailBucket(null, email).listSubjects()).toEqual([]);
});

test('the official list confirms the nominations it names and leaves the others', async ({ page }, testInfo) => {
  await signInToAdminApp(page, persona);
  const list = createAdminOfficialList(page);
  await reachAndCheck(
    page,
    {
      routeId: 'AdminAppOfficialList',
      name: 'admin-official-list-details',
      contentTestId: OFFICIAL_LIST_TEST_IDS.values,
      reach: openListDetails
    },
    testInfo
  );
  await reachAndCheck(
    page,
    {
      routeId: 'AdminAppOfficialList',
      name: 'admin-official-list-picker',
      contentTestId: OFFICIAL_LIST_TEST_IDS.candidate,
      reach: async (reached) => {
        await openListDetails(reached);
        await createAdminOfficialList(reached).openCandidatePicker();
      }
    },
    testInfo
  );
  await reachAndCheck(
    page,
    {
      routeId: 'AdminAppOfficialList',
      name: 'admin-official-list-columns',
      contentTestId: OFFICIAL_LIST_TEST_IDS.mapping,
      reach: async (reached) => {
        const reachedList = createAdminOfficialList(reached);
        await reachedList.open();
        await reachedList.choose(OFFICIAL_LIST);
      }
    },
    testInfo
  );
  await reachAndCheck(
    page,
    {
      routeId: 'AdminAppOfficialList',
      name: 'admin-official-list-result',
      contentTestId: OFFICIAL_LIST_TEST_IDS.summary,
      reach: (reached) => compareOfficialList(reached, OFFICIAL_LIST)
    },
    testInfo
  );
  await expect(list.absentRows()).toHaveCount(1);
  await expect(list.absentRows()).toContainText(LEFT_OUT.last);

  // A name alone is never taken as certain: the administrator says who each row is about.
  await expect(list.suggestions()).toHaveCount(2);
  await list.acceptSuggestions();
  await expect(list.rows('differs')).toHaveCount(2);
  await list.askToWriteDiffering();
  await checkState(
    page,
    {
      routeId: 'AdminAppOfficialList',
      name: 'admin-official-list-write',
      contentTestId: OFFICIAL_LIST_TEST_IDS.writeConfirm,
      reach: async (twin) => {
        const twinList = createAdminOfficialList(twin);
        await compareOfficialList(twin, OFFICIAL_LIST);
        await twinList.acceptSuggestions();
        await twinList.askToWriteDiffering();
      }
    },
    testInfo
  );
  expect((await svc.rowsOf('nominations')).filter(({ confirmed }) => confirmed)).toEqual([]);
  await list.confirmDiffering();
  await expect(list.rows('published')).toHaveCount(2, { timeout: TIMEOUTS.slowPage });
  const candidates = await svc.rowsOf('candidates');
  const confirmed = (await svc.rowsOf('nominations')).filter((row) => row.confirmed && row.candidate_id);
  expect(confirmed.map((row) => candidates.find(({ id }) => id === row.candidate_id)?.external_id).sort()).toEqual([
    AGREES.key,
    DISAGREES.key
  ]);
  expect(confirmed.map(({ election_symbol }) => election_symbol).sort()).toEqual(['12', '13']);
});

test('the candidates are answered for while acting as them', async ({ page }) => {
  await signInToAdminApp(page, persona);
  const questions = await svc.rowsOf('questions');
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
        const stored = (await svc.rowsOf('candidates')).find(({ external_id }) => external_id === candidate.key);
        return Object.keys((stored?.answers ?? {}) as object).length;
      })
      .toBe(questions.length);
  }
});

test('settings are saved over the change of another admin, which is kept, and a text is changed', async ({ page }) => {
  await signInToAdminApp(page, persona);
  const settings = createAdminSettings(page);
  await settings.openGroup('matching');
  const otherPage = await page.context().newPage();
  const otherSettings = createAdminSettings(otherPage);
  await otherSettings.openGroup('matching');
  await otherSettings.setting('matching.organizationMatching').selectOption('answersOnly');
  await otherSettings.save();
  await otherPage.close();

  await settings.setting('matching.minimumAnswers').fill('1');
  await settings.saveExpectingConflict();
  expect((await svc.getAppSettings())?.matching).toEqual({ organizationMatching: 'answersOnly' });
  await settings.save();
  expect((await svc.getAppSettings())?.matching).toEqual({ minimumAnswers: 1, organizationMatching: 'answersOnly' });

  await settings.saveText('dynamic.frontPage.startButton', REWORDED);
});

test('a mass mail reaches the invited candidates once', async ({ page }, testInfo) => {
  await signInToAdminApp(page, persona);
  await openAdminPage(page, 'AdminAppContestantList', { entityType: 'candidate' });
  const list = createAdminContestantsList(page);
  await list.selectAll(CANDIDATES.length);
  await list.writeMail();
  const mailing = createAdminMailing(page);
  await mailing.write({
    subject: MAIL_SUBJECT,
    body: 'Dear {{candidate.first_name}}, please check your answers.'
  });
  await checkState(
    page,
    { name: 'admin-mailing-ready', routeId: 'AdminAppMailing', contentTestId: MAILING_TEST_IDS.count },
    testInfo
  );
  await mailing.sendCopy();
  const copy = await createEmailBucket(null, persona.email).getEmail(MAIL_SUBJECT);
  expect(copy.text).toContain('please check your answers.');
  const address = new URL(page.url()).pathname;
  await page.goto(`${localePath('fi')}${address}`, { waitUntil: 'domcontentloaded' });
  await mailing.expectReady();
  await expectNoEnglishLeak(page, 'fi', 'admin-mailing-ready');
  await page.goto(address, { waitUntil: 'domcontentloaded' });
  await mailing.send();
  await mailing.expectSent();
  for (const { email, first } of CANDIDATES) {
    const bucket = createEmailBucket(null, email);
    const mail = await bucket.getEmail(MAIL_SUBJECT);
    expect(mail.text).toContain(`Dear ${first},`);
    expect(await bucket.listSubjects()).toHaveLength(1);
  }
  await checkState(
    page,
    { name: 'admin-mailing-sent', routeId: 'AdminAppMailing', contentTestId: MAILING_TEST_IDS.progress },
    testInfo
  );
});

test('an announcement of the invitations reaches the same people once', async ({ page }, testInfo) => {
  await signInToAdminApp(page, persona);
  await openAdminPage(page, 'AdminAppContestantList', { entityType: 'candidate' });
  const list = createAdminContestantsList(page);
  await list.selectAll(CANDIDATES.length);
  await list.announce(CANDIDATES.length);
  await openAdminPage(page, 'AdminAppMailings');
  // The mailings of earlier runs stay in the list, and only this run's name this admin.
  await page
    .getByRole('row')
    .filter({ hasText: persona.email })
    .getByRole('link', { name: messageOf('adminApp.mailings', 'announcement.name'), exact: true })
    .click();
  await createAdminMailing(page).expectSent();
  for (const { email } of CANDIDATES) {
    const bucket = createEmailBucket(null, email);
    await expect.poll(async () => (await bucket.listSubjects()).length, { timeout: TIMEOUTS.slowPage }).toBe(2);
    const mail = await bucket.getEmail(0);
    expect(mail.subject).not.toBe(MAIL_SUBJECT);
    expect(mail.text).toContain('/contestant/register');
  }
  await checkState(
    page,
    { name: 'admin-announcement', routeId: 'AdminAppMailing', contentTestId: MAILING_TEST_IDS.announcement },
    testInfo
  );
});

test('the project is opened and a voter gets the confirmed candidates in the order of agreement', async ({
  page,
  browser
}) => {
  await signInToAdminApp(page, persona);
  // An alliance no party is in and a faction no candidate is in are published too, and neither may stop the voter app.
  const place = { election: ELECTION, constituency: DISTRICTS[0] };
  for (const [collection, table] of [
    [ADMIN_COLLECTIONS.alliances, 'alliances'],
    [ADMIN_COLLECTIONS.factions, 'factions']
  ] as const) {
    const [{ id }] = await svc.rowsOf(table);
    await openAdminPage(page, collection.edit, { id: String(id) });
    await createAdminNominationDialog(page).addConfirmed(place);
  }
  const nominations = await svc.rowsOf('nominations');
  expect(nominations.filter(({ alliance_id }) => alliance_id).map(({ confirmed }) => confirmed)).toEqual([true]);
  expect(nominations.filter(({ faction_id }) => faction_id).map(({ confirmed }) => confirmed)).toEqual([true]);

  const settings = createAdminSettings(page);
  await settings.openGroup('project');
  await settings.setting('open_for_voters').click();
  await settings.saveWithEffects();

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
  await page.getByRole('radio', { name: 'JSON' }).check();
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByTestId('admin-export-download').click()
  ]);
  const buffer = await readFile(await download.path());
  for (const { email } of CANDIDATES) expect(buffer.toString()).not.toContain(email);

  await openAdminPage(page, 'AdminAppProjectFile');
  const importer = createAdminImportDialog(page, {
    open: 'admin-project-file-import',
    dialog: 'admin-project-file-import-dialog'
  });
  await importer.open();
  await importer.choose({ name: 'project.json', mimeType: 'application/json', buffer });
  await importer.check();
  await expect(importer.noChanges()).toBeVisible();
});

test('the nomination dialog and the page of a new candidate are checked', async ({ page }, testInfo) => {
  await signInToAdminApp(page, persona);
  await createAdminSettings(page).allowCandidatesBy('code');
  const [{ id: allianceId }] = await svc.rowsOf('alliances');
  await reachAndCheck(
    page,
    {
      routeId: 'AdminAppAlliance',
      name: 'admin-alliance-nomination',
      contentTestId: NOMINATION_TEST_IDS.dialog,
      reach: async (reached) => {
        await openAdminPage(reached, 'AdminAppAlliance', { id: String(allianceId) });
        await createAdminNominationDialog(reached).open(ELECTION);
      }
    },
    testInfo
  );
  await reachAndCheck(
    page,
    {
      routeId: 'AdminAppContestantNew',
      name: 'admin-new-candidate-email',
      contentTestId: NEW_CANDIDATE_TEST_IDS.invitationEmail,
      reach: async (reached) => {
        const candidate = createAdminNewCandidate(reached);
        await candidate.open();
        await candidate.chooseElection(ELECTION);
        await candidate.chooseEmailInvitation();
      }
    },
    testInfo
  );
  await reachAndCheck(
    page,
    {
      routeId: 'AdminAppContestantNew',
      name: 'admin-new-candidate-code',
      contentTestId: NEW_CANDIDATE_TEST_IDS.code,
      reach: async (reached) => {
        const candidate = createAdminNewCandidate(reached);
        await candidate.open();
        await candidate.createWithCode({ firstName: 'Dagmar', lastName: `Ek ${randomUUID().slice(0, 8)}` });
      }
    },
    testInfo
  );
  // One in each theme.
  expect((await svc.rowsOf('candidates')).filter(({ first_name }) => first_name === 'Dagmar')).toHaveLength(2);
});

test('the dialogs of a file export and import are checked', async ({ page }, testInfo) => {
  await signInToAdminApp(page, persona);
  await reachAndCheck(
    page,
    {
      routeId: 'AdminAppContestantList',
      name: 'admin-contestants-export',
      contentTestId: EXPORT_TEST_IDS.options,
      reach: async (reached) => {
        await openAdminPage(reached, 'AdminAppContestantList', { entityType: 'candidate' });
        await createAdminExportDialog(reached, {
          open: 'admin-contestants-export',
          dialog: 'admin-contestants-export-dialog'
        }).open();
      }
    },
    testInfo
  );

  // The election is given another group than the stored one, which the import keeps unless it is told to remove it.
  const [election] = await svc.rowsOf('elections');
  const structure = {
    format: 'openvaa-structure',
    version: 1,
    elections: [{ external_id: election.external_id, constituency_groups: ['wards'] }],
    constituency_groups: [{ external_id: 'wards', name: inEveryLocale('Wards') }]
  };
  await reachAndCheck(
    page,
    {
      routeId: 'AdminAppElections',
      name: 'admin-elections-import-left-out',
      contentTestId: IMPORT_TEST_IDS.removeLinks,
      reach: async (reached) => {
        await openAdminPage(reached, 'AdminAppElections');
        const importer = createAdminImportDialog(reached, {
          open: 'admin-elections-import',
          dialog: 'admin-elections-import-dialog'
        });
        await importer.open();
        await importer.choose({
          name: 'structure.json',
          mimeType: 'application/json',
          buffer: Buffer.from(JSON.stringify(structure))
        });
        await importer.check();
      }
    },
    testInfo
  );

  await reachAndCheck(
    page,
    {
      routeId: 'AdminAppContestantList',
      name: 'admin-contestants-import-codes',
      contentTestId: IMPORT_TEST_IDS.codes,
      // An open invitation gets no second code, so each theme imports a candidate of its own.
      reach: async (reached) => {
        const key = `elsa-${randomUUID().slice(0, 8)}`;
        await openAdminPage(reached, 'AdminAppContestantList', { entityType: 'candidate' });
        const importer = createContestantsImport(reached);
        await importer.open();
        await importer.choose(
          csv('codes.csv', [
            ['format_version', 'kind', 'external_id', 'first_name', 'last_name', 'invitation'],
            ['1', 'candidate', key, 'Elsa', 'Nyman', 'code']
          ])
        );
        await importer.check();
        await importer.commit();
      }
    },
    testInfo
  );
  expect((await svc.rowsOf('candidates')).filter(({ first_name }) => first_name === 'Elsa')).toHaveLength(2);
  expect(await svc.rowsOf('constituency_groups')).toHaveLength(1);
});

test('codes are made for the candidates not yet invited by email, and the file they are in lets one register', async ({
  page,
  browser
}) => {
  await signInToAdminApp(page, persona);
  await openAdminPage(page, 'AdminAppContestantList', { entityType: 'candidate' });
  const candidates = await svc.rowsOf('candidates');
  await createAdminContestantsList(page).selectAll(candidates.length);
  const file = await createAdminContestantsList(page).makeCodes({ existing: 'replace' });
  const rows = await readSheet(file);
  expect(rows).toHaveLength(candidates.length - CANDIDATES.length);
  expect(new Set(rows.map(([, , code]) => code)).size, 'a code of each one’s own').toBe(rows.length);

  const context = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  const registerPage = createContestantRegisterPage(await context.newPage());
  await registerPage.open();
  await registerPage.chooseMode('code');
  await registerPage.typeCode(rows[0][2]);
  await registerPage.pressContinue();
  await registerPage.expectEmailEntryShown();
  await context.close();
});

test('a nomination is changed and removed, and a faction with one is deleted once its name is typed', async ({
  page
}) => {
  await signInToAdminApp(page, persona);
  const [alliance] = await svc.rowsOf('alliances');
  await openAdminPage(page, 'AdminAppAlliance', { id: String(alliance.id) });
  const dialog = createAdminNominationDialog(page);
  await dialog.unconfirmFirst();
  expect(await nominationsOf('alliance_id')).toEqual([false]);
  await dialog.removeFirst();
  expect(await nominationsOf('alliance_id')).toEqual([]);

  const [faction] = await svc.rowsOf('factions');
  await openAdminPage(page, 'AdminAppFaction', { id: String(faction.id) });
  await createAdminCollectionEditor(page, ADMIN_COLLECTIONS.factions.testId).deleteNamed(FACTION);
  expect(await svc.rowsOf('factions')).toEqual([]);
  expect(await nominationsOf('faction_id')).toEqual([]);
});
