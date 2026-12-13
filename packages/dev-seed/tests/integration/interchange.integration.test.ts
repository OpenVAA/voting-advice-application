/**
 * Loads the shared question interchange fixture into a live local Supabase through dev-seed and reads it back.
 *
 * The fixture's scope references (`fx-el-2027`, `fx-el-2031`, `fx-co-north`, `fx-co-south`) name elections and constituencies that must already be in the project, so the test first seeds them under the prefix `fx-`, then resolves the fixture with `resolveTemplate` under the prefix `ixq_` and writes it with `Writer`, so `bulk_import` resolves every reference by external id. The read-back checks every category and question against the file: `draft`, `custom_data`, `choices`, `category_id` and the stored `election_ids` / `constituency_ids` in the file's order, `[]` where the file says `[]`.
 *
 * Gating and CI: as `default-template.integration.test.ts`, `describe.skipIf(!process.env.SUPABASE_URL)`, and the `dev-seed-integration` job in `.github/workflows/main.yaml` sets `DEV_SEED_INTEGRATION_REQUIRED=1`, which turns a missing `SUPABASE_URL` into a collection failure instead of a silent skip.
 *
 * Teardown deletes both prefixes before and after the test. The 120 s timeout is a hang guard, not a budget.
 */

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseQuestionInterchange } from '@openvaa/app-shared';
import { createClient } from '@supabase/supabase-js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { runPipeline, SupabaseAdminClient, TEST_PROJECT_ID, Writer } from '../../src';
import { resolveTemplate } from '../../src/cli/resolve-template';
import type { QuestionInterchange } from '@openvaa/app-shared';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Template } from '../../src/template/types';

const hasSupabase = Boolean(process.env.SUPABASE_URL);

if (process.env.DEV_SEED_INTEGRATION_REQUIRED === '1' && !hasSupabase) {
  throw new Error(
    'DEV_SEED_INTEGRATION_REQUIRED=1 but SUPABASE_URL is unset. The interchange load test is required to ' +
      'execute in the `dev-seed-integration` CI job; start Supabase and export SUPABASE_URL, or unset ' +
      'DEV_SEED_INTEGRATION_REQUIRED if this run is not the integration job.'
  );
}

/** The prefix of the elections and constituencies the fixture references, which the fixture's ids already carry. */
const REFERENCE_PREFIX = 'fx-';
/** The prefix the fixture's own rows are loaded under. */
const LOAD_PREFIX = 'ixq_';
/** Hang guard for each hook and the test. */
const TIMEOUT_MS = 120_000;

const FIXTURE_PATH = fileURLToPath(
  new URL('../../../app-shared/src/data/interchange/fixtures/allQuestionTypes.v1.json', import.meta.url)
);

/** The elections, constituency group and constituencies the fixture's scopes reference, unprefixed. */
const referenceTemplate: Template = {
  seed: 1,
  externalIdPrefix: REFERENCE_PREFIX,
  generateTranslationsForAllLocales: false,
  portraits: false,
  elections: {
    count: 0,
    fixed: [
      { external_id: 'el-2027', name: { en: 'Election 2027' } },
      { external_id: 'el-2031', name: { en: 'Election 2031' } }
    ]
  },
  constituency_groups: { count: 0, fixed: [{ external_id: 'cg', name: { en: 'Regions' } }] },
  constituencies: {
    count: 0,
    fixed: [
      { external_id: 'co-north', name: { en: 'North' } },
      { external_id: 'co-south', name: { en: 'South' } }
    ]
  },
  organizations: { count: 0 },
  candidates: { count: 0 },
  question_categories: { count: 0 },
  questions: { count: 0 },
  nominations: { count: 0 },
  app_settings: { count: 0 }
};

function makeReadClient(): SupabaseClient {
  const url = process.env.SUPABASE_URL ?? 'http://127.0.0.1:54321';
  const key = process.env.SUPABASE_SECRET_KEY ?? '';
  return createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
}

async function teardown(adminClient: SupabaseAdminClient): Promise<void> {
  for (const prefix of [LOAD_PREFIX, REFERENCE_PREFIX]) {
    await adminClient.bulkDelete({
      questions: { prefix },
      question_categories: { prefix },
      constituencies: { prefix },
      constituency_groups: { prefix },
      elections: { prefix }
    });
  }
}

function loadFixture(): QuestionInterchange {
  const parsed = parseQuestionInterchange(JSON.parse(readFileSync(FIXTURE_PATH, 'utf8')));
  if (!parsed.success) throw new Error(`the shared fixture does not parse: ${JSON.stringify(parsed.issues)}`);
  return parsed.data;
}

type ScopedRow = {
  id: string;
  external_id: string;
  draft: boolean;
  custom_data: unknown;
  election_ids: unknown;
  constituency_ids: unknown;
};

describe.skipIf(!hasSupabase)('question interchange file load (IO-01)', () => {
  let adminClient: SupabaseAdminClient;
  let readClient: SupabaseClient;

  beforeAll(async () => {
    adminClient = new SupabaseAdminClient();
    readClient = makeReadClient();
    await teardown(adminClient);
  }, TIMEOUT_MS);

  afterAll(async () => {
    if (adminClient) await teardown(adminClient);
  }, TIMEOUT_MS);

  it(
    'seeds the fixture into the project with its scopes resolved by external id',
    async () => {
      const doc = loadFixture();
      const writer = new Writer();

      await writer.write(runPipeline(referenceTemplate), REFERENCE_PREFIX, { portraits: false });

      const template = await resolveTemplate(FIXTURE_PATH, {}, { externalIdPrefix: LOAD_PREFIX });
      await writer.write(runPipeline(template), LOAD_PREFIX, { portraits: false });

      const electionIds = await idsByExternalId(readClient, 'elections', REFERENCE_PREFIX);
      const constituencyIds = await idsByExternalId(readClient, 'constituencies', REFERENCE_PREFIX);
      expect([...electionIds.keys()].sort()).toEqual(['fx-el-2027', 'fx-el-2031']);
      expect([...constituencyIds.keys()].sort()).toEqual(['fx-co-north', 'fx-co-south']);

      const { data: categories, error: categoryError } = await readClient
        .from('question_categories')
        .select('id, external_id, draft, custom_data, election_ids, constituency_ids, category_type')
        .eq('project_id', TEST_PROJECT_ID)
        .like('external_id', `${LOAD_PREFIX}%`);
      expect(categoryError).toBeNull();
      const categoryRows = (categories ?? []) as Array<ScopedRow & { category_type: string }>;
      expect(categoryRows.map((row) => row.external_id).sort()).toEqual(
        doc.question_categories.map(({ external_id }) => `${LOAD_PREFIX}${external_id}`).sort()
      );
      const categoryIdByExternalId = new Map(categoryRows.map((row) => [row.external_id, row.id]));

      for (const category of doc.question_categories) {
        const row = categoryRows.find(({ external_id }) => external_id === `${LOAD_PREFIX}${category.external_id}`);
        expect(row, category.external_id).toBeDefined();
        expect(row?.category_type).toBe(category.category_type);
        expectStatedColumns(row!, category, electionIds, constituencyIds);
      }

      const { data: questions, error: questionError } = await readClient
        .from('questions')
        .select('id, external_id, draft, custom_data, election_ids, constituency_ids, choices, category_id, type')
        .eq('project_id', TEST_PROJECT_ID)
        .like('external_id', `${LOAD_PREFIX}%`);
      expect(questionError).toBeNull();
      const questionRows = (questions ?? []) as Array<
        ScopedRow & { choices: unknown; category_id: string; type: string }
      >;
      expect(questionRows.map((row) => row.external_id).sort()).toEqual(
        doc.questions.map(({ external_id }) => `${LOAD_PREFIX}${external_id}`).sort()
      );

      for (const question of doc.questions) {
        const row = questionRows.find(({ external_id }) => external_id === `${LOAD_PREFIX}${question.external_id}`);
        expect(row, question.external_id).toBeDefined();
        expect(row?.type).toBe(question.type);
        expect(row?.category_id, question.external_id).toBe(
          categoryIdByExternalId.get(`${LOAD_PREFIX}${question.category}`)
        );
        if (question.choices !== undefined) expect(row?.choices, question.external_id).toEqual(question.choices);
        expectStatedColumns(row!, question, electionIds, constituencyIds);
      }
    },
    TIMEOUT_MS
  );
});

/** `draft`, `custom_data` and the two scope columns of a stored row, against the item that wrote it. */
function expectStatedColumns(
  row: ScopedRow,
  item: {
    external_id: string;
    draft?: boolean;
    custom_data?: unknown;
    elections?: Array<string>;
    constituencies?: Array<string>;
  },
  electionIds: Map<string, string>,
  constituencyIds: Map<string, string>
): void {
  const label = item.external_id;
  expect(row.draft, `${label} draft`).toBe(item.draft ?? false);
  if (item.custom_data !== undefined) expect(row.custom_data, `${label} custom_data`).toEqual(item.custom_data);
  expect(row.election_ids, `${label} election_ids`).toEqual(
    item.elections === undefined ? null : item.elections.map((ref) => electionIds.get(ref))
  );
  expect(row.constituency_ids, `${label} constituency_ids`).toEqual(
    item.constituencies === undefined ? null : item.constituencies.map((ref) => constituencyIds.get(ref))
  );
}

async function idsByExternalId(
  client: SupabaseClient,
  table: 'elections' | 'constituencies',
  prefix: string
): Promise<Map<string, string>> {
  const { data, error } = await client
    .from(table)
    .select('id, external_id')
    .eq('project_id', TEST_PROJECT_ID)
    .like('external_id', `${prefix}%`);
  if (error) throw new Error(`reading ${table}: ${error.message}`);
  return new Map((data ?? []).map((row: { id: string; external_id: string }) => [row.external_id, row.id]));
}
