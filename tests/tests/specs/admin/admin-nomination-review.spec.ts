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
  chosenEditorParent,
  createAdminPendingTasksQueue,
  createdParties,
  createNameChangeRequest,
  createReviewedNominationsPage,
  createReviewPersonas,
  entityIdOf,
  insertProvisional,
  NAME_REQUEST_COPY,
  nominationOf,
  openNominationsAs,
  openPanelOf,
  PARENT_NOTICE_COPY,
  PENDING_TASKS_COPY,
  removeReviewPersonas,
  restoreReviewRows,
  reviewRows,
  signInAs
} from '../../fixtures/admin/adminNominationReview.fixture';
import { NOMINATIONS_PANEL_COPY as PANEL_COPY } from '../../fixtures/admin/adminNominationsPanel.fixture';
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
import { declareLightAndDarkScans } from '../../utils/themedAxeScans';
import type { Browser, Page } from '@playwright/test';
import type { ReviewPersona, ReviewPersonas } from '../../fixtures/admin/adminNominationReview.fixture';
import type { NominationPlace } from '../../fixtures/admin/adminNominationsPanel.fixture';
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
 * - `queue:` resolving the group with B deselected links A to the reserved party: A's editor, whose stored language is Finnish, is mailed wholly in English, the project's default and the only language the party is named in, sees on the nominations page that the request was linked and dismisses it, and B is still waiting.
 * - `queue:` creating the party C asks for, with an edited name and a logo chosen in the same dialog, creates it confirmed with the logo stored; C sees that it was added, and the party's nomination waits unconfirmed.
 * - `queue:` rejecting A's request with a reason leaves the nomination with no parent and unconfirmed; A sees the reason as text and is mailed it.
 * - `queue:` a bulk Accept over both groups says it links one and creates one before it does, then reports both; a bulk Reject with one reason reports each group.
 * - `queue:` a party a contestant made is confirmed, merged into the reserved party and removed from its row; removing it tells A and mails A's editor.
 * - `queue:` a bulk Accept over D's and E's unconfirmed nominations confirms both, and D and E stay unconfirmed.
 * - `queue:` a project editor sees the requested-party queue read-only, with no checkbox, bar or action, and its confirm action is answered `forbidden`; a candidate and another project's admin are shown no queue and their action call is refused, beside the admin who is shown the bar and whose call is answered.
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

/** The subjects of the mail an address holds now. */
function mailsTo(persona: ReviewPersona): Promise<Array<string>> {
  return createEmailBucket(null, persona.email).listSubjects();
}

/** Wait until the address holds `count` mails, then answer the plain text of the newest one, which must have the subject. */
async function newestMail(persona: ReviewPersona, count: number, subject: RegExp): Promise<string> {
  await expect.poll(async () => (await mailsTo(persona)).length, { timeout: TIMEOUTS.slowPage * 3 }).toBe(count);
  expect((await mailsTo(persona))[0]).toMatch(subject);
  return (await createEmailBucket(null, persona.email).getEmail(subject)).text;
}

/** A new browser context in which an editor opens its candidate's nominations page. */
async function nominationsPageOf(browser: Browser, editor: ReviewPersona, key: ReviewCandidateKey): Promise<Page> {
  const context = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  const page = await context.newPage();
  await openNominationsAs(page, editor, key);
  return page;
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
/** Where D's nomination stands, as the panel's confirm prompts name it. */
const PLACE_OF_D: NominationPlace = {
  contestant: fullNameOf('d'),
  election: REGIONAL_ELECTION_NAME,
  constituency: REVIEW_CANDIDATES.d.nomination.constituency
};
/** The constituency of the nomination each editor opens in the nomination editor. */
const EDITED_CONSTITUENCY: Partial<Record<ReviewCandidateKey, string>> = {
  a: CONSTITUENCY_EXTERNAL_IDS.regionNorth,
  d: CONSTITUENCY_EXTERNAL_IDS.regionSouth
};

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

/** Approve the confirmed candidate's pending name change in Pending tasks. */
async function approveInQueue(page: Page): Promise<void> {
  const queue = createAdminPendingTasksQueue(page);
  await queue.open(NAME_CHANGE);
  await queue.approveName(fullNameOf('name'), REQUESTED_NAMES);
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
    const queue = createAdminPendingTasksQueue(page);
    await signInToAdminApp(page, personas.admin);
    await queue.open();
    await queue.filter('requested-party', REVIEW_PARTY_NAME);
    await expect(queue.rows()).toHaveCount(1);
    await expect(queue.subjectCell(GROUP)).toHaveText(
      PENDING_TASKS_COPY.groupSubject(REVIEW_PARTY_NAME, REGIONAL_ELECTION_NAME, 2)
    );
    for (const key of ['a', 'b'] as const)
      await expect(queue.details(GROUP)).toContainText(
        `${fullNameOf(key)}, ${REVIEW_CANDIDATES[key].nomination.constituency}`
      );
    await expect(queue.acceptEffect(GROUP)).toHaveText(PENDING_TASKS_COPY.acceptLinks(REVIEW_PARTY_NAME));
  });

  test("queue: linking the group with one member deselected links the other, which is mailed in the project's default language, the only one the party is named in, and sees the notice until dismissed, and the deselected one still waits", async ({
    browser,
    page
  }) => {
    const mailsOfA = (await mailsTo(personas.editors.a)).length;
    const mailsOfB = (await mailsTo(personas.editors.b)).length;
    const queue = createAdminPendingTasksQueue(page);
    await signInToAdminApp(page, personas.admin);
    await queue.open(REQUESTED_PARTY);
    const dialog = await queue.openResolve(GROUP);
    await queue.member(dialog, 'b').uncheck();
    await queue.link(dialog, REVIEW_PARTY_NAME);
    await queue.expectAllDone(1);

    const [partyNomination] = await reviewRows('nominations', 'organization_id', [
      await entityIdOf(REVIEW_PARTY.externalId)
    ]);
    expect(await nominationOf('a')).toMatchObject({ parent_nomination_id: partyNomination.id, confirmed: false });
    expect((await nominationOf('b')).custom_data).toEqual({ requestedParentOrganization: REVIEW_PARTY_NAME });

    const mail = await newestMail(personas.editors.a, mailsOfA + 1, OUTCOME_MAIL_SUBJECT.en);
    expect(mail).toContain(
      `The election administrators accepted the party or alliance you requested, “${REVIEW_PARTY_NAME}”: your nomination is now linked to “${REVIEW_PARTY_NAME}”.`
    );
    expect(await mailsTo(personas.editors.b)).toHaveLength(mailsOfB);

    const pageOfA = await nominationsPageOf(browser, personas.editors.a, 'a');
    const nominationsOfA = createReviewedNominationsPage(pageOfA);
    const notice = await nominationsOfA.notice();
    await expect(notice).toContainText(PARENT_NOTICE_COPY.linked(REVIEW_PARTY_NAME), { timeout: TIMEOUTS.slowPage });
    await nominationsOfA.dismiss(notice);
    await pageOfA.context().close();

    const pageOfB = await nominationsPageOf(browser, personas.editors.b, 'b');
    const nominationsOfB = createReviewedNominationsPage(pageOfB);
    await expect(await nominationsOfB.requestedParent()).toBeVisible({ timeout: TIMEOUTS.slowPage });
    await expect(nominationsOfB.notices()).toHaveCount(0);
    await pageOfB.context().close();
  });

  test('queue: creating the requested party with an edited name and a logo from the same dialog creates it confirmed with the logo stored, the contestant sees it added, and its nomination waits unconfirmed', async ({
    browser,
    page
  }) => {
    const queue = createAdminPendingTasksQueue(page);
    await signInToAdminApp(page, personas.admin);
    await queue.open({ kind: 'requested-party', q: REVIEW_NEW_PARTY_NAME });
    const create = await queue.openCreateParty(await queue.openResolve(NEW_GROUP));
    const name = queue.createPartyName(create);
    await expect(name).toHaveValue(REVIEW_NEW_PARTY_NAME);
    await name.fill(RENAMED_PARTY);
    await queue.chooseCreatePartyLogo(create, LOGO);
    await queue.submitCreateParty(create);
    await queue.expectAllDone(1);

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
    await expect(await createReviewedNominationsPage(pageOfC).notice()).toContainText(
      PARENT_NOTICE_COPY.added(RENAMED_PARTY),
      { timeout: TIMEOUTS.slowPage }
    );
    await pageOfC.context().close();

    await queue.open({ kind: 'unconfirmed', q: RENAMED_PARTY });
    await expect(queue.row(RENAMED_PARTY)).toHaveCount(1);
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
    const queue = createAdminPendingTasksQueue(page);
    await signInToAdminApp(page, personas.admin);
    await queue.open(REQUESTED_PARTY);
    const dialog = await queue.openResolve(GROUP);
    await queue.member(dialog, 'b').uncheck();
    await queue.reject(dialog, REASON);
    await queue.expectAllDone(1);

    const rejected = await nominationOf('a');
    expect(rejected).toMatchObject({ parent_nomination_id: null, confirmed: false });
    expect((rejected.custom_data as Record<string, unknown> | null)?.requestedParentOrganization).toBeUndefined();

    const mail = await newestMail(personas.editors.a, mailsOfA + 1, OUTCOME_MAIL_SUBJECT.fi);
    expect(mail).toContain(`”${REVIEW_PARTY_NAME}”.`);
    expect(mail).toContain(`Perustelu: ${REASON}`);

    const pageOfA = await nominationsPageOf(browser, personas.editors.a, 'a');
    const nominationsOfA = createReviewedNominationsPage(pageOfA);
    const notice = await nominationsOfA.notice();
    await expect(notice).toContainText(PARENT_NOTICE_COPY.rejected(REVIEW_PARTY_NAME), {
      timeout: TIMEOUTS.slowPage
    });
    await expect(nominationsOfA.noticeReason(notice)).toHaveText(REASON);
    await pageOfA.context().close();
  });

  test('queue: a bulk Accept over two groups says it links one and creates one, then reports both, and a bulk Reject with one reason reports each', async ({
    page
  }) => {
    const queue = createAdminPendingTasksQueue(page);
    await signInToAdminApp(page, personas.admin);
    const both = { kind: 'requested-party', q: REVIEW_NAME_PREFIX };
    await queue.open(both);
    await queue.selectByKeyboard(GROUP);
    await queue.checkbox(NEW_GROUP).check();
    await queue.expectBulkCount(2);
    await queue.bulkAccept();
    await expect(queue.bulkCounts()).toContainText(PENDING_TASKS_COPY.bulkCount('link', 1));
    await expect(queue.bulkCounts()).toContainText(PENDING_TASKS_COPY.bulkCount('create', 1));
    await queue.confirmBulk();
    await queue.expectAllDone(2);
    const partyId = await entityIdOf(REVIEW_PARTY.externalId);
    expect(await reviewRows('nominations', 'organization_id', [partyId])).toHaveLength(2);
    expect((await createdParties()).map(({ name, confirmed }) => ({ name, confirmed }))).toEqual([
      { name: { en: REVIEW_NEW_PARTY_NAME }, confirmed: true }
    ]);

    await restoreReviewRows(personas);
    await queue.open(both);
    await queue.checkbox(GROUP).check();
    await queue.checkbox(NEW_GROUP).check();
    await queue.bulkReject(REASON);
    await queue.confirmBulk();
    await queue.expectAllDone(2);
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
    const queue = createAdminPendingTasksQueue(page);
    await signInToAdminApp(page, personas.admin);

    const confirmed = await insertProvisional('organization', nominationOfA, personas.editors.a);
    await queue.open({ kind: 'provisional', q: confirmed.name });
    await queue.confirmRow(confirmed.name);
    await queue.expectAllDone(1);
    expect((await reviewRows('nominations', 'id', [confirmed.nominationId]))[0].confirmed).toBe(true);

    const merged = await insertProvisional('organization', nominationOfA, personas.editors.a);
    await queue.open({ kind: 'provisional', q: merged.name });
    await queue.merge(await queue.openMerge(merged.name), REVIEW_PARTY_NAME);
    await queue.expectAllDone(1);
    const [partyNomination] = await reviewRows('nominations', 'organization_id', [
      await entityIdOf(REVIEW_PARTY.externalId)
    ]);
    expect((await nominationOf('a')).parent_nomination_id).toBe(partyNomination.id);
    expect(await mailsTo(personas.editors.a)).toHaveLength(mailsOfA);

    const removed = await insertProvisional('organization', nominationOfA, personas.editors.a);
    await queue.open({ kind: 'provisional', q: removed.name });
    await queue.deleteRow(removed.name, REASON);
    await queue.expectAllDone(1);
    expect(await reviewRows('nominations', 'id', [removed.nominationId])).toEqual([]);

    const mail = await newestMail(personas.editors.a, mailsOfA + 1, OUTCOME_MAIL_SUBJECT.en);
    expect(mail).toContain(`The election administrators removed “${removed.name}”`);
    expect(mail).toContain(`Their reason: ${REASON}`);
    const pageOfA = await nominationsPageOf(browser, personas.editors.a, 'a');
    await expect(await createReviewedNominationsPage(pageOfA).notice()).toContainText(PARENT_NOTICE_COPY.removed, {
      timeout: TIMEOUTS.slowPage
    });
    await pageOfA.context().close();
  });

  test('queue: a bulk Accept over two unconfirmed nominations confirms both and leaves their candidates unconfirmed', async ({
    page
  }) => {
    const queue = createAdminPendingTasksQueue(page);
    await signInToAdminApp(page, personas.admin);
    await queue.open({ kind: 'unconfirmed', q: REVIEW_NOMINEE_SEARCH });
    await expect(queue.rows()).toHaveCount(2);
    await queue.checkbox(fullNameOf('d')).check();
    await queue.checkbox(fullNameOf('e')).check();
    await queue.bulkAccept();
    await expect(queue.bulkCounts()).toHaveText(PENDING_TASKS_COPY.bulkCount('confirm', 2));
    await queue.confirmBulk();
    await queue.expectAllDone(2);
    for (const key of ['d', 'e'] as const) {
      expect((await nominationOf(key)).confirmed, key).toBe(true);
      const [candidate] = await reviewRows('candidates', 'external_id', [REVIEW_CANDIDATES[key].externalId]);
      expect(candidate.confirmed, key).toBe(false);
    }
  });

  test('pending tasks: the result report of an applied action can be dismissed, and focus moves to the queue', async ({
    page
  }) => {
    const queue = createAdminPendingTasksQueue(page);
    await signInToAdminApp(page, personas.admin);
    await queue.open({ kind: 'unconfirmed', q: REVIEW_NOMINEE_SEARCH });
    await expect(queue.rows()).toHaveCount(2);
    await queue.confirmRow(fullNameOf('d'));
    await queue.expectAllDone(1);
    expect((await nominationOf('d')).confirmed).toBe(true);

    await queue.resultDismiss().click();
    await expect(queue.result()).toHaveCount(0);
    await expect(queue.tableRegion()).toBeFocused();
  });

  test('queue: a project editor sees the queue read-only, and a candidate and an admin of another project get no queue and are refused the action call', async ({
    browser,
    page
  }) => {
    const queuePath = buildRoute({ route: 'AdminAppPendingTasks', locale: 'en' });
    const unknownRow = { action: 'confirm', id: crypto.randomUUID(), version: new Date().toISOString() };
    const call = { p_project_id: E2E_PROJECT_ID, p_actions: [unknownRow] };

    // The controls: the project's admin is shown the bar and the row actions, and its call is answered row by row.
    const queue = createAdminPendingTasksQueue(page);
    await signInToAdminApp(page, personas.admin);
    await queue.open(REQUESTED_PARTY);
    await expect(queue.bulkBar()).toBeVisible();
    await expect(queue.checkbox(GROUP)).toBeVisible();
    await expect(queue.resolveButton(GROUP)).toBeVisible();
    const answered = await rpcAs(personas.admin, 'admin_nomination_actions', call);
    expect(answered.status).toBe(200);
    expect(answered.body).toMatchObject({ results: [{ index: 0, outcome: 'not-found' }] });
    const cookieName = await sessionCookieNameOf(page);

    const editorContext = await browser.newContext({ storageState: { cookies: [], origins: [] } });
    const editorPage = await editorContext.newPage();
    const editorQueue = createAdminPendingTasksQueue(editorPage);
    await signInToAdminApp(editorPage, personas.projectEditor);
    await editorQueue.open(REQUESTED_PARTY);
    await expect(editorQueue.row(GROUP)).toHaveCount(1);
    await expect(editorQueue.readOnly()).toBeVisible();
    await expect(editorQueue.checkboxes()).toHaveCount(0);
    await expect(editorQueue.bulkBar()).toHaveCount(0);
    await expect(editorQueue.resolveButton()).toHaveCount(0);
    // A project editor decides name requests and nothing else: the call is answered, and its confirm action is forbidden.
    const editorAnswer = await rpcAs(personas.projectEditor, 'admin_nomination_actions', call);
    expect(editorAnswer.status).toBe(200);
    expect(editorAnswer.body).toMatchObject({ results: [{ index: 0, outcome: 'forbidden' }] });
    await editorContext.close();

    for (const persona of [personas.editors.a, personas.otherAdmin]) {
      const context = await sessionContextOf(browser, persona, cookieName);
      const outsider = await context.newPage();
      await outsider.goto(`${queuePath}?kind=requested-party`, { waitUntil: 'domcontentloaded' });
      await expect(outsider).not.toHaveURL(new RegExp(`${queuePath}(\\?|$)`), { timeout: TIMEOUTS.slowPage });
      await expect(createAdminPendingTasksQueue(outsider).table()).toHaveCount(0);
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
        const queue = createAdminPendingTasksQueue(page);
        await queue.open(REQUESTED_PARTY);
        await queue.checkbox(GROUP).check();
      },
      proveReach: (page) => createAdminPendingTasksQueue(page).expectBulkCount(1)
    },
    test
  );

  declareLightAndDarkScans(
    {
      name: 'admin-pending-tasks-no-result',
      routeId: 'AdminAppPendingTasks',
      contentTestId: T.noResult,
      open: (page) => signInToAdminApp(page, personas.admin),
      reach: (page) => createAdminPendingTasksQueue(page).visit({ q: NO_TASK_SEARCH }),
      proveReach: async (page) => {
        const queue = createAdminPendingTasksQueue(page);
        await expect(queue.noResult()).toBeVisible({ timeout: TIMEOUTS.slowPage });
        await expect(queue.table()).toHaveCount(0);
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
        const queue = createAdminPendingTasksQueue(page);
        await queue.open(REQUESTED_PARTY);
        await queue.member(await queue.openResolve(GROUP), 'b').uncheck();
      },
      proveReach: async (page) => {
        const queue = createAdminPendingTasksQueue(page);
        await expect(queue.member(queue.resolveDialog(), 'b')).not.toBeChecked();
        await expect(queue.member(queue.resolveDialog(), 'a')).toBeChecked();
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
        const queue = createAdminPendingTasksQueue(page);
        await queue.open({ kind: 'requested-party', q: REVIEW_NEW_PARTY_NAME });
        await queue.openCreateParty(await queue.openResolve(NEW_GROUP));
      },
      proveReach: async (page) => {
        const queue = createAdminPendingTasksQueue(page);
        await expect(queue.createPartyName(await queue.openedCreateParty())).toHaveValue(REVIEW_NEW_PARTY_NAME);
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
        const queue = createAdminPendingTasksQueue(page);
        await queue.open({ kind: 'provisional', q: mergedName });
        await queue.openMerge(mergedName);
      },
      proveReach: async (page) => {
        await createAdminPendingTasksQueue(page).openedMerge();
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
        const queue = createAdminPendingTasksQueue(page);
        await queue.open(REQUESTED_PARTY);
        await queue.checkbox(GROUP).check();
        await queue.bulkReject(REASON);
      },
      proveReach: async (page) => {
        const queue = createAdminPendingTasksQueue(page);
        await expect(queue.bulkReason()).toHaveValue(REASON);
        await expect(queue.bulkCounts()).toHaveText(PENDING_TASKS_COPY.bulkCount('reject', 1));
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
        const queue = createAdminPendingTasksQueue(page);
        await queue.open(REQUESTED_PARTY);
        await queue.checkbox(GROUP).check();
        await queue.bulkReject();
        await queue.confirmBulk();
      },
      proveReach: (page) => createAdminPendingTasksQueue(page).expectAllDone(1)
    },
    test
  );

  declareLightAndDarkScans(
    {
      name: 'contestant-nominations-parent-notice',
      routeId: 'ContestantAppNominations',
      contentTestId: T.notice,
      open: () => linkToReviewParty(personas.admin, 'a'),
      reach: (page) => openNominationsAs(page, personas.editors.a, 'a'),
      proveReach: async (page) => {
        await expect(await createReviewedNominationsPage(page).notice()).toContainText(
          PARENT_NOTICE_COPY.linked(REVIEW_PARTY_NAME),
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
      const panel = createAdminContestantPage(page).nominationsPanel();
      await signInToAdminApp(page, personas.admin);
      const expected: Array<[ReviewCandidateKey, string, string]> = [
        ['a', PANEL_COPY.status.requested, REVIEW_PARTY_NAME],
        ['b', PANEL_COPY.status.provisional, provisional.name],
        ['d', PANEL_COPY.status.none, PANEL_COPY.noParent]
      ];
      for (const [key, status, parent] of expected) {
        const row = await openPanelOf(page, key);
        await expect(panel.status(row), key).toHaveText(status);
        await expect(row, key).toContainText(parent);
        await expect(panel.symbolInput(row), key).toHaveValue(REVIEW_CANDIDATES[key].nomination.electionSymbol);
        await expect(panel.confirmed(row), key).toHaveText(PANEL_COPY.confirmed.no);
      }

      await linkToReviewParty(personas.admin, 'a');
      const linked = await openPanelOf(page, 'a');
      await expect(panel.status(linked)).toHaveText(PANEL_COPY.status.linked);
      await expect(linked).toContainText(REVIEW_PARTY_NAME);

      await panel.editNominations();
      const entityId = await entityIdOf(REVIEW_CANDIDATES.a.externalId);
      await expect(page).toHaveURL(new RegExp(`/contestant/candidate/${entityId}/nominations(\\?|$)`), {
        timeout: TIMEOUTS.slowPage
      });
      await createContestantActAsBanner(page).expectBanner(new RegExp(REVIEW_CANDIDATES.a.lastName));
      await createReviewedNominationsPage(page).expectLoaded();
    });

    test('panel: an admin saves a symbol, confirms and unconfirms a nomination after a prompt that says what voters will see, and confirms all, and the history names the admin', async ({
      page
    }) => {
      const contestantPage = createAdminContestantPage(page);
      const panel = contestantPage.nominationsPanel();
      await signInToAdminApp(page, personas.admin);
      const requested = await openPanelOf(page, 'a');
      await expect(panel.requested(requested)).toBeVisible();
      await expect(panel.confirmButton(requested)).toHaveCount(0);

      const row = await openPanelOf(page, 'd');
      await panel.saveSymbol(row, ADMIN_SYMBOL);
      expect((await nominationOf('d')).election_symbol).toBe(ADMIN_SYMBOL);

      await panel.confirm(row, PANEL_COPY.confirmBody(PLACE_OF_D));
      await expect(panel.confirmed(row)).toHaveText(PANEL_COPY.confirmed.yes);
      expect((await nominationOf('d')).confirmed).toBe(true);

      await panel.unconfirm(row, PANEL_COPY.unconfirmBody(PLACE_OF_D));
      await expect(panel.confirmed(row)).toHaveText(PANEL_COPY.confirmed.no);
      expect((await nominationOf('d')).confirmed).toBe(false);

      await panel.confirmAll(PANEL_COPY.confirmAllBody('candidate', fullNameOf('d'), 1));
      expect((await nominationOf('d')).confirmed).toBe(true);
      const [candidate] = await reviewRows('candidates', 'external_id', [REVIEW_CANDIDATES.d.externalId]);
      expect(candidate.confirmed).toBe(false);

      const entries = (action: string) => contestantPage.historyEntriesOf(personas.admin.email, action);
      await expect(entries(PANEL_COPY.history.symbol)).toHaveCount(1);
      await expect(entries(PANEL_COPY.history.confirm)).toHaveCount(2);
      await expect(entries(PANEL_COPY.history.unconfirm)).toHaveCount(1);
    });

    test('panel: a project editor may add and edit nominations with no symbol field in the row, no confirm and no Confirm all, beside the admin who is shown them', async ({
      browser,
      page
    }) => {
      // The control: the project's admin is shown the symbol field, the confirm and Confirm all.
      const panel = createAdminContestantPage(page).nominationsPanel();
      await signInToAdminApp(page, personas.admin);
      const control = await openPanelOf(page, 'd');
      await expect(panel.symbolInput(control)).toBeVisible();
      await expect(panel.confirmButton(control)).toBeVisible();
      await expect(panel.confirmAllButton()).toBeVisible();

      const context = await browser.newContext({ storageState: { cookies: [], origins: [] } });
      const editorPage = await context.newPage();
      const editorPanel = createAdminContestantPage(editorPage).nominationsPanel();
      await signInToAdminApp(editorPage, personas.projectEditor);
      const row = await openPanelOf(editorPage, 'd');
      await expect(editorPanel.status(row)).toHaveText(PANEL_COPY.status.none);
      await expect(row).toContainText(REVIEW_CANDIDATES.d.nomination.electionSymbol);
      await expect(editorPanel.addButton()).toBeVisible();
      await expect(editorPanel.editButton(row)).toBeVisible();
      await expect(editorPanel.symbolInput()).toHaveCount(0);
      await expect(editorPanel.confirmButton()).toHaveCount(0);
      await expect(editorPanel.confirmAllButton()).toHaveCount(0);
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
      await createAdminContestantPage(page)
        .nominationsPanel()
        .saveSymbol(await openPanelOf(page, 'd'), ADMIN_SYMBOL);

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
      await createAdminContestantPage(page)
        .nominationsPanel()
        .confirm(await openPanelOf(page, 'd'), PANEL_COPY.confirmBody(PLACE_OF_D));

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
      const queue = createAdminPendingTasksQueue(page);
      await signInToAdminApp(page, personas.admin);
      await queue.open(REQUESTED_PARTY);
      const dialog = await queue.openResolve(GROUP);
      await queue.member(dialog, 'b').uncheck();
      await queue.link(dialog, REVIEW_PARTY_NAME);
      await queue.expectAllDone(1);

      await own.editor.submit();
      await own.editor.expectSaveMessage('changed');
      await expect(chosenEditorParent(own.page, REVIEW_PARTY_NAME)).toHaveCount(1, { timeout: TIMEOUTS.page });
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
      const request = createNameChangeRequest(own);
      await createContestantProfilePage(own).expectIdentity({ entityType: 'candidate', nameState: 'locked-confirmed' });
      await request.send(REQUESTED_NAME);
      const [stored] = await reviewRows('contestant_requests', 'candidate_id', [
        await entityIdOf(REVIEW_CANDIDATES.name.externalId)
      ]);
      expect(stored).toMatchObject({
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
      await expect(request.notice()).toContainText(NAME_REQUEST_COPY.approved(REQUESTED_NAMES));
      await expect(request.pending()).toHaveCount(0);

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
      const request = createNameChangeRequest(own);
      await request.send(REQUESTED_NAME);

      const queue = createAdminPendingTasksQueue(page);
      await signInToAdminApp(page, personas.admin);
      await queue.open(NAME_CHANGE);
      await queue.openRejectName(fullNameOf('name'), NAME_REASON);
      await queue.confirmRejectName(fullNameOf('name'));
      await queue.expectAllDone(1);
      const [candidate] = await reviewRows('candidates', 'external_id', [REVIEW_CANDIDATES.name.externalId]);
      expect(candidate).toMatchObject({
        first_name: REVIEW_CANDIDATES.name.firstName,
        last_name: REVIEW_CANDIDATES.name.lastName
      });

      await createContestantProfilePage(own).reload();
      await expect(request.notice()).toContainText(NAME_REQUEST_COPY.rejected(REQUESTED_NAMES));
      await expect(request.reason()).toHaveText(NAME_REASON);
      await request.dismiss();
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
      await createNameChangeRequest(own).send(REQUESTED_NAME);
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
      await createNameChangeRequest(own).expectNoRequestOffered();
      await own.context().close();

      await decidedAndPendingRequest();
      await signInToAdminApp(page, personas.admin);
      await createContestantEntityPages(page, new SupabaseAdminClient()).request(NAME_ENTITY, 'profile');
      await createContestantProfilePage(page).expectLoaded();
      await createContestantActAsBanner(page).expectBanner(new RegExp(REVIEW_CANDIDATES.name.lastName));
      const request = createNameChangeRequest(page);
      await expect(request.pending()).toContainText(REQUESTED_NAMES, { timeout: TIMEOUTS.slowPage });
      await expect(request.notice()).toContainText(REJECTED_NAMES);
      await expect(request.openButton()).toHaveCount(0);
      await expect(request.dismissButton()).toHaveCount(0);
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
        const panel = createAdminContestantPage(page).nominationsPanel();
        const row = await panel.onlyRow();
        await expect(panel.status(row)).toHaveText(PANEL_COPY.status.requested, { timeout: TIMEOUTS.page });
        await expect(panel.requested(row)).toBeVisible();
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
        await createAdminContestantPage(page)
          .nominationsPanel()
          .openConfirmPrompt(await openPanelOf(page, 'd'));
      },
      proveReach: async (page) => {
        await expect(createAdminContestantPage(page).nominationsPanel().confirmPrompt()).toContainText(
          PANEL_COPY.confirmBody(PLACE_OF_D)
        );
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
        await createNameChangeRequest(page).fill(REQUESTED_NAME);
      },
      proveReach: async (page) => {
        await expect(createNameChangeRequest(page).submitButton()).toBeEnabled();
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
        const request = createNameChangeRequest(page);
        await expect(request.pending()).toContainText(REQUESTED_NAMES, { timeout: TIMEOUTS.slowPage });
        await expect(request.reason()).toHaveText(NAME_REASON);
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
        const queue = createAdminPendingTasksQueue(page);
        await queue.open(NAME_CHANGE);
        await queue.openApproveName(fullNameOf('name'));
      },
      proveReach: async (page) => {
        const prompt = createAdminPendingTasksQueue(page).approveNamePrompt();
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
        const queue = createAdminPendingTasksQueue(page);
        await queue.open(NAME_CHANGE);
        await queue.openRejectName(fullNameOf('name'), NAME_REASON);
      },
      proveReach: async (page) => {
        await expect(createAdminPendingTasksQueue(page).rejectNameReason()).toHaveValue(NAME_REASON);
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
      await svc().table('contestant_requests').update({ dismissed_at: null }).eq('id', rejected.id),
      'showing the rejected request again'
    );
  }
});
