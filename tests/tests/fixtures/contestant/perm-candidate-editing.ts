/**
 * @file Composition root for the candidate-editing specs.
 *
 * Consumed by the specs in `specs/perm/perm-candidate-editing/`: the editor of the dataset's one candidate on the profile and the opinion questions, and a project admin acting as that candidate while the candidate is locked out.
 *
 * Surface:
 *   - `test`   — Playwright test extended with the page fixtures the specs speak in.
 *   - `expect` — re-exported from @playwright/test.
 *   - `setAnswers(answers)`, `readStoredAnswers()`, `setContestantEditing(editing)` — the state steps a test begins with, and the read it ends with.
 *   - `bumpEntityVersion()` — write the candidate's row without changing a value, as an administrator's write elsewhere would, so that the version a page read before it is stale.
 *   - `failAnswerWrites(page)` — make the page's writes of answers fail as a refused write would, until the function it returns is called.
 *   - `candidateEditingPagesOf(page)` — the profile, entity-pages, question, questions-list and every-question fixtures over a page, for code that is handed a page alone, as a scan entry's `reach` is.
 *   - `lockedCandidateViewsOf(page)` — over a page of the candidate's own session: the entity pages, the not-editable note, the nominations view and the closed Contestant App's maintenance page.
 *   - `setContestantAppOpen(open)` — open or close the Contestant App for the project, as an administrator would.
 *   - `actAsAdminId()` / `actAsAdminGrants()` — the auth user id of the act-as admin, and its grant rows.
 *   - `auditRowsOf(actorId)` — the audit rows of the candidate whose actor is that user, as the service role reads them.
 *   - `readNomination()` / `restoreNomination(snapshot)` — the candidate's nomination's symbol and confirmation, and putting them back.
 *   - `readImage()` / `clearImage()` — the candidate's stored image, and removing it with every object stored under the candidate.
 *
 * The specs' bodies hold no locator: a step they need is a method of a fixture registered here.
 *
 * The state steps stand in for the administrator: each writes or reads with the service role, past the rules that bind the candidate's own editor, and touches the dataset's one candidate alone. Every test calls the steps for the state it reads before it opens a page, so that it passes when it is run again and when it is run alone. They are plain functions and not fixtures, so that code which is handed a page and nothing else can call them too.
 *
 * A page that is already open does not follow a state step: the entity's answers and the settings are read when a page is loaded, so the step after a state step is a full page load.
 *
 * **Rigidity contract:** NO `expect.soft`, NO `try/catch` wrapping `expect(...)`, NO `.catch(() => null)` on assertion-bearing locator interactions.
 */

import { expect, test as base } from '@playwright/test';
import { createContestantActAsBanner } from './contestantActAsBanner.fixture';
import { createContestantEntityHomePage } from './contestantEntityHomePage.fixture';
import { createContestantEntityPages } from './contestantEntityPages.fixture';
import { createContestantHomePage } from './contestantHomePage.fixture';
import { createContestantNominationEditor } from './contestantNominationEditor.fixture';
import { createContestantNominationsPage } from './contestantNominationsPage.fixture';
import { createContestantProfilePage } from './contestantProfilePage.fixture';
import { createContestantQuestionPage } from './contestantQuestionPage.fixture';
import { createContestantQuestionsAllPage } from './contestantQuestionsAllPage.fixture';
import { createContestantQuestionsOverviewPage } from './contestantQuestionsOverviewPage.fixture';
import { createNotEditableNote } from './notEditableNote.fixture';
import { TIMEOUTS } from '../../helpers';
import { routeUntilEnded } from '../../utils/endableRoute';
import { ACT_AS_ADMIN, CANDIDATE_EDITOR, NOMINATION_EXTERNAL_ID } from '../../utils/permCandidateEditingData';
import { attempt, questionId, readRows } from '../../utils/permStateSteps';
import { SupabaseAdminClient } from '../../utils/supabaseAdminClient';
import { testIds } from '../../utils/testIds';
import { createNavMenu } from '../shared/navMenu.fixture';
import type { Page } from '@playwright/test';
import type { GrantClaim } from '../../../../apps/frontend/src/lib/auth/roles';
import type { EndRoute } from '../../utils/endableRoute';
import type { NavMenuFixture } from '../shared/navMenu.fixture';
import type { ContestantActAsBannerFixture } from './contestantActAsBanner.fixture';
import type { ContestantEntityHomePageFixture } from './contestantEntityHomePage.fixture';
import type { ContestantEntityPagesFixture } from './contestantEntityPages.fixture';
import type { ContestantHomePageFixture } from './contestantHomePage.fixture';
import type { ContestantNominationEditorFixture } from './contestantNominationEditor.fixture';
import type { ContestantNominationsPageFixture } from './contestantNominationsPage.fixture';
import type { ContestantProfilePageFixture } from './contestantProfilePage.fixture';
import type { ContestantQuestionPageFixture } from './contestantQuestionPage.fixture';
import type { ContestantQuestionsAllPageFixture } from './contestantQuestionsAllPage.fixture';
import type { ContestantQuestionsOverviewPageFixture } from './contestantQuestionsOverviewPage.fixture';
import type { NotEditableNoteFixture } from './notEditableNote.fixture';

type CandidateEditingFixtures = {
  /** The banner an administrator acting as the candidate sees. */
  contestantActAsBanner: ContestantActAsBannerFixture;
  /** The home of the candidate the stored session's user edits, as the page signing in lands on. */
  contestantEntityHomePage: ContestantEntityHomePageFixture;
  /** The profile, the questions, the preview and the home of the candidate, opened by their URL. */
  contestantEntityPages: ContestantEntityPagesFixture;
  /** The home of the candidate as its task list. */
  contestantHomePage: ContestantHomePageFixture;
  /** The nomination editor of the candidate. */
  contestantNominationEditor: ContestantNominationEditorFixture;
  /** The nominations view of the candidate. */
  contestantNominationsPage: ContestantNominationsPageFixture;
  /** The profile of the candidate. */
  contestantProfilePage: ContestantProfilePageFixture;
  /** The page of one opinion question of the candidate. */
  contestantQuestionPage: ContestantQuestionPageFixture;
  /** The page of every opinion question of the candidate. */
  contestantQuestionsAllPage: ContestantQuestionsAllPageFixture;
  /** The questions list of the candidate. */
  contestantQuestionsOverviewPage: ContestantQuestionsOverviewPageFixture;
  /** The navigation menu. */
  navMenu: NavMenuFixture;
};

/** Playwright's `test`, extended with the page fixtures of the candidate-editing specs. */
export const test = base.extend<CandidateEditingFixtures>({
  contestantActAsBanner: async ({ page }, use) => {
    await use(createContestantActAsBanner(page));
  },
  contestantEntityHomePage: async ({ page }, use) => {
    await use(createContestantEntityHomePage(page, new SupabaseAdminClient()));
  },
  contestantEntityPages: async ({ page }, use) => {
    await use(createContestantEntityPages(page, new SupabaseAdminClient()));
  },
  contestantHomePage: async ({ page }, use) => {
    await use(createContestantHomePage(page));
  },
  contestantNominationEditor: async ({ page }, use) => {
    await use(createContestantNominationEditor(page, new SupabaseAdminClient()));
  },
  contestantNominationsPage: async ({ page }, use) => {
    await use(createContestantNominationsPage(page, new SupabaseAdminClient()));
  },
  contestantProfilePage: async ({ page }, use) => {
    await use(createContestantProfilePage(page));
  },
  contestantQuestionPage: async ({ page }, use) => {
    await use(createContestantQuestionPage(page));
  },
  contestantQuestionsAllPage: async ({ page }, use) => {
    await use(createContestantQuestionsAllPage(page));
  },
  contestantQuestionsOverviewPage: async ({ page }, use) => {
    await use(createContestantQuestionsOverviewPage(page));
  },
  navMenu: async ({ page }, use) => {
    await use(createNavMenu(page));
  }
});

export { expect };

export { setContestantEditing } from '../../utils/permStateSteps';

/**
 * The page fixtures a scan entry's `reach` speaks in, built over the page it is handed. They are the fixtures the `test` object offers under the same names.
 * @param page - The page of the scan, already opened under the session the entry's describe sets.
 * @returns The profile, the entity-pages, the question, the questions-list and the every-question fixtures of that page.
 */
export function candidateEditingPagesOf(page: Page): {
  contestantEntityPages: ContestantEntityPagesFixture;
  contestantProfilePage: ContestantProfilePageFixture;
  contestantQuestionPage: ContestantQuestionPageFixture;
  contestantQuestionsAllPage: ContestantQuestionsAllPageFixture;
  contestantQuestionsOverviewPage: ContestantQuestionsOverviewPageFixture;
} {
  return {
    contestantEntityPages: createContestantEntityPages(page, new SupabaseAdminClient()),
    contestantProfilePage: createContestantProfilePage(page),
    contestantQuestionPage: createContestantQuestionPage(page),
    contestantQuestionsAllPage: createContestantQuestionsAllPage(page),
    contestantQuestionsOverviewPage: createContestantQuestionsOverviewPage(page)
  };
}

/** A stored answer, as the candidate's `answers` column holds one. */
export type StoredAnswer = { value: unknown; info?: unknown };

/**
 * Replace the stored answers of the dataset's candidate whole, as an administrator would: afterwards the candidate holds exactly the answers `answers` names, and none to any other question. `{}` clears every answer.
 *
 * @param answers - The answers to store, keyed by the question's `external_id`.
 * @throws If a question is not found, or if the write fails.
 */
export async function setAnswers(answers: Readonly<Record<string, StoredAnswer>>): Promise<void> {
  const step = 'setAnswers';
  const admin = new SupabaseAdminClient();
  const stored: Record<string, StoredAnswer> = {};
  for (const [externalId, answer] of Object.entries(answers)) {
    stored[await questionId(admin, step, externalId)] = answer;
  }
  await admin.update('candidates', await admin.entityId(CANDIDATE_EDITOR.grant), { answers: stored });
}

/**
 * Read the stored answers of the dataset's candidate, as an administrator would.
 *
 * @returns The stored answers, keyed by the question's `external_id`. An answer to a question that is not found by its id is keyed by that id.
 * @throws If a read fails.
 */
export async function readStoredAnswers(): Promise<Record<string, StoredAnswer>> {
  const step = 'readStoredAnswers';
  const admin = new SupabaseAdminClient();
  const entityId = await admin.entityId(CANDIDATE_EDITOR.grant);
  const rows = await readRows(admin, step, 'candidates', { id: { $eq: entityId } });
  const answers = (rows[0]?.answers ?? {}) as Record<string, StoredAnswer>;
  const ids = Object.keys(answers);
  if (!ids.length) return {};
  const questions = await readRows(admin, step, 'questions', { id: { $in: ids } });
  const externalIdOf = new Map(questions.map((row) => [String(row.id), String(row.external_id)]));
  return Object.fromEntries(Object.entries(answers).map(([id, answer]) => [externalIdOf.get(id) ?? id, answer]));
}

/**
 * Write the dataset's candidate's row as an administrator would, changing no value: its first name is written as it is. The write gives the row a new version, so a page opened before it holds a stale one and the page's next write is refused as changed.
 *
 * @throws If the candidate is not found, or if a read or the write fails.
 */
export async function bumpEntityVersion(): Promise<void> {
  const step = 'bumpEntityVersion';
  const admin = new SupabaseAdminClient();
  const entityId = await admin.entityId(CANDIDATE_EDITOR.grant);
  const [row] = await readRows(admin, step, 'candidates', { id: { $eq: entityId } });
  if (!row) throw new Error(`${step}: the candidate ${entityId} is not found`);
  await admin.update('candidates', entityId, { first_name: row.first_name });
}

/** The address of the remote procedure that stores an entity's answers. */
const ANSWER_WRITES = '**/rest/v1/rpc/upsert_answers';

/**
 * Make every write of answers the page sends fail, as a backend that refuses it would, until the returned function is called.
 * @param page - The page whose writes fail.
 * @returns The function that lets the writes through again.
 */
export async function failAnswerWrites(page: Page): Promise<EndRoute> {
  return routeUntilEnded(page, ANSWER_WRITES, (route) =>
    route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ message: 'refused' }) })
  );
}

/**
 * The views the candidate's own session is shown while the candidate is locked out, built over a page of that session.
 * @param page - A page of a browser context that holds the candidate's editor's session.
 * @returns The entity pages, the not-editable note, the nominations view, and the step that asserts the closed Contestant App's maintenance page.
 */
export function lockedCandidateViewsOf(page: Page): {
  contestantEntityPages: ContestantEntityPagesFixture;
  notEditableNote: NotEditableNoteFixture;
  contestantNominationsPage: ContestantNominationsPageFixture;
  expectAppClosed: () => Promise<void>;
} {
  const admin = new SupabaseAdminClient();
  return {
    contestantEntityPages: createContestantEntityPages(page, admin),
    notEditableNote: createNotEditableNote(page),
    contestantNominationsPage: createContestantNominationsPage(page, admin),
    async expectAppClosed(): Promise<void> {
      await expect(page.getByTestId(testIds.shared.maintenancePage)).toBeVisible({ timeout: TIMEOUTS.slowPage });
    }
  };
}

/**
 * Open or close the Contestant App for the project, as an administrator would: the one setting `access.contestantApp` is written and no other. A test that closes it opens it again in a `finally`, because every later test reads it. The step after a change is a full page load.
 * @param open - Whether the Contestant App is open.
 * @throws If the write fails.
 */
export async function setContestantAppOpen(open: boolean): Promise<void> {
  await attempt('setContestantAppOpen', 'writing the setting', () =>
    new SupabaseAdminClient().updateAppSettings({ access: { contestantApp: open } })
  );
}

/**
 * The auth user id of the admin that acts as the candidate.
 * @throws If no user holds the admin's address.
 */
export async function actAsAdminId(): Promise<string> {
  const user = await new SupabaseAdminClient().getAuthUserByEmail(ACT_AS_ADMIN.email);
  if (!user) throw new Error(`actAsAdminId: no user holds ${ACT_AS_ADMIN.email}`);
  return user.id;
}

/**
 * The grant rows of the admin that acts as the candidate, as the service role reads them.
 * @throws If no user holds the admin's address, or if the read fails.
 */
export async function actAsAdminGrants(): Promise<Array<GrantClaim>> {
  return new SupabaseAdminClient().grantRowsForUser(ACT_AS_ADMIN.email);
}

/** A row of the audit log, as the service role reads it. */
export type AuditRow = { action: string; fields: Array<string> };

/**
 * The audit rows of the dataset's candidate whose actor is `actorId`, as the service role reads them.
 * @param actorId - The auth user id of the actor.
 * @throws If a read fails.
 */
export async function auditRowsOf(actorId: string): Promise<Array<AuditRow>> {
  const step = 'auditRowsOf';
  const admin = new SupabaseAdminClient();
  const entityId = await admin.entityId(CANDIDATE_EDITOR.grant);
  const rows = await readRows(admin, step, 'admin_audit_log', {
    entity_id: { $eq: entityId },
    actor_id: { $eq: actorId }
  });
  return rows.map((row) => ({ action: String(row.action), fields: (row.fields ?? []) as Array<string> }));
}

/** The values of the candidate's nomination a nomination-detail save can change. */
export type NominationSnapshot = { id: string; electionSymbol: unknown; confirmed: unknown };

/**
 * The candidate's one nomination, as the service role reads it.
 * @throws If a read fails or the nomination is not found.
 */
export async function readNomination(): Promise<NominationSnapshot> {
  const step = 'readNomination';
  const rows = await readRows(new SupabaseAdminClient(), step, 'nominations', {
    external_id: { $eq: NOMINATION_EXTERNAL_ID }
  });
  if (rows.length !== 1) throw new Error(`${step}: the nomination ${NOMINATION_EXTERNAL_ID} was not found`);
  return { id: String(rows[0].id), electionSymbol: rows[0].election_symbol, confirmed: rows[0].confirmed };
}

/**
 * Put the candidate's nomination's symbol and confirmation back as `snapshot` holds them, as an administrator would.
 * @throws If the write fails.
 */
export async function restoreNomination(snapshot: NominationSnapshot): Promise<void> {
  await attempt('restoreNomination', 'writing the nomination', () =>
    new SupabaseAdminClient().update('nominations', snapshot.id, {
      election_symbol: snapshot.electionSymbol,
      confirmed: snapshot.confirmed
    })
  );
}

/**
 * The candidate's stored `image`, as the service role reads it.
 * @throws If a read fails or the candidate is not found.
 */
export async function readImage(): Promise<unknown> {
  const step = 'readImage';
  const admin = new SupabaseAdminClient();
  const entityId = await admin.entityId(CANDIDATE_EDITOR.grant);
  const [row] = await readRows(admin, step, 'candidates', { id: { $eq: entityId } });
  if (!row) throw new Error(`${step}: the candidate ${entityId} is not found`);
  return row.image ?? null;
}

/**
 * Remove the candidate's image and every object stored under the candidate. The seed gives the candidate a portrait; no spec of the folder reads it, and a replaced portrait's object is deleted by the storage cleanup trigger, so the state the act-as tests start from and leave is no image.
 * @throws If the write, the listing or the removal fails.
 */
export async function clearImage(): Promise<void> {
  const step = 'clearImage';
  const admin = new SupabaseAdminClient();
  const entityId = await admin.entityId(CANDIDATE_EDITOR.grant);
  await attempt(step, 'writing the image', () => admin.update('candidates', entityId, { image: null }));
  const paths = await attempt(step, 'listing the stored objects', () => admin.listCandidatePortraitPaths([entityId]));
  if (paths.length) await attempt(step, 'removing the stored objects', () => admin.removePortraitStorageObjects(paths));
}
