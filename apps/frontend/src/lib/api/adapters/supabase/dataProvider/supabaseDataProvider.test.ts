import { configureLogger, deriveTheme, dynamicSettings } from '@openvaa/app-shared';
import {
  DataRoot,
  ENTITY_TYPE,
  isMultipleChoiceCategoricalQuestion,
  isPreferenceOrderQuestion,
  NOMINATION_SHAPE
} from '@openvaa/data';
import { Constants } from '@openvaa/supabase-types';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { runInI18nScope } from '#lib/server/i18n/requestScope.ts';
import { TEST_PROJECT_ID } from '#lib/testing/testProject.ts';
import { SupabaseDataProvider } from './supabaseDataProvider';
import {
  CUSTOMIZATION_PARSE_FAILURE_MESSAGE,
  THEME_CONTRAST_FAILURE_MESSAGE,
  THEME_DERIVATION_FAILURE_MESSAGE
} from '../utils/parseFailureMessages';
import type * as AppShared from '@openvaa/app-shared';
import type { LogRecord, StoredFont, ThemeColorInput, ThemeInput } from '@openvaa/app-shared';
import type { Database } from '@openvaa/supabase-types';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { ParseAnswersOptions } from '#lib/api/utils/parseAnswers.ts';
import type { SupabaseAdapterConfig } from '../supabaseAdapter.type';

// A pass-through `deriveTheme`, so that one case can make it throw an error other than a contrast failure.
vi.mock('@openvaa/app-shared', async (importOriginal) => {
  const actual = await importOriginal<typeof AppShared>();
  return { ...actual, deriveTheme: vi.fn(actual.deriveTheme) };
});

// Mock the public environment record before any imports that depend on it
vi.mock('#lib/utils/publicEnv.ts', () => ({
  env: {
    PUBLIC_SUPABASE_URL: 'http://localhost:54321',
    PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'test-publishable-key'
  }
}));

// Mock parseAnswers to avoid dependency on svelte/store via #lib/i18n
vi.mock('#lib/api/utils/parseAnswers.ts', () => ({
  parseAnswers: vi.fn((answers: Record<string, unknown> | null, _locale: string | null) => {
    if (!answers) return undefined;
    // Simplified mock: return answers as-is (value/info structure preserved)
    const result: Record<string, unknown> = {};
    for (const [qid, answer] of Object.entries(answers)) {
      if (answer && typeof answer === 'object') {
        result[qid] = answer;
      }
    }
    return result;
  })
}));

/**
 * A flexible mock Supabase client that supports chainable PostgREST query patterns:
 *   .from(table).select(columns).limit(n).single()  -> {data, error}
 *   .from(table).select(columns).order(col)          -> {data, error}
 *   .from(table).select(columns).eq(col, val)        -> {data, error}
 *   .from(table).select(columns).in(col, vals)       -> {data, error}
 *   .from(table).select(columns).order(col).range(a, b) -> {data, error}
 *   .rpc(fnName, params)                              -> {data, error}
 *
 * Configure per-table responses via `mockResponses`.
 * Configure RPC responses via `mockRpcResponses`.
 * Configure a SEQUENCE of per-table responses via `mockResponseQueues`: each awaited chain for that table shifts the next entry, and falls back to `mockResponses` once the queue is empty. This is how a test hands a paged read a full first page followed by a short one.
 */
function createMockSupabaseClient() {
  const mockResponses: Record<string, { data: unknown; error: unknown }> = {};
  const mockRpcResponses: Record<string, { data: unknown; error: unknown }> = {};
  const mockResponseQueues: Record<string, Array<{ data: unknown; error: unknown }>> = {};

  function createChain(table: string) {
    const chain = {
      select: vi.fn().mockReturnThis(),
      limit: vi.fn().mockReturnThis(),
      order: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      in: vi.fn().mockReturnThis(),
      range: vi.fn().mockReturnThis(),
      single: vi.fn().mockImplementation(() => {
        return Promise.resolve(mockResponses[table] ?? { data: null, error: null });
      }),
      maybeSingle: vi.fn().mockImplementation(() => {
        return Promise.resolve(mockResponses[table] ?? { data: null, error: null });
      }),
      then: undefined as unknown as PromiseLike<unknown>['then']
    };
    // Make the chain itself thenable so `await query` works on non-single queries.
    // Params are left unannotated so they are contextually typed from PromiseLike<unknown>['then'] (optional onfulfilled?/onrejected?), matching the field type.
    chain.then = (resolve, reject) => {
      const result = mockResponseQueues[table]?.shift() ?? mockResponses[table] ?? { data: null, error: null };
      return Promise.resolve(result).then(resolve, reject);
    };
    return chain;
  }

  // Every chain handed out is retained so a test can assert what was called ON it. The provider reaches tables through the adapter's `scopedFrom` facade, which appends the project filter to a builder the test never sees otherwise, so without this the project filter is unobservable and a test claiming to check it would be checking nothing.
  const chains: Array<{ table: string; chain: ReturnType<typeof createChain> }> = [];
  const rpcBuilders: Array<{
    fnName: string;
    builder: { range: ReturnType<typeof vi.fn>; abortSignal: ReturnType<typeof vi.fn> };
  }> = [];

  const client = {
    from: vi.fn((table: string) => {
      const chain = createChain(table);
      chains.push({ table, chain });
      return chain;
    }),
    // An RPC call returns a builder, as postgrest-js does: thenable (so `get_questions` still resolves when awaited directly) and carrying `.range()` (so a paged `get_nominations` read can set its window) and `.abortSignal()`. Every builder is retained in `rpcBuilders` so a test can assert the ranges requested per call.
    rpc: vi.fn((fnName: string, _params?: Record<string, unknown>) => {
      const builder = {
        range: vi.fn().mockReturnThis(),
        abortSignal: vi.fn().mockReturnThis(),
        then: undefined as unknown as PromiseLike<unknown>['then']
      };
      builder.then = (resolve, reject) =>
        Promise.resolve(mockRpcResponses[fnName] ?? { data: null, error: null }).then(resolve, reject);
      rpcBuilders.push({ fnName, builder });
      return builder;
    }),
    _mockResponses: mockResponses,
    _mockRpcResponses: mockRpcResponses,
    _mockResponseQueues: mockResponseQueues,
    _chains: chains,
    _rpcBuilders: rpcBuilders
  };
  return client;
}

/**
 * Every `(column, value)` pair passed to `.eq()` on the chains created for `table`.
 * @param client - The mock client under test.
 * @param table - The table whose chains to read.
 * @returns One entry per `.eq()` call, across every chain created for that table.
 */
function eqCallsFor(client: MockClient, table: string): Array<[string, unknown]> {
  return client._chains
    .filter((entry) => entry.table === table)
    .flatMap((entry) => entry.chain.eq.mock.calls as Array<[string, unknown]>);
}

/**
 * Every `.limit()` call made on the chains created for `table`.
 * @param client - The mock client under test.
 * @param table - The table whose chains to read.
 * @returns One entry per `.limit()` call.
 */
function limitCallsFor(client: MockClient, table: string): Array<Array<unknown>> {
  return client._chains
    .filter((entry) => entry.table === table)
    .flatMap((entry) => entry.chain.limit.mock.calls as Array<Array<unknown>>);
}

/**
 * Every `.order()` call made on the chains created for `table`, as `[column, ...options]`.
 * @param client - The mock client under test.
 * @param table - The table whose chains to read.
 * @returns One entry per `.order()` call, in call order across every chain created for that table.
 */
function orderCallsFor(client: MockClient, table: string): Array<Array<unknown>> {
  return client._chains
    .filter((entry) => entry.table === table)
    .flatMap((entry) => entry.chain.order.mock.calls as Array<Array<unknown>>);
}

/**
 * Every `(from, to)` pair passed to `.range()` on the chains created for `table`.
 * @param client - The mock client under test.
 * @param table - The table whose chains to read.
 * @returns One entry per `.range()` call, in call order across every chain created for that table.
 */
function rangeCallsFor(client: MockClient, table: string): Array<[number, number]> {
  return client._chains
    .filter((entry) => entry.table === table)
    .flatMap((entry) => entry.chain.range.mock.calls as Array<[number, number]>);
}

/**
 * Every `(from, to)` pair passed to `.range()` on the builders returned for RPC `fnName`.
 * @param client - The mock client under test.
 * @param fnName - The RPC whose builders to read.
 * @returns One entry per builder: the list of `.range()` calls made on it.
 */
function rpcRangeCallsFor(client: MockClient, fnName: string): Array<Array<[number, number]>> {
  return client._rpcBuilders
    .filter((entry) => entry.fnName === fnName)
    .map((entry) => entry.builder.range.mock.calls as Array<[number, number]>);
}

type MockClient = ReturnType<typeof createMockSupabaseClient>;
// reason: createMockSupabaseClient is structural-only; SupabaseClient<Database> has 50+ methods we don't mock
function asSupabaseMock(m: MockClient): SupabaseClient<Database> {
  return m as unknown as SupabaseClient<Database>;
}

/**
 * Run `read` with the structured logger capturing into an array, then restore the silent default.
 * The logger's configuration is module-scoped and starts at `'silent'`, so a parse-failure record is invisible until the level is raised. The restore runs in a `finally` so one failing expectation cannot leave the level raised for the rest of the file.
 * @param read - The provider call under test.
 * @returns The call's result and every record emitted while it ran.
 */
async function withCapturedLogs<TResult>(
  read: () => Promise<TResult>
): Promise<{ result: TResult; records: Array<LogRecord> }> {
  const records: Array<LogRecord> = [];
  configureLogger({ level: 'warn', sink: (record) => records.push(record) });
  try {
    const result = await read();
    return { result, records };
  } finally {
    configureLogger({ level: 'silent', sink: undefined });
  }
}

// Local narrow for entity/nomination test assertions — tests read fields the variant types make optional.
// reason: AnyEntityVariantData / AnyNominationVariantPublicData are discriminated unions; tests read across variants
type EntityTestNarrow = {
  id: string;
  type?: string;
  firstName?: string;
  lastName?: string;
  organizationId?: string;
  name?: string;
  shortName?: string;
  info?: string;
  image?: { url?: string };
};
type NominationTestNarrow = {
  id: string;
  entityType?: string;
  entityId?: string;
  electionId?: string;
  constituencyId?: string;
  electionRound?: number;
  electionSymbol?: string;
  parentNominationId?: string | null;
  parentNominationType?: string;
  image?: { url?: string };
};
type QuestionTestNarrow = {
  choices?: Array<{ label?: string }>;
  settings?: unknown;
  electionIds?: Array<string>;
  constituencyIds?: Array<string>;
  entityType?: Array<string>;
};

/** An image answer as the Contestant App stores it. */
const STORED_ANSWER_IMAGE = { path: 'project/candidates/c1/answer.png', alt: 'Portrait' };

/** The image the stored answer image is read as. */
const EXPECTED_ANSWER_IMAGE = {
  url: 'http://localhost:54321/storage/v1/object/public/public-assets/project/candidates/c1/answer.png',
  alt: 'Portrait',
  formats: {
    thumbnail: {
      url: 'http://localhost:54321/storage/v1/render/image/public/public-assets/project/candidates/c1/answer.png?width=100&height=100&resize=cover'
    }
  }
};

/**
 * The stored answer image resolved by the `resolveImage` option a `parseAnswers` call was given.
 * @param options - The call's third argument.
 * @returns The resolved image, or `undefined` when the call had no `resolveImage`.
 */
function resolvedImageAnswer(options: ParseAnswersOptions | undefined): unknown {
  return options?.resolveImage?.(STORED_ANSWER_IMAGE);
}

describe('SupabaseDataProvider', () => {
  let provider: SupabaseDataProvider;
  let mockSupabase: MockClient;

  beforeEach(() => {
    mockSupabase = createMockSupabaseClient();
    const config: SupabaseAdapterConfig = {
      fetch: vi.fn(),
      client: asSupabaseMock(mockSupabase),
      projectId: TEST_PROJECT_ID,
      locale: 'en',
      defaultLocale: 'en'
    };
    provider = new SupabaseDataProvider(config);
  });

  /**
   * Mock a project that is closed for voters and whose settings row the caller cannot read.
   * @param publicSettings - What `get_public_app_settings` answers.
   */
  function mockClosedProject(publicSettings: unknown): void {
    mockSupabase._mockResponses['app_settings'] = { data: null, error: null };
    mockSupabase._mockRpcResponses['project_open_for_voters'] = { data: false, error: null };
    mockSupabase._mockRpcResponses['get_public_app_settings'] = { data: publicSettings, error: null };
  }

  /**
   * The names of the RPCs the provider has called, in call order.
   * @returns One name per call.
   */
  function rpcNamesCalled(): Array<string> {
    return mockSupabase.rpc.mock.calls.map(([fnName]) => fnName);
  }

  describe('getProjectLocaleSettings', () => {
    it("asks the database for its own project's locale columns and answers them", async () => {
      mockSupabase._mockRpcResponses['project_locale_settings'] = {
        data: { defaultLocale: 'fi', locales: ['fi', 'en'] },
        error: null
      };

      await expect(provider.getProjectLocaleSettings()).resolves.toEqual({
        defaultLocale: 'fi',
        locales: ['fi', 'en']
      });
      expect(mockSupabase.rpc).toHaveBeenCalledWith('project_locale_settings', {
        p_project_id: '00000000-0000-0000-0000-000000000001'
      });
    });

    it('answers a null list for a project that offers every locale', async () => {
      mockSupabase._mockRpcResponses['project_locale_settings'] = {
        data: { defaultLocale: 'fi', locales: null },
        error: null
      };

      await expect(provider.getProjectLocaleSettings()).resolves.toEqual({ defaultLocale: 'fi', locales: null });
    });

    it('answers null for no row', async () => {
      mockSupabase._mockRpcResponses['project_locale_settings'] = { data: null, error: null };

      await expect(provider.getProjectLocaleSettings()).resolves.toBeNull();
    });

    it.each([
      ['a string', 'fi'],
      ['a list that is not an array', { defaultLocale: 'fi', locales: 'fi' }],
      ['a list holding a non-string', { defaultLocale: 'fi', locales: ['fi', 1] }],
      ['a default that is not a string', { defaultLocale: 1, locales: null }]
    ])('throws for %s, naming the function', async (_, data) => {
      mockSupabase._mockRpcResponses['project_locale_settings'] = { data, error: null };

      await expect(provider.getProjectLocaleSettings()).rejects.toThrow('project_locale_settings');
    });

    it('throws on an RPC error, naming the method', async () => {
      mockSupabase._mockRpcResponses['project_locale_settings'] = { data: null, error: { message: 'rpc-boom' } };

      await expect(provider.getProjectLocaleSettings()).rejects.toThrow(/^getProjectLocaleSettings: rpc-boom/);
    });
  });

  describe('getPublicAnalyticsSettings', () => {
    it('asks the public settings function for its own project and answers the analytics member', async () => {
      mockSupabase._mockRpcResponses['get_public_app_settings'] = {
        data: {
          access: { contestantApp: false, contestantEditing: null },
          analytics: { trackEvents: true, enabled: false, consentMode: 'free', visitIdMode: null },
          contestantApp: { servedEntityTypes: null }
        },
        error: null
      };

      await expect(provider.getPublicAnalyticsSettings()).resolves.toEqual({
        settings: { trackEvents: true, enabled: false, consentMode: 'free' },
        issues: []
      });
      expect(mockSupabase.rpc).toHaveBeenCalledTimes(1);
      expect(mockSupabase.rpc).toHaveBeenCalledWith('get_public_app_settings', { p_project_id: TEST_PROJECT_ID });
    });

    it('answers {} when the project stores none of the analytics members', async () => {
      mockSupabase._mockRpcResponses['get_public_app_settings'] = {
        data: { analytics: { trackEvents: null, enabled: null, consentMode: null, visitIdMode: null } },
        error: null
      };

      await expect(provider.getPublicAnalyticsSettings()).resolves.toEqual({ settings: {}, issues: [] });
    });

    it('answers {} when a member is answered "invalid" beside a switch that is on', async () => {
      mockSupabase._mockRpcResponses['get_public_app_settings'] = {
        data: { analytics: { trackEvents: true, enabled: true, consentMode: null, visitIdMode: 'invalid' } },
        error: null
      };

      const { result, records } = await withCapturedLogs(() => provider.getPublicAnalyticsSettings());

      expect(result).toEqual({ settings: {}, issues: [{ path: 'analytics.visitIdMode' }] });
      // The refusal is answered to the caller, which decides when to report it.
      expect(records).toHaveLength(0);
    });

    it.each([
      ['a mode', { trackEvents: true, enabled: false, consentMode: 'invalid', visitIdMode: null }],
      ['the tracking switch', { trackEvents: 'invalid', enabled: false, consentMode: 'free', visitIdMode: null }]
    ])('keeps a stored switch that is off when %s beside it is answered "invalid"', async (_label, analytics) => {
      mockSupabase._mockRpcResponses['get_public_app_settings'] = { data: { analytics }, error: null };

      const { result } = await withCapturedLogs(() => provider.getPublicAnalyticsSettings());

      expect(result.settings).toEqual({ enabled: false });
    });

    it('answers the switch off when the switch itself is answered "invalid"', async () => {
      mockSupabase._mockRpcResponses['get_public_app_settings'] = {
        data: { analytics: { trackEvents: true, enabled: 'invalid', consentMode: 'free', visitIdMode: null } },
        error: null
      };

      const { result } = await withCapturedLogs(() => provider.getPublicAnalyticsSettings());

      expect(result.settings).toEqual({ enabled: false });
    });

    it('throws on an RPC error, naming the method', async () => {
      mockSupabase._mockRpcResponses['get_public_app_settings'] = { data: null, error: { message: 'rpc-boom' } };

      await expect(provider.getPublicAnalyticsSettings()).rejects.toThrow(/^getPublicAnalyticsSettings: rpc-boom/);
    });

    it.each([
      ['null', null],
      ['a list', [{ analytics: {} }]],
      ['a string', 'analytics']
    ])('throws when the function answers %s', async (_label, answer) => {
      mockSupabase._mockRpcResponses['get_public_app_settings'] = { data: answer, error: null };

      await expect(provider.getPublicAnalyticsSettings()).rejects.toThrow(
        'getPublicAnalyticsSettings: get_public_app_settings returned a non-object'
      );
    });
  });

  describe('getAppSettings', () => {
    // What `get_public_app_settings` answers for a project that declares none of its eight values and no privacy details, has no settings row or does not exist.
    const NOTHING_DECLARED = {
      access: { contestantApp: null, contestantEditing: null },
      analytics: { trackEvents: null, enabled: null, consentMode: null, visitIdMode: null },
      contestantApp: { servedEntityTypes: null },
      footer: { showCredit: null },
      privacy: null
    };

    it('fetches from app_settings table and returns the validated settings JSONB', async () => {
      const mockSettings = {
        access: { contestantApp: true, underMaintenance: false },
        header: { showFeedback: true, showHelp: true }
      };
      mockSupabase._mockResponses['app_settings'] = {
        data: { settings: mockSettings },
        error: null
      };

      const result = await provider.getAppSettings();

      expect(mockSupabase.from).toHaveBeenCalledWith('app_settings');
      expect(result).toEqual(mockSettings);
    });

    it('returns notification titles and contents as the locale objects they are stored as, at the root and in a test condition', async () => {
      const mockSettings = {
        notifications: {
          voterApp: { show: true, title: { en: 'Root EN', fi: 'Root FI' }, content: { en: 'Body', fi: 'Teksti' } }
        },
        testConditions: {
          B: { notifications: { voterApp: { show: true, title: { en: 'Hi', fi: 'Moi' } } } }
        }
      };
      mockSupabase._mockResponses['app_settings'] = { data: { settings: mockSettings }, error: null };

      const { result, records } = await withCapturedLogs(() => provider.getAppSettings());

      expect(result).toEqual(mockSettings);
      expect(records).toHaveLength(0);
    });

    it.each([
      [
        'question weights',
        { matching: { minimumAnswers: 3, questionWeights: 'half-normal-duoble' } },
        { matching: { minimumAnswers: 3 } },
        'matching.questionWeights'
      ],
      [
        'a test condition variant',
        {
          testConditions: {
            A: { matching: { minimumAnswers: 2 } },
            weights: { matching: { questionWeights: 'half-normal-duoble' } }
          }
        },
        { testConditions: { A: { matching: { minimumAnswers: 2 } } } },
        'testConditions.weights'
      ]
    ])('drops invalid %s alone and reports the path once', async (_case, settings, kept, path) => {
      mockSupabase._mockResponses['app_settings'] = { data: { settings }, error: null };

      const { result, records } = await withCapturedLogs(() => provider.getAppSettings());

      expect(result).toEqual(kept);
      expect(records).toHaveLength(1);
      expect(records[0].severityText).toBe('ERROR');
      expect(records[0].attributes).toEqual({
        column: 'app_settings.settings',
        id: undefined,
        issues: [path],
        rejectedKeys: [],
        preserved: true
      });
      expect(JSON.stringify(records[0])).not.toContain('duoble');
    });

    // REGRESSION. Zero `app_settings` rows is what anon reads on a project that is not open for voters. Mapped to `{}`, the empty election data would be rejected in the voter app's root layout, and every route including both login pages would render the global error page. Zero rows asks the project's own openness, and only that answer decides.
    it('answers the project as closed when zero settings rows come back and the project is not open for voters', async () => {
      mockClosedProject(NOTHING_DECLARED);

      const result = await provider.getAppSettings();

      expect(result.projectClosed).toBe(true);
      // The whole `access` object is carried over the shipped defaults, so the other gates are stated in the provider's own answer.
      expect(result.access?.contestantApp).toBe(true);
      expect(mockSupabase.rpc).toHaveBeenCalledWith('project_open_for_voters', {
        p_project_id: '00000000-0000-0000-0000-000000000001'
      });
    });

    it('returns an empty object when zero settings rows come back but the project is open, because an open project may have no settings row', async () => {
      mockSupabase._mockResponses['app_settings'] = { data: null, error: null };
      mockSupabase._mockRpcResponses['project_open_for_voters'] = { data: true, error: null };

      const result = await provider.getAppSettings();

      expect(result).toEqual({});
      expect(rpcNamesCalled()).toEqual([
        'effective_contestant_editing',
        'project_allowed_features',
        'project_open_for_voters'
      ]);
    });

    describe('a closed project the caller can read no settings row of', () => {
      it('asks the public settings function for its own project', async () => {
        mockClosedProject(NOTHING_DECLARED);

        await provider.getAppSettings();

        expect(mockSupabase.rpc).toHaveBeenCalledTimes(5);
        expect(rpcNamesCalled()).toEqual([
          'effective_contestant_editing',
          'project_allowed_features',
          'project_open_for_voters',
          'get_public_app_settings',
          'project_admin_contact'
        ]);
        expect(mockSupabase.rpc).toHaveBeenCalledWith('get_public_app_settings', {
          p_project_id: '00000000-0000-0000-0000-000000000001'
        });
      });

      it('answers the project as closed, the shipped access gates and the shipped contestant app root when the project declares nothing', async () => {
        mockClosedProject(NOTHING_DECLARED);

        const { result, records } = await withCapturedLogs(() => provider.getAppSettings());

        expect(result).toEqual({
          projectClosed: true,
          access: dynamicSettings.access,
          analytics: { trackEvents: false, enabled: true },
          contestantApp: dynamicSettings.contestantApp,
          footer: dynamicSettings.footer
        });
        // The shipped values themselves, so a change to the defaults cannot make the comparison above pass on something else.
        expect(result.access?.contestantApp).toBe(true);
        expect(result.contestantApp?.servedEntityTypes).toEqual({ candidate: { registrationModes: [] } });
        expect(result.contestantApp?.questions).toEqual({ hideHero: false, hideVideo: false });
        // A null member is dropped before the parse, so an undeclared project reports nothing.
        expect(records).toHaveLength(0);
      });

      it('returns the stored analytics.trackEvents in an analytics root beside the access and contestant app roots', async () => {
        mockClosedProject({ ...NOTHING_DECLARED, analytics: { trackEvents: true } });

        const { result, records } = await withCapturedLogs(() => provider.getAppSettings());

        expect(result).toEqual({
          projectClosed: true,
          access: dynamicSettings.access,
          analytics: { trackEvents: true, enabled: true },
          contestantApp: dynamicSettings.contestantApp,
          footer: dynamicSettings.footer
        });
        expect(records).toHaveLength(0);
      });

      it.each([
        ['as stored where the plan allows hiding it', false, ['hide_credit'], false, 0],
        ['shown where the plan does not', false, [], true, 0],
        ['shown where the stored value is invalid, reported once', 'invalid', null, true, 1]
      ])('answers the footer credit %s', async (_case, showCredit, features, shown, reports) => {
        mockClosedProject({ ...NOTHING_DECLARED, footer: { showCredit } });
        mockSupabase._mockRpcResponses['project_allowed_features'] = { data: features, error: null };

        const { result, records } = await withCapturedLogs(() => provider.getAppSettings());

        expect(result.footer).toEqual({ showCredit: shown });
        expect(records).toHaveLength(reports);
      });

      it('answers analytics.trackEvents false when the project stores none', async () => {
        mockClosedProject({ ...NOTHING_DECLARED, analytics: { trackEvents: null } });

        const { result, records } = await withCapturedLogs(() => provider.getAppSettings());

        expect(result).toEqual({
          projectClosed: true,
          access: dynamicSettings.access,
          analytics: { trackEvents: false, enabled: true },
          contestantApp: dynamicSettings.contestantApp,
          footer: dynamicSettings.footer
        });
        expect(records).toHaveLength(0);
      });

      it('copies no other member of analytics, whatever the answer carries there', async () => {
        // The database function returns no other member. The provider does not rely on that.
        mockClosedProject({
          ...NOTHING_DECLARED,
          analytics: { trackEvents: true, platform: { name: 'other', code: 'x' } }
        });

        const { result, records } = await withCapturedLogs(() => provider.getAppSettings());

        expect(result).toEqual({
          projectClosed: true,
          access: dynamicSettings.access,
          analytics: { trackEvents: true, enabled: true },
          contestantApp: dynamicSettings.contestantApp,
          footer: dynamicSettings.footer
        });
        expect(records).toHaveLength(0);
      });

      it('answers analytics.trackEvents false on a stored value that is not a boolean, and reports the path once', async () => {
        mockClosedProject({ ...NOTHING_DECLARED, analytics: { trackEvents: 'yes' } });

        const { result, records } = await withCapturedLogs(() => provider.getAppSettings());

        expect(result).toEqual({
          projectClosed: true,
          access: dynamicSettings.access,
          analytics: { trackEvents: false, enabled: true },
          contestantApp: dynamicSettings.contestantApp,
          footer: dynamicSettings.footer
        });
        expect(records).toHaveLength(1);
        expect(records[0].severityText).toBe('ERROR');
        expect(records[0].attributes?.issues).toEqual(['analytics.trackEvents']);
        // The path is reported and the stored value is not.
        expect(JSON.stringify(records[0])).not.toContain('yes');
      });

      it('returns the stored analytics switch and modes beside the tracking switch', async () => {
        const analytics = { trackEvents: true, enabled: false, consentMode: 'free', visitIdMode: 'none' };
        mockClosedProject({ ...NOTHING_DECLARED, analytics });

        const { result, records } = await withCapturedLogs(() => provider.getAppSettings());

        expect(result.analytics).toEqual(analytics);
        expect(records).toHaveLength(0);
      });

      it('answers the shipped analytics root, with no mode key, when the switch and the modes are answered null', async () => {
        mockClosedProject({
          ...NOTHING_DECLARED,
          analytics: { trackEvents: null, enabled: null, consentMode: null, visitIdMode: null }
        });

        const { result, records } = await withCapturedLogs(() => provider.getAppSettings());

        expect(result.analytics).toEqual(dynamicSettings.analytics);
        expect(result.analytics).toEqual({ trackEvents: false, enabled: true });
        expect(result.analytics).not.toHaveProperty('consentMode');
        expect(result.analytics).not.toHaveProperty('visitIdMode');
        expect(records).toHaveLength(0);
      });

      it('falls back to the shipped analytics root when a mode is answered "invalid", keeping a stored switch that is off and the other roots as stored', async () => {
        mockClosedProject({
          access: { contestantApp: false, contestantEditing: null },
          analytics: { trackEvents: true, enabled: false, consentMode: 'invalid', visitIdMode: 'none' },
          contestantApp: { servedEntityTypes: { organization: { registrationModes: ['email'] } } }
        });

        const { result, records } = await withCapturedLogs(() => provider.getAppSettings());

        expect(result.analytics).toEqual({ ...dynamicSettings.analytics, enabled: false });
        expect(result.access).toEqual({ ...dynamicSettings.access, contestantApp: false });
        expect(result.contestantApp?.servedEntityTypes).toEqual({ organization: { registrationModes: ['email'] } });
        expect(records).toHaveLength(1);
      });

      it('falls back to the shipped analytics root with a stored switch that is on when a mode is answered "invalid"', async () => {
        mockClosedProject({
          ...NOTHING_DECLARED,
          analytics: { trackEvents: true, enabled: true, consentMode: 'invalid', visitIdMode: null }
        });

        const { result } = await withCapturedLogs(() => provider.getAppSettings());

        expect(result.analytics).toEqual(dynamicSettings.analytics);
        expect(result.analytics?.enabled).toBe(true);
      });

      it('answers the analytics switch off when the switch itself is answered "invalid"', async () => {
        mockClosedProject({
          ...NOTHING_DECLARED,
          analytics: { trackEvents: null, enabled: 'invalid', consentMode: null, visitIdMode: null }
        });

        const { result } = await withCapturedLogs(() => provider.getAppSettings());

        expect(result.analytics).toEqual({ ...dynamicSettings.analytics, enabled: false });
      });

      it('honours the stored gate and returns the stored modes deduplicated and in canonical order', async () => {
        mockClosedProject({
          access: { contestantApp: false },
          contestantApp: {
            servedEntityTypes: {
              organization: { registrationModes: [] },
              candidate: { registrationModes: ['code', 'email', 'code'] }
            }
          }
        });

        const { result, records } = await withCapturedLogs(() => provider.getAppSettings());

        expect(result.access).toEqual({ ...dynamicSettings.access, contestantApp: false });
        expect(result.contestantApp?.servedEntityTypes).toEqual({
          candidate: { registrationModes: ['email', 'code'] },
          organization: { registrationModes: [] }
        });
        expect(result.contestantApp?.questions).toEqual(dynamicSettings.contestantApp.questions);
        expect(records).toHaveLength(0);
      });

      it('replaces the shipped served entity types as a whole, so that a stored organization alone does not keep the shipped candidate', async () => {
        mockClosedProject({
          access: { contestantApp: null },
          contestantApp: { servedEntityTypes: { organization: { registrationModes: ['email'] } } }
        });

        const result = await provider.getAppSettings();

        expect(result.contestantApp?.servedEntityTypes).toEqual({ organization: { registrationModes: ['email'] } });
      });

      it('places the stored contestant editing at its storage path, beside the stored gate', async () => {
        mockClosedProject({
          access: { contestantApp: false, contestantEditing: 'locked' },
          contestantApp: { servedEntityTypes: null }
        });

        const { result, records } = await withCapturedLogs(() => provider.getAppSettings());

        expect(result.access).toEqual({
          ...dynamicSettings.access,
          contestantApp: false,
          contestantEditing: 'locked'
        });
        expect(records).toHaveLength(0);
      });

      it('honours the stored contestant editing where the gate is not declared, and a stored `open` as it is', async () => {
        mockClosedProject({
          access: { contestantApp: null, contestantEditing: 'locked' },
          contestantApp: { servedEntityTypes: null }
        });
        const locked = await provider.getAppSettings();

        expect(locked.access).toEqual({ ...dynamicSettings.access, contestantEditing: 'locked' });

        mockClosedProject({
          access: { contestantApp: null, contestantEditing: 'open' },
          contestantApp: { servedEntityTypes: null }
        });
        const unlocked = await provider.getAppSettings();

        expect(unlocked.access).toEqual({ ...dynamicSettings.access, contestantEditing: 'open' });
      });

      it('leaves a contestant editing that is null out, so that the shipped one stands', async () => {
        mockClosedProject({
          access: { contestantApp: false, contestantEditing: null },
          contestantApp: { servedEntityTypes: null }
        });

        const { result, records } = await withCapturedLogs(() => provider.getAppSettings());

        // The shipped value itself, so a change to the defaults cannot make the comparison pass on something else.
        expect(dynamicSettings.access.contestantEditing).toBe('open');
        expect(result.access).toEqual({ ...dynamicSettings.access, contestantApp: false });
        expect(records).toHaveLength(0);
      });

      it('answers the stored privacy details of a closed project, and none for a stored value that is no object', async () => {
        const privacy = { controllerName: 'Example Association', deleteContestantDataOn: '2027-06-30' };
        mockClosedProject({ ...NOTHING_DECLARED, privacy });
        expect((await provider.getAppSettings()).privacy).toEqual(privacy);

        mockClosedProject({ ...NOTHING_DECLARED, privacy: 'invalid' });
        const { result, records } = await withCapturedLogs(() => provider.getAppSettings());
        expect(result).not.toHaveProperty('privacy');
        expect(records).toHaveLength(0);
      });

      it('copies nothing but the eight values, whatever else the answer carries', async () => {
        // The database function returns none of the other members. The provider does not rely on that.
        mockClosedProject({
          access: { contestantApp: false, voterApp: true, underMaintenance: true, contestantEditing: 'locked' },
          contestantApp: { servedEntityTypes: null, questions: { hideHero: true } },
          matching: { organizationMatching: 'impute' }
        });

        const { result, records } = await withCapturedLogs(() => provider.getAppSettings());

        expect(Object.keys(result).sort()).toEqual(['access', 'analytics', 'contestantApp', 'footer', 'projectClosed']);
        expect(result.contestantApp?.questions).toEqual({ hideHero: false, hideVideo: false });
        expect(result.access).toEqual({
          ...dynamicSettings.access,
          contestantApp: false,
          underMaintenance: false,
          contestantEditing: 'locked'
        });
        expect(records).toHaveLength(0);
      });

      it('falls back to the shipped contestant app root on one bad registration mode, keeps the stored gate and reports the path once', async () => {
        mockClosedProject({
          access: { contestantApp: false },
          contestantApp: {
            servedEntityTypes: {
              candidate: { registrationModes: ['email'] },
              organization: { registrationModes: ['faction'] }
            }
          }
        });

        const { result, records } = await withCapturedLogs(() => provider.getAppSettings());

        expect(result.contestantApp).toEqual(dynamicSettings.contestantApp);
        expect(result.access).toEqual({ ...dynamicSettings.access, contestantApp: false });
        expect(records).toHaveLength(1);
        expect(records[0].severityText).toBe('ERROR');
        expect(records[0].attributes).toEqual({
          column: 'app_settings.settings',
          id: undefined,
          issues: ['contestantApp.servedEntityTypes.organization.registrationModes.0'],
          rejectedKeys: [],
          preserved: true
        });
        // The path is reported and the stored value is not.
        expect(JSON.stringify(records[0])).not.toContain('faction');
      });

      // The function answers a stored value of a shape this parse refuses as the string "invalid", without its content. The parse must refuse that answer the same way, so the shipped root applies as it would for the stored value.
      it('falls back to the shipped contestant app root when the function answers the served entity types as "invalid"', async () => {
        mockClosedProject({ access: { contestantApp: false }, contestantApp: { servedEntityTypes: 'invalid' } });

        const { result, records } = await withCapturedLogs(() => provider.getAppSettings());

        expect(result.contestantApp).toEqual(dynamicSettings.contestantApp);
        expect(result.access).toEqual({ ...dynamicSettings.access, contestantApp: false });
        expect(records).toHaveLength(1);
      });

      it('throws a getAppSettings error when the public settings RPC fails', async () => {
        mockClosedProject(null);
        mockSupabase._mockRpcResponses['get_public_app_settings'] = {
          data: null,
          error: { message: 'settings-boom' }
        };

        await expect(provider.getAppSettings()).rejects.toThrow('getAppSettings: settings-boom');
      });

      it.each([
        ['null', null],
        ['a list', [NOTHING_DECLARED]],
        ['a string', 'access'],
        ['a boolean', true]
      ])('throws, naming the function, when the public settings RPC answers %s', async (_label, answer) => {
        mockClosedProject(answer);

        await expect(provider.getAppSettings()).rejects.toThrow(
          'getAppSettings: get_public_app_settings returned a non-object'
        );
      });
    });

    it('throws a getAppSettings error when zero settings rows come back and the openness RPC fails', async () => {
      mockSupabase._mockResponses['app_settings'] = { data: null, error: null };
      mockSupabase._mockRpcResponses['project_open_for_voters'] = { data: null, error: { message: 'rpc-boom' } };

      await expect(provider.getAppSettings()).rejects.toThrow('getAppSettings: rpc-boom');
    });

    it('throws when zero settings rows come back and the openness RPC returns a non-boolean', async () => {
      mockSupabase._mockResponses['app_settings'] = { data: null, error: null };
      mockSupabase._mockRpcResponses['project_open_for_voters'] = { data: null, error: null };

      await expect(provider.getAppSettings()).rejects.toThrow('non-boolean');
    });

    it('asks for neither the openness, the public settings nor the public contact when the caller can read the settings row', async () => {
      mockSupabase._mockResponses['app_settings'] = {
        data: { settings: { access: { contestantApp: true } } },
        error: null
      };

      const result = await provider.getAppSettings();

      expect(result).toEqual({ access: { contestantApp: true } });
      expect(rpcNamesCalled()).toEqual(['effective_contestant_editing', 'project_allowed_features']);
    });

    describe('the contestant editing the database applies', () => {
      /** Mock a readable settings row that stores `access.contestantEditing: 'open'` beside another gate. */
      function mockReadableRow(): void {
        mockSupabase._mockResponses['app_settings'] = {
          data: {
            settings: { access: { contestantApp: true, contestantEditing: 'open' }, matching: { minimumAnswers: 1 } }
          },
          error: null
        };
      }

      /**
       * Mock the answer of `effective_contestant_editing`.
       * @param data - What the function answers.
       * @param error - The RPC error, if any.
       */
      function mockApplied(data: unknown, error: unknown = null): void {
        mockSupabase._mockRpcResponses['effective_contestant_editing'] = { data, error };
      }

      it("asks for the provider's own project", async () => {
        mockReadableRow();

        await provider.getAppSettings();

        expect(mockSupabase.rpc).toHaveBeenCalledWith('effective_contestant_editing', {
          p_project_id: TEST_PROJECT_ID
        });
      });

      it('locks a readable row that stores `open`, and keeps its other members', async () => {
        mockReadableRow();
        mockApplied('locked');

        await expect(provider.getAppSettings()).resolves.toEqual({
          access: { contestantApp: true, contestantEditing: 'locked' },
          matching: { minimumAnswers: 1 }
        });
      });

      it('locks a readable row that stores no access member', async () => {
        mockSupabase._mockResponses['app_settings'] = { data: { settings: {} }, error: null };
        mockApplied('locked');

        await expect(provider.getAppSettings()).resolves.toEqual({ access: { contestantEditing: 'locked' } });
      });

      it('locks the answer of a closed project over a stored `open`, and keeps the stored gate', async () => {
        mockClosedProject({ ...NOTHING_DECLARED, access: { contestantApp: false, contestantEditing: 'open' } });
        mockApplied('locked');

        const result = await provider.getAppSettings();

        expect(result.projectClosed).toBe(true);
        expect(result.access).toEqual({
          ...dynamicSettings.access,
          contestantApp: false,
          contestantEditing: 'locked'
        });
      });

      it('leaves the stored value where the database answers another word', async () => {
        mockReadableRow();
        mockApplied('open');

        const result = await provider.getAppSettings();

        expect(result.access).toEqual({ contestantApp: true, contestantEditing: 'open' });
      });

      it('reports a failed read once and leaves the stored value', async () => {
        mockReadableRow();
        mockApplied(null, { message: 'editing-boom' });

        const { result, records } = await withCapturedLogs(() => provider.getAppSettings());

        expect(result.access).toEqual({ contestantApp: true, contestantEditing: 'open' });
        expect(records).toHaveLength(1);
        expect(records[0].severityText).toBe('ERROR');
      });
    });

    it('returns a stored contestant editing of a readable row, with nothing reported', async () => {
      mockSupabase._mockResponses['app_settings'] = {
        data: { settings: { access: { contestantEditing: 'nominationsLocked' } } },
        error: null
      };

      const { result, records } = await withCapturedLogs(() => provider.getAppSettings());

      expect(result).toEqual({ access: { contestantEditing: 'nominationsLocked' } });
      expect(records).toHaveLength(0);
    });

    it('returns a stored organization key of hideIfMissingAnswers of a readable row, with nothing reported', async () => {
      mockSupabase._mockResponses['app_settings'] = {
        data: { settings: { entities: { hideIfMissingAnswers: { candidate: false, organization: true } } } },
        error: null
      };

      const { result, records } = await withCapturedLogs(() => provider.getAppSettings());

      expect(result).toEqual({ entities: { hideIfMissingAnswers: { candidate: false, organization: true } } });
      expect(records).toHaveLength(0);
    });

    it('drops the stored contestant app root of a readable row on one bad registration mode, keeps the access member and reports the path once', async () => {
      mockSupabase._mockResponses['app_settings'] = {
        data: {
          settings: {
            access: { contestantApp: false },
            contestantApp: {
              questions: { hideHero: true },
              servedEntityTypes: { candidate: { registrationModes: ['sms'] } }
            }
          }
        },
        error: null
      };

      const { result, records } = await withCapturedLogs(() => provider.getAppSettings());

      // No `contestantApp` root is returned, so the merge leaves the shipped one in place, the stored `questions` beside the bad mode included.
      expect(result).toEqual({ access: { contestantApp: false } });
      expect(records).toHaveLength(1);
      expect(records[0].severityText).toBe('ERROR');
      expect(records[0].attributes?.issues).toEqual(['contestantApp.servedEntityTypes.candidate.registrationModes.0']);
      expect(JSON.stringify(records[0])).not.toContain('sms');
    });

    it.each([
      ['a refused sibling', { enabled: false, consentMode: 'Gated' }],
      ['a refused value of its own', { enabled: 'no', trackEvents: true }]
    ])('keeps the analytics switch of a readable row off beside %s', async (_label, analytics) => {
      mockSupabase._mockResponses['app_settings'] = {
        data: { settings: { matching: { minimumAnswers: 1 }, analytics } },
        error: null
      };

      const { result } = await withCapturedLogs(() => provider.getAppSettings());

      expect(result).toEqual({ matching: { minimumAnswers: 1 }, analytics: { enabled: false } });
    });

    it('drops the whole analytics member of a readable row that still stores a provider object, keeps its sibling and reports once', async () => {
      // The analytics provider is server configuration, so a stored provider object is an unknown key under `analytics`. No `analytics` member is returned, so the merge leaves the shipped `trackEvents: false` in place, the stored `true` beside the provider object included.
      mockSupabase._mockResponses['app_settings'] = {
        data: {
          settings: {
            matching: { minimumAnswers: 1 },
            analytics: { platform: { name: 'x', code: 'y' }, trackEvents: true }
          }
        },
        error: null
      };

      const { result, records } = await withCapturedLogs(() => provider.getAppSettings());

      expect(result).toEqual({ matching: { minimumAnswers: 1 } });
      expect(result).not.toHaveProperty('analytics');
      expect(records).toHaveLength(1);
      expect(records[0].severityText).toBe('ERROR');
      expect(records[0].attributes?.issues).toEqual(['analytics']);
      expect(records[0].attributes?.rejectedKeys).toEqual(['platform']);
      expect(JSON.stringify(records[0])).not.toContain('"y"');
    });

    it('passes a stored downstream ext object through unchanged, beside the other members', async () => {
      const ext = { plan: 'pro', limits: { seats: 3 }, tags: ['a'], on: true, n: null };
      mockSupabase._mockResponses['app_settings'] = {
        data: { settings: { matching: { minimumAnswers: 1 }, ext } },
        error: null
      };

      const { result, records } = await withCapturedLogs(() => provider.getAppSettings());

      expect(result).toEqual({ matching: { minimumAnswers: 1 }, ext });
      expect(records).toHaveLength(0);
    });

    it('drops a stored ext that is not an object, keeps its sibling and reports the path once', async () => {
      mockSupabase._mockResponses['app_settings'] = {
        data: { settings: { matching: { minimumAnswers: 1 }, ext: 5 } },
        error: null
      };

      const { result, records } = await withCapturedLogs(() => provider.getAppSettings());

      expect(result).toEqual({ matching: { minimumAnswers: 1 } });
      expect(records).toHaveLength(1);
      expect(records[0].severityText).toBe('ERROR');
      expect(records[0].attributes?.issues).toEqual(['ext']);
    });

    it('throws on Supabase query error', async () => {
      mockSupabase._mockResponses['app_settings'] = {
        data: null,
        error: { code: '42P01', message: 'relation does not exist' }
      };

      await expect(provider.getAppSettings()).rejects.toThrow('getAppSettings');
    });

    it('parses an empty settings object without degrading', async () => {
      mockSupabase._mockResponses['app_settings'] = { data: { settings: {} }, error: null };

      const { result, records } = await withCapturedLogs(() => provider.getAppSettings());

      expect(result).toEqual({});
      expect(records).toHaveLength(0);
    });

    it('preserves the members zod accepts and reports an error once when a nested key is unknown', async () => {
      // The unknown key sits at the third nesting level, which top-level strictness alone does not reach.
      mockSupabase._mockResponses['app_settings'] = {
        data: {
          settings: {
            access: { contestantApp: true },
            notifications: {
              contestantApp: { title: { en: 'T' }, content: { en: 'C' }, bogusNestedKey: 1 }
            }
          }
        },
        error: null
      };

      const { result, records } = await withCapturedLogs(() => provider.getAppSettings());

      // One unrecognised nested key must not discard every dynamic setting in the column, the availability gates among them. The offending top-level ancestor is dropped by name and the remainder re-parses, so the access member survives its malformed sibling.
      expect(result).toEqual({ access: { contestantApp: true } });
      expect(records).toHaveLength(1);
      expect(records[0].severityText).toBe('ERROR');
      expect(records[0].attributes?.issues).toEqual(['notifications.contestantApp']);
      // The refused KEY NAME is disclosed deliberately — it is the only thing that identifies an unrecognised top-level key, which zod reports at the empty path. What was STORED under and beside it is not: this exhaustive assertion is what proves nothing else rode along, and the notification copy from the offending object is absent from the serialised record.
      expect(records[0].attributes).toEqual({
        column: 'app_settings.settings',
        id: undefined,
        issues: ['notifications.contestantApp'],
        rejectedKeys: ['bogusNestedKey'],
        preserved: true
      });
      expect(JSON.stringify(records[0])).not.toContain('"T"');
    });

    it('preserves the access member when an unrecognised top-level key is present', async () => {
      // An unrecognised top-level key, driven end to end through the provider rather than against the helper alone: zod reports an unrecognised TOP-LEVEL key at the EMPTY path, so a rejected-member derivation reading `issue.path[0]` names nothing and would take the whole column down with it.
      mockSupabase._mockResponses['app_settings'] = {
        data: { settings: { access: { contestantApp: true }, bogusTopLevelKey: 1 } },
        error: null
      };

      const { result, records } = await withCapturedLogs(() => provider.getAppSettings());

      expect(result).toEqual({ access: { contestantApp: true } });
      expect(records).toHaveLength(1);
      expect(records[0].severityText).toBe('ERROR');
      // The path is empty precisely because the key is top-level; `rejectedKeys` is the only field that names it.
      expect(records[0].attributes?.issues).toEqual(['']);
      expect(records[0].attributes?.rejectedKeys).toEqual(['bogusTopLevelKey']);
    });

    describe("the project's public contact", () => {
      /**
       * Mock the answer of `project_admin_contact`.
       * @param data - What the function answers.
       * @param error - The RPC error, if any.
       */
      function mockContact(data: unknown, error: unknown = null): void {
        mockSupabase._mockRpcResponses['project_admin_contact'] = { data, error };
      }

      it('keeps the explicit contact a readable row stores and asks for no contact', async () => {
        mockSupabase._mockResponses['app_settings'] = {
          data: { settings: { admin: { email: 'explicit@x.fi' } } },
          error: null
        };
        mockContact({ email: 'a@x.fi' });

        const result = await provider.getAppSettings();

        expect(result.admin).toEqual({ email: 'explicit@x.fi' });
        expect(rpcNamesCalled()).not.toContain('project_admin_contact');
      });

      it('answers no admin member for an open project with no row and asks for no contact', async () => {
        mockSupabase._mockResponses['app_settings'] = { data: null, error: null };
        mockSupabase._mockRpcResponses['project_open_for_voters'] = { data: true, error: null };
        mockContact({ email: 'a@x.fi' });

        await expect(provider.getAppSettings()).resolves.toEqual({});
        expect(rpcNamesCalled()).not.toContain('project_admin_contact');
      });

      describe('of a closed project', () => {
        /** What the provider answers for a closed project that declares nothing and publishes no contact. */
        const WITHOUT_CONTACT = {
          projectClosed: true,
          access: dynamicSettings.access,
          analytics: dynamicSettings.analytics,
          contestantApp: dynamicSettings.contestantApp,
          footer: dynamicSettings.footer
        };

        beforeEach(() => {
          mockClosedProject(NOTHING_DECLARED);
        });

        it("places the contact on the settings and asks once, for the provider's own project", async () => {
          mockContact({ email: 'a@x.fi' });

          const result = await provider.getAppSettings();

          expect(result).toEqual({ ...WITHOUT_CONTACT, admin: { email: 'a@x.fi' } });
          expect(mockSupabase.rpc).toHaveBeenCalledWith('project_admin_contact', { p_project_id: TEST_PROJECT_ID });
          expect(rpcNamesCalled().filter((name) => name === 'project_admin_contact')).toHaveLength(1);
        });

        it('answers no admin member when the function answers null', async () => {
          mockContact(null);

          const { result, records } = await withCapturedLogs(() => provider.getAppSettings());

          expect(result).not.toHaveProperty('admin');
          expect(records).toHaveLength(0);
        });

        it('copies only the address of an answer with another member', async () => {
          mockContact({ email: 'a@x.fi', copyTo: ['b@x.fi'] });

          const result = await provider.getAppSettings();

          expect(result.admin).toEqual({ email: 'a@x.fi' });
          expect(JSON.stringify(result)).not.toContain('b@x.fi');
        });

        it('reports a failed contact read once and leaves every other setting as it is', async () => {
          mockContact(null, { message: 'contact-boom' });

          const { result, records } = await withCapturedLogs(() => provider.getAppSettings());

          expect(result).toEqual(WITHOUT_CONTACT);
          expect(result).not.toHaveProperty('admin');
          expect(records).toHaveLength(1);
          expect(records[0].severityText).toBe('ERROR');
        });

        it('reports a contact read that rejects once and answers the other settings', async () => {
          const realRpc = mockSupabase.rpc.getMockImplementation()!;
          mockSupabase.rpc.mockImplementation((fnName: string, params?: Record<string, unknown>) => {
            const builder = realRpc(fnName, params);
            if (fnName === 'project_admin_contact') {
              builder.then = (_resolve, reject) => Promise.reject(new Error('network-down')).then(undefined, reject);
            }
            return builder;
          });

          const { result, records } = await withCapturedLogs(() => provider.getAppSettings());

          expect(result).toEqual(WITHOUT_CONTACT);
          expect(records).toHaveLength(1);
        });

        it.each([
          ['an address that is not a string', { email: 42 }],
          ['a string', 'x'],
          ['an object with no address', {}],
          ['an empty address', { email: '' }],
          ['a list', [{ email: 'a@x.fi' }]],
          [
            'an address carrying mailto query parameters',
            { email: 'help@example.org?bcc=collector%40evil.example&x=' }
          ],
          ['an address naming a second recipient', { email: 'help@example.org,other@example.com' }],
          ['an address the address schema refuses', { email: 'help@example.c' }]
        ])('treats an answer of %s as no contact and reports it once', async (_label, answer) => {
          mockContact(answer);

          const { result, records } = await withCapturedLogs(() => provider.getAppSettings());

          expect(result).toEqual(WITHOUT_CONTACT);
          expect(records).toHaveLength(1);
          expect(records[0].severityText).toBe('ERROR');
        });

        it('reports a refused address without the address itself', async () => {
          mockContact({ email: 'help@example.org?bcc=collector%40evil.example' });

          const { records } = await withCapturedLogs(() => provider.getAppSettings());

          expect(records).toHaveLength(1);
          expect(JSON.stringify(records)).not.toContain('evil.example');
        });

        it('serializes no admin address the contact function did not answer', async () => {
          // An admin address held only by grant data the client could otherwise answer.
          const grantHolder = 'admin-a@x.fi';
          mockSupabase._mockResponses['grants'] = { data: [{ user_id: 'u-1', email: grantHolder }], error: null };
          mockSupabase._mockRpcResponses['get_user_project_grants'] = {
            data: [{ role: 'admin', email: grantHolder }],
            error: null
          };
          mockSupabase._mockRpcResponses['admin_project_people'] = {
            data: [{ role: 'admin', email: grantHolder }],
            error: null
          };
          mockContact(null);

          const withoutContact = await provider.getAppSettings();
          expect(JSON.stringify(withoutContact)).not.toContain(grantHolder);

          mockContact({ email: grantHolder });
          const withContact = await provider.getAppSettings();
          expect(JSON.stringify(withContact)).toContain(grantHolder);
        });

        it('starts the contact read before the public settings have answered', async () => {
          const settings = Promise.withResolvers<{ data: unknown; error: unknown }>();
          const realRpc = mockSupabase.rpc.getMockImplementation()!;
          mockSupabase.rpc.mockImplementation((fnName: string, params?: Record<string, unknown>) => {
            const builder = realRpc(fnName, params);
            if (fnName === 'get_public_app_settings') {
              builder.then = (resolve, reject) => settings.promise.then(resolve, reject);
            }
            return builder;
          });
          mockContact({ email: 'a@x.fi' });

          const read = provider.getAppSettings();
          await vi.waitFor(() => expect(rpcNamesCalled()).toContain('project_admin_contact'));

          settings.resolve({ data: NOTHING_DECLARED, error: null });
          await expect(read).resolves.toEqual({ ...WITHOUT_CONTACT, admin: { email: 'a@x.fi' } });
        });
      });
    });
  });

  describe('getAppCustomization', () => {
    it('returns AppCustomization with localized publisherName string', async () => {
      mockSupabase._mockResponses['app_settings'] = {
        data: {
          customization: {
            publisherName: { en: 'Publisher EN', fi: 'Publisher FI' }
          }
        },
        error: null
      };

      const fiConfig: SupabaseAdapterConfig = {
        fetch: vi.fn(),
        client: asSupabaseMock(mockSupabase),
        projectId: TEST_PROJECT_ID,
        locale: 'fi',
        defaultLocale: 'en'
      };
      const fiProvider = new SupabaseDataProvider(fiConfig);

      const result = await fiProvider.getAppCustomization();

      expect(result.publisherName).toBe('Publisher FI');
    });

    it('converts publisherLogo, poster, contestantPoster storage paths to Image objects with absolute URLs', async () => {
      mockSupabase._mockResponses['app_settings'] = {
        data: {
          customization: {
            publisherLogo: { path: 'proj/logo.png' },
            poster: { path: 'proj/poster.jpg', pathDark: 'proj/poster-dark.jpg' },
            contestantPoster: { path: 'proj/cand.png' }
          }
        },
        error: null
      };

      const result = await provider.getAppCustomization();

      expect(result.publisherLogo?.url).toBe(
        'http://localhost:54321/storage/v1/object/public/public-assets/proj/logo.png'
      );
      expect(result.poster?.url).toBe('http://localhost:54321/storage/v1/object/public/public-assets/proj/poster.jpg');
      expect(result.poster?.urlDark).toBe(
        'http://localhost:54321/storage/v1/object/public/public-assets/proj/poster-dark.jpg'
      );
      expect(result.contestantPoster?.url).toBe(
        'http://localhost:54321/storage/v1/object/public/public-assets/proj/cand.png'
      );
    });

    it('localizes the alt of both posters into the requested locale', async () => {
      mockSupabase._mockResponses['app_settings'] = {
        data: {
          customization: {
            poster: { path: 'proj/poster.jpg', alt: { en: 'Poster EN', fi: 'Poster FI' } },
            contestantPoster: { path: 'proj/cand.png', alt: { en: 'Candidate poster EN' } }
          }
        },
        error: null
      };
      const fiProvider = new SupabaseDataProvider({
        fetch: vi.fn(),
        client: asSupabaseMock(mockSupabase),
        projectId: TEST_PROJECT_ID,
        locale: 'fi',
        defaultLocale: 'en'
      });

      const result = await fiProvider.getAppCustomization();

      expect(result.poster?.alt).toBe('Poster FI');
      expect(result.contestantPoster?.alt).toBe('Candidate poster EN');
      expect(result.poster?.url).toBe('http://localhost:54321/storage/v1/object/public/public-assets/proj/poster.jpg');
    });

    it('resolves the admin poster, the share image and the partner logos in the requested locale', async () => {
      mockSupabase._mockResponses['app_settings'] = {
        data: {
          customization: {
            adminPoster: { path: 'proj/admin.png', pathDark: 'proj/admin-dark.png', alt: { en: 'Admin EN' } },
            shareImage: { path: 'proj/share.png', alt: { en: 'Share EN', fi: 'Share FI' } },
            partnerLogos: [
              {
                id: '1b4e28ba-2fa1-41d2-883f-0016d3cca427',
                path: 'proj/eu-en.png',
                byLocale: { fi: { path: 'proj/eu-fi.png' } },
                alt: { en: 'EU EN', fi: 'EU FI' },
                href: 'https://european-union.europa.eu/'
              },
              { id: '6fa459ea-ee8a-4ca4-894e-db77e160355e', path: 'proj/partner.svg' }
            ]
          }
        },
        error: null
      };
      const fiProvider = new SupabaseDataProvider({
        fetch: vi.fn(),
        client: asSupabaseMock(mockSupabase),
        projectId: TEST_PROJECT_ID,
        locale: 'fi',
        defaultLocale: 'en'
      });

      const result = await fiProvider.getAppCustomization();

      const storage = 'http://localhost:54321/storage/v1/object/public/public-assets';
      expect(result.adminPoster?.url).toBe(`${storage}/proj/admin.png`);
      expect(result.adminPoster?.urlDark).toBe(`${storage}/proj/admin-dark.png`);
      expect(result.adminPoster?.alt).toBe('Admin EN');
      expect(result.shareImage?.url).toBe(`${storage}/proj/share.png`);
      expect(result.shareImage?.alt).toBe('Share FI');
      expect(result.partnerLogos).toEqual([
        {
          id: '1b4e28ba-2fa1-41d2-883f-0016d3cca427',
          url: `${storage}/proj/eu-fi.png`,
          alt: 'EU FI',
          href: 'https://european-union.europa.eu/'
        },
        { id: '6fa459ea-ee8a-4ca4-894e-db77e160355e', url: `${storage}/proj/partner.svg`, alt: '' }
      ]);
    });

    it('resolves the publisher logo and every poster to the replacement of the requested locale', async () => {
      function replaced(name: string) {
        return {
          path: `proj/${name}.png`,
          pathDark: `proj/${name}-dark.png`,
          byLocale: { fi: { path: `proj/${name}-fi.png` }, sv: { path: `proj/${name}-sv.png` } }
        };
      }
      mockSupabase._mockResponses['app_settings'] = {
        data: {
          customization: {
            publisherLogo: replaced('logo'),
            poster: replaced('poster'),
            contestantPoster: replaced('contestant'),
            adminPoster: replaced('admin'),
            shareImage: replaced('share')
          }
        },
        error: null
      };
      const storage = 'http://localhost:54321/storage/v1/object/public/public-assets';
      function providerIn(locale: string): SupabaseDataProvider {
        return new SupabaseDataProvider({
          fetch: vi.fn(),
          client: asSupabaseMock(mockSupabase),
          locale,
          defaultLocale: 'en',
          projectId: TEST_PROJECT_ID
        });
      }

      const fi = await providerIn('fi').getAppCustomization();
      const en = await providerIn('en').getAppCustomization();

      for (const [key, name] of [
        ['publisherLogo', 'logo'],
        ['poster', 'poster'],
        ['contestantPoster', 'contestant'],
        ['adminPoster', 'admin'],
        ['shareImage', 'share']
      ] as const) {
        expect(fi[key]?.url).toBe(`${storage}/proj/${name}-fi.png`);
        expect(fi[key]?.urlDark).toBeUndefined();
        expect(en[key]?.url).toBe(`${storage}/proj/${name}.png`);
        expect(en[key]?.urlDark).toBe(`${storage}/proj/${name}-dark.png`);
      }
    });

    it('drops partner logos with a link that is not an http(s) URL alone, with one parse-failure record', async () => {
      mockSupabase._mockResponses['app_settings'] = {
        data: {
          customization: {
            publisherName: { en: 'Publisher EN' },
            shareImage: { path: 'proj/share.png' },
            partnerLogos: [
              { id: '1b4e28ba-2fa1-41d2-883f-0016d3cca427', path: 'proj/eu.png', href: 'javascript:alert(1)' }
            ]
          }
        },
        error: null
      };

      const { result, records } = await withCapturedLogs(() => provider.getAppCustomization());

      expect(result.partnerLogos).toBeUndefined();
      expect(result.publisherName).toBe('Publisher EN');
      expect(result.shareImage?.url).toBe(
        'http://localhost:54321/storage/v1/object/public/public-assets/proj/share.png'
      );
      expect(records).toHaveLength(1);
      expect(records[0].msg).toBe(CUSTOMIZATION_PARSE_FAILURE_MESSAGE);
      const issues = records[0].attributes?.issues as Array<string>;
      expect(issues.every((issue) => issue.split('.')[0] === 'partnerLogos')).toBe(true);
    });

    it('resolves the content page heroes in the requested locale', async () => {
      mockSupabase._mockResponses['app_settings'] = {
        data: {
          customization: {
            pages: {
              about: {
                hero: {
                  type: 'image',
                  image: {
                    path: 'proj/about-en.png',
                    alt: { en: 'About EN', fi: 'About FI' },
                    byLocale: { fi: { path: 'proj/about-fi.png' } }
                  }
                }
              },
              info: { hero: { type: 'none' } }
            }
          }
        },
        error: null
      };
      const fiProvider = new SupabaseDataProvider({
        fetch: vi.fn(),
        client: asSupabaseMock(mockSupabase),
        projectId: TEST_PROJECT_ID,
        locale: 'fi',
        defaultLocale: 'en'
      });

      const result = await fiProvider.getAppCustomization();

      const hero = result.pages?.about?.hero;
      expect(hero?.type === 'image' && hero.image.url).toBe(
        'http://localhost:54321/storage/v1/object/public/public-assets/proj/about-fi.png'
      );
      expect(hero?.type === 'image' && hero.image.alt).toBe('About FI');
      expect(result.pages?.info).toEqual({ hero: { type: 'none' } });
    });

    it('drops a malformed `pages` member alone, with one parse-failure record', async () => {
      mockSupabase._mockResponses['app_settings'] = {
        data: {
          customization: {
            poster: { path: 'proj/poster.jpg' },
            pages: { about: { hero: { type: 'gallery' } } }
          }
        },
        error: null
      };

      const { result, records } = await withCapturedLogs(() => provider.getAppCustomization());

      expect(result.pages).toBeUndefined();
      expect(result.poster?.url).toBe('http://localhost:54321/storage/v1/object/public/public-assets/proj/poster.jpg');
      expect(records).toHaveLength(1);
      const issues = records[0].attributes?.issues as Array<string>;
      expect(issues.every((issue) => issue.split('.')[0] === 'pages')).toBe(true);
    });

    it('gives an interface text of the locale alone, and a dynamic one in another language with its locale', async () => {
      mockSupabase._mockResponses['app_settings'] = {
        data: {
          customization: {
            translationOverrides: {
              'common.appTitle': { en: 'My VAA', fi: 'Minun VAA' },
              'common.startButton': { en: 'Start', fi: 'Aloita' },
              'common.next': { en: 'Onwards' },
              'common.previous': { en: 'Back', fi: '' },
              'dynamic.appName': { en: 'Compass', sv: 'Kompass' },
              'dynamic.about.title': { en: 'About', fi: 'Tietoa' }
            }
          }
        },
        error: null
      };

      const fiConfig: SupabaseAdapterConfig = {
        fetch: vi.fn(),
        client: asSupabaseMock(mockSupabase),
        projectId: TEST_PROJECT_ID,
        locale: 'fi',
        defaultLocale: 'en'
      };
      const fiProvider = new SupabaseDataProvider(fiConfig);

      const result = await fiProvider.getAppCustomization();

      // reason: tests use string literals not in the strict TranslationKey union; index access requires the same key type
      const overrides = result.translationOverrides as Record<string, string> | undefined;
      expect(overrides).toEqual({
        'common.appTitle': 'Minun VAA',
        'common.startButton': 'Aloita',
        'dynamic.appName': 'Compass',
        'dynamic.about.title': 'Tietoa'
      });
      expect(result.translationOverrideLocales).toEqual({ 'dynamic.appName': 'en' });
    });

    it('localizes contestantAppFAQ question and answer fields', async () => {
      mockSupabase._mockResponses['app_settings'] = {
        data: {
          customization: {
            contestantAppFAQ: [
              {
                question: { en: 'How?', fi: 'Miten?' },
                answer: { en: 'Like this', fi: 'Nain' }
              }
            ]
          }
        },
        error: null
      };

      const fiConfig: SupabaseAdapterConfig = {
        fetch: vi.fn(),
        client: asSupabaseMock(mockSupabase),
        projectId: TEST_PROJECT_ID,
        locale: 'fi',
        defaultLocale: 'en'
      };
      const fiProvider = new SupabaseDataProvider(fiConfig);

      const result = await fiProvider.getAppCustomization();

      expect(result.contestantAppFAQ?.[0].question).toBe('Miten?');
      expect(result.contestantAppFAQ?.[0].answer).toBe('Nain');
    });

    it('returns an empty customization for an open project with no readable row, asking no second RPC', async () => {
      mockSupabase._mockResponses['app_settings'] = { data: null, error: null };
      mockSupabase._mockRpcResponses['project_open_for_voters'] = { data: true, error: null };

      const result = await provider.getAppCustomization();

      expect(result).toEqual({});
      expect(rpcNamesCalled()).toEqual(['project_allowed_features', 'project_open_for_voters']);
    });

    describe('when the caller can read no settings row of a closed project', () => {
      /**
       * Mock a closed project and the customization `get_public_app_settings` answers.
       * @param data - The answer's `customization`.
       */
      function mockBranding(data: unknown): void {
        mockClosedProject({ customization: data });
      }

      it("answers the publisher name and logo of the provider's own project, localized and with public URLs", async () => {
        mockBranding({
          publisherName: { en: 'Publisher EN', fi: 'Publisher FI' },
          publisherLogo: { path: 'proj/logo.png', pathDark: 'proj/logo-dark.png' }
        });

        const result = await provider.getAppCustomization({ locale: 'fi' });

        expect(result.publisherName).toBe('Publisher FI');
        expect(result.publisherLogo?.url).toBe(
          'http://localhost:54321/storage/v1/object/public/public-assets/proj/logo.png'
        );
        expect(result.publisherLogo?.urlDark).toBe(
          'http://localhost:54321/storage/v1/object/public/public-assets/proj/logo-dark.png'
        );
        expect(mockSupabase.rpc.mock.calls).toEqual([
          ['project_allowed_features', { p_project_id: TEST_PROJECT_ID }],
          ['project_open_for_voters', { p_project_id: TEST_PROJECT_ID }],
          ['get_public_app_settings', { p_project_id: TEST_PROJECT_ID }]
        ]);
      });

      it('answers an empty customization, with nothing reported, when the project stores neither', async () => {
        mockBranding({ publisherName: null, publisherLogo: null });

        const { result, records } = await withCapturedLogs(() => provider.getAppCustomization());

        expect(result).toEqual({});
        expect(records).toHaveLength(0);
      });

      it('throws a getAppCustomization error when the branding RPC fails', async () => {
        mockClosedProject(null);
        mockSupabase._mockRpcResponses['get_public_app_settings'] = {
          data: null,
          error: { message: 'branding-boom' }
        };

        await expect(provider.getAppCustomization()).rejects.toThrow('getAppCustomization: branding-boom');
      });

      it('throws when the branding RPC answers something that is not an object', async () => {
        mockClosedProject(null);

        await expect(provider.getAppCustomization()).rejects.toThrow('non-object');
      });
    });

    it('asks no branding when the caller can read the settings row', async () => {
      mockSupabase._mockResponses['app_settings'] = { data: { customization: {} }, error: null };

      await provider.getAppCustomization();

      expect(rpcNamesCalled()).toEqual(['project_allowed_features']);
    });

    it('returns empty object if customization column is empty/null', async () => {
      mockSupabase._mockResponses['app_settings'] = {
        data: { customization: null },
        error: null
      };

      const result = await provider.getAppCustomization();

      expect(result).toEqual({});
    });

    it('parses a customization row missing every field into the same empty customization', async () => {
      mockSupabase._mockResponses['app_settings'] = { data: { customization: {} }, error: null };

      const { result, records } = await withCapturedLogs(() => provider.getAppCustomization());

      expect(result).toEqual({});
      expect(records).toHaveLength(0);
    });

    it('drops only the malformed publisherLogo and keeps the rest of the customization usable', async () => {
      mockSupabase._mockResponses['app_settings'] = {
        data: {
          customization: {
            publisherName: { en: 'Publisher EN' },
            publisherLogo: { path: 42 },
            poster: { path: 'proj/poster.jpg' }
          }
        },
        error: null
      };

      const { result, records } = await withCapturedLogs(() => provider.getAppCustomization());

      expect(result.publisherLogo).toBeUndefined();
      expect(result.publisherName).toBe('Publisher EN');
      expect(result.poster?.url).toBe('http://localhost:54321/storage/v1/object/public/public-assets/proj/poster.jpg');
      expect(records).toHaveLength(1);
      expect(records[0].severityText).toBe('ERROR');
      expect(records[0].attributes?.issues).toEqual(['publisherLogo.path']);
    });

    it('preserves the publisher name when an unrecognised top-level key is present', async () => {
      // A partial-preserve that drops the whole column on an unrecognised top-level key fails here with `expected undefined to be 'Publisher EN'`.
      mockSupabase._mockResponses['app_settings'] = {
        data: {
          customization: {
            publisherName: { en: 'Publisher EN' },
            bogusTopLevelKey: 1
          }
        },
        error: null
      };

      const { result, records } = await withCapturedLogs(() => provider.getAppCustomization());

      expect(result.publisherName).toBe('Publisher EN');
      expect(records).toHaveLength(1);
      expect(records[0].severityText).toBe('ERROR');
      expect(records[0].attributes?.rejectedKeys).toEqual(['bogusTopLevelKey']);
    });

    describe('branding', () => {
      const LIGHT: ThemeColorInput = {
        primary: '#2546a8',
        secondary: '#666666',
        accent: '#0a716b',
        neutral: '#333333',
        'base-100': '#ffffff',
        warning: '#a82525',
        tint: '#d1ebee'
      };
      const DARK: ThemeColorInput = {
        primary: '#6887e3',
        secondary: '#8c8c8c',
        accent: '#11a8a0',
        neutral: '#cccccc',
        'base-100': '#000000',
        warning: '#e16060',
        tint: '#1f2324'
      };
      const THEME: ThemeInput = { light: LIGHT, dark: DARK };
      // `secondary` falls below 4.5:1 on the light base-200 and base-300.
      const LOW_CONTRAST_THEME: ThemeInput = { light: { ...LIGHT, secondary: '#707070' }, dark: DARK };
      const PROJECT = '11111111-2222-4333-8444-555555555555';
      const REGULAR = `${PROJECT}/project/branding/aaaaaaaa-0000-4000-8000-000000000001.woff2`;
      const BOLD = `${PROJECT}/project/branding/aaaaaaaa-0000-4000-8000-000000000002.woff2`;
      const FONT: StoredFont = {
        source: 'upload',
        family: 'Brand Sans',
        style: 'sans',
        faces: [
          { path: REGULAR, weight: 400 },
          { path: BOLD, weight: 700 }
        ],
        metrics: { unitsPerEm: 2048, ascent: 1984, descent: -494, lineGap: 0, xWidthAvg: 1000 }
      };
      const FAVICON = { path: 'proj/favicon.png', pathDark: 'proj/favicon-dark.png' };
      const LOGO = { path: 'proj/logo.png' };
      const STORAGE = 'http://localhost:54321/storage/v1/object/public/public-assets';
      const HEX = /#[0-9a-fA-F]{6}/;

      beforeEach(() => {
        // Restores the pass-through, so a once-implementation a case left unconsumed cannot reach the next case.
        vi.mocked(deriveTheme).mockReset();
      });

      /**
       * A `get_public_app_settings` answer for a closed project carrying the given customization.
       * @param customization - The answer's `customization` member.
       * @returns The whole answer, its four settings values unset.
       */
      function publicAnswer(customization: unknown): Record<string, unknown> {
        return {
          access: { contestantApp: null, contestantEditing: null },
          analytics: { trackEvents: null },
          contestantApp: { servedEntityTypes: null },
          customization
        };
      }

      it('leaves out the look of its own that the project may not use', async () => {
        mockSupabase._mockResponses['app_settings'] = {
          data: { customization: { theme: THEME, publisherName: { en: 'Publisher' } } },
          error: null
        };
        mockSupabase._mockRpcResponses['project_allowed_features'] = { data: [], error: null };

        const customization = await provider.getAppCustomization();

        expect(customization.theme).toBeUndefined();
        expect(customization.publisherName).toBe('Publisher');
      });

      it('keeps it when the features cannot be read', async () => {
        mockSupabase._mockResponses['app_settings'] = {
          data: { customization: { theme: THEME } },
          error: null
        };
        mockSupabase._mockRpcResponses['project_allowed_features'] = { data: null, error: { message: 'boom' } };

        expect((await provider.getAppCustomization()).theme).toBeDefined();
      });

      it('derives the stored theme and resolves the favicon and the font of a readable row', async () => {
        mockSupabase._mockResponses['app_settings'] = {
          data: { customization: { theme: THEME, font: FONT, favicon: FAVICON } },
          error: null
        };

        const { result, records } = await withCapturedLogs(() => provider.getAppCustomization());

        expect(result.theme).toEqual(deriveTheme(THEME));
        expect(result.favicon?.url).toBe(`${STORAGE}/proj/favicon.png`);
        expect(result.favicon?.urlDark).toBe(`${STORAGE}/proj/favicon-dark.png`);
        expect(result.font).toMatchObject({
          source: 'upload',
          family: 'Brand Sans',
          preloadUrl: `${STORAGE}/${REGULAR}`,
          faces: [
            { url: `${STORAGE}/${REGULAR}`, weight: 400, italic: false },
            { url: `${STORAGE}/${BOLD}`, weight: 700, italic: false }
          ]
        });
        expect(records).toHaveLength(0);
      });

      it('drops a theme that fails contrast alone, with one record naming the pairs and no colour', async () => {
        mockSupabase._mockResponses['app_settings'] = {
          data: {
            customization: { theme: LOW_CONTRAST_THEME, publisherName: { en: 'Publisher EN' }, publisherLogo: LOGO }
          },
          error: null
        };

        const { result, records } = await withCapturedLogs(() => provider.getAppCustomization());

        expect(result.theme).toBeUndefined();
        expect(result.publisherName).toBe('Publisher EN');
        expect(result.publisherLogo?.url).toBe(`${STORAGE}/proj/logo.png`);
        expect(records).toHaveLength(1);
        expect(records[0].severityText).toBe('ERROR');
        expect(records[0].msg).toBe(THEME_CONTRAST_FAILURE_MESSAGE);
        expect(records[0].attributes?.column).toBe('app_settings.customization');
        expect(records[0].attributes?.pairs).toEqual(['light:secondary/base-200', 'light:secondary/base-300']);
        expect(JSON.stringify(records)).not.toMatch(HEX);
      });

      it('drops a theme deriveTheme cannot derive for any other reason, logging only the error name', async () => {
        vi.mocked(deriveTheme).mockImplementationOnce(() => {
          throw new RangeError('cannot derive #2546a8');
        });
        mockSupabase._mockResponses['app_settings'] = {
          data: { customization: { theme: THEME, font: FONT, publisherName: { en: 'Publisher EN' } } },
          error: null
        };

        const { result, records } = await withCapturedLogs(() => provider.getAppCustomization());

        expect(result.theme).toBeUndefined();
        expect(result.publisherName).toBe('Publisher EN');
        expect(result.font?.family).toBe('Brand Sans');
        expect(records).toHaveLength(1);
        expect(records[0].severityText).toBe('ERROR');
        expect(records[0].msg).toBe(THEME_DERIVATION_FAILURE_MESSAGE);
        expect(records[0].attributes?.column).toBe('app_settings.customization');
        expect(records[0].attributes?.error).toBe('RangeError');
        expect(JSON.stringify(records)).not.toMatch(HEX);
      });

      it('drops a font without its bold weight alone and keeps the theme', async () => {
        mockSupabase._mockResponses['app_settings'] = {
          data: { customization: { theme: THEME, font: { ...FONT, faces: [{ path: REGULAR, weight: 400 }] } } },
          error: null
        };

        const { result, records } = await withCapturedLogs(() => provider.getAppCustomization());

        expect(result.font).toBeUndefined();
        expect(result.theme).toEqual(deriveTheme(THEME));
        expect(records).toHaveLength(1);
        expect(records[0].msg).toBe(CUSTOMIZATION_PARSE_FAILURE_MESSAGE);
        const issues = records[0].attributes?.issues as Array<string>;
        expect(issues.length).toBeGreaterThan(0);
        expect(issues.every((issue) => issue.split('.')[0] === 'font')).toBe(true);
      });

      it('reads the branding subset of a closed project through get_public_app_settings', async () => {
        mockClosedProject(
          publicAnswer({
            theme: THEME,
            font: FONT,
            favicon: FAVICON,
            publisherLogo: LOGO,
            publisherName: { en: 'Publisher EN', fi: 'Publisher FI' }
          })
        );
        const fiProvider = new SupabaseDataProvider({
          fetch: vi.fn(),
          client: asSupabaseMock(mockSupabase),
          projectId: TEST_PROJECT_ID,
          locale: 'fi',
          defaultLocale: 'en'
        });

        const { result, records } = await withCapturedLogs(() => fiProvider.getAppCustomization());

        expect(rpcNamesCalled()).toEqual([
          'project_allowed_features',
          'project_open_for_voters',
          'get_public_app_settings'
        ]);
        expect(result.theme).toEqual(deriveTheme(THEME));
        expect(result.font?.source).toBe('upload');
        expect(result.font?.family).toBe('Brand Sans');
        expect(result.favicon?.url).toBe(`${STORAGE}/proj/favicon.png`);
        expect(result.publisherLogo?.url).toBe(`${STORAGE}/proj/logo.png`);
        expect(result.publisherName).toBe('Publisher FI');
        expect(records).toHaveLength(0);
      });

      it('drops a closed project theme answered as "invalid" alone, with one parse-failure record', async () => {
        mockClosedProject(publicAnswer({ theme: 'invalid', favicon: FAVICON, publisherName: { en: 'Publisher EN' } }));

        const { result, records } = await withCapturedLogs(() => provider.getAppCustomization());

        expect(result.theme).toBeUndefined();
        expect(result.favicon?.url).toBe(`${STORAGE}/proj/favicon.png`);
        expect(result.publisherName).toBe('Publisher EN');
        expect(records).toHaveLength(1);
        expect(records[0].msg).toBe(CUSTOMIZATION_PARSE_FAILURE_MESSAGE);
        expect(records[0].attributes?.issues).toEqual(['theme']);
      });

      it('resolves the four public images of a closed project', async () => {
        mockClosedProject(
          publicAnswer({
            poster: { path: 'proj/poster.jpg', alt: { en: 'Poster EN' } },
            contestantPoster: { path: 'proj/cand.png' },
            adminPoster: { path: 'proj/admin.png', pathDark: 'proj/admin-dark.png' },
            shareImage: { path: 'proj/share.png', alt: { en: 'Share EN' } }
          })
        );

        const { result, records } = await withCapturedLogs(() => provider.getAppCustomization());

        expect(result.poster?.url).toBe(`${STORAGE}/proj/poster.jpg`);
        expect(result.poster?.alt).toBe('Poster EN');
        expect(result.contestantPoster?.url).toBe(`${STORAGE}/proj/cand.png`);
        expect(result.adminPoster?.urlDark).toBe(`${STORAGE}/proj/admin-dark.png`);
        expect(result.shareImage?.url).toBe(`${STORAGE}/proj/share.png`);
        expect(result.shareImage?.alt).toBe('Share EN');
        expect(records).toHaveLength(0);
      });

      it('copies no customization member of a closed project beyond the ten public ones, the partner logos among them', async () => {
        mockClosedProject(
          publicAnswer({
            publisherName: { en: 'Publisher EN' },
            publisherLogo: null,
            poster: { path: 'proj/poster.jpg' },
            translationOverrides: { 'common.appTitle': { en: 'Leaked' } },
            contestantAppFAQ: [{ question: { en: 'Q' }, answer: { en: 'A' } }],
            partnerLogos: [{ id: '1b4e28ba-2fa1-41d2-883f-0016d3cca427', path: 'proj/eu.png' }]
          })
        );

        const { result, records } = await withCapturedLogs(() => provider.getAppCustomization());

        expect(result.publisherName).toBe('Publisher EN');
        expect(result.publisherLogo).toBeUndefined();
        expect(result.poster?.url).toBe(`${STORAGE}/proj/poster.jpg`);
        expect(result.translationOverrides).toBeUndefined();
        expect(result.contestantAppFAQ).toBeUndefined();
        expect(result.partnerLogos).toEqual([
          { id: '1b4e28ba-2fa1-41d2-883f-0016d3cca427', url: `${STORAGE}/proj/eu.png`, alt: '' }
        ]);
        expect(records).toHaveLength(0);
      });

      it('throws, naming the method, when get_public_app_settings fails', async () => {
        mockClosedProject(null);
        mockSupabase._mockRpcResponses['get_public_app_settings'] = { data: null, error: { message: 'rpc-boom' } };

        await expect(provider.getAppCustomization()).rejects.toThrow(/^getAppCustomization: rpc-boom/);
      });

      it('throws, naming the method, when project_open_for_voters fails', async () => {
        mockClosedProject(null);
        mockSupabase._mockRpcResponses['project_open_for_voters'] = { data: null, error: { message: 'open-boom' } };

        await expect(provider.getAppCustomization()).rejects.toThrow(/^getAppCustomization: open-boom/);
      });

      it('throws when get_public_app_settings answers a non-object', async () => {
        mockClosedProject(['not', 'an', 'object']);

        await expect(provider.getAppCustomization()).rejects.toThrow(/^getAppCustomization: /);
      });

      it('throws when project_open_for_voters answers a non-boolean', async () => {
        mockClosedProject(publicAnswer({}));
        mockSupabase._mockRpcResponses['project_open_for_voters'] = { data: null, error: null };

        await expect(provider.getAppCustomization()).rejects.toThrow(/^getAppCustomization: /);
      });
    });
  });

  describe('getElectionData', () => {
    it('fetches elections with embedded election_constituency_groups and returns ElectionData array', async () => {
      mockSupabase._mockResponses['elections'] = {
        data: [
          {
            id: 'e1',
            name: { en: 'Election 2024' },
            short_name: { en: 'E24' },
            info: null,
            sort_order: 1,
            election_date: '2024-06-01',
            nomination_shape: 'organization_list',
            current_round: 1,
            multiple_rounds: false,
            color: null,
            image: null,
            custom_data: null,
            subtype: null,
            election_constituency_groups: [{ constituency_group_id: 'cg1' }]
          }
        ],
        error: null
      };

      const result = await provider.getElectionData();

      expect(mockSupabase.from).toHaveBeenCalledWith('elections');
      expect(result).toHaveLength(1);
      expect(result[0].id).toBe('e1');
      expect(result[0].name).toBe('Election 2024');
    });

    // The row's two columns disagree on purpose: `subtype` holds the kind of election and `nomination_shape` holds the nomination shape, and only a row where they differ can tell which column fed which property.
    it('maps election_date to date and current_round to round, and feeds subtype from its OWN column', async () => {
      mockSupabase._mockResponses['elections'] = {
        data: [
          {
            id: 'e1',
            name: { en: 'Election' },
            short_name: null,
            info: null,
            sort_order: 1,
            election_date: '2024-06-01',
            nomination_shape: 'organization_list',
            current_round: 2,
            multiple_rounds: true,
            color: null,
            image: null,
            custom_data: null,
            subtype: 'presidential',
            election_constituency_groups: []
          }
        ],
        error: null
      };

      const result = await provider.getElectionData();

      expect(result[0].date).toBe('2024-06-01');
      expect(result[0].round).toBe(2);
      expect(result[0].subtype).toBe('presidential');
      expect(result[0].nominationShape).toBe('organization_list');
    });

    // A row whose nomination-shape column is populated and whose subtype column is empty yields no subtype: the shape reaches `nominationShape` and nothing else.
    it('never feeds subtype from the nomination-shape column', async () => {
      mockSupabase._mockResponses['elections'] = {
        data: [
          {
            id: 'e1',
            name: { en: 'Election' },
            short_name: null,
            info: null,
            sort_order: 1,
            election_date: null,
            nomination_shape: 'candidate_only',
            current_round: 1,
            multiple_rounds: false,
            color: null,
            image: null,
            custom_data: null,
            subtype: null,
            election_constituency_groups: []
          }
        ],
        error: null
      };

      const result = await provider.getElectionData();

      expect(result[0].subtype).toBeUndefined();
      expect(result[0].nominationShape).toBe('candidate_only');
    });

    it.each(Constants.public.Enums.nomination_shape)(
      'maps nomination_shape %s to nominationShape, whatever subtype holds',
      async (shape) => {
        mockSupabase._mockResponses['elections'] = {
          data: [
            {
              id: 'e1',
              name: { en: 'Election' },
              short_name: null,
              info: null,
              sort_order: 1,
              election_date: null,
              nomination_shape: shape,
              current_round: 1,
              multiple_rounds: false,
              color: null,
              image: null,
              custom_data: null,
              subtype: 'municipal',
              election_constituency_groups: []
            }
          ],
          error: null
        };

        const result = await provider.getElectionData();

        expect(result[0].nominationShape).toBe(shape);
        expect(result[0].subtype).toBe('municipal');
      }
    );

    it('knows the same nomination shapes as the generated database enum nomination_shape', () => {
      expect(Object.values(NOMINATION_SHAPE).sort()).toEqual([...Constants.public.Enums.nomination_shape].sort());
    });

    it('extracts constituencyGroupIds from join table rows as array of UUID strings', async () => {
      mockSupabase._mockResponses['elections'] = {
        data: [
          {
            id: 'e1',
            name: { en: 'Election' },
            short_name: null,
            info: null,
            sort_order: 1,
            election_date: null,
            nomination_shape: 'organization_list',
            current_round: 1,
            multiple_rounds: false,
            color: null,
            image: null,
            custom_data: null,
            subtype: null,
            election_constituency_groups: [{ constituency_group_id: 'cg1' }, { constituency_group_id: 'cg2' }]
          }
        ],
        error: null
      };

      const result = await provider.getElectionData();

      expect(result[0].constituencyGroupIds).toEqual(['cg1', 'cg2']);
    });

    it('converts image field via parseStoredImage', async () => {
      mockSupabase._mockResponses['elections'] = {
        data: [
          {
            id: 'e1',
            name: { en: 'Election' },
            short_name: null,
            info: null,
            sort_order: 1,
            election_date: null,
            nomination_shape: 'organization_list',
            current_round: 1,
            multiple_rounds: false,
            color: null,
            image: { path: 'proj/election/e1/banner.png' },
            custom_data: null,
            subtype: null,
            election_constituency_groups: []
          }
        ],
        error: null
      };

      const result = await provider.getElectionData();

      expect(result[0].image?.url).toBe(
        'http://localhost:54321/storage/v1/object/public/public-assets/proj/election/e1/banner.png'
      );
    });

    it('localizes name, short_name, info fields', async () => {
      mockSupabase._mockResponses['elections'] = {
        data: [
          {
            id: 'e1',
            name: { en: 'Election EN', fi: 'Election FI' },
            short_name: { en: 'E-EN', fi: 'E-FI' },
            info: { en: 'Info EN', fi: 'Info FI' },
            sort_order: 1,
            election_date: null,
            nomination_shape: 'organization_list',
            current_round: 1,
            multiple_rounds: false,
            color: null,
            image: null,
            custom_data: null,
            subtype: null,
            election_constituency_groups: []
          }
        ],
        error: null
      };

      const fiConfig: SupabaseAdapterConfig = {
        fetch: vi.fn(),
        client: asSupabaseMock(mockSupabase),
        projectId: TEST_PROJECT_ID,
        locale: 'fi',
        defaultLocale: 'en'
      };
      const fiProvider = new SupabaseDataProvider(fiConfig);

      const result = await fiProvider.getElectionData();

      expect(result[0].name).toBe('Election FI');
      expect(result[0].shortName).toBe('E-FI');
      expect(result[0].info).toBe('Info FI');
    });

    it('leaves a name stored only in a locale the project does not offer empty, and shows it when every locale is offered', async () => {
      mockSupabase._mockResponses['elections'] = {
        data: [
          {
            id: 'e1',
            name: { sv: 'Val' },
            short_name: null,
            info: null,
            sort_order: 1,
            election_date: null,
            nomination_shape: 'organization_list',
            current_round: 1,
            multiple_rounds: false,
            color: null,
            image: null,
            custom_data: null,
            subtype: null,
            election_constituency_groups: []
          }
        ],
        error: null
      };
      const config: SupabaseAdapterConfig = {
        fetch: vi.fn(),
        client: asSupabaseMock(mockSupabase),
        projectId: TEST_PROJECT_ID,
        locale: 'en'
      };

      const subsetProvider = runInI18nScope(
        { overrides: {}, defaultLocale: 'en', locales: ['en', 'fi'] },
        () => new SupabaseDataProvider(config)
      );
      const poolProvider = runInI18nScope(
        { overrides: {}, defaultLocale: 'en' },
        () => new SupabaseDataProvider(config)
      );

      expect((await subsetProvider.getElectionData())[0].name ?? '').toBe('');
      expect((await poolProvider.getElectionData())[0].name).toBe('Val');
    });

    it('applies id filter when options.id is provided', async () => {
      mockSupabase._mockResponses['elections'] = {
        data: [],
        error: null
      };

      await provider.getElectionData({ id: 'e1' });

      const chain = mockSupabase.from.mock.results[0].value;
      expect(chain.eq).toHaveBeenCalledWith('id', 'e1');
    });
  });

  describe('getConstituencyData', () => {
    it('returns { groups: ConstituencyGroupData[], constituencies: ConstituencyData[] }', async () => {
      mockSupabase._mockResponses['constituency_groups'] = {
        data: [
          {
            id: 'cg1',
            name: { en: 'Group 1' },
            short_name: null,
            info: null,
            sort_order: 1,
            color: null,
            image: null,
            custom_data: null,
            subtype: null,
            constituency_group_constituencies: [{ constituency_id: 'c1' }]
          }
        ],
        error: null
      };
      mockSupabase._mockResponses['constituencies'] = {
        data: [
          {
            id: 'c1',
            name: { en: 'Constituency 1' },
            short_name: null,
            info: null,
            sort_order: 1,
            color: null,
            image: null,
            custom_data: null,
            subtype: null,
            keywords: null,
            parent_id: null
          }
        ],
        error: null
      };

      const result = await provider.getConstituencyData();

      expect(result.groups).toHaveLength(1);
      expect(result.constituencies).toHaveLength(1);
      expect(result.groups[0].id).toBe('cg1');
      expect(result.constituencies[0].id).toBe('c1');
    });

    it('extracts constituencyIds from join table rows', async () => {
      mockSupabase._mockResponses['constituency_groups'] = {
        data: [
          {
            id: 'cg1',
            name: { en: 'Group' },
            short_name: null,
            info: null,
            sort_order: 1,
            color: null,
            image: null,
            custom_data: null,
            subtype: null,
            constituency_group_constituencies: [{ constituency_id: 'c1' }, { constituency_id: 'c2' }]
          }
        ],
        error: null
      };
      mockSupabase._mockResponses['constituencies'] = {
        data: [],
        error: null
      };

      const result = await provider.getConstituencyData();

      expect(result.groups[0].constituencyIds).toEqual(['c1', 'c2']);
    });

    it('localizes keywords field then splits by comma+whitespace into string array', async () => {
      mockSupabase._mockResponses['constituency_groups'] = {
        data: [],
        error: null
      };
      mockSupabase._mockResponses['constituencies'] = {
        data: [
          {
            id: 'c1',
            name: { en: 'Constituency' },
            short_name: null,
            info: null,
            sort_order: 1,
            color: null,
            image: null,
            custom_data: null,
            subtype: null,
            keywords: { en: 'Helsinki, Espoo, Vantaa', fi: 'Helsinki, Espoo, Vantaa' },
            parent_id: null
          }
        ],
        error: null
      };

      const result = await provider.getConstituencyData();

      expect(result.constituencies[0].keywords).toEqual(['Helsinki', 'Espoo', 'Vantaa']);
    });

    it('applies id filter to constituency_groups (not constituencies)', async () => {
      mockSupabase._mockResponses['constituency_groups'] = {
        data: [],
        error: null
      };
      mockSupabase._mockResponses['constituencies'] = {
        data: [],
        error: null
      };

      await provider.getConstituencyData({ id: 'cg1' });

      // constituency_groups should have the id filter applied
      const groupChain = mockSupabase.from.mock.results[0].value;
      expect(groupChain.eq).toHaveBeenCalledWith('id', 'cg1');

      // constituencies should carry the project filter and NO id filter: a constituency may belong to a group through a parent chain, so narrowing the second read by the caller's group id would drop it. The assertion is on the absence of an `id` filter specifically rather than on the absence of any filter, because every read now carries the project.
      const constChain = mockSupabase.from.mock.results[1].value;
      expect(constChain.eq).toHaveBeenCalledWith('project_id', '00000000-0000-0000-0000-000000000001');
      expect(constChain.eq.mock.calls.map(([column]: [string]) => column)).toEqual(['project_id']);
    });

    it('converts image fields via parseStoredImage', async () => {
      mockSupabase._mockResponses['constituency_groups'] = {
        data: [
          {
            id: 'cg1',
            name: { en: 'Group' },
            short_name: null,
            info: null,
            sort_order: 1,
            color: null,
            image: { path: 'proj/group/cg1/img.png' },
            custom_data: null,
            subtype: null,
            constituency_group_constituencies: []
          }
        ],
        error: null
      };
      mockSupabase._mockResponses['constituencies'] = {
        data: [
          {
            id: 'c1',
            name: { en: 'Const' },
            short_name: null,
            info: null,
            sort_order: 1,
            color: null,
            image: { path: 'proj/const/c1/img.png' },
            custom_data: null,
            subtype: null,
            keywords: null,
            parent_id: null
          }
        ],
        error: null
      };

      const result = await provider.getConstituencyData();

      expect(result.groups[0].image?.url).toBe(
        'http://localhost:54321/storage/v1/object/public/public-assets/proj/group/cg1/img.png'
      );
      expect(result.constituencies[0].image?.url).toBe(
        'http://localhost:54321/storage/v1/object/public/public-assets/proj/const/c1/img.png'
      );
    });
  });

  describe('getNominationPlaces', () => {
    it("answers the election and constituency of each of an entity's confirmed nominations in the project", async () => {
      mockSupabase._mockResponses['nominations'] = {
        data: [{ id: 'n1', election_id: 'e1', constituency_id: 'c1' }],
        error: null
      };

      expect(await provider.getNominationPlaces({ entityType: ENTITY_TYPE.Organization, entityId: 'o1' })).toEqual([
        { nominationId: 'n1', electionId: 'e1', constituencyId: 'c1' }
      ]);
      expect(eqCallsFor(mockSupabase, 'nominations')).toEqual(
        expect.arrayContaining([
          ['organization_id', 'o1'],
          ['confirmed', true],
          ['project_id', '00000000-0000-0000-0000-000000000001']
        ])
      );
    });

    it('throws when the read fails', async () => {
      mockSupabase._mockResponses['nominations'] = { data: null, error: { message: 'denied' } };
      await expect(provider.getNominationPlaces({ entityType: ENTITY_TYPE.Candidate, entityId: 'c1' })).rejects.toThrow(
        'getNominationPlaces: denied'
      );
    });
  });

  describe('getNominationCounts', () => {
    const PROJECT_ID = '00000000-0000-0000-0000-000000000001';

    /**
     * One nominations row as the counts read selects it.
     * @param election_id - The election.
     * @param constituency_id - The constituency.
     * @param entity_type - The nominated entity's type.
     * @param election_round - The election round, `null` as the column allows.
     * @returns The row.
     */
    function countRow(
      election_id: string,
      constituency_id: string,
      entity_type: string,
      election_round: number | null = 1
    ): Record<string, unknown> {
      return { election_id, constituency_id, entity_type, election_round };
    }

    it('counts the rows per election, constituency, entity type and round', async () => {
      mockSupabase._mockResponses['nominations'] = {
        data: [
          countRow('e1', 'c1', 'candidate'),
          countRow('e1', 'c1', 'candidate'),
          countRow('e1', 'c1', 'candidate'),
          countRow('e1', 'c1', 'organization'),
          countRow('e1', 'c2', 'candidate'),
          countRow('e1', 'c1', 'candidate', 2)
        ],
        error: null
      };

      const result = await provider.getNominationCounts();

      expect(result).toHaveLength(4);
      expect(result).toEqual(
        expect.arrayContaining([
          { electionId: 'e1', constituencyId: 'c1', entityType: ENTITY_TYPE.Candidate, electionRound: 1, count: 3 },
          { electionId: 'e1', constituencyId: 'c1', entityType: ENTITY_TYPE.Organization, electionRound: 1, count: 1 },
          { electionId: 'e1', constituencyId: 'c2', entityType: ENTITY_TYPE.Candidate, electionRound: 1, count: 1 },
          { electionId: 'e1', constituencyId: 'c1', entityType: ENTITY_TYPE.Candidate, electionRound: 2, count: 1 }
        ])
      );
    });

    it('counts a row without a round as round 1, as the data model reads it', async () => {
      mockSupabase._mockResponses['nominations'] = {
        data: [countRow('e1', 'c1', 'candidate', null), countRow('e1', 'c1', 'candidate', 1)],
        error: null
      };

      expect(await provider.getNominationCounts()).toEqual([
        { electionId: 'e1', constituencyId: 'c1', entityType: ENTITY_TYPE.Candidate, electionRound: 1, count: 2 }
      ]);
    });

    it('selects only the four counted columns of confirmed rows of the project, ordered by id', async () => {
      mockSupabase._mockResponses['nominations'] = { data: [], error: null };

      await provider.getNominationCounts();

      const chains = mockSupabase._chains.filter((entry) => entry.table === 'nominations');
      expect(chains).toHaveLength(1);
      expect(chains[0].chain.select).toHaveBeenCalledWith('election_id, constituency_id, entity_type, election_round');
      expect(eqCallsFor(mockSupabase, 'nominations')).toEqual(
        expect.arrayContaining([
          ['confirmed', true],
          ['project_id', PROJECT_ID]
        ])
      );
      expect(orderCallsFor(mockSupabase, 'nominations').map((call) => call[0])).toEqual(['id']);
      expect(rangeCallsFor(mockSupabase, 'nominations')).toEqual([[0, 49999]]);
    });

    it('reads past a full first page with a second ranged request and counts both pages', async () => {
      mockSupabase._mockResponseQueues['nominations'] = [
        { data: Array.from({ length: 50000 }, () => countRow('e1', 'c1', 'candidate')), error: null },
        { data: [countRow('e1', 'c1', 'candidate'), countRow('e1', 'c1', 'organization')], error: null }
      ];

      const result = await provider.getNominationCounts();

      expect(rangeCallsFor(mockSupabase, 'nominations')).toEqual([
        [0, 49999],
        [50000, 99999]
      ]);
      for (const { chain } of mockSupabase._chains.filter((entry) => entry.table === 'nominations')) {
        expect(chain.eq).toHaveBeenCalledWith('confirmed', true);
      }
      expect(result).toEqual(
        expect.arrayContaining([
          { electionId: 'e1', constituencyId: 'c1', entityType: ENTITY_TYPE.Candidate, electionRound: 1, count: 50001 },
          { electionId: 'e1', constituencyId: 'c1', entityType: ENTITY_TYPE.Organization, electionRound: 1, count: 1 }
        ])
      );
      expect(result).toHaveLength(2);
    });

    it('resolves to an empty list when there are no rows', async () => {
      mockSupabase._mockResponses['nominations'] = { data: [], error: null };
      expect(await provider.getNominationCounts()).toEqual([]);
    });

    it('rejects on a query error', async () => {
      mockSupabase._mockResponses['nominations'] = { data: null, error: { message: 'boom' } };
      await expect(provider.getNominationCounts()).rejects.toThrow('getNominationCounts: boom');
    });
  });

  describe('getEntityData', () => {
    // A page boundary cut on `sort_order` alone is not stable across requests (measured: 768 of 36,056 rows swapped for duplicates), so `id` is the tie-breaker on every paged table read.
    it('orders each entity table by sort_order then id and requests the first page of 50,000 rows', async () => {
      mockSupabase._mockResponses['candidates'] = { data: [], error: null };
      mockSupabase._mockResponses['organizations'] = { data: [], error: null };

      await provider.getEntityData();

      for (const table of ['candidates', 'organizations']) {
        expect(orderCallsFor(mockSupabase, table).map((call) => call[0])).toEqual(['sort_order', 'id']);
        expect(rangeCallsFor(mockSupabase, table)).toEqual([[0, 49999]]);
      }
    });

    // REGRESSION. An unpaged read returns 1,000 of 1,510 nominations with HTTP 200 under the default row cap; a full first page must be followed by a request for the next one, built on a fresh query.
    it('reads past a full first page of 50,000 candidates with a second ranged request', async () => {
      const fullPage = Array.from({ length: 50000 }, (_, i) => ({
        id: `c${i}`,
        name: { en: `Candidate ${i}` },
        sort_order: i,
        image: null,
        answers: null
      }));
      mockSupabase._mockResponseQueues['candidates'] = [
        { data: fullPage, error: null },
        { data: [], error: null }
      ];
      mockSupabase._mockResponses['organizations'] = { data: [], error: null };

      const result = await provider.getEntityData({ entityType: ENTITY_TYPE.Candidate });

      expect(result).toHaveLength(50000);
      expect(rangeCallsFor(mockSupabase, 'candidates')).toEqual([
        [0, 49999],
        [50000, 99999]
      ]);
      // A fresh builder per page: two chains for the table, each ranged once.
      expect(mockSupabase._chains.filter((entry) => entry.table === 'candidates')).toHaveLength(2);
    });

    it('fetches candidates with firstName, lastName, organizationId and type=candidate', async () => {
      mockSupabase._mockResponses['candidates'] = {
        data: [
          {
            id: 'c1',
            name: { en: 'Jane Doe' },
            short_name: null,
            info: null,
            sort_order: 1,
            color: null,
            image: null,
            custom_data: null,
            subtype: null,
            first_name: 'Jane',
            last_name: 'Doe',
            organization_id: 'org1',
            answers: { q1: { value: 3, info: { en: 'Because...' } } }
          }
        ],
        error: null
      };
      mockSupabase._mockResponses['organizations'] = {
        data: [],
        error: null
      };

      const result = (await provider.getEntityData()) as Array<EntityTestNarrow>;

      const candidate = result.find((e) => e.id === 'c1');
      expect(candidate).toBeDefined();
      expect(candidate?.type).toBe('candidate');
      expect(candidate?.firstName).toBe('Jane');
      expect(candidate?.lastName).toBe('Doe');
      expect(candidate?.organizationId).toBe('org1');
    });

    it('fetches organizations and sets type to organization', async () => {
      mockSupabase._mockResponses['candidates'] = {
        data: [],
        error: null
      };
      mockSupabase._mockResponses['organizations'] = {
        data: [
          {
            id: 'org1',
            name: { en: 'Party A' },
            short_name: { en: 'PA' },
            info: null,
            sort_order: 1,
            color: null,
            image: null,
            custom_data: null,
            subtype: null,
            answers: { q1: { value: 2 } }
          }
        ],
        error: null
      };

      const result = (await provider.getEntityData()) as Array<EntityTestNarrow>;

      const org = result.find((e) => e.id === 'org1');
      expect(org).toBeDefined();
      expect(org?.type).toBe('organization');
    });

    it('applies entityType filter (queries only the specified entity table)', async () => {
      mockSupabase._mockResponses['candidates'] = {
        data: [
          {
            id: 'c1',
            name: { en: 'Jane' },
            short_name: null,
            info: null,
            sort_order: 1,
            color: null,
            image: null,
            custom_data: null,
            subtype: null,
            first_name: 'Jane',
            last_name: 'Doe',
            organization_id: null,
            answers: null
          }
        ],
        error: null
      };

      await provider.getEntityData({ entityType: ENTITY_TYPE.Candidate });

      // Should only query candidates table, not organizations
      const calledTables = mockSupabase.from.mock.calls.map((c) => c[0]);
      expect(calledTables).toContain('candidates');
      expect(calledTables).not.toContain('organizations');
    });

    it('applies id filter with eq for single value', async () => {
      mockSupabase._mockResponses['candidates'] = {
        data: [],
        error: null
      };
      mockSupabase._mockResponses['organizations'] = {
        data: [],
        error: null
      };

      await provider.getEntityData({ id: 'c1' });

      const chain = mockSupabase.from.mock.results[0].value;
      expect(chain.eq).toHaveBeenCalledWith('id', 'c1');
    });

    it('applies id filter with in for array values', async () => {
      mockSupabase._mockResponses['candidates'] = {
        data: [],
        error: null
      };
      mockSupabase._mockResponses['organizations'] = {
        data: [],
        error: null
      };

      await provider.getEntityData({ id: ['c1', 'c2'] });

      const chain = mockSupabase.from.mock.results[0].value;
      expect(chain.in).toHaveBeenCalledWith('id', ['c1', 'c2']);
    });

    it('processes answers through parseAnswers for localization', async () => {
      const { parseAnswers } = await import('#lib/api/utils/parseAnswers.ts');

      mockSupabase._mockResponses['candidates'] = {
        data: [
          {
            id: 'c1',
            name: { en: 'Jane' },
            short_name: null,
            info: null,
            sort_order: 1,
            color: null,
            image: null,
            custom_data: null,
            subtype: null,
            first_name: 'Jane',
            last_name: 'Doe',
            organization_id: null,
            answers: { q1: { value: 3, info: { en: 'Reason' } } }
          }
        ],
        error: null
      };
      mockSupabase._mockResponses['organizations'] = {
        data: [],
        error: null
      };

      await provider.getEntityData();

      expect(parseAnswers).toHaveBeenCalledWith({ q1: { value: 3, info: { en: 'Reason' } } }, 'en', {
        resolveImage: expect.any(Function)
      });
    });

    it('reads an image answer stored as its storage path as an image with the public URL', async () => {
      const { parseAnswers } = await import('#lib/api/utils/parseAnswers.ts');
      mockSupabase._mockResponses['candidates'] = {
        data: [{ id: 'c1', name: { en: 'Jane' }, sort_order: 1, image: null, answers: { q1: { value: 3 } } }],
        error: null
      };
      mockSupabase._mockResponses['organizations'] = { data: [], error: null };

      await provider.getEntityData({ entityType: ENTITY_TYPE.Candidate });

      expect(resolvedImageAnswer(vi.mocked(parseAnswers).mock.lastCall?.[2])).toEqual(EXPECTED_ANSWER_IMAGE);
    });

    it('converts image field via parseStoredImage', async () => {
      mockSupabase._mockResponses['candidates'] = {
        data: [
          {
            id: 'c1',
            name: { en: 'Jane' },
            short_name: null,
            info: null,
            sort_order: 1,
            color: null,
            image: { path: 'proj/cand/c1/photo.jpg' },
            custom_data: null,
            subtype: null,
            first_name: 'Jane',
            last_name: 'Doe',
            organization_id: null,
            answers: null
          }
        ],
        error: null
      };
      mockSupabase._mockResponses['organizations'] = {
        data: [],
        error: null
      };

      const result = (await provider.getEntityData()) as Array<EntityTestNarrow>;

      expect(result[0].image?.url).toBe(
        'http://localhost:54321/storage/v1/object/public/public-assets/proj/cand/c1/photo.jpg'
      );
    });

    it('localizes name, short_name, info via toDataObject', async () => {
      mockSupabase._mockResponses['candidates'] = {
        data: [],
        error: null
      };
      mockSupabase._mockResponses['organizations'] = {
        data: [
          {
            id: 'org1',
            name: { en: 'Party EN', fi: 'Party FI' },
            short_name: { en: 'P-EN', fi: 'P-FI' },
            info: { en: 'Info EN', fi: 'Info FI' },
            sort_order: 1,
            color: null,
            image: null,
            custom_data: null,
            subtype: null,
            answers: null
          }
        ],
        error: null
      };

      const fiConfig: SupabaseAdapterConfig = {
        fetch: vi.fn(),
        client: asSupabaseMock(mockSupabase),
        projectId: TEST_PROJECT_ID,
        locale: 'fi',
        defaultLocale: 'en'
      };
      const fiProvider = new SupabaseDataProvider(fiConfig);

      const result = (await fiProvider.getEntityData()) as Array<EntityTestNarrow>;

      const org = result.find((e) => e.id === 'org1');
      expect(org?.name).toBe('Party FI');
      expect(org?.shortName).toBe('P-FI');
      expect(org?.info).toBe('Info FI');
    });
  });

  describe('getQuestionData', () => {
    it('returns { categories, questions } arrays', async () => {
      mockSupabase._mockRpcResponses['get_questions'] = {
        data: {
          categories: [
            {
              id: 'cat1',
              name: { en: 'Category 1' },
              short_name: null,
              info: null,
              sort_order: 1,
              color: null,
              image: null,
              custom_data: null,
              subtype: null,
              category_type: 'opinion',
              election_ids: null,
              election_rounds: null,
              constituency_ids: null,
              entity_type: null
            }
          ],
          questions: [
            {
              id: 'q1',
              name: { en: 'Question 1' },
              short_name: null,
              info: null,
              sort_order: 1,
              color: null,
              image: null,
              custom_data: null,
              subtype: null,
              type: 'singleChoiceOrdinal',
              category_id: 'cat1',
              choices: [{ id: 1, label: { en: 'Agree', fi: 'Samaa' } }],
              settings: null,
              election_ids: null,
              election_rounds: null,
              constituency_ids: null,
              entity_type: null,
              allow_open: false,
              required: true
            }
          ]
        },
        error: null
      };

      const result = await provider.getQuestionData();

      expect(result.categories).toHaveLength(1);
      expect(result.questions).toHaveLength(1);
    });

    it('maps category_type to type on categories', async () => {
      mockSupabase._mockRpcResponses['get_questions'] = {
        data: {
          categories: [
            {
              id: 'cat1',
              name: { en: 'Cat' },
              short_name: null,
              info: null,
              sort_order: 1,
              color: null,
              image: null,
              custom_data: null,
              subtype: null,
              category_type: 'opinion',
              election_ids: null,
              election_rounds: null,
              constituency_ids: null,
              entity_type: null
            }
          ],
          questions: []
        },
        error: null
      };

      const result = await provider.getQuestionData();

      expect(result.categories[0].type).toBe('opinion');
    });

    it('localizes name, short_name, info on both categories and questions', async () => {
      mockSupabase._mockRpcResponses['get_questions'] = {
        data: {
          categories: [
            {
              id: 'cat1',
              name: { en: 'Cat EN', fi: 'Cat FI' },
              short_name: { en: 'C-EN', fi: 'C-FI' },
              info: { en: 'Info EN', fi: 'Info FI' },
              sort_order: 1,
              color: null,
              image: null,
              custom_data: null,
              subtype: null,
              category_type: 'opinion',
              election_ids: null,
              election_rounds: null,
              constituency_ids: null,
              entity_type: null
            }
          ],
          questions: [
            {
              id: 'q1',
              name: { en: 'Q EN', fi: 'Q FI' },
              short_name: { en: 'QS-EN', fi: 'QS-FI' },
              info: { en: 'QI EN', fi: 'QI FI' },
              sort_order: 1,
              color: null,
              image: null,
              custom_data: null,
              subtype: null,
              type: 'singleChoiceOrdinal',
              category_id: 'cat1',
              choices: null,
              settings: null,
              election_ids: null,
              election_rounds: null,
              constituency_ids: null,
              entity_type: null,
              allow_open: false,
              required: true
            }
          ]
        },
        error: null
      };

      const fiConfig: SupabaseAdapterConfig = {
        fetch: vi.fn(),
        client: asSupabaseMock(mockSupabase),
        projectId: TEST_PROJECT_ID,
        locale: 'fi',
        defaultLocale: 'en'
      };
      const fiProvider = new SupabaseDataProvider(fiConfig);

      const result = await fiProvider.getQuestionData();

      expect(result.categories[0].name).toBe('Cat FI');
      expect(result.categories[0].shortName).toBe('C-FI');
      expect(result.categories[0].info).toBe('Info FI');
      expect(result.questions[0].name).toBe('Q FI');
      expect(result.questions[0].shortName).toBe('QS-FI');
      expect(result.questions[0].info).toBe('QI FI');
    });

    it('localizes choice labels in choice-type questions', async () => {
      mockSupabase._mockRpcResponses['get_questions'] = {
        data: {
          categories: [
            {
              id: 'cat1',
              name: { en: 'Cat' },
              short_name: null,
              info: null,
              sort_order: 1,
              color: null,
              image: null,
              custom_data: null,
              subtype: null,
              category_type: 'opinion',
              election_ids: null,
              election_rounds: null,
              constituency_ids: null,
              entity_type: null
            }
          ],
          questions: [
            {
              id: 'q1',
              name: { en: 'Q1' },
              short_name: null,
              info: null,
              sort_order: 1,
              color: null,
              image: null,
              custom_data: null,
              subtype: null,
              type: 'singleChoiceOrdinal',
              category_id: 'cat1',
              choices: [
                { id: 1, label: { en: 'Agree', fi: 'Samaa mielta' } },
                { id: 2, label: { en: 'Disagree', fi: 'Eri mielta' } }
              ],
              settings: null,
              election_ids: null,
              election_rounds: null,
              constituency_ids: null,
              entity_type: null,
              allow_open: false,
              required: true
            }
          ]
        },
        error: null
      };

      const fiConfig: SupabaseAdapterConfig = {
        fetch: vi.fn(),
        client: asSupabaseMock(mockSupabase),
        projectId: TEST_PROJECT_ID,
        locale: 'fi',
        defaultLocale: 'en'
      };
      const fiProvider = new SupabaseDataProvider(fiConfig);

      const result = await fiProvider.getQuestionData();

      const choices = (result.questions[0] as QuestionTestNarrow).choices;
      expect(choices?.[0].label).toBe('Samaa mielta');
      expect(choices?.[1].label).toBe('Eri mielta');
    });

    it('passes through settings, electionIds, constituencyIds, entityType', async () => {
      mockSupabase._mockRpcResponses['get_questions'] = {
        data: {
          categories: [
            {
              id: 'cat1',
              name: { en: 'Cat' },
              short_name: null,
              info: null,
              sort_order: 1,
              color: null,
              image: null,
              custom_data: null,
              subtype: null,
              category_type: 'opinion',
              election_ids: null,
              election_rounds: null,
              constituency_ids: null,
              entity_type: null
            }
          ],
          questions: [
            {
              id: 'q1',
              name: { en: 'Q1' },
              short_name: null,
              info: null,
              sort_order: 1,
              color: null,
              image: null,
              custom_data: null,
              subtype: null,
              type: 'singleChoiceOrdinal',
              category_id: 'cat1',
              choices: null,
              settings: { display: 'likert' },
              election_ids: ['e1'],
              election_rounds: [1],
              constituency_ids: ['co1'],
              entity_type: ['candidate'],
              allow_open: true,
              required: false
            }
          ]
        },
        error: null
      };

      const result = await provider.getQuestionData();
      const q = result.questions[0] as QuestionTestNarrow;

      expect(q.settings).toEqual({ display: 'likert' });
      expect(q.electionIds).toEqual(['e1']);
      expect(q.constituencyIds).toEqual(['co1']);
      expect(q.entityType).toEqual(['candidate']);
    });

    it('bridges the allow_open column into customData.allowOpen (frontend consumer reads customData)', async () => {
      mockSupabase._mockRpcResponses['get_questions'] = {
        data: {
          categories: [{ id: 'cat1', name: { en: 'C' }, category_type: 'opinion', sort_order: 1 }],
          questions: [
            // allow_open: false → customData.allowOpen false (open-answer field hidden)
            {
              id: 'q1',
              name: { en: 'Q1' },
              type: 'singleChoiceOrdinal',
              category_id: 'cat1',
              custom_data: null,
              allow_open: false
            },
            // allow_open: true → customData.allowOpen true (open-answer field shown)
            {
              id: 'q2',
              name: { en: 'Q2' },
              type: 'singleChoiceOrdinal',
              category_id: 'cat1',
              custom_data: { hero: { emoji: 'x' } },
              allow_open: true
            },
            // allow_open: null → defaults to true (schema default)
            {
              id: 'q3',
              name: { en: 'Q3' },
              type: 'singleChoiceOrdinal',
              category_id: 'cat1',
              custom_data: null,
              allow_open: null
            },
            // explicit custom_data.allowOpen wins over the column
            {
              id: 'q4',
              name: { en: 'Q4' },
              type: 'singleChoiceOrdinal',
              category_id: 'cat1',
              custom_data: { allowOpen: false },
              allow_open: true
            }
          ]
        },
        error: null
      };

      const result = await provider.getQuestionData();
      function cd(q: unknown) {
        return (q as { customData: { allowOpen?: boolean; hero?: unknown } }).customData;
      }

      expect(cd(result.questions[0]).allowOpen).toBe(false);
      expect(cd(result.questions[1]).allowOpen).toBe(true);
      expect(cd(result.questions[1]).hero).toEqual({ emoji: 'x' }); // existing custom_data preserved
      expect(cd(result.questions[2]).allowOpen).toBe(true); // null → schema default true
      expect(cd(result.questions[3]).allowOpen).toBe(false); // explicit JSONB wins over column
    });

    it("resolves the locale-keyed arguments and info sections to the requested locale's lists and keeps a list stored without locales", async () => {
      const fiArguments = [{ type: 'likertPros', arguments: [{ content: 'Puolesta' }] }];
      const svArguments = [{ type: 'likertPros', arguments: [{ content: 'För' }] }];
      const enSections = [{ title: 'Background', content: '<p>Body</p>' }];
      mockSupabase._mockRpcResponses['get_questions'] = {
        data: {
          categories: [{ id: 'cat1', name: { en: 'C' }, category_type: 'opinion', sort_order: 1 }],
          questions: [
            {
              id: 'q1',
              name: { en: 'Q1' },
              type: 'singleChoiceOrdinal',
              category_id: 'cat1',
              custom_data: {
                arguments: { fi: fiArguments, sv: svArguments },
                infoSections: { en: enSections },
                terms: [{ triggers: ['x'], content: 'not keyed by locale' }]
              },
              allow_open: true
            }
          ]
        },
        error: null
      };
      const fiProvider = new SupabaseDataProvider({
        fetch: vi.fn(),
        client: asSupabaseMock(mockSupabase),
        projectId: TEST_PROJECT_ID,
        locale: 'fi',
        defaultLocale: 'en'
      });

      const result = await fiProvider.getQuestionData();
      const customData = (result.questions[0] as { customData: Record<string, unknown> }).customData;

      expect(customData.arguments).toEqual(fiArguments);
      expect(customData.infoSections).toEqual(enSections);
      expect(customData.terms).toEqual([{ triggers: ['x'], content: 'not keyed by locale' }]);
    });

    it('bridges custom_data.min/max into top-level min/max for number questions but not for text questions', async () => {
      mockSupabase._mockRpcResponses['get_questions'] = {
        data: {
          categories: [{ id: 'cat1', name: { en: 'C' }, category_type: 'opinion', sort_order: 1 }],
          questions: [
            // number row with custom_data min/max → lifted to top-level (question matchable)
            {
              id: 'q1',
              name: { en: 'Q1' },
              type: 'number',
              category_id: 'cat1',
              custom_data: { min: 0, max: 10 },
              allow_open: false
            },
            // number row WITHOUT custom_data min/max → no top-level min/max (non-matchable)
            { id: 'q2', name: { en: 'Q2' }, type: 'number', category_id: 'cat1', custom_data: null, allow_open: false },
            // non-number row with custom_data.min → NOT lifted to top-level
            {
              id: 'q3',
              name: { en: 'Q3' },
              type: 'text',
              category_id: 'cat1',
              custom_data: { min: 3 },
              allow_open: false
            }
          ]
        },
        error: null
      };

      const result = await provider.getQuestionData();
      function q(i: number) {
        return result.questions[i] as { min?: number; max?: number; customData: { min?: number; max?: number } };
      }

      // number + custom_data range → top-level min/max present, customData still carries them
      expect(q(0).min).toBe(0);
      expect(q(0).max).toBe(10);
      expect(q(0).customData.min).toBe(0);
      expect(q(0).customData.max).toBe(10);

      // number without range → no top-level min/max (stays non-matchable)
      expect(q(1).min).toBeUndefined();
      expect(q(1).max).toBeUndefined();

      // text row → custom_data.min NOT lifted to top-level
      expect(q(2).min).toBeUndefined();
    });

    it('forwards electionId to the RPC and does not re-filter the payload client-side', async () => {
      mockSupabase._mockRpcResponses['get_questions'] = {
        data: {
          categories: [
            {
              id: 'cat1',
              name: { en: 'Matching' },
              short_name: null,
              info: null,
              sort_order: 1,
              color: null,
              image: null,
              custom_data: null,
              subtype: null,
              category_type: 'opinion',
              election_ids: ['e1'],
              election_rounds: null,
              constituency_ids: null,
              entity_type: null
            },
            {
              id: 'cat2',
              name: { en: 'Global' },
              short_name: null,
              info: null,
              sort_order: 2,
              color: null,
              image: null,
              custom_data: null,
              subtype: null,
              category_type: 'info',
              election_ids: null,
              election_rounds: null,
              constituency_ids: null,
              entity_type: null
            },
            {
              id: 'cat3',
              name: { en: 'Other election' },
              short_name: null,
              info: null,
              sort_order: 3,
              color: null,
              image: null,
              custom_data: null,
              subtype: null,
              category_type: 'opinion',
              election_ids: ['e2'],
              election_rounds: null,
              constituency_ids: null,
              entity_type: null
            }
          ],
          questions: []
        },
        error: null
      };

      const result = await provider.getQuestionData({ electionId: 'e1' });

      // The election filter is applied by the RPC, so the adapter's job is to forward it and pass the payload through untouched.
      expect(mockSupabase.rpc).toHaveBeenCalledWith('get_questions', {
        p_project_id: '00000000-0000-0000-0000-000000000001',
        p_election_id: 'e1',
        p_constituency_id: undefined,
        p_election_round: undefined
      });
      // cat3 is scoped to e2 and this mock deliberately returns it anyway. A client-side filter re-applied on top of the RPC would drop it, so its presence is the negative assertion that no such filter survives.
      expect(result.categories).toHaveLength(3);
      expect(result.categories.map((c) => c.id)).toEqual(['cat1', 'cat2', 'cat3']);
    });

    it('converts image fields via parseStoredImage', async () => {
      mockSupabase._mockRpcResponses['get_questions'] = {
        data: {
          categories: [
            {
              id: 'cat1',
              name: { en: 'Cat' },
              short_name: null,
              info: null,
              sort_order: 1,
              color: null,
              image: { path: 'proj/cat/cat1/img.png' },
              custom_data: null,
              subtype: null,
              category_type: 'opinion',
              election_ids: null,
              election_rounds: null,
              constituency_ids: null,
              entity_type: null
            }
          ],
          questions: [
            {
              id: 'q1',
              name: { en: 'Q1' },
              short_name: null,
              info: null,
              sort_order: 1,
              color: null,
              image: { path: 'proj/q/q1/img.png' },
              custom_data: null,
              subtype: null,
              type: 'singleChoiceOrdinal',
              category_id: 'cat1',
              choices: null,
              settings: null,
              election_ids: null,
              election_rounds: null,
              constituency_ids: null,
              entity_type: null,
              allow_open: false,
              required: true
            }
          ]
        },
        error: null
      };

      const result = await provider.getQuestionData();

      expect(result.categories[0].image?.url).toBe(
        'http://localhost:54321/storage/v1/object/public/public-assets/proj/cat/cat1/img.png'
      );
      expect(result.questions[0].image?.url).toBe(
        'http://localhost:54321/storage/v1/object/public/public-assets/proj/q/q1/img.png'
      );
    });
  });

  describe('getQuestionData via the get_questions RPC', () => {
    /** Build the single jsonb value the `get_questions` RPC returns, so every case below mocks the shape the RPC returns from a live database. */
    function rpcPayload(payload: {
      categories?: Array<Record<string, unknown>>;
      questions?: Array<Record<string, unknown>>;
    }) {
      return { data: { categories: payload.categories ?? [], questions: payload.questions ?? [] }, error: null };
    }

    it('reads categories and questions out of one jsonb payload', async () => {
      mockSupabase._mockRpcResponses['get_questions'] = rpcPayload({
        categories: [{ id: 'cat1', name: { en: 'Category 1' }, sort_order: 1, category_type: 'opinion' }],
        questions: [
          {
            id: 'q1',
            name: { en: 'Question 1' },
            sort_order: 1,
            type: 'singleChoiceOrdinal',
            category_id: 'cat1',
            choices: [{ id: 1, label: { en: 'Agree', fi: 'Samaa' } }],
            allow_open: false
          }
        ]
      });

      const result = await provider.getQuestionData();

      expect(result.categories).toHaveLength(1);
      expect(result.questions).toHaveLength(1);
      expect(result.categories[0].id).toBe('cat1');
      expect(result.questions[0].id).toBe('q1');
    });

    it('issues exactly one RPC call per read and no table query', async () => {
      mockSupabase._mockRpcResponses['get_questions'] = rpcPayload({});

      await provider.getQuestionData();

      // The single-call assertion is the mechanical guard against a follow-up `from('questions')` round trip being reintroduced as a fallback.
      expect(mockSupabase.rpc).toHaveBeenCalledTimes(1);
      expect(mockSupabase.rpc).toHaveBeenCalledWith('get_questions', {
        p_project_id: '00000000-0000-0000-0000-000000000001',
        p_election_id: undefined,
        p_constituency_id: undefined,
        p_election_round: undefined
      });
      expect(mockSupabase.from).not.toHaveBeenCalled();
    });

    it('forwards electionId, constituencyId and electionRound under their p_ names', async () => {
      mockSupabase._mockRpcResponses['get_questions'] = rpcPayload({});

      await provider.getQuestionData({ electionId: 'e1', constituencyId: 'c1', electionRound: 2 });

      expect(mockSupabase.rpc).toHaveBeenCalledWith('get_questions', {
        p_project_id: '00000000-0000-0000-0000-000000000001',
        p_election_id: 'e1',
        p_constituency_id: 'c1',
        p_election_round: 2
      });
      // The round is a scalar, so it adds no level to the fan-out.
      expect(mockSupabase.rpc).toHaveBeenCalledTimes(1);
    });

    it('fans out over election and constituency arrays and merges the results by id', async () => {
      // A caller nominated in two elections passes a two-element array; picking [0] would drop the other election's scoped questions. See `contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/+layout.server.ts`, which derives electionId from the candidate's nominations.
      mockSupabase._mockRpcResponses['get_questions'] = rpcPayload({
        categories: [{ id: 'cat1', name: { en: 'C' }, sort_order: 1, category_type: 'opinion' }],
        questions: [
          { id: 'q1', name: { en: 'Q' }, sort_order: 1, type: 'text', category_id: 'cat1', allow_open: false }
        ]
      });

      const result = await provider.getQuestionData({ electionId: ['e1', 'e2'], constituencyId: ['c1', 'c2'] });

      expect(mockSupabase.rpc).toHaveBeenCalledTimes(4);
      expect(mockSupabase.rpc).toHaveBeenCalledWith('get_questions', {
        p_project_id: '00000000-0000-0000-0000-000000000001',
        p_election_id: 'e2',
        p_constituency_id: 'c2',
        p_election_round: undefined
      });
      // The four calls return the same rows, so the union must deduplicate them rather than return them four times.
      expect(result.categories).toHaveLength(1);
      expect(result.questions).toHaveLength(1);
    });

    it('drops a non-numeric custom_data min/max rather than coercing it', async () => {
      mockSupabase._mockRpcResponses['get_questions'] = rpcPayload({
        categories: [{ id: 'cat1', name: { en: 'C' }, sort_order: 1, category_type: 'opinion' }],
        questions: [
          {
            id: 'q1',
            name: { en: 'Q1' },
            sort_order: 1,
            type: 'number',
            category_id: 'cat1',
            custom_data: { min: 0, max: 10 },
            allow_open: false
          },
          {
            id: 'q2',
            name: { en: 'Q2' },
            sort_order: 2,
            type: 'number',
            category_id: 'cat1',
            custom_data: { min: '3', max: { evil: true } },
            allow_open: false
          }
        ]
      });

      const result = await provider.getQuestionData();
      function q(i: number) {
        return result.questions[i] as { min?: number; max?: number };
      }

      expect(q(0).min).toBe(0);
      expect(q(0).max).toBe(10);
      // Untrusted-JSONB tampering guard: a non-numeric value is dropped, never coerced to a number.
      expect(q(1).min).toBeUndefined();
      expect(q(1).max).toBeUndefined();
    });

    describe('multiple-choice selection bounds', () => {
      const rankingChoices = [
        { id: 'a', label: { en: 'A' } },
        { id: 'b', label: { en: 'B' } },
        { id: 'c', label: { en: 'C' } }
      ];
      const categories = [{ id: 'cat1', name: { en: 'C' }, sort_order: 1, category_type: 'opinion' }];

      /** Load the provider's output into a `DataRoot`, so the bounds are read through the question object's getters. */
      async function loadQuestion(id: string) {
        const result = await provider.getQuestionData();
        const root = new DataRoot();
        root.provideQuestionData(result);
        return {
          data: result.questions.find((q) => q.id === id) as {
            min?: number;
            max?: number;
            minSelections?: number;
            maxSelections?: number;
          },
          question: root.getQuestion(id)
        };
      }

      it('lifts numeric custom_data minSelections/maxSelections onto a preferenceOrder question, which reports them as its effective bounds', async () => {
        mockSupabase._mockRpcResponses['get_questions'] = rpcPayload({
          categories,
          questions: [
            {
              id: 'q1',
              name: { en: 'Q1' },
              sort_order: 1,
              type: 'preferenceOrder',
              category_id: 'cat1',
              choices: rankingChoices,
              custom_data: { minSelections: 1, maxSelections: 2 },
              allow_open: false
            }
          ]
        });

        const { data, question } = await loadQuestion('q1');

        expect(data.minSelections).toBe(1);
        expect(data.maxSelections).toBe(2);
        expect(isPreferenceOrderQuestion(question)).toBe(true);
        if (!isPreferenceOrderQuestion(question)) throw new Error('not a ranking');
        expect({
          effectiveMinSelections: question.effectiveMinSelections,
          effectiveMaxSelections: question.effectiveMaxSelections
        }).toEqual({ effectiveMinSelections: 1, effectiveMaxSelections: 2 });
      });

      it('drops non-numeric custom_data minSelections/maxSelections and ignores min/max on a preferenceOrder question, which then requires a complete ranking', async () => {
        mockSupabase._mockRpcResponses['get_questions'] = rpcPayload({
          categories,
          questions: [
            {
              id: 'q1',
              name: { en: 'Q1' },
              sort_order: 1,
              type: 'preferenceOrder',
              category_id: 'cat1',
              choices: rankingChoices,
              custom_data: { minSelections: '1', maxSelections: true, min: 1, max: 2 },
              allow_open: false
            }
          ]
        });

        const { data, question } = await loadQuestion('q1');

        expect(data.minSelections).toBeUndefined();
        expect(data.maxSelections).toBeUndefined();
        expect(data.min).toBeUndefined();
        expect(data.max).toBeUndefined();
        expect(isPreferenceOrderQuestion(question)).toBe(true);
        if (!isPreferenceOrderQuestion(question)) throw new Error('not a ranking');
        expect({
          effectiveMinSelections: question.effectiveMinSelections,
          effectiveMaxSelections: question.effectiveMaxSelections
        }).toEqual({ effectiveMinSelections: 3, effectiveMaxSelections: 3 });
      });

      it('lifts numeric custom_data minSelections/maxSelections onto a multipleChoiceCategorical question', async () => {
        mockSupabase._mockRpcResponses['get_questions'] = rpcPayload({
          categories,
          questions: [
            {
              id: 'q1',
              name: { en: 'Q1' },
              sort_order: 1,
              type: 'multipleChoiceCategorical',
              category_id: 'cat1',
              choices: rankingChoices,
              custom_data: { minSelections: 2, maxSelections: 2 },
              allow_open: false
            }
          ]
        });

        const { data, question } = await loadQuestion('q1');

        expect(data.minSelections).toBe(2);
        expect(data.maxSelections).toBe(2);
        expect(isMultipleChoiceCategoricalQuestion(question)).toBe(true);
        if (!isMultipleChoiceCategoricalQuestion(question))
          throw new Error('not a multiple-choice categorical question');
        expect({
          effectiveMinSelections: question.effectiveMinSelections,
          effectiveMaxSelections: question.effectiveMaxSelections
        }).toEqual({ effectiveMinSelections: 2, effectiveMaxSelections: 2 });
      });

      it('does not lift custom_data bounds onto a choice question of another type', async () => {
        mockSupabase._mockRpcResponses['get_questions'] = rpcPayload({
          categories,
          questions: [
            {
              id: 'q1',
              name: { en: 'Q1' },
              sort_order: 1,
              type: 'singleChoiceCategorical',
              category_id: 'cat1',
              choices: rankingChoices,
              custom_data: { min: 1, minSelections: 1 },
              allow_open: false
            }
          ]
        });

        const { data, question } = await loadQuestion('q1');

        expect(data.min).toBeUndefined();
        expect(data.minSelections).toBeUndefined();
        expect(question.type).toBe('singleChoiceCategorical');
      });
    });

    describe('ranking range labels', () => {
      const categories = [{ id: 'cat1', name: { en: 'C' }, sort_order: 1, category_type: 'opinion' }];
      const storedRangeLabels = { top: { en: 'Most important', fi: 'Tärkein' }, bottom: { en: 'Least important' } };

      /**
       * Read the question of `type` whose stored custom data carries `storedRangeLabels`, in Finnish.
       * @param type - The question type of the row.
       * @returns The resolved custom data of the question.
       */
      async function customDataOf(type: string): Promise<Record<string, unknown>> {
        mockSupabase._mockRpcResponses['get_questions'] = rpcPayload({
          categories,
          questions: [
            {
              id: 'q1',
              name: { en: 'Q1' },
              sort_order: 1,
              type,
              category_id: 'cat1',
              choices: [
                { id: 'a', label: { en: 'A' }, normalizableValue: 1 },
                { id: 'b', label: { en: 'B' }, normalizableValue: 2 }
              ],
              custom_data: { rangeLabels: storedRangeLabels },
              allow_open: false
            }
          ]
        });
        const result = await provider.getQuestionData({ locale: 'fi' });
        return (result.questions[0] as { customData: Record<string, unknown> }).customData;
      }

      it('resolves the range labels of a preferenceOrder question to the requested locale', async () => {
        expect((await customDataOf('preferenceOrder')).rangeLabels).toEqual({
          top: 'Tärkein',
          bottom: 'Least important'
        });
      });

      it('passes a rangeLabels key on a question of another type through unresolved, like any other key', async () => {
        expect((await customDataOf('singleChoiceOrdinal')).rangeLabels).toEqual(storedRangeLabels);
      });
    });

    it('bridges the allow_open column into customData.allowOpen', async () => {
      mockSupabase._mockRpcResponses['get_questions'] = rpcPayload({
        categories: [{ id: 'cat1', name: { en: 'C' }, sort_order: 1, category_type: 'opinion' }],
        questions: [
          { id: 'q1', name: { en: 'Q1' }, sort_order: 1, type: 'text', category_id: 'cat1', allow_open: true },
          { id: 'q2', name: { en: 'Q2' }, sort_order: 2, type: 'text', category_id: 'cat1', allow_open: false }
        ]
      });

      const result = await provider.getQuestionData();
      function cd(i: number) {
        return (result.questions[i] as { customData: { allowOpen?: boolean } }).customData;
      }

      expect(cd(0).allowOpen).toBe(true);
      expect(cd(1).allowOpen).toBe(false);
    });

    it('localizes choice labels to the requested locale', async () => {
      mockSupabase._mockRpcResponses['get_questions'] = rpcPayload({
        categories: [{ id: 'cat1', name: { en: 'C' }, sort_order: 1, category_type: 'opinion' }],
        questions: [
          {
            id: 'q1',
            name: { en: 'Q1', fi: 'K1' },
            sort_order: 1,
            type: 'singleChoiceOrdinal',
            category_id: 'cat1',
            choices: [
              { id: 1, label: { en: 'Agree', fi: 'Samaa mielta' } },
              { id: 2, label: { en: 'Disagree', fi: 'Eri mielta' } }
            ],
            allow_open: false
          }
        ]
      });

      const fiConfig: SupabaseAdapterConfig = {
        fetch: vi.fn(),
        client: asSupabaseMock(mockSupabase),
        projectId: TEST_PROJECT_ID,
        locale: 'fi',
        defaultLocale: 'en'
      };
      const fiProvider = new SupabaseDataProvider(fiConfig);

      const result = await fiProvider.getQuestionData();
      const choices = (result.questions[0] as QuestionTestNarrow).choices;

      expect(choices?.[0].label).toBe('Samaa mielta');
      expect(choices?.[1].label).toBe('Eri mielta');
    });

    it('drops a question whose category the RPC filtered out', async () => {
      // The RPC filters categories and questions independently, so an unscoped question under a scoped category survives its category. `DataRoot.getQuestionCategory` throws `DataNotFoundError` for such an orphan, so the adapter must not hand one to the data model. The case is reproduced from the e2e dataset's QG-Opin-EL-Reg / QU-Opin-EL-Reg-1 pair.
      mockSupabase._mockRpcResponses['get_questions'] = {
        data: {
          categories: [{ id: 'cat1', name: { en: 'Surviving' }, sort_order: 1, category_type: 'opinion' }],
          questions: [
            { id: 'q1', name: { en: 'Kept' }, sort_order: 1, type: 'text', category_id: 'cat1', allow_open: false },
            { id: 'q2', name: { en: 'Orphan' }, sort_order: 2, type: 'text', category_id: 'cat2', allow_open: false }
          ]
        },
        error: null
      };

      const result = await provider.getQuestionData({ electionId: 'e1' });

      expect(result.questions.map((q) => q.id)).toEqual(['q1']);
    });

    it('returns no questions when the filter leaves no categories', async () => {
      // An empty filtered category list must read no question rather than every question in the table: empty in means empty out.
      mockSupabase._mockRpcResponses['get_questions'] = {
        data: {
          categories: [],
          questions: [
            { id: 'q1', name: { en: 'Q1' }, sort_order: 1, type: 'text', category_id: 'cat1', allow_open: false }
          ]
        },
        error: null
      };

      const result = await provider.getQuestionData({ electionId: 'e1' });

      expect(result.categories).toHaveLength(0);
      expect(result.questions).toHaveLength(0);
    });

    it('throws when the RPC returns an error', async () => {
      mockSupabase._mockRpcResponses['get_questions'] = { data: null, error: { message: 'boom' } };

      await expect(provider.getQuestionData()).rejects.toThrow(/getQuestionData/);
    });
  });

  describe('getNominationData', () => {
    const baseCandidateNomRow = {
      id: 'n1',
      name: { en: 'Nom1' },
      short_name: null,
      info: null,
      color: null,
      image: null,
      sort_order: 1,
      subtype: null,
      custom_data: null,
      entity_type: 'candidate',
      candidate_id: 'c1',
      organization_id: null,
      faction_id: null,
      alliance_id: null,
      election_id: 'e1',
      constituency_id: 'co1',
      election_round: 1,
      election_symbol: '42',
      parent_nomination_id: 'n3',
      entity_id: 'c1',
      entity_name: { en: 'Jane Doe' },
      entity_short_name: null,
      entity_info: null,
      entity_color: null,
      entity_image: null,
      entity_sort_order: 1,
      entity_subtype: null,
      entity_custom_data: null,
      entity_answers: { q1: { value: 3 } },
      entity_first_name: 'Jane',
      entity_last_name: 'Doe'
    };

    const duplicateCandidateNomRow = {
      ...baseCandidateNomRow,
      id: 'n2',
      name: { en: 'Nom2' },
      election_symbol: '43',
      parent_nomination_id: 'n3'
    };

    const orgNomRow = {
      id: 'n3',
      name: { en: 'Org Nom' },
      short_name: null,
      info: null,
      color: null,
      image: { path: 'proj/nom/n3/img.png' },
      sort_order: 2,
      subtype: null,
      custom_data: null,
      entity_type: 'organization',
      candidate_id: null,
      organization_id: 'org1',
      faction_id: null,
      alliance_id: null,
      election_id: 'e1',
      constituency_id: 'co1',
      election_round: 1,
      election_symbol: null,
      parent_nomination_id: null,
      entity_id: 'org1',
      entity_name: { en: 'Party A' },
      entity_short_name: { en: 'PA' },
      entity_info: null,
      entity_color: null,
      entity_image: { path: 'proj/org/org1/logo.png' },
      entity_sort_order: 1,
      entity_subtype: null,
      entity_custom_data: null,
      entity_answers: { q1: { value: 2 } },
      entity_first_name: null,
      entity_last_name: null
    };

    it('calls this.supabase.rpc with get_nominations and correct parameters', async () => {
      mockSupabase._mockRpcResponses['get_nominations'] = {
        data: [],
        error: null
      };

      await provider.getNominationData({
        electionId: 'e1',
        constituencyId: 'co1',
        includeUnconfirmed: true
      });

      expect(mockSupabase.rpc).toHaveBeenCalledWith('get_nominations', {
        p_project_id: '00000000-0000-0000-0000-000000000001',
        p_election_id: 'e1',
        p_constituency_id: 'co1',
        p_include_unconfirmed: true,
        p_election_round: undefined
      });
    });

    it('forwards an electionRound option to the RPC as p_election_round', async () => {
      mockSupabase._mockRpcResponses['get_nominations'] = {
        data: [],
        error: null
      };

      await provider.getNominationData({
        electionId: 'e1',
        constituencyId: 'co1',
        electionRound: 2
      });

      expect(mockSupabase.rpc).toHaveBeenCalledWith('get_nominations', {
        p_project_id: '00000000-0000-0000-0000-000000000001',
        p_election_id: 'e1',
        p_constituency_id: 'co1',
        p_include_unconfirmed: false,
        p_election_round: 2
      });
      // The round is a scalar, so it must not add a level to the fan-out: one election and one constituency still means exactly one call.
      expect(mockSupabase.rpc).toHaveBeenCalledTimes(1);
    });

    it('fans out over arrays without multiplying by the election round', async () => {
      mockSupabase._mockRpcResponses['get_nominations'] = {
        data: [],
        error: null
      };

      await provider.getNominationData({
        electionId: ['e1', 'e2'],
        constituencyId: ['co1', 'co2'],
        electionRound: 1
      });

      expect(mockSupabase.rpc).toHaveBeenCalledTimes(4);
      expect(mockSupabase.rpc).toHaveBeenCalledWith('get_nominations', {
        p_project_id: '00000000-0000-0000-0000-000000000001',
        p_election_id: 'e2',
        p_constituency_id: 'co2',
        p_include_unconfirmed: false,
        p_election_round: 1
      });
    });

    it('returns 3 nominations (no dedup on nominations) and 2 deduplicated entities', async () => {
      mockSupabase._mockRpcResponses['get_nominations'] = {
        data: [baseCandidateNomRow, duplicateCandidateNomRow, orgNomRow],
        error: null
      };

      const result = await provider.getNominationData();

      const nominations = result.nominations as Array<NominationTestNarrow>;
      const entities = result.entities as Array<EntityTestNarrow>;

      // 3 nominations (no dedup)
      expect(nominations).toHaveLength(3);

      // 2 entities (candidate c1 deduped from 2 nominations, org org1)
      expect(entities).toHaveLength(2);
    });

    it('candidate entities have firstName, lastName, type=candidate and NO organizationId', async () => {
      // A candidate carries no organizationId: the candidate-to-organization association is stated once, on the `parent_nomination_id` edge, and neither `candidates` nor the RPC's output has a column for it. The negative below is deliberate: it is what would catch a reintroduction of the field under a re-derived value — re-sourcing the same field from the hierarchy would keep a second statement of a relationship the nomination edge already carries. The reverse-fill in the provider walks that edge, so nothing that needs the relationship lacks access to it.
      mockSupabase._mockRpcResponses['get_nominations'] = {
        data: [baseCandidateNomRow],
        error: null
      };

      const result = await provider.getNominationData();
      const entities = result.entities as Array<EntityTestNarrow>;
      const candidate = entities.find((e) => e.id === 'c1');

      expect(candidate).toBeDefined();
      expect(candidate?.type).toBe('candidate');
      expect(candidate?.firstName).toBe('Jane');
      expect(candidate?.lastName).toBe('Doe');
      expect(candidate).not.toHaveProperty('organizationId');
    });

    it('organization entities have type=organization', async () => {
      mockSupabase._mockRpcResponses['get_nominations'] = {
        data: [orgNomRow],
        error: null
      };

      const result = await provider.getNominationData();
      const entities = result.entities as Array<EntityTestNarrow>;
      const org = entities.find((e) => e.id === 'org1');

      expect(org).toBeDefined();
      expect(org?.type).toBe('organization');
    });

    it('entity answers are processed through parseAnswers', async () => {
      const { parseAnswers } = await import('#lib/api/utils/parseAnswers.ts');

      mockSupabase._mockRpcResponses['get_nominations'] = {
        data: [baseCandidateNomRow],
        error: null
      };

      await provider.getNominationData();

      expect(parseAnswers).toHaveBeenCalledWith({ q1: { value: 3 } }, 'en', { resolveImage: expect.any(Function) });
    });

    it('reads an image answer stored as its storage path as an image with the public URL', async () => {
      const { parseAnswers } = await import('#lib/api/utils/parseAnswers.ts');
      mockSupabase._mockRpcResponses['get_nominations'] = {
        data: [baseCandidateNomRow, orgNomRow],
        error: null
      };

      await provider.getNominationData();

      expect(resolvedImageAnswer(vi.mocked(parseAnswers).mock.lastCall?.[2])).toEqual(EXPECTED_ANSWER_IMAGE);
    });

    it('nomination objects include entityType, entityId, electionId, constituencyId fields', async () => {
      // Include orgNomRow so the candidate nomination's parent (n3 → organization) resolves in the in-memory parent-type lookup.
      // Without it, the adapter clears parentNominationId to honor the Nomination "either both or neither" invariant. In production, get_nominations always returns all nominations for the election so the parent IS in the same fan-out.
      mockSupabase._mockRpcResponses['get_nominations'] = {
        data: [baseCandidateNomRow, orgNomRow],
        error: null
      };

      const result = await provider.getNominationData();
      const nom = (result.nominations as Array<NominationTestNarrow>).find((n) => n.id === 'n1');

      expect(nom?.entityType).toBe('candidate');
      expect(nom?.entityId).toBe('c1');
      expect(nom?.electionId).toBe('e1');
      expect(nom?.constituencyId).toBe('co1');
      expect(nom?.electionRound).toBe(1);
      expect(nom?.electionSymbol).toBe('42');
      expect(nom?.parentNominationId).toBe('n3');
      // parentNominationType is derived from the parent's entity_type.
      expect(nom?.parentNominationType).toBe('organization');
    });

    it('clears parentNominationId when the parent nomination is not in the result set', async () => {
      // If the RPC fan-out doesn't include the parent (e.g., a cross-constituency parent that the filter excluded), the adapter MUST clear parentNominationId so the Nomination constructor's "either both or neither" invariant holds.
      mockSupabase._mockRpcResponses['get_nominations'] = {
        data: [baseCandidateNomRow], // no orgNomRow — parent unresolvable
        error: null
      };

      const result = await provider.getNominationData();
      const nom = (result.nominations as Array<NominationTestNarrow>).find((n) => n.id === 'n1');

      expect(nom?.entityType).toBe('candidate');
      expect(nom?.parentNominationId).toBeNull();
      expect(nom?.parentNominationType).toBeUndefined();
    });

    it('a ROOT nomination (parent_nomination_id IS null) yields parentNominationId null and no parentNominationType', async () => {
      // Distinct input from the test above: there the parent id is set but its row is absent from the fan-out; here the column is genuinely null, which is the shape every top-level nomination has in production. Both reach the same output, so name them apart.
      // This pins the null path against a BEHAVIOURAL change — someone replacing `?? null` with `?? undefined`, or setting parentNominationType unconditionally. It is NOT a proof that the null-guard is load-bearing: `Map.get(null)` returns undefined and `undefined ?? null` is null, so the guarded and unguarded expressions are runtime-identical on this path. That proof is a typecheck under mutation, not a unit test.
      mockSupabase._mockRpcResponses['get_nominations'] = {
        data: [orgNomRow],
        error: null
      };

      const result = await provider.getNominationData();
      const nom = (result.nominations as Array<NominationTestNarrow>).find((n) => n.id === 'n3');

      expect(nom?.parentNominationId).toBeNull();
      expect(nom?.parentNominationType).toBeUndefined();
    });

    describe('provided to a DataRoot', () => {
      const allianceNomRow = {
        ...orgNomRow,
        id: 'n5',
        entity_type: 'alliance',
        organization_id: null,
        alliance_id: 'al1',
        entity_id: 'al1',
        entity_answers: null
      };
      const factionNomRow = {
        ...orgNomRow,
        id: 'n4',
        entity_type: 'faction',
        organization_id: null,
        faction_id: 'f1',
        entity_id: 'f1',
        entity_answers: null,
        parent_nomination_id: 'n3'
      };
      const factionCandidateNomRow = { ...baseCandidateNomRow, parent_nomination_id: 'n4' };
      /** A candidate no other row concerns, which every case must still provide. */
      const independentNomRow = {
        ...baseCandidateNomRow,
        id: 'n9',
        candidate_id: 'c9',
        entity_id: 'c9',
        parent_nomination_id: null
      };

      /** Provide the rows as the voter app does, with the independent candidate beside them. */
      async function provide(rows: Array<Record<string, unknown>>): Promise<DataRoot> {
        mockSupabase._mockRpcResponses['get_nominations'] = { data: [...rows, independentNomRow], error: null };
        const { entities, nominations } = await provider.getNominationData();
        const root = new DataRoot();
        root.update(() => {
          root.provideEntityData(entities);
          root.provideNominationData(nominations);
        });
        expect(root.getCandidateNomination('n9').entity.id).toBe('c9');
        return root;
      }

      it('holds a published faction with its candidates', async () => {
        const root = await provide([orgNomRow, factionNomRow, factionCandidateNomRow]);
        const faction = root.getFactionNomination('n4');
        expect(faction.list.id).toBe('n3');
        expect(faction.candidateNominations.map(({ id }) => id)).toEqual(['n1']);
        expect(root.getOrganizationNomination('n3').allCandidateNominations.map(({ id }) => id)).toEqual(['n1']);
      });

      it('leaves out a faction with no candidate and keeps its party', async () => {
        const root = await provide([orgNomRow, factionNomRow]);
        expect(root.factionNominations).toEqual([]);
        const party = root.getOrganizationNomination('n3');
        expect(party.hasFactions).toBe(false);
        expect(party.factionNominations).toEqual([]);
      });

      it('leaves out a faction whose party is not in the result, and clears the parent of its candidate', async () => {
        const root = await provide([factionNomRow, factionCandidateNomRow]);
        expect(root.factionNominations).toEqual([]);
        expect(root.getCandidateNomination('n1').parentNomination).toBeNull();
      });

      it('leaves out an alliance with no visible party', async () => {
        const root = await provide([allianceNomRow, orgNomRow]);
        expect(root.allianceNominations).toEqual([]);
        expect(root.getOrganizationNomination('n3').allianceNomination).toBeNull();
      });

      it('holds an alliance with a party', async () => {
        const root = await provide([allianceNomRow, { ...orgNomRow, parent_nomination_id: 'n5' }]);
        expect(root.getAllianceNomination('n5').organizationNominations.map(({ id }) => id)).toEqual(['n3']);
      });

      it('leaves out every nomination that cannot stand, and only those', async () => {
        const root = await provide([
          allianceNomRow,
          orgNomRow,
          factionNomRow,
          factionCandidateNomRow,
          { ...factionNomRow, id: 'n6', faction_id: 'f2', entity_id: 'f2' },
          { ...factionNomRow, id: 'n7', faction_id: 'f3', entity_id: 'f3', parent_nomination_id: 'hidden' }
        ]);
        expect(root.allianceNominations).toEqual([]);
        expect(root.factionNominations.map(({ id }) => id)).toEqual(['n4']);
        expect(root.getOrganizationNomination('n3').factionNominations.map(({ id }) => id)).toEqual(['n4']);
      });
    });

    it('entity and nomination images are converted via parseStoredImage', async () => {
      mockSupabase._mockRpcResponses['get_nominations'] = {
        data: [orgNomRow],
        error: null
      };

      const result = await provider.getNominationData();
      const nom = (result.nominations as Array<NominationTestNarrow>)[0];
      const entity = (result.entities as Array<EntityTestNarrow>)[0];

      expect(nom.image?.url).toBe('http://localhost:54321/storage/v1/object/public/public-assets/proj/nom/n3/img.png');
      expect(entity.image?.url).toBe(
        'http://localhost:54321/storage/v1/object/public/public-assets/proj/org/org1/logo.png'
      );
    });

    it('returns { nominations, entities } shape', async () => {
      mockSupabase._mockRpcResponses['get_nominations'] = {
        data: [],
        error: null
      };

      const result = await provider.getNominationData();

      expect(result).toHaveProperty('nominations');
      expect(result).toHaveProperty('entities');
      expect(Array.isArray(result.nominations)).toBe(true);
      expect(Array.isArray(result.entities)).toBe(true);
    });

    it('passes default values when no filter options provided', async () => {
      mockSupabase._mockRpcResponses['get_nominations'] = {
        data: [],
        error: null
      };

      await provider.getNominationData();

      // The regenerated RPC types `p_election_id` / `p_constituency_id` as `string | undefined`, so the provider coerces the null fan-out locals to `undefined`. Omitting the value applies the SQL DEFAULT NULL — semantically identical to passing null (behavior-neutral).
      expect(mockSupabase.rpc).toHaveBeenCalledWith('get_nominations', {
        p_project_id: '00000000-0000-0000-0000-000000000001',
        p_election_id: undefined,
        p_constituency_id: undefined,
        p_include_unconfirmed: false,
        p_election_round: undefined
      });
      // `convertFilterValue(undefined)` returns the single-element `[null]` sentinel, so the unfiltered read is exactly one call rather than none.
      expect(mockSupabase.rpc).toHaveBeenCalledTimes(1);
    });
  });
  // =========================================================================
  // Project scoping
  // =========================================================================
  describe('project scoping', () => {
    const PROJECT_ID = '00000000-0000-0000-0000-000000000001';

    it('getAppSettings selects the app_settings row by project and never by limit(1)', async () => {
      mockSupabase._mockResponses['app_settings'] = { data: { settings: {} }, error: null };

      await provider.getAppSettings();

      expect(eqCallsFor(mockSupabase, 'app_settings')).toContainEqual(['project_id', PROJECT_ID]);
      // `app_settings.project_id` is UNIQUE, so the project filter already selects at most one row. A `limit(1)` with no `order` would pick an arbitrary row once a second project exists.
      expect(limitCallsFor(mockSupabase, 'app_settings')).toEqual([]);
    });

    it('getAppCustomization selects the app_settings row by project and never by limit(1)', async () => {
      mockSupabase._mockResponses['app_settings'] = { data: { customization: {} }, error: null };

      await provider.getAppCustomization();

      expect(eqCallsFor(mockSupabase, 'app_settings')).toContainEqual(['project_id', PROJECT_ID]);
      expect(limitCallsFor(mockSupabase, 'app_settings')).toEqual([]);
    });

    it('getElectionData filters elections by project', async () => {
      mockSupabase._mockResponses['elections'] = { data: [], error: null };

      await provider.getElectionData();

      expect(eqCallsFor(mockSupabase, 'elections')).toContainEqual(['project_id', PROJECT_ID]);
    });

    it('getElectionData keeps the project filter when an id filter is also applied', async () => {
      mockSupabase._mockResponses['elections'] = { data: [], error: null };

      await provider.getElectionData({ id: 'election-1' });

      const calls = eqCallsFor(mockSupabase, 'elections');
      expect(calls).toContainEqual(['project_id', PROJECT_ID]);
      expect(calls).toContainEqual(['id', 'election-1']);
    });

    it('getConstituencyData filters both constituency_groups and constituencies by project', async () => {
      mockSupabase._mockResponses['constituency_groups'] = { data: [], error: null };
      mockSupabase._mockResponses['constituencies'] = { data: [], error: null };

      await provider.getConstituencyData();

      expect(eqCallsFor(mockSupabase, 'constituency_groups')).toContainEqual(['project_id', PROJECT_ID]);
      expect(eqCallsFor(mockSupabase, 'constituencies')).toContainEqual(['project_id', PROJECT_ID]);
    });

    it('getEntityData filters both branches of the union-typed table variable by project', async () => {
      mockSupabase._mockResponses['candidates'] = { data: [], error: null };
      mockSupabase._mockResponses['organizations'] = { data: [], error: null };

      await provider.getEntityData();

      expect(eqCallsFor(mockSupabase, 'candidates')).toContainEqual(['project_id', PROJECT_ID]);
      expect(eqCallsFor(mockSupabase, 'organizations')).toContainEqual(['project_id', PROJECT_ID]);
    });

    it('getNominationData passes p_project_id on the unfiltered call, where both scope ids are null', async () => {
      mockSupabase._mockRpcResponses['get_nominations'] = { data: [], error: null };

      await provider.getNominationData();

      expect(mockSupabase.rpc).toHaveBeenCalledWith('get_nominations', {
        p_project_id: PROJECT_ID,
        p_election_id: undefined,
        p_constituency_id: undefined,
        p_include_unconfirmed: false,
        p_election_round: undefined
      });
    });

    it('getNominationData passes p_project_id on every call of a multi-election fan-out', async () => {
      mockSupabase._mockRpcResponses['get_nominations'] = { data: [], error: null };

      await provider.getNominationData({ electionId: ['e1', 'e2'], constituencyId: ['c1', 'c2'] });

      // Two elections crossed with two constituencies is four calls, and the project key must be on all four rather than on the first.
      expect(mockSupabase.rpc).toHaveBeenCalledTimes(4);
      const projectKeys = mockSupabase.rpc.mock.calls.map(
        (call) => (call[1] as Record<string, unknown> | undefined)?.p_project_id
      );
      expect(projectKeys).toEqual([PROJECT_ID, PROJECT_ID, PROJECT_ID, PROJECT_ID]);
    });

    it('getQuestionData passes p_project_id on the unfiltered call, where both scope ids are null', async () => {
      mockSupabase._mockRpcResponses['get_questions'] = { data: { categories: [], questions: [] }, error: null };

      await provider.getQuestionData();

      expect(mockSupabase.rpc).toHaveBeenCalledWith('get_questions', {
        p_project_id: PROJECT_ID,
        p_election_id: undefined,
        p_constituency_id: undefined,
        p_election_round: undefined
      });
    });

    it('getQuestionData passes p_project_id on every call of a multi-election fan-out', async () => {
      mockSupabase._mockRpcResponses['get_questions'] = { data: { categories: [], questions: [] }, error: null };

      await provider.getQuestionData({ electionId: ['e1', 'e2'], constituencyId: ['c1', 'c2'] });

      // Two elections crossed with two constituencies is four calls, and the project key must be on all four rather than on the first.
      expect(mockSupabase.rpc).toHaveBeenCalledTimes(4);
      const projectKeys = mockSupabase.rpc.mock.calls.map(
        (call) => (call[1] as Record<string, unknown> | undefined)?.p_project_id
      );
      expect(projectKeys).toEqual([PROJECT_ID, PROJECT_ID, PROJECT_ID, PROJECT_ID]);
    });

    it('the provider issues no unscoped read: every table chain it creates carries the project filter', async () => {
      mockSupabase._mockResponses['app_settings'] = { data: { settings: {} }, error: null };
      mockSupabase._mockResponses['elections'] = { data: [], error: null };
      mockSupabase._mockResponses['constituency_groups'] = { data: [], error: null };
      mockSupabase._mockResponses['constituencies'] = { data: [], error: null };
      mockSupabase._mockResponses['candidates'] = { data: [], error: null };
      mockSupabase._mockResponses['organizations'] = { data: [], error: null };

      await provider.getAppSettings();
      await provider.getAppCustomization();
      await provider.getElectionData();
      await provider.getConstituencyData();
      await provider.getEntityData();

      // The positive control for the assertion below: a zero-length chain list would satisfy `every` vacuously, so the count is asserted first. Six reads over five distinct tables produce six chains — app_settings twice, then elections, constituency_groups, constituencies, candidates and organizations.
      expect(mockSupabase._chains.length).toBe(7);
      const unscoped = mockSupabase._chains.filter(
        (entry) => !entry.chain.eq.mock.calls.some(([column]) => column === 'project_id')
      );
      expect(unscoped.map((entry) => entry.table)).toEqual([]);
    });
  });

  // Every multi-row read is paged through `fetchAllRows` at `SUPABASE_PAGE_SIZE` (50,000), every paged TABLE read breaks `sort_order` ties on `id`, and the single-row reads are left unpaged.
  describe('paged reads', () => {
    const PROJECT_ID = '00000000-0000-0000-0000-000000000001';

    it('getElectionData orders by sort_order then id, requests range(0, 49999) and keeps the id and project filters', async () => {
      mockSupabase._mockResponses['elections'] = { data: [], error: null };

      await provider.getElectionData({ id: 'e1' });

      expect(orderCallsFor(mockSupabase, 'elections').map((call) => call[0])).toEqual(['sort_order', 'id']);
      expect(rangeCallsFor(mockSupabase, 'elections')).toEqual([[0, 49999]]);
      expect(eqCallsFor(mockSupabase, 'elections')).toEqual(
        expect.arrayContaining([
          ['id', 'e1'],
          ['project_id', PROJECT_ID]
        ])
      );
    });

    it('getElectionData builds a fresh query per page, each carrying the id filter and the project filter', async () => {
      mockSupabase._mockResponseQueues['elections'] = [
        { data: Array.from({ length: 50000 }, (_, i) => ({ id: `e${i}`, name: { en: 'E' } })), error: null },
        { data: [], error: null }
      ];

      await provider.getElectionData({ id: ['e1', 'e2'] });

      const chains = mockSupabase._chains.filter((entry) => entry.table === 'elections');
      expect(chains).toHaveLength(2);
      for (const { chain } of chains) {
        expect(chain.in).toHaveBeenCalledWith('id', ['e1', 'e2']);
        expect(chain.eq).toHaveBeenCalledWith('project_id', PROJECT_ID);
      }
      expect(rangeCallsFor(mockSupabase, 'elections')).toEqual([
        [0, 49999],
        [50000, 99999]
      ]);
    });

    it('getElectionData keeps its error prefix', async () => {
      mockSupabase._mockResponses['elections'] = { data: null, error: { message: 'boom' } };
      await expect(provider.getElectionData()).rejects.toThrow('getElectionData: boom');
    });

    it('getConstituencyData pages both constituency_groups and constituencies, ordered by sort_order then id', async () => {
      mockSupabase._mockResponses['constituency_groups'] = { data: [], error: null };
      mockSupabase._mockResponses['constituencies'] = { data: [], error: null };

      await provider.getConstituencyData({ id: 'g1' });

      for (const table of ['constituency_groups', 'constituencies']) {
        expect(orderCallsFor(mockSupabase, table).map((call) => call[0])).toEqual(['sort_order', 'id']);
        expect(rangeCallsFor(mockSupabase, table)).toEqual([[0, 49999]]);
        expect(eqCallsFor(mockSupabase, table)).toContainEqual(['project_id', PROJECT_ID]);
      }
      expect(eqCallsFor(mockSupabase, 'constituency_groups')).toContainEqual(['id', 'g1']);
    });

    it('getConstituencyData keeps the error prefix of each half', async () => {
      mockSupabase._mockResponses['constituency_groups'] = { data: null, error: { message: 'g-boom' } };
      await expect(provider.getConstituencyData()).rejects.toThrow('getConstituencyData (groups): g-boom');

      mockSupabase._mockResponses['constituency_groups'] = { data: [], error: null };
      mockSupabase._mockResponses['constituencies'] = { data: null, error: { message: 'c-boom' } };
      await expect(provider.getConstituencyData()).rejects.toThrow('getConstituencyData (constituencies): c-boom');
    });

    it('getNominationData requests range(0, 49999) on every get_nominations call of the fan-out', async () => {
      mockSupabase._mockRpcResponses['get_nominations'] = { data: [], error: null };

      await provider.getNominationData({ electionId: ['e1', 'e2'], constituencyId: ['c1', 'c2'] });

      expect(rpcRangeCallsFor(mockSupabase, 'get_nominations')).toEqual([
        [[0, 49999]],
        [[0, 49999]],
        [[0, 49999]],
        [[0, 49999]]
      ]);
    });

    it('getNominationData rejects with its prefix when a fan-out call fails', async () => {
      mockSupabase._mockRpcResponses['get_nominations'] = { data: null, error: { message: 'rpc-boom' } };
      await expect(provider.getNominationData({ electionId: 'e1', constituencyId: 'c1' })).rejects.toThrow(
        'getNominationData: rpc-boom'
      );
    });

    it('getQuestionData issues no range call: get_questions returns one aggregated row', async () => {
      mockSupabase._mockRpcResponses['get_questions'] = { data: { categories: [], questions: [] }, error: null };

      await provider.getQuestionData({ electionId: 'e1' });

      expect(rpcRangeCallsFor(mockSupabase, 'get_questions')).toEqual([[]]);
    });

    it('the app_settings reads issue no range call', async () => {
      mockSupabase._mockResponses['app_settings'] = { data: { settings: {}, customization: {} }, error: null };

      await provider.getAppSettings();
      await provider.getAppCustomization();

      expect(rangeCallsFor(mockSupabase, 'app_settings')).toEqual([]);
    });
  });
});
