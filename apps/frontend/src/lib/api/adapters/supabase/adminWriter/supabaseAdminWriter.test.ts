import {
  ADMIN_QUESTION_CATEGORY_COLUMNS,
  ADMIN_QUESTION_CATEGORY_INTERCHANGE_COLUMNS,
  ADMIN_QUESTION_COLUMNS,
  ADMIN_QUESTION_EDITOR_COLUMNS,
  ADMIN_QUESTION_INTERCHANGE_COLUMNS,
  configureLogger,
  GRANT_PERMISSIONS
} from '@openvaa/app-shared';
import { Constants } from '@openvaa/supabase-types';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CATEGORY_EXTERNAL_ID_PATTERN, QUESTION_EXTERNAL_ID_PATTERN } from '#lib/admin/questions/externalId.ts';
import { TEST_PROJECT_ID } from '#lib/testing/testProject.ts';
import { QUESTION_FIELD_KEYS, SupabaseAdminWriter } from './supabaseAdminWriter';
import type {
  AdminQuestionCategoryRow,
  AdminQuestionEditorRow,
  AdminQuestionFields,
  AdminQuestionRow,
  GrantPermission,
  LogRecord,
  NominationAction,
  StoredCustomization
} from '@openvaa/app-shared';
import type { Database } from '@openvaa/supabase-types';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { TemporarySetQuestionData } from '#lib/api/base/dataWriter.type.ts';
import type { SupabaseAdapterConfig } from '../supabaseAdapter.type';

// Mock the public environment record before any imports that depend on it
vi.mock('#lib/utils/publicEnv.ts', () => ({
  env: {
    PUBLIC_SUPABASE_URL: 'http://localhost:54321',
    PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'test-publishable-key'
  }
}));

/** The project the adapter under test is configured for, and therefore the one its insert must carry. It is the same value the `#lib/utils/publicEnv.ts` mock above supplies; it is repeated rather than read from it because `vi.mock` is hoisted above every declaration. */
const PROJECT_ID = '00000000-0000-0000-0000-000000000001';

/**
 * Creates a mock Supabase client with chainable PostgREST query patterns and Edge Function invocation support.
 */
function createMockSupabaseClient() {
  const mockResponses: Record<string, { data: unknown; error: unknown }> = {};
  // Responses a paged read (`.range(…)`) settles with, one per call and in order, before it falls back to the table's response.
  const pages: Record<string, Array<{ data: unknown; error: unknown }>> = {};
  // Responses an insert settles with, one per call and in order, before it falls back to the table's `_insert` response.
  const inserts: Record<string, Array<{ data: unknown; error: unknown }>> = {};

  /**
   * The builder an `insert` or `update` answers: chainable filters and a returning `select`, settling with the next response queued in `queue`, else with the one configured under `key`, whether it is awaited directly or through a terminal method.
   * @param key - The `_mockResponses` key, `<table>_insert` or `<table>_update`.
   * @param queue - The responses to settle with first, one per write and in order, read when the write settles.
   * @returns The write builder.
   */
  function createWriteChain(key: string, queue?: () => Array<{ data: unknown; error: unknown }> | undefined) {
    function settle() {
      return Promise.resolve(queue?.()?.shift() ?? mockResponses[key] ?? { data: null, error: null });
    }
    const writeChain = {
      eq: vi.fn().mockReturnThis(),
      select: vi.fn().mockReturnThis(),
      single: vi.fn().mockImplementation(settle),
      then: (resolve: (value: unknown) => unknown, reject?: (reason: unknown) => unknown) =>
        settle().then(resolve, reject)
    };
    return writeChain;
  }

  function createChain(table: string) {
    const insertChain = createWriteChain(`${table}_insert`, () => inserts[table]);
    const updateChain = createWriteChain(`${table}_update`);
    const chain = {
      insertChain,
      updateChain,
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      is: vi.fn().mockReturnThis(),
      single: vi.fn().mockImplementation(() => Promise.resolve(mockResponses[table] ?? { data: null, error: null })),
      maybeSingle: vi
        .fn()
        .mockImplementation(() => Promise.resolve(mockResponses[table] ?? { data: null, error: null })),
      insert: vi.fn().mockImplementation(() => insertChain),
      // An update with a configured `_update` response answers its own chain; any other stays on this one and settles with the table's response.
      update: vi.fn().mockImplementation(function (this: unknown) {
        return `${table}_update` in mockResponses ? updateChain : this;
      }),
      delete: vi.fn().mockReturnThis(),
      range: vi
        .fn()
        .mockImplementation(() =>
          Promise.resolve(pages[table]?.shift() ?? mockResponses[table] ?? { data: [], error: null })
        ),
      in: vi.fn().mockReturnThis(),
      not: vi.fn().mockReturnThis(),
      order: vi.fn().mockReturnThis(),
      limit: vi.fn().mockReturnThis(),
      gt: vi.fn().mockReturnThis(),
      // A read awaited without a terminal method settles with the table's configured response.
      then: (resolve: (value: unknown) => unknown, reject?: (reason: unknown) => unknown) =>
        Promise.resolve(mockResponses[table] ?? { data: null, error: null }).then(resolve, reject)
    };
    return chain;
  }

  // Every chain handed out is retained so a test can assert what was called ON it. The writer reaches its table through the adapter's `scopedFrom` facade, which supplies the project column on a builder the test never holds otherwise, so without this the inserted project id is unobservable.
  const chains: Array<{ table: string; chain: ReturnType<typeof createChain> }> = [];

  const bucket = {
    upload: vi.fn().mockResolvedValue({ data: {}, error: null }),
    remove: vi.fn().mockResolvedValue({ data: [], error: null })
  };

  return {
    rpc: vi.fn(),
    from: vi.fn((table: string) => {
      const chain = createChain(table);
      chains.push({ table, chain });
      return chain;
    }),
    functions: { invoke: vi.fn() },
    storage: { from: vi.fn(() => bucket) },
    _bucket: bucket,
    _mockResponses: mockResponses,
    _pages: pages,
    _inserts: inserts,
    _chains: chains
  };
}

/**
 * Every table name `from` was called with, in call order.
 *
 * Counted rather than checked for membership, so an extra table access fails the assertion.
 * @param client - The mock client under test.
 * @returns The table names.
 */
function tablesReached(client: MockClient): Array<string> {
  return client.from.mock.calls.map((call) => call[0] as string);
}

/**
 * Every payload passed to `.insert()` on the chains created for `table`.
 * @param client - The mock client under test.
 * @param table - The table whose chains to read.
 * @returns One entry per `.insert()` call.
 */
function insertPayloadsFor(client: MockClient, table: string): Array<Record<string, unknown>> {
  return client._chains
    .filter((entry) => entry.table === table)
    .flatMap((entry) => entry.chain.insert.mock.calls.map((call) => call[0] as Record<string, unknown>));
}

type MockClient = ReturnType<typeof createMockSupabaseClient>;
// reason: createMockSupabaseClient is structural-only; SupabaseClient<Database> has 50+ methods we don't mock
function asSupabaseMock(m: MockClient): SupabaseClient<Database> {
  return m as unknown as SupabaseClient<Database>;
}

/**
 * Run `call` with the structured logger capturing into an array, then restore the silent default.
 * The logger's configuration is module-scoped and starts at `'silent'`, so a parse-failure record is invisible until the level is raised. The restore runs in a `finally` so one failing expectation cannot leave the level raised for the rest of the file.
 * @param call - The writer call under test.
 * @returns The call's result and every record emitted while it ran.
 */
async function withCapturedLogs<TResult>(
  call: () => Promise<TResult>
): Promise<{ result: TResult; records: Array<LogRecord> }> {
  const records: Array<LogRecord> = [];
  configureLogger({ level: 'warn', sink: (record) => records.push(record) });
  try {
    const result = await call();
    return { result, records };
  } finally {
    configureLogger({ level: 'silent', sink: undefined });
  }
}

/**
 * Narrow a `sendEmail` result to its success arm, failing the test when it is not one.
 * `sendEmail` returns a discriminated union, and `expect(...).toBe('success')` does not narrow a type. This does, so the reads below stay direct property accesses rather than casts.
 * @param result - The value `sendEmail` resolved to.
 * @returns The same value, narrowed to the success arm.
 */
function asSuccess(
  result: Awaited<ReturnType<SupabaseAdminWriter['sendEmail']>>
): Extract<typeof result, { type: 'success' }> {
  if (result.type !== 'success') throw new Error(`Expected a success result but sendEmail returned: ${result.type}`);
  return result;
}

/** The error `functions.invoke` gives for an answer of `status` with `body`, keeping the response as its `context`. */
function httpError(status: number, body: unknown) {
  return {
    data: null,
    error: {
      name: 'FunctionsHttpError',
      message: 'Edge Function returned a non-2xx status code',
      context: new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
    }
  };
}

/** The edge runtime's answer for a request it could hand to no worker, as when the worker had retired. */
const RUNTIME_REFUSAL = httpError(500, {
  code: 'Internal Server Error',
  message: 'Request failed due to an internal server error'
});

describe('SupabaseAdminWriter', () => {
  let writer: SupabaseAdminWriter;
  let mockSupabase: MockClient;

  beforeEach(() => {
    mockSupabase = createMockSupabaseClient();
    const config: SupabaseAdapterConfig = {
      fetch: vi.fn(),
      client: asSupabaseMock(mockSupabase),
      projectId: TEST_PROJECT_ID
    };
    writer = new SupabaseAdminWriter(config);
  });

  describe('callerMayOnProject', () => {
    it("asks user_can about the adapter's own project and answers true only for a literal true", async () => {
      mockSupabase.rpc.mockResolvedValue({ data: true, error: null });
      await expect(writer.callerMayOnProject('project.edit_questions')).resolves.toBe(true);
      expect(mockSupabase.rpc).toHaveBeenCalledWith('user_can', {
        p_scope: 'project',
        p_target_id: PROJECT_ID,
        p_permission: 'project.edit_questions'
      });
    });

    it('fails closed on false, on a non-boolean and on an RPC error', async () => {
      mockSupabase.rpc.mockResolvedValueOnce({ data: false, error: null });
      await expect(writer.callerMayOnProject('project.edit_questions')).resolves.toBe(false);
      mockSupabase.rpc.mockResolvedValueOnce({ data: 'true', error: null });
      await expect(writer.callerMayOnProject('project.edit_questions')).resolves.toBe(false);
      mockSupabase.rpc.mockResolvedValueOnce({ data: true, error: { message: 'boom' } });
      await expect(writer.callerMayOnProject('project.edit_questions')).resolves.toBe(false);
    });

    it('logs an RPC error by the call and its code', async () => {
      mockSupabase.rpc.mockResolvedValue({ data: null, error: { code: '57014', message: 'timeout 2546a8' } });
      const { result, records } = await withCapturedLogs(() => writer.callerMayOnProject('project.edit_questions'));
      expect(result).toBe(false);
      expect(records.map(({ attributes }) => attributes)).toEqual([{ call: 'user_can', code: '57014' }]);
      expect(JSON.stringify(records)).not.toContain('2546a8');
    });
  });

  describe('getPrimaryHost', () => {
    it("asks about the adapter's own project and answers the host, or null for none", async () => {
      mockSupabase.rpc.mockResolvedValueOnce({ data: 't1.zone.example', error: null });
      await expect(writer.getPrimaryHost()).resolves.toEqual({ type: 'ok', host: 't1.zone.example' });
      expect(mockSupabase.rpc).toHaveBeenCalledWith('admin_project_host', { p_project_id: PROJECT_ID });
      mockSupabase.rpc.mockResolvedValueOnce({ data: null, error: null });
      await expect(writer.getPrimaryHost()).resolves.toEqual({ type: 'ok', host: null });
    });

    it('answers a failure for an RPC error', async () => {
      mockSupabase.rpc.mockResolvedValueOnce({ data: null, error: { code: 'XX000', message: 'boom' } });
      await expect(writer.getPrimaryHost()).resolves.toEqual({ type: 'failure' });
    });
  });

  describe('updateQuestion', () => {
    it('calls merge_question_custom_data RPC and returns success', async () => {
      mockSupabase.rpc.mockResolvedValue({ data: null, error: null });

      const result = await writer.updateQuestion({
        id: 'q1',
        data: { customData: { video: {} } }
      });

      expect(mockSupabase.rpc).toHaveBeenCalledWith('merge_question_custom_data', {
        p_question_id: 'q1',
        p_patch: { video: {} }
      });
      expect(result).toEqual({ type: 'success' });
    });

    it('throws on invalid customData', async () => {
      await expect(
        writer.updateQuestion({
          id: 'q1',
          // reason: deliberately pass null to exercise the runtime customData-shape guard
          data: { customData: null as unknown as TemporarySetQuestionData['customData'] }
        })
      ).rejects.toThrow('Expected a customData object');
    });

    it('throws on RPC error', async () => {
      mockSupabase.rpc.mockResolvedValue({ data: null, error: { message: 'RPC failed' } });

      await expect(
        writer.updateQuestion({
          id: 'q1',
          data: { customData: { video: {} } }
        })
      ).rejects.toThrow('updateQuestion: RPC failed');
    });
  });

  describe('updateQuestionLocale', () => {
    it("calls merge_question_custom_data_locale with the locale and that locale's lists", async () => {
      mockSupabase.rpc.mockResolvedValue({ data: null, error: null });
      const terms = [{ triggers: ['VAA'], content: 'Vaalikone' }];

      const result = await writer.updateQuestionLocale({ id: 'q1', locale: 'fi', data: { customData: { terms } } });

      expect(mockSupabase.rpc).toHaveBeenCalledWith('merge_question_custom_data_locale', {
        p_question_id: 'q1',
        p_locale: 'fi',
        p_patch: { terms }
      });
      expect(result).toEqual({ type: 'success' });
    });

    it('throws on RPC error', async () => {
      mockSupabase.rpc.mockResolvedValue({ data: null, error: { message: 'RPC failed' } });

      await expect(
        writer.updateQuestionLocale({ id: 'q1', locale: 'fi', data: { customData: { arguments: [] } } })
      ).rejects.toThrow('updateQuestionLocale: RPC failed');
    });
  });

  describe('the job store', () => {
    /** An `admin_jobs` row as the job-record reads select it. */
    const JOB_ROW = {
      job_id: 'j1',
      job_type: 'ArgumentCondensation',
      author: 'admin@test.com',
      end_status: 'running',
      progress: 0.25,
      start_time: '2026-01-01T00:00:00.000Z',
      end_time: null,
      heartbeat_at: '2026-01-01T00:00:05.000Z',
      messages: [
        { type: 'info', key: 'adminApp.jobs.log.loadingData', timestamp: '2026-01-01T00:00:01.000Z' },
        {
          type: 'warning',
          key: 'adminApp.jobs.log.noArguments',
          params: { name: 'Taxes', dropped: { nested: true } },
          timestamp: '2026-01-01T00:00:02.000Z'
        },
        { type: 'error', message: 'Failed once', timestamp: '2026-01-01T00:00:03.000Z' },
        { type: 'debug', key: 'adminApp.jobs.log.dataLoaded', timestamp: '2026-01-01T00:00:04.000Z' },
        { type: 'info', timestamp: '2026-01-01T00:00:05.000Z' },
        'not an object'
      ],
      created_at: '2026-01-01T00:00:00.000Z'
    };

    /** The chain the writer built for its one `admin_jobs` access. */
    function jobsChain(): ReturnType<MockClient['from']> {
      const entries = mockSupabase._chains.filter((entry) => entry.table === 'admin_jobs');
      expect(entries).toHaveLength(1);
      return entries[0].chain;
    }

    it('startJobRecord inserts a running row for the configured project, authored as given, and reads it back as a job', async () => {
      mockSupabase._mockResponses['admin_jobs_insert'] = { data: JOB_ROW, error: null };

      const job = await writer.startJobRecord({
        jobType: 'ArgumentCondensation',
        author: 'admin@test.com',
        electionId: 'e1'
      });

      const [payload] = insertPayloadsFor(mockSupabase, 'admin_jobs');
      expect(payload).toMatchObject({
        project_id: PROJECT_ID,
        job_type: 'ArgumentCondensation',
        author: 'admin@test.com',
        election_id: 'e1',
        end_status: 'running'
      });
      expect(typeof payload.job_id).toBe('string');
      expect(job).toEqual({
        id: 'j1',
        jobType: 'ArgumentCondensation',
        author: 'admin@test.com',
        status: 'running',
        progress: 0.25,
        startTime: '2026-01-01T00:00:00.000Z',
        lastActivityTime: '2026-01-01T00:00:05.000Z',
        infoMessages: [{ type: 'info', key: 'adminApp.jobs.log.loadingData', timestamp: '2026-01-01T00:00:01.000Z' }],
        warningMessages: [
          {
            type: 'warning',
            key: 'adminApp.jobs.log.noArguments',
            params: { name: 'Taxes' },
            timestamp: '2026-01-01T00:00:02.000Z'
          }
        ],
        // A stored text message is read as the detail of the generic key.
        errorMessages: [
          {
            type: 'error',
            key: 'adminApp.jobs.log.detail',
            params: { detail: 'Failed once' },
            timestamp: '2026-01-01T00:00:03.000Z'
          }
        ]
      });
    });

    it('startJobRecord answers undefined when the feature already has a live job', async () => {
      mockSupabase._mockResponses['admin_jobs_insert'] = {
        data: null,
        error: { code: '23505', message: 'duplicate key value violates unique constraint' }
      };

      await expect(writer.startJobRecord({ jobType: 'ArgumentCondensation', author: 'a' })).resolves.toBeUndefined();
    });

    it('startJobRecord throws on any other error', async () => {
      mockSupabase._mockResponses['admin_jobs_insert'] = {
        data: null,
        error: { code: '42501', message: 'RLS violation' }
      };

      await expect(writer.startJobRecord({ jobType: 'ArgumentCondensation', author: 'a' })).rejects.toThrow(
        'startJobRecord: RLS violation'
      );
    });

    it('updateJobRecord writes a live row of the project only, and answers the status it reads back', async () => {
      mockSupabase._mockResponses['admin_jobs'] = { data: { end_status: 'aborting' }, error: null };

      const status = await writer.updateJobRecord({ jobId: 'j1', data: { progress: 1.5, messages: [] } });

      expect(status).toBe('aborting');
      const chain = jobsChain();
      expect(chain.update).toHaveBeenCalledWith({ progress: 1, messages: [] });
      expect(chain.eq).toHaveBeenCalledWith('project_id', PROJECT_ID);
      expect(chain.eq).toHaveBeenCalledWith('job_id', 'j1');
      expect(chain.in).toHaveBeenCalledWith('end_status', ['running', 'aborting']);
    });

    it('updateJobRecord sets the end time with the end status, and answers undefined when the row is no longer live', async () => {
      mockSupabase._mockResponses['admin_jobs'] = { data: null, error: null };

      const status = await writer.updateJobRecord({
        jobId: 'j1',
        data: { endStatus: 'completed', metadata: { n: 1 } }
      });

      expect(status).toBeUndefined();
      const [values] = jobsChain().update.mock.calls[0] as [Record<string, unknown>];
      expect(values).toMatchObject({ end_status: 'completed', metadata: { n: 1 } });
      expect(typeof values.end_time).toBe('string');
    });

    it("listJobRecords fails the project's stale jobs first, then lists its live jobs", async () => {
      mockSupabase.rpc.mockResolvedValue({ data: 0, error: null });
      mockSupabase._mockResponses['admin_jobs'] = { data: [JOB_ROW], error: null };

      const jobs = await writer.listJobRecords({ live: true, jobType: 'ArgumentCondensation' });

      expect(mockSupabase.rpc).toHaveBeenCalledWith('fail_stale_admin_jobs', { p_project_id: PROJECT_ID });
      expect(mockSupabase.rpc.mock.invocationCallOrder[0]).toBeLessThan(mockSupabase.from.mock.invocationCallOrder[0]);
      const chain = jobsChain();
      expect(chain.eq).toHaveBeenCalledWith('project_id', PROJECT_ID);
      expect(chain.in).toHaveBeenCalledWith('end_status', ['running', 'aborting']);
      expect(chain.eq).toHaveBeenCalledWith('job_type', 'ArgumentCondensation');
      expect(jobs.map(({ id, status }) => ({ id, status }))).toEqual([{ id: 'j1', status: 'running' }]);
    });

    it('listJobRecords lists ended jobs written after a time', async () => {
      mockSupabase.rpc.mockResolvedValue({ data: 0, error: null });
      mockSupabase._mockResponses['admin_jobs'] = { data: [], error: null };

      await writer.listJobRecords({ live: false, updatedAfter: new Date('2026-01-01T00:00:00.000Z') });

      const chain = jobsChain();
      expect(chain.not).toHaveBeenCalledWith('end_status', 'in', '(running,aborting)');
      expect(chain.gt).toHaveBeenCalledWith('updated_at', '2026-01-01T00:00:00.000Z');
    });

    it('requestJobAbort sets a running job of the project aborting and counts the jobs it reached', async () => {
      mockSupabase._mockResponses['admin_jobs'] = { data: [{ job_id: 'j1' }], error: null };

      await expect(writer.requestJobAbort('j1')).resolves.toBe(1);

      const chain = jobsChain();
      expect(chain.update).toHaveBeenCalledWith({ end_status: 'aborting' });
      expect(chain.eq).toHaveBeenCalledWith('project_id', PROJECT_ID);
      expect(chain.eq).toHaveBeenCalledWith('end_status', 'running');
      expect(chain.eq).toHaveBeenCalledWith('job_id', 'j1');
    });
  });

  describe('sendEmail', () => {
    it('invokes send-email Edge Function and returns result', async () => {
      mockSupabase.functions.invoke.mockResolvedValue({
        data: { success: true, sent: 5, failed: 0, dry_run: false, results: [] },
        error: null
      });

      const result = await writer.sendEmail({
        templates: { default: { subject: 's', body: 'b' } },
        recipientUserIds: ['u1', 'u2']
      });

      expect(mockSupabase.functions.invoke).toHaveBeenCalledWith('send-email', {
        body: {
          templates: { default: { subject: 's', body: 'b' } },
          recipient_user_ids: ['u1', 'u2'],
          project_id: PROJECT_ID,
          from: undefined,
          dry_run: undefined
        }
      });
      expect(result).toEqual({ type: 'success', sent: 5, failed: 0, results: [] });
    });

    it('passes from and dryRun options', async () => {
      mockSupabase.functions.invoke.mockResolvedValue({
        data: { success: true, dry_run: true, results: [] },
        error: null
      });

      await writer.sendEmail({
        templates: {},
        recipientUserIds: [],
        from: 'noreply@test.com',
        dryRun: true
      });

      expect(mockSupabase.functions.invoke).toHaveBeenCalledWith('send-email', {
        body: {
          templates: {},
          recipient_user_ids: [],
          project_id: PROJECT_ID,
          from: 'noreply@test.com',
          dry_run: true
        }
      });
    });

    it('throws on Edge Function error', async () => {
      mockSupabase.functions.invoke.mockResolvedValue({
        data: null,
        error: { message: 'Function error' }
      });

      await expect(
        writer.sendEmail({
          templates: {},
          recipientUserIds: []
        })
      ).rejects.toThrow('send-email: Function error');
    });

    it('parses a well-formed payload and returns its per-recipient results', async () => {
      mockSupabase.functions.invoke.mockResolvedValue({
        data: {
          success: true,
          sent: 1,
          failed: 1,
          dry_run: false,
          results: [
            { user_id: 'u1', email: 'a@example.com', status: 'sent' },
            { user_id: 'u2', email: 'b@example.com', status: 'failed', error: 'bounced' }
          ]
        },
        error: null
      });

      const { result, records } = await withCapturedLogs(() =>
        writer.sendEmail({ templates: {}, recipientUserIds: ['u1', 'u2'] })
      );

      const success = asSuccess(result);
      expect(success.sent).toBe(1);
      expect(success.failed).toBe(1);
      expect(success.results).toHaveLength(2);
      expect(success.results[0].email).toBe('a@example.com');
      expect(success.results[1].status).toBe('failed');
      expect(records).toHaveLength(0);
    });

    it('parses the dry-run payload, which carries no counts at all', async () => {
      mockSupabase.functions.invoke.mockResolvedValue({
        data: {
          success: true,
          dry_run: true,
          results: [{ user_id: 'u1', email: 'a@example.com', subject: 'Subject', body: 'Body' }]
        },
        error: null
      });

      const { result, records } = await withCapturedLogs(() =>
        writer.sendEmail({ templates: {}, recipientUserIds: ['u1'], dryRun: true })
      );

      const success = asSuccess(result);
      expect(success.sent).toBe(0);
      expect(success.failed).toBe(0);
      expect(success.results[0].subject).toBe('Subject');
      expect(records).toHaveLength(0);
    });

    it('surfaces a malformed payload as a typed failure and reports it once, rather than claiming an unverified success', async () => {
      mockSupabase.functions.invoke.mockResolvedValue({
        data: { success: true, sent: 2, failed: 0, dry_run: false, results: [{ status: 'sent' }] },
        error: null
      });

      const { result, records } = await withCapturedLogs(() =>
        writer.sendEmail({ templates: {}, recipientUserIds: ['u1'] })
      );

      expect(result).toEqual({ type: 'failure' });
      expect(records).toHaveLength(1);
      expect(records[0].severityText).toBe('ERROR');
      expect(records[0].attributes?.issues).toEqual(['results.0.user_id', 'results.0.email']);
    });

    it('reports a payload with no `success` as a failure, even when its counts and results are well formed', async () => {
      mockSupabase.functions.invoke.mockResolvedValue({
        data: {
          sent: 1,
          failed: 0,
          dry_run: false,
          results: [{ user_id: 'u1', email: 'a@example.com', status: 'sent' }]
        },
        error: null
      });

      const { result, records } = await withCapturedLogs(() =>
        writer.sendEmail({ templates: {}, recipientUserIds: ['u1'] })
      );

      expect(result).toEqual({ type: 'failure' });
      expect(records).toHaveLength(1);
      expect(records[0].attributes?.issues).toEqual(['success']);
    });

    it('reports an invocation that answers with no body at all as a failure', async () => {
      // An absent READ column is not a failure — an operator simply stored nothing. An absent INVOCATION response is: the function was called, and it reported nothing about what it did.
      mockSupabase.functions.invoke.mockResolvedValue({ data: null, error: null });

      const { result, records } = await withCapturedLogs(() =>
        writer.sendEmail({ templates: {}, recipientUserIds: ['u1'] })
      );

      expect(result).toEqual({ type: 'failure' });
      expect(records).toHaveLength(1);
      expect(records[0].severityText).toBe('ERROR');
    });

    it('keeps every part of the payload out of the failure record', async () => {
      // The payload carries recipient addresses and rendered message bodies, so a sentinel is planted in each and the whole serialised record is asserted clean. The refused key names are disclosed by design and are not values.
      mockSupabase.functions.invoke.mockResolvedValue({
        data: {
          success: true,
          sent: 1,
          failed: 0,
          dry_run: false,
          results: [{ user_id: 'u1', email: 'sentinel-recipient@example.com', body: 'sentinel-message-body' }],
          sentinelTopLevelKey: 'sentinel-top-level-value'
        },
        error: null
      });

      const { result, records } = await withCapturedLogs(() =>
        writer.sendEmail({ templates: {}, recipientUserIds: ['u1'] })
      );

      expect(result).toEqual({ type: 'failure' });
      expect(records).toHaveLength(1);
      const serialised = JSON.stringify(records[0]);
      expect(serialised).not.toContain('sentinel-recipient@example.com');
      expect(serialised).not.toContain('sentinel-message-body');
      expect(serialised).not.toContain('sentinel-top-level-value');
      expect(records[0].attributes?.rejectedKeys).toContain('sentinelTopLevelKey');
    });
  });

  describe('send-email, when the edge runtime refused the request before the function ran', () => {
    const SENT = { data: { success: true, sent: 1, failed: 0, dry_run: false, results: [] }, error: null };
    const ARGS = { templates: { default: { subject: 's', body: 'b' } }, recipientUserIds: ['u1'] };

    it('sends the request again once, and resolves to the answer of the second', async () => {
      mockSupabase.functions.invoke.mockResolvedValueOnce(RUNTIME_REFUSAL).mockResolvedValueOnce(SENT);
      const result = await writer.sendEmail(ARGS);
      expect(result).toMatchObject({ type: 'success', sent: 1, failed: 0 });
      expect(mockSupabase.functions.invoke).toHaveBeenCalledTimes(2);
      const [first, second] = mockSupabase.functions.invoke.mock.calls;
      expect(second).toStrictEqual(first);
    });
  });

  describe('contestant-admin operations', () => {
    const ENTITY = '11111111-1111-4111-8111-111111111111';
    const USER = '22222222-2222-4222-8222-222222222222';
    const INVITATION = '33333333-3333-4333-8333-333333333333';
    const PAGE = { total: 0, rows: [], elections: [], constituencies: [] };

    /** The body of the one `contestant-admin` invocation the call made. */
    function invokedBody(): Record<string, unknown> {
      expect(mockSupabase.functions.invoke).toHaveBeenCalledTimes(1);
      const [name, options] = mockSupabase.functions.invoke.mock.calls[0] as [
        string,
        { body: Record<string, unknown> }
      ];
      expect(name).toBe('contestant-admin');
      return options.body;
    }

    it('lists with the project, the entity type, the filters under the function keys and the page', async () => {
      mockSupabase.functions.invoke.mockResolvedValue({ data: { ok: true, result: PAGE }, error: null });
      const result = await writer.listContestants({
        tab: 'organization',
        q: 'Anna',
        page: 3,
        filters: { state: 'invited', confirmed: false, election: ENTITY, constituency: USER },
        locale: 'fi'
      });
      expect(result).toEqual({ type: 'success', page: PAGE });
      expect(invokedBody()).toEqual({
        operation: 'list',
        project_id: PROJECT_ID,
        entity_type: 'organization',
        query: 'Anna',
        filters: { account_state: 'invited', confirmed: false, election_id: ENTITY, constituency_id: USER },
        page: 3,
        locale: 'fi'
      });
    });

    it('sends no filter the query does not set', async () => {
      mockSupabase.functions.invoke.mockResolvedValue({ data: { ok: true, result: PAGE }, error: null });
      await writer.listContestants({ tab: 'candidate', page: 1, filters: {} });
      const body = invokedBody();
      expect(body.filters).toEqual({});
      expect(body.query).toBeNull();
    });

    it('carries the project on every operation and maps each result into the ok arm', async () => {
      const calls: Array<[() => Promise<unknown>, Record<string, unknown>, unknown, unknown]> = [
        [
          () => writer.getContestantAccount('candidate', ENTITY),
          { operation: 'account', entity_id: ENTITY },
          { accounts: [], invitations: [], history: [] },
          { type: 'success', summary: { accounts: [], invitations: [], history: [] } }
        ],
        [
          () => writer.revealIdentifier('candidate', ENTITY, USER),
          { operation: 'reveal', entity_id: ENTITY, user_id: USER },
          { value: '010190-123A' },
          { type: 'success', value: '010190-123A' }
        ],
        [
          () => writer.changeAddress('candidate', ENTITY, USER, 'new@example.test'),
          { operation: 'change-address', entity_id: ENTITY, user_id: USER, email: 'new@example.test' },
          { email: 'new@example.test', notice_failed: false, audit_failed: true },
          { type: 'success', email: 'new@example.test', noticeFailed: false, auditFailed: true }
        ],
        [
          () => writer.sendSignInLink('organization', ENTITY, { userId: USER }),
          { operation: 'send-link', entity_id: ENTITY, user_id: USER },
          { mail: 'recovery' },
          { type: 'success', mail: 'recovery' }
        ],
        [
          () => writer.copySignInLink('organization', ENTITY, { invitationId: INVITATION }),
          { operation: 'copy-link', entity_id: ENTITY, invitation_id: INVITATION },
          { mail: 'sign-in', link: 'https://example.test/auth/confirm?token_hash=t' },
          { type: 'success', mail: 'sign-in', link: 'https://example.test/auth/confirm?token_hash=t' }
        ]
      ];
      for (const [call, expectedBody, answer, expected] of calls) {
        mockSupabase.functions.invoke.mockReset();
        mockSupabase.functions.invoke.mockResolvedValue({ data: { ok: true, result: answer }, error: null });
        expect(await call()).toEqual(expected);
        expect(invokedBody()).toMatchObject({ ...expectedBody, project_id: PROJECT_ID });
      }
    });

    it('maps a refusal to the refused arm with its reason', async () => {
      mockSupabase.functions.invoke.mockResolvedValue({ data: { ok: false, refused: 'throttled' }, error: null });
      await expect(writer.sendSignInLink('candidate', ENTITY, { userId: USER })).resolves.toEqual({
        type: 'refused',
        reason: 'throttled'
      });
    });

    it('maps an invocation error to a failure carrying its status, and logs no value', async () => {
      mockSupabase.functions.invoke.mockResolvedValue({
        data: null,
        error: { message: 'Edge Function returned a non-2xx status code', context: new Response('{}', { status: 403 }) }
      });
      const { result, records } = await withCapturedLogs(() =>
        writer.changeAddress('candidate', ENTITY, USER, 'sentinel-address@example.test')
      );
      expect(result).toEqual({ type: 'failure', status: 403 });
      expect(JSON.stringify(records)).not.toContain('sentinel-address');
    });

    describe('a request the edge runtime refused before the function ran', () => {
      it('sends the operation again once, and maps the answer of the second', async () => {
        mockSupabase.functions.invoke
          .mockResolvedValueOnce(RUNTIME_REFUSAL)
          .mockResolvedValueOnce({ data: { ok: true, result: { mail: 'recovery' } }, error: null });
        await expect(writer.sendSignInLink('candidate', ENTITY, { userId: USER })).resolves.toEqual({
          type: 'success',
          mail: 'recovery'
        });
        expect(mockSupabase.functions.invoke).toHaveBeenCalledTimes(2);
        const [first, second] = mockSupabase.functions.invoke.mock.calls;
        expect(second).toStrictEqual(first);
      });
    });

    it('maps an answer that fails its schema to a failure', async () => {
      mockSupabase.functions.invoke.mockResolvedValue({
        data: { ok: true, result: { mail: 'sign-in', link: 'https://example.test/sentinel-link', extra: 1 } },
        error: null
      });
      const { result, records } = await withCapturedLogs(() =>
        writer.copySignInLink('candidate', ENTITY, { userId: USER })
      );
      expect(result).toEqual({ type: 'failure' });
      expect(records.length).toBeGreaterThan(0);
      expect(JSON.stringify(records)).not.toContain('sentinel-link');
    });

    it('never logs the link of a successful copy', async () => {
      mockSupabase.functions.invoke.mockResolvedValue({
        data: { ok: true, result: { mail: 'recovery', link: 'https://example.test/sentinel-link' } },
        error: null
      });
      const { records } = await withCapturedLogs(() => writer.copySignInLink('candidate', ENTITY, { userId: USER }));
      expect(JSON.stringify(records)).not.toContain('sentinel-link');
    });
  });

  describe('admin entity writes', () => {
    const ENTITY = '11111111-1111-4111-8111-111111111111';
    const VERSION = '2026-12-01T10:00:00.123456+00:00';
    const NEXT_VERSION = '2026-12-01T10:05:00.654321+00:00';

    it('updates through update_entity_properties with the expected version and answers saved with the new one', async () => {
      mockSupabase.rpc.mockResolvedValue({ data: { updated_at: NEXT_VERSION, confirmed: true }, error: null });
      await expect(writer.updateEntity('candidate', ENTITY, { confirmed: true }, VERSION)).resolves.toEqual({
        type: 'saved',
        version: NEXT_VERSION
      });
      expect(mockSupabase.rpc).toHaveBeenCalledWith('update_entity_properties', {
        p_entity_type: 'candidate',
        p_entity_id: ENTITY,
        p_properties: { confirmed: true },
        p_expected_version: VERSION
      });
    });

    it('sends the changed properties under their column names', async () => {
      mockSupabase.rpc.mockResolvedValue({ data: { updated_at: NEXT_VERSION }, error: null });
      await writer.updateEntity(
        'candidate',
        ENTITY,
        { firstName: 'Anna', lastName: 'Aalto', shortName: { en: 'AA' }, confirmed: false },
        VERSION
      );
      expect(mockSupabase.rpc).toHaveBeenCalledWith('update_entity_properties', {
        p_entity_type: 'candidate',
        p_entity_id: ENTITY,
        p_properties: { first_name: 'Anna', last_name: 'Aalto', short_name: { en: 'AA' }, confirmed: false },
        p_expected_version: VERSION
      });
    });

    it.each([
      ['OV007', { type: 'changed' }],
      ['42501', { type: 'forbidden' }],
      ['22023', { type: 'failure' }]
    ])('maps SQLSTATE %s', async (code, expected) => {
      mockSupabase.rpc.mockResolvedValue({ data: null, error: { code, message: 'refused' } });
      await expect(writer.updateEntity('organization', ENTITY, { shortName: null }, VERSION)).resolves.toEqual(
        expected
      );
    });

    it('answers failure for a reply without a version', async () => {
      mockSupabase.rpc.mockResolvedValue({ data: { confirmed: false }, error: null });
      await expect(writer.updateEntity('candidate', ENTITY, { confirmed: false }, VERSION)).resolves.toEqual({
        type: 'failure'
      });
    });

    it('reads the entity through the scoped table with its version as the exact updated_at string', async () => {
      mockSupabase._mockResponses.candidates = {
        data: {
          id: ENTITY,
          first_name: 'Anna',
          last_name: 'Aalto',
          short_name: null,
          image: null,
          confirmed: true,
          external_id: null,
          updated_at: VERSION
        },
        error: null
      };
      const result = await writer.getContestantEntity('candidate', ENTITY);
      expect(result).toMatchObject({
        type: 'success',
        entity: { entityType: 'candidate', firstName: 'Anna', version: VERSION }
      });
      expect(tablesReached(mockSupabase)).toEqual(['candidates']);
      const chain = mockSupabase._chains[0].chain;
      expect(chain.select.mock.calls[0][0]).toContain('updated_at');
      expect(chain.eq).toHaveBeenCalledWith('project_id', PROJECT_ID);
      expect(chain.eq).toHaveBeenCalledWith('id', ENTITY);
    });

    it('answers not-found for no row and failure for a read error', async () => {
      await expect(writer.getContestantEntity('organization', ENTITY)).resolves.toEqual({ type: 'not-found' });
      mockSupabase._mockResponses.organizations = { data: null, error: { code: '42501', message: 'x' } };
      await expect(writer.getContestantEntity('organization', ENTITY)).resolves.toEqual({ type: 'failure' });
    });

    it('gives the public address of a stored image, and null for none', async () => {
      mockSupabase._mockResponses.organizations = {
        data: {
          id: ENTITY,
          name: { en: 'Party' },
          short_name: null,
          image: { path: 'p/organizations/e/portrait.png' },
          confirmed: false,
          external_id: null,
          updated_at: VERSION
        },
        error: null
      };
      const result = await writer.getContestantEntity('organization', ENTITY);
      expect(result.type === 'success' && result.entity.imageUrl).toMatch(
        /\/storage\/v1\/object\/public\/public-assets\/p\/organizations\/e\/portrait\.png$/
      );
      mockSupabase._mockResponses.organizations = {
        data: {
          id: ENTITY,
          name: null,
          short_name: null,
          image: null,
          confirmed: false,
          external_id: null,
          updated_at: VERSION
        },
        error: null
      };
      const none = await writer.getContestantEntity('organization', ENTITY);
      expect(none.type === 'success' && none.entity.imageUrl).toBeNull();
    });

    it('uploads an image, then writes it with the expected version, and keeps the file when saved', async () => {
      mockSupabase.rpc.mockResolvedValue({ data: { updated_at: NEXT_VERSION, image: { path: 'x' } }, error: null });
      const file = new File(['x'], 'portrait.png', { type: 'image/png' });
      const result = await writer.uploadEntityImage('candidate', ENTITY, file, VERSION);
      expect(result).toEqual({ type: 'saved', version: NEXT_VERSION });
      const [path] = mockSupabase._bucket.upload.mock.calls[0] as [string];
      expect(path).toMatch(new RegExp(`^${PROJECT_ID}/candidates/${ENTITY}/[0-9a-f-]+\\.png$`));
      expect(mockSupabase.rpc).toHaveBeenCalledWith('update_entity_properties', {
        p_entity_type: 'candidate',
        p_entity_id: ENTITY,
        p_properties: { image: { path } },
        p_expected_version: VERSION
      });
      expect(mockSupabase._bucket.remove).not.toHaveBeenCalled();
    });

    it('answers changed on OV007 after the upload and removes the uploaded file', async () => {
      mockSupabase.rpc.mockResolvedValue({ data: null, error: { code: 'OV007', message: 'changed' } });
      const file = new File(['x'], 'portrait.png', { type: 'image/png' });
      await expect(writer.uploadEntityImage('organization', ENTITY, file, VERSION)).resolves.toEqual({
        type: 'changed'
      });
      const [path] = mockSupabase._bucket.upload.mock.calls[0] as [string];
      expect(mockSupabase._bucket.remove).toHaveBeenCalledWith([path]);
    });

    it('answers failure when the upload is refused and writes nothing', async () => {
      mockSupabase._bucket.upload.mockResolvedValue({ data: null, error: { message: 'denied' } });
      const file = new File(['x'], 'portrait.png', { type: 'image/png' });
      await expect(writer.uploadEntityImage('candidate', ENTITY, file, VERSION)).resolves.toEqual({ type: 'failure' });
      expect(mockSupabase.rpc).not.toHaveBeenCalled();
    });
  });

  describe('admin invitation and editor RPCs', () => {
    const ENTITY = '11111111-1111-4111-8111-111111111111';
    const USER = '22222222-2222-4222-8222-222222222222';
    const INVITATION = '33333333-3333-4333-8333-333333333333';

    it('detaches an editor by the entity and user pair', async () => {
      mockSupabase.rpc.mockResolvedValue({ data: null, error: null });
      await expect(writer.detachEditor('candidate', ENTITY, USER)).resolves.toEqual({ type: 'success' });
      expect(mockSupabase.rpc).toHaveBeenCalledWith('admin_detach_entity_editor', {
        p_entity_type: 'candidate',
        p_entity_id: ENTITY,
        p_user_id: USER
      });
    });

    it('answers not-found for a user who is no editor and forbidden for a refused caller', async () => {
      mockSupabase.rpc.mockResolvedValueOnce({ data: null, error: { code: 'P0002', message: 'x' } });
      await expect(writer.detachEditor('candidate', ENTITY, USER)).resolves.toEqual({ type: 'not-found' });
      mockSupabase.rpc.mockResolvedValueOnce({ data: null, error: { code: '42501', message: 'x' } });
      await expect(writer.detachEditor('candidate', ENTITY, USER)).resolves.toEqual({ type: 'forbidden' });
    });

    it('replaces an invitation and returns its code once', async () => {
      mockSupabase.rpc.mockResolvedValue({ data: { invitation_id: INVITATION, code: 'K7QP-3M9R' }, error: null });
      await expect(writer.replaceInvitation('candidate', ENTITY, INVITATION)).resolves.toEqual({
        type: 'success',
        invitationId: INVITATION,
        code: 'K7QP-3M9R'
      });
      expect(mockSupabase.rpc).toHaveBeenCalledWith('admin_replace_invitation', {
        p_project_id: PROJECT_ID,
        p_entity_type: 'candidate',
        p_entity_id: ENTITY,
        p_invitation_id: INVITATION
      });
    });

    it('replaces an email invitation with a new address', async () => {
      mockSupabase.rpc.mockResolvedValue({ data: { invitation_id: INVITATION, code: null }, error: null });
      await writer.replaceInvitation('organization', ENTITY, INVITATION, { email: 'new@example.test' });
      expect(mockSupabase.rpc).toHaveBeenCalledWith('admin_replace_invitation', {
        p_project_id: PROJECT_ID,
        p_entity_type: 'organization',
        p_entity_id: ENTITY,
        p_invitation_id: INVITATION,
        p_email: 'new@example.test'
      });
    });

    it('creates an invitation, and answers invalid for a refused address and duplicate for an open one', async () => {
      mockSupabase.rpc.mockResolvedValueOnce({ data: { invitation_id: INVITATION, code: null }, error: null });
      await expect(writer.createInvitation('organization', ENTITY, 'a@example.test')).resolves.toEqual({
        type: 'success',
        invitationId: INVITATION
      });
      expect(mockSupabase.rpc).toHaveBeenCalledWith('admin_create_invitation', {
        p_entity_type: 'organization',
        p_entity_id: ENTITY,
        p_email: 'a@example.test'
      });
      mockSupabase.rpc.mockResolvedValueOnce({ data: null, error: { code: '22023', message: 'x' } });
      await expect(writer.createInvitation('organization', ENTITY, 'x')).resolves.toEqual({ type: 'invalid' });
      mockSupabase.rpc.mockResolvedValueOnce({ data: null, error: { code: '23505', message: 'x' } });
      await expect(writer.createInvitation('organization', ENTITY, 'a@example.test')).resolves.toEqual({
        type: 'duplicate'
      });
    });
  });

  describe('nomination review', () => {
    const ENTITY = '11111111-1111-4111-8111-111111111111';
    const BATCH = '44444444-4444-4444-8444-444444444444';
    const VERSION = '2026-12-01T10:00:00.123456+00:00';
    const EMPTY_PAGE = {
      rows: [],
      total: 0,
      may_resolve_nominations: true,
      may_resolve_names: true,
      default_locale: 'en',
      elections: []
    };
    const PANEL_ELEMENT = {
      id: 'n1',
      election_id: 'e1',
      election_name: { en: 'Election' },
      constituency_id: 'k1',
      constituency_name: null,
      election_round: 1,
      election_symbol: null,
      confirmed: false,
      custom_data: {},
      updated_at: VERSION,
      writable: true,
      parent: null,
      parent_status: 'none',
      parent_nomination_id: null,
      parent_confirmed: null,
      parent_required: false
    };

    describe('listPendingTasks', () => {
      it('asks for one page of 50 with the filters, and null for a filter not set', async () => {
        mockSupabase.rpc.mockResolvedValue({ data: EMPTY_PAGE, error: null });
        await expect(
          writer.listPendingTasks({ kind: 'provisional', election: ENTITY, q: 'green', page: 3 })
        ).resolves.toEqual({ type: 'success', page: EMPTY_PAGE });
        expect(mockSupabase.rpc).toHaveBeenLastCalledWith('admin_pending_tasks', {
          p_project_id: PROJECT_ID,
          p_kind: 'provisional',
          p_election_id: ENTITY,
          p_search: 'green',
          p_offset: 100,
          p_limit: 50
        });
        await writer.listPendingTasks({ page: 1 });
        expect(mockSupabase.rpc).toHaveBeenLastCalledWith('admin_pending_tasks', {
          p_project_id: PROJECT_ID,
          p_kind: null,
          p_election_id: null,
          p_search: null,
          p_offset: 0,
          p_limit: 50
        });
      });

      it('answers failure for an error, a refused read and a malformed page', async () => {
        mockSupabase.rpc.mockResolvedValueOnce({ data: null, error: { code: '22023', message: 'x' } });
        await expect(writer.listPendingTasks({ page: 1 })).resolves.toEqual({ type: 'failure' });
        mockSupabase.rpc.mockResolvedValueOnce({ data: null, error: null });
        await expect(writer.listPendingTasks({ page: 1 })).resolves.toEqual({ type: 'failure' });
        mockSupabase.rpc.mockResolvedValueOnce({ data: { ...EMPTY_PAGE, extra: 1 }, error: null });
        const { result, records } = await withCapturedLogs(() => writer.listPendingTasks({ page: 1 }));
        expect(result).toEqual({ type: 'failure' });
        expect(records.length).toBeGreaterThan(0);
      });
    });

    describe('nominationActions', () => {
      const ACTIONS: Array<NominationAction> = [
        { action: 'confirm', id: 'n1', version: VERSION },
        { action: 'accept', members: [{ id: 'n2', version: VERSION }] }
      ];

      it('sends the actions with the project and answers the per-row outcomes, versions untouched', async () => {
        const results = [
          { index: 0, outcome: 'changed' },
          {
            index: 1,
            outcome: 'done',
            parents_created: 1,
            created_entity_id: 'o2',
            created_entity_type: 'organization',
            created_entity_version: VERSION
          }
        ];
        mockSupabase.rpc.mockResolvedValue({ data: { batch_id: BATCH, results }, error: null });
        await expect(writer.nominationActions([...ACTIONS])).resolves.toEqual({
          type: 'success',
          batchId: BATCH,
          results
        });
        expect(mockSupabase.rpc).toHaveBeenCalledWith('admin_nomination_actions', {
          p_project_id: PROJECT_ID,
          p_actions: ACTIONS
        });
      });

      it.each([
        ['42501', { type: 'forbidden' }],
        ['22023', { type: 'invalid' }],
        ['XX000', { type: 'failure' }]
      ])('maps the call-level SQLSTATE %s', async (code, expected) => {
        mockSupabase.rpc.mockResolvedValue({ data: null, error: { code, message: 'refused' } });
        const { result, records } = await withCapturedLogs(() => writer.nominationActions([...ACTIONS]));
        expect(result).toEqual(expected);
        expect(records).toHaveLength(1);
      });

      it('answers failure for a malformed reply and for results that do not match the actions one to one', async () => {
        mockSupabase.rpc.mockResolvedValueOnce({
          data: { batch_id: null, results: [{ index: 0, outcome: 'skipped' }] },
          error: null
        });
        await expect(writer.nominationActions([...ACTIONS])).resolves.toEqual({ type: 'failure' });
        mockSupabase.rpc.mockResolvedValueOnce({
          data: { batch_id: null, results: [{ index: 0, outcome: 'done' }] },
          error: null
        });
        await expect(writer.nominationActions([...ACTIONS])).resolves.toEqual({ type: 'failure' });
      });
    });

    describe('notifyOutcome', () => {
      it("invokes contestant-admin's notify with the batch and no entity type", async () => {
        mockSupabase.functions.invoke.mockResolvedValue({
          data: { ok: true, result: { mailed: 2, failed: 1, more: false } },
          error: null
        });
        await expect(writer.notifyOutcome(BATCH)).resolves.toEqual({ type: 'success', mailed: 2, failed: 1 });
        expect(mockSupabase.functions.invoke).toHaveBeenCalledWith('contestant-admin', {
          body: { operation: 'notify', project_id: PROJECT_ID, batch_id: BATCH }
        });
        expect(mockSupabase.functions.invoke).toHaveBeenCalledTimes(1);
      });

      it('calls notify again while it answers more, and sums the counts', async () => {
        mockSupabase.functions.invoke
          .mockResolvedValueOnce({ data: { ok: true, result: { mailed: 2, failed: 1, more: true } }, error: null })
          .mockResolvedValueOnce({ data: { ok: true, result: { mailed: 3, failed: 0, more: true } }, error: null })
          .mockResolvedValueOnce({ data: { ok: true, result: { mailed: 1, failed: 1, more: false } }, error: null });
        await expect(writer.notifyOutcome(BATCH)).resolves.toEqual({ type: 'success', mailed: 6, failed: 2 });
        expect(mockSupabase.functions.invoke).toHaveBeenCalledTimes(3);
        for (const [, options] of mockSupabase.functions.invoke.mock.calls)
          expect(options).toEqual({ body: { operation: 'notify', project_id: PROJECT_ID, batch_id: BATCH } });
      });

      it('answers failure when a later call fails', async () => {
        mockSupabase.functions.invoke
          .mockResolvedValueOnce({ data: { ok: true, result: { mailed: 2, failed: 0, more: true } }, error: null })
          .mockResolvedValueOnce({ data: null, error: { message: 'x' } });
        await expect(writer.notifyOutcome(BATCH)).resolves.toEqual({ type: 'failure' });
        expect(mockSupabase.functions.invoke).toHaveBeenCalledTimes(2);
      });

      it('answers failure for a refusal, an invocation error and a malformed result', async () => {
        mockSupabase.functions.invoke.mockResolvedValueOnce({ data: { ok: false, refused: 'not-found' }, error: null });
        await expect(writer.notifyOutcome(BATCH)).resolves.toEqual({ type: 'failure' });
        mockSupabase.functions.invoke.mockResolvedValueOnce({ data: null, error: { message: 'x' } });
        await expect(writer.notifyOutcome(BATCH)).resolves.toEqual({ type: 'failure' });
        mockSupabase.functions.invoke.mockResolvedValueOnce({ data: { ok: true, result: { mailed: 1 } }, error: null });
        await expect(writer.notifyOutcome(BATCH)).resolves.toEqual({ type: 'failure' });
        mockSupabase.functions.invoke.mockResolvedValueOnce({
          data: { ok: true, result: { mailed: 1, failed: 0 } },
          error: null
        });
        await expect(writer.notifyOutcome(BATCH)).resolves.toEqual({ type: 'failure' });
      });
    });

    describe('the panel read', () => {
      it('reads the nomination panel with the project and answers success, not-found or failure', async () => {
        mockSupabase.rpc.mockResolvedValueOnce({ data: [PANEL_ELEMENT], error: null });
        await expect(writer.getNominationPanel('candidate', ENTITY)).resolves.toEqual({
          type: 'success',
          nominations: [PANEL_ELEMENT]
        });
        expect(mockSupabase.rpc).toHaveBeenLastCalledWith('admin_get_nomination_panel', {
          p_project_id: PROJECT_ID,
          p_entity_type: 'candidate',
          p_entity_id: ENTITY
        });
        mockSupabase.rpc.mockResolvedValueOnce({ data: null, error: null });
        await expect(writer.getNominationPanel('candidate', ENTITY)).resolves.toEqual({ type: 'not-found' });
        mockSupabase.rpc.mockResolvedValueOnce({ data: [{ ...PANEL_ELEMENT, parent_status: 'x' }], error: null });
        await expect(writer.getNominationPanel('candidate', ENTITY)).resolves.toEqual({ type: 'failure' });
        mockSupabase.rpc.mockResolvedValueOnce({ data: null, error: { code: '42501', message: 'x' } });
        await expect(writer.getNominationPanel('candidate', ENTITY)).resolves.toEqual({ type: 'failure' });
      });
    });

    describe('listParentEntities', () => {
      it("lists the project's parties through the scoped table", async () => {
        const parties = [{ id: 'o1', name: { en: 'Green' } }];
        mockSupabase._mockResponses.organizations = { data: parties, error: null };
        await expect(writer.listParentEntities('organization')).resolves.toEqual({
          type: 'success',
          entities: parties
        });
        expect(tablesReached(mockSupabase)).toEqual(['organizations']);
        const [{ chain }] = mockSupabase._chains;
        expect(chain.select).toHaveBeenCalledWith('id, name');
        expect(chain.eq).toHaveBeenCalledWith('project_id', PROJECT_ID);
      });

      it("lists the project's alliances, and answers failure for an error or a malformed row", async () => {
        mockSupabase._mockResponses.alliances = { data: [], error: null };
        await expect(writer.listParentEntities('alliance')).resolves.toEqual({ type: 'success', entities: [] });
        expect(tablesReached(mockSupabase)).toEqual(['alliances']);
        mockSupabase._mockResponses.alliances = { data: null, error: { code: '42501', message: 'x' } };
        await expect(writer.listParentEntities('alliance')).resolves.toEqual({ type: 'failure' });
        mockSupabase._mockResponses.alliances = { data: [{ id: 'a1' }], error: null };
        await expect(writer.listParentEntities('alliance')).resolves.toEqual({ type: 'failure' });
      });
    });
  });

  describe('branding', () => {
    const VERSION = '2026-12-01T10:00:00.123456+00:00';
    const NEXT_VERSION = '2026-12-01T10:05:00.654321+00:00';
    const CUSTOMIZATION: StoredCustomization = { publisherName: { en: 'Election Office 2546a8' } };

    /** The one `app_settings` chain the call under test reached. */
    function settingsChain() {
      expect(tablesReached(mockSupabase)).toEqual(['app_settings']);
      return mockSupabase._chains[0].chain;
    }

    describe('getStoredCustomization', () => {
      it("reads the project's customization with the row's updated_at as its version", async () => {
        mockSupabase._mockResponses.app_settings = {
          data: { customization: CUSTOMIZATION, updated_at: VERSION },
          error: null
        };
        await expect(writer.getStoredCustomization()).resolves.toEqual({
          type: 'success',
          customization: CUSTOMIZATION,
          version: VERSION
        });
        const chain = settingsChain();
        expect(chain.select).toHaveBeenCalledWith('customization, updated_at');
        expect(chain.eq).toHaveBeenCalledWith('project_id', PROJECT_ID);
        expect(chain.maybeSingle).toHaveBeenCalled();
      });

      it('answers an empty customization with no version when the project has no row', async () => {
        mockSupabase._mockResponses.app_settings = { data: null, error: null };
        await expect(writer.getStoredCustomization()).resolves.toEqual({
          type: 'success',
          customization: {},
          version: null
        });
      });

      it('answers a null or non-object column as an empty customization, keeping the version', async () => {
        for (const customization of [null, 'x', ['a']]) {
          mockSupabase._mockResponses.app_settings = { data: { customization, updated_at: VERSION }, error: null };
          await expect(writer.getStoredCustomization()).resolves.toEqual({
            type: 'success',
            customization: {},
            version: VERSION
          });
        }
      });

      it('returns an invalid member unvalidated, so the editor can show it', async () => {
        const invalid = { theme: { light: { primary: 'not-a-colour' } }, unknown: 1 };
        mockSupabase._mockResponses.app_settings = {
          data: { customization: invalid, updated_at: VERSION },
          error: null
        };
        await expect(writer.getStoredCustomization()).resolves.toEqual({
          type: 'success',
          customization: invalid,
          version: VERSION
        });
      });

      it('answers failure on a read error', async () => {
        mockSupabase._mockResponses.app_settings = { data: null, error: { code: '42501', message: 'x' } };
        await expect(writer.getStoredCustomization()).resolves.toEqual({ type: 'failure' });
      });
    });

    describe('saveCustomization', () => {
      it('writes the column only while the row holds the expected version and answers saved with the new one', async () => {
        mockSupabase._mockResponses.app_settings_update = { data: [{ updated_at: NEXT_VERSION }], error: null };
        await expect(writer.saveCustomization(CUSTOMIZATION, VERSION)).resolves.toEqual({
          type: 'saved',
          version: NEXT_VERSION
        });
        const chain = settingsChain();
        expect(chain.update).toHaveBeenCalledWith({ customization: CUSTOMIZATION });
        expect(chain.updateChain.eq).toHaveBeenCalledWith('project_id', PROJECT_ID);
        expect(chain.updateChain.eq).toHaveBeenCalledWith('updated_at', VERSION);
        expect(chain.updateChain.select).toHaveBeenCalledWith('updated_at');
        expect(chain.insert).not.toHaveBeenCalled();
        expect(mockSupabase.rpc).not.toHaveBeenCalled();
      });

      it('answers changed when no row matched and the caller may edit the settings', async () => {
        mockSupabase._mockResponses.app_settings_update = { data: [], error: null };
        mockSupabase.rpc.mockResolvedValue({ data: true, error: null });
        await expect(writer.saveCustomization(CUSTOMIZATION, VERSION)).resolves.toEqual({ type: 'changed' });
        expect(mockSupabase.rpc).toHaveBeenCalledWith('user_can', {
          p_scope: 'project',
          p_target_id: PROJECT_ID,
          p_permission: 'project.edit_app_settings'
        });
      });

      it('answers forbidden when no row matched and the caller may not edit the settings', async () => {
        mockSupabase._mockResponses.app_settings_update = { data: [], error: null };
        mockSupabase.rpc.mockResolvedValue({ data: false, error: null });
        await expect(writer.saveCustomization(CUSTOMIZATION, VERSION)).resolves.toEqual({ type: 'forbidden' });
      });

      it('answers failure on an update error, logging the call and code but never the customization', async () => {
        mockSupabase._mockResponses.app_settings_update = { data: null, error: { code: 'XX000', message: 'boom' } };
        const { result, records } = await withCapturedLogs(() => writer.saveCustomization(CUSTOMIZATION, VERSION));
        expect(result).toEqual({ type: 'failure' });
        expect(records).toHaveLength(1);
        expect(records[0].attributes).toEqual({ call: 'app_settings.update', code: 'XX000' });
        expect(JSON.stringify(records)).not.toContain('2546a8');
      });

      it('answers forbidden for an update the database refuses', async () => {
        mockSupabase._mockResponses.app_settings_update = { data: null, error: { code: '42501', message: 'rls' } };
        await expect(writer.saveCustomization(CUSTOMIZATION, VERSION)).resolves.toEqual({ type: 'forbidden' });
        expect(mockSupabase.rpc).not.toHaveBeenCalled();
      });

      it('inserts the row when the project has none and answers saved with its version', async () => {
        mockSupabase._mockResponses.app_settings_insert = { data: { updated_at: NEXT_VERSION }, error: null };
        await expect(writer.saveCustomization(CUSTOMIZATION, null)).resolves.toEqual({
          type: 'saved',
          version: NEXT_VERSION
        });
        const chain = settingsChain();
        expect(chain.insert).toHaveBeenCalledWith({ customization: CUSTOMIZATION, project_id: PROJECT_ID });
        expect(chain.insertChain.select).toHaveBeenCalledWith('updated_at');
        expect(chain.update).not.toHaveBeenCalled();
      });

      it('answers changed for a duplicate insert, forbidden for a refused one and failure otherwise', async () => {
        mockSupabase._mockResponses.app_settings_insert = { data: null, error: { code: '23505', message: 'dup' } };
        await expect(writer.saveCustomization(CUSTOMIZATION, null)).resolves.toEqual({ type: 'changed' });
        mockSupabase._mockResponses.app_settings_insert = { data: null, error: { code: '42501', message: 'rls' } };
        await expect(writer.saveCustomization(CUSTOMIZATION, null)).resolves.toEqual({ type: 'forbidden' });
        mockSupabase._mockResponses.app_settings_insert = { data: null, error: { code: 'XX000', message: 'x' } };
        await expect(writer.saveCustomization(CUSTOMIZATION, null)).resolves.toEqual({ type: 'failure' });
      });

      it('answers failure for a reply carrying no version', async () => {
        mockSupabase._mockResponses.app_settings_update = { data: [{}], error: null };
        await expect(writer.saveCustomization(CUSTOMIZATION, VERSION)).resolves.toEqual({ type: 'failure' });
        mockSupabase._mockResponses.app_settings_insert = { data: { updated_at: 5 }, error: null };
        await expect(writer.saveCustomization(CUSTOMIZATION, null)).resolves.toEqual({ type: 'failure' });
      });
    });

    describe('branding objects', () => {
      const OTHER_PROJECT = '00000000-0000-0000-0000-000000000002';
      const OWN = `${PROJECT_ID}/project/branding/0b7e1c2a-5d1f-4a7e-9c4b-1f2e3d4c5b6a.png`;
      const BYTES = new Uint8Array([0x89, 0x50, 0x4e, 0x47]);
      const OUTSIDE = [
        `${OTHER_PROJECT}/project/branding/a.png`,
        `${PROJECT_ID}/candidates/x/y.jpg`,
        `${PROJECT_ID}/project/branding/`,
        `${PROJECT_ID}/project/branding/../candidates/x/y.jpg`,
        `${PROJECT_ID}/project/branding/nested/a.png`
      ];

      it('uploads the bytes at the given path without overwriting, with the content type and the stored cache control', async () => {
        await expect(
          writer.uploadBrandingObject({ path: OWN, bytes: BYTES, contentType: 'image/png' })
        ).resolves.toEqual({ type: 'success', path: OWN });
        expect(mockSupabase.storage.from).toHaveBeenCalledWith('public-assets');
        expect(mockSupabase._bucket.upload).toHaveBeenCalledWith(OWN, BYTES, {
          contentType: 'image/png',
          upsert: false,
          cacheControl: STORED_IMAGE_CACHE_CONTROL
        });
      });

      it('answers failure when Storage refuses the upload, logging no path', async () => {
        mockSupabase._bucket.upload.mockResolvedValue({ data: null, error: { message: 'exists' } });
        const { result, records } = await withCapturedLogs(() =>
          writer.uploadBrandingObject({ path: OWN, bytes: BYTES, contentType: 'image/png' })
        );
        expect(result).toEqual({ type: 'failure' });
        expect(JSON.stringify(records)).not.toContain('/project/branding/');
      });

      it("throws before any call for a path outside the project's branding prefix", async () => {
        for (const path of OUTSIDE) {
          await expect(writer.uploadBrandingObject({ path, bytes: BYTES, contentType: 'image/png' })).rejects.toThrow();
        }
        expect(mockSupabase._bucket.upload).not.toHaveBeenCalled();
      });

      it("removes only the paths under the project's branding prefix, in one call", async () => {
        await writer.removeBrandingObjects([OWN, ...OUTSIDE]);
        expect(mockSupabase._bucket.remove).toHaveBeenCalledTimes(1);
        expect(mockSupabase._bucket.remove).toHaveBeenCalledWith([OWN]);
      });

      it('makes no call for an empty list or a list with no branding path of the project', async () => {
        await writer.removeBrandingObjects([]);
        await writer.removeBrandingObjects(OUTSIDE);
        expect(mockSupabase._bucket.remove).not.toHaveBeenCalled();
      });

      it('logs a refused or thrown removal without its path and does not throw', async () => {
        mockSupabase._bucket.remove.mockResolvedValueOnce({ data: null, error: { message: 'denied' } });
        mockSupabase._bucket.remove.mockRejectedValueOnce(new Error('network'));
        const { records } = await withCapturedLogs(async () => {
          await writer.removeBrandingObjects([OWN]);
          await writer.removeBrandingObjects([OWN]);
        });
        expect(records).toHaveLength(2);
        expect(JSON.stringify(records)).not.toContain('/project/branding/');
      });
    });
  });

  describe('question management', () => {
    /** A version with microseconds, which a pass through `Date` would truncate. */
    const VERSION = '2026-12-13T10:00:00.123456+00:00';
    const NEW_VERSION = '2026-12-13T10:05:00.654321+00:00';
    const CATEGORY_ID = '11111111-1111-4111-8111-111111111111';
    const QUESTION_ID = '22222222-2222-4222-8222-222222222222';

    const CATEGORY: AdminQuestionCategoryRow = {
      id: CATEGORY_ID,
      external_id: 'category-abcdefghij',
      name: { en: 'Economy' },
      short_name: null,
      info: null,
      election_ids: null,
      constituency_ids: null,
      entity_type: null,
      sort_order: 0,
      draft: false,
      updated_at: VERSION,
      category_type: 'opinion'
    };

    const QUESTION: AdminQuestionRow = {
      id: QUESTION_ID,
      external_id: 'q-1',
      name: { en: 'Taxes should be raised.' },
      short_name: null,
      info: null,
      election_ids: null,
      constituency_ids: null,
      entity_type: ['candidate'],
      sort_order: 0,
      draft: true,
      updated_at: VERSION,
      category_id: CATEGORY_ID,
      type: 'singleChoiceOrdinal',
      choices: [
        { id: 'c1', label: { en: 'No' }, normalizableValue: 1 },
        { id: 'c2', label: { en: 'Yes' }, normalizableValue: 2 }
      ]
    };

    /**
     * The chains created for one table, in call order.
     * @param table - The table.
     * @returns The chains.
     */
    function chainsOf(table: string): Array<MockClient['_chains'][number]['chain']> {
      return mockSupabase._chains.filter((entry) => entry.table === table).map((entry) => entry.chain);
    }

    describe('listQuestionsAndCategories', () => {
      it('reads both tables through the project filter in stored order, drafts included', async () => {
        mockSupabase._mockResponses.question_categories = { data: [CATEGORY], error: null };
        mockSupabase._mockResponses.questions = { data: [QUESTION], error: null };
        await expect(writer.listQuestionsAndCategories()).resolves.toEqual({
          type: 'success',
          categories: [CATEGORY],
          questions: [QUESTION]
        });
        for (const [table, columns] of [
          ['question_categories', ADMIN_QUESTION_CATEGORY_COLUMNS],
          ['questions', ADMIN_QUESTION_COLUMNS]
        ] as const) {
          const [chain] = chainsOf(table);
          expect(chain.select).toHaveBeenCalledWith(columns);
          expect(chain.eq).toHaveBeenCalledWith('project_id', PROJECT_ID);
          expect(chain.order.mock.calls).toEqual([['sort_order', { nullsFirst: false }], ['id']]);
          expect(chain.range).toHaveBeenCalledWith(0, expect.any(Number));
          expect(chain.eq).not.toHaveBeenCalledWith('draft', expect.anything());
        }
        expect(mockSupabase.rpc).not.toHaveBeenCalled();
      });

      it('concatenates the pages of a table', async () => {
        const firstPage = Array.from({ length: 1000 }, (_, index) => ({ ...QUESTION, sort_order: index }));
        mockSupabase._mockResponses.question_categories = { data: [CATEGORY], error: null };
        mockSupabase._pages.questions = [
          { data: firstPage, error: null },
          { data: [{ ...QUESTION, sort_order: 1000 }], error: null }
        ];
        const result = await writer.listQuestionsAndCategories();
        if (result.type !== 'success') throw new Error(`Expected success, got ${result.type}`);
        expect(result.questions).toHaveLength(1001);
        expect(result.questions[1000].sort_order).toBe(1000);
        const calls = chainsOf('questions').flatMap((chain) => chain.range.mock.calls);
        expect(calls).toHaveLength(2);
        expect(calls[1][0]).toBe(1000);
      });

      it('answers failure for a row out of shape', async () => {
        mockSupabase._mockResponses.question_categories = { data: [CATEGORY], error: null };
        mockSupabase._mockResponses.questions = { data: [{ ...QUESTION, color: null }], error: null };
        await expect(writer.listQuestionsAndCategories()).resolves.toEqual({ type: 'failure' });
      });

      it('answers failure, without throwing, for a question read error', async () => {
        mockSupabase._mockResponses.question_categories = { data: [CATEGORY], error: null };
        mockSupabase._mockResponses.questions = { data: null, error: { code: '42501', message: 'x' } };
        await expect(writer.listQuestionsAndCategories()).resolves.toEqual({ type: 'failure' });
      });

      it('answers failure, without throwing, for a category read error', async () => {
        mockSupabase._mockResponses.question_categories = { data: null, error: { code: '57014', message: 'x' } };
        mockSupabase._mockResponses.questions = { data: [QUESTION], error: null };
        await expect(writer.listQuestionsAndCategories()).resolves.toEqual({ type: 'failure' });
      });
    });

    describe('getQuestionAnswerCounts', () => {
      it("asks for the adapter's project and keys the counts by question", async () => {
        mockSupabase.rpc.mockResolvedValueOnce({
          data: [{ question_id: QUESTION_ID, candidate_count: 3, organization_count: 1 }],
          error: null
        });
        const result = await writer.getQuestionAnswerCounts();
        expect(mockSupabase.rpc).toHaveBeenCalledWith('admin_question_answer_counts', { p_project_id: PROJECT_ID });
        if (result.type !== 'success') throw new Error(`Expected success, got ${result.type}`);
        expect(result.counts).toBeInstanceOf(Map);
        expect(result.counts.get(QUESTION_ID)).toEqual({ candidates: 3, organizations: 1 });
        expect(result.counts.size).toBe(1);
      });

      it('answers failure for an RPC error', async () => {
        mockSupabase.rpc.mockResolvedValueOnce({ data: null, error: { code: '42501', message: 'x' } });
        await expect(writer.getQuestionAnswerCounts()).resolves.toEqual({ type: 'failure' });
      });

      it('answers failure for null data', async () => {
        mockSupabase.rpc.mockResolvedValueOnce({ data: null, error: null });
        await expect(writer.getQuestionAnswerCounts()).resolves.toEqual({ type: 'failure' });
      });

      it('answers failure for a malformed row', async () => {
        mockSupabase.rpc.mockResolvedValueOnce({
          data: [{ question_id: QUESTION_ID, candidate_count: -1, organization_count: 0 }],
          error: null
        });
        await expect(writer.getQuestionAnswerCounts()).resolves.toEqual({ type: 'failure' });
      });
    });

    describe('reorderQuestions', () => {
      const ORDER = [{ category_id: CATEGORY_ID, question_ids: [QUESTION_ID] }];
      const C1 = '33333333-3333-4333-8333-333333333331';
      const C2 = '33333333-3333-4333-8333-333333333332';
      const C3 = '33333333-3333-4333-8333-333333333333';
      const Q1 = '44444444-4444-4444-8444-444444444441';
      const Q2 = '44444444-4444-4444-8444-444444444442';
      const Q3 = '44444444-4444-4444-8444-444444444443';
      const Q4 = '44444444-4444-4444-8444-444444444444';
      const Q5 = '44444444-4444-4444-8444-444444444445';

      /**
       * Store the keys the writer reads before it diffs: every category's and every question's `sort_order`.
       * @param categories - The stored category keys.
       * @param questions - The stored question keys, each with its category.
       */
      function storeKeys(
        categories: Array<{ id: string; sort_order: number | null }>,
        questions: Array<{ id: string; category_id: string; sort_order: number | null }>
      ): void {
        mockSupabase._mockResponses.question_categories = { data: categories, error: null };
        mockSupabase._mockResponses.questions = { data: questions, error: null };
      }

      /**
       * The `p_order_keys` argument of one call of `admin_reorder_questions`.
       * @param call - The call's index.
       * @returns The keys sent.
       */
      function keysSent(call: number): unknown {
        const [name, args] = mockSupabase.rpc.mock.calls[call] as [string, { p_order_keys: unknown }];
        expect(name).toBe('admin_reorder_questions');
        return args.p_order_keys;
      }

      it("sends the whole order and the moved rows' keys for the adapter's project and answers saved", async () => {
        storeKeys([{ id: CATEGORY_ID, sort_order: 0 }], [{ id: QUESTION_ID, category_id: CATEGORY_ID, sort_order: 0 }]);
        mockSupabase.rpc.mockResolvedValueOnce({ data: null, error: null });
        await expect(writer.reorderQuestions(ORDER)).resolves.toEqual({ type: 'saved' });
        expect(mockSupabase.rpc).toHaveBeenCalledTimes(1);
        expect(mockSupabase.rpc).toHaveBeenCalledWith('admin_reorder_questions', {
          p_project_id: PROJECT_ID,
          p_order: ORDER,
          p_order_keys: { categories: [], questions: [] }
        });
        for (const [table, columns] of [
          ['question_categories', 'id, sort_order'],
          ['questions', 'id, category_id, sort_order']
        ] as const) {
          const [chain] = chainsOf(table);
          expect(chain.select).toHaveBeenCalledWith(columns);
          expect(chain.eq).toHaveBeenCalledWith('project_id', PROJECT_ID);
          expect(chain.order.mock.calls).toEqual([['sort_order', { nullsFirst: false }], ['id']]);
        }
      });

      it('sends one question key, and no category key, when one question moves within its category', async () => {
        storeKeys(
          [
            { id: C1, sort_order: 0 },
            { id: C2, sort_order: 1 }
          ],
          [
            { id: Q1, category_id: C1, sort_order: 0 },
            { id: Q2, category_id: C1, sort_order: 1 },
            { id: Q3, category_id: C2, sort_order: 2 }
          ]
        );
        mockSupabase.rpc.mockResolvedValueOnce({ data: null, error: null });
        await expect(
          writer.reorderQuestions([
            { category_id: C1, question_ids: [Q2, Q1] },
            { category_id: C2, question_ids: [Q3] }
          ])
        ).resolves.toEqual({ type: 'saved' });
        expect(keysSent(0)).toEqual({ categories: [], questions: [{ id: Q2, sort_order: -1 }] });
      });

      it('sends one category key when one category moves', async () => {
        storeKeys(
          [
            { id: C1, sort_order: 0 },
            { id: C2, sort_order: 1 },
            { id: C3, sort_order: 2 }
          ],
          []
        );
        mockSupabase.rpc.mockResolvedValueOnce({ data: null, error: null });
        await writer.reorderQuestions([
          { category_id: C2, question_ids: [] },
          { category_id: C1, question_ids: [] },
          { category_id: C3, question_ids: [] }
        ]);
        expect(keysSent(0)).toEqual({ categories: [{ id: C2, sort_order: -1 }], questions: [] });
      });

      it('sends two category keys for a reversal of three categories', async () => {
        storeKeys(
          [
            { id: C1, sort_order: 0 },
            { id: C2, sort_order: 1 },
            { id: C3, sort_order: 2 }
          ],
          []
        );
        mockSupabase.rpc.mockResolvedValueOnce({ data: null, error: null });
        await writer.reorderQuestions([
          { category_id: C3, question_ids: [] },
          { category_id: C2, question_ids: [] },
          { category_id: C1, question_ids: [] }
        ]);
        expect(keysSent(0)).toEqual({
          categories: [
            { id: C3, sort_order: -2 },
            { id: C2, sort_order: -1 }
          ],
          questions: []
        });
      });

      it('sends a category whose questions differ from the stored ones unkeyed, and answers stale without throwing', async () => {
        storeKeys(
          [
            { id: C1, sort_order: 0 },
            { id: C2, sort_order: 1 }
          ],
          [
            { id: Q1, category_id: C1, sort_order: 0 },
            { id: Q2, category_id: C1, sort_order: 1 },
            { id: Q3, category_id: C2, sort_order: 2 },
            { id: Q4, category_id: C2, sort_order: 3 }
          ]
        );
        mockSupabase.rpc.mockResolvedValue({ data: null, error: { code: 'OV013', message: 'x' } });
        await expect(
          writer.reorderQuestions([
            { category_id: C1, question_ids: [Q2, Q1, Q5] },
            { category_id: C2, question_ids: [Q4, Q3] }
          ])
        ).resolves.toEqual({ type: 'stale' });
        expect(mockSupabase.rpc).toHaveBeenCalledTimes(2);
        expect(keysSent(0)).toEqual({ categories: [], questions: [{ id: Q4, sort_order: 1 }] });
      });

      it('sends no category key when the arranged categories differ from the stored ones', async () => {
        storeKeys(
          [
            { id: C1, sort_order: 0 },
            { id: C2, sort_order: 1 }
          ],
          []
        );
        mockSupabase.rpc.mockResolvedValue({ data: null, error: { code: 'OV013', message: 'x' } });
        await writer.reorderQuestions([
          { category_id: C3, question_ids: [] },
          { category_id: C2, question_ids: [] },
          { category_id: C1, question_ids: [] }
        ]);
        expect(keysSent(0)).toEqual({ categories: [], questions: [] });
      });

      it('sends no key for the questions of a category the order names twice', async () => {
        storeKeys(
          [{ id: C1, sort_order: 0 }],
          [
            { id: Q1, category_id: C1, sort_order: 0 },
            { id: Q2, category_id: C1, sort_order: 1 }
          ]
        );
        mockSupabase.rpc.mockResolvedValue({ data: null, error: { code: 'OV013', message: 'x' } });
        await expect(
          writer.reorderQuestions([
            { category_id: C1, question_ids: [Q2, Q1] },
            { category_id: C1, question_ids: [Q2, Q1] }
          ])
        ).resolves.toEqual({ type: 'stale' });
        expect(keysSent(0)).toEqual({ categories: [], questions: [] });
      });

      it('reads the keys again after OV013 and answers saved when the second call succeeds', async () => {
        mockSupabase._mockResponses.question_categories = { data: [{ id: C1, sort_order: 0 }], error: null };
        mockSupabase._pages.questions = [
          {
            data: [
              { id: Q1, category_id: C1, sort_order: 0 },
              { id: Q2, category_id: C1, sort_order: 1 }
            ],
            error: null
          },
          {
            data: [
              { id: Q2, category_id: C1, sort_order: 1 },
              { id: Q1, category_id: C1, sort_order: 5 }
            ],
            error: null
          }
        ];
        mockSupabase.rpc
          .mockResolvedValueOnce({ data: null, error: { code: 'OV013', message: 'x' } })
          .mockResolvedValueOnce({ data: null, error: null });
        await expect(writer.reorderQuestions([{ category_id: C1, question_ids: [Q2, Q1] }])).resolves.toEqual({
          type: 'saved'
        });
        expect(mockSupabase.rpc).toHaveBeenCalledTimes(2);
        expect(keysSent(0)).toEqual({ categories: [], questions: [{ id: Q2, sort_order: -1 }] });
        expect(keysSent(1)).toEqual({ categories: [], questions: [] });
        expect(chainsOf('questions')).toHaveLength(2);
      });

      it('answers failure without calling the function when the key read fails, logging the code only', async () => {
        mockSupabase._mockResponses.question_categories = { data: [], error: null };
        mockSupabase._mockResponses.questions = {
          data: null,
          error: { code: '57014', message: 'canceling statement for a secret reason' }
        };
        const { result, records } = await withCapturedLogs(() => writer.reorderQuestions(ORDER));
        expect(result).toEqual({ type: 'failure' });
        expect(mockSupabase.rpc).not.toHaveBeenCalled();
        expect(records).toHaveLength(1);
        expect(JSON.stringify(records[0])).not.toContain('secret');
      });

      it.each([
        ['OV013', 'stale'],
        ['42501', 'forbidden'],
        ['22023', 'invalid']
      ])('answers %s as %s', async (code, type) => {
        mockSupabase.rpc.mockResolvedValue({ data: null, error: { code, message: 'x' } });
        await expect(writer.reorderQuestions(ORDER)).resolves.toEqual({ type });
      });

      it.each([['P0001'], [undefined]])(
        'answers failure for code %s and reports it, without throwing',
        async (code) => {
          mockSupabase.rpc.mockResolvedValueOnce({ data: null, error: { code, message: 'x' } });
          const { result, records } = await withCapturedLogs(() => writer.reorderQuestions(ORDER));
          expect(result).toEqual({ type: 'failure' });
          expect(records).toHaveLength(1);
          expect(JSON.stringify(records[0])).toContain('admin_reorder_questions');
        }
      );

      it('answers failure, without throwing, when the call itself rejects', async () => {
        mockSupabase.rpc.mockRejectedValueOnce(new Error('network'));
        await expect(writer.reorderQuestions(ORDER)).resolves.toEqual({ type: 'failure' });
      });
    });

    describe('getQuestion', () => {
      const EDITOR_ROW: AdminQuestionEditorRow = { ...QUESTION, custom_data: null, allow_open: null, required: null };

      it('reads the question with the editor columns and its category through the project filter', async () => {
        mockSupabase._mockResponses.questions = { data: EDITOR_ROW, error: null };
        mockSupabase._mockResponses.question_categories = { data: CATEGORY, error: null };
        await expect(writer.getQuestion(QUESTION_ID)).resolves.toEqual({
          type: 'success',
          question: EDITOR_ROW,
          category: CATEGORY
        });
        const [questionChain] = chainsOf('questions');
        expect(questionChain.select).toHaveBeenCalledWith(ADMIN_QUESTION_EDITOR_COLUMNS);
        expect(questionChain.eq).toHaveBeenCalledWith('project_id', PROJECT_ID);
        expect(questionChain.eq).toHaveBeenCalledWith('id', QUESTION_ID);
        const [categoryChain] = chainsOf('question_categories');
        expect(categoryChain.eq).toHaveBeenCalledWith('project_id', PROJECT_ID);
        expect(categoryChain.eq).toHaveBeenCalledWith('id', CATEGORY_ID);
      });

      it('answers not-found when no question is visible', async () => {
        mockSupabase._mockResponses.questions = { data: null, error: null };
        await expect(writer.getQuestion(QUESTION_ID)).resolves.toEqual({ type: 'not-found' });
      });

      it('answers failure for a read error or a row out of shape', async () => {
        mockSupabase._mockResponses.questions = { data: null, error: { code: '42501', message: 'x' } };
        await expect(writer.getQuestion(QUESTION_ID)).resolves.toEqual({ type: 'failure' });
        mockSupabase._mockResponses.questions = { data: { ...EDITOR_ROW, draft: 'no' }, error: null };
        await expect(writer.getQuestion(QUESTION_ID)).resolves.toEqual({ type: 'failure' });
        mockSupabase._mockResponses.questions = { data: { ...EDITOR_ROW, custom_data: [1] }, error: null };
        await expect(writer.getQuestion(QUESTION_ID)).resolves.toEqual({ type: 'failure' });
      });

      it('answers failure for a read error, logged by its code only', async () => {
        mockSupabase._mockResponses.questions = { data: null, error: { code: '57014', message: 'secret text' } };
        const { result, records } = await withCapturedLogs(() => writer.getQuestion(QUESTION_ID));
        expect(result).toEqual({ type: 'failure' });
        expect(records).toHaveLength(1);
        expect(JSON.stringify(records[0])).toContain('57014');
        expect(JSON.stringify(records[0])).not.toContain('secret');
      });
    });

    describe('getQuestionCategory', () => {
      it('reads the category and its questions in stored order', async () => {
        mockSupabase._mockResponses.question_categories = { data: CATEGORY, error: null };
        mockSupabase._mockResponses.questions = { data: [QUESTION], error: null };
        await expect(writer.getQuestionCategory(CATEGORY_ID)).resolves.toEqual({
          type: 'success',
          category: CATEGORY,
          questions: [QUESTION]
        });
        const [categoryChain] = chainsOf('question_categories');
        expect(categoryChain.select).toHaveBeenCalledWith(ADMIN_QUESTION_CATEGORY_COLUMNS);
        expect(categoryChain.eq).toHaveBeenCalledWith('id', CATEGORY_ID);
        const [questionChain] = chainsOf('questions');
        expect(questionChain.eq).toHaveBeenCalledWith('project_id', PROJECT_ID);
        expect(questionChain.eq).toHaveBeenCalledWith('category_id', CATEGORY_ID);
        expect(questionChain.order.mock.calls).toEqual([['sort_order', { nullsFirst: false }], ['id']]);
      });

      it('answers not-found when no category is visible', async () => {
        mockSupabase._mockResponses.question_categories = { data: null, error: null };
        await expect(writer.getQuestionCategory(CATEGORY_ID)).resolves.toEqual({ type: 'not-found' });
        expect(chainsOf('questions')).toHaveLength(0);
      });

      it('answers failure for a read error of either table', async () => {
        mockSupabase._mockResponses.question_categories = { data: null, error: { code: '42501', message: 'x' } };
        await expect(writer.getQuestionCategory(CATEGORY_ID)).resolves.toEqual({ type: 'failure' });
        mockSupabase._mockResponses.question_categories = { data: CATEGORY, error: null };
        mockSupabase._mockResponses.questions = { data: null, error: { code: '57014', message: 'x' } };
        await expect(writer.getQuestionCategory(CATEGORY_ID)).resolves.toEqual({ type: 'failure' });
      });
    });

    describe('version-guarded writes', () => {
      it('setQuestionDraft names the read version byte for byte and answers saved with the new one', async () => {
        mockSupabase._mockResponses.questions = { data: { updated_at: NEW_VERSION }, error: null };
        await expect(writer.setQuestionDraft(QUESTION_ID, false, VERSION)).resolves.toEqual({
          type: 'saved',
          version: NEW_VERSION
        });
        const [chain] = chainsOf('questions');
        expect(chain.update).toHaveBeenCalledWith({ draft: false, updated_at: VERSION });
        expect(chain.update.mock.calls[0][0].updated_at).toBe('2026-12-13T10:00:00.123456+00:00');
        expect(chain.eq).toHaveBeenCalledWith('project_id', PROJECT_ID);
        expect(chain.eq).toHaveBeenCalledWith('id', QUESTION_ID);
        expect(chain.select).toHaveBeenCalledWith('updated_at');
      });

      it('setQuestionDraft answers changed for OV007 and forbidden for 42501', async () => {
        mockSupabase._mockResponses.questions = { data: null, error: { code: 'OV007', message: 'x' } };
        await expect(writer.setQuestionDraft(QUESTION_ID, true, VERSION)).resolves.toEqual({ type: 'changed' });
        mockSupabase._mockResponses.questions = { data: null, error: { code: '42501', message: 'x' } };
        await expect(writer.setQuestionDraft(QUESTION_ID, true, VERSION)).resolves.toEqual({ type: 'forbidden' });
      });

      it('setQuestionDraft answers failure for another code and for no row', async () => {
        mockSupabase._mockResponses.questions = { data: null, error: { code: '23514', message: 'x' } };
        await expect(writer.setQuestionDraft(QUESTION_ID, true, VERSION)).resolves.toEqual({ type: 'failure' });
        mockSupabase._mockResponses.questions = { data: null, error: null };
        await expect(writer.setQuestionDraft(QUESTION_ID, true, VERSION)).resolves.toEqual({ type: 'failure' });
      });

      it('setCategoryDraft names the read version and answers saved', async () => {
        mockSupabase._mockResponses.question_categories = { data: { updated_at: NEW_VERSION }, error: null };
        await expect(writer.setCategoryDraft(CATEGORY_ID, true, VERSION)).resolves.toEqual({
          type: 'saved',
          version: NEW_VERSION
        });
        const [chain] = chainsOf('question_categories');
        expect(chain.update).toHaveBeenCalledWith({ draft: true, updated_at: VERSION });
        expect(chain.eq).toHaveBeenCalledWith('project_id', PROJECT_ID);
        expect(chain.eq).toHaveBeenCalledWith('id', CATEGORY_ID);
      });

      it('setCategoryDraft maps OV007, 42501, another code and no row', async () => {
        mockSupabase._mockResponses.question_categories = { data: null, error: { code: 'OV007', message: 'x' } };
        await expect(writer.setCategoryDraft(CATEGORY_ID, false, VERSION)).resolves.toEqual({ type: 'changed' });
        mockSupabase._mockResponses.question_categories = { data: null, error: { code: '42501', message: 'x' } };
        await expect(writer.setCategoryDraft(CATEGORY_ID, false, VERSION)).resolves.toEqual({ type: 'forbidden' });
        mockSupabase._mockResponses.question_categories = { data: null, error: { code: 'XX000', message: 'x' } };
        await expect(writer.setCategoryDraft(CATEGORY_ID, false, VERSION)).resolves.toEqual({ type: 'failure' });
        mockSupabase._mockResponses.question_categories = { data: null, error: null };
        await expect(writer.setCategoryDraft(CATEGORY_ID, false, VERSION)).resolves.toEqual({ type: 'failure' });
      });

      it('updateQuestionCategory sends only the keys given, with the version', async () => {
        mockSupabase._mockResponses.question_categories = { data: { updated_at: NEW_VERSION }, error: null };
        await expect(writer.updateQuestionCategory(CATEGORY_ID, { name: { en: 'Tax' } }, VERSION)).resolves.toEqual({
          type: 'saved',
          version: NEW_VERSION
        });
        const [chain] = chainsOf('question_categories');
        expect(chain.update).toHaveBeenCalledWith({ name: { en: 'Tax' }, updated_at: VERSION });
        expect(chain.eq).toHaveBeenCalledWith('id', CATEGORY_ID);
      });

      it('updateQuestionCategory never writes a column outside the editable fields', async () => {
        mockSupabase._mockResponses.question_categories = { data: { updated_at: NEW_VERSION }, error: null };
        const changes = {
          category_type: 'info',
          election_ids: null,
          draft: false,
          sort_order: 9,
          external_id: 'x',
          color: { normal: '#000' },
          custom_data: {}
        } as unknown as Parameters<SupabaseAdminWriter['updateQuestionCategory']>[1];
        await writer.updateQuestionCategory(CATEGORY_ID, changes, VERSION);
        const [chain] = chainsOf('question_categories');
        expect(chain.update).toHaveBeenCalledWith({ category_type: 'info', election_ids: null, updated_at: VERSION });
      });

      it('updateQuestionCategory maps OV007, 42501, another code and no row', async () => {
        mockSupabase._mockResponses.question_categories = { data: null, error: { code: 'OV007', message: 'x' } };
        await expect(writer.updateQuestionCategory(CATEGORY_ID, { info: null }, VERSION)).resolves.toEqual({
          type: 'changed'
        });
        mockSupabase._mockResponses.question_categories = { data: null, error: { code: '42501', message: 'x' } };
        await expect(writer.updateQuestionCategory(CATEGORY_ID, { info: null }, VERSION)).resolves.toEqual({
          type: 'forbidden'
        });
        mockSupabase._mockResponses.question_categories = { data: null, error: { code: '22023', message: 'x' } };
        await expect(writer.updateQuestionCategory(CATEGORY_ID, { info: null }, VERSION)).resolves.toEqual({
          type: 'failure'
        });
        mockSupabase._mockResponses.question_categories = { data: null, error: null };
        await expect(writer.updateQuestionCategory(CATEGORY_ID, { info: null }, VERSION)).resolves.toEqual({
          type: 'failure'
        });
      });
    });

    describe('createQuestionCategory', () => {
      const FIELDS = {
        name: { en: 'Environment' },
        short_name: null,
        info: null,
        category_type: 'opinion',
        election_ids: null,
        constituency_ids: null,
        entity_type: null
      } as const;

      it('inserts a draft, after the last key, with a generated external id and the project', async () => {
        mockSupabase._mockResponses.question_categories = { data: [{ sort_order: 4.5 }], error: null };
        mockSupabase._inserts.question_categories = [{ data: { id: CATEGORY_ID }, error: null }];
        await expect(writer.createQuestionCategory({ ...FIELDS })).resolves.toEqual({
          type: 'created',
          id: CATEGORY_ID
        });
        const [maxChain] = chainsOf('question_categories');
        expect(maxChain.select).toHaveBeenCalledWith('sort_order');
        expect(maxChain.eq).toHaveBeenCalledWith('project_id', PROJECT_ID);
        expect(maxChain.order).toHaveBeenCalledWith('sort_order', { ascending: false, nullsFirst: true });
        expect(maxChain.limit).toHaveBeenCalledWith(1);
        const [payload] = insertPayloadsFor(mockSupabase, 'question_categories');
        expect(payload).toEqual({
          ...FIELDS,
          draft: true,
          sort_order: 5.5,
          external_id: expect.stringMatching(CATEGORY_EXTERNAL_ID_PATTERN),
          project_id: PROJECT_ID
        });
      });

      it('places the first category of a project at 0', async () => {
        mockSupabase._mockResponses.question_categories = { data: [], error: null };
        mockSupabase._inserts.question_categories = [{ data: { id: CATEGORY_ID }, error: null }];
        await writer.createQuestionCategory({ ...FIELDS });
        expect(insertPayloadsFor(mockSupabase, 'question_categories')[0].sort_order).toBe(0);
      });

      it('regenerates the external id once on a duplicate', async () => {
        mockSupabase._mockResponses.question_categories = { data: [{ sort_order: 0 }], error: null };
        mockSupabase._inserts.question_categories = [
          { data: null, error: { code: '23505', message: 'x' } },
          { data: { id: CATEGORY_ID }, error: null }
        ];
        await expect(writer.createQuestionCategory({ ...FIELDS })).resolves.toEqual({
          type: 'created',
          id: CATEGORY_ID
        });
        const payloads = insertPayloadsFor(mockSupabase, 'question_categories');
        expect(payloads).toHaveLength(2);
        expect(payloads[1].external_id).toMatch(CATEGORY_EXTERNAL_ID_PATTERN);
        expect(payloads[1].external_id).not.toBe(payloads[0].external_id);
      });

      it('answers failure on a second duplicate', async () => {
        mockSupabase._mockResponses.question_categories = { data: [{ sort_order: 0 }], error: null };
        mockSupabase._inserts.question_categories = [
          { data: null, error: { code: '23505', message: 'x' } },
          { data: null, error: { code: '23505', message: 'x' } }
        ];
        await expect(writer.createQuestionCategory({ ...FIELDS })).resolves.toEqual({ type: 'failure' });
        expect(insertPayloadsFor(mockSupabase, 'question_categories')).toHaveLength(2);
      });

      it('first keys the categories without a key, keeping their stored order, and places the new one after them', async () => {
        const KEYED = '33333333-3333-4333-8333-333333333331';
        const UNKEYED = '33333333-3333-4333-8333-333333333332';
        mockSupabase._mockResponses.question_categories = { data: [{ sort_order: null }], error: null };
        mockSupabase._pages.question_categories = [
          {
            data: [
              { id: KEYED, sort_order: 2 },
              { id: UNKEYED, sort_order: null }
            ],
            error: null
          }
        ];
        mockSupabase._pages.questions = [{ data: [], error: null }];
        mockSupabase._inserts.question_categories = [{ data: { id: CATEGORY_ID }, error: null }];
        mockSupabase.rpc.mockResolvedValueOnce({ data: null, error: null });
        await expect(writer.createQuestionCategory({ ...FIELDS })).resolves.toEqual({
          type: 'created',
          id: CATEGORY_ID
        });
        expect(mockSupabase.rpc).toHaveBeenCalledWith('admin_reorder_questions', {
          p_project_id: PROJECT_ID,
          p_order: [
            { category_id: KEYED, question_ids: [] },
            { category_id: UNKEYED, question_ids: [] }
          ],
          p_order_keys: { categories: [{ id: UNKEYED, sort_order: 3 }], questions: [] }
        });
        expect(insertPayloadsFor(mockSupabase, 'question_categories')[0].sort_order).toBe(4);
      });

      it('answers failure with no insert when keying the categories without a key is refused', async () => {
        mockSupabase._mockResponses.question_categories = { data: [{ sort_order: null }], error: null };
        mockSupabase._pages.question_categories = [{ data: [{ id: CATEGORY_ID, sort_order: null }], error: null }];
        mockSupabase._pages.questions = [{ data: [], error: null }];
        mockSupabase.rpc.mockResolvedValueOnce({ data: null, error: { code: '42501', message: 'x' } });
        await expect(writer.createQuestionCategory({ ...FIELDS })).resolves.toEqual({ type: 'failure' });
        expect(insertPayloadsFor(mockSupabase, 'question_categories')).toHaveLength(0);
      });

      it('answers forbidden for 42501 and failure for a failed order read', async () => {
        mockSupabase._mockResponses.question_categories = { data: [], error: null };
        mockSupabase._inserts.question_categories = [{ data: null, error: { code: '42501', message: 'x' } }];
        await expect(writer.createQuestionCategory({ ...FIELDS })).resolves.toEqual({ type: 'forbidden' });
        mockSupabase._mockResponses.question_categories = { data: null, error: { code: '57014', message: 'x' } };
        await expect(writer.createQuestionCategory({ ...FIELDS })).resolves.toEqual({ type: 'failure' });
        expect(insertPayloadsFor(mockSupabase, 'question_categories')).toHaveLength(1);
      });
    });

    describe('question editor', () => {
      const FIELDS: AdminQuestionFields = {
        name: { en: 'Taxes should be lowered.' },
        type: 'singleChoiceOrdinal',
        category_id: CATEGORY_ID,
        choices: QUESTION.choices,
        entity_type: ['candidate'],
        required: true
      };

      describe('listQuestionCategories', () => {
        it('reads the categories through the project filter in key order', async () => {
          mockSupabase._mockResponses.question_categories = { data: [CATEGORY], error: null };
          await expect(writer.listQuestionCategories()).resolves.toEqual({
            type: 'success',
            categories: [CATEGORY]
          });
          const [chain] = chainsOf('question_categories');
          expect(chain.select).toHaveBeenCalledWith(ADMIN_QUESTION_CATEGORY_COLUMNS);
          expect(chain.eq).toHaveBeenCalledWith('project_id', PROJECT_ID);
          expect(chain.order.mock.calls).toEqual([['sort_order', { nullsFirst: false }], ['id']]);
        });

        it('answers failure for a read error or a row out of shape', async () => {
          mockSupabase._mockResponses.question_categories = { data: null, error: { code: '42501', message: 'x' } };
          await expect(writer.listQuestionCategories()).resolves.toEqual({ type: 'failure' });
          mockSupabase._mockResponses.question_categories = { data: [{ ...CATEGORY, draft: 'no' }], error: null };
          await expect(writer.listQuestionCategories()).resolves.toEqual({ type: 'failure' });
        });
      });

      describe('nextSortOrder', () => {
        it('answers a key after the highest key of the category', async () => {
          mockSupabase._mockResponses.questions = { data: [{ sort_order: 4.5 }], error: null };
          await expect(writer.nextSortOrder(CATEGORY_ID)).resolves.toEqual({
            type: 'success',
            sortOrder: 5.5
          });
          const [chain] = chainsOf('questions');
          expect(chain.select).toHaveBeenCalledWith('sort_order');
          expect(chain.eq).toHaveBeenCalledWith('project_id', PROJECT_ID);
          expect(chain.eq).toHaveBeenCalledWith('category_id', CATEGORY_ID);
          expect(chain.order).toHaveBeenCalledWith('sort_order', { ascending: false, nullsFirst: true });
          expect(chain.limit).toHaveBeenCalledWith(1);
          expect(mockSupabase.rpc).not.toHaveBeenCalled();
        });

        it("keys the category's questions without a key, keeping their stored order, and answers a key after the highest", async () => {
          const OTHER_CATEGORY = '33333333-3333-4333-8333-333333333339';
          const Q1 = '44444444-4444-4444-8444-444444444441';
          const Q2 = '44444444-4444-4444-8444-444444444442';
          const Q3 = '44444444-4444-4444-8444-444444444443';
          const Q4 = '44444444-4444-4444-8444-444444444444';
          mockSupabase._mockResponses.questions = { data: [{ sort_order: null }], error: null };
          mockSupabase._pages.question_categories = [
            {
              data: [
                { id: CATEGORY_ID, sort_order: 0 },
                { id: OTHER_CATEGORY, sort_order: 1 }
              ],
              error: null
            }
          ];
          mockSupabase._pages.questions = [
            {
              data: [
                { id: Q1, category_id: CATEGORY_ID, sort_order: 1 },
                { id: Q2, category_id: CATEGORY_ID, sort_order: 2 },
                { id: Q3, category_id: CATEGORY_ID, sort_order: null },
                { id: Q4, category_id: OTHER_CATEGORY, sort_order: null }
              ],
              error: null
            }
          ];
          mockSupabase.rpc.mockResolvedValueOnce({ data: null, error: null });
          await expect(writer.nextSortOrder(CATEGORY_ID)).resolves.toEqual({ type: 'success', sortOrder: 4 });
          expect(mockSupabase.rpc).toHaveBeenCalledTimes(1);
          expect(mockSupabase.rpc).toHaveBeenCalledWith('admin_reorder_questions', {
            p_project_id: PROJECT_ID,
            p_order: [
              { category_id: CATEGORY_ID, question_ids: [Q1, Q2, Q3] },
              { category_id: OTHER_CATEGORY, question_ids: [Q4] }
            ],
            p_order_keys: { categories: [], questions: [{ id: Q3, sort_order: 3 }] }
          });
        });

        it('answers failure when keying the questions without a key is refused', async () => {
          mockSupabase._mockResponses.questions = { data: [{ sort_order: null }], error: null };
          mockSupabase._pages.question_categories = [{ data: [{ id: CATEGORY_ID, sort_order: 0 }], error: null }];
          mockSupabase._pages.questions = [
            { data: [{ id: QUESTION_ID, category_id: CATEGORY_ID, sort_order: null }], error: null }
          ];
          mockSupabase.rpc.mockResolvedValueOnce({ data: null, error: { code: '42501', message: 'x' } });
          await expect(writer.nextSortOrder(CATEGORY_ID)).resolves.toEqual({ type: 'failure' });
        });

        it('answers 0 for an empty category and failure for a read error', async () => {
          mockSupabase._mockResponses.questions = { data: [], error: null };
          await expect(writer.nextSortOrder(CATEGORY_ID)).resolves.toEqual({ type: 'success', sortOrder: 0 });
          mockSupabase._mockResponses.questions = { data: null, error: { code: '57014', message: 'x' } };
          await expect(writer.nextSortOrder(CATEGORY_ID)).resolves.toEqual({ type: 'failure' });
        });

        it("answers a key after the project's categories for null", async () => {
          mockSupabase._mockResponses.question_categories = { data: [{ sort_order: 2 }], error: null };
          await expect(writer.nextSortOrder(null)).resolves.toEqual({ type: 'success', sortOrder: 3 });
          const [chain] = chainsOf('question_categories');
          expect(chain.select).toHaveBeenCalledWith('sort_order');
          expect(chain.eq).toHaveBeenCalledWith('project_id', PROJECT_ID);
          expect(chain.eq).not.toHaveBeenCalledWith('category_id', expect.anything());
          expect(chain.limit).toHaveBeenCalledWith(1);
        });
      });

      describe('createQuestion', () => {
        it('inserts a draft, last in its category, with a generated external id and the project', async () => {
          mockSupabase._mockResponses.questions = { data: [{ sort_order: 4.5 }], error: null };
          mockSupabase._inserts.questions = [{ data: { id: QUESTION_ID }, error: null }];
          await expect(writer.createQuestion({ ...FIELDS })).resolves.toEqual({ type: 'created', id: QUESTION_ID });
          const [payload] = insertPayloadsFor(mockSupabase, 'questions');
          expect(payload).toEqual({
            ...FIELDS,
            draft: true,
            sort_order: 5.5,
            external_id: expect.stringMatching(QUESTION_EXTERNAL_ID_PATTERN),
            project_id: PROJECT_ID
          });
          expect(chainsOf('questions')[0].eq).toHaveBeenCalledWith('category_id', CATEGORY_ID);
        });

        it('places the first question of a category at 0', async () => {
          mockSupabase._mockResponses.questions = { data: [], error: null };
          mockSupabase._inserts.questions = [{ data: { id: QUESTION_ID }, error: null }];
          await writer.createQuestion({ ...FIELDS });
          expect(insertPayloadsFor(mockSupabase, 'questions')[0].sort_order).toBe(0);
        });

        it('writes none of the protected columns it is given', async () => {
          mockSupabase._mockResponses.questions = { data: [], error: null };
          mockSupabase._inserts.questions = [{ data: { id: QUESTION_ID }, error: null }];
          const tampered = { ...FIELDS, draft: false, external_id: 'mine', id: 'x', updated_at: VERSION };
          await writer.createQuestion(tampered);
          const [payload] = insertPayloadsFor(mockSupabase, 'questions');
          expect(payload.draft).toBe(true);
          expect(payload.external_id).toMatch(QUESTION_EXTERNAL_ID_PATTERN);
          expect(payload).not.toHaveProperty('id');
          expect(payload).not.toHaveProperty('updated_at');
        });

        it('regenerates the external id once on a duplicate', async () => {
          mockSupabase._mockResponses.questions = { data: [{ sort_order: 0 }], error: null };
          mockSupabase._inserts.questions = [
            { data: null, error: { code: '23505', message: 'x' } },
            { data: { id: QUESTION_ID }, error: null }
          ];
          await expect(writer.createQuestion({ ...FIELDS })).resolves.toEqual({ type: 'created', id: QUESTION_ID });
          const payloads = insertPayloadsFor(mockSupabase, 'questions');
          expect(payloads).toHaveLength(2);
          expect(payloads[1].external_id).toMatch(QUESTION_EXTERNAL_ID_PATTERN);
          expect(payloads[1].external_id).not.toBe(payloads[0].external_id);
        });

        it('answers failure on a second duplicate', async () => {
          mockSupabase._mockResponses.questions = { data: [{ sort_order: 0 }], error: null };
          mockSupabase._inserts.questions = [
            { data: null, error: { code: '23505', message: 'x' } },
            { data: null, error: { code: '23505', message: 'x' } }
          ];
          await expect(writer.createQuestion({ ...FIELDS })).resolves.toEqual({ type: 'failure' });
          expect(insertPayloadsFor(mockSupabase, 'questions')).toHaveLength(2);
        });

        it.each([
          ['42501', 'forbidden'],
          ['P0001', 'invalid'],
          ['23514', 'invalid'],
          ['22023', 'invalid'],
          ['XX000', 'failure']
        ])('answers %s as %s', async (code, type) => {
          mockSupabase._mockResponses.questions = { data: [], error: null };
          mockSupabase._inserts.questions = [{ data: null, error: { code, message: 'x' } }];
          await expect(writer.createQuestion({ ...FIELDS })).resolves.toEqual({ type });
          expect(insertPayloadsFor(mockSupabase, 'questions')).toHaveLength(1);
        });

        it('answers failure with no insert when the key read fails', async () => {
          mockSupabase._mockResponses.questions = { data: null, error: { code: '57014', message: 'x' } };
          await expect(writer.createQuestion({ ...FIELDS })).resolves.toEqual({ type: 'failure' });
          expect(insertPayloadsFor(mockSupabase, 'questions')).toHaveLength(0);
        });

        it('answers invalid with no read and no insert when no category or no type is given', async () => {
          await expect(writer.createQuestion({ name: { en: 'Orphan' } })).resolves.toEqual({ type: 'invalid' });
          await expect(writer.createQuestion({ ...FIELDS, type: undefined })).resolves.toEqual({ type: 'invalid' });
          expect(chainsOf('questions')).toHaveLength(0);
        });
      });

      describe('saveQuestion', () => {
        it('names only the changed columns and the read version byte for byte, and answers saved', async () => {
          mockSupabase._mockResponses.questions = { data: { updated_at: NEW_VERSION }, error: null };
          await expect(
            writer.saveQuestion(QUESTION_ID, { name: { en: 'New' }, required: false }, VERSION)
          ).resolves.toEqual({ type: 'saved', version: NEW_VERSION });
          const [chain] = chainsOf('questions');
          expect(chain.update).toHaveBeenCalledWith({ name: { en: 'New' }, required: false, updated_at: VERSION });
          expect(chain.eq).toHaveBeenCalledWith('project_id', PROJECT_ID);
          expect(chain.eq).toHaveBeenCalledWith('id', QUESTION_ID);
          expect(chain.select).toHaveBeenCalledWith('updated_at');
        });

        it('never writes the draft flag, the external id or the id', async () => {
          mockSupabase._mockResponses.questions = { data: { updated_at: NEW_VERSION }, error: null };
          const tampered = { info: null, draft: false, external_id: 'mine', id: 'x' };
          await writer.saveQuestion(QUESTION_ID, tampered, VERSION);
          expect(chainsOf('questions')[0].update).toHaveBeenCalledWith({ info: null, updated_at: VERSION });
        });

        it.each([
          ['OV007', 'changed'],
          ['OV012', 'answersInvalidated'],
          ['42501', 'forbidden'],
          ['P0001', 'invalid'],
          ['23514', 'invalid'],
          ['22023', 'invalid'],
          ['XX000', 'failure']
        ])('answers %s as %s', async (code, type) => {
          mockSupabase._mockResponses.questions = { data: null, error: { code, message: 'x' } };
          await expect(writer.saveQuestion(QUESTION_ID, { required: true }, VERSION)).resolves.toEqual({ type });
        });

        it('answers not-found when no row was updated and nothing was refused', async () => {
          mockSupabase._mockResponses.questions = { data: null, error: null };
          await expect(writer.saveQuestion(QUESTION_ID, { required: true }, VERSION)).resolves.toEqual({
            type: 'not-found'
          });
        });

        it('logs a failure by its code, never the database text', async () => {
          mockSupabase._mockResponses.questions = {
            data: null,
            error: { code: 'OV012', message: 'answers of entity 33333333-3333-4333-8333-333333333333' }
          };
          const answers = await withCapturedLogs(() => writer.saveQuestion(QUESTION_ID, { choices: [] }, VERSION));
          expect(answers.result).toEqual({ type: 'answersInvalidated' });
          expect(JSON.stringify(answers.records)).not.toContain('33333333');
          mockSupabase._mockResponses.questions = { data: null, error: { code: 'XX000', message: 'secret text' } };
          const { result, records } = await withCapturedLogs(() =>
            writer.saveQuestion(QUESTION_ID, { required: true }, VERSION)
          );
          expect(result).toEqual({ type: 'failure' });
          expect(records).toHaveLength(1);
          expect(JSON.stringify(records[0])).toContain('XX000');
          expect(JSON.stringify(records[0])).not.toContain('secret');
        });
      });

      describe('QUESTION_FIELD_KEYS', () => {
        it('lists every field a question write may name, and none of the protected columns', () => {
          expect([...QUESTION_FIELD_KEYS].sort()).toEqual(
            [
              'allow_open',
              'category_id',
              'choices',
              'constituency_ids',
              'custom_data',
              'election_ids',
              'entity_type',
              'info',
              'name',
              'required',
              'short_name',
              'sort_order',
              'type'
            ].sort()
          );
        });
      });
    });

    describe('deletes', () => {
      it('deleteQuestion deletes through the project filter and answers deleted', async () => {
        mockSupabase._mockResponses.questions = { data: [{ id: QUESTION_ID }], error: null };
        await expect(writer.deleteQuestion(QUESTION_ID)).resolves.toEqual({ type: 'deleted' });
        const [chain] = chainsOf('questions');
        expect(chain.delete).toHaveBeenCalled();
        expect(chain.eq).toHaveBeenCalledWith('project_id', PROJECT_ID);
        expect(chain.eq).toHaveBeenCalledWith('id', QUESTION_ID);
        expect(chain.select).toHaveBeenCalledWith('id');
      });

      it('deleteQuestion answers not-found, forbidden and failure', async () => {
        mockSupabase._mockResponses.questions = { data: [], error: null };
        await expect(writer.deleteQuestion(QUESTION_ID)).resolves.toEqual({ type: 'not-found' });
        mockSupabase._mockResponses.questions = { data: null, error: { code: '42501', message: 'x' } };
        await expect(writer.deleteQuestion(QUESTION_ID)).resolves.toEqual({ type: 'forbidden' });
        mockSupabase._mockResponses.questions = { data: null, error: { code: 'XX000', message: 'x' } };
        await expect(writer.deleteQuestion(QUESTION_ID)).resolves.toEqual({ type: 'failure' });
      });

      it('deleteQuestionCategory answers deleted, and notEmpty for 23503', async () => {
        mockSupabase._mockResponses.question_categories = { data: [{ id: CATEGORY_ID }], error: null };
        await expect(writer.deleteQuestionCategory(CATEGORY_ID)).resolves.toEqual({ type: 'deleted' });
        const [chain] = chainsOf('question_categories');
        expect(chain.eq).toHaveBeenCalledWith('project_id', PROJECT_ID);
        expect(chain.eq).toHaveBeenCalledWith('id', CATEGORY_ID);
        mockSupabase._mockResponses.question_categories = { data: null, error: { code: '23503', message: 'x' } };
        await expect(writer.deleteQuestionCategory(CATEGORY_ID)).resolves.toEqual({ type: 'notEmpty' });
      });

      it('deleteQuestionCategory answers not-found, forbidden and failure', async () => {
        mockSupabase._mockResponses.question_categories = { data: [], error: null };
        await expect(writer.deleteQuestionCategory(CATEGORY_ID)).resolves.toEqual({ type: 'not-found' });
        mockSupabase._mockResponses.question_categories = { data: null, error: { code: '42501', message: 'x' } };
        await expect(writer.deleteQuestionCategory(CATEGORY_ID)).resolves.toEqual({ type: 'forbidden' });
        mockSupabase._mockResponses.question_categories = { data: null, error: { code: 'XX000', message: 'x' } };
        await expect(writer.deleteQuestionCategory(CATEGORY_ID)).resolves.toEqual({ type: 'failure' });
      });
    });

    it("reaches only the two tables and the counts RPC on the adapter's own client", async () => {
      mockSupabase._mockResponses.question_categories = { data: [CATEGORY], error: null };
      mockSupabase._mockResponses.questions = { data: [QUESTION], error: null };
      mockSupabase.rpc.mockResolvedValue({ data: [], error: null });
      await writer.listQuestionsAndCategories();
      await writer.getQuestionAnswerCounts();
      await writer.deleteQuestion(QUESTION_ID);
      expect(new Set(tablesReached(mockSupabase))).toEqual(new Set(['question_categories', 'questions']));
      expect(mockSupabase.rpc.mock.calls.map((call) => call[0])).toEqual(['admin_question_answer_counts']);
      expect(mockSupabase.functions.invoke).not.toHaveBeenCalled();
    });
  });

  describe('question import', () => {
    /** A version with microseconds, which a pass through `Date` would truncate. */
    const VERSION = '2026-12-15T10:00:00.123456+00:00';
    const CATEGORY_ID = '11111111-1111-4111-8111-111111111111';
    const QUESTION_ID = '22222222-2222-4222-8222-222222222222';
    /** Text a database message could carry, which must never reach a log record. */
    const SECRET = 'answer of candidate Anna Example';

    const CATEGORY_ROW = {
      id: CATEGORY_ID,
      external_id: 'economy',
      name: { en: 'Economy' },
      short_name: null,
      info: null,
      election_ids: null,
      constituency_ids: null,
      entity_type: null,
      sort_order: 0,
      draft: false,
      updated_at: VERSION,
      category_type: 'opinion',
      color: null,
      image: { path: 'p/category.png' },
      subtype: null,
      custom_data: null,
      election_rounds: null
    };

    const QUESTION_ROW = {
      id: QUESTION_ID,
      external_id: 'q-1',
      name: { en: 'Taxes should be raised.' },
      short_name: null,
      info: null,
      election_ids: null,
      constituency_ids: null,
      entity_type: null,
      sort_order: 0,
      draft: true,
      updated_at: VERSION,
      category_id: CATEGORY_ID,
      type: 'text',
      choices: null,
      custom_data: null,
      allow_open: null,
      required: null,
      color: null,
      image: null,
      subtype: null,
      settings: null,
      election_rounds: null
    };

    const ITEMS = {
      question_categories: [{ external_id: 'economy', name: { en: 'Economy' } }],
      questions: [{ external_id: 'q-1', name: { en: 'Taxes should rise.' } }]
    };
    const VERSIONS = [
      { kind: 'category' as const, external_id: 'economy', updated_at: VERSION },
      { kind: 'question' as const, external_id: 'q-1', updated_at: null }
    ];

    describe('listQuestionInterchangeRows', () => {
      it('reads every column through the project filter, counts the images and answers the rows without them', async () => {
        mockSupabase._mockResponses.question_categories = { data: [CATEGORY_ROW], error: null };
        mockSupabase._mockResponses.questions = { data: [QUESTION_ROW], error: null };
        const result = await writer.listQuestionInterchangeRows();
        if (result.type !== 'success') throw new Error(`Expected success, got ${result.type}`);
        expect(result.imageCount).toBe(1);
        expect(result.categories).toEqual([{ ...CATEGORY_ROW, image: undefined }].map(({ image: _, ...row }) => row));
        expect(result.questions[0]).not.toHaveProperty('image');
        expect(result.questions[0].updated_at).toBe(VERSION);
        for (const [table, columns] of [
          ['question_categories', ADMIN_QUESTION_CATEGORY_INTERCHANGE_COLUMNS],
          ['questions', ADMIN_QUESTION_INTERCHANGE_COLUMNS]
        ] as const) {
          const chain = mockSupabase._chains.find((entry) => entry.table === table)!.chain;
          expect(chain.select).toHaveBeenCalledWith(columns);
          expect(chain.eq).toHaveBeenCalledWith('project_id', PROJECT_ID);
          expect(chain.eq).not.toHaveBeenCalledWith('draft', expect.anything());
        }
      });

      it.each([
        ['an extra column', { ...QUESTION_ROW, created_at: VERSION }],
        ['a missing column', (({ settings: _, ...row }) => row)(QUESTION_ROW)]
      ])('answers failure for a row with %s', async (_case, row) => {
        mockSupabase._mockResponses.question_categories = { data: [CATEGORY_ROW], error: null };
        mockSupabase._mockResponses.questions = { data: [row], error: null };
        const { result, records } = await withCapturedLogs(() => writer.listQuestionInterchangeRows());
        expect(result).toEqual({ type: 'failure' });
        expect(records.length).toBeGreaterThan(0);
      });

      it('answers failure, without throwing, for a read error', async () => {
        mockSupabase._mockResponses.question_categories = { data: null, error: { code: '42501', message: SECRET } };
        mockSupabase._mockResponses.questions = { data: [QUESTION_ROW], error: null };
        const { result, records } = await withCapturedLogs(() => writer.listQuestionInterchangeRows());
        expect(result).toEqual({ type: 'failure' });
        expect(JSON.stringify(records)).not.toContain(SECRET);
      });
    });

    describe('listScopeExternalIds', () => {
      it('reads the ids and external ids of both tables through the project filter', async () => {
        const election = { id: 'e1', external_id: 'el-1' };
        const constituency = { id: 'c1', external_id: null };
        mockSupabase._mockResponses.elections = { data: [election], error: null };
        mockSupabase._mockResponses.constituencies = { data: [constituency], error: null };
        await expect(writer.listScopeExternalIds()).resolves.toEqual({
          type: 'success',
          elections: [election],
          constituencies: [constituency]
        });
        for (const table of ['elections', 'constituencies']) {
          const chain = mockSupabase._chains.find((entry) => entry.table === table)!.chain;
          expect(chain.select).toHaveBeenCalledWith('id, external_id');
          expect(chain.eq).toHaveBeenCalledWith('project_id', PROJECT_ID);
        }
      });

      it('answers failure for a row out of shape and for a read error', async () => {
        mockSupabase._mockResponses.elections = { data: [{ id: 'e1', external_id: 'x', name: 'y' }], error: null };
        mockSupabase._mockResponses.constituencies = { data: [], error: null };
        await expect(writer.listScopeExternalIds()).resolves.toEqual({ type: 'failure' });
        mockSupabase._mockResponses.elections = { data: null, error: { code: '42501', message: 'x' } };
        await expect(writer.listScopeExternalIds()).resolves.toEqual({ type: 'failure' });
      });
    });

    describe('getProjectName', () => {
      it("reads the adapter's own project row and answers its name", async () => {
        mockSupabase._mockResponses.projects = { data: { name: 'Example election' }, error: null };
        await expect(writer.getProjectName()).resolves.toBe('Example election');
        const chain = mockSupabase._chains.find((entry) => entry.table === 'projects')!.chain;
        expect(chain.select).toHaveBeenCalledWith('name');
        expect(chain.eq).toHaveBeenCalledWith('id', PROJECT_ID);
      });

      it.each([
        ['no row', { data: null, error: null }],
        ['a read error', { data: null, error: { code: '42501', message: 'x' } }],
        ['a blank name', { data: { name: '  ' }, error: null }]
      ])('answers null for %s', async (_case, response) => {
        mockSupabase._mockResponses.projects = response;
        await expect(writer.getProjectName()).resolves.toBeNull();
      });
    });

    describe('questionAnswersFit', () => {
      const FIT_ITEMS = [{ external_id: 'q-1', type: 'singleChoiceOrdinal', choices: [] }];

      it("asks for the adapter's project and keys the verdicts by external id", async () => {
        mockSupabase.rpc.mockResolvedValueOnce({
          data: [
            { external_id: 'q-1', fits: false },
            { external_id: 'q-2', fits: true }
          ],
          error: null
        });
        await expect(writer.questionAnswersFit(FIT_ITEMS)).resolves.toEqual({
          type: 'success',
          fits: { 'q-1': false, 'q-2': true }
        });
        expect(mockSupabase.rpc).toHaveBeenCalledWith('admin_question_answers_fit', {
          p_project_id: PROJECT_ID,
          p_questions: FIT_ITEMS
        });
      });

      it.each([
        [
          'an error',
          () => mockSupabase.rpc.mockResolvedValueOnce({ data: null, error: { code: '22023', message: SECRET } })
        ],
        ['no answer', () => mockSupabase.rpc.mockResolvedValueOnce({ data: null, error: null })],
        [
          'a row out of shape',
          () => mockSupabase.rpc.mockResolvedValueOnce({ data: [{ external_id: 'q-1' }], error: null })
        ],
        ['a thrown client', () => mockSupabase.rpc.mockRejectedValueOnce(new Error(SECRET))]
      ])('answers failure for %s, logging no message text', async (_case, arrange) => {
        arrange();
        const { result, records } = await withCapturedLogs(() => writer.questionAnswersFit(FIT_ITEMS));
        expect(result).toEqual({ type: 'failure' });
        expect(JSON.stringify(records)).not.toContain(SECRET);
      });
    });

    describe('importQuestions', () => {
      it("sends the items and versions unchanged for the adapter's project and answers the summed counts", async () => {
        mockSupabase.rpc.mockResolvedValueOnce({
          data: { question_categories: { created: 0, updated: 1 }, questions: { created: 1, updated: 0 } },
          error: null
        });
        await expect(writer.importQuestions(ITEMS, VERSIONS)).resolves.toEqual({
          type: 'imported',
          created: 1,
          updated: 1
        });
        expect(mockSupabase.rpc).toHaveBeenCalledTimes(1);
        const [name, args] = mockSupabase.rpc.mock.calls[0] as [string, Record<string, unknown>];
        expect(name).toBe('admin_import_questions');
        expect(args).toEqual({ p_project_id: PROJECT_ID, p_data: ITEMS, p_versions: VERSIONS });
        expect((args.p_versions as typeof VERSIONS)[0].updated_at).toBe(VERSION);
        expect(mockSupabase.from).not.toHaveBeenCalled();
      });

      it.each([
        ['OV007', 'changed'],
        ['OV012', 'answersInvalidated'],
        ['42501', 'forbidden'],
        ['P0001', 'invalid'],
        ['23514', 'invalid'],
        ['22023', 'invalid'],
        ['XX000', 'failure'],
        ['57014', 'failure']
      ])('maps the SQLSTATE %s to %s and logs the code alone', async (code, type) => {
        mockSupabase.rpc.mockResolvedValueOnce({ data: null, error: { code, message: SECRET, details: SECRET } });
        const { result, records } = await withCapturedLogs(() => writer.importQuestions(ITEMS, VERSIONS));
        expect(result).toEqual({ type });
        expect(records).toHaveLength(1);
        expect(records[0].attributes).toEqual({ call: 'admin_import_questions', code });
        expect(JSON.stringify(records)).not.toContain(SECRET);
      });

      it('answers failure for a thrown client, logging no message text', async () => {
        mockSupabase.rpc.mockRejectedValueOnce(new Error(SECRET));
        const { result, records } = await withCapturedLogs(() => writer.importQuestions(ITEMS, VERSIONS));
        expect(result).toEqual({ type: 'failure' });
        expect(JSON.stringify(records)).not.toContain(SECRET);
      });

      it.each([
        ['no answer', null],
        ['an unknown collection', { elections: { created: 1, updated: 0 } }],
        ['a negative count', { questions: { created: -1, updated: 0 } }]
      ])('answers failure for %s', async (_case, data) => {
        mockSupabase.rpc.mockResolvedValueOnce({ data, error: null });
        await expect(writer.importQuestions(ITEMS, VERSIONS)).resolves.toEqual({ type: 'failure' });
      });
    });
  });

  describe('project administration', () => {
    const ACCOUNT = '55555555-5555-4555-8555-555555555555';
    const OTHER_PROJECT = '66666666-6666-4666-8666-666666666666';
    const NEW_PROJECT = '77777777-7777-4777-8777-777777777777';
    const GRANT = '88888888-8888-4888-8888-888888888888';
    const TIME = '2026-12-01T10:00:00.123456+00:00';
    const USER_PROJECT = {
      project_id: OTHER_PROJECT,
      account_id: ACCOUNT,
      name: 'Municipal election',
      status: 'active',
      default_locale: 'en',
      role: { scope: 'account', role: 'admin' },
      permissions: ['project.read_structure']
    };
    const PEOPLE = {
      grants: {
        rows: [
          {
            grant_id: GRANT,
            user_id: 'u1',
            email: 'editor@example.test',
            scope: 'project',
            role: 'editor',
            target_type: null,
            target_id: PROJECT_ID,
            created_at: TIME
          }
        ],
        total: 1
      },
      invitations: { rows: [], total: 0 }
    };
    const ACROSS_PAGE = {
      rows: [],
      total: 0,
      projects: [
        {
          id: OTHER_PROJECT,
          name: 'Municipal election',
          default_locale: 'en',
          may_resolve_nominations: false,
          may_resolve_names: true
        }
      ]
    };

    /** The arguments of the last `rpc` call, serialized, to assert that the adapter's own project is not among them. */
    function lastRpcArguments(): string {
      return JSON.stringify(mockSupabase.rpc.mock.lastCall?.[1] ?? null);
    }

    describe('createProject', () => {
      it('asks for the project in the named account and answers its id, without sending the adapter project', async () => {
        mockSupabase.rpc.mockResolvedValue({ data: NEW_PROJECT, error: null });
        await expect(
          writer.createProject({ accountId: ACCOUNT, name: 'Regional election', defaultLocale: 'fi' })
        ).resolves.toEqual({ type: 'ok', projectId: NEW_PROJECT });
        expect(mockSupabase.rpc).toHaveBeenLastCalledWith('create_project', {
          p_account_id: ACCOUNT,
          p_name: 'Regional election',
          p_default_locale: 'fi'
        });
        expect(lastRpcArguments()).not.toContain(PROJECT_ID);
        await writer.createProject({
          accountId: ACCOUNT,
          name: 'Regional election',
          defaultLocale: 'fi',
          locales: ['fi', 'sv'],
          subdomain: 'regional'
        });
        expect(mockSupabase.rpc).toHaveBeenLastCalledWith('create_project', {
          p_account_id: ACCOUNT,
          p_name: 'Regional election',
          p_default_locale: 'fi',
          p_locales: ['fi', 'sv'],
          p_subdomain: 'regional'
        });
        expect(lastRpcArguments()).not.toContain(PROJECT_ID);
      });

      it.each<[string, Array<string> | undefined, string]>([
        ['a default outside the pool', undefined, 'da'],
        ['a locale outside the pool', ['fi', 'da'], 'fi'],
        ['an empty list', [], 'fi'],
        ['a repeat', ['fi', 'fi'], 'fi'],
        ['a default outside the list', ['fi', 'en'], 'sv']
      ])('refuses %s as invalid-locales without a request', async (_label, locales, defaultLocale) => {
        mockSupabase.rpc.mockClear();
        await expect(
          writer.createProject({ accountId: ACCOUNT, name: 'Regional election', defaultLocale, locales })
        ).resolves.toEqual({ type: 'invalid-locales' });
        expect(mockSupabase.rpc).not.toHaveBeenCalled();
      });

      it('sends a subset of the pool as given, and no list when none is given', async () => {
        mockSupabase.rpc.mockResolvedValue({ data: NEW_PROJECT, error: null });
        await expect(
          writer.createProject({
            accountId: ACCOUNT,
            name: 'Regional election',
            defaultLocale: 'fi',
            locales: ['fi', 'en']
          })
        ).resolves.toEqual({ type: 'ok', projectId: NEW_PROJECT });
        expect(mockSupabase.rpc).toHaveBeenLastCalledWith('create_project', {
          p_account_id: ACCOUNT,
          p_name: 'Regional election',
          p_default_locale: 'fi',
          p_locales: ['fi', 'en']
        });
        await writer.createProject({ accountId: ACCOUNT, name: 'Regional election', defaultLocale: 'en' });
        expect(mockSupabase.rpc).toHaveBeenLastCalledWith('create_project', {
          p_account_id: ACCOUNT,
          p_name: 'Regional election',
          p_default_locale: 'en'
        });
      });

      it.each([
        ['42501', 'forbidden'],
        ['P0002', 'not-found'],
        ['22023', 'invalid'],
        ['OV101', 'invalid-label'],
        ['OV102', 'reserved-label'],
        ['OV103', 'no-tenant-zone'],
        ['23505', 'host-taken'],
        ['XX000', 'failure']
      ])('answers %s as %s', async (code, type) => {
        mockSupabase.rpc.mockResolvedValue({ data: null, error: { code, message: 'x' } });
        await expect(
          writer.createProject({ accountId: ACCOUNT, name: 'Regional election', defaultLocale: 'fi' })
        ).resolves.toEqual({ type });
      });

      it.each([
        [
          'the locales check',
          'new row for relation "projects" violates check constraint "projects_locales_check"',
          'invalid-locales'
        ],
        [
          'the host shape check',
          'new row for relation "project_domains" violates check constraint "project_domains_host_shape_check"',
          'invalid'
        ],
        ['no named constraint', 'x', 'invalid']
      ])('answers 23514 naming %s as the matching outcome', async (_what, message, type) => {
        mockSupabase.rpc.mockResolvedValue({ data: null, error: { code: '23514', message, details: null } });
        await expect(
          writer.createProject({ accountId: ACCOUNT, name: 'Regional election', defaultLocale: 'fi' })
        ).resolves.toEqual({ type });
      });

      it('logs a failure by the call and the code alone, and answers failure for a reply that is no id', async () => {
        mockSupabase.rpc.mockResolvedValueOnce({ data: null, error: { code: 'XX000', message: 'x' } });
        const { records } = await withCapturedLogs(() =>
          writer.createProject({
            accountId: ACCOUNT,
            name: 'Secret election',
            defaultLocale: 'fi',
            subdomain: 'secret-host'
          })
        );
        expect(records).toHaveLength(1);
        const logged = JSON.stringify(records);
        expect(logged).toContain('create_project');
        expect(logged).toContain('XX000');
        expect(logged).not.toContain('Secret election');
        expect(logged).not.toContain('secret-host');
        expect(logged).not.toContain(ACCOUNT);
        mockSupabase.rpc.mockResolvedValueOnce({ data: { id: NEW_PROJECT }, error: null });
        await expect(
          writer.createProject({ accountId: ACCOUNT, name: 'Regional election', defaultLocale: 'fi' })
        ).resolves.toEqual({ type: 'failure' });
      });
    });

    describe('setProjectStatus', () => {
      it('sets the status of the named project, not the adapter project', async () => {
        mockSupabase.rpc.mockResolvedValue({ data: null, error: null });
        await expect(writer.setProjectStatus(OTHER_PROJECT, 'suspended')).resolves.toEqual({ type: 'ok' });
        expect(mockSupabase.rpc).toHaveBeenLastCalledWith('set_project_status', {
          p_project_id: OTHER_PROJECT,
          p_status: 'suspended'
        });
        expect(lastRpcArguments()).not.toContain(PROJECT_ID);
      });

      it.each([
        ['42501', 'forbidden'],
        ['P0002', 'not-found'],
        ['22023', 'invalid'],
        ['OV106', 'failure']
      ])('answers %s as %s', async (code, type) => {
        mockSupabase.rpc.mockResolvedValue({ data: null, error: { code, message: 'x' } });
        await expect(writer.setProjectStatus(OTHER_PROJECT, 'archived')).resolves.toEqual({ type });
      });
    });

    describe('listMyProjects', () => {
      it('asks with no argument and answers the parsed projects', async () => {
        mockSupabase.rpc.mockResolvedValue({ data: [USER_PROJECT], error: null });
        await expect(writer.listMyProjects()).resolves.toEqual({ type: 'ok', projects: [USER_PROJECT] });
        expect(mockSupabase.rpc).toHaveBeenLastCalledWith('get_user_projects');
        expect(lastRpcArguments()).not.toContain(PROJECT_ID);
      });

      it('answers failure for an error and for an entry with an extra key, logging the refused path and not the value', async () => {
        mockSupabase.rpc.mockResolvedValueOnce({ data: null, error: { code: '42501', message: 'x' } });
        await expect(writer.listMyProjects()).resolves.toEqual({ type: 'failure' });
        mockSupabase.rpc.mockResolvedValueOnce({
          data: [{ ...USER_PROJECT, code_hash: 'hidden-hash-value' }],
          error: null
        });
        const { result, records } = await withCapturedLogs(() => writer.listMyProjects());
        expect(result).toEqual({ type: 'failure' });
        const logged = JSON.stringify(records);
        expect(logged).toContain('get_user_projects');
        expect(logged).not.toContain('hidden-hash-value');
        expect(logged).not.toContain('Municipal election');
      });
    });

    describe('listProjectPeople', () => {
      it("asks for one page of the adapter's project, and sends the scope only when given", async () => {
        mockSupabase.rpc.mockResolvedValue({ data: PEOPLE, error: null });
        await expect(writer.listProjectPeople({ page: 1 })).resolves.toEqual({ type: 'ok', people: PEOPLE });
        expect(mockSupabase.rpc).toHaveBeenLastCalledWith('admin_project_people', {
          p_project_id: PROJECT_ID,
          p_offset: 0,
          p_limit: 50
        });
        await writer.listProjectPeople({ scope: 'entity', page: 3 });
        expect(mockSupabase.rpc).toHaveBeenLastCalledWith('admin_project_people', {
          p_project_id: PROJECT_ID,
          p_scope: 'entity',
          p_offset: 100,
          p_limit: 50
        });
      });

      it('answers forbidden, invalid and failure', async () => {
        mockSupabase.rpc.mockResolvedValueOnce({ data: null, error: { code: '42501', message: 'x' } });
        await expect(writer.listProjectPeople({ page: 1 })).resolves.toEqual({ type: 'forbidden' });
        mockSupabase.rpc.mockResolvedValueOnce({ data: null, error: { code: '22023', message: 'x' } });
        await expect(writer.listProjectPeople({ page: 1 })).resolves.toEqual({ type: 'invalid' });
        mockSupabase.rpc.mockResolvedValueOnce({ data: null, error: { code: 'XX000', message: 'x' } });
        await expect(writer.listProjectPeople({ page: 1 })).resolves.toEqual({ type: 'failure' });
      });

      it('answers failure for a grant row with an extra key, logging the refused path and not the value', async () => {
        const leaked = { ...PEOPLE.grants.rows[0], code_hash: 'hidden-hash-value' };
        mockSupabase.rpc.mockResolvedValue({ data: { ...PEOPLE, grants: { rows: [leaked], total: 1 } }, error: null });
        const { result, records } = await withCapturedLogs(() => writer.listProjectPeople({ page: 1 }));
        expect(result).toEqual({ type: 'failure' });
        const logged = JSON.stringify(records);
        expect(logged).toContain('admin_project_people');
        expect(logged).toContain('grants.rows.0');
        expect(logged).not.toContain('hidden-hash-value');
        expect(logged).not.toContain('editor@example.test');
      });
    });

    describe('revokeGrant', () => {
      it("revokes the grant in the adapter's project", async () => {
        mockSupabase.rpc.mockResolvedValue({ data: null, error: null });
        await expect(writer.revokeGrant(GRANT)).resolves.toEqual({ type: 'ok' });
        expect(mockSupabase.rpc).toHaveBeenLastCalledWith('admin_revoke_grant', {
          p_project_id: PROJECT_ID,
          p_grant_id: GRANT
        });
      });

      it.each([
        ['42501', 'forbidden'],
        ['P0002', 'not-found'],
        ['22023', 'invalid'],
        ['OV106', 'own-authority'],
        ['XX000', 'failure']
      ])('answers %s as %s', async (code, type) => {
        mockSupabase.rpc.mockResolvedValue({ data: null, error: { code, message: 'x' } });
        await expect(writer.revokeGrant(GRANT)).resolves.toEqual({ type });
      });
    });

    describe('listPendingTasksAcross', () => {
      it('asks for every reachable project, kind and text with null, and never sends the adapter project', async () => {
        mockSupabase.rpc.mockResolvedValue({ data: ACROSS_PAGE, error: null });
        await expect(writer.listPendingTasksAcross({ page: 1 })).resolves.toEqual({ type: 'ok', page: ACROSS_PAGE });
        expect(mockSupabase.rpc).toHaveBeenLastCalledWith('admin_pending_tasks_across', {
          p_project_ids: null,
          p_kind: null,
          p_search: null,
          p_offset: 0,
          p_limit: 50
        });
        expect(lastRpcArguments()).not.toContain(PROJECT_ID);
        await writer.listPendingTasksAcross({
          projectIds: [OTHER_PROJECT],
          kind: 'unconfirmed',
          search: 'green',
          page: 3
        });
        expect(mockSupabase.rpc).toHaveBeenLastCalledWith('admin_pending_tasks_across', {
          p_project_ids: [OTHER_PROJECT],
          p_kind: 'unconfirmed',
          p_search: 'green',
          p_offset: 100,
          p_limit: 50
        });
        expect(lastRpcArguments()).not.toContain(PROJECT_ID);
      });

      it('answers invalid for 22023 and failure for another code', async () => {
        mockSupabase.rpc.mockResolvedValueOnce({ data: null, error: { code: '22023', message: 'x' } });
        await expect(writer.listPendingTasksAcross({ page: 1 })).resolves.toEqual({ type: 'invalid' });
        mockSupabase.rpc.mockResolvedValueOnce({ data: null, error: { code: '42501', message: 'x' } });
        await expect(writer.listPendingTasksAcross({ page: 1 })).resolves.toEqual({ type: 'failure' });
      });

      it('answers failure for a page with an extra key, logging the refused path and not the value', async () => {
        mockSupabase.rpc.mockResolvedValue({ data: { ...ACROSS_PAGE, leaked: 'hidden-value' }, error: null });
        const { result, records } = await withCapturedLogs(() => writer.listPendingTasksAcross({ page: 1 }));
        expect(result).toEqual({ type: 'failure' });
        const logged = JSON.stringify(records);
        expect(logged).toContain('admin_pending_tasks_across');
        expect(logged).not.toContain('hidden-value');
        expect(logged).not.toContain('Municipal election');
      });
    });
  });
  describe('project people writes', () => {
    const INVITATION = '99999999-9999-4999-8999-999999999999';
    const EXPIRES = '2027-01-01T00:00:00+00:00';
    const ITEM = {
      id: INVITATION,
      scope: 'project',
      target_type: null,
      target_id: PROJECT_ID,
      role: 'editor',
      email: 'person@example.org',
      expires_at: null,
      code: null,
      entity_confirmed: null
    };

    describe('inviteProjectMember', () => {
      it("invites the checked address to the adapter's project and answers the invitation", async () => {
        mockSupabase.rpc.mockResolvedValue({ data: [ITEM], error: null });
        await expect(writer.inviteProjectMember('editor', ' Person@Example.org ')).resolves.toEqual({
          type: 'ok',
          invitationId: INVITATION
        });
        expect(mockSupabase.rpc).toHaveBeenLastCalledWith('create_invitations', {
          p_project_id: PROJECT_ID,
          p_invitations: [{ scope: 'project', role: 'editor', email: 'person@example.org' }],
          p_confirm_entity: false
        });
      });

      it('sends the expiry on the item when given', async () => {
        mockSupabase.rpc.mockResolvedValue({ data: [{ ...ITEM, role: 'admin', expires_at: EXPIRES }], error: null });
        await expect(writer.inviteProjectMember('admin', 'person@example.org', EXPIRES)).resolves.toEqual({
          type: 'ok',
          invitationId: INVITATION
        });
        expect(mockSupabase.rpc).toHaveBeenLastCalledWith('create_invitations', {
          p_project_id: PROJECT_ID,
          p_invitations: [{ scope: 'project', role: 'admin', email: 'person@example.org', expires_at: EXPIRES }],
          p_confirm_entity: false
        });
      });

      it.each([
        ['23505', 'duplicate'],
        ['42501', 'forbidden'],
        ['22023', 'invalid'],
        ['XX000', 'failure']
      ])('answers %s as %s', async (code, type) => {
        mockSupabase.rpc.mockResolvedValue({ data: null, error: { code, message: 'x' } });
        await expect(writer.inviteProjectMember('editor', 'person@example.org')).resolves.toEqual({ type });
      });

      it('answers failure for a reply of two items or with an extra key, and logs no address', async () => {
        mockSupabase.rpc.mockResolvedValueOnce({ data: [ITEM, ITEM], error: null });
        await expect(writer.inviteProjectMember('editor', 'person@example.org')).resolves.toEqual({ type: 'failure' });
        mockSupabase.rpc.mockResolvedValueOnce({ data: [{ ...ITEM, code_hash: 'hidden' }], error: null });
        const { result, records } = await withCapturedLogs(() =>
          writer.inviteProjectMember('editor', 'person@example.org')
        );
        expect(result).toEqual({ type: 'failure' });
        const logged = JSON.stringify(records);
        expect(logged).toContain('create_invitations');
        expect(logged).not.toContain('person@example.org');
      });

      it.each(['person.example.org', 'per son@example.org', 'person@example', 'x@bank-auth.placeholder', '   '])(
        'answers invalid for %j without calling the database',
        async (address) => {
          await expect(writer.inviteProjectMember('editor', address)).resolves.toEqual({ type: 'invalid' });
          expect(mockSupabase.rpc).not.toHaveBeenCalled();
        }
      );
    });

    describe('deleteInvitation', () => {
      it("deletes one open invitation of the adapter's project through the scoped table", async () => {
        mockSupabase._mockResponses.invitations = { data: [{ id: INVITATION }], error: null };
        await expect(writer.deleteInvitation(INVITATION)).resolves.toEqual({ type: 'ok' });
        expect(tablesReached(mockSupabase)).toEqual(['invitations']);
        const [{ chain }] = mockSupabase._chains;
        expect(chain.delete).toHaveBeenCalledTimes(1);
        expect(chain.eq).toHaveBeenCalledWith('project_id', PROJECT_ID);
        expect(chain.eq).toHaveBeenCalledWith('id', INVITATION);
        expect(chain.is).toHaveBeenCalledWith('claimed_at', null);
        expect(chain.select).toHaveBeenCalledWith('id');
      });

      it('answers not-deleted for no row and failure for an error, logged by call and code', async () => {
        mockSupabase._mockResponses.invitations = { data: [], error: null };
        await expect(writer.deleteInvitation(INVITATION)).resolves.toEqual({ type: 'not-deleted' });
        mockSupabase._mockResponses.invitations = { data: null, error: { code: '42501', message: 'x' } };
        const { result, records } = await withCapturedLogs(() => writer.deleteInvitation(INVITATION));
        expect(result).toEqual({ type: 'failure' });
        const logged = JSON.stringify(records);
        expect(logged).toContain('invitations.delete');
        expect(logged).toContain('42501');
        expect(logged).not.toContain(INVITATION);
      });
    });
  });

  describe('project features and the contact opt-in', () => {
    const OTHER_PROJECT = '66666666-6666-4666-8666-666666666666';

    describe('setProjectFeatures', () => {
      it('writes the list of the named project, not the adapter project', async () => {
        mockSupabase.rpc.mockResolvedValue({ data: null, error: null });
        await expect(writer.setProjectFeatures(OTHER_PROJECT, ['llm'])).resolves.toEqual({ type: 'ok' });
        expect(mockSupabase.rpc).toHaveBeenLastCalledWith('set_project_features', {
          p_project_id: OTHER_PROJECT,
          p_features: ['llm']
        });
        expect(JSON.stringify(mockSupabase.rpc.mock.lastCall?.[1])).not.toContain(PROJECT_ID);
      });

      it('passes a NULL list to reset the project to the deployment default', async () => {
        mockSupabase.rpc.mockResolvedValue({ data: null, error: null });
        await expect(writer.setProjectFeatures(OTHER_PROJECT, null)).resolves.toEqual({ type: 'ok' });
        expect(mockSupabase.rpc).toHaveBeenLastCalledWith('set_project_features', {
          p_project_id: OTHER_PROJECT,
          p_features: null
        });
      });

      it.each([
        ['42501', 'forbidden'],
        ['P0002', 'not-found'],
        ['22023', 'invalid'],
        ['23514', 'invalid'],
        ['OV106', 'failure']
      ])('answers %s as %s', async (code, type) => {
        mockSupabase.rpc.mockResolvedValue({ data: null, error: { code, message: 'x' } });
        await expect(writer.setProjectFeatures(OTHER_PROJECT, ['x'])).resolves.toEqual({ type });
      });

      it('logs a refusal by call and code, never the list', async () => {
        mockSupabase.rpc.mockResolvedValue({ data: null, error: { code: '42501', message: 'x' } });
        const { records } = await withCapturedLogs(() => writer.setProjectFeatures(OTHER_PROJECT, ['secretword']));
        const logged = JSON.stringify(records);
        expect(logged).toContain('set_project_features');
        expect(logged).toContain('42501');
        expect(logged).not.toContain('secretword');
      });
    });

    describe('setProjectLocales', () => {
      it('writes the subset and the default of the named project, not the adapter project', async () => {
        mockSupabase.rpc.mockResolvedValue({ data: null, error: null });
        await expect(writer.setProjectLocales(OTHER_PROJECT, ['fi', 'en'], 'fi')).resolves.toEqual({ type: 'ok' });
        expect(mockSupabase.rpc).toHaveBeenLastCalledWith('set_project_locales', {
          p_project_id: OTHER_PROJECT,
          p_locales: ['fi', 'en'],
          p_default_locale: 'fi'
        });
        expect(JSON.stringify(mockSupabase.rpc.mock.lastCall?.[1])).not.toContain(PROJECT_ID);
      });

      it('passes a NULL list to offer every supported locale', async () => {
        mockSupabase.rpc.mockResolvedValue({ data: null, error: null });
        await expect(writer.setProjectLocales(OTHER_PROJECT, null, 'en')).resolves.toEqual({ type: 'ok' });
        expect(mockSupabase.rpc).toHaveBeenLastCalledWith('set_project_locales', {
          p_project_id: OTHER_PROJECT,
          p_locales: null,
          p_default_locale: 'en'
        });
      });

      it.each<[string, Array<string> | null, string]>([
        ['a locale outside the pool', ['fi', 'da'], 'fi'],
        ['an empty list', [], 'fi'],
        ['a repeat', ['fi', 'fi'], 'fi'],
        ['a default outside the list', ['fi', 'en'], 'sv'],
        ['a default outside the pool', null, 'da']
      ])('refuses %s as invalid without a request', async (_label, locales, defaultLocale) => {
        mockSupabase.rpc.mockClear();
        await expect(writer.setProjectLocales(OTHER_PROJECT, locales, defaultLocale)).resolves.toEqual({
          type: 'invalid'
        });
        expect(mockSupabase.rpc).not.toHaveBeenCalled();
      });

      it.each([
        ['42501', 'forbidden'],
        ['P0002', 'not-found'],
        ['22023', 'invalid'],
        ['23514', 'invalid'],
        ['OV106', 'failure']
      ])('answers %s as %s', async (code, type) => {
        mockSupabase.rpc.mockResolvedValue({ data: null, error: { code, message: 'x' } });
        await expect(writer.setProjectLocales(OTHER_PROJECT, ['en'], 'en')).resolves.toEqual({ type });
      });

      it('logs a refusal by call and code', async () => {
        mockSupabase.rpc.mockResolvedValue({ data: null, error: { code: '42501', message: 'x' } });
        const { records } = await withCapturedLogs(() => writer.setProjectLocales(OTHER_PROJECT, ['sv'], 'sv'));
        const logged = JSON.stringify(records);
        expect(logged).toContain('set_project_locales');
        expect(logged).toContain('42501');
      });
    });

    describe('getEnabledFeatures', () => {
      it("reads the adapter's project and answers the parsed list", async () => {
        mockSupabase.rpc.mockResolvedValue({ data: ['llm'], error: null });
        await expect(writer.getEnabledFeatures()).resolves.toEqual({ type: 'ok', features: ['llm'] });
        expect(mockSupabase.rpc).toHaveBeenLastCalledWith('project_features', { p_project_id: PROJECT_ID });
      });

      it('answers an empty list as ok', async () => {
        mockSupabase.rpc.mockResolvedValue({ data: [], error: null });
        await expect(writer.getEnabledFeatures()).resolves.toEqual({ type: 'ok', features: [] });
      });

      it.each([[['LLM']], ['llm'], [['llm', 'llm']], [null]])('answers %j as failure', async (data) => {
        mockSupabase.rpc.mockResolvedValue({ data, error: null });
        await expect(writer.getEnabledFeatures()).resolves.toEqual({ type: 'failure' });
      });

      it.each([
        ['42501', 'forbidden'],
        ['P0002', 'failure'],
        ['22023', 'failure']
      ])('answers %s as %s', async (code, type) => {
        mockSupabase.rpc.mockResolvedValue({ data: null, error: { code, message: 'x' } });
        await expect(writer.getEnabledFeatures()).resolves.toEqual({ type });
      });
    });

    describe('setAdminContactOptIn', () => {
      it.each([true, false])("records the caller's opt-in %s on the adapter's project", async (optIn) => {
        mockSupabase.rpc.mockResolvedValue({ data: null, error: null });
        await expect(writer.setAdminContactOptIn(optIn)).resolves.toEqual({ type: 'ok' });
        expect(mockSupabase.rpc).toHaveBeenLastCalledWith('set_admin_contact_opt_in', {
          p_project_id: PROJECT_ID,
          p_opt_in: optIn
        });
      });

      it.each([
        ['42501', 'forbidden'],
        ['22023', 'invalid'],
        ['P0002', 'failure']
      ])('answers %s as %s', async (code, type) => {
        mockSupabase.rpc.mockResolvedValue({ data: null, error: { code, message: 'x' } });
        await expect(writer.setAdminContactOptIn(true)).resolves.toEqual({ type });
      });
    });

    describe('support tickets', () => {
      const TICKET = '55555555-5555-4555-8555-555555555555';
      const VERSION = '2026-12-18T10:00:00.123456+00:00';
      const ROW = {
        id: TICKET,
        reference: 'AB12CD34',
        version: VERSION,
        created_at: '2026-12-18T09:00:00+00:00',
        status: 'open',
        category: 'sign-in',
        message: 'A private message',
        reply_email: 'reporter@example.org',
        reply_verified: false,
        reporter_signed_in: false,
        entity: null,
        context: { app: 'voter' },
        user_agent: 'UA',
        notified_at: null,
        notify_state: null,
        resolved_at: null,
        resolution_note: null,
        purged: false
      };
      const PAGE = {
        rows: [ROW],
        total: 1,
        may_resolve: true,
        opted_in: false,
        may_opt_in: true,
        default_locale: 'en'
      };
      const ACROSS = {
        rows: [{ project_id: PROJECT_ID, ticket: ROW }],
        total: 1,
        projects: [{ id: PROJECT_ID, name: 'Project', default_locale: 'en', may_resolve: true }]
      };

      describe('listSupportTickets', () => {
        it('asks for one page of 50 on the adapter project with the filters, and null for a filter not set or all', async () => {
          mockSupabase.rpc.mockResolvedValue({ data: PAGE, error: null });
          await expect(
            writer.listSupportTickets({ status: 'resolved', category: 'results', q: 'blank', page: 3 })
          ).resolves.toEqual({ type: 'success', page: PAGE });
          expect(mockSupabase.rpc).toHaveBeenLastCalledWith('admin_support_tickets', {
            p_project_id: PROJECT_ID,
            p_status: 'resolved',
            p_category: 'results',
            p_search: 'blank',
            p_offset: 100,
            p_limit: 50
          });
          await writer.listSupportTickets({ status: 'all', page: 1 });
          expect(mockSupabase.rpc).toHaveBeenLastCalledWith('admin_support_tickets', {
            p_project_id: PROJECT_ID,
            p_status: null,
            p_category: null,
            p_search: null,
            p_offset: 0,
            p_limit: 50
          });
        });

        it.each([
          ['42501', 'forbidden'],
          ['22023', 'invalid'],
          ['XX000', 'failure']
        ])('answers %s as %s', async (code, type) => {
          mockSupabase.rpc.mockResolvedValue({ data: null, error: { code, message: 'x' } });
          await expect(writer.listSupportTickets({ page: 1 })).resolves.toEqual({ type });
        });

        it('answers a page out of shape as one failure, reported without row content', async () => {
          mockSupabase.rpc.mockResolvedValue({ data: { ...PAGE, rows: [{ ...ROW, user_id: 'u1' }] }, error: null });
          const { result, records } = await withCapturedLogs(() => writer.listSupportTickets({ page: 1 }));
          expect(result).toEqual({ type: 'failure' });
          expect(records).toHaveLength(1);
          expect(JSON.stringify(records)).not.toContain('A private message');
          expect(JSON.stringify(records)).not.toContain('reporter@example.org');
        });
      });

      describe('listSupportTicketsAcross', () => {
        it('asks for one page of 50 over the projects asked for, null for every project and filter not set', async () => {
          mockSupabase.rpc.mockResolvedValue({ data: ACROSS, error: null });
          await expect(writer.listSupportTicketsAcross({ page: 1 })).resolves.toEqual({
            type: 'success',
            page: ACROSS
          });
          expect(mockSupabase.rpc).toHaveBeenLastCalledWith('admin_support_tickets_across', {
            p_project_ids: null,
            p_status: null,
            p_category: null,
            p_search: null,
            p_offset: 0,
            p_limit: 50
          });
          await writer.listSupportTicketsAcross({
            projectIds: [PROJECT_ID],
            status: 'open',
            category: 'other',
            q: 'x',
            page: 2
          });
          expect(mockSupabase.rpc).toHaveBeenLastCalledWith('admin_support_tickets_across', {
            p_project_ids: [PROJECT_ID],
            p_status: 'open',
            p_category: 'other',
            p_search: 'x',
            p_offset: 50,
            p_limit: 50
          });
        });

        it.each([
          ['22023', 'invalid'],
          ['42501', 'failure'],
          ['XX000', 'failure']
        ])('answers %s as %s', async (code, type) => {
          mockSupabase.rpc.mockResolvedValue({ data: null, error: { code, message: 'x' } });
          await expect(writer.listSupportTicketsAcross({ page: 1 })).resolves.toEqual({ type });
        });

        it('answers a page out of shape as one failure, reported without row content', async () => {
          mockSupabase.rpc.mockResolvedValue({ data: { ...ACROSS, projects: null }, error: null });
          const { result, records } = await withCapturedLogs(() => writer.listSupportTicketsAcross({ page: 1 }));
          expect(result).toEqual({ type: 'failure' });
          expect(records).toHaveLength(1);
          expect(JSON.stringify(records)).not.toContain('A private message');
        });
      });

      describe('resolveSupportTickets', () => {
        it('sends the items as id and version, the status and the note, and answers the parsed results', async () => {
          const results = [{ id: TICKET, outcome: 'changed' }];
          mockSupabase.rpc.mockResolvedValue({ data: results, error: null });
          await expect(
            writer.resolveSupportTickets([{ id: TICKET, version: VERSION }], 'spam', 'Advertising')
          ).resolves.toEqual({ type: 'success', results });
          expect(mockSupabase.rpc).toHaveBeenLastCalledWith('admin_resolve_support_tickets', {
            p_project_id: PROJECT_ID,
            p_items: [{ id: TICKET, version: VERSION }],
            p_status: 'spam',
            p_note: 'Advertising'
          });
          await writer.resolveSupportTickets([{ id: TICKET, version: VERSION }], 'open');
          expect(mockSupabase.rpc).toHaveBeenLastCalledWith('admin_resolve_support_tickets', {
            p_project_id: PROJECT_ID,
            p_items: [{ id: TICKET, version: VERSION }],
            p_status: 'open',
            p_note: null
          });
        });

        it('answers an empty list as invalid without a call', async () => {
          await expect(writer.resolveSupportTickets([], 'resolved')).resolves.toEqual({ type: 'invalid' });
          expect(mockSupabase.rpc).not.toHaveBeenCalled();
        });

        it.each([
          ['42501', 'forbidden'],
          ['22023', 'invalid'],
          ['XX000', 'failure']
        ])('answers %s as %s', async (code, type) => {
          mockSupabase.rpc.mockResolvedValue({ data: null, error: { code, message: 'x' } });
          await expect(writer.resolveSupportTickets([{ id: TICKET, version: VERSION }], 'resolved')).resolves.toEqual({
            type
          });
        });

        it('answers a reply out of shape as one failure', async () => {
          mockSupabase.rpc.mockResolvedValue({ data: [{ id: TICKET, outcome: 'lost' }], error: null });
          const { result, records } = await withCapturedLogs(() =>
            writer.resolveSupportTickets([{ id: TICKET, version: VERSION }], 'resolved')
          );
          expect(result).toEqual({ type: 'failure' });
          expect(records).toHaveLength(1);
        });
      });

      describe('deleteSupportTickets', () => {
        it('sends the ids on the adapter project and answers how many were deleted', async () => {
          mockSupabase.rpc.mockResolvedValue({ data: 1, error: null });
          await expect(writer.deleteSupportTickets([TICKET])).resolves.toEqual({ type: 'success', deleted: 1 });
          expect(mockSupabase.rpc).toHaveBeenLastCalledWith('admin_delete_support_tickets', {
            p_project_id: PROJECT_ID,
            p_ids: [TICKET]
          });
        });

        it('answers an empty list as invalid without a call', async () => {
          await expect(writer.deleteSupportTickets([])).resolves.toEqual({ type: 'invalid' });
          expect(mockSupabase.rpc).not.toHaveBeenCalled();
        });

        it.each([
          ['42501', 'forbidden'],
          ['22023', 'invalid'],
          ['XX000', 'failure']
        ])('answers %s as %s', async (code, type) => {
          mockSupabase.rpc.mockResolvedValue({ data: null, error: { code, message: 'x' } });
          await expect(writer.deleteSupportTickets([TICKET])).resolves.toEqual({ type });
        });

        it('answers a count out of shape as one failure', async () => {
          mockSupabase.rpc.mockResolvedValue({ data: 'one', error: null });
          const { result, records } = await withCapturedLogs(() => writer.deleteSupportTickets([TICKET]));
          expect(result).toEqual({ type: 'failure' });
          expect(records).toHaveLength(1);
        });
      });
    });
  });
});

describe('GRANT_PERMISSIONS', () => {
  it('is the generated grant_permission enum, member for member and in order', () => {
    const declared: ReadonlyArray<Database['public']['Enums']['grant_permission']> = GRANT_PERMISSIONS;
    const generated: ReadonlyArray<GrantPermission> = Constants.public.Enums.grant_permission;
    expect(declared).toEqual(generated);
  });
});
