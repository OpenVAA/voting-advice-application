import { configureLogger, STORED_IMAGE_CACHE_CONTROL } from '@openvaa/app-shared';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SupabaseAdminWriter } from './supabaseAdminWriter';
import type { LogRecord, NominationAction, StoredCustomization } from '@openvaa/app-shared';
import type { Database } from '@openvaa/supabase-types';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { TemporarySetQuestionData } from '#lib/api/base/dataWriter.type.ts';
import type { SupabaseAdapterConfig } from '../supabaseAdapter.type';

// Mock the public environment record before any imports that depend on it
vi.mock('#lib/utils/publicEnv.ts', () => ({
  env: {
    PUBLIC_SUPABASE_URL: 'http://localhost:54321',
    PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'test-publishable-key',
    PUBLIC_PROJECT_ID: '00000000-0000-0000-0000-000000000001'
  }
}));

/** The project the adapter under test is configured for, and therefore the one its insert must carry. It is the same value the `#lib/utils/publicEnv.ts` mock above supplies; it is repeated rather than read from it because `vi.mock` is hoisted above every declaration. */
const PROJECT_ID = '00000000-0000-0000-0000-000000000001';

/**
 * Creates a mock Supabase client with chainable PostgREST query patterns and Edge Function invocation support.
 */
function createMockSupabaseClient() {
  const mockResponses: Record<string, { data: unknown; error: unknown }> = {};

  /**
   * The builder an `insert` or `update` answers: chainable filters and a returning `select`, settling with the response configured under `key` whether it is awaited directly or through a terminal method.
   * @param key - The `_mockResponses` key, `<table>_insert` or `<table>_update`.
   * @returns The write builder.
   */
  function createWriteChain(key: string) {
    function settle() {
      return Promise.resolve(mockResponses[key] ?? { data: null, error: null });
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
    const insertChain = createWriteChain(`${table}_insert`);
    const updateChain = createWriteChain(`${table}_update`);
    const chain = {
      insertChain,
      updateChain,
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      single: vi.fn().mockImplementation(() => Promise.resolve(mockResponses[table] ?? { data: null, error: null })),
      maybeSingle: vi
        .fn()
        .mockImplementation(() => Promise.resolve(mockResponses[table] ?? { data: null, error: null })),
      insert: vi.fn().mockImplementation(() => insertChain),
      // An update with a configured `_update` response answers its own chain; any other stays on this one and settles with the table's response.
      update: vi.fn().mockImplementation(function (this: unknown) {
        return `${table}_update` in mockResponses ? updateChain : this;
      }),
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

/** Failure answers that come after the function ran, or from the function itself: none is a refusal. */
const NOT_REFUSALS: Array<[string, number, unknown]> = [
  ["the function's own internal error", 500, { error: 'internal' }],
  ['a function that failed while it ran', 500, { code: 'WORKER_ERROR', message: 'Function exited due to an error' }],
  ['a function stopped at a resource limit', 546, { code: 'WORKER_LIMIT', message: 'Worker failed to respond' }]
];

describe('SupabaseAdminWriter', () => {
  let writer: SupabaseAdminWriter;
  let mockSupabase: MockClient;

  beforeEach(() => {
    mockSupabase = createMockSupabaseClient();
    const config: SupabaseAdapterConfig = {
      fetch: vi.fn(),
      client: asSupabaseMock(mockSupabase)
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

    it('sends the request again once after a worker that failed to boot', async () => {
      mockSupabase.functions.invoke
        .mockResolvedValueOnce(
          httpError(503, { code: 'BOOT_ERROR', message: 'Worker failed to boot (please check logs)' })
        )
        .mockResolvedValueOnce(SENT);
      await expect(writer.sendEmail(ARGS)).resolves.toMatchObject({ type: 'success' });
      expect(mockSupabase.functions.invoke).toHaveBeenCalledTimes(2);
    });

    it('throws the plain error when the second request is refused too, and sends no third', async () => {
      mockSupabase.functions.invoke.mockResolvedValue(RUNTIME_REFUSAL);
      await expect(writer.sendEmail(ARGS)).rejects.toThrow('send-email: Edge Function returned a non-2xx status code');
      expect(mockSupabase.functions.invoke).toHaveBeenCalledTimes(2);
    });

    it.each(NOT_REFUSALS)('sends nothing again after %s', async (_name, status, body) => {
      mockSupabase.functions.invoke.mockResolvedValue(httpError(status, body));
      await expect(writer.sendEmail(ARGS)).rejects.toThrow('send-email: Edge Function returned a non-2xx status code');
      expect(mockSupabase.functions.invoke).toHaveBeenCalledTimes(1);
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

      it('sends the operation again once after a worker that failed to boot', async () => {
        mockSupabase.functions.invoke
          .mockResolvedValueOnce(
            httpError(503, { code: 'BOOT_ERROR', message: 'Worker failed to boot (please check logs)' })
          )
          .mockResolvedValueOnce({ data: { ok: true, result: PAGE }, error: null });
        await expect(writer.listContestants({ tab: 'candidate', page: 1, filters: {} })).resolves.toEqual({
          type: 'success',
          page: PAGE
        });
        expect(mockSupabase.functions.invoke).toHaveBeenCalledTimes(2);
      });

      it('maps a second refusal to a failure with its status, and sends no third', async () => {
        mockSupabase.functions.invoke.mockResolvedValue(RUNTIME_REFUSAL);
        const { result } = await withCapturedLogs(() => writer.sendSignInLink('candidate', ENTITY, { userId: USER }));
        expect(result).toEqual({ type: 'failure', status: 500 });
        expect(mockSupabase.functions.invoke).toHaveBeenCalledTimes(2);
      });

      it.each(NOT_REFUSALS)('sends nothing again after %s', async (_name, status, body) => {
        mockSupabase.functions.invoke.mockResolvedValue(httpError(status, body));
        const { result } = await withCapturedLogs(() => writer.sendSignInLink('candidate', ENTITY, { userId: USER }));
        expect(result).toEqual({ type: 'failure', status });
        expect(mockSupabase.functions.invoke).toHaveBeenCalledTimes(1);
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

    describe('getBranding', () => {
      it("reads the project's customization with the row's updated_at as its version", async () => {
        mockSupabase._mockResponses.app_settings = {
          data: { customization: CUSTOMIZATION, updated_at: VERSION },
          error: null
        };
        await expect(writer.getBranding()).resolves.toEqual({
          type: 'ok',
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
        await expect(writer.getBranding()).resolves.toEqual({ type: 'ok', customization: {}, version: null });
      });

      it('answers a null or non-object column as an empty customization, keeping the version', async () => {
        for (const customization of [null, 'x', ['a']]) {
          mockSupabase._mockResponses.app_settings = { data: { customization, updated_at: VERSION }, error: null };
          await expect(writer.getBranding()).resolves.toEqual({ type: 'ok', customization: {}, version: VERSION });
        }
      });

      it('returns an invalid member unvalidated, so the editor can show it', async () => {
        const invalid = { theme: { light: { primary: 'not-a-colour' } }, unknown: 1 };
        mockSupabase._mockResponses.app_settings = {
          data: { customization: invalid, updated_at: VERSION },
          error: null
        };
        await expect(writer.getBranding()).resolves.toEqual({ type: 'ok', customization: invalid, version: VERSION });
      });

      it('answers failure on a read error', async () => {
        mockSupabase._mockResponses.app_settings = { data: null, error: { code: '42501', message: 'x' } };
        await expect(writer.getBranding()).resolves.toEqual({ type: 'failure' });
      });
    });

    describe('saveBranding', () => {
      it('writes the column only while the row holds the expected version and answers saved with the new one', async () => {
        mockSupabase._mockResponses.app_settings_update = { data: [{ updated_at: NEXT_VERSION }], error: null };
        await expect(writer.saveBranding(CUSTOMIZATION, VERSION)).resolves.toEqual({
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
        await expect(writer.saveBranding(CUSTOMIZATION, VERSION)).resolves.toEqual({ type: 'changed' });
        expect(mockSupabase.rpc).toHaveBeenCalledWith('user_can', {
          p_scope: 'project',
          p_target_id: PROJECT_ID,
          p_permission: 'project.edit_app_settings'
        });
      });

      it('answers forbidden when no row matched and the caller may not edit the settings', async () => {
        mockSupabase._mockResponses.app_settings_update = { data: [], error: null };
        mockSupabase.rpc.mockResolvedValue({ data: false, error: null });
        await expect(writer.saveBranding(CUSTOMIZATION, VERSION)).resolves.toEqual({ type: 'forbidden' });
      });

      it('answers failure on an update error, logging the call and code but never the customization', async () => {
        mockSupabase._mockResponses.app_settings_update = { data: null, error: { code: 'XX000', message: 'boom' } };
        const { result, records } = await withCapturedLogs(() => writer.saveBranding(CUSTOMIZATION, VERSION));
        expect(result).toEqual({ type: 'failure' });
        expect(records).toHaveLength(1);
        expect(records[0].attributes).toEqual({ call: 'app_settings.update', code: 'XX000' });
        expect(JSON.stringify(records)).not.toContain('2546a8');
      });

      it('inserts the row when the project has none and answers saved with its version', async () => {
        mockSupabase._mockResponses.app_settings_insert = { data: { updated_at: NEXT_VERSION }, error: null };
        await expect(writer.saveBranding(CUSTOMIZATION, null)).resolves.toEqual({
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
        await expect(writer.saveBranding(CUSTOMIZATION, null)).resolves.toEqual({ type: 'changed' });
        mockSupabase._mockResponses.app_settings_insert = { data: null, error: { code: '42501', message: 'rls' } };
        await expect(writer.saveBranding(CUSTOMIZATION, null)).resolves.toEqual({ type: 'forbidden' });
        mockSupabase._mockResponses.app_settings_insert = { data: null, error: { code: 'XX000', message: 'x' } };
        await expect(writer.saveBranding(CUSTOMIZATION, null)).resolves.toEqual({ type: 'failure' });
      });

      it('answers failure for a reply carrying no version', async () => {
        mockSupabase._mockResponses.app_settings_update = { data: [{}], error: null };
        await expect(writer.saveBranding(CUSTOMIZATION, VERSION)).resolves.toEqual({ type: 'failure' });
        mockSupabase._mockResponses.app_settings_insert = { data: { updated_at: 5 }, error: null };
        await expect(writer.saveBranding(CUSTOMIZATION, null)).resolves.toEqual({ type: 'failure' });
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
        ).resolves.toEqual({ type: 'ok', path: OWN });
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

      it('logs a refused or thrown removal by its step alone and does not throw', async () => {
        mockSupabase._bucket.remove.mockResolvedValueOnce({ data: null, error: { message: 'denied' } });
        mockSupabase._bucket.remove.mockRejectedValueOnce(new Error('network'));
        const { records } = await withCapturedLogs(async () => {
          await writer.removeBrandingObjects([OWN]);
          await writer.removeBrandingObjects([OWN]);
        });
        expect(records).toHaveLength(2);
        for (const record of records) expect(record.attributes).toEqual({ step: 'remove-branding' });
        expect(JSON.stringify(records)).not.toContain('/project/branding/');
      });
    });
  });
});
