import path from 'path';
import { SupabaseAdminClient } from './supabaseAdminClient';
import { TEST_PASSWORD } from './testCredentials';
import { TESTS_DIR } from './testsDir';
import { permEditor } from '../setup/shared/registerAndStoreSession';
import type { PermEditor } from '../setup/shared/registerAndStoreSession';

/**
 * The question-drafts dataset as the suite names it: the rows of the `perm-question-drafts` template a test addresses, the names they are shown with, the two users with stored sessions, and the service-role steps that write and read which rows are drafts.
 *
 * The dataset is seeded by `data-setup-perm-question-drafts` and removed by `data-teardown-perm-question-drafts`. Every row is seeded published and the one candidate answers all six questions; the setup then turns `qu-draft-1`, `qu-info-draft` and `qc-draft` into drafts, the dataset's seeded draft state. `qu-in-draft-cat` stays published and is hidden by its category alone.
 *
 * The values are literals that repeat `packages/dev-seed/src/templates/e2e/perm/perm-question-drafts.ts`, so that a change to the template cannot make this module throw at import. A drifted external id fails a state step by name, and a drifted name fails the test that reads it.
 *
 * SECURITY: the emails are local, E2E-only addresses on the `test.openvaa.local` domain, registered against a local Supabase instance alone.
 */

/** The `external_id` prefix of every row of the dataset, and the prefix its teardown deletes. */
export const QUESTION_DRAFTS_PREFIX = 'e2e-perm-qdrafts-';

/** `external_id` of the dataset's one candidate. */
export const CANDIDATE_EXTERNAL_ID = `${QUESTION_DRAFTS_PREFIX}ca-1`;

/** The candidate's first name, as its results card and its drawer show it. */
export const CANDIDATE_FIRST_NAME = '[QD-CA-1] Drafts';

/** The candidate's editor: the entity it is registered on, its address and where its session is stored. */
export const CANDIDATE_EDITOR: PermEditor = permEditor(
  'candidate',
  CANDIDATE_EXTERNAL_ID,
  'perm-question-drafts-candidate.json'
);

/** A project admin of the suite's project with no editor grant: its address, its password and where its session is stored. */
export const DRAFTS_ADMIN = Object.freeze({
  email: `${QUESTION_DRAFTS_PREFIX}admin@test.openvaa.local`,
  password: TEST_PASSWORD,
  storageStatePath: path.join(TESTS_DIR, '../playwright/.auth', 'perm-question-drafts-admin.json')
});

/** The dataset's questions by role, with their full `external_id` and the name they are shown with. */
export const DRAFTS_QUESTIONS = Object.freeze({
  pub1: { externalId: `${QUESTION_DRAFTS_PREFIX}qu-pub-1`, name: '[qu-pub-1] Published opinion one.' },
  pub2: { externalId: `${QUESTION_DRAFTS_PREFIX}qu-pub-2`, name: '[qu-pub-2] Published opinion two.' },
  draft: { externalId: `${QUESTION_DRAFTS_PREFIX}qu-draft-1`, name: '[qu-draft-1] Draft opinion.' },
  inDraftCategory: {
    externalId: `${QUESTION_DRAFTS_PREFIX}qu-in-draft-cat`,
    name: '[qu-in-draft-cat] Opinion in the draft category.'
  },
  infoPub: { externalId: `${QUESTION_DRAFTS_PREFIX}qu-info-pub`, name: '[qu-info-pub] Published info question.' },
  infoDraft: { externalId: `${QUESTION_DRAFTS_PREFIX}qu-info-draft`, name: '[qu-info-draft] Draft info question.' }
});

/** The dataset's categories by role, with their full `external_id` and the name they are shown with. */
export const DRAFTS_CATEGORIES = Object.freeze({
  info: { externalId: `${QUESTION_DRAFTS_PREFIX}qc-info`, name: '[QC-INFO] Background' },
  published: { externalId: `${QUESTION_DRAFTS_PREFIX}qc-pub`, name: '[QC-PUB] Published category' },
  draft: { externalId: `${QUESTION_DRAFTS_PREFIX}qc-draft`, name: '[QC-DRAFT] Draft category' }
});

/** Which of the three rows the setup turns into drafts are drafts. */
export interface DraftState {
  /** `qu-draft-1`. */
  question: boolean;
  /** `qu-info-draft`. */
  infoQuestion: boolean;
  /** `qc-draft`. */
  category: boolean;
}

/** The draft state the setup leaves and every test that changes it restores. */
export const SEEDED_DRAFT_STATE: Readonly<DraftState> = Object.freeze({
  question: true,
  infoQuestion: true,
  category: true
});

/** Every row of the dataset that is a draft, by full `external_id`, with all other questions and categories published. */
export interface StoredDrafts {
  /** `draft` of every question of the dataset, by `external_id`. */
  questions: Record<string, boolean>;
  /** `draft` of every category of the dataset, by `external_id`. */
  categories: Record<string, boolean>;
}

/** The rows a {@link DraftState} key writes. */
const DRAFT_TARGETS: Readonly<
  Record<keyof DraftState, { table: 'questions' | 'question_categories'; externalId: string }>
> = Object.freeze({
  question: { table: 'questions', externalId: DRAFTS_QUESTIONS.draft.externalId },
  infoQuestion: { table: 'questions', externalId: DRAFTS_QUESTIONS.infoDraft.externalId },
  category: { table: 'question_categories', externalId: DRAFTS_CATEGORIES.draft.externalId }
});

/** The id of the dataset row of `table` with `externalId`, read in the suite's project. */
async function rowId(
  client: SupabaseAdminClient,
  table: 'questions' | 'question_categories',
  externalId: string
): Promise<string> {
  const { data, error } = await client.query(table).eq('external_id', externalId);
  if (error) throw new Error(`permQuestionDrafts: reading ${table} ${externalId} failed: ${error.message}`);
  const rows = (data ?? []) as Array<{ id: string }>;
  if (rows.length !== 1)
    throw new Error(`permQuestionDrafts: expected one ${table} row ${externalId}, found ${rows.length}`);
  return rows[0].id;
}

/**
 * Write `draft` with the service role on the rows `state` names, in the suite's project. A key left out is not written.
 *
 * @param state - The draft flags to write.
 * @param client - The service-role client. @default a new one on the suite's project
 */
export async function setDraftState(
  state: Partial<DraftState>,
  client: SupabaseAdminClient = new SupabaseAdminClient()
): Promise<void> {
  for (const key of Object.keys(DRAFT_TARGETS) as Array<keyof DraftState>) {
    const draft = state[key];
    if (draft === undefined) continue;
    const { table, externalId } = DRAFT_TARGETS[key];
    await client.update(table, await rowId(client, table, externalId), { draft });
  }
}

/**
 * Read `draft` of every question and category of the dataset with the service role, in the suite's project.
 *
 * @param client - The service-role client. @default a new one on the suite's project
 */
export async function readStoredDrafts(client: SupabaseAdminClient = new SupabaseAdminClient()): Promise<StoredDrafts> {
  const read = async (table: 'questions' | 'question_categories'): Promise<Record<string, boolean>> => {
    const { data, error } = await client.query(table).like('external_id', `${QUESTION_DRAFTS_PREFIX}%`);
    if (error) throw new Error(`permQuestionDrafts: reading ${table} failed: ${error.message}`);
    const rows = (data ?? []) as Array<{ external_id: string; draft: boolean }>;
    return Object.fromEntries(rows.map((row) => [row.external_id, row.draft]));
  };
  return { questions: await read('questions'), categories: await read('question_categories') };
}

/**
 * The stored drafts `state` stands for: every question and category of the dataset published except the rows `state` marks.
 *
 * @param state - The draft flags of the three rows the setup turns into drafts.
 */
export function expectedStoredDrafts(state: Readonly<DraftState>): StoredDrafts {
  const questions = Object.fromEntries(Object.values(DRAFTS_QUESTIONS).map(({ externalId }) => [externalId, false]));
  const categories = Object.fromEntries(Object.values(DRAFTS_CATEGORIES).map(({ externalId }) => [externalId, false]));
  questions[DRAFTS_QUESTIONS.draft.externalId] = state.question;
  questions[DRAFTS_QUESTIONS.infoDraft.externalId] = state.infoQuestion;
  categories[DRAFTS_CATEGORIES.draft.externalId] = state.category;
  return { questions, categories };
}

/**
 * The question ids the candidate's stored answers are keyed by, read with the service role, and the id of every question of the dataset by `external_id`.
 *
 * @param client - The service-role client. @default a new one on the suite's project
 */
export async function readCandidateAnswerKeys(
  client: SupabaseAdminClient = new SupabaseAdminClient()
): Promise<{ answered: Array<string>; questionIds: Record<string, string> }> {
  const candidates = await client.query('candidates').eq('external_id', CANDIDATE_EXTERNAL_ID);
  if (candidates.error)
    throw new Error(`permQuestionDrafts: reading the candidate failed: ${candidates.error.message}`);
  const rows = (candidates.data ?? []) as Array<{ answers: Record<string, unknown> | null }>;
  if (rows.length !== 1) throw new Error(`permQuestionDrafts: expected one candidate row, found ${rows.length}`);
  const questions = await client.query('questions').like('external_id', `${QUESTION_DRAFTS_PREFIX}%`);
  if (questions.error) throw new Error(`permQuestionDrafts: reading the questions failed: ${questions.error.message}`);
  const questionRows = (questions.data ?? []) as Array<{ id: string; external_id: string }>;
  return {
    answered: Object.keys(rows[0].answers ?? {}).sort(),
    questionIds: Object.fromEntries(questionRows.map((row) => [row.external_id, row.id]))
  };
}
