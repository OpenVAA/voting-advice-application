import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';
import {
  createAdminContestantPage,
  rpcAs,
  sessionContextOf,
  sessionCookieNameOf,
  signInToAdminApp
} from '../../fixtures/admin/adminContestants.fixture';
import {
  assertNothingLeft,
  assertRowsRestored,
  createdParties,
  createReviewPersonas,
  entityIdOf,
  insertProvisional,
  nominationOf,
  openNominationsAs,
  openQueue,
  removeReviewPersonas,
  restoreReviewRows,
  reviewRows,
  signInAs
} from '../../fixtures/admin/adminPendingTasks.fixture';
import { createContestantActAsBanner } from '../../fixtures/contestant/contestantActAsBanner.fixture';
import { createContestantEntityPages } from '../../fixtures/contestant/contestantEntityPages.fixture';
import { createContestantNominationEditor } from '../../fixtures/contestant/contestantNominationEditor.fixture';
import { createContestantProfilePage } from '../../fixtures/contestant/contestantProfilePage.fixture';
import { createEmailBucket } from '../../fixtures/shared/emailBucket.fixture';
import { TIMEOUTS } from '../../helpers';
import { CONSTITUENCY_EXTERNAL_IDS, ELECTION_EXTERNAL_IDS } from '../../utils/adminContestantsData';
import {
  fullNameOf,
  NAME_TEST_IDS as N,
  NO_TASK_SEARCH,
  OUTCOME_MAIL_SUBJECT,
  PANEL_TEST_IDS as P,
  QUEUE_TEST_IDS as T,
  REGIONAL_ELECTION_NAME,
  REQUESTED_NAME,
  REVIEW_CANDIDATES,
  REVIEW_NAME_PREFIX,
  REVIEW_NEW_PARTY_NAME,
  REVIEW_NOMINEE_SEARCH,
  REVIEW_PARTY,
  REVIEW_PARTY_NAME
} from '../../utils/adminNominationReviewData';
import { ok, svc } from '../../utils/adminNominationReviewRows';
import { buildRoute } from '../../utils/buildRoute';
import { E2E_PROJECT_ID, SupabaseAdminClient } from '../../utils/supabaseAdminClient';
import { testIds } from '../../utils/testIds';
import { declareLightAndDarkScans } from '../../utils/themedAxeScans';
import type { Browser, Locator, Page } from '@playwright/test';
import type { ReviewPersona, ReviewPersonas } from '../../fixtures/admin/adminPendingTasks.fixture';
import type { ContestantNominationEditorFixture } from '../../fixtures/contestant/contestantNominationEditor.fixture';
import type { ReviewCandidateKey } from '../../utils/adminNominationReviewData';

/**
 * # The Admin App's nomination review
 *
 * An admin of the project resolves the parties contestants asked for, the parties contestants made and the nominations that wait for a confirmation, corrects a contestant's nominations in the contestant page's Nominations panel and decides a confirmed contestant's name change request, on rows the base dataset reserves for these tests; the contestant sees and is mailed what came of each request, and an editor the contestant had open never writes over the admin.
 *
 * ## The cases
 *
 * - `dataset:` the reserved candidates, the reserved party and the candidates' nominations are seeded as the tests expect them: unconfirmed, with no parent, A and B asking for the reserved party and C for a party no row is named.
 * - `queue:` the kind filter and a search by the requested name find the group of A and B, which names the election and both candidates with their constituencies and says that accepting links them to the reserved party; the address holds the kind and the search.
 * - `queue:` resolving the group with B deselected links A to the reserved party: A's editor is mailed in the stored language, sees on the nominations page that the request was linked and dismisses it, and B is still waiting.
 * - `queue:` creating the party C asks for, with an edited name and a logo chosen in the same dialog, creates it confirmed with the logo stored; C sees that it was added, and the party's nomination waits unconfirmed.
 * - `queue:` rejecting A's request with a reason leaves the nomination with no parent and unconfirmed; A sees the reason as text and is mailed it.
 * - `queue:` a bulk Accept over both groups says it links one and creates one before it does, then reports both; a bulk Reject with one reason reports each group.
 * - `queue:` a party a contestant made is confirmed, merged into the reserved party and removed from its row; removing it tells A and mails A's editor.
 * - `queue:` a bulk Accept over D's and E's unconfirmed nominations confirms both, and D and E stay unconfirmed.
 * - `queue:` a project editor sees the queue with no checkbox, bar or action; a candidate and another project's admin are shown no queue and their action call is refused, beside the admin who is shown the bar and whose call is answered.
 * - `panel:` A's requested, B's provisional and D's parentless nomination are listed with their status, symbol and confirmation, A's after a link as linked, and Edit nominations opens A's nominations acting as A.
 * - `panel:` on D, the admin saves a symbol, confirms and unconfirms the nomination after a prompt that says what voters will see, and confirms all; A's requested nomination offers no confirm; the history lists the symbol and the confirmations by the admin.
 * - `panel:` a project editor sees D's nomination with no symbol field, no confirm and no Confirm all, beside the admin who is shown them.
 * - `conflict:` with D's or A's nomination editor opened before, a symbol saved in the panel, a confirm in the panel and a link in Pending tasks each refuse the editor's save, which then shows the admin's version.
 * - `name:` the confirmed candidate's editor requests a name change from the profile, the admin approves it in Pending tasks, and the profile shows the new name and the approval, which is mailed.
 * - `name:` a rejection with a reason shows as not accepted with the reason as text until dismissed, and the mail carries the reason.
 * - `name:` an approval while the profile holds an unsaved edit refuses the profile's save, which keeps the draft and shows the new name.
 * - `name:` D, unconfirmed, is offered no request; an admin acting as the confirmed candidate sees the pending request and a decision with no request or dismiss control.
 * - Axe scans, light and dark: the filtered queue with a selection and the bar, a search that finds nothing, the resolve dialog with a member deselected, the create-party dialog, the merge dialog, the bulk-reject confirmation with a reason, the result report, A's nominations page with a notice, the Nominations panel, its confirm prompt, the profile's name change dialog, the profile with a pending request and a decision, and the queue's name-change Approve and Reject prompts.
 *
 * ## What it writes
 *
 * Users whose address begins with the spec's own prefix: a project admin, a project editor, an admin of the stack's default project only, and the editor of each reserved candidate, each editor with a stored language. Each describe makes its own. The tests write on the reserved rows, which stay unconfirmed whenever a test confirms one of their nominations; the confirmed candidate's nomination is never confirmed, and a party a test creates is confirmed with its nomination never confirmed. `beforeEach` puts the reserved rows back as the dataset seeds them, names and confirmation included, deletes the parties the tests created with their logos, the reserved party's nominations, the requests and the outcome notices, and puts the stored languages back; `afterAll` does the same, removes the users and asserts that nothing is left. A contestant's refused save stores nothing, so no answer is restored. Audit rows stay: they go only with the project.
 *
 * Rigidity contract: HARD assertions only (no expect.soft / try-catch / .catch around an expectation). No expectation takes a password as its subject.
 */

test.use({ storageState: { cookies: [], origins: [] } });

const LOGO = fileURLToPath(new URL('../../data/assets/test-poster.jpg', import.meta.url));
const GROUP = `${REVIEW_PARTY_NAME} · ${REGIONAL_ELECTION_NAME}`;
const NEW_GROUP = `${REVIEW_NEW_PARTY_NAME} · ${REGIONAL_ELECTION_NAME}`;
const RENAMED_PARTY = `${REVIEW_NEW_PARTY_NAME} Renamed`;
const REASON = 'Not a registered party <b>yet</b>.';
const REQUESTED_PARTY = { kind: 'requested-party', q: REVIEW_PARTY_NAME };

/** The queue's row whose subject cell holds `subject`. */
function rowOf(page: Page, subject: string): Locator {
  return page.getByTestId(T.row).filter({ has: page.getByTestId(T.subject).filter({ hasText: subject }) });
}

/** The selection checkbox of a row, named after its subject. */
function checkboxOf(page: Page, subject: string): Locator {
  return page.getByRole('checkbox', { name: `Select ${subject}`, exact: true });
}

/** Wait for the result report to list `count` rows, each done, with focus on its heading. */
async function expectAllDone(page: Page, count: number): Promise<void> {
  await expect(page.getByTestId(T.resultHeading)).toBeFocused({ timeout: TIMEOUTS.slowPage });
  await expect(page.getByTestId(T.resultRow)).toHaveCount(count);
  for (const row of await page.getByTestId(T.resultRow).all()) await expect(row).toContainText('Done.');
}

/** Open the resolve dialog of a group row. */
async function openResolve(page: Page, subject: string): Promise<Locator> {
  await rowOf(page, subject).getByTestId(T.resolve).click();
  const dialog = page.getByTestId(T.resolveDialog);
  await expect(dialog).toBeVisible({ timeout: TIMEOUTS.page });
  return dialog;
}

/** The checkbox of one member in the resolve dialog. */
function memberOf(dialog: Locator, key: ReviewCandidateKey): Locator {
  return dialog
    .getByTestId(T.resolveMember)
    .filter({ hasText: fullNameOf(key) })
    .getByRole('checkbox');
}

/** The subjects of the mail an address holds now. */
function mailsTo(persona: ReviewPersona): Promise<Array<string>> {
  return createEmailBucket(null, persona.email).listSubjects();
}

/** Wait until the address holds `count` mails, then answer the plain text of the newest one with the subject. */
async function newestMail(persona: ReviewPersona, count: number, subject: RegExp): Promise<string> {
  await expect.poll(async () => (await mailsTo(persona)).length, { timeout: TIMEOUTS.slowPage * 3 }).toBe(count);
  return (await createEmailBucket(null, persona.email).getEmail(subject)).text;
}

/** A new browser context in which an editor opens its candidate's nominations page. */
async function nominationsPageOf(browser: Browser, editor: ReviewPersona, key: ReviewCandidateKey): Promise<Page> {
  const context = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  const page = await context.newPage();
  await openNominationsAs(page, editor, key);
  return page;
}

/** The one nomination card of a reserved candidate on its nominations page. */
async function cardOf(page: Page): Promise<Locator> {
  const card = page.getByTestId(T.nomination);
  await expect(card).toHaveCount(1, { timeout: TIMEOUTS.slowPage });
  return card;
}

const NAME_CHANGE = { kind: 'name-change', q: fullNameOf('name') };
const ADMIN_SYMBOL = '9814';
const EDITOR_SYMBOL = '7714';
const CARD = { election: REGIONAL_ELECTION_NAME };
const NAME_REASON = 'The name differs from the <i>register</i>.';
const REQUESTED_NAMES = `${REQUESTED_NAME.firstName} ${REQUESTED_NAME.lastName}`;
const REJECTED_NAME = { firstName: 'Refused', lastName: 'Renamed Hotel' };
const REJECTED_NAMES = `${REJECTED_NAME.firstName} ${REJECTED_NAME.lastName}`;
const LINK_QUESTION = /\[qu-info-text-link\]/;
const LINK_DRAFT = 'https://example.org/renamed';
const NAME_ENTITY = { entityType: 'candidate' as const, externalId: REVIEW_CANDIDATES.name.externalId };
const STATUS = {
  requested: 'Requested, awaiting review',
  provisional: 'Created by the contestant, not yet confirmed',
  linked: 'Linked',
  none: 'No parent'
};
const HISTORY = {
  symbol: "Changed a nomination's symbol",
  confirm: 'Confirmed a nomination',
  unconfirm: 'Unconfirmed a nomination'
};
/** The constituency of the nomination each editor opens in the nomination editor. */
const EDITED_CONSTITUENCY: Partial<Record<ReviewCandidateKey, string>> = {
  a: CONSTITUENCY_EXTERNAL_IDS.regionNorth,
  d: CONSTITUENCY_EXTERNAL_IDS.regionSouth
};

/** Open a reserved candidate's page in the Admin App and answer the one row of its Nominations panel. */
async function openPanelOf(page: Page, key: ReviewCandidateKey): Promise<Locator> {
  await createAdminContestantPage(page).open('candidate', await entityIdOf(REVIEW_CANDIDATES[key].externalId));
  const row = page.getByTestId(P.panel).getByTestId(P.row);
  await expect(row).toHaveCount(1, { timeout: TIMEOUTS.slowPage });
  return row;
}

/** Wait for the contestant page's status line to announce `text`. */
async function expectStatus(page: Page, text: string): Promise<void> {
  await expect(page.getByTestId(P.pageStatus)).toHaveText(text, { timeout: TIMEOUTS.slowPage });
}

/** The property a step sets on the Nominations panel to see, after a write, that the page has drawn it afresh. */
const PANEL_MARK = 'e2eBeforeWrite';

/**
 * Make a write in the Nominations panel and wait until the page has drawn the panel afresh from the nominations as they now are, which it does whenever a nomination's version changes. A control pressed before that is gone with the panel it was in.
 */
async function writeInPanel(page: Page, write: () => Promise<void>, notice: string): Promise<void> {
  const panel = page.getByTestId(P.panel);
  await panel.evaluate((element, mark) => Reflect.set(element, mark, true), PANEL_MARK);
  await write();
  await expectStatus(page, notice);
  await expect
    .poll(() => panel.evaluate((element, mark) => Reflect.get(element, mark) === true, PANEL_MARK), {
      message: 'the panel is drawn afresh',
      timeout: TIMEOUTS.slowPage
    })
    .toBe(false);
}

/** Save a symbol in a row of the Nominations panel. */
async function saveSymbol(page: Page, row: Locator, symbol: string): Promise<void> {
  await writeInPanel(
    page,
    async () => {
      await row.getByTestId(P.symbolInput).fill(symbol);
      await row.getByTestId(P.symbolSave).click();
    },
    'The number was saved.'
  );
}

/** Confirm a row of the Nominations panel, or remove its confirmation, through the prompt beside it, which says `prompt`. */
async function toggleConfirmed(page: Page, row: Locator, prompt: string, notice: string): Promise<void> {
  await writeInPanel(
    page,
    async () => {
      await row.getByTestId(P.confirm).click();
      await expect(row.getByTestId(P.confirmPrompt)).toContainText(prompt);
      await row.getByTestId(P.confirmConfirm).click();
    },
    notice
  );
}

/** Link a reserved candidate's nomination to the reserved party as the admin, through the queue's database function. */
async function linkToReviewParty(admin: ReviewPersona, key: ReviewCandidateKey): Promise<void> {
  const nomination = await nominationOf(key);
  const link = {
    action: 'link',
    members: [{ id: nomination.id, version: nomination.updated_at }],
    parent_entity_id: await entityIdOf(REVIEW_PARTY.externalId)
  };
  const answer = await rpcAs(admin, 'admin_nomination_actions', { p_project_id: E2E_PROJECT_ID, p_actions: [link] });
  expect(answer.body).toMatchObject({ results: [{ index: 0, outcome: 'done' }] });
}

/** A new browser context in which an editor opens the details step of its candidate's nomination editor and types a symbol it does not save. */
async function nominationEditorOf(
  browser: Browser,
  editor: ReviewPersona,
  key: ReviewCandidateKey
): Promise<{ page: Page; editor: ContestantNominationEditorFixture }> {
  const context = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  const page = await context.newPage();
  await signInAs(page, editor, key);
  const nominationEditor = createContestantNominationEditor(page, new SupabaseAdminClient());
  await nominationEditor.openStep(
    { entityType: 'candidate', externalId: REVIEW_CANDIDATES[key].externalId },
    'details',
    {
      elections: [ELECTION_EXTERNAL_IDS.regional],
      constituencies: [EDITED_CONSTITUENCY[key] ?? '']
    }
  );
  await nominationEditor.expectStep('details');
  await nominationEditor.typeSymbol(CARD, EDITOR_SYMBOL);
  return { page, editor: nominationEditor };
}

/** A new browser context in which an editor opens its candidate's profile. */
async function profileOf(browser: Browser, editor: ReviewPersona, key: ReviewCandidateKey): Promise<Page> {
  const context = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  const page = await context.newPage();
  await signInAs(page, editor, key);
  await createContestantProfilePage(page).open();
  return page;
}

/**
 * Open the profile's name change dialog and type the requested names. The dialog moves focus to its first field a moment after it opens, so the names are typed only once it has: text typed into another field before then can land in the first field.
 */
async function fillNameRequest(page: Page): Promise<void> {
  await page.getByTestId(N.open).click();
  await expect(page.getByTestId(N.dialog)).toBeVisible({ timeout: TIMEOUTS.page });
  await expect(page.getByTestId(N.firstName)).toBeFocused({ timeout: TIMEOUTS.page });
  await page.getByTestId(N.firstName).fill(REQUESTED_NAME.firstName);
  await page.getByTestId(N.lastName).fill(REQUESTED_NAME.lastName);
}

/** Send the requested names from the profile and wait for the request to show as pending. */
async function requestThroughProfile(page: Page): Promise<void> {
  await fillNameRequest(page);
  await page.getByTestId(N.submit).click();
  await expect(page.getByTestId(N.pending)).toHaveText(
    `Requested: ${REQUESTED_NAMES}. Waiting for the administrators.`,
    {
      timeout: TIMEOUTS.slowPage
    }
  );
}

/** Approve the confirmed candidate's pending name change in Pending tasks. */
async function approveInQueue(page: Page): Promise<void> {
  await openQueue(page, NAME_CHANGE);
  const row = rowOf(page, fullNameOf('name'));
  await row.getByTestId(N.approve).click();
  await expect(row.getByTestId(N.approvePrompt)).toContainText(REQUESTED_NAMES);
  await row.getByTestId(N.approveConfirm).click();
  await expectAllDone(page, 1);
}

test.describe('the reserved review rows', () => {
  test('dataset: the reserved review rows are seeded unconfirmed with the expected requests', async () => {
    for (const key of Object.keys(REVIEW_CANDIDATES) as Array<ReviewCandidateKey>) {
      const seeded = REVIEW_CANDIDATES[key];
      const [row] = await reviewRows('candidates', 'external_id', [seeded.externalId]);
      expect(row, key).toMatchObject({
        first_name: seeded.firstName,
        last_name: seeded.lastName,
        confirmed: seeded.confirmed
      });
      const nomination = await nominationOf(key);
      expect(nomination, key).toMatchObject({
        candidate_id: row.id,
        confirmed: false,
        parent_nomination_id: null,
        election_symbol: seeded.nomination.electionSymbol,
        custom_data: seeded.nomination.requested ? { requestedParentOrganization: seeded.nomination.requested } : null
      });
      const [constituency] = await reviewRows('constituencies', 'id', [String(nomination.constituency_id)]);
      expect(constituency.name, key).toEqual({ en: seeded.nomination.constituency });
    }
    const [party] = await reviewRows('organizations', 'external_id', [REVIEW_PARTY.externalId]);
    expect(party).toMatchObject({ name: { en: REVIEW_PARTY_NAME }, confirmed: false });
    expect(await reviewRows('nominations', 'organization_id', [String(party.id)])).toEqual([]);
  });
});

test.describe("the Admin App's Pending tasks queue", () => {
  let personas: ReviewPersonas;

  test.beforeAll(async () => {
    personas = await createReviewPersonas();
  });

  test.beforeEach(async () => {
    await restoreReviewRows(personas);
  });

  test.afterAll(async () => {
    await restoreReviewRows();
    await removeReviewPersonas();
    await assertNothingLeft();
  });

  test('queue: the kind filter and a search by the requested name find the group, its candidates and constituencies and what accepting does, and the address holds both', async ({
    page
  }) => {
    await signInToAdminApp(page, personas.admin);
    await openQueue(page);
    await page.getByTestId(T.filterKind).selectOption('requested-party');
    await page.getByTestId(T.searchInput).fill(REVIEW_PARTY_NAME);
    await page.getByTestId(T.apply).click();
    await expect(page).toHaveURL(
      (url) => url.searchParams.get('kind') === 'requested-party' && url.searchParams.get('q') === REVIEW_PARTY_NAME,
      { timeout: TIMEOUTS.slowPage }
    );
    await expect(page.getByTestId(T.row)).toHaveCount(1);
    const row = rowOf(page, GROUP);
    await expect(row.getByTestId(T.subject)).toHaveText(`${GROUP} · 2 candidates`);
    for (const key of ['a', 'b'] as const)
      await expect(row.getByTestId(T.details)).toContainText(
        `${fullNameOf(key)}, ${REVIEW_CANDIDATES[key].nomination.constituency}`
      );
    await expect(row.getByTestId(T.acceptEffect)).toHaveText(`Accept links these nominations to ${REVIEW_PARTY_NAME}.`);
  });

  test('queue: linking the group with one member deselected links the other, which is mailed in its language and sees the notice until dismissed, and the deselected one still waits', async ({
    browser,
    page
  }) => {
    const mailsOfA = (await mailsTo(personas.editors.a)).length;
    const mailsOfB = (await mailsTo(personas.editors.b)).length;
    await signInToAdminApp(page, personas.admin);
    await openQueue(page, REQUESTED_PARTY);
    const dialog = await openResolve(page, GROUP);
    await memberOf(dialog, 'b').uncheck();
    await dialog.getByTestId(T.resolveParent).selectOption({ label: REVIEW_PARTY_NAME });
    await dialog.getByTestId(T.resolveLink).click();
    await expectAllDone(page, 1);

    const [partyNomination] = await reviewRows('nominations', 'organization_id', [
      await entityIdOf(REVIEW_PARTY.externalId)
    ]);
    expect(await nominationOf('a')).toMatchObject({ parent_nomination_id: partyNomination.id, confirmed: false });
    expect((await nominationOf('b')).custom_data).toEqual({ requestedParentOrganization: REVIEW_PARTY_NAME });

    const mail = await newestMail(personas.editors.a, mailsOfA + 1, OUTCOME_MAIL_SUBJECT.fi);
    expect(mail).toContain(`”${REVIEW_PARTY_NAME}”: ehdokkuutesi on nyt liitetty kohteeseen ”${REVIEW_PARTY_NAME}”.`);
    expect(await mailsTo(personas.editors.b)).toHaveLength(mailsOfB);

    const pageOfA = await nominationsPageOf(browser, personas.editors.a, 'a');
    const notice = (await cardOf(pageOfA)).getByTestId(T.notice);
    await expect(notice).toContainText(`Your requested party was linked to ${REVIEW_PARTY_NAME}.`, {
      timeout: TIMEOUTS.slowPage
    });
    await notice.getByTestId(T.noticeDismiss).click();
    await expect(pageOfA.getByTestId(T.notice)).toHaveCount(0, { timeout: TIMEOUTS.slowPage });
    await pageOfA.context().close();

    const pageOfB = await nominationsPageOf(browser, personas.editors.b, 'b');
    await expect((await cardOf(pageOfB)).getByTestId(T.requestedParent)).toBeVisible({ timeout: TIMEOUTS.slowPage });
    await expect(pageOfB.getByTestId(T.notice)).toHaveCount(0);
    await pageOfB.context().close();
  });

  test('queue: creating the requested party with an edited name and a logo from the same dialog creates it confirmed with the logo stored, the contestant sees it added, and its nomination waits unconfirmed', async ({
    browser,
    page
  }) => {
    await signInToAdminApp(page, personas.admin);
    await openQueue(page, { kind: 'requested-party', q: REVIEW_NEW_PARTY_NAME });
    const dialog = await openResolve(page, NEW_GROUP);
    await dialog.getByTestId(T.resolveCreate).click();
    const create = page.getByTestId(T.createParty);
    await expect(create).toBeVisible({ timeout: TIMEOUTS.page });
    const name = create.getByTestId(T.createPartyName).getByRole('textbox').first();
    await expect(name).toHaveValue(REVIEW_NEW_PARTY_NAME);
    await name.fill(RENAMED_PARTY);
    const chooser = page.waitForEvent('filechooser');
    await create.getByTestId(T.createPartyImage).getByTestId(testIds.shared.inputImageUpload).click();
    await (await chooser).setFiles(LOGO);
    await create.getByTestId(T.createPartySubmit).click();
    await expectAllDone(page, 1);

    await expect
      .poll(
        async () => (await createdParties()).map(({ name, confirmed, image }) => ({ name, confirmed, image: !!image })),
        {
          timeout: TIMEOUTS.slowPage
        }
      )
      .toEqual([{ name: { en: RENAMED_PARTY }, confirmed: true, image: true }]);
    const [created] = await createdParties();
    expect(String((created.image as { path?: unknown }).path)).toMatch(
      new RegExp(`^${E2E_PROJECT_ID}/organizations/${created.id}/[0-9a-f-]+\\.[a-z]+$`)
    );

    const pageOfC = await nominationsPageOf(browser, personas.editors.c, 'c');
    await expect((await cardOf(pageOfC)).getByTestId(T.notice)).toContainText(
      `Your requested party was added as ${RENAMED_PARTY}.`,
      { timeout: TIMEOUTS.slowPage }
    );
    await pageOfC.context().close();

    await openQueue(page, { kind: 'unconfirmed', q: RENAMED_PARTY });
    await expect(rowOf(page, RENAMED_PARTY)).toHaveCount(1);
    const [nomination] = await reviewRows('nominations', 'organization_id', [created.id]);
    expect(nomination.confirmed).toBe(false);

    await restoreReviewRows(personas);
    await assertRowsRestored();
  });

  test('queue: rejecting a request with a reason leaves the nomination parentless and unconfirmed, and the contestant sees the reason as text and is mailed it', async ({
    browser,
    page
  }) => {
    const mailsOfA = (await mailsTo(personas.editors.a)).length;
    await signInToAdminApp(page, personas.admin);
    await openQueue(page, REQUESTED_PARTY);
    const dialog = await openResolve(page, GROUP);
    await memberOf(dialog, 'b').uncheck();
    await dialog.getByTestId(T.resolveReason).fill(REASON);
    await dialog.getByTestId(T.resolveReject).click();
    await expectAllDone(page, 1);

    const rejected = await nominationOf('a');
    expect(rejected).toMatchObject({ parent_nomination_id: null, confirmed: false });
    expect((rejected.custom_data as Record<string, unknown> | null)?.requestedParentOrganization).toBeUndefined();

    const mail = await newestMail(personas.editors.a, mailsOfA + 1, OUTCOME_MAIL_SUBJECT.fi);
    expect(mail).toContain(`”${REVIEW_PARTY_NAME}”.`);
    expect(mail).toContain(`Perustelu: ${REASON}`);

    const pageOfA = await nominationsPageOf(browser, personas.editors.a, 'a');
    const notice = (await cardOf(pageOfA)).getByTestId(T.notice);
    await expect(notice).toContainText(`Your requested party ${REVIEW_PARTY_NAME} was not accepted.`, {
      timeout: TIMEOUTS.slowPage
    });
    await expect(notice.getByTestId(T.noticeReason)).toHaveText(REASON);
    await pageOfA.context().close();
  });

  test('queue: a bulk Accept over two groups says it links one and creates one, then reports both, and a bulk Reject with one reason reports each', async ({
    page
  }) => {
    await signInToAdminApp(page, personas.admin);
    const both = { kind: 'requested-party', q: REVIEW_NAME_PREFIX };
    await openQueue(page, both);
    const byKeyboard = checkboxOf(page, GROUP);
    await byKeyboard.focus();
    await page.keyboard.press('Space');
    await expect(byKeyboard).toBeChecked();
    await checkboxOf(page, NEW_GROUP).check();
    await expect(page.getByTestId(T.bulkCount)).toHaveText('2 tasks selected');
    await page.getByTestId(T.bulkAccept).click();
    const counts = page.getByTestId(T.bulkDialog).getByTestId(T.bulkCounts);
    await expect(counts).toContainText('Link to an existing party or alliance: 1');
    await expect(counts).toContainText('Create the requested party or alliance: 1');
    await page.getByTestId(T.bulkConfirm).click();
    await expectAllDone(page, 2);
    const partyId = await entityIdOf(REVIEW_PARTY.externalId);
    expect(await reviewRows('nominations', 'organization_id', [partyId])).toHaveLength(2);
    expect((await createdParties()).map(({ name, confirmed }) => ({ name, confirmed }))).toEqual([
      { name: { en: REVIEW_NEW_PARTY_NAME }, confirmed: true }
    ]);

    await restoreReviewRows(personas);
    await openQueue(page, both);
    await checkboxOf(page, GROUP).check();
    await checkboxOf(page, NEW_GROUP).check();
    await page.getByTestId(T.bulkReject).click();
    await page.getByTestId(T.bulkReason).fill(REASON);
    await page.getByTestId(T.bulkConfirm).click();
    await expectAllDone(page, 2);
    for (const key of ['a', 'b', 'c'] as const) {
      const custom = (await nominationOf(key)).custom_data as Record<string, unknown> | null;
      expect(custom?.requestedParentOrganization, key).toBeUndefined();
    }
  });

  test('queue: a party a contestant made is confirmed, merged and removed from its row, and only the removal tells the contestant and mails its editor', async ({
    browser,
    page
  }) => {
    const nominationOfA = String((await nominationOf('a')).id);
    const mailsOfA = (await mailsTo(personas.editors.a)).length;
    await signInToAdminApp(page, personas.admin);

    const confirmed = await insertProvisional('organization', nominationOfA, personas.editors.a);
    await openQueue(page, { kind: 'provisional', q: confirmed.name });
    await rowOf(page, confirmed.name).getByTestId(T.rowConfirm).click();
    await page.getByTestId(`${T.rowConfirm}-confirm`).click();
    await expectAllDone(page, 1);
    expect((await reviewRows('nominations', 'id', [confirmed.nominationId]))[0].confirmed).toBe(true);

    const merged = await insertProvisional('organization', nominationOfA, personas.editors.a);
    await openQueue(page, { kind: 'provisional', q: merged.name });
    await rowOf(page, merged.name).getByTestId(T.rowMerge).click();
    const mergeDialog = page.getByTestId(T.mergeDialog);
    await mergeDialog.getByTestId(T.mergeParent).selectOption({ label: REVIEW_PARTY_NAME });
    await mergeDialog.getByTestId(T.mergeConfirm).click();
    await expectAllDone(page, 1);
    const [partyNomination] = await reviewRows('nominations', 'organization_id', [
      await entityIdOf(REVIEW_PARTY.externalId)
    ]);
    expect((await nominationOf('a')).parent_nomination_id).toBe(partyNomination.id);
    expect(await mailsTo(personas.editors.a)).toHaveLength(mailsOfA);

    const removed = await insertProvisional('organization', nominationOfA, personas.editors.a);
    await openQueue(page, { kind: 'provisional', q: removed.name });
    await rowOf(page, removed.name).getByTestId(T.rowDelete).click();
    await page.getByTestId(T.deleteReason).fill(REASON);
    await page.getByTestId(`${T.rowDelete}-confirm`).click();
    await expectAllDone(page, 1);
    expect(await reviewRows('nominations', 'id', [removed.nominationId])).toEqual([]);

    const mail = await newestMail(personas.editors.a, mailsOfA + 1, OUTCOME_MAIL_SUBJECT.fi);
    expect(mail).toContain(`Perustelu: ${REASON}`);
    const pageOfA = await nominationsPageOf(browser, personas.editors.a, 'a');
    await expect((await cardOf(pageOfA)).getByTestId(T.notice)).toContainText(
      'The party this nomination stood under was removed. This nomination has no party now.',
      { timeout: TIMEOUTS.slowPage }
    );
    await pageOfA.context().close();
  });

  test('queue: a bulk Accept over two unconfirmed nominations confirms both and leaves their candidates unconfirmed', async ({
    page
  }) => {
    await signInToAdminApp(page, personas.admin);
    await openQueue(page, { kind: 'unconfirmed', q: REVIEW_NOMINEE_SEARCH });
    await expect(page.getByTestId(T.row)).toHaveCount(2);
    await checkboxOf(page, fullNameOf('d')).check();
    await checkboxOf(page, fullNameOf('e')).check();
    await page.getByTestId(T.bulkAccept).click();
    await expect(page.getByTestId(T.bulkCounts)).toHaveText('Confirm: 2');
    await page.getByTestId(T.bulkConfirm).click();
    await expectAllDone(page, 2);
    for (const key of ['d', 'e'] as const) {
      expect((await nominationOf(key)).confirmed, key).toBe(true);
      const [candidate] = await reviewRows('candidates', 'external_id', [REVIEW_CANDIDATES[key].externalId]);
      expect(candidate.confirmed, key).toBe(false);
    }
  });

  test('queue: a project editor sees the queue read-only, and a candidate and an admin of another project get no queue and are refused the action call', async ({
    browser,
    page
  }) => {
    const queuePath = buildRoute({ route: 'AdminAppPendingTasks', locale: 'en' });
    const unknownRow = { action: 'confirm', id: crypto.randomUUID(), version: new Date().toISOString() };
    const call = { p_project_id: E2E_PROJECT_ID, p_actions: [unknownRow] };

    // The controls: the project's admin is shown the bar and the row actions, and its call is answered row by row.
    await signInToAdminApp(page, personas.admin);
    await openQueue(page, REQUESTED_PARTY);
    await expect(page.getByTestId(T.bulk)).toBeVisible();
    await expect(checkboxOf(page, GROUP)).toBeVisible();
    await expect(rowOf(page, GROUP).getByTestId(T.resolve)).toBeVisible();
    const answered = await rpcAs(personas.admin, 'admin_nomination_actions', call);
    expect(answered.status).toBe(200);
    expect(answered.body).toMatchObject({ results: [{ index: 0, outcome: 'not-found' }] });
    const cookieName = await sessionCookieNameOf(page);

    const editorContext = await browser.newContext({ storageState: { cookies: [], origins: [] } });
    const editorPage = await editorContext.newPage();
    await signInToAdminApp(editorPage, personas.projectEditor);
    await openQueue(editorPage, REQUESTED_PARTY);
    await expect(rowOf(editorPage, GROUP)).toHaveCount(1);
    await expect(editorPage.getByTestId(T.readOnly)).toBeVisible();
    await expect(editorPage.getByRole('checkbox')).toHaveCount(0);
    await expect(editorPage.getByTestId(T.bulk)).toHaveCount(0);
    await expect(editorPage.getByTestId(T.resolve)).toHaveCount(0);
    expect((await rpcAs(personas.projectEditor, 'admin_nomination_actions', call)).code).toBe('42501');
    await editorContext.close();

    for (const persona of [personas.editors.a, personas.otherAdmin]) {
      const context = await sessionContextOf(browser, persona, cookieName);
      const outsider = await context.newPage();
      await outsider.goto(`${queuePath}?kind=requested-party`, { waitUntil: 'domcontentloaded' });
      await expect(outsider).not.toHaveURL(new RegExp(`${queuePath}(\\?|$)`), { timeout: TIMEOUTS.slowPage });
      await expect(outsider.getByTestId(T.table)).toHaveCount(0);
      expect((await rpcAs(persona, 'admin_nomination_actions', call)).code, persona.email).toBe('42501');
      await context.close();
    }
  });

  declareLightAndDarkScans(
    {
      name: 'admin-pending-tasks-selection',
      routeId: 'AdminAppPendingTasks',
      contentTestId: T.bulk,
      open: (page) => signInToAdminApp(page, personas.admin),
      reach: async (page) => {
        await openQueue(page, REQUESTED_PARTY);
        await checkboxOf(page, GROUP).check();
      },
      proveReach: async (page) => {
        await expect(page.getByTestId(T.bulkCount)).toHaveText('1 task selected');
      }
    },
    test
  );

  declareLightAndDarkScans(
    {
      name: 'admin-pending-tasks-no-result',
      routeId: 'AdminAppPendingTasks',
      contentTestId: T.noResult,
      open: (page) => signInToAdminApp(page, personas.admin),
      reach: async (page) => {
        await page.goto(`${buildRoute({ route: 'AdminAppPendingTasks', locale: 'en' })}?q=${NO_TASK_SEARCH}`);
      },
      proveReach: async (page) => {
        await expect(page.getByTestId(T.noResult)).toBeVisible({ timeout: TIMEOUTS.slowPage });
        await expect(page.getByTestId(T.table)).toHaveCount(0);
      }
    },
    test
  );

  declareLightAndDarkScans(
    {
      name: 'admin-pending-tasks-resolve-dialog',
      routeId: 'AdminAppPendingTasks',
      contentTestId: T.resolveDialog,
      open: (page) => signInToAdminApp(page, personas.admin),
      reach: async (page) => {
        await openQueue(page, REQUESTED_PARTY);
        await memberOf(await openResolve(page, GROUP), 'b').uncheck();
      },
      proveReach: async (page) => {
        const dialog = page.getByTestId(T.resolveDialog);
        await expect(memberOf(dialog, 'b')).not.toBeChecked();
        await expect(memberOf(dialog, 'a')).toBeChecked();
      }
    },
    test
  );

  declareLightAndDarkScans(
    {
      name: 'admin-pending-tasks-create-party-dialog',
      routeId: 'AdminAppPendingTasks',
      contentTestId: T.createParty,
      open: (page) => signInToAdminApp(page, personas.admin),
      reach: async (page) => {
        await openQueue(page, { kind: 'requested-party', q: REVIEW_NEW_PARTY_NAME });
        await (await openResolve(page, NEW_GROUP)).getByTestId(T.resolveCreate).click();
      },
      proveReach: async (page) => {
        const create = page.getByTestId(T.createParty);
        await expect(create).toBeVisible({ timeout: TIMEOUTS.page });
        await expect(create.getByTestId(T.createPartyName).getByRole('textbox').first()).toHaveValue(
          REVIEW_NEW_PARTY_NAME
        );
      }
    },
    test
  );

  let mergedName = '';
  declareLightAndDarkScans(
    {
      name: 'admin-pending-tasks-merge-dialog',
      routeId: 'AdminAppPendingTasks',
      contentTestId: T.mergeDialog,
      open: async (page) => {
        const provisional = await insertProvisional(
          'organization',
          String((await nominationOf('a')).id),
          personas.editors.a
        );
        mergedName = provisional.name;
        await signInToAdminApp(page, personas.admin);
      },
      reach: async (page) => {
        await openQueue(page, { kind: 'provisional', q: mergedName });
        await rowOf(page, mergedName).getByTestId(T.rowMerge).click();
      },
      proveReach: async (page) => {
        await expect(page.getByTestId(T.mergeDialog).getByTestId(T.mergeParent)).toBeVisible({
          timeout: TIMEOUTS.page
        });
      }
    },
    test
  );

  declareLightAndDarkScans(
    {
      name: 'admin-pending-tasks-bulk-reject',
      routeId: 'AdminAppPendingTasks',
      contentTestId: T.bulkDialog,
      open: (page) => signInToAdminApp(page, personas.admin),
      reach: async (page) => {
        await openQueue(page, REQUESTED_PARTY);
        await checkboxOf(page, GROUP).check();
        await page.getByTestId(T.bulkReject).click();
        await page.getByTestId(T.bulkReason).fill(REASON);
      },
      proveReach: async (page) => {
        await expect(page.getByTestId(T.bulkReason)).toHaveValue(REASON);
        await expect(page.getByTestId(T.bulkCounts)).toHaveText('Reject: 1');
      }
    },
    test
  );

  declareLightAndDarkScans(
    {
      name: 'admin-pending-tasks-result',
      routeId: 'AdminAppPendingTasks',
      contentTestId: T.result,
      open: (page) => signInToAdminApp(page, personas.admin),
      reach: async (page) => {
        await openQueue(page, REQUESTED_PARTY);
        await checkboxOf(page, GROUP).check();
        await page.getByTestId(T.bulkReject).click();
        await page.getByTestId(T.bulkConfirm).click();
      },
      proveReach: (page) => expectAllDone(page, 1)
    },
    test
  );

  declareLightAndDarkScans(
    {
      name: 'contestant-nominations-parent-notice',
      routeId: 'ContestantAppNominations',
      contentTestId: T.notice,
      open: async () => {
        const nomination = await nominationOf('a');
        const link = {
          action: 'link',
          members: [{ id: nomination.id, version: nomination.updated_at }],
          parent_entity_id: await entityIdOf(REVIEW_PARTY.externalId)
        };
        const answer = await rpcAs(personas.admin, 'admin_nomination_actions', {
          p_project_id: E2E_PROJECT_ID,
          p_actions: [link]
        });
        expect(answer.body).toMatchObject({ results: [{ index: 0, outcome: 'done' }] });
      },
      reach: (page) => openNominationsAs(page, personas.editors.a, 'a'),
      proveReach: async (page) => {
        await expect((await cardOf(page)).getByTestId(T.notice)).toContainText(
          `Your requested party was linked to ${REVIEW_PARTY_NAME}.`,
          { timeout: TIMEOUTS.slowPage }
        );
      }
    },
    test
  );
});

test.describe("the Admin App's Nominations panel and name change requests", () => {
  let personas: ReviewPersonas;

  test.beforeAll(async () => {
    personas = await createReviewPersonas();
  });

  test.beforeEach(async () => {
    await restoreReviewRows(personas);
  });

  test.afterAll(async () => {
    await restoreReviewRows();
    await removeReviewPersonas();
    await assertNothingLeft();
  });

  test.describe('the Nominations panel', () => {
    test('panel: lists the parent status, symbol and confirmation of each nomination, and Edit nominations opens them acting as the contestant', async ({
      page
    }) => {
      const provisional = await insertProvisional(
        'organization',
        String((await nominationOf('b')).id),
        personas.editors.b
      );
      await signInToAdminApp(page, personas.admin);
      const expected: Array<[ReviewCandidateKey, string, string]> = [
        ['a', STATUS.requested, REVIEW_PARTY_NAME],
        ['b', STATUS.provisional, provisional.name],
        ['d', STATUS.none, 'None']
      ];
      for (const [key, status, parent] of expected) {
        const row = await openPanelOf(page, key);
        await expect(row.getByTestId(P.status), key).toHaveText(status);
        await expect(row, key).toContainText(parent);
        await expect(row.getByTestId(P.symbolInput), key).toHaveValue(REVIEW_CANDIDATES[key].nomination.electionSymbol);
        await expect(row.getByTestId(P.confirmed), key).toHaveText('Not confirmed');
      }

      await linkToReviewParty(personas.admin, 'a');
      const linked = await openPanelOf(page, 'a');
      await expect(linked.getByTestId(P.status)).toHaveText(STATUS.linked);
      await expect(linked).toContainText(REVIEW_PARTY_NAME);

      await page.getByTestId(P.editNominations).click();
      const entityId = await entityIdOf(REVIEW_CANDIDATES.a.externalId);
      await expect(page).toHaveURL(new RegExp(`/contestant/candidate/${entityId}/nominations(\\?|$)`), {
        timeout: TIMEOUTS.slowPage
      });
      await createContestantActAsBanner(page).expectBanner(new RegExp(REVIEW_CANDIDATES.a.lastName));
      await expect(page.getByTestId(T.nominations)).toBeVisible({ timeout: TIMEOUTS.slowPage });
    });

    test('panel: an admin saves a symbol, confirms and unconfirms a nomination after a prompt that says what voters will see, and confirms all, and the history names the admin', async ({
      page
    }) => {
      await signInToAdminApp(page, personas.admin);
      const requested = await openPanelOf(page, 'a');
      await expect(requested.getByTestId(P.requested)).toBeVisible();
      await expect(requested.getByTestId(P.confirm)).toHaveCount(0);

      const row = await openPanelOf(page, 'd');
      await saveSymbol(page, row, ADMIN_SYMBOL);
      expect((await nominationOf('d')).election_symbol).toBe(ADMIN_SYMBOL);

      await toggleConfirmed(
        page,
        row,
        `Voters will see ${fullNameOf('d')} in ${REGIONAL_ELECTION_NAME}, ${REVIEW_CANDIDATES.d.nomination.constituency}, once the contestant is confirmed too.`,
        'The nomination was confirmed.'
      );
      await expect(row.getByTestId(P.confirmed)).toHaveText('Confirmed');
      expect((await nominationOf('d')).confirmed).toBe(true);

      await toggleConfirmed(
        page,
        row,
        `Voters will no longer see ${fullNameOf('d')}`,
        'The confirmation of the nomination was removed.'
      );
      await expect(row.getByTestId(P.confirmed)).toHaveText('Not confirmed');
      expect((await nominationOf('d')).confirmed).toBe(false);

      await writeInPanel(
        page,
        async () => {
          await page.getByTestId(P.confirmAll).click();
          const dialog = page.getByRole('dialog').filter({ has: page.getByTestId(P.confirmAllBody) });
          await expect(dialog).toBeVisible({ timeout: TIMEOUTS.page });
          await expect(dialog.getByTestId(P.confirmAllBody)).toContainText('Nominations to confirm: 1.');
          await dialog.getByRole('button', { name: 'Confirm all nominations' }).click();
        },
        'The nominations were confirmed.'
      );
      expect((await nominationOf('d')).confirmed).toBe(true);
      const [candidate] = await reviewRows('candidates', 'external_id', [REVIEW_CANDIDATES.d.externalId]);
      expect(candidate.confirmed).toBe(false);

      const history = createAdminContestantPage(page).historyEntries().filter({ hasText: personas.admin.email });
      const entries = (label: string) =>
        history.filter({ has: page.getByTestId(P.historyAction).filter({ hasText: new RegExp(`^${label}$`) }) });
      await expect(entries(HISTORY.symbol)).toHaveCount(1);
      await expect(entries(HISTORY.confirm)).toHaveCount(2);
      await expect(entries(HISTORY.unconfirm)).toHaveCount(1);
    });

    test('panel: a project editor sees the nominations with no symbol field, no confirm and no Confirm all, beside the admin who is shown them', async ({
      browser,
      page
    }) => {
      // The control: the project's admin is shown the symbol field, the confirm and Confirm all.
      await signInToAdminApp(page, personas.admin);
      const control = await openPanelOf(page, 'd');
      await expect(control.getByTestId(P.symbolInput)).toBeVisible();
      await expect(control.getByTestId(P.confirm)).toBeVisible();
      await expect(page.getByTestId(P.confirmAll)).toBeVisible();

      const context = await browser.newContext({ storageState: { cookies: [], origins: [] } });
      const editorPage = await context.newPage();
      await signInToAdminApp(editorPage, personas.projectEditor);
      const row = await openPanelOf(editorPage, 'd');
      await expect(row.getByTestId(P.status)).toHaveText(STATUS.none);
      await expect(row).toContainText(REVIEW_CANDIDATES.d.nomination.electionSymbol);
      await expect(editorPage.getByTestId(P.readOnly)).toBeVisible();
      await expect(editorPage.getByTestId(P.symbolInput)).toHaveCount(0);
      await expect(editorPage.getByTestId(P.confirm)).toHaveCount(0);
      await expect(editorPage.getByTestId(P.confirmAll)).toHaveCount(0);
      await context.close();
    });
  });

  test.describe("an admin's write while the contestant's editor is open", () => {
    test('conflict: a symbol the admin saves in the panel refuses the save of the open nomination editor, which then shows the symbol of the admin', async ({
      browser,
      page
    }) => {
      const own = await nominationEditorOf(browser, personas.editors.d, 'd');
      await signInToAdminApp(page, personas.admin);
      await saveSymbol(page, await openPanelOf(page, 'd'), ADMIN_SYMBOL);

      await own.editor.submit();
      await own.editor.expectSaveMessage('changed');
      await own.editor.expectSymbol(CARD, ADMIN_SYMBOL);
      expect((await nominationOf('d')).election_symbol).toBe(ADMIN_SYMBOL);
      await own.page.context().close();
    });

    test('conflict: a nomination the admin confirms in the panel refuses the save of the open nomination editor, which then shows it confirmed', async ({
      browser,
      page
    }) => {
      const own = await nominationEditorOf(browser, personas.editors.d, 'd');
      await signInToAdminApp(page, personas.admin);
      await toggleConfirmed(page, await openPanelOf(page, 'd'), 'Voters will see', 'The nomination was confirmed.');

      await own.editor.submit();
      await own.editor.expectSaveMessage('changed');
      await own.editor.expectStatus(CARD, 'confirmed');
      expect(await nominationOf('d')).toMatchObject({
        confirmed: true,
        election_symbol: REVIEW_CANDIDATES.d.nomination.electionSymbol
      });
      await own.page.context().close();
    });

    test('conflict: a link the admin makes in Pending tasks refuses the save of the open nomination editor, which then shows the linked party', async ({
      browser,
      page
    }) => {
      const own = await nominationEditorOf(browser, personas.editors.a, 'a');
      await signInToAdminApp(page, personas.admin);
      await openQueue(page, REQUESTED_PARTY);
      const dialog = await openResolve(page, GROUP);
      await memberOf(dialog, 'b').uncheck();
      await dialog.getByTestId(T.resolveParent).selectOption({ label: REVIEW_PARTY_NAME });
      await dialog.getByTestId(T.resolveLink).click();
      await expectAllDone(page, 1);

      await own.editor.submit();
      await own.editor.expectSaveMessage('changed');
      await expect(
        own.page
          .getByTestId(testIds.contestant.nominationEditor.card)
          .getByRole('radio', { name: REVIEW_PARTY_NAME, checked: true })
      ).toHaveCount(1, { timeout: TIMEOUTS.page });
      const [partyNomination] = await reviewRows('nominations', 'organization_id', [
        await entityIdOf(REVIEW_PARTY.externalId)
      ]);
      expect(await nominationOf('a')).toMatchObject({
        parent_nomination_id: partyNomination.id,
        election_symbol: REVIEW_CANDIDATES.a.nomination.electionSymbol
      });
      await own.page.context().close();
    });
  });

  test.describe("a confirmed contestant's name change request", () => {
    test('name: a request sent from the profile waits, the admin approves it in Pending tasks, and the profile shows the new name and the approval, which is mailed', async ({
      browser,
      page
    }) => {
      const mails = (await mailsTo(personas.editors.name)).length;
      const own = await profileOf(browser, personas.editors.name, 'name');
      await createContestantProfilePage(own).expectIdentity({ entityType: 'candidate', nameState: 'locked-confirmed' });
      await requestThroughProfile(own);
      const [request] = await reviewRows('contestant_requests', 'candidate_id', [
        await entityIdOf(REVIEW_CANDIDATES.name.externalId)
      ]);
      expect(request).toMatchObject({
        kind: 'name',
        status: 'pending',
        details: { first_name: REQUESTED_NAME.firstName, last_name: REQUESTED_NAME.lastName }
      });

      await signInToAdminApp(page, personas.admin);
      await approveInQueue(page);
      const [candidate] = await reviewRows('candidates', 'external_id', [REVIEW_CANDIDATES.name.externalId]);
      expect(candidate).toMatchObject({ first_name: REQUESTED_NAME.firstName, last_name: REQUESTED_NAME.lastName });

      const profile = createContestantProfilePage(own);
      await profile.reload();
      await profile.expectPersonNames(REQUESTED_NAME.firstName, REQUESTED_NAME.lastName);
      await expect(own.getByTestId(N.notice)).toContainText(`The name change to ${REQUESTED_NAMES} was approved.`);
      await expect(own.getByTestId(N.pending)).toHaveCount(0);

      const mail = await newestMail(personas.editors.name, mails + 1, OUTCOME_MAIL_SUBJECT.en);
      expect(mail).toContain('The election administrators approved the name change you requested.');
      await own.context().close();
    });

    test('name: a request the admin rejects with a reason shows as not accepted with the reason as text until dismissed, and the mail carries the reason', async ({
      browser,
      page
    }) => {
      const mails = (await mailsTo(personas.editors.name)).length;
      const own = await profileOf(browser, personas.editors.name, 'name');
      await requestThroughProfile(own);

      await signInToAdminApp(page, personas.admin);
      await openQueue(page, NAME_CHANGE);
      const row = rowOf(page, fullNameOf('name'));
      await row.getByTestId(N.reject).click();
      await row.getByTestId(N.rejectReason).fill(NAME_REASON);
      await row.getByTestId(N.rejectConfirm).click();
      await expectAllDone(page, 1);
      const [candidate] = await reviewRows('candidates', 'external_id', [REVIEW_CANDIDATES.name.externalId]);
      expect(candidate).toMatchObject({
        first_name: REVIEW_CANDIDATES.name.firstName,
        last_name: REVIEW_CANDIDATES.name.lastName
      });

      await createContestantProfilePage(own).reload();
      const notice = own.getByTestId(N.notice);
      await expect(notice).toContainText(`The name change to ${REQUESTED_NAMES} was not accepted.`);
      await expect(notice.getByTestId(N.reason)).toHaveText(NAME_REASON);
      await notice.getByTestId(N.dismiss).click();
      await expect(own.getByTestId(N.notice)).toHaveCount(0, { timeout: TIMEOUTS.slowPage });
      const [decided] = await reviewRows('contestant_requests', 'candidate_id', [String(candidate.id)]);
      expect(decided).toMatchObject({ status: 'rejected' });
      expect(decided.dismissed_at).not.toBeNull();

      const mail = await newestMail(personas.editors.name, mails + 1, OUTCOME_MAIL_SUBJECT.en);
      expect(mail).toContain('The election administrators did not approve the name change you requested.');
      expect(mail).toContain(`Their reason: ${NAME_REASON}`);
      await own.context().close();
    });

    test('name: an approval while the profile holds an unsaved edit refuses the save of the profile, which keeps the draft and shows the new name', async ({
      browser,
      page
    }) => {
      const own = await profileOf(browser, personas.editors.name, 'name');
      const profile = createContestantProfilePage(own);
      await requestThroughProfile(own);
      const [before] = await reviewRows('candidates', 'external_id', [REVIEW_CANDIDATES.name.externalId]);
      await profile.commitQuestion(LINK_QUESTION, LINK_DRAFT);

      await signInToAdminApp(page, personas.admin);
      await approveInQueue(page);

      await profile.save({ expect: 'message' });
      await profile.expectSaveMessage('changed');
      await profile.expectQuestionValue(LINK_QUESTION, LINK_DRAFT);
      await profile.expectPersonNames(REQUESTED_NAME.firstName, REQUESTED_NAME.lastName);
      const [after] = await reviewRows('candidates', 'external_id', [REVIEW_CANDIDATES.name.externalId]);
      expect(after.answers).toEqual(before.answers);
      await own.context().close();
    });

    test('name: an unconfirmed contestant is offered no request, and an admin acting as the confirmed one sees the pending request and the decision with no request or dismiss control', async ({
      browser,
      page
    }) => {
      const own = await profileOf(browser, personas.editors.d, 'd');
      await expect(own.getByTestId(testIds.contestant.profile.identity)).not.toHaveAttribute(
        'data-name-state',
        'locked-confirmed'
      );
      await expect(own.getByTestId(N.open)).toHaveCount(0);
      await own.context().close();

      await decidedAndPendingRequest();
      await signInToAdminApp(page, personas.admin);
      await createContestantEntityPages(page, new SupabaseAdminClient()).request(NAME_ENTITY, 'profile');
      await createContestantProfilePage(page).expectLoaded();
      await createContestantActAsBanner(page).expectBanner(new RegExp(REVIEW_CANDIDATES.name.lastName));
      await expect(page.getByTestId(N.pending)).toContainText(REQUESTED_NAMES, { timeout: TIMEOUTS.slowPage });
      await expect(page.getByTestId(N.notice)).toContainText(REJECTED_NAMES);
      await expect(page.getByTestId(N.open)).toHaveCount(0);
      await expect(page.getByTestId(N.dismiss)).toHaveCount(0);
    });
  });

  declareLightAndDarkScans(
    {
      name: 'admin-contestant-nominations-panel',
      routeId: 'AdminAppContestant',
      contentTestId: P.panel,
      open: (page) => signInToAdminApp(page, personas.admin),
      reach: async (page) =>
        createAdminContestantPage(page).open('candidate', await entityIdOf(REVIEW_CANDIDATES.a.externalId)),
      proveReach: async (page) => {
        await expect(page.getByTestId(P.status)).toHaveText(STATUS.requested, { timeout: TIMEOUTS.page });
        await expect(page.getByTestId(P.requested)).toBeVisible();
      }
    },
    test
  );

  declareLightAndDarkScans(
    {
      name: 'admin-contestant-nomination-confirm-prompt',
      routeId: 'AdminAppContestant',
      contentTestId: P.confirmPrompt,
      open: (page) => signInToAdminApp(page, personas.admin),
      reach: async (page) => {
        await (await openPanelOf(page, 'd')).getByTestId(P.confirm).click();
      },
      proveReach: async (page) => {
        await expect(page.getByTestId(P.confirmPrompt)).toContainText('Voters will see');
      }
    },
    test
  );

  declareLightAndDarkScans(
    {
      name: 'contestant-profile-name-request-dialog',
      routeId: 'ContestantAppProfile',
      contentTestId: N.dialog,
      open: async (page) => {
        await signInAs(page, personas.editors.name, 'name');
      },
      reach: async (page) => {
        await createContestantProfilePage(page).open();
        await fillNameRequest(page);
      },
      proveReach: async (page) => {
        await expect(page.getByTestId(N.submit)).toBeEnabled();
      }
    },
    test
  );

  declareLightAndDarkScans(
    {
      name: 'contestant-profile-name-request-notices',
      routeId: 'ContestantAppProfile',
      contentTestId: N.pending,
      open: async (page) => {
        await decidedAndPendingRequest();
        await signInAs(page, personas.editors.name, 'name');
      },
      reach: (page) => createContestantProfilePage(page).open(),
      proveReach: async (page) => {
        await expect(page.getByTestId(N.pending)).toContainText(REQUESTED_NAMES, { timeout: TIMEOUTS.slowPage });
        await expect(page.getByTestId(N.reason)).toHaveText(NAME_REASON);
      }
    },
    test
  );

  declareLightAndDarkScans(
    {
      name: 'admin-pending-tasks-name-approve',
      routeId: 'AdminAppPendingTasks',
      contentTestId: N.approvePrompt,
      open: async (page) => {
        await requestNameAs(personas.editors.name, REQUESTED_NAME);
        await signInToAdminApp(page, personas.admin);
      },
      reach: async (page) => {
        await openQueue(page, NAME_CHANGE);
        await rowOf(page, fullNameOf('name')).getByTestId(N.approve).click();
      },
      proveReach: async (page) => {
        const prompt = page.getByTestId(N.approvePrompt);
        await expect(prompt).toContainText(fullNameOf('name'));
        await expect(prompt).toContainText(REQUESTED_NAMES);
      }
    },
    test
  );

  declareLightAndDarkScans(
    {
      name: 'admin-pending-tasks-name-reject',
      routeId: 'AdminAppPendingTasks',
      contentTestId: N.rejectPrompt,
      open: async (page) => {
        await requestNameAs(personas.editors.name, REQUESTED_NAME);
        await signInToAdminApp(page, personas.admin);
      },
      reach: async (page) => {
        await openQueue(page, NAME_CHANGE);
        await rowOf(page, fullNameOf('name')).getByTestId(N.reject).click();
        await page.getByTestId(N.rejectReason).fill(NAME_REASON);
      },
      proveReach: async (page) => {
        await expect(page.getByTestId(N.rejectReason)).toHaveValue(NAME_REASON);
      }
    },
    test
  );

  /** Send the confirmed candidate's editor's request for `names` through the database function the profile calls, and answer the request's id and version. */
  async function requestNameAs(
    editor: ReviewPersona,
    names: { firstName: string; lastName: string }
  ): Promise<{ id: string; updated_at: string }> {
    const answer = await rpcAs(editor, 'request_entity_name_change', {
      p_project_id: E2E_PROJECT_ID,
      p_entity_type: 'candidate',
      p_entity_id: await entityIdOf(REVIEW_CANDIDATES.name.externalId),
      p_names: { first_name: names.firstName, last_name: names.lastName }
    });
    expect(answer.status).toBe(200);
    return answer.body as { id: string; updated_at: string };
  }

  /** A rejected request with a reason whose notice is shown, and a pending request beside it. A new request dismisses the decided notices, so the rejected one is shown again afterwards. */
  async function decidedAndPendingRequest(): Promise<void> {
    const rejected = await requestNameAs(personas.editors.name, REJECTED_NAME);
    const reject = {
      action: 'reject-name',
      request_id: rejected.id,
      request_version: rejected.updated_at,
      reason: NAME_REASON
    };
    const answer = await rpcAs(personas.admin, 'admin_nomination_actions', {
      p_project_id: E2E_PROJECT_ID,
      p_actions: [reject]
    });
    expect(answer.body).toMatchObject({ results: [{ index: 0, outcome: 'done' }] });
    await requestNameAs(personas.editors.name, REQUESTED_NAME);
    ok(
      await svc.table('contestant_requests').update({ dismissed_at: null }).eq('id', rejected.id),
      'showing the rejected request again'
    );
  }
});
