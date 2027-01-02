/**
 * @file Steps of the Admin App's nomination-review spec (`specs/admin/admin-nomination-review.spec.ts`). The service-role steps throw on a failed read or write; none answers a failure as "nothing there".
 *
 *   - `createReviewPersonas()` / `removeReviewPersonas()` — make or remove the spec's users: a project admin, a project editor, an admin of another project only, and the editor of each reserved candidate, whose language is stored as `EDITOR_LOCALES` names it.
 *   - `restoreReviewRows(personas?)` — put the reserved rows and their nominations back as the dataset seeds them, delete their outcome notices, the reserved party's nominations and every party a test created, and put the stored languages back.
 *   - `assertRowsRestored()` — no created party, logo, notice or added nomination is left, and every reserved candidate's names and confirmation and every reserved nomination are as seeded; `assertNothingLeft()` — that, and no user of the spec is left.
 *   - `reviewRows`, `nominationOf`, `entityIdOf`, `createdParties`, `removeCreatedParties`, `insertProvisional` — the service-role steps of `utils/adminNominationReviewRows.ts`, re-exported.
 *   - `createAdminPendingTasksQueue(page)` — the steps of the Pending tasks page: its filters, rows, resolve, create-party and merge dialogs, bulk bar, result report and name-change decisions.
 *   - `openPanelOf(page, key)` — open a reserved candidate's page in the Admin App and answer the one row of its Nominations panel.
 *   - `signInAs(page, editor, key)` — sign an editor in to the Contestant App and wait for its candidate's home; answers the candidate's id.
 *   - `openNominationsAs(page, editor, key)` — sign an editor in and open its candidate's nominations page.
 *   - `createReviewedNominationsPage(page)` — the steps of a reserved candidate's nominations page that show what came of its party request.
 *   - `chosenEditorParent(page, name)` — the chosen parent option of that name in the nomination editor.
 *   - `createNameChangeRequest(page)` — the steps of the profile's name change request and its notices.
 *   - `PENDING_TASKS_COPY`, `PARENT_NOTICE_COPY`, `NAME_REQUEST_COPY` — the copy these pages show, read from the catalogue.
 */

import { expect } from '@playwright/test';
import { createAdminContestantPage } from './adminContestants.fixture';
import { openFilters } from './adminKit.fixture';
import { TIMEOUTS, waitForNavigationFocusReset } from '../../helpers';
import { OTHER_PROJECT_ID } from '../../utils/adminContestantsData';
import {
  ADMIN_NOMINATION_REVIEW_ADDRESS_PREFIX as PREFIX,
  EDITOR_LOCALES,
  fullNameOf,
  NAME_TEST_IDS as N,
  QUEUE_TEST_IDS as T,
  REVIEW_CANDIDATE_KEYS as KEYS,
  REVIEW_CANDIDATES,
  REVIEW_PARTY,
  seededNominationOf
} from '../../utils/adminNominationReviewData';
import {
  createdParties,
  entityIdOf,
  insertProvisional,
  leftoverLogos,
  nominationOf,
  ok,
  removeCreatedParties,
  reviewRows,
  svc
} from '../../utils/adminNominationReviewRows';
import { buildRoute } from '../../utils/buildRoute';
import { freshInvitationAddress, freshPassword } from '../../utils/invitationConstants';
import { fillMessage, messageOf, pluralMessageOf } from '../../utils/messages';
import { SupabaseAdminClient } from '../../utils/supabaseAdminClient';
import { testIds } from '../../utils/testIds';
import { createContestantLoginPage } from '../contestant/contestantLoginPage.fixture';
import type { Locator, Page } from '@playwright/test';
import type { ReviewCandidateKey } from '../../utils/adminNominationReviewData';
import type { Persona } from './adminContestants.fixture';

export { createdParties, entityIdOf, insertProvisional, nominationOf, removeCreatedParties, reviewRows };

/** A user of the spec, with the id of its auth user. */
export type ReviewPersona = Persona & { readonly id: string };

/** The spec's users: a project admin, a project editor, an admin of another project only, and the editor of each reserved candidate. */
export interface ReviewPersonas {
  readonly admin: ReviewPersona;
  readonly projectEditor: ReviewPersona;
  readonly otherAdmin: ReviewPersona;
  readonly editors: Readonly<Record<ReviewCandidateKey, ReviewPersona>>;
}

const candidateIds = () => Promise.all(KEYS.map((key) => entityIdOf(REVIEW_CANDIDATES[key].externalId)));

async function register(role: string, entityExternalId?: string): Promise<ReviewPersona> {
  const persona = { email: freshInvitationAddress(`${PREFIX}${role}-`), password: freshPassword() };
  const entityGrants = entityExternalId ? [{ entityType: 'candidate' as const, externalId: entityExternalId }] : [];
  if (role === 'admin') await svc().forceRegisterAdmin(persona.email, persona.password);
  else if (role === 'other-admin')
    await new SupabaseAdminClient(undefined, undefined, OTHER_PROJECT_ID).forceRegisterAdmin(
      persona.email,
      persona.password
    );
  else if (role === 'project-editor') await svc().forceRegisterProjectEditor(persona.email, persona.password);
  else await svc().forceRegisterUser(persona.email, persona.password, { entityGrants });
  const user = await svc().getAuthUserByEmail(persona.email);
  if (!user) throw new Error(`adminNominationReview: no user ${persona.email}`);
  return { ...persona, id: user.id };
}

/**
 * Make the spec's users, after removing any a run left: a project admin, a project editor, an admin of another project only, and the editor of each reserved candidate, whose language is stored as `EDITOR_LOCALES` names it.
 * @returns The users.
 */
export async function createReviewPersonas(): Promise<ReviewPersonas> {
  await removeReviewPersonas();
  const editors = {} as Record<ReviewCandidateKey, ReviewPersona>;
  for (const key of KEYS) editors[key] = await register(`editor-${key}`, REVIEW_CANDIDATES[key].externalId);
  const personas = {
    admin: await register('admin'),
    projectEditor: await register('project-editor'),
    otherAdmin: await register('other-admin'),
    editors
  };
  await restoreLocales(personas);
  return personas;
}

/** Remove every user of the spec: every user whose address begins with the spec's prefix. */
export async function removeReviewPersonas(): Promise<void> {
  await svc().removeUsersByEmailPrefix(PREFIX);
}

async function restoreLocales({ editors }: ReviewPersonas): Promise<void> {
  for (const key of KEYS) await svc().setPreferredLocale(editors[key].email, EDITOR_LOCALES[key]);
}

/**
 * Put the reserved rows and their nominations back as the dataset seeds them, delete their outcome notices, the reserved party's nominations and every party a test created, and put the stored languages back.
 * @param personas - The spec's users, whose stored languages are put back; none are when omitted.
 */
export async function restoreReviewRows(personas?: ReviewPersonas): Promise<void> {
  const ids = await candidateIds();
  for (const [index, key] of KEYS.entries()) {
    const { firstName, lastName, confirmed } = REVIEW_CANDIDATES[key];
    await svc().update('candidates', ids[index], {
      first_name: firstName,
      last_name: lastName,
      confirmed,
      image: null
    });
    const seeded = await nominationOf(key);
    await svc().update('nominations', String(seeded.id), seededNominationOf(key));
    const added = (await reviewRows('nominations', 'candidate_id', [ids[index]])).filter((n) => n.id !== seeded.id);
    for (const { id } of added)
      ok(await svc().table('nominations').delete().eq('id', String(id)), 'deleting a nomination');
  }
  const partyId = await entityIdOf(REVIEW_PARTY.externalId);
  const party = { name: { en: REVIEW_PARTY.name }, short_name: null, confirmed: false, image: null };
  await svc().update('organizations', partyId, party);
  for (const column of ['candidate_id', 'organization_id'])
    ok(
      await svc()
        .table('contestant_requests')
        .delete()
        .in(column, [...ids, partyId]),
      'deleting the notices'
    );
  await removeCreatedParties();
  if (personas) await restoreLocales(personas);
}

/** Assert what {@link assertRowsRestored} asserts, and that no user of the spec is left. */
export async function assertNothingLeft(): Promise<void> {
  expect(await svc().countUsersByEmailPrefix(PREFIX)).toBe(0);
  await assertRowsRestored();
}

/** Assert that no created party, logo, notice or added nomination is left, and that every reserved candidate's names and confirmation and every reserved nomination are as seeded. */
export async function assertRowsRestored(): Promise<void> {
  expect(await createdParties()).toEqual([]);
  expect(await leftoverLogos()).toEqual([]);
  const ids = await candidateIds();
  for (const [index, key] of KEYS.entries()) {
    const { firstName, lastName, confirmed } = REVIEW_CANDIDATES[key];
    const [row] = await reviewRows('candidates', 'id', [ids[index]]);
    expect(row, key).toMatchObject({ first_name: firstName, last_name: lastName, confirmed });
  }
  expect(await reviewRows('contestant_requests', 'candidate_id', ids)).toEqual([]);
  expect(await reviewRows('nominations', 'organization_id', [await entityIdOf(REVIEW_PARTY.externalId)])).toEqual([]);
  expect(await reviewRows('nominations', 'candidate_id', ids)).toHaveLength(KEYS.length);
  for (const key of KEYS) expect(await nominationOf(key), key).toMatchObject(seededNominationOf(key));
}

/** The address of the Pending tasks page at a query. */
function queueAddress(query: Record<string, string>): string {
  const search = new URLSearchParams(query).toString();
  return `${buildRoute({ route: 'AdminAppPendingTasks', locale: 'en' })}${search ? `?${search}` : ''}`;
}

/** A message of the Pending tasks page. */
function pendingTasksMessage(key: string): string {
  return messageOf('adminApp.pendingTasks', key);
}

/** The bulk actions whose count the bulk dialog lists. */
export type BulkCountKind = 'confirm' | 'link' | 'create' | 'reject';

/** The copy of the Pending tasks page that a spec asserts, read from the catalogue. */
export const PENDING_TASKS_COPY = Object.freeze({
  /** The subject of a group of candidates requesting one party in one election. */
  groupSubject: (name: string, election: string, count: number) =>
    pluralMessageOf('adminApp.pendingTasks', 'group.candidates', count, { name, election }),
  /** The line of a group that says accepting links it to an existing party. */
  acceptLinks: (party: string) => fillMessage(pendingTasksMessage('acceptEffect.link'), { party }),
  /** One action's line in the bulk dialog's counts. */
  bulkCount: (kind: BulkCountKind, count: number) => fillMessage(pendingTasksMessage(`bulk.counts.${kind}`), { count })
});

/**
 * The steps of the Admin App's Pending tasks page. A row is named by the text of its subject cell.
 *
 * @param page - The page, signed in as whoever the test needs.
 */
export function createAdminPendingTasksQueue(page: Page) {
  const rows = page.getByTestId(T.row);
  const row = (subject: string): Locator =>
    rows.filter({ has: page.getByTestId(T.subject).filter({ hasText: subject }) });

  return {
    /** Open the page at a query and wait until it has hydrated and shows its table. */
    async open(query: Record<string, string> = {}): Promise<void> {
      await page.goto(queueAddress(query));
      await waitForNavigationFocusReset(page);
      await expect(page.getByTestId(T.table)).toBeVisible({ timeout: TIMEOUTS.slowPage });
    },

    /** Go to the page at a query. What the page then shows is the caller's to assert. */
    async visit(query: Record<string, string>): Promise<void> {
      await page.goto(queueAddress(query));
    },

    /** Filter by a kind and search for a text, and wait until the address holds both. */
    async filter(kind: string, q: string): Promise<void> {
      await openFilters(page, 'admin-pending-tasks');
      await page.getByTestId(T.filterKind).selectOption(kind);
      await page.getByTestId(T.apply).click();
      await expect(page).toHaveURL((url) => url.searchParams.get('kind') === kind, { timeout: TIMEOUTS.slowPage });
      await page.getByTestId(T.searchInput).fill(q);
      await page.getByTestId(T.searchInput).press('Enter');
      await expect(page).toHaveURL((url) => url.searchParams.get('kind') === kind && url.searchParams.get('q') === q, {
        timeout: TIMEOUTS.slowPage
      });
    },

    /** The page's task table. */
    table(): Locator {
      return page.getByTestId(T.table);
    },

    /** The line that says a search found nothing. */
    noResult(): Locator {
      return page.getByTestId(T.noResult);
    },

    /** The note that the viewer may only see the tasks. */
    readOnly(): Locator {
      return page.getByTestId(T.readOnly);
    },

    /** Every row the page shows. */
    rows(): Locator {
      return rows;
    },

    /** The row whose subject cell holds `subject`. */
    row,

    /** The subject cell of a row. */
    subjectCell(subject: string): Locator {
      return row(subject).getByTestId(T.subject);
    },

    /** The details cell of a row. */
    details(subject: string): Locator {
      return row(subject).getByTestId(T.details);
    },

    /** The line of a row that says what accepting it does. */
    acceptEffect(subject: string): Locator {
      return row(subject).getByTestId(T.acceptEffect);
    },

    /** The selection checkbox of a row, named after its subject. */
    checkbox(subject: string): Locator {
      return page.getByRole('checkbox', {
        name: fillMessage(pendingTasksMessage('select.row'), { subject }),
        exact: true
      });
    },

    /** Every checkbox the page shows. */
    checkboxes(): Locator {
      return page.getByRole('checkbox');
    },

    /** Select a row by focusing its checkbox and pressing Space. */
    async selectByKeyboard(subject: string): Promise<void> {
      const checkbox = this.checkbox(subject);
      await checkbox.focus();
      await page.keyboard.press('Space');
      await expect(checkbox).toBeChecked();
    },

    /** The resolve button of a row, or of every row when none is named. */
    resolveButton(subject?: string): Locator {
      return (subject === undefined ? page : row(subject)).getByTestId(T.resolve);
    },

    /** Open the resolve dialog of a group row and answer it. */
    async openResolve(subject: string): Promise<Locator> {
      await row(subject).getByTestId(T.resolve).click();
      const dialog = page.getByTestId(T.resolveDialog);
      await expect(dialog).toBeVisible({ timeout: TIMEOUTS.page });
      return dialog;
    },

    /** The open resolve dialog. */
    resolveDialog(): Locator {
      return page.getByTestId(T.resolveDialog);
    },

    /** The checkbox of one member in the resolve dialog. */
    member(dialog: Locator, key: ReviewCandidateKey): Locator {
      return dialog
        .getByTestId(T.resolveMember)
        .filter({ hasText: fullNameOf(key) })
        .getByRole('checkbox');
    },

    /** In the resolve dialog, link the selected members to the party of that name. */
    async link(dialog: Locator, parentName: string): Promise<void> {
      await dialog.getByTestId(T.resolveParent).selectOption({ label: parentName });
      await dialog.getByTestId(T.resolveLink).click();
    },

    /** In the resolve dialog, reject the selected members' request with a reason. */
    async reject(dialog: Locator, reason: string): Promise<void> {
      await dialog.getByTestId(T.resolveReason).fill(reason);
      await dialog.getByTestId(T.resolveReject).click();
    },

    /** In the resolve dialog, choose to create the requested party, and answer the create-party dialog. */
    async openCreateParty(dialog: Locator): Promise<Locator> {
      await dialog.getByTestId(T.resolveCreate).click();
      return this.openedCreateParty();
    },

    /** Wait until the create-party dialog is shown, and answer it. */
    async openedCreateParty(): Promise<Locator> {
      const create = page.getByTestId(T.createParty);
      await expect(create).toBeVisible({ timeout: TIMEOUTS.page });
      return create;
    },

    /** The name field of the create-party dialog. */
    createPartyName(create: Locator): Locator {
      return create.getByTestId(T.createPartyName).getByRole('textbox').first();
    },

    /** Choose a logo in the create-party dialog. */
    async chooseCreatePartyLogo(create: Locator, path: string): Promise<void> {
      const chooser = page.waitForEvent('filechooser');
      await create.getByTestId(T.createPartyImage).getByTestId(testIds.shared.inputImageUpload).click();
      await (await chooser).setFiles(path);
    },

    /** Submit the create-party dialog. */
    async submitCreateParty(create: Locator): Promise<void> {
      await create.getByTestId(T.createPartySubmit).click();
    },

    /** Confirm a row through the prompt its confirm button shows. */
    async confirmRow(subject: string): Promise<void> {
      await row(subject).getByTestId(T.rowConfirm).click();
      await page.getByTestId(`${T.rowConfirm}-confirm`).click();
    },

    /** Open the merge dialog of a row and answer it. */
    async openMerge(subject: string): Promise<Locator> {
      await row(subject).getByTestId(T.rowMerge).click();
      return this.openedMerge();
    },

    /** Wait until the merge dialog shows its choice of party, and answer the dialog. */
    async openedMerge(): Promise<Locator> {
      const dialog = page.getByTestId(T.mergeDialog);
      await expect(dialog.getByTestId(T.mergeParent)).toBeVisible({ timeout: TIMEOUTS.page });
      return dialog;
    },

    /** In the merge dialog, merge into the party of that name. */
    async merge(dialog: Locator, parentName: string): Promise<void> {
      await dialog.getByTestId(T.mergeParent).selectOption({ label: parentName });
      await dialog.getByTestId(T.mergeConfirm).click();
    },

    /** Remove a row's party with a reason, through the prompt its delete button shows. */
    async deleteRow(subject: string, reason: string): Promise<void> {
      await row(subject).getByTestId(T.rowDelete).click();
      await page.getByTestId(T.deleteReason).fill(reason);
      await page.getByTestId(`${T.rowDelete}-confirm`).click();
    },

    /** The bulk bar. */
    bulkBar(): Locator {
      return page.getByTestId(T.bulk);
    },

    /** Wait for the bulk bar to say that `count` tasks are selected. */
    async expectBulkCount(count: number): Promise<void> {
      await expect(page.getByTestId(T.bulkCount)).toHaveText(
        pluralMessageOf('adminApp.pendingTasks', 'bulk.selected', count)
      );
    },

    /** Press the bulk bar's Accept, which opens its dialog. */
    async bulkAccept(): Promise<void> {
      await page.getByTestId(T.bulkAccept).click();
    },

    /** Press the bulk bar's Reject, which opens its dialog, and type the reason when one is given. */
    async bulkReject(reason?: string): Promise<void> {
      await page.getByTestId(T.bulkReject).click();
      if (reason !== undefined) await page.getByTestId(T.bulkReason).fill(reason);
    },

    /** The counts the bulk dialog lists. */
    bulkCounts(): Locator {
      return page.getByTestId(T.bulkDialog).getByTestId(T.bulkCounts);
    },

    /** The bulk dialog's reason field. */
    bulkReason(): Locator {
      return page.getByTestId(T.bulkReason);
    },

    /** Confirm the bulk dialog. */
    async confirmBulk(): Promise<void> {
      await page.getByTestId(T.bulkConfirm).click();
    },

    /** The result report of the latest applied action. */
    result(): Locator {
      return page.getByTestId(T.result);
    },

    /** The Dismiss message button of the result report. */
    resultDismiss(): Locator {
      return page.getByTestId(T.resultDismiss);
    },

    /** The scrolling region that holds the task table. */
    tableRegion(): Locator {
      return page.getByTestId(T.scrollRegion);
    },

    /** Wait for the result report to list `count` rows, each done, with focus on its heading. */
    async expectAllDone(count: number): Promise<void> {
      await expect(page.getByTestId(T.resultHeading)).toBeFocused({ timeout: TIMEOUTS.slowPage });
      const results = page.getByTestId(T.resultRow);
      await expect(results).toHaveCount(count);
      for (const result of await results.all())
        await expect(result).toContainText(pendingTasksMessage('outcomes.done'));
    },

    /** Press a name-change row's Approve, which shows its prompt, and answer the prompt. */
    async openApproveName(subject: string): Promise<Locator> {
      await row(subject).getByTestId(N.approve).click();
      return row(subject).getByTestId(N.approvePrompt);
    },

    /** The prompt a name-change row's Approve showed. */
    approveNamePrompt(): Locator {
      return page.getByTestId(N.approvePrompt);
    },

    /** Approve a name-change row through its prompt, which names `names`, and wait for the result report. */
    async approveName(subject: string, names: string): Promise<void> {
      await expect(await this.openApproveName(subject)).toContainText(names);
      await row(subject).getByTestId(N.approveConfirm).click();
      await this.expectAllDone(1);
    },

    /** Press a name-change row's Reject and type a reason into its prompt. */
    async openRejectName(subject: string, reason: string): Promise<void> {
      await row(subject).getByTestId(N.reject).click();
      await row(subject).getByTestId(N.rejectReason).fill(reason);
    },

    /** The reason field of a name-change row's reject prompt. */
    rejectNameReason(): Locator {
      return page.getByTestId(N.rejectReason);
    },

    /** Confirm a name-change row's open reject prompt. */
    async confirmRejectName(subject: string): Promise<void> {
      await row(subject).getByTestId(N.rejectConfirm).click();
    }
  };
}

export type AdminPendingTasksQueueFixture = ReturnType<typeof createAdminPendingTasksQueue>;

/** Open a reserved candidate's page in the Admin App and answer the one row of its Nominations panel. */
export async function openPanelOf(page: Page, key: ReviewCandidateKey): Promise<Locator> {
  const contestantPage = createAdminContestantPage(page);
  await contestantPage.open('candidate', await entityIdOf(REVIEW_CANDIDATES[key].externalId));
  return contestantPage.nominationsPanel().onlyRow();
}

/**
 * Sign an editor in to the Contestant App and wait for its candidate's home.
 * @param page - The page, signed out.
 * @param editor - The editor.
 * @param key - The reserved candidate the editor edits.
 * @returns The candidate's id.
 */
export async function signInAs(page: Page, editor: Persona, key: ReviewCandidateKey): Promise<string> {
  const entityId = await entityIdOf(REVIEW_CANDIDATES[key].externalId);
  await createContestantLoginPage(page).signInFromCold(editor.email, editor.password);
  await expect(page).toHaveURL(new RegExp(`/candidate/${entityId}`), { timeout: TIMEOUTS.slowPage });
  return entityId;
}

/**
 * Sign an editor in and open its candidate's nominations page.
 * @param page - The page, signed out.
 * @param editor - The editor.
 * @param key - The reserved candidate the editor edits.
 */
export async function openNominationsAs(page: Page, editor: Persona, key: ReviewCandidateKey): Promise<void> {
  const params = { entityType: 'candidate', entityId: await signInAs(page, editor, key) };
  await page.goto(buildRoute({ route: 'ContestantAppNominations', locale: 'en', params }));
  await expect(page.getByTestId(T.nominations)).toBeVisible({ timeout: TIMEOUTS.slowPage });
}

/** A message of the Contestant App's nominations page. */
function nominationsMessage(key: string): string {
  return messageOf('contestantApp.nominations', key);
}

/** What a candidate's nominations page says came of its party request, read from the catalogue. */
export const PARENT_NOTICE_COPY = Object.freeze({
  linked: (party: string) => fillMessage(nominationsMessage('parentNotice.linked.candidate'), { party }),
  added: (party: string) => fillMessage(nominationsMessage('parentNotice.created.candidate'), { party }),
  rejected: (requested: string) => fillMessage(nominationsMessage('parentNotice.rejected.candidate'), { requested }),
  removed: nominationsMessage('parentNotice.removed.candidate')
});

/**
 * The steps of a reserved candidate's nominations page that show what came of its party request. The candidate has one nomination.
 *
 * @param page - The page, signed in as the candidate's editor or acting as the candidate.
 */
export function createReviewedNominationsPage(page: Page) {
  const card = page.getByTestId(T.nomination);

  return {
    /** Wait until the page lists the nominations. */
    async expectLoaded(): Promise<void> {
      await expect(page.getByTestId(T.nominations)).toBeVisible({ timeout: TIMEOUTS.slowPage });
    },

    /** Wait until the page shows the candidate's one nomination, and answer its card. */
    async card(): Promise<Locator> {
      await expect(card).toHaveCount(1, { timeout: TIMEOUTS.slowPage });
      return card;
    },

    /** The notice of the nomination's card. */
    async notice(): Promise<Locator> {
      return (await this.card()).getByTestId(T.notice);
    },

    /** Every notice the page shows. */
    notices(): Locator {
      return page.getByTestId(T.notice);
    },

    /** The reason a notice shows. */
    noticeReason(notice: Locator): Locator {
      return notice.getByTestId(T.noticeReason);
    },

    /** Dismiss a notice and wait until the page shows none. */
    async dismiss(notice: Locator): Promise<void> {
      await notice.getByTestId(T.noticeDismiss).click();
      await expect(this.notices()).toHaveCount(0, { timeout: TIMEOUTS.slowPage });
    },

    /** The line of the nomination's card that says its requested party waits for a review. */
    async requestedParent(): Promise<Locator> {
      return (await this.card()).getByTestId(T.requestedParent);
    }
  };
}

/** The chosen parent option of that name on a card of the nomination editor. */
export function chosenEditorParent(page: Page, name: string): Locator {
  return page.getByTestId(testIds.contestant.nominationEditor.card).getByRole('radio', { name, checked: true });
}

/** A message of the profile's name change request. */
function nameRequestMessage(key: string): string {
  return messageOf('contestantApp.basicInfo', `nameRequest.${key}`);
}

/** What the profile says of a name change request, read from the catalogue. */
export const NAME_REQUEST_COPY = Object.freeze({
  pending: (names: string) => fillMessage(nameRequestMessage('pending'), { names }),
  approved: (names: string) => fillMessage(nameRequestMessage('approved'), { names }),
  rejected: (names: string) => fillMessage(nameRequestMessage('rejected'), { names })
});

/**
 * The steps of the profile's name change request and its notices.
 *
 * @param page - The page, on a candidate's profile.
 */
export function createNameChangeRequest(page: Page) {
  return {
    /**
     * Open the name change dialog and type the names. The dialog moves focus to its first field a moment after it opens, so the names are typed only once it has: text typed into another field before then can land in the first field.
     */
    async fill(names: { firstName: string; lastName: string }): Promise<void> {
      await page.getByTestId(N.open).click();
      await expect(page.getByTestId(N.dialog)).toBeVisible({ timeout: TIMEOUTS.page });
      await expect(page.getByTestId(N.firstName)).toBeFocused({ timeout: TIMEOUTS.page });
      await page.getByTestId(N.firstName).fill(names.firstName);
      await page.getByTestId(N.lastName).fill(names.lastName);
    },

    /** Send the names and wait for the request to show as pending. */
    async send(names: { firstName: string; lastName: string }): Promise<void> {
      await this.fill(names);
      await page.getByTestId(N.submit).click();
      await expect(this.pending()).toHaveText(NAME_REQUEST_COPY.pending(`${names.firstName} ${names.lastName}`), {
        timeout: TIMEOUTS.slowPage
      });
    },

    /** The open dialog's send button. */
    submitButton(): Locator {
      return page.getByTestId(N.submit);
    },

    /** The button that opens the name change dialog. */
    openButton(): Locator {
      return page.getByTestId(N.open);
    },

    /** The line that shows the pending request. */
    pending(): Locator {
      return page.getByTestId(N.pending);
    },

    /** The notice of a decided request. */
    notice(): Locator {
      return page.getByTestId(N.notice);
    },

    /** The reason a decided request's notice shows. */
    reason(): Locator {
      return page.getByTestId(N.reason);
    },

    /** The notice's dismiss button. */
    dismissButton(): Locator {
      return page.getByTestId(N.dismiss);
    },

    /** Dismiss the notice and wait until the profile shows none. */
    async dismiss(): Promise<void> {
      await this.notice().getByTestId(N.dismiss).click();
      await expect(this.notice()).toHaveCount(0, { timeout: TIMEOUTS.slowPage });
    },

    /** The profile offers no request: the names are not locked by a confirmation and no request can be opened. */
    async expectNoRequestOffered(): Promise<void> {
      await expect(page.getByTestId(testIds.contestant.profile.identity)).not.toHaveAttribute(
        'data-name-state',
        'locked-confirmed'
      );
      await expect(this.openButton()).toHaveCount(0);
    }
  };
}
