/**
 * The load-test account tooling over a fake narrow client: no network.
 *
 * Covers account creation and its compensation, sign-in link tokens, the paged account teardown, dropping the load project, the clean read-back and the staging-target gate.
 */

import { describe, expect, it, vi } from 'vitest';
import {
  accountEmail,
  assertStagingTarget,
  AUTH_USERS_PAGE_SIZE,
  parseStagingProjectRef,
  runCreate,
  runDropProject,
  runEnsureProject,
  runTeardown,
  runVerifyClean
} from '../src/loadAccounts';
import type { CreateOptions, LoadAccountsClient, LoadQuestionRow } from '../src/loadAccounts';

const LOAD_PROJECT = '7d1f6a2e-5b3c-4e8a-9f10-2b4c6d8e0a1b';
const DEFAULT_PROJECT = '00000000-0000-0000-0000-000000000001';
const E2E_PROJECT = '00000000-0000-0000-0000-0000000000e2';
const STAGING_REF = 'cofbsatfrdysyphajsky';
const PASSWORD = 'not-a-real-password-123';

interface FakeUser {
  id: string;
  email?: string;
}

interface FakeState {
  candidates: Array<{ id: string; external_id: string }>;
  questions: Array<LoadQuestionRow>;
  users: Array<FakeUser>;
  createdUsers: Array<{ email: string; password: string; email_confirm: boolean }>;
  deletedUsers: Array<string>;
  grants: Array<{ userId: string; candidateId: string }>;
  terms: Array<{ userId: string; projectId: string }>;
  links: Array<string>;
  listUsersCalls: Array<{ page: number; perPage: number }>;
}

function makeFake(
  overrides: Partial<LoadAccountsClient> = {},
  seed: Partial<FakeState> = {}
): { client: LoadAccountsClient; state: FakeState } {
  const state: FakeState = {
    candidates: Array.from({ length: 5 }, (_, i) => ({ id: `cand-${i}`, external_id: `load_cand_${i}` })),
    questions: [
      { id: 'q-op-1', external_id: 'load_q_opinion_1', category_type: 'opinion', long_text: false },
      { id: 'q-op-2', external_id: 'load_q_opinion_2', category_type: 'opinion', long_text: false },
      { id: 'q-bio', external_id: 'load_q_info_biography', category_type: 'info', long_text: true },
      { id: 'q-motto', external_id: 'load_q_info_motto', category_type: 'info', long_text: false }
    ],
    users: [],
    createdUsers: [],
    deletedUsers: [],
    grants: [],
    terms: [],
    links: [],
    listUsersCalls: [],
    ...seed
  };
  let nextUser = 0;
  const client: LoadAccountsClient = {
    ensureProject: vi.fn(async () => undefined),
    listLoadCandidates: vi.fn(async () => state.candidates),
    readLoadContest: vi.fn(async () => ({ electionId: 'el-1', constituencyId: 'con-1' })),
    listLoadQuestions: vi.fn(async () => state.questions),
    createUser: vi.fn(async (attributes) => {
      state.createdUsers.push(attributes);
      const user = { id: `user-${nextUser++}`, email: attributes.email };
      state.users.push(user);
      return { id: user.id };
    }),
    deleteUser: vi.fn(async (id: string) => {
      state.deletedUsers.push(id);
      state.users = state.users.filter((user) => user.id !== id);
    }),
    listUsers: vi.fn(async ({ page, perPage }) => {
      state.listUsersCalls.push({ page, perPage });
      return state.users.slice((page - 1) * perPage, page * perPage);
    }),
    insertEntityEditorGrant: vi.fn(async (userId: string, candidateId: string) => {
      state.grants.push({ userId, candidateId });
    }),
    insertTermsOfUseAcceptance: vi.fn(async (userId: string, projectId: string) => {
      state.terms.push({ userId, projectId });
    }),
    generateSignInLink: vi.fn(async (email: string) => {
      state.links.push(email);
      return { tokenHash: `hash-of-${email}`, linkType: 'magiclink' };
    }),
    deleteAppSettings: vi.fn(async () => 1),
    deleteProjectRow: vi.fn(async () => 1),
    countLoadCandidates: vi.fn(async () => 0),
    projectExists: vi.fn(async () => false),
    ...overrides
  };
  return { client, state };
}

function createOptions(overrides: Partial<CreateOptions> = {}): CreateOptions {
  return {
    projectId: LOAD_PROJECT,
    count: 3,
    prefix: 'load-207-',
    domain: 'example.org',
    password: PASSWORD,
    ...overrides
  };
}

describe('accountEmail', () => {
  it('numbers the address with four digits under the prefix', () => {
    expect(accountEmail('load-207-', 7, 'example.org')).toBe('load-207-0007@example.org');
    expect(accountEmail('load-207-', 4999, 'example.org')).toBe('load-207-4999@example.org');
  });
});

describe('runCreate', () => {
  it('creates one confirmed user, one editor grant and one terms row per candidate, and returns the accounts file', async () => {
    const { client, state } = makeFake();
    const file = await runCreate(createOptions(), client);

    expect(state.createdUsers).toEqual([
      { email: 'load-207-0000@example.org', password: PASSWORD, email_confirm: true },
      { email: 'load-207-0001@example.org', password: PASSWORD, email_confirm: true },
      { email: 'load-207-0002@example.org', password: PASSWORD, email_confirm: true }
    ]);
    expect(state.grants.map((grant) => grant.candidateId).sort()).toEqual(['cand-0', 'cand-1', 'cand-2']);
    expect(state.terms).toHaveLength(3);
    expect(state.terms.every((row) => row.projectId === LOAD_PROJECT)).toBe(true);
    expect(state.links).toEqual([]);

    expect(file).toEqual({
      projectId: LOAD_PROJECT,
      electionId: 'el-1',
      constituencyId: 'con-1',
      questions: { opinion: ['q-op-1', 'q-op-2'], infoLongText: ['q-bio'], info: ['q-motto'] },
      accounts: [
        { email: 'load-207-0000@example.org', entityId: 'cand-0' },
        { email: 'load-207-0001@example.org', entityId: 'cand-1' },
        { email: 'load-207-0002@example.org', entityId: 'cand-2' }
      ]
    });
    expect(JSON.stringify(file)).not.toContain(PASSWORD);
  });

  it('starts at --offset, both in the candidate list and in the address numbering', async () => {
    const { client, state } = makeFake();
    const file = await runCreate(createOptions({ count: 2, offset: 3, prefix: 'load-207-lk-' }), client);
    expect(state.createdUsers.map((user) => user.email)).toEqual([
      'load-207-lk-0003@example.org',
      'load-207-lk-0004@example.org'
    ]);
    expect(file.accounts.map((account) => account.entityId)).toEqual(['cand-3', 'cand-4']);
  });

  it('adds a sign-in link token per account with --link-tokens, and nothing else', async () => {
    const { client, state } = makeFake();
    const file = await runCreate(createOptions({ count: 2, linkTokens: true }), client);
    expect(state.links).toEqual(['load-207-0000@example.org', 'load-207-0001@example.org']);
    expect(file.accounts).toEqual([
      {
        email: 'load-207-0000@example.org',
        entityId: 'cand-0',
        tokenHash: 'hash-of-load-207-0000@example.org',
        linkType: 'magiclink'
      },
      {
        email: 'load-207-0001@example.org',
        entityId: 'cand-1',
        tokenHash: 'hash-of-load-207-0001@example.org',
        linkType: 'magiclink'
      }
    ]);
  });

  it('deletes the user whose grant fails, and fails the run', async () => {
    const { client, state } = makeFake({
      insertEntityEditorGrant: vi.fn(async (_userId: string, candidateId: string) => {
        if (candidateId === 'cand-1') throw new Error('insert grant failed: boom');
      })
    });
    await expect(runCreate(createOptions({ concurrency: 1 }), client)).rejects.toThrow(/insert grant failed: boom/);
    expect(state.deletedUsers).toEqual(['user-1']);
    expect(state.users.map((user) => user.email)).not.toContain('load-207-0001@example.org');
  });

  it('deletes the user whose terms row fails, and fails the run', async () => {
    const { client, state } = makeFake({
      insertTermsOfUseAcceptance: vi.fn(async () => {
        throw new Error('terms failed');
      })
    });
    await expect(runCreate(createOptions({ count: 1 }), client)).rejects.toThrow(/terms failed/);
    expect(state.deletedUsers).toEqual(['user-0']);
  });

  it('refuses a count above the candidates there are before creating anyone', async () => {
    const { client, state } = makeFake();
    await expect(runCreate(createOptions({ count: 6 }), client)).rejects.toThrow(/only 5 load_ candidates/);
    await expect(runCreate(createOptions({ count: 3, offset: 3 }), client)).rejects.toThrow(/only 5 load_ candidates/);
    expect(state.createdUsers).toEqual([]);
  });

  it('refuses an empty password, a short prefix, the E2E mail domain and a concurrency above 8', async () => {
    const { client, state } = makeFake();
    await expect(runCreate(createOptions({ password: '' }), client)).rejects.toThrow(/LOAD_CANDIDATE_PASSWORD/);
    await expect(runCreate(createOptions({ prefix: 'load-' }), client)).rejects.toThrow(/at least 8 characters/);
    await expect(runCreate(createOptions({ domain: 'openvaa.test' }), client)).rejects.toThrow(/openvaa\.test/);
    await expect(runCreate(createOptions({ concurrency: 9 }), client)).rejects.toThrow(/between 1 and 8/);
    expect(state.createdUsers).toEqual([]);
  });

  it('never runs more creates at once than the concurrency', async () => {
    let running = 0;
    let peak = 0;
    const candidates = Array.from({ length: 12 }, (_, i) => ({ id: `cand-${i}`, external_id: `load_cand_${i}` }));
    const { client } = makeFake(
      {
        createUser: vi.fn(async (attributes) => {
          running += 1;
          peak = Math.max(peak, running);
          await new Promise((resolve) => setTimeout(resolve, 2));
          running -= 1;
          return { id: `user-${attributes.email}` };
        })
      },
      { candidates }
    );
    await runCreate(createOptions({ count: 12, concurrency: 3 }), client);
    expect(peak).toBe(3);
  });
});

describe('runTeardown (accounts)', () => {
  it('pages through every user and deletes each prefixed user on every page, and no other', async () => {
    const users: Array<FakeUser> = Array.from({ length: 2500 }, (_, i) => ({
      id: `u-${i}`,
      email: i % 5 === 0 ? `LOAD-207-${String(i).padStart(4, '0')}@example.org` : `other-${i}@example.org`
    }));
    users.push({ id: 'no-email' });
    const { client, state } = makeFake({}, { users: [...users] });

    const result = await runTeardown({ prefix: 'load-207-', domain: 'example.org' }, client);

    expect(state.listUsersCalls).toEqual([
      { page: 1, perPage: AUTH_USERS_PAGE_SIZE },
      { page: 2, perPage: AUTH_USERS_PAGE_SIZE },
      { page: 3, perPage: AUTH_USERS_PAGE_SIZE }
    ]);
    const expected = users.filter((user) => user.email?.startsWith('LOAD-207-')).map((user) => user.id);
    expect(expected).toHaveLength(500);
    expect(expected.some((id) => Number(id.slice(2)) >= 2000)).toBe(true);
    expect([...state.deletedUsers].sort()).toEqual([...expected].sort());
    expect(result).toEqual({ removed: 500 });
  });

  it('keeps a user under the prefix at another domain, and one with more than digits after the prefix', async () => {
    const users: Array<FakeUser> = [
      { id: 'load', email: 'load-207-0001@example.org' },
      { id: 'load-wide-index', email: 'Load-207-12345@Example.org' },
      { id: 'other-domain', email: 'load-207-0002@example.com' },
      { id: 'sub-domain', email: 'load-207-0003@mail.example.org' },
      { id: 'domain-suffix', email: 'load-207-0004@example.org.evil' },
      { id: 'not-digits', email: 'load-207-kalle@example.org' },
      { id: 'short-index', email: 'load-207-001@example.org' },
      { id: 'dot-in-prefix', email: 'loadX207-0005@example.org' }
    ];
    const { client, state } = makeFake({}, { users: [...users] });

    expect(await runTeardown({ prefix: 'load-207-', domain: 'example.org' }, client)).toEqual({ removed: 2 });
    expect([...state.deletedUsers].sort()).toEqual(['load', 'load-wide-index']);
  });

  it('reads the prefix and the domain literally, not as patterns', async () => {
    const users: Array<FakeUser> = [
      { id: 'literal', email: 'load.207+0001@a.b' },
      { id: 'dot-matches-any', email: 'loadX207+0001@aXb' }
    ];
    const { client, state } = makeFake({}, { users: [...users] });
    expect(await runTeardown({ prefix: 'load.207+', domain: 'a.b' }, client)).toEqual({ removed: 1 });
    expect(state.deletedUsers).toEqual(['literal']);
  });

  it('refuses a prefix shorter than 8 characters before listing anyone', async () => {
    const { client, state } = makeFake();
    await expect(runTeardown({ prefix: 'load-20', domain: 'example.org' }, client)).rejects.toThrow(
      /at least 8 characters/
    );
    expect(state.listUsersCalls).toEqual([]);
  });

  it.each(['', '  ', 'load-207-0001@example.org'])("refuses the domain '%s' before listing anyone", async (domain) => {
    const { client, state } = makeFake();
    await expect(runTeardown({ prefix: 'load-207-', domain }, client)).rejects.toThrow(/address domain/);
    await expect(runVerifyClean({ projectId: LOAD_PROJECT, prefix: 'load-207-', domain }, client)).rejects.toThrow(
      /address domain/
    );
    expect(state.listUsersCalls).toEqual([]);
  });

  it('fails when a page cannot be read, rather than reading it as no users', async () => {
    const { client } = makeFake({
      listUsers: vi.fn(async () => {
        throw new Error('listUsers failed');
      })
    });
    await expect(runTeardown({ prefix: 'load-207-', domain: 'example.org' }, client)).rejects.toThrow(
      /listUsers failed/
    );
  });
});

describe('runEnsureProject and runDropProject', () => {
  it('ensures the load project through the client', async () => {
    const { client } = makeFake();
    await runEnsureProject({ projectId: LOAD_PROJECT }, client);
    expect(client.ensureProject).toHaveBeenCalledWith(LOAD_PROJECT);
  });

  it('deletes the settings and then the project row of the id', async () => {
    const order: Array<string> = [];
    const { client } = makeFake({
      deleteAppSettings: vi.fn(async () => {
        order.push('settings');
        return 1;
      }),
      deleteProjectRow: vi.fn(async () => {
        order.push('project');
        return 1;
      })
    });
    expect(await runDropProject({ projectId: LOAD_PROJECT }, client)).toEqual({ settings: 1, projects: 1 });
    expect(client.deleteAppSettings).toHaveBeenCalledWith(LOAD_PROJECT);
    expect(client.deleteProjectRow).toHaveBeenCalledWith(LOAD_PROJECT);
    expect(order).toEqual(['settings', 'project']);
  });

  it.each([DEFAULT_PROJECT, E2E_PROJECT])('refuses to ensure or drop %s, always', async (projectId) => {
    const { client } = makeFake();
    await expect(runDropProject({ projectId }, client)).rejects.toThrow(/refuses/);
    await expect(runEnsureProject({ projectId }, client)).rejects.toThrow(/refuses/);
    expect(client.deleteProjectRow).not.toHaveBeenCalled();
    expect(client.deleteAppSettings).not.toHaveBeenCalled();
    expect(client.ensureProject).not.toHaveBeenCalled();
  });
});

describe('runVerifyClean', () => {
  it('counts the load accounts over every page, load_ candidates and the project row', async () => {
    const users = Array.from({ length: 1001 }, (_, i) => ({ id: `u-${i}`, email: `x-${i}@example.org` }));
    users.push({ id: 'left', email: 'load-207-0042@example.org' });
    users.push({ id: 'other-domain', email: 'load-207-0043@example.com' });
    const { client, state } = makeFake(
      { countLoadCandidates: vi.fn(async () => 3), projectExists: vi.fn(async () => true) },
      { users }
    );
    expect(
      await runVerifyClean({ projectId: LOAD_PROJECT, prefix: 'load-207-', domain: 'example.org' }, client)
    ).toEqual({
      users: 1,
      candidates: 3,
      project: 1
    });
    expect(state.listUsersCalls.map((call) => call.page)).toEqual([1, 2]);
    expect(client.countLoadCandidates).toHaveBeenCalledWith(LOAD_PROJECT);
  });

  it('reads zero everywhere for a clean run', async () => {
    const { client } = makeFake();
    expect(
      await runVerifyClean({ projectId: LOAD_PROJECT, prefix: 'load-207-', domain: 'example.org' }, client)
    ).toEqual({
      users: 0,
      candidates: 0,
      project: 0
    });
  });

  it('does not check the project row of a served project', async () => {
    const { client } = makeFake({ projectExists: vi.fn(async () => true) });
    expect(
      await runVerifyClean(
        { projectId: DEFAULT_PROJECT, prefix: 'load-207-', domain: 'example.org', servedProject: true },
        client
      )
    ).toEqual({ users: 0, candidates: 0, project: undefined });
    expect(client.projectExists).not.toHaveBeenCalled();
  });
});

describe('assertStagingTarget', () => {
  it('admits the staging URL when the confirmed ref equals its subdomain and the staging ref', () => {
    expect(() => assertStagingTarget(`https://${STAGING_REF}.supabase.co`, STAGING_REF, STAGING_REF)).not.toThrow();
  });

  it('refuses another hosted project even when the confirmed ref equals its subdomain', () => {
    expect(() =>
      assertStagingTarget('https://abcdefghijklmnopqrst.supabase.co', 'abcdefghijklmnopqrst', STAGING_REF)
    ).toThrow(/not the staging project/);
  });

  it('refuses the staging URL without a confirmed ref, or with a different one', () => {
    expect(() => assertStagingTarget(`https://${STAGING_REF}.supabase.co`, undefined, STAGING_REF)).toThrow(
      /--confirm-ref/
    );
    expect(() =>
      assertStagingTarget(`https://${STAGING_REF}.supabase.co`, 'abcdefghijklmnopqrst', STAGING_REF)
    ).toThrow(/--confirm-ref/);
  });

  it('refuses a host that is not a hosted Supabase project, or plain http', () => {
    expect(() => assertStagingTarget(`https://${STAGING_REF}.example.org`, STAGING_REF, STAGING_REF)).toThrow();
    expect(() => assertStagingTarget(`http://${STAGING_REF}.supabase.co`, STAGING_REF, STAGING_REF)).toThrow();
    expect(() =>
      assertStagingTarget(`https://${STAGING_REF}.supabase.co.evil.example`, STAGING_REF, STAGING_REF)
    ).toThrow();
  });

  it('refuses when the staging ref could not be read', () => {
    expect(() => assertStagingTarget(`https://${STAGING_REF}.supabase.co`, STAGING_REF, '')).toThrow();
  });
});

describe('parseStagingProjectRef', () => {
  it('reads project_ref from the tfvars text', () => {
    expect(
      parseStagingProjectRef('public_origin = "x"\n\nproject_ref     = "cofbsatfrdysyphajsky"\nregion = "r"\n')
    ).toBe(STAGING_REF);
  });

  it('fails when the file names no project_ref', () => {
    expect(() => parseStagingProjectRef('region = "r"\n')).toThrow(/project_ref/);
  });
});
