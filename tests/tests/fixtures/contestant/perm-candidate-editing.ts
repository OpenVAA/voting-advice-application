/**
 * @file Composition root for the candidate-editing specs.
 *
 * Consumed by the specs in `specs/perm/perm-candidate-editing/`: the editor of the dataset's one candidate on the profile and the opinion questions.
 *
 * Surface:
 *   - `test`   — Playwright test extended with the page fixtures the specs speak in.
 *   - `expect` — re-exported from @playwright/test.
 *   - `setAnswers(answers)`, `readStoredAnswers()`, `setContestantEditing(editing)` — the state steps a test begins with, and the read it ends with.
 *   - `bumpEntityVersion()` — write the candidate's row without changing a value, as an administrator's write elsewhere would, so that the version a page read before it is stale.
 *   - `failAnswerWrites(page)` — make the page's writes of answers fail as a refused write would, until the function it returns is called.
 *   - `candidateEditingPagesOf(page)` — the profile, entity-pages, question, questions-list and every-question fixtures over a page, for code that is handed a page alone, as a scan entry's `reach` is.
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
import { createContestantEntityHomePage } from './contestantEntityHomePage.fixture';
import { createContestantEntityPages } from './contestantEntityPages.fixture';
import { createContestantHomePage } from './contestantHomePage.fixture';
import { createContestantProfilePage } from './contestantProfilePage.fixture';
import { createContestantQuestionPage } from './contestantQuestionPage.fixture';
import { createContestantQuestionsAllPage } from './contestantQuestionsAllPage.fixture';
import { createContestantQuestionsOverviewPage } from './contestantQuestionsOverviewPage.fixture';
import { routeUntilEnded } from '../../utils/endableRoute';
import { CANDIDATE_EDITOR } from '../../utils/permCandidateEditingData';
import { questionId, readRows } from '../../utils/permStateSteps';
import { SupabaseAdminClient } from '../../utils/supabaseAdminClient';
import { createNavMenu } from '../shared/navMenu.fixture';
import type { Page } from '@playwright/test';
import type { EndRoute } from '../../utils/endableRoute';
import type { NavMenuFixture } from '../shared/navMenu.fixture';
import type { ContestantEntityHomePageFixture } from './contestantEntityHomePage.fixture';
import type { ContestantEntityPagesFixture } from './contestantEntityPages.fixture';
import type { ContestantHomePageFixture } from './contestantHomePage.fixture';
import type { ContestantProfilePageFixture } from './contestantProfilePage.fixture';
import type { ContestantQuestionPageFixture } from './contestantQuestionPage.fixture';
import type { ContestantQuestionsAllPageFixture } from './contestantQuestionsAllPage.fixture';
import type { ContestantQuestionsOverviewPageFixture } from './contestantQuestionsOverviewPage.fixture';

type CandidateEditingFixtures = {
  /** The home of the candidate the stored session's user edits, as the page signing in lands on. */
  contestantEntityHomePage: ContestantEntityHomePageFixture;
  /** The profile, the questions, the preview and the home of the candidate, opened by their URL. */
  contestantEntityPages: ContestantEntityPagesFixture;
  /** The home of the candidate as its task list. */
  contestantHomePage: ContestantHomePageFixture;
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
  contestantEntityHomePage: async ({ page }, use) => {
    await use(createContestantEntityHomePage(page, new SupabaseAdminClient()));
  },
  contestantEntityPages: async ({ page }, use) => {
    await use(createContestantEntityPages(page, new SupabaseAdminClient()));
  },
  contestantHomePage: async ({ page }, use) => {
    await use(createContestantHomePage(page));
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
