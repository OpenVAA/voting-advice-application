import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';
import {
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
  insertPlaceholder,
  nominationOf,
  openNominationsAs,
  openQueue,
  removeReviewPersonas,
  restoreReviewRows,
  reviewRows
} from '../../fixtures/admin/adminPendingTasks.fixture';
import { createEmailBucket } from '../../fixtures/shared/emailBucket.fixture';
import { TIMEOUTS } from '../../helpers';
import {
  fullNameOf,
  NO_TASK_SEARCH,
  OUTCOME_MAIL_SUBJECT,
  QUEUE_TEST_IDS as T,
  REGIONAL_ELECTION_NAME,
  REVIEW_CANDIDATES,
  REVIEW_NAME_PREFIX,
  REVIEW_NEW_PARTY_NAME,
  REVIEW_NOMINEE_SEARCH,
  REVIEW_PARTY,
  REVIEW_PARTY_NAME
} from '../../utils/adminNominationReviewData';
import { buildRoute } from '../../utils/buildRoute';
import { E2E_PROJECT_ID } from '../../utils/supabaseAdminClient';
import { testIds } from '../../utils/testIds';
import { declareLightAndDarkScans } from '../../utils/themedAxeScans';
import type { Browser, Locator, Page } from '@playwright/test';
import type { ReviewPersona, ReviewPersonas } from '../../fixtures/admin/adminPendingTasks.fixture';
import type { ReviewCandidateKey } from '../../utils/adminNominationReviewData';

/**
 * # The Admin App's Pending tasks queue
 *
 * An admin of the project resolves the parties contestants asked for, the parties contestants made and the nominations that wait for a confirmation, on rows the base dataset reserves for these tests; the contestant sees and is mailed what came of the request.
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
 * - Axe scans, light and dark: the filtered queue with a selection and the bar, a search that finds nothing, the resolve dialog with a member deselected, the create-party dialog, the merge dialog, the bulk-reject confirmation with a reason, the result report and A's nominations page with a notice.
 *
 * ## What it writes
 *
 * Users whose address begins with the spec's own prefix: a project admin, a project editor, an admin of the stack's default project only, and the editor of each reserved candidate, each editor with a stored language. The tests write on the reserved rows, which stay unconfirmed whenever a test confirms one of their nominations; a party a test creates is confirmed, and its nomination is never confirmed. `beforeEach` puts the reserved rows back as the dataset seeds them, deletes the parties the tests created with their logos, the reserved party's nominations and the outcome notices, and puts the stored languages back; `afterAll` does the same, removes the users and asserts that nothing is left. Audit rows stay: they go only with the project.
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

    const confirmed = await insertPlaceholder('organization', nominationOfA, personas.editors.a);
    await openQueue(page, { kind: 'placeholder', q: confirmed.name });
    await rowOf(page, confirmed.name).getByTestId(T.rowConfirm).click();
    await page.getByTestId(`${T.rowConfirm}-confirm`).click();
    await expectAllDone(page, 1);
    expect((await reviewRows('nominations', 'id', [confirmed.nominationId]))[0].confirmed).toBe(true);

    const merged = await insertPlaceholder('organization', nominationOfA, personas.editors.a);
    await openQueue(page, { kind: 'placeholder', q: merged.name });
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

    const removed = await insertPlaceholder('organization', nominationOfA, personas.editors.a);
    await openQueue(page, { kind: 'placeholder', q: removed.name });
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
        const placeholder = await insertPlaceholder(
          'organization',
          String((await nominationOf('a')).id),
          personas.editors.a
        );
        mergedName = placeholder.name;
        await signInToAdminApp(page, personas.admin);
      },
      reach: async (page) => {
        await openQueue(page, { kind: 'placeholder', q: mergedName });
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
