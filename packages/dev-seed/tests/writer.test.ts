/**
 * Writer unit tests — (env-enforcement + mocked-client call shape).
 *
 * Covers:
 *   - the constructor throws when `SUPABASE_URL` is missing.
 *   - the constructor throws when `SUPABASE_SECRET_KEY` is missing, also when only the retired `SUPABASE_SERVICE_ROLE_KEY` is set. Error messages are descriptive (mention the env var AND point at `supabase start` / `yarn workspace @openvaa/supabase supabase status -o env` remediation).
 *   - `write()` calls `bulkImport` → `importAnswers` → `linkQuestionScopes`
 *     in that order (single-transaction atomicity + post-pass enrichment).
 *   - routing: `accounts`, `projects`, `feedback`, `app_settings` are STRIPPED from the `bulk_import` payload. Each is routed elsewhere or skipped.
 *   - `app_settings` routes through `updateAppSettings` (the `merge_jsonb_column` RPC), NOT `bulk_import` (which fails on the `UNIQUE(project_id)` constraint pre-inserted by seed.sql).
 *   - Feedback-skip logger warning: when `feedback` rows are supplied, the writer emits a descriptive warning via the injected logger and does NOT call any write method for feedback.
 *
 * Pattern: `vi.mock` hoists above imports — the mocked `SupabaseAdminClient` replaces the real one for every test in this file. The mock factory keeps a list of constructed instances so each test can inspect the one it owns.
 * `vi.clearAllMocks()` in `beforeEach` resets spy state between tests.
 *
 * contract: pure I/O. No real Supabase contact; no `createClient`, no `.rpc()`.
 */

import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
// Imported AFTER vi.mock — Writer's `import { SupabaseAdminClient } from './supabaseAdminClient'` now resolves to the mocked module.
import { Writer } from '../src/writer';

/** A portrait object name in the application's upload convention: a random v4-shaped UUID plus `.jpg` (162.1 D-15). */
const UUID_JPG = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.jpg$/;

/** The portrait pool the writer reads, and the file names it takes from it. */
const PORTRAITS_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'assets', 'portraits');
const PORTRAIT_FILE = /^portrait-\d{2}\.jpg$/;

/** The bytes of the portrait at `index` of the writer's sorted pool. */
function portraitBytes(index: number): Buffer {
  const files = readdirSync(PORTRAITS_DIR)
    .filter((f) => PORTRAIT_FILE.test(f))
    .sort();
  return readFileSync(join(PORTRAITS_DIR, files[index]));
}

/** The `candidates` rows a write sends for the given selected candidates: the writer recognises a candidate by its `external_id`. */
function candidateRows(candidates: Array<{ external_id: string }>): Array<Record<string, unknown>> {
  return candidates.map(({ external_id }) => ({ external_id, project_id: 'p' }));
}

// vi.mock is HOISTED — runs before the Writer import below so Writer resolves `./supabaseAdminClient` to the mocked module. The factory returns a fresh module shape on every import, but instance tracking via `__getLastInstance` lets tests inspect the specific mocked admin client the Writer constructed.
// Default portrait-method mocks applied to every instance.
// Tests can reassign these on the last instance (via getMockedAdminClient) to customize per-test behavior (e.g., returning candidates or throwing).
vi.mock('../src/supabaseAdminClient', async (importOriginal) => {
  // The real key reader, so the constructor's missing-key cases exercise the message Writer surfaces.
  const { supabaseSecretKey } = await importOriginal<{ supabaseSecretKey: () => string }>();
  // `any` reason: this array holds the ad-hoc object literals the factory below returns, which are structurally unrelated to SupabaseAdminClient — typing it as that class would be a false claim, and the alternative (naming the literal's shape) duplicates the factory. Nothing reads these elements as a typed value; `__getLastInstance` re-types at its own boundary, where the reason is stated.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const instances: Array<any> = [];
  return {
    TEST_PROJECT_ID: '00000000-0000-0000-0000-000000000001',
    supabaseSecretKey,
    // A `function` implementation, not an arrow: Writer calls this with `new`, and an arrow function cannot be constructed.
    SupabaseAdminClient: vi.fn().mockImplementation(function () {
      const callOrder: Array<string> = [];
      const instance = {
        bulkImport: vi.fn().mockImplementation(async (data: Record<string, unknown>) => {
          callOrder.push('bulkImport');
          return data;
        }),
        importAnswers: vi.fn().mockImplementation(async () => {
          callOrder.push('importAnswers');
        }),
        linkQuestionScopes: vi.fn().mockImplementation(async () => {
          callOrder.push('linkQuestionScopes');
        }),
        updateAppSettings: vi.fn().mockImplementation(async () => {
          callOrder.push('updateAppSettings');
        }),
        // Portrait methods — default to "no candidates" so the other cases in this file do not exercise the upload branch.
        selectCandidatesForPortraitUpload: vi.fn().mockImplementation(async () => {
          callOrder.push('selectCandidatesForPortraitUpload');
          return [];
        }),
        uploadPortrait: vi.fn().mockImplementation(async () => {
          callOrder.push('uploadPortrait');
          return 'mock-path';
        }),
        updateCandidateImage: vi.fn().mockImplementation(async () => {
          callOrder.push('updateCandidateImage');
        }),
        setProjectOpenForVoters: vi.fn().mockImplementation(async () => {
          callOrder.push('setProjectOpenForVoters');
        }),
        callOrder
      };
      instances.push(instance);
      return instance;
    }),
    __getLastInstance: () => instances[instances.length - 1],
    __resetInstances: () => {
      instances.length = 0;
    }
  };
});

/**
 * Typed accessor for the mock module's instance-tracking helpers. The cast isolates the only `any`-ish surface in this file (mock internals).
 */
async function getMockedAdminClient(): Promise<{
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  bulkImport: any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  importAnswers: any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  linkQuestionScopes: any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  updateAppSettings: any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  selectCandidatesForPortraitUpload: any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  uploadPortrait: any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  updateCandidateImage: any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  setProjectOpenForVoters: any;
  callOrder: Array<string>;
}> {
  const mod = await import('../src/supabaseAdminClient');
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return (mod as unknown as { __getLastInstance: () => any }).__getLastInstance();
}

/** The retired name of the secret key's variable, which the writer must not read. */
const RETIRED_KEY_VARIABLE = 'SUPABASE_SERVICE_ROLE_KEY';

describe('Writer', () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    delete process.env.SUPABASE_URL;
    delete process.env.SUPABASE_SECRET_KEY;
    delete process.env[RETIRED_KEY_VARIABLE];
    vi.clearAllMocks();
  });

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  // -------------------------------------------------------------------------
  // + env enforcement at construction
  // -------------------------------------------------------------------------

  it('throws at construction when SUPABASE_URL is missing (NF-02)', () => {
    process.env.SUPABASE_SECRET_KEY = 'test-key';
    expect(() => new Writer()).toThrow(/SUPABASE_URL/);
  });

  it('throws at construction when SUPABASE_SECRET_KEY is missing (NF-02)', () => {
    process.env.SUPABASE_URL = 'http://localhost:54321';
    expect(() => new Writer()).toThrow(/SUPABASE_SECRET_KEY/);
  });

  it('does not read the retired SUPABASE_SERVICE_ROLE_KEY: set alone, the constructor still throws', () => {
    process.env.SUPABASE_URL = 'http://localhost:54321';
    process.env[RETIRED_KEY_VARIABLE] = 'test-key';
    expect(() => new Writer()).toThrow(/SUPABASE_SECRET_KEY is required but not set/);
  });

  it('error message for missing SUPABASE_URL points at `supabase start` remediation (NF-02)', () => {
    process.env.SUPABASE_SECRET_KEY = 'test-key';
    try {
      new Writer();
      throw new Error('Writer constructor should have thrown');
    } catch (e) {
      const msg = (e as Error).message;
      expect(msg).toContain('SUPABASE_URL');
      expect(msg).toContain('supabase start');
    }
  });

  it('error message for missing SUPABASE_SECRET_KEY names the variable it replaces and points at `yarn workspace @openvaa/supabase supabase status -o env` (NF-02)', () => {
    process.env.SUPABASE_URL = 'http://localhost:54321';
    try {
      new Writer();
      throw new Error('Writer constructor should have thrown');
    } catch (e) {
      const msg = (e as Error).message;
      expect(msg).toContain('SUPABASE_SECRET_KEY');
      expect(msg).toContain('replaces SUPABASE_SERVICE_ROLE_KEY');
      expect(msg).toContain('`yarn workspace @openvaa/supabase supabase status -o env`');
      expect(msg).toMatch(/\bSECRET_KEY line\b/);
    }
  });

  // -------------------------------------------------------------------------
  // Call shape with env present
  // -------------------------------------------------------------------------

  describe('with env present', () => {
    beforeEach(() => {
      process.env.SUPABASE_URL = 'http://localhost:54321';
      process.env.SUPABASE_SECRET_KEY = 'test-secret-key';
    });

    it('calls bulkImport → importAnswers → linkQuestionScopes in order (NF-01)', async () => {
      const writer = new Writer();
      await writer.write({ elections: [{ external_id: 'seed_e1', project_id: 'p' }] });

      const instance = await getMockedAdminClient();
      expect(instance.callOrder.slice(0, 3)).toEqual(['bulkImport', 'importAnswers', 'linkQuestionScopes']);
    });

    // ---------------------------------------------------------------------
    // Pass 0 — the unknown-property guard
    // ---------------------------------------------------------------------

    describe('Pass 0 — assertKnownRowProps (TMPL-02)', () => {
      it('REJECTS a dataset carrying an unknown row property WITHOUT ever calling bulkImport', async () => {
        const writer = new Writer();
        const instance = await getMockedAdminClient();

        await expect(
          writer.write({ elections: [{ external_id: 'seed_e1', project_id: 'p', _constituencies: { id: [] } }] })
        ).rejects.toThrow(/assertKnownRowProps/);

        // The point of the case: Pass 0 fires BEFORE Pass 1, not alongside it.
        // A guard that ran after bulkImport would leave rows committed.
        expect(instance.bulkImport).not.toHaveBeenCalled();
        expect(instance.importAnswers).not.toHaveBeenCalled();
        expect(instance.linkQuestionScopes).not.toHaveBeenCalled();
      });

      it('names the key, the collection and the row external_id in the rejection', async () => {
        const writer = new Writer();
        await expect(
          writer.write({ elections: [{ external_id: 'seed_e1', project_id: 'p', _constituencies: { id: [] } }] })
        ).rejects.toThrow(/_constituencies[\s\S]*seed_e1[\s\S]*elections|_constituencies[\s\S]*elections/);
      });

      it('guards the PRE-DELETION data — app_settings is checked although bulkData no longer carries it', async () => {
        const writer = new Writer();
        const instance = await getMockedAdminClient();

        // `app_settings` is deleted from bulkData before Pass 1, so a guard reading bulkData would be blind to it — and every built-in template emits exactly one app_settings row.
        await expect(
          writer.write({
            elections: [{ external_id: 'seed_e1', project_id: 'p' }],
            app_settings: [{ settings: { matching: { minimumAnswers: 1 } }, bogusSetting: true }]
          })
        ).rejects.toThrow(/bogusSetting[\s\S]*app_settings|app_settings[\s\S]*bogusSetting/);

        expect(instance.bulkImport).not.toHaveBeenCalled();
        expect(instance.updateAppSettings).not.toHaveBeenCalled();
      });

      it('lets a CLEAN dataset through to bulkImport unchanged', async () => {
        const writer = new Writer();
        const instance = await getMockedAdminClient();

        await writer.write({
          elections: [{ external_id: 'seed_e1', project_id: 'p' }],
          app_settings: [{ settings: { matching: { minimumAnswers: 1 } } }],
          feedback: [{ rating: 5 }]
        });

        expect(instance.bulkImport).toHaveBeenCalledTimes(1);
        const bulkImportArg = instance.bulkImport.mock.calls[0][0] as Record<string, unknown>;
        expect(bulkImportArg).toHaveProperty('elections');
      });
    });

    it('strips accounts from bulk_import payload (pass-through)', async () => {
      const writer = new Writer();
      await writer.write({
        accounts: [{ id: 'x' }],
        elections: [{ external_id: 'seed_e1', project_id: 'p' }]
      });

      const instance = await getMockedAdminClient();
      const bulkImportArg = instance.bulkImport.mock.calls[0][0] as Record<string, unknown>;
      expect(bulkImportArg).not.toHaveProperty('accounts');
    });

    it('strips projects from bulk_import payload (pass-through)', async () => {
      const writer = new Writer();
      await writer.write({
        projects: [{ id: 'y' }],
        elections: [{ external_id: 'seed_e1', project_id: 'p' }]
      });

      const instance = await getMockedAdminClient();
      const bulkImportArg = instance.bulkImport.mock.calls[0][0] as Record<string, unknown>;
      expect(bulkImportArg).not.toHaveProperty('projects');
    });

    it('strips feedback from bulk_import payload (direct-upsert-or-skip)', async () => {
      const writer = new Writer();
      await writer.write({
        feedback: [{ rating: 5 }],
        elections: [{ external_id: 'seed_e1', project_id: 'p' }]
      });

      const instance = await getMockedAdminClient();
      const bulkImportArg = instance.bulkImport.mock.calls[0][0] as Record<string, unknown>;
      expect(bulkImportArg).not.toHaveProperty('feedback');
    });

    it('routes app_settings through updateAppSettings, NOT bulk_import', async () => {
      const writer = new Writer();
      await writer.write({
        app_settings: [{ settings: { matching: { minimumAnswers: 2 } } }],
        elections: [{ external_id: 'seed_e1', project_id: 'p' }]
      });

      const instance = await getMockedAdminClient();

      // app_settings stripped from bulk payload.
      const bulkImportArg = instance.bulkImport.mock.calls[0][0] as Record<string, unknown>;
      expect(bulkImportArg).not.toHaveProperty('app_settings');

      // updateAppSettings called with the settings blob.
      expect(instance.updateAppSettings).toHaveBeenCalledWith({ matching: { minimumAnswers: 2 } });
    });

    it('passes the 10 bulk-import tables through to bulkImport untouched', async () => {
      const writer = new Writer();
      await writer.write({
        elections: [{ external_id: 'seed_e1', project_id: 'p' }],
        constituency_groups: [{ external_id: 'seed_cg1', project_id: 'p' }],
        constituencies: [{ external_id: 'seed_c1', project_id: 'p' }],
        organizations: [{ external_id: 'seed_o1', project_id: 'p' }],
        alliances: [{ external_id: 'seed_a1', project_id: 'p' }],
        factions: [{ external_id: 'seed_f1', project_id: 'p' }],
        question_categories: [{ external_id: 'seed_qc1', project_id: 'p' }],
        questions: [{ external_id: 'seed_q1', project_id: 'p' }],
        candidates: [{ external_id: 'seed_cand1', project_id: 'p' }],
        nominations: [{ external_id: 'seed_nom1', project_id: 'p' }]
      });

      const instance = await getMockedAdminClient();
      const bulkImportArg = instance.bulkImport.mock.calls[0][0] as Record<string, unknown>;

      // All 10 bulk-import tables preserved in the payload.
      [
        'elections',
        'constituency_groups',
        'constituencies',
        'organizations',
        'alliances',
        'factions',
        'question_categories',
        'questions',
        'candidates',
        'nominations'
      ].forEach((table) => expect(bulkImportArg).toHaveProperty(table));
    });

    it('emits feedback writes skipped logger warning when feedback rows supplied', async () => {
      const logger = vi.fn();
      const writer = new Writer({ logger });
      await writer.write({ feedback: [{ rating: 5, description: 'test' }] });
      expect(logger).toHaveBeenCalledWith(expect.stringContaining('feedback writes skipped'));
    });

    it('does NOT emit a feedback warning when no feedback rows supplied', async () => {
      const logger = vi.fn();
      const writer = new Writer({ logger });
      await writer.write({ elections: [{ external_id: 'seed_e1', project_id: 'p' }] });
      const feedbackCalls = logger.mock.calls.filter((call) => String(call[0]).includes('feedback'));
      expect(feedbackCalls).toHaveLength(0);
    });

    // ---------------------------------------------------------------------
    // uploadPortraits pass
    // ---------------------------------------------------------------------

    describe('uploadPortraits pass (GEN-09)', () => {
      it('invokes selectCandidatesForPortraitUpload AFTER linkQuestionScopes and BEFORE updateAppSettings (sequence order)', async () => {
        const writer = new Writer();
        // With default mock (returns [] candidates), uploadPortrait is never called but selectCandidatesForPortraitUpload still runs — that's the assertion point.
        await writer.write({
          elections: [{ external_id: 'seed_e1', project_id: 'p' }],
          app_settings: [{ settings: { matching: { minimumAnswers: 1 } } }]
        });

        const instance = await getMockedAdminClient();
        const order = instance.callOrder;
        const idxLink = order.indexOf('linkQuestionScopes');
        const idxSelect = order.indexOf('selectCandidatesForPortraitUpload');
        const idxAppSettings = order.indexOf('updateAppSettings');

        expect(idxLink).toBeGreaterThanOrEqual(0);
        expect(idxSelect).toBeGreaterThan(idxLink);
        expect(idxAppSettings).toBeGreaterThan(idxSelect);
      });

      it('passes the externalIdPrefix argument through to selectCandidatesForPortraitUpload (default "seed_")', async () => {
        const writer = new Writer();
        await writer.write({ elections: [{ external_id: 'seed_e1', project_id: 'p' }] });

        const instance = await getMockedAdminClient();
        expect(instance.selectCandidatesForPortraitUpload).toHaveBeenCalledWith('seed_');
      });

      it('passes a custom externalIdPrefix when provided (CLI hook)', async () => {
        const writer = new Writer();
        await writer.write({ elections: [{ external_id: 'foo_e1', project_id: 'p' }] }, 'foo_');

        const instance = await getMockedAdminClient();
        expect(instance.selectCandidatesForPortraitUpload).toHaveBeenCalledWith('foo_');
      });

      it('uploads one portrait per candidate with deterministic cycling (portraits[i % N]) and calls updateCandidateImage for each', async () => {
        const candidates = [
          { id: 'uuid-1', external_id: 'seed_cand_0000', first_name: 'Alice', last_name: 'Smith' },
          { id: 'uuid-2', external_id: 'seed_cand_0001', first_name: 'Bob', last_name: 'Jones' },
          { id: 'uuid-3', external_id: 'seed_cand_0002', first_name: 'Carol', last_name: 'Kim' }
        ];

        const writer = new Writer();
        // Override the default mock on the newly-constructed instance.
        const instance = await getMockedAdminClient();
        instance.selectCandidatesForPortraitUpload.mockResolvedValueOnce(candidates);
        instance.uploadPortrait.mockImplementation(
          async (id: string, _ext: string, filename: string) => `test-project/candidates/${id}/${filename}`
        );

        await writer.write({
          candidates: candidateRows(candidates),
          elections: [{ external_id: 'seed_e1', project_id: 'p' }]
        });

        expect(instance.uploadPortrait).toHaveBeenCalledTimes(3);
        expect(instance.updateCandidateImage).toHaveBeenCalledTimes(3);

        // Cycling determinism: candidate i receives portrait-(i+1).jpg (sorted order).
        const uploadCalls = instance.uploadPortrait.mock.calls;
        expect(uploadCalls[0][0]).toBe('uuid-1');
        expect(uploadCalls[1][0]).toBe('uuid-2');
        expect(uploadCalls[2][0]).toBe('uuid-3');
        // Every upload is named `<random uuid>.jpg`, the convention the application's own uploads use (162.1 D-15): the storage cleanup whitelist accepts only UUID object names, and a fixed name would be guessable.
        const filename = uploadCalls[0][2];
        expect(filename).toMatch(UUID_JPG);

        // updateCandidateImage gets { path, alt } where alt = "First Last".
        const updateCalls = instance.updateCandidateImage.mock.calls;
        expect(updateCalls[0][2].alt).toBe('Alice Smith');
        expect(updateCalls[1][2].alt).toBe('Bob Jones');
        expect(updateCalls[2][2].alt).toBe('Carol Kim');
        // path returned by uploadPortrait flows into updateCandidateImage.
        expect(updateCalls[0][2].path).toBe(`test-project/candidates/uuid-1/${filename}`);
      });

      it('gives every candidate its own random UUID filename (162.1 D-15)', async () => {
        const candidates = [
          { id: 'uuid-1', external_id: 'seed_cand_0000', first_name: 'Alice', last_name: 'Smith' },
          { id: 'uuid-2', external_id: 'seed_cand_0001', first_name: 'Bob', last_name: 'Jones' }
        ];

        const writer = new Writer();
        const instance = await getMockedAdminClient();
        instance.selectCandidatesForPortraitUpload.mockResolvedValueOnce(candidates);
        instance.uploadPortrait.mockImplementation(
          async (id: string, _ext: string, filename: string) => `test-project/candidates/${id}/${filename}`
        );

        await writer.write({
          candidates: candidateRows(candidates),
          elections: [{ external_id: 'seed_e1', project_id: 'p' }]
        });

        const filenames = instance.uploadPortrait.mock.calls.map((call: Array<unknown>) => call[2]);
        expect(filenames).toHaveLength(2);
        for (const filename of filenames) expect(filename).toMatch(UUID_JPG);
        expect(filenames[0]).not.toBe(filenames[1]);
      });

      it('builds alt text as "first_name last_name" trimmed, falling back to external_id when names are empty (WCAG 2.1 AA)', async () => {
        const candidates = [{ id: 'u1', external_id: 'seed_cand_edge', first_name: '', last_name: '' }];

        const writer = new Writer();
        const instance = await getMockedAdminClient();
        instance.selectCandidatesForPortraitUpload.mockResolvedValueOnce(candidates);
        instance.uploadPortrait.mockResolvedValueOnce('test-path');

        await writer.write({
          candidates: candidateRows(candidates),
          elections: [{ external_id: 'seed_e1', project_id: 'p' }]
        });

        const updateCalls = instance.updateCandidateImage.mock.calls;
        expect(updateCalls[0][2].alt).toBe('seed_cand_edge');
        // Never empty — the fallback ensures alt is always a non-empty string.
        expect(updateCalls[0][2].alt.length).toBeGreaterThan(0);
      });

      it('wraps candidate-name whitespace correctly (trims internal padding)', async () => {
        const candidates = [{ id: 'u1', external_id: 'seed_cand_A', first_name: '  Alice  ', last_name: '  Smith  ' }];

        const writer = new Writer();
        const instance = await getMockedAdminClient();
        instance.selectCandidatesForPortraitUpload.mockResolvedValueOnce(candidates);
        instance.uploadPortrait.mockResolvedValueOnce('p');

        await writer.write({
          candidates: candidateRows(candidates),
          elections: [{ external_id: 'seed_e1', project_id: 'p' }]
        });
        const updateCalls = instance.updateCandidateImage.mock.calls;
        // Trim collapses leading/trailing whitespace; internal single space preserved.
        expect(updateCalls[0][2].alt.trim()).toBe(updateCalls[0][2].alt);
      });

      it('skips the portrait pass silently when no generator-produced candidates exist (count=0 templates)', async () => {
        const writer = new Writer();
        const instance = await getMockedAdminClient();
        // Default mock returns [] already, but assert explicitly.
        instance.selectCandidatesForPortraitUpload.mockResolvedValueOnce([]);

        await writer.write({ elections: [{ external_id: 'seed_e1', project_id: 'p' }] });

        expect(instance.uploadPortrait).not.toHaveBeenCalled();
        expect(instance.updateCandidateImage).not.toHaveBeenCalled();
      });

      it('rethrows upload errors with candidate-scoped message and does NOT invoke updateAppSettings on the failing run', async () => {
        const candidates = [{ id: 'u1', external_id: 'seed_cand_0000', first_name: 'Alice', last_name: 'Smith' }];

        const writer = new Writer();
        const instance = await getMockedAdminClient();
        instance.selectCandidatesForPortraitUpload.mockResolvedValueOnce(candidates);
        instance.uploadPortrait.mockRejectedValueOnce(
          new Error('Portrait upload failed for seed_cand_0000: bucket not found')
        );

        await expect(
          writer.write({
            candidates: candidateRows(candidates),
            elections: [{ external_id: 'seed_e1', project_id: 'p' }],
            app_settings: [{ settings: { matching: { minimumAnswers: 1 } } }]
          })
        ).rejects.toThrow(/Portrait upload failed for seed_cand_0000/);

        // updateAppSettings must NOT be called because uploadPortraits threw.
        expect(instance.updateAppSettings).not.toHaveBeenCalled();
      });

      it('rethrows updateCandidateImage errors and does NOT invoke updateAppSettings', async () => {
        const candidates = [{ id: 'u1', external_id: 'seed_cand_0001', first_name: 'A', last_name: 'B' }];

        const writer = new Writer();
        const instance = await getMockedAdminClient();
        instance.selectCandidatesForPortraitUpload.mockResolvedValueOnce(candidates);
        instance.uploadPortrait.mockResolvedValueOnce('p');
        instance.updateCandidateImage.mockRejectedValueOnce(
          new Error('Image column update failed for seed_cand_0001: row not found')
        );

        await expect(
          writer.write({
            candidates: candidateRows(candidates),
            elections: [{ external_id: 'seed_e1', project_id: 'p' }],
            app_settings: [{ settings: { matching: { minimumAnswers: 1 } } }]
          })
        ).rejects.toThrow(/Image column update failed for seed_cand_0001/);

        expect(instance.updateAppSettings).not.toHaveBeenCalled();
      });

      it('returns { portraits: N } where N is the upload count', async () => {
        const candidates = [
          { id: 'u1', external_id: 'seed_cand_0', first_name: 'A', last_name: 'B' },
          { id: 'u2', external_id: 'seed_cand_1', first_name: 'C', last_name: 'D' }
        ];

        const writer = new Writer();
        const instance = await getMockedAdminClient();
        instance.selectCandidatesForPortraitUpload.mockResolvedValueOnce(candidates);
        instance.uploadPortrait.mockResolvedValue('test-path');

        const result = await writer.write({
          candidates: candidateRows(candidates),
          elections: [{ external_id: 'seed_e1', project_id: 'p' }]
        });

        expect(result).toEqual({ portraits: 2 });
      });

      it('returns { portraits: 0 } when no candidates exist', async () => {
        const writer = new Writer();
        // Default mock returns [].
        const result = await writer.write({ elections: [{ external_id: 'seed_e1', project_id: 'p' }] });
        expect(result).toEqual({ portraits: 0 });
      });

      describe('only the candidates this write wrote', () => {
        const written = [
          { id: 'uuid-a', external_id: 'test-a', first_name: 'Anna', last_name: 'A' },
          { id: 'uuid-b', external_id: 'test-b', first_name: 'Bert', last_name: 'B' }
        ];
        // A candidate another writer left in the project; its external_id sorts before the written ones.
        const foreign = { id: 'uuid-foreign', external_id: 'aaa-foreign', first_name: 'Fay', last_name: 'F' };

        for (const prefix of ['test-', '']) {
          it(`gives a foreign candidate no portrait and keeps the written candidates' indexes (prefix ${JSON.stringify(prefix)})`, async () => {
            const writer = new Writer();
            const instance = await getMockedAdminClient();
            instance.selectCandidatesForPortraitUpload.mockResolvedValueOnce([foreign, ...written]);
            instance.uploadPortrait.mockResolvedValue('test-path');

            const result = await writer.write({ candidates: candidateRows(written) }, prefix);

            expect(result).toEqual({ portraits: 2 });
            const uploadCalls = instance.uploadPortrait.mock.calls;
            expect(uploadCalls.map((call: Array<unknown>) => call[1])).toEqual(['test-a', 'test-b']);
            expect(uploadCalls[0][3]).toEqual(portraitBytes(0));
            expect(uploadCalls[1][3]).toEqual(portraitBytes(1));
            const updatedIds = instance.updateCandidateImage.mock.calls.map((call: Array<unknown>) => call[0]);
            expect(updatedIds).toEqual(['uuid-a', 'uuid-b']);
          });
        }

        it('uploads nothing when the write wrote no candidates, whatever the selection returns', async () => {
          const writer = new Writer();
          const instance = await getMockedAdminClient();
          instance.selectCandidatesForPortraitUpload.mockResolvedValueOnce([foreign, ...written]);
          instance.uploadPortrait.mockResolvedValue('test-path');

          const result = await writer.write({ elections: [{ external_id: 'test-e1', project_id: 'p' }] }, 'test-');

          expect(result).toEqual({ portraits: 0 });
          expect(instance.uploadPortrait).not.toHaveBeenCalled();
          expect(instance.updateCandidateImage).not.toHaveBeenCalled();
        });
      });

      it('uploads nothing when the template turns portraits off', async () => {
        const candidates = [
          { id: 'u1', external_id: 'seed_cand_0', first_name: 'A', last_name: 'B' },
          { id: 'u2', external_id: 'seed_cand_1', first_name: 'C', last_name: 'D' }
        ];
        const writer = new Writer();
        const instance = await getMockedAdminClient();
        instance.selectCandidatesForPortraitUpload.mockResolvedValueOnce(candidates);
        instance.uploadPortrait.mockResolvedValue('test-path');

        const result = await writer.write(
          { candidates: candidateRows(candidates), elections: [{ external_id: 'seed_e1', project_id: 'p' }] },
          'seed_',
          { portraits: false }
        );

        expect(result).toEqual({ portraits: 0 });
        expect(instance.selectCandidatesForPortraitUpload).not.toHaveBeenCalled();
        expect(instance.uploadPortrait).not.toHaveBeenCalled();
        expect(instance.updateCandidateImage).not.toHaveBeenCalled();
      });
    });

    describe('project openness pass (162.1 D-21)', () => {
      it('closes the project as the very last write when the template declares openForVoters: false', async () => {
        const writer = new Writer();
        await writer.write(
          {
            elections: [{ external_id: 'seed_e1', project_id: 'p' }],
            app_settings: [{ settings: { matching: { minimumAnswers: 1 } } }],
            feedback: [{ rating: 5 }]
          },
          'seed_',
          { openForVoters: false }
        );

        const instance = await getMockedAdminClient();
        expect(instance.setProjectOpenForVoters).toHaveBeenCalledTimes(1);
        expect(instance.setProjectOpenForVoters).toHaveBeenCalledWith(false);
        expect(instance.callOrder[instance.callOrder.length - 1]).toBe('setProjectOpenForVoters');
      });

      it('opens the project when the template declares openForVoters: true', async () => {
        const writer = new Writer();
        await writer.write({ elections: [{ external_id: 'seed_e1', project_id: 'p' }] }, 'seed_', {
          openForVoters: true
        });

        const instance = await getMockedAdminClient();
        expect(instance.setProjectOpenForVoters).toHaveBeenCalledTimes(1);
        expect(instance.setProjectOpenForVoters).toHaveBeenCalledWith(true);
      });

      it('issues no projects write at all when the caller passes no openForVoters', async () => {
        const writer = new Writer();
        await writer.write({ elections: [{ external_id: 'seed_e1', project_id: 'p' }] });
        await writer.write({ elections: [{ external_id: 'seed_e1', project_id: 'p' }] }, 'seed_', {});

        const instance = await getMockedAdminClient();
        expect(instance.setProjectOpenForVoters).not.toHaveBeenCalled();
        expect(instance.callOrder).not.toContain('setProjectOpenForVoters');
      });

      it('propagates a failing openness write instead of swallowing it', async () => {
        const writer = new Writer();
        const instance = await getMockedAdminClient();
        instance.setProjectOpenForVoters.mockRejectedValueOnce(
          new Error('setProjectOpenForVoters: failed to set open_for_voters=false on p: boom')
        );

        await expect(
          writer.write({ elections: [{ external_id: 'seed_e1', project_id: 'p' }] }, 'seed_', { openForVoters: false })
        ).rejects.toThrow(/^setProjectOpenForVoters/);
      });
    });
  });
});
